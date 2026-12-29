// Vite plugin: يولّد "فهارس خفيفة" تلقائياً من ملفات JSON داخل src/data/*
// حتى لا يُحمَّل نص كل الدروس دفعة واحدة. لا يعدّل أي ملف محتوى؛ يقرأ فقط.
// أي ملف JSON جديد/محذوف/معدَّل يُلتقط تلقائياً في dev (مع إعادة تحميل) وفي build.
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const DATA = path.join(ROOT, 'src', 'data')
const posix = (p) => p.split(path.sep).join('/')

const IDS = {
  videos: 'virtual:sayit-videos-index',
  music: 'virtual:sayit-music-index',
  reading: 'virtual:sayit-reading-index',
  vocab: 'virtual:sayit-vocab-mini',
  expressions: 'virtual:sayit-expressions-mini',
}
const RESOLVED = Object.fromEntries(Object.values(IDS).map((v) => [v, '\0' + v]))

function listJson(sub) {
  const dir = path.join(DATA, sub)
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => ({ file: f, full: path.join(dir, f) }))
}

function readJson(full) {
  return JSON.parse(fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, ''))
}

// نفس معادلة enrichVideo في src/lib/lesson.js
function computeStats(v) {
  const lines = v.lines || []
  const words = lines.reduce((n, l) => n + String(l.en || '').split(/\s+/).filter(Boolean).length, 0)
  const speakingSec = lines.reduce((n, l) => n + (l.end - l.start), 0)
  const hardWords = lines.reduce((n, l) => n + (l.words || []).filter((w) => w.hard).length, 0)
  const durationSec = lines.length ? lines[lines.length - 1].end - lines[0].start : 0
  const wpm = speakingSec > 0 ? Math.round(words / (speakingSec / 60)) : 0
  const hardPerLine = lines.length ? hardWords / lines.length : 0
  let d = hardPerLine < 1.15 ? 0 : hardPerLine < 1.75 ? 1 : 2
  if (wpm > 200) d = Math.min(2, d + 1)
  if (wpm < 130) d = Math.max(0, d - 1)
  return {
    sentences: lines.length,
    words,
    hardWords,
    durationSec: Math.round(durationSec),
    wpm,
    speed: wpm < 110 ? 'slow' : wpm <= 160 ? 'normal' : 'fast',
    difficulty: ['easy', 'medium', 'hard'][d],
    length: durationSec < 90 ? 'short' : durationSec <= 180 ? 'medium' : durationSec <= 900 ? 'long' : 'too-long',
  }
}

const byOrderTitle = (a, b) =>
  (a.order || 0) - (b.order || 0) || String(a.title || '').localeCompare(String(b.title || ''))

// نحتفظ بكل حقول البطاقة (كل شيء ما عدا lines)، فتبقى الواجهة كما هي
function buildLessonIndex(sub, varName, mapName) {
  const items = []
  const map = {}
  for (const { file, full } of listJson(sub)) {
    try {
      const v = readJson(full)
      if (!v || !v.id) continue
      // الحقول الثقيلة (lines, summaryAr, learnAr, keyPhrases, connected, license) تُحمَّل مع الدرس الكامل عند فتحه
      const meta = { ...v }
      for (const heavy of ['lines', 'summaryAr', 'learnAr', 'keyPhrases', 'connected', 'license']) delete meta[heavy]
      items.push({ ...meta, stats: computeStats(v) })
      map[v.id] = './' + sub + '/' + file
    } catch {
      /* ملف JSON تالف: يتجاهله الفهرس */
    }
  }
  items.sort(byOrderTitle)
  return `export const ${varName} = ${JSON.stringify(items)}\nexport const ${mapName} = ${JSON.stringify(map)}\n`
}

function readingMeta(r) {
  const firstPlate = (r.paragraphs || []).find((p) => p && p.plate && p.plate.image)
  const meta = {
    id: r.id,
    title: r.title,
    arTitle: r.arTitle,
    type: r.type,
    level: r.level,
    author: r.author,
    voice: r.voice,
    duration: r.duration,
    audio: r.audio,
    cover: r.cover,
    accent: r.accent,
    summaryAr: r.summaryAr,
    book: r.book,
    chapterNumber: r.chapterNumber,
    chapterLabel: r.chapterLabel,
    storyNumber: r.storyNumber,
    storyTitle: r.storyTitle,
    storyArTitle: r.storyArTitle,
    defaultAccent: r.defaultAccent,
    glossaryCount: Object.keys(r.glossary || {}).length,
    firstPlateImage: (firstPlate && firstPlate.plate.image) || '',
  }
  if (r.accents && typeof r.accents === 'object') {
    meta.accents = Object.fromEntries(
      Object.entries(r.accents).map(([k, a]) => [k, { voice: a.voice, duration: a.duration, audio: a.audio, lang: a.lang }]),
    )
  }
  return Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== undefined))
}

function buildReadingIndex() {
  const items = []
  const map = {}
  for (const { file, full } of listJson('reading')) {
    try {
      const raw = readJson(full)
      const arr = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : []
      for (const r of arr) {
        if (!r || !r.id) continue
        items.push(readingMeta(r))
        map[r.id] = './reading/' + file
      }
    } catch {
      /* ignore */
    }
  }
  return `export const EXTRA_READINGS_INDEX = ${JSON.stringify(items)}\nexport const READING_FILE_MAP = ${JSON.stringify(map)}\n`
}

function buildVocabMini() {
  const extra = []
  for (const { full } of listJson('vocab')) {
    try {
      const raw = readJson(full)
      const arr = Array.isArray(raw) ? raw : raw && Array.isArray(raw.words) ? raw.words : raw && raw.word ? [raw] : []
      for (const w of arr) {
        if (!w || !w.word) continue
        extra.push({
          slug: w.slug,
          word: w.word,
          level: w.level,
          pos: w.pos,
          topic: w.topic,
          ipa: w.ipa,
          ar: w.ar,
          definition: w.definition,
          nuanceAr: w.nuanceAr,
          examples: w.examples && w.examples[0] && w.examples[0].en ? [{ en: w.examples[0].en }] : [],
        })
      }
    } catch {
      /* ignore */
    }
  }
  const base = posix(path.join(DATA, 'baseVocab.js'))
  return `import { BASE_WORDS } from '${base}'
const EXTRA = ${JSON.stringify(extra)}
const seen = new Set()
export const VOCAB_MINI = [...BASE_WORDS, ...EXTRA].filter((w) => {
  if (!w || !w.word) return false
  const slug = String(w.slug || w.word).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (!slug || seen.has(slug)) return false
  seen.add(slug)
  w.slug = slug
  return true
})
export function getMiniWordOfTheDay(d = new Date()) {
  if (!VOCAB_MINI.length) return null
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
  return VOCAB_MINI[seed % VOCAB_MINI.length]
}
export function findMiniWordBySlug(slug) {
  const s = String(slug || '').toLowerCase()
  return VOCAB_MINI.find((w) => w.slug === s || String(w.word).toLowerCase() === s) || null
}
`
}

function buildExpressionsMini() {
  const extra = []
  for (const { full } of listJson('expressions')) {
    try {
      const raw = readJson(full)
      const arr = Array.isArray(raw) ? raw : raw && Array.isArray(raw.items) ? raw.items : raw && raw.en ? [raw] : []
      for (const x of arr) {
        if (!x || !x.en) continue
        const o = { slug: x.slug, type: x.type, vibe: x.vibe, author: x.author, en: x.en, ar: x.ar, whenAr: x.whenAr }
        if (x.example) o.example = { en: x.example.en || '', ar: x.example.ar || '' }
        extra.push(Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)))
      }
    } catch {
      /* ignore */
    }
  }
  const base = posix(path.join(DATA, 'baseExpressions.js'))
  return `import { BASE_EXPRESSIONS } from '${base}'
const EXTRA = ${JSON.stringify(extra)}
const seen = new Set()
const seenText = new Set()
export const EXPRESSIONS_MINI = [...BASE_EXPRESSIONS, ...EXTRA].filter((x) => {
  if (!x || !x.en) return false
  const slug = String(x.slug || x.en).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  const normText = String(x.en).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  if (!slug || seen.has(slug) || (normText && seenText.has(normText))) return false
  seen.add(slug)
  if (normText) seenText.add(normText)
  x.slug = slug
  return true
})
export function getMiniExpressionOfTheDay(d = new Date()) {
  if (!EXPRESSIONS_MINI.length) return null
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
  return EXPRESSIONS_MINI[seed % EXPRESSIONS_MINI.length]
}
`
}

const BUILDERS = {
  [IDS.videos]: () => buildLessonIndex('videos', 'VIDEOS_INDEX', 'VIDEO_FILE_MAP'),
  [IDS.music]: () => buildLessonIndex('music', 'MUSIC_INDEX', 'MUSIC_FILE_MAP'),
  [IDS.reading]: buildReadingIndex,
  [IDS.vocab]: buildVocabMini,
  [IDS.expressions]: buildExpressionsMini,
}

const FOLDER_TO_ID = {
  videos: [IDS.videos],
  music: [IDS.music],
  reading: [IDS.reading],
  vocab: [IDS.vocab],
  expressions: [IDS.expressions],
}

export default function sayitDataIndexPlugin() {
  const cache = new Map()
  let reloadTimer = null
  return {
    name: 'sayit-data-index',
    buildStart() {
      cache.clear()
    },
    resolveId(id) {
      return RESOLVED[id] || null
    },
    load(id) {
      const virtualId = id.startsWith('\0') ? id.slice(1) : null
      if (virtualId && BUILDERS[virtualId]) {
        if (cache.has(virtualId)) return cache.get(virtualId)
        const code = BUILDERS[virtualId]()
        cache.set(virtualId, code)
        return code
      }
      return null
    },
    configureServer(server) {
      const onChange = (file) => {
        const rel = posix(path.relative(DATA, file))
        if (!rel.endsWith('.json') && !/^base(Vocab|Expressions|Readings)\.js$/.test(rel)) return
        const folder = rel.split('/')[0]
        const ids =
          FOLDER_TO_ID[folder] ||
          (rel.startsWith('baseVocab')
            ? [IDS.vocab]
            : rel.startsWith('baseExpr')
              ? [IDS.expressions]
              : rel.startsWith('baseReadings')
                ? [IDS.reading]
                : [])
        if (!ids.length) return
        for (const vid of ids) {
          cache.delete(vid)
          const mod = server.moduleGraph.getModuleById('\0' + vid)
          if (mod) server.moduleGraph.invalidateModule(mod)
        }
        clearTimeout(reloadTimer)
        reloadTimer = setTimeout(() => {
          server.ws.send({ type: 'full-reload' })
        }, 350)
      }
      server.watcher.on('add', onChange)
      server.watcher.on('unlink', onChange)
      server.watcher.on('change', onChange)
    },
  }
}
