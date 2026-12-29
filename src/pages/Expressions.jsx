import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EXPRESSIONS, EXP_TYPES, EXP_VIBES, getExpressionOfTheDay, typeLabel, vibeLabel } from '../data/expressions.js'
import { speakWord } from '../data/vocabulary.js'
import './Expressions.css'

const FAVS_KEY = 'sayit-expressions-favs'
const MY_WORDS_KEY = 'sayit-my-words'

function loadList(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key))
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

function saveList(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val))
  } catch {
    /* ignore */
  }
}

function SpeakIcon({ size = 18 }) {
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

function HeartIcon({ filled }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.3l7.8-7.8 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

export default function Expressions() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawType = searchParams.get('type')
  const type = EXP_TYPES.some((t) => t.id === rawType) ? rawType : 'all'
  const rawVibe = searchParams.get('vibe')
  const vibe = EXP_VIBES.some((v) => v.id === rawVibe) ? rawVibe : 'all'
  const favOnly = searchParams.get('favs') === '1'
  const activeSlug = searchParams.get('open') || null

  const updateParams = (patch, push = false) => {
    const next = new URLSearchParams(searchParams)
    for (const [k, v] of Object.entries(patch)) {
      if (!v || v === 'all' || v === '0') {
        next.delete(k)
      } else {
        next.set(k, String(v))
      }
    }
    setSearchParams(next, { replace: !push })
  }

  const setType = (nextType) => updateParams({ type: nextType, favs: '0' }, false)
  const setVibe = (nextVibe) => updateParams({ vibe: nextVibe }, false)
  const setFavOnly = (updater) => {
    const val = typeof updater === 'function' ? updater(favOnly) : Boolean(updater)
    updateParams({ favs: val ? '1' : '0' }, false)
  }
  const setActiveSlug = (slug) => updateParams({ open: slug || '' }, Boolean(slug) !== Boolean(activeSlug))

  const [query, setQuery] = useState('')
  const [favs, setFavs] = useState(() => loadList(FAVS_KEY))
  const [myWords, setMyWords] = useState(() => loadList(MY_WORDS_KEY))
  const [copiedSlug, setCopiedSlug] = useState('')

  useEffect(() => {
    const refresh = () => {
      setFavs(loadList(FAVS_KEY))
      setMyWords(loadList(MY_WORDS_KEY))
    }
    const refreshWords = () => setMyWords(loadList(MY_WORDS_KEY))
    window.addEventListener('sayit:synced', refresh)
    window.addEventListener('sayit:words', refreshWords)
    return () => {
      window.removeEventListener('sayit:synced', refresh)
      window.removeEventListener('sayit:words', refreshWords)
    }
  }, [])

  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel()
      } catch {
        /* ignore */
      }
    }
  }, [activeSlug])

  useEffect(() => saveList(FAVS_KEY, favs), [favs])

  const toggleFav = (slug) =>
    setFavs((f) => (f.includes(slug) ? f.filter((x) => x !== slug) : [...f, slug]))

  const isSavedInMyWords = (enText) => {
    const lw = String(enText || '').trim().toLowerCase()
    return Boolean(lw) && myWords.some((w) => String(w.en || '').trim().toLowerCase() === lw)
  }

  const saveExpressionToMyWords = (item) => {
    if (!item?.en) return
    const lw = item.en.trim().toLowerCase()
    setMyWords((prev) => {
      if (prev.some((w) => String(w.en || '').trim().toLowerCase() === lw)) {
        return prev
      }
      const entry = {
        id: `expressions:${item.slug}`,
        en: item.en,
        ar: item.ar || '',
        source: 'expressions',
        expSlug: item.slug,
        ...(item.example?.en ? { sentence: item.example.en } : {}),
        ...(item.example?.ar ? { sentenceAr: item.example.ar } : {}),
        videoTitle: `${typeLabel(item.type)}${item.author ? ` · ${item.author}` : ''}`,
        at: Date.now(),
      }
      const next = [entry, ...prev]
      saveList(MY_WORDS_KEY, next)
      window.dispatchEvent(new Event('sayit:words'))
      return next
    })
  }

  const copyExpression = async (item) => {
    try {
      await navigator.clipboard.writeText(`${item.en} — ${item.ar}`)
      setCopiedSlug(item.slug)
      setTimeout(() => setCopiedSlug((c) => (c === item.slug ? '' : c)), 1800)
    } catch {
      /* ignore */
    }
  }

  const counts = useMemo(() => {
    const m = { all: EXPRESSIONS.length, idiom: 0, proverb: 0, quote: 0 }
    EXPRESSIONS.forEach((x) => {
      if (m[x.type] != null) m[x.type]++
    })
    return m
  }, [])

  const q = query.trim().toLowerCase()
  const list = useMemo(
    () =>
      EXPRESSIONS.filter((item) => {
        if (favOnly && !favs.includes(item.slug)) return false
        if (!favOnly && type !== 'all' && item.type !== type) return false
        if (vibe !== 'all' && item.vibe !== vibe) return false
        if (!q) return true
        return (
          item.en.toLowerCase().includes(q) ||
          item.ar.includes(q) ||
          (item.literalAr || '').includes(q) ||
          (item.whenAr || '').includes(q) ||
          (item.arabicEq || '').includes(q) ||
          (item.author || '').toLowerCase().includes(q) ||
          (item.example?.en || '').toLowerCase().includes(q) ||
          (item.example?.ar || '').includes(q)
        )
      }),
    [favOnly, favs, type, vibe, q],
  )

  const daily = getExpressionOfTheDay()
  const hasFilter = favOnly || type !== 'all' || vibe !== 'all' || Boolean(q)
  const listIdx = activeSlug ? list.findIndex((x) => x.slug === activeSlug) : -1
  const activeItem =
    listIdx >= 0 ? list[listIdx] : activeSlug ? EXPRESSIONS.find((x) => x.slug === activeSlug) || null : null
  const navDeck = listIdx >= 0 ? list : EXPRESSIONS
  const navIdx = activeItem ? navDeck.findIndex((x) => x.slug === activeItem.slug) : -1

  const hasActiveModal = Boolean(activeItem)

  useEffect(() => {
    if (!hasActiveModal) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [hasActiveModal])

  // Close modal with Escape & navigate with arrows
  useEffect(() => {
    if (!hasActiveModal) return undefined
    const goOpen = (slug) => {
      const next = new URLSearchParams(searchParams)
      if (!slug) next.delete('open')
      else next.set('open', slug)
      setSearchParams(next, { replace: true })
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        goOpen('')
      } else if (e.key === 'ArrowRight' && navIdx >= 0 && navIdx < navDeck.length - 1) {
        goOpen(navDeck[navIdx + 1].slug)
      } else if (e.key === 'ArrowLeft' && navIdx > 0) {
        goOpen(navDeck[navIdx - 1].slug)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hasActiveModal, navIdx, navDeck, searchParams, setSearchParams])

  const resetFilters = () => {
    updateParams({ type: 'all', vibe: 'all', favs: '0' }, false)
    setQuery('')
  }

  return (
    <main className="page grid-bg ex-page">
      <header className="page-head fade-up ex-hero-head">
        <img className="ex-mascot-head" src="/images/mascot-leaning.png" alt="" draggable="false" />
        <div className="label">speak like a native</div>
        <h1 className="title-xl">Expressions</h1>
        <p className="ar-sub" dir="rtl">اضغط على أي تعبير أو مثل أو اقتباس لتعرف معناه الحقيقي، ترجمته الحرفية، ومتى تستخدمه.</p>
      </header>

      {/* Sleek Editorial Pick of the Day */}
      {daily && (
        <section
          className="ex-daily"
          onClick={() => setActiveSlug(daily.slug)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setActiveSlug(daily.slug)
            }
          }}
        >
          <span className="ex-daily-mark" aria-hidden="true">“</span>
          <div className="ex-daily-body">
            <div className="ex-daily-meta">
              <span className="ex-daily-tag">★ Pick of the Day</span>
              <span className={`ex-type-pill ${daily.type}`}>{typeLabel(daily.type)}</span>
              {daily.vibe && <span className="ex-vibe-pill">{vibeLabel(daily.vibe)}</span>}
              {daily.author && <span className="ex-daily-author">— {daily.author}</span>}
            </div>
            <p className="ex-daily-en">{daily.en}</p>
            <p className="ex-daily-ar" dir="rtl">{daily.ar}</p>
          </div>
          <div className="ex-daily-actions" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ex-ico-btn" onClick={() => speakWord(daily.en)} title="Hear">
              <SpeakIcon />
            </button>
            <button type="button" className="ex-open-pill" onClick={() => setActiveSlug(daily.slug)}>
              Details →
            </button>
          </div>
        </section>
      )}

      {/* Main Gallery Shell */}
      <section className="ex-shell">
        {/* Editorial Underline Type Tabs (All / Idioms / Proverbs / Quotes) */}
        <div className="ex-tabs" role="tablist">
          {EXP_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`ex-tab type-${t.id} ${type === t.id && !favOnly ? 'on' : ''}`}
              onClick={() => setType(t.id)}
            >
              <span>{t.label}</span>
              <b>{counts[t.id] ?? 0}</b>
            </button>
          ))}
        </div>

        <div className="ex-toolbar">
          <div className="ex-search-wrap">
            <span className="ex-search-ico"><SearchIcon /></span>
            <input
              className="ex-search"
              type="search"
              placeholder="Search idiom, proverb, quote, or meaning… ابحث هنا"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button
            type="button"
            className={`ex-fav-toggle ${favOnly ? 'on' : ''}`}
            onClick={() => setFavOnly((v) => !v)}
          >
            <HeartIcon filled={favOnly} />
            <span>Favorites</span>
            {favs.length > 0 && <b>{favs.length}</b>}
          </button>
        </div>

        <div className="ex-vibes-row" role="group" aria-label="Filter by vibe">
          <span className="ex-vibe-label">Vibe</span>
          {EXP_VIBES.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`ex-vibe-chip ${vibe === v.id ? 'on' : ''}`}
              onClick={() => setVibe(v.id)}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="ex-meta-bar">
          <p className="ex-count">{list.length} of {EXPRESSIONS.length} expressions</p>
          {hasFilter && (
            <button type="button" className="ex-reset" onClick={resetFilters}>Reset filters</button>
          )}
        </div>

        {list.length === 0 ? (
          <p className="ex-empty" dir="rtl">لا توجد تعابير تطابق هذا الفلتر حالياً.</p>
        ) : (
          <div className="ex-grid">
            {list.map((item) => {
              const isFav = favs.includes(item.slug)
              return (
                <article
                  className={`ex-card type-${item.type}`}
                  key={item.slug}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveSlug(item.slug)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setActiveSlug(item.slug)
                    }
                  }}
                >
                  <div className="ex-card-top">
                    <div className="ex-daily-meta">
                      <span className={`ex-type-pill ${item.type}`}>{typeLabel(item.type)}</span>
                      {item.vibe && <span className="ex-vibe-pill">{vibeLabel(item.vibe)}</span>}
                    </div>
                    <div className="ex-card-icons" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className={`ex-ico-btn fav ${isFav ? 'on' : ''}`}
                        onClick={() => toggleFav(item.slug)}
                        aria-label="Toggle favorite"
                        title="Favorite"
                      >
                        <HeartIcon filled={isFav} />
                      </button>
                      <button
                        type="button"
                        className="ex-ico-btn"
                        onClick={() => speakWord(item.en)}
                        aria-label="Hear"
                        title="Hear"
                      >
                        <SpeakIcon />
                      </button>
                    </div>
                  </div>

                  <div className="ex-card-body">
                    <h2 className="ex-en">{item.en}</h2>
                    {item.author && <div className="ex-author">— {item.author}</div>}
                    <p className="ex-ar" dir="rtl">{item.ar}</p>
                    <p className="ex-lit-line" dir="rtl">
                      <span>حرفياً:</span> {item.literalAr}
                    </p>
                  </div>

                  <div className="ex-card-foot">
                    <span className="ex-tap-hint" dir="rtl">متى يُستخدم + مثال بالصوت</span>
                    <span className="ex-more-arrow">Open →</span>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Clean Focused Detail Modal */}
      {activeItem && (
        <div className="ex-modal-scrim" onClick={() => setActiveSlug(null)}>
          <div className={`ex-modal type-${activeItem.type}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="ex-modal-top">
              <div className="ex-daily-meta">
                <span className={`ex-type-pill ${activeItem.type}`}>{typeLabel(activeItem.type)}</span>
                {activeItem.vibe && <span className="ex-vibe-pill">{vibeLabel(activeItem.vibe)}</span>}
                {activeItem.author && <span className="ex-daily-author">— {activeItem.author}</span>}
              </div>
              <div className="ex-card-icons">
                <button
                  type="button"
                  className={`ex-ico-btn fav ${favs.includes(activeItem.slug) ? 'on' : ''}`}
                  onClick={() => toggleFav(activeItem.slug)}
                  aria-label="Toggle favorite"
                >
                  <HeartIcon filled={favs.includes(activeItem.slug)} />
                </button>
                <button type="button" className="ex-ico-btn" onClick={() => setActiveSlug(null)} aria-label="Close">
                  <CloseIcon />
                </button>
              </div>
            </div>

            <div className="ex-modal-hero">
              <h2>“{activeItem.en}”</h2>
              <div className="ex-modal-audio">
                <button type="button" className="ex-hear-pill" onClick={() => speakWord(activeItem.en)}>
                  <SpeakIcon size={16} /> Hear
                </button>
                <button type="button" className="ex-slow-btn" onClick={() => speakWord(activeItem.en, 0.62)}>
                  Slow 0.7x
                </button>
                <button type="button" className="ex-copy-btn" onClick={() => copyExpression(activeItem)}>
                  {copiedSlug === activeItem.slug ? '✓ Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  className={`ex-save-mw ${isSavedInMyWords(activeItem.en) ? 'saved' : ''}`}
                  onClick={() => saveExpressionToMyWords(activeItem)}
                >
                  {isSavedInMyWords(activeItem.en) ? '✓ In My Words' : '+ My Words'}
                </button>
              </div>
            </div>

            <div className="ex-modal-sections" dir="rtl">
              <div className="ex-msec meaning">
                <small>المعنى المقصود</small>
                <p className="ex-msec-main">{activeItem.ar}</p>
                {activeItem.arabicEq && <span className="ex-ar-eq">المقابل بالعربي: {activeItem.arabicEq}</span>}
              </div>

              <div className="ex-msec literal">
                <small>الترجمة الحرفية</small>
                <p>{activeItem.literalAr}</p>
              </div>

              <div className="ex-msec when">
                <small>متى يُستخدم؟</small>
                <p>{activeItem.whenAr}</p>
              </div>

              {activeItem.example && (
                <div className="ex-msec example" dir="ltr">
                  <div className="ex-example-head">
                    <span>EXAMPLE IN CONTEXT</span>
                    <button type="button" className="ex-mini-hear" onClick={() => speakWord(activeItem.example.en)}>
                      <SpeakIcon size={14} /> Hear sentence
                    </button>
                  </div>
                  <p className="ex-example-en">{activeItem.example.en}</p>
                  <p className="ex-example-ar" dir="rtl">{activeItem.example.ar}</p>
                </div>
              )}
            </div>

            {navIdx >= 0 && navDeck.length > 1 && (
              <div className="ex-modal-nav">
                <button
                  type="button"
                  className="ex-nav-btn"
                  disabled={navIdx <= 0}
                  onClick={() => updateParams({ open: navDeck[navIdx - 1].slug }, false)}
                >
                  ← Previous
                </button>
                <span>{navIdx + 1} / {navDeck.length}</span>
                <button
                  type="button"
                  className="ex-nav-btn"
                  disabled={navIdx >= navDeck.length - 1}
                  onClick={() => updateParams({ open: navDeck[navIdx + 1].slug }, false)}
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
