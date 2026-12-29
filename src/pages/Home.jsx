import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'

const words = ['Shadowing', 'Music', 'Vocabulary', 'Speaking', 'Expressions']
const loop = [...words, ...words, ...words]

const slogans = ['No boring', 'No stress', 'Just English', 'Say it right']
const sloganLoop = [...slogans, ...slogans, ...slogans, ...slogans]

const cards = [
  {
    num: '01',
    title: 'Speaking',
    to: '/speaking',
    text: 'Talk through real topics or describe photos out loud. Record yourself and hear your progress.',
    r: '-2deg',
    pose: 'pose-writing',
  },
  {
    num: '02',
    title: 'Shadowing & Music',
    to: '/shadowing',
    text: 'Shadow real clips and songs line by line with bilingual highlights, speed control, and saved words.',
    r: '1.5deg',
    pose: 'pose-listening',
  },
  {
    num: '03',
    title: 'Expressions',
    to: '/expressions',
    text: 'Real American idioms, proverbs, and quotes — with true meanings, literal translations, and examples.',
    r: '-1deg',
    pose: 'pose-reading',
  },
  {
    num: '04',
    title: 'Vocabulary',
    to: '/vocabulary',
    text: 'Deep word pages with families, collocations, and examples. Study 5–10 words, flip cards, and pass the quiz.',
    r: '2deg',
    pose: 'pose-cards',
  },
]

const steps = [
  {
    num: '01',
    title: 'Shadow & Listen',
    text: 'Follow real clips, songs, and native expressions with synced highlights and natural rhythm.',
    art: 'step-learn',
    r: '-3deg',
  },
  {
    num: '02',
    title: 'Speak Out Loud',
    text: 'Talk through real topics, describe photos, and study 5–10 focused words at a time.',
    art: 'step-use',
    r: '2deg',
  },
  {
    num: '03',
    title: 'Master It',
    text: 'Review with flashcards, pass quick quizzes, and turn what you learned into natural speech.',
    art: 'step-own',
    r: '-2deg',
  },
]

// قطع الهيرو: l/t/w بنسبة من المسرح، fx/fy نقطة بداية الطيران
const heroPieces = [
  { n: 'hero-guy', l: '26%', t: '26%', w: '40%', r: '0deg', fx: '0', fy: '70vh', d: 0.2, depth: 20, z: 3, spin: '0deg' },
  { n: 'bubble-ohyeah', l: '6%', t: '3%', w: '16%', r: '-8deg', fx: '-60vw', fy: '-20vh', d: 0.3, depth: 22 },
  { n: 'bubble-sayit-yellow', l: '42%', t: '1%', w: '12.5%', r: '6deg', fx: '0', fy: '-60vh', d: 0.4, depth: -26 },
  { n: 'megaphone-a', l: '88%', t: '14%', w: '10.5%', r: '12deg', fx: '60vw', fy: '-10vh', d: 0.5, depth: 30 },
  { n: 'label-sayit', l: '1%', t: '60%', w: '15%', r: '-10deg', fx: '-60vw', fy: '20vh', d: 0.6, depth: -20 },
  { n: 'megaphone-b', l: '5%', t: '76%', w: '13%', r: '10deg', fx: '-60vw', fy: '40vh', d: 0.7, depth: 28 },
  { n: 'label-gowild', l: '18%', t: '80%', w: '14%', r: '5deg', fx: '0', fy: '60vh', d: 0.8, depth: -18 },
  { n: 'chat-heart', l: '62%', t: '80%', w: '8%', r: '-8deg', fx: '30vw', fy: '60vh', d: 0.9, depth: 24 },
  { n: 'badge-fun', l: '80%', t: '74%', w: '15%', r: '-7deg', fx: '60vw', fy: '40vh', d: 1.0, depth: -22 },
  { n: 'star-pink-2', l: '90%', t: '3%', w: '3.5%', r: '10deg', fx: '40vw', fy: '-40vh', d: 1.1, depth: -40 },
  { n: 'spark-yellow-1', l: '30%', t: '3%', w: '3%', r: '0deg', fx: '-20vw', fy: '-40vh', d: 1.15, depth: 36 },
  { n: 'zigzag-1', l: '1%', t: '38%', w: '4%', r: '-8deg', fx: '-40vw', fy: '0', d: 1.2, depth: 30 },
  { n: 'zigzag-3', l: '72%', t: '68%', w: '7%', r: '6deg', fx: '40vw', fy: '30vh', d: 1.25, depth: -30 },
  { n: 'spark-pink-1', l: '33%', t: '80%', w: '3.5%', r: '0deg', fx: '-10vw', fy: '50vh', d: 1.3, depth: 32 },
  { n: 'star-yellow-1', l: '94%', t: '66%', w: '3.5%', r: '14deg', fx: '40vw', fy: '10vh', d: 1.35, depth: -34 },
  { n: 'star-pink-1', l: '13%', t: '44%', w: '3%', r: '-10deg', fx: '-40vw', fy: '10vh', d: 1.4, depth: 38 },
  { n: 'spark-yellow-2', l: '47%', t: '90%', w: '3%', r: '0deg', fx: '10vw', fy: '50vh', d: 1.45, depth: -28 },
]

function Letters({ text }) {
  return text.split('').map((ch, i) => (
    <span className="ch" key={i} style={{ '--i': i }}>
      {ch}
    </span>
  ))
}

function Piece({ n, l, t, w, r = '0deg', fx = '0', fy = '0', d = 0, depth = 0, z = 4, spin, lazy = false }) {
  const style = { '--r': r, '--fx': fx, '--fy': fy, '--delay': `${d}s` }
  if (spin) style['--spin'] = spin
  return (
    <div className="px" style={{ left: l, top: t, width: w, '--d': depth, zIndex: z }}>
      <img className="fly" src={`/images/${n}.png`} alt="" draggable="false" decoding="async" loading={lazy ? 'lazy' : undefined} style={style} />
    </div>
  )
}

function Word({ text, l, t, size, r, cls, depth, z = 2 }) {
  return (
    <div className="px" style={{ left: l, top: t, '--d': depth, zIndex: z }}>
      <span className={`word ${cls}`} style={{ '--r': r, fontSize: size }} aria-hidden="true">
        <Letters text={text} />
      </span>
    </div>
  )
}

function TiltCard({ children, r }) {
  const ref = useRef(null)

  const move = (e) => {
    const el = ref.current
    if (!el) return
    const b = el.getBoundingClientRect()
    const px = (e.clientX - b.left) / b.width
    const py = (e.clientY - b.top) / b.height
    el.style.setProperty('--ry', `${(px - 0.5) * 14}deg`)
    el.style.setProperty('--rx', `${(0.5 - py) * 14}deg`)
    el.style.setProperty('--gx', `${px * 100}%`)
    el.style.setProperty('--gy', `${py * 100}%`)
  }

  const leave = () => {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
  }

  return (
    <div ref={ref} className="note-card" style={{ '--r': r }} onMouseMove={move} onMouseLeave={leave}>
      {children}
    </div>
  )
}

export default function Home() {
  const heroRef = useRef(null)
  const barRef = useRef(null)

  useEffect(() => {
    // ظهور العناصر + طيران القطع عند الوصول إليها
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return
          const t = e.target
          if (t.classList.contains('reveal')) t.classList.add('in')
          Array.from(t.children).forEach((c) => {
            if (c.classList.contains('fly')) {
              c.classList.add('in')
              c.addEventListener('transitionend', (ev) => {
                if (ev.propertyName === 'transform') c.classList.add('done')
              })
            }
          })
          io.unobserve(t)
        }),
      { threshold: 0.05 }
    )
    const targets = new Set()
    document.querySelectorAll('.reveal').forEach((el) => targets.add(el))
    document.querySelectorAll('.fly').forEach((el) => el.parentElement && targets.add(el.parentElement))
    targets.forEach((el) => io.observe(el))

    // ضوء + parallax في قسم البداية
    const hero = heroRef.current
    let raf = 0
    const onHeroMove = (e) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const r = hero.getBoundingClientRect()
        const x = e.clientX - r.left
        const y = e.clientY - r.top
        hero.style.setProperty('--sx', `${x}px`)
        hero.style.setProperty('--sy', `${y}px`)
        hero.style.setProperty('--mx', ((x / r.width) - 0.5) * 2)
        hero.style.setProperty('--my', ((y / r.height) - 0.5) * 2)
      })
    }
    hero.addEventListener('mousemove', onHeroMove)

    // شريط تقدم التمرير
    const onScroll = () => {
      const h = document.documentElement
      const max = h.scrollHeight - h.clientHeight
      const p = max > 0 ? h.scrollTop / max : 0
      if (barRef.current) barRef.current.style.transform = `scaleX(${p})`
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()

    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
      hero.removeEventListener('mousemove', onHeroMove)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <div className="scroll-bar" ref={barRef} />

      <section className="hero grid-bg" id="top" ref={heroRef}>
        <div className="spot" />
        <h1 className="sr-only">Talk out loud! Learn English</h1>

        <div className="stage" style={{ marginTop: 14 }}>
          <Word text="TALK" l="0%" t="14%" size="16cqw" r="-6deg" cls="yellow" depth={14} z={2} />
          <Word text="OUT" l="56%" t="3%" size="15.5cqw" r="4deg" cls="pinkw" depth={-12} z={2} />
          <Word text="LOUD!" l="62%" t="36%" size="13cqw" r="-4deg" cls="pinkw" depth={10} z={5} />

          {heroPieces.map((p) => (
            <Piece key={p.n} {...p} />
          ))}
        </div>

        <div className="actions fade-up">
          <Link className="btn btn-pink btn-big" to="/app">Start Talking! →</Link>
        </div>
      </section>

      <div className="marquee">
        <div className="track">
          {[0, 1].map((g) =>
            loop.map((w, i) => (
              <span key={`${g}-${i}`}>{w} ✦</span>
            ))
          )}
        </div>
      </div>

      <section className="paper" id="start">
        <div className="inner">
          <div className="title-wrap">
            <h2 className="title reveal">
              Pick your <em>move.</em>
            </h2>
            <Piece n="underline-yellow" l="55%" t="88%" w="17%" r="-2deg" fx="-30vw" fy="0" d={0.3} />
            <Piece n="arrow-loop" l="80%" t="4%" w="8%" r="10deg" fx="40vw" fy="-20vh" d={0.5} />
            <Piece n="burst-pink" l="10%" t="-8%" w="9%" r="-12deg" fx="-40vw" fy="-10vh" d={0.4} />
          </div>

          <div className="cards">
            {cards.map((c, i) => (
              <div className="reveal" key={c.num} style={{ '--delay': `${i * 0.12}s` }}>
                <Link to={c.to} style={{ textDecoration: 'none', color: 'inherit', display: 'block', height: '100%' }}>
                  <TiltCard r={c.r}>
                    <img
                      className="pose fly"
                      src={`/images/${c.pose}.png`}
                      alt=""
                      draggable="false"
                      loading="lazy"
                      decoding="async"
                      style={{ '--r': '5deg', '--fx': '30px', '--fy': '-40px', '--spin': '0deg', '--delay': `${0.2 + i * 0.12}s` }}
                    />
                    <div className="num">{c.num}</div>
                    <h3>{c.title}</h3>
                    <p>{c.text}</p>
                  </TiltCard>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="dark grid-bg" id="how">
        <h2 className="title reveal">
          Simple. <em>Fast.</em> Yours.
        </h2>
        <div className="steps">
          {steps.map((s, i) => (
            <div className="step reveal" key={s.num} style={{ '--delay': `${i * 0.12}s` }}>
              <div className="step-art">
                <img
                  className="fly"
                  src={`/images/${s.art}.png`}
                  alt=""
                  draggable="false"
                  loading="lazy"
                  decoding="async"
                  style={{ '--r': s.r, '--fx': '0', '--fy': '40px', '--spin': '0deg', '--delay': `${0.15 + i * 0.15}s` }}
                />
              </div>
              <div className="step-num">{s.num}</div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </div>

        <div className="marquee pink rev">
          <div className="track">
            {[0, 1].map((g) =>
              sloganLoop.map((w, i) => (
                <span key={`${g}-${i}`}>{w} ✦</span>
              ))
            )}
          </div>
        </div>

        <div className="cta-block reveal">
          <Piece n="pose-wave" l="3%" t="10%" w="19%" r="-4deg" fx="-60vw" fy="10vh" d={0.1} spin="0deg" lazy />
          <Piece n="pose-thumbs" l="78%" t="8%" w="19%" r="4deg" fx="60vw" fy="10vh" d={0.25} spin="0deg" lazy />
          <h2 className="brush" aria-label="Ready?">
            <Letters text="READY?" />
          </h2>
          <div className="actions">
            <button type="button" className="btn btn-pink btn-big" onClick={scrollToTop} aria-label="Back to top">
              Back to Top ↑
            </button>
          </div>
        </div>

        <footer className="footer">
          <span className="logo">sayit.</span>
          <span>© 2026 · Learn English your way</span>
        </footer>
      </section>
    </>
  )
}