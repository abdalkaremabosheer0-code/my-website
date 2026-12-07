// مكتبة المسلسلات والحلقات المحلية: كل ملف JSON داخل src/data/series/ يُضاف تلقائياً.
// الملفات تُنتجها صفحة /studio (وضع Series Episode).
import { enrichVideo } from '../lib/lesson.js'

const modules = import.meta.glob('./series/*.json', { eager: true })

export const SERIES_EPISODES = Object.values(modules)
  .map((m) => enrichVideo(m.default || m))
  .sort(
    (a, b) =>
      String(a.series || '').localeCompare(String(b.series || '')) ||
      (Number(a.season) || 0) - (Number(b.season) || 0) ||
      (Number(a.episode) || 0) - (Number(b.episode) || 0)
  )
