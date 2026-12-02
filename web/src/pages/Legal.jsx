export default function Legal() {
  return (
    <div className="container">
      <div className="page-header">
        <h1>Privacy, terms and your data</h1>
        <p>How Skin Recipe handles your photos, your skin profile and payments.</p>
        <p className="form-hint">Last updated: 2 December 2026.</p>
      </div>

      <div className="legal-copy">
        <section id="privacy" aria-labelledby="privacy-title">
          <h2 id="privacy-title">Privacy</h2>

          <h3>What we collect</h3>
          <ul>
            <li>
              Your skin profile: the name you choose, your goals, age range,
              skin type, budget and any sensitivities you list.
            </li>
            <li>The face photos you submit for a scan.</li>
            <li>
              The reading from those photos: texture, pores, shine and dark
              spots, plus the breakouts you tell us about.
            </li>
            <li>
              If you unlock a recipe: the recipe, payment reference and any
              order details.
            </li>
            <li>Your consent record and its version.</li>
          </ul>

          <h3>Why we use it</h3>
          <p>
            Your photos are used only to produce your reading. Your reading,
            profile and budget are used to build and show a routine. Payment
            details are used to take payment and send a receipt. We do not use
            your photos for advertising, and we do not sell your data.
          </p>

          <h3>Your skin profile</h3>
          <p>
            Your onboarding answers are stored on this device for now. When you
            sign in, your recipe and payment are linked to your account. We are
            working on syncing the full profile to your account so it follows
            you across devices.
          </p>

          <h3>How long we keep it</h3>
          <ul>
            <li>The face photos are deleted right after your scan.</li>
            <li>
              Your reading and scan record are kept until you delete them or
              your account.
            </li>
            <li>
              Recipes and orders are kept until you delete your account. Payment
              references are kept for accounting and reconciliation.
            </li>
            <li>Consent records are versioned and kept.</li>
          </ul>

          <h3>Who processes it</h3>
          <p>
            Our scan service processes the photo. Firebase handles sign-in,
            Paystack handles payments, Neon stores recipe and promo records, and
            Render and Firebase Hosting process technical logs. Product data and
            images come from Open Beauty Facts.
          </p>

          <h3>Your choices</h3>
          <p>
            You can scan without an account. You can ask for a copy or deletion
            of your data, and you can withdraw consent. Email{' '}
            <a href="mailto:privacy@skinrecipe.com.ng">
              privacy@skinrecipe.com.ng
            </a>{' '}
            to make a request.
          </p>
        </section>

        <section id="data" aria-labelledby="data-title">
          <h2 id="data-title">Your data</h2>
          <p>
            The photos are the most sensitive item, so they are not stored. Only
            your reading remains. Makeup, filters and lighting can change the
            reading; it is cosmetic guidance, not a medical record.
          </p>
          <ul>
            <li>Photos: deleted right after the scan.</li>
            <li>
              Reading and scan record: kept until you delete them or your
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
            Skin Recipe provides cosmetic guidance: a skin reading and a
            suggested routine. It is not medical advice, a diagnosis or a
            treatment plan.
          </p>

          <h3>What the scan can and cannot do</h3>
          <p>
            The scan reads visible texture, shine, pores and dark spots. It does
            not diagnose acne, eczema, rosacea or any other skin condition. It
            cannot see through makeup or filters and cannot promise when results
            will appear.
          </p>
          <p>
            Severe or painful breakouts, spreading or changing dark patches, and
            anything that is painful, bleeding or getting worse should be
            checked by a dermatologist or doctor. If you are under 18, ask a
            guardian before starting active treatments.
          </p>

          <h3>Guidance sources</h3>
          <p>
            Our general acne and dark-spot guidance follows public information
            from the American Academy of Dermatology and the NHS. It is not a
            substitute for advice from your own doctor or dermatologist.
          </p>
          <ul>
            <li>
              <a
                href="https://www.aad.org/public/diseases/acne"
                target="_blank"
                rel="noreferrer"
              >
                AAD: Acne
              </a>
            </li>
            <li>
              <a
                href="https://www.aad.org/public/everyday-care/skin-care-secrets/routine/fade-dark-spots"
                target="_blank"
                rel="noreferrer"
              >
                AAD: Dark spots
              </a>
            </li>
            <li>
              <a
                href="https://www.nhs.uk/conditions/acne/"
                target="_blank"
                rel="noreferrer"
              >
                NHS: Acne
              </a>
            </li>
          </ul>

          <h3>Pricing and payments</h3>
          <p>
            The routine unlock is ₦1,500. The first 25 launch recipes are free.
            Product prices are estimates until confirmed with the vendor, and
            the recipe fee is separate from the product cost. Any saving or
            delivery charge is shown before checkout. Payments are processed by
            Paystack; we do not store your card details.
          </p>

          <h3>Product information</h3>
          <p>
            Product names, images and ingredient data come from Open Beauty
            Facts (ODbL for data, CC BY-SA for images) and are
            community-maintained. Always check the pack and patch-test a new
            product before using it on your face.
          </p>

          <h3>Eligibility and account</h3>
          <p>
            You can scan without an account. An account is created when you
            unlock a recipe, using email/password or Google sign-in. Keep your
            login details private; you are responsible for activity on your
            account.
          </p>

          <h3>Liability and governing law</h3>
          <p>
            These terms are governed by the laws of the Federal Republic of
            Nigeria. To the extent permitted by law, Skin Recipe is not liable
            for decisions made from the reading or for reactions to products you
            choose to use.
          </p>

          <h3>Contact</h3>
          <p>
            Questions about these terms or your data? Email{' '}
            <a href="mailto:privacy@skinrecipe.com.ng">
              privacy@skinrecipe.com.ng
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  )
}
