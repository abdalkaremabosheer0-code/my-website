import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import Nav from './components/Nav.jsx'
import AccountModal from './components/AccountModal.jsx'
import Home from './pages/Home.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Vocabulary from './pages/Vocabulary.jsx'
import WordDetail from './pages/WordDetail.jsx'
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
      const el = document.querySelector(hash)
      if (el) el.scrollIntoView()
    } else {
      window.scrollTo(0, 0)
    }
  }, [pathname, hash])
  return null
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Nav />
        <AccountModal />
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
          {/* ورشة المحتوى: رابطها مخفي (لا يظهر في القائمة) */}
          <Route path="/studio" element={<Studio />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
