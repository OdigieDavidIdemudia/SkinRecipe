"""Approximate skin-tone band from the face crop.

This is deliberately broad and relative. It is not a Fitzpatrick diagnosis and
it is only used for warm feedback and general routine notes. The UI lets the
user correct it, and the label always says "in this light".
"""

from __future__ import annotations

import cv2
import numpy as np


def band_for_ita(ita_degrees: float) -> str:
    if ita_degrees >= 41:
        return "light"
    if ita_degrees >= 10:
        return "medium"
    return "deep"


def _confidence(lighting) -> str:
    brightness = float(getattr(lighting, "brightness_score", 0.0))
    glare = float(getattr(lighting, "glare_ratio", 0.0))
    side_light = bool(getattr(lighting, "side_light", False))
    if side_light:
        return "low"
    if brightness >= 0.55 and glare <= 0.06:
        return "high"
    if brightness >= 0.32:
        return "medium"
    return "low"


def estimate_skin_tone(bgr: np.ndarray, masks: dict[str, np.ndarray], lighting):
    face = masks.get("face")
    if face is None or cv2.countNonZero(face) < 200:
        return None

    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    lightness = lab[..., 0][face > 0].astype(np.float32)
    yellow = lab[..., 2][face > 0].astype(np.float32) - 128.0
    if lightness.size < 200:
        return None

    l_star = float(np.median(lightness)) * 100.0 / 255.0
    b_star = float(np.median(yellow))
    ita = float(np.degrees(np.arctan((l_star - 50.0) / max(b_star, 1.0))))
    band = band_for_ita(ita)

    return {
        "band": band,
        "label": band.capitalize(),
        "ita_degrees": round(ita, 1),
        "confidence": _confidence(lighting),
    }
