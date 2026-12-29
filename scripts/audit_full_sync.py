#!/usr/bin/env python3
"""
sayit. Full-Audio Video Shadowing Sync Auditor (READ-ONLY, v2)

Independent ground-truth audit across all 591 videos in `src/data/videos/*.json`:
1. Strictly READ-ONLY: NEVER modifies any file in `src/data/videos/`.
2. Downloads lowest-bitrate original English audio (`ba[abr<=70]/ba`) via
   `python -m yt_dlp`, single worker, polite sleep, atomic cache writes,
   resumable, stops immediately on HTTP 429 OR YouTube bot/sign-in check.
3. Decodes the ENTIRE audio stream to 16kHz mono float32 via PyAV (zero ffmpeg)
   and measures exact `audio_duration` from the decoded waveform.
4. Transcribes the FULL audio using `faster-whisper` (`small.en`,
   `word_timestamps=True`, `vad_filter=True`, `condition_on_previous_text=False`)
   and atomically caches the full word stream in `.cache_whisper_full/`.
5. Global sequence alignment (`difflib.SequenceMatcher`, `autojunk=False`) over
   the ENTIRE video token stream (stripping `[Music]`, `(Laughter)`, and
   `Speaker:` labels). Keeps ONLY matching blocks of >= 3 consecutive words,
   and computes `Δ = whisper_ref_start - json_line_start` ONLY for lines whose
   very first token falls inside a verified >= 3-word match block.
6. Classifies every video cleanly without hiding local glitches, drifts, or cuts:
   - `MANUAL_REVIEW` : match_pct < 50%, OR disagreement > 0.7s with auto-subs,
                       OR inconsistent global shift (< 80% within ±0.7s of median)
   - `TRUNCATED`     : lines past actual audio end (> 0) OR >= 4 consecutive
                       eligible lines with NO matched word at all
   - `STEP`          : one or more internal jumps >= 0.7s (L1 changepoints,
                       noise-aware)
   - `DRIFT`         : linear change >= 0.8s that explains Δ(t) better (BIC)
                       than the piecewise-step model
   - `SHIFT`         : |median Δ| > 1.0s with >= 80% consistency
   - `LOCAL_GLITCH`  : >= 3 consecutive matched lines deviate > 1.0s from median
   - `REVIEW`        : 0.4s < |median Δ| <= 1.0s (listen manually, no auto-fix)
   - `OK`            : |median Δ| <= 0.4s and zero step/drift/glitch/truncation
7. `--calibrate` runs on the 3 benchmark videos PLUS 8 in-memory synthetic
   self-tests with PASS/FAIL, using the cached Whisper transcript.
8. `reasons` lists EVERY finding, not only the one that decided `status`.

Usage (from project root in Git Bash):
  python scripts/audit_full_sync.py --calibrate
  python scripts/audit_full_sync.py --all
  python scripts/audit_full_sync.py --only brene-brown-on-empathy
"""

import argparse
import copy
import csv
import difflib
import glob
import json
import math
import os
import random
import re
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import numpy as np

VIDEOS_DIR = Path("src/data/videos")
WHISPER_FULL_CACHE = Path(".cache_whisper_full")
ASR_CACHE_DIR = Path(".cache_asr_audit")
CSV_REPORT = Path("audit_full_sync_report.csv")
JSON_REPORT = Path("audit_full_sync_report.json")

CALIBRATE_SLUGS = [
    "can-you-actually-boost-your-immune-system",
    "5-ways-to-create-stronger-connections",
    "brene-brown-on-empathy",
]

NON_SPEECH_RE = re.compile(r"\[[^\]]*\]|\([^)]*\)")
# 1-3 Capitalized words then ':' ("Brené Brown:", "BG:"), NOT "Here's the thing:"
SPEAKER_PREFIX_RE = re.compile(r"^\s*[A-Z][\w.'\u2019-]*(?:\s+[A-Z][\w.'\u2019-]*){0,2}:\s+")
TOKEN_RE = re.compile(r"[a-z0-9]+")


def atomic_write_text(path: Path, content: str) -> None:
    """Write via temp file + os.replace so an interruption never corrupts cache/reports."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    tmp_path.write_text(content, encoding="utf-8")
    os.replace(tmp_path, path)


def normalize_tokens(text: str, strip_speaker: bool = False) -> list[str]:
    cleaned = text or ""
    if strip_speaker:
        cleaned = SPEAKER_PREFIX_RE.sub("", cleaned)
    cleaned = NON_SPEECH_RE.sub(" ", cleaned)
    cleaned = cleaned.replace("\u2019", "'").replace("\u2018", "'").replace("'", "")
    return TOKEN_RE.findall(cleaned.lower())


def is_rate_or_bot_error(stderr: str) -> str | None:
    low = (stderr or "").lower()
    if "429" in low or "too many requests" in low:
        return "HTTP 429 rate-limited"
    if "not a bot" in low:
        return "YouTube bot check"
    return None


def download_low_bitrate_audio(yt_id: str, tmp_dir: str, browser: str | None) -> tuple[str, float | None]:
    """Download low-bitrate original English audio (ba[abr<=70]/ba) + info.json."""
    url = f"https://www.youtube.com/watch?v={yt_id}"
    out_tpl = os.path.join(tmp_dir, f"{yt_id}.%(ext)s")
    cookie_args = ["--cookies-from-browser", browser] if browser and browser.lower() != "none" else []

    fmt = "ba[abr<=70][language^=en]/ba[language^=en]/ba[abr<=70]/ba"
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
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
    stderr = (r.stderr or r.stdout or "").strip()

    fatal = is_rate_or_bot_error(stderr)
    if fatal:
        raise RuntimeError(f"FATAL_STOP: {fatal}")

    duration = None
    info_files = glob.glob(os.path.join(tmp_dir, f"{yt_id}*.info.json"))
    if info_files:
        try:
            info = json.loads(Path(info_files[0]).read_text(encoding="utf-8"))
            duration = info.get("duration")
        except Exception:
            pass

    audio_matches = [
        m
        for m in glob.glob(os.path.join(tmp_dir, f"{yt_id}.*"))
        if not m.endswith(".part") and not m.endswith(".info.json")
    ]
    if r.returncode == 0 and audio_matches:
        return audio_matches[0], duration

    last_line = stderr.splitlines()[-1][:160] if stderr.splitlines() else "yt_dlp download failed"
    raise RuntimeError(last_line)


def decode_full_audio_16k(audio_path: str) -> tuple[np.ndarray, float]:
    """Decode ENTIRE audio file to 16kHz mono float32 via PyAV (zero ffmpeg). Returns (samples, duration_sec)."""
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


def transcribe_full_audio(model, audio_path: str) -> tuple[list[list], float]:
    """Full-audio transcription with small.en, word_timestamps=True, vad_filter=True."""
    audio_np, audio_dur = decode_full_audio_16k(audio_path)
    segments, _ = model.transcribe(
        audio_np,
        language="en",
        word_timestamps=True,
        vad_filter=True,
        beam_size=5,
        condition_on_previous_text=False,
    )
    words: list[list] = []
    for seg in segments:
        for w in seg.words or []:
            for tok in normalize_tokens(w.word or "", strip_speaker=False):
                words.append([tok, round(float(w.start), 3), round(float(w.end), 3)])
    return words, audio_dur


def load_cached_asr_words(yt_id: str) -> list[list] | None:
    """Load YouTube auto-subs words from .cache_asr_audit/<ytId>.asr.json3 if present."""
    p = ASR_CACHE_DIR / f"{yt_id}.asr.json3"
    if not p.exists():
        return None
    try:
        raw = json.loads(p.read_text(encoding="utf-8"))
        words: list[list] = []
        for ev in raw.get("events", []):
            segs = ev.get("segs")
            if not segs:
                continue
            base = (ev.get("tStartMs") or 0) / 1000.0
            for seg in segs:
                t = base + ((seg.get("tOffsetMs") or 0) / 1000.0)
                for tok in normalize_tokens(seg.get("utf8") or "", strip_speaker=False):
                    words.append([tok, round(t, 3)])
        return words if words else None
    except Exception:
        return None


def align_full_sequence(lines: list[dict], ref_words: list[list]) -> tuple[list[tuple[int, float, float]], int, int]:
    """
    Global sequence alignment via difflib.SequenceMatcher over the ENTIRE video.
    - Strips [Music], (Laughter), and leading Speaker: labels.
    - Keeps ONLY matching blocks of >= 3 consecutive tokens.
    - Computes Δ = ref_start - line.start ONLY for lines whose VERY FIRST token
      falls inside a verified >= 3-word matching block.
    Returns: (curve, eligible_count, max_unmatched_run)
      where curve = [(line_idx, json_start, delta), ...]
    """
    json_tokens: list[str] = []
    line_first_tok_idx: dict[int, int] = {}
    eligible_line_indices: list[int] = []
    line_tok_count: dict[int, int] = {}

    for i, ln in enumerate(lines):
        toks = normalize_tokens(ln.get("en") or "", strip_speaker=True)
        if not toks:
            continue
        first_idx = len(json_tokens)
        json_tokens.extend(toks)
        if len(toks) >= 2:
            eligible_line_indices.append(i)
            line_first_tok_idx[i] = first_idx
            line_tok_count[i] = len(toks)

    if not json_tokens or not ref_words:
        return [], len(eligible_line_indices), len(eligible_line_indices)

    ref_tokens = [w[0] for w in ref_words]
    matcher = difflib.SequenceMatcher(None, json_tokens, ref_tokens, autojunk=False)

    # Map every json token index belonging to a >= 3-word matching block -> matched ref timestamp
    tok_to_ref_time: dict[int, float] = {}
    for block in matcher.get_matching_blocks():
        if block.size < 3:
            continue
        for k in range(block.size):
            tok_to_ref_time[block.a + k] = float(ref_words[block.b + k][1])

    curve: list[tuple[int, float, float]] = []
    max_unmatched_run = 0
    cur_unmatched_run = 0

    for i in eligible_line_indices:
        first_tok = line_first_tok_idx[i]
        ref_t = tok_to_ref_time.get(first_tok)
        if ref_t is not None:
            l_start = float(lines[i].get("start") or 0.0)
            curve.append((i, l_start, round(ref_t - l_start, 3)))
        # A differing FIRST word alone is not missing audio: only count the line
        # as unmatched when none of its words were found.
        if any(j in tok_to_ref_time for j in range(first_tok, first_tok + line_tok_count[i])):
            cur_unmatched_run = 0
        else:
            cur_unmatched_run += 1
            if cur_unmatched_run > max_unmatched_run:
                max_unmatched_run = cur_unmatched_run

    return curve, len(eligible_line_indices), max_unmatched_run


def estimate_noise(deltas: list[float]) -> float:
    """Robust sigma from successive differences (barely affected by steps or drift)."""
    if len(deltas) < 3:
        return 0.05
    diffs = [abs(b - a) for a, b in zip(deltas, deltas[1:])]
    return max(statistics.median(diffs) / 0.954, 0.05)


def _abs_cost(vals: list[float]) -> float:
    m = statistics.median(vals)
    return sum(abs(v - m) for v in vals)


def detect_all_steps(
    curve: list[tuple[int, float, float]], threshold: float = 0.7, min_side: int = 6, z_min: float = 4.0
) -> list[dict]:
    """
    Binary segmentation: each split is placed where it minimizes absolute error
    (so it lands ON the jump), and is accepted only if the jump is >= threshold
    AND large compared with the noise for segments of that length.
    """
    deltas = [c[2] for c in curve]
    noise = estimate_noise(deltas)
    cuts: list[int] = []

    def recurse(lo: int, hi: int) -> None:
        d = deltas[lo:hi]
        n = len(d)
        if n < min_side * 2:
            return
        k = min(range(min_side, n - min_side + 1), key=lambda j: _abs_cost(d[:j]) + _abs_cost(d[j:]))
        diff = abs(statistics.median(d[k:]) - statistics.median(d[:k]))
        std_err = 1.2533 * noise * math.sqrt(1.0 / k + 1.0 / (n - k))
        if diff >= threshold and diff >= z_min * std_err:
            cuts.append(lo + k)
            recurse(lo, lo + k)
            recurse(lo + k, hi)

    recurse(0, len(deltas))
    cuts.sort()
    # Re-place each cut between its neighbours: the first pass may see two levels
    # on one side and land a line off.
    for i in range(len(cuts)):
        lo = cuts[i - 1] if i else 0
        hi = cuts[i + 1] if i + 1 < len(cuts) else len(deltas)
        options = range(lo + min_side, hi - min_side + 1)
        if options:
            cuts[i] = min(options, key=lambda j: _abs_cost(deltas[lo:j]) + _abs_cost(deltas[j:hi]))
    bounds = [0] + cuts + [len(deltas)]
    steps: list[dict] = []
    for a, k, b in zip(bounds, bounds[1:], bounds[2:]):
        before = statistics.median(deltas[a:k])
        after = statistics.median(deltas[k:b])
        if abs(after - before) >= threshold:
            steps.append(
                {
                    "stepAtSec": round(curve[k][1], 1),
                    "beforeDelta": round(before, 2),
                    "afterDelta": round(after, 2),
                    "stepSize": round(abs(after - before), 2),
                }
            )
    return steps


def make_step_model(curve: list[tuple[int, float, float]], steps: list[dict]):
    """Piecewise-constant expected Δ(t) built from the detected steps."""
    cuts = [s["stepAtSec"] for s in steps]
    edges = [-1e9] + [c - 0.05 for c in cuts] + [1e9]
    meds = []
    for lo, hi in zip(edges, edges[1:]):
        vals = [c[2] for c in curve if lo <= c[1] < hi]
        meds.append(statistics.median(vals) if vals else 0.0)

    def model(t: float) -> float:
        for i, edge in enumerate(edges[1:]):
            if t < edge:
                return meds[i]
        return meds[-1]

    return model


def _bic(residuals: list[float], n_params: int) -> float:
    # clip so that a few stray lines cannot decide which model wins
    n = len(residuals)
    mse = max(sum(min(abs(r), 1.5) ** 2 for r in residuals) / n, 0.01)
    return n * math.log(mse) + n_params * math.log(n)


def _theil_sen(ts: np.ndarray, ds: np.ndarray) -> tuple[float, float]:
    """Robust line fit (median of pairwise slopes): stray lines at one end don't tilt it."""
    step = max(1, len(ts) // 1500)  # keep the pair count bounded on very long videos
    t, d = ts[::step], ds[::step]
    i, j = np.triu_indices(len(t), 1)
    dt = t[j] - t[i]
    ok = dt != 0
    slope = float(np.median((d[j] - d[i])[ok] / dt[ok])) if ok.any() else 0.0
    return slope, float(np.median(ds - slope * ts))


def detect_linear_drift(curve: list[tuple[int, float, float]], steps: list[dict]) -> dict:
    """
    Drift = a robust line that changes by >= 0.8s, clearly more than the noise can
    produce, and explains Δ(t) better than the model with all detected steps.
    """
    empty = {"totalDrift": 0.0, "slope": 0.0, "intercept": 0.0, "slopePerMin": 0.0, "r2": 0.0, "linearWins": False}
    if len(curve) < 8:
        return empty

    ts = np.array([c[1] for c in curve], dtype=np.float64)
    ds = np.array([c[2] for c in curve], dtype=np.float64)
    span = float(ts[-1] - ts[0])
    if span < 15.0:
        return empty

    slope, intercept = _theil_sen(ts, ds)
    lin_res = [float(d - (slope * t + intercept)) for t, d in zip(ts, ds)]
    model = make_step_model(curve, steps)
    step_res = [float(d - model(float(t))) for t, d in zip(ts, ds)]
    ss_tot = float(np.sum((ds - np.mean(ds)) ** 2))
    r2 = 1.0 - sum(r * r for r in lin_res) / ss_tot if ss_tot > 1e-6 else 0.0
    total = abs(slope * span)
    noise = 1.4826 * float(np.median(np.abs(lin_res)))
    significant = total >= 4.0 * noise * math.sqrt(12.0 / len(curve))

    return {
        "totalDrift": round(float(total), 2),
        "slope": slope,
        "intercept": intercept,
        "slopePerMin": round(slope * 60.0, 3),
        "r2": round(r2, 3),
        "linearWins": significant and _bic(lin_res, 2) < _bic(step_res, 2 * len(steps) + 1),
    }


def longest_residual_outlier_run(curve: list[tuple[int, float, float]], expected_fn, tol: float = 1.0) -> int:
    """Longest consecutive run of matched lines deviating > tol from the model's expected Δ(t)."""
    best = 0
    cur = 0
    for _, t, d in curve:
        if abs(d - expected_fn(t)) > tol:
            cur += 1
            if cur > best:
                best = cur
        else:
            cur = 0
    return best


def analyze_video(slug: str, data: dict, whisper_words: list[list], audio_dur: float | None) -> dict:
    lines = data.get("lines") or []
    yt_id = data.get("ytId", "")
    total_lines = len(lines)

    curve, eligible_count, max_unmatched_run = align_full_sequence(lines, whisper_words)
    matched = len(curve)
    match_pct = round((matched / eligible_count) * 100.0, 1) if eligible_count else 0.0

    deltas = [c[2] for c in curve]
    if deltas:
        med_delta = round(statistics.median(deltas), 2)
        abs_deltas = sorted(abs(d) for d in deltas)
        p95_abs = round(abs_deltas[min(len(abs_deltas) - 1, int(len(abs_deltas) * 0.95))], 2)
        head_d = round(statistics.median(deltas[: min(5, len(deltas))]), 2)
        tail_d = round(statistics.median(deltas[max(0, len(deltas) - 5) :]), 2)
        consistent = sum(1 for d in deltas if abs(d - med_delta) <= 0.7)
        consistency_pct = round((consistent / len(deltas)) * 100.0, 1)
    else:
        med_delta = None
        p95_abs = None
        head_d = None
        tail_d = None
        consistency_pct = 0.0

    steps = detect_all_steps(curve, threshold=0.7)
    drift_info = detect_linear_drift(curve, steps)
    max_step = max((s["stepSize"] for s in steps), default=0.0)
    steps_str = "; ".join(f"{s['stepAtSec']}s:{s['beforeDelta']:+.2f}->{s['afterDelta']:+.2f}" for s in steps)

    is_drift = drift_info["totalDrift"] >= 0.8 and drift_info["linearWins"]
    is_step = (not is_drift) and len(steps) > 0

    # Per-line expected Δ(t) from the winning model (linear / piecewise-step / constant),
    # used for BOTH the residual LOCAL_GLITCH check AND the model-adjusted TRUNCATED check.
    if is_drift:
        expected_delta = lambda t: drift_info["slope"] * t + drift_info["intercept"]
    elif is_step:
        expected_delta = make_step_model(curve, steps)
    else:
        _const_d = med_delta if med_delta is not None else 0.0
        expected_delta = lambda t, _c=_const_d: _c

    outlier_run = longest_residual_outlier_run(curve, expected_delta, tol=1.0) if deltas else 0

    # Second opinion: auto-subs if cached in .cache_asr_audit/
    asr_words = load_cached_asr_words(yt_id)
    asr_med = None
    ref_diff = None
    if asr_words:
        asr_curve, _, _ = align_full_sequence(lines, asr_words)
        if len(asr_curve) >= 3:
            asr_med = round(statistics.median([c[2] for c in asr_curve]), 2)
            if med_delta is not None:
                ref_diff = round(abs(med_delta - asr_med), 2)

    first_start = float(lines[0]["start"]) if lines else 0.0
    last_end = float(lines[-1]["end"]) if lines else 0.0
    lines_past_audio = (
        sum(1 for ln in lines if (float(ln.get("end") or 0.0) + expected_delta(float(ln.get("start") or 0.0))) > audio_dur + 0.8)
        if audio_dur
        else 0
    )
    neg_start_risk = bool(med_delta is not None and (first_start + expected_delta(first_start)) < -0.05)

    # status = the most serious finding; reasons = ALL findings
    reasons = []
    low_match = match_pct < 50.0 or med_delta is None
    asr_disagree = ref_diff is not None and ref_diff > 0.7
    truncated = lines_past_audio > 0 or max_unmatched_run >= 4
    big_shift = med_delta is not None and not is_drift and not is_step and abs(med_delta) > 1.0
    consistent_enough = consistency_pct >= 80.0

    if low_match:
        reasons.append(f"low_match({match_pct}%)")
    if asr_disagree:
        reasons.append(f"asr_disagree({ref_diff}s)")
    if lines_past_audio > 0:
        reasons.append(f"past_audio({lines_past_audio}_lines)")
    if max_unmatched_run >= 4:
        reasons.append(f"unmatched_run({max_unmatched_run})")
    if is_drift:
        reasons.append(f"drift={drift_info['totalDrift']}s(r2={drift_info['r2']},slope={drift_info['slopePerMin']}s/m)")
    if is_step:
        reasons.append(f"steps({len(steps)}):{steps_str}")
    if big_shift:
        label = "median" if consistent_enough else "noisy_shift"
        reasons.append(f"{label}={med_delta:+.2f}s(cons={consistency_pct}%)")
    if outlier_run >= 3:
        reasons.append(f"local_glitch(run={outlier_run})")

    if low_match or asr_disagree:
        status = "MANUAL_REVIEW"
    elif truncated:
        status = "TRUNCATED"
    elif is_drift:
        status = "DRIFT"
    elif is_step:
        status = "STEP"
    elif big_shift:
        status = "SHIFT" if consistent_enough else "MANUAL_REVIEW"
    elif outlier_run >= 3:
        status = "LOCAL_GLITCH"
    elif abs(med_delta) > 0.4:
        status = "REVIEW"
        reasons.append(f"mild={med_delta:+.2f}s")
    elif consistent_enough:
        status = "OK"
    else:
        status = "MANUAL_REVIEW"
        reasons.append(f"noisy(med={med_delta:+.2f}s,cons={consistency_pct}%)")

    # isolated far-off lines don't change the status, but must not disappear silently
    far = [c[1] for c in curve if abs(c[2] - expected_delta(c[1])) > 2.0]
    if far and status in ("OK", "REVIEW", "SHIFT"):
        reasons.append(f"stray_lines({len(far)} @ {', '.join(f'{t:.0f}s' for t in far[:5])})")

    if neg_start_risk:
        reasons.append(f"neg_start({first_start + expected_delta(first_start):.2f}s)")

    return {
        "slug": slug,
        "ytId": yt_id,
        "status": status,
        "median_delta": med_delta,
        "p95_abs_delta": p95_abs,
        "consistency_pct": consistency_pct,
        "head_delta": head_d,
        "tail_delta": tail_d,
        "total_drift": drift_info["totalDrift"],
        "drift_r2": drift_info["r2"],
        "step_count": len(steps),
        "max_step": max_step,
        "steps": steps_str,
        "max_outlier_run": outlier_run,
        "max_unmatched_run": max_unmatched_run,
        "lines_past_audio": lines_past_audio,
        "asr_median_delta": asr_med,
        "ref_diff": ref_diff,
        "match_pct": match_pct,
        "matched_lines": matched,
        "eligible_lines": eligible_count,
        "first_start": first_start,
        "last_end": last_end,
        "audio_duration": audio_dur,
        "neg_start_risk": "YES" if neg_start_risk else "NO",
        "reasons": "; ".join(reasons),
        "credit": data.get("credit", ""),
        "title": data.get("title", ""),
    }


def run_synthetic_tests(base_slug: str, base_data: dict, whisper_words: list[list], audio_dur: float) -> list[dict]:
    """Run 8 in-memory synthetic tests on a clean video's cached transcript (zero downloads)."""
    out = []

    # 1. Global +12.0s shift (simulate subtitles 12s too late -> expected Δ ≈ -12.0s, status=SHIFT without TRUNCATED)
    d_shift = copy.deepcopy(base_data)
    for ln in d_shift["lines"]:
        ln["start"] = round(ln["start"] + 12.0, 2)
        ln["end"] = round(ln["end"] + 12.0, 2)
    r_shift = analyze_video(f"[SYNTH_SHIFT_+12s] {base_slug}", d_shift, whisper_words, audio_dur)
    r_shift["expected"] = "SHIFT (~-12.0s)"
    out.append(r_shift)

    # 2. Mid-video +3.0s step cut (add +3.0s to second half -> expected status=STEP near midpoint)
    d_step = copy.deepcopy(base_data)
    mid = len(d_step["lines"]) // 2
    mid_t = d_step["lines"][mid]["start"]
    for ln in d_step["lines"][mid:]:
        ln["start"] = round(ln["start"] + 3.0, 2)
        ln["end"] = round(ln["end"] + 3.0, 2)
    r_step = analyze_video(f"[SYNTH_STEP_+3s@{mid_t:.0f}s] {base_slug}", d_step, whisper_words, audio_dur)
    r_step["expected"] = f"STEP (~3.0s @ ~{mid_t:.0f}s)"
    out.append(r_step)

    # 3. Linear drift 0.0s -> +3.0s across video -> expected status=DRIFT
    d_drift = copy.deepcopy(base_data)
    n = max(1, len(d_drift["lines"]) - 1)
    for i, ln in enumerate(d_drift["lines"]):
        add = (i / n) * 3.0
        ln["start"] = round(ln["start"] + add, 2)
        ln["end"] = round(ln["end"] + add, 2)
    r_drift = analyze_video(f"[SYNTH_DRIFT_0to3s] {base_slug}", d_drift, whisper_words, audio_dur)
    r_drift["expected"] = "DRIFT (~3.0s)"
    out.append(r_drift)

    # 4. Fake lines appended after end of audio -> expected status=TRUNCATED
    d_tail = copy.deepcopy(base_data)
    t_end = audio_dur + 2.0
    for k in range(5):
        d_tail["lines"].append(
            {
                "start": round(t_end + k * 3.0, 2),
                "end": round(t_end + k * 3.0 + 2.5, 2),
                "en": f"Phantom trailing sentence number {k + 1} that never occurred in audio.",
                "ar": "",
                "words": [],
            }
        )
    r_tail = analyze_video(f"[SYNTH_TAIL_FAKE] {base_slug}", d_tail, whisper_words, audio_dur)
    r_tail["expected"] = "TRUNCATED (past_audio + unmatched_run)"
    out.append(r_tail)

    # 5. Local glitch: +3.0s on 5 consecutive lines in the middle -> expected status=LOCAL_GLITCH
    d_glitch = copy.deepcopy(base_data)
    g_start = len(d_glitch["lines"]) // 2
    for ln in d_glitch["lines"][g_start : g_start + 5]:
        ln["start"] = round(ln["start"] + 3.0, 2)
        ln["end"] = round(ln["end"] + 3.0, 2)
    r_glitch = analyze_video(f"[SYNTH_LOCAL_GLITCH_5lines] {base_slug}", d_glitch, whisper_words, audio_dur)
    r_glitch["expected"] = "LOCAL_GLITCH (outlier_run>=3)"
    out.append(r_glitch)

    def shifted(fn):
        d = copy.deepcopy(base_data)
        n = len(d["lines"])
        for i, ln in enumerate(d["lines"]):
            add = fn(i, n)
            ln["start"] = round(ln["start"] + add, 2)
            ln["end"] = round(ln["end"] + add, 2)
        return d

    # 6. TWO cuts (0 / +2 / +4s) -> must be STEP with 2 jumps, not DRIFT
    r = analyze_video(f"[SYNTH_TWO_STEPS] {base_slug}", shifted(lambda i, n: 2.0 * (i * 3 // n)), whisper_words, audio_dur)
    r["expected"] = "STEP (2 jumps)"
    out.append(r)

    # 7. One cut near the end -> exactly 1 jump
    r = analyze_video(f"[SYNTH_STEP_at_80pct] {base_slug}", shifted(lambda i, n: 3.0 if i >= int(n * 0.8) else 0.0), whisper_words, audio_dur)
    r["expected"] = "STEP (1 jump)"
    out.append(r)

    # 8. Only the FIRST word differs on 4 consecutive lines -> still OK
    d = copy.deepcopy(base_data)
    g = len(d["lines"]) // 3
    for ln in d["lines"][g : g + 4]:
        ln["en"] = "zzqx " + " ".join((ln.get("en") or "").split()[1:])
    r = analyze_video(f"[SYNTH_FIRST_WORD_DIFF] {base_slug}", d, whisper_words, audio_dur)
    r["expected"] = "OK"
    out.append(r)

    jumps = {"STEP_+3s": 1, "TWO_STEPS": 2, "STEP_at_80pct": 1}
    for res in out:
        ok = res["status"] == res["expected"].split()[0]
        for key, count in jumps.items():
            if key in res["slug"]:
                ok = ok and res["step_count"] == count
        res["verdict"] = "PASS" if ok else "FAIL"

    return out


def write_reports(results: list[dict], errors: list[dict], model_name: str, synth: list[dict] | None = None) -> None:
    fieldnames = [
        "slug",
        "ytId",
        "status",
        "median_delta",
        "p95_abs_delta",
        "consistency_pct",
        "head_delta",
        "tail_delta",
        "total_drift",
        "drift_r2",
        "step_count",
        "max_step",
        "steps",
        "max_outlier_run",
        "max_unmatched_run",
        "lines_past_audio",
        "asr_median_delta",
        "ref_diff",
        "match_pct",
        "matched_lines",
        "eligible_lines",
        "first_start",
        "last_end",
        "audio_duration",
        "neg_start_risk",
        "reasons",
        "credit",
        "title",
    ]
    tmp_csv = CSV_REPORT.with_suffix(".csv.tmp")
    with tmp_csv.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        for r in results:
            writer.writerow(r)
        for e in errors:
            writer.writerow({"slug": e["slug"], "ytId": e["ytId"], "status": "ERROR", "reasons": e["err"]})
        if synth:
            for r in synth:
                writer.writerow(r)
    try:
        os.replace(tmp_csv, CSV_REPORT)
    except PermissionError:
        print(f"  [WARN] {CSV_REPORT} is locked (probably open in Excel). Saved to {tmp_csv}; continuing.")

    counts = {}
    for r in results:
        st = r["status"]
        counts[st] = counts.get(st, 0) + 1

    payload = {
        "model": model_name,
        "deltaConvention": "delta = whisper_ref_start - json_line_start (add delta to json to align)",
        "counts": counts,
        "errorCount": len(errors),
        "errors": errors,
        "results": results,
        "syntheticTests": synth or [],
    }
    atomic_write_text(JSON_REPORT, json.dumps(payload, indent=2, ensure_ascii=False) + "\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Read-only full-audio Whisper sync auditor (v2)")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--calibrate", action="store_true", help="Run on 3 benchmark videos + 8 synthetic tests")
    group.add_argument("--all", action="store_true", help="Audit all 591 videos (resumable from cache)")
    group.add_argument("--only", help="Comma-separated slugs (without .json)")

    parser.add_argument("--model", default="small.en", help="faster-whisper model (default: small.en)")
    parser.add_argument("--browser", default="firefox", help="Browser for yt-dlp cookies (firefox/chrome/edge/none)")
    parser.add_argument("--sleep-min", type=float, default=6.0, help="Min sleep between downloads (seconds)")
    parser.add_argument("--sleep-max", type=float, default=14.0, help="Max sleep between downloads (seconds)")
    parser.add_argument("--force", action="store_true", help="Ignore cached full transcripts and re-download")
    args = parser.parse_args()

    if args.calibrate:
        slugs = list(CALIBRATE_SLUGS)
    elif args.only:
        slugs = [s.strip().removesuffix(".json") for s in args.only.split(",") if s.strip()]
    else:
        slugs = sorted(p.stem for p in VIDEOS_DIR.glob("*.json"))

    WHISPER_FULL_CACHE.mkdir(parents=True, exist_ok=True)
    print(f"[READ-ONLY FULL AUDIT v2] Videos={len(slugs)} | Model={args.model} | Browser={args.browser}")
    print("Delta convention: Δ = whisper_ref_start - json_line_start (add Δ to json to align)")
    print("-" * 92)

    model = None
    results: list[dict] = []
    errors: list[dict] = []
    cached_for_synth: tuple[str, dict, list[list], float] | None = None
    consecutive_errors = 0

    def polite_sleep() -> None:
        if args.sleep_max > 0:
            time.sleep(random.uniform(args.sleep_min, max(args.sleep_min, args.sleep_max)))

    for idx, slug in enumerate(slugs, 1):
        p = VIDEOS_DIR / f"{slug}.json"
        if not p.exists():
            print(f"[{idx:>3}/{len(slugs)}] MISS  {slug} (file not found)")
            continue

        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            yt_id = data.get("ytId", "")
        except Exception as exc:
            errors.append({"slug": slug, "ytId": "", "err": f"bad_json: {exc!r}"})
            print(f"[{idx:>3}/{len(slugs)}] ERR   {slug} (bad_json: {exc!r})")
            continue
        cache_file = WHISPER_FULL_CACHE / f"{yt_id}.{args.model}.b5.v2.json"

        whisper_words = None
        audio_dur = None

        if not args.force and cache_file.exists():
            try:
                cached = json.loads(cache_file.read_text(encoding="utf-8"))
                whisper_words = cached.get("words")
                audio_dur = cached.get("audioDuration") or cached.get("duration")
            except Exception:
                whisper_words = None

        if whisper_words is not None:
            consecutive_errors = 0  # a cached video ends a failure streak (matters on resume)

        if whisper_words is None:
            if model is None:
                from faster_whisper import WhisperModel

                print(f"Loading faster-whisper model '{args.model}' (int8 CPU)...")
                model = WhisperModel(args.model, device="cpu", compute_type="int8")

            try:
                with tempfile.TemporaryDirectory() as tmp:
                    audio_path, info_dur = download_low_bitrate_audio(yt_id, tmp, args.browser)
                    whisper_words, audio_dur = transcribe_full_audio(model, audio_path)
                atomic_write_text(
                    cache_file,
                    json.dumps(
                        {"ytId": yt_id, "infoDuration": info_dur, "audioDuration": audio_dur, "words": whisper_words},
                        ensure_ascii=False,
                    ),
                )
            except Exception as exc:
                err_msg = str(exc)
                errors.append({"slug": slug, "ytId": yt_id, "err": err_msg})
                print(f"[{idx:>3}/{len(slugs)}] ERR   {slug} ({err_msg})")
                if err_msg.startswith("FATAL_STOP:"):
                    print("  -> Stopping immediately to protect cookies/IP. Re-run later to resume from cache.")
                    write_reports(results, errors, args.model)
                    sys.exit(2)
                # A dead video is not a sign of a network / cookie problem.
                if not re.search(
                    r"video unavailable|private video|has been removed|confirm your age|members[- ]only|not available in your country",
                    err_msg,
                    re.IGNORECASE,
                ):
                    consecutive_errors += 1
                if consecutive_errors >= 5:
                    print("  -> 5 errors in a row (network / cookies / yt-dlp?). Stopping; re-run to resume.")
                    write_reports(results, errors, args.model)
                    sys.exit(3)
                polite_sleep()
                continue

            consecutive_errors = 0
            if idx < len(slugs):
                polite_sleep()

        try:
            rec = analyze_video(slug, data, whisper_words, audio_dur)
        except Exception as exc:
            # one malformed file must not kill (and then permanently block) the whole run
            errors.append({"slug": slug, "ytId": yt_id, "err": f"analyze: {exc!r}"})
            print(f"[{idx:>3}/{len(slugs)}] ERR   {slug} (analyze: {exc!r})")
            continue
        results.append(rec)

        if args.calibrate and slug == "can-you-actually-boost-your-immune-system" and audio_dur:
            cached_for_synth = (slug, data, whisper_words, audio_dur)

        md = f"{rec['median_delta']:+.2f}s" if rec["median_delta"] is not None else "N/A"
        asr_s = f" | asr={rec['asr_median_delta']:+.2f}s" if rec["asr_median_delta"] is not None else ""
        print(
            f"[{idx:>3}/{len(slugs)}] {rec['status']:13s} {slug} | "
            f"Δ={md} (cons={rec['consistency_pct']}%, step={rec['max_step']}s, drift={rec['total_drift']}s, match={rec['match_pct']}%)"
            f"{asr_s} | {rec['reasons']}"
        )

        if idx % 10 == 0:
            write_reports(results, errors, args.model)

    synth_results: list[dict] = []
    if args.calibrate and cached_for_synth is not None:
        print("\n" + "-" * 92)
        print("IN-MEMORY SYNTHETIC SELF-TESTS (zero downloads, zero file writes):")
        synth_results = run_synthetic_tests(*cached_for_synth)
        for sr in synth_results:
            md = f"{sr['median_delta']:+.2f}s" if sr["median_delta"] is not None else "N/A"
            print(
                f"  {sr['verdict']}  {sr['status']:13s} {sr['slug']} | expected={sr['expected']} | "
                f"Δ={md}, step={sr['max_step']}s, drift={sr['total_drift']}s, past={sr['lines_past_audio']}, unmatch={sr['max_unmatched_run']} | {sr['reasons']}"
            )

    write_reports(results, errors, args.model, synth=synth_results)

    print("\n" + "=" * 92)
    counts = {}
    for r in results:
        st = r["status"]
        counts[st] = counts.get(st, 0) + 1
    print(f"DONE (READ-ONLY). Checked: {len(results)} | Errors: {len(errors)} | Breakdown: {counts}")
    print(f"CSV Report : {CSV_REPORT}")
    print(f"JSON Report: {JSON_REPORT}")


if __name__ == "__main__":
    main()
