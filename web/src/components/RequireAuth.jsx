import { useEffect, useRef } from 'react'
import { Outlet } from 'react-router-dom'
import { useAuth } from '../state/AuthContext.jsx'
import { useAuthDialog } from '../state/AuthDialogContext.jsx'

export default function RequireAuth() {
  const { user, loading, firebaseEnabled } = useAuth()
  const { openSignIn } = useAuthDialog()
  const prompted = useRef(false)

  useEffect(() => {
    if (loading || !firebaseEnabled || user || prompted.current) return
    prompted.current = true
    openSignIn(undefined, {
      title: 'Sign in to scan',
      description:
        'Create an account or sign in to start your skin profile and scan.',
      signInLabel: 'Sign in and continue',
      signUpLabel: 'Create account and continue',
    })
  }, [firebaseEnabled, loading, openSignIn, user])

  if (loading) {
    return (
      <div className="container">
        <div className="page-header">
          <h1>Checking your account…</h1>
        </div>
      </div>
    )
  }

  if (firebaseEnabled && !user) {
    return (
      <div className="container preview-wrap">
        <div className="page-header">
          <h1>Sign in to scan</h1>
          <p>
            Your skin profile, scan and recipe are saved to your account. Use
            Google or your email to continue.
          </p>
        </div>
        <button
          type="button"
          className="button button--primary"
          onClick={() =>
            openSignIn(undefined, {
              title: 'Sign in to scan',
              description:
                'Create an account or sign in to start your skin profile and scan.',
              signInLabel: 'Sign in and continue',
              signUpLabel: 'Create account and continue',
            })
          }
        >
          Sign in or create account
        </button>
      </div>
    )
  }

  return <Outlet />
}
