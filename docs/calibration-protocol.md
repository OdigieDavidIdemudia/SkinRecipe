# Scan calibration protocol

Status: revision 2, 2 December 2026. This is the capture and labelling protocol
for the **99% release checklist** (`docs/scanner-99-checklist.md`). It is not
clinical validation.

## Goal

Build a labelled set that can prove four things:

- good photos are accepted across skin tones, not just light ones;
- bad photos are rejected with the right retake reason;
- texture, pores, shine and pigment move in the expected direction;
- repeated scans of the same person in the same light stay inside tolerance.

The release targets are in `docs/scanner-99-checklist.md`. This protocol covers
the data used to test them.

## Two-person rehearsal (approved)

Before the full pilot, run `docs/pilot-rehearsal-sheet.md`:

- 2 participants, one lighting condition each;
- 3 front repeats + left + right = 10 frames (12 with optional side-lit fronts);
- labels and consent refs;
- validate the manifest; write a five-line note.

This proves the kit and the workflow. It is **not** 99% evidence, cannot test
fairness, and must not be quoted as validation.

## What to collect (pilot)

Collection sheet: `docs/pilot-collection-sheet.md`.

Aim for **12 participants**, three in each skin-tone group:

| Group | Participants |
|---|---|
| `deep` | 3 |
| `medium-deep` | 3 |
| `medium` | 3 |
| `light` | 3 |

Each participant provides:

- **front** — 3 frames in the same light (one repeat group);
- **left** — 1 frame at about 30°;
- **right** — 1 frame at about 30°;
- **one extra front** for four participants in a deliberately side-lit or
  low-light condition, to test rejection and the not-assessed rule.

That is about **64 images**. Split the participants across two lighting
conditions: `daylight-indirect` and `indoor-cool` (or the room light they
actually use). Keep notes on any mixed light.

| Label | Values |
|---|---|
| `skin_tone` | `light`, `medium`, `medium-deep`, `deep` |
| `lighting` | `daylight-indirect`, `daylight-direct`, `indoor-warm`, `indoor-cool`, `low-light` |
| `device` | `android-front`, `iphone-front`, `upload` |
| `makeup` | `none`, `light`, `full` |
| `pose` | `front`, `left`, `right` |
| `label_lighting` | `even`, `side_lit`, `low`, `glare`, `backlit`, `uncertain` |

Most of the set must be `makeup: none`. Add a few `light`/`full` frames later to
measure makeup shift, not in the pilot.

## Consent and privacy

- Every participant agrees to their photo being used locally to calibrate the
  product and deleted afterwards.
- Record a pseudonymous consent reference (`C001`, `C002`) in `consent_ref`.
  Never put a name, phone number, email or address in the manifest.
- Use a pseudonymous `participant_id` (`P01`, `P02`).
- Keep photos in `data/faces/` (gitignored). Do not upload them to a third
  party.
- Delete the photos and manifest after calibration and record the deletion date.

## Capture protocol

Ask each participant to:

1. Cleanse and dry the face; no makeup for the `none` set.
2. Tie hair away from the forehead. Remove glasses.
3. Face a window or soft, even light. Avoid a single bright panel on one side.
4. Fill **22–55%** of the frame span. The lab warns outside that range.
5. Turn off beauty filters and HDR where possible.
6. Neutral expression, eyes open.

Poses:

- **Front:** eyes on the camera, face square to the phone.
- **Left:** turn the head about 30° to the participant’s left; keep both eyes in
  view. Not a profile.
- **Right:** the same to the right.

For the three front repeats, do not change distance, light or expression between
frames. Wait two seconds between frames.

For the side-lit subset, sit so a bright source is clearly on one side, then take
a front frame. Label it `label_lighting: side_lit`. Do not try to “fix” it; the
point is to test the not-assessed rule.

Do not use web-scraped faces, stock photos, or images of people who have not
consented.

## File naming

Use a stable name so repeats are obvious:

```text
P01_front_daylight_r1.jpg
P01_front_daylight_r2.jpg
P01_front_daylight_r3.jpg
P01_left_daylight.jpg
P01_right_daylight.jpg
```

`repeat_group` for the three front frames is `P01_front_daylight`.

## Manifest

Copy `docs/calibration-manifest-template.csv` to `data/faces.csv` and fill one
row per photo:

```csv
file,participant_id,skin_tone,lighting,device,makeup,pose,repeat_group,label_texture,label_pores,label_pigment,label_side,label_lighting,consent_ref,notes
P01_front_daylight_r1.jpg,P01,deep,daylight-indirect,android-front,none,front,P01_front_daylight,72,low,none,none,even,C001,
P01_front_daylight_r2.jpg,P01,deep,daylight-indirect,android-front,none,front,P01_front_daylight,70,low,none,none,even,C001,
P01_left_daylight.jpg,P01,deep,daylight-indirect,android-front,none,left,,68,low,mild,right_cheek,even,C001,
```

The manifest fields:

- `label_texture` — 0–100 estimate from the reference guide: roughly
  `>= 70` smooth, `55–69` slightly uneven, `< 55` uneven.
- `label_pores` — `low`, `moderate`, `high`.
- `label_pigment` — `none`, `mild`, `moderate`, `severe`.
- `label_side` — `none`, `left_cheek`, `right_cheek`, `both`, `uncertain`.
- `label_lighting` — `even`, `side_lit`, `low`, `glare`, `backlit`, `uncertain`.
- `consent_ref` — the pseudonymous consent record.

## Reference labels

A trained reviewer grades the photos **blind to the engine output**. Use a
printed reference sheet with example photos for each texture tier and pigment
tier.

- Double-label 10% of the set. If the two reviewers disagree, resolve it and
  record the resolution.
- If a label cannot be agreed, use `uncertain` for side/lighting and exclude
  that photo from that metric’s accuracy calculation. Do not guess.
- Never tune a threshold on the frozen test split.

## Run

Validate the manifest first:

```powershell
.venv\Scripts\python.exe -m api.tools.validate_calibration_set `
  --images data\faces --manifest data\faces.csv
```

The validator checks required columns, allowed labels, consent references,
duplicate files, missing files and repeat-group consistency.

The existing calibration harness gives a first pass:

```powershell
.venv\Scripts\python.exe -m api.tools.calibrate_scan `
  --images data\faces --manifest data\faces.csv --out data\calibration.csv
```

The full 99% evaluation harness (per-metric MAE/ICC, gate agreement,
repeatability and stratified fairness) is part of the checklist, not this
revision.

## What we tune

- Exposure (`min_brightness` / face brightness): accept deep skin in ordinary
  daylight; reject dim and overexposed photos.
- Sharpness (`min_sharpness`): reject blur without rejecting normal phone
  photos.
- Face span (`min_face_span`): accept 30° views; reject genuinely small faces.
- Side light (`side_light_warning`, `max_cheek_light_diff`): mark not assessed
  before rejecting a usable reading.
- Texture mapping: separate smooth and rough skin; keep repeats close.
- Pore density: rank low/moderate/high.
- Shine cut: respond to T-zone oiliness without saturating.
- Pigment: correct side only when assessed; report coverage.

## Pilot pass criteria

- 12 participants; at least 3 `deep` and 3 `medium-deep`.
- At least 60 images; every required pose and repeat group present.
- The validator is clean; every row has a consent reference and all labels.
- 10% double-labelled; disagreements resolved.
- The three front repeats are within the repeatability tolerance or the failure
  is documented.
- No image is tuned on after the test split is frozen.

## Limits

These scores are cosmetic readings from photos. They are not a diagnosis, not a
measure of skin health, and not a substitute for a dermatologist. The model has
no clinical ground truth. Calibration reduces obvious bias; it does not create
clinical accuracy.
