import { useEffect, useState } from 'react'
import SampleCard from '../components/SampleCard.jsx'
import { getPromo } from '../api.js'
import { ArrowRightIcon } from '../components/Icons.jsx'
import { useScanModal } from '../state/ScanModalContext.jsx'

export default function Home() {
  const { openScanner } = useScanModal()
  const [promo, setPromo] = useState(null)

  useEffect(() => {
    let active = true
    getPromo()
      .then((data) => {
        if (active) setPromo(data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <h1>Skin, read in daylight.</h1>
            <p className="lede">
              A free skin reading and a routine that fits your skin, your budget
              and what is actually in stock in Nigeria.
            </p>
            <div className="hero-actions">
              <button
                type="button"
                className="button button--primary"
                onClick={(event) => openScanner(event.currentTarget)}
              >
                Scan my skin <ArrowRightIcon />
              </button>
              <a className="button button--secondary" href="#how-it-works">
                See how it works
              </a>
            </div>
            {promo?.remaining > 0 && (
              <p className="hero-promo">
                <strong>{promo.remaining}</strong> free launch recipes left
              </p>
            )}
            <p className="hero-note">
              No account needed. Your photos are deleted after the scan.
            </p>
          </div>
          <div className="hero-visual">
            <div className="hero-art" aria-hidden="true">
              <div className="hero-sun" />
              <div className="hero-rule" />
              <span className="hero-art-label">Daylight / 01</span>
            </div>
            <SampleCard />
          </div>
        </div>
      </section>

      <section className="section" id="problem" aria-labelledby="problem-title">
        <div className="container narrow-copy">
          <h2 id="problem-title">Most routines are built for someone else.</h2>
          <p className="section-lede">
            A product list from another country ignores what is in stock here,
            what it costs in naira, and what your skin needs. We start with you.
          </p>
        </div>
      </section>

      <section
        className="section"
        id="how-it-works"
        aria-labelledby="how-title"
      >
        <div className="container">
          <div className="section-head">
            <h2 id="how-title">How it works</h2>
            <p>Three quick steps. No endless questionnaire.</p>
          </div>
          <ol className="steps">
            <li className="step">
              <span className="step-number">Step 1</span>
              <h3>Tell us your skin and budget</h3>
              <p>
                Pick your skin type and concerns, then set a naira budget. The
                routine stays inside what you can spend.
              </p>
            </li>
            <li className="step">
              <span className="step-number">Step 2</span>
              <h3>Take a quick scan</h3>
              <p>
                Follow the prompts for each angle. We check the angle before
                taking the photo, so you are not guessing.
              </p>
            </li>
            <li className="step">
              <span className="step-number">Step 3</span>
              <h3>See your free reading, then unlock</h3>
              <p>
                Your reading is free. Unlocking adds the real products and your
                morning and night plan.
              </p>
            </li>
          </ol>
        </div>
      </section>

      <section className="section" id="limits" aria-labelledby="limits-title">
        <div className="container">
          <div className="limits-panel">
            <div>
              <h2 id="limits-title">What this cannot do</h2>
              <p className="section-lede">
                A cosmetic reading, not a medical one.
              </p>
            </div>
            <ul className="limits-list">
              <li>
                <strong>It is not a diagnosis.</strong> It reads visible
                texture, shine and colour. It does not diagnose or treat a skin
                condition.
              </li>
              <li>
                <strong>It cannot see what the photo misses.</strong> Makeup,
                filters, glare and low light change the reading.
              </li>
              <li>
                <strong>It cannot replace a dermatologist.</strong> For
                persistent, painful or spreading concerns, see a qualified
                professional.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="section" id="faq" aria-labelledby="faq-title">
        <div className="container">
          <div className="section-head">
            <h2 id="faq-title">Common questions</h2>
          </div>
          <div className="faq">
            <details>
              <summary>Is this a skin diagnosis?</summary>
              <p>
                No. It is a cosmetic reading of visible texture, shine and
                colour. It does not diagnose or treat a condition.
              </p>
            </details>
            <details>
              <summary>What does ₦2,000 unlock?</summary>
              <p>
                Your morning and night routine with real named products,
                application steps, a results window and prices. The products are
                paid separately. The first 25 launch recipes are free — one
                per new account.
              </p>
            </details>
            <details>
              <summary>Do I need an account?</summary>
              <p>
                You need an account to scan, so your profile and recipe history
                stay with you. Your skin reading is free; the routine is free
                for one launch recipe per new account, then ₦2,000 to unlock.
              </p>
            </details>
            <details>
              <summary>What happens to my photos?</summary>
              <p>
                They are deleted right after the scan. We keep your reading, not
                the photos.
              </p>
            </details>
            <details>
              <summary>Can I buy the products elsewhere?</summary>
              <p>
                Yes. The recipe names the products and the price. You can shop
                them anywhere; the recipe is yours to keep.
              </p>
            </details>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="final-cta-title">
        <div className="container">
          <div className="final-cta">
            <div>
              <h2 id="final-cta-title">Start your skin reading.</h2>
              <p>See your free reading before you unlock anything.</p>
            </div>
            <button
              type="button"
              className="button button--primary"
              onClick={(event) => openScanner(event.currentTarget)}
            >
              Scan my skin <ArrowRightIcon />
            </button>
          </div>
        </div>
      </section>
    </>
  )
}
