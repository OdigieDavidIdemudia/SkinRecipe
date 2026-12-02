# Scan Lab

An internal page for testing the real scan engine with a real face. It is not
linked from the product, is not part of the customer flow, and is marked
`noindex`.

- URL: `http://127.0.0.1:5173/lab.html`
- Source: `web/lab.html`, `web/src/lab/`
- API: the same `/api/v1/scan/analyze` endpoint the product uses

## Run it

1. Start the API (port 8001 in this workspace).
2. Start Vite with `SKINRECIPE_API_URL=http://127.0.0.1:8001`.
3. Open `http://127.0.0.1:5173/lab.html`.
4. Tick the consent box once. It is remembered on the device.
5. Press **Scan my face**.

The camera opens, shows a live oval guide and counts down from three. The frame
is captured automatically and sent to the engine. There is no second "scan"
button. **Upload instead** does the same for a file.

### Three-angle mode (default)

**Scan my face** runs the three-angle sequence by default; **Single photo** is a
debug fallback. The sequence is:

1. **Look straight** — accepts within ±10° of frontal.
2. **Turn your head left** — accepts −34° to −16°.
3. **Turn your head right** — accepts +16° to +34°.

The camera stays open and the lab checks the head angle continuously through
`POST /api/v1/scan/pose`. The pose bar shows the live yaw and tells you **“Turn
more left”**, **“Ease back to the right”** or **“Hold — that’s the angle”**. It
captures automatically after a short hold, so there is no countdown in this
mode. **Capture now** is available as a fallback if the pose check is
unavailable.

The turn is about 30°, not a full profile, and both eyes should stay in view. The
lab then sends the three frames and shows a **three-angle comparison**: texture,
T/U shine, pigment assessed/not, raw cheek L/R, cheek light balance and the
cheek-light difference per view. Pick a card to inspect that view in full.

The three views are **one profile**, not three readings. The lab sends them to
`POST /api/v1/scan/fuse`:

- front view owns T-zone, pores, texture and central pigment;
- front cheek pigment is ignored; the side view that exposes a cheek supplies it;
- left-turn view supplies the right cheek and central zones;
- right-turn view supplies the left cheek and central zones;
- the far cheek in a side view is ignored;
- pigment is used only from views where it was assessed;
- `pigment_coverage` tracks which zones were assessed. If only one side view was
  assessed, the other cheek is marked unassessed and the routine says the scan
  cannot rule out pigment there — it is not called clear.

The fused profile is tagged with `group_id` and `pose` on the entries, so the
export stays grouped. The per-view cards are diagnostics; they are not three
recipes.

The product app now uses the same model: **Scan my face** runs the three-angle
flow, fuses one profile and builds one routine. Upload is a single-photo
fallback. The app uses timed guidance; the lab keeps the live-yaw check.

The yaw check is a live guide, not a guarantee. The zone masks are still built
for a frontal face; a 30° view can move a cheek label even when the light is
even. Use the comparison to judge the frames, not as a diagnosis, and do not
fuse the views until the side labels prove stable.

The pose frames are small JPEGs sent to our own API, processed in memory and not
stored. Only the rotation is returned.

The live preview and the captured camera frame are both mirrored, so left and
right match what you saw on screen. Uploaded photos are used as provided. The
left/right label is still only as good as the photo: a flipped upload or a very
turned head can move the zones.

## What it shows

For a scored photo:

- texture score and word, pores, T-zone and U-zone shine, pigmentation severity
  and zones, and the face-to-frame ratio
- a framing warning when the face fills less than 18% of the frame
- the lighting gate: brightness, glare, sharpness, face brightness, face
  contrast and cheek light balance, checked against the live engine settings
- a per-zone map of the raw 0-1 shine, texture, pore, pigment, blemish and
  redness values, plus the left/right cheek pigment difference
- a side-light warning when one cheek is more than 0.06 brighter than the other.
  The scan is rejected only above 0.20; between those values the texture, pore
  and shine readings stand, but pigmentation is marked **not assessed** (the raw
  severity remains visible in the lab for diagnostics)
- a repeat check against the previous scored scan: texture, shine, pigment side
  and face-ratio deltas, with a warning when the flagged pigment side changes
- plain-language observations, the engine summary and the raw JSON
- request latency and the scan id

For a rejection:

- the error code (`no_face`, `face_too_small`, `face_not_clear`, `lighting`,
  input errors), the engine message and any detail (lighting numbers or face
  ratio)
- a short fix list for that code

The **Engine settings and thresholds** disclosure shows the values returned by
`GET /api/v1/scan/settings`, so a score can be read against the gate that
produced it.

## Recipe lab

Below the scan result, **Fused routine** tests the routine the **combined
three-view profile** would produce. For a single photo/upload it falls back to
the one scan. The customer app uses the same fused profile and the same budget
endpoint. The inputs are:

- budget (default ₦26,000);
- skin type (optional);
- the user’s concerns (optional);
- **Test routine**.

The response shows the scan basis (“T-zone shine”, “Pigmentation not assessed”),
the treatment reason, `goals`, `diagnostic_flags`, active frequency cap, barrier
priority, SPF enforcement, safety notes, the sample products and totals.

It uses the fused profile only for the signals it can trust. Unassessed pigment
is a caveat, not a goal; the routine says pigmentation was not assessed instead
of calling the scan clear. If the user selected pigmentation as a concern, the
treatment follows that concern, and the caveat still appears in the safety notes.
Sensitive/high-pigment profiles get the 2×/week cap and strong actives are held
back.

The per-view cards do **not** each produce a recipe. That was a debug step and is
removed from the lab. The customer app now sends the fused profile with the
self-report, concerns and budget.

## Session history and export

- Results and notes are stored in `localStorage` (last 30 entries). They survive
  a reload.
- Photos are held in memory for the tab only and are not written to storage.
  After a reload the scores remain and the photo is gone.
- **Download session** writes a JSON file with the engine settings, every result
  or rejection, latency, the per-zone diagnostics, notes, **recipe tests** and
  (optionally) the captured photos as data URLs. Tick **Include photos in
  export** when the session is for calibration; it writes a 360 px thumbnail
  (`photo`) and a 1280 px capture (`photo_full`). The default export has scores
  only. The 360 px thumbnails are enough for framing and lighting, not for
  texture review. Recipe tests include the budget, skin type, concerns and the
  full routine response.
- Summarise an export from the command line:

  ```powershell
  .venv\Scripts\python.exe -m api.tools.summarize_lab_session `
    --session "$env:USERPROFILE\Downloads\skinrecipe-scan-lab-....json"
  ```

  It prints the framing, lighting, score and repeatability flags, including a
  pigment-side change, a side-light flag, a soft-image flag and whether the
  export has full-resolution photos. It is a review aid, not an accuracy claim.
- **Clear** removes the local results, notes and in-memory photos after a
  confirmation.

## Suggested first pass

Run the same face through four conditions:

1. Good daylight, front-lit, face filling 18–50% of the frame.
2. Dim room light.
3. Strong glare or a window behind the head.
4. Too far from the camera.

Conditions 2–4 should return a retake code rather than a score. If a bad photo
scores, the gates or thresholds need tuning. If a good photo is rejected, the
message and the lighting detail show which gate failed. Avoid side light: one
bright cheek makes the darker cheek look pigmented.

Tick **Include photos in export** for these passes. Then repeat across skin
tones and save each session. The formal protocol is in
`docs/calibration-protocol.md`; the lab is the quick manual loop before that
larger run.

## Privacy

- The lab is for the owner's own testing or photos with permission. The consent
  box is explicit and stored locally.
- The API processes the image in memory and returns derived scores only
  (`image_retained: false`).
- The lab does not upload photos anywhere except the configured scan API.
- Exported photos are opt-in and only as a local JSON download.

## Limits

- The score thresholds are still the uncalibrated defaults.
- There is no live face mesh in the browser; the engine detects the face
  server-side.
- One face per photo. Glasses, heavy occlusion and filters can cause a retake.
- This is cosmetic guidance, not a diagnosis.
