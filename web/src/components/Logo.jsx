import { Link } from 'react-router-dom'

export default function Logo() {
  return (
    <Link className="brand" to="/" aria-label="Skin Recipe home">
      <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="var(--accent)" />
        <path
          d="M10 20.5c0 2.5 2.5 4 6 4s6-1.5 6-4-2.5-3-6-4-6-1.5-6-4 2.5-4 6-4 6 1.5 6 4"
          fill="none"
          stroke="var(--accent-ink)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
      <span>Skin Recipe</span>
    </Link>
  )
}
