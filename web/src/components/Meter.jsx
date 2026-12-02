export default function Meter({ value, label, tone = 'accent' }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0))
  const fillClass =
    tone === 'warning'
      ? 'meter__fill meter__fill--warning'
      : tone === 'blocker'
        ? 'meter__fill meter__fill--blocker'
        : 'meter__fill'

  return (
    <div
      className="meter"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      aria-valuetext={`${Math.round(clamped)} out of 100`}
    >
      <div className={fillClass} style={{ width: `${clamped}%` }} />
    </div>
  )
}
