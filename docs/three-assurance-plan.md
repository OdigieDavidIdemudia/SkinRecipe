# Three assurances

The product has three separate questions. They are not the same test, and a
perfect scanner does not answer the second or third one.

| # | Question | Current answer | Status |
|---|---|---|---|
| 1 | Can it scan a face properly? | Yes on the owner’s webcam; not yet proven on other faces | Partial |
| 2 | Does it work on Android? | Not tested on a real Android device | Unverified |
| 3 | Can the scan drive the recipe? | **Yes in the lab** — scan flags select the treatment, with safety rules and reasons. The customer app is not wired yet. AM/PM steps and timeline are still missing. | Lab-only |

The 99% scanner checklist (`docs/scanner-99-checklist.md`) is the deep-dive for
Assurance 1. It is not the whole product plan.

## 1. Face scan

### What is proven

- MediaPipe finds the face, crops it, and maps the five zones.
- The quality gates, pose guide, 30° three-angle capture and capture-time yaw
  recheck work on the owner’s webcam.
- The engine returns texture, pores, T-zone/U-zone shine and pigment; pigment is
  withheld when the light is uneven.
- The owner’s guided set hit front −2.6°, left −33.5°, right +33.2°.

### What is not proven

“It works on my face, so it will work for others” is not a safe inference.

- The face **detector** is general, but the **gates and scores** are tuned on one
  person, one camera and one room.
- Skin tone, lighting, glasses, hair, makeup and device change the result.
- Pigment already fails under side light on the owner’s own face.
- Pores read “low” on almost every frame; texture ranges 75–97.

### Assurance test

Two additional people (the owner plus two, or two others), three scans each:

- front, left, right in one light per person;
- one person on Android, one on webcam if possible;
- at least one medium-deep or deep tone beyond the owner;
- no makeup, no filter, consent recorded.

Pass for this stage:

- 3/3 people return a reading;
- no false `face_too_small` or `lighting` rejection on a visibly good frame;
- three front repeats within ±10 texture points on the same light;
- the reviewer can explain every rejection.
- This is a smoke test, not 99% evidence.

## 2. Android

### What is proven

- The web app uses standard `getUserMedia`, canvas, `FormData` and `fetch`.
- The API is device-agnostic.
- The UI has been tested at 320/390 px in a desktop browser.

### What is not proven

- Real Android Chrome or Samsung Internet.
- Camera permission allow/deny, front-camera orientation and mirroring.
- File upload from the Android picker.
- Performance and memory at 1280 px.
- Android back button with a dialog or route open.
- Safe areas, notch and soft keyboard.
- `createImageBitmap` support in the browser version.

### Assurance test

On one real Android phone:

1. Open the app over HTTPS or `localhost` through the dev tunnel.
2. Allow camera, scan a face, read the result.
3. Deny camera, confirm upload fallback.
4. Run the 3-angle pose check.
5. Upload a photo from the phone.
6. Open the reading, budget rail and sample routine.
7. Press Android back with the scan modal open.
8. Check 44 px targets, no horizontal scroll, no console errors.
9. Save screenshots and the device/browser version.

Pass: one full camera scan and one upload complete on Android, the result has
the same shape as web, no blocker, no blank camera, no orientation/mirroring
bug, and the back button does not trap the user.

## 3. Scan → recipe

### Current reality

**The scan now drives the treatment choice in the lab.** `POST
/api/v1/recipe/preview-budget` accepts an optional `scan` summary and derives:

- combination candidate from T-zone shine;
- dehydration / barrier priority;
- pores and T-zone oil → `acne` goal;
- rough texture → `dullness` goal;
- assessed pigment → `hyperpigmentation` goal;
- unassessed pigment → no pigment goal, with a visible caveat;
- sensitive/high-pigment → 2×/week active cap and barrier-first filtering.

The response returns `scan_signals`, `goals`, `diagnostic_flags`,
`max_weekly_active_frequency`, `barrier_priority`, `spf_enforced`,
`blocked_combinations`, `safety_notes` and `treatment_reason`. The Scan Lab’s
**Fused routine** sends front/left/right to `/api/v1/scan/fuse`, gets one profile,
and shows one routine. The per-view cards are diagnostics, not three recipes.

The customer app now calls the budget endpoint **with** the fused scan and shows
the same one routine. The ordered AM/PM steps and timeline are included. The
production catalog is still missing; the MVP uses the labelled preview catalog.
See `docs/spec-alignment.md`.

### Implemented

0. **Fusion:** front/left/right become one profile. Front owns T-zone, pores,
   texture and central pigment; front cheek flags are ignored. Left-turn supplies
   the right cheek plus central zones; right-turn supplies the left cheek plus
   central zones; the far cheek is ignored; pigment only from assessed views.
   `pigment_coverage` marks any zone that was not assessed, so one assessed side
   view is not reported as a clear whole-face scan. `POST /api/v1/scan/fuse`.
1. **Scan flags:** texture roughness, visible pores, T-zone oil, assessed
   pigment, dehydration, sensitive barrier, high pigment. Unassessed pigment is
   a caveat, not a goal.
2. **Reconciliation:** scan goals + self-reported concerns; normal/oily becomes
   combination when the T-zone is oily; the user’s concern is never silently
   dropped.
3. **Goal mapping:** pores/T-zone oil → `acne`; texture → `dullness`; pigment →
   `hyperpigmentation`; barrier/dehydration → `barrier_repair`; clear → no
   treatment.
4. **Priority:** scan-matched treatment first, then user concern, then price.
   Foundation slots stay first.
5. **Safety:** strong actives held back on barrier priority; SPF 30+;
   high-pigment/sensitive frequency cap of 2×/week; conflict blocks.
6. **Explanation:** “Chosen for T-zone shine”, “Chosen for assessed
   pigmentation”, “Chosen for your concern: dark spots”, plus the caveat when
   pigment is not assessed.

### Still to build

- Ordered AM/PM steps with application text.
- Timeline projection and milestones.
- Production catalog with concentrations, SPF cast/finish and stock.

### Assurance test

Six deterministic scenarios:

| Case | Expected |
|---|---|
| Oily T-zone, visible pores, no pigment | oil-control treatment + SPF |
| Rough texture, no pores | gentle exfoliation/niacinamide + SPF |
| Pigment assessed, mild | brightening + SPF |
| Pigment not assessed | no pigment-only claim; no unnecessary brightening |
| Sensitive/barrier | barrier-first, no strong acid |
| Clear scan, no concerns | foundation only, no random active |

Also test:

- tight budget → foundation first, no treatment;
- active + no SPF → SPF forced;
- retinoid + AHA → conflict blocked;
- the UI shows the reason for the treatment.

Pass: every scenario selects a treatment that matches the flags (or foundation
only when clear), no unsafe pairing, SPF enforced, budget respected, and the
reason is visible.

This is a deterministic rule engine. It can be tested **before** the scanner is
99% accurate. Do not wait for calibration to wire it.

## Revised order

1. **Fused recipe lab test + app wiring** — **done** 2 Dec 2026; 70 tests pass.
   The app uses the three-angle scan, fuses one profile, builds a partner-price
   budget recipe with AM/PM steps and a timeline, and unlocks through Firebase
   Auth + Paystack or the 100-recipe promo. Neon stores users, recipes and promo
   records; no photos are stored.
2. **Android smoke test** — one real phone, real camera and orientation.
3. **Two-face assurance test** — owner plus two, or two others.
4. **Real catalog + live Paystack** — replace the sample SKUs, run a test charge,
   and confirm the Neon records.
5. **99% scanner calibration** — the full 12-person set.

Do not claim “99%” from the first three. They answer different questions:
capture, device, and product logic.
