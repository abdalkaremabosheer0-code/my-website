// محرّك الاستوديو: يحوّل (SRT + درس Gemini + بطاقة Gemini) إلى ملف فيديو أو أغنية أو حلقة مسلسل نهائي،
// بعد فحصه وتنظيفه. دوال نقية (لا تلمس الصفحة) حتى يسهل اختبارها.
import { parseYouTubeId, toSeconds } from './transcript.js'
import { CATEGORIES } from '../data/categories.js'

// كلمات وظيفية لا نعرض لها معنى منفرداً
export const FUNCTION_WORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'is', 'are', 'was', 'were', 'be', 'been', 'am', 'i', 'you', 'he', 'she', 'it',
  'we', 'they', 'me', 'my', 'our', 'us', 'your', 'his', 'her', 'their', 'them', 'and', 'or', 'but', 'so', 'this', 'that', 'not', 'no',
  'with', 'by', 'over', 'do', 'did', 'does', 'have', 'has', 'had', 'will', 'would', 'there', 'if', 'as', 'oh', 'um', 'uh',
  "i'm", "you're", "he's", "she's", "it's", "we're", "they're", "i'll", "you'll", "we'll", "they'll", "i've", "we've", "they've",
  "don't", "doesn't", "didn't", "can't", "won't", "there's", "that's", "what's",
  'can', 'cannot', 'could', 'should', 'may', 'might', 'must', 'shall',
])

// قطع عربية لا تصلح كمعنى مستقل (لواحق الضمائر وحروف الجر)
const AR_BOUND = new Set(['ي', 'ه', 'ها', 'هم', 'هن', 'ك', 'كم', 'ني', 'نا', 'ت', 'وا', 'ون', 'ين', 'ان', 'ة', 'ا', 'ب', 'ل', 'ف', 'و', 'في', 'من', 'على', 'عن', 'إلى', 'مع'])

const ALNUM = /[A-Za-z0-9]/
const AR_RE = /[\u0600-\u06FF]/
const stripMarks = (s) => String(s || '').replace(/[\u064B-\u0652\u0640]/g, '')
const norm = (s) => String(s || '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim()

// ---------- SRT & LRC ----------
function fmtSrtTime(sec) {
  const ms = Math.max(0, Math.round(sec * 1000))
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const f = ms % 1000
  const p = (n, w = 2) => String(n).padStart(w, '0')
  return `${p(h)}:${p(m)}:${p(s)},${p(f, 3)}`
}

function parseLrc(raw) {
  const rows = []
  const re = /\[(\d{1,2}:\d{2}(?:[.,]\d{1,3})?)\]/g
  raw.split('\n').forEach((line) => {
    const times = []
    let m
    re.lastIndex = 0
    while ((m = re.exec(line)) !== null) {
      const t = toSeconds(m[1])
      if (!Number.isNaN(t)) times.push(t)
    }
    if (!times.length) return
    const text = line.replace(re, '').trim()
    times.forEach((t) => rows.push({ start: t, text }))
  })
  rows.sort((a, b) => a.start - b.start)
  const blocks = []
  rows.forEach((r, i) => {
    if (!r.text) return // empty timestamped row marks silence / end of previous line
    const next = rows[i + 1]
    const rawEnd = next ? next.start : r.start + 5
    const end = Math.max(r.start + 0.8, Math.min(rawEnd, r.start + 8))
    const n = blocks.length + 1
    blocks.push({
      n,
      start: r.start,
      end,
      text: r.text,
      raw: `${n}\n${fmtSrtTime(r.start)} --> ${fmtSrtTime(end)}\n${r.text}`,
    })
  })
  return blocks
}

export function parseSrt(text) {
  const raw = String(text || '').replace(/^\uFEFF/, '').replace(/\r/g, '')
  const blocks = []
  raw.split(/\n\s*\n/).forEach((b) => {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean)
    const ai = lines.findIndex((l) => l.includes('-->'))
    if (ai === -1) return
    const n = ai > 0 && /^\d+$/.test(lines[ai - 1]) ? parseInt(lines[ai - 1], 10) : blocks.length + 1
    const [a, b2] = lines[ai].split('-->').map((s) => s.trim().split(/\s+/)[0])
    const start = toSeconds(a)
    const end = toSeconds(b2)
    if (Number.isNaN(start) || Number.isNaN(end)) return
    blocks.push({ n, start, end, text: lines.slice(ai + 1).join(' ').replace(/<[^>]+>/g, '').trim(), raw: b.trim() })
  })
  return blocks.length ? blocks : parseLrc(raw)
}

export function blocksToSrt(blocks) {
  return blocks.map((b) => b.raw).join('\n\n')
}

// تقسيم ملف SRT طويل (مثل حلقة 25 دقيقة) إلى أجزاء متساوية لـ Gemini
export function splitSrtChunks(text, size = 40) {
  const blocks = parseSrt(text)
  const chunks = []
  for (let i = 0; i < blocks.length; i += size) {
    const slice = blocks.slice(i, i + size)
    chunks.push({
      index: chunks.length + 1,
      from: slice[0].n,
      to: slice[slice.length - 1].n,
      count: slice.length,
      start: slice[0].start,
      end: slice[slice.length - 1].end,
      text: slice.map((b) => b.raw).join('\n\n'),
    })
  }
  return chunks
}

// نزيل أصوات الخلفية وإعلانات أدوات النسخ ومقاطع الأغاني
export function stripCredits(text) {
  let t = String(text || '')
  t = t.replace(/\(?\s*transcribed by[^)]*\)?\.?/gi, ' ')
  t = t.replace(/\(?[^()]*turboscribe[^()]*\)?/gi, ' ')
  t = t.replace(/go unlimited to remove this message\.?/gi, ' ')
  t = t.replace(/(?:sync(?:ed)?\s*(?:&|and)\s*corrections|subtitles?\s*by|encoded\s*by|captions?\s*by)[^.\n]*/gi, ' ')
  t = t.replace(/https?:\/\/\S+|www\.\S+|opensubtitles\S*|addic7ed\S*/gi, ' ')
  t = t.replace(/♪[^♪]*♪|♫[^♫]*♫/g, ' ')
  t = t.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*(music|applause|laughter|laughs|cheering|theme)[^)]*\)/gi, ' ').replace(/[♪♫]/g, ' ')
  return t.replace(/\s+/g, ' ').trim()
}

// ---------- JSON لاصق من Gemini (يدعم JSON واحد أو عدة أجزاء ملصوقة وراء بعضها) ----------
export function parseJsonLoose(text, label, errors) {
  const s = String(text || '').trim()
  if (!s) {
    errors.push(`${label}: empty`)
    return null
  }
  const a = s.indexOf('{')
  const b = s.lastIndexOf('}')
  if (a === -1 || b <= a) {
    errors.push(`${label}: no JSON object found`)
    return null
  }
  try {
    return JSON.parse(s.slice(a, b + 1))
  } catch (e) {
    errors.push(`${label}: invalid JSON (${e.message})`)
    return null
  }
}

export function parseLessonChunks(text, errors) {
  const s = String(text || '').trim()
  if (!s) {
    errors.push('Lesson JSON: empty')
    return null
  }
  const singleErr = []
  const one = parseJsonLoose(s, 'Lesson JSON', singleErr)
  if (one && Array.isArray(one.lines)) return one

  const objs = []
  let depth = 0
  let inStr = false
  let esc = false
  let start = -1
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (inStr) {
      if (esc) esc = false
      else if (ch === '\\') esc = true
      else if (ch === '"') inStr = false
      continue
    }
    if (ch === '"') {
      inStr = true
      continue
    }
    if (ch === '{') {
      if (depth === 0) start = i
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0 && start !== -1) {
        try {
          const parsed = JSON.parse(s.slice(start, i + 1))
          if (parsed && Array.isArray(parsed.lines)) objs.push(parsed)
        } catch (e) {
          errors.push(`Lesson JSON chunk ${objs.length + 1}: invalid JSON (${e.message})`)
          return null
        }
        start = -1
      }
    }
  }
  if (!objs.length) {
    errors.push(singleErr[0] || 'Lesson JSON: no valid {"lines":[...]} objects found')
    return null
  }
  return { lines: objs.flatMap((o) => o.lines) }
}

function locate(text, needle) {
  const lower = norm(text).toLowerCase()
  const n = norm(needle).toLowerCase()
  if (!n) return -1
  let from = 0
  for (;;) {
    const i = lower.indexOf(n, from)
    if (i === -1) return -1
    const j = i + n.length
    const before = i === 0 || !ALNUM.test(lower[i - 1])
    const after = j >= lower.length || !ALNUM.test(lower[j])
    if (before && after) return i
    from = i + 1
  }
}

const countOcc = (hay, needle) => (needle ? hay.split(needle).length - 1 : 0)

export function slugify(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
}

// ---------- إحصاءات وصعوبة الفيديو (للفلاتر) ----------
export function enrichVideo(v) {
  const lines = v.lines || []
  const words = lines.reduce((n, l) => n + l.en.split(/\s+/).filter(Boolean).length, 0)
  const speakingSec = lines.reduce((n, l) => n + (l.end - l.start), 0)
  const hardWords = lines.reduce((n, l) => n + l.words.filter((w) => w.hard).length, 0)
  const durationSec = lines.length ? lines[lines.length - 1].end - lines[0].start : 0
  const wpm = speakingSec > 0 ? Math.round(words / (speakingSec / 60)) : 0
  const hardPerLine = lines.length ? hardWords / lines.length : 0
  let d = hardPerLine < 1.15 ? 0 : hardPerLine < 1.75 ? 1 : 2
  if (wpm > 200) d = Math.min(2, d + 1)
  if (wpm < 130) d = Math.max(0, d - 1)
  return {
    ...v,
    stats: {
      sentences: lines.length,
      words,
      hardWords,
      durationSec: Math.round(durationSec),
      wpm,
      speed: wpm < 110 ? 'slow' : wpm <= 160 ? 'normal' : 'fast',
      difficulty: ['easy', 'medium', 'hard'][d],
      length: durationSec < 90 ? 'short' : durationSec <= 180 ? 'medium' : durationSec <= 900 ? 'long' : 'too-long',
    },
  }
}

// ---------- البطاقة ----------
export function readCard(text) {
  const errors = []
  const c = parseJsonLoose(text, 'Card JSON', errors)
  if (!c) return { ok: false, errors }
  return {
    ok: true,
    errors,
    data: {
      title: String(c.title_en || c.title || '').trim(),
      titleAr: String(c.title_ar || c.titleAr || '').trim(),
      category: String(c.category || '').trim(),
      summaryAr: String(c.summary_ar || c.summaryAr || '').trim(),
      learnAr: Array.isArray(c.you_will_learn_ar || c.learnAr) ? (c.you_will_learn_ar || c.learnAr) : [],
      tags: Array.isArray(c.tags) ? c.tags : [],
      keyPhrases: Array.isArray(c.key_phrases || c.keyPhrases) ? (c.key_phrases || c.keyPhrases) : [],
      connected: Array.isArray(c.connected_speech || c.connected) ? (c.connected_speech || c.connected) : [],
    },
  }
}

// ---------- تنظيف وبناء الجمل المشترك بين YouTube و Music و Series ----------
function processLines(blocks, lesson, errors, warnings, fixes, { warnOnUnused = false } = {}) {
  const byN = new Map(blocks.map((b) => [b.n, b]))
  const covered = new Set()
  let prevTo = 0
  const lines = []

  const minN = blocks.length ? blocks[0].n : 1
  const maxN = blocks.length ? blocks[blocks.length - 1].n : 1

  lesson.lines.forEach((ln, i) => {
    const label = `Line ${i + 1}`
    let from = Number(ln.from)
    let to = Number(ln.to)
    if (!Number.isInteger(from) || !Number.isInteger(to)) {
      errors.push(`${label}: from/to are not valid block numbers`)
      return
    }
    if (from > to) {
      const tmp = from
      from = to
      to = tmp
      fixes.push(`${label}: swapped reversed block range (${to}-${from})`)
    }
    if (to > maxN) {
      fixes.push(`${label}: clamped end block ${to} -> ${maxN}`)
      to = maxN
      if (from > maxN) from = maxN
    }
    if (from < minN) {
      fixes.push(`${label}: clamped start block ${from} -> ${minN}`)
      from = minN
      if (to < minN) to = minN
    }
    if (!byN.has(from) || !byN.has(to)) {
      errors.push(`${label}: SRT block ${!byN.has(from) ? from : to} does not exist`)
      return
    }
    if (from <= prevTo) {
      if (to > prevTo && byN.has(prevTo + 1)) {
        fixes.push(`${label}: shifted start block ${from} -> ${prevTo + 1} to fix overlap`)
        from = prevTo + 1
      } else {
        warnings.push(`${label}: blocks ${from}-${to} overlap the previous line`)
      }
    }
    prevTo = Math.max(prevTo, to)
    for (let k = from; k <= to; k++) covered.add(k)

    let en = String(ln.en || '').trim()
    const cleaned = stripCredits(en)
    if (cleaned !== en.replace(/\s+/g, ' ').trim()) fixes.push(`${label}: removed a credit or sound cue from the English text`)
    en = cleaned
    const ar = String(ln.ar || '').replace(/\s+/g, ' ').trim()
    if (!en) {
      errors.push(`${label}: English text is empty`)
      return
    }
    if (!ar) {
      errors.push(`${label}: Arabic translation is missing`)
      return
    }

    let note = String(ln.note || '').trim()
    if (note && !AR_RE.test(note)) {
      fixes.push(`${label}: removed the note because it was not in Arabic ("${note.slice(0, 40)}")`)
      note = ''
    }

    const speaker = String(ln.speaker || '').trim()

    const seen = new Set()
    const words = []
    let dropped = 0
    ;(Array.isArray(ln.words) ? ln.words : []).forEach((raw) => {
      const w = {
        en: norm(raw.en),
        ar: String(raw.ar || '').replace(/\s+/g, ' ').trim(),
        hard: raw.hard === true,
        kind: raw.kind === 'slang' ? 'slang' : 'word',
      }
      const wordNote = String(raw.note || raw.explain || '').trim()
      if (wordNote && AR_RE.test(wordNote)) w.note = wordNote
      const phonetic = String(raw.phonetic || '').trim()
      if (phonetic) w.phonetic = phonetic
      let m = raw.arMatch != null ? raw.arMatch : raw.ar_match
      m = m ? String(m).trim() : ''
      if (!w.en) return
      const key = w.en.toLowerCase()
      const gloss = stripMarks(w.ar).trim()
      if (!AR_RE.test(gloss) || !gloss || /^\u0640|\u0640$/.test(w.ar)) {
        dropped++
        return
      }
      if (seen.has(key)) return
      if (locate(en, w.en) === -1) {
        warnings.push(`${label}: "${w.en}" is not in the English text; removed`)
        return
      }
      seen.add(key)

      if (w.hard) {
        let cnt = countOcc(ar, m)
        if (cnt === 0 && countOcc(ar, w.ar) === 1) {
          m = w.ar
          cnt = 1
          fixes.push(`${label}: "${w.en}": used its Arabic meaning as the highlight`)
        }
        if (cnt > 1) {
          const occ = []
          let p0 = -1
          while ((p0 = ar.indexOf(m, p0 + 1)) !== -1) occ.push(p0)
          const rel = locate(en, w.en) / Math.max(1, en.length)
          let best = occ[0]
          let bestD = Infinity
          occ.forEach((o) => {
            const d = Math.abs(o / Math.max(1, ar.length) - rel)
            if (d < bestD) {
              best = o
              bestD = d
            }
          })
          const unique = (a, b) => {
            const c = ar.slice(a, b)
            return countOcc(ar, c) === 1 ? c : null
          }
          const after = ar.slice(best + m.length).match(/^\s*\S+/)
          const before = ar.slice(0, best).match(/\S+\s*$/)
          const cand =
            (after && unique(best, best + m.length + after[0].length)) ||
            (before && unique(best - before[0].length, best + m.length))
          if (cand) {
            m = cand
            cnt = 1
            fixes.push(`${label}: "${w.en}": made the Arabic highlight unique ("${m}")`)
          }
        }
        if (cnt === 0) warnings.push(`${label}: "${w.en}": no Arabic match found; it will be highlighted in English only`)
        else if (cnt > 1) warnings.push(`${label}: "${w.en}": the Arabic match "${m}" appears ${cnt} times; the first one is used`)
        else w.arMatch = m
        if (cnt >= 1 && !w.arMatch) w.arMatch = m
      }
      words.push(w)
    })
    if (dropped) fixes.push(`${label}: removed ${dropped} entr${dropped === 1 ? 'y' : 'ies'} (empty or non-Arabic meaning)`)
    const hardN = words.filter((w) => w.hard).length
    if (hardN > 4) warnings.push(`${label}: ${hardN} hard words (more than 4)`)

    let startBlock = byN.get(from)
    for (let k = from; k <= to; k++) {
      const b = byN.get(k)
      if (b && stripCredits(b.text)) {
        startBlock = b
        break
      }
    }
    let endBlock = byN.get(to)
    for (let k = to; k >= from; k--) {
      const b = byN.get(k)
      if (b && stripCredits(b.text)) {
        endBlock = b
        break
      }
    }

    const lineObj = {
      start: Math.round(startBlock.start * 100) / 100,
      end: Math.round(endBlock.end * 100) / 100,
      en, ar, note, words,
    }
    if (speaker) lineObj.speaker = speaker
    lines.push(lineObj)
  })

  const missing = blocks.filter((b) => !covered.has(b.n) && stripCredits(b.text))
  if (missing.length) {
    const ranges = []
    missing.forEach((b) => {
      const last = ranges[ranges.length - 1]
      if (last && b.n === last[1] + 1) last[1] = b.n
      else ranges.push([b.n, b.n, b.text])
    })
    const summary = ranges
      .map((r) => (r[0] === r[1] ? `${r[0]} ("${r[2].slice(0, 28)}")` : `${r[0]}-${r[1]} ("${r[2].slice(0, 28)}")`))
      .join(', ')
    const msg = `SRT blocks skipped (not in any line): ${summary}`
    if (warnOnUnused || missing.length <= 3) warnings.push(msg)
    else errors.push(msg)
  }
  return lines
}

// ---------- تركيب فيديو YouTube ----------
export function buildVideo({ url, srtText, lessonText, cardText, title, titleAr, category, credit, license, existing = [], order }) {
  const errors = []
  const warnings = []
  const fixes = []

  const ytId = parseYouTubeId(url)
  if (!ytId) errors.push('Video link: could not find a YouTube video id')
  const dup = ytId && existing.find((v) => v.ytId === ytId)
  if (dup) warnings.push(`This YouTube video is already in the library as "${dup.title}"`)

  const blocks = parseSrt(srtText)
  if (blocks.length < 3) errors.push(`SRT: found only ${blocks.length} blocks`)
  const lesson = parseLessonChunks(lessonText, errors)
  const cardRes = readCard(cardText)
  if (!cardRes.ok) errors.push(...cardRes.errors)
  if (lesson && !Array.isArray(lesson.lines)) errors.push('Lesson JSON: there is no "lines" list')

  const cardData = cardRes.ok ? cardRes.data : {}
  const finalTitle = String(title || cardData.title || '').trim()
  const finalTitleAr = String(titleAr || cardData.titleAr || '').trim()
  const finalCategory = String(category || cardData.category || '').trim()
  if (!finalTitle) errors.push('Title is missing')
  if (!CATEGORIES[finalCategory]) errors.push(`Category "${finalCategory}" is not valid. Choose one from the list`)
  if (!String(credit || '').trim()) errors.push('Credit (channel name) is missing')
  if (errors.length) return { errors, warnings, fixes, video: null }

  const lines = processLines(blocks, lesson, errors, warnings, fixes)

  const allText = lines.map((l) => l.en).join(' ')
  const connected = (cardData.connected || []).filter((c) => {
    const ok = c && c.en && c.ar && locate(allText, String(c.en).replace(/\s*→.*$/, '')) !== -1
    if (!ok && c && c.en) fixes.push(`Connected speech: removed "${c.en}" because it does not appear in the text`)
    return ok
  })
  ;(cardData.keyPhrases || []).forEach((k) => {
    if (k && k.en && locate(allText, k.en) === -1) warnings.push(`Key phrase "${k.en}" is not found in the text (is it a paraphrase?)`)
  })

  let id = slugify(finalTitle) || ytId
  const taken = new Set(existing.map((v) => v.id))
  let n = 2
  const base = id
  while (taken.has(id)) id = `${base}-${n++}`

  const nextOrder = order != null ? order : existing.reduce((m, v) => Math.max(m, v.order || 0), 0) + 1
  if (errors.length) return { errors, warnings, fixes, video: null }

  const video = {
    id, order: nextOrder, ytId, title: finalTitle, titleAr: finalTitleAr, category: finalCategory,
    credit: String(credit).trim(),
    license: String(license || '').trim() || 'All rights reserved by the owner. Played with the official YouTube player; not hosted by this site.',
    summaryAr: cardData.summaryAr || '',
    learnAr: cardData.learnAr || [],
    keyPhrases: (cardData.keyPhrases || []).filter((k) => k && k.en && k.ar),
    connected,
    tags: cardData.tags || [],
    lines,
  }
  return { errors, warnings, fixes, video, stats: enrichVideo(video).stats }
}

// ---------- تركيب أغنية (/music) ----------
export function buildSong({ url, srtText, lessonText, cardText = '', title, titleAr, artist, genre = 'Pop', credit, license, existing = [], order }) {
  const errors = []
  const warnings = []
  const fixes = []

  const ytId = parseYouTubeId(url)
  if (!ytId) errors.push('YouTube link: could not find a video id')
  const dup = ytId && existing.find((v) => v.ytId === ytId)
  if (dup) warnings.push(`This song is already in the music library as "${dup.title}"`)

  const blocks = parseSrt(srtText)
  if (blocks.length < 3) errors.push(`SRT: found only ${blocks.length} blocks`)
  const lesson = parseLessonChunks(lessonText, errors)
  const cardRes = cardText.trim() ? readCard(cardText) : { ok: true, data: {} }
  if (!cardRes.ok) errors.push(...cardRes.errors)
  if (lesson && !Array.isArray(lesson.lines)) errors.push('Lesson JSON: there is no "lines" list')

  const cardData = cardRes.ok ? cardRes.data : {}
  const finalTitle = String(title || cardData.title || '').trim()
  const finalTitleAr = String(titleAr || cardData.titleAr || '').trim()
  const finalArtist = String(artist || credit || '').trim()
  if (!finalTitle) errors.push('Song title is missing')
  if (!finalArtist) errors.push('Artist name is missing')
  if (errors.length) return { errors, warnings, fixes, video: null }

  const lines = processLines(blocks, lesson, errors, warnings, fixes, { warnOnUnused: true })

  const allText = lines.map((l) => l.en).join(' ')
  const connected = (cardData.connected || []).filter((c) => {
    const ok = c && c.en && c.ar && locate(allText, String(c.en).replace(/\s*→.*$/, '')) !== -1
    if (!ok && c && c.en) fixes.push(`Connected speech: removed "${c.en}" because it does not appear in the text`)
    return ok
  })

  let id = slugify(`${finalArtist}-${finalTitle}`) || ytId
  const taken = new Set(existing.map((v) => v.id))
  let n = 2
  const base = id
  while (taken.has(id)) id = `${base}-${n++}`

  const nextOrder = order != null ? order : existing.reduce((m, v) => Math.max(m, v.order || 0), 0) + 1
  if (errors.length) return { errors, warnings, fixes, video: null }

  const song = {
    id,
    kind: 'music',
    order: nextOrder,
    ytId,
    title: finalTitle,
    titleAr: finalTitleAr,
    artist: finalArtist,
    genre: String(genre || 'Pop').trim(),
    credit: String(credit || finalArtist).trim(),
    license: String(license || '').trim() || 'All rights reserved by the owner. Played with the official YouTube player; not hosted by this site.',
    summaryAr: cardData.summaryAr || '',
    learnAr: cardData.learnAr || [],
    keyPhrases: (cardData.keyPhrases || []).filter((k) => k && k.en && k.ar),
    connected,
    tags: cardData.tags || [],
    lines,
  }
  return { errors, warnings, fixes, video: song, stats: enrichVideo(song).stats }
}

// ---------- تركيب حلقة مسلسل محلية (/series) ----------
export function buildEpisode({ series, season = 1, episode = 1, videoFile, srtText, lessonText, cardText = '', title, titleAr, existing = [] }) {
  const errors = []
  const warnings = []
  const fixes = []

  const finalSeries = String(series || '').trim()
  const finalFile = String(videoFile || '').trim().replace(/^.*[/\\]/, '')
  const sNum = Math.max(1, parseInt(season, 10) || 1)
  const eNum = Math.max(1, parseInt(episode, 10) || 1)
  if (!finalSeries) errors.push('Series name is missing')
  if (!finalFile) errors.push('Local video filename is missing (e.g. episode-01.mp4)')

  const blocks = parseSrt(srtText)
  if (blocks.length < 3) errors.push(`SRT: found only ${blocks.length} blocks`)
  const lesson = parseLessonChunks(lessonText, errors)
  const cardRes = cardText.trim() ? readCard(cardText) : { ok: true, data: {} }
  if (!cardRes.ok) errors.push(...cardRes.errors)
  if (lesson && !Array.isArray(lesson.lines)) errors.push('Lesson JSON: there is no "lines" list')

  const cardData = cardRes.ok ? cardRes.data : {}
  const epCode = `S${String(sNum).padStart(2, '0')}E${String(eNum).padStart(2, '0')}`
  const finalTitle = String(title || cardData.title || `${finalSeries} ${epCode}`).trim()
  const finalTitleAr = String(titleAr || cardData.titleAr || '').trim()
  if (errors.length) return { errors, warnings, fixes, video: null }

  const lines = processLines(blocks, lesson, errors, warnings, fixes, { warnOnUnused: true })

  const allText = lines.map((l) => l.en).join(' ')
  const connected = (cardData.connected || []).filter((c) => {
    const ok = c && c.en && c.ar && locate(allText, String(c.en).replace(/\s*→.*$/, '')) !== -1
    if (!ok && c && c.en) fixes.push(`Connected speech: removed "${c.en}" because it does not appear in the text`)
    return ok
  })

  let id = slugify(`${finalSeries}-${epCode}`) || slugify(finalTitle) || `ep-${Date.now()}`
  const taken = new Set(existing.map((v) => v.id))
  let n = 2
  const base = id
  while (taken.has(id)) id = `${base}-${n++}`

  if (errors.length) return { errors, warnings, fixes, video: null }

  const ep = {
    id,
    kind: 'series',
    series: finalSeries,
    season: sNum,
    episode: eNum,
    videoFile: finalFile,
    title: finalTitle,
    titleAr: finalTitleAr,
    summaryAr: cardData.summaryAr || '',
    learnAr: cardData.learnAr || [],
    keyPhrases: (cardData.keyPhrases || []).filter((k) => k && k.en && k.ar),
    connected,
    tags: cardData.tags || [],
    lines,
  }
  return { errors, warnings, fixes, video: ep, stats: enrichVideo(ep).stats }
}

// ---------- بناء أغنية مباشرة من ملف LRC/SRT بدون Gemini ----------
export function buildSongFromTiming({ url, srtText, title, titleAr = '', artist, genre = 'Pop', credit, license, existing = [], order }) {
  const errors = []
  const warnings = []
  const fixes = []

  const ytId = parseYouTubeId(url)
  if (!ytId) errors.push('YouTube link: could not find a video id')
  const dup = ytId && existing.find((v) => v.ytId === ytId)
  if (dup) warnings.push(`This song is already in the music library as "${dup.title}"`)

  const blocks = parseSrt(srtText)
  if (blocks.length < 3) errors.push(`SRT / LRC: found only ${blocks.length} lines`)

  const finalTitle = String(title || '').trim()
  const finalArtist = String(artist || credit || '').trim()
  if (!finalTitle) errors.push('Song title is missing (fill Step 5)')
  if (!finalArtist) errors.push('Artist name is missing (fill Step 5)')
  if (errors.length) return { errors, warnings, fixes, video: null }

  const lines = []
  blocks.forEach((b) => {
    const en = stripCredits(b.text)
    if (!en) return
    lines.push({
      start: Math.round(b.start * 100) / 100,
      end: Math.round(b.end * 100) / 100,
      en,
      ar: '',
      note: '',
      words: [],
    })
  })

  if (!lines.length) {
    errors.push('No lyrics lines remained after cleaning')
    return { errors, warnings, fixes, video: null }
  }

  let id = slugify(`${finalArtist}-${finalTitle}`) || ytId
  const taken = new Set(existing.map((v) => v.id))
  let n = 2
  const base = id
  while (taken.has(id)) id = `${base}-${n++}`

  const nextOrder = order != null ? order : existing.reduce((m, v) => Math.max(m, v.order || 0), 0) + 1
  const song = {
    id,
    kind: 'music',
    order: nextOrder,
    ytId,
    title: finalTitle,
    titleAr: String(titleAr || '').trim(),
    artist: finalArtist,
    genre: String(genre || 'Pop').trim(),
    credit: String(credit || finalArtist).trim(),
    license: String(license || '').trim() || 'All rights reserved by the owner. Played with the official YouTube player; not hosted by this site.',
    summaryAr: '',
    learnAr: [],
    keyPhrases: [],
    connected: [],
    tags: [],
    lines,
  }
  fixes.push(`Built ${lines.length} timed lyric lines directly from LRC/SRT. Use Edit on any line to add Arabic or highlights.`)
  return { errors, warnings, fixes, video: song, stats: enrichVideo(song).stats }
}
