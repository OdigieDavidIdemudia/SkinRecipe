import bank from '../data/copyBank.json'

const HISTORY_PREFIX = 'skinrecipe-copy-v2-'

function historyKey(category, userId) {
  return `${HISTORY_PREFIX}${userId || 'guest'}-${category}`
}

function recentFor(category, userId) {
  try {
    const raw = window.localStorage.getItem(historyKey(category, userId))
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function remember(category, userId, index, size) {
  try {
    const next = [index, ...recentFor(category, userId)].slice(0, size)
    window.localStorage.setItem(
      historyKey(category, userId),
      JSON.stringify(next),
    )
  } catch {
    // Copy still works when storage is unavailable.
  }
}

export function interpolate(
  text,
  { name = 'friend', honorific = 'bestie' } = {},
) {
  return text
    .replaceAll('{name}', name)
    .replaceAll('{honorific}', honorific)
}

export function pickCopy(category, options = {}, { match } = {}) {
  const list = bank.categories?.[category]
  if (!Array.isArray(list) || list.length === 0) return ''
  const userId = options.userId || 'guest'
  const recent = recentFor(category, userId)
  const matches = list
    .map((text, index) => ({ text, index }))
    .filter((item) => !match || match(item.text))
  if (matches.length === 0) return ''
  const available = matches.filter((item) => !recent.includes(item.index))
  const pool = available.length > 0 ? available : matches
  const chosen = pool[Math.floor(Math.random() * pool.length)]
  remember(category, userId, chosen.index, list.length)
  return interpolate(chosen.text, options)
}

export function progressMatchForScan(scan, previousScan) {
  if (!scan || !previousScan) return ''
  const textureDelta =
    Number(scan.texture_score) - Number(previousScan.texture_score)
  if (Number.isFinite(textureDelta) && textureDelta >= 5) {
    return 'texture score'
  }
  const currentT = Number(scan.oiliness_zones?.t_zone_shine_index)
  const previousT = Number(previousScan.t_zone_shine_index)
  if (
    Number.isFinite(currentT) &&
    Number.isFinite(previousT) &&
    previousT - currentT >= 0.08
  ) {
    return 'T-zone oiliness'
  }
  const rank = { none: 0, mild: 1, moderate: 2, severe: 3 }
  const currentPigment = rank[scan.hyperpigmentation_flags?.severity] ?? 0
  const previousPigment = rank[previousScan.pigment_severity] ?? 0
  if (previousPigment - currentPigment >= 1) return 'dark spots'
  return ''
}

export function copyCategoryForScan(scan, previousScan = null) {
  if (!scan) return 'high_texture_smooth_barrier'
  if (progressMatchForScan(scan, previousScan)) {
    return 'progress_improved_delta'
  }
  const flags = scan.hyperpigmentation_flags || {}
  const t = Number(scan.oiliness_zones?.t_zone_shine_index ?? 0)
  const u = Number(scan.oiliness_zones?.u_zone_shine_index ?? 0)
  const texture = Number(scan.texture_score ?? 100)
  const pores = scan.pore_visibility

  if (flags.pigment_assessed !== false) {
    if (flags.severity === 'moderate' || flags.severity === 'severe') {
      return 'moderate_severe_hyperpigmentation'
    }
    if (flags.severity === 'mild') {
      return 'mild_hyperpigmentation_dark_spots'
    }
  }
  if (t - u >= 0.08) return 'oiliness_t_zone_shine'
  if (pores === 'moderate' || pores === 'high') {
    return 'mild_blemishes_and_pores'
  }
  if (texture < 55 && u < 0.2) return 'dehydration_dryness_low_texture'
  return 'high_texture_smooth_barrier'
}

export function copyCategoryForRecipe(recipe) {
  const goals = recipe?.goals || []
  if (goals.includes('hyperpigmentation')) {
    return 'mild_hyperpigmentation_dark_spots'
  }
  if (goals.includes('acne')) return 'mild_blemishes_and_pores'
  if (goals.includes('barrier_repair')) {
    return 'dehydration_dryness_low_texture'
  }
  return 'high_texture_smooth_barrier'
}

export function copyOptions(user, vibe) {
  const first = user?.name?.trim().split(/\s+/)[0]
  return {
    name: first || 'friend',
    honorific: vibe === 'girl' ? 'girl' : vibe === 'bro' ? 'bro' : 'bestie',
    userId: user?.uid || 'guest',
  }
}
