import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { VIDEOS_INDEX as CURATED } from 'virtual:sayit-videos-index'
import { MUSIC_INDEX as MUSIC_TRACKS } from 'virtual:sayit-music-index'
import { READINGS_INDEX as READINGS } from '../data/readingIndex.js'
import { EXPRESSIONS_MINI as EXPRESSIONS, getMiniExpressionOfTheDay as getExpressionOfTheDay } from 'virtual:sayit-expressions-mini'
import { VOCAB_MINI as VOCAB_WORDS, getMiniWordOfTheDay as getWordOfTheDay } from 'virtual:sayit-vocab-mini'
import { speakWord } from '../lib/speech.js'
import './Dashboard.css'

const GOAL_CHOICES = [5, 10, 15]

const RANKS = [
  { level: 1, minXp: 0, title: 'Rookie Voice', ar: 'بداية الرحلة', badge: '🌱' },
  { level: 2, minXp: 150, title: 'Rhythm Catcher', ar: 'ملتقِط الإيقاع', badge: '🎧' },
  { level: 3, minXp: 400, title: 'Story Explorer', ar: 'مستكشف القصص', badge: '📖' },
  { level: 4, minXp: 800, title: 'Street Speaker', ar: 'متحدّث واثق', badge: '🎙' },
  { level: 5, minXp: 1400, title: 'Flow Master', ar: 'صاحب الطلاقة', badge: '⚡' },
  { level: 6, minXp: 2400, title: 'Native Vibe', ar: 'طلاقة طبيعية', badge: '👑' },
]

function computeRankInfo(xp) {
  let current = RANKS[0]
  let next = null
  for (let i = 0; i < RANKS.length; i += 1) {
    if (xp >= RANKS[i].minXp) {
      current = RANKS[i]
      next = RANKS[i + 1] || null
    }
  }
  if (!next) {
    return { current, next: null, progressPct: 100, xpToNext: 0 }
  }
  const span = Math.max(1, next.minXp - current.minXp)
  const into = Math.max(0, xp - current.minXp)
  return {
    current,
    next,
    progressPct: Math.min(100, Math.round((into / span) * 100)),
    xpToNext: Math.max(0, next.minXp - xp),
  }
}

function getGoalMin() {
  try {
    const parsed = JSON.parse(localStorage.getItem('sayit-daily-goal'))
    if (Array.isArray(parsed)) return 5
    const mins = Number(parsed)
    if (GOAL_CHOICES.includes(mins)) return mins
  } catch {
    /* ignore */
  }
  return 5
}

const KEYS = {
  STATS: 'sayit-speaking-stats',
  DAYS: 'sayit-days',
  SPARKS: 'sayit-daily-spark',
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
  LAST_READING: 'sayit-last-reading',
  READING_PROGRESS: 'sayit-reading-progress',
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

function countPracticedEntries(progMap) {
  if (!progMap || typeof progMap !== 'object' || Array.isArray(progMap)) return 0
  return Object.values(progMap).filter((entry) => {
    if (typeof entry === 'number') return entry >= 0
    if (entry && typeof entry === 'object') {
      return (
        (typeof entry.maxIdx === 'number' && entry.maxIdx >= 0) ||
        (typeof entry.lastIdx === 'number' && entry.lastIdx >= 0) ||
        (Array.isArray(entry.practiced) && entry.practiced.length > 0)
      )
    }
    return false
  }).length
}

// Pure deterministic hash & shuffle for Brain Spark challenges
function hashSeed(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function buildBrainSpark(seedStr, roundNum) {
  const h = hashSeed(`${seedStr}:${roundNum}`)
  const useExpression = roundNum % 2 === 0 && EXPRESSIONS.length >= 4

  if (useExpression) {
    const targetIdx = h % EXPRESSIONS.length
    const item = EXPRESSIONS[targetIdx]
    const distractors = []
    let step = 1
    while (distractors.length < 3 && step < EXPRESSIONS.length) {
      const cand = EXPRESSIONS[(targetIdx + step * 7 + (h % 5)) % EXPRESSIONS.length]
      if (cand && cand.ar && cand.ar !== item.ar && !distractors.some((x) => x.text === cand.ar)) {
        distractors.push({ id: cand.slug, text: cand.ar, correct: false })
      }
      step += 1
    }
    const rawOpts = [{ id: item.slug, text: item.ar, correct: true }, ...distractors]
    const options = rawOpts
      .map((opt, idx) => ({ opt, sort: hashSeed(`${seedStr}:${roundNum}:opt:${idx}:${opt.id}`) }))
      .sort((a, b) => a.sort - b.sort)
      .map((x) => x.opt)

    return {
      kind: 'expression',
      badge: item.type === 'proverb' ? 'PROVERB CHALLENGE' : item.type === 'quote' ? 'QUOTE CHALLENGE' : 'IDIOM SPARK',
      promptKicker: 'What does this expression really mean?',
      promptMain: item.en,
      speakText: item.en,
      options,
      noteAr: item.whenAr || item.example?.ar || '',
      exampleEn: item.example?.en || '',
      savePayload: {
        id: `exp:${item.slug}`,
        en: item.en,
        ar: item.ar,
        source: 'expressions',
        slug: item.slug,
        sentence: item.example?.en || '',
      },
      deepLink: `/expressions?open=${encodeURIComponent(item.slug)}`,
      deepLabel: 'Open Expression →',
    }
  }

  const targetIdx = h % VOCAB_WORDS.length
  const word = VOCAB_WORDS[targetIdx]
  const distractors = []
  let step = 1
  while (distractors.length < 3 && step < VOCAB_WORDS.length) {
    const cand = VOCAB_WORDS[(targetIdx + step * 11 + (h % 7)) % VOCAB_WORDS.length]
    if (cand && cand.ar && cand.ar !== word.ar && !distractors.some((x) => x.text === cand.ar)) {
      distractors.push({ id: cand.slug, text: cand.ar, correct: false })
    }
    step += 1
  }
  const rawOpts = [{ id: word.slug, text: word.ar, correct: true }, ...distractors]
  const options = rawOpts
    .map((opt, idx) => ({ opt, sort: hashSeed(`${seedStr}:${roundNum}:vopt:${idx}:${opt.id}`) }))
    .sort((a, b) => a.sort - b.sort)
    .map((x) => x.opt)

  return {
    kind: 'vocab',
    badge: `VOCAB SPARK · ${word.level}`,
    promptKicker: `Pick the Arabic meaning (${word.pos || 'word'})`,
    promptMain: word.word,
    ipa: word.ipa || '',
    speakText: word.word,
    options,
    noteAr: word.nuanceAr || '',
    exampleEn: word.examples?.[0]?.en || word.definition || '',
    savePayload: {
      id: `vocab:${word.slug}`,
      en: word.word,
      ar: word.ar,
      source: 'vocab',
      slug: word.slug,
      sentence: word.examples?.[0]?.en || word.definition,
    },
    deepLink: `/vocabulary/${word.slug}`,
    deepLabel: 'Word family →',
  }
}

const SOURCE_LABELS = {
  reading: 'Reading',
  shadowing: 'Video',
  music: 'Music',
  series: 'Series',
  vocab: 'Vocab',
  vocabulary: 'Vocab',
  expressions: 'Expr',
}

function loadDashboardState() {
  const stats = readJSON(KEYS.STATS, {})
  const days = readJSON(KEYS.DAYS, {})
  const sparks = readJSON(KEYS.SPARKS, {})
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
  const lastReadingId = readJSON(KEYS.LAST_READING, '')
  const readingProg = readJSON(KEYS.READING_PROGRESS, {})

  const todayStr = dayKey(new Date())
  const knownCount = Array.isArray(knownWords) ? knownWords.length : Object.keys(knownWords || {}).length
  const studyCount = Array.isArray(studySet) ? studySet.length : 0
  const studiedCount = Array.isArray(studied) ? studied.length : 0
  const recordingsCount = Array.isArray(history) ? history.length : 0
  const savedWords = Array.isArray(myWords) ? myWords.filter((w) => w && String(w.en || '').trim()) : []
  const expFavCount = Array.isArray(expFavs) ? expFavs.length : 0
  const readingDoneList = Array.isArray(readingDone) ? readingDone : []
  const readingDoneCount = readingDoneList.length

  const savedWordToday = savedWords.some((w) => {
    const stamp = Number(w.at || w.ts) || 0
    return stamp > 0 && dayKey(new Date(stamp)) === todayStr
  })

  const sparkMap = sparks && typeof sparks === 'object' && !Array.isArray(sparks) ? sparks : {}
  const todaySparks = Number(sparkMap[todayStr]) || 0
  const totalSparks = Object.values(sparkMap).reduce((sum, n) => sum + (Number(n) || 0), 0)

  const lastVideo = CURATED.find((v) => v.id === lastVideoId) || null
  const lastVideoLine = lastVideo ? extractLastLine(videoProg[lastVideo.id]) : 0

  const lastSong = MUSIC_TRACKS.find((t) => t.id === lastSongId) || null
  const lastSongLine = lastSong ? extractLastLine(musicProg[lastSong.id]) : 0

  const lastReading = READINGS.find((r) => r.id === lastReadingId) || null
  const lastReadingEntry =
    lastReading && readingProg && typeof readingProg[lastReading.id] === 'object'
      ? readingProg[lastReading.id]
      : null
  const lastReadingSec = Math.max(0, Number(lastReadingEntry?.lastTime) || 0)
  const lastReadingUpdatedAt = Number(lastReadingEntry?.updatedAt) || 0

  const practicedVideosCount = countPracticedEntries(videoProg)
  const practicedSongsCount = countPracticedEntries(musicProg)
  const totalSec = Number(stats.sec) || 0

  const totalXp =
    Math.floor(totalSec / 60) * 10 +
    readingDoneCount * 35 +
    knownCount * 15 +
    savedWords.length * 10 +
    recordingsCount * 25 +
    totalSparks * 10

  return {
    todayStr,
    goalMin: getGoalMin(),
    totalSec,
    todaySec: Number(days[todayStr]) || 0,
    streak: calcStreak(days),
    week: last7Days(days),
    recordingsCount,
    knownCount,
    studyCount,
    studiedCount,
    savedWords,
    savedWordToday,
    todaySparks,
    totalSparks,
    totalXp,
    expFavCount,
    readingDoneCount,
    readingDoneList,
    lastReading,
    lastReadingSec,
    lastReadingUpdatedAt,
    lastVideo,
    lastVideoLine,
    practicedVideosCount,
    lastSong,
    lastSongLine,
    practicedSongsCount,
  }
}

function greetingText(d, goalSec) {
  if (d.todaySec >= goalSec) {
    return {
      kicker: 'GOAL CRUSHED',
      en: 'Daily target locked in! Everything now is bonus fluency.',
      ar: 'أنجزت هدف اليوم بالكامل! أي تمرين إضافي هسا هو رصيد زيادة لطلاقتك.',
    }
  }
  if (d.todaySec > 0) {
    const leftSec = Math.max(0, goalSec - d.todaySec)
    return {
      kicker: 'IN FLOW',
      en: `Strong momentum — just ${formatTime(leftSec)} left to hit today's goal.`,
      ar: `بداية نارية اليوم — باقي ${formatTime(leftSec)} بس لتسكّر هدفك اليومي.`,
    }
  }
  if (d.totalSec === 0 && d.readingDoneCount === 0 && d.savedWords.length === 0) {
    return {
      kicker: 'LET’S GO',
      en: 'Knock out the 3 quick daily quests below to spark your streak.',
      ar: 'ابدأ بمهام اليوم الثلاث السريعة أو اختر أي مساحة تدريب تحت وانطلق.',
    }
  }
  return {
    kicker: 'READY TO ROLL',
    en: `${Math.round(goalSec / 60)} focused minutes today keeps your English sharp.`,
    ar: `جاهز وقت ما بدك — ${Math.round(goalSec / 60)} دقائق ممتعة اليوم بتصنع فرق واضح.`,
  }
}

function SpaceIcon({ id }) {
  switch (id) {
    case 'speaking':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="2" width="6" height="11" rx="3" />
          <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
        </svg>
      )
    case 'shadowing':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="4" width="20" height="16" rx="3.5" />
          <polygon points="10 8.5 16 12 10 15.5 10 8.5" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'music':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 18V5l12-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="18" cy="16" r="3" />
        </svg>
      )
    case 'reading':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" />
          <path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
        </svg>
      )
    case 'vocabulary':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      )
    case 'expressions':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          <path d="M8 9h8M8 13h5" />
        </svg>
      )
    default:
      return null
  }
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [d, setD] = useState(loadDashboardState)
  const [sparkRound, setSparkRound] = useState(() => loadDashboardState().todaySparks)
  const [sparkPick, setSparkPick] = useState(null)

  useEffect(() => {
    const refresh = () => setD(loadDashboardState())
    window.addEventListener('sayit:synced', refresh)
    window.addEventListener('sayit:settings', refresh)
    window.addEventListener('sayit:words', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener('sayit:synced', refresh)
      window.removeEventListener('sayit:settings', refresh)
      window.removeEventListener('sayit:words', refresh)
      window.removeEventListener('storage', refresh)
      try {
        window.speechSynthesis?.cancel()
      } catch {
        /* ignore */
      }
    }
  }, [])

  const wotd = useMemo(() => getWordOfTheDay(), [])
  const eotd = useMemo(() => getExpressionOfTheDay(), [])
  const spark = useMemo(
    () => buildBrainSpark(d.todayStr, sparkRound),
    [d.todayStr, sparkRound]
  )
  const rankInfo = useMemo(() => computeRankInfo(d.totalXp), [d.totalXp])

  const goalMin = d.goalMin
  const goalSec = goalMin * 60
  const pct = Math.min(1, d.todaySec / goalSec)
  const pctLabel = Math.min(999, Math.round((d.todaySec / goalSec) * 100))
  const R = 68
  const C = 2 * Math.PI * R
  const hello = greetingText(d, goalSec)

  const handleQuickGoal = (mins) => {
    try {
      localStorage.setItem('sayit-daily-goal', JSON.stringify(mins))
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new CustomEvent('sayit:settings'))
  }

  const handleSparkOption = (opt) => {
    if (sparkPick) return
    setSparkPick(opt.id)
    speakWord(spark.speakText)
    if (opt.correct) {
      const todayKeyStr = dayKey(new Date())
      const current = readJSON(KEYS.SPARKS, {})
      const map = current && typeof current === 'object' && !Array.isArray(current) ? { ...current } : {}
      map[todayKeyStr] = (Number(map[todayKeyStr]) || 0) + 1
      try {
        localStorage.setItem(KEYS.SPARKS, JSON.stringify(map))
      } catch {
        /* ignore */
      }
      setD(loadDashboardState())
    }
  }

  const nextSparkChallenge = () => {
    setSparkPick(null)
    setSparkRound((r) => r + 1)
  }

  const handleSurpriseSession = () => {
    const pool = []
    const unreadStories = READINGS.filter((r) => !d.readingDoneList.includes(r.id))
    const storyPick = unreadStories[0] || READINGS[0]
    if (storyPick) pool.push(`/reading?id=${encodeURIComponent(storyPick.id)}`)
    if (CURATED.length > 0) {
      const v = CURATED[Math.floor(Math.random() * CURATED.length)]
      pool.push(`/shadowing?v=${encodeURIComponent(v.id)}`)
    }
    if (MUSIC_TRACKS.length > 0) {
      const t = MUSIC_TRACKS[Math.floor(Math.random() * MUSIC_TRACKS.length)]
      pool.push(`/music?t=${encodeURIComponent(t.id)}`)
    }
    pool.push('/speaking')
    const target = pool[Math.floor(Math.random() * pool.length)] || '/speaking'
    navigate(target)
  }

  const isWordSaved = (text) => {
    const clean = String(text || '').trim().toLowerCase()
    if (!clean) return false
    return d.savedWords.some((w) => String(w.en || '').trim().toLowerCase() === clean)
  }

  const toggleSavePick = (entry) => {
    const clean = String(entry.en || '').trim()
    if (!clean) return
    const lower = clean.toLowerCase()
    const current = readJSON(KEYS.MY_WORDS, [])
    const list = Array.isArray(current) ? current : []
    const exists = list.some((w) => String(w?.en || '').trim().toLowerCase() === lower)
    const next = exists
      ? list.filter((w) => String(w?.en || '').trim().toLowerCase() !== lower)
      : [
          {
            id: entry.id,
            en: clean,
            ar: entry.ar || '',
            source: entry.source,
            ...(entry.slug ? { slug: entry.slug } : {}),
            ...(entry.sentence ? { sentence: entry.sentence } : {}),
            at: Date.now(),
          },
          ...list,
        ]
    try {
      localStorage.setItem(KEYS.MY_WORDS, JSON.stringify(next))
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new CustomEvent('sayit:words'))
  }

  // Build recent active sessions across Reading, Video Shadowing, and Music
  const activeSessions = []
  if (d.lastReading) {
    const readingDur = d.lastReading.duration || 0
    const timeTag =
      d.lastReadingSec > 3
        ? `At ${formatTime(d.lastReadingSec)}${readingDur ? ` / ${formatTime(readingDur)}` : ''}`
        : d.lastReading.chapterLabel || 'Reading Room'
    activeSessions.push({
      id: 'reading',
      accent: 'yellow',
      space: 'Reading Room',
      shortLabel: '📖 Read',
      title: d.lastReading.title,
      arTitle: d.lastReading.arTitle || d.lastReading.book?.arTitle || '',
      tag: timeTag,
      pose: '/images/pose-reading.png',
      to: `/reading?id=${encodeURIComponent(d.lastReading.id)}`,
      cta: 'Continue Reading →',
      priority: d.lastReadingUpdatedAt > 0 ? 3 : 1,
    })
  }
  if (d.lastVideo) {
    activeSessions.push({
      id: 'shadowing',
      accent: 'pink',
      space: 'Video Shadowing',
      shortLabel: '🎬 Video',
      title: d.lastVideo.title,
      arTitle: '',
      tag: d.lastVideoLine > 0 ? `Line #${d.lastVideoLine + 1}` : 'Video Shadowing',
      pose: '/images/pose-listening.png',
      to: `/shadowing?v=${encodeURIComponent(d.lastVideo.id)}`,
      cta: 'Resume Video →',
      priority: 2,
    })
  }
  if (d.lastSong) {
    activeSessions.push({
      id: 'music',
      accent: 'cyan',
      space: 'Music Shadowing',
      shortLabel: '🎵 Music',
      title: d.lastSong.title,
      arTitle: d.lastSong.artist || '',
      tag: d.lastSongLine > 0 ? `Line #${d.lastSongLine + 1}` : 'Music Shadowing',
      pose: '/images/pose-listening.png',
      to: `/music?t=${encodeURIComponent(d.lastSong.id)}`,
      cta: 'Resume Song →',
      priority: 1.5,
    })
  }

  activeSessions.sort((a, b) => b.priority - a.priority)

  const primaryResume = activeSessions[0] || {
    id: 'speaking',
    accent: 'pink',
    space: 'Speaking Studio',
    shortLabel: '🎙 Speak',
    title: 'Free Topics & Photo Scenes',
    arTitle: 'ابدأ أول جلسة تحدّث بصوتك مع مؤقّت ذكي',
    tag: 'Speaking Studio',
    pose: '/images/pose-wave.png',
    to: '/speaking',
    cta: 'Start Speaking →',
  }
  const secondarySessions = activeSessions.slice(1)

  // Today's 3 Bite-Sized Daily Quests (fills the left card naturally & hooks daily habit)
  const quests = [
    {
      id: 'time',
      done: d.todaySec >= goalSec,
      title: `Practice ${goalMin} min today`,
      meta: d.todaySec >= goalSec ? 'Goal crushed!' : `${formatTime(d.todaySec)} / ${goalMin}:00`,
      action: () => navigate(primaryResume.to),
    },
    {
      id: 'word',
      done: d.savedWordToday,
      title: 'Collect 1 new word',
      meta: d.savedWordToday ? 'Added to My Words' : 'Tap + Save on any word',
      action: () => {
        const el = document.getElementById('db-picks-sec')
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      },
    },
    {
      id: 'spark',
      done: d.todaySparks > 0,
      title: 'Win 1 Brain Spark quiz',
      meta: d.todaySparks > 0 ? `Solved ${d.todaySparks}x today` : '10-sec challenge ↓',
      action: () => {
        const el = document.getElementById('db-brain-spark')
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      },
    },
  ]
  const questsDoneCount = quests.filter((q) => q.done).length

  const activeDaysThisWeek = d.week.filter((day) => day.sec > 0).length
  const readingPct = READINGS.length > 0 ? Math.round((d.readingDoneCount / READINGS.length) * 100) : 0
  const vocabPct = VOCAB_WORDS.length > 0 ? Math.round((d.knownCount / VOCAB_WORDS.length) * 100) : 0
  const videoPct = CURATED.length > 0 ? Math.round((d.practicedVideosCount / CURATED.length) * 100) : 0
  const musicPct = MUSIC_TRACKS.length > 0 ? Math.round((d.practicedSongsCount / MUSIC_TRACKS.length) * 100) : 0

  const pillars = [
    {
      id: 'speaking',
      num: '01',
      title: 'Speaking Studio',
      ar: 'مواضيع حرة + وصف مشاهد مصوّرة بالمايك مع تحليل طلاقتك',
      to: '/speaking',
      badge: `${d.recordingsCount} saved`,
      meta: d.recordingsCount > 0 ? `${d.recordingsCount} recordings in vault` : 'Free Topics & Photo Scenes',
      accent: 'pink',
      art: '/images/pose-writing.png',
      pct: null,
    },
    {
      id: 'shadowing',
      num: '02',
      title: 'Video Shadowing',
      ar: 'مقاطع يوتيوب حقيقية بترجمة مزدوجة وتظليل متزامن',
      to: d.lastVideo ? `/shadowing?v=${encodeURIComponent(d.lastVideo.id)}` : '/shadowing',
      badge: `${d.practicedVideosCount}/${CURATED.length}`,
      meta: d.lastVideo ? `Last: ${d.lastVideo.title}` : `${CURATED.length} curated clips`,
      accent: 'yellow',
      art: '/images/prop-clapper.png',
      pct: videoPct,
    },
    {
      id: 'reading',
      num: '03',
      title: 'Reading Room',
      ar: 'قصص وروايات بصوت بريطاني وأمريكي متزامن كلمة بكلمة',
      to: d.lastReading ? `/reading?id=${encodeURIComponent(d.lastReading.id)}` : '/reading',
      badge: `${d.readingDoneCount}/${READINGS.length} read`,
      meta: d.lastReading ? `Last: ${d.lastReading.title}` : 'Dual UK/US audio + vocab quiz',
      accent: 'orange',
      art: '/images/pose-reading.png',
      pct: readingPct,
    },
    {
      id: 'music',
      num: '04',
      title: 'Music Shadowing',
      ar: 'أغاني إنجليزية سطر بسطر مع إيقاع الكلمات وترجمتها',
      to: d.lastSong ? `/music?t=${encodeURIComponent(d.lastSong.id)}` : '/music',
      badge: `${d.practicedSongsCount}/${MUSIC_TRACKS.length}`,
      meta: d.lastSong ? `Last: ${d.lastSong.title}` : `${MUSIC_TRACKS.length} synced tracks`,
      accent: 'cyan',
      art: '/images/pose-listening.png',
      pct: musicPct,
    },
    {
      id: 'vocabulary',
      num: '05',
      title: 'Vocabulary Bank',
      ar: 'عائلة الكلمة، المتلازمات، وأنماط اختبار تفاعلية ذكية',
      to: '/vocabulary',
      badge: `${d.knownCount}/${VOCAB_WORDS.length}`,
      meta: d.studyCount > 0 ? `Study Set: ${d.studyCount} active words` : `${VOCAB_WORDS.length} core words`,
      accent: 'emerald',
      art: '/images/pose-cards.png',
      pct: vocabPct,
    },
    {
      id: 'expressions',
      num: '06',
      title: 'Expressions',
      ar: 'تعابير اصطلاحية، أمثال شهيرة، واقتباسات مع مواقف استخدامها',
      to: '/expressions',
      badge: `${EXPRESSIONS.length} items`,
      meta: d.expFavCount > 0 ? `♥ ${d.expFavCount} favorites saved` : 'Idioms, Proverbs & Quotes',
      accent: 'violet',
      art: '/images/chat-heart.png',
      pct: null,
    },
  ]

  const recentSaved = d.savedWords.slice(0, 8)
  const wotdSaved = isWordSaved(wotd.word)
  const eotdSaved = isWordSaved(eotd.en)
  const sparkSaved = isWordSaved(spark.savePayload.en)
  const sparkAnsweredCorrect =
    sparkPick !== null && Boolean(spark.options.find((o) => o.id === sparkPick)?.correct)

  return (
    <main className="page grid-bg db-page">
      {/* Ambient Multi-Color Stage Glows */}
      <div className="db-aura" aria-hidden="true">
        <span className="db-blob db-blob-pink" />
        <span className="db-blob db-blob-yellow" />
        <span className="db-blob db-blob-cyan" />
      </div>

      {/* Playful Street-Pop Header */}
      <header className="page-head fade-up db-head">
        <img
          className="db-sticker db-st-bubble"
          src="/images/bubble-sayit-yellow.png"
          alt=""
          aria-hidden="true"
          draggable="false"
        />
        <img
          className="db-sticker db-st-star"
          src="/images/star-pink-2.png"
          alt=""
          aria-hidden="true"
          draggable="false"
        />

        <div className="db-head-copy">
          <div className="label">your learning playground</div>
          <h1 className="title-xl db-hero-title">
            Dash<em>board</em>
          </h1>
          <p className="ar-sub" dir="rtl">{hello.ar}</p>
        </div>

        <div className="db-mascot-wrap">
          <img
            className="db-mascot"
            src="/images/mascot-board.png"
            alt=""
            draggable="false"
          />
          <img
            className="db-sticker db-st-spark"
            src="/images/spark-yellow-1.png"
            alt=""
            aria-hidden="true"
            draggable="false"
          />
        </div>
      </header>

      {/* Live Fluency Rank & XP Command Ribbon + Random Roulette Session */}
      <section className="db-xp-ribbon" aria-label="Fluency rank and quick roulette">
        <div className="db-xp-badge">
          <span className="db-xp-emoji" aria-hidden="true">{rankInfo.current.badge}</span>
          <div>
            <span className="db-xp-lvl">LV.{rankInfo.current.level} · {rankInfo.current.title}</span>
            <small dir="rtl">{rankInfo.current.ar}</small>
          </div>
        </div>

        <div className="db-xp-track-wrap">
          <div className="db-xp-meta">
            <b>⚡ {d.totalXp} XP</b>
            <span>
              {rankInfo.next
                ? `${rankInfo.xpToNext} XP to ${rankInfo.next.title}`
                : 'MAX RANK UNLOCKED'}
            </span>
          </div>
          <div className="db-xp-bar" aria-hidden="true">
            <span style={{ width: `${Math.max(rankInfo.progressPct > 0 ? 6 : 3, rankInfo.progressPct)}%` }} />
          </div>
        </div>

        <button
          type="button"
          className="db-roulette-btn"
          onClick={handleSurpriseSession}
          title="Jump into a random 2-minute story, clip, song, or speaking topic"
        >
          🎲 Surprise Me!
        </button>
      </section>

      {/* Bento Command Center: Left Goal, 7-Day Chart & Daily Quests | Right Smart Resume Spotlight */}
      <section className="db-bento-hero" aria-label="Daily progress and quick resume">
        {/* Daily Momentum + 3 Bite-Sized Daily Quests Card */}
        <article className={`db-card db-goal-card ${pct >= 1 ? 'is-crushed' : ''}`}>
          <div className="db-goal-head">
            <div className="db-goal-badges">
              <span className={`db-status-chip ${pct >= 1 ? 'done' : d.todaySec > 0 ? 'live' : ''}`}>
                {pct >= 1 ? '✦ GOAL CRUSHED!' : `● ${hello.kicker}`}
              </span>
              {d.streak > 0 && (
                <span className="db-streak-pill" title="Active learning streak">
                  🔥 {d.streak}d streak
                </span>
              )}
            </div>

            <div className="db-goal-switcher" role="group" aria-label="Daily goal target">
              {GOAL_CHOICES.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`db-goal-opt ${goalMin === m ? 'active' : ''}`}
                  onClick={() => handleQuickGoal(m)}
                  title={`Set daily goal to ${m} minutes`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          <div className="db-goal-body">
            <div className="db-ring-wrap">
              <svg
                viewBox="0 0 180 180"
                className="db-ring"
                role="img"
                aria-label={`${pctLabel}% of today's ${goalMin} minute goal`}
              >
                <defs>
                  <linearGradient id="dbRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#F0185F" />
                    <stop offset="52%" stopColor="#FB923C" />
                    <stop offset="100%" stopColor="#F2D024" />
                  </linearGradient>
                  <linearGradient id="dbRingDoneGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#34D399" />
                    <stop offset="55%" stopColor="#F2D024" />
                    <stop offset="100%" stopColor="#38BDF8" />
                  </linearGradient>
                </defs>
                <circle cx="90" cy="90" r={R} className="db-ring-bg" />
                <circle
                  cx="90"
                  cy="90"
                  r={R}
                  className="db-ring-fg"
                  stroke={pct >= 1 ? 'url(#dbRingDoneGrad)' : 'url(#dbRingGrad)'}
                  strokeDasharray={C}
                  strokeDashoffset={C * (1 - pct)}
                  transform="rotate(-90 90 90)"
                />
              </svg>
              <div className="db-ring-text">
                <b>{formatTime(d.todaySec)}</b>
                <small>of {goalMin}:00 today</small>
                <span className={`db-ring-pct ${pct >= 1 ? 'done' : ''}`}>{pctLabel}%</span>
              </div>
            </div>

            <div className="db-week-panel">
              <div className="db-week-top">
                <span className="db-mono-lbl">7-DAY RHYTHM</span>
                <span className="db-week-count">{activeDaysThisWeek}/7 lit up</span>
              </div>

              <div className="db-week-bars" aria-label="Last 7 days activity chart">
                {d.week.map((day) => {
                  const active = day.sec > 0
                  const done = day.sec >= goalSec
                  const ratio = active ? Math.max(0.24, Math.min(1, day.sec / goalSec)) : 0.12
                  return (
                    <div
                      key={day.key}
                      className={`db-wday ${active ? 'active' : ''} ${done ? 'done' : ''} ${day.isToday ? 'today' : ''}`}
                      title={`${day.key}: ${formatTime(day.sec)}`}
                    >
                      <div className="db-wday-track">
                        <span
                          className="db-wday-fill"
                          style={{ height: `${Math.round(ratio * 100)}%` }}
                        />
                      </div>
                      <small>{day.label}</small>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Today's 3 Bite-Sized Quests — eliminates dead space & drives daily action */}
          <div className="db-quests">
            <div className="db-quests-head">
              <span className="db-mono-lbl">TODAY&apos;S 3 MICRO-QUESTS</span>
              <span className={`db-quests-score ${questsDoneCount === 3 ? 'hat-trick' : ''}`}>
                {questsDoneCount === 3 ? '🏆 3/3 HAT-TRICK!' : `${questsDoneCount}/3 DONE`}
              </span>
            </div>
            <div className="db-quest-list">
              {quests.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className={`db-quest-item ${q.done ? 'done' : ''}`}
                  onClick={q.action}
                >
                  <span className="db-quest-check" aria-hidden="true">
                    {q.done ? '✓' : '○'}
                  </span>
                  <strong className="db-quest-title">{q.title}</strong>
                  <small className="db-quest-meta">{q.meta}</small>
                </button>
              ))}
            </div>
          </div>
        </article>

        {/* Smart Resume Spotlight Card with Character Illustration */}
        <article className={`db-card db-resume-card db-resume-${primaryResume.accent}`}>
          <img
            className="db-resume-pose"
            src={primaryResume.pose}
            alt=""
            aria-hidden="true"
            draggable="false"
          />

          <div className="db-resume-top">
            <span className="db-pill">⚡ JUMP BACK IN</span>
            <span className="db-resume-tag">{primaryResume.tag}</span>
          </div>

          <div className="db-resume-mid">
            <span className="db-resume-space">{primaryResume.space}</span>
            <h2 className="db-resume-title">{primaryResume.title}</h2>
            {primaryResume.arTitle && (
              <p className="db-resume-ar" dir="rtl">{primaryResume.arTitle}</p>
            )}
          </div>

          <div className="db-cta-row">
            <Link className="btn btn-pink db-btn-main" to={primaryResume.to}>
              {primaryResume.cta}
            </Link>
            {d.savedWords.length > 0 ? (
              <Link className="btn btn-line db-btn-sub" to="/my-words">
                My Words ({d.savedWords.length})
              </Link>
            ) : (
              <Link className="btn btn-line db-btn-sub" to="/reading">
                Reading Room
              </Link>
            )}
          </div>

          {secondarySessions.length > 0 ? (
            <div className="db-jump-strip">
              <span className="db-mono-lbl">ALSO OPEN</span>
              <div className="db-jump-chips">
                {secondarySessions.map((s) => (
                  <Link key={s.id} to={s.to} className={`db-jump-chip chip-${s.accent}`}>
                    <span className="db-jump-space">{s.shortLabel}</span>
                    <strong>{s.title}</strong>
                    <span className="db-jump-arrow">→</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div className="db-jump-strip">
              <span className="db-mono-lbl">TRY NEXT</span>
              <div className="db-jump-chips">
                <Link to="/shadowing" className="db-jump-chip chip-yellow">
                  <span className="db-jump-space">🎬 Video</span>
                  <strong>Shadow a YouTube clip</strong>
                  <span className="db-jump-arrow">→</span>
                </Link>
                <Link to="/reading" className="db-jump-chip chip-cyan">
                  <span className="db-jump-space">📖 Read</span>
                  <strong>Sherlock Holmes UK/US</strong>
                  <span className="db-jump-arrow">→</span>
                </Link>
              </div>
            </div>
          )}
        </article>
      </section>

      {/* 4 Color-Drenched KPI Cards */}
      <section className="db-kpis" aria-label="Overall statistics">
        <div className="db-kpi db-kpi-pink">
          <div className="db-kpi-top">
            <span className="db-kpi-lbl">ACTIVE TIME</span>
            <span className="db-kpi-ico" aria-hidden="true">🎙</span>
          </div>
          <b className="db-kpi-val">
            {Math.floor(d.totalSec / 60)}
            <small> min</small>
          </b>
          <span className="db-kpi-sub">
            {d.todaySec > 0 ? `+${formatTime(d.todaySec)} logged today` : 'spoken, shadowed & listened'}
          </span>
        </div>

        <div className="db-kpi db-kpi-yellow">
          <div className="db-kpi-top">
            <span className="db-kpi-lbl">GENTLE STREAK</span>
            <span className="db-kpi-ico" aria-hidden="true">🔥</span>
          </div>
          <b className="db-kpi-val">
            {d.streak}
            <small> {d.streak === 1 ? 'day' : 'days'}</small>
          </b>
          <span className="db-kpi-sub">{activeDaysThisWeek} of last 7 days lit up</span>
        </div>

        <Link to="/reading" className="db-kpi db-kpi-cyan db-kpi-link">
          <div className="db-kpi-top">
            <span className="db-kpi-lbl">STORIES READ</span>
            <span className="db-kpi-ico" aria-hidden="true">📖</span>
          </div>
          <b className="db-kpi-val">
            {d.readingDoneCount}
            <small> / {READINGS.length}</small>
          </b>
          <div className="db-mini-bar" aria-hidden="true">
            <span style={{ width: `${Math.max(readingPct > 0 ? 6 : 0, readingPct)}%` }} />
          </div>
        </Link>

        <Link to={d.savedWords.length > 0 ? '/my-words' : '/vocabulary'} className="db-kpi db-kpi-emerald db-kpi-link">
          <div className="db-kpi-top">
            <span className="db-kpi-lbl">WORD VAULT</span>
            <span className="db-kpi-ico" aria-hidden="true">✦</span>
          </div>
          <b className="db-kpi-val">
            {d.knownCount + d.savedWords.length}
            <small> words</small>
          </b>
          <span className="db-kpi-sub">
            {d.knownCount} mastered · {d.savedWords.length} saved
          </span>
        </Link>
      </section>

      {/* Instant 10-Second Interactive Brain Spark Mini-Game */}
      <section id="db-brain-spark" className="db-section db-spark-section" aria-label="10-second daily challenge">
        <article className="db-spark-card">
          <img
            className="db-spark-mascot"
            src="/images/mascot-idea.png"
            alt=""
            aria-hidden="true"
            draggable="false"
          />

          <div className="db-spark-top">
            <div className="db-spark-badges">
              <span className="db-spark-pill">⚡ 10-SEC BRAIN SPARK</span>
              <span className="db-spark-kind">{spark.badge}</span>
              {d.todaySparks > 0 && (
                <span className="db-spark-wins">🔥 {d.todaySparks} won today (+{d.todaySparks * 10} XP)</span>
              )}
            </div>

            <div className="db-spark-actions-top">
              <button
                type="button"
                className="db-hear-btn"
                onClick={() => speakWord(spark.speakText)}
              >
                🔊 Hear
              </button>
              <button
                type="button"
                className="db-spark-skip"
                onClick={nextSparkChallenge}
              >
                🎲 Shuffle
              </button>
            </div>
          </div>

          <div className="db-spark-prompt">
            <span className="db-spark-kicker">{spark.promptKicker}</span>
            <h2 className="db-spark-q">
              {spark.promptMain}
              {spark.ipa && <small className="db-spark-ipa">{spark.ipa}</small>}
            </h2>
          </div>

          <div className="db-spark-grid">
            {spark.options.map((opt, i) => {
              const revealed = sparkPick !== null
              const isPicked = sparkPick === opt.id
              let stateCls = ''
              if (revealed) {
                if (opt.correct) stateCls = 'is-correct'
                else if (isPicked) stateCls = 'is-wrong'
                else stateCls = 'is-dim'
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`db-spark-opt ${stateCls}`}
                  onClick={() => handleSparkOption(opt)}
                  disabled={revealed}
                >
                  <span className="db-spark-letter">{String.fromCharCode(65 + i)}</span>
                  <span className="db-spark-txt" dir="rtl">{opt.text}</span>
                  {revealed && opt.correct && <b className="db-spark-mark">✓</b>}
                  {revealed && isPicked && !opt.correct && <b className="db-spark-mark">✕</b>}
                </button>
              )
            })}
          </div>

          {sparkPick !== null && (
            <div className={`db-spark-feedback ${sparkAnsweredCorrect ? 'ok' : 'oops'}`}>
              <div className="db-spark-fb-copy">
                <strong>
                  {sparkAnsweredCorrect ? '✦ Spot on! +10 XP' : 'Almost! Look at the highlighted answer above'}
                </strong>
                {spark.noteAr && <p dir="rtl">{spark.noteAr}</p>}
                {spark.exampleEn && <blockquote>&ldquo;{spark.exampleEn}&rdquo;</blockquote>}
              </div>

              <div className="db-spark-fb-btns">
                <button
                  type="button"
                  className={`db-save-btn ${sparkSaved ? 'saved' : ''}`}
                  onClick={() => toggleSavePick(spark.savePayload)}
                >
                  {sparkSaved ? '✓ In My Words' : '+ Save Word'}
                </button>
                <Link to={spark.deepLink} className="db-spark-deep">
                  {spark.deepLabel}
                </Link>
                <button
                  type="button"
                  className="btn btn-pink db-spark-next"
                  onClick={nextSparkChallenge}
                >
                  Next Spark →
                </button>
              </div>
            </div>
          )}
        </article>
      </section>

      {/* Colorful Character-Illustrated Training Spaces */}
      <section className="db-section">
        <div className="db-sec-head">
          <div>
            <span className="db-eyebrow">PICK YOUR VIBE</span>
            <h2 className="db-h">Your Training Spaces</h2>
          </div>
          <span className="db-sec-sub" dir="rtl">٦ مساحات تدريب تفاعلية — كل قسم بطابعه ولونه</span>
        </div>

        <div className="db-pillars">
          {pillars.map((p) => (
            <Link key={p.id} to={p.to} className={`db-pillar db-accent-${p.accent}`}>
              <img className="db-pillar-art" src={p.art} alt="" aria-hidden="true" draggable="false" loading="lazy" decoding="async" />

              <div className="db-pillar-top">
                <div className="db-pillar-id">
                  <span className="db-pillar-icon">
                    <SpaceIcon id={p.id} />
                  </span>
                  <div>
                    <span className="db-pillar-num">#{p.num}</span>
                    <strong className="db-pillar-title">{p.title}</strong>
                  </div>
                </div>
                <span className="db-pillar-badge">{p.badge}</span>
              </div>

              <p className="db-pillar-ar" dir="rtl">{p.ar}</p>

              {typeof p.pct === 'number' && (
                <div className="db-pillar-prog" aria-hidden="true">
                  <span style={{ width: `${Math.max(p.pct > 0 ? 6 : 0, p.pct)}%` }} />
                </div>
              )}

              <div className="db-pillar-foot">
                <span className="db-pillar-meta">{p.meta}</span>
                <span className="db-pillar-go">Let&apos;s go →</span>
              </div>
            </Link>
          ))}
        </div>

        {/* Electric Pop Street-Poster Banner for My Words */}
        <div className="db-vault-banner">
          <img
            className="db-vault-sticker"
            loading="lazy"
            decoding="async"
            src="/images/badge-fun.png"
            alt=""
            aria-hidden="true"
            draggable="false"
          />
          <img
            className="db-vault-mascot"
            loading="lazy"
            decoding="async"
            src="/images/mascot-pointing.png"
            alt=""
            aria-hidden="true"
            draggable="false"
          />

          <div className="db-vault-copy">
            <div className="db-vault-badges">
              <span className="db-vault-pill">★ PERSONAL FLASHCARD DECK</span>
              <span className="db-vault-count">{d.savedWords.length} saved words</span>
            </div>
            <h3>My Words Vault &amp; Flashcards</h3>
            <p dir="rtl">
              كل كلمة تحفظها من القصص أو اليوتيوب أو الأغاني أو المفردات تتجمّع تلقائياً هنا مع جملة السياق واختبار البطاقات السريع!
            </p>
          </div>
          <div className="db-vault-actions">
            <Link to="/my-words" className="btn db-vault-btn">
              Open My Words →
            </Link>
          </div>
        </div>
      </section>

      {/* Street-Zine Taped Sticky-Note Cards: Word + Expression of the Day */}
      <section id="db-picks-sec" className="db-section">
        <div className="db-sec-head">
          <div>
            <span className="db-eyebrow">FRESH DAILY DROPS</span>
            <h2 className="db-h">Today&apos;s Picks</h2>
          </div>
          <span className="db-sec-sub" dir="rtl">كلمة اليوم وتعبير اليوم — اسمعها واحفظها بضغطة</span>
        </div>

        <div className="db-daily">
          {/* Word of the Day */}
          <article className="db-daily-card db-daily-word">
            <span className="db-tape db-tape-yellow" aria-hidden="true" />
            <div className="db-daily-top">
              <div className="db-daily-tags">
                <span className="db-daily-tag">★ Word of the Day</span>
                <span className="db-daily-lvl">{wotd.level}</span>
                {wotd.pos && <span className="db-daily-pos">{wotd.pos}</span>}
              </div>
              <div className="db-daily-btns">
                <button
                  type="button"
                  className="db-hear-btn"
                  onClick={() => speakWord(wotd.word)}
                  aria-label={`Hear ${wotd.word}`}
                >
                  🔊 Hear
                </button>
                <button
                  type="button"
                  className={`db-save-btn ${wotdSaved ? 'saved' : ''}`}
                  onClick={() =>
                    toggleSavePick({
                      id: `vocab:${wotd.slug}`,
                      en: wotd.word,
                      ar: wotd.ar,
                      source: 'vocab',
                      slug: wotd.slug,
                      sentence: wotd.examples?.[0]?.en || wotd.definition,
                    })
                  }
                >
                  {wotdSaved ? '✓ Saved' : '+ Save'}
                </button>
              </div>
            </div>

            <div className="db-daily-hero">
              <div>
                <h3>{wotd.word}</h3>
                {wotd.ipa && <span className="db-daily-ipa">{wotd.ipa}</span>}
              </div>
              <p className="db-daily-ar" dir="rtl">{wotd.ar}</p>
            </div>

            <p className="db-daily-def">{wotd.definition}</p>

            {wotd.examples?.[0]?.en && (
              <blockquote className="db-daily-quote">
                &ldquo;{wotd.examples[0].en}&rdquo;
              </blockquote>
            )}

            <Link className="db-daily-link" to={`/vocabulary/${wotd.slug}`}>
              Explore word family &amp; quiz →
            </Link>
          </article>

          {/* Expression Pick of the Day */}
          <article className="db-daily-card db-daily-exp">
            <span className="db-tape db-tape-pink" aria-hidden="true" />
            <div className="db-daily-top">
              <div className="db-daily-tags">
                <span className="db-daily-tag pink">✦ Pick of the Day</span>
                <span className="db-daily-lvl">{eotd.type}</span>
                {eotd.vibe && <span className="db-daily-pos">{eotd.vibe}</span>}
              </div>
              <div className="db-daily-btns">
                <button
                  type="button"
                  className="db-hear-btn"
                  onClick={() => speakWord(eotd.en)}
                  aria-label="Hear expression"
                >
                  🔊 Hear
                </button>
                <button
                  type="button"
                  className={`db-save-btn ${eotdSaved ? 'saved' : ''}`}
                  onClick={() =>
                    toggleSavePick({
                      id: `exp:${eotd.slug}`,
                      en: eotd.en,
                      ar: eotd.ar,
                      source: 'expressions',
                      slug: eotd.slug,
                      sentence: eotd.example?.en || '',
                    })
                  }
                >
                  {eotdSaved ? '✓ Saved' : '+ Save'}
                </button>
              </div>
            </div>

            <div className="db-daily-hero">
              <h3 className="db-exp-text">{eotd.en}</h3>
              <p className="db-daily-ar" dir="rtl">{eotd.ar}</p>
            </div>

            <p className="db-daily-def" dir="rtl">{eotd.whenAr}</p>

            {eotd.example?.en && (
              <blockquote className="db-daily-quote">
                &ldquo;{eotd.example.en}&rdquo;
              </blockquote>
            )}

            <Link className="db-daily-link" to={`/expressions?open=${encodeURIComponent(eotd.slug)}`}>
              Open in Expressions →
            </Link>
          </article>
        </div>
      </section>

      {/* Colorful Sticker-Pills: Recently Saved Words */}
      {recentSaved.length > 0 && (
        <section className="db-section">
          <div className="db-sec-head">
            <div>
              <span className="db-eyebrow">YOUR COLLECTION</span>
              <h2 className="db-h">Recently Saved Words</h2>
            </div>
            <Link className="db-daily-link" to="/my-words">
              View all ({d.savedWords.length}) →
            </Link>
          </div>

          <div className="db-saved-grid">
            {recentSaved.map((w, idx) => {
              const srcKey = String(w.source || '').toLowerCase()
              const srcLabel = SOURCE_LABELS[srcKey] || 'Saved'
              return (
                <button
                  key={w.id || `${w.en}-${idx}`}
                  type="button"
                  className={`db-saved-word chip-src-${srcKey || 'default'}`}
                  onClick={() => speakWord(w.en)}
                  title="Tap to hear pronunciation"
                >
                  <span className="db-saved-ico" aria-hidden="true">🔊</span>
                  <div className="db-saved-copy">
                    <strong>{w.en}</strong>
                    {w.ar && <span dir="rtl">{w.ar}</span>}
                  </div>
                  <em className={`db-saved-src src-${srcKey || 'default'}`}>{srcLabel}</em>
                </button>
              )
            })}
          </div>
        </section>
      )}
    </main>
  )
}
