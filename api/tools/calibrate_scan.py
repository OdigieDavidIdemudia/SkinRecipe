"""Run the scan pipeline over a labelled image set and write a CSV.

Use consented photos that cover the skin tones and lighting conditions the
product will meet. Do not scrape or use random web faces.

Example:
    python -m api.tools.calibrate_scan --images data/faces --out calibration.csv
"""

from __future__ import annotations

import argparse
import csv
from collections import Counter, defaultdict
from pathlib import Path

from api.app.config import get_settings
from api.app.services.scan.errors import ScanError
from api.app.services.scan.pipeline import analyze_image

SUFFIXES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


def load_manifest(path: Path | None) -> dict[str, dict[str, str]]:
    if path is None:
        return {}
    with path.open(newline="", encoding="utf-8") as handle:
        return {row["file"]: row for row in csv.DictReader(handle)}


def _as_float(value: object) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _mean(values: list[float]) -> float | None:
    return sum(values) / len(values) if values else None


def print_summary(rows: list[dict[str, object]]) -> None:
    for group_key in ("skin_tone", "lighting"):
        groups: dict[str, list[dict[str, object]]] = defaultdict(list)
        for row in rows:
            label = str(row.get(group_key) or "unlabelled")
            groups[label].append(row)

        print(f"\nBy {group_key}")
        print(
            f"{'group':<20} {'n':>3} {'ok':>4} {'rate':>6} "
            f"{'texture':>8} {'bright':>7} {'contrast':>9} rejects"
        )
        for label, items in sorted(groups.items()):
            accepted = [row for row in items if row["status"] == "ok"]
            rejects = Counter(
                str(row["code"])
                for row in items
                if row["status"] == "rejected"
            )
            texture = [
                value
                for row in accepted
                if (value := _as_float(row["texture_score"])) is not None
            ]
            brightness = [
                value
                for row in accepted
                if (value := _as_float(row["brightness"])) is not None
            ]
            contrast = [
                value
                for row in accepted
                if (value := _as_float(row["face_contrast"])) is not None
            ]
            rate = len(accepted) / len(items) if items else 0.0
            texture_text = f"{_mean(texture):.0f}" if texture else "-"
            brightness_text = f"{_mean(brightness):.2f}" if brightness else "-"
            contrast_text = f"{_mean(contrast):.2f}" if contrast else "-"
            reject_text = (
                ",".join(f"{key}:{value}" for key, value in rejects.items())
                or "-"
            )
            print(
                f"{label:<20} {len(items):>3} {len(accepted):>4} {rate:>6.0%} "
                f"{texture_text:>8} {brightness_text:>7} "
                f"{contrast_text:>9} {reject_text}"
            )
            if len(items) < 2:
                print(f"  warning: {label} has fewer than 2 samples")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--images",
        type=Path,
        required=True,
        help="Directory of face photos.",
    )
    parser.add_argument(
        "--manifest",
        type=Path,
        default=None,
        help="Optional CSV with file,skin_tone,lighting,notes columns.",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path("calibration.csv"),
        help="CSV output path.",
    )
    args = parser.parse_args()

    manifest = load_manifest(args.manifest)
    settings = get_settings()
    rows: list[dict[str, object]] = []

    for path in sorted(args.images.iterdir()):
        content_type = SUFFIXES.get(path.suffix.lower())
        if content_type is None:
            continue

        meta = manifest.get(path.name, {})
        base: dict[str, object] = {
            "file": path.name,
            "skin_tone": meta.get("skin_tone", ""),
            "lighting": meta.get("lighting", ""),
        }

        try:
            preview = analyze_image(
                path.read_bytes(),
                content_type,
                settings=settings,
            )
            rows.append(
                {
                    **base,
                    "status": "ok",
                    "code": "",
                    "texture_score": preview.texture_score,
                    "pore_visibility": preview.pore_visibility,
                    "t_zone_shine": preview.oiliness_zones.t_zone_shine_index,
                    "u_zone_shine": preview.oiliness_zones.u_zone_shine_index,
                    "pigment_severity": preview.hyperpigmentation_flags.severity,
                    "pigment_zones": "|".join(
                        preview.hyperpigmentation_flags.affected_zones
                    ),
                    "brightness": preview.lighting.brightness_score,
                    "glare": preview.lighting.glare_ratio,
                    "sharpness": preview.lighting.sharpness,
                    "face_contrast": preview.lighting.face_contrast,
                }
            )
        except ScanError as exc:
            rows.append(
                {
                    **base,
                    "status": "rejected",
                    "code": exc.code,
                    "texture_score": "",
                    "pore_visibility": "",
                    "t_zone_shine": "",
                    "u_zone_shine": "",
                    "pigment_severity": "",
                    "pigment_zones": "",
                    "brightness": exc.details.get("lighting", {}).get(
                        "brightness_score", ""
                    ),
                    "glare": exc.details.get("lighting", {}).get(
                        "glare_ratio", ""
                    ),
                    "sharpness": exc.details.get("lighting", {}).get(
                        "sharpness", ""
                    ),
                    "face_contrast": exc.details.get("lighting", {}).get(
                        "face_contrast", ""
                    ),
                }
            )

    fieldnames = [
        "file",
        "skin_tone",
        "lighting",
        "status",
        "code",
        "texture_score",
        "pore_visibility",
        "t_zone_shine",
        "u_zone_shine",
        "pigment_severity",
        "pigment_zones",
        "brightness",
        "glare",
        "sharpness",
        "face_contrast",
    ]
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)

    accepted = sum(1 for row in rows if row["status"] == "ok")
    print(f"Wrote {len(rows)} rows to {args.out}")
    print(f"Accepted {accepted}, rejected {len(rows) - accepted}")
    print_summary(rows)


if __name__ == "__main__":
    main()
