# Scan tuning on SCIN (December 2026)

## What was tested

- **Data:** 400 images of the head and neck from Google's SCIN dataset, downloaded with
  `python -m api.tools.fetch_scin`. The contributors consented, and the
  [SCIN Data Use License](https://github.com/google-research-datasets/scin/blob/main/LICENSE)
  allows reuse with attribution and forbids re-identification. The images live
  in `data/scin/`, which is gitignored, and are used for offline testing only.
- **Labels:** each image has dermatologist condition labels. We mapped these to
  four concerns: breakouts, redness, dryness and dark spots. "Looks healthy"
  cases were the comparison group.
- **Skin tone mix of the 387 scored images:** 56 deep (FST 5–6), 242 medium and
  89 light. Deeper tones were picked first.
- **Method:** `python -m api.tools.evaluate_scin`. No image contained a full,
  front-facing face, so every image was scored as a skin patch using the same
  OpenCV measures as the product.

## Result

None of the current pixel measures separates a concern from the rest.

AUC is the chance that an image with the concern scores higher than one
without it. 0.5 means no signal; a usable detector needs at least about 0.75.

| Concern | Best measure | AUC |
|---|---|---|
| Breakouts | red spots | 0.49 |
| Redness | redness | 0.51 |
| Dryness | shine | 0.61 |
| Dark spots (14 images) | pigment | 0.58 |

The full numbers are in `data/scin/report.json`.

## What this means

1. **Redness and red-spot measures stay hidden from users.** Showing them would
   give confident-sounding results that are wrong about as often as a coin
   flip.
2. **The reading now says what it checks and what it cannot see,** carries an
   "Early version" tag, and asks "What bothers you most?". The routine follows
   that answer even when the photo cannot show it.
3. **Hand-tuning thresholds cannot fix this.** Detecting breakouts, redness or
   dryness needs a trained image model, tested on labelled, consented face
   photos that include deep skin tones under typical Nigerian lighting.

## Limits of this test

- **The images are not selfies.** SCIN images are close-ups, often of one
  lesion. They are not the three-angle selfies the product takes, so this is a
  check of the measures, not of the full product path.
- **The labels are about conditions.** They are skin-condition diagnoses, not
  cosmetic grades.
- **The contributors are from the United States.** No contributor is from
  Nigeria.

## Next steps toward real detection

1. **Collect consented selfies:** about 300, three angles each, from Nigerian
   users who opt in, with a simple self-label ("I have breakouts / dryness /
   redness / dark spots"). Ideally a dermatologist checks a sample of them.
2. **Train and test a small model** on those selfies plus SCIN. Report AUC per
   skin tone, and ship only if every tone group passes.
3. **Re-run this tool** after any change to the engine.
