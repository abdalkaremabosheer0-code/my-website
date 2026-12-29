#!/usr/bin/env python3
"""
sayit. Word-Level Subtitle Synchronizer (yt-dlp json3 -> src/data/videos/*.json)

Pulls YouTube word-level timestamps (json3, ~40ms precision) via `python -m yt_dlp`,
aligns every line's `start` and `end` to the exact spoken first/last word while
preserving real pauses and strictly leaving all text, Arabic translations, notes,
words[], and UI/CSS untouched.

Usage (from project root in Git Bash):
  python scripts/sync_word_level.py --only why-is-being-scared-so-fun --dry-run
  python scripts/sync_word_level.py --only why-is-being-scared-so-fun
  python scripts/sync_word_level.py --dry-run
  python scripts/sync_word_level.py
"""

import argparse
import copy
import datetime
import difflib
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

VIDEOS_DIR = Path("src/data/videos")
CACHE_DIR = Path(".cache_json3")

NON_SPEECH_RE = re.compile(r"\[[^\]]*\]|\([^)]*\)")
TOKEN_RE = re.compile(r"[a-z0-9]+")


def normalize_tokens(text: str) -> list[str]:
    """Normalize English text into lowercase alphanumeric tokens for alignment."""
    cleaned = NON_SPEECH_RE.sub(" ", text or "")
    cleaned = cleaned.replace("’", "'").replace("'", "")
    return TOKEN_RE.findall(cleaned.lower())


def _short_ytdlp_err(stderr_text: str) -> str:
    """Extract a concise human-readable reason from yt-dlp stderr."""
    low = (stderr_text or "").lower()
    if "429" in low or "too many requests" in low:
        return "HTTP 429 rate-limited"
    if "sign in to confirm" in low or "bot" in low:
        return "bot/sign-in check"
    if "private video" in low:
        return "private video"
    if "video unavailable" in low:
        return "video unavailable"
    lines = [ln.strip() for ln in (stderr_text or "").splitlines() if ln.strip()]
    if lines:
        return lines[-1][:90]
    return "no json3 subtitles available"


def fetch_json3(
    yt_id: str,
    cache_dir: Path,
    force: bool = False,
    browser: str | None = "firefox",
) -> tuple[Path | None, str]:
    """Download YouTube json3 subtitles (preferring auto-subs for word-level tOffsetMs)."""
    cache_dir.mkdir(parents=True, exist_ok=True)
    cached = cache_dir / f"{yt_id}.json3"
    if cached.exists() and cached.stat().st_size > 100 and not force:
        return cached, ""

    url = f"https://www.youtube.com/watch?v={yt_id}"

    # Try auto-captions first (they contain true per-word tOffsetMs offsets),
    # then fall back to manual English captions.
    attempts = [
        ["--write-auto-subs", "--sub-lang", "en-orig,en,en-US,en-GB", "--sub-format", "json3"],
        ["--write-subs", "--sub-lang", "en,en-US,en-GB", "--sub-format", "json3"],
    ]
    cookie_args = ["--cookies-from-browser", browser] if browser else []
    last_err = "no json3 subtitles available"

    for extra_args in attempts:
        with tempfile.TemporaryDirectory() as tmp:
            out_tpl = str(Path(tmp) / "%(id)s.%(ext)s")
            cmd = [
                sys.executable,
                "-m",
                "yt_dlp",
                "--skip-download",
                "--no-warnings",
                *cookie_args,
                *extra_args,
                "-o",
                out_tpl,
                url,
            ]
            try:
                proc = subprocess.run(
                    cmd,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=60,
                    check=False,
                )
            except subprocess.TimeoutExpired:
                last_err = "timeout"
                continue

            if proc.stderr:
                last_err = _short_ytdlp_err(proc.stderr)

            found = sorted(Path(tmp).glob("*.json3"))
            if found:
                # Prefer a file that actually has tOffsetMs word timings if multiple exist
                best = found[0]
                for cand in found:
                    if "tOffsetMs" in cand.read_text(encoding="utf-8", errors="ignore"):
                        best = cand
                        break
                shutil.copy2(best, cached)
                return cached, ""

    return None, last_err


def parse_json3_words(json3_path: Path) -> tuple[list[dict], bool]:
    """
    Parse a YouTube json3 file into a flat monotonic list of word timing dicts:
      {"tok": str, "start": float, "end": float}
    Returns (words, has_word_offsets).
    """
    data = json.loads(json3_path.read_text(encoding="utf-8"))
    events = data.get("events", [])
    raw_words: list[dict] = []
    has_offsets = False

    for ev in events:
        segs = ev.get("segs")
        if not segs or "tStartMs" not in ev:
            continue
        ev_start_ms = ev["tStartMs"]
        ev_dur_ms = ev.get("dDurationMs", 0) or 0

        # Collect non-empty segments inside this event
        seg_items = []
        for seg in segs:
            txt = seg.get("utf8", "")
            if not txt or txt == "\n":
                continue
            off = seg.get("tOffsetMs")
            if off is not None:
                has_offsets = True
            seg_items.append((txt, off))

        if not seg_items:
            continue

        # Check if this event has explicit per-segment offsets
        ev_has_off = any(off is not None for _, off in seg_items)

        if ev_has_off:
            for idx, (txt, off) in enumerate(seg_items):
                toks = normalize_tokens(txt)
                if not toks:
                    continue
                w_start_ms = ev_start_ms + (off or 0)
                # Estimate end from next segment offset or event end
                next_ms = None
                for j in range(idx + 1, len(seg_items)):
                    if seg_items[j][1] is not None:
                        next_ms = ev_start_ms + seg_items[j][1]
                        break
                if next_ms is None:
                    next_ms = ev_start_ms + max(ev_dur_ms, (off or 0) + 280 * len(toks))
                span_ms = max(80 * len(toks), min(next_ms - w_start_ms, 1200 * len(toks)))
                step = span_ms / len(toks)
                for k, tok in enumerate(toks):
                    s = (w_start_ms + k * step) / 1000.0
                    e = (w_start_ms + (k + 1) * step) / 1000.0
                    raw_words.append({"tok": tok, "start": s, "end": e})
        else:
            full_txt = "".join(t for t, _ in seg_items)
            toks = normalize_tokens(full_txt)
            if not toks:
                continue
            dur_ms = ev_dur_ms if ev_dur_ms > 0 else 280 * len(toks)
            step = dur_ms / len(toks)
            for k, tok in enumerate(toks):
                s = (ev_start_ms + k * step) / 1000.0
                e = (ev_start_ms + (k + 1) * step) / 1000.0
                raw_words.append({"tok": tok, "start": s, "end": e})

    # Enforce monotonic word starts and reasonable word durations
    raw_words.sort(key=lambda w: w["start"])
    for i in range(len(raw_words)):
        if i + 1 < len(raw_words):
            nxt_s = raw_words[i + 1]["start"]
            if raw_words[i]["end"] > nxt_s:
                raw_words[i]["end"] = max(raw_words[i]["start"] + 0.05, nxt_s)
        # Cap absurdly long single-word durations (e.g. before a silence)
        if raw_words[i]["end"] - raw_words[i]["start"] > 1.2:
            raw_words[i]["end"] = raw_words[i]["start"] + 0.45

    return raw_words, has_offsets


def align_video_lines(
    video: dict, yt_words: list[dict], min_match: float = 0.65
) -> tuple[list[tuple[float, float]] | None, dict]:
    """
    Align every line in `video["lines"]` against `yt_words`.
    Returns (new_bounds, stats) where new_bounds is None if match < min_match.
    """
    lines = video.get("lines", [])
    dur_sec = float(video.get("durationSec") or 0)

    # Flatten all normalized tokens from video lines
    line_token_spans: list[tuple[int, int]] = []
    json_toks: list[str] = []
    for line in lines:
        s_idx = len(json_toks)
        toks = normalize_tokens(line.get("en", ""))
        json_toks.extend(toks)
        line_token_spans.append((s_idx, len(json_toks)))

    yt_toks = [w["tok"] for w in yt_words]
    if not json_toks or not yt_toks:
        return None, {"match_ratio": 0.0, "matched_words": 0, "total_words": len(json_toks)}

    sm = difflib.SequenceMatcher(None, json_toks, yt_toks, autojunk=False)
    # Map each json token index -> matched yt word index
    tok_to_yt: list[int | None] = [None] * len(json_toks)
    matched_count = 0
    for block in sm.get_matching_blocks():
        for offset in range(block.size):
            tok_to_yt[block.a + offset] = block.b + offset
            matched_count += 1

    match_ratio = matched_count / len(json_toks)
    stats = {
        "match_ratio": round(match_ratio, 4),
        "matched_words": matched_count,
        "total_words": len(json_toks),
    }
    if match_ratio < min_match:
        return None, stats

    # Build per-token estimated (start, end) by interpolating unmatched tokens smoothly
    tok_times: list[tuple[float, float] | None] = [None] * len(json_toks)
    for i, y_idx in enumerate(tok_to_yt):
        if y_idx is not None:
            tok_times[i] = (yt_words[y_idx]["start"], yt_words[y_idx]["end"])

    # Fill gaps between matched tokens
    n = len(json_toks)
    i = 0
    while i < n:
        if tok_times[i] is not None:
            i += 1
            continue
        j = i
        while j < n and tok_times[j] is None:
            j += 1
        gap_len = j - i
        left_end = tok_times[i - 1][1] if i > 0 else None
        right_start = tok_times[j][0] if j < n else None

        if left_end is not None and right_start is not None:
            avail = max(0.08 * gap_len, right_start - left_end)
            # If the gap includes a long pause, place unmatched tokens near their neighbor
            if avail > gap_len * 0.65:
                step = 0.28
                # Anchor to whichever side shares the same line
                for k in range(gap_len):
                    s = left_end + k * step
                    tok_times[i + k] = (s, s + step)
            else:
                step = avail / gap_len
                for k in range(gap_len):
                    s = left_end + k * step
                    tok_times[i + k] = (s, s + step)
        elif right_start is not None:
            step = 0.28
            base = max(0.0, right_start - gap_len * step)
            for k in range(gap_len):
                s = base + k * step
                tok_times[i + k] = (s, s + step)
        elif left_end is not None:
            step = 0.28
            for k in range(gap_len):
                s = left_end + k * step
                tok_times[i + k] = (s, s + step)
        else:
            for k in range(gap_len):
                tok_times[i + k] = (0.0, 0.3)
        i = j

    # Derive line-level (start, end)
    new_bounds: list[tuple[float, float]] = []
    for idx, (s_idx, e_idx) in enumerate(line_token_spans):
        old_s = float(lines[idx]["start"])
        old_e = float(lines[idx]["end"])
        if s_idx == e_idx:
            new_bounds.append((old_s, old_e))
            continue

        s = tok_times[s_idx][0]
        e = tok_times[e_idx - 1][1]

        # Small natural tail cushion (+0.08s) so the last syllable isn't clipped
        e = e + 0.08
        if dur_sec > 0:
            e = min(e, dur_sec)
        if e - s < 0.40:
            e = min(dur_sec if dur_sec > 0 else s + 0.40, s + 0.40)

        new_bounds.append((round(s, 2), round(e, 2)))

    # Enforce strict monotonicity & zero overlaps while preserving real silences
    for idx in range(len(new_bounds)):
        s, e = new_bounds[idx]
        if idx > 0:
            prev_s, prev_e = new_bounds[idx - 1]
            if s < prev_e:
                # Split overlap cleanly at the new line's start (or midpoint if tiny)
                if s - prev_s >= 0.40:
                    new_bounds[idx - 1] = (prev_s, round(s, 2))
                else:
                    s = prev_e
        if e <= s + 0.15:
            e = round(s + 0.40, 2)
        if dur_sec > 0 and e > dur_sec:
            e = round(dur_sec, 2)
            if s >= e:
                s = round(max(0.0, e - 0.40), 2)
        new_bounds[idx] = (round(s, 2), round(e, 2))

    # Compute shift statistics
    shifts = [
        abs(new_bounds[k][0] - float(lines[k]["start"])) for k in range(len(lines))
    ]
    stats["avg_shift_s"] = round(sum(shifts) / len(shifts), 3) if shifts else 0.0
    stats["max_shift_s"] = round(max(shifts), 3) if shifts else 0.0
    stats["lines_changed"] = sum(
        1
        for k in range(len(lines))
        if abs(new_bounds[k][0] - float(lines[k]["start"])) >= 0.05
        or abs(new_bounds[k][1] - float(lines[k]["end"])) >= 0.05
    )
    return new_bounds, stats


def verify_parity(before: dict, after: dict) -> None:
    """Assert that ONLY lines[i].start and lines[i].end changed."""
    b = copy.deepcopy(before)
    a = copy.deepcopy(after)
    assert len(b["lines"]) == len(a["lines"]), "Line count changed!"
    for line in b["lines"]:
        line.pop("start", None)
        line.pop("end", None)
    for line in a["lines"]:
        line.pop("start", None)
        line.pop("end", None)
    assert b == a, "Parity violation: non-timing fields were modified!"


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Synchronize sayit. video JSON timestamps to YouTube word-level json3."
    )
    parser.add_argument("--dry-run", action="store_true", help="Preview without modifying files.")
    parser.add_argument("--only", type=str, default="", help="Process only files matching substring/slug (comma-separated allowed).")
    parser.add_argument("--only-list", type=str, default="", help="Path to text file with one slug per line.")
    parser.add_argument("--browser", type=str, default="firefox", help="Browser for --cookies-from-browser (default: firefox; use 'none' to disable).")
    parser.add_argument("--no-backup", action="store_true", help="Skip creating videos_backup_* folder.")
    parser.add_argument("--min-match", type=float, default=0.65, help="Minimum word match ratio (default: 0.65).")
    parser.add_argument("--force-download", action="store_true", help="Re-download json3 even if cached.")
    parser.add_argument("--sleep", type=float, default=0.4, help="Seconds to pause between downloads (default: 0.4).")
    parser.add_argument("--videos-dir", type=str, default=str(VIDEOS_DIR), help="Path to videos folder.")
    parser.add_argument("--report", action="store_true", help="Write detailed sync_report.json.")
    args = parser.parse_args()

    videos_dir = Path(args.videos_dir)
    if not videos_dir.exists():
        print(f"ERROR: Videos directory not found: {videos_dir}")
        return 1

    # Verify yt_dlp is importable
    check = subprocess.run(
        [sys.executable, "-m", "yt_dlp", "--version"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    if check.returncode != 0:
        print("ERROR: yt_dlp is not installed for this Python. Run: pip install -U yt-dlp")
        return 1
    print(f"yt-dlp version: {check.stdout.strip()} | Python: {sys.version.split()[0]}")

    files = sorted(videos_dir.glob("*.json"))
    if args.only_list:
        list_path = Path(args.only_list)
        if not list_path.exists():
            print(f"ERROR: --only-list file not found: {list_path}")
            return 1
        wanted = {
            ln.strip().lower().replace(".json", "")
            for ln in list_path.read_text(encoding="utf-8").splitlines()
            if ln.strip() and not ln.strip().startswith("#")
        }
        files = [f for f in files if f.stem.lower() in wanted]
    elif args.only:
        needles = [s.strip().lower().replace(".json", "") for s in args.only.split(",") if s.strip()]
        files = [f for f in files if any(n in f.stem.lower() for n in needles)]

    if not files:
        print(f"No matching video JSON files found in {videos_dir}.")
        return 1

    # Create automatic backup when modifying files
    backup_dir = None
    if not args.dry_run and not args.no_backup:
        ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_dir = videos_dir.parent / f"videos_backup_{ts}"
        shutil.copytree(videos_dir, backup_dir)
        print(f"Backup created: {backup_dir}")

    mode_label = "DRY-RUN" if args.dry_run else "APPLY"
    print(f"\n[{mode_label}] Processing {len(files)} video(s)...\n")

    updated = 0
    skipped = 0
    failed = 0
    report_rows = []

    for idx, fpath in enumerate(files, 1):
        video = json.loads(fpath.read_text(encoding="utf-8"))
        yt_id = video.get("ytId", "")
        order = video.get("order", 0)
        prefix = f"[{idx:3d}/{len(files):3d}] #{order:<3d} {fpath.stem}"

        browser = None if args.browser.lower() == "none" else args.browser
        was_cached = (CACHE_DIR / f"{yt_id}.json3").exists() and not args.force_download
        json3_path, err_msg = fetch_json3(yt_id, CACHE_DIR, force=args.force_download, browser=browser)
        if not json3_path:
            print(f"{prefix:50s} | SKIP ({err_msg})")
            failed += 1
            report_rows.append({"file": fpath.name, "order": order, "status": "no_subtitles", "error": err_msg})
            if idx < len(files) and args.sleep > 0:
                time.sleep(args.sleep)
            continue

        yt_words, has_offsets = parse_json3_words(json3_path)
        new_bounds, stats = align_video_lines(video, yt_words, min_match=args.min_match)
        if new_bounds is None:
            print(
                f"{prefix:50s} | SKIP (low match {stats['match_ratio']*100:.1f}% < {args.min_match*100:.0f}%)"
            )
            skipped += 1
            report_rows.append({"file": fpath.name, "order": order, "status": "low_match", **stats})
            continue

        new_video = copy.deepcopy(video)
        for line, (ns, ne) in zip(new_video["lines"], new_bounds):
            line["start"] = ns
            line["end"] = ne

        verify_parity(video, new_video)

        if not args.dry_run:
            fpath.write_text(
                json.dumps(new_video, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )

        updated += 1
        prec = "word" if has_offsets else "cue "
        print(
            f"{prefix:50s} | OK ({prec}) | match={stats['match_ratio']*100:5.1f}% "
            f"| changed={stats['lines_changed']:3d}/{len(video['lines']):3d} "
            f"| avg={stats['avg_shift_s']:.2f}s max={stats['max_shift_s']:.2f}s"
        )
        report_rows.append(
            {"file": fpath.name, "order": order, "status": "updated", "precision": prec.strip(), **stats}
        )

        if not was_cached and idx < len(files) and args.sleep > 0:
            time.sleep(args.sleep)

    print("\n=== SUMMARY ===")
    print(f"Mode    : {mode_label}")
    print(f"Updated : {updated}")
    print(f"Skipped : {skipped} (low match)")
    print(f"Failed  : {failed} (no subtitles)")
    if backup_dir:
        print(f"Backup  : {backup_dir}")

    if args.report:
        Path("sync_report.json").write_text(
            json.dumps(report_rows, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print("Report  : sync_report.json")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())