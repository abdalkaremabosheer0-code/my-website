import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { VOCAB_WORDS, findWordBySlug, topicLabel, speakWord } from '../data/vocabulary.js'
import './Vocabulary.css'

const KNOWN_KEY = 'sayit-known-words'
const FAVS_KEY = 'sayit-vocab-favs'
const SENT_KEY = 'sayit-vocab-user-sentences'
const DECK_KEY = 'sayit-vocab-study-set'
const STUDIED_KEY = 'sayit-vocab-studied'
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

function loadObj(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key))
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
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

function HeartIcon({ filled }) {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.3l7.8-7.8 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
    </svg>
  )
}

function HighlightWord({ text, forms }) {
  const escaped = forms
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!escaped.length) return text
  const re = new RegExp(`(\\b(?:${escaped.join('|')})\\w*\\b)`, 'gi')
  const parts = String(text || '').split(re)
  return parts.map((p, i) => (i % 2 === 1 ? <mark key={i}>{p}</mark> : p))
}

export default function WordDetail() {
  const { slug } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const backTo = location.state?.backSearch ? `/vocabulary?${location.state.backSearch}` : '/vocabulary'
  const entry = findWordBySlug(slug)
  const [known, setKnown] = useState(() => loadList(KNOWN_KEY))
  const [favs, setFavs] = useState(() => loadList(FAVS_KEY))
  const [studied, setStudied] = useState(() => loadList(STUDIED_KEY))
  const [selected, setSelected] = useState(() => loadList(DECK_KEY).slice(0, MAX_STUDY))
  const [allSent, setAllSent] = useState(() => loadObj(SENT_KEY))
  const [myWords, setMyWords] = useState(() => loadList(MY_WORDS_KEY))
  const [draftMap, setDraftMap] = useState({})
  const draftSent = draftMap[slug] || ''
  const setDraftSent = (val) => setDraftMap((prev) => ({ ...prev, [slug]: val }))

  useEffect(() => {
    const refresh = () => {
      setKnown(loadList(KNOWN_KEY))
      setFavs(loadList(FAVS_KEY))
      setStudied(loadList(STUDIED_KEY))
      setSelected(loadList(DECK_KEY).slice(0, MAX_STUDY))
      setAllSent(loadObj(SENT_KEY))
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
  }, [slug])

  useEffect(() => saveList(FAVS_KEY, favs), [favs])
  useEffect(() => saveList(STUDIED_KEY, studied), [studied])
  useEffect(() => saveList(DECK_KEY, selected), [selected])
  useEffect(() => saveList(SENT_KEY, allSent), [allSent])

  if (!entry) {
    return (
      <main className="page grid-bg vb-page">
        <div className="vb-detail-wrap">
          <Link className="vb-back" to={backTo}>← Back to Vocabulary</Link>
          <section className="vb-not-found">
            <h1>Word not found</h1>
            <p dir="rtl">لم نجد هذه الكلمة في بنك المفردات حالياً.</p>
            <Link className="vb-open-btn" to="/vocabulary">Browse all words</Link>
          </section>
        </div>
      </main>
    )
  }

  const idx = VOCAB_WORDS.findIndex((w) => w.slug === entry.slug)
  const prevWord = idx > 0 ? VOCAB_WORDS[idx - 1] : null
  const nextWord = idx >= 0 && idx < VOCAB_WORDS.length - 1 ? VOCAB_WORDS[idx + 1] : null
  const isKnown = known.includes(entry.word)
  const isFav = favs.includes(entry.slug)
  const isStudied = studied.includes(entry.slug)
  const inStudySet = selected.includes(entry.slug)
  const matchForms = [entry.word, ...entry.family.map((f) => f.form)]

  const toggleFav = () =>
    setFavs((f) => (f.includes(entry.slug) ? f.filter((x) => x !== entry.slug) : [...f, entry.slug]))

  const toggleInSet = () => {
    setSelected((s) => {
      if (s.includes(entry.slug)) return s.filter((x) => x !== entry.slug)
      if (s.length >= MAX_STUDY) return s
      return [...s, entry.slug]
    })
  }

  const isSavedInMyWords = myWords.some(
    (item) => String(item.en || '').trim().toLowerCase() === entry.word.trim().toLowerCase(),
  )

  const saveWordToMyWords = () => {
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
      return next
    })
  }

  const remainingUnstudiedAfterThis = selected.filter((s) => s !== entry.slug && !studied.includes(s))
  const nextUnstudiedSlug = remainingUnstudiedAfterThis[0] || null
  const studiedInSetCount = selected.filter((s) => studied.includes(s)).length
  const hasMinStudySet = selected.length >= MIN_STUDY

  const finishStudyingWord = () => {
    if (!studied.includes(entry.slug)) {
      setStudied((prev) => [...prev, entry.slug])
    }
    if (inStudySet) {
      if (nextUnstudiedSlug) {
        navigate(`/vocabulary/${nextUnstudiedSlug}`, { state: location.state })
      } else if (hasMinStudySet) {
        navigate('/vocabulary?tab=flashcards')
      } else {
        navigate(backTo)
      }
    }
  }

  const mySentences = Array.isArray(allSent[entry.slug]) ? allSent[entry.slug] : []
  const saveSentence = (e) => {
    e.preventDefault()
    const clean = draftSent.trim()
    if (!clean) return
    setAllSent((prev) => ({
      ...prev,
      [entry.slug]: [{ id: Date.now(), text: clean }, ...(Array.isArray(prev[entry.slug]) ? prev[entry.slug] : [])],
    }))
    setDraftSent('')
  }
  const deleteSentence = (id) => {
    setAllSent((prev) => ({
      ...prev,
      [entry.slug]: (Array.isArray(prev[entry.slug]) ? prev[entry.slug] : []).filter((s) => s.id !== id),
    }))
  }

  return (
    <main className="page grid-bg vb-page">
      <div className="vb-detail-wrap">
        <div className="vb-detail-nav">
          <Link className="vb-back" to={backTo}>← Back to Vocabulary</Link>
          <span className="vb-pos-counter">{idx + 1} / {VOCAB_WORDS.length}</span>
        </div>

        {/* Study Set progress banner if this word is in the active Study Set */}
        {inStudySet && (
          <div className="vb-study-banner">
            <div className="vb-study-banner-txt" dir="rtl">
              <b>ضمن مجموعة الدراسة ({studiedInSetCount} / {selected.length} مدروسة)</b>
              <span>اقرأ التعريف والعائلة والمتلازمات والأمثلة، ثم اضغط «أنهيت دراستها» للانتقال للتالية.</span>
            </div>
            <button type="button" className="vb-fc-btn pink small" onClick={finishStudyingWord}>
              {nextUnstudiedSlug
                ? '✓ Studied — Next word →'
                : hasMinStudySet
                  ? '✓ Studied — Go to Flashcards →'
                  : `✓ Studied — Pick ${MIN_STUDY - selected.length} more →`}
            </button>
          </div>
        )}

        {/* Hero Card */}
        <section className={`vb-hero-card ${isKnown ? 'is-known' : ''}`}>
          <div className="vb-hero-top">
            <div className="vb-badges">
              <span className="vb-lvl">{entry.level}</span>
              <span className="vb-topic">{topicLabel(entry.topic)}</span>
              <span className="vb-pos-pill">{entry.pos}</span>
              {isKnown ? (
                <span className="vb-master-pill" dir="rtl">✓ عرفتها (من الاختبار)</span>
              ) : isStudied ? (
                <span className="vb-studied-pill">✓ Studied</span>
              ) : null}
            </div>
            <div className="vb-hero-actions">
              <button
                type="button"
                className={`vb-select-btn ${inStudySet ? 'on' : ''}`}
                disabled={!inStudySet && selected.length >= MAX_STUDY}
                onClick={toggleInSet}
              >
                {inStudySet ? '✓ In Study Set' : selected.length >= MAX_STUDY ? 'Set full (10)' : '+ Add to Study'}
              </button>
              <button
                type="button"
                className={`vb-save-mw ${isSavedInMyWords ? 'saved' : ''}`}
                onClick={saveWordToMyWords}
              >
                {isSavedInMyWords ? '✓ In My Words' : '+ My Words'}
              </button>
              <button
                type="button"
                className={`vb-ico-btn fav ${isFav ? 'on' : ''}`}
                onClick={toggleFav}
                aria-label="Toggle favorite"
                title="Favorite"
              >
                <HeartIcon filled={isFav} />
              </button>
            </div>
          </div>

          <div className="vb-hero-main">
            <div>
              <h1 className="vb-hero-word">{entry.word}</h1>
              <div className="vb-hero-phonetics">
                <span>{entry.say}</span>
                {entry.ipa && <em>{entry.ipa}</em>}
              </div>
              <div className="vb-hero-ar" dir="rtl">{entry.ar}</div>
            </div>
            <div className="vb-hear-group">
              <button type="button" className="vb-hear-big" onClick={() => speakWord(entry.word)}>
                <SpeakIcon size={22} />
                <span>Hear</span>
              </button>
              <button type="button" className="vb-hear-slow" onClick={() => speakWord(entry.word, 0.62)} title="Slow American pronunciation">
                <SpeakIcon size={18} />
                <span>Slow 0.7x</span>
              </button>
            </div>
          </div>

          <div className="vb-def-box">
            <span className="vb-sec-kicker">Definition</span>
            <p className="vb-def-en">{entry.definition}</p>
            {entry.nuanceAr && (
              <p className="vb-nuance-ar" dir="rtl">
                <b>ملاحظة استخدام:</b> {entry.nuanceAr}
              </p>
            )}
          </div>
        </section>

        {/* Two-column grid: Word Family + Collocations */}
        <div className="vb-detail-grid">
          <section className="vb-panel">
            <div className="vb-panel-head">
              <h2>Word Family</h2>
              <span dir="rtl">عائلة الكلمة · اضغط للاستماع</span>
            </div>
            <div className="vb-family-list">
              {entry.family.map((f, i) => (
                <button
                  type="button"
                  className={`vb-family-item ${f.form.toLowerCase() === entry.word.toLowerCase() ? 'current' : ''}`}
                  key={`${f.form}-${f.pos}-${i}`}
                  onClick={() => speakWord(f.form)}
                >
                  <div className="vb-family-top">
                    <b>{f.form}</b>
                    <em>{f.pos}</em>
                  </div>
                  <div className="vb-family-ar" dir="rtl">{f.ar}</div>
                </button>
              ))}
            </div>
          </section>

          <section className="vb-panel">
            <div className="vb-panel-head">
              <h2>Collocations</h2>
              <span dir="rtl">تركيبات شائعة مع الكلمة · اضغط للاستماع</span>
            </div>
            <div className="vb-colloc-list">
              {entry.collocations.map((c, i) => (
                <button
                  type="button"
                  className="vb-colloc-item"
                  key={i}
                  onClick={() => speakWord(c.en)}
                >
                  <span className="vb-colloc-en"><SpeakIcon size={15} /> {c.en}</span>
                  <span className="vb-colloc-ar" dir="rtl">{c.ar}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Synonyms & Antonyms */}
        <section className="vb-panel">
          <div className="vb-panel-head">
            <h2>{entry.antonyms.length > 0 ? 'Synonyms & Antonyms' : 'Synonyms'}</h2>
            <span dir="rtl">{entry.antonyms.length > 0 ? 'المرادفات والأضداد' : 'المرادفات القريبة في المعنى'}</span>
          </div>
          <div className={`vb-syn-grid ${entry.antonyms.length === 0 ? 'single' : ''}`}>
            <div className="vb-syn-col">
              <span className="vb-sec-kicker">Synonyms (المرادفات)</span>
              <div className="vb-syn-chips">
                {entry.synonyms.map((s) => {
                  const linked = findWordBySlug(s)
                  return linked ? (
                    <Link key={s} className="vb-syn-chip linked" to={`/vocabulary/${linked.slug}`} state={location.state}>
                      {s} ↗
                    </Link>
                  ) : (
                    <button key={s} type="button" className="vb-syn-chip" onClick={() => speakWord(s)}>
                      {s}
                    </button>
                  )
                })}
              </div>
            </div>
            {entry.antonyms.length > 0 && (
              <div className="vb-syn-col">
                <span className="vb-sec-kicker ant">Antonyms (الأضداد)</span>
                <div className="vb-syn-chips">
                  {entry.antonyms.map((a) => {
                    const linked = findWordBySlug(a)
                    return linked ? (
                      <Link key={a} className="vb-syn-chip ant linked" to={`/vocabulary/${linked.slug}`} state={location.state}>
                        {a} ↗
                      </Link>
                    ) : (
                      <button key={a} type="button" className="vb-syn-chip ant" onClick={() => speakWord(a)}>
                        {a}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Real Examples */}
        <section className="vb-panel">
          <div className="vb-panel-head">
            <h2>Examples in Context</h2>
            <span dir="rtl">أمثلة واقعية بالصوت</span>
          </div>
          <div className="vb-ex-list">
            {entry.examples.map((ex, i) => (
              <div className="vb-ex-card" key={i}>
                <div className="vb-ex-top">
                  <span className="vb-ex-num">0{i + 1}</span>
                  <button type="button" className="vb-ex-hear" onClick={() => speakWord(ex.en)}>
                    <SpeakIcon size={15} /> Hear sentence
                  </button>
                </div>
                <p className="vb-ex-en"><HighlightWord text={ex.en} forms={matchForms} /></p>
                <p className="vb-ex-ar" dir="rtl">{ex.ar}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Use it in a sentence */}
        <section className="vb-panel vb-practice-panel">
          <div className="vb-panel-head">
            <h2>Use it in a sentence</h2>
            <span dir="rtl">اكتب جملة من عندك لتثبيت الكلمة (تُحفظ تلقائياً)</span>
          </div>
          <form className="vb-sent-form" onSubmit={saveSentence}>
            <input
              className="vb-sent-input"
              type="text"
              placeholder={`Write your own sentence using "${entry.word}"…`}
              value={draftSent}
              onChange={(e) => setDraftSent(e.target.value)}
            />
            <button type="submit" className="vb-sent-save" disabled={!draftSent.trim()}>
              Save sentence
            </button>
          </form>
          {mySentences.length > 0 && (
            <div className="vb-my-sents">
              {mySentences.map((s) => (
                <div className="vb-my-sent" key={s.id}>
                  <p><HighlightWord text={s.text} forms={matchForms} /></p>
                  <div className="vb-my-sent-actions">
                    <button type="button" className="vb-ex-hear" onClick={() => speakWord(s.text)}>
                      <SpeakIcon size={14} /> Hear
                    </button>
                    <button type="button" className="vb-sent-del" onClick={() => deleteSentence(s.id)} aria-label="Delete sentence">
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bottom CTA to finish studying this word */}
        <div className="vb-finish-row">
          <button
            type="button"
            className={`vb-fc-btn ${isStudied && !inStudySet ? 'yellow' : 'pink'}`}
            onClick={finishStudyingWord}
          >
            {inStudySet
              ? nextUnstudiedSlug
                ? '✓ Finished studying — Next word in set →'
                : hasMinStudySet
                  ? '✓ Finished studying — Start Flashcards →'
                  : `✓ Finished studying — Pick ${MIN_STUDY - selected.length} more words →`
              : isStudied
                ? '✓ Marked as studied'
                : '✓ Mark this word as studied'}
          </button>
        </div>

        {/* Prev / Next word footer */}
        <nav className="vb-pager" aria-label="Word navigation">
          {prevWord ? (
            <Link className="vb-pager-btn" to={`/vocabulary/${prevWord.slug}`} state={location.state}>
              <small>← Previous word</small>
              <b>{prevWord.word}</b>
            </Link>
          ) : <span />}
          {nextWord ? (
            <Link className="vb-pager-btn next" to={`/vocabulary/${nextWord.slug}`} state={location.state}>
              <small>Next word →</small>
              <b>{nextWord.word}</b>
            </Link>
          ) : <span />}
        </nav>
      </div>
    </main>
  )
}
