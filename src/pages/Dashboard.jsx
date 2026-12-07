import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CURATED } from '../data/videos.js'
import { MUSIC_TRACKS } from '../data/music.js'
import { READINGS } from '../data/reading.js'
import { EXPRESSIONS, getExpressionOfTheDay } from '../data/expressions.js'
import { VOCAB_WORDS, getWordOfTheDay, speakWord } from '../data/vocabulary.js'
import './Dashboard.css'

function getGoalSec() {
  try {
    const parsed = JSON.parse(localStorage.getItem('sayit-daily-goal'))
    if (Array.isArray(parsed)) return 5 * 60
    const mins = Number(parsed)
    if ([5, 10, 15].includes(mins)) return mins * 60
  } catch { /* ignore */ }
  return 5 * 60
}

const KEYS = {
  STATS: 'sayit-speaking-stats',
  DAYS: 'sayit-days',
  SPEAKING_HISTORY: 'sayit-studio-history',
  KNOWN_WORDS: 'sayit-known-words',
  VOCAB_STUDY: 'sayit-vocab-study-set',
  VOCAB_STUDIED: 'sayit-vocab-studied',
  MY_WORDS: 'sayit-my-words',
  LAST_VIDEO: 'sayit-last-video',
  VIDEO_PROGRESS: 'sayit-video-progress',
  LAST_SONG: 'sayit-last-song',
  MUSIC_PROGRESS: 'sayit-music-progress',
  EXP_FAVS: 'sayit-expressions-favs',
  READING_DONE: 'sayit-reading-done',
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return parsed ?? fallback
  } catch {
    return fallback
  }
}

function dayKey(d) {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function calcStreak(days) {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  let streak = 0
  let miss = 0
  for (let i = 0; i < 400; i += 1) {
    if ((Number(days[dayKey(d)]) || 0) > 0) {
      streak += 1
      miss = 0
    } else if (i > 0) {
      miss += 1
      if (miss >= 2) break
    }
    d.setDate(d.getDate() - 1)
  }
  return streak
}

function last7Days(days) {
  const out = []
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    const k = dayKey(d)
    const sec = Number(days[k]) || 0
    const shortDay = d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2)
    out.push({ key: k, label: shortDay, sec, isToday: i === 0 })
  }
  return out
}

function formatTime(sec) {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function extractLastLine(entry) {
  if (typeof entry === 'number' && Number.isFinite(entry) && entry >= 0) return entry
  if (entry && typeof entry === 'object' && typeof entry.lastIdx === 'number' && entry.lastIdx >= 0) {
    return entry.lastIdx
  }
  return 0
}

function loadDashboardState() {
  const stats = readJSON(KEYS.STATS, {})
  const days = readJSON(KEYS.DAYS, {})
  const history = readJSON(KEYS.SPEAKING_HISTORY, [])
  const knownWords = readJSON(KEYS.KNOWN_WORDS, [])
  const studySet = readJSON(KEYS.VOCAB_STUDY, [])
  const studied = readJSON(KEYS.VOCAB_STUDIED, [])
  const myWords = readJSON(KEYS.MY_WORDS, [])
  const lastVideoId = readJSON(KEYS.LAST_VIDEO, '')
  const videoProg = readJSON(KEYS.VIDEO_PROGRESS, {})
  const lastSongId = readJSON(KEYS.LAST_SONG, '')
  const musicProg = readJSON(KEYS.MUSIC_PROGRESS, {})
  const expFavs = readJSON(KEYS.EXP_FAVS, [])
  const readingDone = readJSON(KEYS.READING_DONE, [])

  const knownCount = Array.isArray(knownWords) ? knownWords.length : Object.keys(knownWords || {}).length
  const studyCount = Array.isArray(studySet) ? studySet.length : 0
  const studiedCount = Array.isArray(studied) ? studied.length : 0
  const recordingsCount = Array.isArray(history) ? history.length : 0
  const savedWords = Array.isArray(myWords) ? myWords : []
  const expFavCount = Array.isArray(expFavs) ? expFavs.length : 0
  const readingDoneCount = Array.isArray(readingDone) ? readingDone.length : 0

  const lastVideo = CURATED.find((v) => v.id === lastVideoId) || null
  const lastVideoLine = lastVideo ? extractLastLine(videoProg[lastVideo.id]) : 0

  const lastSong = MUSIC_TRACKS.find((t) => t.id === lastSongId) || null
  const lastSongLine = lastSong ? extractLastLine(musicProg[lastSong.id]) : 0

  return {
    totalSec: Number(stats.sec) || 0,
    todaySec: Number(days[dayKey(new Date())]) || 0,
    streak: calcStreak(days),
    week: last7Days(days),
    recordingsCount,
    knownCount,
    studyCount,
    studiedCount,
    savedWords,
    expFavCount,
    readingDoneCount,
    lastVideo,
    lastVideoLine,
    lastSong,
    lastSongLine,
  }
}

function greetingText(d, goalSec) {
  if (d.todaySec >= goalSec) {
    return {
      en: 'Daily goal crushed. Anything extra is a bonus.',
      ar: 'أنجزت هدف اليوم! أي تمرين إضافي هسا هو رصيد زيادة لإلك.',
    }
  }
  if (d.todaySec > 0) {
    return {
      en: 'Good momentum today. Keep going!',
      ar: 'بداية ممتازة اليوم، كمّل على نفس الوتيرة.',
    }
  }
  if (d.totalSec === 0) {
    return {
      en: 'Pick any space below and say your first line out loud.',
      ar: 'اختر أي قسم تحت وابدأ بأول جملة بصوتك.',
    }
  }
  return {
    en: `Ready when you are. ${Math.round(goalSec / 60)} minutes a day makes a difference.`,
    ar: `جاهز وقت ما بدك — ${Math.round(goalSec / 60)} دقائق باليوم بتعمل فرق كبير.`,
  }
}

export default function Dashboard() {
  const [d, setD] = useState(loadDashboardState)

  useEffect(() => {
    const refresh = () => setD(loadDashboardState())
    window.addEventListener('sayit:synced', refresh)
    window.addEventListener('sayit:settings', refresh)
    return () => {
      window.removeEventListener('sayit:synced', refresh)
      window.removeEventListener('sayit:settings', refresh)
    }
  }, [])
  const wotd = useMemo(() => getWordOfTheDay(), [])
  const eotd = useMemo(() => getExpressionOfTheDay(), [])

  const goalSec = getGoalSec()
  const goalMin = Math.round(goalSec / 60)
  const pct = Math.min(1, d.todaySec / goalSec)
  const R = 68
  const C = 2 * Math.PI * R
  const hello = greetingText(d, goalSec)

  // Smart primary CTA: resume last video or song if available, else Speaking Studio
  const resumeTarget = d.lastVideo
    ? {
        to: `/shadowing?v=${encodeURIComponent(d.lastVideo.id)}`,
        label: `Resume "${d.lastVideo.title}" →`,
        tag: d.lastVideoLine > 0 ? `Line #${d.lastVideoLine + 1}` : 'Video Shadowing',
      }
    : d.lastSong
      ? {
          to: `/music?t=${encodeURIComponent(d.lastSong.id)}`,
          label: `Resume "${d.lastSong.title}" →`,
          tag: d.lastSongLine > 0 ? `Line #${d.lastSongLine + 1}` : 'Music Shadowing',
        }
      : {
          to: '/speaking',
          label: 'Start Speaking →',
          tag: 'Speaking Studio',
        }

  const pillars = [
    {
      id: 'speaking',
      title: 'Speaking Studio',
      ar: 'مواضيع حرة + وصف صور بالمايك',
      to: '/speaking',
      badge: `${d.recordingsCount} saved`,
      meta: 'Free Topics & Describe the Photo',
      accent: 'pink',
    },
    {
      id: 'shadowing',
      title: 'Video Shadowing',
      ar: 'مقاطع يوتيوب بترجمة وتظليل متزامن',
      to: d.lastVideo ? `/shadowing?v=${encodeURIComponent(d.lastVideo.id)}` : '/shadowing',
      badge: `${CURATED.length} videos`,
      meta: d.lastVideo ? `Last: ${d.lastVideo.title}` : 'Bilingual synced player',
      accent: 'yellow',
    },
    {
      id: 'music',
      title: 'Music Shadowing',
      ar: 'أغاني إنجليزية سطر بسطر مع حفظ الكلمات',
      to: d.lastSong ? `/music?t=${encodeURIComponent(d.lastSong.id)}` : '/music',
      badge: `${MUSIC_TRACKS.length} songs`,
      meta: d.lastSong ? `Last: ${d.lastSong.title}` : 'Lyrics & pronunciation',
      accent: 'cyan',
    },
    {
      id: 'reading',
      title: 'Reading Room',
      ar: 'قصص ومقالات بصوت متزامن كلمة بكلمة',
      to: '/reading',
      badge: `${d.readingDoneCount}/${READINGS.length} read`,
      meta: 'Gemini narrated audio + glossary',
      accent: 'yellow',
    },
    {
      id: 'expressions',
      title: 'Expressions',
      ar: 'تعابير أمريكية، أمثال، واقتباسات',
      to: '/expressions',
      badge: `${EXPRESSIONS.length} items`,
      meta: d.expFavCount > 0 ? `${d.expFavCount} favorites saved` : 'Idioms, Proverbs & Quotes',
      accent: 'pink',
    },
    {
      id: 'vocabulary',
      title: 'Vocabulary',
      ar: 'بنك كلمات مع عائلة الكلمة وكويز 4 أنماط',
      to: '/vocabulary',
      badge: `${d.knownCount}/${VOCAB_WORDS.length}`,
      meta: d.studyCount > 0 ? `Active Study Set: ${d.studyCount} words` : 'Cards, families & quizzes',
      accent: 'emerald',
    },
  ]

  const recentSaved = d.savedWords.slice(0, 6)

  return (
    <main className="page grid-bg db-page">
      <header className="page-head fade-up db-head">
        <div className="db-head-copy">
          <div className="label">your learning hub</div>
          <h1 className="title-xl">Dashboard</h1>
          <p className="ar-sub" dir="rtl">{hello.ar}</p>
        </div>
        <img
          className="db-mascot"
          src="/images/mascot-board.png"
          alt=""
          draggable="false"
        />
      </header>

      {/* Top Goal Ring + Resume + 7-day strip */}
      <section className="db-top">
        <div className="db-goal">
          <svg viewBox="0 0 180 180" className="db-ring" role="img" aria-label={`${Math.round(pct * 100)}% of today's goal`}>
            <circle cx="90" cy="90" r={R} className="db-ring-bg" />
            <circle
              cx="90"
              cy="90"
              r={R}
              className="db-ring-fg"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - pct)}
              transform="rotate(-90 90 90)"
            />
          </svg>
          <div className="db-ring-text">
            <b>{formatTime(d.todaySec)}</b>
            <small>of {goalMin}:00 today</small>
          </div>
        </div>

        <div className="db-main">
          <span className="db-pill">{resumeTarget.tag}</span>
          <p className="db-hello">{hello.en}</p>
          <div className="db-cta-row">
            <Link className="btn btn-pink" to={resumeTarget.to}>
              {resumeTarget.label}
            </Link>
            <Link className="btn btn-line" to="/speaking">
              Speak Now
            </Link>
          </div>

          <div className="db-week" aria-label="Last 7 days activity">
            {d.week.map((day) => {
              const active = day.sec > 0
              const done = day.sec >= goalSec
              return (
                <div
                  key={day.key}
                  className={`db-day ${active ? 'active' : ''} ${done ? 'done' : ''} ${day.isToday ? 'today' : ''}`}
                  title={`${day.key}: ${formatTime(day.sec)}`}
                >
                  <span className="db-day-dot" />
                  <small>{day.label}</small>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 4 Live Stats */}
      <section className="db-stats">
        <div className="db-stat">
          <b>{Math.floor(d.totalSec / 60)}<small> min</small></b>
          <span>spoken &amp; shadowed</span>
        </div>
        <div className="db-stat">
          <b>{d.streak}<small> {d.streak === 1 ? 'day' : 'days'}</small></b>
          <span>gentle streak</span>
        </div>
        <div className="db-stat">
          <b>{d.knownCount}<small> / {VOCAB_WORDS.length}</small></b>
          <span>words mastered</span>
        </div>
        <div className="db-stat">
          <b>{d.savedWords.length}</b>
          <span>saved from clips</span>
        </div>
      </section>

      {/* 5 Pillars Launchpad */}
      <section className="db-section">
        <div className="db-sec-head">
          <h2 className="db-h">Your Training Spaces</h2>
          <span className="db-sec-sub" dir="rtl">كل أقسام الموقع بمكان واحد</span>
        </div>
        <div className="db-pillars">
          {pillars.map((p) => (
            <Link key={p.id} to={p.to} className={`db-pillar db-accent-${p.accent}`}>
              <div className="db-pillar-top">
                <strong className="db-pillar-title">{p.title}</strong>
                <span className="db-pillar-badge">{p.badge}</span>
              </div>
              <p className="db-pillar-ar" dir="rtl">{p.ar}</p>
              <div className="db-pillar-foot">
                <span className="db-pillar-meta">{p.meta}</span>
                <span className="db-pillar-go">Open →</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Today's Picks: Word + Expression */}
      <section className="db-section">
        <div className="db-sec-head">
          <h2 className="db-h">Today&apos;s Picks</h2>
          <span className="db-sec-sub" dir="rtl">كلمة اليوم وتعبير اليوم</span>
        </div>
        <div className="db-daily">
          <div className="db-daily-card db-daily-word">
            <div className="db-daily-top">
              <span className="db-daily-tag">★ Word of the Day</span>
              <span className="db-daily-lvl">{wotd.level}</span>
            </div>
            <div className="db-daily-main">
              <div>
                <h3>{wotd.word}</h3>
                <p className="db-daily-ar" dir="rtl">{wotd.ar}</p>
              </div>
              <button
                type="button"
                className="db-hear-btn"
                onClick={() => speakWord(wotd.word)}
                aria-label={`Hear ${wotd.word}`}
              >
                🔊 Hear
              </button>
            </div>
            <p className="db-daily-def">{wotd.definition}</p>
            <Link className="db-daily-link" to={`/vocabulary/${wotd.slug}`}>
              Open word page →
            </Link>
          </div>

          <div className="db-daily-card db-daily-exp">
            <div className="db-daily-top">
              <span className="db-daily-tag pink">✦ Pick of the Day</span>
              <span className="db-daily-lvl">{eotd.type}</span>
            </div>
            <div className="db-daily-main">
              <div>
                <h3 className="db-exp-text">{eotd.en}</h3>
                <p className="db-daily-ar" dir="rtl">{eotd.ar}</p>
              </div>
              <button
                type="button"
                className="db-hear-btn"
                onClick={() => speakWord(eotd.en)}
                aria-label="Hear expression"
              >
                🔊 Hear
              </button>
            </div>
            <p className="db-daily-def" dir="rtl">{eotd.whenAr}</p>
            <Link className="db-daily-link" to="/expressions">
              Explore Expressions →
            </Link>
          </div>
        </div>
      </section>

      {/* Saved Words from Shadowing, Music & Reading */}
      {recentSaved.length > 0 && (
        <section className="db-section">
          <div className="db-sec-head">
            <h2 className="db-h">Recently Saved Words</h2>
            <Link className="db-daily-link" to="/my-words">
              Open My Words ({d.savedWords.length}) →
            </Link>
          </div>
          <div className="db-saved-grid">
            {recentSaved.map((w, idx) => (
              <div key={`${w.en}-${idx}`} className="db-saved-chip">
                <button
                  type="button"
                  className="db-saved-word"
                  onClick={() => speakWord(w.en)}
                  title="Tap to hear"
                >
                  <strong>{w.en}</strong>
                  {w.ar && <span dir="rtl">{w.ar}</span>}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
