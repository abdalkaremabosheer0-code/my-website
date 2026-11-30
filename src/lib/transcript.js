// تحويل نص الترجمة (من يوتيوب أو SRT/VTT) إلى جمل لها وقت بداية ونهاية.

export function parseYouTubeId(input) {
  const s = String(input || '').trim()
  if (/^[\w-]{11}$/.test(s)) return s
  try {
    const u = new URL(s)
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.slice(1).split('/')[0]
      return id.length >= 11 ? id.slice(0, 11) : null
    }
    const v = u.searchParams.get('v')
    if (v && v.length >= 11) return v.slice(0, 11)
    const m = u.pathname.match(/\/(?:embed|shorts|live|v)\/([\w-]{11})/)
    if (m) return m[1]
  } catch {
    /* not a URL */
  }
  return null
}

export function toSeconds(str) {
  const parts = String(str).trim().replace(',', '.').split(':')
  if (parts.length < 1 || parts.length > 3) return NaN
  const nums = parts.map(Number)
  if (nums.some((n) => Number.isNaN(n))) return NaN
  return nums.reduce((acc, n) => acc * 60 + n, 0)
}

const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' }

function clean(text) {
  let t = text.replace(/&(?:amp|quot|#39|lt|gt|nbsp);/g, (m) => ENTITIES[m])
  t = t.replace(/<[^>]+>/g, '').replace(/\[[^\]]*\]/g, '').replace(/[♪♫]/g, '')
  t = t.replace(/^\s*(?:>>|-)\s*/, '')
  return t.replace(/\s+/g, ' ').trim()
}

function parseCaptions(text) {
  const cues = []
  text.split(/\n\s*\n/).forEach((block) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean)
    const i = lines.findIndex((l) => l.includes('-->'))
    if (i === -1) return
    const [a, b] = lines[i].split('-->').map((s) => s.trim().split(/\s+/)[0])
    const t = clean(lines.slice(i + 1).join(' '))
    const start = toSeconds(a)
    const end = toSeconds(b)
    if (t && !Number.isNaN(start) && !Number.isNaN(end)) cues.push({ start, end, text: t })
  })
  return cues
}

// الأوقات قد تأتي بأشكال: 0:09 أو (0:09) أو [0:09]، وحدها في سطر أو في بداية السطر مع النص
const TS = '(?:\\d{1,2}:)?\\d{1,2}:\\d{2}'
const TS_ONLY = new RegExp(`^[(\\[]?(${TS})[)\\]]?$`)
const TS_INLINE = new RegExp(`^[(\\[]?(${TS})[)\\]]?\\s*[-–:]?\\s*(.+)$`)
const TS_ANYWHERE = new RegExp(`(?:^|\\s)[(\\[]?(${TS})[)\\]]?(?=\\s|$)`, 'g')

function finishCues(cues) {
  return cues.map((c) => ({ ...c, text: clean(c.text) })).filter((c) => c.text && !Number.isNaN(c.start))
}

function parseByLines(text) {
  const cues = []
  let cur = null
  text.split('\n').map((l) => l.trim()).filter(Boolean).forEach((line) => {
    const only = line.match(TS_ONLY)
    if (only) {
      cur = { start: toSeconds(only[1]), text: '' }
      cues.push(cur)
      return
    }
    const m = line.match(TS_INLINE)
    if (m) {
      cur = { start: toSeconds(m[1]), text: m[2] }
      cues.push(cur)
      return
    }
    if (cur) cur.text += (cur.text ? ' ' : '') + line
  })
  return finishCues(cues)
}

// احتياط: إذا ضاعت الأسطر (كل النص في سطر واحد) نقسم عند كل وقت نجده
function parseByMarkers(text) {
  const flat = text.replace(/\n/g, ' ')
  const marks = []
  let m
  TS_ANYWHERE.lastIndex = 0
  while ((m = TS_ANYWHERE.exec(flat)) !== null) {
    marks.push({ start: toSeconds(m[1]), from: m.index + m[0].length, at: m.index })
  }
  const cues = marks.map((mk, i) => ({
    start: mk.start,
    text: flat.slice(mk.from, i + 1 < marks.length ? marks[i + 1].at : flat.length),
  }))
  return finishCues(cues)
}

function parsePlain(text) {
  const byLines = parseByLines(text)
  return byLines.length >= 3 ? byLines : parseByMarkers(text)
}

export function parseTranscript(raw) {
  const text = String(raw || '').replace(/\r/g, '')
  const cues = text.includes('-->') ? parseCaptions(text) : parsePlain(text)
  return cues.sort((a, b) => a.start - b.start)
}

const SENTENCE_END = /[.?!]["')\]]*$/

// join: ندمج الأسطر القصيرة في جمل (مناسبة للتكرار). minSec/maxSec حدود طول الجملة.
export function buildSegments(cues, { join = true, minSec = 3, maxSec = 8, tailSec = 4 } = {}) {
  const items = cues.map((c, i) => {
    const next = cues[i + 1]
    const end = c.end != null ? c.end : next ? next.start : c.start + tailSec
    return { start: c.start, end: Math.max(end, c.start + 0.8), text: c.text }
  })

  const out = []
  if (!join) {
    items.forEach((c) => {
      if (c.end - c.start >= 0.6) out.push({ start: c.start, end: c.end, text: c.text })
    })
  } else {
    let cur = null
    items.forEach((c) => {
      // لا نجعل الجملة أطول من maxSec إذا كانت قد وصلت للحد الأدنى
      if (cur && c.end - cur.start > maxSec && cur.end - cur.start >= minSec) {
        out.push(cur)
        cur = null
      }
      if (!cur) cur = { start: c.start, end: c.end, text: c.text }
      else {
        cur.text += ' ' + c.text
        cur.end = c.end
      }
      const len = cur.end - cur.start
      if (len >= maxSec || (len >= minSec && SENTENCE_END.test(cur.text))) {
        out.push(cur)
        cur = null
      }
    })
    if (cur) out.push(cur)
  }

  return out.map((s) => ({
    start: Math.round(s.start * 100) / 100,
    end: Math.round(s.end * 100) / 100,
    en: s.text,
    ar: '',
  }))
}
