from uuid import UUID

from pydantic import BaseModel, Field

from .recipe import BrandPreference


class ProfileSaveRequest(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    gender: str | None = Field(default=None, max_length=40)
    vibe: str | None = Field(default=None, max_length=20)
    skin_tone: str | None = Field(default=None, max_length=20)
    goals: list[str] = Field(default_factory=list)
    age_range: str | None = None
    skin_type: str | None = None
    budget: str | None = None
    sensitivities: list[str] = Field(default_factory=list)
    other_sensitivity: str | None = Field(default=None, max_length=160)
    irritation_triggers: list[str] = Field(default_factory=list)
    routine_baseline: str | None = None
    sun_exposure: str | None = None
    finish_preference: str | None = None
    brand_preferences: list[BrandPreference] = Field(default_factory=list)
    referral_code: str | None = Field(default=None, max_length=16)
    terms_version: str = Field(min_length=1, max_length=40)
    privacy_version: str = Field(min_length=1, max_length=40)
    accepted: bool


class SkinToneRequest(BaseModel):
    skin_tone: str | None = Field(default=None, max_length=20)


class ScanEventRequest(BaseModel):
    scan_id: UUID
    scan: dict[str, object]


class ProfileResponse(BaseModel):
    profile: dict[str, object] | None = None
    onboarding_completed_at: str | None = None
    terms_version: str | None = None
    terms_accepted_at: str | None = None
    privacy_version: str | None = None
    privacy_accepted_at: str | None = None
    disabled_at: str | None = None
