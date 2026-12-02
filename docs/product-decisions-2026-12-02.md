# Product decisions — 2026-12-02

Answers from the owner that unblock the scan, routine and commerce specs. These
override the conflicting wording in the earlier specs until those files are
consolidated.

## Locked

| Area | Decision |
|---|---|
| Left/right | **User-view.** Mirror the preview and the capture. “Left cheek” means the user’s left. |
| Recipe unlock | **₦1,500 flat.** |
| Launch promo | **100 free recipes**, guest token plus a device/IP cap. |
| Commerce | WhatsApp is **optional**. The core product is the paid recipe. A user can buy the recipe and shop anywhere. The WhatsApp order is a convenience, not the primary conversion. |
| Photo retention | **Delete after scoring.** Keep derived scores only. |
| 2-hour check | **Optional, prompted after the first scan.** Never block the free reading. |
| Claims | **Cosmetic observations, “may”, no diagnosis.** Internal code can say diagnostic; user copy says observations/signals. |
| Build order | Calibrate in parallel. On 2 Dec the owner approved wiring the fused scan, budget, recipe, Paystack and the Neon deploy so the MVP can go live; calibration remains a release gate. |
| Catalog | **1 vendor, 15–25 SKUs** for v1. |

## Implications

### Scan

- Remove the spec’s “un-mirror for anatomical left/right” step or reverse it.
  The convention is: preview and captured frame are both mirrored, so the
  reading’s left/right matches the user’s left/right.
- The brightness gate still needs a real exposure definition. The current
  `brightness_score` is the share of pixels above a near-black floor and passes
  dim faces. This is the first post-retest fix.
- The spec’s `T-zone − U-zone ≥ 0.30` combination rule and `< 60` texture rule
  do not match the measured scales (shine 0.02–0.16, texture 90–97). Rescale or
  recalibrate before using those rules.
- Side light is a **warning**, not a routine rejection. Warn above 0.06, reject
  only above 0.20. When side light is present, **pigmentation is marked not
  assessed** (`pigment_assessed: false`), with the raw severity kept for the
  lab. A horizontal flip of the same photo swaps the pigment side exactly, so
  the metric tracks the lit side rather than anatomy under uneven light.
  Office lighting should still produce texture, pore and shine readings.
- The image URL in the old architecture schema must be removed or left unused.
  No production photo storage.
- The 2-hour check is a single optional prompt after the first scan, with a
  “remind me later” path. The product still works without it.
- **Superseded 2 Dec (evening):** the owner accepted the fused lab result and
  asked for the app to use the three-angle scan. **Scan my face** now captures
  front, left and right, fuses one profile and builds one recipe; upload is a
  single-photo fallback.
- The lab validates the three-angle poses with **live yaw** and auto-captures
  only inside a 30° window. The product uses timed guidance for the MVP; live
  yaw can move into the app after the real-device pass.

### Recipe and commerce

- The unlock is the revenue event. The WhatsApp 10% is a **partner perk** and
  must not reduce the ₦1,500 recipe fee.
- Recommended funding: **vendor-funded 10%**, no recipe-fee rebate. If the
  platform funds it, treat it as a marketing cost with a cap.
- The promo counter must be real and atomic. A guest token plus per-device/IP
  limit, not a fake countdown. No phone number required for the free claim.
- The routine engine now uses a real 25-product catalogue imported from Open
  Beauty Facts (names, barcodes, INCI, images). NGN prices and vendors are
  indicative seeds; connect the live vendor price/stock/NAFDAC feed before
  charging real customers.

### Copy and safety

- Timeline copy uses ranges and “may”, e.g. “some people notice surface change
  in 2–4 weeks; pigmentation can take 4–8+ weeks.” No promises.
- Internal terms like `diagnostic_flags` stay in code. The UI says
  “observations” or “what the photo reads”.
- Add pregnancy/breastfeeding, allergy/patch-test, prescription-retinoid,
  eczema/rosacea, post-procedure and age/minor guards before recommending
  actives.
- No medical claims, no “treatment”, no “cure”.

## Still open

1. Who funds the WhatsApp 10% — vendor or platform? Recommendation: vendor.
2. The exact device/IP cap for the 100 free claims.
3. The first vendor and the 15–25 SKU list, with actives, concentrations,
   SPF rating, cast/finish, NAFDAC status, size, stock and last-verified date.
4. Claims review for “hyperpigmentation” and the timeline ranges.
5. NDPA consent/deletion wording and the age policy.

## Next

1. Real-device Android pass, then two-face assurance.
2. Replace the sample catalog with the real vendor SKUs and confirm stock,
   prices and NAFDAC status.
3. Firebase Auth at the unlock boundary is wired (email/password + Google); the
   recipe and payment are tied to the UID. A future pass can merge older guest
   recipes by guest token if needed.
4. Add the optional WhatsApp handoff, `.ics` export and order logging.
5. Finish the 99% calibration set (A4a rehearsal → A4b pilot → gates).

Already wired on 2 Dec: three-angle app scan, fused profile, partner-price
budget, AM/PM plan, timeline, Paystack initialize/verify, 100-recipe promo and
the Neon recipe/promo schema.
