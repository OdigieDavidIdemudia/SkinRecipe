import hashlib
import hmac
import json
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request

from ..auth import AuthUser, current_user
from ..config import get_settings
from ..security import user_rate_limit
from ..schemas.payments import (
    AccountOut,
    PaymentInitializeRequest,
    PaymentInitializeResponse,
    PaymentVerifyRequest,
    PaymentVerifyResponse,
    RecipeLookupResponse,
)
from ..services import paystack, referrals
from ..services.engine.budget import RECIPE_FEE_NGN, select_routine
from ..services.entitlements import (
    StorageLimitReached,
    create_recipe,
    get_recipe,
    get_recipe_by_reference,
    mark_demo_paid,
    mark_paid,
    upsert_user,
)

router = APIRouter(prefix="/api/v1/payments", tags=["payments"])
settings = get_settings()


def _routine_for(payload: PaymentInitializeRequest) -> dict[str, object]:
    routine = select_routine(
        skin_type=payload.skin_type,
        skin_tone=payload.skin_tone,
        concerns=payload.concerns,
        sensitivities=payload.sensitivities,
        irritation_triggers=payload.irritation_triggers,
        routine_baseline=payload.routine_baseline,
        sun_exposure=payload.sun_exposure,
        finish_preference=payload.finish_preference,
        brand_preferences=[
            item.model_dump() for item in payload.brand_preferences
        ],
        budget_ngn=payload.budget_ngn,
        include_products=True,
        scan=payload.scan.model_dump() if payload.scan else None,
    )
    if not routine["feasible"]:
        raise HTTPException(status_code=400, detail=routine["message"])
    return routine


def _store_recipe(**kwargs) -> str:
    try:
        return create_recipe(**kwargs)
    except StorageLimitReached as error:
        raise HTTPException(
            status_code=507,
            detail=(
                "The recipe store is at capacity right now. "
                "Please try again later."
            ),
        ) from error


def _recipe_payload(
    request: PaymentInitializeRequest,
    routine: dict[str, object],
    referral_reward: dict[str, object] | None = None,
    friend_discount_ngn: int = 0,
) -> dict[str, object]:
    return {
        "routine": routine,
        "promo": False,
        "referral_reward": referral_reward,
        "friend_discount_ngn": friend_discount_ngn,
        "profile": {
            "skin_type": request.skin_type,
            "skin_tone": request.skin_tone,
            "gender": request.gender,
            "concerns": request.concerns,
            "sensitivities": request.sensitivities,
            "irritation_triggers": request.irritation_triggers,
            "routine_baseline": request.routine_baseline,
            "sun_exposure": request.sun_exposure,
            "finish_preference": request.finish_preference,
            "brand_preferences": [
                item.model_dump() for item in request.brand_preferences
            ],
            "budget_ngn": request.budget_ngn,
        },
        "scan": request.scan.model_dump() if request.scan else None,
        "human_line": request.human_line,
    }


def _require_email(user: AuthUser) -> str:
    email = (user.email or "").strip()
    if not email:
        raise HTTPException(
            status_code=400,
            detail="Add an email to your account before unlocking a recipe.",
        )
    return email


@router.get("/me", response_model=AccountOut)
def me(user: AuthUser = Depends(current_user)) -> dict[str, object]:
    upsert_user(user.uid, user.email, user.name)
    return {"uid": user.uid, "email": user.email, "name": user.name}


@router.post(
    "/initialize",
    response_model=PaymentInitializeResponse,
    dependencies=[Depends(user_rate_limit("payment_initialize", 30))],
)
def initialize(
    payload: PaymentInitializeRequest,
    user: AuthUser = Depends(current_user),
) -> dict[str, object]:
    email = _require_email(user)
    upsert_user(user.uid, email, user.name)
    routine = _routine_for(payload)

    reward = referrals.reserve_referral_reward(
        user.uid,
        allow_free=user.email_verified,
    )

    if reward and reward["reward_type"] == "free_recipe":
        try:
            recipe_id = _store_recipe(
                firebase_uid=user.uid,
                email=email,
                guest_token=payload.guest_token,
                reference=None,
                status="free",
                amount_ngn=0,
                payload=_recipe_payload(payload, routine, reward),
            )
        except Exception:
            referrals.release_reward(str(reward["id"]))
            raise
        referrals.attach_reward_to_recipe(str(reward["id"]), recipe_id)
        referrals.confirm_reward_for_recipe(recipe_id)
        return {
            "status": "free",
            "recipe_id": recipe_id,
            "recipe": routine,
            "message": f"Your {reward['title']} free recipe unlocked.",
        }

    reward_discount = (
        int(reward["amount_ngn"])
        if reward and reward["reward_type"] == "discount"
        else 0
    )
    friend = referrals.get_friend_discount(user.uid)
    friend_discount = int(friend["amount_ngn"]) if friend else 0
    use_friend = friend_discount > reward_discount
    if use_friend and reward:
        referrals.release_reward(str(reward["id"]))
        reward = None
    discount = friend_discount if use_friend else reward_discount
    friend_applied = bool(use_friend and friend_discount)
    fee = max(0, RECIPE_FEE_NGN - discount)

    if settings.paystack_secret_key:
        reference = f"SR-{uuid4().hex[:16].upper()}"
        try:
            recipe_id = _store_recipe(
                firebase_uid=user.uid,
                email=email,
                guest_token=payload.guest_token,
                reference=reference,
                status="pending",
                amount_ngn=fee,
                payload=_recipe_payload(
                    payload,
                    routine,
                    reward,
                    friend_discount if friend_applied else 0,
                ),
            )
        except Exception:
            if reward:
                referrals.release_reward(str(reward["id"]))
            raise
        if reward:
            referrals.attach_reward_to_recipe(str(reward["id"]), recipe_id)
        if friend_applied:
            referrals.attach_friend_discount(user.uid, recipe_id)
        callback_url = (
            f"{settings.app_public_url.rstrip('/')}/payment/callback"
        )
        try:
            data = paystack.initialize(
                email=email,
                amount_kobo=fee * 100,
                reference=reference,
                callback_url=callback_url,
                metadata={
                    "recipe_id": recipe_id,
                    "firebase_uid": user.uid,
                    "product": "SkinRecipe routine",
                },
            )
        except paystack.PaystackError as error:
            if reward:
                referrals.release_reward(str(reward["id"]))
            if friend_applied:
                referrals.release_friend_discount(recipe_id)
            raise HTTPException(status_code=502, detail=str(error)) from error

        if friend_applied:
            message = (
                "Your 10% friend referral discount was applied. "
                f"Complete the ₦{fee:,} payment to open your routine."
            )
        elif discount:
            message = (
                f"Your ₦{discount:,} referral discount was applied. "
                f"Complete the ₦{fee:,} payment to open your routine."
            )
        else:
            message = (
                f"Complete the ₦{fee:,} payment to open your routine."
            )
        return {
            "status": "pending",
            "recipe_id": recipe_id,
            "reference": reference,
            "authorization_url": data.get("authorization_url"),
            "access_code": data.get("access_code"),
            "message": message,
        }

    if settings.demo_unlock:
        reference = f"DEMO-{uuid4().hex[:12].upper()}"
        if reward:
            referrals.release_reward(str(reward["id"]))
        recipe_id = _store_recipe(
            firebase_uid=user.uid,
            email=email,
            guest_token=payload.guest_token,
            reference=reference,
            status="demo",
            amount_ngn=0,
            payload={
                **_recipe_payload(payload, routine),
                "demo": True,
            },
        )
        return {
            "status": "demo",
            "recipe_id": recipe_id,
            "reference": reference,
            "recipe": routine,
            "message": "Demo unlock. Payments are not configured.",
        }

    if reward:
        referrals.release_reward(str(reward["id"]))
    raise HTTPException(
        status_code=503,
        detail=(
            "Payments are not configured yet. Add a Paystack key or enable "
            "the demo unlock."
        ),
    )


@router.post("/verify", response_model=PaymentVerifyResponse)
def verify(
    payload: PaymentVerifyRequest,
    user: AuthUser = Depends(current_user),
) -> dict[str, object]:
    recipe = get_recipe_by_reference(payload.reference)
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found.")
    if recipe["firebase_uid"] != user.uid:
        raise HTTPException(status_code=403, detail="This recipe is not yours.")

    routine = (recipe["payload"] or {}).get("routine")
    if recipe["status"] in {"free", "paid", "demo"}:
        return {
            "status": recipe["status"],
            "recipe_id": recipe["id"],
            "recipe": routine,
            "message": "Your routine is ready.",
        }

    if payload.reference.startswith("DEMO-"):
        if not settings.demo_unlock:
            raise HTTPException(status_code=403, detail="Demo unlock is off.")
        updated = mark_demo_paid(payload.reference)
        return {
            "status": "demo",
            "recipe_id": updated["id"] if updated else recipe["id"],
            "recipe": routine,
            "message": "Demo unlock. Payments are not configured.",
        }

    if not settings.paystack_secret_key:
        raise HTTPException(
            status_code=503,
            detail="Payments are not configured yet.",
        )

    try:
        data = paystack.verify(payload.reference)
    except paystack.PaystackError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error

    if data.get("status") != "success":
        raise HTTPException(
            status_code=402,
            detail="That payment was not completed.",
        )
    if data.get("currency") not in {None, "NGN"}:
        raise HTTPException(
            status_code=402,
            detail="That payment was not made in naira.",
        )
    expected_kobo = int(recipe["amount_ngn"]) * 100
    if int(data.get("amount") or 0) < expected_kobo:
        raise HTTPException(
            status_code=402,
            detail="The payment amount does not match the recipe fee.",
        )
    _assert_payment_identity(data, recipe)

    updated = mark_paid(payload.reference)
    referrals.confirm_reward_for_recipe(str(recipe["id"]))
    referrals.confirm_friend_discount(str(recipe["id"]))
    return {
        "status": "paid",
        "recipe_id": updated["id"] if updated else recipe["id"],
        "recipe": routine,
        "message": "Payment confirmed. Your routine is ready.",
    }


def _payment_metadata(data: dict[str, object]) -> dict[str, object]:
    metadata = data.get("metadata") or {}
    if isinstance(metadata, str):
        try:
            metadata = json.loads(metadata)
        except ValueError:
            metadata = {}
    return metadata if isinstance(metadata, dict) else {}


def _assert_payment_identity(
    data: dict[str, object],
    recipe: dict[str, object],
) -> None:
    """Reject a charge whose metadata points at a different recipe/account."""
    metadata = _payment_metadata(data)
    recipe_id = metadata.get("recipe_id")
    uid = metadata.get("firebase_uid")
    if recipe_id and str(recipe_id) != str(recipe["id"]):
        raise HTTPException(status_code=402, detail="Payment does not match.")
    if uid and str(uid) != str(recipe["firebase_uid"]):
        raise HTTPException(status_code=402, detail="Payment does not match.")


def _valid_signature(
    raw_body: bytes,
    signature: str | None,
    secret: str | None,
) -> bool:
    if not signature or not secret:
        return False
    expected = hmac.new(
        secret.encode("utf-8"), raw_body, hashlib.sha512
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


@router.post("/webhook")
async def webhook(request: Request) -> dict[str, object]:
    """Paystack charge.success.

    The callback verify already handles the normal return. The webhook covers a
    browser that closes before the callback, so a paid recipe is never left
    pending.
    """
    raw = await request.body()
    signature = request.headers.get("x-paystack-signature")
    if not _valid_signature(raw, signature, settings.paystack_secret_key):
        raise HTTPException(status_code=401, detail="Invalid signature.")

    try:
        payload = json.loads(raw)
    except ValueError as error:
        raise HTTPException(status_code=400, detail="Invalid payload.") from error

    if payload.get("event") != "charge.success":
        return {"ok": True, "ignored": True}

    data = payload.get("data") or {}
    reference = data.get("reference")
    recipe = get_recipe_by_reference(reference) if reference else None
    if not recipe:
        return {"ok": True, "ignored": True}

    if data.get("currency") not in {None, "NGN"}:
        raise HTTPException(status_code=400, detail="Currency mismatch.")
    if int(data.get("amount") or 0) < int(recipe["amount_ngn"]) * 100:
        raise HTTPException(status_code=400, detail="Amount mismatch.")
    _assert_payment_identity(data, recipe)

    mark_paid(reference)
    referrals.confirm_reward_for_recipe(str(recipe["id"]))
    referrals.confirm_friend_discount(str(recipe["id"]))
    return {"ok": True}


@router.get("/recipe/{recipe_id}", response_model=RecipeLookupResponse)
def lookup(
    recipe_id: str,
    user: AuthUser = Depends(current_user),
) -> dict[str, object]:
    recipe = get_recipe(recipe_id)
    if (
        not recipe
        or recipe["firebase_uid"] != user.uid
        or recipe.get("deleted_at")
    ):
        raise HTTPException(status_code=404, detail="Recipe not found.")
    return {
        "status": recipe["status"],
        "recipe": (recipe["payload"] or {}).get("routine"),
    }
