"""Firebase ID-token verification.

Scanning, onboarding and recipes belong to a Firebase account. Local
development and tests bypass Firebase when the environment is local.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

from fastapi import Header, HTTPException
from pydantic import BaseModel

from .config import get_settings


class AuthUser(BaseModel):
    uid: str
    email: str | None = None
    name: str | None = None
    email_verified: bool = False


def _firebase_app() -> None:
    import firebase_admin
    from firebase_admin import credentials

    if firebase_admin._apps:
        return

    raw = os.getenv("SKINRECIPE_FIREBASE_CREDENTIALS_JSON")
    path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
    if raw:
        cred = credentials.Certificate(json.loads(raw))
    elif path and Path(path).exists():
        cred = credentials.Certificate(path)
    else:
        cred = credentials.ApplicationDefault()

    settings = get_settings()
    if not settings.firebase_project_id:
        raise RuntimeError(
            "Set SKINRECIPE_FIREBASE_PROJECT_ID to verify Firebase tokens."
        )
    firebase_admin.initialize_app(
        cred, {"projectId": settings.firebase_project_id}
    )


def current_user(authorization: str | None = Header(default=None)) -> AuthUser:
    settings = get_settings()

    # Local development and tests: a stable debug identity so the flows can be
    # exercised without Firebase credentials. Production sets the environment
    # to production and allows no anonymous unlock.
    if settings.allow_insecure_auth or settings.environment == "local":
        return AuthUser(
            uid=settings.debug_uid,
            email=settings.debug_email
            or f"{settings.debug_uid}@skinrecipe.local",
            name="Local dev",
            email_verified=True,
        )

    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=401,
            detail="Sign in before unlocking a recipe.",
        )

    token = authorization.split(" ", 1)[1].strip()
    try:
        from firebase_admin import auth

        _firebase_app()
        decoded = auth.verify_id_token(token, check_revoked=False)
    except Exception as exc:  # noqa: BLE001 - Firebase raises several types
        raise HTTPException(
            status_code=401,
            detail="Your session expired. Sign in again.",
        ) from exc

    uid = str(decoded["uid"])
    from .services.entitlements import get_account_profile

    try:
        profile = get_account_profile(uid)
    except Exception:  # noqa: BLE001 - never lock users out on a DB blip
        profile = None
    if profile and profile.get("disabled_at"):
        raise HTTPException(
            status_code=403,
            detail="This account is suspended. Contact support.",
        )

    return AuthUser(
        uid=uid,
        email=decoded.get("email"),
        name=decoded.get("name"),
        email_verified=bool(decoded.get("email_verified", False)),
    )
