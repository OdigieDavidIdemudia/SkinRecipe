import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import Dialog from './Dialog.jsx'
import {
  canPromptInstall,
  isIosSafari,
  isInstalled,
  promptInstall,
  subscribeInstall,
} from '../lib/install.js'

const DISMISS_KEY = 'skinrecipe-install-dismissed-at'
const FIRST_SEEN_KEY = 'skinrecipe-install-first-seen'
const DISMISS_DAYS = 30
const DELAY_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const ELIGIBLE_PATHS = new Set(['/', '/recipes'])

function firstSeenAt() {
  try {
    const stored = Number(sessionStorage.getItem(FIRST_SEEN_KEY) || 0)
    if (stored > 0) return stored
    const now = Date.now()
    sessionStorage.setItem(FIRST_SEEN_KEY, String(now))
    return now
  } catch {
    return Date.now()
  }
}

function canShowHere(pathname) {
  return ELIGIBLE_PATHS.has(pathname)
}

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0)
    return at > 0 && Date.now() - at < DISMISS_DAYS * DAY_MS
  } catch {
    return false
  }
}

function rememberDismissal() {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
  } catch {
    // Storage can be blocked. The prompt simply appears next visit.
  }
}

export default function InstallPrompt() {
  const { pathname } = useLocation()
  const [ready, setReady] = useState(false)
  const [open, setOpen] = useState(false)
  const [ios, setIos] = useState(false)
  const [fallback, setFallback] = useState(false)
  const [installing, setInstalling] = useState(false)

  useEffect(() => {
    if (isInstalled() || recentlyDismissed()) return
    const elapsed = Date.now() - firstSeenAt()
    const remaining = Math.max(0, DELAY_MS - elapsed)
    if (remaining === 0) {
      setReady(true)
      return
    }
    const timer = window.setTimeout(() => setReady(true), remaining)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!ready || open) return
    if (!canShowHere(pathname)) return
    if (isInstalled() || recentlyDismissed()) return
    if (!canPromptInstall() && !isIosSafari()) return
    setIos(isIosSafari())
    setOpen(true)
  }, [ready, pathname, open])

  useEffect(
    () =>
      subscribeInstall(() => {
        if (
          ready &&
          !open &&
          canShowHere(pathname) &&
          canPromptInstall() &&
          !isInstalled() &&
          !recentlyDismissed()
        ) {
          setIos(false)
          setOpen(true)
        }
      }),
    [ready, pathname, open],
  )

  useEffect(() => {
    function onInstalled() {
      setOpen(false)
      rememberDismissal()
    }
    window.addEventListener('appinstalled', onInstalled)
    return () => window.removeEventListener('appinstalled', onInstalled)
  }, [])

  useEffect(() => {
    if (!canShowHere(pathname)) setOpen(false)
  }, [pathname])

  function dismiss() {
    setOpen(false)
    rememberDismissal()
  }

  async function install() {
    if (!canPromptInstall()) {
      setFallback(true)
      return
    }
    setInstalling(true)
    try {
      const outcome = await promptInstall()
      if (outcome === 'accepted') {
        dismiss()
        return
      }
      dismiss()
    } catch {
      setFallback(true)
    } finally {
      setInstalling(false)
    }
  }

  if (!open) return null

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) dismiss()
      }}
      title="Add SkinRecipe to your home screen"
      description={
        ios
          ? 'On iPhone, add SkinRecipe from Safari in two taps.'
          : 'Open your routine in one tap, like an app. No app store, no download.'
      }
      closeLabel="Not now"
      actions={
        ios ? (
          <button
            type="button"
            className="button button--primary"
            onClick={dismiss}
          >
            Got it
          </button>
        ) : (
          <button
            type="button"
            className="button button--primary"
            onClick={install}
            disabled={installing}
          >
            {installing ? 'Opening…' : 'Install app'}
          </button>
        )
      }
    >
      {ios ? (
        <ol className="install-steps">
          <li>Tap the Share button at the bottom of Safari.</li>
          <li>Choose “Add to Home Screen”.</li>
          <li>Tap “Add”.</li>
        </ol>
      ) : (
        fallback && (
          <p className="form-hint">
            Your browser did not offer the install dialog. Open its menu and
            choose “Install app” or “Add to Home screen”.
          </p>
        )
      )}
    </Dialog>
  )
}
