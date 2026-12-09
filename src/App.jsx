import { Component, Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import Nav from './components/Nav.jsx'
import AccountModal from './components/AccountModal.jsx'
import Home from './pages/Home.jsx'

// كل صفحة تُحمَّل عند الحاجة فقط (Code Splitting) حتى تبقى الحزمة الأولى خفيفة
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const Vocabulary = lazy(() => import('./pages/Vocabulary.jsx'))
const WordDetail = lazy(() => import('./pages/WordDetail.jsx'))
const MyWords = lazy(() => import('./pages/MyWords.jsx'))
const Expressions = lazy(() => import('./pages/Expressions.jsx'))
const Speaking = lazy(() => import('./pages/Speaking.jsx'))
const VideoShadowing = lazy(() => import('./pages/VideoShadowing.jsx'))
const Music = lazy(() => import('./pages/Music.jsx'))
const Reading = lazy(() => import('./pages/Reading.jsx'))
const Series = lazy(() => import('./pages/Series.jsx'))
const Studio = lazy(() => import('./pages/Studio.jsx'))

function PageLoader() {
  return (
    <main
      className="page grid-bg"
      style={{ display: 'grid', placeItems: 'center', textAlign: 'center' }}
      aria-busy="true"
      aria-live="polite"
    >
      <div>
        <div className="label">loading</div>
        <p className="ar-sub" dir="rtl" style={{ marginTop: 10 }}>جاري تحميل الصفحة…</p>
      </div>
    </main>
  )
}

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      let id = hash.slice(1)
      try {
        id = decodeURIComponent(id)
      } catch {
        /* ignore malformed hash */
      }
      const el = id ? document.getElementById(id) : null
      if (el) {
        el.scrollIntoView()
        return
      }
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

function NotFound() {
  return (
    <main className="page grid-bg" style={{ display: 'grid', placeItems: 'center', textAlign: 'center' }}>
      <div style={{ maxWidth: 500 }}>
        <div className="label">404</div>
        <h1 className="title-xl" style={{ marginBottom: 14 }}>Page Not Found</h1>
        <p className="ar-sub" dir="rtl">الصفحة التي تبحث عنها غير موجودة أو تم نقلها.</p>
        <div className="actions">
          <Link className="btn btn-pink" to="/app">Go to Dashboard →</Link>
          <Link className="btn btn-line" to="/">Home</Link>
        </div>
      </div>
    </main>
  )
}

function isChunkLoadError(err) {
  const msg = String(err?.message || err || '')
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Unable to preload CSS/i.test(
    msg
  )
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, info) {
    console.error('[sayit. ErrorBoundary]', error, info)
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null })
    }
  }

  handleReload = () => {
    window.location.reload()
  }

  handleGoHome = () => {
    this.setState({ hasError: false, error: null })
    window.location.assign('/app')
  }

  render() {
    if (this.state.hasError) {
      const chunkErr = isChunkLoadError(this.state.error)
      return (
        <main className="page grid-bg" style={{ display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <div
            style={{
              maxWidth: 540,
              width: '100%',
              background: 'linear-gradient(180deg, #17171c 0%, #111115 100%)',
              border: '2px solid var(--yellow)',
              borderRadius: 26,
              padding: '38px 28px',
              boxShadow: '7px 7px 0 var(--pink)',
            }}
            role="alert"
          >
            <div className="label">{chunkErr ? 'update or connection' : 'oops'}</div>
            <h1 className="title-xl" style={{ fontSize: 'clamp(2.2rem, 7vw, 3.4rem)', marginBottom: 14 }}>
              {chunkErr ? 'Page Needs Reload' : 'Something Went Wrong'}
            </h1>
            <p className="ar-sub" dir="rtl" style={{ lineHeight: 1.8 }}>
              {chunkErr
                ? 'تعذّر تحميل ملفات هذه الصفحة — غالباً بسبب تحديث جديد للموقع أو انقطاع مؤقت في الاتصال. أعد تحميل الصفحة للمتابعة فوراً.'
                : 'حدث خطأ غير متوقّع أثناء تشغيل هذه الصفحة. اضغط إعادة التحميل أو ارجع للداشبورد.'}
            </p>
            <div className="actions" style={{ marginTop: 26 }}>
              <button type="button" className="btn btn-pink" onClick={this.handleReload}>
                ↻ إعادة التحميل (Reload)
              </button>
              <button type="button" className="btn btn-line" onClick={this.handleGoHome}>
                Dashboard →
              </button>
            </div>
          </div>
        </main>
      )
    }
    return this.props.children
  }
}

function AppShell() {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary resetKey={pathname}>
      <ScrollToTop />
      <Nav />
      <AccountModal />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/app" element={<Dashboard />} />
          <Route path="/speaking" element={<Speaking />} />
          <Route path="/shadowing" element={<VideoShadowing />} />
          <Route path="/music" element={<Music />} />
          <Route path="/reading" element={<Reading />} />
          {/* قسم خاص مخفي للمسلسلات المحلية */}
          <Route path="/series" element={<Series />} />
          {/* صفحة التعابير الاصطلاحية والأمثال والاقتباسات */}
          <Route path="/expressions" element={<Expressions />} />
          <Route path="/vocabulary" element={<Vocabulary />} />
          <Route path="/vocabulary/:slug" element={<WordDetail />} />
          <Route path="/my-words" element={<MyWords />} />
          {/* ورشة المحتوى: رابطها مخفي (لا يظهر في القائمة) */}
          <Route path="/studio" element={<Studio />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  )
}

export default function App() {
  return (
    <ErrorBoundary resetKey="root">
      <AuthProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  )
}
