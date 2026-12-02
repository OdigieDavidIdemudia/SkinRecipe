# Calibration notes — first real-face sessions

Two owner sessions were exported from the Scan Lab on 2026-12-01. They are the
first real-face evidence for the engine. They are not a calibration set: one
person, one room, no labelled ground truth.

## Session 1 — 3 entries, no photos

| Result | Texture | Shine T/U | Pigment | Face |
|---|---|---|---|---|
| `face_too_small` | — | — | — | 9.5% |
| scored | 90 | 0.032 / 0.021 | mild, left cheek | 15.9% |
| scored | 91 | 0.026 / 0.017 | mild, right cheek | 14.0% |

Texture repeated within 1 point and shine within 0.007, so the pipeline is
stable. The flagged pigment cheek flipped in 28 seconds, and the face filled
only 14-16% of the frame. Photos were not exported, so the frames could not be
reviewed.

## Session 2 — 12 entries, 360 px thumbnails

Nine new attempts: six scored and three framing rejects (5.3%, 8.4%, 7.3%),
plus the old 9.5% reject. Eight scored overall. The scored frames ranged from
11.2% to 61.5% of the frame.

What the frames showed:

- **The six new scored frames were 95-97 texture** (the two carried-over frames
  were 90-91), including a visibly soft frame with sharpness 15.4. A blurry
  photo was being read as very smooth.
- **Shine was 0.000 on frames with a clear nose highlight.** The absolute 0.55
  value floor missed highlights on deep skin in this room light. The nose
  highlight sat around 0.5-0.57 and only 0-3 pixels crossed the cut.
- **The closer frames consistently flagged the left cheek** (pigment 0.12-0.17
  vs 0.04-0.06 on the right). The wider frames moved the flag to the nose, chin
  or none. Framing and resolution change the pigment result.
- **One frame had a cheek light difference of 0.071**, and the darker cheek was
  the one flagged as pigment. Side light can look like pigment.
- **The room was dim**: face median lightness 0.157-0.235. The brightness gate
  was 0.9-1.0 because it only checks for near-black pixels.
- The 61.5% close-up had a visible forehead/nose highlight but shine 0.000, and
  the face may be close to the frame edge.

The exported photos were 360 px thumbnails. They are enough to see framing and
lighting, but too soft to review texture or rerun the engine faithfully.

## Changes made from this evidence

1. **Adaptive shine cut** (`maps.py`): highlights are now selected against the
   face's own value range:

   ```text
   cut = max(0.30, median_face + 0.40 * (p99_face - median_face))
   highlight = value > cut and saturation < 0.40
   ```

   Re-running the 61.5% frame through the API now returns T-zone 0.109 /
   U-zone 0.039 instead of 0.000.

2. **Cheek light balance** (`lighting.py`): the response now carries
   `cheek_light_difference` and `side_light`. Above 0.06 the lab and product
   warn that the pigment side may be lighting. Above 0.20 the scan is rejected
   as uneven light. When side light is present, `pigment_assessed` and
   `pigment_side_reliable` are false and the affected side is cleared; the raw
   severity is kept for the lab. The 0.20 gate is deliberately conservative;
   0.10 rejected routine office light.

3. **Sharpness gate raised from 10 to 25.** The soft 15.4 frame is now rejected.
   This is the first gate changed on real evidence; it needs a review against
   the calibration set.

4. **Full-resolution export**: the lab now keeps a 1280 px JPEG for the session
   export in addition to the 360 px thumbnail. The 360 px thumbnails alone
   cannot support texture review or a faithful reprocess.

5. **Framing and side-light warnings** in the lab, modal and reading screen.
   The engine still scores 14-16% frames (the hard floor is 10%), but the UI says
   a closer photo is more reliable.

## Session 3 — 2026-12-02, office light, full photos

Fifteen new attempts: **2 scored, 13 retakes** (8 side light, 2 blur, 3 framing).
The photos are 1280 px and show a bright left side of the face with the right
side in shadow. The exposure and focus were good: face L 0.29-0.34, sharpness
39-73, cheek difference **0.114-0.145**.

The 0.10 side-light gate was right about the light but wrong about the response.
It blocked eight otherwise usable, sharp photos. The gate is now:

- warn above **0.06**;
- reject only above **0.20**;
- keep the pigment severity but withhold the side when side light is present.

The two scored frames had cheek differences of 0.098 and 0.078, so they were
already in the warning band. Their pigment sides (forehead/right cheek,
forehead/nose) should not be trusted. Texture dropped to 88 on these sharper,
higher-contrast frames; shine was non-zero (0.044-0.079), so the adaptive cut is
working on real captures.

Re-running the 08:06:20 frame (the first side-light reject) through the API now
scores it: texture 82, T-zone 0.040 / U-zone 0.077, severity mild,
`pigment_side_reliable: false`, no side named. That is the intended behaviour:
the reading survives, the side claim does not.

The two blur rejects were 21.6 and 22.6 against the 25 floor. The three framing
rejects were 9.6%, 9.8% and 7.8%. Those two gates behaved as intended.

## Session 4 — 2026-12-02 09:07, six new scanned, all side-lit

The relaxed gate worked: **six new scans scored**, no side-light rejects. Texture
75-81, T-zone shine 0.048-0.068, U-zone 0.061-0.165. Cheek difference
0.090-0.157; the photos still show a bright left side and a shadowed right.

A horizontal flip of the same photo was analysed to test whether the pigment
side is anatomical:

| Frame | Original L/R | Flipped L/R |
|---|---|---|
| entry 2 | 0.144 / 0.111 | 0.098 / 0.140 |
| entry 3 | 0.127 / 0.046 | 0.046 / 0.123 |
| entry 6 | 0.177 / 0.086 | 0.066 / 0.177 |

The higher score follows the **bright side of the image**, not the person's
anatomy. Retrying with a large-scale illumination normalisation did not remove
the asymmetry; it made it slightly worse. Under side light, the pigment map is
measuring lighting/specular texture, not pigment.

Change: when side light is present, **pigmentation is not assessed**. The raw
severity stays in the API/lab for diagnostics, but the reading says “Not
assessed” rather than naming a mild patch on the wrong side. Texture, pores and
shine still stand.

## Session 5 — 2026-12-02 09:51, first three-angle groups

Three groups, nine views: **7 scored, 2 rejected** (one side-light left view, one
face too small). The front views were side-lit (cheek difference 0.157-0.188).
The side views were more useful:

- One left-turn view: cheek difference 0.0588, pigment assessed, mild on the
  right cheek.
- One right-turn view: cheek difference 0.0235, pigment assessed, mild on the
  right cheek.

The light can be balanced by turning, which is the reason to keep testing the
mode. But the turns were not controlled:

- The left-turn photo measured **-57.8° yaw** — a near-profile, not 30°.
- The right-turn photo measured **+35.3°** — just over the target.
- The right-turn view still flagged the **right** cheek, even with even light.
  The zone masks are frontal; a rotated face can move the label.

Live yaw was added after this export. The lab calls `POST /api/v1/scan/pose`
every 800 ms, shows the angle, and auto-captures only inside:

- front: ±10°
- left: -34° to -16°
- right: +16° to +34°

“Turn more left”, “Ease back to the right”, “Hold — that's the angle” replace
the old countdown in this mode. **Capture now** is the fallback.

Do not fuse the views yet. The next run should confirm that the guided 30° views
keep the cheek labels stable. If the right-turn view still flags the right cheek
at 30°, the zone mapping needs a yaw correction before fusion.

## Session 6 — 2026-12-02 10:14, guided poses

The live pose guide produced usable angles: front **−2.9°**, left **−43.8°**,
right **+30.7°**. The left frame drifted past the target after the “hold” prompt;
a capture-time yaw recheck now stops that.

All three side views were then rejected as `face_too_small`:

| View | Bbox area | Face span | Result |
|---|---|---|---|
| front | 0.107 | 0.264 | scored |
| left | 0.093 | 0.247 | rejected |
| right | 0.097 | 0.250 | rejected |

The face clearly fills the photos. A 30° turn shrinks the **area** but not the
**crop**. The 0.10 area floor was the wrong gate. It now gates on the longest
face-box side (`min_face_span 0.22`) and returns `face_span` in the response.

Reprocessing the same frames with the new gate:

- front: texture 81, side light 0.090, pigment not assessed.
- left: texture 90, side light 0.169, pigment not assessed.
- right: texture 87, side light **0.059**, pigment assessed **none**.

The right-turn view is the clean one: even light and a pigment result. The
left-turn view is still side-lit, and the front is side-lit. That is the office
light, not the pose.

## Session 7 — 2026-12-02 10:34, guided 30° group

The pose and span fixes both held. Three new groups, **all nine views scored**,
with no false `face_too_small`. The latest group measured:

- front **−2.6°**
- left **−33.5°**
- right **+33.2°**

That is the intended three-quarter set. But the light was still uneven in every
view:

| View | Cheek light difference | Pigment |
|---|---|---|
| front | 0.071 | not assessed |
| left | 0.082 | not assessed |
| right | 0.122 | not assessed |

The left view is closest to the 0.06 clean threshold, but still above it. The
right view is the most side-lit. The room can produce an even view — an earlier
right-turn frame measured 0.0235 — but the head turn alone does not guarantee it.

Pose and framing are solved. The remaining gate is the light. Do not lower the
0.06 threshold: the flip test showed the pigment side follows the bright side,
so a 0.08 view would still name the wrong cheek.

## Session 8 — 2026-12-02 12:46, even light

Two guided groups finally crossed the light threshold:

| View | Cheek light | Pigment | Zones |
|---|---|---|---|
| front | 0.028 | assessed, mild | forehead |
| left | 0.047 | assessed, none | — |
| right | 0.063 | not assessed | raw mild left cheek |

The front and left views are below the 0.06 warning; the right is just over.
The pigment signals are coherent: forehead on the front and left, and the
left cheek on the right-turn view. This is the first group where the three-angle
capture gives usable pigment on two views.

The remaining right-view gap is small. A slight chair/light shift should bring
it under 0.06.

## What is still open

- A session in **even** light with full photos, so pigmentation can be assessed
  and the side-light warning is absent.
- A pigment metric that is invariant to illumination. The current map is not;
  local normalisation did not fix it. This needs a labelled set, not another
  threshold tweak.
- Find an **even-light position** for the three-angle pass. The guided 30° poses
  are correct; the left view is only 0.082 cheek difference and should cross
  0.06 with a small chair/body rotation or a fill. If no view crosses it, the
  pigment map needs an illumination-invariant method, not more angles.
- Fusion is not applied yet. The texture scores differ by view (left 80-83,
  right 90-92), so the views are not interchangeable.
- A labelled set across skin tones and lighting. The texture score is still
  compressed at the top of the range and has not been compared with a human
  label.
- The brightness gate is an underexposure guard, not an exposure-quality score.
  It does not reject the dim room in session 2.
- Whether the left-cheek pigment signal is real for this person. The closer
  frames agree on the side; the wider frames do not. Side light is a plausible
  cause, not a proven one.
