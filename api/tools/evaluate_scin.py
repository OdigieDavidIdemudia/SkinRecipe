"""Run the scan engine over the SCIN subset and compare with dermatologist labels.

Full-face photos go through the real pipeline (landmarks, zones, lighting
gates). SCIN is mostly close-ups, so photos with no detectable face are scored
as a skin patch: the same OpenCV measures over the central part of the image.
That still tells us whether a measure separates, say, breakouts from healthy
skin, even though it is not the full product path.

Example:
    python -m api.tools.evaluate_scin
Writes data/scin/results.csv and data/scin/report.json.
"""

from __future__ import annotations

import csv
import json
import statistics
import sys
from collections import defaultdict
from pathlib import Path

import cv2
import numpy as np

from api.app.services.scan.errors import ScanError
from api.app.services.scan.maps import (
    blemish_density,
    pigment_density,
    pore_index,
    redness_index,
    shine_index,
    shine_threshold,
    texture_roughness,
)
from api.app.services.scan.pipeline import analyze_image

ROOT = Path(__file__).resolve().parents[2] / "data" / "scin"
TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}
MEASURES = ("roughness", "pores", "shine", "pigment", "redness", "red_spots")
CONCERNS = ("breakouts", "redness", "dryness", "dark_spots")


def _max(values: object) -> float | None:
    if not isinstance(values, dict) or not values:
        return None
    return max(float(v or 0) for v in values.values())


def full_face(contents: bytes, content_type: str) -> dict[str, object]:
    scan = analyze_image(contents, content_type)
    regions = scan.region_metrics or {}
    return {
        "mode": "face",
        "roughness": round(1 - scan.texture_score / 100, 4),
        "pores": _max(regions.get("pores")),
        "shine": max(
            scan.oiliness_zones.t_zone_shine_index,
            scan.oiliness_zones.u_zone_shine_index,
        ),
        "pigment": _max(regions.get("pigment")),
        "redness": _max(regions.get("redness")),
        "red_spots": _max(regions.get("blemish")),
        "side_light": bool(scan.lighting.side_light) if scan.lighting else None,
    }


def skin_patch(contents: bytes) -> dict[str, object]:
    """Score the central 70% of a close-up, keeping only skin-coloured pixels."""
    image = cv2.imdecode(np.frombuffer(contents, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("unreadable image")
    scale = 512 / max(image.shape[:2])
    if scale < 1:
        image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    h, w = image.shape[:2]
    mask = np.zeros((h, w), np.uint8)
    mask[int(h * 0.15) : int(h * 0.85), int(w * 0.15) : int(w * 0.85)] = 255
    ycrcb = cv2.cvtColor(image, cv2.COLOR_BGR2YCrCb)
    skin = cv2.inRange(ycrcb, (0, 133, 77), (255, 180, 135))
    mask = cv2.bitwise_and(mask, skin)
    if cv2.countNonZero(mask) < 2000:
        raise ValueError("too little skin in the frame")
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    cut = shine_threshold(hsv, mask)
    return {
        "mode": "patch",
        "roughness": texture_roughness(gray, mask),
        "pores": pore_index(gray, mask),
        "shine": shine_index(hsv, mask, cut),
        "pigment": pigment_density(lab, mask),
        "redness": redness_index(lab, mask, mask),
        "red_spots": blemish_density(lab, mask, mask),
        "side_light": None,
    }


def auc(positive: list[float], negative: list[float]) -> float | None:
    """Chance that a random positive scores above a random negative (0.5 = no signal)."""
    if len(positive) < 5 or len(negative) < 5:
        return None
    wins = 0.0
    for p in positive:
        for n in negative:
            wins += 1.0 if p > n else 0.5 if p == n else 0.0
    return round(wins / (len(positive) * len(negative)), 3)


def best_cut(positive: list[float], negative: list[float]) -> dict[str, float] | None:
    """Threshold that best balances catching positives and sparing negatives."""
    if len(positive) < 5 or len(negative) < 5:
        return None
    best = None
    for cut in sorted(set(positive + negative)):
        tpr = sum(v >= cut for v in positive) / len(positive)
        tnr = sum(v < cut for v in negative) / len(negative)
        score = (tpr + tnr) / 2
        if best is None or score > best["balanced_accuracy"]:
            best = {"cut": round(cut, 4), "balanced_accuracy": round(score, 3),
                    "catches": round(tpr, 3), "spares": round(tnr, 3)}
    return best


def tone_group(row: dict[str, str]) -> str:
    text = (row.get("fitzpatrick") or "") + (row.get("monk_skin_tone") or "")
    digits = [int(ch) for ch in text if ch.isdigit()]
    if not digits:
        return "unknown"
    fst = row.get("fitzpatrick", "")
    level = int(fst[-1]) if fst[-1:].isdigit() else max(digits)
    return "deep (FST 5-6)" if level >= 5 else "medium (FST 3-4)" if level >= 3 else "light (FST 1-2)"


def main() -> int:
    manifest = ROOT / "manifest.csv"
    if not manifest.exists():
        print("Run `python -m api.tools.fetch_scin` first.")
        return 1
    rows = list(csv.DictReader(manifest.open(encoding="utf-8")))
    results = []
    for number, row in enumerate(rows, 1):
        path = ROOT / "images" / row["file"]
        if not path.exists():
            continue
        contents = path.read_bytes()
        record = {**row, "tone_group": tone_group(row), "error": ""}
        try:
            record.update(full_face(contents, TYPES.get(path.suffix.lower(), "image/png")))
        except ScanError as exc:
            record["face_error"] = exc.code
            try:
                record.update(skin_patch(contents))
            except ValueError as patch_exc:
                record["error"] = str(patch_exc)
        except Exception as exc:  # noqa: BLE001
            record["error"] = f"{type(exc).__name__}: {exc}"
        results.append(record)
        if number % 50 == 0:
            print(f"  {number}/{len(rows)}")

    fields = sorted({key for item in results for key in item})
    with (ROOT / "results.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(results)

    scored = [r for r in results if not r["error"]]
    report: dict[str, object] = {
        "images": len(results),
        "scored": len(scored),
        "full_face": sum(r.get("mode") == "face" for r in scored),
        "patch": sum(r.get("mode") == "patch" for r in scored),
        "by_tone": defaultdict(int),
        "concerns": {},
    }
    for r in scored:
        report["by_tone"][r["tone_group"]] += 1  # type: ignore[index]

    healthy = [r for r in scored if r["concerns"] == "none"]
    for concern in CONCERNS:
        positive = [r for r in scored if concern in r["concerns"].split(";")]
        others = [r for r in scored if concern not in r["concerns"].split(";")]
        entry: dict[str, object] = {"n": len(positive), "healthy_n": len(healthy)}
        for measure in MEASURES:
            pos = [float(r[measure]) for r in positive if r.get(measure) is not None]
            neg = [float(r[measure]) for r in others if r.get(measure) is not None]
            entry[measure] = {
                "median_with": round(statistics.median(pos), 4) if pos else None,
                "median_without": round(statistics.median(neg), 4) if neg else None,
                "auc": auc(pos, neg),
                "best_cut": best_cut(pos, neg),
            }
        report["concerns"][concern] = entry  # type: ignore[index]

    report["by_tone"] = dict(report["by_tone"])  # type: ignore[arg-type]
    (ROOT / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
