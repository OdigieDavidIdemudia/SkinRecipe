const SOURCES = [
  {
    label: 'AAD: Acne',
    href: 'https://www.aad.org/public/diseases/acne',
  },
  {
    label: 'AAD: Dark spots',
    href: 'https://www.aad.org/public/everyday-care/skin-care-secrets/routine/fade-dark-spots',
  },
  {
    label: 'NHS: Acne',
    href: 'https://www.nhs.uk/conditions/acne/',
  },
]

export default function GuidanceLinks({ note }) {
  return (
    <div className="guidance-links">
      <p>{note || 'Based on public guidance from the AAD and the NHS.'}</p>
      <p className="guidance-links-warn">
        If something is spreading, painful or changing, see a dermatologist.
      </p>
      <ul>
        {SOURCES.map((source) => (
          <li key={source.href}>
            <a href={source.href} target="_blank" rel="noreferrer">
              {source.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
