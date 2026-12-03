from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from ..auth import AuthUser, current_user
from ..config import get_settings
from ..security import user_rate_limit
from ..schemas.recipe import ScanFusionRequest, ScanFusionResponse
from ..schemas.scan import PoseReading, ScanPreview
from ..services.scan.errors import ScanError
from ..services.scan.fusion import fuse_views
from ..services.scan.pipeline import analyze_image, detect_pose_image

router = APIRouter(prefix="/api/v1/scan", tags=["scan"])

_USER_INPUT_ERRORS = {
    "unsupported_type",
    "too_large",
    "empty_image",
    "unreadable_image",
}


@router.get("/settings")
def scan_settings() -> dict[str, object]:
    settings = get_settings()
    return {
        "model": "MediaPipe FaceLandmarker",
        "crop_size": settings.crop_size,
        "max_image_dim": settings.max_image_dim,
        "min_brightness": settings.min_brightness,
        "max_glare_ratio": settings.max_glare_ratio,
        "min_face_ratio": settings.min_face_ratio,
        "min_face_span": settings.min_face_span,
        "min_sharpness": settings.min_sharpness,
        "max_cheek_light_diff": settings.max_cheek_light_diff,
        "side_light_warning": settings.side_light_warning,
    }


@router.post(
    "/fuse",
    response_model=ScanFusionResponse,
    dependencies=[Depends(user_rate_limit("scan_fuse", 60))],
)
def fuse_scan(
    payload: ScanFusionRequest,
    user: AuthUser = Depends(current_user),
) -> ScanFusionResponse:
    try:
        result = fuse_views(
            [view.model_dump() for view in payload.views]
        )
    except ScanError as exc:
        status_code = 400 if exc.code in _USER_INPUT_ERRORS else 422
        raise HTTPException(
            status_code=status_code,
            detail=exc.as_detail(),
        ) from exc
    return ScanFusionResponse(**result)


@router.post(
    "/pose",
    response_model=PoseReading,
    dependencies=[Depends(user_rate_limit("scan_pose", 600))],
)
async def pose_check(
    image: UploadFile = File(...),
    pose: str | None = None,
    user: AuthUser = Depends(current_user),
) -> PoseReading:
    contents = await image.read()
    try:
        pose = await run_in_threadpool(
            detect_pose_image,
            contents,
            image.content_type,
        )
    except ScanError as exc:
        status_code = 400 if exc.code in _USER_INPUT_ERRORS else 422
        raise HTTPException(
            status_code=status_code,
            detail=exc.as_detail(),
        ) from exc

    if pose is None:
        return PoseReading(face_detected=False)
    return PoseReading(
        face_detected=True,
        yaw_degrees=round(pose.yaw_degrees, 1),
        pitch_degrees=round(pose.pitch_degrees, 1),
        roll_degrees=round(pose.roll_degrees, 1),
    )


@router.post(
    "/analyze",
    response_model=ScanPreview,
    dependencies=[Depends(user_rate_limit("scan_analyze", 180))],
)
async def analyze_scan(
    image: UploadFile = File(...),
    guest_session_token: str | None = Form(default=None),
    user: AuthUser = Depends(current_user),
) -> ScanPreview:
    contents = await image.read()
    try:
        return await run_in_threadpool(
            analyze_image,
            contents,
            image.content_type,
        )
    except ScanError as exc:
        status_code = 400 if exc.code in _USER_INPUT_ERRORS else 422
        raise HTTPException(
            status_code=status_code,
            detail=exc.as_detail(),
        ) from exc
