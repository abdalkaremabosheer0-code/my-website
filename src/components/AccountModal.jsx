import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { speakWord } from '../data/vocabulary.js'
import { clearBlobs } from '../lib/recordings.js'
import { SYNC_KEYS, dispatchSyncedEvent } from '../lib/sync.js'
import './AccountModal.css'

const GOAL_OPTIONS = [5, 10, 15]
const SPEED_OPTIONS = [
  { label: '0.8x', value: 0.8 },
  { label: '0.9x', value: 0.9 },
  { label: '1.0x', value: 1.0 },
]

function readSavedGoal() {
  try {
    const parsed = JSON.parse(localStorage.getItem('sayit-daily-goal'))
    if (Array.isArray(parsed)) return 5
    const v = Number(parsed)
    return GOAL_OPTIONS.includes(v) ? v : 5
  } catch {
    return 5
  }
}

function readSavedRate() {
  try {
    const raw = localStorage.getItem('sayit-voice-rate')
    if (!raw || raw.trim().startsWith('[')) return 0.9
    const v = Number(raw)
    return [0.8, 0.9, 1.0].includes(v) ? v : 0.9
  } catch {
    return 0.9
  }
}

export default function AccountModal() {
  const {
    user,
    configured,
    syncStatus,
    lastSyncedAt,
    modalOpen,
    modalTab,
    setModalTab,
    closeAccountModal,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOut,
    syncNow,
  } = useAuth()

  const [authMode, setAuthMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  const [dailyGoal, setDailyGoal] = useState(readSavedGoal)
  const [voiceRate, setVoiceRate] = useState(readSavedRate)
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    if (!modalOpen) return undefined
    setDailyGoal(readSavedGoal())
    setVoiceRate(readSavedRate())
    setConfirmReset(false)
    const onKey = (e) => {
      if (e.key === 'Escape') closeAccountModal()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modalOpen, closeAccountModal])

  if (!modalOpen) return null

  const updateGoal = (mins) => {
    setDailyGoal(mins)
    try {
      localStorage.setItem('sayit-daily-goal', JSON.stringify(mins))
    } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent('sayit:settings'))
  }

  const updateSpeed = (rate) => {
    setVoiceRate(rate)
    try {
      localStorage.setItem('sayit-voice-rate', String(rate))
    } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent('sayit:settings'))
    speakWord('Consistent practice makes it natural.', rate)
  }

  const handleResetLocal = () => {
    if (!confirmReset) {
      setConfirmReset(true)
      return
    }
    try {
      for (const k of SYNC_KEYS) {
        if (k !== 'sayit-daily-goal' && k !== 'sayit-voice-rate') {
          localStorage.removeItem(k)
        }
      }
    } catch { /* ignore */ }
    clearBlobs().catch(() => {})
    setConfirmReset(false)
    setMessage({ type: 'ok', text: 'تم مسح التقدّم المحلي على هذا الجهاز.' })
    dispatchSyncedEvent()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setMessage(null)
    if (!email.trim() || password.length < 6) {
      setMessage({ type: 'err', text: 'اكتب بريدك الإلكتروني وكلمة مرور من 6 أحرف على الأقل.' })
      return
    }
    setBusy(true)
    try {
      const fn = authMode === 'signin' ? signInWithEmail : signUpWithEmail
      const { data, error } = await fn(email, password)
      if (error) {
        setMessage({ type: 'err', text: error.message })
      } else if (authMode === 'signup' && !data?.session) {
        setMessage({
          type: 'ok',
          text: 'تم إنشاء الحساب! افحص بريدك الإلكتروني لتأكيد الحساب ثم سجّل الدخول.',
        })
      } else {
        setMessage({ type: 'ok', text: 'تم تسجيل الدخول ومزامنة تقدّمك بنجاح.' })
        setPassword('')
      }
    } finally {
      setBusy(false)
    }
  }

  const handleGoogle = async () => {
    setMessage(null)
    setBusy(true)
    try {
      const { error } = await signInWithGoogle()
      if (error) setMessage({ type: 'err', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  const syncLabel =
    syncStatus === 'syncing'
      ? 'جاري المزامنة...'
      : syncStatus === 'synced'
        ? 'متزامن مع السحابة ✓'
        : syncStatus === 'error'
          ? 'تعذّرت المزامنة'
          : 'جاهز للمزامنة'

  return (
    <div className="ac-backdrop" onClick={closeAccountModal} role="dialog" aria-modal="true" aria-label="Settings and Account">
      <div className="ac-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ac-top">
          <div>
            <span className="ac-badge">{modalTab === 'settings' ? 'PREFERENCES' : 'CLOUD SYNC'}</span>
            <h2 className="ac-title">{modalTab === 'settings' ? 'Settings' : user ? 'Your Account' : 'Sign In'}</h2>
          </div>
          <button type="button" className="ac-close" onClick={closeAccountModal} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="ac-tabs">
          <button
            type="button"
            className={`ac-tab ${modalTab === 'settings' ? 'active' : ''}`}
            onClick={() => { setModalTab('settings'); setMessage(null) }}
          >
            Settings
          </button>
          <button
            type="button"
            className={`ac-tab ${modalTab === 'account' ? 'active' : ''}`}
            onClick={() => { setModalTab('account'); setMessage(null) }}
          >
            {user ? 'Account ✓' : 'Account / Sign In'}
          </button>
        </div>

        {modalTab === 'settings' ? (
          <div className="ac-settings">
            <div className="ac-setting-row">
              <div className="ac-setting-head">
                <strong>Daily Goal</strong>
                <span dir="rtl">الهدف اليومي في الداشبورد</span>
              </div>
              <div className="ac-pills">
                {GOAL_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`ac-pill ${dailyGoal === m ? 'active' : ''}`}
                    onClick={() => updateGoal(m)}
                  >
                    {m} min
                  </button>
                ))}
              </div>
            </div>

            <div className="ac-setting-row">
              <div className="ac-setting-head">
                <strong>Speech Speed</strong>
                <span dir="rtl">سرعة نطق الكلمات والأمثلة</span>
              </div>
              <div className="ac-pills">
                {SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`ac-pill ${voiceRate === opt.value ? 'active' : ''}`}
                    onClick={() => updateSpeed(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="ac-setting-row">
              <div className="ac-setting-head">
                <strong>Account</strong>
                <span dir="rtl">{user ? user.email : 'غير مسجّل دخول'}</span>
              </div>
              {user ? (
                <div className="ac-actions">
                  <button type="button" className="ac-btn ac-btn-ghost" onClick={syncNow} disabled={syncStatus === 'syncing'}>
                    {syncStatus === 'syncing' ? 'Syncing...' : 'Sync Now'}
                  </button>
                  <button type="button" className="ac-btn ac-btn-danger" onClick={signOut}>
                    Sign Out
                  </button>
                </div>
              ) : (
                <button type="button" className="ac-btn ac-btn-primary ac-full" onClick={() => setModalTab('account')}>
                  Sign In / Create Account →
                </button>
              )}
            </div>

            <div className="ac-setting-row ac-danger-zone">
              <div className="ac-setting-head">
                <strong>Reset Local Progress</strong>
                <span dir="rtl">يمسح التقدّم المخزّن على هذا المتصفح فقط</span>
              </div>
              <button
                type="button"
                className={`ac-btn ac-full ${confirmReset ? 'ac-btn-danger' : 'ac-btn-ghost'}`}
                onClick={handleResetLocal}
              >
                {confirmReset ? 'Click again to confirm reset' : 'Reset Local Data'}
              </button>
            </div>
          </div>
        ) : !configured ? (
          <div className="ac-setup" dir="rtl">
            <p className="ac-setup-title">المزامنة السحابية جاهزة — باقي خطوة الربط فقط:</p>
            <ol className="ac-setup-list">
              <li>أنشئ مشروعاً مجانياً على <strong>supabase.com</strong>.</li>
              <li>نفّذ ملف <code>supabase-setup.sql</code> في <strong>SQL Editor</strong>.</li>
              <li>انسخ <code>Project URL</code> و<code>anon key</code> داخل ملف <code>.env</code> وأعد تشغيل السيرفر.</li>
            </ol>
          </div>
        ) : user ? (
          <div className="ac-signed">
            <div className="ac-user-box">
              <div className="ac-avatar">{(user.email || 'U')[0].toUpperCase()}</div>
              <div className="ac-user-info">
                <strong>{user.email}</strong>
                <span className={`ac-sync-pill ${syncStatus}`} dir="rtl">{syncLabel}</span>
                {lastSyncedAt && (
                  <small className="ac-time">
                    Last sync: {new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </small>
                )}
              </div>
            </div>

            <div className="ac-actions">
              <button type="button" className="ac-btn ac-btn-primary" onClick={syncNow} disabled={syncStatus === 'syncing'}>
                {syncStatus === 'syncing' ? 'Syncing...' : 'Sync Now'}
              </button>
              <button type="button" className="ac-btn ac-btn-danger" onClick={signOut}>
                Sign Out
              </button>
            </div>
          </div>
        ) : (
          <div className="ac-auth">
            <p className="ac-desc" dir="rtl">
              سجّل ببريدك الإلكتروني لتحفظ كل تقدّمك (الكلمات، الـ Streak، المفضلة، الفيديوهات) وتفتحه من أي جهاز.
            </p>

            <div className="ac-tabs">
              <button
                type="button"
                className={`ac-tab ${authMode === 'signin' ? 'active' : ''}`}
                onClick={() => { setAuthMode('signin'); setMessage(null) }}
              >
                Sign In
              </button>
              <button
                type="button"
                className={`ac-tab ${authMode === 'signup' ? 'active' : ''}`}
                onClick={() => { setAuthMode('signup'); setMessage(null) }}
              >
                Create Account
              </button>
            </div>

            <form className="ac-form" onSubmit={handleSubmit}>
              <label className="ac-field">
                <span>Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </label>

              <label className="ac-field">
                <span>Password</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6+ characters"
                  autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                  minLength={6}
                  required
                />
              </label>

              <button type="submit" className="ac-btn ac-btn-primary ac-full" disabled={busy}>
                {busy ? 'Please wait...' : authMode === 'signin' ? 'Sign In & Sync' : 'Create Account'}
              </button>
            </form>

            <div className="ac-divider"><span>or</span></div>

            <button type="button" className="ac-btn ac-btn-google ac-full" onClick={handleGoogle} disabled={busy}>
              Continue with Google
            </button>
          </div>
        )}

        {message && (
          <div className={`ac-msg ${message.type}`} dir="rtl">
            {message.text}
          </div>
        )}
      </div>
    </div>
  )
}
