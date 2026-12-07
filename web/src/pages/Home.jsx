import { Link } from 'react-router-dom'
import SampleCard from '../components/SampleCard.jsx'
import { ArrowRightIcon } from '../components/Icons.jsx'
import { useScanModal } from '../state/ScanModalContext.jsx'

export default function Home() {
  const { openScanner } = useScanModal()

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
            <p className="hero-price">
              <span>
                Scan <strong>free</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Recipe <strong>₦2,000</strong>
              </span>
            </p>
            <p className="hero-promo hero-promo--referral">
              <span className="hero-promo-tag">Update</span>
              The free recipe promo has ended.{' '}
              <strong>Referrals are live:</strong> invite 6 friends for a free
              recipe. <Link to="/recipes#referrals">See how</Link>
            </p>
            <p className="hero-note">
              Sign in to scan. Your photos are deleted after the scan.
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
        <div className="container">
          <div className="narrow-copy">
            <h2 id="problem-title">
              Most routines are built for someone else.
            </h2>
            <p className="section-lede">
              A product list from another country ignores what is in stock
              here, what it costs in naira, and what your skin needs. We start
              with you.
            </p>
          </div>
          <ul className="problem-list">
            <li>
              <strong>Priced in dollars and pounds.</strong>
              <span>
                You find out the real naira cost at the till. Every product in
                your recipe shows its naira price.
              </span>
            </li>
            <li>
              <strong>Not sold here.</strong>
              <span>
                The serum everyone recommends is out of stock or only on
                import sites. We pick from products sold in Nigeria.
              </span>
            </li>
            <li>
              <strong>Too many steps.</strong>
              <span>
                A 10-step routine on a 3-step budget. Cleanser and moisturizer
                come first. Sunscreen is the next add-on when it fits, then a
                targeted step.
              </span>
            </li>
          </ul>
        </div>
      </section>

      <section
        className="section"
        id="how-it-works"
        aria-labelledby="how-title"
      >
        <div className="container">
          <div className="hiw">
            <div className="hiw-intro">
              <h2 id="how-title">How it works</h2>
              <p>Three quick steps. No endless questionnaire.</p>
              <button
                type="button"
                className="button button--primary"
                onClick={(event) => openScanner(event.currentTarget)}
              >
                Scan my skin <ArrowRightIcon />
              </button>
            </div>
            <ol className="hiw-steps">
              <li className="hiw-step">
                <span className="hiw-number" aria-hidden="true">
                  1
                </span>
                <div className="hiw-body">
                  <h3>Tell us your skin and budget</h3>
                  <p>
                    Pick your skin type and concerns, then set a naira budget.
                    The routine stays inside what you can spend.
                  </p>
                  <ul className="hiw-chips" aria-label="You choose">
                    <li>Skin type</li>
                    <li>Concerns</li>
                    <li>Budget in ₦</li>
                  </ul>
                </div>
              </li>
              <li className="hiw-step">
                <span className="hiw-number" aria-hidden="true">
                  2
                </span>
                <div className="hiw-body">
                  <h3>Take 3 quick photos</h3>
                  <p>
                    Front, then turn left, then turn right. We check the angle
                    before each photo, so you are not guessing. The photos are
                    deleted after the scan.
                  </p>
                  <ul className="hiw-chips" aria-label="Photos">
                    <li>Front</li>
                    <li>Left</li>
                    <li>Right</li>
                  </ul>
                </div>
              </li>
              <li className="hiw-step">
                <span className="hiw-number" aria-hidden="true">
                  3
                </span>
                <div className="hiw-body">
                  <h3>Get your free scan, then unlock your recipe</h3>
                  <p>
                    Your scan is free. Unlocking adds the real products, the
                    naira prices and your morning and night plan.
                  </p>
                  <ul className="hiw-chips" aria-label="Price">
                    <li>
                      Scan <strong>free</strong>
                    </li>
                    <li>
                      Recipe <strong>₦2,000</strong>
                    </li>
                  </ul>
                </div>
              </li>
            </ol>
          </div>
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
          <div className="faq-layout">
          <div className="faq-intro">
            <h2 id="faq-title">Common questions</h2>
            <p>
              Still unsure? The scan is free, so you can see it before you pay
              for anything.
            </p>
            <button
              type="button"
              className="button button--secondary"
              onClick={(event) => openScanner(event.currentTarget)}
            >
              Try a free scan
            </button>
          </div>
          <div className="faq">
            <details>
              <summary>Does it work on dark skin?</summary>
              <p>
                Yes. The reading is built for light, medium and deep skin, and
                you can correct the tone if it reads it wrong. Even, front-facing
                daylight matters more than your skin tone.
              </p>
            </details>
            <details>
              <summary>Is it for men too?</summary>
              <p>
                Yes. Anyone can scan. The routine follows your skin, your
                concerns and your budget.
              </p>
            </details>
            <details>
              <summary>How long does it take?</summary>
              <p>
                A few minutes. Answer some short questions, then take 3 photos.
                Your reading shows straight after.
              </p>
            </details>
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
                paid separately. Referral rewards can unlock a recipe free.
              </p>
            </details>
            <details>
              <summary>Do I need an account?</summary>
              <p>
                You need an account to scan, so your profile and recipe history
                stay with you. Your scan is free; the recipe is ₦2,000, unless
                a referral reward unlocks it.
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
                them anywhere; the recipe is yours to keep. Where we show a Buy
                link, it goes to Jumia. Some links are official brand stores and
                some are checked marketplace sellers, so check the seller and
                the NAFDAC number on the pack.
              </p>
            </details>
            <details>
              <summary>Is payment safe?</summary>
              <p>
                Payment runs on Paystack. You pay on Paystack’s own page, so
                SkinRecipe never sees your card details.
              </p>
            </details>
            <details>
              <summary>How do referral rewards work?</summary>
              <p>
                Share your link from My recipes. A friend who opens it before
                signing up gets 10% off their first unlock. When friends finish
                their first scan, you earn rewards: ₦500 off at 2 friends,
                ₦1,000 off at 4, and a free recipe at 6.
              </p>
            </details>
          </div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="final-cta-title">
        <div className="container">
          <div className="final-cta">
            <div>
              <h2 id="final-cta-title">Start your skin reading.</h2>
              <p>
                Scan free before you unlock anything. The recipe is ₦2,000.
              </p>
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
