from fastapi import APIRouter, Depends, HTTPException, Request

from ..auth import AuthUser, current_user
from ..config import get_settings
from ..security import user_rate_limit
from ..services import referrals
from ..schemas.account import (
    ProfileResponse,
    ProfileSaveRequest,
    ScanEventRequest,
    SkinToneRequest,
)
from ..services.entitlements import (
    delete_user_recipe,
    get_account_profile,
    get_user_recipes,
    save_account_profile,
    save_scan_event,
    save_skin_tone,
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
    request: Request,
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
        exclude={
            "terms_version",
            "privacy_version",
            "accepted",
            "referral_code",
        }
    )
    existing = get_account_profile(user.uid)
    first_profile = not (existing and existing.get("onboarding_completed_at"))
    forwarded = request.headers.get("x-forwarded-for", "")
    client_ip = (
        forwarded.split(",")[0].strip()
        if forwarded
        else (request.client.host if request.client else "")
    )
    ip_hash = referrals.hash_context(client_ip)
    ua_hash = referrals.hash_context(request.headers.get("user-agent"))

    saved = save_account_profile(
        firebase_uid=user.uid,
        email=email,
        name=payload.name or user.name,
        profile=profile,
        terms_version=payload.terms_version,
        privacy_version=payload.privacy_version,
    )
    referrals.record_signup_context(user.uid, ip_hash, ua_hash)
    if first_profile and payload.referral_code:
        referrals.apply_referral_code(
            firebase_uid=user.uid,
            email=email,
            code=payload.referral_code,
            ip_hash=ip_hash,
            ua_hash=ua_hash,
        )
    return saved


@router.put("/tone")
def update_tone(
    payload: SkinToneRequest,
    user: AuthUser = Depends(current_user),
) -> dict[str, object]:
    value = (payload.skin_tone or "").strip().lower() or None
    if value not in {None, "light", "medium", "deep"}:
        raise HTTPException(status_code=400, detail="Choose light, medium or deep.")
    upsert_user(user.uid, user.email, user.name)
    save_skin_tone(user.uid, value)
    return {"ok": True, "skin_tone": value}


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
    referrals.qualify_referral(user.uid, str(payload.scan_id))
    return {"ok": True}
