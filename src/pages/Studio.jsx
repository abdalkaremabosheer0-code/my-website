import { useEffect, useMemo, useState } from 'react'
import { CURATED } from '../data/videos.js'
import { CATEGORIES, categoryOf } from '../data/categories.js'
import { parseYouTubeId } from '../lib/transcript.js'
import { parseSrt, parseJsonLoose, readCard, buildVideo, enrichVideo, stripCredits } from '../lib/lesson.js'
import { englishSegments, arabicSegments } from '../lib/highlight.js'
import { zipBlob } from '../lib/zip.js'
import './Studio.css'

const BATCH_KEY = 'sayit-studio-batch'
const DRAFT_KEY = 'sayit-studio-draft'
const CREDIT_KEY = 'sayit-studio-credit'

const LICENSES = [
  { id: 'embed', label: 'All rights reserved (played through YouTube, not hosted)', text: 'All rights reserved by the owner. Played with the official YouTube player; not hosted by this site.' },
  { id: 'cc-by', label: 'Creative Commons BY', text: 'Creative Commons Attribution (CC BY). Played with the official YouTube player.' },
  { id: 'pd', label: 'Public domain', text: 'Public domain. Played with the official YouTube player.' },
  { id: 'own', label: 'Own recording', text: 'Recorded by the site owner.' },
  { id: 'perm', label: 'Used with permission', text: "Used with the owner's permission. Played with the official YouTube player." },
]

const EMPTY = {
  url: '', title: '', titleAr: '', category: '', credit: '', licenseId: 'embed', licenseNote: '',
  srtText: '', lessonText: '', cardText: '',
}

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
  const [report, setReport] = useState(null)
  const [batch, setBatch] = useState(() => loadJson(BATCH_KEY, []))
  const [showWords, setShowWords] = useState(false)
  const [copied, setCopied] = useState('')

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  useEffect(() => saveJson(DRAFT_KEY, form), [form])
  useEffect(() => saveJson(BATCH_KEY, batch), [batch])

  // فحص سريع أثناء اللصق
  const ytId = useMemo(() => parseYouTubeId(form.url), [form.url])
  const blocks = useMemo(() => parseSrt(form.srtText), [form.srtText])
  const bannerFound = useMemo(() => blocks.length > 0 && stripCredits(blocks[0].text) !== blocks[0].text.replace(/\s+/g, ' ').trim(), [blocks])
  const lessonInfo = useMemo(() => {
    if (!form.lessonText.trim()) return null
    const errors = []
    const l = parseJsonLoose(form.lessonText, 'Lesson JSON', errors)
    if (!l) return { ok: false, text: errors[0] }
    if (!Array.isArray(l.lines)) return { ok: false, text: 'No "lines" list found' }
    const hard = l.lines.reduce((n, x) => n + (Array.isArray(x.words) ? x.words.filter((w) => w.hard === true).length : 0), 0)
    return { ok: true, text: `${l.lines.length} lines · ${hard} hard words (before cleaning)` }
  }, [form.lessonText])
  const cardInfo = useMemo(() => (form.cardText.trim() ? readCard(form.cardText) : null), [form.cardText])

  // نملأ العنوان والقسم من البطاقة أول مرة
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
  const known = useMemo(() => [...CURATED, ...batch], [batch])

  const onSrtFile = (e) => {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => set({ srtText: String(reader.result || '') })
    reader.readAsText(file)
  }

  const check = () => {
    saveJson(CREDIT_KEY, form.credit)
    const res = buildVideo({
      url: form.url, srtText: form.srtText, lessonText: form.lessonText, cardText: form.cardText,
      title: form.title, titleAr: form.titleAr, category: form.category, credit: form.credit,
      license: form.licenseNote.trim() || license.text,
      existing: [...CURATED, ...batch.filter((b) => b.ytId !== ytId)],
    })
    setReport(res)
  }

  const addToBatch = () => {
    if (!report || !report.video) return
    const v = report.video
    setBatch((list) => [...list.filter((x) => x.ytId !== v.ytId), v])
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

  const downloadZip = () => {
    if (!batch.length) return
    const files = batch.map((v) => ({ name: `src/data/videos/${v.id}.json`, data: JSON.stringify(v, null, 2) }))
    download(`sayit-videos-${stamp()}.zip`, zipBlob(files), 'application/zip')
  }

  const newVideo = () => {
    setForm((f) => ({ ...EMPTY, credit: f.credit, licenseId: f.licenseId }))
    setReport(null)
  }

  const removeFromBatch = (id) => setBatch((list) => list.filter((v) => v.id !== id))

  const inBatch = report && report.video && batch.some((b) => b.ytId === report.video.ytId)

  // نظرة على قاعدة البيانات
  const all = useMemo(() => [...CURATED, ...batch.filter((b) => !CURATED.some((c) => c.id === b.id)).map(enrichVideo)], [batch])
  const perCat = useMemo(() => {
    const m = {}
    all.forEach((v) => {
      m[v.category] = (m[v.category] || 0) + 1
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
          <p dir="rtl">ورشة تحويل الفيديو إلى درس: ألصق، افحص، حمّل الملف.</p>
        </div>
      </header>

      <details className="st-help">
        <summary>How it works (طريقة العمل)</summary>
        <ol dir="rtl">
          <li>اختر فيديو يوتيوب (من دقيقة إلى 3 دقائق، كلام أمريكي واضح) وانسخ رابطه.</li>
          <li>استخرج ملف SRT من موقعك، ثم شغّل <b>البرومبت 1</b> في Gemini (ثم المراجعة) و<b>البرومبت 3</b> للبطاقة. البرومبتات في الملف docs/VIDEO_PIPELINE.md.</li>
          <li>ألصق الأربعة هنا (الرابط، SRT، الدرس، البطاقة) واكتب اسم القناة.</li>
          <li>اضغط <b>Check and build</b>. الصفحة تفحص كل شيء، تنظّف الأخطاء الشائعة، وتحسب التوقيت من SRT.</li>
          <li>إن لم تكن هناك أخطاء حمراء: <b>Add to batch</b>. كرّر لفيديوهات أخرى.</li>
          <li>في النهاية <b>Download ZIP</b>، فكّه داخل مجلد المشروع، ثم git add, commit, push.</li>
        </ol>
      </details>

      {/* 1 */}
      <section className="st-step">
        <h2><span>1</span> Video link</h2>
        <input className="st-input" placeholder="https://youtu.be/…" value={form.url} onChange={(e) => set({ url: e.target.value })} />
        <div className="st-row">
          {ytId ? (
            <>
              <img className="st-thumb" src={`https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`} alt="" onError={(e) => { e.currentTarget.style.display = 'none' }} />
              <div>
                <Status ok>Video id: {ytId}</Status>
                <a className="st-link" href={`https://www.youtube.com/embed/${ytId}`} target="_blank" rel="noreferrer">Test that embedding is allowed ↗</a>
                {known.some((v) => v.ytId === ytId) && <Status ok={false}>Already in the library or the batch</Status>}
              </div>
            </>
          ) : (
            form.url && <Status ok={false}>Could not find a YouTube video id in this link</Status>
          )}
        </div>
      </section>

      {/* 2 */}
      <section className="st-step">
        <h2><span>2</span> SRT file (the timing)</h2>
        <input className="st-file" type="file" accept=".srt,.vtt,.txt" onChange={onSrtFile} />
        <textarea className="st-area" rows={5} placeholder="…or paste the SRT text here" value={form.srtText} onChange={(e) => set({ srtText: e.target.value })} />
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

      {/* 3 */}
      <section className="st-step">
        <h2><span>3</span> Lesson JSON (Gemini prompt 1, then the review)</h2>
        <textarea className="st-area" rows={6} placeholder='{"lines":[{"from":1,"to":2,"en":"…","ar":"…","words":[…]}]}' value={form.lessonText} onChange={(e) => set({ lessonText: e.target.value })} />
        {lessonInfo && <Status ok={lessonInfo.ok}>{lessonInfo.text}</Status>}
      </section>

      {/* 4 */}
      <section className="st-step">
        <h2><span>4</span> Card JSON (Gemini prompt 3)</h2>
        <textarea className="st-area" rows={5} placeholder='{"title_en":"…","title_ar":"…","category":"humor","summary_ar":"…"}' value={form.cardText} onChange={(e) => set({ cardText: e.target.value })} />
        {cardInfo && (cardInfo.ok ? <Status ok>Card read: “{cardInfo.data.title}”</Status> : <Status ok={false}>{cardInfo.errors[0]}</Status>)}
      </section>

      {/* 5 */}
      <section className="st-step">
        <h2><span>5</span> Details</h2>
        <div className="st-grid">
          <label>Title (English)<input className="st-input" value={form.title} onChange={(e) => set({ title: e.target.value })} /></label>
          <label>العنوان بالعربي<input className="st-input" dir="rtl" value={form.titleAr} onChange={(e) => set({ titleAr: e.target.value })} /></label>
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
        </div>
      </section>

      <div className="st-actions">
        <button className="st-btn big" onClick={check}>Check and build</button>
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
                <span>length: {report.stats.length}</span>
              </div>
              <div className="st-actions">
                <button className="st-btn pink" onClick={addToBatch}>{inBatch ? 'Update in batch' : 'Add to batch'}</button>
                <button className="st-btn" onClick={downloadOne}>Download this file</button>
                <button className="st-btn" onClick={copyJson}>{copied || 'Copy JSON'}</button>
                <button className="st-btn ghost" onClick={() => setShowWords((v) => !v)}>{showWords ? 'Hide word meanings' : 'Show word meanings'}</button>
              </div>

              <div className="st-preview">
                {report.video.lines.map((l, i) => (
                  <div className="st-line" key={i}>
                    <span className="st-time">{fmt(l.start)}</span>
                    <div>
                      <div className="st-en">
                        {englishSegments(l, NO_KNOWN).map((s, k) => (s.type === 'hard' ? <span key={k} className={`hl hl-${s.entry.kind === 'slang' ? 'slang' : 'word'}`}>{s.text}</span> : <span key={k}>{s.text}</span>))}
                      </div>
                      <div className="st-ar" dir="rtl">
                        {arabicSegments(l, NO_KNOWN).map((s, k) => (s.kind ? <mark key={k} className={`hl-${s.kind === 'slang' ? 'slang' : 'word'}`}>{s.text}</mark> : <span key={k}>{s.text}</span>))}
                      </div>
                      {l.note && <div className="st-note" dir="rtl">{l.note}</div>}
                      {showWords && (
                        <div className="st-words">
                          {l.words.map((w, k) => (
                            <span key={k} className={w.hard ? `hl-${w.kind === 'slang' ? 'slang' : 'word'}` : ''}>{w.en} = {w.ar}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* batch */}
      <section className="st-step">
        <h2>Batch ({batch.length})</h2>
        {batch.length === 0 ? (
          <p className="st-muted" dir="rtl">الدفعة فارغة. أضف فيديوهات بعد فحصها، ثم حمّلها كلها في ملف ZIP واحد.</p>
        ) : (
          <>
            <div className="st-list">
              {batch.map((v) => (
                <div className="st-item" key={v.id}>
                  <img src={`/images/${categoryOf(v.category).icon}`} alt="" />
                  <div>
                    <b>{v.title}</b>
                    <small>{v.id}.json · {v.lines.length} sentences</small>
                  </div>
                  <button className="st-btn small ghost" onClick={() => removeFromBatch(v.id)}>Remove</button>
                </div>
              ))}
            </div>
            <div className="st-actions">
              <button className="st-btn pink" onClick={downloadZip}>Download ZIP ({batch.length})</button>
            </div>
            <p className="st-muted" dir="rtl">فكّ الملف داخل مجلد المشروع (يدخل في src/data/videos)، ثم: git add -A; git commit -m "add videos"; git push. بعدها يمكنك تفريغ الدفعة.</p>
            <button className="st-btn small ghost" onClick={() => setBatch([])}>Empty the batch</button>
          </>
        )}
      </section>

      {/* database overview */}
      <section className="st-step">
        <h2>Database overview</h2>
        <div className="st-chips">
          <span>{all.length} videos</span>
          <span>{totals.sentences} sentences</span>
          <span>{totals.hard} hard words</span>
          <span>{fmt(totals.sec)} total</span>
        </div>
        <div className="st-cats">
          {perCat.map(([c, n]) => (
            <span key={c}><img src={`/images/${categoryOf(c).icon}`} alt="" />{categoryOf(c).label} <b>{n}</b></span>
          ))}
        </div>
        <div className="st-table">
          <div className="st-tr head"><span>Title</span><span>Category</span><span>Sent.</span><span>Hard</span><span>Time</span><span>Level</span></div>
          {all.map((v) => (
            <div className="st-tr" key={v.id}>
              <span>{v.title}{batch.some((b) => b.id === v.id) && !CURATED.some((c) => c.id === v.id) ? ' (pending)' : ''}</span>
              <span>{categoryOf(v.category).label}</span>
              <span>{v.stats.sentences}</span>
              <span>{v.stats.hardWords}</span>
              <span>{fmt(v.stats.durationSec)}</span>
              <span>{v.stats.difficulty}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
