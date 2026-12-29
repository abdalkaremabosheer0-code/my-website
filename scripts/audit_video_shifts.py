#!/usr/bin/env python3
"""
sayit. Video Shadowing Sync Shift Auditor (READ-ONLY)

Compares src/data/videos/*.json timestamps against YouTube's real audio-derived
auto-captions (ASR json3) and real video duration using yt-dlp.

STRICTLY READ-ONLY on src/data/videos/*.json — never edits any video file.
Writes a detailed report to `audit_shifts_report.json` in the project root
and caches fetched ASR data in `.cache_asr_audit/` so re-runs resume instantly.

Usage (from project root in Git Bash):
  python scripts/audit_video_shifts.py                   # 122 manual-caption + 12 edited videos (fastest, highest risk)
  python scripts/audit_video_shifts.py --scope uncached  # 184 videos not in .cache_json3
  python scripts/audit_video_shifts.py --scope all       # all 591 videos
  python scripts/audit_video_shifts.py --only how-we-see-color
  python scripts/audit_video_shifts.py --browser chrome  # or edge / none
"""

import argparse
import glob
import json
import re
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

VIDEOS_DIR = Path("src/data/videos")
CACHE_JSON3 = Path(".cache_json3")
ASR_CACHE_DIR = Path(".cache_asr_audit")
REPORT_PATH = Path("audit_shifts_report.json")

NON_SPEECH_RE = re.compile(r"\[[^\]]*\]|\([^)]*\)")
TOKEN_RE = re.compile(r"[a-z0-9]+")

EDITED_12 = {
    "brene-brown-on-empathy",
    "can-you-actually-boost-your-immune-system",
    "can-you-really-cook-alcohol-out-of-food",
    "history-through-the-eyes-of-the-potato",
    "how-special-relativity-makes-magnets-work",
    "how-to-get-people-to-listen-to-you",
    "how-your-muscular-system-works",
    "impossible-to-overcook-mushrooms",
    "magnetic-force-fundamental-forces",
    "the-secret-language-of-trees",
    "what-is-ollama-local-llms",
    "why-do-we-eat-raw-fish-but-not-raw-chicken",
}


def normalize_tokens(text: str) -> list[str]:
    cleaned = NON_SPEECH_RE.sub(" ", text or "")
    cleaned = cleaned.replace("\u2019", "'").replace("\u2018", "'").replace("'", "")
    return TOKEN_RE.findall(cleaned.lower())


def is_cached_auto(yt_id: str) -> bool | None:
    """Return True if .cache_json3/<yt_id>.json3 is auto-ASR, False if manual, None if missing."""
    p = CACHE_JSON3 / f"{yt_id}.json3"
    if not p.exists():
        return None
    try:
        raw = json.loads(p.read_text(encoding="utf-8"))
        for ev in raw.get("events", []):
            for seg in ev.get("segs") or []:
                if isinstance(seg.get("tOffsetMs"), (int, float)) and seg["tOffsetMs"] > 0:
                    return True
        return False
    except Exception:
        return None


def fetch_asr_and_duration(yt_id: str, browser: str | None, force: bool = False) -> dict:
    """Fetch YouTube auto-captions (ASR json3) + real duration via yt-dlp, cached in .cache_asr_audit/."""
    ASR_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    meta_cache = ASR_CACHE_DIR / f"{yt_id}.meta.json"
    asr_cache = ASR_CACHE_DIR / f"{yt_id}.asr.json3"

    if not force and meta_cache.exists():
        meta = json.loads(meta_cache.read_text(encoding="utf-8"))
        if asr_cache.exists() and asr_cache.stat().st_size > 100:
            return {"duration": meta.get("duration"), "asr_path": asr_cache, "err": None}
        if meta.get("err") and "429" not in meta["err"]:
            return {"duration": meta.get("duration"), "asr_path": None, "err": meta["err"]}

    url = f"https://www.youtube.com/watch?v={yt_id}"
    cookie_args = ["--cookies-from-browser", browser] if browser and browser.lower() != "none" else []

    with tempfile.TemporaryDirectory() as tmp:
        out_tpl = str(Path(tmp) / "%(id)s.%(ext)s")
        cmd = [
            sys.executable,
            "-m",
            "yt_dlp",
            "--skip-download",
            "--no-warnings",
            "--write-info-json",
            "--write-auto-subs",
            "--sub-lang",
            "en-orig,en,en-US,en-GB",
            "--sub-format",
            "json3",
            *cookie_args,
            "-o",
            out_tpl,
            url,
        ]
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
        except subprocess.TimeoutExpired:
            return {"duration": None, "asr_path": None, "err": "timeout"}

        # Read info.json for real duration
        duration = None
        info_files = glob.glob(str(Path(tmp) / "*.info.json"))
        if info_files:
            try:
                info = json.loads(Path(info_files[0]).read_text(encoding="utf-8"))
                duration = info.get("duration")
            except Exception:
                pass

        # Read ASR json3
        sub_files = sorted(glob.glob(str(Path(tmp) / "*.json3")))
        if sub_files:
            asr_cache.write_bytes(Path(sub_files[0]).read_bytes())
            meta_cache.write_text(json.dumps({"duration": duration, "err": None}), encoding="utf-8")
            return {"duration": duration, "asr_path": asr_cache, "err": None}

        stderr = (proc.stderr or "").strip()
        err = "no auto-subs"
        low = stderr.lower()
        if "429" in low or "too many requests" in low:
            err = "HTTP 429 rate-limited"
        elif "sign in" in low or "bot" in low:
            err = "bot/sign-in check"
        elif "private" in low or "unavailable" in low:
            err = "video unavailable"

        if "429" not in err:
            meta_cache.write_text(json.dumps({"duration": duration, "err": err}), encoding="utf-8")
        return {"duration": duration, "asr_path": None, "err": err}


def extract_asr_words(asr_path: Path) -> list[tuple[str, float]]:
    raw = json.loads(asr_path.read_text(encoding="utf-8"))
    words: list[tuple[str, float]] = []
    for ev in raw.get("events", []):
        segs = ev.get("segs")
        if not segs:
            continue
        base = (ev.get("tStartMs") or 0) / 1000.0
        for seg in segs:
            t = base + ((seg.get("tOffsetMs") or 0) / 1000.0)
            for tok in normalize_tokens(seg.get("utf8") or ""):
                words.append((tok, t))
    return words


def find_line_offset(line: dict, asr_words: list[tuple[str, float]], window: float = 60.0) -> float | None:
    toks = normalize_tokens(line.get("en") or "")
    if len(toks) < 4:
        return None
    probe = toks[: min(6, len(toks))]
    p_len = len(probe)
    l_start = float(line.get("start") or 0)

    best_score = 0
    best_t = None
    best_dist = 1e9

    for i in range(0, len(asr_words) - p_len + 1):
        t = asr_words[i][1]
        dist = abs(t - l_start)
        if dist > window:
            continue
        hits = 0
        for j in range(p_len):
            if asr_words[i + j][0] == probe[j]:
                hits += 1
        if hits > best_score or (hits == best_score and dist < best_dist):
            best_score = hits
            best_t = t
            best_dist = dist

    min_hits = max(3, int((p_len * 0.75) + 0.999))
    if best_score >= min_hits and best_t is not None:
        return round(l_start - best_t, 2)
    return None


def select_files(scope: str, only: str | None) -> list[Path]:
    all_files = sorted(VIDEOS_DIR.glob("*.json"))
    if only:
        slug = only.removesuffix(".json")
        return [p for p in all_files if p.stem == slug]
    if scope == "all":
        return all_files

    out = []
    for p in all_files:
        d = json.loads(p.read_text(encoding="utf-8"))
        yt_id = d.get("ytId", "")
        auto_state = is_cached_auto(yt_id)
        if scope == "manual":
            if auto_state is False or p.stem in EDITED_12:
                out.append(p)
        elif scope == "uncached":
            if auto_state is None:
                out.append(p)
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description="Read-only Video Shadowing sync shift auditor")
    parser.add_argument("--scope", choices=["manual", "uncached", "all"], default="manual")
    parser.add_argument("--only", help="Audit a single video slug (without .json)")
    parser.add_argument("--browser", default="firefox", help="Browser for yt-dlp cookies (firefox/chrome/edge/none)")
    parser.add_argument("--sleep", type=float, default=0.35, help="Delay between network fetches (seconds)")
    parser.add_argument("--threshold", type=float, default=1.5, help="Flag shift threshold in seconds (default 1.5)")
    parser.add_argument("--force", action="store_true", help="Ignore .cache_asr_audit and re-fetch")
    args = parser.parse_args()

    targets = select_files(args.scope, args.only)
    print(f"[READ-ONLY AUDIT] Scope={args.scope} | Videos={len(targets)} | Browser={args.browser}")
    print("-" * 78)

    results = []
    flagged = []
    errors = []

    for idx, p in enumerate(targets, 1):
        d = json.loads(p.read_text(encoding="utf-8"))
        yt_id = d.get("ytId", "")
        lines = d.get("lines") or []
        n = len(lines)
        last_end = float(lines[-1]["end"]) if n else 0.0
        first_start = float(lines[0]["start"]) if n else 0.0

        was_cached = (ASR_CACHE_DIR / f"{yt_id}.meta.json").exists() and not args.force
        res = fetch_asr_and_duration(yt_id, args.browser, force=args.force)
        if not was_cached and args.sleep > 0:
            time.sleep(args.sleep)

        real_dur = res["duration"]
        over_dur = round(last_end - real_dur, 2) if (real_dur and last_end > real_dur + 1.5) else 0.0

        if res["err"] or not res["asr_path"]:
            rec = {
                "slug": p.stem,
                "ytId": yt_id,
                "title": d.get("title", ""),
                "credit": d.get("credit", ""),
                "err": res["err"],
                "realDuration": real_dur,
                "lastEnd": last_end,
                "overDuration": over_dur,
            }
            errors.append(rec)
            results.append(rec)
            print(f"[{idx:>3}/{len(targets)}] ERR   {p.stem} ({res['err']})")
            if res["err"] == "HTTP 429 rate-limited":
                print("  -> Rate limited by YouTube. Stopping early; re-run later to resume from cache.")
                break
            continue

        asr_words = extract_asr_words(res["asr_path"])
        head_idx = [i for i in [0, 1, 2, 3, 4] if i < n]
        mid_idx = [i for i in [int(n * 0.25), int(n * 0.5), int(n * 0.75)] if 0 <= i < n]
        tail_idx = [i for i in [n - 4, n - 3, n - 2, n - 1] if 0 <= i < n]

        head_offs = [o for i in head_idx if (o := find_line_offset(lines[i], asr_words)) is not None]
        mid_offs = [o for i in mid_idx if (o := find_line_offset(lines[i], asr_words)) is not None]
        tail_offs = [o for i in tail_idx if (o := find_line_offset(lines[i], asr_words)) is not None]
        all_offs = head_offs + mid_offs + tail_offs

        med_all = round(statistics.median(all_offs), 2) if all_offs else None
        med_head = round(statistics.median(head_offs), 2) if head_offs else None
        med_tail = round(statistics.median(tail_offs), 2) if tail_offs else None
        drift = round(med_tail - med_head, 2) if (med_head is not None and med_tail is not None) else None

        is_shifted = med_all is not None and abs(med_all) >= args.threshold
        is_drifting = drift is not None and abs(drift) >= 2.5
        is_over = over_dur > 1.5

        rec = {
            "slug": p.stem,
            "ytId": yt_id,
            "title": d.get("title", ""),
            "credit": d.get("credit", ""),
            "firstStart": first_start,
            "lastEnd": last_end,
            "jsonDurationSec": d.get("durationSec"),
            "realDuration": real_dur,
            "medianOffset": med_all,
            "headOffset": med_head,
            "tailOffset": med_tail,
            "drift": drift,
            "matchedLines": len(all_offs),
            "overDuration": over_dur,
            "flagged": bool(is_shifted or is_drifting or is_over),
        }
        results.append(rec)

        if rec["flagged"]:
            flagged.append(rec)
            sign = "+" if (med_all or 0) > 0 else ""
            print(
                f"[{idx:>3}/{len(targets)}] SHIFT {p.stem} | "
                f"med={sign}{med_all}s (head={med_head}s, tail={med_tail}s, hits={len(all_offs)}) | "
                f"end={last_end}s / yt={real_dur}s"
            )
        else:
            print(f"[{idx:>3}/{len(targets)}] OK    {p.stem} (med={med_all}s, hits={len(all_offs)})")

    report = {
        "scope": args.scope,
        "thresholdSec": args.threshold,
        "totalChecked": len(results),
        "flaggedCount": len(flagged),
        "errorCount": len(errors),
        "flagged": sorted(flagged, key=lambda r: abs(r.get("medianOffset") or 0), reverse=True),
        "errors": errors,
        "allResults": results,
    }
    REPORT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print("\n" + "=" * 78)
    print(f"DONE (READ-ONLY). Checked: {len(results)} | Flagged: {len(flagged)} | Errors: {len(errors)}")
    print(f"Full report saved to: {REPORT_PATH}")
    if flagged:
        print("\nFLAGGED VIDEOS:")
        for r in report["flagged"]:
            sign = "+" if (r["medianOffset"] or 0) > 0 else ""
            print(
                f"  - {r['slug']} | offset={sign}{r['medianOffset']}s "
                f"(head={r['headOffset']}s, tail={r['tailOffset']}s) | "
                f"end={r['lastEnd']}s / yt={r['realDuration']}s | {r['title']}"
            )


if __name__ == "__main__":
    main()
