from dataclasses import dataclass
import math
from pathlib import Path
import threading

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision

from .errors import ScanError

# Canonical MediaPipe face-oval contour, clockwise from the top centre.
FACE_OVAL_INDICES = np.array(
    [
        10,
        338,
        297,
        332,
        284,
        251,
        389,
        356,
        454,
        323,
        361,
        288,
        397,
        365,
        379,
        378,
        400,
        377,
        152,
        148,
        176,
        149,
        150,
        136,
        172,
        58,
        132,
        93,
        234,
        127,
        162,
        21,
        54,
        103,
        67,
        109,
    ],
    dtype=np.int32,
)

# Landmark indices used for the geometry lines.
LEFT_EYE_OUTER = 33
LEFT_EYE_INNER = 133
RIGHT_EYE_INNER = 362
RIGHT_EYE_OUTER = 263
UPPER_LIP_INNER = 13
LOWER_LIP_INNER = 14
CHIN = 152
FOREHEAD_TOP = 10


@dataclass(frozen=True)
class FaceGeometry:
    bbox: tuple[float, float, float, float]
    eye_line_y: float
    mouth_line_y: float
    chin_y: float
    forehead_top_y: float
    left_eye: tuple[float, float]
    right_eye: tuple[float, float]
    face_oval: np.ndarray


@dataclass(frozen=True)
class FacePose:
    """Head rotation for a live pose check.

    Negative yaw is the user's left, positive is the user's right, matching the
    mirrored camera frame used by the lab.
    """

    yaw_degrees: float
    pitch_degrees: float
    roll_degrees: float


class FaceLandmarker:
    def __init__(self, model_path: Path) -> None:
        if not model_path.exists():
            raise RuntimeError(
                f"Face landmarker model not found at {model_path}. "
                "Run scripts/download_models.py first."
            )
        options = vision.FaceLandmarkerOptions(
            base_options=mp_python.BaseOptions(model_asset_path=str(model_path)),
            running_mode=vision.RunningMode.IMAGE,
            num_faces=1,
            min_face_detection_confidence=0.5,
            min_face_presence_confidence=0.5,
            output_facial_transformation_matrixes=True,
        )
        self._landmarker = vision.FaceLandmarker.create_from_options(options)
        self._lock = threading.Lock()

    def _detect_raw(
        self, bgr: np.ndarray
    ) -> tuple[np.ndarray | None, np.ndarray | None]:
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        with self._lock:
            result = self._landmarker.detect(mp_image)
        if not result.face_landmarks:
            return None, None

        height, width = bgr.shape[:2]
        points = np.array(
            [
                [landmark.x * width, landmark.y * height]
                for landmark in result.face_landmarks[0]
            ],
            dtype=np.float32,
        )
        matrix = None
        if result.facial_transformation_matrixes:
            matrix = np.asarray(
                result.facial_transformation_matrixes[0],
                dtype=np.float32,
            )
        return points, matrix

    def detect(self, bgr: np.ndarray) -> np.ndarray | None:
        points, _ = self._detect_raw(bgr)
        return points

    def detect_pose(self, bgr: np.ndarray) -> FacePose | None:
        points, matrix = self._detect_raw(bgr)
        if points is None or matrix is None:
            return None
        return pose_from_matrix(matrix)

    def close(self) -> None:
        self._landmarker.close()


_landmarker: FaceLandmarker | None = None
_landmarker_lock = threading.Lock()


def get_landmarker(model_path: Path) -> FaceLandmarker:
    global _landmarker
    with _landmarker_lock:
        if _landmarker is None:
            _landmarker = FaceLandmarker(model_path)
    return _landmarker


def pose_from_matrix(matrix: np.ndarray) -> FacePose:
    """Extract yaw/pitch/roll from MediaPipe's 4x4 face transform."""
    rotation = np.asarray(matrix, dtype=np.float64)[:3, :3]
    yaw = math.degrees(math.atan2(rotation[0, 2], rotation[2, 2]))
    pitch = math.degrees(
        math.atan2(
            -rotation[2, 1],
            math.sqrt(rotation[2, 0] ** 2 + rotation[2, 2] ** 2),
        )
    )
    roll = math.degrees(math.atan2(rotation[1, 0], rotation[0, 0]))
    return FacePose(
        yaw_degrees=yaw,
        pitch_degrees=pitch,
        roll_degrees=roll,
    )


def geometry_from_points(points: np.ndarray, shape: tuple[int, ...]) -> FaceGeometry:
    if points.shape[0] < 468:
        raise ScanError(
            "face_not_clear",
            "We could not read the face clearly. Face the camera in even light.",
            retake=True,
        )

    height, width = shape[:2]
    x0, y0 = points.min(axis=0)
    x1, y1 = points.max(axis=0)
    x0 = float(np.clip(x0, 0, width - 1))
    y0 = float(np.clip(y0, 0, height - 1))
    x1 = float(np.clip(x1, 0, width - 1))
    y1 = float(np.clip(y1, 0, height - 1))
    bbox = (x0, y0, max(1.0, x1 - x0), max(1.0, y1 - y0))

    eye_line = float(
        np.mean(
            points[
                [LEFT_EYE_OUTER, LEFT_EYE_INNER, RIGHT_EYE_INNER, RIGHT_EYE_OUTER],
                1,
            ]
        )
    )
    mouth_line = float(np.mean(points[[UPPER_LIP_INNER, LOWER_LIP_INNER], 1]))
    chin = float(points[CHIN, 1])
    forehead_top = float(points[FOREHEAD_TOP, 1])

    if chin <= eye_line + 0.05 * bbox[3] or mouth_line <= eye_line:
        raise ScanError(
            "face_not_clear",
            "We could not read the face clearly. Face the camera in even light.",
            retake=True,
        )

    left_eye = tuple(
        np.mean(points[[LEFT_EYE_OUTER, LEFT_EYE_INNER]], axis=0).tolist()
    )
    right_eye = tuple(
        np.mean(points[[RIGHT_EYE_INNER, RIGHT_EYE_OUTER]], axis=0).tolist()
    )
    oval = points[FACE_OVAL_INDICES].astype(np.float32)

    return FaceGeometry(
        bbox=bbox,
        eye_line_y=eye_line,
        mouth_line_y=mouth_line,
        chin_y=chin,
        forehead_top_y=forehead_top,
        left_eye=left_eye,
        right_eye=right_eye,
        face_oval=oval,
    )
