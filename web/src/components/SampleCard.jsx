import { useEffect, useState } from 'react'
import heroRoutine from '../data/heroRoutine.json'
import { formatNaira } from '../lib/format.js'
import Meter from './Meter.jsx'
import { ReplayIcon } from './Icons.jsx'

const METRICS = [
  { label: 'Pores', value: 'Moderate' },
  { label: 'T-zone shine', value: '42 / 100' },
  { label: 'Dark spots', value: 'Mild · left cheek' },
]

const TABS = [
  { id: 'day', label: 'Day' },
  { id: 'night', label: 'Night' },
]

export default function SampleCard() {
  const [run, setRun] = useState(0)
  const [filled, setFilled] = useState(false)
  const [active, setActive] = useState(-1)
  const [mode, setMode] = useState('day')

  useEffect(() => {
    setFilled(false)
    setActive(-1)
    const timers = []

    timers.push(window.setTimeout(() => setFilled(true), 140))
    METRICS.forEach((_, index) => {
      timers.push(
        window.setTimeout(() => setActive(index), 320 + index * 340),
      )
    })
    timers.push(
      window.setTimeout(() => setActive(-1), 320 + METRICS.length * 340),
    )

    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [run])

  const routine = heroRoutine[mode]
  const total = routine.steps.reduce((sum, step) => sum + step.price, 0)

  function replay() {
    setMode('day')
    setRun((current) => current + 1)
  }

  return (
    <div className="sample-card">
      <div className="sample-top">
        <span className="sample-kicker">Example reading</span>
        <span className="status status--sample">Example</span>
      </div>

      <p className="sample-label">Smoothness</p>
      <div className="sample-score">
        <span className="score-number">64</span>
        <span className="score-unit">/ 100</span>
      </div>
      <Meter value={filled ? 64 : 0} label="Sample texture score" />

      <div className="sample-meter-note">
        An example of the reading and routine you’ll get.
      </div>

      <dl className="sample-metrics">
        {METRICS.map((metric, index) => (
          <div
            key={metric.label}
            className={`sample-metric${
              active === index ? ' sample-metric--active' : ''
            }`}
          >
            <dt>{metric.label}</dt>
            <dd>{metric.value}</dd>
          </div>
        ))}
      </dl>

      <div
        className="sample-tabs"
        role="tablist"
        aria-label="Example routine"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mode === tab.id}
            className={`sample-tab${mode === tab.id ? ' is-active' : ''}`}
            onClick={() => setMode(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        className="sample-routine-panel"
        role="tabpanel"
        aria-label={`${routine.label} routine`}
      >
        <ul className="sample-steps">
          {routine.steps.map((step) => (
            <li className="sample-step" key={`${mode}-${step.step}`}>
              <img
                className="sample-step-image"
                src={step.image}
                alt=""
                loading="eager"
                referrerPolicy="no-referrer"
              />
              <div className="sample-step-body">
                <span className="sample-step-label">{step.step}</span>
                <strong>{step.product}</strong>
                <span className="sample-step-meta">
                  {step.brand} · {step.frequency}
                </span>
              </div>
              <span className="sample-step-price">
                {formatNaira(step.price)}
              </span>
            </li>
          ))}
        </ul>
        <div className="sample-routine-total">
          <span>{routine.label} basket</span>
          <strong>{formatNaira(total)}</strong>
        </div>
      </div>

      <div className="sample-footer">
        <p className="sample-foot">
          Example products and indicative prices. Your routine is matched to
          your scan and budget.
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
