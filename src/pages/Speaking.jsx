import { useEffect, useRef, useState } from 'react'
import { analyzeSpeech } from '../lib/speechAnalysis.js'
import { putBlob, getBlob, delBlob, clearBlobs } from '../lib/recordings.js'
import './Speaking.css'

const TOPICS = [
  { id: 'routine', cat: 'Daily life', text: 'Describe your daily routine.', help: ['What time do you wake up?', 'What do you do in the morning?', 'What is the best part of your day?'] },
  { id: 'relax', cat: 'Daily life', text: 'Describe a place where you feel relaxed.', help: ['Where is it?', 'What can you see and hear there?', 'Why do you like it?'] },
  { id: 'friend', cat: 'Daily life', text: 'Talk about a friend who is important to you.', help: ['How did you meet?', 'What is this person like?', 'What do you do together?'] },
  { id: 'study', cat: 'Daily life', text: 'Describe your studies and why you chose them.', help: ['What do you study?', 'Why did you choose it?', 'What is hard, and what is fun?'] },
  { id: 'job', cat: 'Opinions', text: 'What job would you like to have in the future? Why?', help: ['What is the job?', 'Why does it interest you?', 'What would you need to learn?'] },
  { id: 'alone', cat: 'Opinions', text: 'Do you prefer studying alone or with other people? Why?', help: ['Say which one you prefer.', 'Give two reasons.', 'Give a small example.'] },
  { id: 'tech', cat: 'Opinions', text: 'Is technology making life better or harder?', help: ['Say what you think.', 'Give one good thing and one bad thing.', 'Finish with your opinion.'] },
  { id: 'experience', cat: 'Stories', text: 'Tell me about an interesting experience you had.', help: ['What happened?', 'Where and when was it?', 'How did you feel?'] },
  { id: 'unexpected', cat: 'Stories', text: 'Tell me about something unexpected that happened to you.', help: ['What did you expect?', 'What happened instead?', 'What did you learn?'] },
  { id: 'movie', cat: 'Entertainment', text: 'Describe your favorite movie or series and why you like it.', help: ['What is it about?', 'Who is your favorite character?', 'Why would you recommend it?'] },
  { id: 'trip', cat: 'Travel', text: 'Describe a trip you took, or one you would love to take.', help: ['Where is it?', 'What would you do there?', 'Who would you go with?'] },
]
const CATS = ['All', 'Daily life', 'Opinions', 'Stories', 'Entertainment', 'Travel']

const PHOTO_SCENES = [
  {
    id: 'photo-cafe',
    cat: 'Photo',
    title: 'At the Cafe',
    titleAr: 'في المقهى',
    img: '/images/scene-cafe.webp',
    text: 'Describe what is happening in this cafe scene.',
    help: ['Who is in the cafe and what are they doing?', 'What details do you notice on the tables and in the background?', 'How does the atmosphere feel? Would you study here?'],
    words: ['cozy atmosphere', 'steaming cup', 'barista', 'chatting', 'in the background'],
  },
  {
    id: 'photo-airport',
    cat: 'Photo',
    title: 'At the Airport',
    titleAr: 'في المطار',
    img: '/images/scene-airport.webp',
    text: 'Describe this busy airport scene and the travelers.',
    help: ['Where are the people heading and what are they carrying?', 'What emotions can you imagine they feel?', 'Have you ever been in a busy terminal like this?'],
    words: ['departure gate', 'rolling luggage', 'boarding pass', 'heading to', 'busy terminal'],
  },
  {
    id: 'photo-classroom',
    cat: 'Photo',
    title: 'In the Classroom',
    titleAr: 'في الصف الدراسي',
    img: '/images/scene-classroom.webp',
    text: 'Describe this classroom and what the students are doing.',
    help: ['What is the teacher explaining?', 'How engaged do the students look?', 'What reminds you of your own classes?'],
    words: ['taking notes', 'paying attention', 'raising a hand', 'whiteboard', 'focused'],
  },
  {
    id: 'photo-interview',
    cat: 'Photo',
    title: 'Job Interview',
    titleAr: 'مقابلة عمل',
    img: '/images/scene-interview.webp',
    text: 'Describe this job interview scene and the body language.',
    help: ['Who is the interviewer and who is the candidate?', 'What does their body language tell you?', 'What question do you think is being asked right now?'],
    words: ['making eye contact', 'confident posture', 'resume', 'first impression', 'professional'],
  },
  {
    id: 'photo-kitchen',
    cat: 'Photo',
    title: 'In the Kitchen',
    titleAr: 'في المطبخ',
    img: '/images/scene-kitchen.webp',
    text: 'Describe what is being prepared in this kitchen.',
    help: ['What ingredients and tools can you see?', 'What meal do you think they are making?', 'Do you enjoy cooking or prefer eating out?'],
    words: ['chopping vegetables', 'home-cooked meal', 'countertop', 'simmering', 'warm lighting'],
  },
  {
    id: 'photo-park',
    cat: 'Photo',
    title: 'At the Park',
    titleAr: 'في الحديقة',
    img: '/images/scene-park.webp',
    text: 'Describe this outdoor park scene and the people in it.',
    help: ['What is the weather and time of day like?', 'What activities are people enjoying?', 'What do you like doing outdoors to unwind?'],
    words: ['shaded path', 'gentle breeze', 'unwinding', 'lush trees', 'peaceful vibe'],
  },
]

const MODES = [
  { id: 'quick', label: 'Quick', sub: '1 minute', rounds: [60] },
  { id: 'mini', label: 'Mini 4/3/2', sub: '60s · 45s · 30s', rounds: [60, 45, 30] },
  { id: 'classic', label: 'Classic 4/3/2', sub: '4 · 3 · 2 minutes', rounds: [240, 180, 120] },
]

const CHUNKS = ['The thing is...', 'What I mean is...', 'It depends on...', 'As far as I know...', 'To be honest...', 'Let me think about it...']

const STATS_KEY = 'sayit-speaking-stats'
const DAYS_KEY = 'sayit-days'
const HISTORY_KEY = 'sayit-studio-history'
const PREP_SECONDS = 15

function readStats() {
  try {
    const v = JSON.parse(localStorage.getItem(STATS_KEY))
    if (v && typeof v === 'object') return { sec: Number(v.sec) || 0, tries: v.tries || {} }
  } catch {
    /* ignore */
  }
  return { sec: 0, tries: {} }
}

function addSpoken(sec) {
  try {
    const s = readStats()
    s.sec += sec
    localStorage.setItem(STATS_KEY, JSON.stringify(s))
    const d = new Date()
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const days = JSON.parse(localStorage.getItem(DAYS_KEY) || '{}') || {}
    days[key] = (Number(days[key]) || 0) + sec
    localStorage.setItem(DAYS_KEY, JSON.stringify(days))
  } catch {
    /* ignore */
  }
}

function loadHistory() {
  try {
    const v = JSON.parse(localStorage.getItem(HISTORY_KEY))
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

function formatClock(sec) {
  const s = Math.max(0, Math.round(sec))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

function formatSpoken(sec) {
  return `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s`
}

function noticeText(code) {
  switch (code) {
    case 'mic-blocked':
      return 'المايك مغلق. اضغط على رمز القفل بجانب الرابط وفعّل الميكروفون، ثم جرّب.'
    case 'rec-unsupported':
      return 'متصفحك لا يدعم التسجيل. جرّب Chrome أو Edge.'
    case 'short':
      return 'التسجيل كان قصيراً جداً (أقل من 4 ثوانٍ). جرّب مرة ثانية وتكلم أكثر.'
    default:
      return code ? 'حصل خطأ. جرّب مرة ثانية.' : ''
  }
}

function tipFor(m, wpm, limit) {
  if (!m) {
    return { en: 'Nice work. Listen back once, then try again.', ar: 'عمل جيد. استمع لتسجيلك مرة، ثم أعد المحاولة.' }
  }
  if (m.span < limit * 0.5) {
    return { en: 'You stopped early. Next time, try to keep going 10 seconds longer.', ar: 'توقفت مبكراً. المرة القادمة حاول أن تكمل 10 ثوانٍ زيادة.' }
  }
  if (m.breaks >= 3) {
    return { en: 'You paused to think a few times. That is normal. Try a rescue phrase like “Let me think...” and keep the sentence going.', ar: 'توقفت للتفكير عدة مرات، وهذا طبيعي. جرّب عبارة إنقاذ مثل “Let me think...” وكمّل الجملة.' }
  }
  if (m.longest >= 4) {
    return { en: 'There was one long break. When you get stuck, say “What I mean is...” and use simpler words.', ar: 'كان هناك توقف طويل واحد. إذا علقت قل “What I mean is...” واستخدم كلمات أبسط.' }
  }
  if (wpm && wpm < 90) {
    return { en: 'Good start. Try short, simple sentences to keep a steady flow.', ar: 'بداية جيدة. جرّب جملاً قصيرة وبسيطة للحفاظ على تدفق ثابت.' }
  }
  return { en: 'Smooth! Try the same topic again with less time, or pick a new one.', ar: 'ممتاز! أعد نفس الموضوع بوقت أقل، أو اختر موضوعاً جديداً.' }
}

async function analyzeBlob(blob) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext
    const ctx = new AC()
    const buf = await blob.arrayBuffer()
    const audio = await ctx.decodeAudioData(buf)
    const metrics = analyzeSpeech(audio.getChannelData(0), audio.sampleRate)
    ctx.close()
    return metrics
  } catch {
    return null
  }
}

function pickVoice() {
  if (!('speechSynthesis' in window)) return null
  const voices = window.speechSynthesis.getVoices().filter((v) => /^en[-_]US/i.test(v.lang))
  const prefs = ['Natural', 'Aria', 'Jenny', 'Guy', 'Google US English', 'Samantha', 'Zira', 'David']
  for (const p of prefs) {
    const v = voices.find((x) => x.name.includes(p))
    if (v) return v
  }
  return voices[0] || null
}

function readVoiceRate(fallback = 0.9) {
  try {
    const r = Number(localStorage.getItem('sayit-voice-rate'))
    if (r >= 0.5 && r <= 1.5) return r
  } catch { /* ignore */ }
  return fallback
}

function hear(text) {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text.replace('...', ''))
  u.lang = 'en-US'
  u.rate = readVoiceRate(0.9)
  const v = pickVoice()
  if (v) u.voice = v
  window.speechSynthesis.speak(u)
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
    </svg>
  )
}

function Chips({ listenable, items = CHUNKS }) {
  return (
    <div className="sp-chips">
      {items.map((c) =>
        listenable ? (
          <button key={c} type="button" className="sp-chip" onClick={() => hear(c)}>{c}</button>
        ) : (
          <span key={c} className="sp-chip static">{c}</span>
        )
      )}
    </div>
  )
}

export default function Speaking() {
  const [phase, setPhase] = useState('setup') // setup | prep | rec | analyzing | review | summary
  const [practiceType, setPracticeType] = useState('topics') // topics | photo
  const [cat, setCat] = useState('All')
  const [topicId, setTopicId] = useState(TOPICS[0].id)
  const [photoId, setPhotoId] = useState(PHOTO_SCENES[0].id)
  const [customPhoto, setCustomPhoto] = useState(null)
  const [modeId, setModeId] = useState('quick')
  const [help, setHelp] = useState(true)
  const [think, setThink] = useState(true)
  const [roundIdx, setRoundIdx] = useState(0)
  const [prepLeft, setPrepLeft] = useState(PREP_SECONDS)
  const [elapsed, setElapsed] = useState(0)
  const [review, setReview] = useState(null)
  const [rounds, setRounds] = useState([])
  const [history, setHistory] = useState(loadHistory)
  const [notice, setNotice] = useState('')
  const [totalSec, setTotalSec] = useState(() => readStats().sec)

  const mrRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const startRef = useRef(0)
  const tickRef = useRef(0)
  const prepRef = useRef(0)
  const rafRef = useRef(0)
  const ctxRef = useRef(null)
  const ringRef = useRef(null)
  const recogRef = useRef(null)
  const transcriptRef = useRef([])
  const recActiveRef = useRef(false)
  const discardRef = useRef(false)
  const urlRef = useRef('')
  const audioRef = useRef(null)
  const savedUrlRef = useRef('')
  const customPhotoUrlRef = useRef('')

  const allPhotos = customPhoto ? [customPhoto, ...PHOTO_SCENES] : PHOTO_SCENES
  const selectedPhoto = allPhotos.find((p) => p.id === photoId) || PHOTO_SCENES[0]
  const topic = practiceType === 'photo' ? selectedPhoto : (TOPICS.find((t) => t.id === topicId) || TOPICS[0])
  const mode = MODES.find((m) => m.id === modeId) || MODES[0]
  const shown = cat === 'All' ? TOPICS : TOPICS.filter((t) => t.cat === cat)

  useEffect(() => {
    const refresh = () => {
      setHistory(loadHistory())
      setTotalSec(readStats().sec)
    }
    window.addEventListener('sayit:synced', refresh)
    return () => window.removeEventListener('sayit:synced', refresh)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
    } catch {
      /* ignore */
    }
  }, [history])

  // تنظيف عند مغادرة الصفحة
  useEffect(() => {
    return () => {
      discardRef.current = true
      recActiveRef.current = false
      clearInterval(tickRef.current)
      clearInterval(prepRef.current)
      cancelAnimationFrame(rafRef.current)
      if (recogRef.current) {
        try {
          recogRef.current.abort()
        } catch {
          /* ignore */
        }
      }
      if (mrRef.current && mrRef.current.state !== 'inactive') mrRef.current.stop()
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop())
      if (ctxRef.current) ctxRef.current.close()
      if (audioRef.current) audioRef.current.pause()
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      if (savedUrlRef.current) URL.revokeObjectURL(savedUrlRef.current)
      if (customPhotoUrlRef.current) URL.revokeObjectURL(customPhotoUrlRef.current)
    }
  }, [])

  const startMeter = (stream) => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      const ctx = new AC()
      ctxRef.current = ctx
      const src = ctx.createMediaStreamSource(stream)
      const an = ctx.createAnalyser()
      an.fftSize = 512
      src.connect(an)
      const buf = new Uint8Array(an.fftSize)
      const loop = () => {
        an.getByteTimeDomainData(buf)
        let sum = 0
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128
          sum += v * v
        }
        const lv = Math.min(1, Math.sqrt(sum / buf.length) * 4)
        if (ringRef.current) ringRef.current.style.setProperty('--lv', lv.toFixed(3))
        rafRef.current = requestAnimationFrame(loop)
      }
      loop()
    } catch {
      /* the meter is optional */
    }
  }

  const stopMeter = () => {
    cancelAnimationFrame(rafRef.current)
    if (ctxRef.current) {
      ctxRef.current.close()
      ctxRef.current = null
    }
  }

  const startRecog = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) return
    const rec = new SR()
    rec.lang = 'en-US'
    rec.continuous = true
    rec.interimResults = false
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) transcriptRef.current.push(e.results[i][0].transcript.trim())
      }
    }
    rec.onerror = () => {}
    rec.onend = () => {
      if (recActiveRef.current) {
        try {
          rec.start()
        } catch {
          /* ignore */
        }
      }
    }
    recogRef.current = rec
    try {
      rec.start()
    } catch {
      /* the transcript is optional */
    }
  }

  const stopRec = () => {
    clearInterval(tickRef.current)
    recActiveRef.current = false
    if (recogRef.current) {
      try {
        recogRef.current.stop()
      } catch {
        /* ignore */
      }
    }
    if (mrRef.current && mrRef.current.state !== 'inactive') mrRef.current.stop()
  }

  const finishRound = async (idx, limit, mime) => {
    stopMeter()
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop())
    if (discardRef.current) return
    const dur = (Date.now() - startRef.current) / 1000
    if (dur < 4) {
      setNotice('short')
      setPhase('setup')
      return
    }
    setPhase('analyzing')
    await new Promise((r) => setTimeout(r, 500)) // نترك التعرف على الكلام يسلّم آخر كلماته
    const blob = new Blob(chunksRef.current, { type: mime || 'audio/webm' })
    const metrics = await analyzeBlob(blob)
    const transcript = transcriptRef.current.join(' ').trim()
    const words = transcript ? transcript.split(/\s+/).length : 0
    const wpm = metrics && words >= 5 && metrics.span >= 5 ? Math.round(words / (metrics.span / 60)) : null
    const id = `${Date.now()}-${idx}`
    let saved = true
    try {
      await putBlob(id, blob)
    } catch {
      saved = false
    }
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    const url = URL.createObjectURL(blob)
    urlRef.current = url

    const result = {
      id, ts: Date.now(), topic: topic.text, modeId, round: idx + 1, rounds: mode.rounds.length,
      limit, dur: Math.round(dur), metrics, words, wpm, transcript, confidence: 0, saved,
    }

    addSpoken(dur)
    setTotalSec(readStats().sec)

    const next = [{ ...result, transcript: transcript.slice(0, 600) }, ...loadHistory()]
    next.slice(30).forEach((old) => delBlob(old.id).catch(() => {}))
    setHistory(next.slice(0, 30))

    setRounds((r) => [...r, result])
    setReview({ ...result, url })
    setPhase('review')
  }

  const beginRound = async (idx) => {
    const limit = mode.rounds[idx]
    setNotice('')
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      setNotice('rec-unsupported')
      setPhase('setup')
      return
    }
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      setNotice('mic-blocked')
      setPhase('setup')
      return
    }
    streamRef.current = stream
    const mr = new MediaRecorder(stream)
    chunksRef.current = []
    transcriptRef.current = []
    discardRef.current = false
    mr.ondataavailable = (e) => {
      if (e.data && e.data.size) chunksRef.current.push(e.data)
    }
    mr.onstop = () => finishRound(idx, limit, mr.mimeType)
    mrRef.current = mr
    startRef.current = Date.now()
    setRoundIdx(idx)
    setElapsed(0)
    setPhase('rec')
    mr.start()
    recActiveRef.current = true
    startMeter(stream)
    startRecog()
    tickRef.current = setInterval(() => {
      const e = (Date.now() - startRef.current) / 1000
      setElapsed(e)
      if (e >= limit) stopRec()
    }, 200)
  }

  const startSession = () => {
    setNotice('')
    setRounds([])
    setRoundIdx(0)
    if (audioRef.current) audioRef.current.pause()
    if (think) {
      let left = PREP_SECONDS
      setPrepLeft(left)
      setPhase('prep')
      clearInterval(prepRef.current)
      prepRef.current = setInterval(() => {
        left -= 1
        setPrepLeft(left)
        if (left <= 0) {
          clearInterval(prepRef.current)
          beginRound(0)
        }
      }, 1000)
    } else {
      beginRound(0)
    }
  }

  const skipPrep = () => {
    clearInterval(prepRef.current)
    beginRound(0)
  }

  const cancelPrep = () => {
    clearInterval(prepRef.current)
    setPhase('setup')
  }

  const surprise = () => {
    const t = TOPICS[Math.floor(Math.random() * TOPICS.length)]
    setTopicId(t.id)
    setCat('All')
  }

  const setConfidence = (n) => {
    if (!review) return
    setReview((r) => ({ ...r, confidence: n }))
    setRounds((rs) => rs.map((x) => (x.id === review.id ? { ...x, confidence: n } : x)))
    setHistory((h) => h.map((x) => (x.id === review.id ? { ...x, confidence: n } : x)))
  }

  const tryAgain = () => {
    if (!review) return
    setRounds((rs) => rs.filter((x) => x.id !== review.id))
    beginRound(review.round - 1)
  }

  const nextStep = () => {
    if (!review) return
    if (review.round < mode.rounds.length) beginRound(review.round)
    else if (mode.rounds.length > 1) setPhase('summary')
    else setPhase('setup')
  }

  const removeOne = async (id) => {
    try {
      await delBlob(id)
    } catch {
      /* ignore */
    }
    setHistory((h) => h.filter((x) => x.id !== id))
    if (review && review.id === id) setPhase('setup')
  }

  const removeAll = async () => {
    if (!window.confirm('Delete all your saved recordings from this device?')) return
    try {
      await clearBlobs()
    } catch {
      /* ignore */
    }
    setHistory([])
  }

  const playSaved = async (id) => {
    try {
      const blob = await getBlob(id)
      if (!blob) return
      if (audioRef.current) audioRef.current.pause()
      if (savedUrlRef.current) URL.revokeObjectURL(savedUrlRef.current)
      const u = URL.createObjectURL(blob)
      savedUrlRef.current = u
      const a = new Audio(u)
      audioRef.current = a
      a.play()
    } catch {
      setNotice('error')
    }
  }

  const onUploadPhoto = (e) => {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    if (customPhotoUrlRef.current) URL.revokeObjectURL(customPhotoUrlRef.current)
    const url = URL.createObjectURL(file)
    customPhotoUrlRef.current = url
    const entry = {
      id: 'photo-custom',
      cat: 'Photo',
      title: 'Your Photo',
      titleAr: 'صورتك الخاصة',
      img: url,
      text: 'Describe everything you see in your photo.',
      help: ['What is the main subject in the photo?', 'What is happening in the background?', 'What story or feeling does this photo bring to mind?'],
      words: ['in the foreground', 'in the background', 'it looks like', 'on the left', 'the overall mood'],
    }
    setCustomPhoto(entry)
    setPhotoId('photo-custom')
  }

  const surprisePhoto = () => {
    const pool = allPhotos.filter((p) => p.id !== photoId)
    const pick = pool[Math.floor(Math.random() * pool.length)] || allPhotos[0]
    if (pick) setPhotoId(pick.id)
  }

  const limit = mode.rounds[roundIdx] || 60
  const tip = review ? tipFor(review.metrics, review.wpm, review.limit) : null

  return (
    <main className="page grid-bg">
      <header className="page-head fade-up sp-hero-head">
        <img className="sp-mascot-head" src="/images/mascot-pointing.png" alt="" draggable="false" />
        <img className="sp-sticker-star" src="/images/star-yellow-1.png" alt="" draggable="false" />
        <div className="label">think less. speak more.</div>
        <h1 className="title-xl">Speaking <em>Studio</em></h1>
        <p className="ar-sub" dir="rtl">اختر موضوعاً وتكلم. لا أحد يحكم عليك. الهدف أن تستمر في الكلام.</p>
      </header>

      <div className="sp-wrap">
        {notice && <p className="sp-notice" dir="rtl">{noticeText(notice)}</p>}

        {phase === 'setup' && (
          <>
            <div className="sp-stats">
              <span className="sp-stat">Spoken: <b>{formatSpoken(totalSec)}</b></span>
              <span className="sp-stat">Recordings: <b>{history.length}</b></span>
            </div>

            {/* Mode switcher: Free Topics vs Describe the Photo */}
            <div className="sp-tabs" role="tablist">
              <button
                type="button"
                className={`sp-tab ${practiceType === 'topics' ? 'on' : ''}`}
                onClick={() => setPracticeType('topics')}
              >
                <span>Free Topics</span>
                <b>{TOPICS.length}</b>
              </button>
              <button
                type="button"
                className={`sp-tab photo ${practiceType === 'photo' ? 'on' : ''}`}
                onClick={() => setPracticeType('photo')}
              >
                <span>Describe the Photo</span>
                <b>{allPhotos.length}</b>
              </button>
            </div>

            {practiceType === 'topics' ? (
              <section className="sp-block">
                <div className="sp-block-head">
                  <h2><span className="sp-n">1</span> Pick a topic</h2>
                  <button type="button" className="sp-btn small" onClick={surprise}>🎲 Surprise me</button>
                </div>
                <div className="filters">
                  {CATS.map((c) => (
                    <button key={c} type="button" className={`chip-btn ${c === cat ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>
                  ))}
                </div>
                <div className="sp-topics">
                  {shown.map((t) => (
                    <button key={t.id} type="button" className={`sp-topic ${t.id === topicId ? 'on' : ''}`} onClick={() => setTopicId(t.id)}>
                      <small>{t.cat}</small>
                      {t.text}
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              <section className="sp-block sp-photo-block">
                <div className="sp-block-head">
                  <h2><span className="sp-n">1</span> Pick a photo to describe</h2>
                  <div className="sp-photo-head-actions">
                    <button type="button" className="sp-btn small" onClick={surprisePhoto}>🎲 Random photo</button>
                    <label className="sp-upload-btn">
                      + Upload photo
                      <input type="file" accept="image/*" onChange={onUploadPhoto} hidden />
                    </label>
                  </div>
                </div>
                <p className="sp-hint sp-photo-sub" dir="rtl">
                  اختر صورة وتكلم عنها بصوت عالٍ — الصورة ستبقى ظاهرة أمامك أثناء التحضير والتسجيل مع كلمات مساعدة.
                </p>
                <div className="sp-photos">
                  {allPhotos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`sp-photo-card ${p.id === photoId ? 'on' : ''}`}
                      onClick={() => setPhotoId(p.id)}
                    >
                      <span className="sp-photo-thumb">
                        <img src={p.img} alt={p.title} />
                        {p.id === photoId && <span className="sp-photo-picked">Selected ✓</span>}
                      </span>
                      <span className="sp-photo-meta">
                        <b>{p.title}</b>
                        <small dir="rtl">{p.titleAr}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="sp-block">
              <h2><span className="sp-n">2</span> How long?</h2>
              <div className="sp-modes">
                {MODES.map((m) => (
                  <button key={m.id} className={`sp-mode ${m.id === modeId ? 'on' : ''}`} onClick={() => setModeId(m.id)}>
                    <b>{m.label}</b>
                    <small>{m.sub}</small>
                  </button>
                ))}
              </div>
              <p className="sp-hint" dir="rtl">
                4/3/2: تتكلم عن الموضوع نفسه 3 مرات بوقت أقل كل مرة. تكراره يجعل كلامك أسلس. ابدأ بـ Quick أو Mini.
              </p>
            </section>

            <section className="sp-block">
              <h2><span className="sp-n">3</span> Support</h2>
              <div className="filters">
                <button className={`chip-btn ${help ? 'on' : ''}`} onClick={() => setHelp(true)}>With help</button>
                <button className={`chip-btn ${!help ? 'on' : ''}`} onClick={() => setHelp(false)}>On my own</button>
                <button className={`chip-btn ${think ? 'on' : ''}`} onClick={() => setThink((v) => !v)}>
                  {think ? 'Think first (15s): on' : 'Think first (15s): off'}
                </button>
              </div>
            </section>

            <div className="sp-start">
              <button className="sp-btn big" onClick={startSession}>Start speaking →</button>
            </div>

            <section className="sp-block">
              <h2>Your recordings</h2>
              {history.length === 0 ? (
                <p className="sp-hint" dir="rtl">لا توجد تسجيلات بعد. أول تسجيل هو أصعب واحد.</p>
              ) : (
                <>
                  <div className="sp-history">
                    {history.map((h) => (
                      <div className="sp-row" key={h.id}>
                        <div className="sp-row-main">
                          <b>{h.topic}</b>
                          <small>
                            {new Date(h.ts).toLocaleDateString()} · {h.dur}s
                            {h.rounds > 1 ? ` · round ${h.round}/${h.rounds}` : ''}
                            {h.confidence ? ` · confidence ${h.confidence}/5` : ''}
                          </small>
                        </div>
                        {h.saved && <button className="sp-btn small" onClick={() => playSaved(h.id)}>Play</button>}
                        <button className="sp-btn small ghost" onClick={() => removeOne(h.id)}>Delete</button>
                      </div>
                    ))}
                  </div>
                  <button className="sp-btn small ghost" onClick={removeAll}>Delete all</button>
                </>
              )}
              <p className="sp-hint" dir="rtl">
                التسجيلات تُحفظ داخل متصفحك فقط على هذا الجهاز، ولا تُرسل لأي مكان. زر «كلمات سُمعت» يستخدم خدمة التعرف على الكلام في المتصفح، وقد تُعالج الصوت على خوادم مزوّد المتصفح.
              </p>
            </section>
          </>
        )}

        {phase === 'prep' && (
          <section className="sp-stage">
            <div className="sp-kicker">Think for a moment</div>
            <h2 className="sp-topic-title">{topic.text}</h2>
            {topic.img && (
              <div className="sp-stage-photo">
                <img src={topic.img} alt={topic.title || 'Scene'} />
              </div>
            )}
            <div className="sp-big-time">{prepLeft}</div>
            {help && (
              <>
                <ul className="sp-guide">
                  {topic.help.map((q) => <li key={q}>{q}</li>)}
                </ul>
                <Chips listenable items={topic.words || CHUNKS} />
              </>
            )}
            <div className="sp-actions">
              <button className="sp-btn big" onClick={skipPrep}>I'm ready, start now</button>
              <button className="sp-btn ghost" onClick={cancelPrep}>Cancel</button>
            </div>
          </section>
        )}

        {phase === 'rec' && (
          <section className="sp-stage">
            <div className="sp-kicker">
              {mode.rounds.length > 1 ? `Round ${roundIdx + 1} of ${mode.rounds.length}` : 'Speaking'}
            </div>
            <h2 className="sp-topic-title">{topic.text}</h2>
            {topic.img && (
              <div className="sp-stage-photo rec">
                <img src={topic.img} alt={topic.title || 'Scene'} />
              </div>
            )}
            <div className="sp-ring" ref={ringRef}>
              <MicIcon />
            </div>
            <div className="sp-big-time">{formatClock(limit - elapsed)}</div>
            <div className="sp-bar"><i style={{ width: `${Math.min(100, (elapsed / limit) * 100)}%` }} /></div>
            {help && (
              <>
                <ul className="sp-guide">
                  {topic.help.map((q) => <li key={q}>{q}</li>)}
                </ul>
                <Chips items={topic.words || CHUNKS} />
              </>
            )}
            <p className="sp-hint" dir="rtl">لا تتوقف لتصحح نفسك. إذا علقت، كمّل بكلمات أبسط.</p>
            <div className="sp-actions">
              <button className="sp-btn big rec" onClick={stopRec}>Finish</button>
            </div>
          </section>
        )}

        {phase === 'analyzing' && (
          <section className="sp-stage">
            <h2 className="sp-topic-title">Nice. Looking at your recording…</h2>
          </section>
        )}

        {phase === 'review' && review && (
          <section className="sp-stage">
            <img className="sp-mascot-win" src="/images/pose-thumbs.png" alt="" draggable="false" />
            <div className="sp-kicker">
              {review.rounds > 1 ? `Round ${review.round} of ${review.rounds}` : 'Done'}
            </div>
            <h2 className="sp-topic-title">{review.topic}</h2>
            {topic.img && (
              <div className="sp-stage-photo mini">
                <img src={topic.img} alt={topic.title || 'Scene'} />
              </div>
            )}

            <audio className="sp-audio" controls src={review.url} />

            <div className="sp-metrics">
              <div><b>{formatClock(review.dur)}</b><small>recorded</small></div>
              {review.metrics && <div><b>{formatClock(review.metrics.voicedSec)}</b><small>speaking</small></div>}
              {review.metrics && <div><b>{review.metrics.breaks}</b><small>thinking breaks</small></div>}
              {review.metrics && <div><b>{review.metrics.longest.toFixed(1)}s</b><small>longest break</small></div>}
              {review.wpm && <div><b>{review.wpm}</b><small>words / min</small></div>}
            </div>
            <p className="sp-hint" dir="rtl">
              هذه أرقام تقريبية من تسجيلك، وليست درجات. الوقفة للتفكير أمر طبيعي في أي كلام حقيقي.
            </p>

            {tip && (
              <div className="sp-tip">
                <p>{tip.en}</p>
                <p dir="rtl">{tip.ar}</p>
              </div>
            )}

            {review.transcript && (
              <div className="sp-transcript">
                <small>Words we heard (check your own words):</small>
                <p>“{review.transcript}”</p>
              </div>
            )}

            <div className="sp-confidence">
              <small>How confident did you feel? <span dir="rtl">كم كنت واثقاً؟</span></small>
              <div>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} className={`sp-dot ${review.confidence === n ? 'on' : ''}`} onClick={() => setConfidence(n)}>{n}</button>
                ))}
              </div>
            </div>

            <div className="sp-actions">
              <button className="sp-btn big" onClick={nextStep}>
                {review.round < mode.rounds.length
                  ? `Next round (${formatClock(mode.rounds[review.round])}) →`
                  : mode.rounds.length > 1 ? 'See my 3 rounds →' : 'Done'}
              </button>
              <button className="sp-btn" onClick={tryAgain}>Try this round again</button>
              <button className="sp-btn ghost" onClick={() => removeOne(review.id)}>Delete this recording</button>
            </div>
          </section>
        )}

        {phase === 'summary' && (
          <section className="sp-stage">
            <div className="sp-kicker">Your {mode.rounds.length} rounds</div>
            <h2 className="sp-topic-title">{topic.text}</h2>
            <div className="sp-table">
              <div className="sp-trow head">
                <span>Round</span><span>Time</span><span>Breaks</span><span>Words / min</span>
              </div>
              {rounds.map((r) => (
                <div className="sp-trow" key={r.id}>
                  <span>{r.round}</span>
                  <span>{formatClock(r.dur)}</span>
                  <span>{r.metrics ? r.metrics.breaks : '-'}</span>
                  <span>{r.wpm || '-'}</span>
                </div>
              ))}
            </div>
            <div className="sp-tip">
              <p>
                {rounds.length > 1 && rounds[rounds.length - 1].wpm && rounds[0].wpm && rounds[rounds.length - 1].wpm > rounds[0].wpm
                  ? 'You said the same ideas faster and smoother. That is exactly how fluency is built.'
                  : 'Repeating the same topic makes it easier each time. Come back tomorrow and try again.'}
              </p>
              <p dir="rtl">تكرار الموضوع نفسه هو ما يبني الطلاقة. عد غداً وأعد المحاولة.</p>
            </div>
            <div className="sp-actions">
              <button className="sp-btn big" onClick={() => setPhase('setup')}>Finish</button>
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
