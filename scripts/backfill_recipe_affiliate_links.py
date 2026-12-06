"""Add current official-store buy links to existing recipe payloads.

New recipes already get ``buy_url`` and ``vendor_type`` from the catalogue.
Older recipes were stored before those fields existed, so this script copies
the current values into each stored product by product id.

Dry run by default:

    .venv\\Scripts\\python.exe scripts\\backfill_recipe_affiliate_links.py

Apply:

    .venv\\Scripts\\python.exe scripts\\backfill_recipe_affiliate_links.py --apply

Set SKINRECIPE_DATABASE_URL or pass --database-url.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

import psycopg

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "api" / "app" / "data" / "products.json"


def load_affiliate_map() -> dict[str, dict[str, str]]:
    products = json.loads(CATALOG.read_text(encoding="utf-8"))
    return {
        str(item["id"]): {
            "buy_url": str(item.get("buy_url") or ""),
            "vendor_type": str(item.get("vendor_type") or ""),
            "vendor": str(item.get("vendor") or ""),
        }
        for item in products
        if item.get("buy_url")
    }


def enrich(payload: dict, affiliate: dict[str, dict[str, str]]) -> int:
    routine = payload.get("routine") or {}
    products = routine.get("products")
    if not isinstance(products, list):
        return 0
    changed = 0
    for product in products:
        if not isinstance(product, dict):
            continue
        current = affiliate.get(str(product.get("id") or ""))
        if not current:
            continue
        updates = {
            "buy_url": current["buy_url"],
            "vendor_type": current["vendor_type"],
        }
        if current.get("vendor"):
            updates["vendor"] = current["vendor"]
        if any(product.get(key) != value for key, value in updates.items()):
            product.update(updates)
            changed += 1
    return changed


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    parser.add_argument(
        "--database-url",
        default=os.getenv("SKINRECIPE_DATABASE_URL"),
    )
    args = parser.parse_args()
    if not args.database_url:
        raise SystemExit(
            "Set SKINRECIPE_DATABASE_URL or pass --database-url."
        )

    affiliate = load_affiliate_map()
    print(f"catalogue products with buy links: {len(affiliate)}")

    with psycopg.connect(args.database_url) as connection:
        rows = connection.execute(
            """
            select id, payload
            from recipes
            where deleted_at is null
              and payload->'routine'->'products' is not null
            """
        ).fetchall()

        total_products = 0
        changes = []
        for recipe_id, payload in rows:
            if isinstance(payload, str):
                payload = json.loads(payload)
            changed = enrich(payload, affiliate)
            if changed:
                total_products += changed
                changes.append((recipe_id, payload, changed))

        print(
            f"recipes scanned: {len(rows)}; "
            f"recipes to update: {len(changes)}; "
            f"product rows to update: {total_products}"
        )
        if not args.apply:
            print("dry run only; pass --apply to write")
            return

        with connection.transaction():
            for recipe_id, payload, _ in changes:
                connection.execute(
                    "update recipes set payload = %s::jsonb where id = %s",
                    (json.dumps(payload, ensure_ascii=False), recipe_id),
                )
        print(f"updated {len(changes)} recipes")


if __name__ == "__main__":
    main()
