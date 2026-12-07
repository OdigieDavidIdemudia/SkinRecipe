// Helpers for wording the reading from the per-zone numbers the scan returns.
//
// Redness and red spots are measured per zone but are NOT shown to users: a
// test against 387 dermatologist-labelled SCIN images (docs/scin-tuning.md)
// showed these pixel measures do not separate breakouts, redness or dryness
// from healthy skin (AUC 0.43-0.61). Show them only after a trained model
// passes a real accuracy check.

export const ZONE_LABELS = {
  forehead: 'forehead',
  left_cheek: 'left cheek',
  right_cheek: 'right cheek',
  nose: 'nose',
  chin: 'chin',
}

export function topZone(values) {
  if (!values || typeof values !== 'object') return null
  const entries = Object.entries(values).filter(([, value]) =>
    Number.isFinite(Number(value)),
  )
  if (!entries.length) return null
  const [zone, value] = entries.reduce((best, item) =>
    Number(item[1]) > Number(best[1]) ? item : best,
  )
  return { zone, label: ZONE_LABELS[zone] || zone, value: Number(value) }
}

export const SCAN_CHECKS = ['Smoothness', 'Pores', 'Shine', 'Dark spots']

export const SCAN_CANNOT = [
  'Breakouts (tell us below)',
  'Dryness or redness (tell us below)',
  'Fine lines and scars',
  'Skin conditions such as eczema or melasma',
]
