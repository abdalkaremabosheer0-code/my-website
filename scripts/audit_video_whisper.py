#!/usr/bin/env python3
"""
sayit. Video Shadowing Whisper Audio Shift Auditor (READ-ONLY)

Audits the `no auto-subs` videos from `audit_shifts_report.json` by downloading
bestaudio via `python -m yt_dlp`, decoding the opening 50-85s to 16kHz mono via
PyAV (zero ffmpeg needed), transcribing with `faster-whisper` (`base.en`), and
measuring the exact median timing offset (`json_start - real_audio_start`).

STRICTLY READ-ONLY on src/data/videos/*.json — never edits any video file.
Writes report to `audit_whisper_report.json` and caches Whisper words in
`.cache_asr_audit/<ytId>.whisper.json` so re-runs resume instantly.

Usage (from project root in Git Bash):
  python scripts/audit_video_whisper.py
  python scripts/audit_video_whisper.py --model small.en
  python scripts/audit_video_whisper.py --only can-you-actually-boost-your-immune-system
"""

import argparse
import glob
import json
import os
import re
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import numpy as np

VIDEOS_DIR = Path("src/data/videos")
ASR_REPORT = Path("audit_shifts_report.json")
WHISPER_CACHE = Path(".cache_asr_audit")
WHISPER_REPORT = Path("audit_whisper_report.json")

NON_SPEECH_RE = re.compile(r"\[[^\]]*\]|\([^)]*\)")
TOKEN_RE = re.compile(r"[a-z0-9]+")


def normalize_tokens(text: str) -> list[str]:
    cleaned = NON_SPEECH_RE.sub(" ", text or "")
    cleaned = cleaned.replace("\u2019", "'").replace("\u2018", "'").replace("'", "")
    return TOKEN_RE.findall(cleaned.lower())


def download_audio(yt_id: str, tmp_dir: str, browser: str | None) -> str:
    url = f"https://www.youtube.com/watch?v={yt_id}"
    out_tpl = os.path.join(tmp_dir, f"{yt_id}.%(ext)s")
    cookie_args = ["--cookies-from-browser", browser] if browser and browser.lower() != "none" else []
    cmd = [
        sys.executable,
        "-m",
        "yt_dlp",
        "-q",
        "--no-warnings",
        "--no-playlist",
        "-f",
        "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio",
        *cookie_args,
        "-o",
        out_tpl,
        url,
    ]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=90)
    matches = [m for m in glob.glob(os.path.join(tmp_dir, f"{yt_id}.*")) if not m.endswith(".part")]
    if r.returncode == 0 and matches:
        return matches[0]
    err = (r.stderr or r.stdout or "yt_dlp failed").strip().splitlines()
    raise RuntimeError(err[-1][:140] if err else "yt_dlp failed")


def decode_audio_16k(audio_path: str, max_sec: float = 65.0) -> np.ndarray:
    import av

    resampler = av.AudioResampler(format="fltp", layout="mono", rate=16000)
    chunks = []
    max_samples = int(max_sec * 16000)
    total = 0
    with av.open(audio_path) as container:
        stream = next((s for s in container.streams if s.type == "audio"), None)
        if stream is None:
            raise RuntimeError("No audio stream found")
        for frame in container.decode(stream):
            for rf in resampler.resample(frame):
                arr = rf.to_ndarray()
                if arr.ndim > 1:
                    arr = arr[0]
                arr = arr.astype(np.float32, copy=False)
                chunks.append(arr)
                total += arr.shape[0]
            if total >= max_samples:
                break
        for rf in resampler.resample(None):
            arr = rf.to_ndarray()
            if arr.ndim > 1:
                arr = arr[0]
            chunks.append(arr.astype(np.float32, copy=False))
    if not chunks:
        raise RuntimeError("Empty decoded audio")
    return np.concatenate(chunks)[:max_samples]


def build_prompt(lines: list[dict], max_chars: int = 400) -> str:
    parts = []
    total = 0
    for ln in lines[:12]:
        t = (ln.get("en") or "").strip()
        if not t:
            continue
        if total + len(t) + 2 > max_chars:
            break
        parts.append(t)
        total += len(t) + 2
    return " ".join(parts)


def transcribe_opening(model, audio_path: str, max_sec: float, prompt: str) -> list[list]:
    audio_np = decode_audio_16k(audio_path, max_sec=max_sec)
    segments, _ = model.transcribe(
        audio_np,
        language="en",
        word_timestamps=True,
        vad_filter=False,
        beam_size=2,
        condition_on_previous_text=False,
        initial_prompt=prompt or None,
    )
    words: list[list] = []
    for seg in segments:
        if seg.start > max_sec:
            break
        for w in seg.words or []:
            if w.start > max_sec:
                break
            for tok in normalize_tokens(w.word or ""):
                words.append([tok, round(float(w.start), 2)])
    return words


def find_line_offset(line: dict, words: list[list], window: float = 45.0) -> float | None:
    toks = normalize_tokens(line.get("en") or "")
    if len(toks) < 4:
        return None
    probe = toks[: min(6, len(toks))]
    p_len = len(probe)
    l_start = float(line.get("start") or 0)

    best_score = 0
    best_t = None
    best_dist = 1e9

    for i in range(0, len(words) - p_len + 1):
        t = float(words[i][1])
        dist = abs(t - l_start)
        if dist > window:
            continue
        hits = 0
        for j in range(p_len):
            if words[i + j][0] == probe[j]:
                hits += 1
        if hits > best_score or (hits == best_score and dist < best_dist):
            best_score = hits
            best_t = t
            best_dist = dist

    min_hits = max(3, int((p_len * 0.75) + 0.999))
    if best_score >= min_hits and best_t is not None:
        return round(l_start - best_t, 2)
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description="Read-only Whisper audio shift auditor for no-auto-subs videos")
    parser.add_argument("--only", help="Audit a single slug (without .json)")
    parser.add_argument("--browser", default="firefox", help="Browser for yt-dlp cookies (firefox/chrome/edge/none)")
    parser.add_argument("--model", default="base.en", help="faster-whisper model (default: base.en)")
    parser.add_argument("--threshold", type=float, default=1.2, help="Flag threshold in seconds (default: 1.2)")
    parser.add_argument("--sleep", type=float, default=0.4, help="Delay between downloads (seconds)")
    parser.add_argument("--force", action="store_true", help="Ignore cached Whisper results")
    args = parser.parse_args()

    if args.only:
        slugs = [args.only.removesuffix(".json")]
    else:
        if not ASR_REPORT.exists():
            print(f"ERROR: {ASR_REPORT} not found. Run audit_video_shifts.py first.")
            sys.exit(1)
        prev = json.loads(ASR_REPORT.read_text(encoding="utf-8"))
        slugs = [e["slug"] for e in prev.get("errors", []) if e.get("slug")]

    print(f"[READ-ONLY WHISPER AUDIT] Videos={len(slugs)} | Model={args.model} | Threshold={args.threshold}s")
    print("-" * 78)

    WHISPER_CACHE.mkdir(parents=True, exist_ok=True)
    model = None

    results = []
    flagged = []
    errors = []

    for idx, slug in enumerate(slugs, 1):
        p = VIDEOS_DIR / f"{slug}.json"
        if not p.exists():
            continue
        d = json.loads(p.read_text(encoding="utf-8"))
        yt_id = d.get("ytId", "")
        lines = d.get("lines") or []
        if not lines:
            continue

        cache_file = WHISPER_CACHE / f"{yt_id}.whisper.json"
        words = None

        if not args.force and cache_file.exists():
            try:
                words = json.loads(cache_file.read_text(encoding="utf-8"))
            except Exception:
                words = None

        if words is None:
            if model is None:
                from faster_whisper import WhisperModel

                print(f"Loading faster-whisper model '{args.model}'...")
                model = WhisperModel(args.model, device="cpu", compute_type="int8")

            target_idx = min(6, len(lines) - 1)
            max_sec = min(85.0, max(50.0, float(lines[target_idx]["end"]) + 20.0))
            try:
                with tempfile.TemporaryDirectory() as tmp:
                    audio_path = download_audio(yt_id, tmp, args.browser)
                    prompt = build_prompt(lines)
                    words = transcribe_opening(model, audio_path, max_sec=max_sec, prompt=prompt)
                cache_file.write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")
                if args.sleep > 0:
                    time.sleep(args.sleep)
            except Exception as exc:
                err_msg = str(exc)
                errors.append({"slug": slug, "ytId": yt_id, "title": d.get("title", ""), "err": err_msg})
                print(f"[{idx:>2}/{len(slugs)}] ERR   {slug} ({err_msg})")
                if "429" in err_msg:
                    print("  -> Rate limited. Re-run later to resume from cache.")
                    break
                continue

        sample_lines = lines[: min(8, len(lines))]
        offsets = []
        for ln in sample_lines:
            off = find_line_offset(ln, words)
            if off is not None:
                offsets.append(off)

        med = round(statistics.median(offsets), 2) if offsets else None
        is_flagged = med is not None and abs(med) >= args.threshold

        rec = {
            "slug": slug,
            "ytId": yt_id,
            "title": d.get("title", ""),
            "credit": d.get("credit", ""),
            "firstStart": lines[0]["start"],
            "medianOffset": med,
            "matchedLines": len(offsets),
            "offsets": offsets,
            "flagged": bool(is_flagged),
        }
        results.append(rec)

        if is_flagged:
            flagged.append(rec)
            sign = "+" if med > 0 else ""
            print(
                f"[{idx:>2}/{len(slugs)}] SHIFT {slug} | "
                f"offset={sign}{med}s (hits={len(offsets)}, offs={offsets}) | {d.get('title', '')}"
            )
        elif med is None:
            print(f"[{idx:>2}/{len(slugs)}] WARN  {slug} (no line match in opening audio)")
        else:
            print(f"[{idx:>2}/{len(slugs)}] OK    {slug} (offset={med}s, hits={len(offsets)})")

    report = {
        "model": args.model,
        "thresholdSec": args.threshold,
        "totalChecked": len(results),
        "flaggedCount": len(flagged),
        "errorCount": len(errors),
        "flagged": sorted(flagged, key=lambda r: abs(r.get("medianOffset") or 0), reverse=True),
        "errors": errors,
        "allResults": results,
    }
    WHISPER_REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print("\n" + "=" * 78)
    print(f"DONE (READ-ONLY). Checked: {len(results)} | Flagged: {len(flagged)} | Errors: {len(errors)}")
    print(f"Full report saved to: {WHISPER_REPORT}")
    if flagged:
        print("\nFLAGGED VIDEOS:")
        for r in report["flagged"]:
            sign = "+" if (r["medianOffset"] or 0) > 0 else ""
            print(f"  - {r['slug']} | offset={sign}{r['medianOffset']}s (hits={r['matchedLines']}) | {r['title']}")


if __name__ == "__main__":
    main()
