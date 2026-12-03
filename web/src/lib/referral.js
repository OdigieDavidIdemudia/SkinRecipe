const KEY = 'skinrecipe-referral-v1'

export function captureReferralFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search)
    const raw = (params.get('ref') || '').trim().toUpperCase()
    if (!/^[A-Z0-9]{4,12}$/.test(raw)) return
    window.localStorage.setItem(KEY, raw)
  } catch {
    // Storage can be unavailable in private mode; the link still works.
  }
}

export function readReferralCode() {
  try {
    return window.localStorage.getItem(KEY) || ''
  } catch {
    return ''
  }
}

export function clearReferralCode() {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}
