import { useEffect, useState } from 'react'
import Dialog from './Dialog.jsx'
import {
  firebaseEnabled,
  friendlyAuthError,
  googleEnabled,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase.js'

function GoogleMark() {
  return (
    <svg
      className="signin-google-mark"
      viewBox="0 0 48 48"
      width="20"
      height="20"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"
      />
      <path
        fill="#FBBC05"
        d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.8l7.9-6.1z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"
      />
    </svg>
  )
}

export default function SignInDialog({
  open,
  onOpenChange,
  onSignedIn,
  title = 'Sign in to SkinRecipe',
  description = 'Your scans, recipes and referral rewards are saved to your account.',
  signInLabel = 'Sign in',
  signUpLabel = 'Create account',
}) {
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!open) {
      setError('')
      setNotice('')
      setBusy(false)
      setGoogleBusy(false)
      setShowPassword(false)
    }
  }, [open])

  function switchMode(next) {
    setMode(next)
    setError('')
    setNotice('')
  }

  async function google() {
    setGoogleBusy(true)
    setError('')
    setNotice('')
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
    setNotice('')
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

  async function resetPassword() {
    setError('')
    setNotice('')
    if (!email.trim()) {
      setError('Type your email above first, then tap “Forgot password?”.')
      return
    }
    setBusy(true)
    try {
      await sendPasswordReset(email.trim())
      setNotice(
        `If ${email.trim()} has an account, a reset link is on its way. Check your inbox and spam folder.`,
      )
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const signup = mode === 'signup'

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      closeLabel="Not now"
    >
      {!firebaseEnabled ? (
        <div className="notice">
          <strong>Accounts are not configured in this build.</strong> Add the
          Firebase web values to enable sign-in.
        </div>
      ) : (
        <div className="signin">
          <div className="signin-tabs" role="group" aria-label="Account">
            <button
              type="button"
              className={`signin-tab${!signup ? ' is-active' : ''}`}
              aria-pressed={!signup}
              onClick={() => switchMode('signin')}
            >
              I have an account
            </button>
            <button
              type="button"
              className={`signin-tab${signup ? ' is-active' : ''}`}
              aria-pressed={signup}
              onClick={() => switchMode('signup')}
            >
              I’m new here
            </button>
          </div>

          {googleEnabled && (
            <>
              <button
                type="button"
                className="button signin-google"
                onClick={google}
                disabled={googleBusy || busy}
              >
                <GoogleMark />
                {googleBusy ? 'Opening Google…' : 'Continue with Google'}
              </button>
              <p className="signin-google-note">
                Fastest. No password to remember.
              </p>

              <div className="signin-divider" aria-hidden="true">
                <span>or use email</span>
              </div>
            </>
          )}

          <form className="signin-form" onSubmit={submit} noValidate={false}>
            {signup && (
              <label className="field">
                <span>First name</span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="given-name"
                  placeholder="What should we call you?"
                />
              </label>
            )}

            <label className="field">
              <span>Email</span>
              <input
                type="email"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </label>

            <div className="field">
              <div className="signin-password-head">
                <label htmlFor="signin-password">Password</label>
                {!signup && (
                  <button
                    type="button"
                    className="signin-forgot"
                    onClick={resetPassword}
                    disabled={busy}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="signin-password">
                <input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  className="signin-show"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              {signup && (
                <span className="form-hint">At least 6 characters.</span>
              )}
            </div>

            {error && (
              <div className="error-panel" role="alert">
                <strong>
                  {signup ? 'We could not create your account' : 'We could not sign you in'}
                </strong>
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="notice" role="status">
                {notice}
              </div>
            )}

            <button
              type="submit"
              className="button button--primary signin-submit"
              disabled={busy || googleBusy}
            >
              {busy ? 'Please wait…' : signup ? signUpLabel : signInLabel}
            </button>
          </form>

          <ul className="signin-trust">
            <li>Your photos are deleted after the scan.</li>
            <li>We never post anything for you.</li>
            <li>Your email is used for your account and receipts only.</li>
          </ul>
        </div>
      )}
    </Dialog>
  )
}
