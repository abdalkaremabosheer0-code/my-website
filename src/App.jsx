import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import Nav from './components/Nav.jsx'
import Home from './pages/Home.jsx'
import Vocabulary from './pages/Vocabulary.jsx'
import Shadowing from './pages/Shadowing.jsx'
import Speaking from './pages/Speaking.jsx'
import VideoShadowing from './pages/VideoShadowing.jsx'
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
    <BrowserRouter>
      <ScrollToTop />
      <Nav />
      <Routes>
        <Route path="/" element={<Home />} />
        {/* مؤقتاً: /app يفتح Speaking Studio إلى أن نبني الداشبورد */}
        <Route path="/app" element={<Speaking />} />
        <Route path="/speaking" element={<Speaking />} />
        <Route path="/shadowing" element={<VideoShadowing />} />
        {/* تمارين الجمل القصيرة (الصفحة القديمة) */}
        <Route path="/drills" element={<Shadowing />} />
        <Route path="/vocabulary" element={<Vocabulary />} />
        {/* ورشة المحتوى: رابطها مخفي (لا يظهر في القائمة) */}
        <Route path="/studio" element={<Studio />} />
      </Routes>
    </BrowserRouter>
  )
}
