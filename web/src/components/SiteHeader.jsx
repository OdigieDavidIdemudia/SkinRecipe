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
  const accountLabel = user?.name || user?.email || 'Account'
  const accountInitial = accountLabel.trim().slice(0, 1).toUpperCase() || '?'

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Logo />
        <nav className="nav-links" aria-label="Primary">
          <Link className="nav-link nav-link--main" to="/#how-it-works">
            How it works
          </Link>
          <Link className="nav-link nav-link--main" to="/#limits">
            Limits
          </Link>
          <Link className="nav-link nav-link--main" to="/#faq">
            FAQ
          </Link>
          {firebaseEnabled && (
            <div className="nav-auth">
              {user ? (
                <>
                  <Link
                    className="nav-link nav-auth-name"
                    to="/recipes"
                    title="My recipes"
                  >
                    {user.name || user.email}
                  </Link>
                  <Link
                    className="nav-auth-avatar"
                    to="/recipes"
                    title="My recipes"
                    aria-label="My recipes"
                  >
                    {accountInitial}
                  </Link>
                  <button
                    type="button"
                    className="nav-link nav-auth-action"
                    onClick={signOut}
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="nav-link nav-auth-action"
                  onClick={() => openSignIn()}
                >
                  Sign in
                </button>
              )}
            </div>
          )}
        </nav>
        <div className="header-actions">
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
            aria-label="Scan my skin"
          >
            <span className="scan-label-full">Scan my skin</span>
            <span className="scan-label-short">Scan</span>
          </button>
        </div>
      </div>
    </header>
  )
}
