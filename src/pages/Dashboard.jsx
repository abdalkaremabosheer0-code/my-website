import { useState } from 'react'
import { Link } from 'react-router-dom'
import './Dashboard.css'

// Keys written by the other pages (keep in sync with Shadowing.jsx / Vocabulary.jsx)
const STORE_STATS = 'sayit-speaking-stats'
const STORE_DAYS = 'sayit-days'
const STORE_KNOWN = 'sayit-known-words'

// Content sizes (update when sentences / words are added)
const TOTAL_SENTENCES = 12
const TOTAL_WORDS = 10

// Default daily goal (open question in PSYCHOLOGY.md section 11: assumed 5 minutes)
const GOAL_SEC = 5 * 60

const LADDER = [
  { n: 1, name: 'Sounds', desc: 'Hard sounds for Arabic speakers, minimal pairs.', state: 'soon' },
  { n: 2, name: 'Words & stress', desc: 'Where the stress falls, weak syllables.', state: 'soon' },
  { n: 3, name: 'Chunks', desc: 'Everyday phrases. Opens Shadowing on Everyday.', state: 'part', to: '/shadowing?tag=everyday' },
  { n: 4, name: 'Connected speech', desc: 'gonna, wanna, flap T. Opens Shadowing on Connected speech.', state: 'part', to: '/shadowing?tag=connected' },
  { n: 5, name: 'Shadowing', desc: 'Hear it, say it, record, compare. All 12 sentences.', state: 'live', to: '/shadowing' },
  { n: 6, name: 'Free speaking', desc: 'A topic, a timer, keep talking.', state: 'soon' },
]

const STATE_LABEL = { live: 'Open', part: 'Started', soon: 'Soon' }

function readJSON(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key))
    return v ?? fallback
  } catch {
    return fallback
  }
}

function dayKey(d) {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

// Gentle streak: days you spoke, one rest day in a row is allowed, today never breaks it.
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

function minutes(sec) {
  return Math.floor(sec / 60)
}

function formatTime(sec) {
  const s = Math.round(sec)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function load() {
  const stats = readJSON(STORE_STATS, {})
  const days = readJSON(STORE_DAYS, {})
  const known = readJSON(STORE_KNOWN, [])
  return {
    totalSec: Number(stats.sec) || 0,
    practiced: Object.keys(stats.tries || {}).length,
    todaySec: Number(days[dayKey(new Date())]) || 0,
    streak: calcStreak(days),
    known: Array.isArray(known) ? known.length : Object.keys(known || {}).length,
  }
}

function greeting(d) {
  if (d.todaySec >= GOAL_SEC) return { en: 'Goal done. Anything extra is a bonus.', ar: 'خلصت هدف اليوم. أي شي زيادة هو بونص.' }
  if (d.todaySec > 0) return { en: 'Good start. Keep talking.', ar: 'بداية حلوة. كمّل حكي.' }
  if (d.totalSec === 0) return { en: 'Say your first sentence out loud.', ar: 'قول أول جملة بصوتك. بس هيك.' }
  return { en: 'Ready when you are.', ar: 'جاهز وقت ما بدك.' }
}

export default function Dashboard() {
  const [d] = useState(load)
  const pct = Math.min(1, d.todaySec / GOAL_SEC)
  const R = 70
  const C = 2 * Math.PI * R
  const hello = greeting(d)

  return (
    <main className="page grid-bg">
      <header className="page-head fade-up">
        <div className="label">your speaking path</div>
        <h1 className="title-xl">Dashboard</h1>
        <p className="ar-sub" dir="rtl">{hello.ar}</p>
      </header>

      <section className="db-top">
        <div className="db-goal">
          <svg viewBox="0 0 180 180" className="db-ring" role="img" aria-label={`${Math.round(pct * 100)}% of today's goal`}>
            <circle cx="90" cy="90" r={R} className="db-ring-bg" />
            <circle
              cx="90" cy="90" r={R} className="db-ring-fg"
              strokeDasharray={C} strokeDashoffset={C * (1 - pct)}
              transform="rotate(-90 90 90)"
            />
          </svg>
          <div className="db-ring-text">
            <b>{formatTime(d.todaySec)}</b>
            <small>of {minutes(GOAL_SEC)}:00 today</small>
          </div>
        </div>

        <div className="db-main">
          <p className="db-hello">{hello.en}</p>
          <Link className="btn btn-pink btn-big" to="/shadowing">
            {d.totalSec === 0 ? 'Start speaking →' : 'Continue speaking →'}
          </Link>
          <p className="db-hint" dir="rtl">هدف اليوم {minutes(GOAL_SEC)} دقائق حكي. جلسة قصيرة تكفي.</p>
        </div>
      </section>

      <section className="db-stats">
        <div className="db-stat"><b>{minutes(d.totalSec)}<small> min</small></b><span>spoken in total</span></div>
        <div className="db-stat"><b>{d.practiced}<small> / {TOTAL_SENTENCES}</small></b><span>sentences practiced</span></div>
        <div className="db-stat"><b>{d.streak}<small> {d.streak === 1 ? 'day' : 'days'}</small></b><span>gentle streak (1 rest day is ok)</span></div>
        <div className="db-stat"><b>{d.known}<small> / {TOTAL_WORDS}</small></b><span>words known</span></div>
      </section>

      <section className="db-path">
        <h2 className="db-h">The speaking ladder</h2>
        <ol className="db-ladder">
          {LADDER.map((l) => {
            const body = (
              <>
                <span className="db-n">{l.n}</span>
                <span className="db-txt">
                  <strong>{l.name}</strong>
                  <small>{l.desc}</small>
                </span>
                <span className={`db-tag ${l.state}`}>{STATE_LABEL[l.state]}</span>
              </>
            )
            return (
              <li key={l.n}>
                {l.to ? (
                  <Link className={`db-level ${l.state}`} to={l.to}>{body}</Link>
                ) : (
                  <div className={`db-level ${l.state}`} aria-disabled="true">{body}</div>
                )}
              </li>
            )
          })}
        </ol>
      </section>

      <section className="db-extra">
        <Link className="btn btn-line" to="/vocabulary">Extra: Vocabulary</Link>
      </section>

      <p className="db-note" dir="rtl">
        ملاحظة صريحة: التقدّم محفوظ في هذا المتصفح فقط. والتعرّف على الكلام يتأكد أن كلماتك مفهومة،
        لكنه لا يحكم على لكنتك.
      </p>
    </main>
  )
}
