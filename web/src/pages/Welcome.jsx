import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRightIcon } from '../components/Icons.jsx'
import { updateDisplayName } from '../lib/firebase.js'
import {
  AGE_RANGES,
  GOALS,
  SENSITIVITIES,
  SKIN_TYPES,
} from '../lib/options.js'
import {
  onboardingDone,
  readOnboarding,
  saveOnboarding,
} from '../lib/onboarding.js'
import { useAuth } from '../state/AuthContext.jsx'

const STEPS = ['You', 'Age', 'Skin', 'Sensitivities']

export default function Welcome() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { user } = useAuth()
  const saved = readOnboarding()
  const editing = params.get('edit') === '1'
  const nextParam = params.get('next')
  const next = nextParam?.startsWith('/') ? nextParam : '/scan'

  const [step, setStep] = useState(0)
  const [name, setName] = useState(saved.name || '')
  const [goals, setGoals] = useState(saved.goals || [])
  const [ageRange, setAgeRange] = useState(saved.ageRange || '')
  const [skinType, setSkinType] = useState(saved.skinType || '')
  const [budget, setBudget] = useState(saved.budget || '')
  const [sensitivities, setSensitivities] = useState(
    saved.sensitivities || [],
  )
  const [otherSensitivity, setOtherSensitivity] = useState(
    saved.otherSensitivity || '',
  )

  useEffect(() => {
    if (!editing && onboardingDone()) {
      navigate(next, { replace: true })
    }
  }, [editing, navigate, next])

  useEffect(() => {
    if (!name && user?.name) setName(user.name)
  }, [name, user?.name])

  function toggleGoal(key) {
    setGoals((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    )
  }

  function toggleSensitivity(key) {
    setSensitivities((current) => {
      if (key === 'none') return current.includes('none') ? [] : ['none']
      const withoutNone = current.filter((item) => item !== 'none')
      return withoutNone.includes(key)
        ? withoutNone.filter((item) => item !== key)
        : [...withoutNone, key]
    })
  }

  function finish() {
    const data = {
      name: name.trim(),
      goals,
      ageRange,
      skinType,
      budget,
      sensitivities,
      otherSensitivity: otherSensitivity.trim(),
      completedAt: new Date().toISOString(),
      skipped: false,
    }
    saveOnboarding(data)
    if (user && data.name) updateDisplayName(data.name)
    navigate(next, { replace: true })
  }

  function skip() {
    saveOnboarding({
      ...readOnboarding(),
      name: name.trim(),
      goals,
      ageRange,
      skinType,
      budget,
      sensitivities,
      otherSensitivity: otherSensitivity.trim(),
      skipped: true,
      completedAt: null,
    })
    navigate(next, { replace: true })
  }

  function advance() {
    if (step < STEPS.length - 1) setStep(step + 1)
    else finish()
  }

  const firstName = name.trim().split(' ')[0]

  return (
    <div className="container onboarding">
      <div className="onboarding-top">
        <span className="status status--scan">Your skin profile</span>
        <button type="button" className="inline-link" onClick={skip}>
          Skip for now
        </button>
      </div>

      <div className="onboarding-card">
        <div className="onboarding-progress" aria-hidden="true">
          {STEPS.map((label, index) => (
            <span
              key={label}
              className={`onboarding-progress-step${
                index === step ? ' is-current' : ''
              }${index < step ? ' is-done' : ''}`}
            >
              <span>{index < step ? '✓' : index + 1}</span>
              {label}
            </span>
          ))}
        </div>

        {step === 0 && (
          <>
            <h1>
              Hey {firstName || 'there'} — let’s get to know your skin.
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
              <legend>What do you want to achieve?</legend>
              <p className="form-hint">Pick as many as you like.</p>
              <div className="chip-grid">
                {GOALS.map((goal) => (
                  <button
                    key={goal.key}
                    type="button"
                    className={`chip${goals.includes(goal.key) ? ' is-selected' : ''}`}
                    aria-pressed={goals.includes(goal.key)}
                    onClick={() => toggleGoal(goal.key)}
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
            <h1>How old are you?</h1>
            <p className="onboarding-lede">
              This helps us keep the routine appropriate. It’s optional.
            </p>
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
          </>
        )}

        {step === 2 && (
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
                  placeholder="e.g. 30000"
                  value={budget}
                  onChange={(event) => setBudget(event.target.value)}
                />
              </div>
            </label>
          </>
        )}

        {step === 3 && (
          <>
            <h1>Anything your skin reacts to?</h1>
            <p className="onboarding-lede">
              Optional. We’ll add a patch-test note to your routine.
            </p>
            <div className="chip-grid">
              {SENSITIVITIES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`chip${sensitivities.includes(item.key) ? ' is-selected' : ''}`}
                  aria-pressed={sensitivities.includes(item.key)}
                  onClick={() => toggleSensitivity(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <label className="field">
              <span>Anything else?</span>
              <input
                value={otherSensitivity}
                onChange={(event) => setOtherSensitivity(event.target.value)}
                placeholder="e.g. a specific product or ingredient"
              />
            </label>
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
          >
            {step === STEPS.length - 1 ? 'Start my scan' : 'Continue'}{' '}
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
