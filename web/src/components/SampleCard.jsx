import { useEffect, useState } from 'react'
import Meter from './Meter.jsx'
import { MoonIcon, SunIcon } from './Icons.jsx'

const PERIODS = {
  day: {
    label: 'Morning forecast',
    headline: 'Oily T-zone, calm cheeks.',
    note: 'Mild dark spots · shine 42 / 100',
    report:
      'Your T-zone is carrying the shine today. The cheeks are calmer, and the dark spots are mild.',
    actions: [
      {
        title: 'Cleanse gently',
        why: 'Start without stripping your barrier.',
      },
      {
        title: 'Hydrate lightly',
        why: 'Light layers suit an oily T-zone.',
      },
      {
        title: 'Protect with SPF 50+',
        why: 'This is the step that protects your progress.',
      },
    ],
  },
  night: {
    label: 'Night forecast',
    headline: 'Calm, with a little shine.',
    note: 'Keep the routine gentle tonight.',
    report:
      'The shine has settled a little. Keep tonight gentle and let the barrier recover while you sleep.',
    actions: [
      {
        title: 'Cleanse the day off',
        why: 'Clear sunscreen and oil without scrubbing.',
      },
      {
        title: 'Treat with azelaic acid',
        why: 'Targets dark spots and breakouts gently.',
      },
      {
        title: 'Seal in moisture',
        why: 'Locks in hydration while you sleep.',
      },
    ],
  },
}

const FINDINGS = [
  { label: 'Pores', value: 'Moderate' },
  { label: 'T-zone shine', value: '42 / 100' },
  { label: 'Dark spots', value: 'Mild · left cheek' },
]

export default function SampleCard() {
  const [filled, setFilled] = useState(false)
  const [period, setPeriod] = useState('day')
  const [displayed, setDisplayed] = useState('day')
  const [fading, setFading] = useState(false)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setFilled(true), 140)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (paused) return undefined
    if (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return undefined
    }
    const timer = window.setInterval(() => {
      setPeriod((current) => (current === 'day' ? 'night' : 'day'))
    }, 7000)
    return () => window.clearInterval(timer)
  }, [paused])

  useEffect(() => {
    if (period === displayed) return undefined
    setFading(true)
    const timer = window.setTimeout(() => {
      setDisplayed(period)
      setFading(false)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [period, displayed])

  const current = PERIODS[displayed]

  function choosePeriod(next) {
    setPeriod(next)
    setPaused(true)
  }

  return (
    <div
      className="sample-card sample-card--weather"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="sample-top">
        <span className="sample-kicker">Example reading</span>
        <span className="status status--sample">Example</span>
      </div>

      <div
        className={`sample-weather sample-period-content is-${displayed}${
          fading ? ' is-fading' : ''
        }`}
      >
        <div className="sample-weather-icon" aria-hidden="true">
          {displayed === 'day' ? <SunIcon /> : <MoonIcon />}
        </div>
        <div className="sample-weather-copy">
          <span>{current.label}</span>
          <strong>{current.headline}</strong>
          <small>{current.note}</small>
        </div>
      </div>

      <div className="sample-readout">
        <div className="sample-score">
          <span className="score-number">64</span>
          <span className="score-unit">/ 100 smoothness</span>
        </div>
        <Meter value={filled ? 64 : 0} label="Sample texture score" />
        <p
          className={`sample-report sample-period-content${
            fading ? ' is-fading' : ''
          }`}
        >
          {current.report}
        </p>
        <ul className="sample-findings">
          {FINDINGS.map((finding) => (
            <li key={finding.label}>
              <span>{finding.label}</span>
              <strong>{finding.value}</strong>
            </li>
          ))}
        </ul>
      </div>

      <div className="sample-period-head">
        <div className="sample-period-switch" role="group" aria-label="Routine">
          <span
            className={`sample-period-thumb${
              period === 'night' ? ' is-night' : ''
            }`}
            aria-hidden="true"
          />
          {['day', 'night'].map((value) => (
            <button
              key={value}
              type="button"
              className={`sample-period-button${
                period === value ? ' is-active' : ''
              }`}
              aria-pressed={period === value}
              onClick={() => choosePeriod(value)}
            >
              {value === 'day' ? 'Day' : 'Night'}
            </button>
          ))}
        </div>
      </div>

      <ul
        className={`sample-actions sample-period-content${
          fading ? ' is-fading' : ''
        }`}
        key={displayed}
      >
        {current.actions.map((action, index) => (
          <li key={action.title}>
            <span className="sample-action-number">{index + 1}</span>
            <div>
              <strong>{action.title}</strong>
              <p>{action.why}</p>
            </div>
          </li>
        ))}
      </ul>

      <p className="sample-foot sample-foot--note">
        Example only. Your scan sets the real routine.
      </p>
    </div>
  )
}
