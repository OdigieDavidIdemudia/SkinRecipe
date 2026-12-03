from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .routers import account, admin, payments, recipe, referrals, scan

settings = get_settings()
_production = settings.environment == "production"

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="Authenticated facial scan and skincare routine API for SkinRecipe.",
    docs_url=None if _production else "/docs",
    redoc_url=None if _production else "/redoc",
    openapi_url=None if _production else "/openapi.json",
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault(
        "Referrer-Policy", "strict-origin-when-cross-origin"
    )
    response.headers.setdefault(
        "Permissions-Policy", "camera=(self), microphone=(), geolocation=()"
    )
    if _production:
        response.headers.setdefault(
            "Strict-Transport-Security",
            "max-age=31536000; includeSubDomains",
        )
    if request.url.path.startswith(
        (
            "/api/v1/payments",
            "/api/v1/account",
            "/api/v1/referrals",
            "/api/v1/admin",
            "/api/v1/scan",
        )
    ):
        response.headers["Cache-Control"] = "no-store"
    return response

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    # Auth uses a Bearer token, never cookies, so cross-site credentials are
    # not needed and should stay off.
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(scan.router)
app.include_router(recipe.router)
app.include_router(account.router)
app.include_router(referrals.router)
app.include_router(admin.router)
app.include_router(payments.router)


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok", "environment": settings.environment}
