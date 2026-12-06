export default function Legal() {
  return (
    <div className="container">
      <div className="page-header">
        <h1>Privacy, terms and your data</h1>
        <p>How SkinRecipe handles your account, photos, skin profile and payments.</p>
        <p className="form-hint">
          Effective 4 December 2026 Â· version 2026-12-04.2.
        </p>
      </div>

      <div className="legal-copy">
        <section id="privacy" aria-labelledby="privacy-title">
          <h2 id="privacy-title">Privacy</h2>

          <h3>Who we are</h3>
          <p>
            SkinRecipe is a trading name of <strong>David Odigie</strong>, a
            sole trader in Lagos State, Nigeria. You can contact us at{' '}
            <a href="mailto:skinrecipe@gmail.com">skinrecipe@gmail.com</a> or{' '}
            <a href="tel:+2349013274980">0901 327 4980</a>.
          </p>

          <h3>What we collect</h3>
          <ul>
            <li>
              Your account details: email address, name and Firebase account ID.
            </li>
            <li>
              Your skin profile: the name you choose, gender, feedback style,
              goals, age range, skin type, budget, sensitivities, irritation
              history, routine baseline, sun exposure, finish preference and
              brands you already use.
            </li>
            <li>
              Your skin tone band (light, medium or deep), estimated from the
              scan and correctable by you, plus any tone preference you save.
            </li>
            <li>
              Referral details if you use a referral link: your referral code,
              who invited you, a hashed sign-up IP and browser identifier,
              referral status, milestone rewards and any vendor discount code.
            </li>
            <li>The face photos you submit for a scan.</li>
            <li>
              The reading from those photos: texture, pores, shine and dark
              spots, plus the breakouts you tell us about. We store the reading
              as scan metadata even if you do not unlock a recipe, so we can
              count scans and show your history.
            </li>
            <li>
              If you unlock a recipe: the recipe, payment reference and any
              order details.
            </li>
            <li>
              Your consent and acceptance records: the document version and the
              time you accepted.
            </li>
          </ul>

          <h3>Why we use it</h3>
          <p>
            Your photos are used only to produce your reading. Your reading,
            profile and budget are used to build and show a routine. Payment
            details are used to take payment and send a receipt. We do not use
            your photos for advertising, and we do not sell your data.
          </p>

          <h3>Your account and profile</h3>
          <p>
            You need a SkinRecipe account to scan. Your profile is stored with
            your account so it can follow you across devices. You can edit your
            profile from the scan page.
          </p>

          <h3>How long we keep it</h3>
          <ul>
            <li>The face photos are deleted right after your scan.</li>
            <li>
              Your reading, profile and scan record are kept until you delete
              them or your account.
            </li>
            <li>
              Recipes and orders are kept until you delete your account. Payment
              references are kept for accounting and reconciliation.
            </li>
            <li>
              Consent and acceptance records are versioned and kept so we can
              show which version you accepted.
            </li>
            <li>
              Referral links, status and reward records are kept until you
              delete your account, except records needed to prevent fraud or
              meet accounting obligations.
            </li>
          </ul>

          <h3>Who processes it</h3>
          <p>
            Our scan service processes the photo. Firebase handles sign-in,
            Paystack handles payments, Neon stores account, profile, recipe,
            promo, referral and reward records, and Render and Firebase Hosting
            process technical logs. Product data and images come from Open
            Beauty Facts.
          </p>

          <h3>Admin access</h3>
          <p>
            Only allowlisted SkinRecipe admin accounts can access account,
            payment and recipe records. Admin views of user records and
            destructive actions are logged in an audit trail. Admins do not
            have access to your face photos because the photos are deleted after
            scoring.
          </p>

          <h3>Cookies and analytics</h3>
          <p>
            We use only the storage needed to keep you signed in and to run the
            scan and payment flow. We do not use advertising pixels, marketing
            cookies or third-party analytics.
          </p>

          <h3>Your choices</h3>
          <p>
            You can delete individual recipes from My recipes, or ask for a copy
            or deletion of your data, and you can withdraw consent. Email{' '}
            <a href="mailto:skinrecipe@gmail.com">skinrecipe@gmail.com</a> to
            make a request. Deleting your account removes your profile, readings
            and recipes, except payment references we must keep for accounting
            or legal reasons.
          </p>
        </section>

        <section id="data" aria-labelledby="data-title">
          <h2 id="data-title">Your data</h2>
          <p>
            The photos are the most sensitive item, so they are not stored. Only
            your reading and profile remain. Makeup, filters and lighting can
            change the reading; it is cosmetic guidance, not a medical record.
          </p>
          <ul>
            <li>Photos: deleted right after the scan.</li>
            <li>
              Reading, profile and scan record: kept until you delete them or
              your account.
            </li>
            <li>
              Recipes and orders: kept until account deletion; payment
              references kept for accounting.
            </li>
            <li>
              Acceptance records: document version and timestamp kept as proof
              of consent.
            </li>
            <li>
              Referral and reward records: code, status, milestone and vendor
              code, kept until account deletion.
            </li>
          </ul>
        </section>

        <section id="terms" aria-labelledby="terms-title">
          <h2 id="terms-title">Terms</h2>

          <h3>Eligibility and account</h3>
          <p>
            You must be 18 or older to use SkinRecipe. You need an account to
            scan. You can sign in with Google or create an account with your
            email and password. Keep your login details private; you are
            responsible for activity on your account.
          </p>

          <h3>Accepting these Terms</h3>
          <p>
            At the end of onboarding you must tick the box to accept these Terms
            and the Privacy Policy. We record your account, the document version
            and the time of acceptance. If we make a material change, we will
            ask you to accept the new version before your next scan.
          </p>

          <h3>What this is</h3>
          <p>
            SkinRecipe provides cosmetic guidance: a skin reading and a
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
            checked by a dermatologist or doctor.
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
            The routine unlock is â‚¦2,000. Referral rewards can reduce or cover
            the fee, and invited friends get 10% off their first paid unlock.
            The recipe fee is separate from the product cost. Payments are
            processed by Paystack; we do not store your card details.
          </p>

          <h3>Referrals and rewards</h3>
          <p>
            Referral rewards are a limited promotional benefit, not cash. A
            referral qualifies after the invited account saves a valid profile
            and completes its first scan. We cap qualified referrals at 10 and
            may hold or void referrals that look like self-referrals, duplicate
            accounts or automated sign-ups. Rewards stack at the published
            milestones, apply only to recipe unlocks, and cannot be exchanged
            for cash. Partner discount codes are single-use, tied to the
            milestone that generated them and subject to the vendor's terms.
          </p>

          <h3>Refunds</h3>
          <p>
            The recipe is a digital service delivered immediately after payment.
            Once the recipe is unlocked, the fee is non-refundable. If you were
            charged but the recipe did not open, contact us with the payment
            reference and we will fix it or refund it.
          </p>

          <h3>Products and vendors</h3>
          <p>
            SkinRecipe recommends products; it does not sell them directly. The
            vendor handles the sale, delivery, returns and product refunds.
            Product prices are estimates and can change. Always check the pack,
            the final price and the delivery charge with the vendor, and
            patch-test a new product before using it on your face. Some product
            links are affiliate links. If you buy through them, SkinRecipe may
            earn a commission at no extra cost to you. It does not change the
            price you pay or which products we recommend.
          </p>

          <h3>Product information</h3>
          <p>
            Product names, images and ingredient data come from Open Beauty
            Facts (ODbL for data, CC BY-SA for images) and are
            community-maintained. Product availability and formulations can
            change without notice.
          </p>

          <h3>Acceptable use</h3>
          <p>
            Do not upload someone elseâ€™s face without permission, attempt to
            break the scan or payment systems, or use the service to harass,
            mislead or harm another person. We may suspend an account that
            abuses the service.
          </p>

          <h3>Changes to these Terms</h3>
          <p>
            We may update these Terms as the service changes. If the change is
            material, we will ask you to accept the new version before your next
            scan. The effective date at the top of this page shows the current
            version.
          </p>

          <h3>Liability and governing law</h3>
          <p>
            These Terms are governed by the laws of the Federal Republic of
            Nigeria. To the extent permitted by law, SkinRecipe is not liable
            for decisions made from the reading, for vendor products, or for
            reactions to products you choose to use.
          </p>

          <h3>Contact</h3>
          <p>
            Questions about these Terms or your data? Contact David Odigie,
            trading as SkinRecipe, at{' '}
            <a href="mailto:skinrecipe@gmail.com">skinrecipe@gmail.com</a> or{' '}
            <a href="tel:+2349013274980">0901 327 4980</a>. Business location:
            Lagos State, Nigeria.
          </p>
        </section>
      </div>
    </div>
  )
}
