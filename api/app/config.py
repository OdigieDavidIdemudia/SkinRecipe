from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    app_name: str = "SkinRecipe API"
    environment: str = "local"

    model_path: Path = REPO_ROOT / "api" / "models" / "face_landmarker.task"
    catalog_path: Path = REPO_ROOT / "api" / "app" / "data" / "products.json"
    max_upload_mb: int = 8
    max_image_dim: int = 1280
    crop_size: int = 512

    min_brightness: float = 0.25
    max_glare_ratio: float = 0.15
    min_face_ratio: float = 0.10
    min_face_span: float = 0.22
    min_sharpness: float = 25.0
    max_cheek_light_diff: float = 0.20
    side_light_warning: float = 0.06

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    database_url: str | None = None
    # Soft storage cap enforced before recipe inserts. 0 disables the check.
    database_size_limit_bytes: int = 5 * 1024**3
    paystack_secret_key: str | None = None
    app_public_url: str = "http://localhost:5173"
    promo_free_slots: int = 25
    demo_unlock: bool = False

    terms_version: str = "2026-12-04.1"
    privacy_version: str = "2026-12-04.1"
    referral_hash_salt: str = "skinrecipe-referral-v1"

    firebase_project_id: str | None = None
    admin_emails: str = "skinrecipe@gmail.com"
    allow_insecure_auth: bool = False
    debug_uid: str = "dev-user"
    debug_email: str | None = None

    model_config = SettingsConfigDict(
        env_prefix="SKINRECIPE_",
        env_file=".env",
        extra="ignore",
    )

    @field_validator("model_path", "catalog_path")
    @classmethod
    def _resolve_model_path(cls, value: Path) -> Path:
        return value if value.is_absolute() else (REPO_ROOT / value).resolve()

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def admin_email_list(self) -> list[str]:
        return [
            email.strip().lower()
            for email in self.admin_emails.split(",")
            if email.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()
