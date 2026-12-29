// بنك المفردات الأساسية لموقع sayit.
// كل كلمة لها صفحة تفصيلية مستقلة (/vocabulary/:slug) تضم: التعريف، عائلة الكلمة، المتلازمات، المرادفات والأضداد، وأمثلة واقعية.

export const VOCAB_LEVELS = ['All', 'A2', 'B1', 'B2', 'C1']

export const VOCAB_TOPICS = [
  { id: 'all', label: 'All Topics' },
  { id: 'daily', label: 'Daily Life' },
  { id: 'academic', label: 'Academic' },
  { id: 'work', label: 'Work & Career' },
  { id: 'mindset', label: 'Mindset' },
]

import { BASE_WORDS } from './baseVocab.js'

// تحميل تلقائي لأي حزم كلمات مضافة من /studio داخل src/data/vocab/*.json
const extraModules = import.meta.glob('./vocab/*.json', { eager: true })
const EXTRA_WORDS = Object.values(extraModules).flatMap((m) => {
  const raw = m && m.default ? m.default : m
  if (Array.isArray(raw)) return raw
  if (raw && Array.isArray(raw.words)) return raw.words
  return raw && raw.word ? [raw] : []
})

const seenSlugs = new Set()
export const VOCAB_WORDS = [...BASE_WORDS, ...EXTRA_WORDS].filter((w) => {
  if (!w || !w.word) return false
  const slug = String(w.slug || w.word).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (!slug || seenSlugs.has(slug)) return false
  seenSlugs.add(slug)
  w.slug = slug
  w.family = Array.isArray(w.family) ? w.family : []
  w.collocations = Array.isArray(w.collocations) ? w.collocations : []
  w.synonyms = Array.isArray(w.synonyms) ? w.synonyms : []
  w.antonyms = Array.isArray(w.antonyms) ? w.antonyms : []
  w.examples = Array.isArray(w.examples) ? w.examples : []
  return true
})

export const PHRASAL_WORDS = VOCAB_WORDS.filter((w) => w.topic === 'phrasal')
export const REGULAR_WORDS = VOCAB_WORDS.filter((w) => w.topic !== 'phrasal')

export function getWordOfTheDay(d = new Date()) {
  if (!VOCAB_WORDS.length) return null
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
  return VOCAB_WORDS[seed % VOCAB_WORDS.length]
}

export function findWordBySlug(slug) {
  const s = String(slug || '').toLowerCase()
  return VOCAB_WORDS.find((w) => w.slug === s || w.word.toLowerCase() === s) || null
}

export function topicLabel(id) {
  if (id === 'phrasal') return 'Phrasal Verbs'
  return (VOCAB_TOPICS.find((t) => t.id === id) || { label: id }).label
}

export { speakWord } from '../lib/speech.js'
