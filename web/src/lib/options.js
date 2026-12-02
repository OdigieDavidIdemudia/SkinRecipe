export const SKIN_TYPES = [
  { value: 'oily', label: 'Oily' },
  { value: 'dry', label: 'Dry' },
  { value: 'combination', label: 'Combination' },
  { value: 'normal', label: 'Normal' },
  { value: 'sensitive', label: 'Sensitive' },
  { value: 'unsure', label: 'Not sure' },
]

export const CONCERNS = [
  { key: 'acne', label: 'Breakouts' },
  { key: 'hyperpigmentation', label: 'Dark spots' },
  { key: 'dullness', label: 'Dullness' },
  { key: 'anti_aging', label: 'Fine lines' },
  { key: 'barrier_repair', label: 'Barrier support' },
]

export const BREAKOUTS = [
  { value: 'none', label: 'None right now' },
  { value: 'mild', label: 'A few now and then' },
  { value: 'moderate', label: 'Frequent' },
  { value: 'severe', label: 'Severe or painful' },
]

export const GOALS = [
  {
    key: 'clearer_skin',
    label: 'Clearer skin',
    concerns: ['acne'],
  },
  {
    key: 'fewer_breakouts',
    label: 'Fewer breakouts',
    concerns: ['acne'],
  },
  {
    key: 'dark_spots',
    label: 'Fade dark spots',
    concerns: ['hyperpigmentation'],
  },
  {
    key: 'glow',
    label: 'More glow',
    concerns: ['dullness'],
  },
  {
    key: 'hydration',
    label: 'Better hydration',
    concerns: ['barrier_repair'],
  },
  {
    key: 'calm_barrier',
    label: 'Calmer barrier',
    concerns: ['barrier_repair'],
  },
  {
    key: 'fine_lines',
    label: 'Fine lines',
    concerns: ['anti_aging'],
  },
]

export const AGE_RANGES = [
  'Under 18',
  '18–24',
  '25–34',
  '35–44',
  '45+',
]

export const SENSITIVITIES = [
  { key: 'fragrance', label: 'Fragrance' },
  { key: 'alcohol', label: 'Drying alcohol' },
  { key: 'essential_oils', label: 'Essential oils' },
  { key: 'salicylic_acid', label: 'Salicylic acid' },
  { key: 'retinoids', label: 'Retinoids' },
  { key: 'none', label: 'None that I know of' },
]

export function concernsFromGoals(goals = []) {
  const selected = new Set(goals || [])
  const concerns = []
  for (const goal of GOALS) {
    if (!selected.has(goal.key)) continue
    for (const concern of goal.concerns) {
      if (!concerns.includes(concern)) concerns.push(concern)
    }
  }
  return concerns
}

export function sensitivityLabels(keys = []) {
  const selected = new Set(keys || [])
  return SENSITIVITIES.filter(
    (item) => item.key !== 'none' && selected.has(item.key),
  ).map((item) => item.label)
}
