import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  READINGS,
  READING_LEVELS,
  getCachedReading,
  loadReadingById,
  READING_TYPES,
  READING_WORD_DICT,
  readingTypeLabel,
} from '../data/reading.js'
import { VOCAB_MINI as VOCAB_WORDS } from 'virtual:sayit-vocab-mini'
import './Reading.css'

const FAVS_KEY = 'sayit-reading-favs'
const DONE_KEY = 'sayit-reading-done'
const MY_WORDS_KEY = 'sayit-my-words'
const THEME_KEY = 'sayit-reading-theme'
const SIZE_KEY = 'sayit-reading-fontsize'
const HL_KEY = 'sayit-reading-highlights-v1'

function loadStoryHighlights(storyId) {
  try {
    const all = JSON.parse(localStorage.getItem(HL_KEY) || '{}')
    const entry = all?.[storyId]
    return {
      added: entry && typeof entry.added === 'object' && entry.added ? entry.added : {},
      removed: Array.isArray(entry?.removed) ? entry.removed : [],
    }
  } catch {
    return { added: {}, removed: [] }
  }
}

function saveStoryHighlights(storyId, state) {
  try {
    const all = JSON.parse(localStorage.getItem(HL_KEY) || '{}')
    all[storyId] = state
    localStorage.setItem(HL_KEY, JSON.stringify(all))
  } catch { /* ignore */ }
}

const SPEEDS = [0.75, 0.9, 1.0, 1.15]
const FONT_SIZES = [1.08, 1.22, 1.36, 1.5]
const THEMES = [
  { id: 'midnight', label: 'Midnight', swatch: '#14141a' },
  { id: 'sepia', label: 'Sepia', swatch: '#f3ead6' },
  { id: 'ivory', label: 'Ivory', swatch: '#faf9f5' },
]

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
  } catch { /* ignore */ }
}

function loadPref(key, fallback) {
  try {
    const v = localStorage.getItem(key)
    return v ?? fallback
  } catch {
    return fallback
  }
}

function speakReadingWord(text, lang = 'en-US', customRate = null) {
  if (typeof window === 'undefined' || !window.speechSynthesis || !text) return
  try {
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang
    const savedRate = Number(localStorage.getItem('sayit-voice-rate')) || 0.95
    u.rate = customRate || savedRate
    const voices = window.speechSynthesis.getVoices() || []
    const match =
      voices.find((v) => v.lang?.toLowerCase() === lang.toLowerCase()) ||
      voices.find((v) => v.lang?.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()))
    if (match) u.voice = match
    window.speechSynthesis.speak(u)
  } catch { /* ignore */ }
}

function cleanWord(token) {
  return String(token || '')
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/^[^a-zA-Z\u00C0-\u017F]+|[^a-zA-Z\u00C0-\u017F]+$/g, '')
    .toLowerCase()
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function buildTimedParagraphs(story, accentKey = null) {
  if (!story) return []
  const rawParagraphs = Array.isArray(story.paragraphs)
    ? story.paragraphs
    : [{ ar: story.sentences?.map((s) => s.ar).filter(Boolean).join(' ') || '', sentences: story.sentences || [] }]

  const accentTimings = accentKey && story.accents?.[accentKey]?.timings
    ? story.accents[accentKey].timings
    : null

  // Index multi-word phrasal verbs and fixed idioms (story.phrases) by first word
  // for O(N) single-click grouping (just like hyphenated words such as "middle-sized").
  const phraseByFirst = new Map()
  if (story.phrases && typeof story.phrases === 'object') {
    const entries = Object.entries(story.phrases)
      .map(([rawKey, val]) => {
        const key = String(rawKey || '')
          .toLowerCase()
          .replace(/[\u2018\u2019]/g, "'")
          .replace(/\s+/g, ' ')
          .trim()
        const parts = key.split(' ').filter(Boolean)
        const ar = typeof val === 'string' ? val : String(val?.ar || '')
        const note = typeof val === 'string' ? '' : String(val?.note || '')
        return { key, parts, ar, note }
      })
      .filter((p) => p.parts.length >= 2 && p.parts.length <= 5 && p.ar)
      .sort((a, b) => b.parts.length - a.parts.length)
    for (const p of entries) {
      const first = p.parts[0]
      if (!phraseByFirst.has(first)) phraseByFirst.set(first, [])
      phraseByFirst.get(first).push(p)
    }
  }

  return rawParagraphs.map((para, pIdx) => {
    const words = []
    let pStart = Infinity
    let pEnd = 0
    ;(para.sentences || []).forEach((sent, sIdx) => {
      if (!sent || typeof sent.en !== 'string') return
      const tokens = sent.en.split(/\s+/).filter(Boolean)
      const override = accentTimings?.[pIdx]?.[sIdx]
      const start = Number(override?.start ?? sent.start) || 0
      const end = Number(override?.end ?? sent.end) || start + tokens.length * 0.42
      if (start < pStart) pStart = start
      if (end > pEnd) pEnd = end
      const span = Math.max(0.05, end - start)

      const weights = tokens.map((tok) => {
        const len = Math.max(2, tok.replace(/[^a-zA-Zé]/g, '').length)
        const pauseBonus = /[,;:—]["”’'\)\]]*$/.test(tok)
          ? 2.6
          : /[.!?]["”’'\)\]]*$/.test(tok)
            ? 3.8
            : 0
        return len + pauseBonus
      })
      const totalWeight = weights.reduce((a, b) => a + b, 0) || 1

      let cursor = start
      const sentWords = tokens.map((tok, wIdx) => {
        const dur = (weights[wIdx] / totalWeight) * span
        const wStart = cursor
        const wEnd = wIdx === tokens.length - 1 ? end : cursor + dur
        cursor = wEnd
        const localContext = tokens
          .slice(Math.max(0, wIdx - 3), Math.min(tokens.length, wIdx + 4))
          .join(' ')
        return {
          id: `${pIdx}-${sIdx}-${wIdx}`,
          raw: tok,
          clean: cleanWord(tok),
          start: wStart,
          end: wEnd,
          sentStart: start,
          sentEn: sent.en,
          localContext,
        }
      })

      if (phraseByFirst.size === 0) {
        words.push(...sentWords)
      } else {
        let i = 0
        while (i < sentWords.length) {
          let matched = null
          const firstKey = sentWords[i].clean.replace(/[\u2018\u2019]/g, "'")
          const candidates = phraseByFirst.get(firstKey) || []
          for (const pEntry of candidates) {
            const len = pEntry.parts.length
            if (i + len > sentWords.length) continue
            let ok = true
            for (let k = 0; k < len; k++) {
              const sw = sentWords[i + k]
              const cNorm = sw.clean.replace(/[\u2018\u2019]/g, "'")
              if (cNorm !== pEntry.parts[k]) {
                ok = false
                break
              }
              if (k < len - 1 && /[,;:.!?—]["”’'\)\]]*$/.test(sw.raw)) {
                ok = false
                break
              }
            }
            if (ok) {
              matched = pEntry
              break
            }
          }
          if (matched) {
            const len = matched.parts.length
            const slice = sentWords.slice(i, i + len)
            const first = slice[0]
            const last = slice[len - 1]
            words.push({
              id: first.id,
              raw: slice.map((x) => x.raw).join(' '),
              clean: matched.key,
              start: first.start,
              end: last.end,
              sentStart: first.sentStart,
              sentEn: first.sentEn,
              localContext: first.localContext,
              isPhrase: true,
              phraseAr: matched.ar,
              phraseNote: matched.note,
            })
            i += len
          } else {
            words.push(sentWords[i])
            i += 1
          }
        }
      }
    })
    return {
      pIdx,
      ar: para.ar || '',
      plate: para.plate || null,
      start: pStart === Infinity ? 0 : pStart,
      end: pEnd,
      sentencesMeta: (para.sentences || []).map((sent, sIdx) => {
        const override = accentTimings?.[pIdx]?.[sIdx]
        return {
          sIdx,
          start: Number(override?.start ?? sent.start) || 0,
          end: Number(override?.end ?? sent.end) || 0,
        }
      }),
      words,
    }
  })
}

function mergeBookMeta(chapters) {
  const merged = {}
  for (const ch of chapters) {
    if (!ch?.book) continue
    for (const [k, v] of Object.entries(ch.book)) {
      if (v !== undefined && v !== null && v !== '' && !merged[k]) {
        merged[k] = v
      }
    }
  }
  if (!merged.cover && chapters[0]?.cover) merged.cover = chapters[0].cover
  return merged
}

function sortBookChapters(list) {
  return [...list].sort((a, b) => {
    const ma = parseChapterMeta(a, 0)
    const mb = parseChapterMeta(b, 0)
    if (ma.storyNum !== mb.storyNum) return ma.storyNum - mb.storyNum
    return (a.chapterNumber || 0) - (b.chapterNumber || 0)
  })
}

export default function Reading() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [type, setType] = useState('all')
  const [level, setLevel] = useState('All')
  const [query, setQuery] = useState('')
  const [onlyFavs, setOnlyFavs] = useState(false)
  const [favs, setFavs] = useState(() => loadList(FAVS_KEY))
  const [doneIds, setDoneIds] = useState(() => loadList(DONE_KEY))
  const [myWords, setMyWords] = useState(() => loadList(MY_WORDS_KEY))

  const activeId = searchParams.get('id') || null
  const activeBookId = searchParams.get('book') || null
  const activeStoryKey = searchParams.get('story') || null
  const urlBookFilter = searchParams.get('filter') || null

  const activeStory = useMemo(
    () => (activeId ? READINGS.find((r) => r.id === activeId) || null : null),
    [activeId]
  )

  const [, setReadTick] = useState(0)
  const fullStory = activeStory ? getCachedReading(activeStory.id) : null
  useEffect(() => {
    if (!activeStory || getCachedReading(activeStory.id)) return undefined
    let cancelled = false
    loadReadingById(activeStory.id)
      .catch(() => null)
      .then(() => { if (!cancelled) setReadTick((n) => n + 1) })
    return () => { cancelled = true }
  }, [activeStory])

  const activeBookGroup = useMemo(() => {
    if (!activeBookId) return null
    const chapters = sortBookChapters(
      READINGS.filter((r) => r.book?.id === activeBookId)
    )
    if (!chapters.length) return null
    return { book: mergeBookMeta(chapters), chapters }
  }, [activeBookId])

  const storyBookChapters = useMemo(() => {
    if (!activeStory?.book?.id) return []
    const allInBook = sortBookChapters(
      READINGS.filter((r) => r.book?.id === activeStory.book.id)
    )
    const activeMeta = parseChapterMeta(activeStory, 0)
    const sameStory = allInBook.filter((c, i) => parseChapterMeta(c, i).storyKey === activeMeta.storyKey)
    return sameStory.length ? sameStory : allInBook
  }, [activeStory])

  useEffect(() => {
    const refresh = () => {
      setFavs(loadList(FAVS_KEY))
      setDoneIds(loadList(DONE_KEY))
      setMyWords(loadList(MY_WORDS_KEY))
    }
    window.addEventListener('sayit:synced', refresh)
    window.addEventListener('sayit:words', refresh)
    return () => {
      window.removeEventListener('sayit:synced', refresh)
      window.removeEventListener('sayit:words', refresh)
    }
  }, [])

  const toggleFav = (id) => {
    setFavs((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      saveList(FAVS_KEY, next)
      return next
    })
  }

  const toggleDone = (id) => {
    setDoneIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      saveList(DONE_KEY, next)
      return next
    })
  }

  const saveWordToBank = (word, ar = '', extra = {}) => {
    const clean = String(word || '').trim()
    if (!clean) return
    setMyWords((prev) => {
      if (prev.some((w) => String(w.en || '').toLowerCase() === clean.toLowerCase())) {
        return prev
      }
      const id = `reading:${clean.toLowerCase()}`
      const entry = {
        id,
        en: clean,
        ar: ar || '',
        source: 'reading',
        ...(extra.sentence ? { sentence: extra.sentence } : {}),
        ...(extra.storyTitle ? { videoTitle: extra.storyTitle } : {}),
        ...(extra.storyId ? { storyId: extra.storyId } : {}),
        at: Date.now(),
      }
      const next = [entry, ...prev]
      saveList(MY_WORDS_KEY, next)
      window.dispatchEvent(new Event('sayit:words'))
      return next
    })
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return READINGS.filter((r) => {
      if (onlyFavs && !favs.includes(r.id)) return false
      if (type !== 'all' && r.type !== type) return false
      if (level !== 'All' && r.level !== level) return false
      if (!q) return true
      return (
        r.title.toLowerCase().includes(q) ||
        (r.arTitle && r.arTitle.includes(q)) ||
        (r.summaryAr && r.summaryAr.includes(q)) ||
        (r.book?.title && r.book.title.toLowerCase().includes(q)) ||
        (r.book?.arTitle && r.book.arTitle.includes(q))
      )
    })
  }, [type, level, query, onlyFavs, favs])

  const libraryItems = useMemo(() => {
    const items = []
    const bookMap = new Map()
    filtered.forEach((r) => {
      if (r.book?.id) {
        if (!bookMap.has(r.book.id)) {
          const allChapters = sortBookChapters(
            READINGS.filter((x) => x.book?.id === r.book.id)
          )
          const group = {
            kind: 'book',
            book: mergeBookMeta(allChapters),
            chapters: [],
            allChapters,
          }
          bookMap.set(r.book.id, group)
          items.push(group)
        }
        bookMap.get(r.book.id).chapters.push(r)
      } else {
        items.push({ kind: 'story', story: r })
      }
    })
    items.forEach((item) => {
      if (item.kind === 'book') {
        item.chapters = sortBookChapters(item.chapters)
      }
    })
    return items
  }, [filtered])

  if (activeStory && !fullStory) {
    return (
      <main className="page grid-bg rd-reader-page" style={{ display: 'grid', placeItems: 'center', textAlign: 'center' }} aria-busy="true">
        <div>
          <div className="label">loading</div>
          <p className="ar-sub" dir="rtl" style={{ marginTop: 10 }}>جاري تحميل القصة…</p>
        </div>
      </main>
    )
  }

  if (activeStory) {
    const chIdx = storyBookChapters.findIndex((c) => c.id === activeStory.id)
    const prevChapter = chIdx > 0 ? storyBookChapters[chIdx - 1] : null
    const nextChapter = chIdx >= 0 && chIdx < storyBookChapters.length - 1 ? storyBookChapters[chIdx + 1] : null
    const storyMeta = parseChapterMeta(activeStory, 0)
    const partNumber = chIdx >= 0 ? chIdx + 1 : (activeStory.chapterNumber || 1)
    return (
      <StoryReader
        key={activeStory.id}
        story={fullStory}
        partNumber={partNumber}
        isFav={favs.includes(activeStory.id)}
        isDone={doneIds.includes(activeStory.id)}
        myWords={myWords}
        onToggleFav={() => toggleFav(activeStory.id)}
        onToggleDone={() => toggleDone(activeStory.id)}
        onSaveWord={saveWordToBank}
        backLabel={activeStory.book?.id ? `← ${storyMeta.storyTitle}` : '← Reading Room'}
        onBack={() => {
          if (activeStory.book?.id) {
            setSearchParams({ book: activeStory.book.id, story: storyMeta.storyKey })
          } else {
            setSearchParams({})
          }
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
        prevChapter={prevChapter}
        nextChapter={nextChapter}
        onSelectChapter={(id) => {
          setSearchParams({ id })
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
      />
    )
  }

  if (activeBookGroup) {
    return (
      <BookView
        key={`${activeBookGroup.book.id}:${activeStoryKey || 'overview'}:${urlBookFilter || 'all'}`}
        book={activeBookGroup.book}
        chapters={activeBookGroup.chapters}
        activeStoryKey={activeStoryKey}
        initialFilter={urlBookFilter === 'favs' ? 'favs' : 'all'}
        onSelectStoryKey={(key, nextFilter = null) => {
          if (key) {
            const params = { book: activeBookGroup.book.id, story: key }
            const f = nextFilter ?? urlBookFilter
            if (f === 'favs') params.filter = 'favs'
            setSearchParams(params)
          } else {
            setSearchParams({ book: activeBookGroup.book.id })
          }
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
        favs={favs}
        doneIds={doneIds}
        onToggleFav={toggleFav}
        onSelectChapter={(id) => {
          setSearchParams({ id })
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
        onBack={() => {
          setSearchParams({})
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
      />
    )
  }

  return (
    <main className="page grid-bg rd-page">
      <header className="page-head fade-up rd-head">
        <div className="rd-head-copy">
          <div className="label">read &amp; listen along</div>
          <h1 className="title-xl">Reading Room</h1>
          <p className="ar-sub" dir="rtl">
            اقرأ قصصاً وروايات بصوت استوديو طبيعي مع تتبّع الكلمة لحظياً — واضغط على أي كلمة لمعناها ونطقها فوراً.
          </p>
        </div>
        <img className="rd-mascot" src="/images/mascot-notebook.png" alt="" draggable="false" />
      </header>

      <section className="rd-controls">
        <div className="rd-tabs">
          {READING_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`rd-tab ${!onlyFavs && type === t.id ? 'active' : ''}`}
              onClick={() => { setOnlyFavs(false); setType(t.id) }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="rd-toolbar">
          <input
            type="search"
            className="rd-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stories, articles, novels... ابحث هنا"
          />
          <button
            type="button"
            className={`rd-fav-toggle ${onlyFavs ? 'active' : ''}`}
            onClick={() => setOnlyFavs((v) => !v)}
          >
            ♥ Favorites ({favs.length})
          </button>
        </div>

        <div className="rd-levels">
          <span className="rd-lvl-label">LEVEL</span>
          {READING_LEVELS.map((lv) => (
            <button
              key={lv}
              type="button"
              className={`rd-lvl-pill ${level === lv ? 'active' : ''}`}
              onClick={() => setLevel(lv)}
            >
              {lv}
            </button>
          ))}
        </div>
      </section>

      <section className="rd-grid">
        {libraryItems.length === 0 ? (
          <div className="rd-empty" dir="rtl">
            ما في قصص مطابقة للفلتر الحالي — جرّب تغيّر التصنيف أو البحث.
          </div>
        ) : (
          libraryItems.map((item) => {
            if (item.kind === 'book') {
              const { book, chapters, allChapters } = item
              const fullChapters = allChapters?.length ? allChapters : chapters
              const doneCount = fullChapters.filter((c) => doneIds.includes(c.id)).length
              const totalDur = fullChapters.reduce((acc, c) => acc + (c.duration || 0), 0)
              const hasDualAccent = fullChapters.some((c) => c.accents && Object.keys(c.accents).length > 1)
              const storyKeySet = new Set(fullChapters.map((c, i) => parseChapterMeta(c, i).storyKey))
              const storyCount = storyKeySet.size
              return (
                <article
                  key={`book-${book.id}`}
                  className={`rd-card rd-book-card rd-accent-pink ${doneCount === fullChapters.length && fullChapters.length > 0 ? 'rd-done' : ''}`}
                  onClick={() => {
                    if (onlyFavs && chapters.length > 0) {
                      const favStories = Array.from(new Set(chapters.map((c, i) => parseChapterMeta(c, i).storyKey)))
                      if (favStories.length === 1) {
                        setSearchParams({ book: book.id, story: favStories[0], filter: 'favs' })
                      } else {
                        setSearchParams({ book: book.id, filter: 'favs' })
                      }
                    } else {
                      setSearchParams({ book: book.id })
                    }
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                >
                  {book.cover && (
                    <div className="rd-cover-wrap">
                      <img className="rd-cover-img" src={book.cover} alt={book.title} loading="lazy" />
                      <div className="rd-cover-overlay" />
                      <span className="rd-book-pill">
                        {onlyFavs
                          ? `♥ ${chapters.length} Saved · 📚 ${fullChapters.length} Parts`
                          : storyCount > 1
                            ? `📚 ${storyCount} Stories · ${fullChapters.length} Parts`
                            : `📚 ${fullChapters.length} ${fullChapters.length === 1 ? 'Part' : 'Parts'}`}
                      </span>
                      <div className="rd-cover-badges">
                        <span className="rd-badge-type">{readingTypeLabel(book.type || 'novel')}</span>
                        <span className="rd-badge-lvl">{book.level || 'C1'}</span>
                        {hasDualAccent && <span className="rd-badge-dual">UK · US</span>}
                      </div>
                    </div>
                  )}

                  <div className="rd-card-body">
                    <h2 className="rd-card-title">{book.title}</h2>
                    {book.arTitle && <p className="rd-card-ar-title" dir="rtl">{book.arTitle}</p>}
                    {book.author && <p className="rd-book-author">by {book.author}</p>}
                    <p className="rd-card-desc" dir="rtl">{book.summaryAr}</p>

                    <div className="rd-card-foot">
                      <span className="rd-card-meta">
                        📖 {doneCount}/{fullChapters.length} read · 🎧 {formatClock(totalDur)}
                      </span>
                      <span className="rd-card-go">
                        {onlyFavs ? 'Open Saved →' : 'Open Book →'}
                      </span>
                    </div>
                  </div>
                </article>
              )
            }

            const r = item.story
            const isFav = favs.includes(r.id)
            const isDone = doneIds.includes(r.id)
            const hardCount = r.glossaryCount ?? Object.keys(r.glossary || {}).length
            return (
              <article
                key={r.id}
                className={`rd-card rd-accent-${r.accent || 'yellow'} ${isDone ? 'rd-done' : ''}`}
                onClick={() => {
                  setSearchParams({ id: r.id })
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              >
                {r.cover && (
                  <div className="rd-cover-wrap">
                    <img className="rd-cover-img" src={r.cover} alt={r.title} loading="lazy" />
                    <div className="rd-cover-overlay" />
                    <button
                      type="button"
                      className={`rd-heart rd-heart-over ${isFav ? 'on' : ''}`}
                      onClick={(e) => { e.stopPropagation(); toggleFav(r.id) }}
                      aria-label="Toggle favorite"
                    >
                      {isFav ? '♥' : '♡'}
                    </button>
                    <div className="rd-cover-badges">
                      <span className="rd-badge-type">{readingTypeLabel(r.type)}</span>
                      <span className="rd-badge-lvl">{r.level}</span>
                    </div>
                  </div>
                )}

                <div className="rd-card-body">
                  <h2 className="rd-card-title">{r.title}</h2>
                  {r.arTitle && <p className="rd-card-ar-title" dir="rtl">{r.arTitle}</p>}
                  <p className="rd-card-desc" dir="rtl">{r.summaryAr}</p>

                  <div className="rd-card-foot">
                    <span className="rd-card-meta">
                      🎧 {formatClock(r.duration)} · {hardCount} key words
                    </span>
                    <span className="rd-card-go">
                      {isDone ? '✓ Read again →' : 'Read & Listen →'}
                    </span>
                  </div>
                </div>
              </article>
            )
          })
        )}
      </section>
    </main>
  )
}

function StoryReader({
  story,
  partNumber = 1,
  isFav,
  isDone,
  myWords,
  onToggleFav,
  onToggleDone,
  onSaveWord,
  onBack,
  backLabel = '← Reading Room',
  prevChapter = null,
  nextChapter = null,
  onSelectChapter = null,
}) {
  const accentKeys = useMemo(
    () => (story.accents ? Object.keys(story.accents) : []),
    [story]
  )
  const [accent, setAccent] = useState(() => story.defaultAccent || accentKeys[0] || null)
  const activeAccent = accent && story.accents?.[accent] ? story.accents[accent] : null
  const audioSrc = activeAccent?.audio || story.audio
  const voiceLabel = activeAccent?.voice || story.voice
  const accentLang = activeAccent?.lang || 'en-US'

  const timedParagraphs = useMemo(
    () => buildTimedParagraphs(story, accent),
    [story, accent]
  )

  const audioRef = useRef(null)
  const rafRef = useRef(0)
  const pendingSeekRef = useRef(null)
  const isScrubbingRef = useRef(false)
  const paraRefs = useRef({})

  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(activeAccent?.duration || story.duration || 0)
  const [speed, setSpeed] = useState(1.0)
  const [showAr, setShowAr] = useState(false)
  const [selectedWord, setSelectedWord] = useState(null)

  // Editorial luxury reader preferences
  const [theme, setTheme] = useState(() => loadPref(THEME_KEY, 'midnight'))
  const [sizeIdx, setSizeIdx] = useState(() => {
    const saved = Number(loadPref(SIZE_KEY, '1'))
    return Number.isFinite(saved) && saved >= 0 && saved < FONT_SIZES.length ? saved : 1
  })
  const [focusMode, setFocusMode] = useState(false)
  const [showPlates, setShowPlates] = useState(true)
  const [lightboxPlate, setLightboxPlate] = useState(null)
  const [hlState, setHlState] = useState(() => loadStoryHighlights(story.id))
  const [quizOpen, setQuizOpen] = useState(false)
  const [audioError, setAudioError] = useState(false)

  useEffect(() => {
    const refresh = () => setHlState(loadStoryHighlights(story.id))
    window.addEventListener('sayit:synced', refresh)
    return () => window.removeEventListener('sayit:synced', refresh)
  }, [story.id])

  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel()
      } catch { /* ignore */ }
    }
  }, [])

  useEffect(() => {
    if (quizOpen || (!lightboxPlate && !selectedWord)) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (lightboxPlate) setLightboxPlate(null)
        else if (selectedWord) setSelectedWord(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [quizOpen, lightboxPlate, selectedWord])

  const activeGlossary = useMemo(() => {
    const base = story.glossary || {}
    const wordNotes = story.wordNotes || {}
    const removedSet = new Set(hlState.removed || [])
    const merged = {}
    for (const [k, v] of Object.entries(base)) {
      if (!removedSet.has(k)) {
        merged[k] = {
          ...v,
          note: v.note || wordNotes[k] || '',
        }
      }
    }
    for (const [k, v] of Object.entries(hlState.added || {})) {
      if (!removedSet.has(k)) {
        const storedNote = v.note && !String(v.note).startsWith('في النص:') ? v.note : ''
        merged[k] = {
          ar: v.ar || story.wordDict?.[k] || READING_WORD_DICT[k] || '',
          note: wordNotes[k] || storedNote || '',
        }
      }
    }
    return merged
  }, [story, hlState])

  const toggleHighlight = (word, ar = '', note = '') => {
    const key = cleanWord(word)
    if (!key) return
    setHlState((prev) => {
      const removedSet = new Set(prev.removed || [])
      const nextAdded = { ...(prev.added || {}) }
      const isCurrentlyOn = Boolean(activeGlossary[key])
      if (isCurrentlyOn) {
        if (story.glossary?.[key]) {
          removedSet.add(key)
        }
        delete nextAdded[key]
      } else {
        removedSet.delete(key)
        if (!story.glossary?.[key]) {
          const fallbackAr = ar || story.wordDict?.[key] || READING_WORD_DICT[key] || ''
          const fallbackNote = note || story.wordNotes?.[key] || ''
          nextAdded[key] = { ar: fallbackAr, note: fallbackNote }
        }
      }
      const next = { added: nextAdded, removed: Array.from(removedSet) }
      saveStoryHighlights(story.id, next)
      return next
    })
  }

  const changeTheme = (t) => {
    setTheme(t)
    try { localStorage.setItem(THEME_KEY, t) } catch { /* ignore */ }
  }

  const stepFontSize = (delta) => {
    setSizeIdx((prev) => {
      const next = Math.min(FONT_SIZES.length - 1, Math.max(0, prev + delta))
      try { localStorage.setItem(SIZE_KEY, String(next)) } catch { /* ignore */ }
      return next
    })
  }

  // Smooth rAF time tracking
  useEffect(() => {
    if (!playing) {
      cancelAnimationFrame(rafRef.current)
      return
    }
    // نحدّث الواجهة فقط عند عبور حدّ كلمة/فقرة (نفس نتيجة التظليل تماماً) أو كل 250ms لشريط التقدم،
    // بدل 60 مرة في الثانية، دون أي تغيير في التوقيتات.
    const bounds = []
    timedParagraphs.forEach((p) => {
      bounds.push(p.start - 0.08, p.start, p.end, p.end + 0.08, p.end + 0.15)
      p.words.forEach((w) => bounds.push(w.start, w.end))
    })
    bounds.sort((a, b) => a - b)
    const keyAt = (tm) => {
      let lo = 0
      let hi = bounds.length
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (bounds[mid] <= tm) lo = mid + 1
        else hi = mid
      }
      return lo
    }
    let lastKey = -1
    let lastAt = 0
    const tick = () => {
      const el = audioRef.current
      if (el && !el.seeking && !isScrubbingRef.current) {
        const tm = el.currentTime
        const k = keyAt(tm)
        const nowMs = performance.now()
        if (k !== lastKey || nowMs - lastAt >= 250) {
          lastKey = k
          lastAt = nowMs
          setCurrentTime(tm)
        }
      }
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [playing, timedParagraphs])

  useEffect(() => {
    const el = audioRef.current
    if (el) el.playbackRate = speed
  }, [speed, audioSrc])

  // Determine active paragraph index while playing (exact-first, no 350ms lag)
  const activeParaIdx = useMemo(() => {
    if (!playing && currentTime <= 0.1) return -1
    const exact = timedParagraphs.find((p, idx) =>
      idx === timedParagraphs.length - 1
        ? currentTime >= p.start && currentTime <= p.end + 0.15
        : currentTime >= p.start && currentTime < p.end
    )
    if (exact) return exact.pIdx
    const near = timedParagraphs.find(
      (p) => currentTime >= p.start - 0.08 && currentTime <= p.end + 0.08
    )
    return near ? near.pIdx : -1
  }, [playing, currentTime, timedParagraphs])

  // Gentle auto-scroll to active paragraph in Focus Mode
  useEffect(() => {
    if (!playing || !focusMode || activeParaIdx < 0) return
    const node = paraRefs.current[activeParaIdx]
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [activeParaIdx, playing, focusMode])

  const switchAccent = (nextCode) => {
    if (nextCode === accent || !story.accents?.[nextCode]) return
    const el = audioRef.current
    const wasPlaying = playing
    const curT = el ? el.currentTime : currentTime

    // Map exact current (pIdx, sIdx, frac) into the target accent's sentence timings
    let targetTime = 0
    const nextTimings = story.accents[nextCode]?.timings
    if (nextTimings && curT > 0.1) {
      let bestMatch = null
      let bestDist = Infinity
      for (const para of timedParagraphs) {
        for (const sm of para.sentencesMeta || []) {
          if (curT >= sm.start && curT <= sm.end) {
            bestMatch = { pIdx: para.pIdx, sm }
            bestDist = 0
            break
          }
          const d = curT < sm.start ? sm.start - curT : curT - sm.end
          if (d < bestDist) {
            bestDist = d
            bestMatch = { pIdx: para.pIdx, sm }
          }
        }
        if (bestDist === 0) break
      }
      if (bestMatch) {
        const { pIdx, sm } = bestMatch
        const span = Math.max(0.05, sm.end - sm.start)
        const frac = Math.max(0, Math.min(1, (curT - sm.start) / span))
        const dest = nextTimings[pIdx]?.[sm.sIdx]
        if (dest) {
          targetTime = dest.start + frac * Math.max(0.05, dest.end - dest.start)
        }
      } else if (duration > 0) {
        const nextDur = story.accents[nextCode].duration || duration
        targetTime = (curT / duration) * nextDur
      }
    }

    if (el) el.pause()
    setPlaying(false)
    pendingSeekRef.current = {
      targetTime,
      resume: wasPlaying,
      src: story.accents[nextCode].audio || '',
    }
    setAccent(nextCode)
    setCurrentTime(targetTime)
    setDuration(story.accents[nextCode].duration || story.duration || 0)
  }

  const handleLoadedMetadata = (e) => {
    const el = e.currentTarget
    setAudioError(false)
    const realDur = el.duration || activeAccent?.duration || story.duration || 0
    setDuration(realDur)
    el.playbackRate = speed
    const pending = pendingSeekRef.current
    if (pending && (!pending.src || pending.src === audioSrc)) {
      pendingSeekRef.current = null
      const clamped = Math.max(0, Math.min(Math.max(0, realDur - 0.1), pending.targetTime))
      el.currentTime = clamped
      setCurrentTime(clamped)
      if (pending.resume) {
        el.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
      }
    }
  }

  const togglePlay = () => {
    const el = audioRef.current
    if (!el) return
    if (playing) {
      el.pause()
      setPlaying(false)
    } else {
      setSelectedWord(null)
      setAudioError(false)
      el.playbackRate = speed
      el.play()
        .then(() => setPlaying(true))
        .catch(() => {
          if (el.error) setAudioError(true)
        })
    }
  }

  const seekTo = (t) => {
    const el = audioRef.current
    if (!el) return
    const maxDur = duration || activeAccent?.duration || story.duration || 999
    const clamped = Math.max(0, Math.min(maxDur, t))
    if (el.readyState < 1) {
      pendingSeekRef.current = { targetTime: clamped, resume: playing }
      setCurrentTime(clamped)
      el.load()
      return
    }
    el.currentTime = clamped
    setCurrentTime(clamped)
  }

  const playFromTime = (t) => {
    const el = audioRef.current
    if (!el) return
    const target = Math.max(0, t)
    setAudioError(false)
    if (el.readyState < 1) {
      pendingSeekRef.current = { targetTime: target, resume: true }
      setCurrentTime(target)
      el.load()
      return
    }
    pendingSeekRef.current = null
    el.currentTime = target
    setCurrentTime(target)
    el.playbackRate = speed
    el.play()
      .then(() => setPlaying(true))
      .catch(() => {
        if (el.error) setAudioError(true)
      })
  }

  const findSentenceForWord = (targetWord) => {
    const target = cleanWord(targetWord)
    if (!target) return ''
    for (const para of timedParagraphs) {
      for (const w of para.words) {
        if (w.clean === target || w.clean.replace(/'s$/, '') === target) {
          return w.sentEn || ''
        }
      }
    }
    return ''
  }

  const lookupWord = (wObj, evt = null) => {
    const clean = wObj.clean
    if (!clean) return
    if (evt?.currentTarget instanceof HTMLElement && typeof window !== 'undefined') {
      const rect = evt.currentTarget.getBoundingClientRect()
      const safeBottom = window.innerHeight - (window.innerWidth <= 820 ? 375 : 325)
      if (rect.bottom > safeBottom) {
        window.scrollBy({
          top: rect.bottom - safeBottom + 28,
          behavior: 'smooth',
        })
      }
    }
    const el = audioRef.current
    if (el && playing) {
      el.pause()
      setPlaying(false)
    }
    speakReadingWord(clean, accentLang)

    const curly = clean.replace(/'/g, '\u2019')
    const base = clean.replace(/'s$/, '')
    const gloss =
      activeGlossary[clean] ||
      activeGlossary[curly] ||
      story.glossary?.[clean] ||
      story.glossary?.[curly] ||
      (base !== clean ? (activeGlossary[base] || story.glossary?.[base]) : null)
    const vocabMatch = VOCAB_WORDS.find(
      (v) =>
        v.word.toLowerCase() === clean ||
        v.slug === clean ||
        (base !== clean && (v.word.toLowerCase() === base || v.slug === base))
    )
    const dictAr =
      story.wordDict?.[clean] ||
      story.wordDict?.[curly] ||
      READING_WORD_DICT[clean] ||
      (base !== clean ? (story.wordDict?.[base] || READING_WORD_DICT[base]) : '') ||
      ''

    const normCtx = (s) =>
      String(s || '')
        .toLowerCase()
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[^a-z0-9'\s-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    const localNorm = normCtx(wObj.localContext || wObj.sentEn)
    const sentNorm = normCtx(wObj.sentEn)
    const ctxList =
      story.wordContext?.[clean] ||
      story.wordContext?.[curly] ||
      (base !== clean ? story.wordContext?.[base] : null)
    let ctxMatch = null
    if (Array.isArray(ctxList) && sentNorm) {
      const sorted = [...ctxList].sort(
        (a, b) => String(b?.match || '').length - String(a?.match || '').length
      )
      // Pass 1: match inside the 7-word local window around the clicked word
      for (const entry of sorted) {
        const needle = normCtx(entry?.match)
        if (needle && localNorm.includes(needle)) {
          ctxMatch = entry
          break
        }
      }
      // Pass 2: fallback to full sentence match
      if (!ctxMatch) {
        for (const entry of sorted) {
          const needle = normCtx(entry?.match)
          if (needle && sentNorm.includes(needle)) {
            ctxMatch = entry
            break
          }
        }
      }
    }

    setSelectedWord({
      id: wObj.id,
      wordId: wObj.wordId || wObj.id,
      word: clean,
      ar: (wObj.isPhrase && wObj.phraseAr) || ctxMatch?.ar || gloss?.ar || dictAr || vocabMatch?.ar || '',
      note:
        wObj.isPhrase && typeof wObj.phraseNote === 'string'
          ? wObj.phraseNote
          : ctxMatch && typeof ctxMatch.note === 'string'
            ? ctxMatch.note
            : gloss?.note ||
              story.wordNotes?.[clean] ||
              story.wordNotes?.[curly] ||
              (base !== clean ? story.wordNotes?.[base] : '') ||
              vocabMatch?.definition ||
              '',
      start: wObj.start,
      sentence: wObj.sentEn || '',
    })
  }

  const isSavedWord = (word) =>
    myWords.some((w) => String(w.en || '').toLowerCase() === String(word || '').toLowerCase())

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0
  const glossaryEntries = Object.entries(activeGlossary)
  const quizEntries = glossaryEntries.filter(([, info]) => String(info?.ar || '').trim())
  const hasPlates = timedParagraphs.some((p) => Boolean(p.plate))

  return (
    <main className={`page grid-bg rd-reader-page rd-theme-${theme}`}>
      {audioSrc && (
        <audio
          ref={audioRef}
          src={audioSrc}
          preload="metadata"
          onLoadedMetadata={handleLoadedMetadata}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onSeeked={(e) => {
            isScrubbingRef.current = false
            setCurrentTime(e.currentTarget.currentTime)
          }}
          onError={() => {
            setPlaying(false)
            setAudioError(true)
          }}
          onEnded={() => {
            setPlaying(false)
            setCurrentTime(0)
          }}
        />
      )}

      {/* Top Navigation */}
      <div className="rd-reader-top">
        <button type="button" className="rd-back-btn" onClick={onBack}>
          {backLabel}
        </button>
        <div className="rd-top-actions">
          <button type="button" className={`rd-done-btn ${isDone ? 'on' : ''}`} onClick={onToggleDone}>
            {isDone ? '✓ Completed' : 'Mark as Read'}
          </button>
          <button
            type="button"
            className={`rd-heart-btn ${isFav ? 'on' : ''}`}
            onClick={onToggleFav}
            aria-label="Favorite story"
          >
            {isFav ? '♥' : '♡'}
          </button>
        </div>
      </div>

      {/* Cinematic Illustrated Banner */}
      <header className="rd-hero-banner">
        {story.cover && (
          <>
            <img className="rd-hero-bg" src={story.cover} alt="" aria-hidden="true" />
            <div className="rd-hero-scrim" />
          </>
        )}
        <div className="rd-hero-content">
          <div className="rd-hero-badges">
            <span className="rd-badge-type">{readingTypeLabel(story.type)}</span>
            <span className="rd-badge-lvl">{story.level}</span>
            {story.chapterLabel && <span className="rd-badge-ch">{story.chapterLabel}</span>}
            {voiceLabel && <span className="rd-badge-voice">🎙 {voiceLabel}</span>}
          </div>
          <h1 className="rd-reader-title">{story.title}</h1>
          {story.arTitle && <p className="rd-reader-ar-title" dir="rtl">{story.arTitle}</p>}
          {story.author && <p className="rd-hero-author">by {story.author}</p>}
        </div>
      </header>

      {/* Editorial Atmosphere Toolbar (Theme, Font Size, Focus, Plates) */}
      <div className="rd-atmo-bar">
        <div className="rd-atmo-group" role="group" aria-label="Reading theme">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`rd-theme-pill ${theme === t.id ? 'active' : ''}`}
              onClick={() => changeTheme(t.id)}
            >
              <span className="rd-swatch" style={{ background: t.swatch }} />
              {t.label}
            </button>
          ))}
        </div>

        <div className="rd-atmo-group">
          <div className="rd-font-step">
            <button
              type="button"
              onClick={() => stepFontSize(-1)}
              disabled={sizeIdx === 0}
              aria-label="Decrease font size"
            >
              A−
            </button>
            <button
              type="button"
              onClick={() => stepFontSize(1)}
              disabled={sizeIdx === FONT_SIZES.length - 1}
              aria-label="Increase font size"
            >
              A+
            </button>
          </div>

          <button
            type="button"
            className={`rd-atmo-toggle ${focusMode ? 'active' : ''}`}
            onClick={() => setFocusMode((v) => !v)}
            title="Dim other paragraphs while listening"
          >
            ✦ Focus
          </button>

          {hasPlates && (
            <button
              type="button"
              className={`rd-atmo-toggle ${showPlates ? 'active' : ''}`}
              onClick={() => setShowPlates((v) => !v)}
              title="Show or hide vintage scene illustrations"
            >
              🖼 Plates
            </button>
          )}
        </div>
      </div>

      {/* Collector's Edition Book Page */}
      <article
        className={`rd-book-sheet ${focusMode && activeParaIdx >= 0 ? 'rd-focus-active' : ''}`}
        style={{ '--rd-font-size': `${FONT_SIZES[sizeIdx]}rem` }}
      >
        <img className="rd-sheet-mascot" src="/images/mascot-peeking.png" alt="" draggable="false" />
        <div className="rd-sheet-progress" aria-hidden="true">
          <div className="rd-sheet-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <header className="rd-sheet-folio">
          <span className="rd-folio-kicker">
            {story.book?.title || 'SAYIT LITERARY EDITION'}
          </span>
          <div className="rd-folio-ornament" aria-hidden="true">
            <span />
            <em>❦</em>
            <span />
          </div>
          <p className="rd-book-hint" dir="rtl">
            اضغط على أي كلمة لمعناها الفوري ونطقها — أو شغّل القارئ الصوتي من الأسفل للمتابعة كلمة بكلمة.
          </p>
        </header>

        <div className="rd-paragraphs">
          {timedParagraphs.map((para) => {
            const isParaActive = activeParaIdx === para.pIdx
            return (
              <section
                key={para.pIdx}
                ref={(el) => { paraRefs.current[para.pIdx] = el }}
                className={`rd-para-block ${isParaActive ? 'is-active' : ''} ${para.pIdx === 0 ? 'is-opening' : ''}`}
              >
                <p className="rd-para-en">
                  {para.words.map((w, wIdx) => {
                    const isSpoken = playing && currentTime >= w.start && currentTime < w.end
                    const rawSegments = !w.isPhrase && w.raw.includes('—') ? w.raw.split('—') : null
                    const hasMultiWords =
                      rawSegments && rawSegments.filter((seg) => cleanWord(seg)).length > 1

                    if (hasMultiWords) {
                      return (
                        <span key={w.id}>
                          {rawSegments.map((seg, segIdx) => {
                            const segClean = cleanWord(seg)
                            const segBase = segClean.replace(/'s$/, '')
                            const segId = `${w.id}-${segIdx}`
                            const segHard = Boolean(
                              activeGlossary[segClean] ||
                                (segBase !== segClean && activeGlossary[segBase])
                            )
                            const segPicked = selectedWord?.id === segId
                            const segDropCap = para.pIdx === 0 && wIdx === 0 && segIdx === 0
                            const segObj = { ...w, id: segId, wordId: w.id, raw: seg, clean: segClean }
                            return (
                              <span key={segId}>
                                {segIdx > 0 && '—'}
                                {segClean ? (
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    className={`rd-w ${segHard ? 'hard' : ''} ${isSpoken ? 'spoken' : ''} ${segPicked ? 'picked' : ''} ${segDropCap ? 'dropcap' : ''}`}
                                    onClick={(e) => lookupWord(segObj, e)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault()
                                        lookupWord(segObj, e)
                                      }
                                    }}
                                  >
                                    {seg}
                                  </span>
                                ) : (
                                  seg
                                )}
                              </span>
                            )
                          })}{' '}
                        </span>
                      )
                    }

                    const wBase = w.clean.replace(/'s$/, '')
                    const isHard = Boolean(
                      activeGlossary[w.clean] || (wBase !== w.clean && activeGlossary[wBase])
                    )
                    const isPicked = selectedWord?.id === w.id
                    const isDropCap = para.pIdx === 0 && wIdx === 0
                    return (
                      <span key={w.id}>
                        <span
                          role="button"
                          tabIndex={0}
                          className={`rd-w ${isHard ? 'hard' : ''} ${isSpoken ? 'spoken' : ''} ${isPicked ? 'picked' : ''} ${isDropCap ? 'dropcap' : ''}`}
                          onClick={(e) => lookupWord(w, e)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lookupWord(w, e) } }}
                        >
                          {w.raw}
                        </span>{' '}
                      </span>
                    )
                  })}
                </p>

                {showAr && para.ar && (
                  <p className="rd-para-ar" dir="rtl">{para.ar}</p>
                )}

                {showPlates && para.plate && (
                  <figure
                    className="rd-plate"
                    onClick={() => setLightboxPlate(para.plate)}
                    title="Click to enlarge illustration"
                  >
                    <div className="rd-plate-frame">
                      <img
                        className="rd-plate-img"
                        src={para.plate.image}
                        alt={para.plate.captionEn || ''}
                        loading="lazy"
                      />
                    </div>
                    <figcaption className="rd-plate-cap">
                      <span className="rd-plate-no">{para.plate.plateNo}</span>
                      <span className="rd-plate-en">{para.plate.captionEn}</span>
                      {para.plate.captionAr && (
                        <span className="rd-plate-ar" dir="rtl">{para.plate.captionAr}</span>
                      )}
                    </figcaption>
                  </figure>
                )}
              </section>
            )
          })}
        </div>

        <footer className="rd-sheet-end" aria-hidden="true">
          <span>✦</span>
          <span>FINIS{story.book?.id ? ` · PART ${partNumber}` : ''}</span>
          <span>✦</span>
        </footer>
      </article>

      {/* Chapter Prev / Next Navigation */}
      {(prevChapter || nextChapter) && onSelectChapter && (
        <nav className="rd-ch-nav">
          {prevChapter ? (
            <button type="button" className="rd-ch-nav-btn" onClick={() => onSelectChapter(prevChapter.id)}>
              <span>← Previous Part</span>
              <strong>{prevChapter.title}</strong>
            </button>
          ) : <div />}
          {nextChapter && (
            <button type="button" className="rd-ch-nav-btn next" onClick={() => onSelectChapter(nextChapter.id)}>
              <span>Next Part →</span>
              <strong>{nextChapter.title}</strong>
            </button>
          )}
        </nav>
      )}

      {/* Key Words Glossary */}
      {glossaryEntries.length > 0 && (
        <section className="rd-glossary">
          <div className="rd-gloss-head">
            <div className="rd-gloss-title-row">
              <h2>Key Words in This Reading</h2>
              {quizEntries.length > 0 && (
                <button
                  type="button"
                  className="rd-quiz-launch"
                  onClick={() => setQuizOpen(true)}
                  dir="rtl"
                >
                  🎯 اختبر نفسك في الكلمات
                </button>
              )}
            </div>
            <span dir="rtl">أهم الكلمات الأدبية في هذا الجزء</span>
          </div>
          <div className="rd-gloss-grid">
            {glossaryEntries.map(([word, info]) => {
              const saved = isSavedWord(word)
              return (
                <div key={word} className="rd-gloss-card">
                  <div className="rd-gloss-top">
                    <button
                      type="button"
                      className="rd-gloss-word"
                      onClick={() => speakReadingWord(word, accentLang)}
                    >
                      🔊 {word}
                    </button>
                    <div className="rd-gloss-btns">
                      <button
                        type="button"
                        className={`rd-gloss-save ${saved ? 'saved' : ''}`}
                        onClick={() =>
                          onSaveWord(word, info.ar, {
                            sentence: findSentenceForWord(word),
                            storyTitle: story.title,
                            storyId: story.id,
                          })
                        }
                      >
                        {saved ? '✓ Saved' : '+ Save'}
                      </button>
                      <button
                        type="button"
                        className="rd-gloss-remove"
                        onClick={() => toggleHighlight(word)}
                        title="Remove highlight"
                        aria-label={`Remove ${word} highlight`}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <p className="rd-gloss-ar" dir="rtl">{info.ar}</p>
                  {info.note && <small className="rd-gloss-note" dir="rtl">{info.note}</small>}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Floating Word Inspector (sits cleanly above the bottom audio dock) */}
      {selectedWord && (
        <aside className="rd-inspector" role="dialog">
          <img className="rd-insp-mascot" src="/images/mascot-idea.png" alt="" draggable="false" />
          <div className="rd-insp-head">
            <div className="rd-insp-title-row">
              <strong>{selectedWord.word}</strong>
              <span className="rd-insp-accent-tag">{accentLang === 'en-GB' ? 'British' : 'American'}</span>
              {selectedWord.ar && <span className="rd-insp-ar" dir="rtl">{selectedWord.ar}</span>}
            </div>
            <button
              type="button"
              className="rd-insp-close"
              onClick={() => setSelectedWord(null)}
              aria-label="Close word card"
            >
              ✕
            </button>
          </div>
          {selectedWord.note && <p className="rd-insp-note" dir="rtl">{selectedWord.note}</p>}
          <div className="rd-insp-actions">
            <button
              type="button"
              className="rd-insp-btn"
              onClick={() => speakReadingWord(selectedWord.word, accentLang)}
            >
              🔊 Hear
            </button>
            <button
              type="button"
              className="rd-insp-btn"
              onClick={() => speakReadingWord(selectedWord.word, accentLang, 0.7)}
            >
              Slow 0.7x
            </button>
            <button
              type="button"
              className="rd-insp-btn"
              onClick={() => {
                let targetStart = selectedWord.start
                const refId = selectedWord.wordId || selectedWord.id
                if (refId) {
                  for (const para of timedParagraphs) {
                    const hit = para.words.find((w) => w.id === refId)
                    if (hit) {
                      targetStart = hit.start
                      break
                    }
                  }
                }
                setSelectedWord(null)
                playFromTime(Math.max(0, targetStart - 0.15))
              }}
            >
              ▶ Play from here
            </button>
            <button
              type="button"
              className={`rd-insp-btn hl ${activeGlossary[selectedWord.word] ? 'hl-on' : ''}`}
              onClick={() => toggleHighlight(selectedWord.word, selectedWord.ar, selectedWord.note)}
            >
              {activeGlossary[selectedWord.word] ? '✕ Unhighlight' : '✦ Highlight'}
            </button>
            <button
              type="button"
              className={`rd-insp-btn save ${isSavedWord(selectedWord.word) ? 'saved' : ''}`}
              onClick={() =>
                onSaveWord(selectedWord.word, selectedWord.ar, {
                  sentence: selectedWord.sentence || findSentenceForWord(selectedWord.word),
                  storyTitle: story.title,
                  storyId: story.id,
                })
              }
            >
              {isSavedWord(selectedWord.word) ? '✓ Saved' : '+ Save Word'}
            </button>
          </div>
        </aside>
      )}

      {audioError && (
        <div className="rd-audio-err" role="status" dir="rtl">
          <span>تعذّر تحميل الملف الصوتي — تحقّق من الاتصال بالإنترنت</span>
          <button
            type="button"
            onClick={() => {
              setAudioError(false)
              audioRef.current?.load()
            }}
          >
            ↻ إعادة المحاولة
          </button>
        </div>
      )}

      {/* Floating Bottom Cinema Audio Dock */}
      <div className={`rd-dock ${playing ? 'is-playing' : ''}`}>
        <button type="button" className="rd-dock-play" onClick={togglePlay}>
          {playing ? '❚❚' : '▶'}
        </button>

        <div className={`rd-wave ${playing ? 'on' : ''}`} aria-hidden="true">
          <span /><span /><span /><span /><span />
        </div>

        {/* British / American Accent Switcher */}
        {accentKeys.length > 1 && (
          <div className="rd-accent-switch" role="group" aria-label="Narration accent">
            {accentKeys.map((code) => {
              const item = story.accents[code]
              return (
                <button
                  key={code}
                  type="button"
                  className={`rd-accent-btn ${accent === code ? 'active' : ''}`}
                  onClick={() => switchAccent(code)}
                  title={item.voice}
                >
                  <span>{code === 'uk' ? 'UK' : 'US'}</span>
                </button>
              )
            })}
          </div>
        )}

        <div className="rd-scrub-wrap">
          <span className="rd-time">{formatClock(currentTime)}</span>
          <input
            type="range"
            className="rd-scrub"
            min={0}
            max={duration || 1}
            step={0.1}
            value={Math.min(currentTime, duration || 1)}
            onPointerDown={() => { isScrubbingRef.current = true }}
            onPointerUp={() => { isScrubbingRef.current = false }}
            onTouchStart={() => { isScrubbingRef.current = true }}
            onTouchEnd={() => { isScrubbingRef.current = false }}
            onBlur={() => { isScrubbingRef.current = false }}
            onChange={(e) => seekTo(Number(e.target.value))}
            aria-label="Audio progress"
          />
          <span className="rd-time">{formatClock(duration)}</span>
        </div>

        <div className="rd-dock-right">
          <div className="rd-speeds">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                className={`rd-speed ${speed === s ? 'active' : ''}`}
                onClick={() => setSpeed(s)}
              >
                {s}x
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`rd-ar-toggle ${showAr ? 'active' : ''}`}
            onClick={() => setShowAr((v) => !v)}
          >
            {showAr ? 'إخفاء العربي' : 'ترجمة الفقرات'}
          </button>
        </div>
      </div>

      {/* Artwork Lightbox Modal */}
      {lightboxPlate && (
        <div className="rd-lightbox" onClick={() => setLightboxPlate(null)} role="dialog" aria-modal="true">
          <div className="rd-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="rd-lightbox-close"
              onClick={() => setLightboxPlate(null)}
              aria-label="Close artwork"
            >
              ✕
            </button>
            <img src={lightboxPlate.image} alt={lightboxPlate.captionEn || ''} />
            <div className="rd-lightbox-cap">
              <strong>{lightboxPlate.plateNo}</strong>
              <p>{lightboxPlate.captionEn}</p>
              {lightboxPlate.captionAr && <p dir="rtl">{lightboxPlate.captionAr}</p>}
            </div>
          </div>
        </div>
      )}

      {/* Quick Vocab Quiz Modal */}
      {quizOpen && quizEntries.length > 0 && (
        <VocabQuizModal
          entries={quizEntries}
          accentLang={accentLang}
          onClose={() => setQuizOpen(false)}
        />
      )}
    </main>
  )
}

/* ---------- Quick Vocab Quiz ---------- */

function shuffleArray(list) {
  const arr = [...list]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

const normalizeAr = (s) => String(s || '').trim().replace(/\s+/g, ' ')

function buildVocabQuiz(entries) {
  // Distractor pool: other words in this part first, then the site vocab bank as a fallback.
  const localPool = entries.map(([, info]) => normalizeAr(info.ar)).filter(Boolean)
  const bankPool = VOCAB_WORDS.map((v) => normalizeAr(v.ar)).filter(Boolean)

  return shuffleArray(entries).map(([word, info]) => {
    const correct = normalizeAr(info.ar)
    const used = new Set([correct])
    const distractors = []
    for (const pool of [shuffleArray(localPool), shuffleArray(bankPool)]) {
      for (const candidate of pool) {
        if (distractors.length >= 3) break
        if (used.has(candidate)) continue
        used.add(candidate)
        distractors.push(candidate)
      }
      if (distractors.length >= 3) break
    }
    return {
      word,
      correct,
      note: info.note || '',
      options: shuffleArray([correct, ...distractors]),
    }
  })
}

function VocabQuizModal({ entries, accentLang, onClose }) {
  const [questions, setQuestions] = useState(() => buildVocabQuiz(entries))
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState(null)
  const [score, setScore] = useState(0)
  const [finished, setFinished] = useState(false)

  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      try {
        window.speechSynthesis?.cancel()
      } catch { /* ignore */ }
    }
  }, [])

  const total = questions.length
  const current = questions[index]
  const answered = picked !== null
  const progress = finished ? 100 : ((index + (answered ? 1 : 0)) / total) * 100

  const choose = (option) => {
    if (answered) return
    setPicked(option)
    if (option === current.correct) setScore((s) => s + 1)
  }

  const next = () => {
    if (index + 1 >= total) {
      setFinished(true)
      return
    }
    setIndex((i) => i + 1)
    setPicked(null)
  }

  const restart = () => {
    setQuestions(buildVocabQuiz(entries))
    setIndex(0)
    setPicked(null)
    setScore(0)
    setFinished(false)
  }

  const pct = total ? Math.round((score / total) * 100) : 0
  const verdict =
    pct === 100 ? 'ممتاز! أتقنت كل كلمات هذا الجزء 🏆'
      : pct >= 75 ? 'رائع جداً! أنت قريب من الإتقان 🌟'
        : pct >= 50 ? 'جيد! راجع الكلمات التي أخطأت فيها وحاول مجدداً 💪'
          : 'لا بأس، اقرأ الجزء مرة أخرى ثم أعد المحاولة 📖'

  return (
    <div className="rd-quiz-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="Quick vocab quiz">
      <div className="rd-quiz" onClick={(e) => e.stopPropagation()}>
        <div className="rd-quiz-top">
          <span className="rd-quiz-kicker">🎯 Quick Vocab Quiz</span>
          <button type="button" className="rd-quiz-close" onClick={onClose} aria-label="Close quiz">
            ✕
          </button>
        </div>

        <div className="rd-quiz-progress" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
        <div className="rd-quiz-count">
          {finished ? `${total} / ${total}` : `${index + 1} / ${total}`}
          <span>· Score {score}</span>
        </div>

        {!finished && current && (
          <>
            <div className="rd-quiz-word-row">
              <h3 className="rd-quiz-word">{current.word}</h3>
              <button
                type="button"
                className="rd-quiz-speak"
                onClick={() => speakReadingWord(current.word, accentLang)}
                aria-label={`Hear ${current.word}`}
              >
                🔊
              </button>
            </div>
            <p className="rd-quiz-ask" dir="rtl">ما معنى هذه الكلمة؟</p>

            <div className="rd-quiz-options" dir="rtl">
              {current.options.map((opt) => {
                let state = ''
                if (answered) {
                  if (opt === current.correct) state = 'correct'
                  else if (opt === picked) state = 'wrong'
                  else state = 'dim'
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    className={`rd-quiz-opt ${state}`}
                    onClick={() => choose(opt)}
                    disabled={answered}
                  >
                    {opt}
                  </button>
                )
              })}
            </div>

            {answered && (
              <div className={`rd-quiz-feedback ${picked === current.correct ? 'ok' : 'bad'}`} dir="rtl">
                <strong>
                  {picked === current.correct ? '✓ إجابة صحيحة!' : `✕ الإجابة الصحيحة: ${current.correct}`}
                </strong>
                {current.note && <p>{current.note}</p>}
              </div>
            )}

            <div className="rd-quiz-actions">
              <button type="button" className="rd-quiz-next" onClick={next} disabled={!answered}>
                {index + 1 >= total ? 'عرض النتيجة' : 'التالي ←'}
              </button>
            </div>
          </>
        )}

        {finished && (
          <div className="rd-quiz-result" dir="rtl">
            <div className={`rd-quiz-ring ${pct >= 50 ? 'good' : 'low'}`}>
              <strong>{score}/{total}</strong>
              <span>{pct}%</span>
            </div>
            <p className="rd-quiz-verdict">{verdict}</p>
            <div className="rd-quiz-actions center">
              <button type="button" className="rd-quiz-next" onClick={restart}>
                ↻ إعادة المحاولة
              </button>
              <button type="button" className="rd-quiz-ghost" onClick={onClose}>
                العودة للقراءة
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function toRoman(num) {
  const map = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ]
  let n = Math.max(1, Number(num) || 1)
  let out = ''
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym
      n -= val
    }
  }
  return out
}

function parseChapterMeta(ch, idx) {
  const rawTitle = String(ch.title || '')
  const rawAr = String(ch.arTitle || '')
  const rawLbl = String(ch.chapterLabel || '')

  const storyMatch = rawLbl.match(/Story\s+(\d+)/i)
  const storyNum = ch.storyNumber || (storyMatch ? Number(storyMatch[1]) : 1)

  const titleParts = rawTitle.split(/\s+—\s+/)
  const arParts = rawAr.split(/\s+—\s+/)

  const storyTitle = ch.storyTitle || (titleParts.length > 1 ? titleParts[0] : rawTitle)
  const storyArTitle = ch.storyArTitle || (arParts.length > 1 ? arParts[0] : '')

  const partLabelEn = titleParts.length > 1 ? titleParts.slice(1).join(' — ') : (rawLbl || `Part ${idx + 1}`)
  const partLabelAr = arParts.length > 1 ? arParts.slice(1).join(' — ') : rawAr
  const isFinale = /finale|خاتمة/i.test(rawTitle + ' ' + rawAr + ' ' + rawLbl)

  const firstPlate = (ch.paragraphs || []).find((p) => p?.plate?.image)?.plate
  const thumb = firstPlate?.image || ch.firstPlateImage || ch.cover || ''

  return {
    storyKey: `story-${storyNum}-${storyTitle.toLowerCase()}`,
    storyNum,
    storyTitle,
    storyArTitle,
    partLabelEn,
    partLabelAr,
    isFinale,
    thumb,
  }
}

function BookView({
  book,
  chapters,
  activeStoryKey,
  initialFilter = 'all',
  onSelectStoryKey,
  favs,
  doneIds,
  onToggleFav,
  onSelectChapter,
  onBack,
}) {
  const [viewMode, setViewMode] = useState('grid') // 'grid' | 'list'
  const [filterMode, setFilterMode] = useState(initialFilter) // 'all' | 'unread' | 'done' | 'favs'

  const doneCount = chapters.filter((c) => doneIds.includes(c.id)).length
  const totalDur = chapters.reduce((acc, c) => acc + (c.duration || 0), 0)
  const pct = chapters.length ? Math.round((doneCount / chapters.length) * 100) : 0

  const nextUnread = useMemo(
    () => chapters.find((c) => !doneIds.includes(c.id)) || chapters[0] || null,
    [chapters, doneIds]
  )

  const storyGroups = useMemo(() => {
    const groups = []
    const byKey = new Map()
    chapters.forEach((ch, idx) => {
      const meta = parseChapterMeta(ch, idx)
      if (!byKey.has(meta.storyKey)) {
        const g = {
          key: meta.storyKey,
          storyNum: meta.storyNum,
          title: meta.storyTitle,
          arTitle: meta.storyArTitle,
          cover: meta.thumb || book.cover || '',
          summaryAr: ch.summaryAr || '',
          allChapters: [],
        }
        byKey.set(meta.storyKey, g)
        groups.push(g)
      }
      const g = byKey.get(meta.storyKey)
      const storyPartNum = g.allChapters.length + 1
      const enriched = { ...ch, _meta: meta, _order: idx + 1, _storyPartNum: storyPartNum }
      g.allChapters.push(enriched)
    })
    return groups
  }, [chapters, book.cover])

  const nextUnreadInfo = (() => {
    if (!nextUnread) return null
    for (const g of storyGroups) {
      const hit = g.allChapters.find((c) => c.id === nextUnread.id)
      if (hit) {
        return { title: g.title, storyNum: g.storyNum, partNum: hit._storyPartNum }
      }
    }
    const meta = parseChapterMeta(nextUnread, 0)
    return { title: meta.storyTitle, storyNum: meta.storyNum, partNum: 1 }
  })()

  const selectedStory = useMemo(
    () => (activeStoryKey ? storyGroups.find((g) => g.key === activeStoryKey) || null : null),
    [activeStoryKey, storyGroups]
  )

  // LEVEL 3: Inside a specific Story -> show its Parts / Chapters (numbered PART 01..N per story)
  if (selectedStory) {
    const storyChapters = selectedStory.allChapters
    const storyDone = storyChapters.filter((c) => doneIds.includes(c.id)).length
    const storyDur = storyChapters.reduce((acc, c) => acc + (c.duration || 0), 0)
    const storyPct = storyChapters.length ? Math.round((storyDone / storyChapters.length) * 100) : 0
    const storyNextUnread = storyChapters.find((c) => !doneIds.includes(c.id)) || storyChapters[0] || null
    const partWord = storyChapters.length === 1 ? 'Part' : 'Parts'

    const visibleChapters = storyChapters.filter((ch) => {
      const isDone = doneIds.includes(ch.id)
      const isFav = favs.includes(ch.id)
      return (
        filterMode === 'all' ||
        (filterMode === 'unread' && !isDone) ||
        (filterMode === 'done' && isDone) ||
        (filterMode === 'favs' && isFav)
      )
    })

    return (
      <main className="page grid-bg rd-reader-page rd-book-page">
        <div className="rd-reader-top rd-book-top">
          <button
            type="button"
            className="rd-back-btn"
            onClick={() => {
              setFilterMode('all')
              onSelectStoryKey(null)
            }}
          >
            ← All Stories · {book.title}
          </button>
          <div className="rd-book-progress-pill">
            ✓ {storyDone} / {storyChapters.length} {partWord} Read ({storyPct}%)
          </div>
        </div>

        <header className="rd-hero-banner rd-book-hero">
          {(selectedStory.cover || book.cover) && (
            <>
              <img className="rd-hero-bg" src={selectedStory.cover || book.cover} alt="" aria-hidden="true" />
              <div className="rd-hero-scrim" />
            </>
          )}
          <div className="rd-hero-content">
            <div className="rd-hero-badges">
              <span className="rd-badge-type">STORY {toRoman(selectedStory.storyNum)}</span>
              <span className="rd-badge-lvl">{book.level || 'C1'}</span>
              {book.author && <span className="rd-badge-voice">✍️ {book.author}</span>}
              <span className="rd-badge-voice">📖 {storyChapters.length} {partWord}</span>
              <span className="rd-badge-voice">🎧 {formatClock(storyDur)}</span>
            </div>
            <h1 className="rd-reader-title">{selectedStory.title}</h1>
            {selectedStory.arTitle && <p className="rd-reader-ar-title" dir="rtl">{selectedStory.arTitle}</p>}
            {selectedStory.summaryAr && <p className="rd-book-hero-desc" dir="rtl">{selectedStory.summaryAr}</p>}

            <div className="rd-book-hero-footer">
              <div className="rd-book-bar-wrap">
                <div className="rd-book-bar-meta">
                  <span>Story Progress</span>
                  <strong>{storyDone} of {storyChapters.length} completed · {storyPct}%</strong>
                </div>
                <div className="rd-book-bar-track">
                  <div className="rd-book-bar-fill" style={{ width: `${storyPct}%` }} />
                </div>
              </div>
              {storyNextUnread && (
                <button
                  type="button"
                  className="rd-book-resume-btn"
                  onClick={() => onSelectChapter(storyNextUnread.id)}
                >
                  ▶ {storyDone > 0 && storyDone < storyChapters.length
                    ? `Continue · Part ${storyNextUnread._storyPartNum}`
                    : 'Start Reading · Part 1'}
                </button>
              )}
            </div>
          </div>
        </header>

        <section className="rd-chapters-wrap">
          <div className="rd-chapters-toolbar">
            <div className="rd-chapters-filters" role="tablist" aria-label="Filter parts">
              {[
                { id: 'all', label: `All (${storyChapters.length})` },
                { id: 'unread', label: `Unread (${storyChapters.length - storyDone})` },
                { id: 'done', label: `Completed (${storyDone})` },
                { id: 'favs', label: `♥ Saved (${storyChapters.filter((c) => favs.includes(c.id)).length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`rd-ch-filter ${filterMode === tab.id ? 'active' : ''}`}
                  onClick={() => setFilterMode(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="rd-view-switch" aria-label="Layout view">
              <button
                type="button"
                className={`rd-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
                title="Grid View"
              >
                ▦ Grid
              </button>
              <button
                type="button"
                className={`rd-view-btn ${viewMode === 'list' ? 'active' : ''}`}
                onClick={() => setViewMode('list')}
                title="Compact List View"
              >
                ☰ List
              </button>
            </div>
          </div>

          {visibleChapters.length === 0 ? (
            <div className="rd-empty" dir="rtl">
              لا توجد أجزاء مطابقة لهذا الفلتر حالياً.
            </div>
          ) : (
            <div className={viewMode === 'grid' ? 'rd-parts-grid rd-parts-grid-flat' : 'rd-parts-list rd-parts-list-flat'}>
              {visibleChapters.map((ch) => {
                const isDone = doneIds.includes(ch.id)
                const isFav = favs.includes(ch.id)
                const isNext = storyNextUnread && storyNextUnread.id === ch.id && !isDone
                const keyWordsCount = ch.glossaryCount ?? Object.keys(ch.glossary || {}).length
                const hasDual = ch.accents && Object.keys(ch.accents).length > 1
                const partNumStr = String(ch._storyPartNum).padStart(2, '0')
                const { partLabelEn, partLabelAr, isFinale, thumb } = ch._meta

                if (viewMode === 'list') {
                  return (
                    <article
                      key={ch.id}
                      className={`rd-part-row ${isDone ? 'done' : ''} ${isNext ? 'is-next' : ''}`}
                      onClick={() => onSelectChapter(ch.id)}
                    >
                      <div className="rd-part-row-num">
                        {isDone ? '✓' : partNumStr}
                      </div>
                      {thumb && (
                        <img className="rd-part-row-thumb" src={thumb} alt="" loading="lazy" />
                      )}
                      <div className="rd-part-row-body">
                        <div className="rd-part-row-top">
                          <h3 className="rd-part-row-title">{partLabelEn}</h3>
                          {partLabelAr && <span className="rd-part-row-ar" dir="rtl">{partLabelAr}</span>}
                          {isNext && <span className="rd-pill-next">Up Next</span>}
                          {isFinale && <span className="rd-pill-finale">Finale</span>}
                        </div>
                        {ch.summaryAr && <p className="rd-part-row-desc" dir="rtl">{ch.summaryAr}</p>}
                        <div className="rd-part-meta-strip">
                          <span>🎧 {formatClock(ch.duration)}</span>
                          {hasDual && <span>UK · US</span>}
                          <span>{keyWordsCount} key words</span>
                        </div>
                      </div>
                      <div className="rd-part-row-actions">
                        <button
                          type="button"
                          className={`rd-heart ${isFav ? 'on' : ''}`}
                          onClick={(e) => { e.stopPropagation(); onToggleFav(ch.id) }}
                          aria-label="Favorite chapter"
                        >
                          {isFav ? '♥' : '♡'}
                        </button>
                        <span className="rd-chapter-cta">
                          {isDone ? 'Again →' : 'Read →'}
                        </span>
                      </div>
                    </article>
                  )
                }

                return (
                  <article
                    key={ch.id}
                    className={`rd-part-card ${isDone ? 'done' : ''} ${isNext ? 'is-next' : ''}`}
                    onClick={() => onSelectChapter(ch.id)}
                  >
                    <div className="rd-part-thumb-wrap">
                      {thumb && (
                        <img className="rd-part-thumb" src={thumb} alt={partLabelEn} loading="lazy" />
                      )}
                      <div className="rd-part-thumb-scrim" />
                      <div className="rd-part-thumb-top">
                        <span className={`rd-part-num-badge ${isDone ? 'done' : ''}`}>
                          {isDone ? '✓ Done' : `PART ${partNumStr}`}
                        </span>
                        <div className="rd-part-top-right">
                          {isNext && <span className="rd-pill-next">Up Next</span>}
                          {isFinale && <span className="rd-pill-finale">Finale</span>}
                          <button
                            type="button"
                            className={`rd-heart rd-part-heart ${isFav ? 'on' : ''}`}
                            onClick={(e) => { e.stopPropagation(); onToggleFav(ch.id) }}
                            aria-label="Favorite chapter"
                          >
                            {isFav ? '♥' : '♡'}
                          </button>
                        </div>
                      </div>
                      <div className="rd-part-thumb-bottom">
                        <span className="rd-part-dur">🎧 {formatClock(ch.duration)}</span>
                        {hasDual && <span className="rd-part-dual">UK · US</span>}
                      </div>
                    </div>

                    <div className="rd-part-card-body">
                      <div className="rd-part-titles-row">
                        <h3 className="rd-part-card-title">{partLabelEn}</h3>
                        {partLabelAr && <span className="rd-part-card-ar" dir="rtl">{partLabelAr}</span>}
                      </div>
                      {ch.summaryAr && (
                        <p className="rd-part-card-desc" dir="rtl">{ch.summaryAr}</p>
                      )}
                      <div className="rd-part-card-foot">
                        <span className="rd-part-words">{keyWordsCount} key words</span>
                        <span className="rd-part-go">
                          {isDone ? 'Read again →' : 'Read & Listen →'}
                        </span>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </main>
    )
  }

  // LEVEL 2: Book Overview -> Visual Story Cards Grid (each story with its own cover image)
  return (
    <main className="page grid-bg rd-reader-page rd-book-page">
      <div className="rd-reader-top rd-book-top">
        <button type="button" className="rd-back-btn" onClick={onBack}>
          ← Back to Reading
        </button>
        <div className="rd-book-progress-pill">
          ✓ {doneCount} / {chapters.length} Parts Read ({pct}%)
        </div>
      </div>

      <header className="rd-hero-banner rd-book-hero">
        {book.cover && (
          <>
            <img className="rd-hero-bg" src={book.cover} alt="" aria-hidden="true" />
            <div className="rd-hero-scrim" />
          </>
        )}
        <div className="rd-hero-content">
          <div className="rd-hero-badges">
            <span className="rd-badge-type">{readingTypeLabel(book.type || 'novel')}</span>
            <span className="rd-badge-lvl">{book.level || 'C1'}</span>
            {book.author && <span className="rd-badge-voice">✍️ {book.author}</span>}
            <span className="rd-badge-voice">📚 {storyGroups.length} {storyGroups.length === 1 ? 'Story' : 'Stories'} · {chapters.length} Parts</span>
            <span className="rd-badge-voice">🎧 {formatClock(totalDur)} total</span>
          </div>
          <h1 className="rd-reader-title">{book.title}</h1>
          {book.arTitle && <p className="rd-reader-ar-title" dir="rtl">{book.arTitle}</p>}
          {book.summaryAr && <p className="rd-book-hero-desc" dir="rtl">{book.summaryAr}</p>}

          <div className="rd-book-hero-footer">
            <div className="rd-book-bar-wrap">
              <div className="rd-book-bar-meta">
                <span>Book Progress</span>
                <strong>{doneCount} of {chapters.length} completed · {pct}%</strong>
              </div>
              <div className="rd-book-bar-track">
                <div className="rd-book-bar-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
            {nextUnread && (
              <button
                type="button"
                className="rd-book-resume-btn"
                onClick={() => onSelectChapter(nextUnread.id)}
              >
                ▶ {doneCount > 0 && doneCount < chapters.length
                  ? `Continue · ${nextUnreadInfo?.title || ''} (Part ${nextUnreadInfo?.partNum || 1})`
                  : `Start Reading · ${storyGroups[0]?.title || 'Story I'}`}
              </button>
            )}
          </div>
        </div>
      </header>

      <section className="rd-chapters-wrap">
        <div className="rd-stories-heading">
          <div>
            <h2 className="rd-stories-h2">Stories in this Book</h2>
            <p className="rd-stories-sub" dir="rtl">اختر القصة للدخول إلى أجزائها الصوتية المتزامنة</p>
          </div>
          <span className="rd-stories-total">{storyGroups.length} {storyGroups.length === 1 ? 'Story' : 'Stories'}</span>
        </div>

        <div className="rd-stories-grid">
          {storyGroups.map((group) => {
            const groupDone = group.allChapters.filter((c) => doneIds.includes(c.id)).length
            const groupFavs = group.allChapters.filter((c) => favs.includes(c.id)).length
            const groupTotal = group.allChapters.length
            const groupPct = groupTotal ? Math.round((groupDone / groupTotal) * 100) : 0
            const groupDur = group.allChapters.reduce((acc, c) => acc + (c.duration || 0), 0)
            const groupComplete = groupDone === groupTotal && groupTotal > 0
            const partWord = groupTotal === 1 ? 'Part' : 'Parts'
            const hasDual = group.allChapters.some((c) => c.accents && Object.keys(c.accents).length > 1)

            return (
              <article
                key={group.key}
                className={`rd-story-card ${groupComplete ? 'is-complete' : ''}`}
                onClick={() => {
                  const targetFilter = initialFilter === 'favs' && groupFavs > 0 ? 'favs' : 'all'
                  setFilterMode(targetFilter)
                  onSelectStoryKey(group.key, targetFilter)
                }}
              >
                <div className="rd-story-card-cover-wrap">
                  {group.cover && (
                    <img
                      className="rd-story-card-cover"
                      src={group.cover}
                      alt={group.title}
                      loading="lazy"
                    />
                  )}
                  <div className="rd-story-card-scrim" />
                  <div className="rd-story-card-top">
                    <span className="rd-story-card-badge">STORY {toRoman(group.storyNum)}</span>
                    <span className={`rd-story-card-status ${groupComplete ? 'done' : ''}`}>
                      {groupComplete ? '✓ Completed' : `${groupDone} / ${groupTotal}`}
                    </span>
                  </div>
                  <div className="rd-story-card-bottom">
                    <span className="rd-part-dur">🎧 {formatClock(groupDur)}</span>
                    <div className="rd-story-card-pills">
                      {groupFavs > 0 && (
                        <span className="rd-story-card-favs">♥ {groupFavs}</span>
                      )}
                      <span className="rd-story-card-parts">{groupTotal} {partWord}</span>
                      {hasDual && <span className="rd-part-dual">UK · US</span>}
                    </div>
                  </div>
                </div>

                <div className="rd-story-card-body">
                  <h3 className="rd-story-card-title">{group.title}</h3>
                  {group.arTitle && (
                    <p className="rd-story-card-ar" dir="rtl">{group.arTitle}</p>
                  )}
                  {group.summaryAr && (
                    <p className="rd-story-card-desc" dir="rtl">{group.summaryAr}</p>
                  )}

                  <div className="rd-story-card-progress">
                    <div className="rd-story-card-bar">
                      <div className="rd-story-card-fill" style={{ width: `${groupPct}%` }} />
                    </div>
                  </div>

                  <div className="rd-story-card-foot">
                    <span className="rd-story-card-meta">
                      {groupDone > 0 ? `${groupPct}% read` : 'Ready to read'}
                    </span>
                    <span className="rd-story-card-cta">
                      Open Chapters →
                    </span>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </main>
  )
}
