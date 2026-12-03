import { createContext, useContext, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'
import { useAuthDialog } from './AuthDialogContext.jsx'

const ScanModalContext = createContext(null)

export function ScanModalProvider({ children }) {
  const navigate = useNavigate()
  const { user, firebaseEnabled } = useAuth()
  const { openSignIn } = useAuthDialog()

  const value = useMemo(
    () => ({
      openScanner: () => {
        if (firebaseEnabled && !user) {
          openSignIn(() => navigate('/scan'), {
            title: 'Sign in to scan',
            description:
              'Create an account or sign in to start your skin profile and scan.',
            signInLabel: 'Sign in and continue',
            signUpLabel: 'Create account and continue',
          })
          return
        }
        navigate('/scan')
      },
    }),
    [firebaseEnabled, navigate, openSignIn, user],
  )

  return (
    <ScanModalContext.Provider value={value}>
      {children}
    </ScanModalContext.Provider>
  )
}

export function useScanModal() {
  const context = useContext(ScanModalContext)
  if (!context) {
    throw new Error('useScanModal must be used inside ScanModalProvider')
  }
  return context
}
