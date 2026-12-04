import { Link } from 'react-router-dom'

export default function Logo() {
  return (
    <Link className="brand" to="/" aria-label="SkinRecipe home">
      <img
        className="brand-mark"
        src="/brand-mark.png"
        alt=""
        width="34"
        height="34"
      />
      <span className="brand-name">SkinRecipe</span>
    </Link>
  )
}
