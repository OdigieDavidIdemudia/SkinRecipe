# Design audit — 1 December 2026

Scope: the home, scan, scan modal, reading (including the sample budget rail) and
legal surfaces after Direction 02 (Daylight Clinic). Tested at 320, 390 and 1440 px,
light and dark. Evidence: Playwright screenshots in `web/test-artifacts/` (local,
gitignored), the contrast script, and code inspection.

Legend: **PASS**, **FAIL**, **N-A**, **UNVERIFIED**. No item is marked PASS without
evidence.

## A0–A19

| ID | Result | Evidence |
|---|---|---|
| A0 | PASS | `design/projects/skinrecipe.json` is confirmed, `open` is empty. |
| A1 | PASS | App and admin R1, home R2; the budget-rail thesis and approval are recorded. |
| A2 | PASS | No section-2 ban on the built surfaces. The saffron/bone palette override is recorded with a reason. |
| A3 | PASS | No scan ID, hash, model name or internal key appears on a user screen. |
| A4 | PASS | 320, 390 and 1440 px: `scrollWidth === clientWidth`; no horizontal scroll. |
| A5 | PASS | Every visible target is ≥44 px; primary buttons 48 px. Playwright target sweep is empty. |
| A6 | PASS | Every status carries a word: “Sample only”, “Free reading”, “Moderate”, “Mild”, “Retake”. |
| A7 | PASS | No clipped or overflowing text at 320/390/1440 in the captured screens. |
| A8 | PASS | `scripts/contrast_check.py`: 22/22 text and control pairs pass 4.5:1 / 3:1. |
| A9 | PASS | With reduced motion emulated, transition duration is 1e-05s and scroll behaviour is auto. |
| A10 | PASS | One h1 per page; header/nav/main/footer landmarks; visible labels; real controls; icon-only theme toggle has an aria-label. |
| A11 | PASS | Radix Dialog: focus trap, Escape closes, and focus returns to the trigger in both dialogs (tested). |
| A12 | PASS | Button labels are `white-space: nowrap`; no wrap at 320/390. |
| A13 | PASS | One primary style and one label per intent: “Scan my skin”, “Read my photo”, “Unlock my routine”. |
| A14 | PASS | The sample reading, sample catalog and sample routine are labelled “Sample only”; no invented proof, stats or testimonials. |
| A15 | PASS | Scan loading, retake and error states; budget loading, error and retry states; no-reading state; the home has no dynamic lists. |
| A16 | PASS | Transitions are 120 ms. The card entrance is 220 ms, the meter fill 300 ms and each finding highlight 180 ms; the sequence plays once and replays on demand. The photo scan overlay loops only while a real request is pending. Reduced motion disables the transitions. |
| A17 | PASS | Home uses split hero, step strip, capability list, limits panel, FAQ and final CTA. |
| A18 | PASS | No console errors on load of the home, scan, reading or legal pages. |
| A19 | PASS | Theme, tone, emotional job and avoid list are recorded; no pink, stock-face or gender cliché. |

## M1–M15 (phone)

| ID | Result | Evidence |
|---|---|---|
| M1 | PASS | 320 and 390 px: no horizontal scroll, including the budget rail and sample routine. |
| M2 | PASS | Every target ≥44 px; primary 48 px; the budget slider is a 44 px control. |
| M3 | UNVERIFIED | No fixed bottom action; header safe-area inset not tested on a notched device. |
| M4 | UNVERIFIED | Body 16 px, labels 14 px, status 12 px; 200% text zoom not tested. |
| M5 | PASS | Online-only is stated; an offline banner says the scan needs a connection. |
| M6 | PASS | Camera and upload are disabled until the consent box is checked; real-device prompt not tested. |
| M7 | PASS | The selected photo survives a failed upload; tested with a 422 no-face response. |
| M8 | N-A | Online-only; no queued writes. |
| M9 | UNVERIFIED | LCP on a throttled 4G profile not measured. |
| M10 | UNVERIFIED | Submit validation and announced errors exist; no blur validation on the optional budget. |
| M11 | N-A | No bottom navigation. |
| M12 | UNVERIFIED | Escape closes dialogs; Android back with a dialog open not tested. |
| M13 | N-A | No PWA install prompt yet. |
| M14 | UNVERIFIED | Dark mode persists; rotation not tested. |
| M15 | UNVERIFIED | TalkBack pass not recorded. |

## D1–D15 (deployment)

D1 PASS: no secrets in the repository; `.env.example` carries keys only. D5 PASS:
the scan image is not stored. D6 PASS: `/health` does not touch a paid dependency.
D2, D3, D4, D7, D8, D9, D11, D12, D13, D14, D15 are N-A or UNVERIFIED because the
product is not deployed, has no database or protected routes yet, and has no rate
limit or alerting. D10 is UNVERIFIED: the scan endpoint is CPU-expensive and must be
rate-limited before production.

## Scan modal — quick engine test

| Check | Result | Evidence |
|---|---|---|
| Opens from CTA | PASS | Header, hero and final CTAs open the Radix dialog; focus starts on the consent checkbox. |
| Consent | PASS | Camera and upload are disabled until consent; the copy states the photo is deleted after scoring. |
| Auto-scan | PASS | Taking or picking a photo calls the engine immediately; there is no separate “Read my photo” step. |
| Result | PASS | Mocked 200 renders texture, pores, oiliness and pigmentation; “See the full reading” hands off to `/preview`. A real 422 shows the retake state. |
| Focus | PASS | Escape closes the dialog and returns focus to the trigger button. |
| 320 | PASS | Dialog 294px; no horizontal scroll; consent, camera/upload, result, retake and close are reachable; actions stack. |
| Camera flow | PASS | A fake camera stream verifies camera open → take photo → automatic scan. A real webcam pass is still UNVERIFIED. |

## Budget rail — sample (reading screen)

| Check | Result | Evidence |
|---|---|---|
| 25,000 | PASS | Required routine + treatment; four slots covered; unlock enabled. |
| 20,000 | PASS | Required routine covered; ₦5,000 treatment gap; unlock enabled. |
| 15,000 | PASS | ₦2,500 short of the minimum; required and treatment slots “Not yet”; unlock disabled. |
| Sample reveal | PASS | No-payment dialog; four sample products; totals ₦25,000 → ₦22,005 → −₦1,500 → ₦20,505; “Sample only”. |
| 320 | PASS | One-column slots; no horizontal scroll; targets ≥44; rail scrolls. |
| API | PASS | `POST /api/v1/recipe/preview-budget` 200; 11 budget tests, 21 total. |
| Failure + retry | PASS | Forced API abort; unlock disabled; “Try again” recovers the 20k state. |
| Payment | N-A | Paystack is not connected; the sample routine is not an order. |

## Craft review — home (R2)

| Axis | Score | Note |
|---|---|---|
| Idea | 5 | Daylight clinic + budget rail is specific to this product. |
| Memorability | 4 | The animated reading card and “Skin, read in daylight” are memorable; the face-mesh stage was rejected. |
| Imagery and craft | 3 | The card and sun field are designed, but the five-frame photography is still pending. |
| Type and rhythm | 4 | Newsreader, Public Sans and IBM Plex Mono work; the type section is strong. |
| Completeness | 4 | No placeholders; the sample-routine dialog is explicit; the reading screen’s budget rail is built in sample form; Paystack and the real catalog are missing. |
| Interaction | 4 | Scan, replay, retake, reading and dialog work; the reading screen’s budget rail is built in sample form; the home’s replay is local. |
| **Total** | **24/30** | **Below the 26/30 floor.** |

The owner rejected the face-mesh hero as stick-figure-like, so the score returned to the
animated reading card. The home is an R2 surface; the budget rail is R1 on the reading
screen, so it does not lift the home’s craft score. The five-frame photography is the
home’s imagery lift. Re-score the home after the photos. The product is still not
launch-ready.

The photo scan overlay is a zone scan, not a heatmap: no severity maps, no diagnosis
and no stock face. The card sequence plays once and replays on demand; the photo
overlay is a real loading state.

## Blockers

- Photography: five frames not shot; imagery cannot reach 4 until they are.
- Budget rail: built in sample form; the production vendor catalog, Neon persistence,
  Paystack and auth are missing.
- Calibration: no real-face calibration run; the reading screen says so.
- Legal: operator name, address and privacy contact are UNCONFIRMED; launch is blocked.
- Real-device checks: camera, TalkBack, 200% zoom, LCP, Android back.

This build is a well-directed draft, not a shippable release.
