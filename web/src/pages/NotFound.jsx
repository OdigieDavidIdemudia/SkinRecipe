import { Link } from 'react-router-dom'
import { ArrowRightIcon } from '../components/Icons.jsx'

export default function NotFound() {
  return (
    <div className="container">
      <div className="page-header">
        <h1>Page not found</h1>
        <p>
          The page may have moved, or the link may be wrong. The scan and the
          home page are still here.
        </p>
      </div>
      <Link className="button button--primary" to="/">
        Go to the home page <ArrowRightIcon />
      </Link>
    </div>
  )
}
