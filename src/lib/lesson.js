// محرّك الاستوديو: يحوّل (SRT + درس Gemini + بطاقة Gemini) إلى ملف فيديو نهائي،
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

const IN_WORD = /[A-Za-z0-9'’]/
const AR_RE = /[\u0600-\u06FF]/
const stripMarks = (s) => String(s || '').replace(/[\u064B-\u0652\u0640]/g, '')
const norm = (s) => String(s || '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim()

// ---------- SRT ----------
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
    blocks.push({ n, start, end, text: lines.slice(ai + 1).join(' ').replace(/<[^>]+>/g, '').trim() })
  })
  return blocks
}

// نزيل أصوات الخلفية وإعلانات أدوات النسخ
export function stripCredits(text) {
  let t = String(text || '')
  t = t.replace(/\(?\s*transcribed by[^)]*\)?\.?/gi, ' ')
  t = t.replace(/\(?[^()]*turboscribe[^()]*\)?/gi, ' ')
  t = t.replace(/go unlimited to remove this message\.?/gi, ' ')
  t = t.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*(music|applause|laughter|laughs)[^)]*\)/gi, ' ').replace(/[♪♫]/g, ' ')
  return t.replace(/\s+/g, ' ').trim()
}

// ---------- JSON لاصق من Gemini ----------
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

function locate(text, needle) {
  const lower = norm(text).toLowerCase()
  const n = norm(needle).toLowerCase()
  if (!n) return -1
  let from = 0
  for (;;) {
    const i = lower.indexOf(n, from)
    if (i === -1) return -1
    const j = i + n.length
    const before = i === 0 || !IN_WORD.test(lower[i - 1])
    const after = j >= lower.length || !IN_WORD.test(lower[j])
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
  let d = hardPerLine < 0.8 ? 0 : hardPerLine < 1.6 ? 1 : 2
  if (wpm > 170) d = Math.min(2, d + 1)
  if (wpm < 110) d = Math.max(0, d - 1)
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
      length: durationSec < 90 ? 'short' : durationSec <= 180 ? 'medium' : 'long',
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

// ---------- التركيب الكامل ----------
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
  const lesson = parseJsonLoose(lessonText, 'Lesson JSON', errors)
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

  const byN = new Map(blocks.map((b) => [b.n, b]))
  const covered = new Set()
  let prevTo = 0
  const lines = []

  lesson.lines.forEach((ln, i) => {
    const label = `Line ${i + 1}`
    const from = Number(ln.from)
    const to = Number(ln.to)
    if (!Number.isInteger(from) || !Number.isInteger(to) || from > to) {
      errors.push(`${label}: from/to are not valid block numbers`)
      return
    }
    if (!byN.has(from) || !byN.has(to)) {
      errors.push(`${label}: SRT block ${!byN.has(from) ? from : to} does not exist`)
      return
    }
    if (from <= prevTo) errors.push(`${label}: blocks ${from}-${to} overlap the previous line`)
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
      let m = raw.arMatch != null ? raw.arMatch : raw.ar_match
      m = m ? String(m).trim() : ''
      if (!w.en) return
      const key = w.en.toLowerCase()
      if (!/\s/.test(w.en) && FUNCTION_WORDS.has(key)) {
        dropped++
        return
      }
      const gloss = stripMarks(w.ar).trim()
      if (!AR_RE.test(gloss) || gloss.length <= 1 || AR_BOUND.has(gloss) || /^\u0640|\u0640$/.test(w.ar)) {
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
          // نختار التكرار الأقرب لموضع الكلمة في الجملة الإنجليزية، ثم نوسّعه بكلمة مجاورة ليصير فريداً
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
    if (dropped) fixes.push(`${label}: removed ${dropped} entr${dropped === 1 ? 'y' : 'ies'} (function words or meaningless fragments)`)
    const hardN = words.filter((w) => w.hard).length
    if (hardN > 4) warnings.push(`${label}: ${hardN} hard words (more than 4)`)

    lines.push({
      start: Math.round(byN.get(from).start * 100) / 100,
      end: Math.round(byN.get(to).end * 100) / 100,
      en, ar, note, words,
    })
  })

  // كتل SRT غير مغطاة (نتجاهل ما كان صوتاً أو إعلاناً فقط)
  const missing = blocks.filter((b) => !covered.has(b.n) && stripCredits(b.text)).map((b) => b.n)
  if (missing.length) {
    const ranges = []
    missing.forEach((n) => {
      const last = ranges[ranges.length - 1]
      if (last && n === last[1] + 1) last[1] = n
      else ranges.push([n, n])
    })
    errors.push('SRT blocks not used by any line: ' + ranges.map((r) => (r[0] === r[1] ? r[0] : `${r[0]}-${r[1]}`)).join(', '))
  }

  // القائمة المتصلة: نبقي ما يظهر فعلاً في النص فقط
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
