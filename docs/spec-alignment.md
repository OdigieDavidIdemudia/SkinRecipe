# Spec alignment

Status: 2 December 2026.

Sources:

- `skin_recipe_app_function_spec.json` — v1.4.0-mvp
- `scan_and_user_intelligence.json` — v1.3.0-mvp
- `skin_recipe_architecture_spec (1).json` — v1.0.0-mvp
- `skin_recipe_engine_spec.json` — v1.1.0-mvp

This is the bridge between those specs and the code. It records what is built,
what is partial, what is deliberately different, and what is still missing.

## Status

| Spec engine | Status | In the build / gap |
|---|---|---|
| ENG-1.1 Camera & Quality Gatekeeper | Partial | MIME/size, brightness, glare, sharpness, face span, pose, side light. Device metadata, beautification advisory and the spec’s un-mirror convention are not implemented. |
| ENG-1.2 Facial Scan & Texture Scoring | Partial | Five zones, texture, pores, T/U shine, pigment, per-zone diagnostics. Uncalibrated; pigment is not assessed under side light. |
| ENG-1.3 Skin Type & Diagnostic Reconciliation | Partial | Combination candidate, dehydration, sensitive barrier, high-pigment cap, reconciled skin type, diagnostic flags, frequency cap. T-zone rule uses 0.08, not the spec’s 0.30 (see deviations). |
| ENG-A.1 Ingredient Conflict & Safety | Partial | Retinoid + AHA/BHA and acid + benzoyl blocks, SPF 30+, barrier filter, 2x/week cap, safety notes. No product-level concentration/slot approval yet. |
| ENG-A.2 Budget Routine Synthesis | Partial | Partner-price allocation, three basics, targeted step, AM/PM plan, active nights, budget gap. Production catalog and SPF cast metadata still missing. |
| ENG-A.3 Results Timeline | Built | Focus, earliest/typical/full windows and milestones. |
| ENG-B.1 Promo / Unlock | Built | Users, 100-account promo, Paystack initialize/verify, recipe ownership. |
| ENG-B.2 WhatsApp 10% handoff | Not built | No order intent or handoff. |
| ENG-B.3 Recipe card / fulfillment | Partial | On-screen recipe and print view; no vendor handoff. |
| ENG-2.1 Identity / Deferred Auth | Partial | Guest scan; Firebase Auth (email/password + Google) at unlock; recipe/payment tied to UID. First name/vibe/timezone not wired. |
| ENG-2.2 Humanized Copy | Partial | Reading, budget, reasons and recipe are humanized; no 800-variant bank. |
| ENG-2.3 Return-Scan Delta | Not built | Needs persistence, baseline and engine version. |
| ENG-2.4 Calendar `.ics` | Not built | No schedule generator. |

## What is now wired: scan → recipe (backend + lab)

The three-angle scan is the default in the lab. `POST /api/v1/scan/fuse` takes
the front/left/right summaries and returns one profile:

- front: T-zone, pores, texture, central pigment (forehead/nose/chin);
- front cheek flags are not used; a cheek must come from the side view that
  exposes it;
- left-turn: right cheek, plus central zones (forehead/nose/chin);
- right-turn: left cheek, plus central zones;
- the far cheek in a side view is ignored;
- pigment only from views where it was assessed;
- no assessed view → pigment marked not assessed;
- `pigment_coverage` records which zones were assessed; one assessed side view
  leaves the other cheek unassessed, so a “none” result is not reported as a
  clear scan.

The product app now uses the three-angle flow: **Scan my face** starts front,
left and right, then fuses them into one profile. Upload remains a single-photo
fallback. There is no separate three-angle button.

`POST /api/v1/recipe/preview-budget` accepts the fused (or single) `scan`
summary. The service derives flags and uses them before choosing products:

- **Combination candidate** when T-zone shine is meaningfully above U-zone and
  the self-report is normal/oily (or absent).
- **Dehydrated barrier** when texture < 55 and U-zone < 0.20.
- **Sensitive barrier** when the self-report is sensitive or barrier support is
  a selected concern.
- **High pigment** when assessed pigment is moderate/severe; this caps active
  frequency at 2×/week.
- **Pigment caveat** when pigment is not assessed or the light is uneven.
  Pigment is then not used as a scan goal, the routine does not call the scan
  clear, and the caveat is surfaced in the safety notes. A user-selected
  pigmentation concern can still drive a treatment.
- **Pores / T-zone oil** add the `acne` goal.
- **Rough texture** adds the `dullness` goal.
- **Assessed pigment** adds the `hyperpigmentation` goal.

The routine response now includes:

- `scan_signals` (`pores_visible`, `t_zone_oily`, `texture_rough`, `pigment`,
  `pigment_caveat`, `barrier_priority`, `diagnostic_flags`, `goals`, `basis`)
- `reconciled_skin_type`
- `diagnostic_flags`
- `max_weekly_active_frequency`
- `barrier_priority`
- `spf_enforced`
- `blocked_combinations`
- `safety_notes`
- `treatment_reason`
- `plan` — ordered AM/PM steps, active nights and a beginner note
- `timeline` — focus, earliest/typical/full days and milestones
- `totals` — retail, partner price, savings, recipe fee and due today

The Scan Lab’s **Fused routine** and the customer app both show the fusion
basis, the reason, the safety notes, the products and the totals. The per-view
cards are diagnostics; they do not each produce a recipe.

The scan stays guest-first. `/payments/initialize`, `/payments/verify` and the
recipe lookup require a Firebase ID token, verified by the API. The first 100
accounts get a free recipe (one per Firebase UID); after that the ₦1,500 fee is
initialized with the account email and verified. Neon stores the user, recipe
JSON, status, reference and amounts; no photo is stored.

## Deliberate deviations

1. **T-zone threshold is 0.08, not 0.30.** The spec’s 0.30 assumes a shine scale
   that reaches 0.3+. Measured values are 0.02–0.16. At 0.30 the combination
   rule never fires. The 0.08 value is provisional until calibration.
2. **Texture rough is < 60.** Measured scores are 75–97; the rule rarely fires.
   That is the current scale, not proof that texture is always smooth.
3. **Pigment is not assessed under side light.** The spec expects a side; the
   flip test showed the side follows the light. Honest abstention is better than
   a false side.
4. **Mirroring is user-view.** The spec says un-mirror for anatomical left/right;
   the product mirrors preview and capture so “left” means the user’s left.
5. **Image is deleted after scoring.** The old architecture schema has
   `image_storage_url`; the product does not store it.
6. **Unlock price/promo/commerce** follow `docs/product-decisions-2026-12-02.md`,
   not the older engine spec.
7. **Budget is checked against the partner price, not retail.** The spec allocates
   using `retail_price_ngn`. The product budget is what the user can spend, and
   the checkout uses the partner price. Retail is shown for comparison. This also
   removes false “add ₦X” messages when the discounted price already fits.
8. **No unlock-fee rebate.** The owner set a flat ₦1,500 recipe fee and a
   vendor-funded partner discount. The bundle total is the partner price; the fee
   is separate. The 100-recipe launch promo removes the fee, not the product cost.
9. **Identity is required at unlock, not at scan.** The spec defers auth; the
   product keeps the scan guest-first but requires Firebase sign-in before a
   paid/free unlock so Paystack has a real email and the recipe has an owner.

## Not built yet

- Live vendor price/stock feed and product-level concentration, size, NAFDAC
  status and terms. The OBF catalogue currently supplies names, barcodes, INCI
  and images with indicative NGN prices.
- WhatsApp handoff, `.ics` export and the external-purchase guide.
- Admin dashboard, monitoring and the full calibration set.

## Tests

- 71 backend tests pass.
- Scan → recipe tests cover oil control, texture, assessed pigment, unassessed
  pigment, sensitive barrier, high-pigment frequency cap, combination
  reconciliation, clear-scan foundation-only and the endpoint.
- 4 manifest-validator tests.
- The end-to-end browser flow was run with a real scan: T-zone shine →
  treatment included → “Chosen for T-zone shine” → SPF enforced.
