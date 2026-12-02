import cv2
import numpy as np

from .constants import REGION_NAMES
from .errors import ScanError
from .landmarks import FaceGeometry


def _blank(shape: tuple[int, ...]) -> np.ndarray:
    return np.zeros(shape[:2], dtype=np.uint8)


def _rectangle(
    shape: tuple[int, ...],
    x0: float,
    y0: float,
    x1: float,
    y1: float,
) -> np.ndarray:
    mask = _blank(shape)
    left = max(0, int(round(x0)))
    top = max(0, int(round(y0)))
    right = min(shape[1], int(round(x1)))
    bottom = min(shape[0], int(round(y1)))
    if right > left and bottom > top:
        mask[top:bottom, left:right] = 255
    return mask


def _ellipse(
    shape: tuple[int, ...],
    center_x: float,
    center_y: float,
    axis_x: float,
    axis_y: float,
) -> np.ndarray:
    mask = _blank(shape)
    cv2.ellipse(
        mask,
        (int(round(center_x)), int(round(center_y))),
        (max(1, int(round(axis_x))), max(1, int(round(axis_y)))),
        0,
        0,
        360,
        255,
        -1,
    )
    return mask


def build_region_masks(
    shape: tuple[int, ...],
    geometry: FaceGeometry,
) -> dict[str, np.ndarray]:
    height, width = shape[:2]
    x, y, box_width, box_height = geometry.bbox
    center_x = x + box_width / 2.0
    eye_y = geometry.eye_line_y
    mouth_y = geometry.mouth_line_y
    chin_y = geometry.chin_y
    top_y = geometry.forehead_top_y

    if top_y >= eye_y - 0.05 * box_height:
        raise ScanError(
            "face_not_clear",
            "We could not read the forehead. Face the camera in even light and try again.",
            retake=True,
        )

    face = _blank(shape)
    cv2.fillPoly(face, [geometry.face_oval.astype(np.int32)], 255)

    exclusions = _blank(shape)
    eye_radius = max(3, int(round(0.065 * box_width)))
    cv2.circle(
        exclusions,
        (int(round(geometry.left_eye[0])), int(round(geometry.left_eye[1]))),
        eye_radius,
        255,
        -1,
    )
    cv2.circle(
        exclusions,
        (int(round(geometry.right_eye[0])), int(round(geometry.right_eye[1]))),
        eye_radius,
        255,
        -1,
    )
    cv2.ellipse(
        exclusions,
        (int(round(center_x)), int(round(mouth_y))),
        (max(3, int(round(0.16 * box_width))), max(2, int(round(0.055 * box_height)))),
        0,
        0,
        360,
        255,
        -1,
    )

    face = cv2.bitwise_and(face, cv2.bitwise_not(exclusions))
    face = cv2.erode(face, np.ones((3, 3), np.uint8), iterations=1)
    if cv2.countNonZero(face) < 500:
        raise ScanError(
            "face_not_clear",
            "We could not read enough skin. Face the camera in even light and try again.",
            retake=True,
        )

    forehead = _rectangle(
        shape,
        center_x - 0.27 * box_width,
        top_y + 0.02 * box_height,
        center_x + 0.27 * box_width,
        eye_y - 0.055 * box_height,
    )
    nose = _rectangle(
        shape,
        center_x - 0.095 * box_width,
        eye_y + 0.01 * box_height,
        center_x + 0.095 * box_width,
        mouth_y + 0.01 * box_height,
    )
    cheek_axis_y = max(3.0, 0.30 * (mouth_y - eye_y))
    left_cheek = _ellipse(
        shape,
        center_x - 0.27 * box_width,
        (eye_y + mouth_y) / 2.0,
        0.19 * box_width,
        cheek_axis_y,
    )
    right_cheek = _ellipse(
        shape,
        center_x + 0.27 * box_width,
        (eye_y + mouth_y) / 2.0,
        0.19 * box_width,
        cheek_axis_y,
    )
    chin = _ellipse(
        shape,
        center_x,
        (mouth_y + chin_y) / 2.0,
        0.18 * box_width,
        max(3.0, 0.30 * (chin_y - mouth_y)),
    )

    regions = {
        "forehead": forehead,
        "left_cheek": left_cheek,
        "right_cheek": right_cheek,
        "nose": nose,
        "chin": chin,
    }

    # Keep the regions disjoint: the nose strip wins over the inner cheeks.
    for key in ("left_cheek", "right_cheek"):
        regions[key] = cv2.bitwise_and(regions[key], cv2.bitwise_not(nose))

    for key in REGION_NAMES:
        region = cv2.bitwise_and(regions[key], face)
        regions[key] = cv2.erode(region, np.ones((3, 3), np.uint8), iterations=1)

    non_empty = sum(
        1 for key in REGION_NAMES if cv2.countNonZero(regions[key]) >= 50
    )
    if non_empty < 3:
        raise ScanError(
            "face_not_clear",
            "We could not read enough of the face. Face the camera squarely and try again.",
            retake=True,
        )

    t_zone = cv2.bitwise_or(regions["forehead"], regions["nose"])
    u_zone = cv2.bitwise_or(
        cv2.bitwise_or(regions["left_cheek"], regions["right_cheek"]),
        regions["chin"],
    )
    regions["t_zone"] = cv2.bitwise_and(t_zone, face)
    regions["u_zone"] = cv2.bitwise_and(u_zone, face)
    regions["face"] = face

    return regions
