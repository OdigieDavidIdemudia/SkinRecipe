# Two-person rehearsal sheet

A short dry run of the capture, manifest, labels and validator. It is **not**
99% evidence and does not replace the 12-person pilot.

## Why

- Prove the protocol is followable.
- Prove the manifest/validator accepts real rows.
- Check front-repeat stability on two people.
- See the gates behave on two skin tones.

It cannot test fairness, tone coverage, device coverage or 99% accuracy. Do not
quote it as validation.

## Capture

Two participants. Use whatever tones they actually are; label them honestly.

| ID | Tone | Lighting | Consent | Front r1 | Front r2 | Front r3 | Left | Right | Optional side-lit |
|---|---|---|---|---|---|---|---|---|---|
| P01 | ______ | ______ | C001 | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| P02 | ______ | ______ | C002 | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |

That is **10 frames**, or 12 with the optional side-lit fronts.

Use one lighting condition per person. `daylight-indirect` and `indoor-cool`
are good defaults. Keep the light and distance fixed for the three front
frames.

## File names

```text
P01_front_daylight_r1.jpg
P01_front_daylight_r2.jpg
P01_front_daylight_r3.jpg
P01_left_daylight.jpg
P01_right_daylight.jpg
P02_front_indoor_r1.jpg
...
```

`repeat_group` for the three front frames: `P01_front_daylight`,
`P02_front_indoor`.

## Labels

Fill these after capture:

| Field | Values |
|---|---|
| `label_texture` | 0–100; roughly >=70 smooth, 55–69 slightly uneven, <55 uneven |
| `label_pores` | `low`, `moderate`, `high` |
| `label_pigment` | `none`, `mild`, `moderate`, `severe` |
| `label_side` | `none`, `left_cheek`, `right_cheek`, `both`, `uncertain` |
| `label_lighting` | `even`, `side_lit`, `low`, `glare`, `backlit`, `uncertain` |

Rules:

- pigment `none` → side `none` or `uncertain`;
- any pigment → side named or `uncertain`;
- the three front frames should have the same label unless the photo actually
  changed.

## Manifest

```powershell
Copy-Item docs\calibration-manifest-template.csv data\faces.csv
```

One row per frame, with `pose`, `repeat_group`, labels and `consent_ref`.

## Validate

```powershell
.venv\Scripts\python.exe -m api.tools.validate_calibration_set `
  --images data\faces --manifest data\faces.csv
```

The rehearsal is ready when it prints **“Manifest is valid.”**

## After the rehearsal

Write a five-line note:

1. Did both participants complete the protocol without confusion?
2. Did the validator accept the manifest?
3. Were the three front repeats within ±5 texture points?
4. Did any angle/light/framing gate behave wrongly?
5. What should change before the 12-person pilot?

Then delete `data/faces/` and `data/faces.csv` and record the deletion date.
