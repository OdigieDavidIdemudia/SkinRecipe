import { Link } from 'react-router-dom'
import Logo from './Logo.jsx'

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Logo />
            <p>
              A free skin scan and a budget-fit routine from in-stock Nigerian
              partners.
            </p>
          </div>
          <div className="footer-group">
            <h3>Product</h3>
            <ul>
              <li>
                <Link to="/#how-it-works">How it works</Link>
              </li>
              <li>
                <Link to="/#limits">Limits</Link>
              </li>
              <li>
                <Link to="/#faq">FAQ</Link>
              </li>
            </ul>
          </div>
          <div className="footer-group">
            <h3>Legal</h3>
            <ul>
              <li>
                <Link to="/legal#privacy">Privacy</Link>
              </li>
              <li>
                <Link to="/legal#terms">Terms</Link>
              </li>
              <li>
                <Link to="/legal#data">Your data</Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 Skin Recipe</span>
          <span>Operator details pending. This build is not launched.</span>
        </div>
      </div>
    </footer>
  )
}
