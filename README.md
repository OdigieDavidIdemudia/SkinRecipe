# SkinRecipe

**Skin, read in daylight.** A free three-angle reading of texture, pores, shine
and dark spots; ₦2,000 unlocks a morning and night routine built from in-stock
Nigerian partners, inside the user's budget.

## Live

- **Web:** https://skinrecipe-fy.web.app (Firebase Hosting site `skinrecipe-fy`,
  deployed 2 Dec 2026). The project default `skinrecipe-92604.web.app` redirects
  here.
- **Firebase project:** `skinrecipe-92604` — Email/Password and Google enabled;
  web app `SkinRecipe Web`.
- **API:** https://skinrecipe-api.onrender.com (Render Docker, live 2 Dec 2026).
  Scan, sign-in and the free recipe work end to end on the live domain.
- **Database:** Neon PostgreSQL (`neondb`, `us-east-1`) is connected through
  `SKINRECIPE_DATABASE_URL`. Recipes and referral rewards survive restarts.
  The API refuses new recipe inserts once the database reaches 5 GB
  (`SKINRECIPE_DATABASE_SIZE_LIMIT_BYTES`).
- **Payments:** the first 25 accounts get a free recipe. A Paystack **live**
  secret key is configured; once the free slots are used, paid unlocks run in
  live mode.
- **Sign-in:** Email/Password and Google are enabled. Scanning requires an
  account; onboarding ends with a required Terms + Privacy acceptance.
- **Recipe history:** signed-in users can open **My recipes** from their name in
  the header or the footer. Recipes stay until account deletion and can be
  deleted individually; PDFs are generated on demand.
- **Admin:** `/admin` is protected by a verified-email allowlist
  (`SKINRECIPE_ADMIN_EMAILS`). It shows users, scans, recipes, payments,
  revenue, referral rewards, a user detail view, disable/delete actions and an audit
  log.
- **Service account:** local file in `.secrets/` (gitignored); the same JSON is
  in Render as `SKINRECIPE_FIREBASE_CREDENTIALS_JSON`.

## Status

**Direction 02 — Daylight Clinic** is approved. The scan API, the app's
guided three-view → personalised reading → paid recipe flow, the real-product
budget engine and Paystack checkout are built. A warm pre-scan onboarding asks
for name, goals, age range, skin type, budget and sensitivities. Firebase Auth
(Email/Password and Google) is wired, the live API runs on Render, and Neon
stores recipes, referral rewards and payment records. The live vendor price/stock feed, admin
dashboard and external-purchase guide are not built.

Built:

- Self-hosted MediaPipe scan API: lighting/sharpness gates, five zones, seven maps,
  fused front/left/right profile, scores only, images deleted after scoring.
- React app: **Scan my face** runs three guided angles (front, left, right), fuses
  them into one profile, shows the free reading, and builds a budget-fit routine.
  Upload is a single-photo fallback.
- Budget engine at `/api/v1/recipe/preview-budget`: the partner price is checked
  against the budget, the three basics come first, and a targeted step is added
  only when it fits. No unlock-fee rebate.
- Real catalogue: 25 named products imported from Open Beauty Facts (barcodes,
  brands, INCI, images), with indicative NGN prices and vendors. The static
  catalogue is `api/app/data/products.json`; no product data is stored in the
  database. Product data is ODbL; images are CC BY-SA.
- Paid recipe at `/recipe`: morning and night steps, active nights, real
  products, indicative prices, savings, recipe fee and a 21/42/84-day-style
  timeline.
- Humanized copy bank: 8 diagnostic categories × 100 variations, selected
  without repetition per session; used in scan progress, the reading and the
  recipe intro.
- Accounts: guest-first scan, then Firebase Auth (email/password or Google) at
  the unlock boundary. The API verifies the Firebase ID token, stores the user,
  and ties the recipe, payment and referral records to the Firebase UID.
- Checkout: Paystack initialization + verification, a real 25-recipe launch
  referral rewards, and Neon persistence with an in-memory dev fallback.
- Internal Scan Lab at `web/lab.html`: live yaw, capture-time recheck, three-angle
  comparison, fused routine, per-zone diagnostics, history, notes and JSON export
  for calibration.
- Deploy config: `render.yaml`, `firebase.json`, `db/schema.sql`,
  `scripts/fetch_model.py`. See `docs/deploy.md`.
- Calibration and manifest tooling for a consented photo set.
- Open Beauty Facts importer: `api/tools/import_openbeauty.py`.
- Visual direction board: `moodboard/README.md`.

Not built yet: the live vendor price/stock feed (prices are indicative seeds),
the admin dashboard and the external-purchase guide. A paid recipe is bound to
the signed-in account; the guest token is kept only as the scan origin.

Pending evidence: calibration on a consented image set, a real-device camera pass,
TalkBack, 200% zoom, LCP on a throttled phone, Android back behaviour, the five-frame
photo shoot, a commercial vendor catalog and a real Paystack order.

## Design

- Standard: `design/README.md` and `design/standard.json`
- Project profile: `design/projects/skinrecipe.json`
- Direction board: `moodboard/README.md` (serve from the repo root)
- Scan and catalog references: `docs/scan-and-catalog-references.md`
- Photo brief: `docs/photo-brief.md`
- Design audit: `docs/design-audit-2026-12-01.md`
- Scan Lab guide: `docs/scan-lab.md`
- First real-face findings: `docs/calibration-notes-2026-12-01.md`
- Scanner 99% release checklist: `docs/scanner-99-checklist.md`
- Three assurances: `docs/three-assurance-plan.md`
- Pilot collection sheet: `docs/pilot-collection-sheet.md`
- Two-person rehearsal sheet: `docs/pilot-rehearsal-sheet.md`
- Locked product decisions: `docs/product-decisions-2026-12-02.md`
- Deploy: `docs/deploy.md`
- Product and engine specs: `skin_recipe_architecture_spec (1).json`,
  `skin_recipe_engine_spec.json`
- Spec-to-code alignment: `docs/spec-alignment.md`

The design and legal standards are blocking gates. Do not add UI outside the
approved profile without recording the change.

## Structure

```
api/
  app/
    config.py
    main.py
    routers/scan.py
    schemas/scan.py
    services/scan/       # image IO, landmarks, zones, maps, scoring, pipeline
  tests/
  tools/                 # calibration, manifest validator, lab session summary
  models/face_landmarker.task
web/
  lab.html               # internal Scan Lab entry, not linked from the product
  src/
    components/          # Radix dialog, header/footer, icons, meters
    pages/               # Home, Scan, Preview, Legal
    lab/                 # camera countdown, raw engine console, history/export
    state/               # guest scan + reading context
    styles/              # Daylight Clinic tokens and layout
moodboard/               # approved direction board and reference captures
design/                  # portable design standard and project profile
docs/                    # technical references, photo brief, audit
scripts/                 # model download, contrast check
```

## Backend setup (Windows PowerShell)

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r api/requirements-dev.txt
python scripts/download_models.py
.venv\Scripts\python.exe -m uvicorn api.app.main:app --reload --port 8000
```

Health check: `http://localhost:8000/health`

If port 8000 is already in use on your machine, run the API on 8001 and point the
web proxy at it (see below). Do not stop the other process.

Run tests:

```powershell
.venv\Scripts\python.exe -m pytest -q
```

The API tests use a deterministic fake landmarker for the full scoring path; the
real model is smoke-tested for face detection and clean rejection.

## Web setup (Windows PowerShell)

```powershell
cd web
npm.cmd install
npm.cmd run dev
```

Open `http://127.0.0.1:5173/`. The internal scan lab is at
`http://127.0.0.1:5173/lab.html`; see `docs/scan-lab.md`. The Vite proxy defaults
to `http://127.0.0.1:8000`; override it when the API is elsewhere:

```powershell
$env:SKINRECIPE_API_URL='http://127.0.0.1:8001'
npm.cmd run dev
```

Build:

```powershell
npm.cmd run build
```

## Scan endpoint

`POST /api/v1/scan/analyze` — multipart form with an `image` field.

`POST /api/v1/scan/pose` — a small frame for the lab's live three-angle guide.
Returns `face_detected` plus `yaw_degrees`, `pitch_degrees` and `roll_degrees`.
No scores, no storage.

`POST /api/v1/scan/fuse` — front/left/right scan summaries → one fused profile.
Front owns T-zone, pores, texture and central pigment; front cheek flags are
ignored. Left-turn supplies the right cheek and central zones; right-turn
supplies the left cheek and central zones; the far cheek is ignored; pigment
only from assessed views. `pigment_coverage` records which zones were assessed;
if only one side view was assessed, the other cheek stays unassessed and the
routine says so instead of calling the scan clear.

```powershell
curl.exe -X POST http://localhost:8000/api/v1/scan/analyze `
  -F "image=@C:\path\to\face.jpg"
```

Successful response:

```json
{
  "scan_id": "…",
  "created_at": "2026-12-01T12:00:00Z",
  "texture_score": 64,
  "pore_visibility": "moderate",
  "oiliness_zones": { "t_zone_shine_index": 0.42, "u_zone_shine_index": 0.31 },
  "hyperpigmentation_flags": {
    "detected": true,
    "severity": "mild",
    "affected_zones": ["left_cheek"]
  },
  "plain_language_summary": "…",
  "lighting": {
    "brightness_score": 0.95,
    "glare_ratio": 0.0,
    "sharpness": 120.0,
    "face_brightness": 0.45,
    "face_contrast": 0.18,
    "passed": true
  },
  "face_ratio": 0.42,
  "region_metrics": {
    "shine": { "forehead": 0.04, "left_cheek": 0.02, "right_cheek": 0.02, "nose": 0.03, "chin": 0.02 },
    "texture": { "forehead": 0.09, "left_cheek": 0.11, "right_cheek": 0.10, "nose": 0.08, "chin": 0.12 },
    "pores": { "forehead": 0.12, "left_cheek": 0.10, "right_cheek": 0.10, "nose": 0.18, "chin": 0.08 },
    "pigment": { "forehead": 0.05, "left_cheek": 0.14, "right_cheek": 0.09, "nose": 0.04, "chin": 0.06 },
    "blemish": { "forehead": 0.03, "left_cheek": 0.08, "right_cheek": 0.05, "nose": 0.02, "chin": 0.04 },
    "redness": { "forehead": 0.08, "left_cheek": 0.10, "right_cheek": 0.09, "nose": 0.07, "chin": 0.09 }
  },
  "roi_zones": ["forehead", "left_cheek", "right_cheek", "nose", "chin"],
  "image_retained": false,
  "disclaimer": "This is cosmetic guidance, not a diagnosis. It is not a substitute for a dermatologist."
}
```

`region_metrics` is the per-zone 0-1 diagnostic layer used by the Scan Lab and
calibration tools; the customer reading UI ignores it.

Rejections return a retake message and a code:

- `400` — `unsupported_type`, `too_large`, `empty_image`, `unreadable_image`
- `422` — `no_face`, `face_too_small`, `face_not_clear`, `lighting`

## Recipe, budget and payments

`POST /api/v1/recipe/preview-budget` builds the routine. The budget is checked
against the **partner price the user pays**, not retail; retail is shown for
comparison. The three basics (cleanser, moisturizer, sunscreen) come first, and
a targeted step is added only if the partner price fits. There is no unlock-fee
rebate.

The response also includes:

- `plan` — ordered morning and night steps, active nights and a beginner note;
- `timeline` — focus, earliest/typical/full days and milestones;
- `totals` — retail, partner price, savings, recipe fee and due today.

Payments require a Firebase ID token. The scan and free reading stay guest-first;
the app asks the user to sign in (email/password or Google) when they unlock, so
Paystack has a real email and the recipe has an owner.

`POST /api/v1/payments/initialize` takes the bearer token, budget, profile and
scan. The first 25 accounts get a free recipe (one per Firebase UID). After
that, Paystack initializes a ₦2,000 transaction for that email and returns an
authorization URL.

`POST /api/v1/payments/verify` verifies the Paystack reference, checks the
amount, checks that the recipe belongs to the caller's UID, marks it paid and
returns it. `GET /api/v1/payments/recipe/{id}` rehydrates a recipe for its owner.
`GET /api/v1/payments/me` returns the signed-in account.

Photos are never stored; Neon holds the user, recipe JSON, status, amount and
reference only.

## Privacy and honesty

- The face image is processed in memory and never written to disk. The response
  returns derived scores only (`image_retained: false`).
- No heatmaps are shown; the scores are cosmetic readings, not a diagnosis.
- `brightness_score` is the share of skin pixels above a near-black floor, not a
  mean lightness, so deep skin tones are not rejected for being deep.
- The engine is heuristic. It must be calibrated on consented photos across skin
  tones and lighting before any accuracy claim or launch.
- The reading screen carries a visible “Calibration pending” notice until that
  review passes.

## Calibration (next gate)

Read `docs/calibration-protocol.md` before collecting photos. Put consented photos in
`data/faces/` (gitignored) and fill `data/faces.csv` from
`docs/calibration-manifest-template.csv`.

```powershell
.venv\Scripts\python.exe -m api.tools.validate_calibration_set `
  --images data\faces --manifest data\faces.csv

.venv\Scripts\python.exe -m api.tools.calibrate_scan `
  --images data\faces --manifest data\faces.csv --out data\calibration.csv
```

The validator catches missing files, unknown labels, duplicates and non-pseudonymous
IDs. The harness prints acceptance, texture, brightness and contrast grouped by skin
tone and lighting. No accuracy claim is made until that review passes.

## Verification

- Backend: `71 passed` (`pytest -q`).
- Web: `vite build` passes with separate app and lab entries; the app loads about
  123 KB gzipped JS (app + vendor) plus about 6.5 KB gzipped CSS.
- Playwright: 320, 390 and 1440 px; light and dark; no horizontal scroll; every
  visible target ≥44 px; no console errors on load; reduced motion collapses
  transitions; both dialogs close on Escape and return focus.
- End-to-end upload: blank photo → `422 no_face` → visible retake message; the
  selected photo survives the failed request.
- Sample reading card: 220ms entrance, 300ms texture-meter fill, sequential finding
  highlights and a 44px replay. Reduced motion disables the transitions. The real
  photo gets a scan line, corner brackets, dot mesh and stage text while the request
  is held.
- Quick scan modal: opens from the header/hero/final; consent gates the camera and
  upload; taking or picking a photo sends it to the engine immediately, with no second
  submit step; Escape returns focus to the trigger; the 320px dialog is 294px wide
  with no overflow; a mocked success renders the result and hands off to `/preview`;
  the real API's `422` retake path is verified. A real webcam pass is still pending.
- Scan Lab: a fake camera stream verifies the one-click countdown, automatic capture
  and result; the real engine rejects the blank fixture with `no_face` and renders the
  fix list; a mocked success renders all six metrics, the per-zone map, the repeat
  check and the lighting gate; notes survive a reload; 320px has no horizontal
  scroll; no console errors.
- Three-angle lab: a fake camera run verifies the front → left → right prompts, live
  yaw feedback from `POST /api/v1/scan/pose`, auto-capture when the angle is in range,
  three scored cards, pose-labelled history and the 320px stacked comparison with no
  horizontal scroll. The real pose endpoint returns -1.9° front, -57.8° left and
  +35.3° right on the owner's photos, so the left over-turn is caught. A capture-time
  yaw recheck now prevents drift after the hold. The lab fuses the three views into
  one profile and one routine; the product app now does the same with timed
  guidance, and keeps upload as a single-photo fallback.
- Calibration kit: protocol revision 2 with front/left/right poses, front repeats and
  reference labels; the manifest validator now checks poses, texture/pore/pigment/side
  labels, consent refs and repeat-group consistency, with four tests.
- Face-span gate: a guided 30° view reduced the face bbox area to 0.093/0.097 and was
  rejected by the old 0.10 area floor even though the crop was large. The gate now uses
  the longest face-box side (`min_face_span 0.22`) and returns `face_span`. Reprocessing
  the guided front/left/right gives texture 81/90/87; the right-turn view is even
  (0.059) and pigment-assessed, the left-turn view is still side-lit (0.169).
- Guided group after both fixes: front −2.6°, left −33.5°, right +33.2°; all nine
  views scored. Cheek light difference 0.071/0.082/0.122, so pigment stayed not
  assessed in every view. Pose and framing are solved; even light is the remaining
  gate for pigment.
- Even-light guided group (2026-12-02 12:46): front cheek light 0.028 and left 0.047,
  both pigment-assessed; right 0.063 is just over the warning. Pigment is coherent
  (forehead on the front/left, left cheek on the right view). This is the first group
  where two views give usable pigment.
- First real-face session (owner, 2026-12-01, photos not included): `face_too_small`
  at 9.5% of frame, then two scored scans at 14.0% and 15.9%; texture 91 and 90,
  pores low, T-zone shine 0.026/0.032, U-zone 0.017/0.021. The score is repeatable,
  but the flagged pigment cheek changed between scans and the framing is below the
  18% target, so the pigment side is not yet trustworthy. `summarize_lab_session`
  reports both.
- Second real-face session (owner, 2026-12-01, 12 entries, 360 px thumbnails): eight
  scored, four framing rejects. The new frames scored 95-97 texture, including a
  soft 15.4-sharpness frame. Shine was 0.000 on frames with a visible nose highlight.
  Closer frames consistently flagged the left cheek; wider frames moved to nose/chin/
  none, and one frame had a 0.071 cheek-light difference. Fixes: adaptive shine cut,
  cheek-light diagnostic, sharpness floor raised 10 → 25, and full-resolution photo
  export. Re-running the 61.5% frame now returns T-zone shine 0.109 / U-zone 0.039.
  These are evidence, not calibration; see `docs/calibration-notes-2026-12-01.md`.
- Third real-face session (owner, 2026-12-02, full photos): 15 new attempts, 2 scored,
  13 retakes (8 side light, 2 blur, 3 framing). The 0.10 side-light gate blocked sharp,
  well-exposed office-light photos (face L 0.29-0.34, sharpness 39-73, cheek difference
  0.114-0.145), so the hard gate moved to 0.20. Side light now keeps the severity but
  withholds the pigment side (`pigment_side_reliable: false`). The two scored frames
  were 88 texture, T-zone 0.044-0.057 and U-zone 0.030-0.079. Re-running the first
  side-light reject now scores: texture 82, T-zone 0.040 / U-zone 0.077, pigment not
  assessed.
- Fourth session (owner, 2026-12-02 09:07, six new full-photo scans): all scored after
  the gate change; texture 75-81, T-zone 0.048-0.068, U-zone 0.061-0.165. Every frame
  was side-lit (cheek difference 0.090-0.157). A horizontal flip swaps the pigment side
  exactly, so the pigment map tracks the bright side under uneven light. Pigmentation
  is now reported as **not assessed** when `side_light` is true; the raw severity stays
  in the API for the lab. Texture, pores and shine remain usable.
- Fused recipe lab: the even-light group (front 0.028, left 0.047, right 0.063) fuses
  to one profile: front T-zone/pores/texture, right cheek from the left-turn view,
  left cheek from the right-turn view, and pigment only from assessed views. The
  fused routine chooses one treatment (e.g. assessed pigmentation → niacinamide) with
  SPF and safety notes. When no view assessed pigment, the routine says pigmentation
  was not assessed rather than calling the scan clear, and the caveat appears in the
  safety notes; a user-selected pigmentation concern can still drive the treatment.
  A 14:16 rerun with the front (0.102) and left (0.106) still side-lit left only the
  right-turn view assessed; the fused routine returned the foundation routine with
  “pigmentation was not assessed on the right cheek” and the matching safety note,
  not “clear”. Per-view cards are diagnostics, not three recipes. Tests cover oil control, texture,
  assessed/unassessed pigment, sensitive barrier, high-pigment frequency cap,
  combination reconciliation, fusion and the endpoints. The app now sends the
  fused profile and shows the same one routine.
- Budget and recipe: ₦25,000 covers the three basics plus a targeted step at the
  partner price (₦22,005); ₦20,000 leaves a ₦2,005 gap for the step; ₦15,000 is
  ₦630 short of the basics. The sample bundle is ₦25,000 retail → ₦22,005 partner;
  the ₦2,000 recipe fee is separate and there is no rebate. One-column slots at
  320; no overflow or small targets. A forced API failure disables the unlock;
  “Try again” recovers.
- Palette: `scripts/contrast_check.py` reports 22/22 text and control pairs pass.

Not yet verified: a real-face calibration run, real-device camera, TalkBack, 200%
zoom, Android back with a dialog open, LCP on a throttled phone, and the five-frame
photography. The design audit records these as UNVERIFIED. The three-angle flow and
fusion are verified with real photos plus a fake camera in the lab and app; the pose
endpoint is verified with real photos. Real webcam live-pose capture and a real phone
are not verified.

## Next

1. Calibrate the scan on a consented image set.
2. Run the Android and two-face passes on the three-angle app flow.
3. Replace the sample catalog with the vendor catalog and confirm stock, prices,
   NAFDAC status and delivery.
4. Create the Firebase project, enable Email/Password + Google, and add the web
   config and service account to Render.
5. Run one live Paystack test charge and confirm the Neon recipe and referral records.
6. Build the admin dashboard and the external-purchase guide.
7. Re-run the design audit and the six-axis craft review. Launch is still blocked
   by the real catalog, calibration, the live-device pass and the unconfirmed
   legal operator.
8. Consider a live client-side MediaPipe mesh behind a lazy-loaded flag only if the
   multi-MB camera download is acceptable for the target phone and data budget.
