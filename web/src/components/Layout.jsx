import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import SiteFooter from './SiteFooter.jsx'
import SiteHeader from './SiteHeader.jsx'
import InstallPrompt from './InstallPrompt.jsx'
import useOnline from '../useOnline.js'

export default function Layout() {
  const { pathname, hash } = useLocation()
  const online = useOnline()
  const hideFooter =
    pathname.startsWith('/recipe') || pathname.startsWith('/welcome')

  useEffect(() => {
    if (hash) {
      const element = document.getElementById(hash.slice(1))
      if (element) {
        element.scrollIntoView()
        return
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname, hash])

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <SiteHeader />
      {!online && (
        <div className="offline-banner" role="status">
          You are offline. The scan needs a connection.
        </div>
      )}
      <main id="main-content">
        <Outlet />
      </main>
      {!hideFooter && <SiteFooter />}
      <InstallPrompt />
    </>
  )
}
