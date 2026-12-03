from fastapi import APIRouter, Depends, HTTPException

from ..auth import AuthUser, current_user
from ..schemas.account import ProfileResponse, ProfileSaveRequest
from ..services.entitlements import (
    get_account_profile,
    save_account_profile,
    upsert_user,
)

router = APIRouter(prefix="/api/v1/account", tags=["account"])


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
            detail="You must be 18 or older to use Skin Recipe.",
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
