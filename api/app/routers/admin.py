from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..auth import AuthUser, current_user
from ..config import get_settings
from ..services import admin as admin_service
from ..services import referrals as referral_service
from ..services.entitlements import promo_status, set_promo_limit

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])
settings = get_settings()


def require_admin(user: AuthUser = Depends(current_user)) -> AuthUser:
    email = (user.email or "").strip().lower()
    if (
        not user.email_verified
        or not email
        or email not in settings.admin_email_list
    ):
        raise HTTPException(status_code=403, detail="Admin access required.")
    return user


class PromoUpdate(BaseModel):
    total: int = Field(ge=0, le=1000)


@router.get("/me")
def me(user: AuthUser = Depends(require_admin)) -> dict[str, object]:
    return {"admin": True, "email": user.email}


@router.get("/summary")
def summary(user: AuthUser = Depends(require_admin)) -> dict[str, object]:
    return admin_service.summary()


@router.get("/users")
def users(
    search: str = "",
    limit: int = 50,
    offset: int = 0,
    user: AuthUser = Depends(require_admin),
) -> dict[str, object]:
    return admin_service.users(search, min(limit, 200), max(offset, 0))


@router.get("/users/{firebase_uid}")
def user_detail(
    firebase_uid: str,
    user: AuthUser = Depends(require_admin),
) -> dict[str, object]:
    detail = admin_service.user_detail(firebase_uid)
    if not detail:
        raise HTTPException(status_code=404, detail="User not found.")
    admin_service.log_admin_action(
        admin_uid=user.uid,
        admin_email=user.email,
        action="view_user",
        target_uid=firebase_uid,
    )
    return detail


@router.post("/users/{firebase_uid}/disable")
def disable_user(
    firebase_uid: str,
    user: AuthUser = Depends(require_admin),
) -> dict[str, bool]:
    if firebase_uid == user.uid:
        raise HTTPException(
            status_code=400, detail="You cannot disable your own admin account."
        )
    if not admin_service.set_user_disabled(firebase_uid, True):
        raise HTTPException(status_code=404, detail="User not found.")
    admin_service.log_admin_action(
        admin_uid=user.uid,
        admin_email=user.email,
        action="disable_user",
        target_uid=firebase_uid,
    )
    return {"ok": True}


@router.post("/users/{firebase_uid}/enable")
def enable_user(
    firebase_uid: str,
    user: AuthUser = Depends(require_admin),
) -> dict[str, bool]:
    if not admin_service.set_user_disabled(firebase_uid, False):
        raise HTTPException(status_code=404, detail="User not found.")
    admin_service.log_admin_action(
        admin_uid=user.uid,
        admin_email=user.email,
        action="enable_user",
        target_uid=firebase_uid,
    )
    return {"ok": True}


@router.delete("/users/{firebase_uid}")
def delete_user(
    firebase_uid: str,
    user: AuthUser = Depends(require_admin),
) -> dict[str, bool]:
    if firebase_uid == user.uid:
        raise HTTPException(
            status_code=400, detail="You cannot delete your own admin account."
        )
    if not admin_service.delete_user(firebase_uid):
        raise HTTPException(status_code=404, detail="User not found.")
    try:
        from firebase_admin import auth

        from ..auth import _firebase_app

        _firebase_app()
        auth.delete_user(firebase_uid)
    except Exception:  # noqa: BLE001 - DB deletion already succeeded
        pass
    admin_service.log_admin_action(
        admin_uid=user.uid,
        admin_email=user.email,
        action="delete_user",
        target_uid=firebase_uid,
    )
    return {"ok": True}


@router.get("/payments")
def payments(
    limit: int = 100,
    offset: int = 0,
    user: AuthUser = Depends(require_admin),
) -> dict[str, object]:
    return admin_service.payments(min(limit, 500), max(offset, 0))


@router.get("/recipes")
def recipes(
    limit: int = 100,
    offset: int = 0,
    user: AuthUser = Depends(require_admin),
) -> dict[str, object]:
    return admin_service.recipes(min(limit, 500), max(offset, 0))


@router.get("/promo")
def promo(user: AuthUser = Depends(require_admin)) -> dict[str, int]:
    return promo_status()


@router.put("/promo")
def update_promo(
    payload: PromoUpdate,
    user: AuthUser = Depends(require_admin),
) -> dict[str, int]:
    result = set_promo_limit(payload.total)
    admin_service.log_admin_action(
        admin_uid=user.uid,
        admin_email=user.email,
        action="update_promo",
        detail={"total": payload.total},
    )
    return result


@router.get("/audit")
def audit(
    limit: int = 100,
    user: AuthUser = Depends(require_admin),
) -> dict[str, object]:
    return admin_service.audit(min(limit, 500))


@router.get("/referrals")
def referrals(
    limit: int = 100,
    offset: int = 0,
    user: AuthUser = Depends(require_admin),
) -> dict[str, object]:
    return referral_service.list_referrals(min(limit, 500), max(offset, 0))


@router.post("/referrals/{referred_uid}/approve")
def approve_referral(
    referred_uid: str,
    user: AuthUser = Depends(require_admin),
) -> dict[str, bool]:
    if not referral_service.approve_referral(referred_uid):
        raise HTTPException(status_code=404, detail="Referral not found.")
    admin_service.log_admin_action(
        admin_uid=user.uid,
        admin_email=user.email,
        action="approve_referral",
        target_uid=referred_uid,
    )
    return {"ok": True}


@router.post("/referrals/{referred_uid}/void")
def void_referral(
    referred_uid: str,
    user: AuthUser = Depends(require_admin),
) -> dict[str, bool]:
    if not referral_service.void_referral(referred_uid):
        raise HTTPException(status_code=404, detail="Referral not found.")
    admin_service.log_admin_action(
        admin_uid=user.uid,
        admin_email=user.email,
        action="void_referral",
        target_uid=referred_uid,
    )
    return {"ok": True}
