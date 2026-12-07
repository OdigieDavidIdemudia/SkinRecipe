import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRightIcon } from '../components/Icons.jsx'
import { saveAccountProfile } from '../api.js'
import { updateDisplayName } from '../lib/firebase.js'
import { LEGAL_VERSION, PRIVACY_PATH, TERMS_PATH } from '../lib/legal.js'
import {
  AGE_RANGES,
  BRAND_CATEGORIES,
  CATALOG_BRANDS,
  FINISH_PREFERENCES,
  GENDERS,
  GOALS,
  VIBES,
  IRRITATION_TRIGGERS,
  ROUTINE_BASELINES,
  SENSITIVITIES,
  SKIN_TYPES,
  SUN_EXPOSURE,
} from '../lib/options.js'
import {
  accountPayloadFromLocal,
  onboardingDone,
  onboardingNeedsTerms,
  readOnboarding,
  saveOnboarding,
} from '../lib/onboarding.js'
import { clearReferralCode, readReferralCode } from '../lib/referral.js'
import { useAuth } from '../state/AuthContext.jsx'

const STEPS = ['You', 'Skin & budget', 'Brands', 'Reacts to', 'Habits', 'Agree']

const BUDGET_PRESETS = [5000, 10000, 15000, 25000, 40000]

function toggleValue(current, key, exclusive) {
  if (exclusive && key === exclusive) {
    return current.includes(key) ? [] : [key]
  }
  const withoutExclusive = current.filter((item) => item !== exclusive)
  return withoutExclusive.includes(key)
    ? withoutExclusive.filter((item) => item !== key)
    : [...withoutExclusive, key]
}

export default function Welcome() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { user, profileLoading, firebaseEnabled } = useAuth()
  const saved = readOnboarding()
  const editing = params.get('edit') === '1'
  const nextParam = params.get('next')
  const next = nextParam?.startsWith('/') ? nextParam : '/scan'

  const [step, setStep] = useState(() =>
    !editing && onboardingNeedsTerms() ? STEPS.length - 1 : 0,
  )
  const [gender, setGender] = useState(saved.gender || '')
  const [vibe, setVibe] = useState(saved.vibe || '')
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [termsError, setTermsError] = useState('')
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState(saved.name || '')
  const [goals, setGoals] = useState(saved.goals || [])
  const [ageRange, setAgeRange] = useState(saved.ageRange || '')
  const [skinType, setSkinType] = useState(saved.skinType || '')
  const [budget, setBudget] = useState(saved.budget || '')
  const [usesBrands, setUsesBrands] = useState(
    saved.usesBrands || (saved.brandPreferences?.length ? 'yes' : ''),
  )
  const [brandPreferences, setBrandPreferences] = useState(
    saved.brandPreferences || [],
  )
  const [customBrand, setCustomBrand] = useState(saved.customBrand || '')
  const [customCategories, setCustomCategories] = useState(
    saved.customCategories || [],
  )
  const [irritationTriggers, setIrritationTriggers] = useState(
    saved.irritationTriggers || [],
  )
  const [sensitivities, setSensitivities] = useState(
    saved.sensitivities || [],
  )
  const [otherSensitivity, setOtherSensitivity] = useState(
    saved.otherSensitivity || '',
  )
  const [routineBaseline, setRoutineBaseline] = useState(
    saved.routineBaseline || '',
  )
  const [sunExposure, setSunExposure] = useState(saved.sunExposure || '')
  const [finishPreference, setFinishPreference] = useState(
    saved.finishPreference || '',
  )

  useEffect(() => {
    if (profileLoading) return
    if (!editing && onboardingDone()) {
      navigate(next, { replace: true })
    }
  }, [editing, navigate, next, profileLoading])

  useEffect(() => {
    if (!name && user?.name) setName(user.name)
  }, [name, user?.name])

  useEffect(() => {
    if (profileLoading || editing) return
    if (onboardingNeedsTerms()) {
      setStep(STEPS.length - 1)
    }
  }, [editing, profileLoading])

  useEffect(() => {
    if (profileLoading) return
    const latest = readOnboarding()
    setName((value) => value || latest.name || '')
    setGender((value) => value || latest.gender || '')
    setVibe((value) => value || latest.vibe || '')
    setGoals((value) => (value.length ? value : latest.goals || []))
    setAgeRange((value) => value || latest.ageRange || '')
    setSkinType((value) => value || latest.skinType || '')
    setBudget((value) => value || latest.budget || '')
    setUsesBrands((value) => value || latest.usesBrands || '')
    setBrandPreferences((value) =>
      value.length ? value : latest.brandPreferences || [],
    )
    setCustomBrand((value) => value || latest.customBrand || '')
    setCustomCategories((value) =>
      value.length ? value : latest.customCategories || [],
    )
    setIrritationTriggers((value) =>
      value.length ? value : latest.irritationTriggers || [],
    )
    setSensitivities((value) =>
      value.length ? value : latest.sensitivities || [],
    )
    setOtherSensitivity((value) => value || latest.otherSensitivity || '')
    setRoutineBaseline((value) => value || latest.routineBaseline || '')
    setSunExposure((value) => value || latest.sunExposure || '')
    setFinishPreference((value) => value || latest.finishPreference || '')
  }, [profileLoading])

  function toggleBrand(name) {
    setBrandPreferences((current) => {
      if (current.some((item) => item.brand === name)) {
        return current.filter((item) => item.brand !== name)
      }
      return [...current, { brand: name, categories: [] }]
    })
  }

  function toggleBrandCategory(brand, category) {
    setBrandPreferences((current) =>
      current.map((item) =>
        item.brand === brand
          ? {
              ...item,
              categories: item.categories.includes(category)
                ? item.categories.filter((key) => key !== category)
                : [...item.categories, category],
            }
          : item,
      ),
    )
  }

  function toggleCustomCategory(category) {
    setCustomCategories((current) =>
      current.includes(category)
        ? current.filter((key) => key !== category)
        : [...current, category],
    )
  }

  function selectedBrandPreferences() {
    const list = brandPreferences.filter(
      (item) => item.categories.length > 0,
    )
    if (customBrand.trim() && customCategories.length > 0) {
      list.push({
        brand: customBrand.trim(),
        categories: customCategories,
      })
    }
    return list
  }

  function collectData() {
    return {
      name: name.trim(),
      gender,
      vibe,
      skinTone: saved.skinTone || '',
      goals,
      ageRange,
      skinType,
      budget,
      usesBrands,
      brandPreferences: selectedBrandPreferences(),
      customBrand: customBrand.trim(),
      customCategories,
      irritationTriggers,
      sensitivities,
      otherSensitivity: otherSensitivity.trim(),
      routineBaseline,
      sunExposure,
      finishPreference,
      referralCode: readReferralCode(),
    }
  }

  async function finish() {
    if (!termsAccepted) {
      setTermsError(
        'Tick the box to accept the Terms and Privacy Policy before continuing.',
      )
      return
    }
    if (ageRange === 'Under 18') {
      setTermsError('You must be 18 or older to use SkinRecipe.')
      return
    }
    setSaving(true)
    setTermsError('')
    const data = {
      ...collectData(),
      completedAt: new Date().toISOString(),
      skipped: false,
      termsVersion: LEGAL_VERSION,
      privacyVersion: LEGAL_VERSION,
      termsAccepted: true,
    }
    try {
      if (firebaseEnabled) {
        await saveAccountProfile(
          accountPayloadFromLocal(data, {
            termsVersion: LEGAL_VERSION,
            privacyVersion: LEGAL_VERSION,
            accepted: true,
          }),
        )
      }
      saveOnboarding(data)
      clearReferralCode()
      if (user && data.name) updateDisplayName(data.name)
      navigate(next, { replace: true })
    } catch (error) {
      setTermsError(
        error.message || 'We could not save your acceptance. Try again.',
      )
    } finally {
      setSaving(false)
    }
  }

  function skip() {
    setStep(STEPS.length - 1)
    setTermsError('')
  }

  function advance() {
    if (step < STEPS.length - 1) setStep(step + 1)
    else finish()
  }

  const firstName = name.trim().split(' ')[0]

  if (profileLoading) {
    return (
      <div className="container">
        <div className="page-header">
          <h1>Checking your profile…</h1>
        </div>
      </div>
    )
  }

  return (
    <div className="container onboarding">
      <div className="onboarding-top">
        <span className="status status--scan">Your skin profile</span>
        {step < STEPS.length - 1 && (
          <button type="button" className="inline-link" onClick={skip}>
            Skip questions
          </button>
        )}
      </div>

      <div className="onboarding-card">
        <div className="onboarding-progress">
          <p className="onboarding-progress-label">
            Step {step + 1} of {STEPS.length}
            <span aria-hidden="true"> · </span>
            <strong>{STEPS[step]}</strong>
          </p>
          <div
            className="onboarding-progress-bar"
            role="progressbar"
            aria-label="Profile progress"
            aria-valuemin={1}
            aria-valuemax={STEPS.length}
            aria-valuenow={step + 1}
          >
            {STEPS.map((label, index) => (
              <span
                key={label}
                className={`${index <= step ? 'is-done' : ''}`}
              />
            ))}
          </div>
        </div>

        {step === 0 && (
          <>
            <h1>
              Hey {firstName || 'there'}, let's get to know your skin.
            </h1>
            <p className="onboarding-lede">
              This helps us make your reading and routine more useful. You can
              change it later.
            </p>

            {user?.name && (
              <div className="onboarding-account">
                {user.photoURL ? (
                  <img src={user.photoURL} alt="" referrerPolicy="no-referrer" />
                ) : (
                  <span className="onboarding-avatar">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span>Signed in as {user.name}</span>
              </div>
            )}

            <label className="field">
              <span>What should we call you?</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your first name"
                autoComplete="given-name"
              />
            </label>

            <fieldset className="onboarding-group">
              <legend>How do you describe yourself?</legend>
              <p className="form-hint">Optional, so the routine fits you.</p>
              <div className="chip-grid">
                {GENDERS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`chip${gender === item.value ? ' is-selected' : ''}`}
                    aria-pressed={gender === item.value}
                    onClick={() => setGender(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="onboarding-group">
              <legend>How should we talk to you?</legend>
              <p className="form-hint">
                Optional. This only changes the friendly tone of your feedback.
              </p>
              <div className="chip-grid">
                {VIBES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`chip${vibe === item.value ? ' is-selected' : ''}`}
                    aria-pressed={vibe === item.value}
                    onClick={() => setVibe(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="onboarding-group">
              <legend>How old are you?</legend>
              <p className="form-hint">Optional.</p>
              <div className="chip-grid">
                {AGE_RANGES.map((range) => (
                  <button
                    key={range}
                    type="button"
                    className={`chip${ageRange === range ? ' is-selected' : ''}`}
                    aria-pressed={ageRange === range}
                    onClick={() => setAgeRange(range)}
                  >
                    {range}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="onboarding-group">
              <legend>What do you want to achieve?</legend>
              <p className="form-hint">Pick as many as you like.</p>
              <div className="chip-grid">
                {GOALS.map((goal) => (
                  <button
                    key={goal.key}
                    type="button"
                    className={`chip${goals.includes(goal.key) ? ' is-selected' : ''}`}
                    aria-pressed={goals.includes(goal.key)}
                    onClick={() =>
                      setGoals((current) =>
                        current.includes(goal.key)
                          ? current.filter((item) => item !== goal.key)
                          : [...current, goal.key],
                      )
                    }
                  >
                    {goal.label}
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}

        {step === 1 && (
          <>
            <h1>Your skin and budget.</h1>
            <p className="onboarding-lede">
              We keep the routine inside your budget.
            </p>

            <label className="field">
              <span>Skin type</span>
              <select
                value={skinType}
                onChange={(event) => setSkinType(event.target.value)}
              >
                <option value="">Choose one</option>
                {SKIN_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>What can you spend on products?</span>
              <div className="input-with-prefix">
                <span aria-hidden="true">₦</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="500"
                  placeholder="e.g. 15000"
                  value={budget}
                  onChange={(event) => setBudget(event.target.value)}
                />
              </div>
            </label>
            <div className="chip-grid budget-presets" aria-label="Quick budgets">
              {BUDGET_PRESETS.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  className={`chip${
                    Number(budget) === amount ? ' is-selected' : ''
                  }`}
                  aria-pressed={Number(budget) === amount}
                  onClick={() => setBudget(String(amount))}
                >
                  ₦{amount.toLocaleString('en-NG')}
                </button>
              ))}
            </div>
            <p className="form-hint">
              This is for products only. The ₦2,000 routine fee is separate.
            </p>
          </>
        )}

        {step === 2 && (
          <>
            <h1>Do you already use brands you like?</h1>
            <p className="onboarding-lede">
              We’ll keep what works and fill the gaps.
            </p>
            <div className="chip-grid">
              <button
                type="button"
                className={`chip${usesBrands === 'yes' ? ' is-selected' : ''}`}
                aria-pressed={usesBrands === 'yes'}
                onClick={() => setUsesBrands('yes')}
              >
                Yes, I have brands I like
              </button>
              <button
                type="button"
                className={`chip${usesBrands === 'no' ? ' is-selected' : ''}`}
                aria-pressed={usesBrands === 'no'}
                onClick={() => {
                  setUsesBrands('no')
                  setBrandPreferences([])
                  setCustomBrand('')
                  setCustomCategories([])
                }}
              >
                No, choose for me
              </button>
            </div>

            {usesBrands === 'yes' && (
              <>
                <fieldset className="onboarding-group">
                  <legend>Which brands?</legend>
                  <p className="form-hint">
                    Pick a brand, then the product types you already use.
                  </p>
                  <div className="chip-grid">
                    {CATALOG_BRANDS.map((brand) => (
                      <button
                        key={brand.name}
                        type="button"
                        className={`chip${
                          brandPreferences.some(
                            (item) => item.brand === brand.name,
                          )
                            ? ' is-selected'
                            : ''
                        }`}
                        aria-pressed={brandPreferences.some(
                          (item) => item.brand === brand.name,
                        )}
                        onClick={() => toggleBrand(brand.name)}
                      >
                        {brand.name}
                      </button>
                    ))}
                  </div>

                  {brandPreferences.map((preference) => {
                    const brand = CATALOG_BRANDS.find(
                      (item) => item.name === preference.brand,
                    )
                    if (!brand) return null
                    return (
                      <div className="brand-block" key={preference.brand}>
                        <strong>{preference.brand}</strong>
                        <div className="chip-grid">
                          {BRAND_CATEGORIES.filter((category) =>
                            brand.categories.includes(category.key),
                          ).map((category) => (
                            <button
                              key={category.key}
                              type="button"
                              className={`chip${
                                preference.categories.includes(category.key)
                                  ? ' is-selected'
                                  : ''
                              }`}
                              aria-pressed={preference.categories.includes(
                                category.key,
                              )}
                              onClick={() =>
                                toggleBrandCategory(
                                  preference.brand,
                                  category.key,
                                )
                              }
                            >
                              {category.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </fieldset>

                <fieldset className="onboarding-group">
                  <legend>Other brand</legend>
                  <p className="form-hint">
                    Type a brand we don’t list and pick the product types.
                  </p>
                  <label className="field">
                    <span>Brand name</span>
                    <input
                      value={customBrand}
                      onChange={(event) => setCustomBrand(event.target.value)}
                      placeholder="e.g. a local brand"
                    />
                  </label>
                  {customBrand.trim() && (
                    <div className="chip-grid">
                      {BRAND_CATEGORIES.map((category) => (
                        <button
                          key={category.key}
                          type="button"
                          className={`chip${
                            customCategories.includes(category.key)
                              ? ' is-selected'
                              : ''
                          }`}
                          aria-pressed={customCategories.includes(
                            category.key,
                          )}
                          onClick={() => toggleCustomCategory(category.key)}
                        >
                          {category.label}
                        </button>
                      ))}
                    </div>
                  )}
                </fieldset>
              </>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <h1>Has anything ever irritated your skin?</h1>
            <p className="onboarding-lede">
              Pick anything that has caused itching, burning, peeling or bad
              breakouts.
            </p>
            <div className="chip-grid">
              {IRRITATION_TRIGGERS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`chip${irritationTriggers.includes(item.key) ? ' is-selected' : ''}`}
                  aria-pressed={irritationTriggers.includes(item.key)}
                  onClick={() =>
                    setIrritationTriggers((current) =>
                      toggleValue(
                        current,
                        item.key,
                        'no_known_irritation',
                      ),
                    )
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>

            <fieldset className="onboarding-group">
              <legend>Anything else your skin reacts to?</legend>
              <p className="form-hint">Optional. We’ll add a patch-test note.</p>
              <div className="chip-grid">
                {SENSITIVITIES.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`chip${sensitivities.includes(item.key) ? ' is-selected' : ''}`}
                    aria-pressed={sensitivities.includes(item.key)}
                    onClick={() =>
                      setSensitivities((current) =>
                        toggleValue(current, item.key, 'none'),
                      )
                    }
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <label className="field">
                <span>Other sensitivity or allergy</span>
                <input
                  value={otherSensitivity}
                  onChange={(event) => setOtherSensitivity(event.target.value)}
                  placeholder="e.g. a specific product or ingredient"
                />
              </label>
            </fieldset>
          </>
        )}

        {step === 4 && (
          <>
            <h1>Your daily habits.</h1>
            <p className="onboarding-lede">
              Three quick taps so we start from where you actually are.
            </p>

            <fieldset className="onboarding-group">
              <legend>What does your routine look like now?</legend>
              <div className="chip-grid">
                {ROUTINE_BASELINES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`chip${routineBaseline === item.value ? ' is-selected' : ''}`}
                    aria-pressed={routineBaseline === item.value}
                    onClick={() => setRoutineBaseline(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="onboarding-group">
              <legend>How much sun do you get?</legend>
              <p className="form-hint">This helps us choose the sunscreen.</p>
              <div className="chip-grid">
                {SUN_EXPOSURE.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`chip${sunExposure === item.value ? ' is-selected' : ''}`}
                    aria-pressed={sunExposure === item.value}
                    onClick={() => setSunExposure(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="onboarding-group">
              <legend>How do you like products to feel?</legend>
              <div className="chip-grid">
                {FINISH_PREFERENCES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`chip${finishPreference === item.value ? ' is-selected' : ''}`}
                    aria-pressed={finishPreference === item.value}
                    onClick={() => setFinishPreference(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}

        {step === 5 && (
          <>
            <h1>Before you scan.</h1>
            <p className="onboarding-lede">
              You must be 18 or older. Please accept the Terms and Privacy
              Policy so we can save your profile and start your scan.
            </p>
            <label className="checkbox-row checkbox-row--consent">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(event) => {
                  setTermsAccepted(event.target.checked)
                  if (event.target.checked) setTermsError('')
                }}
              />
              <span>
                I am 18 or older and I agree to the{' '}
                <a
                  href={TERMS_PATH}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-link"
                >
                  Terms of Service
                </a>{' '}
                and{' '}
                <a
                  href={PRIVACY_PATH}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-link"
                >
                  Privacy Policy
                </a>
                .
              </span>
            </label>
            {termsError && (
              <div className="error-panel" role="alert">
                <strong>One more thing</strong>
                <span>{termsError}</span>
              </div>
            )}
          </>
        )}

        <div className="onboarding-actions">
          {step > 0 && (
            <button
              type="button"
              className="button button--secondary"
              onClick={() => setStep(step - 1)}
            >
              Back
            </button>
          )}
          <button
            type="button"
            className="button button--primary"
            onClick={advance}
            disabled={saving}
          >
            {step === STEPS.length - 1
              ? saving
                ? 'Saving…'
                : 'Agree and start my scan'
              : 'Continue'}{' '}
            <ArrowRightIcon />
          </button>
        </div>
      </div>

      <p className="form-hint">
        You can skip this and answer the basics on the scan page instead.
      </p>
    </div>
  )
}
