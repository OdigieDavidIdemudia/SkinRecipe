"""Collate front/left/right scan views into one profile.

The three-angle scan is one scan: the front view owns T-zone, pores, texture and
central pigment; the left-turn view contributes the right cheek; the right-turn
view contributes the left cheek. A side view can also supply central zones; the
far cheek in a side view is ignored. Pigment is used only from assessed views,
and a cheek must come from the view that exposes it.
"""

from __future__ import annotations

from statistics import median

from .constants import REGION_NAMES
from .errors import ScanError

POSE_ORDER = ("front", "left", "right")
SEVERITY_RANK = {"none": 0, "mild": 1, "moderate": 2, "severe": 3}
RANK_SEVERITY = {rank: name for name, rank in SEVERITY_RANK.items()}
PORE_RANK = {"low": 0, "moderate": 1, "high": 2}
RANK_PORE = {rank: name for name, rank in PORE_RANK.items()}
REGION_ORDER = {name: index for index, name in enumerate(REGION_NAMES)}
CENTRAL_ZONES = {"forehead", "nose", "chin"}


def _float(value: object) -> float | None:
    try:
        return float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None


def _median(values: list[float], default: float | None = None) -> float | None:
    return median(values) if values else default


def _pigment_coverage(assessed_poses: set[str]) -> dict[str, object]:
    if not assessed_poses:
        return {
            "complete": False,
            "unassessed_zones": list(REGION_NAMES),
        }
    missing: list[str] = []
    if "left" not in assessed_poses and "front" not in assessed_poses:
        missing.append("right_cheek")
    if "right" not in assessed_poses and "front" not in assessed_poses:
        missing.append("left_cheek")
    return {
        "complete": not missing,
        "unassessed_zones": sorted(missing, key=REGION_ORDER.__getitem__),
    }


def _fused_pigment(
    by_pose: dict[str, dict[str, object]],
) -> tuple[dict[str, object], bool, list[str]]:
    assessed: list[tuple[str, dict[str, object]]] = []
    for pose in POSE_ORDER:
        scan = by_pose.get(pose)
        if not scan:
            continue
        flags = scan.get("hyperpigmentation_flags") or {}
        lighting = scan.get("lighting") or {}
        if not isinstance(flags, dict):
            continue
        if flags.get("pigment_assessed", True) is False:
            continue
        if isinstance(lighting, dict) and lighting.get("side_light"):
            continue
        assessed.append((pose, flags))

    coverage = _pigment_coverage({pose for pose, _ in assessed})
    if not assessed:
        return (
            {
                "detected": False,
                "severity": "none",
                "affected_zones": [],
                "pigment_assessed": False,
                "pigment_side_reliable": False,
                "pigment_coverage": coverage,
            },
            True,
            ["Pigment not assessed in any view"],
        )

    severity_rank = max(
        SEVERITY_RANK.get(
            str(flags.get("severity") or "none").strip().lower(),
            0,
        )
        for _, flags in assessed
    )
    severity = RANK_SEVERITY[severity_rank]
    zones: set[str] = set()
    notes: list[str] = []

    for pose, flags in assessed:
        affected = [
            str(zone)
            for zone in (flags.get("affected_zones") or [])
            if str(zone) in REGION_ORDER
        ]
        if pose == "front":
            central = [zone for zone in affected if zone in CENTRAL_ZONES]
            if central:
                zones.update(central)
                notes.append("Central pigment from the front view")
        elif pose in {"left", "right"}:
            exposed = "right_cheek" if pose == "left" else "left_cheek"
            if exposed in affected:
                zones.add(exposed)
                notes.append(
                    f"{'Right' if pose == 'left' else 'Left'} cheek from the "
                    f"{pose}-turn view"
                )
            central = [zone for zone in affected if zone in CENTRAL_ZONES]
            if central:
                zones.update(central)
                notes.append(
                    f"Central pigment from the {pose}-turn view"
                )

    detected = severity != "none"
    ordered_zones = sorted(zones, key=lambda zone: REGION_ORDER[zone])
    return (
        {
            "detected": detected,
            "severity": severity,
            "affected_zones": ordered_zones,
            "pigment_assessed": True,
            "pigment_side_reliable": bool(ordered_zones) or not detected,
            "pigment_coverage": coverage,
        },
        False,
        notes,
    )


def fuse_views(views: list[dict[str, object]]) -> dict[str, object]:
    by_pose: dict[str, dict[str, object]] = {}
    for view in views:
        pose = str(view.get("pose") or "").strip().lower()
        scan = view.get("scan") or {}
        if pose in POSE_ORDER and isinstance(scan, dict):
            by_pose[pose] = scan

    available = [pose for pose in POSE_ORDER if pose in by_pose]
    if not available:
        raise ScanError(
            "no_scan",
            "There are no scan views to combine.",
            retake=True,
        )

    front = by_pose.get("front")
    sources = [by_pose[pose] for pose in available]

    textures = [
        texture
        for scan in sources
        if (texture := _float(scan.get("texture_score"))) is not None
    ]
    if front and _float(front.get("texture_score")) is not None:
        texture_value = _float(front.get("texture_score"))
    else:
        texture_value = _median(textures)
    texture_score = (
        int(round(texture_value)) if texture_value is not None else None
    )

    pore_values = [
        PORE_RANK.get(
            str(scan.get("pore_visibility") or "").strip().lower(),
            -1,
        )
        for scan in sources
    ]
    pore_values = [value for value in pore_values if value >= 0]
    if front:
        front_pore = str(front.get("pore_visibility") or "").strip().lower()
        pore_word = front_pore or (
            RANK_PORE[max(pore_values)] if pore_values else "low"
        )
    else:
        pore_word = RANK_PORE[max(pore_values)] if pore_values else "low"

    def _oil(scan: dict[str, object] | None) -> tuple[float | None, float | None]:
        if not scan:
            return None, None
        oil = scan.get("oiliness_zones") or {}
        if not isinstance(oil, dict):
            return None, None
        return (
            _float(oil.get("t_zone_shine_index")),
            _float(oil.get("u_zone_shine_index")),
        )

    if front:
        front_t, front_u = _oil(front)
    else:
        front_t, front_u = None, None
    if front_t is None or front_u is None:
        t_values = [t for scan in sources if (t := _oil(scan)[0]) is not None]
        u_values = [u for scan in sources if (u := _oil(scan)[1]) is not None]
        t_zone = _median(t_values, 0.0)
        u_zone = _median(u_values, 0.0)
    else:
        t_zone, u_zone = front_t, front_u

    spans = [
        span
        for scan in sources
        if (span := _float(scan.get("face_span"))) is not None
    ]
    face_span = (
        _float(front.get("face_span")) if front else None
    )
    if face_span is None:
        face_span = _median(spans, 0.0)

    pigment, side_light, pigment_notes = _fused_pigment(by_pose)

    tone = None
    if front and isinstance(front.get("tone"), dict):
        tone = front["tone"]
    else:
        tone = next(
            (
                scan["tone"]
                for scan in sources
                if isinstance(scan.get("tone"), dict)
            ),
            None,
        )

    basis: list[str] = []
    if front:
        basis.append("T-zone, pores and texture from the front view")
    else:
        basis.append("T-zone, pores and texture from the side views")

    def _pigment_assessed(scan: dict[str, object] | None) -> bool:
        if not scan:
            return False
        flags = scan.get("hyperpigmentation_flags") or {}
        lighting = scan.get("lighting") or {}
        if not isinstance(flags, dict):
            return False
        if flags.get("pigment_assessed", True) is False:
            return False
        if isinstance(lighting, dict) and lighting.get("side_light"):
            return False
        return True

    if _pigment_assessed(by_pose.get("left")):
        basis.append("Right cheek assessed in the left-turn view")
    if _pigment_assessed(by_pose.get("right")):
        basis.append("Left cheek assessed in the right-turn view")
    basis.extend(pigment_notes)

    return {
        "scan": {
            "texture_score": texture_score,
            "pore_visibility": pore_word,
            "oiliness_zones": {
                "t_zone_shine_index": round(t_zone or 0.0, 4),
                "u_zone_shine_index": round(u_zone or 0.0, 4),
            },
            "hyperpigmentation_flags": pigment,
            "lighting": {"side_light": side_light},
            "face_span": round(face_span or 0.0, 4),
            "tone": tone,
        },
        "basis": list(dict.fromkeys(basis)),
        "used_views": available,
    }
