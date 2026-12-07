import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabase.js'
import { pullAndMergeProgress, pushProgress, setAutoSyncUser } from '../lib/sync.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [syncStatus, setSyncStatus] = useState('idle') // idle | syncing | synced | error
  const [lastSyncedAt, setLastSyncedAt] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalTab, setModalTab] = useState('settings') // settings | account
  const activeSyncUidRef = useRef(null)
  const inFlightSyncRef = useRef(null)

  const handleStatus = useCallback((status, at) => {
    setSyncStatus(status)
    if (at) setLastSyncedAt(at)
  }, [])

  const runInitialSync = useCallback(
    async (u) => {
      if (!u) {
        activeSyncUidRef.current = null
        inFlightSyncRef.current = null
        setAutoSyncUser(null, null)
        setSyncStatus('idle')
        return
      }
      setAutoSyncUser(u.id, handleStatus)
      if (inFlightSyncRef.current?.uid === u.id) {
        return inFlightSyncRef.current.promise
      }
      activeSyncUidRef.current = u.id
      setSyncStatus('syncing')
      const promise = pullAndMergeProgress(u.id)
        .then((res) => {
          if (activeSyncUidRef.current !== u.id) return res
          if (res.ok) {
            setSyncStatus('synced')
            if (res.at) setLastSyncedAt(res.at)
          } else {
            setSyncStatus('error')
          }
          return res
        })
        .finally(() => {
          if (inFlightSyncRef.current?.promise === promise) {
            inFlightSyncRef.current = null
          }
        })
      inFlightSyncRef.current = { uid: u.id, promise }
      return promise
    },
    [handleStatus]
  )

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return undefined
    }

    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      const currentUser = data?.session?.user || null
      setUser(currentUser)
      setLoading(false)
      if (currentUser) runInitialSync(currentUser)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return
      if (event === 'INITIAL_SESSION') return
      const nextUser = session?.user || null
      setUser(nextUser)
      if (nextUser) {
        if (event === 'SIGNED_IN' && activeSyncUidRef.current !== nextUser.id) {
          runInitialSync(nextUser)
        } else {
          setAutoSyncUser(nextUser.id, handleStatus)
        }
      } else {
        activeSyncUidRef.current = null
        inFlightSyncRef.current = null
        setAutoSyncUser(null, null)
        setSyncStatus('idle')
      }
    })

    return () => {
      mounted = false
      sub?.subscription?.unsubscribe()
    }
  }, [runInitialSync, handleStatus])

  const signInWithEmail = async (email, password) => {
    if (!supabase) return { error: new Error('Supabase is not configured yet.') }
    return supabase.auth.signInWithPassword({ email: email.trim(), password })
  }

  const signUpWithEmail = async (email, password) => {
    if (!supabase) return { error: new Error('Supabase is not configured yet.') }
    return supabase.auth.signUp({ email: email.trim(), password })
  }

  const signInWithGoogle = async () => {
    if (!supabase) return { error: new Error('Supabase is not configured yet.') }
    return supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/app` },
    })
  }

  const signOut = async () => {
    if (!supabase) return
    if (user) {
      await pushProgress(user.id)
    }
    setAutoSyncUser(null, null)
    await supabase.auth.signOut()
    setUser(null)
    setSyncStatus('idle')
  }

  const syncNow = async () => {
    if (!user) return { ok: false }
    setSyncStatus('syncing')
    const res = await pullAndMergeProgress(user.id)
    setSyncStatus(res.ok ? 'synced' : 'error')
    if (res.at) setLastSyncedAt(res.at)
    return res
  }

  const openAccountModal = (tab = 'account') => {
    setModalTab(tab)
    setModalOpen(true)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        configured: isSupabaseConfigured,
        syncStatus,
        lastSyncedAt,
        modalOpen,
        modalTab,
        setModalTab,
        openAccountModal,
        openSettingsModal: () => openAccountModal('settings'),
        closeAccountModal: () => setModalOpen(false),
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        signOut,
        syncNow,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
