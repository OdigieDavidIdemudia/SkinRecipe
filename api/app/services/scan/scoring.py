import cv2
import numpy as np

from .constants import REGION_NAMES, ZONE_LABELS
from .maps import (
    blemish_density,
    hydration_proxy,
    pigment_density,
    pore_index,
    redness_index,
    shine_index,
    shine_threshold,
    texture_roughness,
)


def _weighted_average(
    values: dict[str, float],
    masks: dict[str, np.ndarray],
    names: tuple[str, ...],
) -> float:
    total = 0.0
    weighted = 0.0
    for name in names:
        area = float(cv2.countNonZero(masks[name]))
        total += area
        weighted += values[name] * area
    if total <= 0:
        return 0.0
    return weighted / total


def _pore_visibility(score: float) -> str:
    if score < 0.33:
        return "low"
    if score < 0.66:
        return "moderate"
    return "high"


def _pigment_severity(score: float) -> str:
    if score < 0.08:
        return "none"
    if score < 0.20:
        return "mild"
    if score < 0.40:
        return "moderate"
    return "severe"


def compute_metrics(
    bgr: np.ndarray,
    masks: dict[str, np.ndarray],
) -> dict[str, object]:
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    face = masks["face"]

    highlight_cut = shine_threshold(hsv, face)
    shine = {
        name: shine_index(hsv, masks[name], highlight_cut)
        for name in REGION_NAMES
    }
    texture = {
        name: texture_roughness(gray, masks[name]) for name in REGION_NAMES
    }
    pores = {
        name: pore_index(gray, masks[name]) for name in REGION_NAMES
    }
    pigment = {
        name: pigment_density(lab, masks[name]) for name in REGION_NAMES
    }
    blemishes = {
        name: blemish_density(lab, face, masks[name]) for name in REGION_NAMES
    }
    redness = {
        name: redness_index(lab, face, masks[name]) for name in REGION_NAMES
    }

    texture_face = texture_roughness(gray, face)
    texture_score = int(round(100.0 * (1.0 - texture_face)))

    pore_score = _weighted_average(
        pores,
        masks,
        ("forehead", "left_cheek", "right_cheek", "nose"),
    )
    t_shine = _weighted_average(shine, masks, ("forehead", "nose"))
    u_shine = _weighted_average(
        shine,
        masks,
        ("left_cheek", "right_cheek", "chin"),
    )

    pigment_max = max(pigment.values()) if pigment else 0.0
    pigment_mean = _weighted_average(pigment, masks, REGION_NAMES)
    pigment_score = 0.7 * pigment_max + 0.3 * pigment_mean
    severity = _pigment_severity(pigment_score)
    affected_zones = [
        name for name in REGION_NAMES if pigment[name] >= 0.12
    ]
    if severity != "none" and not affected_zones:
        affected_zones = [
            max(REGION_NAMES, key=lambda name: pigment[name])
        ]

    texture_region = max(REGION_NAMES, key=lambda name: texture[name])
    blemish_score = _weighted_average(blemishes, masks, REGION_NAMES)
    hydration = hydration_proxy(texture_face, max(t_shine, u_shine), blemish_score)

    return {
        "texture_score": max(0, min(100, texture_score)),
        "texture_region": texture_region,
        "pore_visibility": _pore_visibility(pore_score),
        "pore_score": round(pore_score, 4),
        "t_zone_shine_index": round(t_shine, 4),
        "u_zone_shine_index": round(u_shine, 4),
        "pigment_detected": severity != "none",
        "pigment_severity": severity,
        "pigment_affected_zones": affected_zones,
        "pigment_score": round(pigment_score, 4),
        "redness_score": round(
            _weighted_average(redness, masks, REGION_NAMES),
            4,
        ),
        "blemish_score": round(blemish_score, 4),
        "hydration_score": round(hydration, 4),
        "region_metrics": {
            "shine": shine,
            "texture": texture,
            "pores": pores,
            "pigment": pigment,
            "blemish": blemishes,
            "redness": redness,
        },
    }


def build_summary(
    metrics: dict[str, object],
    *,
    side_light: bool = False,
) -> str:
    texture_score = int(metrics["texture_score"])
    pore_visibility = str(metrics["pore_visibility"])
    t_shine = float(metrics["t_zone_shine_index"])
    u_shine = float(metrics["u_zone_shine_index"])
    severity = str(metrics["pigment_severity"])
    affected = [
        ZONE_LABELS[name]
        for name in metrics["pigment_affected_zones"]  # type: ignore[union-attr]
    ]
    texture_region = ZONE_LABELS[str(metrics["texture_region"])]

    sentences: list[str] = []

    if texture_score >= 70:
        sentences.append("The surface reads as relatively smooth.")
    elif texture_score >= 55:
        sentences.append(
            f"The surface reads as slightly uneven, mostly on the {texture_region}."
        )
    else:
        sentences.append(
            f"The surface reads as uneven, mostly on the {texture_region}."
        )

    if pore_visibility == "high":
        sentences.append("Pores are visible around the nose and inner cheeks.")
    elif pore_visibility == "moderate":
        sentences.append("Pores are slightly visible around the nose and inner cheeks.")
    else:
        sentences.append("Pores are not prominent in this photo.")

    if t_shine - u_shine >= 0.10:
        sentences.append("The T-zone is shinier than the cheeks and chin.")
    elif u_shine - t_shine >= 0.10:
        sentences.append("The cheeks and chin are shinier than the T-zone.")
    else:
        sentences.append("Oiliness is fairly even across the T-zone and cheeks.")

    if side_light:
        sentences.append(
            "Pigmentation could not be assessed reliably because the light "
            "is uneven."
        )
    elif severity == "none":
        sentences.append("No clear pigmentation clusters were detected in this photo.")
    else:
        zone_text = ", ".join(affected) if affected else "the face"
        sentences.append(
            f"Some darker patches were detected on the {zone_text}."
        )

    sentences.append(
        "These are cosmetic readings from one photo, not a diagnosis."
    )
    return " ".join(sentences)
