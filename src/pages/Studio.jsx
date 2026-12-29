import { useEffect, useMemo, useState } from 'react'
import { CURATED, loadVideoById } from '../data/videos.js'
import { MUSIC_TRACKS, loadMusicById } from '../data/music.js'
import { SERIES_EPISODES } from '../data/series.js'
import { VOCAB_WORDS } from '../data/vocabulary.js'
import { EXPRESSIONS } from '../data/expressions.js'
import { CATEGORIES, categoryOf } from '../data/categories.js'
import { parseYouTubeId } from '../lib/transcript.js'
import { parseSrt, blocksToSrt, splitSrtChunks, parseLessonChunks, readCard, buildVideo, buildSong, buildSongFromTiming, buildEpisode, enrichVideo, stripCredits } from '../lib/lesson.js'
import { englishSegments, arabicSegments } from '../lib/highlight.js'
import { zipBlob } from '../lib/zip.js'
import './Studio.css'

const BATCH_KEY = 'sayit-studio-batch'
const DRAFT_KEY = 'sayit-studio-draft'
const REPORT_KEY = 'sayit-studio-report'
const CREDIT_KEY = 'sayit-studio-credit'

const GENRES = ['Pop', 'R&B', 'Hip-Hop', 'Rock', 'Indie', 'Acoustic', 'Soul', 'Classic']

const LICENSES = [
  { id: 'embed', label: 'All rights reserved (played through YouTube, not hosted)', text: 'All rights reserved by the owner. Played with the official YouTube player; not hosted by this site.' },
  { id: 'cc-by', label: 'Creative Commons BY', text: 'Creative Commons Attribution (CC BY). Played with the official YouTube player.' },
  { id: 'pd', label: 'Public domain', text: 'Public domain. Played with the official YouTube player.' },
  { id: 'own', label: 'Own recording', text: 'Recorded by the site owner.' },
  { id: 'perm', label: 'Used with permission', text: "Used with the owner's permission. Played with the official YouTube player." },
]

const EMPTY = {
  kind: 'youtube', // youtube | music | series
  url: '', artist: '', genre: 'Pop', series: '', season: '1', episode: '1', videoFile: '',
  title: '', titleAr: '', category: '', credit: '', licenseId: 'embed', licenseNote: '',
  srtText: '', lessonText: '', cardText: '',
}

const PROMPT_1 = `You are an expert English teacher for Arabic speakers learning American English. I will send you an SRT/LRC subtitle file (for a YouTube video, a song/music track, or a series episode). Turn it into a complete bilingual lesson matching our library standard.

Reply with ONLY valid JSON (no markdown, no comments, no text before or after) in exactly this shape:
{"lines":[{"from":1,"to":2,"speaker":"","en":"...","ar":"...","note":"","words":[{"en":"...","ar":"...","hard":false,"kind":"word","ar_match":"","phonetic":"","note":""}]}]}

Rules:
1. ONE SPEAKER PER LINE (CRITICAL): NEVER combine two different speakers in the same line. Every time the speaker changes, ALWAYS start a new line — even if a turn is just 1 or 2 words (like "Okay." or "Sorry."). If the video/episode has 2+ speakers, put a short label in "speaker" (e.g. "Guard", "Prisoner", or "Speaker 1", "Speaker 2"); for a single-speaker video or song leave "speaker": "".
2. Group consecutive SRT/LRC blocks of the SAME speaker into natural sentences or lyric lines: about 2 to 6 seconds and at most about 12 words (about 70 characters), so each line fits on one or two lines of the screen. For songs, keep each sung lyric line natural. Split longer sentences at natural pauses. "from" and "to" are block numbers, inclusive. Skip blocks that contain ONLY [Music] or transcription credits (never include them in from/to). Every spoken/sung block belongs to exactly one line, in order. NEVER write or change any times.
3. "en": the spoken/sung text of those blocks, cleaned (fix obvious caption errors, remove [Music], transcription credits and similar). Keep the real words, including slang and contractions.
4. "ar": a natural, simple Modern Standard Arabic translation of the whole line (meaning, not word by word; keep the tone — casual stays casual, poetic lyrics stay expressive).
5. "words" — COMPLETE CLICKABLE COVERAGE (CRITICAL):
   - Include EVERY SINGLE word written in "en" (exact surface form without punctuation) so that ANY word the learner clicks on shows its Arabic translation. DO NOT skip pronouns (I, you, we...), articles (a, an, the), prepositions (in, on, at, of, to, for...), auxiliaries (is, are, was, do, have, will...), conjunctions (and, but, or...), contractions (I'm, we're, there's, could've, don't...), numbers, OR proper nouns (names of people, places, landmarks).
   - For function words give a short clear Arabic meaning matching context (e.g. "in": "في", "and": "و", "of": "من / لـ", "the": "الـ (أداة تعريف)", "a": "أداة تنكير", "there's": "هناك").
   - PHRASAL VERBS, IDIOMS, SLANG & FIXED PHRASES (SEPARATE ENTRIES): Whenever a line contains a phrasal verb (e.g. "bring out", "sell me out", "give up", "laid out", "broke out", "figure out", "look forward to", "put off"), idiom, slang expression, or fixed multi-word phrase (e.g. "fever pitch", "crystal clear", "under house arrest", "giving birth to", "had it all"), ALWAYS extract it as its OWN separate multi-word entry in "words" with the exact phrase as written in "en". Keep the individual words covered too so clicking either works.
   - PROPER NOUNS (LANDMARKS, PLACES, PEOPLE): Include names of landmarks, cities, countries, historical events, monuments, artists, characters, or public/historical figures as entries (keep multi-word names together as one entry, e.g. "Taj Mahal", "Mumtaz Mahal", "Shah Jahan", "Fertile Crescent").
   - "ar": a clear standalone Arabic word or phrase that fits this sentence's context.
   - "hard": true only if the word/phrase is B2+, uncommon, an important phrasal verb, idiom, slang, or unfamiliar term for an Arabic learner. Otherwise false. At most 4 true per line, the most useful ones.
   - "kind": "slang" for phrasal verbs, idioms, slang, and informal/figurative expressions; otherwise "word".
   - "ar_match": REQUIRED when hard is true: the exact Arabic substring inside this line's "ar" that matches the word/phrase. It must appear in "ar" character for character AND only once; if the same Arabic word appears twice, include a neighbouring word so it is unique. When hard is false, set "ar_match": "".
   - "phonetic": optional short phonetic hint (e.g. "bih-luv-id" or "كودَڤ") for tricky, contracted, or unfamiliar words/names; otherwise "".
   - "note" (EXPLANATION BOX UNDER THE CLICKED WORD — IN ARABIC): ALWAYS write a short, helpful explanation in Arabic (never English) inside the word's "note" whenever anything could be unclear to an Arabic learner:
     * Phrasal verbs, idioms, slang, metaphors, or non-literal expressions: explain the real meaning and nuance vs. the literal words.
     * Landmarks, places, cities, monuments, historical figures, people's names, brands, or cultural references: briefly explain WHO/WHAT/WHERE it is and why it's mentioned here (e.g. "ممتاز محل: الزوجة المحبوبة للإمبراطور المغولي شاه جهان، وبُني تاج محل ضريحاً لتخليد ذكراها.", "برهانبور: مدينة في وسط الهند توفيت فيها ممتاز محل عام 1631.").
     * Contractions, reductions, unusual grammar, or tricky pronunciation (e.g. "could've", "gonna", "ain't", "out the dark", "can't help + ing").
     * Uncommon, formal, poetic, scientific, or context-specific words.
     * For completely obvious basic words (like "day", "happy", "in"), leave "note": "".
6. Line-level "note": optional short note IN ARABIC (never English) about connected speech, pronunciation, tone, or poetic/dialogue context of the whole line. Otherwise "".
7. Never output CEFR levels.
8. Before replying, check: valid JSON, never two speakers in one line, every spoken/sung block covered exactly once, EVERY word in "en" clickable with an Arabic meaning, every phrasal verb/idiom extracted on its own, landmarks/places/people explained in words[].note, every hard entry has a unique verbatim ar_match in "ar".`

const PROMPT_2 = `Act as a senior English-Arabic translator and a careful JSON validator. I will send an SRT/LRC file and a lesson JSON made from it (video, song, or series episode). Check and FIX the JSON, then reply with ONLY valid JSON in this shape:
{"lines":[ ...same line objects, corrected... ]}

Check:
1. ONE SPEAKER PER LINE: Split any line that merges two different speakers into separate lines with matching SRT block numbers. Keep "speaker" consistent for dialogues (or "" for single-speaker videos/songs).
2. Every spoken/sung block appears in exactly one line, in order (from/to correct), no overlaps; credit-only or [Music]-only blocks are excluded.
3. "en" matches what is said/sung; no sound cues like [Music]; no transcription credits.
4. "ar" is accurate and natural and keeps the tone (casual stays casual, lyrics stay expressive). Fix mistranslations.
5. "words" — FULL COVERAGE: Verify EVERY clickable word in "en" has an entry with an accurate Arabic "ar" (DO NOT remove pronouns, articles, prepositions, auxiliaries, conjunctions, contractions, numbers, or proper nouns). Every "en" must appear in the line's "en" exactly.
6. PHRASAL VERBS & IDIOMS: Ensure every phrasal verb, idiom, slang expression, and fixed multi-word phrase is ALSO extracted as its own separate entry with kind "slang" and a clear Arabic explanation in "note".
7. "words[].note" (EXPLANATION BOX): Ensure ANY unclear word, non-literal/idiomatic meaning, contraction, tricky grammar, AND any name of a landmark, place, city, monument, person, historical figure, or cultural reference has a short, clear Arabic explanation in "note". Keep "note" in Arabic only (empty "" only for completely simple obvious words).
8. Hard words: truly useful/B2+/uncommon/idiomatic; at most 4 hard per line. Every hard entry has "ar_match" that appears character for character AND only once inside that line's "ar".
9. Line-level "note" is in Arabic or empty. Never output CEFR levels. Never change or invent times.`

const PROMPT_3 = `I will send a lesson JSON (English lines from a video, song, or series episode). Reply with ONLY valid JSON:
{"title_en":"...","title_ar":"...","summary_ar":"one or two simple, rich Arabic sentences about what happens","you_will_learn_ar":["...","...","..."],"category":"one of: street, interviews, entertainment, humor, podcasts, biology, chemistry, physics, technology, health, sports, news, food, animals, daily-life, education, work, travel, opinions, social-life, storytelling","tags":["..."],"key_phrases":[{"en":"...","ar":"..."}],"connected_speech":[{"en":"...","ar":"..."}]}

Rules:
1. "you_will_learn_ar": 3–4 short Arabic bullets mentioning key phrasal verbs/idioms, vocabulary, notable names/places/landmarks (if any), and the speaking/singing style.
2. "key_phrases": the 5 to 8 most useful natural phrases, idioms, or phrasal verbs that actually appear in the text (2 to 6 words each) with their Arabic meaning.
3. "connected_speech": ONLY real reductions, contractions, or linking that actually appear in the text; format "en" as "phrase → pronunciation" (e.g. "laid out → lay-dowt", "you're gonna → yor guh-nuh") with a short Arabic explanation in "ar"; max 6.
4. Keep the Arabic clear and natural.`

const VOCAB_PROMPT = `You are an expert American English lexicographer for Arabic speakers. I will give you a list of English words or phrasal verbs. Return ONLY a valid JSON array (no markdown, no comments, no text before or after) where each item has EXACTLY this shape:
[
  {
    "slug": "lowercase-word",
    "word": "word",
    "level": "A2 | B1 | B2 | C1",
    "pos": "noun | verb | adjective | adverb | phrasal verb",
    "topic": "daily | academic | work | mindset",
    "say": "SIMPLE-pronunciation",
    "ipa": "/.../",
    "ar": "المعنى بالعربية بشكل طبيعي وواضح",
    "definition": "Clear, concise English definition in one sentence.",
    "nuanceAr": "شرح واضح بالعربي يوضّح متى تُستخدم الكلمة أو الفعل المركّب، وأي لبس محتمل أو فرق عن المعنى الحرفي أو حرف الجر الشائع معها.",
    "family": [
      { "form": "...", "pos": "noun|verb|adjective|adverb", "ar": "..." }
    ],
    "collocations": [
      { "en": "natural phrase", "ar": "معناها بالعربي" }
    ],
    "synonyms": ["word1", "word2", "word3"],
    "antonyms": ["opp1", "opp2"],
    "examples": [
      { "en": "Natural American English example sentence 1.", "ar": "الترجمة العربية." },
      { "en": "Natural American English example sentence 2.", "ar": "الترجمة العربية." },
      { "en": "Natural American English example sentence 3.", "ar": "الترجمة العربية." }
    ]
  }
]

Rules:
1. Give 3-4 collocations and 3 realistic examples per word.
2. If an item is a phrasal verb, set "pos": "phrasal verb" and explain its real vs. literal meaning in "nuanceAr".
3. If an item contains a cultural reference, landmark, or person name, explain who/what/where it is briefly in "nuanceAr".
4. Keep Arabic natural and modern (Modern Standard Arabic).
5. topic MUST be one of: daily, academic, work, mindset.`

const EXP_PROMPT = `You are an expert American English teacher and Arabic translator. I will give you a list of idioms, phrasal verbs, proverbs, or quotes (or a topic to generate them). Return ONLY a valid JSON array (no markdown, no comments, no text before or after) where each item has EXACTLY this shape:
[
  {
    "slug": "short-lowercase-slug",
    "type": "idiom | proverb | quote",
    "en": "The English idiom, phrasal verb, proverb, or quote.",
    "author": "Author name if type is quote, otherwise empty string",
    "ar": "المعنى المقصود بالعربية بشكل طبيعي وواضح",
    "arabicEq": "المثل أو التعبير العربي المقابل إن وجد وإلا نص فارغ",
    "literalAr": "الترجمة الحرفية بالعربي",
    "whenAr": "شرح قصير وواضح بالعربي متى وفي أي موقف يُستخدم هذا التعبير، وتوضيح أي اسم علم أو مكان أو مرجع ثقافي إن وجد.",
    "example": {
      "en": "Natural everyday American English example sentence.",
      "ar": "الترجمة العربية للمثال."
    }
  }
]

Rules:
1. type MUST be one of: idiom, proverb, quote.
2. Always include "ar" (real meaning), "literalAr" (literal translation), and "whenAr" (clear explanation + any cultural/person/place reference).`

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

function download(name, content, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`
const countOcc = (hay, needle) => { const n = String(needle || '').trim(); return n ? String(hay || '').split(n).length - 1 : 0 }
const stamp = () => {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}
const NO_KNOWN = new Set()

function Status({ ok, children }) {
  return <p className={`st-status ${ok === true ? 'ok' : ok === false ? 'bad' : ''}`}>{children}</p>
}

export default function Studio() {
  const [form, setForm] = useState(() => {
    const draft = loadJson(DRAFT_KEY, {})
    return { ...EMPTY, ...draft, credit: draft.credit || loadJson(CREDIT_KEY, '') }
  })
  const [report, setReport] = useState(() => loadJson(REPORT_KEY, null))
  const [batch, setBatch] = useState(() => loadJson(BATCH_KEY, []))
  const [showWords, setShowWords] = useState(false)
  const [copied, setCopied] = useState('')
  const [promptMsg, setPromptMsg] = useState('')
  const [embedOpen, setEmbedOpen] = useState(false)
  const [editIdx, setEditIdx] = useState(null)
  const [dbQuery, setDbQuery] = useState('')
  const [bulkArOpen, setBulkArOpen] = useState(false)
  const [bulkArText, setBulkArText] = useState('')
  const [bulkArStart, setBulkArStart] = useState(1)
  const [bulkArMsg, setBulkArMsg] = useState('')
  const [vocabWordsInput, setVocabWordsInput] = useState('')
  const [vocabJsonInput, setVocabJsonInput] = useState('')
  const [vocabReport, setVocabReport] = useState(null)
  const [vocabMsg, setVocabMsg] = useState('')
  const [expListInput, setExpListInput] = useState('')
  const [expJsonInput, setExpJsonInput] = useState('')
  const [expReport, setExpReport] = useState(null)
  const [expMsg, setExpMsg] = useState('')

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const isSeries = form.kind === 'series'
  const isMusic = form.kind === 'music'
  const isVocab = form.kind === 'vocab'
  const isExp = form.kind === 'expressions'

  useEffect(() => saveJson(DRAFT_KEY, form), [form])
  useEffect(() => saveJson(BATCH_KEY, batch), [batch])
  useEffect(() => {
    if (report) saveJson(REPORT_KEY, report)
    else {
      try { localStorage.removeItem(REPORT_KEY) } catch { /* ignore */ }
    }
  }, [report])

  const ytId = useMemo(() => parseYouTubeId(form.url), [form.url])
  const blocks = useMemo(() => parseSrt(form.srtText), [form.srtText])
  const srtChunks = useMemo(() => (blocks.length > 50 ? splitSrtChunks(form.srtText, 40) : []), [form.srtText, blocks.length])
  const bannerFound = useMemo(() => blocks.length > 0 && stripCredits(blocks[0].text) !== blocks[0].text.replace(/\s+/g, ' ').trim(), [blocks])
  const lessonInfo = useMemo(() => {
    if (!form.lessonText.trim()) return null
    const errors = []
    const l = parseLessonChunks(form.lessonText, errors)
    if (!l) return { ok: false, text: errors[0] }
    if (!Array.isArray(l.lines)) return { ok: false, text: 'No "lines" list found' }
    const hard = l.lines.reduce((n, x) => n + (Array.isArray(x.words) ? x.words.filter((w) => w.hard === true).length : 0), 0)
    return { ok: true, text: `${l.lines.length} lines · ${hard} hard words (before cleaning)` }
  }, [form.lessonText])
  const cardInfo = useMemo(() => (form.cardText.trim() ? readCard(form.cardText) : null), [form.cardText])

  useEffect(() => {
    setEmbedOpen(false)
  }, [ytId])

  useEffect(() => {
    if (cardInfo && cardInfo.ok) {
      const d = cardInfo.data
      setForm((f) => ({
        ...f,
        title: f.title || d.title,
        titleAr: f.titleAr || d.titleAr,
        category: f.category || (CATEGORIES[d.category] ? d.category : ''),
      }))
    }
  }, [cardInfo])

  const license = LICENSES.find((l) => l.id === form.licenseId) || LICENSES[0]
  const known = useMemo(
    () => (isMusic ? [...MUSIC_TRACKS, ...batch.filter((b) => b.kind === 'music')] : [...CURATED, ...batch.filter((b) => !b.kind || b.kind === 'youtube')]),
    [batch, isMusic]
  )

  const onSrtFile = (e) => {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => set({ srtText: String(reader.result || '') })
    reader.readAsText(file)
  }

  const onPickVideoName = (e) => {
    const file = e.target.files && e.target.files[0]
    if (file) set({ videoFile: file.name })
  }

  const copyText = async (text, msg) => {
    try {
      await navigator.clipboard.writeText(text)
      setPromptMsg(msg)
    } catch {
      setPromptMsg('Could not access clipboard')
    }
    setTimeout(() => setPromptMsg(''), 3000)
  }

  const copyPrompt = (which) => {
    if (which === 1) {
      const srtOut = blocks.length ? blocksToSrt(blocks) : form.srtText.trim()
      const text = srtOut ? `${PROMPT_1}\n\nSRT:\n${srtOut}` : PROMPT_1
      copyText(text, form.srtText.trim() ? 'Prompt 1 + SRT copied ✓' : 'Prompt 1 copied (paste SRT after it)')
    } else if (which === 2) {
      const srtPart = blocks.length ? blocksToSrt(blocks) : (form.srtText.trim() || '[paste SRT here]')
      const jsonPart = form.lessonText.trim() || '[paste Lesson JSON here]'
      copyText(`${PROMPT_2}\n\nSRT:\n${srtPart}\n\nJSON:\n${jsonPart}`, 'Prompt 2 (Review) copied ✓')
    } else {
      const jsonPart = form.lessonText.trim() || '[paste Lesson JSON here]'
      copyText(`${PROMPT_3}\n\nLesson JSON:\n${jsonPart}`, 'Prompt 3 (Card) copied ✓')
    }
  }

  const copyChunkPrompt = (chunk) => {
    copyText(
      `${PROMPT_1}\n\nSRT (Part ${chunk.index}, blocks ${chunk.from}-${chunk.to}):\n${chunk.text}`,
      `Copied Prompt 1 + Part ${chunk.index} (blocks ${chunk.from}–${chunk.to}) ✓`
    )
  }

  const check = () => {
    if (!isSeries && !isMusic) saveJson(CREDIT_KEY, form.credit)
    const res = isSeries
      ? buildEpisode({
          series: form.series,
          season: form.season,
          episode: form.episode,
          videoFile: form.videoFile,
          srtText: form.srtText,
          lessonText: form.lessonText,
          cardText: form.cardText,
          title: form.title,
          titleAr: form.titleAr,
          existing: [...SERIES_EPISODES, ...batch.filter((b) => b.kind === 'series')],
        })
      : isMusic
        ? buildSong({
            url: form.url,
            srtText: form.srtText,
            lessonText: form.lessonText,
            cardText: form.cardText,
            title: form.title,
            titleAr: form.titleAr,
            artist: form.artist,
            genre: form.genre,
            credit: form.artist,
            license: form.licenseNote.trim() || license.text,
            existing: [...MUSIC_TRACKS, ...batch.filter((b) => b.kind === 'music' && b.ytId !== ytId)],
          })
        : buildVideo({
            url: form.url, srtText: form.srtText, lessonText: form.lessonText, cardText: form.cardText,
            title: form.title, titleAr: form.titleAr, category: form.category, credit: form.credit,
            license: form.licenseNote.trim() || license.text,
            existing: [...CURATED, ...batch.filter((b) => (!b.kind || b.kind === 'youtube') && b.ytId !== ytId)],
          })
    setEditIdx(null)
    setReport(res)
  }

  const buildDirectSong = () => {
    const hasEdits = report?.video?.lines?.some((l) => (l.ar && l.ar.trim()) || (l.words && l.words.length > 0))
    if (hasEdits && !window.confirm('عندك تعديلات محفوظة حالياً. هل متأكد بدك تبني الأغنية من الصفر وتمسح التعديلات؟')) return
    const res = buildSongFromTiming({
      url: form.url,
      srtText: form.srtText,
      title: form.title,
      titleAr: form.titleAr,
      artist: form.artist,
      genre: form.genre,
      credit: form.artist,
      license: form.licenseNote.trim() || license.text,
      existing: [...MUSIC_TRACKS, ...batch.filter((b) => b.kind === 'music' && b.ytId !== ytId)],
    })
    setEditIdx(null)
    setReport(res)
  }

  const addWordAt = (lineIndex) => {
    updateLine(lineIndex, (ln) => ({
      ...ln,
      words: [...ln.words, { en: '', ar: '', hard: false, kind: 'word', arMatch: '', note: '' }],
    }))
  }

  const updateLine = (lineIndex, updater) => {
    setReport((prev) => {
      if (!prev || !prev.video) return prev
      const lines = prev.video.lines.map((ln, idx) => (idx === lineIndex ? updater(ln) : ln))
      const video = { ...prev.video, lines }
      return { ...prev, video, stats: enrichVideo(video).stats }
    })
  }

  const updateWord = (lineIndex, wordIndex, patch) => {
    updateLine(lineIndex, (ln) => ({
      ...ln,
      words: ln.words.map((w, idx) => (idx === wordIndex ? { ...w, ...patch } : w)),
    }))
  }

  const removeWordAt = (lineIndex, wordIndex) => {
    updateLine(lineIndex, (ln) => ({
      ...ln,
      words: ln.words.filter((_, idx) => idx !== wordIndex),
    }))
  }

  const parseBulkAr = (raw) =>
    String(raw || '')
      .split(/\r?\n/)
      .map((s) => s.replace(/^\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]\s*/, '').trim())
      .filter(Boolean)

  const toggleBulkAr = () => {
    setBulkArOpen((open) => {
      const next = !open
      if (next && report?.video?.lines?.length) {
        const firstEmpty = report.video.lines.findIndex((l) => !l.ar || !l.ar.trim())
        setBulkArStart(firstEmpty >= 0 ? firstEmpty + 1 : 1)
      }
      setBulkArMsg('')
      return next
    })
  }

  const applyBulkAr = (mode) => {
    if (!report || !report.video) return
    const incoming = parseBulkAr(bulkArText)
    if (!incoming.length) return
    let applied = 0
    const startIdx = Math.max(0, (Number(bulkArStart) || 1) - 1)
    setReport((prev) => {
      if (!prev || !prev.video) return prev
      let ptr = 0
      const lines = prev.video.lines.map((ln, idx) => {
        if (ptr >= incoming.length) return ln
        if (mode === 'empty') {
          if (ln.ar && ln.ar.trim()) return ln
          applied++
          return { ...ln, ar: incoming[ptr++] }
        }
        if (idx < startIdx) return ln
        applied++
        return { ...ln, ar: incoming[ptr++] }
      })
      const video = { ...prev.video, lines }
      return { ...prev, video, stats: enrichVideo(video).stats }
    })
    setBulkArMsg(
      mode === 'empty'
        ? `تم ملء ${applied} سطر عربي فاضي ✓`
        : `تم توزيع ${applied} سطر عربي بدءاً من السطر #${startIdx + 1} ✓`,
    )
  }

  const loadExistingForEdit = async (item) => {
    // الفهرس الخفيف لا يحتوي الجمل؛ نحمّل الدرس الكامل عند الحاجة
    let v = item
    if (!Array.isArray(v.lines)) {
      const full = v.kind === 'music' ? await loadMusicById(v.id) : await loadVideoById(v.id)
      if (!full) return
      v = full
    }
    const { stats: _ignored, ...clean } = v
    const enriched = enrichVideo(clean)
    setEditIdx(null)
    setReport({
      errors: [],
      warnings: [],
      fixes: [`Loaded existing item "${clean.title}" for direct editing.`],
      video: clean,
      stats: enriched.stats,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const addToBatch = () => {
    if (!report || !report.video) return
    const v = report.video
    setBatch((list) => [...list.filter((x) => x.id !== v.id), v])
  }

  const downloadOne = () => {
    if (!report || !report.video) return
    download(`${report.video.id}.json`, JSON.stringify(report.video, null, 2), 'application/json')
  }

  const copyJson = async () => {
    if (!report || !report.video) return
    try {
      await navigator.clipboard.writeText(JSON.stringify(report.video, null, 2))
      setCopied('Copied')
    } catch {
      setCopied('Could not copy')
    }
    setTimeout(() => setCopied(''), 2000)
  }

  const pathFor = (v) =>
    v.kind === 'series'
      ? `src/data/series/${v.id}.json`
      : v.kind === 'music'
        ? `src/data/music/${v.id}.json`
        : `src/data/videos/${v.id}.json`

  const downloadZip = () => {
    if (!batch.length) return
    const files = batch.map((v) => ({ name: pathFor(v), data: JSON.stringify(v, null, 2) }))
    download(`sayit-lessons-${stamp()}.zip`, zipBlob(files), 'application/zip')
  }

  const newVideo = () => {
    setForm((f) => ({ ...EMPTY, kind: f.kind, credit: f.credit, artist: f.artist, genre: f.genre, series: f.series, season: f.season, licenseId: f.licenseId }))
    setReport(null)
    setEditIdx(null)
  }

  const removeFromBatch = (id) => setBatch((list) => list.filter((v) => v.id !== id))

  const copyVocabPrompt = async () => {
    const wordsList = vocabWordsInput
      .split(/[\n,،]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const payload = wordsList.length
      ? `${VOCAB_PROMPT}\n\nWords to build (${wordsList.length}):\n${wordsList.join(', ')}`
      : VOCAB_PROMPT
    try {
      await navigator.clipboard.writeText(payload)
      setVocabMsg(wordsList.length ? `Copied Vocabulary Prompt + ${wordsList.length} words ✓` : 'Copied Vocabulary Prompt ✓')
    } catch {
      setVocabMsg('Could not copy')
    }
    setTimeout(() => setVocabMsg(''), 2800)
  }

  const checkVocabJson = () => {
    const raw = vocabJsonInput.trim()
    if (!raw) {
      setVocabReport({ errors: ['Paste the JSON array returned by Gemini first.'], warnings: [], words: [] })
      return
    }
    const a = raw.indexOf('[')
    const b = raw.lastIndexOf(']')
    const oa = raw.indexOf('{')
    const ob = raw.lastIndexOf('}')
    let parsed = null
    try {
      if (a !== -1 && b > a && (oa === -1 || a < oa)) parsed = JSON.parse(raw.slice(a, b + 1))
      else if (oa !== -1 && ob > oa) {
        const obj = JSON.parse(raw.slice(oa, ob + 1))
        parsed = Array.isArray(obj.words) ? obj.words : [obj]
      }
    } catch (e) {
      setVocabReport({ errors: [`Invalid JSON: ${e.message}`], warnings: [], words: [] })
      return
    }
    if (!Array.isArray(parsed) || !parsed.length) {
      setVocabReport({ errors: ['No word entries found in JSON.'], warnings: [], words: [] })
      return
    }
    const existingSlugs = new Set(VOCAB_WORDS.map((w) => w.slug))
    const validTopics = new Set(['daily', 'academic', 'work', 'mindset'])
    const errors = []
    const warnings = []
    const cleaned = []
    parsed.forEach((item, idx) => {
      const word = String(item.word || '').trim()
      if (!word) {
        errors.push(`Item #${idx + 1}: missing "word"`)
        return
      }
      const slug = String(item.slug || word).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
      if (existingSlugs.has(slug)) warnings.push(`"${word}" already exists in Vocabulary (will be skipped on load unless renamed)`)
      const topic = validTopics.has(item.topic) ? item.topic : 'daily'
      const entry = {
        slug,
        word,
        level: ['A2', 'B1', 'B2', 'C1'].includes(item.level) ? item.level : 'B2',
        pos: String(item.pos || 'word').trim(),
        topic,
        say: String(item.say || '').trim(),
        ipa: String(item.ipa || '').trim(),
        ar: String(item.ar || '').trim(),
        definition: String(item.definition || '').trim(),
        nuanceAr: String(item.nuanceAr || '').trim(),
        family: Array.isArray(item.family) ? item.family : [],
        collocations: Array.isArray(item.collocations) ? item.collocations : [],
        synonyms: Array.isArray(item.synonyms) ? item.synonyms : [],
        antonyms: Array.isArray(item.antonyms) ? item.antonyms : [],
        examples: Array.isArray(item.examples) ? item.examples : [],
      }
      if (!entry.ar || !entry.definition) errors.push(`"${word}": missing Arabic meaning or English definition`)
      else cleaned.push(entry)
    })
    setVocabReport({ errors, warnings, words: cleaned })
  }

  const downloadVocabZip = () => {
    if (!vocabReport || !vocabReport.words.length) return
    const filename = `vocab-pack-${stamp()}.json`
    const files = [{ name: `src/data/vocab/${filename}`, data: JSON.stringify(vocabReport.words, null, 2) }]
    download(`sayit-vocab-${stamp()}.zip`, zipBlob(files), 'application/zip')
  }

  const copyExpPrompt = async () => {
    const items = expListInput.split(/[\n]+/).map((s) => s.trim()).filter(Boolean)
    const payload = items.length
      ? `${EXP_PROMPT}\n\nItems to build (${items.length}):\n${items.join('\n')}`
      : EXP_PROMPT
    try {
      await navigator.clipboard.writeText(payload)
      setExpMsg(items.length ? `Copied Expressions Prompt + ${items.length} items ✓` : 'Copied Expressions Prompt ✓')
    } catch {
      setExpMsg('Could not copy')
    }
    setTimeout(() => setExpMsg(''), 2800)
  }

  const checkExpJson = () => {
    const raw = expJsonInput.trim()
    if (!raw) {
      setExpReport({ errors: ['Paste the JSON array returned by Gemini first.'], warnings: [], items: [] })
      return
    }
    const a = raw.indexOf('[')
    const b = raw.lastIndexOf(']')
    const oa = raw.indexOf('{')
    const ob = raw.lastIndexOf('}')
    let parsed = null
    try {
      if (a !== -1 && b > a && (oa === -1 || a < oa)) parsed = JSON.parse(raw.slice(a, b + 1))
      else if (oa !== -1 && ob > oa) {
        const obj = JSON.parse(raw.slice(oa, ob + 1))
        parsed = Array.isArray(obj.items) ? obj.items : [obj]
      }
    } catch (e) {
      setExpReport({ errors: [`Invalid JSON: ${e.message}`], warnings: [], items: [] })
      return
    }
    if (!Array.isArray(parsed) || !parsed.length) {
      setExpReport({ errors: ['No expression items found in JSON.'], warnings: [], items: [] })
      return
    }
    const existing = new Set(EXPRESSIONS.map((x) => x.slug))
    const errors = []
    const warnings = []
    const cleaned = []
    parsed.forEach((it, idx) => {
      const en = String(it.en || '').trim()
      if (!en) {
        errors.push(`Item #${idx + 1}: missing "en"`)
        return
      }
      const slug = String(it.slug || en).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
      if (existing.has(slug)) warnings.push(`"${en}" already exists in Expressions`)
      const type = ['idiom', 'proverb', 'quote'].includes(it.type) ? it.type : 'idiom'
      const entry = {
        slug,
        type,
        en,
        author: String(it.author || '').trim(),
        ar: String(it.ar || '').trim(),
        arabicEq: String(it.arabicEq || '').trim(),
        literalAr: String(it.literalAr || '').trim(),
        whenAr: String(it.whenAr || '').trim(),
        example: it.example && it.example.en ? { en: String(it.example.en).trim(), ar: String(it.example.ar || '').trim() } : null,
      }
      if (!entry.ar || !entry.literalAr || !entry.whenAr) errors.push(`"${en}": missing ar, literalAr, or whenAr`)
      else cleaned.push(entry)
    })
    setExpReport({ errors, warnings, items: cleaned })
  }

  const downloadExpZip = () => {
    if (!expReport || !expReport.items.length) return
    const filename = `expressions-pack-${stamp()}.json`
    const files = [{ name: `src/data/expressions/${filename}`, data: JSON.stringify(expReport.items, null, 2) }]
    download(`sayit-expressions-${stamp()}.zip`, zipBlob(files), 'application/zip')
  }
  const inBatch = report && report.video && batch.some((b) => b.id === report.video.id)

  const all = useMemo(
    () => [
      ...CURATED,
      ...MUSIC_TRACKS,
      ...SERIES_EPISODES,
      ...batch
        .filter((b) => !CURATED.some((c) => c.id === b.id) && !MUSIC_TRACKS.some((m) => m.id === b.id) && !SERIES_EPISODES.some((s) => s.id === b.id))
        .map(enrichVideo),
    ],
    [batch]
  )
  const filteredDb = useMemo(() => {
    const needle = dbQuery.trim().toLowerCase()
    if (!needle) return all
    return all.filter((v) =>
      `${v.title} ${v.titleAr || ''} ${v.category || ''} ${v.artist || ''} ${v.series || ''} ${v.credit || ''}`.toLowerCase().includes(needle)
    )
  }, [all, dbQuery])
  const perCat = useMemo(() => {
    const m = {}
    all.forEach((v) => {
      const k = v.kind === 'series' ? `Series: ${v.series}` : v.kind === 'music' ? `Music: ${v.genre || 'Pop'}` : v.category
      m[k] = (m[k] || 0) + 1
    })
    return Object.entries(m).sort((a, b) => b[1] - a[1])
  }, [all])
  const totals = useMemo(
    () => ({ sentences: all.reduce((n, v) => n + v.stats.sentences, 0), hard: all.reduce((n, v) => n + v.stats.hardWords, 0), sec: all.reduce((n, v) => n + v.stats.durationSec, 0) }),
    [all]
  )

  return (
    <main className="page grid-bg st-page">
      <header className="st-head">
        <img className="st-mascot" src="/images/mascot-pointing.png" alt="" />
        <div>
          <h1>Studio</h1>
          <p dir="rtl">ورشة تحويل الفيديوهات والأغاني وحلقات المسلسلات إلى دروس جاهزة.</p>
        </div>
      </header>

      {/* نوع الدرس */}
      <div className="st-mode-bar">
        <button type="button" className={`st-mode-btn ${form.kind === 'youtube' ? 'on' : ''}`} onClick={() => set({ kind: 'youtube' })}>
          YouTube Clip (/shadowing)
        </button>
        <button type="button" className={`st-mode-btn ${isMusic ? 'on' : ''}`} onClick={() => set({ kind: 'music' })}>
          Music Track (/music)
        </button>
        <button type="button" className={`st-mode-btn ${isSeries ? 'on' : ''}`} onClick={() => set({ kind: 'series' })}>
          Series Episode — Local (/series)
        </button>
        <button type="button" className={`st-mode-btn ${isVocab ? 'on' : ''}`} onClick={() => set({ kind: 'vocab' })}>
          Vocabulary Pack (/vocabulary)
        </button>
        <button type="button" className={`st-mode-btn ${isExp ? 'on' : ''}`} onClick={() => set({ kind: 'expressions' })}>
          Expressions Pack (/expressions)
        </button>
      </div>

      {isExp && (
        <>
          <section className="st-step">
            <h2><span>1</span> Idioms, Proverbs or Quotes to add (one per line)</h2>
            <textarea
              className="st-area"
              rows={4}
              placeholder="e.g.&#10;Spill the beans&#10;Every cloud has a silver lining&#10;Stay hungry, stay foolish — Steve Jobs"
              value={expListInput}
              onChange={(e) => setExpListInput(e.target.value)}
            />
            <div className="st-actions">
              <button type="button" className="st-btn pink" onClick={copyExpPrompt}>
                Copy Expressions Prompt for Gemini
              </button>
            </div>
            {expMsg && <Status ok>{expMsg}</Status>}
          </section>

          <section className="st-step">
            <h2><span>2</span> Paste Gemini Expressions JSON</h2>
            <textarea
              className="st-area"
              rows={8}
              placeholder='[{"slug":"spill-the-beans","type":"idiom","en":"Spill the beans",...}]'
              value={expJsonInput}
              onChange={(e) => setExpJsonInput(e.target.value)}
            />
            <div className="st-actions">
              <button type="button" className="st-btn big" onClick={checkExpJson}>Check &amp; Preview Expressions</button>
              <button type="button" className="st-btn ghost" onClick={() => { setExpListInput(''); setExpJsonInput(''); setExpReport(null) }}>Clear</button>
            </div>
          </section>

          {expReport && (
            <section className="st-report">
              {expReport.errors.length > 0 && (
                <div className="st-box err">
                  <h3>{expReport.errors.length} error(s)</h3>
                  <ul>{expReport.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
                </div>
              )}
              {expReport.warnings.length > 0 && (
                <div className="st-box warn">
                  <h3>{expReport.warnings.length} warning(s)</h3>
                  <ul>{expReport.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
                </div>
              )}
              {expReport.items.length > 0 && (
                <div className="st-box ok">
                  <h3>Ready: {expReport.items.length} new expressions</h3>
                  <div className="st-actions">
                    <button type="button" className="st-btn pink" onClick={downloadExpZip}>
                      Download ZIP (extracts into src/data/expressions/)
                    </button>
                  </div>
                  <p className="st-muted" dir="rtl">فكّ الملف داخل مجلد المشروع الرئيسي — ستظهر التعابير تلقائياً في صفحة /expressions!</p>
                  <div className="st-preview">
                    {expReport.items.map((it) => (
                      <div className="st-line" key={it.slug}>
                        <div className="st-time-col">
                          <span className="st-time">{it.type}</span>
                        </div>
                        <div className="st-line-body">
                          <div className="st-en">“{it.en}” {it.author && <small style={{ color: 'var(--muted)' }}>— {it.author}</small>}</div>
                          <div className="st-ar" dir="rtl">{it.ar}</div>
                          <div className="st-note" dir="rtl">حرفياً: {it.literalAr} · {it.whenAr}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {isVocab && (
        <>
          <section className="st-step">
            <h2><span>1</span> Words to add (one per line or comma-separated)</h2>
            <textarea
              className="st-area"
              rows={4}
              placeholder="e.g. eloquent, pragmatic, sustain, breakthrough, subtle"
              value={vocabWordsInput}
              onChange={(e) => setVocabWordsInput(e.target.value)}
            />
            <div className="st-actions">
              <button type="button" className="st-btn pink" onClick={copyVocabPrompt}>
                Copy Vocabulary Prompt for Gemini
              </button>
            </div>
            {vocabMsg && <Status ok>{vocabMsg}</Status>}
          </section>

          <section className="st-step">
            <h2><span>2</span> Paste Gemini Vocabulary JSON</h2>
            <textarea
              className="st-area"
              rows={8}
              placeholder='[{"slug":"eloquent","word":"eloquent","level":"C1",...}]'
              value={vocabJsonInput}
              onChange={(e) => setVocabJsonInput(e.target.value)}
            />
            <div className="st-actions">
              <button type="button" className="st-btn big" onClick={checkVocabJson}>Check &amp; Preview Words</button>
              <button type="button" className="st-btn ghost" onClick={() => { setVocabWordsInput(''); setVocabJsonInput(''); setVocabReport(null) }}>Clear</button>
            </div>
          </section>

          {vocabReport && (
            <section className="st-report">
              {vocabReport.errors.length > 0 && (
                <div className="st-box err">
                  <h3>{vocabReport.errors.length} error(s)</h3>
                  <ul>{vocabReport.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
                </div>
              )}
              {vocabReport.warnings.length > 0 && (
                <div className="st-box warn">
                  <h3>{vocabReport.warnings.length} warning(s)</h3>
                  <ul>{vocabReport.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
                </div>
              )}
              {vocabReport.words.length > 0 && (
                <div className="st-box ok">
                  <h3>Ready: {vocabReport.words.length} new vocabulary words</h3>
                  <div className="st-actions">
                    <button type="button" className="st-btn pink" onClick={downloadVocabZip}>
                      Download ZIP (extracts into src/data/vocab/)
                    </button>
                  </div>
                  <p className="st-muted" dir="rtl">فكّ الملف داخل مجلد المشروع الرئيسي — ستظهر الكلمات تلقائياً في صفحة /vocabulary مع صفحة تفصيلية لكل كلمة!</p>
                  <div className="st-preview">
                    {vocabReport.words.map((w) => (
                      <div className="st-line" key={w.slug}>
                        <div className="st-time-col">
                          <span className="st-time">{w.level}</span>
                          <span className="st-dur">{w.topic}</span>
                        </div>
                        <div className="st-line-body">
                          <div className="st-en">{w.word} <small style={{ color: 'var(--muted)' }}>({w.pos} · {w.say})</small></div>
                          <div className="st-ar" dir="rtl">{w.ar}</div>
                          <div className="st-note">{w.definition}</div>
                          <div className="st-words">
                            <span>{w.family.length} family</span>
                            <span>{w.collocations.length} collocations</span>
                            <span>{w.synonyms.length} synonyms</span>
                            <span>{w.examples.length} examples</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {!isVocab && !isExp && (
        <>

      {/* 1 */}
      {isSeries ? (
        <section className="st-step">
          <h2><span>1</span> Episode & local video file</h2>
          <div className="st-grid">
            <label>Series name<input className="st-input" placeholder="e.g. Friends" value={form.series} onChange={(e) => set({ series: e.target.value })} /></label>
            <label>Season<input className="st-input" type="number" min="1" value={form.season} onChange={(e) => set({ season: e.target.value })} /></label>
            <label>Episode<input className="st-input" type="number" min="1" value={form.episode} onChange={(e) => set({ episode: e.target.value })} /></label>
            <label>
              Local video filename (in public/local-videos/)
              <input className="st-input" placeholder="e.g. ep01.mp4" value={form.videoFile} onChange={(e) => set({ videoFile: e.target.value })} />
            </label>
          </div>
          <label className="st-pick-file">
            Or pick the video file to auto-fill its name:
            <input className="st-file" type="file" accept="video/*,.mkv" onChange={onPickVideoName} />
          </label>
          <p className="st-muted" dir="rtl">ضع ملف الفيديو داخل <code>public/local-videos/</code> على جهازك (مستثنى من GitHub ولن يُرفع).</p>
        </section>
      ) : (
        <section className="st-step">
          <h2><span>1</span> {isMusic ? 'Song YouTube link' : 'Video link'}</h2>
          <input className="st-input" placeholder="https://youtu.be/…" value={form.url} onChange={(e) => set({ url: e.target.value })} />
          <div className="st-row">
            {ytId ? (
              <>
                <img className="st-thumb" src={`https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`} alt="" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                <div className="st-meta-col">
                  <Status ok>Video id: {ytId}</Status>
                  <div className="st-inline-actions">
                    <button type="button" className="st-btn small" onClick={() => setEmbedOpen((v) => !v)}>
                      {embedOpen ? 'Hide embed preview' : 'Test embed here'}
                    </button>
                    <a className="st-link" href={`https://www.youtube.com/embed/${ytId}`} target="_blank" rel="noreferrer">Open embed tab ↗</a>
                  </div>
                  {known.some((v) => v.ytId === ytId) && <Status ok={false}>Already in the library or the batch</Status>}
                </div>
              </>
            ) : (
              form.url && <Status ok={false}>Could not find a YouTube video id in this link</Status>
            )}
          </div>
          {ytId && embedOpen && (
            <div className="st-embed">
              <iframe
                src={`https://www.youtube.com/embed/${ytId}`}
                title="YouTube embed test"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}
        </section>
      )}

      {/* 2 */}
      <section className="st-step">
        <h2><span>2</span> SRT / LRC file (the timing)</h2>
        <input className="st-file" type="file" accept=".srt,.vtt,.lrc,.txt" onChange={onSrtFile} />
        <textarea className="st-area" rows={5} placeholder="…or paste SRT or LRC lyrics ([00:08.22]...) here" value={form.srtText} onChange={(e) => set({ srtText: e.target.value })} />
        {form.srtText.trim() && (
          blocks.length >= 3 ? (
            <>
              <Status ok>{blocks.length} blocks · {fmt(blocks[0].start)} to {fmt(blocks[blocks.length - 1].end)}</Status>
              {bannerFound && <Status>A transcription credit was found in block 1; it will be removed automatically</Status>}
            </>
          ) : (
            <Status ok={false}>Could not read the SRT (found {blocks.length} blocks)</Status>
          )
        )}
      </section>

      {/* Gemini Prompt Quick Copy + Automatic Chunk Splitter */}
      <section className="st-step st-prompts">
        <h2><span>★</span> Gemini prompts {srtChunks.length > 0 ? `(auto-split into ${srtChunks.length} parts)` : '(one-click copy)'}</h2>
        {srtChunks.length > 0 ? (
          <>
            <p className="st-muted" dir="rtl">
              ملف الـ SRT طويل ({blocks.length} بلوك) — قسّمناه لك تلقائياً إلى {srtChunks.length} أجزاء (40 بلوك لكل جزء). انسخ كل جزء لـ Gemini وألصق الردود وراء بعضها في الخطوة 3.
            </p>
            <div className="st-chunks">
              {srtChunks.map((ch) => (
                <button type="button" key={ch.index} className="st-btn small" onClick={() => copyChunkPrompt(ch)}>
                  Copy Part {ch.index} ({ch.from}–{ch.to})
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="st-muted" dir="rtl">انسخ البرومبت جاهزاً مدموجاً معه ملف SRT أو Lesson JSON.</p>
        )}
        <div className="st-actions">
          <button type="button" className="st-btn" onClick={() => copyPrompt(1)}>
            Copy Prompt 1 {form.srtText.trim() ? '+ Full SRT' : '(Lesson)'}
          </button>
          <button type="button" className="st-btn" onClick={() => copyPrompt(2)}>
            Copy Prompt 2 (Review)
          </button>
          <button type="button" className="st-btn" onClick={() => copyPrompt(3)}>
            Copy Prompt 3 (Card)
          </button>
        </div>
        {promptMsg && <Status ok>{promptMsg}</Status>}
      </section>

      {/* 3 */}
      <section className="st-step">
        <h2><span>3</span> Lesson JSON (paste 1 JSON or all Gemini parts one after another)</h2>
        <textarea className="st-area" rows={6} placeholder='{"lines":[{"from":1,"to":2,"speaker":"","en":"…","ar":"…","words":[…]}]}' value={form.lessonText} onChange={(e) => set({ lessonText: e.target.value })} />
        {lessonInfo && <Status ok={lessonInfo.ok}>{lessonInfo.text}</Status>}
      </section>

      {/* 4 */}
      <section className="st-step">
        <h2><span>4</span> Card JSON {isSeries || isMusic ? '(optional)' : '(Gemini prompt 3)'}</h2>
        <textarea className="st-area" rows={4} placeholder='{"title_en":"…","title_ar":"…","summary_ar":"…"}' value={form.cardText} onChange={(e) => set({ cardText: e.target.value })} />
        {cardInfo && (cardInfo.ok ? <Status ok>Card read: “{cardInfo.data.title}”</Status> : <Status ok={false}>{cardInfo.errors[0]}</Status>)}
      </section>

      {/* 5 */}
      <section className="st-step">
        <h2><span>5</span> Details</h2>
        <div className="st-grid">
          <label>{isMusic ? 'Song title (English)' : 'Title (English)'}<input className="st-input" value={form.title} onChange={(e) => set({ title: e.target.value })} /></label>
          <label>العنوان بالعربي<input className="st-input" dir="rtl" value={form.titleAr} onChange={(e) => set({ titleAr: e.target.value })} /></label>
          {isMusic && (
            <>
              <label>Artist / Singer<input className="st-input" placeholder="e.g. Adele" value={form.artist} onChange={(e) => set({ artist: e.target.value })} /></label>
              <label>Genre
                <select className="st-input" value={form.genre} onChange={(e) => set({ genre: e.target.value })}>
                  {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </label>
            </>
          )}
          {!isSeries && !isMusic && (
            <>
              <label>Category
                <select className="st-input" value={form.category} onChange={(e) => set({ category: e.target.value })}>
                  <option value="">Choose…</option>
                  {Object.keys(CATEGORIES).map((c) => <option key={c} value={c}>{categoryOf(c).label}</option>)}
                </select>
              </label>
              <label>Credit (channel name)<input className="st-input" placeholder="Channel name" value={form.credit} onChange={(e) => set({ credit: e.target.value })} /></label>
              <label>License
                <select className="st-input" value={form.licenseId} onChange={(e) => set({ licenseId: e.target.value })}>
                  {LICENSES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                </select>
              </label>
              <label>License note (optional)<input className="st-input" placeholder="e.g. CC BY 4.0, link, or permission details" value={form.licenseNote} onChange={(e) => set({ licenseNote: e.target.value })} /></label>
            </>
          )}
        </div>
      </section>

      <div className="st-actions">
        <button className="st-btn big" onClick={check}>Check and build</button>
        {isMusic && (
          <button type="button" className="st-btn pink" onClick={buildDirectSong}>
            Build directly from LRC/SRT (no Gemini)
          </button>
        )}
        <button className="st-btn ghost" onClick={newVideo}>Clear the form</button>
      </div>

      {/* report */}
      {report && (
        <section className="st-report">
          {report.errors.length > 0 && (
            <div className="st-box err">
              <h3>{report.errors.length} error{report.errors.length > 1 ? 's' : ''} (must be fixed)</h3>
              <ul>{report.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </div>
          )}
          {report.warnings.length > 0 && (
            <div className="st-box warn">
              <h3>{report.warnings.length} warning{report.warnings.length > 1 ? 's' : ''} (check them)</h3>
              <ul>{report.warnings.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </div>
          )}
          {report.fixes.length > 0 && (
            <details className="st-box fix">
              <summary>{report.fixes.length} automatic fix{report.fixes.length > 1 ? 'es' : ''} applied</summary>
              <ul>{report.fixes.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </details>
          )}

          {report.video && (
            <div className="st-box ok">
              <h3>Ready: {report.video.title}</h3>
              <div className="st-chips">
                <span>{report.stats.sentences} sentences</span>
                <span>{report.stats.hardWords} hard words</span>
                <span>{fmt(report.stats.durationSec)} long</span>
                <span>{report.stats.wpm} words/min ({report.stats.speed})</span>
                <span>difficulty: {report.stats.difficulty}</span>
                <span>auto-saved ✓</span>
              </div>
              <div className="st-actions">
                <button className="st-btn pink" onClick={addToBatch}>{inBatch ? 'Update in batch' : 'Add to batch'}</button>
                <button className="st-btn" onClick={downloadOne}>Download this file</button>
                <button className="st-btn" onClick={copyJson}>{copied || 'Copy JSON'}</button>
                <button className="st-btn ghost" onClick={() => setShowWords((v) => !v)}>{showWords ? 'Hide word meanings' : 'Show word meanings'}</button>
                <button type="button" className="st-btn ghost" onClick={toggleBulkAr}>{bulkArOpen ? 'Hide Arabic paste' : 'Paste Arabic lines'}</button>
              </div>

              {bulkArOpen && (() => {
                const arLines = parseBulkAr(bulkArText)
                const totalLines = report.video.lines.length
                const emptyCount = report.video.lines.filter((l) => !l.ar || !l.ar.trim()).length
                return (
                  <div className="st-bulk-ar" dir="rtl">
                    <div className="st-bulk-head">
                      <b>لصق الترجمة العربية دفعة واحدة</b>
                      <span>
                        {arLines.length} سطر ملصوق · {totalLines} جملة إجمالاً ({emptyCount} فاضية)
                      </span>
                    </div>
                    <p className="st-muted">
                      الصق كل سطر ترجمة بسطر جديد (السطور الفاضية بينهم بتنحذف تلقائياً)، وبعدها اختر التوزيع من رقم سطر معيّن أو ملء السطور الفاضية فقط.
                    </p>
                    <textarea
                      className="st-area"
                      dir="rtl"
                      rows={7}
                      placeholder="الصق الترجمة العربية هنا — سطر لكل جملة..."
                      value={bulkArText}
                      onChange={(e) => { setBulkArText(e.target.value); setBulkArMsg('') }}
                    />
                    <div className="st-bulk-controls">
                      <label className="st-bulk-start">
                        <span>بدءاً من السطر #</span>
                        <input
                          className="st-input"
                          type="number"
                          min={1}
                          max={totalLines}
                          value={bulkArStart}
                          onChange={(e) => setBulkArStart(e.target.value)}
                        />
                      </label>
                      <button type="button" className="st-btn pink small" disabled={!arLines.length} onClick={() => applyBulkAr('start')}>
                        توزيع من السطر #{Math.max(1, Number(bulkArStart) || 1)}
                      </button>
                      <button type="button" className="st-btn small" disabled={!arLines.length || !emptyCount} onClick={() => applyBulkAr('empty')}>
                        ملء الفاضية فقط ({emptyCount})
                      </button>
                    </div>
                    {bulkArMsg && <Status ok>{bulkArMsg}</Status>}
                  </div>
                )
              })()}

              <div className="st-preview">
                {report.video.lines.map((l, i) => {
                  const dur = Math.round((l.end - l.start) * 10) / 10
                  const wordCount = l.en.split(/\s+/).filter(Boolean).length
                  const isLong = dur > 7 || wordCount > 15
                  const isEditing = editIdx === i
                  const badMatch = l.words.some((w) => w.hard && countOcc(l.ar, w.arMatch) !== 1)

                  return (
                    <div className={`st-line ${isEditing ? 'editing' : ''}`} key={i}>
                      <div className="st-time-col">
                        <span className="st-idx">#{i + 1}</span>
                        <span className="st-time">{fmt(l.start)}</span>
                        <span className={`st-dur ${isLong ? 'long' : ''}`} title={`${wordCount} words · ${dur}s`}>{dur}s</span>
                      </div>
                      <div className="st-line-body">
                        <div className="st-line-top">
                          <div className="st-en">
                            {l.speaker && <span className="st-spk">{l.speaker}:</span>}{' '}
                            {englishSegments(l, NO_KNOWN).map((s, k) => (s.type === 'hard' ? <span key={k} className={`hl hl-${s.entry.kind === 'slang' ? 'slang' : 'word'}`}>{s.text}</span> : <span key={k}>{s.text}</span>))}
                          </div>
                          <button
                            type="button"
                            className={`st-edit-btn ${isEditing ? 'on' : ''} ${badMatch ? 'warn' : ''}`}
                            onClick={() => setEditIdx(isEditing ? null : i)}
                          >
                            {isEditing ? 'Done' : badMatch ? 'Fix ✎' : 'Edit'}
                          </button>
                        </div>
                        <div className="st-ar" dir="rtl">
                          {arabicSegments(l, NO_KNOWN).map((s, k) => (s.kind ? <mark key={k} className={`hl-${s.kind === 'slang' ? 'slang' : 'word'}`}>{s.text}</mark> : <span key={k}>{s.text}</span>))}
                        </div>
                        {l.note && <div className="st-note" dir="rtl">{l.note}</div>}

                        {isEditing && (
                          <div className="st-editor">
                            <div className="st-time-edits">
                              <label>
                                Start (sec)
                                <input className="st-input" type="number" step="0.1" value={l.start} onChange={(e) => updateLine(i, (x) => ({ ...x, start: Number(e.target.value) || 0 }))} />
                              </label>
                              <label>
                                End (sec)
                                <input className="st-input" type="number" step="0.1" value={l.end} onChange={(e) => updateLine(i, (x) => ({ ...x, end: Number(e.target.value) || 0 }))} />
                              </label>
                              <label>
                                Speaker (optional)
                                <input className="st-input" placeholder="e.g. Guard" value={l.speaker || ''} onChange={(e) => updateLine(i, (x) => ({ ...x, speaker: e.target.value }))} />
                              </label>
                            </div>
                            <label>English<input className="st-input" value={l.en} onChange={(e) => updateLine(i, (x) => ({ ...x, en: e.target.value }))} /></label>
                            <label>العربي<input className="st-input" dir="rtl" value={l.ar} onChange={(e) => updateLine(i, (x) => ({ ...x, ar: e.target.value }))} /></label>
                            <label>ملاحظة نطق (اختياري)<input className="st-input" dir="rtl" value={l.note || ''} onChange={(e) => updateLine(i, (x) => ({ ...x, note: e.target.value }))} /></label>
                            <div className="st-word-edits">
                              <div className="st-inline-actions">
                                <small>Words ({l.words.length})</small>
                                <button type="button" className="st-edit-btn" onClick={() => addWordAt(i)}>+ Add word</button>
                              </div>
                              {l.words.map((w, wi) => {
                                const occ = w.hard ? countOcc(l.ar, w.arMatch) : 1
                                return (
                                  <div className="st-wrow" key={wi}>
                                    <input className="st-winput" placeholder="English word / phrase" value={w.en} onChange={(e) => updateWord(i, wi, { en: e.target.value })} />
                                    <input className="st-winput" dir="rtl" placeholder="المعنى" value={w.ar} onChange={(e) => updateWord(i, wi, { ar: e.target.value })} />
                                    <input className="st-winput" dir="rtl" placeholder="شرح / توضيح (اختياري)" value={w.note || ''} onChange={(e) => updateWord(i, wi, { note: e.target.value })} />
                                    <label className="st-wcheck">
                                      <input type="checkbox" checked={!!w.hard} onChange={(e) => updateWord(i, wi, { hard: e.target.checked, kind: w.kind || 'word', arMatch: e.target.checked ? (w.arMatch || w.ar) : '' })} />
                                      hard
                                    </label>
                                    {w.hard && (
                                      <>
                                        <select className="st-wselect" value={w.kind || 'word'} onChange={(e) => updateWord(i, wi, { kind: e.target.value })}>
                                          <option value="word">yellow</option>
                                          <option value="slang">pink</option>
                                        </select>
                                        <input className={`st-winput ${occ === 1 ? 'ok' : 'bad'}`} dir="rtl" placeholder="arMatch" value={w.arMatch || ''} onChange={(e) => updateWord(i, wi, { arMatch: e.target.value })} />
                                        <span className={`st-wflag ${occ === 1 ? 'ok' : 'bad'}`}>{occ === 1 ? '✓' : occ}</span>
                                      </>
                                    )}
                                    <button type="button" className="st-wdel" onClick={() => removeWordAt(i, wi)} aria-label="Remove word">×</button>
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        )}

                        {showWords && !isEditing && (
                          <div className="st-words">
                            {l.words.map((w, k) => (
                              <span key={k} className={w.hard ? `hl-${w.kind === 'slang' ? 'slang' : 'word'}` : ''} title={w.note || undefined}>
                                {w.en} = {w.ar}{w.note ? ` (${w.note})` : ''}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* batch */}
      <section className="st-step">
        <h2>Batch ({batch.length})</h2>
        {batch.length === 0 ? (
          <p className="st-muted" dir="rtl">الدفعة فارغة. أضف فيديوهات أو أغاني أو حلقات بعد فحصها، ثم حمّلها كلها في ملف ZIP واحد.</p>
        ) : (
          <>
            <div className="st-list">
              {batch.map((v) => (
                <div className="st-item" key={v.id}>
                  <img src={`/images/${v.kind === 'series' || v.kind === 'music' ? 'prop-clapper.png' : categoryOf(v.category).icon}`} alt="" />
                  <div>
                    <b>{v.title}</b>
                    <small>{pathFor(v)} · {v.lines.length} sentences</small>
                  </div>
                  <button className="st-btn small ghost" onClick={() => removeFromBatch(v.id)}>Remove</button>
                </div>
              ))}
            </div>
            <div className="st-actions">
              <button className="st-btn pink" onClick={downloadZip}>Download ZIP ({batch.length})</button>
            </div>
            <p className="st-muted" dir="rtl">فكّ الملف داخل مجلد المشروع (يضع كل ملف في مساره الصحيح تلقائياً).</p>
            <button className="st-btn small ghost" onClick={() => setBatch([])}>Empty the batch</button>
          </>
        )}
      </section>

        </>
      )}

      {/* database overview */}
      <section className="st-step">
        <h2>Database overview</h2>
        <div className="st-chips">
          <span>{all.length} items</span>
          <span>{totals.sentences} sentences</span>
          <span>{totals.hard} hard words</span>
          <span>{fmt(totals.sec)} total</span>
        </div>
        <div className="st-cats">
          {perCat.map(([c, n]) => (
            <span key={c}>{c} <b>{n}</b></span>
          ))}
        </div>
        {all.length > 4 && (
          <input className="st-input" type="search" placeholder="Filter items…" value={dbQuery} onChange={(e) => setDbQuery(e.target.value)} />
        )}
        <div className="st-table">
          <div className="st-tr head"><span>Title</span><span>Type / Cat</span><span>Sent.</span><span>Hard</span><span>Time</span><span>Level</span><span>Action</span></div>
          {filteredDb.map((v) => (
            <div className="st-tr" key={v.id}>
              <span>{v.title}</span>
              <span>{v.kind === 'series' ? v.series : v.kind === 'music' ? v.artist : categoryOf(v.category).label}</span>
              <span>{v.stats.sentences}</span>
              <span>{v.stats.hardWords}</span>
              <span>{fmt(v.stats.durationSec)}</span>
              <span>{v.stats.difficulty}</span>
              <span>
                <button type="button" className="st-edit-btn" onClick={() => loadExistingForEdit(v)}>Edit</button>
              </span>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
