# Scanner 99% release checklist

Status: working checklist, 2 December 2026.

This is the path from a working MVP to a scanner we can describe as **99% release
ready**. It is the deep-dive for Assurance 1 in
`docs/three-assurance-plan.md`; Android and scan-to-recipe are separate gates.
It is not a claim that every score is 99% exact. Exact score accuracy is not a
meaningful target for a cosmetic heuristic; **measurable tolerances** are.

The rule for this checklist:

> No item is checked without evidence. No accuracy claim is made until the
> relevant gate passes. If a metric fails, fix the metric or mark it “not
> assessed” — do not lower the threshold just to pass.

## What “99%” means here

| Gate | Target |
|---|---|
| API reliability | 99.5% of valid requests return a result; p95 < 1.5 s |
| Capture success | 99% of protocol-compliant captures return a reading, not a retake |
| Gate agreement | 99% pass/retake agreement with a human reviewer on the labelled set |
| Texture | 99% within ±15 points of the reference; 95% within ±10 |
| Pores | 99% within one category; 90% exact category |
| Shine | 99% within ±0.10; 90% within ±0.05 |
| Pigment, when assessed | 99% correct side; 99% within one severity tier; 90% exact |
| Repeatability | 99% of triplicates within texture ±5, shine ±0.03, same pigment tier/side when assessed |
| Fairness | every skin-tone, device and lighting subgroup ≥95% capture success; no subgroup error >2× the overall rate |
| Privacy | 100% consent recorded; 100% of production images deleted after scoring |
| Claims | 100% of user-facing copy reviewed; no diagnosis, cure, or “99%” claim |
| Accessibility | 100% of critical journeys pass 320 px, TalkBack, 200% zoom and reduced motion |

Pigment **assessment coverage** is reported separately. A side-lit photo that is
marked “not assessed” is not a wrong answer; it is an honest abstention. The goal
is to raise coverage in protocol-compliant light, not to force a side.

## Current status (2 Dec 2026)

Working:

- Face detection, pose guidance and the 30° three-angle capture.
- Face-span gate (0.22), sharpness gate (25), glare and side-light gates.
- Adaptive shine cut, per-zone diagnostics, `region_metrics`, `face_span`.
- API: `/scan/analyze`, `/scan/settings`, `/scan/pose`.
- Lab: live yaw, capture-time recheck, three-angle comparison, export.
- 71 backend tests; Vite build.

Not proven:

- Texture is uncalibrated and ranges 75–97 across sessions.
- Pores read “low” on almost every frame.
- Shine is adaptive but has no reference labels.
- Pigment is lighting-driven; side light is marked not assessed.
- One subject, one office; no tone/device/lighting matrix.
- No production persistence, monitoring or claims review.

Latest guided group: front −2.6°, left −33.5°, right +33.2°. All nine views
scored. Cheek light difference was 0.071 / 0.082 / 0.122, so pigment stayed not
assessed in every view.

---

## A. Contract and dataset

- [x] **A1. Lock the 99% contract.** Confirm the table above, or adjust the
  tolerances with the owner.
  - Done when: the targets are accepted and frozen for the first calibration
    round.
  - Evidence: owner instructed “proceed sequentially” on 2 December 2026; the
    table above is the working contract. No tolerance changes were requested
    before the first freeze.

- [x] **A2. Update the capture protocol for the 99% set.** Extend
  `docs/calibration-protocol.md` with pose, repeats, reference labels and the
  side-light rule.
  - Done when: the protocol has one page a stranger can follow, including
    front/left/right and three repeats.
  - Evidence: protocol revision 2, 2 December 2026.

- [x] **A3. Extend the manifest and validator.** Add `pose`, `repeat_group`,
  `label_texture`, `label_pores`, `label_pigment`, `label_side`,
  `label_lighting` and `consent_ref`.
  - Done when: `validate_calibration_set` rejects missing labels, missing
    consent, bad side/pigment combinations and mixed repeat groups.
  - Evidence: template updated; four validator tests in
    `api/tests/test_calibration_validator.py`; 31 tests pass.

- [ ] **A4a. Two-person rehearsal.** Owner-approved 2 December 2026. Two
  participants, one lighting condition each, three front repeats + left +
  right (10 frames), optional side-lit extra. Use
  `docs/pilot-rehearsal-sheet.md`.
  - Purpose: prove the protocol, manifest, validator, labels and repeatability
    workflow. This is **not** 99% evidence and does not satisfy A4b.
  - Done when: manifest valid; both participants labelled; repeatability note
    written.
  - Evidence: manifest + validator output + short note.

- [ ] **A4b. Full pilot (99% evidence).** 12 participants, 3 per tone, 3 poses,
  3 front repeats, 2 lighting conditions, 64 frames. Use
  `docs/pilot-collection-sheet.md`.
  - Deferred until A4a passes. The 99% gate still requires this set; the
    two-person rehearsal does not replace it.
  - Done when: the manifest is complete and the validator passes.
  - Evidence: manifest + validator output (pseudonymous only).

- [ ] **A5. Add reference labels.** A trained reviewer grades texture, pores,
  pigment severity and side from the photos, blind to the engine output.
  - Done when: every photo has a label and an inter-rater check on 10% of the
    set.
  - Evidence: labelled CSV + agreement note.

- [ ] **A6. Freeze a test split.** Tune on train/validation; never tune on the
  test split.
  - Done when: the split is recorded and locked before threshold changes.
  - Evidence: split file + hash.

- [ ] **A7. Consent and deletion evidence.** Record consent for every
  participant; delete the images and manifest after calibration.
  - Done when: consent log and deletion record exist.
  - Evidence: pseudonymous log + deletion date.

## B. Capture and quality gates

- [ ] **B1. Calibrate face span.** Validate 0.22 against human pass/retake,
  including 30° side views.
  - Done when: 99% gate agreement on the labelled set.
  - Evidence: confusion matrix.

- [ ] **B2. Calibrate sharpness.** Validate 25 against blur labels across
  devices.
  - Done when: 99% gate agreement; no sharp phone photo rejected.
  - Evidence: confusion matrix by device.

- [ ] **B3. Fix the exposure gate.** Replace the near-black fraction with a
  skin-tone-safe exposure metric (median/highlight percentile, not mean
  lightness).
  - Done when: dim and overexposed photos are separated without penalising deep
  skin.
  - Evidence: tone-stratified pass rates.

- [ ] **B4. Calibrate glare, contrast and side-light gates.** Validate 0.15
  glare, 0.02 contrast and 0.20 cheek difference.
  - Done when: 99% gate agreement; no well-lit photo blocked by side light.
  - Evidence: matrix by lighting.

- [ ] **B5. Validate the pose windows.** Front ±10°, left −34° to −16°, right
  +16° to +34°; capture-time recheck.
  - Done when: 99% of accepted captures are inside the pose window on the
  labelled set.
  - Evidence: yaw distribution + false-accept rate.

- [ ] **B6. Real-device camera matrix.** Android front, iPhone front, desktop
  webcam; Chrome, Safari, Firefox where available.
  - Done when: capture success ≥95% per device; no orientation/mirroring bugs.
  - Evidence: device matrix table.

- [ ] **B7. Beauty-filter advisory.** Detect over-smoothed frames and warn.
  - Done when: filtered frames are flagged, not silently scored as “very
  smooth”.
  - Evidence: before/after high-frequency energy test.

- [ ] **B8. Retake taxonomy and UX.** Every rejection has one clear action.
  - Done when: a user can recover from each code without guessing.
  - Evidence: 5-user unmoderated test.

## C. Metrics

- [ ] **C1. Texture calibration.** Rebuild the variance mapping so light,
  sharpness and device do not dominate; validate across tones.
  - Done when: 99% within ±15, 95% within ±10 of the reference.
  - Evidence: scatter/MAE/ICC by tone.

- [ ] **C2. Pore calibration.** Replace the “low everywhere” behaviour with
  thresholds that separate low/moderate/high.
  - Done when: 99% within one category, 90% exact.
  - Evidence: confusion matrix.

- [ ] **C3. Shine calibration.** Validate the adaptive cut across tones and
  light; confirm T/U ordering.
  - Done when: 99% within ±0.10, 90% within ±0.05.
  - Evidence: scatter by tone/light.

- [ ] **C4. Pigment validity.** Build an illumination-invariant pigment method,
  or keep the not-assessed rule.
  - Done when: on the labelled side-lit set, the assessed side is correct 99% of
    the time; coverage is reported.
  - Evidence: flip test + side accuracy + not-assessed rate.

- [ ] **C5. Yaw-aware zones.** The cheek masks must stay on the cheek at 30°.
  - Done when: zone labels agree with the reviewer on the three-angle set.
  - Evidence: label agreement table.

- [ ] **C6. Uncertainty in copy.** The reading says “not assessed” when the
  metric is not trustworthy; no false side.
  - Done when: 100% of low-confidence cases are labelled.
  - Evidence: copy audit.

- [ ] **C7. Engine versioning.** Every stored scan records the engine and
  calibration version.
  - Done when: no delta comparison can mix versions.
  - Evidence: schema + migration.

## D. Repeatability and fairness

- [ ] **D1. Same-session triplicates.** Three scans, same light/device.
  - Done when: 99% within texture ±5, shine ±0.03, same pigment tier/side when
  assessed.
  - Evidence: repeatability table.

- [ ] **D2. Cross-session repeatability.** Same person, same light, different
  day.
  - Done when: 95% within the same tolerances.
  - Evidence: paired table.

- [ ] **D3. Skin-tone fairness.** Deep, medium-deep, medium, light.
  - Done when: every group ≥95% capture success; no error >2× overall.
  - Evidence: stratified report.

- [ ] **D4. Lighting fairness.** Daylight, office, side light, dim, glare.
  - Done when: every condition meets the capture target; pigment coverage is
  reported separately.
  - Evidence: stratified report.

- [ ] **D5. Device fairness.** Front cameras and uploads.
  - Done when: no device group below 95% capture success.
  - Evidence: device report.

- [ ] **D6. Makeup, product and facial hair.** Measure the shift, do not guess.
  - Done when: the copy warns appropriately and the metrics stay within
  tolerance or are marked not assessed.
  - Evidence: paired before/after set.

- [ ] **D7. Pose repeatability.** The same guided 30° pose should repeat.
  - Done when: 95% of guided poses land in the window; labels stable.
  - Evidence: yaw + zone-label table.

## E. Engineering and reliability

- [ ] **E1. API error budget.** 99.5% success for valid requests; p95 < 1.5 s.
  - Done when: measured over a 1,000-request run.
  - Evidence: latency/error report.

- [ ] **E2. Rate limits and abuse.** Protect `/scan/analyze` and `/scan/pose`.
  - Done when: per-session/per-IP limits are enforced and tested.
  - Evidence: load test.

- [ ] **E3. Golden-image tests.** Fixed images for pass, retake, pose, side light
  and span.
  - Done when: every gate has a test that fails on a threshold change.
  - Evidence: test suite.

- [ ] **E4. CI regression.** Backend tests, build, browser smoke and calibration
  benchmark run on every change.
  - Done when: CI is green and a regression blocks merge.
  - Evidence: CI config + run.

- [ ] **E5. Monitoring and alerts.** Error rate, latency, retake mix, not-assessed
  rate.
  - Done when: dashboards and alerts exist for the production scanner.
  - Evidence: dashboard links.

- [ ] **E6. Persistence and deletion.** Neon records scores, consent and engine
  version; no image is stored.
  - Done when: deletion and retention tests pass.
  - Evidence: schema + deletion test.

- [ ] **E7. Security and privacy.** No image in logs, no third-party face
  service, signed guest tokens, CORS.
  - Done when: the privacy checklist is signed.
  - Evidence: audit.

## F. Product, claims and release

- [ ] **F1. Calibration notice.** Keep “Calibration pending” until the gates
  pass.
  - Done when: the notice is removed only by the release owner.
  - Evidence: release note.

- [ ] **F2. Claims review.** Cosmetic observations, “may”, ranges, no diagnosis,
  no cure, no “99%” claim.
  - Done when: every user-facing sentence is reviewed.
  - Evidence: claims checklist.

- [ ] **F3. Legal and privacy.** NDPA consent, age policy, deletion, vendor
  terms.
  - Done when: counsel signs off.
  - Evidence: signed documents.

- [ ] **F4. Accessibility and real devices.** 320 px, TalkBack, 200% zoom,
  Android back, reduced motion, 44 px targets.
  - Done when: the critical journeys pass on a real phone.
  - Evidence: test recordings.

- [ ] **F5. Release and rollback.** Versioned deploy, rollback, incident owner.
  - Done when: a rollback has been rehearsed.
  - Evidence: runbook.

## G. Evidence and sign-off

- [ ] **G1. Calibration report.** One report with all per-metric stats,
  stratified by tone/device/light, plus the not-assessed rate.
  - Done when: the report is reproducible from the frozen test split.
  - Evidence: report + script.

- [ ] **G2. Independent review.** A second reviewer checks the labels and the
  report.
  - Done when: no unresolved disagreement on the test set.
  - Evidence: review note.

- [ ] **G3. Release sign-off.** All P0 gates pass; P1/P2 have owners and dates.
  - Done when: the checklist is signed.
  - Evidence: signed checklist.

---

## Priority

**P0 — release blockers**

- A1–A6: contract, protocol, manifest, pilot, labels, frozen split.
- A4a is a rehearsal only; A4b is the release data set.
- B1–B5: quality gates and pose windows.
- C1–C5: texture, pores, shine, pigment, zones.
- D1–D3: repeatability and tone fairness.
- E1, E3, E4: error budget, golden tests, CI.
- F1–F3: calibration notice, claims, legal.
- G1–G3: report, review, sign-off.

**P1 — needed for a safe launch**

- B6–B8: device matrix, filter advisory, retake UX.
- D4–D7: lighting/device/makeup/pose subgroups.
- E2, E5–E7: rate limits, monitoring, persistence, security.
- F4: accessibility and real devices.

**P2 — after launch readiness**

- Broader monitoring, more devices, additional tones and conditions.

## Work order

1. **A1–A3** — freeze the contract, protocol and manifest. **Done.**
2. **A4a** — two-person rehearsal: prove the kit, not accuracy.
3. **A4b–A6** — full pilot, labels, frozen test split.
3. **B1–B5** — calibrate the gates on that set.
4. **C1–C5** — calibrate the metrics; pigment is the hard one.
5. **D1–D3** — repeatability and tone fairness.
6. **E1–E4** — reliability and regression.
7. **F1–F5** — claims, legal, accessibility, release.

Do not skip to “99%” marketing before G1–G3. A working MVP is not a validated
scanner.
