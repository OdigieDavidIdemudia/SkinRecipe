import { Link } from 'react-router-dom'
import { useTheme } from '../theme.js'
import { useScanModal } from '../state/ScanModalContext.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import { useAuthDialog } from '../state/AuthDialogContext.jsx'
import { MoonIcon, SunIcon } from './Icons.jsx'
import Logo from './Logo.jsx'

export default function SiteHeader() {
  const { theme, toggle } = useTheme()
  const { openScanner } = useScanModal()
  const { user, signOut, firebaseEnabled } = useAuth()
  const { openSignIn } = useAuthDialog()
  const nextTheme = theme === 'light' ? 'dark' : 'light'

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Logo />
        <nav className="nav-links" aria-label="Primary">
          <Link className="nav-link" to="/#how-it-works">
            How it works
          </Link>
          <Link className="nav-link" to="/#limits">
            Limits
          </Link>
          <Link className="nav-link" to="/#faq">
            FAQ
          </Link>
        </nav>
        <div className="header-actions">
          {firebaseEnabled &&
            (user ? (
              <div className="header-account">
                <Link
                  className="header-account-link"
                  to="/recipes"
                  title="My recipes"
                >
                  {user.name || user.email}
                </Link>
                <button
                  type="button"
                  className="header-account-link"
                  onClick={signOut}
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="header-account-link"
                onClick={() => openSignIn()}
              >
                Sign in
              </button>
            ))}
          <button
            type="button"
            className="icon-button"
            onClick={toggle}
            aria-label={`Switch to ${nextTheme} theme`}
            title={`Switch to ${nextTheme} theme`}
          >
            {theme === 'light' ? <MoonIcon /> : <SunIcon />}
          </button>
          <button
            type="button"
            className="button button--primary button--small"
            onClick={(event) => openScanner(event.currentTarget)}
          >
            Scan my skin
          </button>
        </div>
      </div>
    </header>
  )
}
