import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { VIDEOS_INDEX as CURATED } from 'virtual:sayit-videos-index'
import { MUSIC_INDEX as MUSIC_TRACKS } from 'virtual:sayit-music-index'
import { SERIES_EPISODES } from '../data/series.js'
import { findMiniWordBySlug as findWordBySlug } from 'virtual:sayit-vocab-mini'
import { speakWord } from '../lib/speech.js'
import './MyWords.css'

const WORDS_KEY = 'sayit-my-words'

const SOURCE_TABS = [
  { id: 'all', label: 'All' },
  { id: 'reading', label: 'Reading' },
  { id: 'shadowing', label: 'Shadowing' },
  { id: 'music', label: 'Music' },
  { id: 'series', label: 'Series' },
  { id: 'vocabulary', label: 'Vocabulary', optional: true },
  { id: 'expressions', label: 'Expressions', optional: true },
]

const SOURCE_META = {
  reading: { label: 'Reading', cls: 'reading' },
  shadowing: { label: 'Shadowing', cls: 'shadowing' },
  music: { label: 'Music', cls: 'music' },
  series: { label: 'Series', cls: 'series' },
  vocabulary: { label: 'Vocabulary', cls: 'vocabulary' },
  expressions: { label: 'Expressions', cls: 'expressions' },
}

function loadWords() {
  try {
    const raw = JSON.parse(localStorage.getItem(WORDS_KEY))
    return Array.isArray(raw) ? raw.filter((w) => w && typeof w === 'object' && String(w.en || '').trim()) : []
  } catch {
    return []
  }
}

function saveWords(list) {
  try {
    localStorage.setItem(WORDS_KEY, JSON.stringify(list))
    window.dispatchEvent(new Event('sayit:words'))
  } catch {
    /* ignore */
  }
}

function shuffleList(arr) {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function SpeakIcon({ size = 17 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  )
}

export default function MyWords() {
  const navigate = useNavigate()
  const [words, setWords] = useState(loadWords)
  const [sourceFilter, setSourceFilter] = useState('all')
  const [query, setQuery] = useState('')

  // Flashcards quick review mode
  const [fcOpen, setFcOpen] = useState(false)
  const [fcDeck, setFcDeck] = useState([])
  const [fcIdx, setFcIdx] = useState(0)
  const [fcFlipped, setFcFlipped] = useState(false)

  const videoSet = useMemo(() => new Set(CURATED.map((v) => v.id)), [])
  const musicSet = useMemo(() => new Set(MUSIC_TRACKS.map((m) => m.id)), [])
  const seriesSet = useMemo(() => new Set(SERIES_EPISODES.map((e) => e.id)), [])

  useEffect(() => {
    const refresh = () => setWords(loadWords())
    window.addEventListener('sayit:synced', refresh)
    window.addEventListener('sayit:words', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener('sayit:synced', refresh)
      window.removeEventListener('sayit:words', refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  const enriched = useMemo(
    () =>
      words.map((w, idx) => {
        const rawSrc = String(w.source || '').toLowerCase()
        let src = ''
        if (SOURCE_META[rawSrc]) {
          src = rawSrc
        } else if (String(w.id || '').startsWith('reading:')) {
          src = 'reading'
        } else if (w.videoId) {
          if (musicSet.has(w.videoId)) src = 'music'
          else if (seriesSet.has(w.videoId)) src = 'series'
          else src = 'shadowing'
        } else {
          src = 'reading'
        }

        let momentTo = ''
        if (w.videoId) {
          const atParam = Number.isFinite(Number(w.start)) ? `&at=${Number(w.start)}` : ''
          if (videoSet.has(w.videoId)) {
            momentTo = `/shadowing?v=${encodeURIComponent(w.videoId)}${atParam}`
          } else if (musicSet.has(w.videoId)) {
            momentTo = `/music?t=${encodeURIComponent(w.videoId)}${atParam}`
          } else if (seriesSet.has(w.videoId)) {
            momentTo = `/series?ep=${encodeURIComponent(w.videoId)}${atParam}`
          }
        }

        const vocabEntry = findWordBySlug(String(w.en || '').trim().toLowerCase())
        const stableKey = w.id || `${src}:${w.en}:${w.at || w.ts || idx}`
        return {
          raw: w,
          key: stableKey,
          src,
          momentTo,
          vocabSlug: vocabEntry ? vocabEntry.slug : '',
        }
      }),
    [words, videoSet, musicSet, seriesSet],
  )

  const counts = useMemo(() => {
    const m = { all: enriched.length, reading: 0, shadowing: 0, music: 0, series: 0, vocabulary: 0, expressions: 0 }
    enriched.forEach((item) => {
      if (m[item.src] != null) m[item.src] += 1
    })
    return m
  }, [enriched])

  const needle = query.trim().toLowerCase()
  const filtered = useMemo(
    () =>
      enriched.filter((item) => {
        if (sourceFilter !== 'all' && item.src !== sourceFilter) return false
        if (!needle) return true
        const w = item.raw
        return (
          String(w.en || '').toLowerCase().includes(needle) ||
          String(w.ar || '').toLowerCase().includes(needle) ||
          String(w.sentence || '').toLowerCase().includes(needle) ||
          String(w.sentenceAr || '').toLowerCase().includes(needle) ||
          String(w.videoTitle || '').toLowerCase().includes(needle)
        )
      }),
    [enriched, sourceFilter, needle],
  )

  const removeOne = (targetRaw) => {
    setWords((prev) => {
      const next = prev.filter((w) => (targetRaw.id ? w.id !== targetRaw.id : w !== targetRaw))
      saveWords(next)
      return next
    })
    setFcDeck((prev) => prev.filter((item) => (targetRaw.id ? item.raw.id !== targetRaw.id : item.raw !== targetRaw)))
  }

  const startFlashcards = (shuffle = true) => {
    const base = filtered.length > 0 ? filtered : enriched
    if (!base.length) return
    setFcDeck(shuffle ? shuffleList(base) : base)
    setFcIdx(0)
    setFcFlipped(false)
    setFcOpen(true)
  }

  const closeFlashcards = () => {
    setFcOpen(false)
    setFcFlipped(false)
  }

  const activeFcCount = fcDeck.length
  const safeFcIdx = activeFcCount > 0 ? fcIdx % activeFcCount : 0
  const currentCard = fcOpen && activeFcCount > 0 ? fcDeck[safeFcIdx] : null

  useEffect(() => {
    if (!fcOpen || activeFcCount === 0) return undefined
    const onKey = (e) => {
      const t = e.target
      const tag = t && t.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return
      if (e.key === 'Escape') {
        setFcOpen(false)
        setFcFlipped(false)
      } else if (e.code === 'Space') {
        if (t && t.closest && t.closest('button, a, [role="button"]')) return
        e.preventDefault()
        setFcFlipped((f) => !f)
      } else if (e.key === 'ArrowRight') {
        setFcFlipped(false)
        setFcIdx((i) => (i + 1) % activeFcCount)
      } else if (e.key === 'ArrowLeft') {
        setFcFlipped(false)
        setFcIdx((i) => (i - 1 + activeFcCount) % activeFcCount)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fcOpen, activeFcCount])

  const hasFilter = sourceFilter !== 'all' || Boolean(needle)

  return (
    <main className="page grid-bg mw-page">
      <header className="page-head fade-up mw-head">
        <img className="mw-mascot" src="/images/mascot-notebook.png" alt="" draggable="false" />
        <div className="label">your personal word bank</div>
        <h1 className="title-xl">My <em>Words</em></h1>
        <p className="ar-sub" dir="rtl">
          كل الكلمات التي حفظتها من القراءة، الفيديوهات، الأغاني، والمسلسلات في مكان واحد — مع نطقها وجملتها الأصلية ومراجعة سريعة.
        </p>
      </header>

      {enriched.length === 0 ? (
        <section className="mw-empty-card">
          <img className="mw-empty-art" src="/images/prop-notebook.png" alt="" draggable="false" />
          <h2>No saved words yet</h2>
          <p dir="rtl">
            دفتر كلماتك فارغ حالياً. اضغط على أي كلمة أثناء مشاهدة الفيديوهات أو سماع الأغاني أو قراءة القصص ثم اختر{' '}
            <b>+ Save / Add to my words</b> لتظهر هنا تلقائياً!
          </p>
          <div className="mw-empty-links">
            <Link className="btn btn-pink" to="/reading">Reading Room →</Link>
            <Link className="btn btn-line" to="/shadowing">Video Shadowing</Link>
            <Link className="btn btn-line" to="/music">Music</Link>
          </div>
        </section>
      ) : (
        <section className="mw-shell">
          {/* Top toolbar: Search + Flashcards Quiz CTA */}
          <div className="mw-toolbar">
            <div className="mw-search-wrap">
              <span className="mw-search-ico"><SearchIcon /></span>
              <input
                type="search"
                className="mw-search"
                placeholder="Search word, Arabic meaning, or sentence… ابحث في كلماتك"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <button
              type="button"
              className={`mw-quiz-btn ${fcOpen ? 'on' : ''}`}
              onClick={() => (fcOpen ? closeFlashcards() : startFlashcards(true))}
              disabled={filtered.length === 0 && !fcOpen}
            >
              {fcOpen ? '← Back to Word List' : `⚡ Flashcards (${filtered.length || enriched.length})`}
            </button>
          </div>

          {/* Source Filter Tabs */}
          <div className="mw-sources" role="tablist" aria-label="Filter by source">
            {SOURCE_TABS.filter((t) => !t.optional || counts[t.id] > 0).map((t) => (
              <button
                key={t.id}
                type="button"
                className={`mw-src-chip src-${t.id} ${sourceFilter === t.id ? 'on' : ''}`}
                onClick={() => {
                  setSourceFilter(t.id)
                  if (fcOpen) setFcOpen(false)
                }}
              >
                <span>{t.label}</span>
                <b>{counts[t.id] ?? 0}</b>
              </button>
            ))}
          </div>

          {/* Flashcards Quick Review View */}
          {fcOpen && currentCard ? (
            <div className="mw-fc-wrap">
              <div className="mw-fc-top">
                <span className="mw-count">
                  Card {safeFcIdx + 1} / {activeFcCount}
                </span>
                <div className="mw-fc-top-btns">
                  <button
                    type="button"
                    className="mw-link-btn"
                    onClick={() => {
                      setFcDeck((d) => shuffleList(d))
                      setFcIdx(0)
                      setFcFlipped(false)
                    }}
                  >
                    Shuffle
                  </button>
                  <button type="button" className="mw-link-btn" onClick={closeFlashcards}>
                    Exit ✕
                  </button>
                </div>
              </div>

              <div className="mw-fc-progress" aria-hidden="true">
                <span style={{ width: `${((safeFcIdx + 1) / activeFcCount) * 100}%` }} />
              </div>

              <div
                className={`mw-fc-card ${fcFlipped ? 'flipped' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => setFcFlipped((f) => !f)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setFcFlipped((f) => !f)
                  }
                }}
              >
                <div className="mw-fc-head">
                  <div className="mw-badges">
                    <span className={`mw-src-badge ${currentCard.src}`}>
                      {SOURCE_META[currentCard.src]?.label || 'Saved'}
                    </span>
                    {currentCard.raw.kind === 'slang' && <span className="mw-slang-badge">Slang / Idiom</span>}
                  </div>
                  <div className="mw-card-icons" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="mw-ico-btn"
                      onClick={() => speakWord(currentCard.raw.en)}
                      title="Hear word"
                      aria-label={`Hear ${currentCard.raw.en}`}
                    >
                      <SpeakIcon />
                    </button>
                    <button
                      type="button"
                      className="mw-slow-btn"
                      onClick={() => speakWord(currentCard.raw.en, 0.62)}
                      title="Slow pronunciation"
                    >
                      0.7x
                    </button>
                  </div>
                </div>

                {!fcFlipped ? (
                  <div className="mw-fc-face front">
                    <h2 className="mw-fc-word">{currentCard.raw.en}</h2>
                    {currentCard.raw.videoTitle && (
                      <small className="mw-fc-origin">from {currentCard.raw.videoTitle}</small>
                    )}
                    <p className="mw-fc-hint" dir="rtl">اضغط على البطاقة (أو المسافة Space) لإظهار المعنى والسياق</p>
                  </div>
                ) : (
                  <div className="mw-fc-face back">
                    <div className="mw-fc-ar" dir="rtl">{currentCard.raw.ar || '—'}</div>
                    {currentCard.raw.sentence && (
                      <div className="mw-fc-context" onClick={(e) => e.stopPropagation()}>
                        <p className="mw-ctx-en">“{currentCard.raw.sentence}”</p>
                        {currentCard.raw.sentenceAr && (
                          <p className="mw-ctx-ar" dir="rtl">{currentCard.raw.sentenceAr}</p>
                        )}
                        <div className="mw-ctx-actions">
                          <button
                            type="button"
                            className="mw-pill"
                            onClick={() => speakWord(currentCard.raw.sentence)}
                          >
                            <SpeakIcon size={14} /> Hear sentence
                          </button>
                          {currentCard.momentTo && (
                            <button
                              type="button"
                              className="mw-pill yellow"
                              onClick={() => navigate(currentCard.momentTo)}
                            >
                              <img src="/images/prop-play.png" alt="" /> Play the moment
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="mw-fc-controls">
                <button
                  type="button"
                  className="mw-nav-btn ghost"
                  onClick={() => {
                    setFcFlipped(false)
                    setFcIdx((i) => (i - 1 + activeFcCount) % activeFcCount)
                  }}
                >
                  ← Prev
                </button>
                <button type="button" className="mw-nav-btn" onClick={() => setFcFlipped((f) => !f)}>
                  {fcFlipped ? 'Show word' : 'Flip card'}
                </button>
                <button
                  type="button"
                  className="mw-nav-btn yellow"
                  onClick={() => {
                    setFcFlipped(false)
                    setFcIdx((i) => (i + 1) % activeFcCount)
                  }}
                >
                  Next →
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mw-meta-bar">
                <p className="mw-count">
                  Showing {filtered.length} of {enriched.length} saved {enriched.length === 1 ? 'word' : 'words'}
                </p>
                {hasFilter && (
                  <button
                    type="button"
                    className="mw-link-btn"
                    onClick={() => {
                      setSourceFilter('all')
                      setQuery('')
                    }}
                  >
                    Reset filters
                  </button>
                )}
              </div>

              {filtered.length === 0 ? (
                <p className="mw-empty-filter" dir="rtl">لا توجد كلمات محفوظة تطابق هذا البحث أو الفلتر.</p>
              ) : (
                <div className="mw-grid">
                  {filtered.map((item) => {
                    const { raw: w, key, src, momentTo, vocabSlug } = item
                    return (
                      <article key={key} className={`mw-card src-${src}`}>
                        <div className="mw-card-top">
                          <div className="mw-badges">
                            <span className={`mw-src-badge ${src}`}>
                              {SOURCE_META[src]?.label || 'Saved'}
                            </span>
                            {w.kind === 'slang' && <span className="mw-slang-badge">Slang</span>}
                          </div>

                          <div className="mw-card-icons">
                            <button
                              type="button"
                              className="mw-ico-btn"
                              onClick={() => speakWord(w.en)}
                              title="Hear word"
                              aria-label={`Hear ${w.en}`}
                            >
                              <SpeakIcon />
                            </button>
                            <button
                              type="button"
                              className="mw-slow-btn"
                              onClick={() => speakWord(w.en, 0.62)}
                              title="Slow 0.7x"
                            >
                              0.7x
                            </button>
                            <button
                              type="button"
                              className="mw-del-btn"
                              onClick={() => removeOne(w)}
                              title="Remove from My Words"
                              aria-label={`Remove ${w.en}`}
                            >
                              ✕
                            </button>
                          </div>
                        </div>

                        <div className="mw-word-main">
                          <h2 className={`mw-word ${w.kind === 'slang' ? 'slang' : ''}`}>{w.en}</h2>
                          {w.ar && <p className="mw-ar" dir="rtl">{w.ar}</p>}
                        </div>

                        {w.sentence && (
                          <div className="mw-context">
                            <p className="mw-ctx-en">“{w.sentence}”</p>
                            {w.sentenceAr && <p className="mw-ctx-ar" dir="rtl">{w.sentenceAr}</p>}
                            <button
                              type="button"
                              className="mw-hear-line"
                              onClick={() => speakWord(w.sentence)}
                            >
                              <SpeakIcon size={13} /> Hear sentence
                            </button>
                          </div>
                        )}

                        <div className="mw-card-foot">
                          <div className="mw-foot-left">
                            {momentTo ? (
                              <button
                                type="button"
                                className="mw-pill yellow"
                                onClick={() => navigate(momentTo)}
                              >
                                <img src="/images/prop-play.png" alt="" /> Play the moment
                              </button>
                            ) : src === 'reading' ? (
                              <Link
                                className="mw-pill ghost"
                                to={w.storyId ? `/reading?id=${encodeURIComponent(w.storyId)}` : '/reading'}
                              >
                                {w.storyId ? 'Open Story →' : 'Reading Room →'}
                              </Link>
                            ) : src === 'expressions' ? (
                              <Link
                                className="mw-pill ghost"
                                to={w.expSlug ? `/expressions?open=${encodeURIComponent(w.expSlug)}` : '/expressions'}
                              >
                                {w.expSlug ? 'Open Expression →' : 'Expressions →'}
                              </Link>
                            ) : null}

                            {vocabSlug && (
                              <Link className="mw-pill ghost" to={`/vocabulary/${vocabSlug}`}>
                                Word details ↗
                              </Link>
                            )}
                          </div>

                          {w.videoTitle && <small className="mw-source-title">{w.videoTitle}</small>}
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  )
}
