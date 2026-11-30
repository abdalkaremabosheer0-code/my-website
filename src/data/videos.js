// المكتبة: كل ملف JSON داخل src/data/videos/ يُضاف تلقائياً (لا حاجة لتعديل هذا الملف).
// الملفات تُنتجها صفحة /studio. الإحصاءات (الصعوبة، السرعة، الطول) تُحسب هنا عند التحميل.
import { enrichVideo } from '../lib/lesson.js'

const modules = import.meta.glob('./videos/*.json', { eager: true })

export const CURATED = Object.values(modules)
  .map((m) => enrichVideo(m.default || m))
  .sort((a, b) => (a.order || 0) - (b.order || 0) || a.title.localeCompare(b.title))
