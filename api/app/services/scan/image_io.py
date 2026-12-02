import cv2
import numpy as np

from .errors import ScanError

ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}


def decode_image(
    contents: bytes,
    content_type: str | None,
    max_upload_mb: int,
) -> np.ndarray:
    if content_type and content_type.lower() not in ALLOWED_CONTENT_TYPES:
        raise ScanError(
            "unsupported_type",
            "Use a JPEG, PNG or WEBP photo.",
            retake=True,
        )
    if not contents:
        raise ScanError(
            "empty_image",
            "The photo is empty. Take another photo.",
            retake=True,
        )
    if len(contents) > max_upload_mb * 1024 * 1024:
        raise ScanError(
            "too_large",
            f"The photo must be under {max_upload_mb} MB.",
            retake=True,
        )

    buffer = np.frombuffer(contents, dtype=np.uint8)
    image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise ScanError(
            "unreadable_image",
            "We could not read that photo. Try another one.",
            retake=True,
        )
    return image


def resize_max(image: np.ndarray, max_dim: int) -> np.ndarray:
    height, width = image.shape[:2]
    scale = min(1.0, max_dim / float(max(height, width)))
    if scale >= 1.0:
        return image
    return cv2.resize(
        image,
        (int(round(width * scale)), int(round(height * scale))),
        interpolation=cv2.INTER_AREA,
    )


def crop_face(
    image: np.ndarray,
    bbox: tuple[float, float, float, float],
    *,
    pad: float = 0.12,
    size: int = 512,
) -> np.ndarray:
    x, y, width, height = bbox
    side = max(width, height) * (1.0 + 2.0 * pad)
    if side < 2:
        raise ScanError(
            "face_too_small",
            "Move closer so your face fills most of the frame.",
            retake=True,
        )

    center_x = x + width / 2.0
    center_y = y + height / 2.0
    x0 = int(round(center_x - side / 2.0))
    y0 = int(round(center_y - side / 2.0))
    x1 = x0 + int(round(side))
    y1 = y0 + int(round(side))

    top = max(0, -y0)
    left = max(0, -x0)
    bottom = max(0, y1 - image.shape[0])
    right = max(0, x1 - image.shape[1])
    padded = cv2.copyMakeBorder(
        image,
        top,
        bottom,
        left,
        right,
        cv2.BORDER_REPLICATE,
    )

    crop = padded[y0 + top : y1 + top, x0 + left : x1 + left]
    interpolation = cv2.INTER_AREA if side > size else cv2.INTER_CUBIC
    return cv2.resize(crop, (size, size), interpolation=interpolation)
