import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { getAccountProfile } from '../api.js'
import {
  clearOnboarding,
  localFromAccount,
  saveOnboarding,
} from '../lib/onboarding.js'
import {
  authSnapshot,
  firebaseEnabled,
  signOutFirebase,
  watchAuth,
} from '../lib/firebase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(firebaseEnabled)
  const [accountProfile, setAccountProfile] = useState(null)
  const [profileLoading, setProfileLoading] = useState(firebaseEnabled)

  // Firebase's onAuthStateChanged is the normal path, but a direct snapshot
  // also lets the sign-in dialog hand the user to the app immediately and
  // makes session restore explicit.
  const refreshUser = useCallback(async () => {
    const next = await authSnapshot()
    setUser(next)
    setLoading(false)
    return next
  }, [])

  const signOut = useCallback(async () => {
    await signOutFirebase()
    clearOnboarding()
  }, [])

  const refreshAccountProfile = useCallback(async () => {
    if (!firebaseEnabled) return null
    const data = await getAccountProfile()
    setAccountProfile(data || null)
    if (data === undefined) return data
    if (data?.profile) {
      saveOnboarding({
        ...localFromAccount(data.profile),
        completedAt: data.onboarding_completed_at,
        termsVersion: data.terms_version,
        privacyVersion: data.privacy_version,
      })
    } else {
      clearOnboarding()
    }
    return data
  }, [])

  useEffect(() => {
    refreshUser()
  }, [refreshUser])

  useEffect(() => {
    let active = true
    let unsubscribe = () => undefined
    watchAuth((next) => {
      if (!active) return
      setUser(next)
      setLoading(false)
    }).then((stop) => {
      if (active) unsubscribe = stop
      else stop()
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (loading) return undefined
    if (!user?.uid) {
      setAccountProfile(null)
      setProfileLoading(false)
      return undefined
    }
    let active = true
    setProfileLoading(true)
    refreshAccountProfile().finally(() => {
      if (active) setProfileLoading(false)
    })
    return () => {
      active = false
    }
  }, [loading, refreshAccountProfile, user?.uid])

  const value = useMemo(
    () => ({
      user,
      loading,
      firebaseEnabled,
      accountProfile,
      profileLoading,
      refreshUser,
      refreshAccountProfile,
      signOut,
    }),
    [
      user,
      loading,
      accountProfile,
      profileLoading,
      refreshUser,
      refreshAccountProfile,
      signOut,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
