import { useEffect, useState } from 'react'
import Meter from './Meter.jsx'
import { ReplayIcon } from './Icons.jsx'

const METRICS = [
  { label: 'Pores', value: 'Moderate' },
  { label: 'T-zone shine', value: '42 / 100' },
  { label: 'Cheek shine', value: '31 / 100' },
  { label: 'Dark spots', value: 'Mild · left cheek' },
]

export default function SampleCard() {
  const [run, setRun] = useState(0)
  const [filled, setFilled] = useState(false)
  const [active, setActive] = useState(-1)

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

      <div className="sample-footer">
        <p className="sample-foot">
          An example of the reading you’ll get.
        </p>
        <button
          type="button"
          className="icon-button"
          onClick={() => setRun((current) => current + 1)}
          aria-label="Replay the sample reading"
          title="Replay the sample reading"
        >
          <ReplayIcon />
        </button>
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
    </div>
  )
}
