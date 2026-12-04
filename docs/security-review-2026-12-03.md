# SkinRecipe security review — 3 December 2026

Scope: the React web app, the FastAPI service, the Neon data model and the
Paystack unlock flow. This was a code and configuration review plus dependency
scans, not a penetration test. Run an authenticated DAST pass (for example
OWASP ZAP) against the live site before spending on paid traffic.

## Summary

| OWASP Top 10 (2021) | Status | Main controls |
|---|---|---|
| A01 Broken access control | Hardened | Firebase token on every sensitive route; per-owner recipe checks; verified-email admin allowlist; scan rows cannot be overwritten across accounts |
| A02 Cryptographic failures | Pass | HTTPS/HSTS in production; secrets only in Render; no card data stored; webhook HMAC-SHA-512 compared in constant time |
| A03 Injection | Pass | Parameterised SQL; React escaping; no `innerHTML`/`eval`; uploads type/size checked |
| A04 Insecure design | Hardened | Server-owned price; referral reward reservation; verified-email free-reward gate; best-single-discount rule; legal-version check; rate limits |
| A05 Security misconfiguration | Hardened | API docs off in production; explicit CORS origins; security headers and CSP; non-root container |
| A06 Vulnerable components | Pass | `npm audit --omit=dev` and `pip-audit` report no known vulnerabilities |
| A07 Identification/auth failures | Hardened | Firebase ID-token verification, revoked/disabled account checks, admin email allowlist, no insecure auth in production |
| A08 Software/data integrity | Hardened | Payment status only changes after server-to-server Paystack verification or a signed webhook; amount, currency and metadata must match |
| A09 Logging/monitoring failures | Partial | Admin actions are audited; API access logs come from Render. Add alerting on 401/403/429 and payment mismatches before scale |
| A10 SSRF | Pass | Outbound hosts are fixed (`api.paystack.co`, Open Beauty Facts images); no user-supplied fetch URL |

## Payment-session controls

1. The client never sends the price. `RECIPE_FEE_NGN = 2_000` lives on the
   server and is written to the recipe row before Paystack is called.
2. The server creates a random `SR-…` reference and stores the recipe as
   `pending`. The Paystack secret key never reaches the browser.
3. The callback calls `GET /transaction/verify/{reference}` server to server and
   requires `status = success`, currency `NGN`, and an amount at least equal to
   the stored fee.
4. Paystack metadata must agree with the stored recipe: `recipe_id` and
   `firebase_uid`. A charge for a different recipe or account is rejected.
5. The webhook reads the raw body, verifies `x-paystack-signature` with
   HMAC-SHA-512 and `hmac.compare_digest`, then applies the same currency,
   amount and metadata checks. `mark_paid` only moves `pending → paid`, so a
   replayed webhook is a no-op.
6. Unlock, verify and lookup all require a Firebase ID token. A recipe reference
   or ID belonging to another account returns 403/404.
7. The launch promo is retired. Referral rewards are reserved atomically during
   checkout, free rewards require a verified email or Google, and the invited
   friend's 10% discount is reserved against one pending recipe so it cannot be
   applied twice. If a milestone discount is larger, only the best single
   discount is used.

## Access and data controls

- Every scan, recipe, payment, account and admin route depends on the verified
  Firebase identity. Production refuses to start anonymous unlocks.
- A disabled account is rejected in `current_user` before any handler runs.
- Admin requires a verified email on `SKINRECIPE_ADMIN_EMAILS`; admins cannot
  disable or delete their own account; views and mutations are written to
  `admin_audit`.
- Referral codes are random and unique per account. Self-referrals are blocked
  by UID and normalized email; sign-up IP and user-agent are hashed with a
  private salt and used only to flag a same-device cluster for review. More
  than five qualified referrals from one IP hash in 24 hours are held as
  `PENDING_VERIFICATION`. Suspicious referrals are never auto-credited.
- Referral rewards are capped at 10 qualified referrals, claimed once per
  milestone, and reserved atomically during checkout so a reward cannot be
  applied to two payments. Free rewards are consumed immediately; discounts are
  consumed only after Paystack verification or a signed webhook.
- Admin responses never include face photos. Only scan metadata is stored.
- Uploads are limited by size and dimension and are decoded in memory. No image
  is written to disk or Neon.
- Profile consent requires the current `terms_version` and `privacy_version`;
  stale versions get a 409 so the user must re-accept.
- SQL uses bound parameters. The only interpolated identifier is a fixed
  `id`/`reference` column choice.
- Firestore/Storage are not used, so there is no public bucket to misconfigure.

## Browser and transport

- Hosting sends HSTS (API), `X-Content-Type-Options`, `X-Frame-Options: DENY`,
  `Referrer-Policy`, `Permissions-Policy` and a CSP that allowlists Firebase,
  Google sign-in, Paystack checkout and product images.
- API responses for payments, accounts, admin and scans are `no-store`.
- CORS is an explicit origin allowlist and credentials are disabled because auth
  uses a Bearer token.
- The API container runs as an unprivileged user.

## Verification performed

```powershell
.venv\Scripts\python.exe -m pytest -q          # 87 passed
.venv\Scripts\python.exe -m pip_audit -r api\requirements.txt
cd web; npm.cmd audit --omit=dev               # 0 vulnerabilities
cd web; npm.cmd run build
```

## Residual risks and follow-ups

- Rate limiting is in-process. It protects the single Render instance today; if
  the API scales horizontally, move the buckets to Redis/Upstash.
- Vendor discount codes are generated and stored but cannot be enforced
  single-use until the vendor checkout exists. Enforce redemption at that
  integration and reconcile used codes before broad rollout.
- Admin protection is Google/email verification plus the allowlist. Add MFA or
  Google Workspace policy for the two admin accounts.
- The Paystack live webhook still needs to be saved in the Paystack dashboard:
  `https://skinrecipe-api.onrender.com/api/v1/payments/webhook`.
- The old Firebase project `skinrecipe-79565` still redirects and needs the
  owner's Google login to delete.
- Product images are hotlinked from Open Beauty Facts. If that host starts
  blocking, self-host optimised copies and keep the attribution.
- Add uptime/error alerting (Sentry or Render alerts) and review 401/403/429
  spikes weekly.
- Run an authenticated DAST scan and a manual IDOR pass on recipe IDs before
  paid acquisition.
