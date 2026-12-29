// المكتبة: كل ملف JSON داخل src/data/videos/ يُضاف تلقائياً (لا حاجة لتعديل هذا الملف).
// الفهرس الخفيف (العنوان، الإحصاءات...) يُولَّد تلقائياً، ونص الدرس الكامل يُحمَّل عند فتحه فقط.
import { enrichVideo } from '../lib/lesson.js'
import { VIDEOS_INDEX, VIDEO_FILE_MAP } from 'virtual:sayit-videos-index'

const loaders = import.meta.glob('./videos/*.json')

export const CURATED = VIDEOS_INDEX

const cache = new Map()
const inflight = new Map()

export function getCachedVideo(id) {
  return cache.get(id) || null
}

export function loadVideoById(id) {
  if (cache.has(id)) return Promise.resolve(cache.get(id))
  if (inflight.has(id)) return inflight.get(id)
  const loader = loaders[VIDEO_FILE_MAP[id] || `./videos/${id}.json`]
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
