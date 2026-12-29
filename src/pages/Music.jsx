import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MUSIC_TRACKS, getCachedMusic, loadMusicById } from '../data/music.js'
import { VIDEOS_INDEX } from 'virtual:sayit-videos-index'
import { englishSegments, arabicSegments } from '../lib/highlight.js'
import './Music.css'

const WORDS_KEY = 'sayit-my-words'
const KNOWN_KEY = 'sayit-known-hard-words'
const LAST_KEY = 'sayit-last-song'
const PROG_KEY = 'sayit-music-progress'
const FAVS_KEY = 'sayit-music-favs'
const DIFF_RANK = { easy: 0, medium: 1, hard: 2 }
const SPEEDS = [0.5, 0.75, 1]
const LEAD = 0.08
const TAIL = 0.08
const EQ_BARS = [0.4, 0.85, 0.6, 1, 0.5, 0.9, 0.7, 0.45, 0.95, 0.65, 0.8, 0.5, 0.9, 0.6, 0.75, 0.4]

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

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function lineStartTarget(list, i) {
  const ln = list[i]
  const prevEnd = i > 0 ? list[i - 1].end : 0
  const safe = Math.max(0, Math.max(prevEnd + 0.02, ln.start + 0.02))
  return Math.min(safe, ln.end)
}

function songStatus(song, progressMap) {
  const p = progressMap[song.id]
  const total = song.stats.sentences || 0
  if (!p || !total) return { state: 'new', pct: 0, label: '' }
  const rawPracticed = Array.isArray(p.practiced) ? p.practiced.filter((i) => i >= 0 && i < total).length : 0
  const rawMax = typeof p.maxIdx === 'number' ? p.maxIdx + 1 : 0
  const seen = Math.min(total, Math.max(0, rawMax, rawPracticed))
  if (seen <= 0) return { state: 'new', pct: 0, label: '' }
  const pct = Math.min(100, Math.round((seen / total) * 100))
  if (seen >= total || pct >= 90) return { state: 'done', pct: 100, label: `Done · ${seen}/${total}` }
  return { state: 'progress', pct, label: `${seen}/${total}` }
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

function readVoiceRate(fallback = 0.85) {
  try {
    const r = Number(localStorage.getItem('sayit-voice-rate'))
    if (r >= 0.5 && r <= 1.5) return r
  } catch { /* ignore */ }
  return fallback
}

function hear(text) {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = readVoiceRate(0.85)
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
      return 'صاحب هذه الأغنية لا يسمح بتشغيلها خارج يوتيوب. اختر أغنية أخرى أو جرّب رابطاً آخر في الاستوديو.'
    case 'video-missing':
      return 'الأغنية غير متوفرة أو خاصة.'
    case 'player-error':
      return 'تعذر تشغيل الصوت. تأكد من الإنترنت وجرّب مرة ثانية.'
    case 'player-slow':
      return 'تأخر تحميل المشغّل. اضغط هنا لإعادة المحاولة أو تأكد من الإنترنت.'
    case 'auto-pause-on':
      return 'التوقف التلقائي مفعّل — سيتوقف الصوت بعد كل سطر لتعيده بصوتك.'
    case 'link-copied':
      return 'تم نسخ رابط هذه الأغنية للمشاركة ✓'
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
    case 'play':
      return <svg {...c} width="24" height="24"><path d="M7 5v14l12-7z" fill="currentColor" stroke="none" /></svg>
    case 'pause':
      return <svg {...c} width="24" height="24"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" /></svg>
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
    case 'shuffle':
      return <svg {...c} width="18" height="18"><path d="M16 3h5v5" /><path d="M4 20 21 3" /><path d="M21 16v5h-5" /><path d="M15 15l6 6" /><path d="M4 4l5 5" /></svg>
    case 'search':
      return <svg {...c} width="18" height="18"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
    case 'pause-line':
      return <svg {...c}><rect x="5" y="4" width="4" height="16" rx="1" /><rect x="15" y="4" width="4" height="16" rx="1" /></svg>
    case 'list':
      return <svg {...c}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>
    case 'heart':
      return <svg {...c}><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.3l7.8-7.8 1-1.1a5.5 5.5 0 0 0 0-7.8z" /></svg>
    case 'heart-fill':
      return <svg {...c}><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.3l7.8-7.8 1-1.1a5.5 5.5 0 0 0 0-7.8z" fill="currentColor" /></svg>
    case 'share':
      return <svg {...c}><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" /></svg>
    default:
      return null
  }
}

const MusicCardsGrid = memo(function MusicCardsGrid({ items, currentId, progress, favs, onSelect, onToggleFav }) {
  return (
    <div className="mu-cards">
      {items.map((s) => {
        const st = songStatus(s, progress)
        const isActiveCard = s.id === currentId
        return (
          <button key={s.id} className={`mu-card ${isActiveCard ? 'on' : ''}`} onClick={() => onSelect(s.id)}>
            <span className="mu-cover">
              <img src={`https://i.ytimg.com/vi/${s.ytId}/mqdefault.jpg`} alt="" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.display = 'none' }} />
              <span className="mu-cover-scrim" />
              {isActiveCard && <span className="mu-now">Playing</span>}
              {st.label && <span className={`mu-card-state ${st.state}`}>{st.label}</span>}
              <span
                role="button"
                tabIndex={0}
                className={`mu-fav-badge ${favs.has(s.id) ? 'on' : ''}`}
                aria-label="Toggle favorite"
                onClick={(e) => { e.stopPropagation(); onToggleFav(s.id) }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onToggleFav(s.id) } }}
              >
                {favs.has(s.id) ? '♥' : '♡'}
              </span>
              <em className="mu-dur">{fmtClock(s.stats.durationSec)}</em>
              {st.pct > 0 && <span className="mu-prog"><i style={{ width: `${st.pct}%` }} /></span>}
            </span>
            <span className="mu-card-body">
              <span className="mu-card-title">{s.title}</span>
              <span className="mu-card-artist">{s.artist}</span>
              <span className="mu-card-meta">{s.genre || 'Music'} · {s.stats.sentences} lines</span>
            </span>
          </button>
        )
      })}
    </div>
  )
})

export default function Music() {
  const navigate = useNavigate()
  const songs = MUSIC_TRACKS
  const [currentId, setCurrentId] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('t')
    if (fromUrl && songs.find((s) => s.id === fromUrl)) return fromUrl
    const last = loadJson(LAST_KEY, '')
    return songs.find((s) => s.id === last) ? last : songs[0] ? songs[0].id : ''
  })
  const [genre, setGenre] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('default')
  const [q, setQ] = useState('')
  const currentMeta = songs.find((s) => s.id === currentId) || songs[0] || null
  const [, setLessonTick] = useState(0)
  const fullLesson = currentMeta ? getCachedMusic(currentMeta.id) : null
  useEffect(() => {
    if (!currentMeta || getCachedMusic(currentMeta.id)) return undefined
    let cancelled = false
    loadMusicById(currentMeta.id)
      .catch(() => null)
      .then(() => { if (!cancelled) setLessonTick((n) => n + 1) })
    return () => { cancelled = true }
  }, [currentMeta])
  const current = useMemo(
    () => (currentMeta ? fullLesson || { ...currentMeta, lines: [] } : null),
    [currentMeta, fullLesson],
  )
  const lines = current ? current.lines : []
  const currentKey = current ? current.id : ''

  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [curTime, setCurTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [active, setActive] = useState(-1)
  const [cursor, setCursor] = useState(-1)
  const [started, setStarted] = useState(false)
  const [loopIdx, setLoopIdx] = useState(null)
  const [speed, setSpeed] = useState(1)
  const [showEn, setShowEn] = useState(true)
  const [showAr, setShowAr] = useState(true)
  const [peekEn, setPeekEn] = useState(false)
  const [peekAr, setPeekAr] = useState(false)
  const [notice, setNotice] = useState('')
  const [pop, setPop] = useState(null)
  const [drawer, setDrawer] = useState(false)
  const [linesDrawer, setLinesDrawer] = useState(false)
  const [retryKey, setRetryKey] = useState(0)
  const [myWords, setMyWords] = useState(() => loadJson(WORDS_KEY, []))
  const [known, setKnown] = useState(() => new Set(loadJson(KNOWN_KEY, [])))
  const [progress, setProgress] = useState(() => loadJson(PROG_KEY, {}))
  const [favs, setFavs] = useState(() => new Set(loadJson(FAVS_KEY, [])))

  const wrapRef = useRef(null)
  const subRef = useRef(null)
  const playerRef = useRef(null)
  const readyRef = useRef(false)
  const liveRef = useRef({})
  const segRef = useRef(null)
  const seekLockRef = useRef(null)
  const seekTimerRef = useRef(null)
  const ytClockRef = useRef({ raw: -1, at: 0 })
  const lastUiTimeRef = useRef(-1)
  const activeRef = useRef(-1)
  const cursorRef = useRef(-1)
  const activeSongRef = useRef(current ? current.id : '')
  const jumpRef = useRef((() => {
    const at = Number(new URLSearchParams(window.location.search).get('at'))
    return Number.isFinite(at) && at >= 0 ? { start: at } : null
  })())
  const actionsRef = useRef({})

  const ytId = current ? current.ytId : ''
  const holdIdx = pop ? cursor : -1
  const displayIdx = active >= 0 ? active : holdIdx
  const line = displayIdx >= 0 ? lines[displayIdx] : null
  const isSilent = started && displayIdx === -1

  const genres = useMemo(() => Array.from(new Set(songs.map((s) => s.genre).filter(Boolean))), [songs])
  const plain = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const needle = plain(q)
  const filtered = useMemo(() => songs.filter((s) => {
    if (genre !== 'all' && s.genre !== genre) return false
    if (statusFilter === 'fav' && !favs.has(s.id)) return false
    if (statusFilter !== 'all' && statusFilter !== 'fav' && songStatus(s, progress).state !== statusFilter) return false
    if (!needle) return true
    return plain(`${s.title} ${s.titleAr || ''} ${s.artist || ''} ${s.genre || ''} ${(s.tags || []).join(' ')}`).includes(needle)
  }), [songs, genre, statusFilter, favs, progress, needle])
  const shown = useMemo(() => [...filtered].sort((a, b) => {
    if (sortBy === 'newest') return (b.order || 0) - (a.order || 0)
    if (sortBy === 'shortest') return a.stats.durationSec - b.stats.durationSec
    if (sortBy === 'easiest') return (DIFF_RANK[a.stats.difficulty] ?? 1) - (DIFF_RANK[b.stats.difficulty] ?? 1) || a.stats.wpm - b.stats.wpm
    if (sortBy === 'hardest') return (DIFF_RANK[b.stats.difficulty] ?? 1) - (DIFF_RANK[a.stats.difficulty] ?? 1) || b.stats.wpm - a.stats.wpm
    return 0
  }), [filtered, sortBy])
  // عرض تدريجي للبطاقات (36 ثم المزيد أثناء التمرير) بدون أي تغيير في الشكل
  const filterKey = `${genre}|${statusFilter}|${sortBy}|${needle}`
  const [limState, setLimState] = useState({ key: '', n: 36 })
  const limit = limState.key === filterKey ? limState.n : 36
  const visibleCards = useMemo(() => shown.slice(0, limit), [shown, limit])
  const moreRef = useRef(null)
  useEffect(() => {
    const el = moreRef.current
    if (!el || visibleCards.length >= shown.length || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLimState({ key: filterKey, n: limit + 36 })
      },
      { rootMargin: '600px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [visibleCards.length, shown.length, filterKey, limit])
  const hasActiveFilter = genre !== 'all' || statusFilter !== 'all' || sortBy !== 'default' || Boolean(needle)

  liveRef.current = { lines, loopIdx, ytId, speed, songId: current ? current.id : '' }

  useEffect(() => {
    const refresh = () => {
      setMyWords(loadJson(WORDS_KEY, []))
      setKnown(new Set(loadJson(KNOWN_KEY, [])))
      setProgress(loadJson(PROG_KEY, {}))
      setFavs(new Set(loadJson(FAVS_KEY, [])))
    }
    window.addEventListener('sayit:synced', refresh)
    return () => window.removeEventListener('sayit:synced', refresh)
  }, [])

  useEffect(() => saveJson(WORDS_KEY, myWords), [myWords])
  useEffect(() => saveJson(KNOWN_KEY, Array.from(known)), [known])
  useEffect(() => saveJson(LAST_KEY, currentId), [currentId])
  useEffect(() => saveJson(PROG_KEY, progress), [progress])
  useEffect(() => saveJson(FAVS_KEY, Array.from(favs)), [favs])
  useEffect(() => {
    if (!currentId) return
    const url = new URL(window.location.href)
    if (url.searchParams.get('t') !== currentId) {
      url.searchParams.set('t', currentId)
      window.history.replaceState(null, '', url.pathname + url.search)
    }
  }, [currentId])

  useEffect(() => {
    if (!current || active < 0 || active >= current.lines.length) return
    if (activeSongRef.current !== current.id) return
    setProgress((prev) => {
      const cur = prev[current.id] || { lastIdx: -1, maxIdx: -1, practiced: [] }
      const nextMax = Math.min(current.lines.length - 1, Math.max(cur.maxIdx ?? -1, active))
      if (cur.lastIdx === active && cur.maxIdx === nextMax) return prev
      return { ...prev, [current.id]: { ...cur, lastIdx: active, maxIdx: nextMax } }
    })
  }, [active, current])

  // إنشاء مشغّل يوتيوب المصغّر المتوافق مع سياسة يوتيوب
  useEffect(() => {
    if (!ytId) return undefined
    let cancelled = false
    loadYT().then((YT) => {
      if (cancelled) return
      if (playerRef.current && retryKey === 0) {
        if (readyRef.current) playerRef.current.cueVideoById(ytId)
        return
      }
      if (playerRef.current && playerRef.current.destroy) {
        try { playerRef.current.destroy() } catch { /* ignore */ }
        playerRef.current = null
        readyRef.current = false
        setReady(false)
      }
      const holder = document.createElement('div')
      wrapRef.current.innerHTML = ''
      wrapRef.current.appendChild(holder)
      playerRef.current = new YT.Player(holder, {
        videoId: ytId,
        width: '100%',
        height: '100%',
        playerVars: {
          playsinline: 1, rel: 0, modestbranding: 1, cc_load_policy: 0, iv_load_policy: 3, controls: 0,
          enablejsapi: 1, origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            readyRef.current = true
            setReady(true)
            const want = liveRef.current.ytId
            if (want && want !== ytId) e.target.cueVideoById(want)
            e.target.setPlaybackRate(liveRef.current.speed || 1)
            setDuration(e.target.getDuration ? e.target.getDuration() : 0)
          },
          onStateChange: (e) => {
            setPlaying(e.data === 1)
            if (e.target && e.target.getDuration) {
              const d = e.target.getDuration()
              if (d > 0) setDuration(d)
            }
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
  }, [ytId, retryKey])

  useEffect(() => {
    if (ready || !ytId) return undefined
    const t = setTimeout(() => {
      if (!readyRef.current) setNotice('player-slow')
    }, 15000)
    return () => clearTimeout(t)
  }, [ready, ytId, retryKey])

  useEffect(() => {
    segRef.current = null
    if (seekTimerRef.current) { clearTimeout(seekTimerRef.current); seekTimerRef.current = null }
    seekLockRef.current = null
    ytClockRef.current = { raw: -1, at: 0 }
    activeRef.current = -1
    cursorRef.current = -1
    activeSongRef.current = current ? current.id : ''
    setActive(-1)
    setCursor(-1)
    setStarted(false)
    setPlaying(false)
    setCurTime(0)
    setDuration(current ? current.stats.durationSec : 0)
    setLoopIdx(null)
    setPop(null)
  }, [ytId, currentKey])

  useEffect(() => {
    const p = playerRef.current
    if (readyRef.current && p && p.setPlaybackRate) p.setPlaybackRate(speed)
  }, [speed, ready])

  useEffect(() => {
    if (!ready || !jumpRef.current || !lines.length) return undefined
    const t = setTimeout(() => {
      const w = jumpRef.current
      jumpRef.current = null
      if (!w) return
      const L = liveRef.current.lines
      let i = L.findIndex((l) => Math.abs(l.start - w.start) < 0.15)
      if (i < 0) i = L.findIndex((l) => w.start >= l.start && w.start <= l.end)
      if (i >= 0) {
        const p = playerRef.current
        const ln = L[i]
        if (p && p.loadVideoById && liveRef.current.ytId) {
          const target = lineStartTarget(L, i)
          segRef.current = { idx: i, end: ln.end }
          seekLockRef.current = { idx: i, target, start: ln.start, end: ln.end, pending: false, minUntil: Date.now() + 300, until: Date.now() + 2400 }
          ytClockRef.current = { raw: -1, at: 0 }
          activeRef.current = i
          cursorRef.current = i
          activeSongRef.current = liveRef.current.songId
          setActive(i)
          setCursor(i)
          setStarted(true)
          p.loadVideoById({ videoId: liveRef.current.ytId, startSeconds: target })
        } else {
          liveRef.current.playLine(i)
        }
      }
    }, 350)
    return () => clearTimeout(t)
  }, [ready, ytId, lines.length])

  // المؤقت: تزامن الكلمات بدقة (بدون وميض السطر السابق أو تأخر يوتيوب) + شريط التقدم
  useEffect(() => {
    const id = setInterval(() => {
      const p = playerRef.current
      const L = liveRef.current
      if (!readyRef.current || !p || !p.getCurrentTime || !L.lines.length) return
      const rawT = p.getCurrentTime()
      const playingNow = p.getPlayerState && p.getPlayerState() === 1
      const now = performance.now()
      const clk = ytClockRef.current
      let t = rawT
      if (playingNow) {
        if (clk.raw < 0 || Math.abs(rawT - clk.raw) > 0.001) {
          ytClockRef.current = { raw: rawT, at: now }
        } else {
          const dt = Math.min(0.28, Math.max(0, (now - clk.at) / 1000) * (L.speed || 1))
          t = rawT + dt
        }
      } else {
        ytClockRef.current = { raw: rawT, at: now }
      }
      const uiT = seekLockRef.current ? seekLockRef.current.target : t
      if (Math.abs(uiT - lastUiTimeRef.current) >= (playingNow ? 0.12 : 0.02)) {
        lastUiTimeRef.current = uiT
        setCurTime(uiT)
      }
      setPlaying(playingNow)
      if (playingNow || t > 0.05) setStarted(true)

      const lock = seekLockRef.current
      if (lock) {
        const nowMs = Date.now()
        if (lock.pending) return
        const st = p.getPlayerState ? p.getPlayerState() : 1
        const inTarget = rawT >= lock.start - 0.15 && rawT <= lock.end + 0.15
        if ((nowMs >= lock.minUntil && st !== 3 && inTarget) || nowMs > lock.until) {
          seekLockRef.current = null
        } else {
          return
        }
      }

      let idx = -1
      for (let i = 0; i < L.lines.length; i++) {
        if (t >= L.lines[i].start && t <= L.lines[i].end) {
          idx = i
          break
        }
      }
      if (idx === -1) {
        for (let i = 0; i < L.lines.length; i++) {
          if (t >= L.lines[i].start - LEAD && t <= L.lines[i].end + TAIL) {
            idx = i
            break
          }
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
        activeSongRef.current = L.songId
        setActive(idx)
        setPeekEn(false)
        setPeekAr(false)
      }

      const seg = segRef.current
      if (seg && playingNow && t >= seg.end + TAIL) {
        p.pauseVideo()
        segRef.current = null
        return
      }
      if (!seg && L.loopIdx != null && playingNow) {
        const ln = L.lines[L.loopIdx]
        if (ln && t >= ln.end + TAIL) {
          const target = lineStartTarget(L.lines, L.loopIdx)
          seekLockRef.current = { idx: L.loopIdx, target, start: ln.start, end: ln.end, pending: false, minUntil: Date.now() + 300, until: Date.now() + 2400 }
          ytClockRef.current = { raw: -1, at: 0 }
          p.seekTo(target, true)
        }
      }
    }, 50)
    return () => clearInterval(id)
  }, [])

  // اختصارات الكيبورد
  useEffect(() => {
    const skip = (e) => {
      const t = e.target
      const tag = t && t.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)
    }
    const isInteractive = (e) => Boolean(e.target && e.target.closest && e.target.closest('button, a, [role="button"]'))
    const down = (e) => {
      if (skip(e) || e.ctrlKey || e.metaKey || e.altKey) return
      const A = actionsRef.current
      if (e.code === 'Space') {
        if (isInteractive(e)) return
        e.preventDefault()
        A.togglePlay()
      } else if (e.key === 'ArrowRight') A.next()
      else if (e.key === 'ArrowLeft') A.prev()
      else if (e.key === 'r' || e.key === 'R') A.replay()
      else if (e.key === 'l' || e.key === 'L') A.loop()
      else if (e.key === 'Escape') A.close()
    }
    const up = (e) => {
      if (!skip(e) && !isInteractive(e) && e.code === 'Space') e.preventDefault()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  // تنظيف
  useEffect(() => {
    return () => {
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

  const playLine = (i) => {
    if (seekTimerRef.current) { clearTimeout(seekTimerRef.current); seekTimerRef.current = null }
    const p = playerRef.current
    const list = liveRef.current.lines
    const ln = list[i]
    if (!p || !readyRef.current || !ln) return
    const target = lineStartTarget(list, i)
    setPop(null)
    segRef.current = { idx: i, end: ln.end }
    seekLockRef.current = { idx: i, target, start: ln.start, end: ln.end, pending: false, minUntil: Date.now() + 300, until: Date.now() + 2400 }
    ytClockRef.current = { raw: -1, at: 0 }
    activeRef.current = i
    cursorRef.current = i
    activeSongRef.current = liveRef.current.songId
    setActive(i)
    setCursor(i)
    setStarted(true)
    p.seekTo(target, true)
    p.playVideo()
  }

  const goTo = (i) => {
    const L = liveRef.current.lines
    if (i < 0 || i >= L.length) return
    const p = playerRef.current
    if (!p || !readyRef.current) return
    const ln = L[i]
    const target = lineStartTarget(L, i)
    segRef.current = null
    if (seekTimerRef.current) clearTimeout(seekTimerRef.current)
    seekLockRef.current = { idx: i, target, start: ln.start, end: ln.end, pending: true, minUntil: Date.now() + 500, until: Date.now() + 2600 }
    ytClockRef.current = { raw: -1, at: 0 }
    setPop(null)
    activeRef.current = i
    cursorRef.current = i
    activeSongRef.current = liveRef.current.songId
    setActive(i)
    setCursor(i)
    setCurTime(target)
    setStarted(true)
    seekTimerRef.current = setTimeout(() => {
      seekTimerRef.current = null
      const pl = playerRef.current
      if (!pl || !readyRef.current) return
      const nowMs = Date.now()
      seekLockRef.current = { idx: i, target, start: ln.start, end: ln.end, pending: false, minUntil: nowMs + 320, until: nowMs + 2400 }
      ytClockRef.current = { raw: -1, at: 0 }
      pl.seekTo(target, true)
      pl.playVideo()
    }, 180)
  }

  const replay = () => {
    const base = activeRef.current >= 0 ? activeRef.current : cursorRef.current >= 0 ? cursorRef.current : 0
    if (!lines[base]) return
    playLine(base)
  }

  const togglePlay = () => {
    const p = playerRef.current
    if (!p || !readyRef.current) return
    if (p.getPlayerState() === 1) p.pauseVideo()
    else p.playVideo()
  }

  const seekBy = (delta) => {
    const p = playerRef.current
    if (!p || !readyRef.current) return
    segRef.current = null
    if (seekTimerRef.current) { clearTimeout(seekTimerRef.current); seekTimerRef.current = null }
    seekLockRef.current = null
    ytClockRef.current = { raw: -1, at: 0 }
    const next = Math.max(0, Math.min(duration || 9999, (p.getCurrentTime ? p.getCurrentTime() : curTime) + delta))
    p.seekTo(next, true)
    setCurTime(next)
  }

  const onSeekBar = (e) => {
    const p = playerRef.current
    if (!p || !readyRef.current || !duration) return
    segRef.current = null
    if (seekTimerRef.current) { clearTimeout(seekTimerRef.current); seekTimerRef.current = null }
    seekLockRef.current = null
    ytClockRef.current = { raw: -1, at: 0 }
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const next = ratio * duration
    p.seekTo(next, true)
    setCurTime(next)
  }

  const toggleLoop = () => {
    const base = active >= 0 ? active : cursor
    if (loopIdx != null) setLoopIdx(null)
    else if (base >= 0) setLoopIdx(base)
  }

  const cycleSpeed = () => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])

  liveRef.current.playLine = playLine
  actionsRef.current = {
    togglePlay,
    next: () => goTo(cursorRef.current + 1),
    prev: () => goTo(Math.max(0, cursorRef.current - 1)),
    replay,
    loop: toggleLoop,
    close: () => {
      setPop(null)
      setDrawer(false)
      setLinesDrawer(false)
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
  const savedId = pop && pop.entry && current && line ? `${current.id}:${displayIdx}:${popKey}` : ''
  const isSaved = savedId && myWords.some((w) => w.id === savedId)

  const addWord = () => {
    if (!pop || !pop.entry || !current || !line || isSaved) return
    setMyWords((list) => [
      {
        id: savedId, en: pop.entry.en, ar: pop.entry.ar, kind: pop.entry.kind, hard: pop.entry.hard,
        source: 'music',
        sentence: line.en, sentenceAr: line.ar, videoId: current.id, videoTitle: `${current.title} — ${current.artist}`,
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

  const removeWord = (target) =>
    setMyWords((list) => list.filter((w) => (target.id ? w.id !== target.id : w !== target)))

  const canJumpToWord = (w) =>
    Boolean(w && w.videoId && (songs.some((s) => s.id === w.videoId) || VIDEOS_INDEX.some((v) => v.id === w.videoId)))

  const jumpTo = (w) => {
    setDrawer(false)
    const inSongs = songs.some((s) => s.id === w.videoId)
    if (!inSongs) {
      if (VIDEOS_INDEX.some((v) => v.id === w.videoId)) {
        navigate(`/shadowing?v=${encodeURIComponent(w.videoId)}&at=${w.start}`)
      }
      return
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
    if (!current || current.id !== w.videoId) {
      jumpRef.current = w
      activeRef.current = -1
      cursorRef.current = -1
      setActive(-1)
      setCursor(-1)
      setCurrentId(w.videoId)
    } else {
      let i = lines.findIndex((l) => Math.abs(l.start - w.start) < 0.15)
      if (i < 0) i = lines.findIndex((l) => w.start >= l.start && w.start <= l.end)
      if (i >= 0) playLine(i)
    }
  }

  const selectSongRef = useRef(null)
  const onSelectCard = useCallback((id) => selectSongRef.current(id), [])
  const selectSong = (id) => {
    activeRef.current = -1
    cursorRef.current = -1
    setActive(-1)
    setCursor(-1)
    setStarted(false)
    setCurrentId(id)
    setNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  selectSongRef.current = selectSong
  const surpriseSong = () => {
    const pool = shown.length > 0 ? shown : songs
    if (!pool.length) return
    const others = pool.length > 1 && current ? pool.filter((s) => s.id !== current.id) : pool
    const pick = others[Math.floor(Math.random() * others.length)]
    if (pick) selectSong(pick.id)
  }

  const enSegs = useMemo(() => (line ? englishSegments(line, known) : []), [line, known])
  const arSegs = useMemo(() => (line ? arabicSegments(line, known) : []), [line, known])
  const navBase = active >= 0 ? active : cursor
  const totalDur = duration || (current ? current.stats.durationSec : 0)
  const seekPct = totalDur > 0 ? Math.min(100, (curTime / totalDur) * 100) : 0
  const popClass = (kind) => (kind === 'slang' ? 'hl-slang' : 'hl-word')
  const toggleFav = useCallback((id) => {
    setFavs((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])
  const shareCurrent = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setNotice('link-copied')
      setTimeout(() => setNotice((n) => (n === 'link-copied' ? '' : n)), 2500)
    } catch { /* ignore */ }
  }
  const handleNoticeClick = () => {
    const cur = notice
    setNotice('')
    if (cur === 'player-slow' || cur === 'player-error') setRetryKey((k) => k + 1)
  }
  const resetFilters = () => {
    setGenre('all')
    setStatusFilter('all')
    setSortBy('default')
    setQ('')
  }
  const savedLastIdx = current && progress[current.id] ? progress[current.id].lastIdx : -1
  const canResume = !started && savedLastIdx > 0 && savedLastIdx < lines.length

  return (
    <main className="page grid-bg mu-page">
      {notice && (
        <button className="mu-notice" dir="rtl" onClick={handleNoticeClick}>
          {noticeText(notice)} <span aria-hidden="true">×</span>
        </button>
      )}

      {songs.length === 0 ? (
        <section className="mu-empty-card">
          <div className="mu-vinyl demo spinning">
            <div className="mu-vinyl-label">
              <span>sayit.</span>
            </div>
          </div>
          <h1>Music Shadowing</h1>
          <p className="mu-empty-ar" dir="rtl">
            تعلّم النطق والإيقاع الأمريكي من أغانيك المفضلة: مشغّل موسيقي خاص مع الكلمات الإنجليزية والعربية والتظليل وحفظ الكلمات.
          </p>
          <p className="mu-empty-hint" dir="rtl">
            أضف أول أغنية الآن من <Link to="/studio">/studio</Link> باختيار وضع <b>Music Track (/music)</b>!
          </p>
          <Link className="mu-cta" to="/studio">Add First Song in Studio →</Link>
        </section>
      ) : (
        <>
          {current && (
            <div className="mu-main">
              {/* الحافة اليسرى: التشغيل والترجمة */}
              <aside className="mu-rail mu-rail-left" aria-label="Lyrics and saved words">
                <button className={`mu-tool ${linesDrawer ? 'on' : ''}`} onClick={() => setLinesDrawer((v) => !v)} title="Full lyrics">
                  <Icon name="list" /><span>Lyrics</span>
                </button>
                <button className={`mu-tool fav ${current && favs.has(current.id) ? 'on' : ''}`} onClick={() => current && toggleFav(current.id)} title="Favorite">
                  <Icon name={current && favs.has(current.id) ? 'heart-fill' : 'heart'} /><span>Fav</span>
                </button>
                <button className="mu-tool" onClick={shareCurrent} title="Share link">
                  <Icon name="share" /><span>Share</span>
                </button>
                <button className="mu-tool words" onClick={() => setDrawer(true)} title="My words">
                  <img src="/images/prop-notebook.png" alt="" />
                  <span>Words</span>
                  {myWords.length > 0 && <i>{myWords.length}</i>}
                </button>
              </aside>

              <div className="mu-left">
                {/* المشغّل الموسيقي الفخم */}
                <section className={`mu-deck ${playing ? 'is-playing' : ''}`}>
                  <div className="mu-deck-top">
                    <div className={`mu-vinyl ${playing ? 'spinning' : ''}`} onClick={togglePlay} title={playing ? 'Pause (Space)' : 'Play (Space)'}>
                      <img
                        className="mu-vinyl-art"
                        src={`https://i.ytimg.com/vi/${current.ytId}/hqdefault.jpg`}
                        alt=""
                        onError={(e) => { e.currentTarget.style.display = 'none' }}
                      />
                      <span className="mu-vinyl-hole" />
                    </div>

                    <div className="mu-info">
                      <div className="mu-badges">
                        <span className="mu-genre">{current.genre || 'Music'}</span>
                        {playing && <span className="mu-live">NOW PLAYING</span>}
                      </div>
                      <h1 className="mu-title">{current.title}</h1>
                      <p className="mu-artist">{current.artist}</p>
                      {current.titleAr && <p className="mu-title-ar" dir="rtl">{current.titleAr}</p>}

                      <div className={`mu-eq ${playing ? 'on' : ''}`} aria-hidden="true">
                        {EQ_BARS.map((h, i) => (
                          <span key={i} style={{ '--h': h, '--d': `${(i % 5) * 0.11}s` }} />
                        ))}
                      </div>
                    </div>

                    {/* نافذة يوتيوب المصغّرة (مرئية للالتزام بشروط YouTube بدون أن تسرق الواجهة) */}
                    <div className="mu-yt-mini">
                      <div className="mu-yt-frame" ref={wrapRef} />
                    </div>
                  </div>

                  {/* شريط التحكم والتقديم */}
                  <div className="mu-controls">
                    <div className="mu-btns">
                      <button className="mu-skip" onClick={() => seekBy(-5)} title="Back 5s">-5s</button>
                      <button className="mu-play-btn" onClick={togglePlay} disabled={!ready} aria-label={playing ? 'Pause' : 'Play'}>
                        <Icon name={playing ? 'pause' : 'play'} />
                      </button>
                      <button className="mu-skip" onClick={() => seekBy(5)} title="Forward 5s">+5s</button>
                    </div>

                    <div className="mu-seek-wrap">
                      <span className="mu-time">{fmtClock(curTime)}</span>
                      <div className="mu-seek" onClick={onSeekBar} role="slider" aria-label="Seek" aria-valuenow={Math.round(curTime)} aria-valuemax={Math.round(totalDur)}>
                        <div className="mu-seek-fill" style={{ width: `${seekPct}%` }} />
                        <span className="mu-seek-knob" style={{ left: `${seekPct}%` }} />
                      </div>
                      <span className="mu-time">{fmtClock(totalDur)}</span>
                    </div>
                  </div>
                </section>

                {/* مستطيل الإنجليزي */}
                <section className="mu-box en" ref={subRef}>
                  <button className="mu-replay" onClick={replay} aria-label="Replay line" title="Replay (R)"><Icon name="replay" /></button>
                  {displayIdx >= 0 && (
                    <span className="mu-line-idx">{displayIdx + 1} / {lines.length}</span>
                  )}
                  <button className="mu-arrow" onClick={() => goTo(Math.max(0, (cursorRef.current >= 0 ? cursorRef.current : navBase) - 1))} disabled={navBase <= 0} aria-label="Previous line" title="Previous (←)"><Icon name="prev" /></button>

                  <div className={`mu-en ${hiddenEn ? 'blur' : ''}`} onClick={() => hiddenEn && setPeekEn(true)}>
                    {line ? (
                      <div className="mu-line-anim" key={`en-${displayIdx}`}>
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
                      <span className="mu-idle">Press play to sing along.</span>
                    )}
                  </div>

                  <button className="mu-arrow" onClick={() => goTo((cursorRef.current >= 0 ? cursorRef.current : navBase) + 1)} disabled={navBase >= lines.length - 1} aria-label="Next line" title="Next (→)"><Icon name="next" /></button>

                  {pop && (
                    <div className="mu-pop" style={{ left: pop.left, top: pop.top }} role="dialog">
                      {pop.hard && <img className="mu-pop-idea" src="/images/mascot-idea.png" alt="" />}
                      <button className="mu-pop-x" onClick={() => setPop(null)} aria-label="Close"><Icon name="close" /></button>
                      <div className={`mu-pop-word ${pop.hard ? popClass(pop.kind) : ''}`}>{pop.text}</div>
                      {pop.entry ? (
                        <>
                          <div className="mu-pop-ar" dir="rtl">{pop.entry.ar}</div>
                          {pop.entry.note && <div className="mu-pop-note" dir="rtl">{pop.entry.note}</div>}
                        </>
                      ) : (
                        <div className="mu-pop-none" dir="rtl">
                          لا يوجد معنى محفوظ لهذه الكلمة.{' '}
                          <a href={`https://translate.google.com/?sl=en&tl=ar&text=${encodeURIComponent(pop.text)}&op=translate`} target="_blank" rel="noreferrer">ابحث عنها</a>
                        </div>
                      )}
                      <div className="mu-pop-actions">
                        <button className="mu-pill" onClick={() => hear(pop.entry ? pop.entry.en : pop.text)}><Icon name="speaker" /> Hear</button>
                        {pop.entry && (
                          <button className={`mu-pill ${isSaved ? 'done' : 'pink'}`} onClick={addWord} disabled={isSaved}>
                            {isSaved ? '✓ In my words' : '+ Add to my words'}
                          </button>
                        )}
                        {pop.entry && pop.entry.hard && (
                          <button className="mu-pill ghost" onClick={toggleKnown}>{isKnown ? 'Highlight again' : 'I know this'}</button>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* مستطيل العربي */}
                <section className="mu-box ar">
                  <div className={`mu-ar ${hiddenAr ? 'blur' : ''}`} dir="rtl" onClick={() => hiddenAr && setPeekAr(true)}>
                    {line ? (
                      <div className="mu-line-anim" key={`ar-${displayIdx}`}>
                        {arSegs.map((s, i) => (s.kind ? <mark key={i} className={popClass(s.kind)}>{s.text}</mark> : <span key={i}>{s.text}</span>))}
                        {line.note && !hiddenAr && <div className="mu-note">{line.note}</div>}
                      </div>
                    ) : isSilent ? null : (
                      <span className="mu-idle">الترجمة العربية تظهر هنا</span>
                    )}
                  </div>
                </section>

                {/* سطر الحالة */}
                <div className="mu-status">
                  {canResume ? (
                    <button className="mu-pill pink" onClick={() => playLine(savedLastIdx)} dir="rtl">
                      أكمل من السطر #{savedLastIdx + 1} ↵
                    </button>
                  ) : (
                    <p className="mu-credit">
                      {current.credit || current.artist}
                      {' · '}
                      <a href={`https://www.youtube.com/watch?v=${current.ytId}`} target="_blank" rel="noreferrer">Watch on YouTube ↗</a>
                    </p>
                  )}
                </div>
              </div>

              {/* الحافة اليمنى: التفاعل والمحتوى */}
              <aside className="mu-rail mu-rail-right" aria-label="Playback and lyrics controls">
                <button className={`mu-tool ${showEn ? 'on' : ''}`} onClick={() => setShowEn((v) => !v)} title="English lyrics">
                  <Icon name={showEn ? 'eye' : 'eye-off'} /><span>EN</span>
                </button>
                <button className={`mu-tool ${showAr ? 'on' : ''}`} onClick={() => setShowAr((v) => !v)} title="Arabic translation">
                  <Icon name={showAr ? 'eye' : 'eye-off'} /><span>AR</span>
                </button>
                <button className="mu-tool on" onClick={cycleSpeed} title="Speed">
                  <b>{speed}x</b><span>Speed</span>
                </button>
                <button className={`mu-tool ${loopIdx != null ? 'on' : ''}`} onClick={toggleLoop} disabled={navBase < 0 && loopIdx == null} title="Loop this line (L)">
                  <Icon name="loop" /><span>Loop</span>
                </button>
              </aside>
            </div>
          )}

          {/* مكتبة الأغاني */}
          <div className="mu-below">
            <section className="mu-library">
              <img className="mu-mascot peek" src="/images/mascot-peeking.png" alt="" />
              <div className="mu-lib-head">
                <div className="mu-lib-title">
                  <h2>Music Library</h2>
                  <p className="mu-lib-sub" dir="rtl">اختر أغنية وتدرّب على الإيقاع والنطق</p>
                </div>
                <button className="mu-surprise" onClick={surpriseSong} title="Pick a random song">
                  <Icon name="shuffle" /> Surprise me
                </button>
              </div>

              <div className="mu-filters">
                <div className="mu-toolbar">
                  <div className="mu-search-wrap">
                    <span className="mu-search-ico"><Icon name="search" /></span>
                    <input
                      className="mu-search"
                      type="search"
                      placeholder="Search by song, artist or genre…"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className={`mu-fav-toggle ${statusFilter === 'fav' ? 'on' : ''}`}
                    onClick={() => setStatusFilter((s) => (s === 'fav' ? 'all' : 'fav'))}
                  >
                    <Icon name={statusFilter === 'fav' ? 'heart-fill' : 'heart'} />
                    <span>Favorites</span>
                    {favs.size > 0 && <b>{favs.size}</b>}
                  </button>
                  <label className="mu-sort">
                    <span>Sort</span>
                    <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                      <option value="default">Default</option>
                      <option value="newest">Newest</option>
                      <option value="shortest">Shortest</option>
                      <option value="easiest">Easiest</option>
                      <option value="hardest">Hardest</option>
                    </select>
                  </label>
                </div>
                <div className="mu-genres">
                  {genres.length > 0 && (
                    <>
                      <button className={`mu-chip ${genre === 'all' ? 'on' : ''}`} onClick={() => { setGenre('all'); setStatusFilter('all') }}>All Genres</button>
                      {genres.map((g) => (
                        <button key={g} className={`mu-chip ${genre === g ? 'on' : ''}`} onClick={() => { setGenre(g); setStatusFilter('all') }}>{g}</button>
                      ))}
                    </>
                  )}
                </div>
                <div className="mu-lib-bar">
                  <p className="mu-count">{shown.length} of {songs.length} songs</p>
                  {hasActiveFilter && (
                    <button className="mu-reset" onClick={resetFilters}>Reset filters</button>
                  )}
                </div>
              </div>

              <MusicCardsGrid items={visibleCards} currentId={current ? current.id : ''} progress={progress} favs={favs} onSelect={onSelectCard} onToggleFav={toggleFav} />
              {visibleCards.length < shown.length && <div ref={moreRef} aria-hidden="true" style={{ height: 1 }} />}
              {shown.length === 0 && <p className="mu-none" dir="rtl">لا توجد أغانٍ تطابق بحثك.</p>}
            </section>
          </div>
        </>
      )}

      {(drawer || linesDrawer) && <div className="mu-scrim" onClick={() => { setDrawer(false); setLinesDrawer(false) }} />}
      <aside className={`mu-drawer mu-script-drawer ${linesDrawer ? 'open' : ''}`} aria-hidden={!linesDrawer}>
        <div className="mu-drawer-head">
          <div>
            <h2>Full Lyrics</h2>
            <small>{lines.length} lines · tap any line to jump</small>
          </div>
          <button className="mu-pop-x" onClick={() => setLinesDrawer(false)} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="mu-script-list">
          {linesDrawer && lines.map((ln, idx) => (
            <button
              key={idx}
              type="button"
              className={`mu-script-row ${displayIdx === idx ? 'on' : ''}`}
              onClick={() => {
                playLine(idx)
                setLinesDrawer(false)
              }}
            >
              <span className="mu-script-meta">
                <b>#{idx + 1}</b>
                <span>{fmtClock(ln.start)}</span>
              </span>
              <span className="mu-script-en">{ln.en}</span>
              {ln.ar && <span className="mu-script-ar" dir="rtl">{ln.ar}</span>}
            </button>
          ))}
        </div>
      </aside>
      <aside className={`mu-drawer ${drawer ? 'open' : ''}`} aria-hidden={!drawer}>
        <div className="mu-drawer-head">
          <img src="/images/mascot-notebook.png" alt="" />
          <div>
            <h2>My words</h2>
            <small>{myWords.length} saved · <Link to="/my-words" onClick={() => setDrawer(false)} style={{ color: 'var(--yellow)' }}>Open full page →</Link></small>
          </div>
          <button className="mu-pop-x" onClick={() => setDrawer(false)} aria-label="Close"><Icon name="close" /></button>
        </div>
        {!drawer ? null : myWords.length === 0 ? (
          <p className="mu-drawer-empty" dir="rtl">قائمتك فارغة. اضغط على أي كلمة ثم «Add to my words».</p>
        ) : (
          <div className="mu-drawer-list">
            {myWords.map((w, idx) => (
              <div className="mu-saved" key={w.id || `${w.en}-${w.at || w.ts || idx}`}>
                <div className="mu-saved-top">
                  <b className={w.hard ? popClass(w.kind) : ''}>{w.en}</b>
                  <span dir="rtl">{w.ar}</span>
                </div>
                {w.sentence && <p>{w.sentence}</p>}
                <div className="mu-saved-actions">
                  {canJumpToWord(w) && (
                    <button className="mu-pill" onClick={() => jumpTo(w)}><img src="/images/prop-play.png" alt="" /> Play the moment</button>
                  )}
                  <button className="mu-pill" onClick={() => hear(w.en)}><Icon name="speaker" /> Hear</button>
                  <button className="mu-pill ghost" onClick={() => removeWord(w)}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </main>
  )
}
