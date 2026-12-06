# Product catalogue

The catalogue is a static JSON file: `api/app/data/products.json`. It is not
stored in Neon and it does not store image files. Photos are remote Open Beauty
Facts URLs; the app loads them lazily.

## Source

- **Product data:** [Open Beauty Facts](https://world.openbeautyfacts.org/)
  (ODbL). Barcodes, brands, product names, INCI and front images come from OBF.
- **Editorial fields:** SkinRecipe adds the category, skin-type suitability,
  concern mapping, usage, vendor and NGN price.
- **Prices:** indicative NGN seeds (`price_source: indicative_ngn_2026-12`) until
  a vendor price/stock feed is connected. The UI labels them as indicative.

The current set is 25 products across cleansers, moisturizers, sunscreens and
treatments, including CeraVe, Cetaphil, Simple, NIVEA, Neutrogena, The Ordinary,
La Roche-Posay, Paula's Choice, Garnier, Vichy, COSRX and The INKEY List.

## Rebuild

```powershell
.venv\Scripts\python.exe -m api.tools.import_openbeauty
```

The importer fetches each product by barcode, extracts INCI, detects the actives
the engine understands, and rewrites `products.json`. It is deterministic for
the curated list.

## Fields used by the engine

- `category`: cleanser, moisturizer, sunscreen or treatment
- `active_ingredients`: normalized actives (niacinamide, salicylic acid,
  retinoids, azelaic acid, etc.)
- `suitable_skin_types` and `target_concerns`
- `retail_price_ngn`, `partner_discount_pct`, `vendor`, `in_stock`
- `spf` and `usage`
- `buy_url` and `vendor_type` for checked official-store links

Extra fields (`barcode`, `inci`, `image_url`, `price_source`, `source_url`,
`last_verified`) are kept for the recipe UI and future product detail. The full
INCI is not sent to the client in the routine payload.

## Replacing the prices

Replace the price/vendor block in `api/tools/import_openbeauty.py` (or generate
`products.json` from a vendor export with the same schema), then re-run the
importer. Set `price_source` to the vendor feed name so the UI can stop saying
"indicative".

## Tests

The engine tests still use the small deterministic sample catalogue
(`sample_products.json`) so price assertions are stable. The real catalogue has
its own test in `api/tests/test_budget.py`, and the app loads the real file by
default.
