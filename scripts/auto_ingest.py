#!/usr/bin/env python3
"""
Auto-Ingest Pipeline for SayIt / English Gym AI (Music + Videos)
----------------------------------------------------------------
Pipeline:
  1. Duplicate check (ytId + normalized title) BEFORE spending any API tokens.
  2. SRT-first text extraction:
       - --srt path.srt (real TranscriptX.ai or custom SRT), OR
       - YouTube English captions via yt-dlp (manual preferred over auto), OR
       - Whisper fallback if no SRT/captions exist.
  3. Whisper audio-sync verification (runs AFTER pulling SRT for both music & video):
       - Downloads audio once (cached in scripts/.ingest_cache/<ytId>/).
       - Compares SRT line timestamps against Whisper word timestamps.
       - If confident constant shift is detected (median offset >= 0.25s, MAD <= 0.6s),
         shifts all SRT timestamps automatically to match the real audio.
       - Skip with --no-whisper-sync if using a pre-verified TranscriptX.ai SRT.
  4. High-accuracy Gemini generation (Structured Outputs + Few-Shot + Critic QA pass).
  5. Code-side validator (ascending timestamps, verbatim arMatch, max 4 hard/line, safe JSON).

Usage:
  1. Single test with SRT + Whisper sync check:
       python scripts/auto_ingest.py --url "https://www.youtube.com/watch?v=VIDEO_ID" --srt "song.srt" --kind music --cookies-from-browser firefox
  2. Single test auto-fetching YouTube captions + Whisper sync check:
       python scripts/auto_ingest.py --url "https://www.youtube.com/watch?v=VIDEO_ID" --kind video --cookies-from-browser firefox
  3. Batch from scripts/queue.txt:
       python scripts/auto_ingest.py --cookies-from-browser firefox
"""

from __future__ import annotations

import argparse
import json
import os
import re
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Literal, Optional

from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent.parent
MUSIC_DIR = ROOT / "src" / "data" / "music"
VIDEOS_DIR = ROOT / "src" / "data" / "videos"
QUEUE_FILE = ROOT / "scripts" / "queue.txt"
PROGRESS_FILE = ROOT / "scripts" / "auto_ingest_progress.json"
CACHE_ROOT = ROOT / "scripts" / ".ingest_cache"

LICENSE_TEXT = (
    "All rights reserved by the owner. Played with the official YouTube player; "
    "not hosted by this site."
)

# ---------------------------------------------------------------------------
# Pydantic Schemas for Gemini Structured Outputs
# ---------------------------------------------------------------------------

class WordItem(BaseModel):
    en: str = Field(..., description="Exact word/phrase casing as in en (or multi-word phrasal verb/idiom).")
    ar: str = Field(..., description="Exact short Arabic meaning of THIS word or phrase only (never borrow neighboring words' meaning).")
    hard: bool = Field(..., description="True for B2+/idiomatic/tricky items (max 4 per line).")
    kind: Literal["word", "slang"] = Field(..., description="'slang' for phrasal verbs/idioms/slang, else 'word'.")
    arMatch: Optional[str] = Field(None, description="If hard=true, exact verbatim unique substring from line.ar.")
    note: Optional[str] = Field(None, description="Short Arabic-only note ONLY for contractions, idioms, non-literal phrases, tricky words, or proper nouns.")


class GeneratedLine(BaseModel):
    idx: int = Field(..., description="Exact line index passed in the input.")
    ar: str = Field(..., description="Natural Modern Standard Arabic translation matching the original tone.")
    note: str = Field(..., description="Short Arabic-only note on connected speech, tone, or grammar.")
    words: list[WordItem] = Field(..., description="Every single word in en + separate entries for phrasal verbs/idioms.")


class LinesChunkResponse(BaseModel):
    lines: list[GeneratedLine]


class KeyPhrase(BaseModel):
    en: str
    ar: str


class ConnectedSpeech(BaseModel):
    en: str = Field(..., description="Format: phrase -> phonetic reduction hint")
    ar: str = Field(..., description="Short accurate Arabic explanation of connected speech / Flap T / reduction.")


class CardMetadata(BaseModel):
    titleAr: str = Field(..., description="ONLY the Arabic title itself (NO artist name, NO 'أغنية' prefix).")
    summaryAr: str
    learnAr: list[str] = Field(..., description="Exactly 3 concise Arabic bullet points.")
    keyPhrases: list[KeyPhrase] = Field(..., description="4-6 useful expressions from the lesson.")
    connected: list[ConnectedSpeech] = Field(..., description="4-5 real connected speech / pronunciation patterns.")
    tags: list[str] = Field(..., description="5-7 short tags.")
    label: str = Field(..., description="For music: genre (e.g. Pop, Rock, Soul & R&B, Indie Rock, Jazz & Classic). For video: short lowercase category slug (e.g. science, tech, food, psychology, history, comedy).")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def norm_text(s: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-zA-Z0-9\s]", "", (s or "").lower())).strip()


def norm_word(s: str) -> str:
    return re.sub(r"[^a-z0-9']", "", (s or "").lower()).strip("'")


def slugify(s: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "-", (s or "").lower()).strip("-")
    return re.sub(r"-+", "-", s)[:72] or "lesson"


def extract_yt_id(url: str) -> Optional[str]:
    patterns = [
        r"(?:v=|youtu\.be/|shorts/|embed/)([A-Za-z0-9_-]{11})",
        r"^([A-Za-z0-9_-]{11})$",
    ]
    for p in patterns:
        m = re.search(p, url.strip())
        if m:
            return m.group(1)
    return None


def scan_existing(target_dir: Path) -> tuple[set[str], set[str], int]:
    yt_ids: set[str] = set()
    titles: set[str] = set()
    max_order = 0
    if not target_dir.exists():
        target_dir.mkdir(parents=True, exist_ok=True)
    for fp in target_dir.glob("*.json"):
        try:
            data = json.loads(fp.read_text(encoding="utf-8"))
            if data.get("ytId"):
                yt_ids.add(str(data["ytId"]))
            if data.get("title"):
                titles.add(norm_text(str(data["title"])))
            order = int(data.get("order") or 0)
            if order > max_order:
                max_order = order
        except Exception:
            continue
    return yt_ids, titles, max_order


def load_progress() -> dict:
    if PROGRESS_FILE.exists():
        try:
            return json.loads(PROGRESS_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_progress(progress: dict) -> None:
    PROGRESS_FILE.write_text(json.dumps(progress, ensure_ascii=False, indent=2), encoding="utf-8")


def _yt_dlp_cookie_args(cookies_browser: Optional[str]) -> list[str]:
    if cookies_browser:
        return ["--cookies-from-browser", cookies_browser]
    return []


def run_yt_dlp_metadata(url: str, cookies_browser: Optional[str] = None) -> dict:
    cmd = [sys.executable, "-m", "yt_dlp", "--dump-single-json", "--no-warnings", "--no-playlist"]
    cmd.extend(_yt_dlp_cookie_args(cookies_browser))
    cmd.append(url)
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode != 0:
        err = (res.stderr or res.stdout or "unknown yt-dlp error").strip()
        raise RuntimeError(f"yt-dlp failed: {err[:500]}")
    return json.loads(res.stdout)


def detect_kind(meta: dict, explicit: Optional[str]) -> Literal["music", "video"]:
    if explicit in ("music", "video"):
        return explicit  # type: ignore[return-value]
    cats = [c.lower() for c in (meta.get("categories") or [])]
    title = (meta.get("title") or "").lower()
    if "music" in cats or "official music video" in title or "(official audio)" in title or "(lyrics)" in title:
        return "music"
    return "video"


# ---------------------------------------------------------------------------
# SRT Parsing + YouTube Captions Download
# ---------------------------------------------------------------------------

def _parse_srt_time(ts: str) -> float:
    ts = ts.strip().replace(",", ".")
    parts = ts.split(":")
    if len(parts) == 3:
        h, m, s = parts
        return int(h) * 3600 + int(m) * 60 + float(s)
    if len(parts) == 2:
        m, s = parts
        return int(m) * 60 + float(s)
    return float(ts)


def parse_srt_file(srt_path: Path) -> list[dict]:
    text = srt_path.read_text(encoding="utf-8-sig", errors="replace")
    blocks = re.split(r"\r?\n\r?\n+", text.strip())
    raw_cues: list[dict] = []
    for blk in blocks:
        lines = [ln.strip() for ln in blk.splitlines() if ln.strip()]
        if not lines:
            continue
        ts_idx = -1
        for i, ln in enumerate(lines):
            if "-->" in ln:
                ts_idx = i
                break
        if ts_idx == -1:
            continue
        ts_line = lines[ts_idx]
        m = re.match(r"([\d:,.]+)\s*-->\s*([\d:,.]+)", ts_line)
        if not m:
            continue
        start = _parse_srt_time(m.group(1))
        end = _parse_srt_time(m.group(2))
        body = " ".join(lines[ts_idx + 1:])
        # Clean HTML/VTT/speaker-music noise tags
        body = re.sub(r"<[^>]+>", "", body)
        body = re.sub(r"\{[^}]+\}", "", body)
        body = re.sub(r"\[(?:music|applause|laughter|cheering|singing)\]", "", body, flags=re.IGNORECASE)
        body = body.replace("♪", "").replace("♫", "")
        body = re.sub(r"\s+", " ", body).strip()
        if not body:
            continue
        # Remove duplicate rolling-caption prefixes (common in auto-subs)
        if raw_cues and body == raw_cues[-1]["en"]:
            raw_cues[-1]["end"] = max(raw_cues[-1]["end"], round(end, 2))
            continue
        raw_cues.append({
            "start": round(start, 2),
            "end": round(max(end, start + 0.3), 2),
            "en": body,
        })

    # Clean overlapping auto-sub cues
    for i in range(len(raw_cues) - 1):
        if raw_cues[i]["end"] > raw_cues[i + 1]["start"]:
            mid = round((raw_cues[i]["end"] + raw_cues[i + 1]["start"]) / 2, 2)
            raw_cues[i]["end"] = max(raw_cues[i]["start"] + 0.2, min(raw_cues[i + 1]["start"] - 0.05, mid))
    return raw_cues


def download_youtube_srt(url: str, out_dir: Path, cookies_browser: Optional[str] = None) -> Optional[Path]:
    out_tpl = str(out_dir / "subs.%(ext)s")
    # Try manual English subtitles first, then auto-generated English
    for flag in ("--write-subs", "--write-auto-subs"):
        cmd = [
            sys.executable, "-m", "yt_dlp",
            "--skip-download",
            flag,
            "--sub-langs", "en,en-US,en-GB,en-orig",
            "--sub-format", "srt/best",
            "--convert-subs", "srt",
            "--no-playlist",
            "--no-warnings",
            *_yt_dlp_cookie_args(cookies_browser),
            "-o", out_tpl,
            url,
        ]
        subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        srts = sorted(out_dir.glob("subs*.srt"))
        if srts:
            print(f"  [SRT] Downloaded YouTube captions ({'manual' if flag == '--write-subs' else 'auto'}): {srts[0].name}")
            return srts[0]
    return None


# ---------------------------------------------------------------------------
# Audio Download + Whisper (Transcription AND SRT Sync Verification)
# ---------------------------------------------------------------------------

def download_audio(url: str, out_dir: Path, cookies_browser: Optional[str] = None) -> Path:
    out_tpl = str(out_dir / "audio.%(ext)s")
    cmd = [
        sys.executable, "-m", "yt_dlp",
        "-f", "bestaudio/best",
        "--no-playlist",
        "--no-warnings",
        *_yt_dlp_cookie_args(cookies_browser),
        "-o", out_tpl,
        url,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode != 0:
        err = (res.stderr or res.stdout or "audio download failed").strip()
        raise RuntimeError(f"Audio download failed: {err[:500]}")
    files = list(out_dir.glob("audio.*"))
    if not files:
        raise RuntimeError("Audio download produced no file.")
    return files[0]


def run_whisper_words(audio_path: Path, model_name: str, kind: str) -> list[tuple[float, float, str]]:
    import av
    from faster_whisper import WhisperModel

    # Compatibility shim for newer PyAV versions that removed `metadata_errors`
    _orig_av_open = av.open
    if not getattr(_orig_av_open, "_sayit_patched", False):
        def _compat_av_open(*args, **kwargs):
            kwargs.pop("metadata_errors", None)
            return _orig_av_open(*args, **kwargs)
        _compat_av_open._sayit_patched = True  # type: ignore[attr-defined]
        av.open = _compat_av_open

    print(f"  [Whisper] Running '{model_name}' (CPU int8) on audio...")
    model = WhisperModel(model_name, device="cpu", compute_type="int8")
    segments, _ = model.transcribe(
        str(audio_path),
        language="en",
        word_timestamps=True,
        vad_filter=(kind == "video"),
    )

    raw_words: list[tuple[float, float, str]] = []
    for seg in segments:
        text = (seg.text or "").strip()
        if not text:
            continue
        if re.fullmatch(r"[\[\(]?\s*music\s*[\]\)]?", text, flags=re.IGNORECASE):
            continue
        if seg.words:
            for w in seg.words:
                wt = (w.word or "").strip()
                if wt:
                    raw_words.append((float(w.start), float(w.end), wt))
        else:
            raw_words.append((float(seg.start), float(seg.end), text))
    return raw_words


def words_to_lines(raw_words: list[tuple[float, float, str]]) -> list[dict]:
    lines: list[dict] = []
    buf: list[tuple[float, float, str]] = []

    def flush() -> None:
        if not buf:
            return
        joined = " ".join(x[2] for x in buf)
        joined = re.sub(r"\s+([,.!?;:])", r"\1", joined).strip()
        if not joined:
            buf.clear()
            return
        lines.append({
            "start": round(buf[0][0], 2),
            "end": round(max(buf[-1][1], buf[0][0] + 0.4), 2),
            "en": joined,
        })
        buf.clear()

    for w_start, w_end, wt in raw_words:
        if buf:
            gap = w_start - buf[-1][1]
            dur = w_end - buf[0][0]
            curr_text = " ".join(x[2] for x in buf) + " " + wt
            prev_word = buf[-1][2]
            end_punct = prev_word.endswith((".", "?", "!"))
            if (
                gap >= 1.0
                or dur >= 6.0
                or len(buf) >= 12
                or len(curr_text) >= 72
                or (end_punct and dur >= 1.8)
            ):
                flush()
        buf.append((w_start, w_end, wt))
    flush()

    for i in range(len(lines) - 1):
        if lines[i]["end"] > lines[i + 1]["start"]:
            mid = round((lines[i]["end"] + lines[i + 1]["start"]) / 2, 2)
            lines[i]["end"] = max(lines[i]["start"] + 0.2, min(lines[i + 1]["start"] - 0.05, mid))
    return lines


def verify_and_align_srt_with_whisper(srt_lines: list[dict], whisper_words: list[tuple[float, float, str]]) -> list[dict]:
    """Match SRT line openings to Whisper word timestamps and apply confident median offset."""
    if not srt_lines or not whisper_words:
        return srt_lines

    w_norm = [norm_word(w[2]) for w in whisper_words]
    w_times = [w[0] for w in whisper_words]
    deltas: list[float] = []

    for ln in srt_lines:
        tokens = [norm_word(t) for t in ln["en"].split() if norm_word(t)]
        if len(tokens) < 2:
            continue
        t0, t1 = tokens[0], tokens[1]
        best_delta: Optional[float] = None
        best_abs = 999.0
        for i in range(len(w_norm) - 1):
            if w_norm[i] == t0 and w_norm[i + 1] == t1:
                delta = w_times[i] - ln["start"]
                if abs(delta) <= 45.0 and abs(delta) < best_abs:
                    best_abs = abs(delta)
                    best_delta = delta
        if best_delta is not None:
            deltas.append(best_delta)

    if len(deltas) < 4:
        print(f"  [Sync] Low anchor match ({len(deltas)}/{len(srt_lines)}) — keeping original SRT timestamps.")
        return srt_lines

    med = statistics.median(deltas)
    mad = statistics.median([abs(d - med) for d in deltas])
    print(f"  [Sync] Anchors={len(deltas)}/{len(srt_lines)} | median_offset={med:+.2f}s | mad={mad:.2f}s")

    if mad > 0.65:
        print(f"  [Sync] High spread (mad={mad:.2f}s, possible non-linear drift) — keeping original SRT timestamps.")
        return srt_lines

    if abs(med) < 0.25:
        print("  [Sync] SRT timing already matches Whisper audio (<0.25s offset).")
        return srt_lines

    print(f"  [Sync] Shifting all {len(srt_lines)} SRT lines by {med:+.2f}s to match real audio!")
    shifted: list[dict] = []
    for ln in srt_lines:
        ns = max(0.0, round(ln["start"] + med, 2))
        ne = max(ns + 0.25, round(ln["end"] + med, 2))
        shifted.append({"start": ns, "end": ne, "en": ln["en"]})
    return shifted


# ---------------------------------------------------------------------------
# Gemini API + High-Accuracy Few-Shot Prompts
# ---------------------------------------------------------------------------

def _extract_json_text(text: str) -> str:
    t = (text or "").strip()
    if t.startswith("```"):
        t = re.sub(r"^```(?:json)?\s*", "", t, flags=re.IGNORECASE)
        t = re.sub(r"\s*```$", "", t)
    return t.strip()


def call_openrouter_with_retry(api_key: str, model: str, system_inst: str, prompt: str, schema, temp: float = 0.2):
    import urllib.error
    import urllib.request

    schema_json = json.dumps(schema.model_json_schema(), ensure_ascii=False)
    full_system = f"{system_inst}\n\nReturn ONLY valid JSON matching this exact JSON Schema (no markdown, no commentary):\n{schema_json}"
    payload = json.dumps({
        "model": model,
        "temperature": temp,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": full_system},
            {"role": "user", "content": prompt},
        ],
    }).encode("utf-8")
    delay = 5
    for attempt in range(1, 6):
        try:
            req = urllib.request.Request(
                "https://openrouter.ai/api/v1/chat/completions",
                data=payload,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                    "HTTP-Referer": "http://localhost:5173",
                    "X-Title": "SayIt Auto-Ingest",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=45) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            content = body["choices"][0]["message"]["content"]
            return json.loads(_extract_json_text(content))
        except urllib.error.HTTPError as e:
            msg = f"{e.code} {e.read().decode('utf-8', errors='replace')[:250]}"
            if e.code in (400, 401, 403, 404) or attempt == 5:
                raise RuntimeError(msg)
            wait = max(delay, 15) if e.code == 429 else delay
            print(f"    [Retry {attempt}/5] Waiting {wait}s after OpenRouter error: {msg[:140]}")
            time.sleep(wait)
            delay = min(delay * 2, 60)
        except Exception as e:
            msg = str(e)
            if attempt == 5:
                raise
            print(f"    [Retry {attempt}/5] Waiting {delay}s after OpenRouter error: {msg[:140]}")
            time.sleep(delay)
            delay = min(delay * 2, 60)


def call_llm_with_retry(provider: str, client, model: str, system_inst: str, prompt: str, schema, temp: float = 0.2):
    if provider == "openrouter":
        return call_openrouter_with_retry(client, model, system_inst, prompt, schema, temp=temp)
    delay = 5
    for attempt in range(1, 6):
        try:
            resp = client.models.generate_content(
                model=model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_inst,
                    response_mime_type="application/json",
                    response_schema=schema,
                    temperature=temp,
                ),
            )
            return json.loads(_extract_json_text(resp.text))
        except Exception as e:
            msg = str(e)
            if "404" in msg or "NOT_FOUND" in msg or "401" in msg or "INVALID_ARGUMENT" in msg or attempt == 5:
                raise
            if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "quota" in msg.lower() or "rate" in msg.lower():
                wait = max(delay, 15)
            else:
                wait = delay
            print(f"    [Retry {attempt}/5] Waiting {wait}s after error: {msg[:140]}")
            time.sleep(wait)
            delay = min(delay * 2, 60)


SYSTEM_LESSON = """You are an expert American English teacher creating bilingual Arabic lesson JSON matching the exact gold standard of SayIt.
Strict rules:
1. Keep every line's `idx` exactly as provided. NEVER invent, merge, split, or drop lines.
2. `ar`: Natural, idiomatic Modern Standard Arabic preserving the speaker's/singer's tone (no stiff literal translation, no CEFR labels).
3. `note`: Short Arabic-only note on real connected speech, Flap T, reductions, idioms, or tone. Leave `note` as "" if the line has nothing noteworthy — NEVER invent fake notes or nonsense phonetic terms.
4. `words`: Complete clickable coverage of every word/chunk in `en` (pronouns, articles, prepositions, auxiliaries, conjunctions, contractions, proper nouns), plus phrasal verbs/idioms/fixed expressions as their own entries.
5. CRITICAL: `words[].ar` MUST be the meaning of THAT exact word/phrase only! (e.g. for "my anxiety": "my" -> "خاصتي / ـي", NOT "قلقي"; for "I take": "I" -> "أنا", NOT "آخذ").
6. Set `hard: true` (MAX 4 per line) ONLY for B2+/uncommon/idiomatic items. Whenever `hard` is true, `arMatch` MUST be an exact verbatim substring copied directly from `ar`.
7. Set `kind` to "slang" for phrasal verbs, idioms, or slang; otherwise "word".
8. Add short Arabic-only `words[].note` ONLY for contractions, idioms, non-literal expressions, tricky words, or proper nouns.
9. Never use double quotes inside Arabic strings (use single quotes or Arabic guillemets «» instead).

Golden Music Example (from Someone You Loved):
{
  "idx": 0,
  "ar": "أنا أغرقُ في أعماق الحزن",
  "note": "تعبير go under يعني حرفياً «يغرق تحت الماء» ومجازياً «ينهار تحت الضغط»؛ أنْهِ going بصوت -ng أنفي ناعم.",
  "words": [
    {"en": "I'm", "ar": "أنا", "hard": false, "kind": "word", "note": "اختصار شائع لعبارة I am يُستخدم في الكلام اليومي والأغاني."},
    {"en": "going under", "ar": "يغرق / ينهار", "hard": true, "kind": "slang", "arMatch": "أغرقُ", "note": "فعل مركّب يعني حرفياً الغرق تحت الماء، ويُستخدم هنا مجازياً للانهيار تحت وطأة الحزن."}
  ]
}

Golden Video Example (from How miscommunication happens):
{
  "idx": 1,
  "ar": "لتُدرك في النهاية أنه لا يبدو قادراً على استيعاب",
  "note": "only to realize لنتيجة مفاجئة، وgrasp «يستوعب بعمق».",
  "words": [
    {"en": "only to realize", "ar": "لتُدرك في النهاية", "hard": true, "kind": "slang", "arMatch": "لتُدرك في النهاية", "note": "تعبير شائع يُستخدم لتقديم نتيجة مفاجئة أو مُخيّبة للآمال في نهاية موقف."},
    {"en": "grasp", "ar": "يستوعب بعمق", "hard": true, "kind": "word", "arMatch": "استيعاب"},
    {"en": "that", "ar": "أن", "hard": false, "kind": "word"},
    {"en": "he", "ar": "هو", "hard": false, "kind": "word"},
    {"en": "just", "ar": "فقط / ببساطة", "hard": false, "kind": "word"},
    {"en": "doesn't", "ar": "لا (نفي للمفرد)", "hard": false, "kind": "word"},
    {"en": "seem to", "ar": "يبدو أنه", "hard": false, "kind": "word", "note": "تعبير فعليّ يُستخدم للتعبير عن الانطباع أو ما يظهر للعيان."}
  ]
}
"""

SYSTEM_CRITIC = """You are a strict senior Arabic-English QA editor reviewing lesson JSON lines for SayIt.
For each line, keep `idx` unchanged and fix ONLY genuine issues:
- Fix stiff or inaccurate Arabic translations (`ar`).
- Fix any `words[].ar` that borrowed a neighboring word's meaning (e.g. "my" MUST NOT be "قلقي", "I" MUST NOT be "آخذ").
- Ensure `note` and `words[].note` are strictly Arabic-only, accurate, and natural (set `note` to "" if unnecessary; remove any gibberish or invented phonetic terms).
- Ensure every word in `en` is covered in `words`, plus key phrasal verbs/idioms as `kind: "slang"`.
- Ensure max 4 `hard: true` per line, and every `arMatch` is an exact verbatim substring inside `ar`.
- Ensure no double quotes appear inside string values.
Return the full cleaned `lines` array with identical `idx` values."""

SYSTEM_CARD = """You are an expert American English curriculum designer writing a lesson card JSON matching SayIt's gold standard.
- `titleAr`: ONLY the translated Arabic title itself. NEVER add words like «أغنية» or the artist/channel name.
  - Good music: "شخص أحببته" / "أنا بخير" (NOT "أغنية لويس - شخص أحببته")
  - Good video: "كيف يحدث سوء الفهم (وكيف نتجنّبه)"
- `summaryAr`: 2-3 crisp engaging Arabic sentences mentioning key idioms/vocabulary taught (no CEFR labels).
- `learnAr`: exactly 3 short practical Arabic bullets (mentioning real idioms/structures/pronunciation from this lesson).
- `keyPhrases`: 4-6 high-value English expressions from the transcript with natural Arabic meanings (e.g. "going under" -> "أغرق / أوشك على الانهيار").
- `connected`: 4-5 real, accurate connected speech / reduction / Flap T examples (`en` format: "phrase → phonetic-hint", `ar` clear Arabic explanation).
  - Good music examples: "kinda liked → kain-duh laikt", "used to being → yoos-tuh bee-ing"
  - Good video examples: "going on → go-in-on", "at all → uh-tall", "try to → try-da"
- `tags`: 5-7 concise tags.
- `label`: for music, pick a concise genre (Pop, Rock, Indie Rock, Soul & R&B, Jazz & Classic, Pop Ballad, Classic Rock, Dream Pop); for video, pick a short lowercase category slug (social-life, science, tech, psychology, food, history, comedy, health, business).
Never put double quotes inside string values."""


def validate_and_clean_line(locked: dict, gen: dict) -> dict:
    ar = str(gen.get("ar") or "").strip().replace('"', "«")
    note = str(gen.get("note") or "").strip().replace('"', "«")
    words_out: list[dict] = []
    hard_count = 0

    for w in gen.get("words") or []:
        en_w = str(w.get("en") or "").strip()
        if not en_w:
            continue
        ar_w = str(w.get("ar") or "").strip().replace('"', "")
        ph_w = str(w.get("phonetic") or "").strip().replace('"', "")
        kind_w = "slang" if w.get("kind") == "slang" else "word"
        is_hard = bool(w.get("hard"))
        ar_match = str(w.get("arMatch") or "").strip().replace('"', "")
        w_note = str(w.get("note") or "").strip().replace('"', "«")

        if is_hard and (hard_count >= 4 or not ar_match or ar_match not in ar):
            is_hard = False
            ar_match = ""
        if is_hard:
            hard_count += 1

        entry: dict = {
            "en": en_w,
            "ar": ar_w,
            "hard": is_hard,
            "kind": kind_w,
        }
        if ph_w:
            entry["phonetic"] = ph_w
        if is_hard and ar_match:
            entry["arMatch"] = ar_match
        if w_note:
            entry["note"] = w_note
        words_out.append(entry)

    return {
        "start": locked["start"],
        "end": locked["end"],
        "en": locked["en"],
        "ar": ar,
        "note": note,
        "words": words_out,
    }


def process_url(
    url: str,
    explicit_kind: Optional[str],
    srt_override: Optional[str],
    provider: str,
    client,
    model: str,
    whisper_model: str,
    chunk_size: int,
    run_critic: bool,
    run_whisper_sync: bool,
    overwrite: bool,
    cookies_browser: Optional[str] = None,
) -> str:
    yt_id = extract_yt_id(url)
    if not yt_id:
        print(f"[SKIP] Invalid YouTube URL: {url}")
        return "invalid"

    print(f"\n=== Processing {url} ({yt_id}) ===")
    meta = run_yt_dlp_metadata(url, cookies_browser=cookies_browser)
    raw_title = (meta.get("title") or yt_id).strip()
    channel = (meta.get("channel") or meta.get("uploader") or "YouTube").strip()
    kind = detect_kind(meta, explicit_kind)
    target_dir = MUSIC_DIR if kind == "music" else VIDEOS_DIR

    existing_yt, existing_titles, max_order = scan_existing(target_dir)
    if not overwrite and (yt_id in existing_yt or norm_text(raw_title) in existing_titles):
        print(f"  [SKIP] Duplicate found in {target_dir.name}/ for '{raw_title}' ({yt_id}). Zero tokens spent.")
        return "duplicate"

    # Build clean filename slug
    artist = ""
    song_title = raw_title
    if kind == "music" and " - " in raw_title:
        parts = raw_title.split(" - ", 1)
        artist = parts[0].strip()
        song_title = re.sub(r"\s*[\(\[].*?(official|lyrics|audio|video|hd|remaster).*?[\)\]]", "", parts[1], flags=re.IGNORECASE).strip()
        slug = slugify(f"{artist}-{song_title}")
    else:
        slug = slugify(raw_title)

    out_path = target_dir / f"{slug}.json"
    if out_path.exists() and not overwrite:
        slug = f"{slug}-{yt_id[:4].lower()}"
        out_path = target_dir / f"{slug}.json"

    cache_dir = CACHE_ROOT / yt_id
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache_lines = cache_dir / "lines.json"

    if cache_lines.exists() and not srt_override:
        locked_lines = json.loads(cache_lines.read_text(encoding="utf-8"))
        print(f"  [Cache] Loaded {len(locked_lines)} cached lines for {yt_id}")
    else:
        srt_lines: list[dict] = []
        if srt_override:
            sp = Path(srt_override)
            if not sp.exists():
                raise RuntimeError(f"SRT file not found: {sp}")
            srt_lines = parse_srt_file(sp)
            print(f"  [SRT] Loaded {len(srt_lines)} lines from {sp.name}")
        else:
            with tempfile.TemporaryDirectory() as sub_tmp:
                sub_path = download_youtube_srt(url, Path(sub_tmp), cookies_browser=cookies_browser)
                if sub_path:
                    srt_lines = parse_srt_file(sub_path)

        # Now run Whisper AFTER pulling SRT to verify/align timing (or transcribe if no SRT exists)
        need_whisper = (not srt_lines) or run_whisper_sync
        if need_whisper:
            cache_whisper = cache_dir / "whisper_words.json"
            if cache_whisper.exists():
                whisper_words = [tuple(x) for x in json.loads(cache_whisper.read_text(encoding="utf-8"))]
                print(f"  [Cache] Loaded {len(whisper_words)} cached Whisper words.")
            else:
                with tempfile.TemporaryDirectory() as aud_tmp:
                    audio_path = download_audio(url, Path(aud_tmp), cookies_browser=cookies_browser)
                    whisper_words = run_whisper_words(audio_path, whisper_model, kind)
                cache_whisper.write_text(json.dumps(whisper_words, ensure_ascii=False), encoding="utf-8")

            if srt_lines:
                locked_lines = verify_and_align_srt_with_whisper(srt_lines, whisper_words)
            else:
                print("  [Fallback] No SRT/captions found — building lines directly from Whisper.")
                locked_lines = words_to_lines(whisper_words)
        else:
            locked_lines = srt_lines

        if not locked_lines:
            print(f"  [FAIL] No speech/lyrics extracted from {yt_id}")
            return "empty"

        cache_lines.write_text(json.dumps(locked_lines, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"  [Aligned] {len(locked_lines)} lines ({locked_lines[0]['start']}s -> {locked_lines[-1]['end']}s) | kind={kind}")

    # Stage 1: Generate lines in small chunks
    gen_by_idx: dict[int, dict] = {}
    for start_i in range(0, len(locked_lines), chunk_size):
        chunk = [
            {"idx": i, "en": locked_lines[i]["en"]}
            for i in range(start_i, min(start_i + chunk_size, len(locked_lines)))
        ]
        print(f"  [{provider}] Generating lines {start_i + 1}-{start_i + len(chunk)} / {len(locked_lines)}...")
        prompt = (
            f"Content type: {kind}\n"
            f"Title: {raw_title}\n"
            f"Translate and annotate these exact lines:\n"
            f"{json.dumps(chunk, ensure_ascii=False, indent=2)}"
        )
        res = call_llm_with_retry(provider, client, model, SYSTEM_LESSON, prompt, LinesChunkResponse, temp=0.2)
        for item in res.get("lines") or []:
            gen_by_idx[int(item["idx"])] = item
        time.sleep(1.0)

    cleaned_lines = [
        validate_and_clean_line(locked_lines[i], gen_by_idx.get(i, {"ar": "", "note": "", "words": []}))
        for i in range(len(locked_lines))
    ]

    # Stage 2: Optional Critic QA pass
    if run_critic:
        reviewed_by_idx: dict[int, dict] = {}
        for start_i in range(0, len(cleaned_lines), chunk_size):
            batch = [
                {"idx": i, "en": cleaned_lines[i]["en"], "ar": cleaned_lines[i]["ar"], "note": cleaned_lines[i]["note"], "words": cleaned_lines[i]["words"]}
                for i in range(start_i, min(start_i + chunk_size, len(cleaned_lines)))
            ]
            print(f"  [Critic] Reviewing lines {start_i + 1}-{start_i + len(batch)} / {len(cleaned_lines)}...")
            res = call_llm_with_retry(
                provider, client, model, SYSTEM_CRITIC, json.dumps(batch, ensure_ascii=False), LinesChunkResponse, temp=0.1
            )
            for item in res.get("lines") or []:
                reviewed_by_idx[int(item["idx"])] = item
            time.sleep(1.0)
        cleaned_lines = [
            validate_and_clean_line(locked_lines[i], reviewed_by_idx.get(i, cleaned_lines[i]))
            for i in range(len(locked_lines))
        ]

    # Stage 3: Card Metadata
    print(f"  [{provider}] Generating Card metadata...")
    transcript_text = "\n".join(f"{l['en']} | {l['ar']}" for l in cleaned_lines[:120])
    card_prompt = (
        f"Content type: {kind}\n"
        f"Raw title: {raw_title}\n"
        f"Channel: {channel}\n"
        f"Transcript preview (en | ar):\n{transcript_text}"
    )
    card = call_llm_with_retry(provider, client, model, SYSTEM_CARD, card_prompt, CardMetadata, temp=0.25)

    # Assemble final JSON matching SayIt schema
    if kind == "music":
        final_obj = {
            "id": slug,
            "kind": "music",
            "order": max_order + 1,
            "ytId": yt_id,
            "title": song_title,
            "titleAr": str(card.get("titleAr") or song_title).replace('"', ""),
            "artist": artist or channel,
            "genre": str(card.get("label") or "Pop").replace('"', ""),
            "credit": f"{artist or channel} — {song_title} (via YouTube)",
            "license": LICENSE_TEXT,
            "summaryAr": str(card.get("summaryAr") or "").replace('"', "«"),
            "learnAr": [str(x).replace('"', "«") for x in (card.get("learnAr") or [])],
            "keyPhrases": card.get("keyPhrases") or [],
            "connected": card.get("connected") or [],
            "tags": card.get("tags") or [],
            "lines": cleaned_lines,
        }
    else:
        final_obj = {
            "id": slug,
            "order": max_order + 1,
            "ytId": yt_id,
            "title": raw_title,
            "titleAr": str(card.get("titleAr") or raw_title).replace('"', ""),
            "category": slugify(str(card.get("label") or "general")),
            "credit": channel,
            "license": LICENSE_TEXT,
            "summaryAr": str(card.get("summaryAr") or "").replace('"', "«"),
            "learnAr": [str(x).replace('"', "«") for x in (card.get("learnAr") or [])],
            "keyPhrases": card.get("keyPhrases") or [],
            "connected": card.get("connected") or [],
            "tags": card.get("tags") or [],
            "lines": cleaned_lines,
        }

    out_path.write_text(json.dumps(final_obj, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"  [SAVED] {out_path.relative_to(ROOT)} ({len(cleaned_lines)} lines, order #{max_order + 1})")
    return "saved"


def parse_queue() -> list[tuple[Optional[str], str]]:
    if not QUEUE_FILE.exists():
        return []
    jobs: list[tuple[Optional[str], str]] = []
    for raw in QUEUE_FILE.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if "|" in line:
            k, u = line.split("|", 1)
            k = k.strip().lower()
            if k in ("music", "video"):
                jobs.append((k, u.strip()))
                continue
        jobs.append((None, line))
    return jobs


def main() -> None:
    load_dotenv(ROOT / ".env")
    parser = argparse.ArgumentParser(description="Auto-ingest YouTube music & videos into SayIt JSON.")
    parser.add_argument("--url", help="Single YouTube URL to process (ignores queue.txt).")
    parser.add_argument("--srt", help="Optional path to a real SRT file (used with --url).")
    parser.add_argument("--kind", choices=["music", "video"], help="Force type (otherwise auto-detected).")
    parser.add_argument("--provider", choices=["gemini", "openrouter"], help="API provider (gemini or openrouter).")
    parser.add_argument("--model", help="Model name (default: gemini-3.5-flash-lite or openrouter/free).")
    parser.add_argument("--whisper-model", default="small.en", help="Whisper model size (tiny.en/base.en/small.en/medium.en).")
    parser.add_argument("--chunk-size", type=int, default=12, help="Lines per API request.")
    parser.add_argument("--no-critic", action="store_true", help="Skip the second AI QA pass (saves tokens).")
    parser.add_argument("--no-whisper-sync", action="store_true", help="Skip Whisper verification when SRT is already available.")
    parser.add_argument("--overwrite", action="store_true", help="Overwrite duplicates.")
    parser.add_argument("--cookies-from-browser", dest="cookies_browser", help="Pass browser cookies to yt-dlp (e.g. chrome, edge, firefox).")
    args = parser.parse_args()

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    or_key = os.getenv("OPENROUTER_API_KEY", "").strip()
    provider = args.provider or ("openrouter" if (or_key and not gemini_key) else "gemini")

    if provider == "openrouter":
        if not or_key or or_key == "PUT_YOUR_KEY_HERE":
            print("ERROR: OPENROUTER_API_KEY is missing in .env (C:\\Users\\Ahmed\\Desktop\\my-website\\.env).")
            sys.exit(1)
        client = or_key
        model = args.model or "openrouter/free"
    else:
        if not gemini_key or gemini_key == "PUT_YOUR_KEY_HERE":
            print("ERROR: GEMINI_API_KEY is missing in .env (C:\\Users\\Ahmed\\Desktop\\my-website\\.env).")
            sys.exit(1)
        client = genai.Client(api_key=gemini_key)
        model = args.model or "gemini-3.5-flash-lite"

    print(f"Using provider={provider} | model={model}")

    jobs = [(args.kind, args.url)] if args.url else parse_queue()
    if not jobs:
        print(f"No URLs found. Add YouTube links to {QUEUE_FILE} or pass --url.")
        sys.exit(0)

    progress = load_progress()
    stats = {"saved": 0, "duplicate": 0, "failed": 0}

    for explicit_kind, url in jobs:
        yt_id = extract_yt_id(url) or url
        if not args.overwrite and progress.get(yt_id) == "saved":
            print(f"[SKIP] Already marked saved in progress file: {yt_id}")
            stats["duplicate"] += 1
            continue
        try:
            outcome = process_url(
                url=url,
                explicit_kind=explicit_kind,
                srt_override=args.srt if args.url else None,
                provider=provider,
                client=client,
                model=model,
                whisper_model=args.whisper_model,
                chunk_size=args.chunk_size,
                run_critic=not args.no_critic,
                run_whisper_sync=not args.no_whisper_sync,
                overwrite=args.overwrite,
                cookies_browser=args.cookies_browser,
            )
            progress[yt_id] = outcome
            save_progress(progress)
            if outcome == "saved":
                stats["saved"] += 1
            elif outcome == "duplicate":
                stats["duplicate"] += 1
            else:
                stats["failed"] += 1
        except Exception as e:
            print(f"  [ERROR] {url}: {e}")
            progress[yt_id] = f"error: {str(e)[:200]}"
            save_progress(progress)
            stats["failed"] += 1

    print(f"\nDONE: saved={stats['saved']}, duplicate={stats['duplicate']}, failed={stats['failed']}")


if __name__ == "__main__":
    main()
