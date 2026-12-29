// مكتبة الأغاني: كل ملف JSON داخل src/data/music/ يُضاف تلقائياً.
// الفهرس الخفيف يُولَّد تلقائياً، ونص الأغنية الكامل يُحمَّل عند فتحها فقط.
import { enrichVideo } from '../lib/lesson.js'
import { MUSIC_INDEX, MUSIC_FILE_MAP } from 'virtual:sayit-music-index'

const loaders = import.meta.glob('./music/*.json')

export const MUSIC_TRACKS = MUSIC_INDEX

const cache = new Map()
const inflight = new Map()

export function getCachedMusic(id) {
  return cache.get(id) || null
}

export function loadMusicById(id) {
  if (cache.has(id)) return Promise.resolve(cache.get(id))
  if (inflight.has(id)) return inflight.get(id)
  const loader = loaders[MUSIC_FILE_MAP[id] || `./music/${id}.json`]
  if (!loader) return Promise.resolve(null)
  const p = loader()
    .then((m) => {
      const full = enrichVideo(m.default || m)
      cache.set(id, full)
      return full
    })
    .finally(() => inflight.delete(id))
  inflight.set(id, p)
  return p
}
