"""Build the Skin Recipe catalogue from real Open Beauty Facts products.

The catalogue is a static JSON file: no database, no image files. It keeps the
fields the routine engine needs plus the OBF barcode, image URL and INCI for
later product detail. Prices are indicative NGN seeds until a vendor feed is
connected.

Run:
    .venv\\Scripts\\python.exe -m api.tools.import_openbeauty
"""

from __future__ import annotations

import json
from pathlib import Path

import requests

DEST = Path(__file__).resolve().parents[1] / "app" / "data" / "products.json"
API = "https://world.openbeautyfacts.org/api/v2/product/{barcode}.json"
HEADERS = {
    "User-Agent": "SkinRecipeMVP/0.1 (contact: owner@skinrecipe.ng)",
}
PRICE_SOURCE = "indicative_ngn_2026-12"
LAST_VERIFIED = "2026-12-02"

# Curated set: real products, real barcodes, real OBF records. The price, vendor
# and suitability are Skin Recipe editorial fields, not OBF data.
PRODUCTS = [
    {
        "barcode": "3337875597180",
        "brand": "CeraVe",
        "name": "Hydrating Cleanser",
        "category": "cleanser",
        "price": 14500,
        "vendor": "Jumia Nigeria",
        "skin": ["dry", "normal", "sensitive"],
        "concerns": ["barrier_repair", "dullness"],
        "usage": "AM and PM",
        "actives_extra": ["ceramide", "hyaluronic acid", "glycerin"],
    },
    {
        "barcode": "3337875795456",
        "brand": "CeraVe",
        "name": "SA Smoothing Cleanser",
        "category": "cleanser",
        "price": 15500,
        "vendor": "Jumia Nigeria",
        "skin": ["oily", "combination"],
        "concerns": ["acne", "dullness"],
        "usage": "AM and PM",
        "actives_extra": ["salicylic acid", "ceramide"],
    },
    {
        "barcode": "8906005274106",
        "brand": "Cetaphil",
        "name": "Gentle Skin Cleanser",
        "category": "cleanser",
        "price": 11500,
        "vendor": "Konga",
        "skin": ["normal", "dry", "sensitive"],
        "concerns": ["barrier_repair"],
        "usage": "AM and PM",
        "actives_extra": ["glycerin", "panthenol"],
    },
    {
        "barcode": "8909106061781",
        "brand": "Simple",
        "name": "Refreshing Facial Wash",
        "category": "cleanser",
        "price": 7500,
        "vendor": "Jumia Nigeria",
        "skin": ["oily", "combination", "normal"],
        "concerns": ["acne", "dullness"],
        "usage": "AM and PM",
        "actives_extra": ["glycerin", "panthenol"],
    },
    {
        "barcode": "8809416471112",
        "brand": "COSRX",
        "name": "Salicylic Acid Daily Gentle Cleanser",
        "category": "cleanser",
        "price": 12000,
        "vendor": "Beauty by Adunni",
        "skin": ["oily", "combination"],
        "concerns": ["acne"],
        "usage": "AM and PM",
        "actives_extra": ["salicylic acid"],
    },
    {
        "barcode": "8806443052901",
        "brand": "The INKEY List",
        "name": "Salicylic Acid Cleanser",
        "category": "cleanser",
        "price": 12500,
        "vendor": "Beauty by Adunni",
        "skin": ["oily", "combination"],
        "concerns": ["acne"],
        "usage": "AM and PM",
        "actives_extra": ["salicylic acid"],
    },
    {
        "barcode": "3337875598996",
        "brand": "CeraVe",
        "name": "Moisturising Cream",
        "category": "moisturizer",
        "price": 19500,
        "vendor": "Jumia Nigeria",
        "skin": ["dry", "normal", "sensitive"],
        "concerns": ["barrier_repair"],
        "usage": "AM and PM",
        "actives_extra": ["ceramide", "hyaluronic acid", "glycerin"],
    },
    {
        "barcode": "4005808890576",
        "brand": "NIVEA",
        "name": "Soft Moisturising Cream",
        "category": "moisturizer",
        "price": 6500,
        "vendor": "Jumia Nigeria",
        "skin": ["normal", "dry"],
        "concerns": ["barrier_repair", "dullness"],
        "usage": "AM and PM",
        "actives_extra": ["glycerin", "squalane"],
    },
    {
        "barcode": "7891010882983",
        "brand": "Neutrogena",
        "name": "Hydro Boost Water Gel",
        "category": "moisturizer",
        "price": 17500,
        "vendor": "Konga",
        "skin": ["oily", "combination", "normal"],
        "concerns": ["dullness", "barrier_repair"],
        "usage": "AM and PM",
        "actives_extra": ["hyaluronic acid", "glycerin"],
    },
    {
        "barcode": "0769915190731",
        "brand": "The Ordinary",
        "name": "Natural Moisturizing Factors + HA",
        "category": "moisturizer",
        "price": 13500,
        "vendor": "Beauty by Adunni",
        "skin": ["normal", "dry", "sensitive"],
        "concerns": ["barrier_repair", "dullness"],
        "usage": "AM and PM",
        "actives_extra": ["hyaluronic acid", "ceramide", "glycerin"],
    },
    {
        "barcode": "50052790",
        "brand": "Simple",
        "name": "Hydrating Light Moisturiser",
        "category": "moisturizer",
        "price": 7500,
        "vendor": "Jumia Nigeria",
        "skin": ["oily", "combination", "normal"],
        "concerns": ["barrier_repair", "dullness"],
        "usage": "AM and PM",
        "actives_extra": ["glycerin", "panthenol"],
    },
    {
        "barcode": "8906005274342",
        "brand": "Cetaphil",
        "name": "Moisturising Lotion",
        "category": "moisturizer",
        "price": 14000,
        "vendor": "Konga",
        "skin": ["dry", "normal", "sensitive"],
        "concerns": ["barrier_repair"],
        "usage": "AM and PM",
        "actives_extra": ["glycerin", "panthenol"],
    },
    {
        "barcode": "4006000056784",
        "brand": "Nivea Sun",
        "name": "Protect & Moisture SPF 50+",
        "category": "sunscreen",
        "price": 9500,
        "vendor": "Jumia Nigeria",
        "skin": ["oily", "combination", "normal", "dry"],
        "concerns": ["hyperpigmentation", "anti_aging"],
        "usage": "AM",
        "spf": 50,
    },
    {
        "barcode": "3337875917407",
        "brand": "La Roche-Posay",
        "name": "Anthelios UVMune 400 SPF 50+",
        "category": "sunscreen",
        "price": 32000,
        "vendor": "Essenza",
        "skin": ["oily", "combination", "normal", "dry", "sensitive"],
        "concerns": ["hyperpigmentation", "anti_aging"],
        "usage": "AM",
        "spf": 50,
    },
    {
        "barcode": "4005900962607",
        "brand": "Nivea Sun",
        "name": "UV Face Sensitive Protect SPF 50",
        "category": "sunscreen",
        "price": 12000,
        "vendor": "Konga",
        "skin": ["sensitive", "normal", "dry"],
        "concerns": ["hyperpigmentation", "anti_aging"],
        "usage": "AM",
        "spf": 50,
        "actives_extra": ["tinosorb", "avobenzone"],
    },
    {
        "barcode": "0769915233506",
        "brand": "The Ordinary",
        "name": "Hyaluronic Acid 2% + B5",
        "category": "treatment",
        "price": 12500,
        "vendor": "Beauty by Adunni",
        "skin": ["oily", "combination", "normal", "dry", "sensitive"],
        "concerns": ["barrier_repair", "dullness"],
        "usage": "AM and PM",
        "actives_extra": ["hyaluronic acid", "panthenol"],
    },
    {
        "barcode": "0769915190588",
        "brand": "The Ordinary",
        "name": "Azelaic Acid Suspension 10%",
        "category": "treatment",
        "price": 14500,
        "vendor": "Beauty by Adunni",
        "skin": ["oily", "combination", "normal", "sensitive"],
        "concerns": ["hyperpigmentation", "acne"],
        "usage": "AM and PM",
        "actives_extra": ["azelaic acid"],
    },
    {
        "barcode": "0769915190373",
        "brand": "The Ordinary",
        "name": "Lactic Acid 10% + HA",
        "category": "treatment",
        "price": 12000,
        "vendor": "Beauty by Adunni",
        "skin": ["normal", "dry", "combination"],
        "concerns": ["dullness", "hyperpigmentation"],
        "usage": "PM, two nights a week",
        "actives_extra": ["lactic acid"],
    },
    {
        "barcode": "0769915190045",
        "brand": "The Ordinary",
        "name": "Granactive Retinoid 2% Emulsion",
        "category": "treatment",
        "price": 14000,
        "vendor": "Beauty by Adunni",
        "skin": ["normal", "combination", "dry"],
        "concerns": ["anti_aging", "dullness"],
        "usage": "PM, two nights a week",
        "actives_extra": ["granactive retinoid"],
    },
    {
        "barcode": "0769915193985",
        "brand": "The Ordinary",
        "name": "Retinol 1% in Squalane",
        "category": "treatment",
        "price": 12500,
        "vendor": "Beauty by Adunni",
        "skin": ["normal", "combination", "dry"],
        "concerns": ["anti_aging", "dullness"],
        "usage": "PM, two nights a week",
        "actives_extra": ["retinol"],
    },
    {
        "barcode": "3337875863377",
        "brand": "La Roche-Posay",
        "name": "Effaclar Duo+",
        "category": "treatment",
        "price": 28000,
        "vendor": "Essenza",
        "skin": ["oily", "combination"],
        "concerns": ["acne", "hyperpigmentation"],
        "usage": "PM, two nights a week",
        "actives_extra": ["niacinamide", "salicylic acid"],
    },
    {
        "barcode": "0787734079020",
        "brand": "Paula's Choice",
        "name": "Skin Perfecting 2% BHA Liquid Exfoliant",
        "category": "treatment",
        "price": 38000,
        "vendor": "Beauty by Adunni",
        "skin": ["oily", "combination"],
        "concerns": ["acne"],
        "usage": "PM, two nights a week",
        "actives_extra": ["salicylic acid"],
    },
    {
        "barcode": "3600542536837",
        "brand": "Garnier",
        "name": "SkinActive Vitamin C Glow Booster Serum",
        "category": "treatment",
        "price": 12000,
        "vendor": "Jumia Nigeria",
        "skin": ["normal", "combination", "dry"],
        "concerns": ["hyperpigmentation", "dullness"],
        "usage": "AM",
        "actives_extra": ["ascorbic acid", "niacinamide"],
        # Salicylic acid appears as a low-level preservative in this serum; it
        # should not make the product an exfoliant in the routine engine.
        "actives_remove": ["salicylic acid"],
    },
    {
        "barcode": "3337875829007",
        "brand": "CeraVe",
        "name": "Retinol Serum",
        "category": "treatment",
        "price": 22000,
        "vendor": "Jumia Nigeria",
        "skin": ["normal", "combination", "dry"],
        "concerns": ["anti_aging", "hyperpigmentation"],
        "usage": "PM, two nights a week",
        "actives_extra": ["retinol", "niacinamide", "ceramide"],
    },
    {
        "barcode": "3337875660617",
        "brand": "Vichy",
        "name": "Normaderm 2% Salicylic Acid",
        "category": "treatment",
        "price": 19000,
        "vendor": "Essenza",
        "skin": ["oily", "combination"],
        "concerns": ["acne"],
        "usage": "PM, two nights a week",
        "actives_extra": ["salicylic acid"],
    },
]

ACTIVE_MARKERS = {
    "niacinamide": ("niacinamide",),
    "salicylic acid": ("salicylic acid", "betaine salicylate"),
    "glycolic acid": ("glycolic acid",),
    "lactic acid": ("lactic acid",),
    "retinol": ("retinol", "retinaldehyde"),
    "granactive retinoid": ("granactive retinoid", "hydroxypinacolone retinoate"),
    "ascorbic acid": (
        "ascorbic acid",
        "3-o-ethyl ascorbic acid",
        "sodium ascorbyl phosphate",
        "vitamin c",
    ),
    "azelaic acid": ("azelaic acid",),
    "ceramide": ("ceramide",),
    "hyaluronic acid": ("hyaluronic acid", "sodium hyaluronate"),
    "glycerin": ("glycerin", "glycerol"),
    "panthenol": ("panthenol",),
    "squalane": ("squalane",),
    "zinc oxide": ("zinc oxide",),
    "titanium dioxide": ("titanium dioxide",),
    "tinosorb": ("tinosorb", "bemotrizinol", "bis-ethylhexyloxyphenol"),
    "avobenzone": ("avobenzone", "butyl methoxydibenzoylmethane"),
    "octocrylene": ("octocrylene",),
}


def detect_actives(inci: str) -> list[str]:
    text = (inci or "").lower()
    found = []
    for name, markers in ACTIVE_MARKERS.items():
        if any(marker in text for marker in markers):
            found.append(name)
    return found


def main() -> None:
    products = []
    for item in PRODUCTS:
        response = requests.get(
            API.format(barcode=item["barcode"]),
            headers=HEADERS,
            timeout=30,
        )
        if not response.ok:
            print("skip", item["name"], response.status_code)
            continue
        payload = response.json()
        if payload.get("status") != 1:
            print("skip", item["name"], "not found")
            continue
        raw = payload["product"]
        inci = raw.get("ingredients_text") or ""
        actives = list(dict.fromkeys(
            detect_actives(inci) + item.get("actives_extra", [])
        ))
        actives = [
            active
            for active in actives
            if active not in set(item.get("actives_remove", []))
        ]
        products.append(
            {
                "id": f"obf-{item['barcode']}",
                "name": item["name"],
                "brand": item["brand"],
                "category": item["category"],
                "active_ingredients": actives,
                "suitable_skin_types": item["skin"],
                "target_concerns": item["concerns"],
                "retail_price_ngn": item["price"],
                "partner_discount_pct": 0,
                "vendor": item["vendor"],
                "in_stock": True,
                "spf": item.get("spf"),
                "usage": item["usage"],
                "barcode": item["barcode"],
                "image_url": raw.get("image_front_url") or "",
                "inci": inci[:2000],
                "price_source": PRICE_SOURCE,
                "last_verified": LAST_VERIFIED,
                "source": "Open Beauty Facts",
                "source_url": f"https://world.openbeautyfacts.org/product/{item['barcode']}",
            }
        )
        print("ok", item["brand"], item["name"], len(inci), "chars INCI")

    DEST.write_text(
        json.dumps(products, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"wrote {len(products)} products to {DEST}")


if __name__ == "__main__":
    main()
