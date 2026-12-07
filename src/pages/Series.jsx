import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { SERIES_EPISODES } from '../data/series.js'
import { englishSegments, arabicSegments } from '../lib/highlight.js'
import './Series.css'

const WORDS_KEY = 'sayit-my-words'
const KNOWN_KEY = 'sayit-known-hard-words'
const STATS_KEY = 'sayit-speaking-stats'
const DAYS_KEY = 'sayit-days'
const LAST_KEY = 'sayit-last-episode'
const PROG_KEY = 'sayit-series-progress'
const SPEEDS = [0.5, 0.75, 1, 1.25]
const LEAD = 0.08
const TAIL = 0.1
const PART_SEC = 5 * 60 // تقسيم الحلقة الطويلة تلقائياً إلى أجزاء كل 5 دقائق

function loadJson(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key))
    return v == null ? fallback : v
  } catch {
    return fallback
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore */
  }
}

function dayKey(d = new Date()) {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function addSpoken(sec) {
  const v = loadJson(STATS_KEY, {})
  saveJson(STATS_KEY, { sec: (Number(v.sec) || 0) + sec, tries: v.tries || {} })
  const days = loadJson(DAYS_KEY, {})
  const k = dayKey()
  days[k] = (Number(days[k]) || 0) + sec
  saveJson(DAYS_KEY, days)
}

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function epCode(ep) {
  return `S${String(ep.season || 1).padStart(2, '0')}E${String(ep.episode || 1).padStart(2, '0')}`
}

function episodeStatus(ep, progressMap) {
  const p = progressMap[ep.id]
  const total = ep.stats.sentences || 0
  if (!p || !total) return { state: 'new', practiced: 0, pct: 0, label: '', lastTime: 0 }
  const practiced = Math.min(total, Array.isArray(p.practiced) ? p.practiced.filter((i) => i >= 0 && i < total).length : 0)
  const maxSeen = Math.min(total, Math.max(0, typeof p.maxIdx === 'number' ? p.maxIdx + 1 : 0))
  const pracPct = Math.min(100, Math.round((practiced / total) * 100))
  const seenPct = Math.min(100, Math.round((maxSeen / total) * 100))
  const lastTime = Number(p.lastTime) || 0
  if (pracPct >= 80) return { state: 'done', practiced, pct: 100, label: `Done · ${practiced}/${total}`, lastTime }
  if (practiced > 0) return { state: 'progress', practiced, pct: pracPct, label: `${practiced}/${total} practiced`, lastTime }
  if (maxSeen > 0) return { state: 'progress', practiced: 0, pct: seenPct, label: `Watched ${maxSeen}/${total}`, lastTime }
  return { state: 'new', practiced: 0, pct: 0, label: '', lastTime }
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

function hear(text) {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = 0.85
  const v = pickVoice()
  if (v) u.voice = v
  window.speechSynthesis.speak(u)
}

function noticeText(code) {
  switch (code) {
    case 'mic-blocked':
      return 'المايك مغلق. اضغط على رمز القفل بجانب الرابط وفعّل الميكروفون، ثم جرّب.'
    case 'rec-unsupported':
      return 'متصفحك لا يدعم التسجيل. جرّب Chrome أو Edge.'
    default:
      return code ? 'حصل خطأ. جرّب مرة ثانية.' : ''
  }
}

function Icon({ name }) {
  const c = {
    viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor',
    strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  }
  switch (name) {
    case 'eye':
      return <svg {...c}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
    case 'eye-off':
      return <svg {...c}><path d="M3 3l18 18" /><path d="M10.6 6.1A10 10 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9" /><path d="M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 4-.9" /></svg>
    case 'mic':
      return <svg {...c}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /></svg>
    case 'loop':
      return <svg {...c}><path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></svg>
    case 'prev':
      return <svg {...c} width="26" height="26"><path d="M15 5l-7 7 7 7" /></svg>
    case 'next':
      return <svg {...c} width="26" height="26"><path d="M9 5l7 7-7 7" /></svg>
    case 'replay':
      return <svg {...c} width="20" height="20"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></svg>
    case 'speaker':
      return <svg {...c} width="18" height="18"><path d="M11 5 6 9H3v6h3l5 4V5z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></svg>
    case 'close':
      return <svg {...c} width="18" height="18"><path d="M6 6l12 12M18 6L6 18" /></svg>
    case 'folder':
      return <svg {...c} width="18" height="18"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
    default:
      return null
  }
}

export default function Series() {
  const episodes = SERIES_EPISODES
  const [currentId, setCurrentId] = useState(() => {
    const last = loadJson(LAST_KEY, '')
    return episodes.find((e) => e.id === last) ? last : episodes[0] ? episodes[0].id : ''
  })
  const [seriesFilter, setSeriesFilter] = useState('all')
  const [seasonFilter, setSeasonFilter] = useState('all')
  const current = episodes.find((e) => e.id === currentId) || episodes[0] || null
  const lines = current ? current.lines : []

  // روابط ملفات الفيديو المختارة يدوياً من جهاز المستخدم أثناء الجلسة
  const [pickedUrls, setPickedUrls] = useState({})
  const [videoMissing, setVideoMissing] = useState(false)
  const [active, setActive] = useState(-1)
  const [cursor, setCursor] = useState(-1)
  const [started, setStarted] = useState(false)
  const [curTime, setCurTime] = useState(0)
  const [mode, setMode] = useState('watch')
  const [loopIdx, setLoopIdx] = useState(null)
  const [speed, setSpeed] = useState(1)
  const [showEn, setShowEn] = useState(true)
  const [showAr, setShowAr] = useState(true)
  const [peekEn, setPeekEn] = useState(false)
  const [peekAr, setPeekAr] = useState(false)
  const [recPhase, setRecPhase] = useState('idle')
  const [mine, setMine] = useState(null)
  const [notice, setNotice] = useState('')
  const [pop, setPop] = useState(null)
  const [drawer, setDrawer] = useState(false)
  const [myWords, setMyWords] = useState(() => loadJson(WORDS_KEY, []))
  const [known, setKnown] = useState(() => new Set(loadJson(KNOWN_KEY, [])))
  const [progress, setProgress] = useState(() => loadJson(PROG_KEY, {}))

  const videoRef = useRef(null)
  const subRef = useRef(null)
  const fileInputRef = useRef(null)
  const segRef = useRef(null)
  const activeRef = useRef(-1)
  const cursorRef = useRef(-1)
  const activeEpRef = useRef(current ? current.id : '')
  const mrRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const startRef = useRef(0)
  const recTimerRef = useRef(0)
  const mineRef = useRef('')
  const audioRef = useRef(null)
  const discardRef = useRef(false)
  const actionsRef = useRef({})
  const liveRef = useRef({})
  const pickedRef = useRef({})

  const videoSrc = current
    ? pickedUrls[current.id] || (current.videoFile ? `/local-videos/${encodeURIComponent(current.videoFile)}` : '')
    : ''

  const holdIdx = recPhase !== 'idle' || pop ? cursor : -1
  const displayIdx = active >= 0 ? active : holdIdx
  const line = displayIdx >= 0 ? lines[displayIdx] : null
  const isSilent = started && displayIdx === -1

  const speakerOrder = useMemo(() => {
    const out = []
    lines.forEach((l) => {
      if (l.speaker && !out.includes(l.speaker)) out.push(l.speaker)
    })
    return out
  }, [lines])
  const speakerSlot = line && line.speaker ? speakerOrder.indexOf(line.speaker) % 2 : -1

  // تقسيم الحلقة الطويلة تلقائياً إلى فصول كل 5 دقائق
  const parts = useMemo(() => {
    if (!lines.length) return []
    const lastEnd = lines[lines.length - 1].end || 0
    if (lastEnd < PART_SEC * 1.15) return []
    const out = []
    for (let t = 0; t < lastEnd; t += PART_SEC) {
      const idx = lines.findIndex((l) => l.start >= t)
      if (idx >= 0) out.push({ n: out.length + 1, time: lines[idx].start, idx })
    }
    return out
  }, [lines])

  const seriesNames = Array.from(new Set(episodes.map((e) => e.series).filter(Boolean)))
  const seasons = Array.from(
    new Set(episodes.filter((e) => seriesFilter === 'all' || e.series === seriesFilter).map((e) => e.season || 1))
  ).sort((a, b) => a - b)
  const shown = episodes.filter((e) => {
    if (seriesFilter !== 'all' && e.series !== seriesFilter) return false
    if (seasonFilter !== 'all' && String(e.season || 1) !== String(seasonFilter)) return false
    return true
  })

  liveRef.current = { lines, loopIdx, speed, epId: current ? current.id : '' }
  pickedRef.current = pickedUrls

  useEffect(() => saveJson(WORDS_KEY, myWords), [myWords])
  useEffect(() => saveJson(KNOWN_KEY, Array.from(known)), [known])
  useEffect(() => saveJson(LAST_KEY, currentId), [currentId])
  useEffect(() => saveJson(PROG_KEY, progress), [progress])

  // إعادة ضبط الحالة عند تبديل الحلقة
  useEffect(() => {
    segRef.current = null
    activeRef.current = -1
    cursorRef.current = -1
    activeEpRef.current = current ? current.id : ''
    setActive(-1)
    setCursor(-1)
    setStarted(false)
    setCurTime(0)
    setLoopIdx(null)
    setRecPhase('idle')
    setPop(null)
    setVideoMissing(false)
    if (mineRef.current) URL.revokeObjectURL(mineRef.current)
    mineRef.current = ''
    setMine(null)
  }, [currentId, current])

  // سرعة التشغيل
  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = speed
  }, [speed, videoSrc])

  // حفظ التقدم
  useEffect(() => {
    if (!current || active < 0 || active >= current.lines.length) return
    if (activeEpRef.current !== current.id) return
    setProgress((prev) => {
      const cur = prev[current.id] || { lastIdx: -1, maxIdx: -1, practiced: [], lastTime: 0 }
      const nextMax = Math.min(current.lines.length - 1, Math.max(cur.maxIdx ?? -1, active))
      const t = videoRef.current ? Math.floor(videoRef.current.currentTime) : cur.lastTime
      if (cur.lastIdx === active && cur.maxIdx === nextMax && Math.abs((cur.lastTime || 0) - t) < 3) return prev
      return { ...prev, [current.id]: { ...cur, lastIdx: active, maxIdx: nextMax, lastTime: t } }
    })
  }, [active, current])

  // مزامنة الترجمة مع مشغّل HTML5 <video>
  useEffect(() => {
    const id = setInterval(() => {
      const v = videoRef.current
      const L = liveRef.current
      if (!v || !L.lines.length) return
      const t = v.currentTime || 0
      const playingNow = !v.paused && !v.ended
      if (playingNow || t > 0.05) setStarted(true)
      setCurTime(t)

      let idx = -1
      for (let i = 0; i < L.lines.length; i++) {
        if (t >= L.lines[i].start - LEAD && t <= L.lines[i].end + TAIL) {
          idx = i
          break
        }
      }

      let refIdx = idx
      if (refIdx === -1) {
        for (let i = L.lines.length - 1; i >= 0; i--) {
          if (L.lines[i].start <= t) {
            refIdx = i
            break
          }
        }
      }
      if (refIdx !== cursorRef.current) {
        cursorRef.current = refIdx
        setCursor(refIdx)
      }
      if (idx !== activeRef.current) {
        activeRef.current = idx
        activeEpRef.current = L.epId
        setActive(idx)
        setPeekEn(false)
        setPeekAr(false)
      }

      const seg = segRef.current
      if (seg && playingNow && t >= seg.end + TAIL) {
        v.pause()
        segRef.current = null
        if (seg.then === 'record') L.startRecord(seg.idx)
        else if (seg.then === 'mine') L.playMine()
        return
      }
      if (!seg && L.loopIdx != null && playingNow) {
        const ln = L.lines[L.loopIdx]
        if (ln && t >= ln.end + TAIL) v.currentTime = Math.max(0, ln.start - LEAD)
      }
    }, 80)
    return () => clearInterval(id)
  }, [])

  // اختصارات لوحة المفاتيح
  useEffect(() => {
    const skip = (e) => {
      const t = e.target
      const tag = t && t.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)
    }
    const down = (e) => {
      if (skip(e) || e.ctrlKey || e.metaKey || e.altKey) return
      const A = actionsRef.current
      if (e.code === 'Space') {
        e.preventDefault()
        A.togglePlay()
      } else if (e.key === 'ArrowRight') A.next()
      else if (e.key === 'ArrowLeft') A.prev()
      else if (e.key === 'r' || e.key === 'R') A.replay()
      else if (e.key === 'l' || e.key === 'L') A.loop()
      else if (e.key === 'Escape') A.close()
    }
    const up = (e) => {
      if (!skip(e) && e.code === 'Space') e.preventDefault()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  // تنظيف عند المغادرة
  useEffect(() => {
    return () => {
      discardRef.current = true
      clearTimeout(recTimerRef.current)
      if (mrRef.current && mrRef.current.state !== 'inactive') mrRef.current.stop()
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop())
      if (audioRef.current) audioRef.current.pause()
      if (mineRef.current) URL.revokeObjectURL(mineRef.current)
      Object.values(pickedRef.current).forEach((u) => URL.revokeObjectURL(u))
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    }
  }, [])

  // ---------- التحكم ----------
  const stopAudio = () => {
    if (audioRef.current) audioRef.current.pause()
  }

  const stopRecord = () => {
    clearTimeout(recTimerRef.current)
    if (mrRef.current && mrRef.current.state !== 'inactive') mrRef.current.stop()
  }

  const markPracticed = (epId, idx) => {
    if (!epId || idx < 0) return
    setProgress((prev) => {
      const cur = prev[epId] || { lastIdx: idx, maxIdx: idx, practiced: [], lastTime: 0 }
      const set = new Set(Array.isArray(cur.practiced) ? cur.practiced : [])
      if (set.has(idx)) return prev
      set.add(idx)
      return {
        ...prev,
        [epId]: {
          ...cur,
          lastIdx: idx,
          maxIdx: Math.max(cur.maxIdx ?? -1, idx),
          practiced: Array.from(set).sort((a, b) => a - b),
        },
      }
    })
  }

  const startRecord = async (idx) => {
    stopAudio()
    setNotice('')
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      setNotice('rec-unsupported')
      return
    }
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      setNotice('mic-blocked')
      return
    }
    const epId = liveRef.current.epId
    streamRef.current = stream
    const mr = new MediaRecorder(stream)
    chunksRef.current = []
    discardRef.current = false
    mr.ondataavailable = (e) => {
      if (e.data && e.data.size) chunksRef.current.push(e.data)
    }
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      clearTimeout(recTimerRef.current)
      if (discardRef.current) return
      const dur = (Date.now() - startRef.current) / 1000
      if (dur < 0.5) {
        setRecPhase('idle')
        return
      }
      const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
      if (mineRef.current) URL.revokeObjectURL(mineRef.current)
      const url = URL.createObjectURL(blob)
      mineRef.current = url
      setMine({ idx, url, dur })
      addSpoken(dur)
      markPracticed(epId, idx)
      setRecPhase('done')
    }
    mrRef.current = mr
    startRef.current = Date.now()
    mr.start()
    setRecPhase('recording')
    const ln = liveRef.current.lines[idx]
    const recLimit = ln ? Math.min(15000, Math.max(3000, ((ln.end - ln.start) * 1.8 + 1) * 1000)) : 8000
    recTimerRef.current = setTimeout(stopRecord, recLimit)
  }

  const playMine = () => {
    if (!mineRef.current) return
    if (videoRef.current) videoRef.current.pause()
    stopAudio()
    const a = new Audio(mineRef.current)
    audioRef.current = a
    a.play()
  }

  const playLine = (i, then = null) => {
    const v = videoRef.current
    const ln = liveRef.current.lines[i]
    if (!v || !ln) return
    stopAudio()
    stopRecord()
    setRecPhase('idle')
    setPop(null)
    segRef.current = { idx: i, end: ln.end, then }
    activeRef.current = i
    cursorRef.current = i
    activeEpRef.current = liveRef.current.epId
    setActive(i)
    setCursor(i)
    setStarted(true)
    v.currentTime = Math.max(0, ln.start - LEAD)
    v.play().catch(() => {})
  }

  const goTo = (i) => {
    const L = liveRef.current.lines
    if (i < 0 || i >= L.length) return
    if (mode === 'repeat') {
      playLine(i, 'record')
      return
    }
    const v = videoRef.current
    if (!v) return
    segRef.current = null
    stopAudio()
    stopRecord()
    setRecPhase('idle')
    setPop(null)
    activeRef.current = i
    cursorRef.current = i
    activeEpRef.current = liveRef.current.epId
    setActive(i)
    setCursor(i)
    setStarted(true)
    v.currentTime = Math.max(0, L[i].start - LEAD)
    v.play().catch(() => {})
  }

  const replay = () => {
    const base = activeRef.current >= 0 ? activeRef.current : cursorRef.current >= 0 ? cursorRef.current : 0
    if (!lines[base]) return
    playLine(base, mode === 'repeat' ? 'record' : null)
  }

  const togglePlay = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) v.play().catch(() => {})
    else v.pause()
  }

  const toggleLoop = () => {
    const base = active >= 0 ? active : cursor
    if (loopIdx != null) setLoopIdx(null)
    else if (base >= 0) setLoopIdx(base)
  }

  const cycleSpeed = () => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])

  const onPickLocalFile = (e) => {
    const file = e.target.files && e.target.files[0]
    if (!file || !current) return
    const url = URL.createObjectURL(file)
    setPickedUrls((prev) => {
      if (prev[current.id]) URL.revokeObjectURL(prev[current.id])
      return { ...prev, [current.id]: url }
    })
    setVideoMissing(false)
  }

  const resumeSaved = () => {
    if (!current || !videoRef.current) return
    const p = progress[current.id]
    if (!p || !p.lastTime) return
    videoRef.current.currentTime = p.lastTime
    videoRef.current.play().catch(() => {})
  }

  liveRef.current.startRecord = startRecord
  liveRef.current.playMine = playMine
  actionsRef.current = {
    togglePlay,
    next: () => goTo(cursorRef.current + 1),
    prev: () => goTo(Math.max(0, cursorRef.current - 1)),
    replay,
    loop: toggleLoop,
    close: () => {
      setPop(null)
      setDrawer(false)
    },
  }

  // ---------- الكلمات ----------
  const hiddenEn = !showEn && !peekEn
  const hiddenAr = !showAr && !peekAr

  const openWord = (e, seg) => {
    if (hiddenEn) {
      setPeekEn(true)
      return
    }
    if (videoRef.current) videoRef.current.pause()
    const box = subRef.current.getBoundingClientRect()
    const r = e.currentTarget.getBoundingClientRect()
    const left = Math.min(Math.max(r.left - box.left + r.width / 2, 150), Math.max(150, box.width - 150))
    const entry = seg.entry
    setPop({
      text: seg.text,
      entry,
      hard: !!(entry && entry.hard),
      kind: entry ? entry.kind : 'word',
      left,
      top: r.bottom - box.top + 12,
    })
  }

  const popKey = pop && pop.entry ? pop.entry.en.toLowerCase() : ''
  const isKnown = popKey && known.has(popKey)
  const savedId = pop && pop.entry && current && line ? `${current.id}:${displayIdx}:${popKey}` : ''
  const isSaved = savedId && myWords.some((w) => w.id === savedId)

  const addWord = () => {
    if (!pop || !pop.entry || !current || !line || isSaved) return
    setMyWords((list) => [
      {
        id: savedId, en: pop.entry.en, ar: pop.entry.ar, kind: pop.entry.kind, hard: pop.entry.hard,
        sentence: line.en, sentenceAr: line.ar, videoId: current.id, videoTitle: `${current.series} ${epCode(current)}`,
        start: line.start, end: line.end, ts: Date.now(),
      },
      ...list,
    ])
  }

  const toggleKnown = () => {
    if (!popKey) return
    setKnown((s) => {
      const n = new Set(s)
      if (n.has(popKey)) n.delete(popKey)
      else n.add(popKey)
      return n
    })
  }

  const removeWord = (id) => setMyWords((list) => list.filter((w) => w.id !== id))

  const jumpTo = (w) => {
    setDrawer(false)
    if (!current || current.id !== w.videoId) {
      if (episodes.some((e) => e.id === w.videoId)) setCurrentId(w.videoId)
      return
    }
    const i = lines.findIndex((l) => Math.abs(l.start - w.start) < 0.05)
    if (i >= 0) playLine(i, null)
  }

  const selectEpisode = (id) => {
    activeRef.current = -1
    cursorRef.current = -1
    setActive(-1)
    setCursor(-1)
    setStarted(false)
    setCurrentId(id)
    setNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const hasMine = mine && mine.idx === displayIdx
  const enSegs = line ? englishSegments(line, known) : []
  const arSegs = line ? arabicSegments(line, known) : []
  const navBase = active >= 0 ? active : cursor
  const curSavedTime = current && progress[current.id] ? progress[current.id].lastTime || 0 : 0
  const popClass = (kind) => (kind === 'slang' ? 'hl-slang' : 'hl-word')

  return (
    <main className="page grid-bg sr-page">
      {notice && (
        <button className="sr-notice" dir="rtl" onClick={() => setNotice('')}>
          {noticeText(notice)} <span aria-hidden="true">×</span>
        </button>
      )}

      {episodes.length === 0 ? (
        <section className="sr-empty-card">
          <img className="sr-empty-art" src="/images/mascot-board.png" alt="" />
          <h1>Series Studio</h1>
          <p className="sr-empty-ar" dir="rtl">
            قسم حلقات المسلسلات المحلية. ضع ملفات الفيديو (MP4) داخل المجلد <code>public/local-videos/</code> على جهازك
            (مستثنى تلقائياً من GitHub)، ثم أنشئ ملف الدرس للحلقة من صفحة الاستوديو.
          </p>
          <ol className="sr-steps" dir="rtl">
            <li>ضع ملف الحلقة (مثلاً <code>friends-s01e01.mp4</code>) في مجلد <code>public/local-videos/</code>.</li>
            <li>افتح <Link to="/studio">/studio</Link> واختر وضع <b>Series Episode (Local)</b>.</li>
            <li>ألصق ملف الـ SRT (الاستوديو رح يقسّمه لأجزاء من 40 بلوك لـ Gemini بضغطة زر).</li>
            <li>حمّل الـ ZIP وفكّه داخل مجلد المشروع، ورح تظهر الحلقة هنا فوراً!</li>
          </ol>
          <Link className="sr-cta" to="/studio">Open Studio →</Link>
        </section>
      ) : (
        <>
          {current && (
            <div className="sr-main">
              <div className="sr-left">
                <div className="sr-player-card">
                  <div className="sr-player">
                    <video
                      key={videoSrc}
                      ref={videoRef}
                      src={videoSrc}
                      controls
                      playsInline
                      onError={() => setVideoMissing(true)}
                      onLoadedMetadata={() => {
                        setVideoMissing(false)
                        if (videoRef.current) videoRef.current.playbackRate = speed
                      }}
                    />
                    {videoMissing && (
                      <div className="sr-missing">
                        <p dir="rtl">
                          لم يتم العثور على <code>public/local-videos/{current.videoFile}</code> تلقائياً.
                          اختر ملف الحلقة من جهازك مباشرة لتشغيله الآن:
                        </p>
                        <button className="sr-cta" onClick={() => fileInputRef.current && fileInputRef.current.click()}>
                          <Icon name="folder" /> Choose video from laptop
                        </button>
                      </div>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="video/*,.mkv"
                      className="sr-hidden-file"
                      onChange={onPickLocalFile}
                    />
                  </div>
                </div>

                {/* مستطيل الإنجليزي */}
                <section className={`sr-box en ${speakerSlot === 1 ? 'spk-b' : ''}`} ref={subRef}>
                  <button className="sr-replay" onClick={replay} aria-label="Replay sentence" title="Replay (R)"><Icon name="replay" /></button>
                  {line && line.speaker && (
                    <span className={`sr-speaker ${speakerSlot === 1 ? 'b' : 'a'}`}>{line.speaker}</span>
                  )}
                  {displayIdx >= 0 && (
                    <span className="sr-line-idx">{displayIdx + 1} / {lines.length}</span>
                  )}
                  <button className="sr-arrow" onClick={() => goTo(Math.max(0, navBase - 1))} disabled={navBase <= 0} aria-label="Previous sentence" title="Previous (←)"><Icon name="prev" /></button>

                  <div className={`sr-en ${hiddenEn ? 'blur' : ''}`} onClick={() => hiddenEn && setPeekEn(true)}>
                    {line ? (
                      <div className="sr-line-anim" key={`en-${displayIdx}`}>
                        {enSegs.map((s, i) =>
                          s.type === 'gap' ? (
                            <span key={i}>{s.text}</span>
                          ) : (
                            <span
                              key={i}
                              role="button"
                              tabIndex={0}
                              className={`w ${s.type === 'hard' ? `hl ${popClass(s.entry.kind)}` : ''}`}
                              onClick={(e) => openWord(e, s)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') openWord(e, s)
                              }}
                            >
                              {s.text}
                            </span>
                          )
                        )}
                      </div>
                    ) : isSilent ? null : (
                      <span className="sr-idle">Press play to start shadowing.</span>
                    )}
                  </div>

                  <button className="sr-arrow" onClick={() => goTo(navBase + 1)} disabled={navBase >= lines.length - 1} aria-label="Next sentence" title="Next (→)"><Icon name="next" /></button>

                  {pop && (
                    <div className="sr-pop" style={{ left: pop.left, top: pop.top }} role="dialog">
                      {pop.hard && <img className="sr-pop-idea" src="/images/mascot-idea.png" alt="" />}
                      <button className="sr-pop-x" onClick={() => setPop(null)} aria-label="Close"><Icon name="close" /></button>
                      <div className={`sr-pop-word ${pop.hard ? popClass(pop.kind) : ''}`}>{pop.text}</div>
                      {pop.entry ? (
                        <div className="sr-pop-ar" dir="rtl">{pop.entry.ar}</div>
                      ) : (
                        <div className="sr-pop-none" dir="rtl">
                          لا يوجد معنى محفوظ لهذه الكلمة.{' '}
                          <a href={`https://translate.google.com/?sl=en&tl=ar&text=${encodeURIComponent(pop.text)}&op=translate`} target="_blank" rel="noreferrer">ابحث عنها</a>
                        </div>
                      )}
                      <div className="sr-pop-actions">
                        <button className="sr-pill" onClick={() => hear(pop.entry ? pop.entry.en : pop.text)}><Icon name="speaker" /> Hear</button>
                        {pop.entry && (
                          <button className={`sr-pill ${isSaved ? 'done' : 'pink'}`} onClick={addWord} disabled={isSaved}>
                            {isSaved ? '✓ In my words' : '+ Add to my words'}
                          </button>
                        )}
                        {pop.entry && pop.entry.hard && (
                          <button className="sr-pill ghost" onClick={toggleKnown}>{isKnown ? 'Highlight again' : 'I know this'}</button>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* مستطيل العربي */}
                <section className="sr-box ar">
                  <div className={`sr-ar ${hiddenAr ? 'blur' : ''}`} dir="rtl" onClick={() => hiddenAr && setPeekAr(true)}>
                    {line ? (
                      <div className="sr-line-anim" key={`ar-${displayIdx}`}>
                        {arSegs.map((s, i) => (s.kind ? <mark key={i} className={popClass(s.kind)}>{s.text}</mark> : <span key={i}>{s.text}</span>))}
                        {line.note && !hiddenAr && <div className="sr-note">{line.note}</div>}
                      </div>
                    ) : isSilent ? null : (
                      <span className="sr-idle">الترجمة العربية تظهر هنا</span>
                    )}
                  </div>
                </section>

                {/* سطر الحالة */}
                <div className="sr-status">
                  {recPhase === 'recording' ? (
                    <div className="sr-rec">
                      <span className="sr-dot" /> Your turn. Say it now.
                      <button className="sr-pill pink" onClick={stopRecord}>Done</button>
                    </div>
                  ) : recPhase === 'done' && hasMine ? (
                    <div className="sr-compare">
                      <button className="sr-pill" onClick={() => playLine(displayIdx, null)}>Model</button>
                      <button className="sr-pill" onClick={playMine}>Mine</button>
                      <button className="sr-pill" onClick={() => playLine(displayIdx, 'mine')}>Model, then mine</button>
                      <button className="sr-pill" onClick={() => playLine(displayIdx, 'record')}>Again</button>
                    </div>
                  ) : (
                    <div className="sr-meta-bar">
                      <span className="sr-ep-tag">{current.series} · {epCode(current)}</span>
                      {curSavedTime > 15 && curTime < 5 && (
                        <button className="sr-mini-btn" onClick={resumeSaved}>Resume {fmtClock(curSavedTime)}</button>
                      )}
                      <button className="sr-mini-btn ghost" onClick={() => fileInputRef.current && fileInputRef.current.click()}>
                        Switch file
                      </button>
                    </div>
                  )}
                </div>

                {/* فصول الحلقة الطويلة (كل 5 دقائق) */}
                {parts.length > 0 && (
                  <div className="sr-parts">
                    {parts.map((pt, i) => {
                      const nextTime = parts[i + 1] ? parts[i + 1].time : Infinity
                      const isCurPart = curTime >= pt.time - 1 && curTime < nextTime
                      return (
                        <button key={pt.n} className={`sr-part ${isCurPart ? 'on' : ''}`} onClick={() => goTo(pt.idx)}>
                          Part {pt.n} <small>{fmtClock(pt.time)}</small>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <aside className="sr-rail">
                <button className={`sr-tool ${showEn ? 'on' : ''}`} onClick={() => setShowEn((v) => !v)} title="English subtitles">
                  <Icon name={showEn ? 'eye' : 'eye-off'} /><span>EN</span>
                </button>
                <button className={`sr-tool ${showAr ? 'on' : ''}`} onClick={() => setShowAr((v) => !v)} title="Arabic subtitles">
                  <Icon name={showAr ? 'eye' : 'eye-off'} /><span>AR</span>
                </button>
                <button className="sr-tool on" onClick={cycleSpeed} title="Speed">
                  <b>{speed}x</b><span>Speed</span>
                </button>
                <button className={`sr-tool ${mode === 'repeat' ? 'on' : ''}`} onClick={() => setMode((m) => (m === 'repeat' ? 'watch' : 'repeat'))} title="Repeat after">
                  <Icon name="mic" /><span>Repeat</span>
                </button>
                <button className={`sr-tool ${loopIdx != null ? 'on' : ''}`} onClick={toggleLoop} disabled={navBase < 0 && loopIdx == null} title="Loop this sentence (L)">
                  <Icon name="loop" /><span>Loop</span>
                </button>
                <button className="sr-tool words" onClick={() => setDrawer(true)} title="My words">
                  <img src="/images/prop-notebook.png" alt="" />
                  <span>Words</span>
                  {myWords.length > 0 && <i>{myWords.length}</i>}
                </button>
              </aside>
            </div>
          )}

          {/* مكتبة الحلقات */}
          <div className="sr-below">
            <section className="sr-library">
              <img className="sr-mascot peek" src="/images/mascot-peeking.png" alt="" />
              <div className="sr-lib-head">
                <div className="sr-lib-title">
                  <img src="/images/prop-clapper.png" alt="" />
                  <div>
                    <h2>Series & Episodes</h2>
                    <p className="sr-lib-sub" dir="rtl">حلقاتك المحلية مرتّبة حسب المسلسل والموسم</p>
                  </div>
                </div>
                <Link className="sr-add-btn" to="/studio">+ Add episode in Studio</Link>
              </div>

              <div className="sr-filters">
                <div className="sr-pills">
                  <button className={`sr-chip ${seriesFilter === 'all' ? 'on' : ''}`} onClick={() => { setSeriesFilter('all'); setSeasonFilter('all') }}>All Series</button>
                  {seriesNames.map((name) => (
                    <button key={name} className={`sr-chip ${seriesFilter === name ? 'on' : ''}`} onClick={() => { setSeriesFilter(name); setSeasonFilter('all') }}>
                      {name}
                    </button>
                  ))}
                </div>
                {seasons.length > 1 && (
                  <div className="sr-pills">
                    <button className={`sr-chip ${seasonFilter === 'all' ? 'on' : ''}`} onClick={() => setSeasonFilter('all')}>All Seasons</button>
                    {seasons.map((s) => (
                      <button key={s} className={`sr-chip ${String(seasonFilter) === String(s) ? 'on' : ''}`} onClick={() => setSeasonFilter(s)}>
                        Season {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="sr-cards">
                {shown.map((ep) => {
                  const st = episodeStatus(ep, progress)
                  const isActiveCard = current && ep.id === current.id
                  return (
                    <button key={ep.id} className={`sr-card ${isActiveCard ? 'on' : ''}`} onClick={() => selectEpisode(ep.id)}>
                      <div className="sr-card-top">
                        <span className="sr-code">{epCode(ep)}</span>
                        {isActiveCard && <span className="sr-now">Playing</span>}
                        <span className="sr-dur">{fmtClock(ep.stats.durationSec)}</span>
                      </div>
                      <span className="sr-series-name">{ep.series}</span>
                      <span className="sr-card-title">{ep.title}</span>
                      {ep.titleAr && <span className="sr-card-ar" dir="rtl">{ep.titleAr}</span>}
                      <div className="sr-card-foot">
                        <small>{ep.stats.sentences} lines · {ep.stats.difficulty}</small>
                        {st.label && <span className={`sr-card-state ${st.state}`}>{st.label}</span>}
                      </div>
                      {st.pct > 0 && (
                        <span className="sr-prog"><i style={{ width: `${st.pct}%` }} /></span>
                      )}
                    </button>
                  )
                })}
              </div>
            </section>
          </div>
        </>
      )}

      {drawer && <div className="sr-scrim" onClick={() => setDrawer(false)} />}
      <aside className={`sr-drawer ${drawer ? 'open' : ''}`} aria-hidden={!drawer}>
        <div className="sr-drawer-head">
          <img src="/images/mascot-notebook.png" alt="" />
          <div>
            <h2>My words</h2>
            <small>{myWords.length} saved</small>
          </div>
          <button className="sr-pop-x" onClick={() => setDrawer(false)} aria-label="Close"><Icon name="close" /></button>
        </div>
        {myWords.length === 0 ? (
          <p className="sr-drawer-empty" dir="rtl">قائمتك فارغة. اضغط على أي كلمة في الترجمة ثم «Add to my words».</p>
        ) : (
          <div className="sr-drawer-list">
            {myWords.map((w) => (
              <div className="sr-saved" key={w.id}>
                <div className="sr-saved-top">
                  <b className={w.hard ? popClass(w.kind) : ''}>{w.en}</b>
                  <span dir="rtl">{w.ar}</span>
                </div>
                <p>{w.sentence}</p>
                <div className="sr-saved-actions">
                  {episodes.some((e) => e.id === w.videoId) && (
                    <button className="sr-pill" onClick={() => jumpTo(w)}><img src="/images/prop-play.png" alt="" /> Play the moment</button>
                  )}
                  <button className="sr-pill" onClick={() => hear(w.en)}><Icon name="speaker" /></button>
                  <button className="sr-pill ghost" onClick={() => removeWord(w.id)}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </main>
  )
}
