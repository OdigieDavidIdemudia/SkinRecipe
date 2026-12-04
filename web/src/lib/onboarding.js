import { LEGAL_VERSION } from './legal.js'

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
  return Boolean(
    (data.completedAt || data.skipped) &&
      data.termsVersion === LEGAL_VERSION &&
      data.privacyVersion === LEGAL_VERSION,
  )
}

export function onboardingNeedsTerms() {
  const data = readOnboarding()
  return Boolean(
    data.completedAt &&
      (data.termsVersion !== LEGAL_VERSION ||
        data.privacyVersion !== LEGAL_VERSION),
  )
}

export function clearOnboarding() {
  memory = null
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}

export function localFromAccount(profile) {
  if (!profile) return {}
  return {
    name: profile.name || '',
    gender: profile.gender || '',
    vibe: profile.vibe || '',
    skinTone: profile.skin_tone || '',
    goals: profile.goals || [],
    ageRange: profile.age_range || '',
    skinType: profile.skin_type || '',
    budget: profile.budget || '',
    sensitivities: profile.sensitivities || [],
    otherSensitivity: profile.other_sensitivity || '',
    irritationTriggers: profile.irritation_triggers || [],
    routineBaseline: profile.routine_baseline || '',
    sunExposure: profile.sun_exposure || '',
    finishPreference: profile.finish_preference || '',
    brandPreferences: profile.brand_preferences || [],
  }
}

export function accountPayloadFromLocal(
  data,
  { termsVersion, privacyVersion, accepted },
) {
  return {
    name: data.name || null,
    gender: data.gender || null,
    vibe: data.vibe || null,
    skin_tone: data.skinTone || null,
    goals: data.goals || [],
    age_range: data.ageRange || null,
    skin_type: data.skinType || null,
    budget: data.budget || null,
    sensitivities: data.sensitivities || [],
    other_sensitivity: data.otherSensitivity || null,
    irritation_triggers: data.irritationTriggers || [],
    routine_baseline: data.routineBaseline || null,
    sun_exposure: data.sunExposure || null,
    finish_preference: data.finishPreference || null,
    brand_preferences: data.brandPreferences || [],
    referral_code: data.referralCode || null,
    terms_version: termsVersion,
    privacy_version: privacyVersion,
    accepted,
  }
}
