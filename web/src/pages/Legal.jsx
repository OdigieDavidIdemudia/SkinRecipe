export default function Legal() {
  return (
    <div className="container">
      <div className="page-header">
        <h1>Privacy and terms</h1>
        <p>How we handle your photos, your data and payments.</p>
      </div>

      <div className="legal-copy">
        <section id="privacy" aria-labelledby="privacy-title">
          <h2 id="privacy-title">Privacy</h2>

          <h3>What we collect</h3>
          <ul>
            <li>The face photos you submit for a scan.</li>
            <li>
              The reading from those photos: texture, pores, shine and dark
              spots.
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
            The photos are used only to produce your reading. The reading, skin
            inputs and budget are used to build and show a routine. Payment and
            order details are used to take payment and fulfil an order. We do
            not use the photos for advertising.
          </p>

          <h3>How long we keep it</h3>
          <ul>
            <li>The face photos are deleted right after your scan.</li>
            <li>
              Your reading and scan record are kept until you delete them or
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
            Our scan service processes the photo. Firebase handles sign-in,
            Paystack handles payments, Neon stores recipe and promo records, and
            our hosting providers process technical logs.
          </p>

          <h3>Your choices</h3>
          <p>
            You can scan without an account. You can ask for a copy or deletion
            of your data, and you can withdraw consent. Contact us to make a
            request.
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

          <h3>What it is not</h3>
          <p>
            The scan cannot detect conditions it was not trained on, cannot see
            through makeup or filters, and cannot promise when results will
            appear. For persistent, painful or spreading concerns, see a
            qualified professional.
          </p>

          <h3>Pricing</h3>
          <p>
            The routine unlock is ₦1,500. Product prices are estimates until
            confirmed; any saving is shown before checkout. The recipe fee is
            separate from the product cost. The first 100 launch recipes are
            free. Any delivery charge is shown before checkout.
          </p>

          <h3>Eligibility and account</h3>
          <p>
            You can scan without an account. An account is created when you
            unlock a recipe.
          </p>

          <h3>Liability and governing law</h3>
          <p>
            These terms are governed by the laws of the Federal Republic of
            Nigeria. To the extent permitted by law, Skin Recipe is not liable
            for decisions made from the reading.
          </p>
        </section>
      </div>
    </div>
  )
}
