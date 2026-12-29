// أقسام الفيديوهات وأيقونة كل قسم (الصور في public/images)
export const CATEGORIES = {
  humor: { label: 'Humor', icon: 'topic-humor.png' },
  street: { label: 'Street talk', icon: 'topic-interviews.png' },
  interviews: { label: 'Interviews', icon: 'topic-interviews.png' },
  podcasts: { label: 'Podcasts', icon: 'topic-podcasts.png' },
  entertainment: { label: 'Entertainment', icon: 'topic-entertainment.webp' },
  biology: { label: 'Biology', icon: 'topic-biology.png' },
  chemistry: { label: 'Chemistry', icon: 'topic-chemistry.png' },
  physics: { label: 'Physics', icon: 'topic-physics.png' },
  technology: { label: 'Technology', icon: 'topic-technology.png' },
  health: { label: 'Health', icon: 'topic-health.png' },
  sports: { label: 'Sports', icon: 'topic-sports.png' },
  news: { label: 'News', icon: 'topic-news.png' },
  food: { label: 'Food', icon: 'topic-food.png' },
  animals: { label: 'Animals', icon: 'topic-animals.png' },
  'daily-life': { label: 'Daily life', icon: 'topic-daily-life.webp' },
  education: { label: 'Education', icon: 'topic-education.webp' },
  work: { label: 'Work', icon: 'topic-work.webp' },
  travel: { label: 'Travel', icon: 'topic-travel.webp' },
  opinions: { label: 'Opinions', icon: 'topic-opinions.webp' },
  'social-life': { label: 'Social life', icon: 'topic-social-life.webp' },
  storytelling: { label: 'Storytelling', icon: 'topic-storytelling.webp' },
  documentary: { label: 'Documentary', icon: 'prop-filmstrip.png' },
}

export function categoryOf(id) {
  return CATEGORIES[id] || { label: id, icon: 'prop-clapper.png' }
}
