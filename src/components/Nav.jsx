import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

const APP_LINKS = [
  { to: '/app', label: 'Dashboard' },
  { to: '/speaking', label: 'Speaking' },
  { to: '/shadowing', label: 'Shadowing' },
  { to: '/music', label: 'Music' },
  { to: '/reading', label: 'Reading' },
  { to: '/expressions', label: 'Expressions' },
  { to: '/vocabulary', label: 'Vocabulary' },
  { to: '/my-words', label: 'My Words', showCount: true },
]

const HOME_LINKS = [
  { to: '/#start', label: 'What you get' },
  { to: '/#how', label: 'How it works' },
]

function readSavedWordsCount() {
  try {
    const raw = JSON.parse(localStorage.getItem('sayit-my-words'))
    return Array.isArray(raw) ? raw.filter((w) => w && String(w.en || '').trim()).length : 0
  } catch {
    return 0
  }
}

export default function Nav() {
  const { pathname } = useLocation()
  const home = pathname === '/'
  const [open, setOpen] = useState(false)
  const [wordsCount, setWordsCount] = useState(readSavedWordsCount)
  const { user, openAccountModal, openSettingsModal } = useAuth()

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    const refresh = () => setWordsCount(readSavedWordsCount())
    window.addEventListener('sayit:words', refresh)
    window.addEventListener('sayit:synced', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener('sayit:words', refresh)
      window.removeEventListener('sayit:synced', refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  const desktopLinks = home ? HOME_LINKS : APP_LINKS

  return (
    <>
      <nav className={`nav ${open ? 'open' : ''}`}>
        <Link className="logo" to="/">sayit.</Link>
        <ul>
          {desktopLinks.map((item) => (
            <li key={item.to}>
              <Link className={pathname === item.to ? 'active' : ''} to={item.to}>
                <span>{item.label}</span>
                {item.showCount && wordsCount > 0 && (
                  <b className="nav-count">{wordsCount}</b>
                )}
              </Link>
            </li>
          ))}
        </ul>
        <div className="nav-right">
          <button
            type="button"
            className="nav-toggle"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>

        {open && (
          <div className="nav-drawer">
            {APP_LINKS.map((item) => (
              <Link
                key={item.to}
                className={`nav-drawer-link ${pathname === item.to ? 'active' : ''}`}
                to={item.to}
                onClick={() => setOpen(false)}
              >
                <span>{item.label}</span>
                {item.showCount && wordsCount > 0 && (
                  <b className="nav-count">{wordsCount}</b>
                )}
              </Link>
            ))}
            <button
              type="button"
              className="nav-drawer-link nav-drawer-auth"
              onClick={() => {
                setOpen(false)
                openSettingsModal()
              }}
            >
              Settings &amp; Account
            </button>
          </div>
        )}
      </nav>

      {!home && (
        <div className="nav-float-wrap">
          {!user && (
            <button
              type="button"
              className="nav-auth-float"
              onClick={() => openAccountModal('account')}
              title="Sign in to sync your progress"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span>Sign In</span>
            </button>
          )}

          <button
            type="button"
            className="nav-gear-float"
            onClick={openSettingsModal}
            title="Settings"
            aria-label="Open Settings"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>
      )}
    </>
  )
}
