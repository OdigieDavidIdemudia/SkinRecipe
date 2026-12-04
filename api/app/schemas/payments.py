from pydantic import BaseModel, Field

from .recipe import BrandPreference, ScanSummary


class PaymentInitializeRequest(BaseModel):
    budget_ngn: int = Field(ge=0, le=1_000_000)
    skin_type: str | None = None
    skin_tone: str | None = None
    gender: str | None = None
    concerns: list[str] = Field(default_factory=list)
    sensitivities: list[str] = Field(default_factory=list)
    irritation_triggers: list[str] = Field(default_factory=list)
    routine_baseline: str | None = None
    sun_exposure: str | None = None
    finish_preference: str | None = None
    brand_preferences: list[BrandPreference] = Field(default_factory=list)
    scan: ScanSummary | None = None
    human_line: str | None = Field(default=None, max_length=500)
    guest_token: str | None = Field(default=None, max_length=128)


class PaymentInitializeResponse(BaseModel):
    status: str
    recipe_id: str | None = None
    reference: str | None = None
    authorization_url: str | None = None
    access_code: str | None = None
    recipe: dict[str, object] | None = None
    message: str
    promo_remaining: int | None = None


class PaymentVerifyRequest(BaseModel):
    reference: str


class PaymentVerifyResponse(BaseModel):
    status: str
    recipe_id: str | None = None
    recipe: dict[str, object] | None = None
    message: str


class PromoStatus(BaseModel):
    total: int
    claimed: int
    remaining: int
    eligible: bool | None = None


class RecipeLookupResponse(BaseModel):
    status: str
    recipe: dict[str, object]


class AccountOut(BaseModel):
    uid: str
    email: str | None = None
    name: str | None = None
