# Pilot collection sheet

Use with `docs/calibration-protocol.md`. Pseudonymous IDs only; no names,
emails, phone numbers or addresses.

## Participants

Twelve participants, three per tone. Six in `daylight-indirect`, six in
`indoor-cool` (or the room light they actually use). Four get an extra
deliberately side-lit front frame.

| ID | Tone | Lighting | Consent | Front ×3 | Left | Right | Extra side-lit |
|---|---|---|---|---|---|---|---|
| P01 | deep | daylight-indirect | C001 | ☐ | ☐ | ☐ | |
| P02 | deep | indoor-cool | C002 | ☐ | ☐ | ☐ | ☐ |
| P03 | deep | daylight-indirect | C003 | ☐ | ☐ | ☐ | |
| P04 | medium-deep | indoor-cool | C004 | ☐ | ☐ | ☐ | |
| P05 | medium-deep | daylight-indirect | C005 | ☐ | ☐ | ☐ | ☐ |
| P06 | medium-deep | indoor-cool | C006 | ☐ | ☐ | ☐ | |
| P07 | medium | daylight-indirect | C007 | ☐ | ☐ | ☐ | |
| P08 | medium | indoor-cool | C008 | ☐ | ☐ | ☐ | ☐ |
| P09 | medium | daylight-indirect | C009 | ☐ | ☐ | ☐ | |
| P10 | light | indoor-cool | C010 | ☐ | ☐ | ☐ | |
| P11 | light | daylight-indirect | C011 | ☐ | ☐ | ☐ | ☐ |
| P12 | light | indoor-cool | C012 | ☐ | ☐ | ☐ | |

That is 12 × 5 = 60 frames + 4 extra = **64 frames**.

## Per participant

1. Read the consent. Record the consent reference.
2. Cleanse and dry the face. No makeup for the `none` set.
3. Hair away, glasses off, no filter/HDR.
4. Face the assigned light. Fill 22–55% of the frame span.
5. Front: three frames, same light/pose/distance; name them
   `P01_front_daylight_r1.jpg`, `r2`, `r3`.
6. Left: turn the head about 30° left, keep both eyes in view.
7. Right: about 30° right.
8. Extra (if assigned): front frame with the light clearly on one side.

## File names

```text
P01_front_daylight_r1.jpg
P01_front_daylight_r2.jpg
P01_front_daylight_r3.jpg
P01_left_daylight.jpg
P01_right_daylight.jpg
P02_extra_sidelit.jpg
```

Use `daylight` or `indoor` in the filename; in the manifest, the `lighting`
field must be the full value (`daylight-indirect` or `indoor-cool`).

## Labels

The reviewer fills these after the capture, blind to the engine output.

| Field | Values |
|---|---|
| `label_texture` | 0–100; roughly >=70 smooth, 55–69 slightly uneven, <55 uneven |
| `label_pores` | `low`, `moderate`, `high` |
| `label_pigment` | `none`, `mild`, `moderate`, `severe` |
| `label_side` | `none`, `left_cheek`, `right_cheek`, `both`, `uncertain` |
| `label_lighting` | `even`, `side_lit`, `low`, `glare`, `backlit`, `uncertain` |

Rules:

- `label_pigment: none` requires `label_side: none` or `uncertain`.
- Any non-none pigment requires a side or `uncertain`.
- Two reviewers double-label P01 and P07; resolve disagreements.

## Manifest

Copy the template and fill one row per frame:

```powershell
Copy-Item docs\calibration-manifest-template.csv data\faces.csv
```

```csv
file,participant_id,skin_tone,lighting,device,makeup,pose,repeat_group,label_texture,label_pores,label_pigment,label_side,label_lighting,consent_ref,notes
P01_front_daylight_r1.jpg,P01,deep,daylight-indirect,android-front,none,front,P01_front_daylight,72,low,none,none,even,C001,
P01_front_daylight_r2.jpg,P01,deep,daylight-indirect,android-front,none,front,P01_front_daylight,70,low,none,none,even,C001,
P01_left_daylight.jpg,P01,deep,daylight-indirect,android-front,none,left,,68,low,mild,right_cheek,even,C001,
```

## When done

```powershell
.venv\Scripts\python.exe -m api.tools.validate_calibration_set `
  --images data\faces --manifest data\faces.csv
```

The manifest is ready when the validator prints **“Manifest is valid.”** Then
freeze the test split before any threshold tuning.

Delete `data/faces/` and `data/faces.csv` after calibration, and record the
deletion date.
