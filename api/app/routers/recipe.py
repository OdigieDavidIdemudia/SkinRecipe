from fastapi import APIRouter, Depends

from ..auth import AuthUser, current_user
from ..schemas.recipe import BudgetPreview, BudgetRequest
from ..services.engine.budget import select_routine

router = APIRouter(prefix="/api/v1/recipe", tags=["recipe"])


@router.post("/preview-budget", response_model=BudgetPreview)
def preview_budget(
    payload: BudgetRequest,
    user: AuthUser = Depends(current_user),
) -> dict[str, object]:
    return select_routine(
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
        include_products=payload.include_products,
        scan=payload.scan.model_dump() if payload.scan else None,
    )
