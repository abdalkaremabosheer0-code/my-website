// تجهيز الجملة للعرض: الكلمات القابلة للضغط، تظليل الكلمات الصعبة بالإنجليزي، وما يقابلها بالعربي.

const WORD_RE = /['’]?[A-Za-z0-9][A-Za-z0-9'’-]*/g
const ALNUM = /[A-Za-z0-9]/

function findEntry(line, word) {
  const w = word.toLowerCase().replace(/’/g, "'")
  const bare = w.replace(/^'+/, '')
  const eq = (e, target) => e.en && e.en.toLowerCase().replace(/’/g, "'") === target
  return (
    (line.words || []).find((e) => !e.hard && eq(e, w)) ||
    (line.words || []).find((e) => eq(e, w)) ||
    (bare !== w && ((line.words || []).find((e) => !e.hard && eq(e, bare)) || (line.words || []).find((e) => eq(e, bare)))) ||
    null
  )
}

// مواضع الكلمات الصعبة داخل الجملة الإنجليزية (يتجاهل ما وضعه المستخدم في "أعرفها" وأي كلمة فارغة)
function hardRanges(line, known) {
  const lower = String(line.en || '').toLowerCase().replace(/’/g, "'")
  const used = []
  const out = []
  ;(line.words || [])
    .filter((w) => w && w.hard && w.en && w.en.trim() && !known.has(w.en.trim().toLowerCase()))
    .forEach((w) => {
      const needle = w.en.trim().toLowerCase().replace(/’/g, "'")
      if (!needle) return
      let from = 0
      while (from <= lower.length) {
        const i = lower.indexOf(needle, from)
        if (i === -1) break
        const j = i + needle.length
        const before = i === 0 || !ALNUM.test(line.en[i - 1])
        const after = j >= line.en.length || !ALNUM.test(line.en[j])
        const overlap = used.some((r) => i < r.end && j > r.start)
        if (before && after && !overlap) {
          used.push({ start: i, end: j })
          out.push({ start: i, end: j, entry: w })
          break
        }
        from = i + 1
      }
    })
  return out.sort((a, b) => a.start - b.start)
}

// أجزاء الجملة الإنجليزية: gap (مسافات وعلامات)، word (كلمة قابلة للضغط)، hard (كلمة/عبارة مظللة)
export function englishSegments(line, known) {
  const segs = []
  const softPhrases = (line.words || [])
    .filter((w) => w && w.en && /\s/.test(w.en.trim()) && (!w.hard || known.has(w.en.trim().toLowerCase())))
    .sort((a, b) => b.en.trim().length - a.en.trim().length)

  const emitWords = (text) => {
    let last = 0
    let m
    WORD_RE.lastIndex = 0
    while ((m = WORD_RE.exec(text)) !== null) {
      if (m.index > last) segs.push({ type: 'gap', text: text.slice(last, m.index) })
      segs.push({ type: 'word', text: m[0], entry: findEntry(line, m[0]) })
      last = m.index + m[0].length
    }
    if (last < text.length) segs.push({ type: 'gap', text: text.slice(last) })
  }

  const plain = (text) => {
    if (!softPhrases.length) {
      emitWords(text)
      return
    }
    const lower = text.toLowerCase().replace(/’/g, "'")
    const used = []
    const hits = []
    for (const w of softPhrases) {
      const needle = w.en.trim().toLowerCase().replace(/’/g, "'")
      let from = 0
      while (from <= lower.length) {
        const i = lower.indexOf(needle, from)
        if (i === -1) break
        const j = i + needle.length
        const before = i === 0 || !ALNUM.test(text[i - 1])
        const after = j >= text.length || !ALNUM.test(text[j])
        const overlap = used.some((r) => i < r.end && j > r.start)
        if (before && after && !overlap) {
          used.push({ start: i, end: j })
          hits.push({ start: i, end: j, entry: w })
          from = j
          continue
        }
        from = i + 1
      }
    }
    if (!hits.length) {
      emitWords(text)
      return
    }
    hits.sort((a, b) => a.start - b.start)
    let p = 0
    for (const h of hits) {
      if (h.start > p) emitWords(text.slice(p, h.start))
      segs.push({ type: 'word', text: text.slice(h.start, h.end), entry: h.entry })
      p = h.end
    }
    if (p < text.length) emitWords(text.slice(p))
  }

  let pos = 0
  hardRanges(line, known).forEach((r) => {
    if (r.start > pos) plain(line.en.slice(pos, r.start))
    segs.push({ type: 'hard', text: line.en.slice(r.start, r.end), entry: r.entry })
    pos = r.end
  })
  if (pos < line.en.length) plain(line.en.slice(pos))
  return segs
}

// أجزاء الجملة العربية: النص العادي، وما يقابل الكلمات المظللة (بنفس لونها)
export function arabicSegments(line, known) {
  const ar = String(line.ar || '')
  const marks = []
  ;(line.words || []).forEach((w) => {
    if (!w || !w.hard || !w.en || !w.en.trim() || known.has(w.en.trim().toLowerCase())) return
    const needle = String(w.arMatch || '').trim()
    if (!needle) return
    const i = ar.indexOf(needle)
    if (i === -1) return
    const end = i + needle.length
    if (marks.some((m) => i < m.end && end > m.start)) return
    marks.push({ start: i, end, kind: w.kind || 'word' })
  })
  marks.sort((a, b) => a.start - b.start)
  const segs = []
  let pos = 0
  marks.forEach((m) => {
    if (m.start > pos) segs.push({ text: ar.slice(pos, m.start) })
    segs.push({ text: ar.slice(m.start, m.end), kind: m.kind })
    pos = m.end
  })
  if (pos < ar.length) segs.push({ text: ar.slice(pos) })
  return segs
}
