import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from api.app.config import Settings
from api.app.main import app
from api.app.schemas.scan import (
    HyperpigmentationFlags,
    LightingQuality,
    OilinessZones,
    ScanPreview,
)
from api.app.services.scan.constants import REGION_NAMES
from api.app.services.scan.errors import ScanError
from api.app.services.scan.image_io import decode_image
from api.app.services.scan.landmarks import (
    FACE_OVAL_INDICES,
    FacePose,
    geometry_from_points,
    pose_from_matrix,
)
from api.app.services.scan.pipeline import analyze_image
from api.app.services.scan.zones import build_region_masks


class FakeLandmarker:
    """Returns a deterministic, face-shaped landmark set."""

    def __init__(self, return_none: bool = False) -> None:
        self.return_none = return_none

    def detect(self, bgr: np.ndarray) -> np.ndarray | None:
        if self.return_none:
            return None

        height, width = bgr.shape[:2]
        points = np.zeros((478, 2), dtype=np.float32)
        center_x, center_y = width / 2.0, height / 2.0

        xs = np.linspace(
            center_x - 0.35 * width,
            center_x + 0.35 * width,
            22,
        )
        ys = np.linspace(
            center_y - 0.40 * height,
            center_y + 0.40 * height,
            22,
        )
        grid = np.array([(x, y) for y in ys for x in xs], dtype=np.float32)
        points[: len(grid)] = grid[:478]

        angles = np.linspace(
            0,
            2 * np.pi,
            len(FACE_OVAL_INDICES),
            endpoint=False,
        )
        points[FACE_OVAL_INDICES] = np.stack(
            [
                center_x + 0.42 * width * np.cos(angles),
                center_y + 0.46 * height * np.sin(angles),
            ],
            axis=1,
        )

        points[10] = (center_x, center_y - 0.42 * height)
        points[33] = (center_x - 0.16 * width, center_y - 0.10 * height)
        points[133] = (center_x - 0.06 * width, center_y - 0.10 * height)
        points[362] = (center_x + 0.06 * width, center_y - 0.10 * height)
        points[263] = (center_x + 0.16 * width, center_y - 0.10 * height)
        points[13] = (center_x, center_y + 0.18 * height)
        points[14] = (center_x, center_y + 0.22 * height)
        points[152] = (center_x, center_y + 0.44 * height)
        return points


def make_skin_image(height: int = 800, width: int = 800) -> np.ndarray:
    gradient = np.linspace(90, 200, height, dtype=np.float32)[:, None]
    channel = np.repeat(gradient, width, axis=1)
    image = np.stack([channel * 0.85, channel * 0.95, channel], axis=-1)
    rng = np.random.default_rng(7)
    image = np.clip(image + rng.normal(0, 4, image.shape), 0, 255)
    image = image.astype(np.uint8)
    cv2.circle(
        image,
        (width // 2, height // 2),
        width // 20,
        (215, 235, 250),
        -1,
    )
    return image


def make_side_lit_image(height: int = 800, width: int = 800) -> np.ndarray:
    ramp = np.linspace(30, 220, width, dtype=np.float32)[None, :]
    channel = np.repeat(ramp, height, axis=0)
    image = np.stack([channel * 0.85, channel * 0.95, channel], axis=-1)
    return np.clip(image, 0, 255).astype(np.uint8)


def make_settings(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "min_brightness": 0.0,
        "max_glare_ratio": 1.0,
        "min_sharpness": 0.0,
        "min_face_ratio": 0.0,
        "min_face_span": 0.0,
        "max_cheek_light_diff": 1.0,
        "max_image_dim": 1280,
        "crop_size": 512,
    }
    values.update(overrides)
    return Settings(**values)


def encode_jpeg(image: np.ndarray) -> bytes:
    ok, encoded = cv2.imencode(".jpg", image)
    assert ok
    return encoded.tobytes()


def test_analyze_returns_preview() -> None:
    preview = analyze_image(
        encode_jpeg(make_skin_image()),
        "image/jpeg",
        settings=make_settings(),
        landmarker=FakeLandmarker(),
    )

    assert isinstance(preview, ScanPreview)
    assert 0 <= preview.texture_score <= 100
    assert preview.pore_visibility in {"low", "moderate", "high"}
    assert 0 <= preview.oiliness_zones.t_zone_shine_index <= 1
    assert 0 <= preview.oiliness_zones.u_zone_shine_index <= 1
    assert preview.hyperpigmentation_flags.severity in {
        "none",
        "mild",
        "moderate",
        "severe",
    }
    assert "not a diagnosis" in preview.plain_language_summary
    assert preview.image_retained is False
    assert 0 <= preview.face_span <= 1
    assert set(preview.roi_zones) == set(REGION_NAMES)
    assert preview.region_metrics is not None
    assert set(preview.region_metrics.shine) == set(REGION_NAMES)
    assert set(preview.region_metrics.pigment) == set(REGION_NAMES)


def test_dark_image_is_rejected_before_scoring() -> None:
    dark = np.full((800, 800, 3), 2, dtype=np.uint8)
    with pytest.raises(ScanError) as error:
        analyze_image(
            encode_jpeg(dark),
            "image/jpeg",
            settings=make_settings(min_brightness=0.25),
            landmarker=FakeLandmarker(),
        )
    assert error.value.code == "lighting"
    assert error.value.retake is True


def test_side_light_is_rejected() -> None:
    with pytest.raises(ScanError) as error:
        analyze_image(
            encode_jpeg(make_side_lit_image()),
            "image/jpeg",
            settings=make_settings(max_cheek_light_diff=0.05),
            landmarker=FakeLandmarker(),
        )
    assert error.value.code == "lighting"
    assert "darker" in error.value.message


def test_side_light_scores_with_unreliable_pigment_side() -> None:
    preview = analyze_image(
        encode_jpeg(make_side_lit_image()),
        "image/jpeg",
        settings=make_settings(max_cheek_light_diff=1.0),
        landmarker=FakeLandmarker(),
    )
    assert preview.lighting.side_light is True
    assert preview.hyperpigmentation_flags.pigment_assessed is False
    if preview.hyperpigmentation_flags.detected:
        assert preview.hyperpigmentation_flags.pigment_side_reliable is False
        assert preview.hyperpigmentation_flags.affected_zones == []


def test_no_face_is_rejected() -> None:
    with pytest.raises(ScanError) as error:
        analyze_image(
            encode_jpeg(make_skin_image(320, 320)),
            "image/jpeg",
            settings=make_settings(),
            landmarker=FakeLandmarker(return_none=True),
        )
    assert error.value.code == "no_face"


def test_decode_rejects_wrong_type() -> None:
    with pytest.raises(ScanError) as error:
        decode_image(b"hello", "text/plain", 8)
    assert error.value.code == "unsupported_type"


def test_decode_rejects_oversized_file() -> None:
    with pytest.raises(ScanError) as error:
        decode_image(b"x" * (9 * 1024 * 1024), "image/jpeg", 8)
    assert error.value.code == "too_large"


def test_decode_rejects_corrupt_file() -> None:
    with pytest.raises(ScanError) as error:
        decode_image(b"not an image", "image/jpeg", 8)
    assert error.value.code == "unreadable_image"


def test_region_masks_stay_inside_the_face() -> None:
    points = FakeLandmarker().detect(np.zeros((512, 512, 3), dtype=np.uint8))
    assert points is not None
    geometry = geometry_from_points(points, (512, 512, 3))
    masks = build_region_masks((512, 512, 3), geometry)

    assert cv2.countNonZero(masks["face"]) > 0
    assert cv2.countNonZero(masks["t_zone"]) > 0
    assert cv2.countNonZero(masks["u_zone"]) > 0

    for name in REGION_NAMES:
        assert name in masks
        assert masks[name].shape == (512, 512)
        assert np.all(masks[name][masks["face"] == 0] == 0)


def sample_preview() -> ScanPreview:
    return ScanPreview(
        texture_score=64,
        pore_visibility="moderate",
        oiliness_zones=OilinessZones(
            t_zone_shine_index=0.42,
            u_zone_shine_index=0.31,
        ),
        hyperpigmentation_flags=HyperpigmentationFlags(
            detected=True,
            severity="mild",
            affected_zones=["left_cheek"],
            pigment_side_reliable=True,
            pigment_assessed=True,
        ),
        plain_language_summary="Sample summary.",
        lighting=LightingQuality(
            brightness_score=0.95,
            glare_ratio=0.0,
            sharpness=120.0,
            face_brightness=0.45,
            face_contrast=0.18,
            passed=True,
            cheek_light_difference=0.02,
            side_light=False,
        ),
        face_ratio=0.42,
        face_span=0.62,
        roi_zones=list(REGION_NAMES),
    )


def test_scan_endpoint(monkeypatch: pytest.MonkeyPatch) -> None:
    import api.app.routers.scan as scan_router

    monkeypatch.setattr(
        scan_router,
        "analyze_image",
        lambda *args, **kwargs: sample_preview(),
    )
    client = TestClient(app)
    response = client.post(
        "/api/v1/scan/analyze",
        files={
            "image": (
                "face.jpg",
                encode_jpeg(make_skin_image(240, 240)),
                "image/jpeg",
            )
        },
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["texture_score"] == 64
    assert payload["image_retained"] is False


def test_scan_endpoint_maps_retake_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import api.app.routers.scan as scan_router

    def fail(*args: object, **kwargs: object) -> None:
        raise ScanError("no_face", "No face found.", retake=True)

    monkeypatch.setattr(scan_router, "analyze_image", fail)
    client = TestClient(app)
    response = client.post(
        "/api/v1/scan/analyze",
        files={
            "image": (
                "face.jpg",
                encode_jpeg(make_skin_image(240, 240)),
                "image/jpeg",
            )
        },
    )

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "no_face"
    assert response.json()["detail"]["retake"] is True


def test_pose_from_matrix() -> None:
    front = pose_from_matrix(np.eye(4))
    assert abs(front.yaw_degrees) < 0.01

    angle = np.radians(30)
    matrix = np.eye(4)
    matrix[0, 0] = np.cos(angle)
    matrix[0, 2] = np.sin(angle)
    matrix[2, 0] = -np.sin(angle)
    matrix[2, 2] = np.cos(angle)
    turned = pose_from_matrix(matrix)
    assert abs(turned.yaw_degrees - 30) < 0.1


def test_pose_endpoint(monkeypatch: pytest.MonkeyPatch) -> None:
    import api.app.routers.scan as scan_router

    monkeypatch.setattr(
        scan_router,
        "detect_pose_image",
        lambda *args, **kwargs: FacePose(
            yaw_degrees=12.4,
            pitch_degrees=-3.0,
            roll_degrees=2.0,
        ),
    )
    response = TestClient(app).post(
        "/api/v1/scan/pose",
        files={"image": ("face.jpg", b"not-read", "image/jpeg")},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["face_detected"] is True
    assert payload["yaw_degrees"] == 12.4
    assert payload["pitch_degrees"] == -3.0


def test_pose_endpoint_without_face(monkeypatch: pytest.MonkeyPatch) -> None:
    import api.app.routers.scan as scan_router

    monkeypatch.setattr(
        scan_router,
        "detect_pose_image",
        lambda *args, **kwargs: None,
    )
    response = TestClient(app).post(
        "/api/v1/scan/pose",
        files={"image": ("face.jpg", b"not-read", "image/jpeg")},
    )
    assert response.status_code == 200
    assert response.json()["face_detected"] is False


def test_scan_settings() -> None:
    response = TestClient(app).get("/api/v1/scan/settings")
    assert response.status_code == 200
    payload = response.json()
    assert payload["model"] == "MediaPipe FaceLandmarker"
    assert payload["min_brightness"] == 0.25
    assert payload["max_glare_ratio"] == 0.15
    assert payload["min_sharpness"] == 25.0
    assert payload["min_face_span"] == 0.22
    assert payload["max_cheek_light_diff"] == 0.20
    assert payload["side_light_warning"] == 0.06


def test_health() -> None:
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
