#!/usr/bin/env python3
"""
sync_music_audio.py (v2) — Automatic Audio-to-LRC Offset Sync & Audit for sayit. Music Library.

Zero ffmpeg needed! Uses `python -m yt_dlp` to download bestaudio (.m4a/.webm),
decodes dynamically up to ~95-160s directly to 16kHz mono float32 via PyAV (PyAV 19+ safe),
primes `faster-whisper` with the song's own opening lyrics (`initial_prompt`, `beam_size=3`),
computes the exact median YouTube intro offset (Delta-t), and saves a persistent sync report
(`scripts/music_sync_report.json` + `scripts/music_sync_issues.txt`) so no song ever stays
out of sync silently.

Usage:
    python scripts/sync_music_audio.py --all --browser firefox --model small.en
    python scripts/sync_music_audio.py --only-unsynced --browser firefox --model small.en
    python scripts/sync_music_audio.py --retry-failed --browser firefox --model small.en
    python scripts/sync_music_audio.py --from 280 --browser firefox --model small.en
    python scripts/sync_music_audio.py harry-styles-falling --browser firefox --model small.en
    python scripts/sync_music_audio.py --manual harry-styles-falling -2.2
"""

import argparse
import datetime
import glob
import json
import os
import re
import shutil
import statistics
import subprocess
import sys
import tempfile

import numpy as np

MUSIC_DIR = os.path.join("src", "data", "music")
REPORT_JSON = os.path.join("scripts", "music_sync_report.json")
ISSUES_TXT = os.path.join("scripts", "music_sync_issues.txt")


def norm_words(text):
    text = text.lower().replace("'", "").replace("\u2019", "")
    return re.findall(r"[a-z0-9]+", text)


def load_report():
    if os.path.exists(REPORT_JSON):
        try:
            with open(REPORT_JSON, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}
    return {}


def save_report(report):
    os.makedirs(os.path.dirname(REPORT_JSON), exist_ok=True)
    with open(REPORT_JSON, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2, sort_keys=True)
        f.write("\n")

    issues = []
    for slug, info in sorted(report.items(), key=lambda kv: (kv[1].get("order", 9999), kv[0])):
        st = info.get("status", "")
        if st in ("SKIP", "FAIL", "DRIFT"):
            issues.append(
                f"#{info.get('order', 0):03d} {slug:42s} | {st:5s} | ytId={info.get('ytId', '')} | {info.get('detail', '')}"
            )
    with open(ISSUES_TXT, "w", encoding="utf-8") as f:
        if not issues:
            f.write("All tracked songs are synced cleanly (0 issues).\n")
        else:
            f.write(f"Unsynced / Flagged Songs ({len(issues)}):\n")
            for line in issues:
                f.write(line + "\n")


def shift_song_file(path, offset, dry_run=False):
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    lines = data.get("lines", [])
    for ln in lines:
        ln["start"] = round(max(0.0, ln["start"] + offset), 2)
        ln["end"] = round(max(ln["start"] + 0.3, ln["end"] + offset), 2)
    for i in range(len(lines) - 1):
        if lines[i]["end"] >= lines[i + 1]["start"]:
            lines[i]["end"] = round(
                max(lines[i]["start"] + 0.25, lines[i + 1]["start"] - 0.05), 2
            )
        else:
            gap = round(lines[i + 1]["start"] - lines[i]["end"], 2)
            if 0.25 < gap <= 6.5:
                lines[i]["end"] = round(lines[i + 1]["start"] - 0.10, 2)
    if not dry_run:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")


def download_audio(yt_id, tmp_dir, slug, browser=None):
    url = f"https://www.youtube.com/watch?v={yt_id}"
    out_tpl = os.path.join(tmp_dir, f"{slug}.%(ext)s")

    attempts = []
    if browser:
        attempts.append(["--cookies-from-browser", browser])
    attempts.append(["--extractor-args", "youtube:player_client=android,tv_embedded"])
    attempts.append(["--extractor-args", "youtube:player_client=ios,web"])
    attempts.append([])

    last_err = "yt_dlp failed"
    for extra in attempts:
        for old in glob.glob(os.path.join(tmp_dir, f"{slug}.*")):
            try:
                os.remove(old)
            except OSError:
                pass
        cmd = [
            sys.executable,
            "-m",
            "yt_dlp",
            "-q",
            "--no-warnings",
            "--no-playlist",
            "-f",
            "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio",
            *extra,
            "-o",
            out_tpl,
            url,
        ]
        r = subprocess.run(cmd, capture_output=True, text=True)
        matches = [
            m for m in glob.glob(os.path.join(tmp_dir, f"{slug}.*")) if not m.endswith(".part")
        ]
        if r.returncode == 0 and matches:
            return matches[0]
        err = (r.stderr or r.stdout or "").strip().splitlines()
        if err:
            last_err = err[-1][:160]
    raise RuntimeError(last_err)


def decode_audio_16k(audio_path, max_sec=110.0):
    """Decode first max_sec seconds to 16kHz mono float32 numpy array via PyAV (PyAV 19+ safe)."""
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


def build_lyrics_prompt(lines, max_chars=450):
    """Seed Whisper with the opening lyrics so sung vocals over music are transcribed accurately."""
    parts = []
    total = 0
    for ln in lines[:18]:
        t = (ln.get("en") or "").strip()
        if not t:
            continue
        if total + len(t) + 2 > max_chars:
            break
        parts.append(t)
        total += len(t) + 2
    return ". ".join(parts)


def transcribe_words(model, audio_path, max_sec=110.0, initial_prompt=None):
    audio_np = decode_audio_16k(audio_path, max_sec=max_sec)
    kwargs = dict(
        language="en",
        word_timestamps=True,
        vad_filter=False,
        beam_size=3,
        condition_on_previous_text=False,
    )
    if initial_prompt:
        kwargs["initial_prompt"] = initial_prompt
    segments, _ = model.transcribe(audio_np, **kwargs)
    words = []
    for seg in segments:
        if seg.start > max_sec:
            break
        if not seg.words:
            continue
        for w in seg.words:
            if w.start > max_sec:
                break
            for tok in norm_words(w.word):
                words.append((tok, float(w.start), float(w.end)))
    return words


def estimate_offset(lines, asr_words, max_time=105.0, search_window=25.0):
    """Find robust median (yt_audio_start - json_start) across lines in the decoded window."""
    candidates = []
    early_lines = [
        ln for ln in lines if ln["start"] < max_time and len(norm_words(ln["en"])) >= 3
    ]
    if not early_lines or len(asr_words) < 6:
        return None, 0, len(early_lines), 99.0

    asr_toks = [w[0] for w in asr_words]
    n_asr = len(asr_toks)

    for ln in early_lines:
        ltoks = norm_words(ln["en"])
        m = len(ltoks)
        best_score = 0.0
        best_start = None

        for i in range(0, max(1, n_asr - m + 1)):
            t_cand = asr_words[i][1]
            if abs(t_cand - ln["start"]) > search_window:
                continue
            win = asr_toks[i : i + m + 2]
            if not win:
                continue
            hits = sum(1 for t in ltoks if t in win)
            score = hits / m
            if win[0] == ltoks[0]:
                score += 0.15
            elif len(win) > 1 and win[1] == ltoks[0]:
                score += 0.08
                t_cand = asr_words[i + 1][1]
            if score > best_score:
                best_score = score
                best_start = t_cand

        if best_score >= 0.68 and best_start is not None:
            candidates.append(best_start - ln["start"])

    if len(candidates) < 2:
        return None, len(candidates), len(early_lines), 99.0

    # Cluster around the tightest dense mode (handles repeated choruses better than raw median)
    best_cluster = []
    for c in candidates:
        cluster = [x for x in candidates if abs(x - c) <= 0.65]
        if len(cluster) > len(best_cluster):
            best_cluster = cluster

    if len(best_cluster) < 2:
        return None, len(best_cluster), len(early_lines), 99.0

    final_offset = round(statistics.median(best_cluster), 2)
    mad = round(statistics.median([abs(c - final_offset) for c in best_cluster]), 2)
    return final_offset, len(best_cluster), len(early_lines), mad


def main():
    ap = argparse.ArgumentParser(description="Sync sayit. music JSON timestamps to exact YouTube audio (v2).")
    ap.add_argument("slugs", nargs="*", help="Optional specific song IDs (without .json)")
    ap.add_argument("--all", action="store_true", help="Sync all songs in src/data/music/")
    ap.add_argument("--only-unsynced", action="store_true", help="Run only on songs not yet OK/SYNCED in report (or whose ytId changed)")
    ap.add_argument("--retry-failed", action="store_true", help="Re-run only songs marked SKIP/FAIL/DRIFT in report")
    ap.add_argument("--from", dest="from_order", type=int, default=None, help="Sync songs with order >= N")
    ap.add_argument("--to", dest="to_order", type=int, default=None, help="Optional upper bound order <= M")
    ap.add_argument("--browser", default=None, help="Browser for YouTube cookies (e.g. firefox, chrome, edge)")
    ap.add_argument("--model", default="small.en", help="faster-whisper model (default: small.en)")
    ap.add_argument("--dry-run", action="store_true", help="Report offsets without modifying files")
    ap.add_argument("--no-backup", action="store_true", help="Skip creating music_backup_* folder")
    ap.add_argument("--manual", nargs=2, metavar=("SLUG", "OFFSET"), help="Manually shift one song by OFFSET seconds")
    args = ap.parse_args()

    if not os.path.isdir(MUSIC_DIR):
        print(f"ERROR: Run this from your my-website root folder (missing {MUSIC_DIR}).")
        sys.exit(1)

    report = load_report()

    if args.manual:
        slug, off_str = args.manual
        fp = os.path.join(MUSIC_DIR, slug + ".json")
        if not os.path.exists(fp):
            print(f"ERROR: Not found: {fp}")
            sys.exit(1)
        d = json.load(open(fp, encoding="utf-8"))
        off = float(off_str)
        shift_song_file(fp, off, dry_run=args.dry_run)
        if not args.dry_run:
            report[slug] = {
                "order": int(d.get("order", 999)),
                "ytId": d.get("ytId", ""),
                "status": "SYNCED",
                "offset": round(off, 2),
                "detail": f"manual shift {off:+.2f}s",
                "updatedAt": datetime.datetime.now().isoformat(timespec="seconds"),
            }
            save_report(report)
        print(f"MANUAL SHIFT {slug}: {off:+.2f}s {'(DRY RUN)' if args.dry_run else '(SAVED)'}")
        return

    targets = []
    for fn in sorted(os.listdir(MUSIC_DIR)):
        if not fn.endswith(".json"):
            continue
        fp = os.path.join(MUSIC_DIR, fn)
        d = json.load(open(fp, encoding="utf-8"))
        slug = fn[:-5]
        order = int(d.get("order", 999))
        yt_id = d.get("ytId", "")
        prev = report.get(slug, {})

        selected = False
        if args.slugs:
            selected = slug in args.slugs
        elif args.retry_failed:
            selected = prev.get("status") in ("SKIP", "FAIL", "DRIFT")
        elif args.only_unsynced:
            selected = not (prev.get("status") in ("OK", "SYNCED") and prev.get("ytId") == yt_id)
        elif args.all:
            selected = True
        elif args.from_order is not None:
            selected = order >= args.from_order

        if selected and args.to_order is not None and order > args.to_order:
            selected = False

        if selected:
            targets.append((order, slug, fp, d))
    targets.sort(key=lambda x: x[0])

    if not targets:
        print("No songs selected (or all songs already synced cleanly).")
        sys.exit(0)

    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("Missing faster-whisper! Install with: pip install faster-whisper")
        sys.exit(1)

    chk = subprocess.run([sys.executable, "-m", "yt_dlp", "--version"], capture_output=True, text=True)
    if chk.returncode != 0:
        print("Missing yt-dlp in this Python! Install with: pip install yt-dlp")
        sys.exit(1)

    if not args.dry_run and not args.no_backup:
        stamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        bak_dir = os.path.join("src", "data", f"music_backup_{stamp}")
        os.makedirs(bak_dir, exist_ok=True)
        for _, slug, fp, _ in targets:
            shutil.copy2(fp, os.path.join(bak_dir, slug + ".json"))
        print(f"Backup created: {bak_dir}")

    print(f"Loading Whisper model ({args.model}) on CPU for {len(targets)} song(s)...")
    model = WhisperModel(args.model, device="cpu", compute_type="int8")

    updated = ok_cnt = skipped = failed = 0
    flagged = []

    with tempfile.TemporaryDirectory() as tmp:
        for idx, (order, slug, fp, d) in enumerate(targets, 1):
            yt_id = d.get("ytId", "")
            lines = d.get("lines", [])
            first_start = lines[0]["start"] if lines else 0.0
            decode_sec = max(95.0, min(160.0, first_start + 85.0))
            prompt = build_lyrics_prompt(lines)
            audio_path = None
            now_iso = datetime.datetime.now().isoformat(timespec="seconds")

            try:
                audio_path = download_audio(yt_id, tmp, slug, browser=args.browser)
                asr_words = transcribe_words(model, audio_path, max_sec=decode_sec, initial_prompt=prompt)
                off, matched, total, mad = estimate_offset(
                    lines, asr_words, max_time=decode_sec - 5.0
                )

                # Strict reliability guard: accept >=3 matches with mad<=0.35, or 2 ultra-tight matches (mad<=0.15)
                reliable = (
                    off is not None
                    and ((matched >= 3 and mad <= 0.35) or (matched == 2 and mad <= 0.15))
                )

                if not reliable:
                    reason = f"low match {matched}/{total}, mad={mad}s"
                    print(f"[{idx:03d}/{len(targets):03d}] #{order:03d} {slug:38s} | SKIP ({reason})", flush=True)
                    skipped += 1
                    flagged.append((order, slug, "SKIP", reason))
                    if not args.dry_run:
                        report[slug] = {"order": order, "ytId": yt_id, "status": "SKIP", "offset": off, "detail": reason, "updatedAt": now_iso}
                        save_report(report)
                    continue

                if abs(off) < 0.15:
                    detail = f"{off:+.2f}s, match {matched}/{total}, mad={mad}s"
                    print(f"[{idx:03d}/{len(targets):03d}] #{order:03d} {slug:38s} | OK   ({detail})", flush=True)
                    ok_cnt += 1
                    if not args.dry_run:
                        report[slug] = {"order": order, "ytId": yt_id, "status": "OK", "offset": off, "detail": detail, "updatedAt": now_iso}
                        save_report(report)
                    continue

                shift_song_file(fp, off, dry_run=args.dry_run)
                tag = "WOULD SHIFT" if args.dry_run else "SYNCED"
                detail = f"{off:+.2f}s (match {matched}/{total}, mad={mad}s)"
                print(f"[{idx:03d}/{len(targets):03d}] #{order:03d} {slug:38s} | {tag:11s} {detail}", flush=True)
                updated += 1
                if not args.dry_run:
                    report[slug] = {"order": order, "ytId": yt_id, "status": "SYNCED", "offset": off, "detail": detail, "updatedAt": now_iso}
                    save_report(report)
            except Exception as e:
                err_s = str(e)[:140]
                print(f"[{idx:03d}/{len(targets):03d}] #{order:03d} {slug:38s} | FAIL ({err_s})", flush=True)
                failed += 1
                flagged.append((order, slug, "FAIL", err_s))
                if not args.dry_run:
                    report[slug] = {"order": order, "ytId": yt_id, "status": "FAIL", "offset": None, "detail": err_s, "updatedAt": now_iso}
                    save_report(report)
            finally:
                if audio_path and os.path.exists(audio_path):
                    try:
                        os.remove(audio_path)
                    except OSError:
                        pass

    print(f"\nDONE: synced={updated}, already_ok={ok_cnt}, skipped={skipped}, failed={failed}")
    if flagged:
        print(f"Flagged songs saved to {ISSUES_TXT}:")
        for order, slug, st, reason in flagged[:25]:
            print(f"  #{order:03d} {slug:38s} | {st} | {reason}")
        if len(flagged) > 25:
            print(f"  ... and {len(flagged) - 25} more (see {ISSUES_TXT})")


if __name__ == "__main__":
    main()