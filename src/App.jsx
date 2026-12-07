import { Component, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import Nav from './components/Nav.jsx'
import AccountModal from './components/AccountModal.jsx'
import Home from './pages/Home.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Vocabulary from './pages/Vocabulary.jsx'
import WordDetail from './pages/WordDetail.jsx'
import MyWords from './pages/MyWords.jsx'
import Expressions from './pages/Expressions.jsx'
import Speaking from './pages/Speaking.jsx'
import VideoShadowing from './pages/VideoShadowing.jsx'
import Music from './pages/Music.jsx'
import Reading from './pages/Reading.jsx'
import Series from './pages/Series.jsx'
import Studio from './pages/Studio.jsx'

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

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="page grid-bg" style={{ display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <div style={{ maxWidth: 500 }}>
            <div className="label">oops</div>
            <h1 className="title-xl" style={{ marginBottom: 14 }}>Something went wrong</h1>
            <p className="ar-sub" dir="rtl">حدث خطأ غير متوقّع أثناء عرض هذه الصفحة. أعد التحميل أو ارجع للداشبورد.</p>
            <div className="actions">
              <button
                type="button"
                className="btn btn-pink"
                onClick={() => {
                  this.setState({ hasError: false })
                  window.location.assign('/app')
                }}
              >
                Reload Dashboard →
              </button>
            </div>
          </div>
        </main>
      )
    }
    return this.props.children
  }
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Nav />
        <AccountModal />
        <ErrorBoundary>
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
        </ErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  )
}
