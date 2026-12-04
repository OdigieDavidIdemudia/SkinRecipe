# Deploy the MVP: Firebase, Render, Neon

Current deployment:

- Firebase project: `skinrecipe-92604`
- Public Hosting site: https://skinrecipe-fy.web.app
- The project default `skinrecipe-92604.web.app` redirects to the `fy` site.
- The previous project `skinrecipe-79565` also serves a redirect. Its final
  deletion needs the project owner's Google login in the Firebase console; a
  service account cannot delete a project.

This is the smallest deployable shape: static React on Firebase Hosting, the
FastAPI scan/recipe service on Render, and Neon for the recipe + promo records.
No images are stored, so the database only holds small JSON records.

`.venv`, `node_modules`, `dist` and the MediaPipe model are ignored; the model
is downloaded during the Render build.

## 1. Neon

1. Create a Neon project and a database branch.
2. Copy the **pooled** connection string, e.g.
   `postgresql://user:pass@ep-...-pooler.../neondb?sslmode=require`.
3. Run `db/schema.sql` in the Neon SQL editor.

The API creates the same tables lazily on first use, so running the file is a
safety net rather than a hard requirement.

## 2. Render

1. Push the repo to GitHub.
2. In Render, create a **Blueprint** and point it at the repo. The service runs
   as a **Docker** web service: `Dockerfile` installs the EGL/GLES libraries
   MediaPipe needs, installs `api/requirements.txt`, downloads the 3.7 MB model
   with `scripts/fetch_model.py`, and starts Uvicorn. The native Python runtime
   cannot install those system libraries on Render.
3. Set these environment variables:

| Key | Value |
|---|---|
| `SKINRECIPE_DATABASE_URL` | the Neon pooled URL |
| `SKINRECIPE_DATABASE_SIZE_LIMIT_BYTES` | `5368709120` for a 5 GB soft cap |
| `SKINRECIPE_PAYSTACK_SECRET_KEY` | `sk_test_...` then `sk_live_...` |
| `SKINRECIPE_FIREBASE_PROJECT_ID` | `skinrecipe-92604` |
| `SKINRECIPE_FIREBASE_CREDENTIALS_JSON` | the service-account JSON, one line |
| `SKINRECIPE_ADMIN_EMAILS` | comma-separated verified admin emails |
| `SKINRECIPE_ALLOW_INSECURE_AUTH` | `false` |
| `SKINRECIPE_APP_PUBLIC_URL` | `https://<your-firebase-domain>` |
| `SKINRECIPE_CORS_ORIGINS` | `https://<your-firebase-domain>` |
| `SKINRECIPE_DEMO_UNLOCK` | `false` |
| `SKINRECIPE_TERMS_VERSION` | `2026-12-04.2` |
| `SKINRECIPE_PRIVACY_VERSION` | `2026-12-04.2` |
| `SKINRECIPE_REFERRAL_HASH_SALT` | a private random string for IP/UA hashes |

4. Confirm `GET /health` returns `{"status":"ok","environment":"production"}`.

The current schema stores recipes under a Firebase UID. If you created a Neon
database with the older guest-token schema, drop the empty tables and re-run
`db/schema.sql`; there is no production data yet.

Neon does not expose a per-project storage quota through the connection string,
so the 5 GB cap is enforced by the API before a recipe insert. Set
`SKINRECIPE_DATABASE_SIZE_LIMIT_BYTES=0` to disable the guard.

The live service is `skinrecipe-api` on Render. It was created via the Render
API, so `render.yaml` is for future Blueprint deploys. If you change the Docker
runtime or the build files, trigger a new deploy.

## 3. Firebase Auth

An account is required before every scan. New accounts finish onboarding and
accept the current Terms and Privacy Policy before the scanner opens; returning
accounts with a current profile go straight to the scanner. Sign-in is also what
lets Paystack address a receipt and keeps every recipe owned by the account.

1. Create (or choose) the Firebase project.
2. **Authentication â†’ Get started**, enable:
   - **Email/Password**
   - **Google** (choose a real support email)
3. **Authentication â†’ Settings â†’ Authorized domains** add:
   - `localhost`
   - `<project-id>.web.app`
   - `<project-id>.firebaseapp.com`
   - your custom domain later
4. **Project settings â†’ General â†’ Your apps â†’ Web** register the app and copy
   the four public values into `web/.env.production` (or `.env.local`):

```dotenv
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=<project-id>.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=<project-id>
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_GOOGLE_ENABLED=false
```

Google sign-in must be enabled in the Firebase console before the Google button
is shown. After enabling it, set `VITE_FIREBASE_GOOGLE_ENABLED=true` and rebuild.

5. **Project settings â†’ Service accounts â†’ Generate new private key.** Put the
   whole JSON on one line in Render as `SKINRECIPE_FIREBASE_CREDENTIALS_JSON`,
   and set `SKINRECIPE_FIREBASE_PROJECT_ID` to the project id. Never commit the
   service account or paste it into chat.
6. Keep `SKINRECIPE_ALLOW_INSECURE_AUTH=false` in production. Local development
   with `SKINRECIPE_ENVIRONMENT=local` uses a debug identity, so the flow can be
   tested without Firebase.

The API verifies the Firebase ID token on every scan, recipe, payment, account
and admin request. Recipes, promo claims and payments are stored under the
Firebase UID; the guest token is kept only as the scan origin. Admin access also
requires a verified email on the `SKINRECIPE_ADMIN_EMAILS` allowlist.

## 4. Firebase Hosting

The free Render instance sleeps after inactivity. The first scan after a sleep
will be slow; that is a hosting trade-off, not a scan bug. If the free instance
runs out of memory while loading MediaPipe, move the service to the Starter
plan; the scan model is the largest memory consumer.

1. `npm install -g firebase-tools`
2. `firebase login`
3. Replace `skinrecipe-mvp` in `.firebaserc` with your Firebase project id, or
   run `firebase use --add`.
4. Create `web/.env.production`:

```
VITE_API_URL=https://skinrecipe-api.onrender.com
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=<project-id>.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=<project-id>
VITE_FIREBASE_APP_ID=...
```

5. Build and deploy:

```powershell
cd web
npm.cmd run build
cd ..
firebase deploy --only hosting
```

`firebase.json` rewrites every route to `index.html`, so `/scan`, `/preview`,
`/recipe` and `/payment/callback` all work on refresh. `lab.html` is served as a
static file.

## 5. Paystack

1. In Paystack, set the callback URL to
   `https://<your-firebase-domain>/payment/callback` and the webhook URL to
   `https://<your-render-service>/api/v1/payments/webhook`.
2. Start with test keys. A test payment uses the Paystack test checkout. The
   callback verifies the reference; the webhook (HMAC SHA-512) covers a closed
   browser and marks the recipe paid.
3. The recipe fee is ₦2,000. The launch promo is retired. Referral rewards can
   reduce or cover the fee, and an invited friend gets 10% off their first paid
   unlock. New accounts without a reward pay the full fee.
4. Payment is bound to the Firebase UID, not the browser session. Signing in on
   another device with the same account recovers the recipe. The guest token is
   kept only as the scan origin.

## 6. Referral rewards

1. Every account gets a 7-character code and a share link
   `https://<your-firebase-domain>/?ref=CODE`. The code is captured on the next
   onboarding save.
2. A referral qualifies after the invited account saves its profile and saves a
   completed scan. Milestones stack at 2, 4, 6, 8 and 10 qualified referrals.
3. Rewards are claimed on `/recipes#referrals` and auto-applied at the next
   unlock: free recipes first, then the highest discount. Free rewards require
   a verified email or Google. The invited friend gets 10% off their first paid
   unlock, and only the best single discount applies. Product costs stay
   separate.
4. Milestones 6, 8 and 10 generate one-use vendor codes (5%, 10%, 15%). The
   vendor order flow still needs to enforce redemption.
5. Sign-up IP and user-agent are hashed with `SKINRECIPE_REFERRAL_HASH_SALT`.
   The same device is flagged for review, not auto-voided. More than five
   qualified referrals from one IP hash in 24 hours are held for admin review.
6. Admin can approve or void a referral from **Admin â†’ Referrals**. Voiding
   recalculates the referrer's unclaimed rewards.

## 7. Space and data rules

- Photos are deleted after scoring; no image is written to disk or Neon.
- Neon stores only the recipe JSON, status, reference and amounts.
- The app bundle is static; fonts and code are the only large assets.
- The 3.7 MB MediaPipe model is downloaded at build time, not committed.

## 8. What is still a preview

- Product names, barcodes, INCI and images are real Open Beauty Facts records,
  but NGN prices and vendors are indicative seeds. Connect the vendor price and
  stock feed before shipping.
- The scan is not calibrated to 99%; keep the â€œstill learningâ€ notice.
- Paystack verification is synchronous on the callback and the webhook covers
  closed tabs; keep both configured.
