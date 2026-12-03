from fastapi import APIRouter, Depends, HTTPException

from ..auth import AuthUser, current_user
from ..config import get_settings
from ..security import user_rate_limit
from ..schemas.account import (
    ProfileResponse,
    ProfileSaveRequest,
    ScanEventRequest,
)
from ..services.entitlements import (
    delete_user_recipe,
    get_account_profile,
    get_user_recipes,
    save_account_profile,
    save_scan_event,
    upsert_user,
)

router = APIRouter(prefix="/api/v1/account", tags=["account"])
settings = get_settings()


@router.get("/profile", response_model=ProfileResponse)
def get_profile(user: AuthUser = Depends(current_user)) -> dict[str, object]:
    upsert_user(user.uid, user.email, user.name)
    return get_account_profile(user.uid) or {}


@router.put("/profile", response_model=ProfileResponse)
def save_profile(
    payload: ProfileSaveRequest,
    user: AuthUser = Depends(current_user),
) -> dict[str, object]:
    if not payload.accepted:
        raise HTTPException(
            status_code=400,
            detail="Accept the Terms and Privacy Policy before continuing.",
        )
    if payload.age_range == "Under 18":
        raise HTTPException(
            status_code=400,
            detail="You must be 18 or older to use SkinRecipe.",
        )
    if (
        payload.terms_version != settings.terms_version
        or payload.privacy_version != settings.privacy_version
    ):
        raise HTTPException(
            status_code=409,
            detail=(
                "The Terms or Privacy Policy changed. Read and accept the "
                "current version."
            ),
        )
    email = (user.email or "").strip()
    if not email:
        raise HTTPException(
            status_code=400,
            detail="Add an email to your account before saving your profile.",
        )

    profile = payload.model_dump(
        exclude={"terms_version", "privacy_version", "accepted"}
    )
    saved = save_account_profile(
        firebase_uid=user.uid,
        email=email,
        name=payload.name or user.name,
        profile=profile,
        terms_version=payload.terms_version,
        privacy_version=payload.privacy_version,
    )
    return saved


@router.get("/recipes")
def recipes(user: AuthUser = Depends(current_user)) -> dict[str, object]:
    return {"recipes": get_user_recipes(user.uid)}


@router.delete("/recipes/{recipe_id}")
def delete_recipe(
    recipe_id: str,
    user: AuthUser = Depends(current_user),
) -> dict[str, bool]:
    if not delete_user_recipe(user.uid, recipe_id):
        raise HTTPException(status_code=404, detail="Recipe not found.")
    return {"ok": True}


@router.post(
    "/scans",
    dependencies=[Depends(user_rate_limit("scan_events", 120))],
)
def save_scan(
    payload: ScanEventRequest,
    user: AuthUser = Depends(current_user),
) -> dict[str, bool]:
    save_scan_event(
        scan_id=str(payload.scan_id),
        firebase_uid=user.uid,
        email=user.email,
        scan=payload.scan,
    )
    return {"ok": True}
