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

export const GENDERS = [
  { value: 'woman', label: 'Woman' },
  { value: 'man', label: 'Man' },
  { value: 'non_binary', label: 'Non-binary' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
]

export const VIBES = [
  { value: 'girl', label: 'Girl' },
  { value: 'bro', label: 'Bro' },
  { value: 'neutral', label: 'Neutral' },
]

export const AGE_RANGES = ['18–24', '25–34', '35–44', '45+']

export const IRRITATION_TRIGGERS = [
  {
    key: 'harsh_soaps_strong_acids',
    label: 'Harsh soaps or strong acids',
  },
  {
    key: 'heavy_creams_oils_clog',
    label: 'Heavy creams or oils clog me',
  },
  {
    key: 'fragrance_or_random_products',
    label: 'Fragrance or random products',
  },
  {
    key: 'no_known_irritation',
    label: 'No known irritation',
  },
]

export const ROUTINE_BASELINES = [
  {
    value: 'water_or_bath_soap_only',
    label: 'Just water or bath soap',
  },
  {
    value: 'basic_cleanse_moisturize_no_spf',
    label: 'Cleanser and moisturiser, no SPF',
  },
  {
    value: 'already_using_actives_serums',
    label: 'I already use serums or actives',
  },
]

export const SUN_EXPOSURE = [
  {
    value: 'high_outdoor_commute',
    label: 'A lot — outdoors most days',
  },
  {
    value: 'moderate_in_and_out',
    label: 'Moderate — in and out',
  },
  {
    value: 'mostly_indoors',
    label: 'Mostly indoors',
  },
]

export const FINISH_PREFERENCES = [
  {
    value: 'lightweight_matte_low_shine',
    label: 'Lightweight and matte',
  },
  {
    value: 'dewy_hydrated_glow',
    label: 'Dewy, hydrated glow',
  },
  {
    value: 'no_preference_make_it_work',
    label: 'No preference, just make it work',
  },
]

export const BRAND_CATEGORIES = [
  { key: 'CAT_CLEANSER', label: 'Cleanser' },
  { key: 'CAT_SCRUB_EXFOLIANT', label: 'Scrub / exfoliant' },
  { key: 'CAT_TONER_ESSENCE', label: 'Toner / essence' },
  { key: 'CAT_SERUM_TREATMENT', label: 'Serum / treatment' },
  { key: 'CAT_MOISTURIZER', label: 'Moisturiser' },
  { key: 'CAT_SUNSCREEN', label: 'Sunscreen' },
  { key: 'CAT_SOAP_WASH', label: 'Bar soap / wash' },
]

export const CATALOG_BRANDS = [
  { name: 'COSRX', categories: ['CAT_CLEANSER'] },
  {
    name: 'CeraVe',
    categories: ['CAT_CLEANSER', 'CAT_MOISTURIZER', 'CAT_SERUM_TREATMENT'],
  },
  { name: 'Cetaphil', categories: ['CAT_CLEANSER', 'CAT_MOISTURIZER'] },
  { name: 'Garnier', categories: ['CAT_SERUM_TREATMENT'] },
  {
    name: 'La Roche-Posay',
    categories: ['CAT_SUNSCREEN', 'CAT_SERUM_TREATMENT'],
  },
  { name: 'NIVEA', categories: ['CAT_MOISTURIZER'] },
  { name: 'Neutrogena', categories: ['CAT_MOISTURIZER'] },
  { name: 'Nivea Sun', categories: ['CAT_SUNSCREEN'] },
  { name: "Paula's Choice", categories: ['CAT_SERUM_TREATMENT'] },
  { name: 'Simple', categories: ['CAT_CLEANSER', 'CAT_MOISTURIZER'] },
  { name: 'The INKEY List', categories: ['CAT_CLEANSER'] },
  {
    name: 'The Ordinary',
    categories: ['CAT_MOISTURIZER', 'CAT_SERUM_TREATMENT'],
  },
  { name: 'Vichy', categories: ['CAT_SERUM_TREATMENT'] },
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

export function consultationLabels(data = {}) {
  const labels = []
  const sun = SUN_EXPOSURE.find((item) => item.value === data.sunExposure)
  const routine = ROUTINE_BASELINES.find(
    (item) => item.value === data.routineBaseline,
  )
  const finish = FINISH_PREFERENCES.find(
    (item) => item.value === data.finishPreference,
  )
  if (sun) labels.push(sun.label)
  if (routine) labels.push(routine.label)
  if (finish) labels.push(finish.label)
  return labels
}
