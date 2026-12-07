"""Download a face/neck subset of Google's SCIN dataset for scan tuning.

SCIN (Skin Condition Image Network) images were donated with informed consent
and are released under the SCIN Data Use License, which allows reuse with
attribution and forbids any attempt to re-identify contributors.
https://github.com/google-research-datasets/scin

Images go to data/scin/ (gitignored). They are for offline tuning only: never
ship them in the app, never show them to users, never try to identify anyone.

Example:
    python -m api.tools.fetch_scin --limit 400
"""

from __future__ import annotations

import argparse
import ast
import csv
import io
import json
import random
import sys
import urllib.request
from pathlib import Path

BASE = "https://storage.googleapis.com/dx-scin-public-data/"
CASES = BASE + "dataset/scin_cases.csv"
LABELS = BASE + "dataset/scin_labels.csv"
OUT = Path(__file__).resolve().parents[2] / "data" / "scin"

ATTRIBUTION = """SCIN (Skin Condition Image Network) dataset, Google Research.
Ward A, Li J, Wang J, et al. Creating an Empirical Dermatology Dataset Through
Crowdsourcing With Web Search Advertisements. JAMA Netw Open. 2024;7(11):e2446615.
https://github.com/google-research-datasets/scin
Licensed under the SCIN Data Use License:
https://github.com/google-research-datasets/scin/blob/main/LICENSE
Provided as-is, without warranties. Do not attempt to re-identify contributors.
Images here are unmodified copies; derived metrics are SkinRecipe's own.
"""

# Map dermatologist condition names to the concerns SkinRecipe can act on.
CONCERN_KEYWORDS = {
    "breakouts": ("acne", "folliculitis", "rosacea"),
    "redness": ("rosacea", "dermatitis", "eczema", "erythema", "irritant"),
    "dryness": ("xerosis", "eczema", "ichthyosis", "dry skin", "seborrheic"),
    "dark_spots": (
        "hyperpigmentation",
        "melasma",
        "lentigo",
        "post-inflammatory",
        "pigment",
    ),
}


def _get(url: str, timeout: int = 60) -> bytes:
    with urllib.request.urlopen(url, timeout=timeout) as response:  # noqa: S310 - fixed https host
        return response.read()


def _rows(url: str) -> list[dict[str, str]]:
    return list(csv.DictReader(io.StringIO(_get(url).decode("utf-8"))))


def _truthy(value: str | None) -> bool:
    return str(value).strip().lower() in {"true", "1", "yes"}


def _weighted(label: str | None) -> dict[str, float]:
    if not label:
        return {}
    try:
        value = ast.literal_eval(label)
    except (ValueError, SyntaxError):
        return {}
    return {str(k): float(v) for k, v in value.items()} if isinstance(value, dict) else {}


def concerns_for(conditions: dict[str, float]) -> list[str]:
    found = []
    for concern, keywords in CONCERN_KEYWORDS.items():
        weight = sum(
            w
            for name, w in conditions.items()
            if any(keyword in name.lower() for keyword in keywords)
        )
        if weight >= 0.3:
            found.append(concern)
    return found


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=400)
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "images").mkdir(exist_ok=True)
    (OUT / "ATTRIBUTION.txt").write_text(ATTRIBUTION, encoding="utf-8")

    print("Reading SCIN case and label tables…")
    cases = _rows(CASES)
    labels = {row["case_id"]: row for row in _rows(LABELS)}

    picked = []
    for case in cases:
        if not _truthy(
            case.get("body_parts_head_or_neck")
            or case.get("body_parts_HEAD_OR_NECK")
        ):
            continue
        label = labels.get(case["case_id"], {})
        conditions = _weighted(label.get("weighted_skin_condition_label"))
        healthy = case.get("related_category") == "LOOKS_HEALTHY"
        concerns = concerns_for(conditions)
        if case.get("related_category") == "ACNE" and "breakouts" not in concerns:
            concerns.append("breakouts")
        if not concerns and not healthy:
            continue
        fst = (
            label.get("dermatologist_fitzpatrick_skin_type_label_1")
            or case.get("fitzpatrick_skin_type")
            or ""
        )
        monk = label.get("monk_skin_tone_label_us") or label.get(
            "monk_skin_tone_label_india"
        )
        for index in (1, 2, 3):
            path = case.get(f"image_{index}_path")
            if not path:
                continue
            picked.append(
                {
                    "file": f"{case['case_id']}_{index}{Path(path).suffix or '.png'}",
                    "source_path": path,
                    "case_id": case["case_id"],
                    "shot_type": case.get(f"image_{index}_shot_type", ""),
                    "fitzpatrick": fst,
                    "monk_skin_tone": monk or "",
                    "concerns": ";".join(concerns) or "none",
                    "looks_healthy": healthy,
                    "conditions": json.dumps(conditions),
                }
            )

    # Prefer deeper skin tones first: they matter most for Nigerian users and
    # are the most under-represented in public data.
    def depth(row: dict[str, object]) -> int:
        text = str(row["fitzpatrick"]) + str(row["monk_skin_tone"])
        digits = [int(ch) for ch in text if ch.isdigit()]
        return -max(digits) if digits else 0

    random.Random(args.seed).shuffle(picked)
    picked.sort(key=depth)
    picked = picked[: args.limit]

    saved = []
    for number, row in enumerate(picked, 1):
        target = OUT / "images" / str(row["file"])
        if not target.exists():
            try:
                target.write_bytes(_get(BASE + str(row["source_path"])))
            except Exception as exc:  # noqa: BLE001
                print(f"  skip {row['file']}: {exc}")
                continue
        saved.append(row)
        if number % 25 == 0:
            print(f"  {number}/{len(picked)}")

    with (OUT / "manifest.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(saved[0].keys()) if saved else ["file"])
        writer.writeheader()
        writer.writerows(saved)

    print(f"Saved {len(saved)} images to {OUT / 'images'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
