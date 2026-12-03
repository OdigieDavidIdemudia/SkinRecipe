from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .routers import account, admin, payments, recipe, scan

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="Guest-first facial scan and skincare routine API for SkinRecipe.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(scan.router)
app.include_router(recipe.router)
app.include_router(account.router)
app.include_router(admin.router)
app.include_router(payments.router)


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok", "environment": settings.environment}
