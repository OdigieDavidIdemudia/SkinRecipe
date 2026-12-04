from datetime import datetime, timezone
from typing import Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, Field

Region = Literal["forehead", "left_cheek", "right_cheek", "nose", "chin"]
PoreVisibility = Literal["low", "moderate", "high"]
PigmentSeverity = Literal["none", "mild", "moderate", "severe"]


class OilinessZones(BaseModel):
    t_zone_shine_index: float = Field(ge=0, le=1)
    u_zone_shine_index: float = Field(ge=0, le=1)


class HyperpigmentationFlags(BaseModel):
    detected: bool
    severity: PigmentSeverity
    affected_zones: list[Region]
    pigment_side_reliable: bool = True
    pigment_assessed: bool = True


class SkinTone(BaseModel):
    band: Literal["light", "medium", "deep"]
    label: str
    ita_degrees: float
    confidence: Literal["high", "medium", "low"]


class LightingQuality(BaseModel):
    brightness_score: float = Field(ge=0, le=1)
    glare_ratio: float = Field(ge=0, le=1)
    sharpness: float = Field(ge=0)
    face_brightness: float = Field(ge=0, le=1)
    face_contrast: float = Field(ge=0, le=1)
    passed: bool
    cheek_light_difference: float = Field(default=0.0, ge=0, le=1)
    side_light: bool = False


class RegionMetrics(BaseModel):
    """Per-zone diagnostics for the lab and calibration, not the reading UI."""

    shine: dict[Region, float]
    texture: dict[Region, float]
    pores: dict[Region, float]
    pigment: dict[Region, float]
    blemish: dict[Region, float]
    redness: dict[Region, float]


class PoseReading(BaseModel):
    face_detected: bool
    yaw_degrees: float | None = None
    pitch_degrees: float | None = None
    roll_degrees: float | None = None


class ScanPreview(BaseModel):
    scan_id: UUID = Field(default_factory=uuid4)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    texture_score: int = Field(ge=0, le=100)
    pore_visibility: PoreVisibility
    oiliness_zones: OilinessZones
    hyperpigmentation_flags: HyperpigmentationFlags
    tone: SkinTone | None = None
    plain_language_summary: str
    lighting: LightingQuality
    face_ratio: float = Field(ge=0, le=1)
    face_span: float = Field(default=0.0, ge=0, le=1)
    region_metrics: RegionMetrics | None = None
    roi_zones: list[Region]
    image_retained: bool = False
    disclaimer: str = (
        "This is cosmetic guidance, not a diagnosis. "
        "It is not a substitute for a dermatologist."
    )
