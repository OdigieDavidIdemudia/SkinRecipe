# Copy bank audit — 4 December 2026

Source: `skin_recipe_humanized_copy_bank.json`, imported as
`web/src/data/copyBank.json` (8 categories × 100 lines).

## Selection

- `pickCopy` stores seen indices in `localStorage`, keyed by account UID and
  category, so a user does not usually see the same line again across sessions.
- When every line in a category has been seen, the history recycles.
- `{name}` uses the first name; `{honorific}` now follows the optional
  onboarding vibe:
  - Girl → `girl`
  - Bro → `bro`
  - Neutral or skipped → `bestie`

## Categories now wired

- Post-scan reading
- Recipe page
- Live scan progress (`live_scan_in_progress`)
- Progress after rescan (`progress_improved_delta`), filtered to the metric that
  actually improved (texture, T-zone oiliness or dark spots) so the copy does
  not claim the wrong change.

## Audit pass

The first automated pass edited **313 lines**. It removed or softened claims
such as:

- “tyrosinase inhibitors” → “brightening ingredients”
- “will turn this around” → “can help turn this around”
- “baby-soft” → “soft and comfortable”
- “no biggy” → “no stress”
- “your future self is thanking you” → “keeping up with SPF is the real win”
- “sebaceous glands working overtime” → “T-zone is producing extra oil”
- “will shrink those pores right down” → “can help pores look clearer over time”
- “brightening magic” → “brightening care”
- “overnight”, “instantly”, “flawless”, “guarantee” → calmer wording

Dash spacing and “! your” capitalisation were also normalised.

## Remaining limitations

- This was a claim and readability pass, not a line-by-line rewrite by a
  Nigerian copy editor. A human read-through is still recommended before paid
  acquisition.
- The bank is still energetic and informal. Some users may prefer a calmer
  voice; that would need either a second bank or a voice preference.
- Tone feedback now has six variants per band in `toneCopy.json`, with its own
  per-account no-repeat history. It is not part of the 800-line bank.
