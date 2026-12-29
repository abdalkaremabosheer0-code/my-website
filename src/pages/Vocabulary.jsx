import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { VOCAB_LEVELS, VOCAB_TOPICS, VOCAB_WORDS, PHRASAL_WORDS, REGULAR_WORDS, getWordOfTheDay, topicLabel, speakWord } from '../data/vocabulary.js'
import './Vocabulary.css'

const KNOWN_KEY = 'sayit-known-words'
const FAVS_KEY = 'sayit-vocab-favs'
const DECK_KEY = 'sayit-vocab-study-set'
const STUDIED_KEY = 'sayit-vocab-studied'
const FREE_KEY = 'sayit-vocab-free-set'
const MY_WORDS_KEY = 'sayit-my-words'
const MIN_STUDY = 5
const MAX_STUDY = 10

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

function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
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

function buildWordFormsRegex(target) {
  const rawForms = [
    target.word,
    ...(Array.isArray(target.family) ? target.family.map((f) => f?.form) : []),
  ].filter(Boolean)
  const stems = new Set(rawForms)
  const lw = String(target.word || '').toLowerCase()
  if (lw.length >= 5 && lw.endsWith('e')) stems.add(lw.slice(0, -1))
  if (lw.length >= 5 && lw.endsWith('y')) stems.add(`${lw.slice(0, -1)}i`)
  const escaped = [...stems]
    .sort((a, b) => b.length - a.length)
    .map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return escaped.length ? new RegExp(`\\b(?:${escaped.join('|')})\\w*\\b`, 'gi') : null
}

// يبني أسئلة متنوعة: (معنى عربي، عكسي إنجليزي، أكمل الفراغ من المثال، مرادف/ضد)
function buildVariedQuiz(pool, allWords) {
  if (!pool.length) return []
  const items = shuffle(pool)

  return items.map((target, idx) => {
    const others = shuffle(allWords.filter((w) => w.slug !== target.slug))
    const blankRe = buildWordFormsRegex(target)
    const canBlank = Boolean(target.examples[0] && blankRe && blankRe.test(target.examples[0].en))
    const synList = (target.synonyms || []).filter(Boolean)
    const antList = (target.antonyms || []).filter(Boolean)

    // Distribute question types smoothly across the round
    const slot = idx % 4
    let qType = 'en-to-ar'
    if (slot === 1) qType = 'ar-to-en'
    else if (slot === 2 && canBlank) qType = 'fill-blank'
    else if (slot === 3 && (synList.length > 0 || antList.length > 0)) qType = antList.length > 0 && idx % 2 === 1 ? 'antonym' : 'synonym'

    if (qType === 'ar-to-en') {
      const distractors = others.slice(0, 3).map((w) => ({ id: w.slug, label: w.word, rtl: false }))
      return {
        type: 'ar-to-en',
        badge: 'AR → EN',
        promptAr: 'اختر الكلمة الإنجليزية المطابقة لهذا المعنى:',
        mainText: target.ar,
        mainRtl: true,
        allowAudio: false,
        hintText: `Starts with "${target.word[0].toUpperCase()}" · ${target.word.length} letters · ${target.pos}`,
        hintRtl: false,
        target,
        correctId: target.slug,
        options: shuffle([{ id: target.slug, label: target.word, rtl: false }, ...distractors]),
      }
    }

    if (qType === 'fill-blank' && blankRe) {
      blankRe.lastIndex = 0
      const blanked = target.examples[0].en.replace(blankRe, '______')
      const distractors = others.slice(0, 3).map((w) => ({ id: w.slug, label: w.word, rtl: false }))
      return {
        type: 'fill-blank',
        badge: 'FILL IN THE BLANK',
        promptAr: 'أكمل الفراغ بالكلمة المناسبة للسياق:',
        mainText: `“${blanked}”`,
        mainRtl: false,
        allowAudio: false,
        hintText: `Starts with "${target.word[0].toUpperCase()}" · ${target.word.length} letters · ${target.pos}`,
        hintRtl: false,
        target,
        correctId: target.slug,
        options: shuffle([{ id: target.slug, label: target.word, rtl: false }, ...distractors]),
      }
    }

    if (qType === 'synonym' || qType === 'antonym') {
      const isAnt = qType === 'antonym' && antList.length > 0
      const answerText = isAnt ? antList[0] : synList[0]
      const forbidden = new Set([
        target.word.toLowerCase(),
        answerText.toLowerCase(),
        ...synList.map((s) => s.toLowerCase()),
        ...antList.map((a) => a.toLowerCase()),
      ])
      const poolStrings = shuffle(
        allWords.flatMap((w) => [w.word, ...(w.synonyms || []), ...(w.antonyms || [])]),
      ).filter((s) => s && !forbidden.has(s.toLowerCase()))
      const uniqueDistractors = []
      for (const s of poolStrings) {
        if (uniqueDistractors.length >= 3) break
        if (!uniqueDistractors.some((u) => u.toLowerCase() === s.toLowerCase())) {
          uniqueDistractors.push(s)
        }
      }
      if (uniqueDistractors.length === 3) {
        return {
          type: isAnt ? 'antonym' : 'synonym',
          badge: isAnt ? 'ANTONYM (الضد)' : 'SYNONYM (المرادف)',
          promptAr: isAnt
            ? `اختر الكلمة المضادة في المعنى لـ "${target.word}":`
            : `اختر المرادف الأقرب في المعنى لـ "${target.word}":`,
          mainText: target.word,
          mainRtl: false,
          allowAudio: true,
          hintText: target.examples[0] ? `“${target.examples[0].en}”` : '',
          target,
          correctId: 'ans',
          options: shuffle([
            { id: 'ans', label: answerText, rtl: false },
            ...uniqueDistractors.map((d, di) => ({ id: `d-${di}`, label: d, rtl: false })),
          ]),
        }
      }
    }

    // Default: EN -> AR
    const distractors = others
      .filter((w) => w.ar !== target.ar)
      .slice(0, 3)
      .map((w) => ({ id: w.slug, label: w.ar, rtl: true }))
    return {
      type: 'en-to-ar',
      badge: 'EN → AR',
      promptAr: 'اختر المعنى العربي الصحيح لهذه الكلمة:',
      mainText: target.word,
      mainRtl: false,
      allowAudio: true,
      hintText: target.examples[0] ? `“${target.examples[0].en}”` : '',
      target,
      correctId: target.slug,
      options: shuffle([{ id: target.slug, label: target.ar, rtl: true }, ...distractors]),
    }
  })
}

export default function Vocabulary() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const tab = rawTab === 'phrasal' || rawTab === 'flashcards' || rawTab === 'quiz' ? rawTab : 'browse'
  const isPhrasalTab = tab === 'phrasal'
  const isListTab = tab === 'browse' || isPhrasalTab
  const rawLvl = searchParams.get('level')
  const level = VOCAB_LEVELS.includes(rawLvl) ? rawLvl : 'All'
  const rawTopic = searchParams.get('topic')
  const topic = VOCAB_TOPICS.some((t) => t.id === rawTopic) ? rawTopic : 'all'
  const favOnly = searchParams.get('favs') === '1'

  const updateUrlParams = (patch, push = false) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(patch)) {
          if (!v || v === 'browse' || v === 'All' || v === 'all' || v === '0') {
            next.delete(k)
          } else {
            next.set(k, String(v))
          }
        }
        return next
      },
      { replace: !push },
    )
  }

  const setTab = (nextTab) =>
    updateUrlParams({ tab: nextTab, ...(nextTab === 'phrasal' ? { topic: 'all' } : {}) }, true)
  const setLevel = (nextLvl) => updateUrlParams({ level: nextLvl, favs: '0' }, false)
  const setTopic = (nextTopic) => updateUrlParams({ topic: nextTopic, favs: '0' }, false)
  const setFavOnly = (updater) => {
    const val = typeof updater === 'function' ? updater(favOnly) : Boolean(updater)
    updateUrlParams({ favs: val ? '1' : '0' }, false)
  }

  // 'study' = مسار الدراسة المنظم | 'free' = مراجعة واختبار حر منفصل
  const [practiceSource, setPracticeSource] = useState('study')
  const [query, setQuery] = useState('')
  const [freeQuery, setFreeQuery] = useState('')
  const [notice, setNotice] = useState('')

  const [known, setKnown] = useState(() => loadList(KNOWN_KEY))
  const [favs, setFavs] = useState(() => loadList(FAVS_KEY))
  const [studied, setStudied] = useState(() => loadList(STUDIED_KEY))
  const [selected, setSelected] = useState(() => loadList(DECK_KEY).slice(0, MAX_STUDY))
  const [freeSlugs, setFreeSlugs] = useState(() => loadList(FREE_KEY))
  const [myWords, setMyWords] = useState(() => loadList(MY_WORDS_KEY))

  // Flashcards state
  const [fcIdx, setFcIdx] = useState(0)
  const [fcFlipped, setFcFlipped] = useState(false)

  // Quick Quiz state
  const [qzRound, setQzRound] = useState([])
  const [qzIdx, setQzIdx] = useState(0)
  const [qzPicked, setQzPicked] = useState(null)
  const [qzHint, setQzHint] = useState(false)
  const [qzCorrect, setQzCorrect] = useState([])

  useEffect(() => {
    const refresh = () => {
      setKnown(loadList(KNOWN_KEY))
      setFavs(loadList(FAVS_KEY))
      setStudied(loadList(STUDIED_KEY))
      setSelected(loadList(DECK_KEY).slice(0, MAX_STUDY))
      setFreeSlugs(loadList(FREE_KEY))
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
  }, [])

  useEffect(() => saveList(KNOWN_KEY, known), [known])
  useEffect(() => saveList(FAVS_KEY, favs), [favs])
  useEffect(() => saveList(STUDIED_KEY, studied), [studied])
  useEffect(() => saveList(DECK_KEY, selected), [selected])
  useEffect(() => saveList(FREE_KEY, freeSlugs), [freeSlugs])

  const flashNotice = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice((cur) => (cur === msg ? '' : cur)), 3200)
  }

  const toggleFav = (slug) =>
    setFavs((f) => (f.includes(slug) ? f.filter((x) => x !== slug) : [...f, slug]))

  const toggleSelect = (slug) => {
    setSelected((s) => {
      if (s.includes(slug)) return s.filter((x) => x !== slug)
      if (s.length >= MAX_STUDY) {
        flashNotice(`الحد الأقصى لمجموعة الدراسة هو ${MAX_STUDY} كلمات. خلّص مجموعتك أو اضغط Clear لتضيف كلمات جديدة.`)
        return s
      }
      return [...s, slug]
    })
  }

  const toggleFreeSlug = (slug) => {
    setFreeSlugs((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]))
  }

  const isSavedInMyWords = (wordText) => {
    const lw = String(wordText || '').trim().toLowerCase()
    return Boolean(lw) && myWords.some((item) => String(item.en || '').trim().toLowerCase() === lw)
  }

  const saveWordToMyWords = (entry) => {
    if (!entry?.word) return
    const lw = entry.word.trim().toLowerCase()
    setMyWords((prev) => {
      if (prev.some((item) => String(item.en || '').trim().toLowerCase() === lw)) {
        return prev
      }
      const nextItem = {
        id: `vocabulary:${entry.slug}`,
        en: entry.word,
        ar: entry.ar || '',
        source: 'vocabulary',
        ...(entry.examples?.[0]?.en ? { sentence: entry.examples[0].en } : {}),
        ...(entry.examples?.[0]?.ar ? { sentenceAr: entry.examples[0].ar } : {}),
        videoTitle: `Vocabulary · ${entry.level}`,
        at: Date.now(),
      }
      const next = [nextItem, ...prev]
      saveList(MY_WORDS_KEY, next)
      window.dispatchEvent(new Event('sayit:words'))
      flashNotice(`تمت إضافة "${entry.word}" إلى صفحة My Words ✓`)
      return next
    })
  }

  const q = query.trim().toLowerCase()
  const tabPool = isPhrasalTab ? PHRASAL_WORDS : REGULAR_WORDS
  const list = useMemo(
    () =>
      tabPool.filter((w) => {
        if (favOnly && !favs.includes(w.slug)) return false
        if (level !== 'All' && w.level !== level) return false
        if (!isPhrasalTab && topic !== 'all' && w.topic !== topic) return false
        if (!q) return true
        return (
          w.word.toLowerCase().includes(q) ||
          w.ar.includes(q) ||
          w.definition.toLowerCase().includes(q) ||
          w.synonyms.some((s) => s.toLowerCase().includes(q))
        )
      }),
    [tabPool, isPhrasalTab, favOnly, favs, level, topic, q],
  )

  const wordMap = useMemo(() => new Map(VOCAB_WORDS.map((w) => [w.slug, w])), [])
  const studyDeck = useMemo(() => selected.map((s) => wordMap.get(s)).filter(Boolean), [selected, wordMap])
  const freeDeck = useMemo(() => freeSlugs.map((s) => wordMap.get(s)).filter(Boolean), [freeSlugs, wordMap])

  const unstudiedInDeck = useMemo(() => studyDeck.filter((w) => !studied.includes(w.slug)), [studyDeck, studied])
  const studiedCountInDeck = studyDeck.length - unstudiedInDeck.length
  const hasMinStudy = studyDeck.length >= MIN_STUDY
  const readyForReview = hasMinStudy && unstudiedInDeck.length === 0

  const activeDeck = practiceSource === 'free' ? freeDeck : studyDeck

  const pickRandomStudySet = (count) => {
    const cap = Math.min(count, MAX_STUDY)
    const basePool = list.length >= cap ? list : VOCAB_WORDS
    const unmastered = basePool.filter((w) => !known.includes(w.word))
    const source = unmastered.length >= cap ? unmastered : basePool
    const pickedSlugs = shuffle(source).slice(0, Math.min(cap, source.length)).map((w) => w.slug)
    setSelected(pickedSlugs)
    setFcIdx(0)
    setFcFlipped(false)
    setQzRound([])
    flashNotice(`تم اختيار ${pickedSlugs.length} كلمات للدراسة. ابدأ بدراسة بطاقاتها أولاً!`)
  }

  const pickRandomFree = (count, startQuizNow = false) => {
    const pickedSlugs = shuffle(VOCAB_WORDS).slice(0, Math.min(count, VOCAB_WORDS.length)).map((w) => w.slug)
    setFreeSlugs(pickedSlugs)
    setFcIdx(0)
    setFcFlipped(false)
    if (startQuizNow) {
      const deckWords = pickedSlugs.map((s) => wordMap.get(s)).filter(Boolean)
      setQzRound(buildVariedQuiz(deckWords, VOCAB_WORDS))
      setQzIdx(0)
      setQzPicked(null)
      setQzHint(false)
      setQzCorrect([])
    }
  }

  const startQuizFrom = (deck) => {
    if (!deck.length) {
      setQzRound([])
      setQzIdx(0)
      setQzPicked(null)
      setQzHint(false)
      setQzCorrect([])
      return
    }
    setQzRound(buildVariedQuiz(deck, VOCAB_WORDS))
    setQzIdx(0)
    setQzPicked(null)
    setQzHint(false)
    setQzCorrect([])
  }

  const openQuizTab = (src = practiceSource) => {
    setPracticeSource(src)
    const targetDeck = src === 'free' ? freeDeck : studyDeck
    if (src === 'free' || readyForReview) startQuizFrom(targetDeck)
    else setQzRound([])
    setTab('quiz')
  }

  const openFlashcardsTab = (src = practiceSource) => {
    setPracticeSource(src)
    setFcIdx(0)
    setFcFlipped(false)
    setTab('flashcards')
  }

  const safeFcIdx = activeDeck.length > 0 ? fcIdx % activeDeck.length : 0
  const fcCard = activeDeck[safeFcIdx] || null
  const canUseFlashcards = practiceSource === 'free' ? freeDeck.length > 0 : readyForReview

  // Keyboard shortcuts for Flashcards
  useEffect(() => {
    if (tab !== 'flashcards' || !canUseFlashcards || !activeDeck.length) return undefined
    const onKey = (e) => {
      const t = e.target
      const tag = t && t.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return
      if (e.code === 'Space') {
        if (t && t.closest && t.closest('button, a, [role="button"]')) return
        e.preventDefault()
        setFcFlipped((f) => !f)
      } else if (e.key === 'ArrowRight') {
        setFcFlipped(false)
        setFcIdx((i) => (i + 1) % activeDeck.length)
      } else if (e.key === 'ArrowLeft') {
        setFcFlipped(false)
        setFcIdx((i) => (i - 1 + activeDeck.length) % activeDeck.length)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tab, canUseFlashcards, activeDeck.length])

  const knownCount = VOCAB_WORDS.filter((w) => known.includes(w.word)).length
  const pct = VOCAB_WORDS.length ? Math.round((knownCount / VOCAB_WORDS.length) * 100) : 0
  const hasFilter = level !== 'All' || (!isPhrasalTab && topic !== 'all') || favOnly || Boolean(q)
  const wotd = getWordOfTheDay()

  const resetFilters = () => {
    updateUrlParams({ level: 'All', topic: 'all', favs: '0' }, false)
    setQuery('')
  }

  const qzCurrent = qzRound[qzIdx] || null
  const qzDone = qzRound.length > 0 && qzIdx >= qzRound.length

  const fq = freeQuery.trim().toLowerCase()
  const freePickerList = useMemo(
    () =>
      VOCAB_WORDS.filter((w) => !fq || w.word.toLowerCase().includes(fq) || w.ar.includes(fq)),
    [fq],
  )

  const renderSourceSwitcher = (mode) => (
    <div className="vb-source-switch">
      <button
        type="button"
        className={`vb-src-btn ${practiceSource === 'study' ? 'on' : ''}`}
        onClick={() => {
          setPracticeSource('study')
          setFcIdx(0)
          setFcFlipped(false)
          if (mode === 'quiz') {
            if (readyForReview) startQuizFrom(studyDeck)
            else setQzRound([])
          }
        }}
      >
        {!readyForReview && '🔒 '}Study Set ({studyDeck.length}/{MAX_STUDY})
      </button>
      <button
        type="button"
        className={`vb-src-btn ${practiceSource === 'free' ? 'on' : ''}`}
        onClick={() => {
          setPracticeSource('free')
          setFcIdx(0)
          setFcFlipped(false)
          if (mode === 'quiz') startQuizFrom(freeDeck)
        }}
      >
        Free Practice ({freeDeck.length})
      </button>
    </div>
  )

  const renderFreePicker = (isQuiz) => (
    <div className="vb-free-box">
      <div className="vb-free-head">
        <div dir="rtl">
          <b>المراجعة والاختبار الحر (منفصل تماماً عن Study Set)</b>
          <small>اختار أي كلمات بدك تراجعها أو تختبر نفسك فيها بدون ما تأثر على مجموعة الدراسة الأساسية.</small>
        </div>
        <div className="vb-deck-actions">
          <button type="button" className="vb-deck-btn" onClick={() => pickRandomFree(5, isQuiz)}>🎲 Random 5</button>
          <button type="button" className="vb-deck-btn" onClick={() => pickRandomFree(10, isQuiz)}>🎲 Random 10</button>
          {knownCount > 0 && (
            <button
              type="button"
              className="vb-deck-btn"
              onClick={() => {
                const masteredSlugs = VOCAB_WORDS.filter((w) => known.includes(w.word)).map((w) => w.slug)
                setFreeSlugs(masteredSlugs)
                if (isQuiz) startQuizFrom(VOCAB_WORDS.filter((w) => known.includes(w.word)))
              }}
            >
              ★ Mastered ({knownCount})
            </button>
          )}
          {freeSlugs.length > 0 && (
            <button type="button" className="vb-deck-btn ghost" onClick={() => { setFreeSlugs([]); if (isQuiz) setQzRound([]) }}>
              Clear
            </button>
          )}
        </div>
      </div>

      <input
        className="vb-free-search"
        type="search"
        placeholder="Filter words to add to Free Practice…"
        value={freeQuery}
        onChange={(e) => setFreeQuery(e.target.value)}
      />
      <div className="vb-free-chips">
        {freePickerList.map((w) => {
          const on = freeSlugs.includes(w.slug)
          return (
            <button
              key={w.slug}
              type="button"
              className={`vb-free-chip ${on ? 'on' : ''}`}
              onClick={() => toggleFreeSlug(w.slug)}
            >
              {on ? '✓ ' : '+ '}{w.word}
            </button>
          )
        })}
      </div>
      {isQuiz && freeDeck.length > 0 && (
        <div className="vb-free-start">
          <button type="button" className="vb-fc-btn pink small" onClick={() => startQuizFrom(freeDeck)}>
            Start Quiz on these {freeDeck.length} words →
          </button>
        </div>
      )}
    </div>
  )

  const renderStudyGate = () => (
    <div className="vb-gate">
      <div className="vb-gate-icon">🔒</div>
      {!hasMinStudy ? (
        <>
          <h3 dir="rtl">
            {studyDeck.length === 0
              ? `اختار من ${MIN_STUDY} إلى ${MAX_STUDY} كلمات للدراسة أولاً`
              : `أضف ${MIN_STUDY - studyDeck.length} كلمات إضافية على الأقل (${studyDeck.length} / ${MIN_STUDY})`}
          </h3>
          <p dir="rtl">
            الحد الأدنى لمجموعة الدراسة هو <b>{MIN_STUDY} كلمات</b> (والأقصى {MAX_STUDY}) عشان تفتح المراجعة والاختبار وتاخد شارة ★ Mastered.
          </p>
          <div className="vb-qz-done-actions">
            <button type="button" className="vb-fc-btn pink" onClick={() => pickRandomStudySet(5)}>
              🎲 Pick 5 random words
            </button>
            <button type="button" className="vb-fc-btn yellow" onClick={() => pickRandomStudySet(10)}>
              🎲 Pick 10 random words
            </button>
            <button type="button" className="vb-fc-btn ghost" onClick={() => setTab('browse')}>
              ← Choose manually
            </button>
          </div>
        </>
      ) : (
        <>
          <h3 dir="rtl">ادرس كلمات مجموعتك أولاً ({studiedCountInDeck} / {studyDeck.length})</h3>
          <p dir="rtl">
            عشان تكون دراسة حقيقية مش حفظ عشوائي، لازم تمرّ على صفحة كل كلمة وبعدها بتفتحلك الـ Flashcards والاختبار تلقائياً.
          </p>
          <div className="vb-gate-list">
            {studyDeck.map((w) => {
              const done = studied.includes(w.slug)
              return (
                <Link key={w.slug} to={`/vocabulary/${w.slug}`} className={`vb-gate-chip ${done ? 'done' : ''}`}>
                  <span>{done ? '✓' : '○'}</span> {w.word}
                </Link>
              )
            })}
          </div>
          {unstudiedInDeck[0] && (
            <button
              type="button"
              className="vb-fc-btn pink"
              onClick={() => navigate(`/vocabulary/${unstudiedInDeck[0].slug}`)}
            >
              Study “{unstudiedInDeck[0].word}” now →
            </button>
          )}
        </>
      )}
    </div>
  )

  return (
    <main className="page grid-bg vb-page">
      {notice && (
        <button type="button" className="vb-notice" dir="rtl" onClick={() => setNotice('')}>
          {notice} <span aria-hidden="true">×</span>
        </button>
      )}

      <header className="page-head fade-up vb-hero-head">
        <img className="vb-mascot-head" src="/images/pose-cards.png" alt="" draggable="false" />
        <div className="label">word by word</div>
        <h1 className="title-xl">Vocabulary</h1>
        <p className="ar-sub" dir="rtl">مسار دراسة منظم (من ٥ إلى ١٠ كلمات) لتصل لشارة «★ Mastered»، بالإضافة لمراجعة واختبار حر منفصل بأي وقت.</p>
      </header>

      <section className="vb-progress-box">
        <div className="vb-prog-head">
          <span><b>{knownCount}</b> / {VOCAB_WORDS.length} mastered (via Study Quiz)</span>
          <span>{pct}%</span>
        </div>
        <div className="vb-bar"><i style={{ width: `${pct}%` }} /></div>
      </section>

      {wotd && tab === 'browse' && (
        <section className="vb-wotd">
          <div className="vb-wotd-left">
            <div className="vb-badges">
              <span className="vb-wotd-tag">★ Word of the Day</span>
              <span className="vb-lvl">{wotd.level}</span>
              <span className="vb-topic">{topicLabel(wotd.topic)}</span>
            </div>
            <div className="vb-wotd-main">
              <Link className="vb-wotd-word" to={`/vocabulary/${wotd.slug}`} state={{ backSearch: searchParams.toString() }}>
                {wotd.word}
              </Link>
              <span className="vb-wotd-ar" dir="rtl">{wotd.ar}</span>
            </div>
            <p className="vb-wotd-def">{wotd.definition}</p>
          </div>
          <div className="vb-wotd-actions">
            <button type="button" className="vb-ico-btn" onClick={() => speakWord(wotd.word)} title="Normal speed">
              <SpeakIcon />
            </button>
            <button type="button" className="vb-slow-btn" onClick={() => speakWord(wotd.word, 0.62)} title="Slow pronunciation">
              0.7x
            </button>
            <button
              type="button"
              className={`vb-save-mw ${isSavedInMyWords(wotd.word) ? 'saved' : ''}`}
              onClick={() => saveWordToMyWords(wotd)}
            >
              {isSavedInMyWords(wotd.word) ? '✓ My Words' : '+ My Words'}
            </button>
            <Link className="vb-wotd-go" to={`/vocabulary/${wotd.slug}`} state={{ backSearch: searchParams.toString() }}>
              Open word →
            </Link>
          </div>
        </section>
      )}

      <section className="vb-shell">
        {/* Mode tabs */}
        <div className="vb-tabs" role="tablist">
          <button type="button" className={`vb-tab ${tab === 'browse' ? 'on' : ''}`} onClick={() => setTab('browse')}>
            Words ({REGULAR_WORDS.length})
          </button>
          <button type="button" className={`vb-tab ${tab === 'phrasal' ? 'on' : ''}`} onClick={() => setTab('phrasal')}>
            Phrasal Verbs ({PHRASAL_WORDS.length})
          </button>
          <button type="button" className={`vb-tab ${tab === 'flashcards' ? 'on' : ''}`} onClick={() => openFlashcardsTab(practiceSource)}>
            Flashcards
          </button>
          <button type="button" className={`vb-tab ${tab === 'quiz' ? 'on' : ''}`} onClick={() => openQuizTab(practiceSource)}>
            Quick Quiz
          </button>
        </div>

        {/* Active Study Set Bar (only shows Random 5 / Random 10 when Study Set is EMPTY so it never wipes active study!) */}
        {isListTab && (
          <div className="vb-deck-bar">
            <div className="vb-deck-info">
              <span className="vb-deck-badge">Study Set: <b>{studyDeck.length} / {MAX_STUDY}</b></span>
              {studyDeck.length > 0 && (
                <span className={`vb-deck-step ${readyForReview ? 'ready' : ''}`}>
                  Studied: {studiedCountInDeck}/{studyDeck.length} {readyForReview ? '✓' : ''}
                </span>
              )}
              <span className="vb-deck-sub" dir="rtl">
                {studyDeck.length === 0
                  ? `اختار من ${MIN_STUDY} إلى ${MAX_STUDY} كلمات أو ابدأ بمجموعة عشوائية`
                  : !hasMinStudy
                    ? `أضف ${MIN_STUDY - studyDeck.length} كلمات إضافية لتصل للحد الأدنى (${MIN_STUDY} كلمات)`
                    : readyForReview
                      ? 'خلصت دراسة المجموعة! راجعها واختبر نفسك لتاخد ★ Mastered'
                      : `باقي ${unstudiedInDeck.length} كلمة تحتاج دراسة صفحتها`}
              </span>
            </div>
            <div className="vb-deck-actions">
              {studyDeck.length === 0 && (
                <>
                  <button type="button" className="vb-deck-btn" onClick={() => pickRandomStudySet(5)}>
                    🎲 Random 5
                  </button>
                  <button type="button" className="vb-deck-btn" onClick={() => pickRandomStudySet(10)}>
                    🎲 Random 10
                  </button>
                </>
              )}
              {studyDeck.length > 0 && !readyForReview && unstudiedInDeck[0] && (
                <button
                  type="button"
                  className="vb-deck-btn pink"
                  onClick={() => navigate(`/vocabulary/${unstudiedInDeck[0].slug}`)}
                >
                  Study next ({unstudiedInDeck.length} left) →
                </button>
              )}
              {readyForReview && (
                <button type="button" className="vb-deck-btn pink" onClick={() => openFlashcardsTab('study')}>
                  Review in Flashcards →
                </button>
              )}
              {studyDeck.length > 0 && (
                <button type="button" className="vb-deck-btn ghost" onClick={() => { setSelected([]); setQzRound([]) }}>
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {/* ===================== TAB 1 & 2: WORDS / PHRASAL VERBS ===================== */}
        {isListTab && (
          <>
            <div className="vb-toolbar">
              <div className="vb-search-wrap">
                <span className="vb-search-ico"><SearchIcon /></span>
                <input
                  className="vb-search"
                  type="search"
                  placeholder={isPhrasalTab ? 'Search phrasal verb or meaning… ابحث عن فعل مركّب' : 'Search word, meaning, or synonym… ابحث عن كلمة'}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <button
                type="button"
                className={`vb-fav-toggle ${favOnly ? 'on' : ''}`}
                onClick={() => setFavOnly((v) => !v)}
              >
                <HeartIcon filled={favOnly} />
                <span>Favorites</span>
                {favs.length > 0 && <b>{favs.length}</b>}
              </button>
            </div>

            <div className="vb-filter-rows">
              <div className="vb-chip-row">
                <span className="vb-row-label">Level</span>
                {VOCAB_LEVELS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    className={`vb-chip ${level === l ? 'on' : ''}`}
                    onClick={() => setLevel(l)}
                  >
                    {l}
                  </button>
                ))}
              </div>

              {!isPhrasalTab && (
                <div className="vb-chip-row">
                  <span className="vb-row-label">Topic</span>
                  {VOCAB_TOPICS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`vb-chip ${topic === t.id ? 'on' : ''}`}
                      onClick={() => setTopic(t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="vb-meta-bar">
              <p className="vb-count">
                {list.length} of {tabPool.length} {isPhrasalTab ? 'phrasal verbs' : 'words'}
              </p>
              {hasFilter && (
                <button type="button" className="vb-reset" onClick={resetFilters}>Reset filters</button>
              )}
            </div>

            {list.length === 0 ? (
              <p className="vb-empty" dir="rtl">لا توجد كلمات تطابق هذا الفلتر حالياً.</p>
            ) : (
              <div className="vb-grid">
                {list.map((w) => {
                  const isKnown = known.includes(w.word)
                  const isStudied = studied.includes(w.slug)
                  const isFav = favs.includes(w.slug)
                  const isSelected = selected.includes(w.slug)
                  const deckFull = selected.length >= MAX_STUDY && !isSelected
                  return (
                    <article className={`vb-card ${isKnown ? 'is-mastered' : ''} ${isSelected ? 'is-selected' : ''}`} key={w.slug}>
                      <div className="vb-card-top">
                        <div className="vb-badges">
                          <span className="vb-lvl">{w.level}</span>
                          <span className="vb-topic">{topicLabel(w.topic)}</span>
                          {isKnown && <span className="vb-master-pill">★ Mastered</span>}
                          {!isKnown && isStudied && <span className="vb-studied-pill">Studied</span>}
                        </div>
                        <div className="vb-card-icons">
                          <button
                            type="button"
                            className={`vb-ico-btn fav ${isFav ? 'on' : ''}`}
                            onClick={() => toggleFav(w.slug)}
                            aria-label="Toggle favorite"
                            title="Favorite"
                          >
                            <HeartIcon filled={isFav} />
                          </button>
                          <button
                            type="button"
                            className="vb-ico-btn"
                            onClick={() => speakWord(w.word)}
                            aria-label={`Listen to ${w.word}`}
                            title="Listen"
                          >
                            <SpeakIcon />
                          </button>
                        </div>
                      </div>

                      <Link className="vb-card-link" to={`/vocabulary/${w.slug}`} state={{ backSearch: searchParams.toString() }}>
                        <h3>{w.word}</h3>
                        <div className="vb-say">{w.pos} · {w.say}</div>
                        <div className="vb-ar" dir="rtl">{w.ar}</div>
                        <p className="vb-def">{w.definition}</p>
                        <div className="vb-mini-stats">
                          <span>{w.family.length} family</span>
                          <i>·</i>
                          <span>{w.collocations.length} collocations</span>
                          <i>·</i>
                          <span>{w.examples.length} examples</span>
                        </div>
                      </Link>

                      <div className="vb-card-foot">
                        <div className="vb-foot-btns">
                          <button
                            type="button"
                            className={`vb-select-btn ${isSelected ? 'on' : ''} ${deckFull ? 'full' : ''}`}
                            onClick={() => toggleSelect(w.slug)}
                          >
                            {isSelected ? '✓ In Study' : '+ Study'}
                          </button>
                          <button
                            type="button"
                            className={`vb-save-mw compact ${isSavedInMyWords(w.word) ? 'saved' : ''}`}
                            onClick={() => saveWordToMyWords(w)}
                            title="Save to My Words"
                          >
                            {isSavedInMyWords(w.word) ? '✓ Saved' : '+ My Words'}
                          </button>
                        </div>
                        <Link className="vb-open-btn" to={`/vocabulary/${w.slug}`} state={{ backSearch: searchParams.toString() }}>
                          Study word →
                        </Link>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </>
        )}

        {/* ===================== TAB 2: FLASHCARDS ===================== */}
        {tab === 'flashcards' && (
          <div className="vb-fc-wrap">
            {renderSourceSwitcher('flashcards')}
            {practiceSource === 'free' && renderFreePicker(false)}

            {practiceSource === 'study' && !readyForReview ? (
              renderStudyGate()
            ) : !fcCard ? (
              <p className="vb-empty" dir="rtl">اختار كلمات من فوق أو اضغط 🎲 Random لتبدأ المراجعة الحرة.</p>
            ) : (
              <>
                <div className="vb-fc-top">
                  <span className="vb-count">Card {safeFcIdx + 1} / {activeDeck.length}</span>
                  <div className="vb-fc-meta">
                    <button
                      type="button"
                      className="vb-reset"
                      onClick={() => {
                        if (practiceSource === 'free') setFreeSlugs((s) => shuffle(s))
                        else setSelected((s) => shuffle(s))
                        setFcIdx(0)
                        setFcFlipped(false)
                      }}
                    >
                      Shuffle
                    </button>
                    <button type="button" className="vb-fc-btn pink small" onClick={() => openQuizTab(practiceSource)}>
                      Take Quiz ({activeDeck.length}) →
                    </button>
                  </div>
                </div>

                <div
                  className={`vb-fc-card ${fcFlipped ? 'flipped' : ''}`}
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
                  <div className="vb-fc-head">
                    <div className="vb-badges">
                      <span className="vb-lvl">{fcCard.level}</span>
                      <span className="vb-topic">{topicLabel(fcCard.topic)}</span>
                      <span className="vb-pos-pill">{fcCard.pos}</span>
                    </div>
                    <div className="vb-card-icons" onClick={(e) => e.stopPropagation()}>
                      <button type="button" className="vb-ico-btn" onClick={() => speakWord(fcCard.word)} title="Hear">
                        <SpeakIcon />
                      </button>
                      <button type="button" className="vb-slow-btn" onClick={() => speakWord(fcCard.word, 0.62)} title="Slow">
                        0.7x
                      </button>
                    </div>
                  </div>

                  {!fcFlipped ? (
                    <div className="vb-fc-face front">
                      <h2 className="vb-fc-word">{fcCard.word}</h2>
                      <div className="vb-fc-say">{fcCard.say} {fcCard.ipa ? `· ${fcCard.ipa}` : ''}</div>
                      <p className="vb-fc-hint" dir="rtl">اضغط على البطاقة (أو Space) للمراجعة</p>
                    </div>
                  ) : (
                    <div className="vb-fc-face back">
                      <div className="vb-fc-ar" dir="rtl">{fcCard.ar}</div>
                      <p className="vb-fc-def">{fcCard.definition}</p>
                      {fcCard.examples[0] && (
                        <div className="vb-fc-ex" onClick={(e) => e.stopPropagation()}>
                          <p>“{fcCard.examples[0].en}”</p>
                          <small dir="rtl">{fcCard.examples[0].ar}</small>
                          <button type="button" className="vb-ex-hear" onClick={() => speakWord(fcCard.examples[0].en)}>
                            <SpeakIcon size={14} /> Hear example
                          </button>
                        </div>
                      )}
                      <div className="vb-fc-back-links" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className={`vb-save-mw ${isSavedInMyWords(fcCard.word) ? 'saved' : ''}`}
                          onClick={() => saveWordToMyWords(fcCard)}
                        >
                          {isSavedInMyWords(fcCard.word) ? '✓ In My Words' : '+ Save to My Words'}
                        </button>
                        <Link className="vb-open-btn" to={`/vocabulary/${fcCard.slug}`} state={{ backSearch: searchParams.toString() }}>
                          Open full word page ↗
                        </Link>
                      </div>
                    </div>
                  )}
                </div>

                <div className="vb-fc-controls">
                  <button
                    type="button"
                    className="vb-fc-btn ghost"
                    onClick={() => {
                      setFcFlipped(false)
                      setFcIdx((i) => (i - 1 + activeDeck.length) % activeDeck.length)
                    }}
                  >
                    ← Prev
                  </button>
                  <button type="button" className="vb-fc-btn" onClick={() => setFcFlipped((f) => !f)}>
                    {fcFlipped ? 'Show word' : 'Flip card'}
                  </button>
                  <button
                    type="button"
                    className="vb-fc-btn yellow"
                    onClick={() => {
                      setFcFlipped(false)
                      setFcIdx((i) => (i + 1) % activeDeck.length)
                    }}
                  >
                    Next →
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* ===================== TAB 3: QUICK QUIZ (VARIED QUESTIONS) ===================== */}
        {tab === 'quiz' && (
          <div className="vb-qz-wrap">
            {renderSourceSwitcher('quiz')}
            {practiceSource === 'free' && qzRound.length === 0 && renderFreePicker(true)}

            {practiceSource === 'study' && !readyForReview ? (
              renderStudyGate()
            ) : qzDone ? (
              <div className="vb-qz-done">
                <img className="vb-qz-mascot" src="/images/pose-thumbs.png" alt="" draggable="false" />
                <div className="vb-qz-score">{qzCorrect.length} / {qzRound.length}</div>
                <p dir="rtl">
                  {practiceSource === 'study'
                    ? qzCorrect.length === qzRound.length
                      ? 'ممتاز! نجحت بكل الكلمات واخدت شارة ★ Mastered وتظليلها المميز!'
                      : `أحسنت! تم تمييز ${qzCorrect.length} كلمة بشارة ★ Mastered. تقدر تعيد الاختبار للباقي أو تنظّف المجموعة.`
                    : `انتهت جولة الاختبار الحر! نتيجتك ${qzCorrect.length} من ${qzRound.length}.`}
                </p>
                <div className="vb-qz-done-actions">
                  <button type="button" className="vb-fc-btn pink" onClick={() => startQuizFrom(activeDeck)}>
                    Retry with new questions
                  </button>
                  {practiceSource === 'study' ? (
                    <button
                      type="button"
                      className="vb-fc-btn yellow"
                      onClick={() => {
                        setSelected([])
                        setQzRound([])
                        setTab('browse')
                      }}
                    >
                      Clear Study Set &amp; pick new words
                    </button>
                  ) : (
                    <button type="button" className="vb-fc-btn ghost" onClick={() => setQzRound([])}>
                      Change Free Practice words
                    </button>
                  )}
                </div>
              </div>
            ) : qzCurrent ? (
              <>
                <div className="vb-fc-top">
                  <span className="vb-count">Question {qzIdx + 1} / {qzRound.length} · Score {qzCorrect.length}</span>
                  <button type="button" className="vb-reset" onClick={() => openFlashcardsTab(practiceSource)}>
                    ← Back to Flashcards
                  </button>
                </div>

                <div className="vb-qz-card">
                  <div className="vb-qz-prompt">
                    <div className="vb-badges">
                      <span className="vb-qtype-badge">{qzCurrent.badge}</span>
                      <span className="vb-lvl">{qzCurrent.target.level}</span>
                      <span className="vb-pos-pill">{qzCurrent.target.pos}</span>
                    </div>
                    <p className="vb-qz-ask" dir="rtl">{qzCurrent.promptAr}</p>
                    <h2
                      className={`vb-qz-word ${qzCurrent.type === 'fill-blank' ? 'sentence' : ''} ${qzCurrent.mainRtl ? 'rtl' : ''}`}
                      dir={qzCurrent.mainRtl ? 'rtl' : 'ltr'}
                    >
                      {qzCurrent.mainText}
                    </h2>
                    <div className="vb-qz-audio">
                      {qzCurrent.allowAudio && (
                        <>
                          <button type="button" className="vb-ex-hear" onClick={() => speakWord(qzCurrent.target.word)}>
                            <SpeakIcon size={15} /> Hear
                          </button>
                          <button type="button" className="vb-slow-btn" onClick={() => speakWord(qzCurrent.target.word, 0.62)}>
                            0.7x
                          </button>
                        </>
                      )}
                      {qzCurrent.hintText && !qzPicked && (
                        <button
                          type="button"
                          className={`vb-slow-btn ${qzHint ? 'on' : ''}`}
                          onClick={() => setQzHint((h) => !h)}
                        >
                          {qzHint ? 'Hide hint' : '💡 Hint'}
                        </button>
                      )}
                    </div>
                    {qzHint && !qzPicked && qzCurrent.hintText && (
                      <div className="vb-qz-hint" dir={qzCurrent.hintRtl ? 'rtl' : 'ltr'}>
                        {qzCurrent.hintText}
                      </div>
                    )}
                  </div>

                  <div className="vb-qz-opts">
                    {qzCurrent.options.map((opt) => {
                      const isCorrect = opt.id === qzCurrent.correctId
                      const isPicked = qzPicked === opt.id
                      let cls = 'vb-qz-opt'
                      if (qzPicked) {
                        if (isCorrect) cls += ' right'
                        else if (isPicked) cls += ' wrong'
                      }
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          className={cls}
                          dir={opt.rtl ? 'rtl' : 'ltr'}
                          disabled={Boolean(qzPicked)}
                          onClick={() => {
                            setQzPicked(opt.id)
                            if (isCorrect) {
                              setQzCorrect((c) => [...c, qzCurrent.target.slug])
                              // تمنح شارة ★ Mastered فقط عند النجاح عبر مسار Study Set
                              if (practiceSource === 'study') {
                                setKnown((prev) => (prev.includes(qzCurrent.target.word) ? prev : [...prev, qzCurrent.target.word]))
                              }
                            }
                          }}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>

                  {qzPicked && (
                    <div className="vb-qz-feedback">
                      <div className="vb-qz-def-reveal">
                        <span className="vb-sec-kicker">Definition · {qzCurrent.target.word}</span>
                        <p className="vb-qz-ex">{qzCurrent.target.definition}</p>
                        <small className="vb-qz-ar-reveal" dir="rtl">{qzCurrent.target.ar}</small>
                      </div>
                      <div className="vb-qz-next-row" style={{ justifyContent: 'center' }}>
                        <button
                          type="button"
                          className="vb-fc-btn pink"
                          onClick={() => {
                            setQzIdx((i) => i + 1)
                            setQzPicked(null)
                            setQzHint(false)
                          }}
                        >
                          {qzIdx + 1 === qzRound.length ? 'See results →' : 'Next question →'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : practiceSource === 'study' && readyForReview ? (
              <div className="vb-qz-done">
                <h3 dir="rtl">مجموعتك جاهزة للاختبار ({studyDeck.length} كلمات)</h3>
                <p dir="rtl">اختبر نفسك في الأنماط الأربعة للحصول على شارة ★ Mastered.</p>
                <button type="button" className="vb-fc-btn pink" onClick={() => startQuizFrom(studyDeck)}>
                  Start Study Quiz ({studyDeck.length}) →
                </button>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </main>
  )
}