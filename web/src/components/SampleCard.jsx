import { useEffect, useState } from 'react'
import { useScanModal } from '../state/ScanModalContext.jsx'
import Meter from './Meter.jsx'
import {
  ArrowRightIcon,
  MoonIcon,
  ReplayIcon,
  SunIcon,
} from './Icons.jsx'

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
  const { openScanner } = useScanModal()
  const [run, setRun] = useState(0)
  const [filled, setFilled] = useState(false)
  const [period, setPeriod] = useState('day')
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    setFilled(false)
    const timer = window.setTimeout(() => setFilled(true), 140)
    return () => window.clearTimeout(timer)
  }, [run])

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
    }, 6000)
    return () => window.clearInterval(timer)
  }, [paused])

  const current = PERIODS[period]

  function choosePeriod(next) {
    setPeriod(next)
    setPaused(true)
  }

  function replay() {
    setPeriod('day')
    setPaused(false)
    setRun((value) => value + 1)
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

      <div className={`sample-weather is-${period}`}>
        <div className="sample-weather-icon" aria-hidden="true">
          {period === 'day' ? <SunIcon /> : <MoonIcon />}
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
        <p className="sample-report">{current.report}</p>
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
        <span className="sample-auto">{paused ? 'Paused' : 'Auto'}</span>
      </div>

      <ul className="sample-actions" key={period}>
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

      <button
        type="button"
        className="button button--primary sample-cta"
        onClick={(event) => openScanner(event.currentTarget)}
      >
        Scan my skin <ArrowRightIcon />
      </button>

      <div className="sample-footer">
        <p className="sample-foot">
          Example only. Your scan sets the real routine.
        </p>
        <button
          type="button"
          className="icon-button"
          onClick={replay}
          aria-label="Replay the sample reading"
          title="Replay the sample reading"
        >
          <ReplayIcon />
        </button>
      </div>
    </div>
  )
}
