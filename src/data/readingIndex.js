// فهرس خفيف للقراءات (بدون النص الكامل/القاموس/التوقيتات) — للداشبورد وقوائم المكتبة.
import { BASE_READINGS } from './baseReadings.js'
import { EXTRA_READINGS_INDEX, READING_FILE_MAP } from 'virtual:sayit-reading-index'

function metaOf(r) {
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

const seen = new Set()
export const READINGS_INDEX = [...BASE_READINGS.map(metaOf), ...EXTRA_READINGS_INDEX].filter((r) => {
  if (!r || !r.id || seen.has(r.id)) return false
  seen.add(r.id)
  return true
})

export { READING_FILE_MAP }
