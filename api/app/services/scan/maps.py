import cv2
import numpy as np


def _clip01(value: float) -> float:
    return float(np.clip(value, 0.0, 1.0))


def _values(channel: np.ndarray, mask: np.ndarray) -> np.ndarray:
    return channel[mask > 0]


def shine_threshold(hsv: np.ndarray, face_mask: np.ndarray) -> float:
    """A highlight cut that adapts to the face's own value range.

    A fixed 0.55 floor misses the specular highlights on deep skin in ordinary
    indoor light, where a visible nose highlight can sit around 0.5. Anchoring
    the cut to the face's 99th percentile keeps the metric usable across skin
    tones and exposures without counting diffuse skin as shine.
    """
    if cv2.countNonZero(face_mask) < 50:
        return 0.55
    value = hsv[..., 2].astype(np.float32) / 255.0
    values = _values(value, face_mask)
    median_value = float(np.median(values))
    bright_value = float(np.percentile(values, 99))
    return max(0.30, median_value + 0.40 * (bright_value - median_value))


def shine_index(
    hsv: np.ndarray,
    mask: np.ndarray,
    threshold: float,
) -> float:
    if cv2.countNonZero(mask) < 20:
        return 0.0
    value = hsv[..., 2].astype(np.float32) / 255.0
    saturation = hsv[..., 1].astype(np.float32) / 255.0
    values = _values(value, mask)
    highlights = (value > threshold) & (saturation < 0.40) & (mask > 0)
    return _clip01(float(highlights.sum()) / max(1, values.size))


def redness_index(lab: np.ndarray, face_mask: np.ndarray, mask: np.ndarray) -> float:
    if cv2.countNonZero(mask) < 20 or cv2.countNonZero(face_mask) < 20:
        return 0.0
    a_channel = lab[..., 1].astype(np.float32)
    face_values = _values(a_channel, face_mask)
    values = _values(a_channel, mask)
    if values.size == 0 or face_values.size == 0:
        return 0.0
    median = float(np.median(face_values))
    return _clip01((float(np.mean(values)) - median) / 12.0)


def texture_roughness(gray: np.ndarray, mask: np.ndarray) -> float:
    if cv2.countNonZero(mask) < 50:
        return 0.0
    denoised = cv2.GaussianBlur(gray, (0, 0), 1.2)
    laplacian = cv2.Laplacian(denoised, cv2.CV_32F, ksize=3)
    values = _values(laplacian, mask)
    if values.size < 20:
        return 0.0
    variance = float(np.var(values))
    return _clip01(variance / 300.0)


def pore_index(gray: np.ndarray, mask: np.ndarray) -> float:
    if cv2.countNonZero(mask) < 50:
        return 0.0
    denoised = cv2.GaussianBlur(gray, (0, 0), 1.0)
    fine = cv2.GaussianBlur(denoised, (0, 0), 1.0).astype(np.float32)
    coarse = cv2.GaussianBlur(denoised, (0, 0), 2.5).astype(np.float32)
    dog = fine - coarse
    values = _values(dog, mask)
    if values.size < 50:
        return 0.0
    threshold = max(4.0, float(np.percentile(values, 98)))
    binary = ((dog > threshold) & (mask > 0)).astype(np.uint8) * 255
    binary = cv2.morphologyEx(
        binary,
        cv2.MORPH_OPEN,
        np.ones((2, 2), np.uint8),
    )
    count, _, stats, _ = cv2.connectedComponentsWithStats(binary, 8)
    blobs = 0
    for index in range(1, count):
        area = stats[index, cv2.CC_STAT_AREA]
        if 2 <= area <= 80:
            blobs += 1
    density = blobs / (values.size / 1000.0)
    return _clip01(density / 10.0)


def pigment_density(lab: np.ndarray, mask: np.ndarray) -> float:
    if cv2.countNonZero(mask) < 50:
        return 0.0
    lightness = lab[..., 0]
    b_channel = lab[..., 2].astype(np.float32)
    values = _values(lightness, mask)
    b_values = _values(b_channel, mask)
    if values.size < 50:
        return 0.0
    blackhat = cv2.morphologyEx(
        lightness,
        cv2.MORPH_BLACKHAT,
        np.ones((15, 15), np.uint8),
    )
    blackhat_values = _values(blackhat, mask)
    threshold = max(6.0, float(np.percentile(blackhat_values, 95)))
    b_median = float(np.median(b_values))
    spots = (
        (blackhat > threshold)
        & (b_channel > b_median)
        & (mask > 0)
    )
    return _clip01(float(spots.sum()) / values.size / 0.18)


def blemish_density(
    lab: np.ndarray,
    face_mask: np.ndarray,
    mask: np.ndarray,
) -> float:
    if cv2.countNonZero(mask) < 50 or cv2.countNonZero(face_mask) < 50:
        return 0.0
    a_channel = lab[..., 1].astype(np.float32)
    lightness = lab[..., 0].astype(np.float32)
    face_a = _values(a_channel, face_mask)
    face_l = _values(lightness, face_mask)
    if face_a.size == 0 or face_l.size == 0:
        return 0.0
    median_a = float(np.median(face_a))
    median_l = float(np.median(face_l))
    mad_a = float(np.median(np.abs(face_a - median_a)))
    mad_l = float(np.median(np.abs(face_l - median_l)))
    red = a_channel > median_a + 1.5 * max(mad_a, 2.0)
    dark = lightness < median_l - 0.5 * max(mad_l, 2.0)
    spots = red & dark & (mask > 0)
    return _clip01(float(spots.sum()) / max(1, _values(a_channel, mask).size) / 0.08)


def hydration_proxy(
    texture_roughness_value: float,
    shine_value: float,
    blemish_value: float,
) -> float:
    return _clip01(
        1.0
        - 0.65 * texture_roughness_value
        - 0.20 * shine_value
        - 0.15 * blemish_value
    )
