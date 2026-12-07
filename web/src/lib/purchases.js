// "I bought this" tracking for the running-low reminder.
// Stored on this device only (localStorage), per signed-in user.
// Durations are typical for one face, used as directed; they are estimates.

const KEY = 'skinrecipe-purchases-v1'

export const LASTS_DAYS = {
  cleanser: 60,
  moisturizer: 45,
  sunscreen: 35,
  treatment: 60,
  exfoliant: 90,
}

const DAY = 24 * 60 * 60 * 1000

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch {
    return {}
  }
}

function writeAll(value) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // Storage full or blocked: the button simply will not remember.
  }
}

function owner(uid) {
  return uid || 'guest'
}

export function lastsDays(slot) {
  const value = String(slot || '').trim().toLowerCase()
  if (LASTS_DAYS[value]) return LASTS_DAYS[value]
  if (value.includes('target')) return LASTS_DAYS.treatment
  const base = value.split(/[ _-]/)[0]
  return LASTS_DAYS[base] || 60
}

export function readPurchases(uid) {
  return readAll()[owner(uid)] || {}
}

export function markBought(uid, product) {
  const all = readAll()
  const mine = all[owner(uid)] || {}
  const key = product.id || product.name
  mine[key] = {
    name: product.name,
    brand: product.brand,
    slot: product.slot,
    buy_url: product.buy_url || '',
    vendor: product.vendor || '',
    boughtAt: new Date().toISOString(),
  }
  all[owner(uid)] = mine
  writeAll(all)
  return mine
}

export function clearBought(uid, product) {
  const all = readAll()
  const mine = all[owner(uid)] || {}
  delete mine[product.id || product.name]
  all[owner(uid)] = mine
  writeAll(all)
  return mine
}

export function refillInfo(entry) {
  if (!entry?.boughtAt) return null
  const bought = new Date(entry.boughtAt)
  const refill = new Date(bought.getTime() + lastsDays(entry.slot) * DAY)
  const daysLeft = Math.ceil((refill.getTime() - Date.now()) / DAY)
  return { refill, daysLeft }
}

export function runningLow(uid, withinDays = 10) {
  return Object.entries(readPurchases(uid))
    .map(([key, entry]) => ({ key, ...entry, ...refillInfo(entry) }))
    .filter((entry) => entry.daysLeft != null && entry.daysLeft <= withinDays)
    .sort((a, b) => a.daysLeft - b.daysLeft)
}
