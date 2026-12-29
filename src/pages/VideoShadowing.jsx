import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CURATED, getCachedVideo, loadVideoById } from '../data/videos.js'
import { MUSIC_INDEX } from 'virtual:sayit-music-index'
import { categoryOf } from '../data/categories.js'
import { englishSegments, arabicSegments } from '../lib/highlight.js'
import './VideoShadowing.css'

const WORDS_KEY = 'sayit-my-words'
const KNOWN_KEY = 'sayit-known-hard-words'
const LAST_KEY = 'sayit-last-video'
const PROG_KEY = 'sayit-video-progress'
const FAVS_KEY = 'sayit-video-favs'
const SPEEDS = [0.5, 0.75, 1]
const LEAD = 0.12 // نبدأ قبل الجملة بقليل حتى لا تُقصّ أول كلمة
const TAIL = 0.12 // وننتهي بعدها بقليل
const DIFF_RANK = { easy: 0, medium: 1, hard: 2 }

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
    const next = JSON.stringify(value)
    if (localStorage.getItem(key) === next) return
    localStorage.setItem(key, next)
  } catch {
    /* ignore */
  }
}

function videoStatus(video, progressMap) {
  const p = progressMap[video.id]
  const total = video.stats.sentences || 0
  if (!p || !total) return { state: 'new', pct: 0, label: '' }
  const rawPracticed = Array.isArray(p.practiced) ? p.practiced.filter((i) => i >= 0 && i < total).length : 0
  const rawMax = typeof p.maxIdx === 'number' ? p.maxIdx + 1 : 0
  const seen = Math.min(total, Math.max(0, rawMax, rawPracticed))
  if (seen <= 0) return { state: 'new', pct: 0, label: '' }
  const pct = Math.min(100, Math.round((seen / total) * 100))
  if (seen >= total || pct >= 90) return { state: 'done', pct: 100, label: `Done · ${seen}/${total}` }
  return { state: 'progress', pct, label: `Watched ${seen}/${total}` }
}

let ytPromise = null
function loadYT() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT)
  if (ytPromise) return ytPromise
  ytPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      if (prev) prev()
      resolve(window.YT)
    }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => {
      ytPromise = null
      reject(new Error('YouTube API failed to load'))
    }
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
    case 'embed-blocked':
      return 'صاحب هذا الفيديو لا يسمح بتشغيله خارج يوتيوب. اضغط «Watch on YouTube» أو اختر فيديو آخر.'
    case 'video-missing':
      return 'الفيديو غير موجود أو خاص. اختر فيديو آخر.'
    case 'player-error':
      return 'تعذر تشغيل الفيديو. تأكد من الإنترنت وجرّب مرة ثانية.'
    case 'player-slow':
      return 'الفيديو تأخر بالتحميل. اضغط هنا لإعادة المحاولة أو تأكد من الإنترنت.'
    case 'link-copied':
      return 'تم نسخ رابط هذا الفيديو للمشاركة ✓'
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
    case 'play-fill':
      return <svg {...c} width="22" height="22"><path d="M7 5v14l12-7z" fill="currentColor" stroke="none" /></svg>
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

const VideoCardsGrid = memo(function VideoCardsGrid({ items, currentId, progress, favs, onSelect, onToggleFav }) {
  return (
    <div className="vs-cards">
      {items.map((v) => {
        const st = videoStatus(v, progress)
        const isActiveCard = v.id === currentId
        return (
          <button key={v.id} className={`vs-card ${isActiveCard ? 'on' : ''}`} onClick={() => onSelect(v.id)}>
            <span className="vs-thumb">
              <img src={`https://i.ytimg.com/vi/${v.ytId}/mqdefault.jpg`} alt="" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.display = 'none' }} />
              <span className="vs-thumb-scrim" />
              <span className="vs-play-hover" aria-hidden="true"><Icon name="play-fill" /></span>
              {isActiveCard && <span className="vs-now">Playing</span>}
              {st.label && <span className={`vs-card-state ${st.state}`}>{st.label}</span>}
              <span
                role="button"
                tabIndex={0}
                className={`vs-fav-badge ${favs.has(v.id) ? 'on' : ''}`}
                aria-label="Toggle favorite"
                onClick={(e) => { e.stopPropagation(); onToggleFav(v.id) }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onToggleFav(v.id) } }}
              >
                {favs.has(v.id) ? '♥' : '♡'}
              </span>
              <img className="vs-badge" src={`/images/${categoryOf(v.category).icon}`} alt="" loading="lazy" decoding="async" />
              <em className="vs-dur">{Math.floor(v.stats.durationSec / 60)}:{String(v.stats.durationSec % 60).padStart(2, '0')}</em>
              {st.pct > 0 && (
                <span className="vs-prog"><i style={{ width: `${st.pct}%` }} /></span>
              )}
            </span>
            <span className="vs-card-body">
              <span className="vs-card-title">{v.title}</span>
              {v.titleAr && <span className="vs-card-ar" dir="rtl">{v.titleAr}</span>}
              <span className="vs-card-meta">
                <span>{v.stats.sentences} sentences</span>
                <i>·</i>
                <span>{v.stats.difficulty}</span>
                <i>·</i>
                <span>{v.credit}</span>
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
})

export default function VideoShadowing() {
  const navigate = useNavigate()
  const videos = CURATED
  const [currentId, setCurrentId] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('v')
    if (fromUrl && videos.find((v) => v.id === fromUrl)) return fromUrl
    const last = loadJson(LAST_KEY, '')
    return videos.find((v) => v.id === last) ? last : videos[0] ? videos[0].id : ''
  })
  const [cat, setCat] = useState('all')
  const [q, setQ] = useState('')
  const [diff, setDiff] = useState('all')
  const [len, setLen] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('default')
  const [limit, setLimit] = useState(12)
  const currentMeta = videos.find((v) => v.id === currentId) || videos[0] || null
  const [, setLessonTick] = useState(0)
  const fullLesson = currentMeta ? getCachedVideo(currentMeta.id) : null
  const lessonLoading = Boolean(currentMeta && !fullLesson)
  useEffect(() => {
    if (!currentMeta || getCachedVideo(currentMeta.id)) return undefined
    let cancelled = false
    loadVideoById(currentMeta.id)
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
  const [active, setActive] = useState(-1) // الجملة المنطوقة الآن فقط (-1 أثناء الصمت)
  const [cursor, setCursor] = useState(-1) // آخر جملة وصلها المستخدم (للأسهم والإعادة حتى أثناء الصمت)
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
  const activeRef = useRef(-1)
  const cursorRef = useRef(-1)
  const activeVidRef = useRef(current ? current.id : '')
  const switchingRef = useRef(false)
  const lastRetryKeyRef = useRef(0)
  const jumpRef = useRef((() => {
    const raw = new URLSearchParams(window.location.search).get('at')
    if (raw === null || raw.trim() === '') return null
    const at = Number(raw)
    return Number.isFinite(at) && at >= 0 ? { start: at } : null
  })())
  const actionsRef = useRef({})

  const ytId = current ? current.ytId : ''
  // أثناء فتح بطاقة كلمة، نُبقي الجملة ظاهرة ولا نخفيها
  const holdIdx = pop ? cursor : -1
  const displayIdx = active >= 0 ? active : holdIdx
  const line = displayIdx >= 0 ? lines[displayIdx] : null
  const isSilent = started && displayIdx === -1

  // تعيين لون مميز لكل متحدث في حال وجود حقل speaker
  const speakerOrder = useMemo(() => {
    const order = []
    lines.forEach((l) => {
      if (l.speaker && !order.includes(l.speaker)) order.push(l.speaker)
    })
    return order
  }, [lines])
  const speakerSlot = line && line.speaker ? speakerOrder.indexOf(line.speaker) % 2 : -1

  const hiddenEn = !showEn && !peekEn
  const hiddenAr = !showAr && !peekAr
  const cats = useMemo(() => Array.from(new Set(videos.map((v) => v.category))), [videos])
  const plain = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const needle = plain(q)
  const filtered = useMemo(() => videos.filter((v) => {
    if (cat !== 'all' && v.category !== cat) return false
    if (diff !== 'all' && v.stats.difficulty !== diff) return false
    if (len !== 'all' && v.stats.length !== len) return false
    if (statusFilter === 'fav' && !favs.has(v.id)) return false
    if (statusFilter !== 'all' && statusFilter !== 'fav' && videoStatus(v, progress).state !== statusFilter) return false
    if (!needle) return true
    return plain(`${v.title} ${v.titleAr || ''} ${(v.tags || []).join(' ')} ${categoryOf(v.category).label} ${v.credit || ''}`).includes(needle)
  }), [videos, cat, diff, len, statusFilter, favs, progress, needle])
  const shown = useMemo(() => [...filtered].sort((a, b) => {
    if (sortBy === 'newest') return (b.order || 0) - (a.order || 0)
    if (sortBy === 'shortest') return a.stats.durationSec - b.stats.durationSec
    if (sortBy === 'easiest') return DIFF_RANK[a.stats.difficulty] - DIFF_RANK[b.stats.difficulty] || a.stats.wpm - b.stats.wpm
    if (sortBy === 'hardest') return DIFF_RANK[b.stats.difficulty] - DIFF_RANK[a.stats.difficulty] || b.stats.wpm - a.stats.wpm
    return 0
  }), [filtered, sortBy])
  const visibleCards = useMemo(() => shown.slice(0, limit), [shown, limit])
  const hasActiveFilter = cat !== 'all' || diff !== 'all' || len !== 'all' || statusFilter !== 'all' || Boolean(needle) || sortBy !== 'default'

  liveRef.current = { lines, loopIdx, ytId, speed, videoId: current ? current.id : '' }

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

  const didMountRef = useRef(false)
  useEffect(() => { if (didMountRef.current) saveJson(WORDS_KEY, myWords) }, [myWords])
  useEffect(() => { if (didMountRef.current) saveJson(KNOWN_KEY, Array.from(known)) }, [known])
  useEffect(() => { saveJson(LAST_KEY, currentId) }, [currentId])
  useEffect(() => { if (didMountRef.current) saveJson(PROG_KEY, progress) }, [progress])
  useEffect(() => { if (didMountRef.current) saveJson(FAVS_KEY, Array.from(favs)) }, [favs])
  useEffect(() => { didMountRef.current = true }, [])
  useEffect(() => {
    if (!currentId) return
    const url = new URL(window.location.href)
    if (url.searchParams.get('v') !== currentId) {
      url.searchParams.set('v', currentId)
      url.searchParams.delete('at')
      window.history.replaceState(null, '', url.pathname + url.search)
    }
  }, [currentId])

  // تسجيل آخر جملة شاهدها المستخدم في الفيديو الحالي (بعد التأكد أن الجملة تتبع هذا الفيديو)
  useEffect(() => {
    if (!current || active < 0 || active >= current.lines.length) return
    if (activeVidRef.current !== current.id) return
    setProgress((prev) => {
      const cur = prev[current.id] || { lastIdx: -1, maxIdx: -1, practiced: [] }
      const nextMax = Math.min(current.lines.length - 1, Math.max(cur.maxIdx ?? -1, active))
      if (cur.lastIdx === active && cur.maxIdx === nextMax) return prev
      return { ...prev, [current.id]: { ...cur, lastIdx: active, maxIdx: nextMax } }
    })
  }, [active, current])

  // إنشاء المشغّل أو تبديل الفيديو
  useEffect(() => {
    if (!ytId) return undefined
    let cancelled = false
    const forceRebuild = retryKey !== lastRetryKeyRef.current
    lastRetryKeyRef.current = retryKey
    loadYT().then((YT) => {
      if (cancelled) return
      if (playerRef.current && !forceRebuild) {
        if (readyRef.current) playerRef.current.cueVideoById(ytId)
        return
      }
      if (playerRef.current && playerRef.current.destroy) {
        try { playerRef.current.destroy() } catch { /* ignore */ }
        playerRef.current = null
        readyRef.current = false
        setReady(false)
      }
      if (!wrapRef.current) return
      const holder = document.createElement('div')
      wrapRef.current.innerHTML = ''
      wrapRef.current.appendChild(holder)
      playerRef.current = new YT.Player(holder, {
        videoId: ytId,
        width: '100%',
        height: '100%',
        playerVars: {
          playsinline: 1, rel: 0, modestbranding: 1, cc_load_policy: 0, iv_load_policy: 3,
          disablekb: 1, enablejsapi: 1, origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            if (cancelled) return
            readyRef.current = true
            setReady(true)
            const want = liveRef.current.ytId
            if (want && want !== ytId) e.target.cueVideoById(want)
            e.target.setPlaybackRate(liveRef.current.speed || 1)
          },
          onStateChange: () => {
            if (document.activeElement && document.activeElement.tagName === 'IFRAME') {
              document.activeElement.blur()
              window.focus()
            }
          },
          onError: (e) => {
            if (cancelled) return
            const c = e.data
            if (c === 101 || c === 150) setNotice('embed-blocked')
            else if (c === 100 || c === 2) setNotice('video-missing')
            else setNotice('player-error')
          },
        },
      })
    }).catch(() => {
      if (!cancelled) setNotice('player-error')
    })
    return () => {
      cancelled = true
    }
  }, [ytId, retryKey])

  // إن لم يجهز المشغّل خلال 15 ثانية نخبر المستخدم
  useEffect(() => {
    if (ready || !ytId) return undefined
    const t = setTimeout(() => {
      if (!readyRef.current) setNotice((cur) => cur || 'player-slow')
    }, 15000)
    return () => clearTimeout(t)
  }, [ready, ytId, retryKey])

  // إعادة ضبط عند تغيير الفيديو
  useEffect(() => {
    if (seekTimerRef.current) { clearTimeout(seekTimerRef.current); seekTimerRef.current = null }
    seekLockRef.current = null
    segRef.current = null
    activeRef.current = -1
    cursorRef.current = -1
    activeVidRef.current = current ? current.id : ''
    setActive(-1)
    setCursor(-1)
    setStarted(false)
    setLoopIdx(null)
    setPop(null)
  }, [ytId, currentKey])

  // سرعة التشغيل
  useEffect(() => {
    const p = playerRef.current
    if (readyRef.current && p && p.setPlaybackRate) p.setPlaybackRate(speed)
  }, [speed, ready])

  // الانتقال إلى كلمة محفوظة (قد يتطلب تبديل الفيديو أولاً)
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
          segRef.current = { idx: i, end: ln.end }
          activeRef.current = i
          cursorRef.current = i
          activeVidRef.current = liveRef.current.videoId
          setActive(i)
          setCursor(i)
          setStarted(true)
          p.loadVideoById({ videoId: liveRef.current.ytId, startSeconds: Math.max(0, ln.start - LEAD) })
        } else {
          liveRef.current.playLine(i)
        }
      }
    }, 350)
    return () => clearTimeout(t)
  }, [ready, ytId, lines.length])

  // المؤقت: تحديد الجملة المنطوقة بدقة (تبقى فارغة تماماً أثناء الهدوء/الصمت)
  useEffect(() => {
    const id = setInterval(() => {
      const p = playerRef.current
      const L = liveRef.current
      if (!readyRef.current || !p || !p.getCurrentTime || !L.lines.length) return
      const t = p.getCurrentTime()
      const state = p.getPlayerState ? p.getPlayerState() : -1
      if (switchingRef.current) {
        const loadedId = p.getVideoData ? p.getVideoData()?.video_id : ''
        if ((loadedId && loadedId === L.ytId) || state === 5 || t < 0.25) {
          switchingRef.current = false
        } else {
          return
        }
      }
      const playingNow = state === 1
      if (playingNow || t > 0.05) setStarted(true)

      const lock = seekLockRef.current
      if (lock) {
        const nowMs = Date.now()
        if (lock.pending) return
        const st = p.getPlayerState ? p.getPlayerState() : 1
        const inTarget = t >= lock.start - 0.15 && t <= lock.end + 0.15
        if ((nowMs >= lock.minUntil && st !== 3 && inTarget) || nowMs > lock.until) {
          seekLockRef.current = null
        } else {
          return
        }
      }
      if (state === 3) return

      const seg = segRef.current
      if (seg && playingNow && t >= seg.end + TAIL) {
        p.pauseVideo()
        segRef.current = null
        return
      }
      if (!seg && L.loopIdx != null && playingNow) {
        const ln = L.lines[L.loopIdx]
        if (ln && t >= ln.end + TAIL) {
          const target = Math.max(0, ln.start)
          seekLockRef.current = { idx: L.loopIdx, target, start: ln.start, end: ln.end, pending: false, minUntil: Date.now() + 300, until: Date.now() + 2400 }
          p.seekTo(target, true)
          return
        }
      }

      let idx = -1
      for (let i = 0; i < L.lines.length; i++) {
        if (t >= L.lines[i].start && (i === L.lines.length - 1 ? t <= L.lines[i].end : t < L.lines[i].end)) {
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
        activeVidRef.current = L.videoId
        setActive(idx)
        setPeekEn(false)
        setPeekAr(false)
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
    const isInteractive = (e) => Boolean(e.target && e.target.closest && e.target.closest('button, a, [role="button"]'))
    const down = (e) => {
      if (skip(e) || e.ctrlKey || e.metaKey || e.altKey) return
      const A = actionsRef.current
      if (e.code === 'Space') {
        if (isInteractive(e)) return
        e.preventDefault()
        A.togglePlay()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        A.next()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        A.prev()
      } else if (e.key === 'r' || e.key === 'R') A.replay()
      else if (e.key === 'l' || e.key === 'L') A.loop()
      else if (e.key === 'Escape') A.close()
    }
    const up = (e) => {
      if (!skip(e) && !isInteractive(e) && e.code === 'Space') e.preventDefault()
    }
    // إعادة التركيز للصفحة فور النقر داخل مشغّل يوتيوب حتى تبقى الأسهم تتنقل بين الجمل لا 10 ثوانٍ
    let blurTimer = null
    const onBlur = () => {
      clearTimeout(blurTimer)
      blurTimer = setTimeout(() => {
        const ae = document.activeElement
        if (ae && ae.tagName === 'IFRAME' && wrapRef.current && wrapRef.current.contains(ae)) {
          ae.blur()
          window.focus()
        }
      }, 60)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', onBlur)
    return () => {
      clearTimeout(blurTimer)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  // تنظيف عند مغادرة الصفحة
  useEffect(() => {
    return () => {
      if (seekTimerRef.current) { clearTimeout(seekTimerRef.current); seekTimerRef.current = null }
      seekLockRef.current = null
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
  const lineStartTarget = (list, i) => {
    const ln = list[i]
    const prevEnd = i > 0 ? list[i - 1].end : 0
    const safe = Math.max(0, Math.max(prevEnd + 0.02, ln.start + 0.02))
    return Math.min(safe, ln.end)
  }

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
    activeRef.current = i
    cursorRef.current = i
    activeVidRef.current = liveRef.current.videoId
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
    setLoopIdx(null)
    if (seekTimerRef.current) clearTimeout(seekTimerRef.current)
    seekLockRef.current = { idx: i, target, start: ln.start, end: ln.end, pending: true, minUntil: Date.now() + 500, until: Date.now() + 2600 }
    setPop(null)
    activeRef.current = i
    cursorRef.current = i
    activeVidRef.current = liveRef.current.videoId
    setActive(i)
    setCursor(i)
    setStarted(true)
    seekTimerRef.current = setTimeout(() => {
      seekTimerRef.current = null
      const pl = playerRef.current
      if (!pl || !readyRef.current) return
      const nowMs = Date.now()
      seekLockRef.current = { idx: i, target, start: ln.start, end: ln.end, pending: false, minUntil: nowMs + 320, until: nowMs + 2400 }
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
    prev: () => goTo(activeRef.current >= 0 ? Math.max(0, activeRef.current - 1) : Math.max(0, cursorRef.current)),
    replay,
    loop: toggleLoop,
    close: () => {
      setPop(null)
      setDrawer(false)
      setLinesDrawer(false)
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
  const savedId = pop && pop.entry && current && line ? `${current.id}:${displayIdx}:${popKey}` : ''
  const isSaved = savedId && myWords.some((w) => w.id === savedId)

  const addWord = () => {
    if (!pop || !pop.entry || !current || !line || isSaved) return
    setMyWords((list) => [
      {
        id: savedId, en: pop.entry.en, ar: pop.entry.ar, kind: pop.entry.kind, hard: pop.entry.hard,
        source: 'shadowing',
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

  const removeWord = (target) =>
    setMyWords((list) => list.filter((w) => (target.id ? w.id !== target.id : w !== target)))

  const canJumpToWord = (w) =>
    Boolean(w && w.videoId && (videos.some((v) => v.id === w.videoId) || MUSIC_INDEX.some((m) => m.id === w.videoId)))

  const jumpTo = (w) => {
    setDrawer(false)
    const inVideos = videos.some((v) => v.id === w.videoId)
    if (!inVideos) {
      if (MUSIC_INDEX.some((m) => m.id === w.videoId)) {
        navigate(`/music?t=${encodeURIComponent(w.videoId)}&at=${w.start}`)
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

  const selectVideo = (id, scrollTop = false) => {
    switchingRef.current = true
    if (playerRef.current && playerRef.current.pauseVideo) {
      try { playerRef.current.pauseVideo() } catch { /* ignore */ }
    }
    if (seekTimerRef.current) { clearTimeout(seekTimerRef.current); seekTimerRef.current = null }
    seekLockRef.current = null
    segRef.current = null
    activeRef.current = -1
    cursorRef.current = -1
    setActive(-1)
    setCursor(-1)
    setStarted(false)
    setCurrentId(id)
    setNotice('')
    if (scrollTop) window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const surpriseVideo = () => {
    const pool = shown.length > 0 ? shown : videos
    if (!pool.length) return
    const others = pool.length > 1 && current ? pool.filter((v) => v.id !== current.id) : pool
    const pick = others[Math.floor(Math.random() * others.length)]
    if (pick) selectVideo(pick.id, true)
  }

  const resetFilters = () => {
    setCat('all')
    setDiff('all')
    setLen('all')
    setStatusFilter('all')
    setSortBy('default')
    setQ('')
    setLimit(12)
  }

  const enSegs = useMemo(() => (line ? englishSegments(line, known) : []), [line, known])
  const arSegs = useMemo(() => (line ? arabicSegments(line, known) : []), [line, known])
  const navBase = active >= 0 ? active : cursor

  const popClass = (kind) => (kind === 'slang' ? 'hl-slang' : 'hl-word')
  const toggleFav = useCallback((id) => {
    setFavs((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])
  const selectVideoRef = useRef(null)
  selectVideoRef.current = selectVideo
  const onSelectCard = useCallback((id) => selectVideoRef.current(id, true), [])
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
  const savedLastIdx = current && progress[current.id] ? progress[current.id].lastIdx : -1
  const canResume = !started && savedLastIdx > 0 && savedLastIdx < lines.length
  const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

  return (
    <main className="page grid-bg vs-page">
      {notice && (
        <button className="vs-notice" dir="rtl" onClick={handleNoticeClick}>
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
          {/* الحافة اليسرى: التشغيل والترجمة */}
          <aside className="vs-rail vs-rail-left" aria-label="Content and saved words">
            <button className={`vs-tool ${linesDrawer ? 'on' : ''}`} onClick={() => setLinesDrawer((v) => !v)} title="Full transcript">
              <Icon name="list" /><span>Script</span>
            </button>
            <button className={`vs-tool fav ${current && favs.has(current.id) ? 'on' : ''}`} onClick={() => current && toggleFav(current.id)} title="Favorite">
              <Icon name={current && favs.has(current.id) ? 'heart-fill' : 'heart'} /><span>Fav</span>
            </button>
            <button className="vs-tool" onClick={shareCurrent} title="Share link">
              <Icon name="share" /><span>Share</span>
            </button>
            <button className="vs-tool words" onClick={() => setDrawer(true)} title="My words">
              <img src="/images/prop-notebook.png" alt="" />
              <span>Words</span>
              {myWords.length > 0 && <i>{myWords.length}</i>}
            </button>
          </aside>

          <div className="vs-left">
            <div className="vs-player-card">
              <div className="vs-player" ref={wrapRef} />
              {!ready && !['embed-blocked', 'video-missing', 'player-error'].includes(notice) && (
                <div className="vs-loading">
                  <img src="/images/prop-filmstrip.png" alt="" />
                  <span>Loading player…</span>
                </div>
              )}
            </div>

            {/* مستطيل الإنجليزي */}
            <section className={`vs-box en ${speakerSlot === 1 ? 'spk-b' : ''}`} ref={subRef}>
              <button className="vs-replay" onClick={replay} aria-label="Replay sentence" title="Replay (R)"><Icon name="replay" /></button>
              {line && line.speaker && (
                <span className={`vs-speaker ${speakerSlot === 1 ? 'b' : 'a'}`}>{line.speaker}</span>
              )}
              {displayIdx >= 0 && (
                <span className="vs-line-idx">{displayIdx + 1} / {lines.length}</span>
              )}
              <button className="vs-arrow" onClick={() => goTo(activeRef.current >= 0 ? Math.max(0, activeRef.current - 1) : Math.max(0, cursorRef.current >= 0 ? cursorRef.current : cursor))} disabled={active >= 0 ? active <= 0 : cursor < 0} aria-label="Previous sentence" title="Previous (←)"><Icon name="prev" /></button>

              <div className={`vs-en ${hiddenEn ? 'blur' : ''}`} onClick={() => hiddenEn && setPeekEn(true)}>
                {line ? (
                  <div className="vs-line-anim" key={`en-${displayIdx}`}>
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
                  <span className="vs-idle">{lessonLoading ? 'Loading transcript…' : 'Press play, or tap the video.'}</span>
                )}
              </div>

              <button className="vs-arrow" onClick={() => goTo((cursorRef.current >= 0 ? cursorRef.current : navBase) + 1)} disabled={navBase >= lines.length - 1} aria-label="Next sentence" title="Next (→)"><Icon name="next" /></button>

              {pop && (
                <div className="vs-pop" style={{ left: pop.left, top: pop.top }} role="dialog">
                  {pop.hard && <img className="vs-pop-idea" src="/images/mascot-idea.png" alt="" />}
                  <button className="vs-pop-x" onClick={() => setPop(null)} aria-label="Close"><Icon name="close" /></button>
                  <div className={`vs-pop-word ${pop.hard ? popClass(pop.kind) : ''}`}>{pop.text}</div>
                  {pop.entry ? (
                    <>
                      <div className="vs-pop-ar" dir="rtl">{pop.entry.ar}</div>
                      {pop.entry.note && <div className="vs-pop-note" dir="rtl">{pop.entry.note}</div>}
                    </>
                  ) : (
                    <div className="vs-pop-none" dir="rtl">لا يوجد معنى محفوظ لهذه الكلمة.</div>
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
                  <div className="vs-line-anim" key={`ar-${displayIdx}`}>
                    {arSegs.map((s, i) => (s.kind ? <mark key={i} className={popClass(s.kind)}>{s.text}</mark> : <span key={i}>{s.text}</span>))}
                    {line.note && !hiddenAr && <div className="vs-note">{line.note}</div>}
                  </div>
                ) : isSilent ? null : (
                  <span className="vs-idle">الترجمة العربية تظهر هنا</span>
                )}
              </div>
            </section>

            {/* سطر الحالة: المصدر أو الاستئناف */}
            <div className="vs-status">
              {canResume && (
                <button className="vs-pill pink" onClick={() => playLine(savedLastIdx)} dir="rtl">
                  أكمل من السطر #{savedLastIdx + 1} ↵
                </button>
              )}
              <p className="vs-credit">
                {current.credit}
                {' · '}
                <a href={`https://www.youtube.com/watch?v=${current.ytId}`} target="_blank" rel="noreferrer">Watch on YouTube ↗</a>
              </p>
            </div>
          </div>

          {/* الحافة اليمنى: التفاعل والمحتوى */}
          <aside className="vs-rail vs-rail-right" aria-label="Playback and subtitle controls">
            <button className={`vs-tool ${showEn ? 'on' : ''}`} onClick={() => setShowEn((v) => !v)} title="English subtitles">
              <Icon name={showEn ? 'eye' : 'eye-off'} /><span>EN</span>
            </button>
            <button className={`vs-tool ${showAr ? 'on' : ''}`} onClick={() => setShowAr((v) => !v)} title="Arabic subtitles">
              <Icon name={showAr ? 'eye' : 'eye-off'} /><span>AR</span>
            </button>
            <button className="vs-tool on" onClick={cycleSpeed} title="Speed">
              <b>{speed}x</b><span>Speed</span>
            </button>
            <button className={`vs-tool ${loopIdx != null ? 'on' : ''}`} onClick={toggleLoop} disabled={navBase < 0 && loopIdx == null} title="Loop this sentence (L)">
              <Icon name="loop" /><span>Loop</span>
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
              <div className="vs-lib-title">
                <img src="/images/prop-clapper.png" alt="" />
                <div>
                  <h2>Library</h2>
                  <p className="vs-lib-sub" dir="rtl">اختر فيديو وابدأ التكرار جملة بجملة</p>
                </div>
              </div>
              <button className="vs-surprise" onClick={surpriseVideo} title="Pick a random video">
                <Icon name="shuffle" /> Surprise me
              </button>
            </div>

            <div className="vs-filters">
              <div className="vs-toolbar">
                <div className="vs-search-wrap">
                  <span className="vs-search-ico"><Icon name="search" /></span>
                  <input
                    className="vs-search"
                    type="search"
                    placeholder="Search by title, topic, tag or channel…"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value)
                      setLimit(12)
                    }}
                  />
                </div>
                <button
                  type="button"
                  className={`vs-fav-toggle ${statusFilter === 'fav' ? 'on' : ''}`}
                  onClick={() => { setStatusFilter((s) => (s === 'fav' ? 'all' : 'fav')); setLimit(12) }}
                >
                  <Icon name={statusFilter === 'fav' ? 'heart-fill' : 'heart'} />
                  <span>Favorites</span>
                  {favs.size > 0 && <b>{favs.size}</b>}
                </button>
                <label className="vs-sort">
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

              <div className="vs-cats">
                <button className={`vs-cat ${cat === 'all' ? 'on' : ''}`} onClick={() => { setCat('all'); setLimit(12) }}>All</button>
                {cats.map((c) => (
                  <button key={c} className={`vs-cat ${cat === c ? 'on' : ''}`} onClick={() => { setCat(c); setLimit(12) }}>
                    <img src={`/images/${categoryOf(c).icon}`} alt="" />
                    {categoryOf(c).label}
                  </button>
                ))}
              </div>

              <div className="vs-filter-grid">
                <div className="vs-fgroup">
                  <span className="vs-fl">Level</span>
                  <div className="vs-fchips">
                    {['all', 'easy', 'medium', 'hard'].map((d) => (
                      <button key={d} className={`vs-chip ${diff === d ? 'on' : ''}`} onClick={() => { setDiff(d); setLimit(12) }}>{d === 'all' ? 'Any' : d}</button>
                    ))}
                  </div>
                </div>

                <div className="vs-fgroup">
                  <span className="vs-fl">Length</span>
                  <div className="vs-fchips">
                    {['all', 'short', 'medium', 'long', 'too-long'].map((d) => (
                      <button key={d} className={`vs-chip ${len === d ? 'on' : ''}`} onClick={() => { setLen(d); setLimit(12) }}>{d === 'all' ? 'Any' : d === 'too-long' ? 'Too long' : d}</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="vs-lib-bar">
              <p className="vs-count">{shown.length} of {videos.length} videos</p>
              {hasActiveFilter && (
                <button className="vs-reset" onClick={resetFilters}>Reset filters</button>
              )}
            </div>

            <VideoCardsGrid items={visibleCards} currentId={current ? current.id : ''} progress={progress} favs={favs} onSelect={onSelectCard} onToggleFav={toggleFav} />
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

      {(drawer || linesDrawer) && <div className="vs-scrim" onClick={() => { setDrawer(false); setLinesDrawer(false) }} />}
      <aside className={`vs-drawer vs-script-drawer ${linesDrawer ? 'open' : ''}`} aria-hidden={!linesDrawer}>
        <div className="vs-drawer-head">
          <div>
            <h2>Transcript</h2>
            <small>{lines.length} sentences · tap any line to jump</small>
          </div>
          <button className="vs-pop-x" onClick={() => setLinesDrawer(false)} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="vs-script-list">
          {linesDrawer && lines.map((ln, idx) => (
            <button
              key={idx}
              type="button"
              className={`vs-script-row ${displayIdx === idx ? 'on' : ''}`}
              onClick={() => {
                playLine(idx)
                setLinesDrawer(false)
              }}
            >
              <span className="vs-script-meta">
                <b>#{idx + 1}</b>
                <span>{fmtTime(ln.start)}</span>
                {ln.speaker && <em>{ln.speaker}</em>}
              </span>
              <span className="vs-script-en">{ln.en}</span>
              {ln.ar && <span className="vs-script-ar" dir="rtl">{ln.ar}</span>}
            </button>
          ))}
        </div>
      </aside>
      <aside className={`vs-drawer ${drawer ? 'open' : ''}`} aria-hidden={!drawer}>
        <div className="vs-drawer-head">
          <img src="/images/mascot-notebook.png" alt="" />
          <div>
            <h2>My words</h2>
            <small>{myWords.length} saved · <Link to="/my-words" onClick={() => setDrawer(false)} style={{ color: 'var(--yellow)' }}>Open full page →</Link></small>
          </div>
          <button className="vs-pop-x" onClick={() => setDrawer(false)} aria-label="Close"><Icon name="close" /></button>
        </div>
        {!drawer ? null : myWords.length === 0 ? (
          <p className="vs-drawer-empty" dir="rtl">قائمتك فارغة. اضغط على أي كلمة في الترجمة ثم «Add to my words».</p>
        ) : (
          <div className="vs-drawer-list">
            {myWords.map((w, idx) => (
              <div className="vs-saved" key={w.id || `${w.en}-${w.at || w.ts || idx}`}>
                <div className="vs-saved-top">
                  <b className={w.hard ? popClass(w.kind) : ''}>{w.en}</b>
                  <span dir="rtl">{w.ar}</span>
                </div>
                {w.sentence && <p>{w.sentence}</p>}
                <div className="vs-saved-actions">
                  {canJumpToWord(w) && (
                    <button className="vs-pill" onClick={() => jumpTo(w)}><img src="/images/prop-play.png" alt="" /> Play the moment</button>
                  )}
                  <button className="vs-pill" onClick={() => hear(w.en)}><Icon name="speaker" /></button>
                  <button className="vs-pill ghost" onClick={() => removeWord(w)}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </main>
  )
}
