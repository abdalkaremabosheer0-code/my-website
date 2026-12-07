// مكتبة الأغاني: كل ملف JSON داخل src/data/music/ يُضاف تلقائياً.
// الملفات تُنتجها صفحة /studio (وضع Music Track).
import { enrichVideo } from '../lib/lesson.js'

const modules = import.meta.glob('./music/*.json', { eager: true })

export const MUSIC_TRACKS = Object.values(modules)
  .map((m) => enrichVideo(m.default || m))
  .sort((a, b) => (a.order || 0) - (b.order || 0) || a.title.localeCompare(b.title))
