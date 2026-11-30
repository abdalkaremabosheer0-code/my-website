import { useEffect, useRef, useState } from 'react'
import { CURATED } from '../data/videos.js'
import { categoryOf } from '../data/categories.js'
import { englishSegments, arabicSegments } from '../lib/highlight.js'
import './VideoShadowing.css'

const WORDS_KEY = 'sayit-my-words'
const KNOWN_KEY = 'sayit-known-hard-words'
const STATS_KEY = 'sayit-speaking-stats'
const LAST_KEY = 'sayit-last-video'
const SPEEDS = [0.5, 0.75, 1]
const LEAD = 0.12 // نبدأ قبل الجملة بقليل حتى لا تُقصّ أول كلمة
const TAIL = 0.12 // وننتهي بعدها بقليل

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

function addSpoken(sec) {
  const v = loadJson(STATS_KEY, {})
  saveJson(STATS_KEY, { sec: (Number(v.sec) || 0) + sec, tries: v.tries || {} })
}

let ytPromise = null
function loadYT() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT)
  if (ytPromise) return ytPromise
  ytPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      if (prev) prev()
      resolve(window.YT)
    }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    document.head.appendChild(s)
  })
  return ytPromise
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
    case 'embed-blocked':
      return 'صاحب هذا الفيديو لا يسمح بتشغيله خارج يوتيوب. اضغط «Watch on YouTube» أو اختر فيديو آخر.'
    case 'video-missing':
      return 'الفيديو غير موجود أو خاص. اختر فيديو آخر.'
    case 'player-error':
      return 'تعذر تشغيل الفيديو. تأكد من الإنترنت وجرّب مرة ثانية.'
    case 'player-slow':
      return 'الفيديو تأخر بالتحميل. تأكد من الإنترنت، أو من أن إضافة حجب الإعلانات لا تحجب يوتيوب.'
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
    default:
      return null
  }
}

export default function VideoShadowing() {
  const videos = CURATED
  const [currentId, setCurrentId] = useState(() => {
    const last = loadJson(LAST_KEY, '')
    return videos.find((v) => v.id === last) ? last : videos[0] ? videos[0].id : ''
  })
  const [cat, setCat] = useState('all')
  const [q, setQ] = useState('')
  const [diff, setDiff] = useState('all')
  const [len, setLen] = useState('all')
  const [limit, setLimit] = useState(12)
  const current = videos.find((v) => v.id === currentId) || videos[0] || null
  const lines = current ? current.lines : []

  const [ready, setReady] = useState(false)
  const [active, setActive] = useState(-1)
  const [mode, setMode] = useState('watch') // watch | repeat
  const [loopIdx, setLoopIdx] = useState(null)
  const [speed, setSpeed] = useState(1)
  const [showEn, setShowEn] = useState(true)
  const [showAr, setShowAr] = useState(true)
  const [peekEn, setPeekEn] = useState(false)
  const [peekAr, setPeekAr] = useState(false)
  const [recPhase, setRecPhase] = useState('idle') // idle | recording | done
  const [mine, setMine] = useState(null)
  const [notice, setNotice] = useState('')
  const [pop, setPop] = useState(null)
  const [about, setAbout] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [myWords, setMyWords] = useState(() => loadJson(WORDS_KEY, []))
  const [known, setKnown] = useState(() => new Set(loadJson(KNOWN_KEY, [])))

  const wrapRef = useRef(null)
  const subRef = useRef(null)
  const playerRef = useRef(null)
  const readyRef = useRef(false)
  const liveRef = useRef({})
  const segRef = useRef(null)
  const activeRef = useRef(-1)
  const jumpRef = useRef(null)
  const mrRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const startRef = useRef(0)
  const recTimerRef = useRef(0)
  const mineRef = useRef('')
  const audioRef = useRef(null)
  const discardRef = useRef(false)
  const actionsRef = useRef({})

  const ytId = current ? current.ytId : ''
  const line = active >= 0 ? lines[active] : null
  const hiddenEn = !showEn && !peekEn
  const hiddenAr = !showAr && !peekAr
  const cats = Array.from(new Set(videos.map((v) => v.category)))
  const plain = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const needle = plain(q)
  const shown = videos.filter((v) => {
    if (cat !== 'all' && v.category !== cat) return false
    if (diff !== 'all' && v.stats.difficulty !== diff) return false
    if (len !== 'all' && v.stats.length !== len) return false
    if (!needle) return true
    return plain(`${v.title} ${v.titleAr || ''} ${(v.tags || []).join(' ')} ${categoryOf(v.category).label} ${v.credit || ''}`).includes(needle)
  })

  liveRef.current = { lines, loopIdx, ytId, speed }

  useEffect(() => saveJson(WORDS_KEY, myWords), [myWords])
  useEffect(() => saveJson(KNOWN_KEY, Array.from(known)), [known])
  useEffect(() => saveJson(LAST_KEY, currentId), [currentId])

  // إنشاء المشغّل أو تبديل الفيديو
  useEffect(() => {
    if (!ytId) return undefined
    let cancelled = false
    loadYT().then((YT) => {
      if (cancelled) return
      if (playerRef.current) {
        if (readyRef.current) playerRef.current.cueVideoById(ytId)
        return
      }
      const holder = document.createElement('div')
      wrapRef.current.innerHTML = ''
      wrapRef.current.appendChild(holder)
      playerRef.current = new YT.Player(holder, {
        videoId: ytId,
        width: '100%',
        height: '100%',
        playerVars: {
          playsinline: 1, rel: 0, modestbranding: 1, cc_load_policy: 0, iv_load_policy: 3,
          enablejsapi: 1, origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            readyRef.current = true
            setReady(true)
            const want = liveRef.current.ytId
            if (want && want !== ytId) e.target.cueVideoById(want)
            e.target.setPlaybackRate(liveRef.current.speed || 1)
          },
          onError: (e) => {
            const c = e.data
            if (c === 101 || c === 150) setNotice('embed-blocked')
            else if (c === 100 || c === 2) setNotice('video-missing')
            else setNotice('player-error')
          },
        },
      })
    })
    return () => {
      cancelled = true
    }
  }, [ytId])

  // إن لم يجهز المشغّل خلال 9 ثوانٍ نخبر المستخدم
  useEffect(() => {
    if (ready || !ytId) return undefined
    const t = setTimeout(() => {
      if (!readyRef.current) setNotice('player-slow')
    }, 9000)
    return () => clearTimeout(t)
  }, [ready, ytId])

  // إعادة ضبط عند تغيير الفيديو
  useEffect(() => {
    segRef.current = null
    activeRef.current = -1
    setActive(-1)
    setLoopIdx(null)
    setRecPhase('idle')
    setPop(null)
    if (mineRef.current) URL.revokeObjectURL(mineRef.current)
    mineRef.current = ''
    setMine(null)
  }, [ytId])

  // سرعة التشغيل
  useEffect(() => {
    const p = playerRef.current
    if (readyRef.current && p && p.setPlaybackRate) p.setPlaybackRate(speed)
  }, [speed, ready])

  // الانتقال إلى كلمة محفوظة (قد يتطلب تبديل الفيديو أولاً)
  useEffect(() => {
    if (!ready || !jumpRef.current) return undefined
    const t = setTimeout(() => {
      const w = jumpRef.current
      jumpRef.current = null
      if (!w) return
      const i = liveRef.current.lines.findIndex((l) => Math.abs(l.start - w.start) < 0.05)
      if (i >= 0) liveRef.current.playLine(i, null)
    }, 700)
    return () => clearTimeout(t)
  }, [ready, ytId])

  // المؤقت: تحديد الجملة الحالية، التوقف في نهايتها، التكرار
  useEffect(() => {
    const id = setInterval(() => {
      const p = playerRef.current
      const L = liveRef.current
      if (!readyRef.current || !p || !p.getCurrentTime || !L.lines.length) return
      const t = p.getCurrentTime()
      const playingNow = p.getPlayerState && p.getPlayerState() === 1

      let idx = -1
      for (let i = 0; i < L.lines.length; i++) {
        if (t >= L.lines[i].start - 0.15 && t < L.lines[i].end + TAIL) {
          idx = i
          break
        }
      }
      if (idx === -1) {
        for (let i = L.lines.length - 1; i >= 0; i--) {
          if (L.lines[i].start <= t) {
            idx = i
            break
          }
        }
      }
      if (idx !== activeRef.current) {
        activeRef.current = idx
        setActive(idx)
        setPeekEn(false)
        setPeekAr(false)
      }

      const seg = segRef.current
      if (seg && playingNow && t >= seg.end + TAIL) {
        p.pauseVideo()
        segRef.current = null
        if (seg.then === 'record') L.startRecord(seg.idx)
        else if (seg.then === 'mine') L.playMine()
        return
      }
      if (!seg && L.loopIdx != null && playingNow) {
        const ln = L.lines[L.loopIdx]
        if (ln && t >= ln.end + TAIL) p.seekTo(Math.max(0, ln.start - LEAD), true)
      }
    }, 100)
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

  // تنظيف عند مغادرة الصفحة
  useEffect(() => {
    return () => {
      discardRef.current = true
      clearTimeout(recTimerRef.current)
      if (mrRef.current && mrRef.current.state !== 'inactive') mrRef.current.stop()
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop())
      if (audioRef.current) audioRef.current.pause()
      if (mineRef.current) URL.revokeObjectURL(mineRef.current)
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
      if (playerRef.current && playerRef.current.destroy) {
        try {
          playerRef.current.destroy()
        } catch {
          /* ignore */
        }
      }
      playerRef.current = null
      readyRef.current = false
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
      setRecPhase('done')
    }
    mrRef.current = mr
    startRef.current = Date.now()
    mr.start()
    setRecPhase('recording')
    const ln = liveRef.current.lines[idx]
    const limit = ln ? Math.min(15000, Math.max(3000, ((ln.end - ln.start) * 1.8 + 1) * 1000)) : 8000
    recTimerRef.current = setTimeout(stopRecord, limit)
  }

  const playMine = () => {
    if (!mineRef.current) return
    const p = playerRef.current
    if (p && p.pauseVideo) p.pauseVideo()
    stopAudio()
    const a = new Audio(mineRef.current)
    audioRef.current = a
    a.play()
  }

  // تشغيل جملة. then = 'record' | 'mine' | null (ماذا نفعل عند نهايتها)
  const playLine = (i, then = null) => {
    const p = playerRef.current
    const ln = liveRef.current.lines[i]
    if (!p || !readyRef.current || !ln) return
    stopAudio()
    stopRecord()
    setRecPhase('idle')
    setPop(null)
    segRef.current = { idx: i, end: ln.end, then }
    activeRef.current = i
    setActive(i)
    p.seekTo(Math.max(0, ln.start - LEAD), true)
    p.playVideo()
  }

  const goTo = (i) => {
    const L = liveRef.current.lines
    if (i < 0 || i >= L.length) return
    if (mode === 'repeat') {
      playLine(i, 'record')
      return
    }
    const p = playerRef.current
    if (!p || !readyRef.current) return
    segRef.current = null
    stopAudio()
    stopRecord()
    setRecPhase('idle')
    setPop(null)
    activeRef.current = i
    setActive(i)
    p.seekTo(Math.max(0, L[i].start - LEAD), true)
    p.playVideo()
  }

  const replay = () => {
    const i = active >= 0 ? active : 0
    if (!lines[i]) return
    playLine(i, mode === 'repeat' ? 'record' : null)
  }

  const togglePlay = () => {
    const p = playerRef.current
    if (!p || !readyRef.current) return
    if (p.getPlayerState() === 1) p.pauseVideo()
    else p.playVideo()
  }

  const toggleLoop = () => {
    if (loopIdx != null) setLoopIdx(null)
    else if (active >= 0) setLoopIdx(active)
  }

  const cycleSpeed = () => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])

  liveRef.current.startRecord = startRecord
  liveRef.current.playMine = playMine
  liveRef.current.playLine = playLine
  actionsRef.current = {
    togglePlay,
    next: () => goTo(activeRef.current + 1),
    prev: () => goTo(activeRef.current - 1),
    replay,
    loop: toggleLoop,
    close: () => {
      setPop(null)
      setDrawer(false)
    },
  }

  // ---------- الكلمات ----------
  const openWord = (e, seg) => {
    if (hiddenEn) {
      setPeekEn(true)
      return
    }
    const p = playerRef.current
    if (p && p.pauseVideo && readyRef.current) p.pauseVideo()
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
  const savedId = pop && pop.entry && current && line ? `${current.id}:${active}:${popKey}` : ''
  const isSaved = savedId && myWords.some((w) => w.id === savedId)

  const addWord = () => {
    if (!pop || !pop.entry || !current || !line || isSaved) return
    setMyWords((list) => [
      {
        id: savedId, en: pop.entry.en, ar: pop.entry.ar, kind: pop.entry.kind, hard: pop.entry.hard,
        sentence: line.en, sentenceAr: line.ar, videoId: current.id, videoTitle: current.title,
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
      jumpRef.current = w
      setCurrentId(w.videoId)
    } else {
      const i = lines.findIndex((l) => Math.abs(l.start - w.start) < 0.05)
      if (i >= 0) playLine(i, null)
    }
  }

  const selectVideo = (id) => {
    setCurrentId(id)
    setNotice('')
  }

  const hasMine = mine && mine.idx === active
  const enSegs = line ? englishSegments(line, known) : []
  const arSegs = line ? arabicSegments(line, known) : []

  const popClass = (kind) => (kind === 'slang' ? 'hl-slang' : 'hl-word')

  return (
    <main className="page grid-bg vs-page">
      {notice && (
        <button className="vs-notice" dir="rtl" onClick={() => setNotice('')}>
          {noticeText(notice)} <span aria-hidden="true">×</span>
        </button>
      )}

      {videos.length === 0 && (
        <section className="vs-empty">
          <div className="vs-board">
            <img src="/images/mascot-board.png" alt="" />
            <span>No videos yet</span>
          </div>
          <p dir="rtl">لا توجد فيديوهات بعد. أضف ملف فيديو في المجلد src/data/videos.</p>
        </section>
      )}

      {current && (
        <div className="vs-main">
          <div className="vs-left">
            <div className="vs-player-card">
              <div className="vs-player" ref={wrapRef} />
              {!ready && (
                <div className="vs-loading">
                  <img src="/images/prop-filmstrip.png" alt="" />
                  <span>Loading player…</span>
                </div>
              )}
            </div>

            {/* مستطيل الإنجليزي */}
            <section className="vs-box en" ref={subRef}>
              <button className="vs-replay" onClick={replay} aria-label="Replay sentence" title="Replay (R)"><Icon name="replay" /></button>
              <button className="vs-arrow" onClick={() => goTo(active - 1)} disabled={active <= 0} aria-label="Previous sentence" title="Previous (←)"><Icon name="prev" /></button>

              <div className={`vs-en ${hiddenEn ? 'blur' : ''}`} onClick={() => hiddenEn && setPeekEn(true)}>
                {line ? (
                  enSegs.map((s, i) =>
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
                  )
                ) : (
                  <span className="vs-idle">Press play, or tap the video.</span>
                )}
              </div>

              <button className="vs-arrow" onClick={() => goTo(active + 1)} disabled={active >= lines.length - 1} aria-label="Next sentence" title="Next (→)"><Icon name="next" /></button>

              {pop && (
                <div className="vs-pop" style={{ left: pop.left, top: pop.top }} role="dialog">
                  {pop.hard && <img className="vs-pop-idea" src="/images/mascot-idea.png" alt="" />}
                  <button className="vs-pop-x" onClick={() => setPop(null)} aria-label="Close"><Icon name="close" /></button>
                  <div className={`vs-pop-word ${pop.hard ? popClass(pop.kind) : ''}`}>{pop.text}</div>
                  {pop.entry ? (
                    <div className="vs-pop-ar" dir="rtl">{pop.entry.ar}</div>
                  ) : (
                    <div className="vs-pop-none" dir="rtl">
                      لا يوجد معنى محفوظ لهذه الكلمة.{' '}
                      <a href={`https://translate.google.com/?sl=en&tl=ar&text=${encodeURIComponent(pop.text)}&op=translate`} target="_blank" rel="noreferrer">ابحث عنها</a>
                    </div>
                  )}
                  <div className="vs-pop-actions">
                    <button className="vs-pill" onClick={() => hear(pop.entry ? pop.entry.en : pop.text)}><Icon name="speaker" /> Hear</button>
                    {pop.entry && (
                      <button className={`vs-pill ${isSaved ? 'done' : 'pink'}`} onClick={addWord} disabled={isSaved}>
                        {isSaved ? '✓ In my words' : '+ Add to my words'}
                      </button>
                    )}
                    {pop.entry && pop.entry.hard && (
                      <button className="vs-pill ghost" onClick={toggleKnown}>{isKnown ? 'Highlight again' : 'I know this'}</button>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* مستطيل العربي */}
            <section className="vs-box ar">
              <div className={`vs-ar ${hiddenAr ? 'blur' : ''}`} dir="rtl" onClick={() => hiddenAr && setPeekAr(true)}>
                {line ? (
                  <>
                    {arSegs.map((s, i) => (s.kind ? <mark key={i} className={popClass(s.kind)}>{s.text}</mark> : <span key={i}>{s.text}</span>))}
                    {line.note && !hiddenAr && <div className="vs-note">{line.note}</div>}
                  </>
                ) : (
                  <span className="vs-idle">الترجمة العربية تظهر هنا</span>
                )}
              </div>
            </section>

            {/* سطر الحالة: المصدر، أو التسجيل والمقارنة (لا يغيّر ارتفاع الصفحة) */}
            <div className="vs-status">
              {recPhase === 'recording' ? (
                <div className="vs-rec">
                  <span className="vs-dot" /> Your turn. Say it now.
                  <button className="vs-pill pink" onClick={stopRecord}>Done</button>
                </div>
              ) : recPhase === 'done' && hasMine ? (
                <div className="vs-compare">
                  <button className="vs-pill" onClick={() => playLine(active, null)}>Model</button>
                  <button className="vs-pill" onClick={playMine}>Mine</button>
                  <button className="vs-pill" onClick={() => playLine(active, 'mine')}>Model, then mine</button>
                  <button className="vs-pill" onClick={() => playLine(active, 'record')}>Again</button>
                </div>
              ) : (
                <p className="vs-credit">
                  {current.credit}
                  {' · '}
                  <a href={`https://www.youtube.com/watch?v=${current.ytId}`} target="_blank" rel="noreferrer">Watch on YouTube ↗</a>
                </p>
              )}
            </div>
          </div>

          <aside className="vs-rail">
            <button className={`vs-tool ${showEn ? 'on' : ''}`} onClick={() => setShowEn((v) => !v)} title="English subtitles">
              <Icon name={showEn ? 'eye' : 'eye-off'} /><span>EN</span>
            </button>
            <button className={`vs-tool ${showAr ? 'on' : ''}`} onClick={() => setShowAr((v) => !v)} title="Arabic subtitles">
              <Icon name={showAr ? 'eye' : 'eye-off'} /><span>AR</span>
            </button>
            <button className="vs-tool on" onClick={cycleSpeed} title="Speed">
              <b>{speed}x</b><span>Speed</span>
            </button>
            <button className={`vs-tool ${mode === 'repeat' ? 'on' : ''}`} onClick={() => setMode((m) => (m === 'repeat' ? 'watch' : 'repeat'))} title="Repeat after: pauses after each sentence and records you">
              <Icon name="mic" /><span>Repeat</span>
            </button>
            <button className={`vs-tool ${loopIdx != null ? 'on' : ''}`} onClick={toggleLoop} disabled={active < 0 && loopIdx == null} title="Loop this sentence (L)">
              <Icon name="loop" /><span>Loop</span>
            </button>
            <button className="vs-tool words" onClick={() => setDrawer(true)} title="My words">
              <img src="/images/prop-notebook.png" alt="" />
              <span>Words</span>
              {myWords.length > 0 && <i>{myWords.length}</i>}
            </button>
          </aside>
        </div>
      )}

      {/* تحت المشهد: المكتبة والتفاصيل */}
      <div className="vs-below">
        {videos.length > 0 && (
          <section className="vs-library">
            <img className="vs-mascot peek" src="/images/mascot-peeking.png" alt="" />
            <div className="vs-lib-head">
              <img src="/images/prop-clapper.png" alt="" />
              <h2>Library</h2>
            </div>
            <div className="vs-filters">
              <input
                className="vs-search"
                type="search"
                placeholder="Search by title, topic, tag or channel"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setLimit(12)
                }}
              />
              <div className="vs-cats">
                <button className={`vs-cat ${cat === 'all' ? 'on' : ''}`} onClick={() => { setCat('all'); setLimit(12) }}>All</button>
                {cats.map((c) => (
                  <button key={c} className={`vs-cat ${cat === c ? 'on' : ''}`} onClick={() => { setCat(c); setLimit(12) }}>
                    <img src={`/images/${categoryOf(c).icon}`} alt="" />
                    {categoryOf(c).label}
                  </button>
                ))}
              </div>
              <div className="vs-chiprow">
                <span className="vs-fl">Level</span>
                {['all', 'easy', 'medium', 'hard'].map((d) => (
                  <button key={d} className={`vs-chip ${diff === d ? 'on' : ''}`} onClick={() => { setDiff(d); setLimit(12) }}>{d === 'all' ? 'Any' : d}</button>
                ))}
                <span className="vs-fl">Length</span>
                {['all', 'short', 'medium', 'long'].map((d) => (
                  <button key={d} className={`vs-chip ${len === d ? 'on' : ''}`} onClick={() => { setLen(d); setLimit(12) }}>{d === 'all' ? 'Any' : d}</button>
                ))}
              </div>
            </div>
            <p className="vs-count">{shown.length} of {videos.length} videos</p>
            <div className="vs-cards">
              {shown.slice(0, limit).map((v) => (
                <button key={v.id} className={`vs-card ${current && v.id === current.id ? 'on' : ''}`} onClick={() => selectVideo(v.id)}>
                  <span className="vs-thumb">
                    <img src={`https://i.ytimg.com/vi/${v.ytId}/mqdefault.jpg`} alt="" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                    <img className="vs-badge" src={`/images/${categoryOf(v.category).icon}`} alt="" />
                    <em className="vs-dur">{Math.floor(v.stats.durationSec / 60)}:{String(v.stats.durationSec % 60).padStart(2, '0')}</em>
                  </span>
                  <span className="vs-card-title">{v.title}</span>
                  <small>{v.stats.sentences} sentences · {v.stats.difficulty}</small>
                </button>
              ))}
            </div>
            {shown.length === 0 && <p className="vs-none" dir="rtl">لا توجد فيديوهات تطابق هذا الفلتر.</p>}
            {shown.length > limit && (
              <button className="vs-more" onClick={() => setLimit((n) => n + 12)}>Show more ({shown.length - limit} left)</button>
            )}
          </section>
        )}

        {current && (
          <section className="vs-aboutbox">
            <img className="vs-mascot lean" src="/images/mascot-leaning.png" alt="" />
            <h2 dir="rtl">{current.titleAr}</h2>
            <p dir="rtl">{current.summaryAr}</p>
            {current.learnAr && (
              <ul dir="rtl">
                {current.learnAr.map((x) => <li key={x}>{x}</li>)}
              </ul>
            )}
            {current.keyPhrases && (
              <>
                <h3>Key phrases (tap to hear)</h3>
                <div className="vs-phrases">
                  {current.keyPhrases.map((k) => (
                    <button key={k.en} className="vs-phrase" onClick={() => hear(k.en)}>
                      <b>{k.en}</b>
                      <span dir="rtl">{k.ar}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {current.connected && (
              <>
                <h3>Connected speech</h3>
                <div className="vs-phrases">
                  {current.connected.map((k) => (
                    <div key={k.en} className="vs-phrase static">
                      <b>{k.en}</b>
                      <span dir="rtl">{k.ar}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
            <h3>Shortcuts</h3>
            <p className="vs-keys" dir="rtl">مسافة: تشغيل/إيقاف · ← →: الجملة السابقة والتالية · R: إعادة الجملة · L: تكرارها · Esc: إغلاق · اضغط على أي كلمة لمعناها</p>
          </section>
        )}
      </div>

      {drawer && <div className="vs-scrim" onClick={() => setDrawer(false)} />}
      <aside className={`vs-drawer ${drawer ? 'open' : ''}`} aria-hidden={!drawer}>
        <div className="vs-drawer-head">
          <img src="/images/mascot-notebook.png" alt="" />
          <div>
            <h2>My words</h2>
            <small>{myWords.length} saved</small>
          </div>
          <button className="vs-pop-x" onClick={() => setDrawer(false)} aria-label="Close"><Icon name="close" /></button>
        </div>
        {myWords.length === 0 ? (
          <p className="vs-drawer-empty" dir="rtl">قائمتك فارغة. اضغط على أي كلمة في الترجمة ثم «Add to my words».</p>
        ) : (
          <div className="vs-drawer-list">
            {myWords.map((w) => (
              <div className="vs-saved" key={w.id}>
                <div className="vs-saved-top">
                  <b className={w.hard ? popClass(w.kind) : ''}>{w.en}</b>
                  <span dir="rtl">{w.ar}</span>
                </div>
                <p>{w.sentence}</p>
                <div className="vs-saved-actions">
                  <button className="vs-pill" onClick={() => jumpTo(w)}><img src="/images/prop-play.png" alt="" /> Play the moment</button>
                  <button className="vs-pill" onClick={() => hear(w.en)}><Icon name="speaker" /></button>
                  <button className="vs-pill ghost" onClick={() => removeWord(w.id)}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </main>
  )
}
