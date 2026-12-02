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
              A free three-angle reading of texture, pores, shine and dark
              spots. ₦1,500 unlocks a morning and evening routine built from
              in-stock Nigerian partners, inside your budget.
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
            <p className="hero-note">
              No account needed to read your skin. The three photos are deleted
              after scoring.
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
            what it costs in naira, and what your skin actually needs. You are
            left matching a screenshot to a shelf.
          </p>
          <p>
            Skin Recipe starts with your photo, your concerns and your budget.
            Then it builds one routine you can buy this week, with the steps in
            the order you apply them.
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
            <h2 id="how-title">Three steps, one routine</h2>
            <p>No questionnaire that ends in a shopping list you cannot use.</p>
          </div>
          <ol className="steps">
            <li className="step">
              <span className="step-number">Step 1</span>
              <h3>Tell us your skin and budget</h3>
              <p>
                Pick your skin type and concerns, and set a naira budget. The
                routine will stay inside what you can spend.
              </p>
            </li>
            <li className="step">
              <span className="step-number">Step 2</span>
              <h3>Take three quick angles</h3>
              <p>
                Look straight, then turn left and right. We check the light and
                sharpness before scoring, and ask for a retake instead of
                guessing.
              </p>
            </li>
            <li className="step">
              <span className="step-number">Step 3</span>
              <h3>See the free reading, then unlock</h3>
              <p>
                Texture, pores, shine and dark spots are free. ₦1,500 unlocks
                the products, morning and night steps, and the results window.
              </p>
            </li>
          </ol>
        </div>
      </section>

      <section
        className="section"
        id="capabilities"
        aria-labelledby="capabilities-title"
      >
        <div className="container">
          <div className="section-head">
            <h2 id="capabilities-title">What you can do</h2>
            <p>The scan is the start. The routine is the part you can act on.</p>
          </div>
          <ul className="capability-list">
            <li className="capability">
              <h3>See what fits your budget</h3>
              <p>
                Move the budget and watch the routine re-form. Required steps
                come first; a treatment is added only if it fits.
              </p>
            </li>
            <li className="capability">
              <h3>Get AM and PM steps</h3>
              <p>
                Cleanse, treat, moisturise and protect in the right order, with
                a weekly schedule for actives.
              </p>
            </li>
            <li className="capability">
              <h3>Know the realistic window</h3>
              <p>
                See an estimated range for texture, breakouts, pigmentation or
                barrier support. It is an estimate, not a promise.
              </p>
            </li>
            <li className="capability">
              <h3>Save or print the plan</h3>
              <p>
                Save or print the recipe: morning and night steps, active
                nights, a results window and the checkpoints.
              </p>
            </li>
            <li className="capability">
              <h3>Buy the real products</h3>
              <p>
                Real product names and prices are shown before checkout. The
                ₦1,500 recipe fee is separate, and the first 100 launch recipes
                are free.
              </p>
            </li>
            <li className="capability">
              <h3>Buy elsewhere if you prefer</h3>
              <p>
                The recipe names the products and the partner price. You can
                shop them anywhere; the recipe is yours to keep.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section className="section" id="limits" aria-labelledby="limits-title">
        <div className="container">
          <div className="limits-panel">
            <div>
              <h2 id="limits-title">What this cannot do</h2>
              <p className="section-lede">
                The scan is a cosmetic reading from three angles. It is useful,
                but it has clear edges.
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
                filters, glare and low light change the reading. We reject
                photos we cannot read instead of forcing a score.
              </li>
              <li>
                <strong>It cannot promise a result date.</strong> Timelines are
                estimates based on the routine, not a guarantee.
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
            <h2 id="faq-title">Questions people actually ask</h2>
          </div>
          <div className="faq">
            <details>
              <summary>Is this a skin diagnosis?</summary>
              <p>
                No. It is a cosmetic reading of visible texture, shine and
                colour from three angles. It does not diagnose or treat a
                condition.
              </p>
            </details>
            <details>
              <summary>What does ₦1,500 unlock?</summary>
              <p>
                The full morning and night routine with real named products,
                application steps, an estimated results window and prices. The
                ₦1,500 is the recipe fee; the products are paid separately. The
                first 100 launch recipes are free.
              </p>
            </details>
            <details>
              <summary>What if my budget is too small?</summary>
              <p>
                We show the three basics first: cleanser, moisturiser and
                sunscreen. A targeted step is added only if the partner price
                fits. We tell you the gap instead of silently dropping a step.
              </p>
            </details>
            <details>
              <summary>Do I need an account?</summary>
              <p>
                No. You can scan and see the free reading without an account.
                For now, a guest session holds your unlocked recipe; accounts
                come next.
              </p>
            </details>
            <details>
              <summary>What happens to my photos?</summary>
              <p>
                They are read in memory and deleted after scoring. We keep the
                scores and the fused profile, not the images.
              </p>
            </details>
            <details>
              <summary>Can I buy the products elsewhere?</summary>
              <p>
                Yes. The recipe names the products and the partner price. You
                can shop them anywhere; the recipe is yours to keep.
              </p>
            </details>
            <details>
              <summary>Are the results guaranteed?</summary>
              <p>
                No. Skin responds at different speeds. The routine is built to
                be followed, not to promise a date.
              </p>
            </details>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="final-cta-title">
        <div className="container">
          <div className="final-cta">
            <div>
              <h2 id="final-cta-title">Start with three angles.</h2>
              <p>
                See the free reading before you decide to unlock the routine.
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
