#!/usr/bin/env python3
"""
sayit. Local YouTube -> Clean SRT Transcriber (faster-whisper + PyAV, zero ffmpeg)

Generates high-accuracy, tightly timed English SRT files for Video Shadowing
with NO 30-minute cutoff, NO daily limit, and NO silence-stretched timestamps.

Usage (from project root in Git Bash):
  PYTHONUTF8=1 python -u scripts/transcribe_yt_srt.py "https://youtu.be/4GMTBVa3p3c"
  PYTHONUTF8=1 python -u scripts/transcribe_yt_srt.py 4GMTBVa3p3c --model small.en
  PYTHONUTF8=1 python -u scripts/transcribe_yt_srt.py 4GMTBVa3p3c --model medium.en
  PYTHONUTF8=1 python -u scripts/transcribe_yt_srt.py 4GMTBVa3p3c -o srt_outputs/taiwan_whisper.srt
"""

import argparse
import glob
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import numpy as np

OUTPUT_DIR = Path("srt_outputs")
YT_ID_RE = re.compile(r"(?:v=|youtu\.be/|shorts/|embed/)([A-Za-z0-9_-]{11})")
RAW_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
SENTENCE_END_RE = re.compile(r'[.?!]["\')\]]*$')
CLAUSE_END_RE = re.compile(r'[,;:—–]["\')\]]*$')


def extract_yt_id(source: str) -> str:
    s = source.strip()
    if RAW_ID_RE.match(s):
        return s
    m = YT_ID_RE.search(s)
    if m:
        return m.group(1)
    raise ValueError(f"Could not extract YouTube video ID from: {source}")


def slugify(text: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "-", (text or "").strip().lower()).strip("-")
    return s[:80] or "transcript"


def fmt_srt_time(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000)))
    h = ms_total // 3_600_000
    m = (ms_total % 3_600_000) // 60_000
    s = (ms_total % 60_000) // 1000
    ms = ms_total % 1000
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def atomic_write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    tmp_path.write_text(content, encoding="utf-8")
    os.replace(tmp_path, path)


def download_audio(yt_id: str, tmp_dir: str, browser: str | None) -> tuple[str, str, float | None, str | None]:
    """Download original English audio via yt-dlp. Returns (audio_path, title, duration, auto_prompt)."""
    url = f"https://www.youtube.com/watch?v={yt_id}"
    out_tpl = os.path.join(tmp_dir, f"{yt_id}.%(ext)s")
    cookie_args = ["--cookies-from-browser", browser] if browser and browser.lower() != "none" else []

    fmt = "ba[abr<=128][language^=en]/ba[language^=en]/ba[abr<=128]/ba"
    cmd = [
        sys.executable,
        "-m",
        "yt_dlp",
        "-q",
        "--no-warnings",
        "--no-playlist",
        "--write-info-json",
        "-f",
        fmt,
        *cookie_args,
        "-o",
        out_tpl,
        url,
    ]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    stderr = (r.stderr or r.stdout or "").strip()

    title = yt_id
    duration = None
    chapters: list[str] = []
    info_files = glob.glob(os.path.join(tmp_dir, f"{yt_id}*.info.json"))
    if info_files:
        try:
            info = json.loads(Path(info_files[0]).read_text(encoding="utf-8"))
            title = info.get("title") or yt_id
            duration = info.get("duration")
            for ch in info.get("chapters") or []:
                ch_title = (ch.get("title") or "").strip()
                if ch_title and ch_title not in chapters:
                    chapters.append(ch_title)
        except Exception:
            pass

    auto_prompt = title
    if chapters:
        auto_prompt = f"{title}. Chapters: {', '.join(chapters[:12])}."
    auto_prompt = auto_prompt[:240].strip()

    audio_matches = [
        m
        for m in glob.glob(os.path.join(tmp_dir, f"{yt_id}.*"))
        if not m.endswith(".part") and not m.endswith(".info.json")
    ]
    if r.returncode == 0 and audio_matches:
        return audio_matches[0], title, duration, auto_prompt

    last_line = stderr.splitlines()[-1][:200] if stderr.splitlines() else "yt_dlp download failed"
    raise RuntimeError(last_line)


def decode_audio_16k(audio_path: str) -> tuple[np.ndarray, float]:
    """Decode audio to 16kHz mono float32 via PyAV (zero ffmpeg needed)."""
    import av

    resampler = av.AudioResampler(format="fltp", layout="mono", rate=16000)
    chunks = []
    with av.open(audio_path) as container:
        stream = next((s for s in container.streams if s.type == "audio"), None)
        if stream is None:
            raise RuntimeError("No audio stream found")
        for frame in container.decode(stream):
            for rf in resampler.resample(frame):
                arr = rf.to_ndarray()
                if arr.ndim > 1:
                    arr = arr[0]
                chunks.append(arr.astype(np.float32, copy=False))
        for rf in resampler.resample(None):
            arr = rf.to_ndarray()
            if arr.ndim > 1:
                arr = arr[0]
            chunks.append(arr.astype(np.float32, copy=False))

    if not chunks:
        raise RuntimeError("Empty decoded audio")
    audio_np = np.concatenate(chunks)
    return audio_np, round(len(audio_np) / 16000.0, 2)


def group_words_into_cues(
    words: list[tuple[float, float, str]],
    max_words: int = 14,
    max_dur: float = 5.5,
    pause_gap: float = 0.65,
) -> list[tuple[float, float, str]]:
    """
    Build clean, natural shadowing cues from word-level timestamps:
    - Exact speech start/end (never stretches across silence)
    - Prefers breaking on sentence endings, natural pauses, and clauses
    - Keeps cues concise and easy to shadow
    """
    cues: list[tuple[float, float, str]] = []
    buf: list[tuple[float, float, str]] = []

    def flush() -> None:
        nonlocal buf
        if not buf:
            return
        start = buf[0][0]
        end = max(buf[-1][1], start + 0.15)
        text = " ".join(w[2] for w in buf).strip()
        text = re.sub(r"\s+([.,?!;:])", r"\1", text)
        text = re.sub(r"([A-Za-z0-9])\s+-([A-Za-z0-9])", r"\1-\2", text)
        text = re.sub(r"\s+(['\u2019](?:s|t|re|ve|ll|d|m)\b)", r"\1", text)
        text = re.sub(r"\s{2,}", " ", text).strip()
        if text:
            cues.append((start, end, text))
        buf = []

    for i, (w_start, w_end, w_text) in enumerate(words):
        if buf:
            gap = w_start - buf[-1][1]
            cur_dur = w_end - buf[0][0]
            if gap >= pause_gap or len(buf) >= max_words or cur_dur >= max_dur:
                flush()

        buf.append((w_start, w_end, w_text))

        cur_dur = buf[-1][1] - buf[0][0]
        next_gap = (words[i + 1][0] - w_end) if i + 1 < len(words) else 999.0

        # Break cleanly at sentence end
        if SENTENCE_END_RE.search(w_text) and (len(buf) >= 3 or cur_dur >= 1.2 or next_gap >= 0.35):
            flush()
        # Break at clause boundary when cue is already substantial
        elif CLAUSE_END_RE.search(w_text) and (len(buf) >= 9 or cur_dur >= 3.6):
            flush()

    flush()

    # Clamp any tiny overlap so cue[i].end <= cue[i+1].start
    cleaned: list[tuple[float, float, str]] = []
    for idx, (s, e, t) in enumerate(cues):
        if idx + 1 < len(cues) and e > cues[idx + 1][0]:
            e = max(s + 0.1, cues[idx + 1][0] - 0.01)
        cleaned.append((s, e, t))
    return cleaned


def build_srt(cues: list[tuple[float, float, str]]) -> str:
    blocks = []
    for idx, (s, e, text) in enumerate(cues, start=1):
        blocks.append(f"{idx}\n{fmt_srt_time(s)} --> {fmt_srt_time(e)}\n{text}")
    return "\n\n".join(blocks) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description="Transcribe YouTube video to clean SRT via faster-whisper")
    parser.add_argument("source", help="YouTube URL or 11-char video ID (or local audio path with --local)")
    parser.add_argument("--local", action="store_true", help="Treat source as a local audio/video file")
    parser.add_argument("--model", default="small.en", help="Whisper model (default: small.en; also medium.en, large-v3-turbo)")
    parser.add_argument("--browser", default="firefox", help="Browser for yt-dlp cookies (default: firefox; use 'none' to disable)")
    parser.add_argument("--beam", type=int, default=5, help="Beam size for accuracy (default: 5)")
    parser.add_argument("--prompt", default=None, help="Optional initial_prompt with domain terms/names (overrides auto-prompt)")
    parser.add_argument("--no-auto-prompt", action="store_true", help="Disable automatic title/chapters initial_prompt")
    parser.add_argument("-o", "--output", default=None, help="Output .srt file path")
    args = parser.parse_args()

    t0 = time.time()
    auto_prompt = None

    with tempfile.TemporaryDirectory(prefix="sayit_srt_") as tmp_dir:
        if args.local:
            audio_path = args.source
            title = Path(audio_path).stem
            yt_id = title
            print(f"[1/3] Using local audio: {audio_path}")
        else:
            yt_id = extract_yt_id(args.source)
            print(f"[1/3] Downloading English audio for {yt_id} (browser={args.browser})...")
            audio_path, title, _, auto_prompt = download_audio(yt_id, tmp_dir, args.browser)
            print(f"      Title: {title}")

        print("[2/3] Decoding audio to 16kHz mono via PyAV...")
        audio_np, audio_dur = decode_audio_16k(audio_path)
        print(f"      Audio duration: {int(audio_dur // 60)}:{int(audio_dur % 60):02d} ({audio_dur:.1f}s)")

    active_prompt = args.prompt if args.prompt is not None else (None if args.no_auto_prompt else auto_prompt)
    if active_prompt:
        print(f"      Prompt: {active_prompt}")

    print(f"[3/3] Loading faster-whisper '{args.model}' (int8 CPU, beam={args.beam}) and transcribing...")
    from faster_whisper import WhisperModel

    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    segments, _ = model.transcribe(
        audio_np,
        language="en",
        word_timestamps=True,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 400},
        beam_size=args.beam,
        condition_on_previous_text=True,
        hallucination_silence_threshold=2.0,
        initial_prompt=active_prompt,
    )

    words: list[tuple[float, float, str]] = []
    last_pct_printed = -10
    for seg in segments:
        for w in seg.words or []:
            tok = (w.word or "").strip()
            if tok:
                words.append((float(w.start), float(w.end), tok))
        pct = int(min(100, (seg.end / max(audio_dur, 1.0)) * 100))
        if pct >= last_pct_printed + 10:
            last_pct_printed = (pct // 10) * 10
            print(f"      Progress: {pct:3d}% ({int(seg.end // 60):02d}:{int(seg.end % 60):02d} / {int(audio_dur // 60):02d}:{int(audio_dur % 60):02d})")

    if last_pct_printed < 100:
        print(f"      Progress: 100% ({int(audio_dur // 60):02d}:{int(audio_dur % 60):02d} / {int(audio_dur // 60):02d}:{int(audio_dur % 60):02d})")

    cues = group_words_into_cues(words)
    srt_text = build_srt(cues)

    if args.output:
        out_path = Path(args.output)
    else:
        safe_name = f"{slugify(title)}__{args.model.replace('.', '_')}.srt"
        out_path = OUTPUT_DIR / safe_name

    atomic_write_text(out_path, srt_text)
    elapsed = time.time() - t0
    print("-" * 72)
    print(f"DONE in {elapsed:.1f}s ({elapsed / 60:.1f} min)")
    print(f"Cues   : {len(cues)}")
    print(f"Words  : {len(words)}")
    print(f"Range  : {fmt_srt_time(cues[0][0])} --> {fmt_srt_time(cues[-1][1])}" if cues else "Range  : empty")
    print(f"Saved  : {out_path}")


if __name__ == "__main__":
    main()
