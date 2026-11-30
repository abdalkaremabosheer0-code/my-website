// تحليل تقريبي للصوت المسجّل: وقت الكلام الفعلي والتوقفات.
// ملاحظة: هذا تقدير بسيط من طاقة الصوت، وليس حكماً على الطلاقة أو النطق.

const FRAME_SEC = 0.05
const BRIDGE_FRAMES = 4 // فجوات أقصر من 0.2 ثانية تعتبر جزءاً من الكلام (بين الكلمات)
const THINKING_BREAK_SEC = 1.5 // أي صمت داخل الكلام أطول من هذا يعتبر "وقفة تفكير"

export function analyzeSpeech(samples, sampleRate) {
  const frame = Math.floor(sampleRate * FRAME_SEC)
  const n = Math.floor(samples.length / frame)
  if (n < 20) return null

  const rms = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let sum = 0
    const o = i * frame
    for (let j = 0; j < frame; j++) {
      const v = samples[o + j]
      sum += v * v
    }
    rms[i] = Math.sqrt(sum / frame)
  }

  const sorted = Array.from(rms).sort((a, b) => a - b)
  const pct = (q) => sorted[Math.min(n - 1, Math.floor(q * n))]
  const floor = pct(0.1)
  const peak = pct(0.9)
  if (peak < 0.004) return null // تسجيل صامت تقريباً
  const threshold = Math.max(0.006, floor + 0.25 * (peak - floor))

  const voiced = Array.from(rms, (v) => v > threshold)

  // ربط الفجوات القصيرة
  let i = 0
  while (i < n) {
    if (!voiced[i]) {
      let j = i
      while (j < n && !voiced[j]) j++
      if (i > 0 && j < n && j - i <= BRIDGE_FRAMES) {
        for (let k = i; k < j; k++) voiced[k] = true
      }
      i = j
    } else {
      i++
    }
  }

  const first = voiced.indexOf(true)
  const last = voiced.lastIndexOf(true)
  if (first === -1 || last - first < 20) return null

  // الصمت قبل أول كلمة وبعد آخر كلمة لا يُحسب
  const pauses = []
  i = first
  while (i <= last) {
    if (!voiced[i]) {
      let j = i
      while (j <= last && !voiced[j]) j++
      pauses.push((j - i) * FRAME_SEC)
      i = j
    } else {
      i++
    }
  }

  let voicedFrames = 0
  for (let k = first; k <= last; k++) if (voiced[k]) voicedFrames++

  return {
    total: samples.length / sampleRate,
    span: (last - first + 1) * FRAME_SEC,
    voicedSec: voicedFrames * FRAME_SEC,
    breaks: pauses.filter((d) => d >= THINKING_BREAK_SEC).length,
    longest: pauses.length ? Math.max(...pauses) : 0,
    startDelay: first * FRAME_SEC,
  }
}
