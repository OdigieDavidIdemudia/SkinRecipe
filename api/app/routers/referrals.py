from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..auth import AuthUser, current_user
from ..services import referrals
from ..services.entitlements import upsert_user

router = APIRouter(prefix="/api/v1/referrals", tags=["referrals"])


class ClaimRequest(BaseModel):
    milestone: int = Field(ge=1, le=10)


@router.get("/me")
def my_referrals(
    user: AuthUser = Depends(current_user),
) -> dict[str, object]:
    upsert_user(user.uid, user.email, user.name)
    return referrals.get_summary(user.uid)


@router.post("/claim")
def claim(
    payload: ClaimRequest,
    user: AuthUser = Depends(current_user),
) -> dict[str, object]:
    upsert_user(user.uid, user.email, user.name)
    reward = referrals.claim_reward(user.uid, payload.milestone)
    if not reward:
        raise HTTPException(
            status_code=404,
            detail="That reward is not ready to claim.",
        )
    return {"reward": reward, "summary": referrals.get_summary(user.uid)}
