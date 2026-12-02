# Scan and catalog references

Status: working note, 1 December 2026. These are technical references, not design rules.
Design rules live in `design/`; project values live in `design/projects/skinrecipe.json`.

## 1. Scan pipeline

### DurtyDhiana/skin-scan — MIT

- FastAPI + OpenCV + MediaPipe FaceMesh (468 points), fully local, no API keys.
- Seven maps, each normalized to `[0, 1]` and region-weighted:
  - redness: CIE LAB `a*`
  - oiliness: HSV specular highlights
  - texture: LBP / Laplacian variance
  - pores: DoG + Laplacian of Gaussian blob detection
  - blemishes: rule-based, optional CNN
  - hydration: texture-based proxy
  - pigment: brown mask / LAB `b*` after shading correction
- Regions: forehead, nose, cheeks, chin. Outputs scores plus base64 heatmap overlays.
- Ships Docker, Render config, pytest, and a CLI.
- MediaPipe 1.2.3 (the version installed here) removed the legacy `solutions` API.
  This implementation uses the Tasks `FaceLandmarker` with the 3.7 MB
  `face_landmarker.task` model.
- Reuse: preprocessing (white balance, crop, gamma), FaceMesh landmarks, zone masks,
  per-map algorithms, FastAPI endpoint shape.
- Caveats: heuristic, not clinically validated; absolute thresholds may be biased by
  skin tone and lighting; heatmaps read as medical imaging; base64 overlays are heavy.
  Calibrate on Nigerian skin tones and compare within a face, not across users.

### sayednowshad/Face_Based_Skin_Analysis_and_Recommendation_System — no license seen

- Classical OpenCV pipeline with rule-based recommendations. Two commits, low maturity.
- Reuse the principles only: fail fast, isolate the face before analysis, measure only
  what is quantifiable, treat scores as translations rather than truth, prefer rules.
- Do not copy code without a license.

### OdigieDavidIdemudia/faceswap-extension — MIT wrapper

- FastAPI + InsightFace + ONNX Runtime + OpenCV + WebSocket; Chrome MV3; local-only.
- Reuse: FastAPI/WebSocket frame handling, face detection/alignment/crop patterns,
  local-only deployment and privacy framing.
- Do not reuse: `inswapper_128.onnx`, GFPGAN weights, or any InsightFace pretrained model
  in a commercial product without a license. The wrapper is MIT; the bundled models are not.

### deepinsight/insightface — code MIT, models non-commercial

- Code is MIT. Training data and models (including `buffalo_l` and `inswapper`) are
  available for non-commercial research only; commercial licensing is on request.
- Decision: use MediaPipe FaceMesh (Apache 2.0) for landmarks and avoid InsightFace
  weights unless a licence is purchased.

### yakhyo/facial-analysis

- A face detection/landmark/alignment reference; not fetched here. Verify the licence
  before use. If MediaPipe suffices, skip it.

## 2. Ingredient and product data

### thebeautyapi/beautyproducts (Hugging Face sample)

- 1,000 products, 129 MB, **CC BY-NC 4.0 — non-commercial only**.
- Full archive: 260,000 products, ~23 GB of images, **$1,500 one-time**, indefinite use
  in apps including scan results; hosted API from **$40/month**.
- Schema to model our tables on:
  - product: brand, name, category, origin, size, benefits, directions, warnings,
    `ingredients_raw`, flags (fragrance, drying alcohol, parabens, sulfates, silicones),
    GTIN barcodes
  - ingredient entry: position, label name, concentration (only if disclosed),
    canonical id/name, rating (direct active / supporting active / sensitizer),
    irritancy 0–5, comedogenicity 0–5, functions, CAS/EC, synonyms, category
- Coverage caveats: functions ~94%, comedogenicity/irritancy ~23%, concentration <1%.
  Missing ratings mean unknown, not safe.
- Do not ship the free sample commercially.

### Dermalytics

- Commercial REST + MCP + JS/Python SDK; 19,000+ ingredients; severity,
  comedogenicity/irritancy, functions, CAS/EC, synonyms; batch analyze.
- Free tier: 5 requests/IP/day and 100 welcome credits; paid plans; commercial use allowed.
- Use at ingest to enrich a local ingredient table. Avoid a per-scan dependency, and
  record it as a processor if used.

### cekereklibeyza/cosmetic-ingredient-analysis

- Kaggle-derived `skincare_products_clean.csv` plus a notebook; no explicit licence,
  frequency analysis rather than a full INCI dictionary.
- Use for exploration only; check the Kaggle licence before shipping the CSV.

## 3. Recommendation

1. Build the scan on MIT skin-scan + MediaPipe FaceMesh, self-hosted in the existing
   FastAPI service. No third-party face API by default.
2. Do not use InsightFace pretrained weights commercially.
3. Calibrate and test across skin tones and lighting; show scores, not diagnostic
   heatmaps, by default. The exposure gate uses the share of skin pixels above a
   near-black floor, not mean lightness, so deep skin tones are not rejected for
   being deep; `face_contrast` and sharpness still need calibration.
4. Delete the face image after scoring (pending confirmation) and keep only derived scores.
5. Model the product/ingredient schema on The Beauty API, but source the MVP catalog from
   vendors with permission. Buy the $1,500 archive only if breadth beats stock accuracy;
   use Dermalytics at ingest if INCI enrichment is needed.
6. Keep a controlled ingredient-class table (retinoid, AHA, BHA, benzoyl peroxide,
   vitamin C, etc.) for conflict rules. Never string-match raw INCI.

## 4. Decisions (1 December 2026)

- Scan is self-hosted: adapt MIT skin-scan with MediaPipe FaceMesh in the FastAPI service.
- Show scores only; no heatmap overlays in the MVP.
- Delete the face image immediately after scoring; keep derived scores and the scan record.
- Product data comes from partner vendors with a controlled ingredient-class table.
- Do not license or ship InsightFace pretrained weights.
- The Beauty API archive is a later option, not an MVP dependency.

Still open for launch, not for build: the legal operator name, address and privacy contact
are UNCONFIRMED and block launch.
