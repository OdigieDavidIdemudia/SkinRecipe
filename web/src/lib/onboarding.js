const KEY = 'skinrecipe-onboarding-v1'
let memory = null

export function readOnboarding() {
  if (memory) return memory
  try {
    const raw = window.localStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return memory || {}
  }
}

export function saveOnboarding(data) {
  memory = { ...data, savedAt: new Date().toISOString() }
  try {
    window.localStorage.setItem(KEY, JSON.stringify(memory))
  } catch {
    // The in-memory copy keeps this session working.
  }
}

export function onboardingDone() {
  const data = readOnboarding()
  return Boolean(data.completedAt || data.skipped)
}

export function clearOnboarding() {
  memory = null
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}
