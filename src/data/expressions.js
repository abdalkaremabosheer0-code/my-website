// بنك التعابير الاصطلاحية (Idioms) والأمثال (Proverbs) والاقتباسات (Quotes) لموقع sayit.
// يدعم التحميل التلقائي لأي ملفات JSON إضافية داخل src/data/expressions/*.json

export const EXP_TYPES = [
  { id: 'all', label: 'All' },
  { id: 'idiom', label: 'Idioms' },
  { id: 'proverb', label: 'Proverbs' },
  { id: 'quote', label: 'Quotes' },
]

export const EXP_VIBES = [
  { id: 'all', label: 'All Vibes' },
  { id: 'everyday', label: 'Everyday' },
  { id: 'work', label: 'Work & Study' },
  { id: 'motivation', label: 'Motivation' },
  { id: 'wisdom', label: 'Wisdom' },
]

import { BASE_EXPRESSIONS } from './baseExpressions.js'

// تحميل تلقائي مباشر (بدون شروط) لأي ملفات JSON إضافية داخل src/data/expressions/*.json
const extraModules = import.meta.glob('./expressions/*.json', { eager: true })
const EXTRA_EXPRESSIONS = Object.values(extraModules).flatMap((m) => {
  const raw = m && m.default ? m.default : m
  if (Array.isArray(raw)) return raw
  if (raw && Array.isArray(raw.items)) return raw.items
  return raw && raw.en ? [raw] : []
})

const seen = new Set()
const seenText = new Set()
export const EXPRESSIONS = [...BASE_EXPRESSIONS, ...EXTRA_EXPRESSIONS].filter((x) => {
  if (!x || !x.en) return false
  const slug = String(x.slug || x.en).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  const normText = String(x.en).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  if (!slug || seen.has(slug) || (normText && seenText.has(normText))) return false
  seen.add(slug)
  if (normText) seenText.add(normText)
  x.slug = slug
  return true
})

export function getExpressionOfTheDay(d = new Date()) {
  if (!EXPRESSIONS.length) return null
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
  return EXPRESSIONS[seed % EXPRESSIONS.length]
}

export function typeLabel(id) {
  return (EXP_TYPES.find((t) => t.id === id) || { label: id }).label
}

export function vibeLabel(id) {
  return (EXP_VIBES.find((v) => v.id === id) || { label: id }).label
}
