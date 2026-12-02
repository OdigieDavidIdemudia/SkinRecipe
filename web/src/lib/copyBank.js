import bank from '../data/copyBank.json'

const HISTORY_PREFIX = 'skinrecipe-copy-'

function recentFor(category) {
  try {
    const raw = sessionStorage.getItem(HISTORY_PREFIX + category)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function remember(category, index) {
  try {
    const next = [index, ...recentFor(category)].slice(0, 20)
    sessionStorage.setItem(HISTORY_PREFIX + category, JSON.stringify(next))
  } catch {
    // Copy still works when storage is unavailable.
  }
}

export function interpolate(text, { name = 'friend', honorific = 'bestie' } = {}) {
  return text
    .replaceAll('{name}', name)
    .replaceAll('{honorific}', honorific)
}

export function pickCopy(category, options = {}) {
  const list = bank.categories?.[category]
  if (!Array.isArray(list) || list.length === 0) return ''
  const recent = recentFor(category)
  const available = list
    .map((_, index) => index)
    .filter((index) => !recent.includes(index))
  const pool = available.length > 0 ? available : list.map((_, index) => index)
  const index = pool[Math.floor(Math.random() * pool.length)]
  remember(category, index)
  return interpolate(list[index], options)
}

export function copyCategoryForScan(scan) {
  if (!scan) return 'high_texture_smooth_barrier'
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

export function copyOptions(user) {
  const first = user?.name?.trim().split(/\s+/)[0]
  return {
    name: first || 'friend',
    honorific: 'bestie',
  }
}
