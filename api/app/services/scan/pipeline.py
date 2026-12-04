from ...config import Settings, get_settings
from ...schemas.scan import (
    HyperpigmentationFlags,
    OilinessZones,
    ScanPreview,
)
from .constants import REGION_NAMES
from .errors import ScanError
from .image_io import crop_face, decode_image, resize_max
from .landmarks import (
    FaceLandmarker,
    FacePose,
    geometry_from_points,
    get_landmarker,
)
from .lighting import check_lighting, retake_message
from .scoring import build_summary, compute_metrics
from .tone import estimate_skin_tone
from .zones import build_region_masks


def detect_pose_image(
    contents: bytes,
    content_type: str | None,
    *,
    settings: Settings | None = None,
    landmarker: FaceLandmarker | None = None,
) -> FacePose | None:
    """A fast face-pose check for the live three-angle guide.

    The frame is downscaled and never stored; only the rotation is returned.
    """
    settings = settings or get_settings()
    image = decode_image(contents, content_type, settings.max_upload_mb)
    image = resize_max(image, 640)
    landmarker = landmarker or get_landmarker(settings.model_path)
    return landmarker.detect_pose(image)


def analyze_image(
    contents: bytes,
    content_type: str | None,
    *,
    settings: Settings | None = None,
    landmarker: FaceLandmarker | None = None,
) -> ScanPreview:
    settings = settings or get_settings()
    image = decode_image(contents, content_type, settings.max_upload_mb)
    image = resize_max(image, settings.max_image_dim)

    landmarker = landmarker or get_landmarker(settings.model_path)

    points = landmarker.detect(image)
    if points is None:
        raise ScanError(
            "no_face",
            "We could not find a face. Face the camera in even light and try again.",
            retake=True,
        )

    geometry = geometry_from_points(points, image.shape)
    _, _, box_width, box_height = geometry.bbox
    face_ratio = (box_width * box_height) / float(
        image.shape[0] * image.shape[1]
    )
    # A turned face loses area but not crop resolution. Gate on the longest
    # side of the face box, not the area, so a 30-degree view is not rejected as
    # "too small" when the face still fills the frame.
    face_span = max(box_width, box_height) / float(
        max(image.shape[0], image.shape[1])
    )
    if face_span < settings.min_face_span:
        raise ScanError(
            "face_too_small",
            "Move closer so your face fills most of the frame.",
            retake=True,
            details={
                "face_ratio": round(face_ratio, 4),
                "face_span": round(face_span, 4),
            },
        )

    crop = crop_face(image, geometry.bbox, size=settings.crop_size)
    points = landmarker.detect(crop)
    if points is None:
        raise ScanError(
            "no_face",
            "We could not find a face in the crop. Face the camera in even light and try again.",
            retake=True,
        )

    geometry = geometry_from_points(points, crop.shape)
    masks = build_region_masks(crop.shape, geometry)

    lighting = check_lighting(crop, masks, settings)
    if not lighting.passed:
        raise ScanError(
            "lighting",
            retake_message(lighting, settings),
            retake=True,
            details={"lighting": lighting.model_dump()},
        )

    metrics = compute_metrics(crop, masks)
    tone = estimate_skin_tone(crop, masks, lighting)

    affected_zones = list(metrics["pigment_affected_zones"])  # type: ignore[arg-type]
    pigment_side_reliable = True
    pigment_assessed = True
    if lighting.side_light:
        # Uneven light drives the pigment map: a horizontal flip of the same
        # photo swaps the flagged side. Keep the raw severity for the lab, but
        # do not present a pigment reading as assessed.
        affected_zones = []
        pigment_side_reliable = False
        pigment_assessed = False

    summary = build_summary(metrics, side_light=lighting.side_light)

    return ScanPreview(
        texture_score=int(metrics["texture_score"]),
        pore_visibility=metrics["pore_visibility"],  # type: ignore[arg-type]
        oiliness_zones=OilinessZones(
            t_zone_shine_index=float(metrics["t_zone_shine_index"]),
            u_zone_shine_index=float(metrics["u_zone_shine_index"]),
        ),
        hyperpigmentation_flags=HyperpigmentationFlags(
            detected=bool(metrics["pigment_detected"]),
            severity=metrics["pigment_severity"],  # type: ignore[arg-type]
            affected_zones=affected_zones,
            pigment_side_reliable=pigment_side_reliable,
            pigment_assessed=pigment_assessed,
        ),
        tone=tone,
        plain_language_summary=summary,
        lighting=lighting,
        face_ratio=face_ratio,
        face_span=face_span,
        region_metrics=metrics["region_metrics"],  # type: ignore[arg-type]
        roi_zones=list(REGION_NAMES),
        image_retained=False,
    )
