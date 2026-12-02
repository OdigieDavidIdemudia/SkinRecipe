import cv2
import numpy as np

from ...config import Settings
from ...schemas.scan import LightingQuality

# The spec's "brightness score" is implemented as the share of skin pixels
# above a near-black floor rather than the mean lightness. A mean threshold
# penalises deep skin tones in ordinary daylight; this fraction only fails
# images that are genuinely underexposed.
USABLE_LIGHTNESS_FLOOR = 0.06
MIN_FACE_CONTRAST = 0.02


def check_lighting(
    bgr: np.ndarray,
    masks: dict[str, np.ndarray],
    settings: Settings,
) -> LightingQuality:
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    lightness = lab[..., 0].astype(np.float32) / 255.0
    face_mask = masks["face"]
    face_pixels = lightness[face_mask > 0]
    if face_pixels.size == 0:
        return LightingQuality(
            brightness_score=0.0,
            glare_ratio=1.0,
            sharpness=0.0,
            face_brightness=0.0,
            face_contrast=0.0,
            passed=False,
            cheek_light_difference=0.0,
            side_light=False,
        )

    usable_fraction = float(np.mean(face_pixels > USABLE_LIGHTNESS_FLOOR))
    face_brightness = float(np.median(face_pixels))
    face_contrast = float(
        np.percentile(face_pixels, 95) - np.percentile(face_pixels, 5)
    )

    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    value = hsv[..., 2].astype(np.float32) / 255.0
    saturation = hsv[..., 1].astype(np.float32) / 255.0
    face_value = value[face_mask > 0]
    face_saturation = saturation[face_mask > 0]
    glare_ratio = float(
        np.mean((face_value > 0.98) & (face_saturation < 0.05))
    )

    left_cheek = lightness[masks["left_cheek"] > 0]
    right_cheek = lightness[masks["right_cheek"] > 0]
    cheek_light_difference = (
        float(abs(np.median(left_cheek) - np.median(right_cheek)))
        if left_cheek.size and right_cheek.size
        else 0.0
    )
    side_light = cheek_light_difference > settings.side_light_warning

    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    passed = (
        usable_fraction >= settings.min_brightness
        and glare_ratio <= settings.max_glare_ratio
        and sharpness >= settings.min_sharpness
        and face_contrast >= MIN_FACE_CONTRAST
        and cheek_light_difference <= settings.max_cheek_light_diff
    )

    return LightingQuality(
        brightness_score=round(usable_fraction, 4),
        glare_ratio=round(glare_ratio, 4),
        sharpness=round(sharpness, 2),
        face_brightness=round(face_brightness, 4),
        face_contrast=round(face_contrast, 4),
        passed=passed,
        cheek_light_difference=round(cheek_light_difference, 4),
        side_light=side_light,
    )


def retake_message(quality: LightingQuality, settings: Settings) -> str:
    if quality.brightness_score < settings.min_brightness:
        return "The photo is too dark. Move to even daylight and try again."
    if quality.glare_ratio > settings.max_glare_ratio:
        return "There is too much glare. Turn away from direct light and try again."
    if quality.sharpness < settings.min_sharpness:
        return "The photo is blurry. Hold the phone steady and try again."
    if quality.face_contrast < MIN_FACE_CONTRAST:
        return "The face is too flat to read. Move to softer, even light and try again."
    if quality.cheek_light_difference > settings.max_cheek_light_diff:
        return "One side of the face is much darker. Face a window or use even light and try again."
    return "We could not read this photo clearly. Retake it in even daylight."
