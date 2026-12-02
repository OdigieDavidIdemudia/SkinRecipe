# Direction 02 — Daylight Clinic

A visual direction board for Skin Recipe. This is a design document, not the
product.

## View it

Serve the repository root, because the board loads the self-hosted font files
from `web/node_modules`:

```powershell
python -m http.server 8081
```

Open `http://127.0.0.1:8081/moodboard/`.

## What is here

- `index.html` — the board: diagnosis, references, palette, type, layout
  sketches, photography shot list, copy and decisions.
- `assets/` — reference captures used for internal study only. They are not
  licensed for publication.

## Reference notes

- **Nuban Beauty** — real dark skin, full-bleed portrait, product in hand.
- **The Ordinary** — plain authority, product still life, high-contrast type.
- **Paula's Choice** — expert guidance under retail noise.
- **Aesop / Tatcha** — warm minimalism and ritual pacing; Aesop blocked
  automated capture and Tatcha timed out, so these are notes from the category.
- **Topicals** — colour courage and unashamed skin; the official domain was
  parked during capture.

## Contrast

The proposed palette is checked with `scripts/contrast_check.py`: 22/22 text and
control pairs pass the 4.5:1 / 3:1 floors.

## Status

**Approved 1 December 2026.** Direction 02 (Daylight Clinic) is adopted:
Newsreader, the saffron palette with the recorded override, 2/4/8px radii, the
image-led hero, the consultation-sheet reading and the five-frame photo shoot.

The hero uses the animated sample reading card; the user's photo gets a saffron scan
overlay while the API processes. The face-mesh stage was rejected as stick-figure-like
and removed. The main CTAs now open a quick scan modal; the reading screen has the
sample budget rail and the sample-routine reveal; Paystack is not connected. The
five-frame photography is still to come. The profile in
`design/projects/skinrecipe.json` is the source of truth; this board is the approved
snapshot.
