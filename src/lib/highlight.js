// تجهيز الجملة للعرض: الكلمات القابلة للضغط، تظليل الكلمات الصعبة بالإنجليزي، وما يقابلها بالعربي.

const WORD_RE = /[A-Za-z0-9][A-Za-z0-9'’-]*/g
const IN_WORD = /[A-Za-z0-9'’]/

function findEntry(line, word) {
  const w = word.toLowerCase()
  return (
    line.words.find((e) => !e.hard && e.en.toLowerCase() === w) ||
    line.words.find((e) => e.en.toLowerCase() === w) ||
    null
  )
}

// مواضع الكلمات الصعبة داخل الجملة الإنجليزية (يتجاهل ما وضعه المستخدم في "أعرفها")
function hardRanges(line, known) {
  const lower = line.en.toLowerCase()
  const used = []
  const out = []
  line.words
    .filter((w) => w.hard && !known.has(w.en.toLowerCase()))
    .forEach((w) => {
      const needle = w.en.toLowerCase()
      let from = 0
      for (;;) {
        const i = lower.indexOf(needle, from)
        if (i === -1) break
        const j = i + needle.length
        const before = i === 0 || !IN_WORD.test(line.en[i - 1])
        const after = j >= line.en.length || !IN_WORD.test(line.en[j])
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
  const plain = (text) => {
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
  const marks = []
  line.words.forEach((w) => {
    if (!w.hard || !w.arMatch || known.has(w.en.toLowerCase())) return
    const i = line.ar.indexOf(w.arMatch)
    if (i === -1) return
    const end = i + w.arMatch.length
    if (marks.some((m) => i < m.end && end > m.start)) return
    marks.push({ start: i, end, kind: w.kind })
  })
  marks.sort((a, b) => a.start - b.start)
  const segs = []
  let pos = 0
  marks.forEach((m) => {
    if (m.start > pos) segs.push({ text: line.ar.slice(pos, m.start) })
    segs.push({ text: line.ar.slice(m.start, m.end), kind: m.kind })
    pos = m.end
  })
  if (pos < line.ar.length) segs.push({ text: line.ar.slice(pos) })
  return segs
}
