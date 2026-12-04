const KEY = 'skinrecipe-last-scan-v1'

export function readLastScan() {
  try {
    const raw = window.localStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveLastScan(scan) {
  if (!scan?.scan_id) return
  try {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({
        scan_id: scan.scan_id,
        at: new Date().toISOString(),
        texture_score: scan.texture_score ?? null,
        pore_visibility: scan.pore_visibility ?? null,
        t_zone_shine_index:
          scan.oiliness_zones?.t_zone_shine_index ?? null,
        pigment_severity:
          scan.hyperpigmentation_flags?.severity || 'none',
        tone_band: scan.tone?.band || '',
      }),
    )
  } catch {
    // History is a convenience; the scan still works without it.
  }
}

export function daysSince(value) {
  if (!value) return null
  const then = new Date(value).getTime()
  if (!Number.isFinite(then)) return null
  return Math.max(0, Math.floor((Date.now() - then) / 86_400_000))
}

export function welcomeBackLine(previousScan) {
  const days = daysSince(previousScan?.at)
  if (days == null) return ''
  if (days < 1) {
    return 'Back again so soon? Give your skin a little time between reads — we’ll still take a fresh look.'
  }
  if (days < 7) {
    return 'Nice to see you back. Let’s see what’s changed since your last scan.'
  }
  return `Welcome back — it’s been ${days} days. Let’s check your progress.`
}
