import { CheckIcon } from './Icons.jsx'
import { formatNaira } from '../lib/format.js'

const MIN_BUDGET = 0
const MAX_BUDGET = 100000

const FALLBACK_SLOTS = [
  { key: 'cleanser', label: 'Cleanser', required: true, covered: false },
  { key: 'moisturizer', label: 'Moisturizer', required: true, covered: false },
  { key: 'sunscreen', label: 'Sunscreen', required: true, covered: false },
  { key: 'treatment', label: 'Targeted step', required: false, covered: false },
]

function position(value) {
  const clamped = Math.min(MAX_BUDGET, Math.max(MIN_BUDGET, Number(value)))
  return ((clamped - MIN_BUDGET) / (MAX_BUDGET - MIN_BUDGET)) * 100
}

export default function BudgetRail({
  budget,
  onBudgetChange,
  result,
  loading,
  error,
  onRetry,
}) {
  const slots = result?.slots ?? FALLBACK_SLOTS
  const budgetPct = position(budget)
  const minimumPct =
    result?.minimum_viable_ngn != null
      ? position(result.minimum_viable_ngn)
      : null
  const treatmentPct =
    result?.treatment_threshold_ngn != null
      ? position(result.treatment_threshold_ngn)
      : null

  function slotStatus(slot) {
    if (!result) return loading ? 'Checking…' : '—'
    if (slot.required) {
      if (slot.covered) return 'Covered'
      if (result.starter && result.missing_slots?.includes(slot.key)) {
        return 'Add next'
      }
      return 'Not yet'
    }
    if (!result.feasible) return 'Not yet'
    if (result.treatment_included) return 'Included'
    if (result.treatment_gap_ngn) {
      return `Add ${formatNaira(result.treatment_gap_ngn)}`
    }
    return 'No match'
  }

  const statusMessage = loading
    ? 'Checking what fits…'
    : error
      ? 'We could not check this budget.'
      : result?.message || 'Drag the budget to see what fits.'

  const statusTone =
    result && !result.feasible
      ? 'budget-status--tight'
      : result
        ? 'budget-status--ok'
        : ''
  const starterGap =
    result?.starter && result.full_minimum_ngn != null
      ? Math.max(0, result.full_minimum_ngn - budget)
      : null

  return (
    <section className="budget-rail" aria-labelledby="budget-title">
      <div className="budget-head">
        <div>
          <h2 id="budget-title">What can you spend?</h2>
          <p>We keep the routine inside this number.</p>
        </div>
        <p className="budget-amount">
          {result?.starter && (
            <span className="budget-starter-badge">Starter</span>
          )}
          {formatNaira(budget) || '₦0'}
        </p>
      </div>

      <div className="budget-rail-control">
        <div className="budget-rail-track" aria-hidden="true">
          <div
            className="budget-rail-fill"
            style={{ width: `${budgetPct}%` }}
          />
        </div>
        {minimumPct !== null && (
          <span
            className="budget-marker budget-marker--min"
            style={{ left: `${minimumPct}%` }}
            aria-hidden="true"
          />
        )}
        {treatmentPct !== null && (
          <span
            className="budget-marker budget-marker--treatment"
            style={{ left: `${treatmentPct}%` }}
            aria-hidden="true"
          />
        )}
        <input
          className="budget-range"
          type="range"
          min={MIN_BUDGET}
          max={MAX_BUDGET}
          step={1000}
          value={budget}
          onChange={(event) => onBudgetChange(Number(event.target.value))}
          aria-label="Budget in naira"
          aria-valuetext={formatNaira(budget) || `${budget} naira`}
        />
      </div>

      <div className="budget-rail-labels" aria-hidden="true">
        <span>₦0</span>
        <span>₦100k</span>
      </div>

      <div className="budget-legend" aria-hidden="true">
        {minimumPct !== null && (
          <span>
            <i className="budget-key budget-key--min" />{' '}
            {result.starter ? 'Starter from' : 'Routine from'}{' '}
            {formatNaira(result.minimum_viable_ngn)}
          </span>
        )}
        {treatmentPct !== null && (
          <span>
            <i className="budget-key budget-key--treatment" /> Targeted step
            from {formatNaira(result.treatment_threshold_ngn)}
          </span>
        )}
      </div>

      <p
        className={`budget-status ${statusTone}`}
        role="status"
        aria-live="polite"
      >
        {statusMessage}
      </p>

      {starterGap !== null && (
        <p className="budget-starter-gap">
          The full routine with SPF starts at{' '}
          {formatNaira(result.full_minimum_ngn)}. Add{' '}
          {formatNaira(starterGap)} when you can.
        </p>
      )}

      {error && (
        <div className="error-panel" role="alert">
          <strong>Budget check failed</strong>
          <span>{error}</span>
          <button
            type="button"
            className="button button--secondary"
            onClick={onRetry}
          >
            Try again
          </button>
        </div>
      )}

      <ul className="budget-slots">
        {slots.map((slot) => (
          <li
            key={slot.key}
            className={`budget-slot${slot.covered ? ' budget-slot--covered' : ''}`}
          >
            <span className="budget-slot-label">
              {slot.label}
              {!slot.required && (
                <span className="budget-slot-optional"> optional</span>
              )}
            </span>
            <span className="budget-slot-status">
              {slot.covered && <CheckIcon />}
              {slotStatus(slot)}
            </span>
          </li>
        ))}
      </ul>

      {result?.feasible && result?.payable_total_ngn != null && (
        <p className="budget-payable">
          Products {formatNaira(result.payable_total_ngn)} + recipe{' '}
          {formatNaira(result.recipe_fee_ngn)} ={' '}
          <strong>{formatNaira(result.due_today_ngn)}</strong> to start.
        </p>
      )}

      <p className="budget-note">
        Prices are a guide. The recipe fee is separate.
      </p>
    </section>
  )
}
