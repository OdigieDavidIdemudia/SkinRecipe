"""Validate a calibration manifest before running the scan pipeline.

Example:
    python -m api.tools.validate_calibration_set --images data/faces --manifest data/faces.csv
"""

from __future__ import annotations

import argparse
import csv
from collections import Counter, defaultdict
from pathlib import Path
import sys

SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
SKIN_TONES = {"light", "medium", "medium-deep", "deep"}
LIGHTING = {
    "daylight-indirect",
    "daylight-direct",
    "indoor-warm",
    "indoor-cool",
    "low-light",
}
DEVICES = {"android-front", "iphone-front", "upload"}
MAKEUP = {"none", "light", "full"}
POSES = {"front", "left", "right"}
PORES = {"low", "moderate", "high"}
PIGMENT = {"none", "mild", "moderate", "severe"}
SIDES = {"none", "left_cheek", "right_cheek", "both", "uncertain"}
LABEL_LIGHTING = {"even", "side_lit", "low", "glare", "backlit", "uncertain"}

REQUIRED = [
    "file",
    "participant_id",
    "skin_tone",
    "lighting",
    "device",
    "makeup",
    "pose",
    "label_texture",
    "label_pores",
    "label_pigment",
    "label_side",
    "label_lighting",
    "consent_ref",
]


def _value(row: dict[str, str], column: str) -> str:
    return (row.get(column) or "").strip()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--images", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    args = parser.parse_args()

    errors: list[str] = []
    warnings: list[str] = []

    if not args.images.is_dir():
        errors.append(f"Image directory not found: {args.images}")
    if not args.manifest.exists():
        errors.append(f"Manifest not found: {args.manifest}")
    if errors:
        for error in errors:
            print(f"ERROR: {error}")
        sys.exit(1)

    with args.manifest.open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        fieldnames = reader.fieldnames or []
        missing_columns = [column for column in REQUIRED if column not in fieldnames]
        if missing_columns:
            print(f"ERROR: manifest is missing columns: {', '.join(missing_columns)}")
            sys.exit(1)
        rows = list(reader)

    if not rows:
        print("ERROR: manifest has no rows.")
        sys.exit(1)

    seen: set[str] = set()
    repeat_groups: dict[str, list[dict[str, str]]] = defaultdict(list)

    for line_number, row in enumerate(rows, start=2):
        prefix = f"line {line_number}"
        for column in REQUIRED:
            if not _value(row, column):
                errors.append(f"{prefix}: {column} is empty")

        filename = _value(row, "file")
        if filename:
            if filename in seen:
                errors.append(f"{prefix}: duplicate file {filename}")
            seen.add(filename)
            path = args.images / filename
            if not path.exists():
                errors.append(f"{prefix}: missing file {path}")
            elif path.suffix.lower() not in SUFFIXES:
                errors.append(f"{prefix}: unsupported suffix for {filename}")

        participant = _value(row, "participant_id")
        if "@" in participant:
            errors.append(
                f"{prefix}: participant_id looks like an email; use a pseudonym"
            )
        consent = _value(row, "consent_ref")
        if "@" in consent:
            errors.append(
                f"{prefix}: consent_ref looks like an email; use a pseudonym"
            )

        checks = {
            "skin_tone": SKIN_TONES,
            "lighting": LIGHTING,
            "device": DEVICES,
            "makeup": MAKEUP,
            "pose": POSES,
            "label_pores": PORES,
            "label_pigment": PIGMENT,
            "label_side": SIDES,
            "label_lighting": LABEL_LIGHTING,
        }
        for column, allowed in checks.items():
            value = _value(row, column)
            if value and value not in allowed:
                errors.append(
                    f"{prefix}: {column}={value!r} is not one of {sorted(allowed)}"
                )

        texture = _value(row, "label_texture")
        if texture:
            try:
                score = int(texture)
            except ValueError:
                errors.append(f"{prefix}: label_texture must be an integer 0-100")
            else:
                if not 0 <= score <= 100:
                    errors.append(f"{prefix}: label_texture must be 0-100")

        pigment = _value(row, "label_pigment")
        side = _value(row, "label_side")
        if pigment == "none" and side not in {"", "none", "uncertain"}:
            errors.append(
                f"{prefix}: label_side={side!r} with label_pigment=none"
            )
        if pigment and pigment != "none" and side == "none":
            errors.append(
                f"{prefix}: label_side cannot be none when label_pigment={pigment}"
            )

        group = _value(row, "repeat_group")
        if group:
            repeat_groups[group].append(row)

    for group, members in sorted(repeat_groups.items()):
        if len(members) < 3:
            warnings.append(
                f"repeat_group {group} has {len(members)} frame(s); the pilot asks for 3"
            )
        for key in ("participant_id", "pose", "lighting"):
            values = {_value(member, key) for member in members}
            if len(values) > 1:
                errors.append(
                    f"repeat_group {group} mixes {key}: {sorted(values)}"
                )

    if not any(len(members) >= 3 for members in repeat_groups.values()):
        warnings.append("no repeat_group has 3 frames; add the front repeats")

    cells = Counter(
        (_value(row, "skin_tone") or "unlabelled", _value(row, "lighting") or "unlabelled")
        for row in rows
    )
    for (skin_tone, lighting), count in sorted(cells.items()):
        if count < 2:
            warnings.append(
                f"only {count} photo(s) for {skin_tone} / {lighting}; aim for 2+"
            )

    tones = Counter(_value(row, "skin_tone") for row in rows)
    for tone in ("deep", "medium-deep"):
        if tones[tone] < 3:
            warnings.append(f"pilot needs at least 3 {tone} participants; have {tones[tone]}")

    print(f"Rows: {len(rows)}")
    print("\nBy pose:")
    for label, count in sorted(Counter(_value(row, "pose") for row in rows).items()):
        print(f"  {label:<10} {count}")
    print("\nBy skin tone:")
    for label, count in sorted(tones.items()):
        print(f"  {label:<14} {count}")
    print("\nBy lighting:")
    for label, count in sorted(
        Counter(_value(row, "lighting") for row in rows).items()
    ):
        print(f"  {label:<20} {count}")
    print("\nBy pigment label:")
    for label, count in sorted(
        Counter(_value(row, "label_pigment") for row in rows).items()
    ):
        print(f"  {label:<10} {count}")

    for warning in warnings:
        print(f"WARNING: {warning}")
    for error in errors:
        print(f"ERROR: {error}")

    if errors:
        sys.exit(1)
    print("\nManifest is valid.")


if __name__ == "__main__":
    main()
