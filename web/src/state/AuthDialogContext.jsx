import { createContext, useCallback, useContext, useRef, useState } from 'react'
import SignInDialog from '../components/SignInDialog.jsx'
import { useAuth } from './AuthContext.jsx'

const AuthDialogContext = createContext(null)

export function AuthDialogProvider({ children }) {
  const { refreshUser } = useAuth()
  const [open, setOpen] = useState(false)
  const [copy, setCopy] = useState(null)
  const onSuccessRef = useRef(null)

  const openSignIn = useCallback((onSuccess, options) => {
    onSuccessRef.current = onSuccess || null
    setCopy(options || null)
    setOpen(true)
  }, [])

  const handleSignedIn = useCallback(async () => {
    await refreshUser()
    setOpen(false)
    const callback = onSuccessRef.current
    onSuccessRef.current = null
    callback?.()
  }, [refreshUser])

  return (
    <AuthDialogContext.Provider value={{ openSignIn }}>
      {children}
      <SignInDialog
        open={open}
        onOpenChange={setOpen}
        onSignedIn={handleSignedIn}
        title={copy?.title}
        description={copy?.description}
        signInLabel={copy?.signInLabel}
        signUpLabel={copy?.signUpLabel}
      />
    </AuthDialogContext.Provider>
  )
}

export function useAuthDialog() {
  const context = useContext(AuthDialogContext)
  if (!context) {
    throw new Error('useAuthDialog must be used inside AuthDialogProvider')
  }
  return context
}
