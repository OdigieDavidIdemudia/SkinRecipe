import { useEffect, useState } from 'react'
import { getReferralSummary } from '../api.js'
import { useAuth } from '../state/AuthContext.jsx'

const PUBLIC_URL = 'https://skinrecipe-fy.web.app'

function fallbackUrl() {
  if (typeof window === 'undefined') return PUBLIC_URL
  return window.location.origin
}

// A share box for the moments people want to show their result.
// `message` is the text before the link; the user's referral link is
// appended so every share can be counted.
export default function SharePanel({ title, lede, message }) {
  const { user } = useAuth()
  const [referral, setReferral] = useState(null)
  const [copied, setCopied] = useState(false)
  const [canNativeShare, setCanNativeShare] = useState(false)

  useEffect(() => {
    setCanNativeShare(
      typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    )
  }, [])

  useEffect(() => {
    if (!user) return
    let active = true
    getReferralSummary()
      .then((data) => {
        if (active) setReferral(data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user])

  const link = referral?.share_url || fallbackUrl()
  const text = `${message} ${link}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title: 'SkinRecipe', text: message, url: link })
    } catch {
      // The user closed the share sheet.
    }
  }

  return (
    <section className="share-panel" aria-labelledby="share-panel-title">
      <div className="share-panel-copy">
        <h2 id="share-panel-title">{title}</h2>
        <p>{lede}</p>
        <blockquote className="share-panel-preview">{text}</blockquote>
        {referral?.code && (
          <p className="form-hint">
            Your code <strong className="share-panel-code">{referral.code}</strong>{' '}
            is in the link. Friends get 10% off their first unlock, and you
            earn rewards when they finish a scan.
          </p>
        )}
      </div>
      <div className="share-panel-actions">
        <a
          className="button button--primary button--small"
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp
        </a>
        <a
          className="button button--secondary button--small"
          href={`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
        >
          Telegram
        </a>
        <button
          type="button"
          className="button button--secondary button--small"
          onClick={copy}
        >
          {copied ? 'Copied' : 'Copy text'}
        </button>
        {canNativeShare && (
          <button
            type="button"
            className="button button--secondary button--small"
            onClick={nativeShare}
          >
            More
          </button>
        )}
      </div>
    </section>
  )
}
