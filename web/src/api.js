const TOKEN_KEY = 'skinrecipe-guest-token'

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

function apiUrl(path) {
  return `${API_BASE}${path}`
}

let tokenProvider = null

export function setTokenProvider(provider) {
  tokenProvider = provider
}

async function authHeaders() {
  if (!tokenProvider) return {}
  try {
    const token = await tokenProvider()
    return token ? { Authorization: `Bearer ${token}` } : {}
  } catch {
    return {}
  }
}

export function getGuestToken() {
  try {
    let token = sessionStorage.getItem(TOKEN_KEY)
    if (!token) {
      token =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`
      sessionStorage.setItem(TOKEN_KEY, token)
    }
    return token
  } catch {
    return null
  }
}

export async function previewBudget(
  {
    skinType,
    skinTone,
    concerns,
    sensitivities,
    irritationTriggers,
    routineBaseline,
    sunExposure,
    finishPreference,
    brandPreferences,
    budget,
    scan,
  },
  includeProducts = false,
  signal,
) {
  const scanPayload = scan
    ? {
        texture_score: scan.texture_score ?? null,
        pore_visibility: scan.pore_visibility ?? null,
        oiliness_zones: scan.oiliness_zones ?? null,
        hyperpigmentation_flags: scan.hyperpigmentation_flags ?? null,
        lighting: scan.lighting ?? null,
        face_span: scan.face_span ?? null,
        tone: scan.tone ?? null,
      }
    : null

  let response
  try {
    response = await fetch(apiUrl('/api/v1/recipe/preview-budget'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(await authHeaders()),
      },
      body: JSON.stringify({
        skin_type: skinType || null,
        skin_tone: skinTone || null,
        concerns: concerns || [],
        sensitivities: sensitivities || [],
        irritation_triggers: irritationTriggers || [],
        routine_baseline: routineBaseline || null,
        sun_exposure: sunExposure || null,
        finish_preference: finishPreference || null,
        brand_preferences: brandPreferences || [],
        budget_ngn: budget,
        include_products: includeProducts,
        scan: scanPayload,
      }),
      signal,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    const networkError = new Error(
      'We could not reach the budget checker. Check your connection and try again.',
    )
    networkError.code = 'network'
    throw networkError
  }

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = payload?.detail
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail[0]?.msg
          : detail?.message
    throw new Error(message || 'We could not check this budget. Try again.')
  }
  return payload
}

export async function fuseScans(views) {
  let response
  try {
    response = await fetch(apiUrl('/api/v1/scan/fuse'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(await authHeaders()),
      },
      body: JSON.stringify({ views }),
    })
  } catch {
    const error = new Error('We could not combine the scan views.')
    error.code = 'network'
    throw error
  }

  const payload = await response.json().catch(() => null)

  if (!response.ok) {
    const detail = payload?.detail
    const message =
      typeof detail === 'string' ? detail : detail?.message
    const error = new Error(message || 'We could not combine the scan views.')
    error.code = detail?.code || 'unknown'
    throw error
  }

  return payload
}

export async function analyzePose(blob, pose) {
  const form = new FormData()
  form.append('image', blob, 'pose.jpg')
  const query = pose ? `?pose=${encodeURIComponent(pose)}` : ''

  let response
  try {
    response = await fetch(apiUrl(`/api/v1/scan/pose${query}`), {
      method: 'POST',
      headers: await authHeaders(),
      body: form,
    })
  } catch {
    const error = new Error('Pose check unavailable.')
    error.code = 'network'
    throw error
  }

  const payload = await response.json().catch(() => null)

  if (!response.ok) {
    const detail = payload?.detail
    const message =
      typeof detail === 'string' ? detail : detail?.message
    const error = new Error(message || 'Pose check failed.')
    error.code = detail?.code || 'unknown'
    throw error
  }

  return payload
}

export async function analyzeScan(file) {
  const form = new FormData()
  form.append('image', file)
  const token = getGuestToken()
  if (token) form.append('guest_session_token', token)

  let response
  try {
    response = await fetch(apiUrl('/api/v1/scan/analyze'), {
      method: 'POST',
      headers: await authHeaders(),
      body: form,
    })
  } catch {
    const error = new Error(
      'We could not reach the scanner. Check your connection and try again.',
    )
    error.code = 'network'
    error.retake = true
    throw error
  }

  const payload = await response.json().catch(() => null)

  if (!response.ok) {
    const detail = payload && payload.detail ? payload.detail : {}
    const error = new Error(
      detail.message || 'We could not read that photo. Try another one.',
    )
    error.code = detail.code || 'unknown'
    error.retake = Boolean(detail.retake)
    error.detail = detail
    throw error
  }

  return payload
}

function routineScanPayload(scan) {
  if (!scan) return null
  return {
    texture_score: scan.texture_score ?? null,
    pore_visibility: scan.pore_visibility ?? null,
    oiliness_zones: scan.oiliness_zones ?? null,
    hyperpigmentation_flags: scan.hyperpigmentation_flags ?? null,
    lighting: scan.lighting ?? null,
    face_span: scan.face_span ?? null,
    tone: scan.tone ?? null,
  }
}

async function postJson(path, body) {
  let response
  try {
    response = await fetch(apiUrl(path), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(await authHeaders()),
      },
      body: JSON.stringify(body),
    })
  } catch {
    const error = new Error('We could not reach the server. Check your connection.')
    error.code = 'network'
    throw error
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = payload?.detail
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail[0]?.msg
          : detail?.message
    const error = new Error(message || 'Something went wrong. Try again.')
    error.code = detail?.code || 'unknown'
    throw error
  }
  return payload
}

export function initializePayment({
  guestToken,
  budget,
  skinType,
  skinTone,
  gender,
  concerns,
  sensitivities,
  irritationTriggers,
  routineBaseline,
  sunExposure,
  finishPreference,
  brandPreferences,
  humanLine,
  scan,
}) {
  return postJson('/api/v1/payments/initialize', {
    guest_token: guestToken,
    budget_ngn: budget,
    skin_type: skinType || null,
    skin_tone: skinTone || null,
    gender: gender || null,
    concerns: concerns || [],
    sensitivities: sensitivities || [],
    irritation_triggers: irritationTriggers || [],
    routine_baseline: routineBaseline || null,
    sun_exposure: sunExposure || null,
    finish_preference: finishPreference || null,
    brand_preferences: brandPreferences || [],
    human_line: humanLine || null,
    scan: routineScanPayload(scan),
  })
}

export function verifyPayment({ reference }) {
  return postJson('/api/v1/payments/verify', { reference })
}

export async function lookupRecipe(recipeId) {
  let response
  try {
    response = await fetch(
      apiUrl(`/api/v1/payments/recipe/${recipeId}`),
      { headers: await authHeaders() },
    )
  } catch {
    throw new Error('We could not reach the server. Check your connection.')
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = payload?.detail
    throw new Error(
      typeof detail === 'string' ? detail : 'Recipe not found.',
    )
  }
  return payload
}

export async function getAccount() {
  const response = await fetch(apiUrl('/api/v1/payments/me'), {
    headers: await authHeaders(),
  })
  if (!response.ok) return null
  return response.json()
}

export async function getPromo() {
  try {
    const response = await fetch(apiUrl('/api/v1/payments/promo'))
    if (!response.ok) return null
    return response.json()
  } catch {
    return null
  }
}

export async function getMyPromo() {
  try {
    const response = await fetch(apiUrl('/api/v1/payments/promo/me'), {
      headers: await authHeaders(),
    })
    if (!response.ok) return getPromo()
    return response.json()
  } catch {
    return null
  }
}

export async function getAccountProfile() {
  try {
    const response = await fetch(apiUrl('/api/v1/account/profile'), {
      headers: await authHeaders(),
    })
    if (response.status === 401) return null
    if (!response.ok) return undefined
    return response.json()
  } catch {
    return undefined
  }
}

export async function saveAccountProfile(payload) {
  let response
  try {
    response = await fetch(apiUrl('/api/v1/account/profile'), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(await authHeaders()),
      },
      body: JSON.stringify(payload),
    })
  } catch {
    const error = new Error('We could not save your profile. Check your connection.')
    error.code = 'network'
    throw error
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = data?.detail
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail[0]?.msg
          : detail?.message
    throw new Error(message || 'We could not save your profile.')
  }
  return data
}

export function saveScanEvent({ scanId, scan }) {
  return postJson('/api/v1/account/scans', {
    scan_id: scanId,
    scan,
  })
}

export async function getMyRecipes() {
  const response = await fetch(apiUrl('/api/v1/account/recipes'), {
    headers: await authHeaders(),
  })
  if (!response.ok) throw new Error('We could not load your recipes.')
  return response.json()
}

export async function deleteMyRecipe(recipeId) {
  const response = await fetch(
    apiUrl(`/api/v1/account/recipes/${encodeURIComponent(recipeId)}`),
    { method: 'DELETE', headers: await authHeaders() },
  )
  if (!response.ok) throw new Error('We could not delete that recipe.')
  return response.json()
}

export async function saveSkinTone(skinTone) {
  const response = await fetch(apiUrl('/api/v1/account/tone'), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(await authHeaders()),
    },
    body: JSON.stringify({ skin_tone: skinTone || null }),
  })
  if (!response.ok) throw new Error('We could not save your tone.')
  return response.json()
}

export async function getReferralSummary() {
  const response = await fetch(apiUrl('/api/v1/referrals/me'), {
    headers: await authHeaders(),
  })
  if (!response.ok) throw new Error('We could not load your referrals.')
  return response.json()
}

export async function claimReferralReward(milestone) {
  const response = await fetch(apiUrl('/api/v1/referrals/claim'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await authHeaders()),
    },
    body: JSON.stringify({ milestone }),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.detail || 'We could not claim that reward.')
  }
  return payload
}

async function adminRequest(path, options = {}) {
  let response
  try {
    response = await fetch(apiUrl(`/api/v1/admin${path}`), {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(await authHeaders()),
        ...(options.headers || {}),
      },
    })
  } catch {
    throw new Error('We could not reach the admin service.')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = data?.detail
    throw new Error(
      typeof detail === 'string'
        ? detail
        : detail?.message || 'Admin request failed.',
    )
  }
  return data
}

export const getAdminMe = () => adminRequest('/me')
export const getAdminSummary = () => adminRequest('/summary')
export const getAdminUsers = (search = '', offset = 0) =>
  adminRequest(
    `/users?search=${encodeURIComponent(search)}&limit=50&offset=${offset}`,
  )
export const getAdminUser = (uid) =>
  adminRequest(`/users/${encodeURIComponent(uid)}`)
export const setAdminUserDisabled = (uid, disabled) =>
  adminRequest(`/users/${encodeURIComponent(uid)}/${disabled ? 'disable' : 'enable'}`, {
    method: 'POST',
  })
export const deleteAdminUser = (uid) =>
  adminRequest(`/users/${encodeURIComponent(uid)}`, { method: 'DELETE' })
export const getAdminPayments = () => adminRequest('/payments?limit=100')
export const getAdminRecipes = () => adminRequest('/recipes?limit=100')
export const getAdminPromo = () => adminRequest('/promo')
export const updateAdminPromo = (total) =>
  adminRequest('/promo', {
    method: 'PUT',
    body: JSON.stringify({ total }),
  })
export const getAdminAudit = () => adminRequest('/audit?limit=100')
export const getAdminReferrals = () =>
  adminRequest('/referrals?limit=200')
export const approveAdminReferral = (uid) =>
  adminRequest(`/referrals/${encodeURIComponent(uid)}/approve`, {
    method: 'POST',
  })
export const voidAdminReferral = (uid) =>
  adminRequest(`/referrals/${encodeURIComponent(uid)}/void`, {
    method: 'POST',
  })
