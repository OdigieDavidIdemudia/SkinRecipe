export default function Legal() {
  return (
    <div className="container">
      <div className="page-header">
        <h1>Privacy and terms</h1>
        <p>Draft — not a policy yet. This build is not launched.</p>
      </div>

      <div className="legal-copy">
        <div className="notice">
          <strong>Operator details are unconfirmed.</strong> The legal name,
          address and privacy contact must be supplied and reviewed by counsel
          before launch. Nothing on this page is a final policy.
        </div>

        <section id="privacy" aria-labelledby="privacy-title">
          <h2 id="privacy-title">Privacy</h2>

          <h3>What we collect</h3>
          <ul>
            <li>The three face photos you submit for a scan.</li>
            <li>
              The scores derived from those photos: texture, pores, shine and
              dark spots.
            </li>
            <li>
              The skin type, concerns and budget you enter, when you provide
              them.
            </li>
            <li>
              If you unlock a routine: the payment reference, recipe and any
              order details.
            </li>
            <li>Your consent record and its version.</li>
          </ul>

          <h3>Why we use it</h3>
          <p>
            The photos are used only to produce the scan scores you see. The
            scores, skin inputs and budget are used to build and show a routine.
            Payment and order details are used to take payment and fulfil an
            order. We do not use the photos for advertising.
          </p>

          <h3>How long we keep it</h3>
          <ul>
            <li>The face images are deleted immediately after scoring.</li>
            <li>
              Scan scores and the scan record are kept until you delete them or
              your account.
            </li>
            <li>
              Recipes and orders are kept until your account is deleted. Payment
              references are kept for accounting and reconciliation.
            </li>
            <li>Consent records are versioned and kept.</li>
          </ul>

          <h3>Who processes it</h3>
          <p>
            The scan runs on our own service. Paystack handles payment and Neon
            stores recipe and promo records. Firebase Authentication is planned
            but is not in this build. Hosting providers process technical logs.
            The exact processors will be confirmed before launch.
          </p>

          <h3>Your choices</h3>
          <p>
            You can scan without an account. You can ask for a copy or deletion
            of your data, and you can withdraw consent. The contact for these
            requests is UNCONFIRMED and must be supplied before launch.
          </p>
        </section>

        <section id="data" aria-labelledby="data-title">
          <h2 id="data-title">Your data</h2>
          <p>
            The photos are the most sensitive item, so they are not stored. Only
            the derived scores remain. Makeup, filters and lighting can change the
            scores; they are cosmetic readings, not a medical record.
          </p>
          <ul>
            <li>Photos: deleted immediately after scoring.</li>
            <li>
              Scores and scan record: kept until you delete them or your
              account.
            </li>
            <li>
              Recipes and orders: kept until account deletion; payment
              references kept for accounting.
            </li>
            <li>Consent records: versioned and kept.</li>
          </ul>
        </section>

        <section id="terms" aria-labelledby="terms-title">
          <h2 id="terms-title">Terms</h2>

          <h3>What this is</h3>
          <p>
            Skin Recipe provides cosmetic guidance: a three-angle reading and a
            suggested routine. It is not medical advice, a diagnosis or a
            treatment plan.
          </p>

          <h3>What it is not</h3>
          <p>
            The scan cannot detect conditions it was not trained on, cannot see
            through makeup or filters, and cannot promise when results will
            appear. For persistent, painful or spreading concerns, see a
            qualified professional.
          </p>

          <h3>Pricing</h3>
          <p>
            The routine unlock is ₦1,500. Product prices are indicative until
            confirmed with the vendor; any partner discount is shown before
            checkout. The recipe fee is separate from the product cost. The
            first 100 launch recipes are free. Delivery and any other charge are
            shown before checkout.
          </p>

          <h3>Eligibility and account</h3>
          <p>
            Eligibility, account rules and acceptable use are to be confirmed
            with counsel before launch. You can scan without an account; an
            account is created at unlock.
          </p>

          <h3>Liability and governing law</h3>
          <p>
            These sections are to be drafted with counsel under Nigerian law
            before launch. They are not final terms.
          </p>
        </section>
      </div>
    </div>
  )
}
