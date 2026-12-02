"""Summarise a Scan Lab JSON export for calibration review.

Example:
    python -m api.tools.summarize_lab_session ^
      --session "%USERPROFILE%\\Downloads\\skinrecipe-scan-lab-....json"

The report is diagnostic. It does not claim accuracy; it shows the framing,
lighting, score and per-scan repeatability signals that matter before a
calibration run.
"""

from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime
import json
from pathlib import Path
import sys

# A practical framing target for a photo that will be cropped to 512 px.
# The engine floor is lower; below this target texture and pigment get noisy.
TARGET_FACE_RATIO = 0.18
TARGET_FACE_SPAN = 0.22
ZONE_LABELS = {
    "forehead": "forehead",
    "left_cheek": "left cheek",
    "right_cheek": "right cheek",
    "nose": "nose",
    "chin": "chin",
}


def _float(value: object, default: float = 0.0) -> float:
    try:
        return float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default


def _fmt_time(value: object) -> str:
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return parsed.astimezone().strftime("%H:%M:%S")
    except (TypeError, ValueError):
        return str(value)


def _fmt(value: float, digits: int = 3) -> str:
    return f"{value:.{digits}f}"


def _face_measure(result: dict[str, object]) -> float:
    """Prefer the crop span; fall back to the legacy area ratio."""
    span = result.get("face_span")
    if span is not None:
        return _float(span)
    return _float(result.get("face_ratio"))


def _pigment_zones(result: dict[str, object]) -> list[str]:
    flags = result.get("hyperpigmentation_flags") or {}
    if isinstance(flags, dict) and flags.get("pigment_assessed") is False:
        return ["not assessed"]
    if isinstance(flags, dict) and flags.get("pigment_side_reliable") is False:
        return ["side withheld"]
    zones = flags.get("affected_zones") if isinstance(flags, dict) else []
    return [ZONE_LABELS.get(str(zone), str(zone)) for zone in zones or []]


def _repeat_check(scored: list[dict[str, object]]) -> list[str]:
    lines: list[str] = []
    if len(scored) < 2:
        lines.append("Need at least two scored scans for a repeat check.")
        return lines

    latest, previous = scored[0], scored[1]
    a = latest["result"]  # type: ignore[index]
    b = previous["result"]  # type: ignore[index]

    texture_delta = int(a["texture_score"]) - int(b["texture_score"])  # type: ignore[index]
    lines.append(
        f"Texture {a['texture_score']} vs {b['texture_score']} "  # type: ignore[index]
        f"({texture_delta:+d}) - "
        + ("repeatable." if abs(texture_delta) <= 3 else "check pose/lighting.")
    )

    a_t = _float(a["oiliness_zones"]["t_zone_shine_index"])  # type: ignore[index]
    b_t = _float(b["oiliness_zones"]["t_zone_shine_index"])  # type: ignore[index]
    a_u = _float(a["oiliness_zones"]["u_zone_shine_index"])  # type: ignore[index]
    b_u = _float(b["oiliness_zones"]["u_zone_shine_index"])  # type: ignore[index]
    lines.append(
        f"T-zone shine delta {a_t - b_t:+.3f}, U-zone delta {a_u - b_u:+.3f}."
    )

    a_zones = _pigment_zones(a)  # type: ignore[arg-type]
    b_zones = _pigment_zones(b)  # type: ignore[arg-type]
    if a_zones != b_zones:
        lines.append(
            "Pigment zones changed between scans: "
            f"{', '.join(b_zones) or 'none'} -> {', '.join(a_zones) or 'none'}. "
            "If the pose and light were the same, treat the side as low confidence; "
            "a side shadow can look like pigment."
        )
    else:
        lines.append(f"Pigment zones stable: {', '.join(a_zones) or 'none'}.")

    a_face = _face_measure(a)  # type: ignore[arg-type]
    b_face = _face_measure(b)  # type: ignore[arg-type]
    lines.append(
        f"Face span delta {(a_face - b_face) * 100:+.1f} points."
    )

    a_pigment = (a.get("region_metrics") or {}).get("pigment") or {}  # type: ignore[union-attr]
    b_pigment = (b.get("region_metrics") or {}).get("pigment") or {}  # type: ignore[union-attr]
    if a_pigment and b_pigment:
        a_left = _float(a_pigment.get("left_cheek"))
        a_right = _float(a_pigment.get("right_cheek"))
        b_left = _float(b_pigment.get("left_cheek"))
        b_right = _float(b_pigment.get("right_cheek"))
        lines.append(
            "Cheek pigment map: "
            f"L {a_left:.2f} / R {a_right:.2f} vs "
            f"L {b_left:.2f} / R {b_right:.2f}."
        )
        if a_zones != b_zones and max(
            abs(a_left - a_right),
            abs(b_left - b_right),
        ) < 0.03:
            lines.append(
                "The two cheeks are within 0.03, so the side change is inside "
                "the lighting noise band."
            )
    return lines


def _session_summary(scored: list[dict[str, object]]) -> list[str]:
    if not scored:
        return ["No scored scans."]
    textures = [int(entry["result"]["texture_score"]) for entry in scored]  # type: ignore[index]
    faces = [_face_measure(entry["result"]) for entry in scored]  # type: ignore[arg-type]
    has_span = any(
        entry["result"].get("face_span") is not None  # type: ignore[union-attr]
        for entry in scored
    )
    face_label = "Face span" if has_span else "Face area"
    zone_counts = Counter(
        tuple(_pigment_zones(entry["result"]))  # type: ignore[arg-type]
        for entry in scored
    )
    lines = [
        f"Texture {min(textures)}-{max(textures)} "
        f"(mean {sum(textures) / len(textures):.1f}) across {len(scored)} scored scans.",
        f"{face_label} {min(faces) * 100:.1f}%-{max(faces) * 100:.1f}%.",
        "Pigment zones: "
        + ", ".join(
            f"{'/'.join(zones) or 'none'} x{count}"
            for zones, count in zone_counts.most_common()
        ),
    ]
    return lines


def summarise(path: Path, target: float) -> int:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"ERROR: could not read {path}: {exc}")
        return 1

    if payload.get("app") != "Skin Recipe Scan Lab":
        print("ERROR: this is not a Skin Recipe Scan Lab export.")
        return 1

    entries = payload.get("entries") or []
    engine = payload.get("engine") or {}
    print("Skin Recipe Scan Lab session")
    print(f"file:      {path.name}")
    print(f"exported:  {payload.get('exported_at', 'unknown')}")
    print(
        "engine:    "
        f"{engine.get('model', 'unknown')} | {engine.get('crop_size', '?')} px crop | "
        f"max {engine.get('max_image_dim', '?')} px"
    )
    print(
        "gates:     "
        f"brightness {engine.get('min_brightness')} | "
        f"glare {engine.get('max_glare_ratio')} | "
        f"sharpness {engine.get('min_sharpness')} | "
        f"face {engine.get('min_face_ratio')} "
        "(engine at export time)"
    )
    has_thumb = any(entry.get("photo") for entry in entries)
    has_full = any(entry.get("photo_full") for entry in entries)
    photo_note = payload.get("photo_note", "unknown")
    if has_full:
        photo_note += " | full-resolution copies present"
    elif has_thumb:
        photo_note += " | thumbnails only, too small for texture review"
    print(f"photos:    {photo_note}")
    print(f"entries:   {len(entries)}")
    print()

    scored = [entry for entry in entries if entry.get("ok")]
    rejected = [entry for entry in entries if not entry.get("ok")]

    for index, entry in enumerate(entries, start=1):
        result = entry.get("result") or {}
        error = entry.get("error") or {}
        status = "scored" if entry.get("ok") else "rejected"
        print(
            f"[{index}] {_fmt_time(entry.get('at'))}  {status:<8} "
            f"{entry.get('latency', '?')} ms"
        )
        if entry.get("note"):
            print(f"    note: {entry['note']}")

        if not entry.get("ok"):
            detail = error.get("detail") or {}
            print(
                f"    {error.get('code', 'unknown')}: {error.get('message', '')}"
            )
            if "face_ratio" in detail:
                ratio = _float(detail["face_ratio"])
                print(f"    face: {ratio * 100:.1f}% of the frame")
            if "lighting" in detail:
                print(f"    lighting: {json.dumps(detail['lighting'])}")
            print()
            continue

        light = result.get("lighting") or {}
        t_shine = _float(
            (result.get("oiliness_zones") or {}).get("t_zone_shine_index")
        )
        u_shine = _float(
            (result.get("oiliness_zones") or {}).get("u_zone_shine_index")
        )
        face_span = result.get("face_span")
        framing = (
            _float(face_span)
            if face_span is not None
            else _float(result.get("face_ratio"))
        )
        framing_label = "face span" if face_span is not None else "face area"
        framing_target = (
            TARGET_FACE_SPAN if face_span is not None else target
        )
        texture = int(result.get("texture_score", 0))

        print(
            f"    texture {texture}/100 | pores {result.get('pore_visibility', '?')} | "
            f"shine T {_fmt(t_shine)} / U {_fmt(u_shine)} "
            f"(delta {t_shine - u_shine:+.3f})"
        )
        flags = result.get("hyperpigmentation_flags") or {}
        pigment_text = _pigment_zones(result) or ["none"]
        if isinstance(flags, dict) and flags.get("pigment_assessed") is False:
            pigment_text = [
                f"not assessed (raw {flags.get('severity', 'unknown')})"
            ]
        print(
            f"    pigment {'/'.join(pigment_text)} | "
            f"{framing_label} {framing * 100:.1f}% of frame"
        )
        pigment_map = (result.get("region_metrics") or {}).get("pigment") or {}
        if pigment_map:
            left = _float(pigment_map.get("left_cheek"))
            right = _float(pigment_map.get("right_cheek"))
            print(
                f"    pigment map L {left:.2f} / R {right:.2f} "
                f"(diff {abs(left - right):.2f})"
            )
        cheek_diff = light.get("cheek_light_difference")
        cheek_text = _fmt(_float(cheek_diff)) if cheek_diff is not None else "n/a"
        print(
            f"    light brightness {_fmt(_float(light.get('brightness_score')))} | "
            f"glare {_fmt(_float(light.get('glare_ratio')))} | "
            f"sharpness {_fmt(_float(light.get('sharpness')), 1)} | "
            f"face L {_fmt(_float(light.get('face_brightness')))} | "
            f"contrast {_fmt(_float(light.get('face_contrast')))} | "
            f"cheek light diff {cheek_text}"
        )

        flags: list[str] = []
        if framing < framing_target:
            flags.append(
                f"{framing_label} below the {framing_target * 100:.0f}% "
                "framing target - move closer for a sharper crop"
            )
        if light.get("brightness_score") is not None and _float(
            light.get("brightness_score")
        ) >= 0.995:
            flags.append(
                "brightness gate saturated at 1.0 - it is not separating exposure"
            )
        if _float(light.get("sharpness")) < 25:
            flags.append("soft image below the 25 sharpness gate")
        if light.get("side_light"):
            flags.append(
                "side light: the darker cheek can read as pigment, so the "
                "pigment side is unreliable"
            )
        if texture >= 85:
            flags.append(
                "texture is high; check whether the calibration set also scores this high"
            )
        if t_shine < 0.05 and u_shine < 0.05:
            flags.append(
                "shine is near zero; the photo may be matte or the highlight "
                "threshold may be too high"
            )
        if flags:
            for flag in flags:
                print(f"    ! {flag}")
        print()

    print("Session summary")
    for line in _session_summary(scored):
        print(f"- {line}")
    print()

    print("Repeat check (latest two scored)")
    for line in _repeat_check(scored):
        print(f"- {line}")
    print()

    if rejected:
        print(
            f"Retakes: {len(rejected)} of {len(entries)}. "
            "A retake is usually framing or light, not a skin result."
        )
    if not payload.get("entries"):
        print("No entries in this export.")

    return 0


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--session", type=Path, required=True)
    parser.add_argument(
        "--target-face-ratio",
        type=float,
        default=TARGET_FACE_RATIO,
        help="Practical framing target as a fraction of the frame (default 0.18).",
    )
    args = parser.parse_args()
    sys.exit(summarise(args.session, args.target_face_ratio))


if __name__ == "__main__":
    main()
