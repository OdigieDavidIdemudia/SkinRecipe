import variants from '../data/toneCopy.json'

const PREFIX = 'skinrecipe-tone-copy-v1-'

function key(band, userId) {
  return `${PREFIX}${userId || 'guest'}-${band}`
}

function recent(band, userId) {
  try {
    const raw = window.localStorage.getItem(key(band, userId))
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function remember(band, userId, index, size) {
  try {
    const next = [index, ...recent(band, userId)].slice(0, size)
    window.localStorage.setItem(key(band, userId), JSON.stringify(next))
  } catch {
    // Copy still works without storage.
  }
}

export function pickToneCopy(band, userId = 'guest') {
  const list = variants[band]
  if (!Array.isArray(list) || list.length === 0) return ''
  const seen = recent(band, userId)
  const available = list
    .map((_, index) => index)
    .filter((index) => !seen.includes(index))
  const pool = available.length > 0 ? available : list.map((_, index) => index)
  const index = pool[Math.floor(Math.random() * pool.length)]
  remember(band, userId, index, list.length)
  return list[index]
}
