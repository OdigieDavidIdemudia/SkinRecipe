from fastapi import APIRouter

from ..schemas.recipe import BudgetPreview, BudgetRequest
from ..services.engine.budget import select_routine

router = APIRouter(prefix="/api/v1/recipe", tags=["recipe"])


@router.post("/preview-budget", response_model=BudgetPreview)
def preview_budget(payload: BudgetRequest) -> dict[str, object]:
    return select_routine(
        skin_type=payload.skin_type,
        concerns=payload.concerns,
        sensitivities=payload.sensitivities,
        budget_ngn=payload.budget_ngn,
        include_products=payload.include_products,
        scan=payload.scan.model_dump() if payload.scan else None,
    )
