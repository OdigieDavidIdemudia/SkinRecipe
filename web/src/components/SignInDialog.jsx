import { useEffect, useState } from 'react'
import Dialog from './Dialog.jsx'
import {
  firebaseEnabled,
  friendlyAuthError,
  googleEnabled,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase.js'

export default function SignInDialog({ open, onOpenChange, onSignedIn }) {
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) {
      setError('')
      setBusy(false)
      setGoogleBusy(false)
    }
  }, [open])

  async function google() {
    setGoogleBusy(true)
    setError('')
    try {
      const user = await signInWithGoogle()
      if (user) onSignedIn?.()
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setGoogleBusy(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'signup') {
        await signUpWithEmail(email, password, name)
      } else {
        await signInWithEmail(email, password)
      }
      onSignedIn?.()
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Save your recipe"
      description="Your scan and free reading stay open. We ask you to sign in only when you unlock the recipe, so it can be saved and Paystack can send a receipt."
      closeLabel="Not now"
    >
      {!firebaseEnabled ? (
        <div className="notice">
          <strong>Accounts are not configured in this build.</strong> Add the
          Firebase web values to enable sign-in.
        </div>
      ) : (
        <>
          {googleEnabled && (
            <>
              <button
                type="button"
                className="button button--primary"
                onClick={google}
                disabled={googleBusy || busy}
              >
                {googleBusy ? 'Opening Google…' : 'Continue with Google'}
              </button>

              <div className="signin-divider" aria-hidden="true">
                or use email
              </div>
            </>
          )}

          <form className="signin-form" onSubmit={submit}>
            <div className="signin-tabs">
              <button
                type="button"
                className={`signin-tab${mode === 'signin' ? ' is-active' : ''}`}
                onClick={() => setMode('signin')}
              >
                Sign in
              </button>
              <button
                type="button"
                className={`signin-tab${mode === 'signup' ? ' is-active' : ''}`}
                onClick={() => setMode('signup')}
              >
                Create account
              </button>
            </div>

            {mode === 'signup' && (
              <label className="field">
                <span>Name</span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                />
              </label>
            )}

            <label className="field">
              <span>Email</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </label>

            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={
                  mode === 'signup' ? 'new-password' : 'current-password'
                }
                minLength={6}
                required
              />
            </label>

            {error && (
              <div className="error-panel" role="alert">
                <strong>We could not sign you in</strong>
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="button button--primary"
              disabled={busy || googleBusy}
            >
              {busy
                ? 'Please wait…'
                : mode === 'signup'
                  ? 'Create account and unlock'
                  : 'Sign in and unlock'}
            </button>
          </form>

          <p className="form-hint">
            We use your email for the recipe and the Paystack receipt. The scan
            itself still needs no account.
          </p>
        </>
      )}
    </Dialog>
  )
}
