import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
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

  // Firebase's onAuthStateChanged is the normal path, but a direct snapshot
  // also lets the sign-in dialog hand the user to the app immediately and
  // makes session restore explicit.
  const refreshUser = useCallback(async () => {
    const next = await authSnapshot()
    setUser(next)
    setLoading(false)
    return next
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

  const value = useMemo(
    () => ({
      user,
      loading,
      firebaseEnabled,
      refreshUser,
      signOut: signOutFirebase,
    }),
    [user, loading, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
