from typing import Literal

from pydantic import BaseModel, Field


class ScanOiliness(BaseModel):
    t_zone_shine_index: float | None = None
    u_zone_shine_index: float | None = None


class PigmentCoverage(BaseModel):
    complete: bool = True
    unassessed_zones: list[str] = Field(default_factory=list)


class ScanPigment(BaseModel):
    detected: bool = False
    severity: str = "none"
    affected_zones: list[str] = Field(default_factory=list)
    pigment_assessed: bool = True
    pigment_side_reliable: bool = True
    pigment_coverage: PigmentCoverage | None = None


class ScanLighting(BaseModel):
    side_light: bool = False


class ScanTone(BaseModel):
    band: str | None = None
    label: str | None = None
    ita_degrees: float | None = None
    confidence: str | None = None


class ScanSummary(BaseModel):
    texture_score: int | None = None
    pore_visibility: str | None = None
    oiliness_zones: ScanOiliness | None = None
    hyperpigmentation_flags: ScanPigment | None = None
    lighting: ScanLighting | None = None
    face_span: float | None = None
    tone: ScanTone | None = None


class ScanView(BaseModel):
    pose: Literal["front", "left", "right"]
    scan: ScanSummary


class ScanFusionRequest(BaseModel):
    views: list[ScanView] = Field(min_length=1, max_length=3)


class ScanFusionResponse(BaseModel):
    scan: ScanSummary
    basis: list[str] = Field(default_factory=list)
    used_views: list[str] = Field(default_factory=list)


class BrandPreference(BaseModel):
    brand: str = Field(min_length=1, max_length=80)
    categories: list[str] = Field(default_factory=list)


class BudgetRequest(BaseModel):
    skin_type: str | None = None
    skin_tone: str | None = None
    concerns: list[str] = Field(default_factory=list)
    sensitivities: list[str] = Field(default_factory=list)
    irritation_triggers: list[str] = Field(default_factory=list)
    routine_baseline: str | None = None
    sun_exposure: str | None = None
    finish_preference: str | None = None
    brand_preferences: list[BrandPreference] = Field(default_factory=list)
    budget_ngn: int = Field(ge=0, le=1_000_000)
    include_products: bool = False
    guest_session_token: str | None = None
    scan: ScanSummary | None = None


class BudgetSlot(BaseModel):
    key: str
    label: str
    required: bool
    covered: bool
    cost_ngn: int | None = None


class RoutineProduct(BaseModel):
    id: str = ""
    slot: str
    name: str
    brand: str
    vendor: str
    retail_price_ngn: int
    discount_pct: float
    discounted_price_ngn: int
    payable_price_ngn: int = 0
    usage: str
    barcode: str = ""
    image_url: str = ""
    price_source: str = ""
    buy_url: str = ""
    vendor_type: str = ""


class RoutineTotals(BaseModel):
    retail_ngn: int
    discounted_ngn: int
    rebate_ngn: int = 0
    final_ngn: int
    recipe_fee_ngn: int = 0
    due_today_ngn: int = 0
    savings_ngn: int = 0


class PlanStep(BaseModel):
    step: int
    slot: str
    label: str
    product_id: str
    product: str
    instruction: str
    frequency: str


class RoutinePlan(BaseModel):
    am: list[PlanStep] = Field(default_factory=list)
    pm: list[PlanStep] = Field(default_factory=list)
    active_nights: list[str] = Field(default_factory=list)
    active_frequency: int | None = None
    beginner_note: str | None = None


class TimelineMilestone(BaseModel):
    day: int
    label: str


class RoutineTimeline(BaseModel):
    focus: list[str] = Field(default_factory=list)
    earliest_days: int
    typical_days: int
    full_days: int
    milestones: list[TimelineMilestone] = Field(default_factory=list)
    note: str


class BudgetPreview(BaseModel):
    sample: bool
    budget_ngn: int
    minimum_viable_ngn: int | None
    retail_minimum_ngn: int | None = None
    feasible: bool
    starter: bool = False
    missing_slots: list[str] = Field(default_factory=list)
    full_minimum_ngn: int | None = None
    shortfall_ngn: int
    treatment_threshold_ngn: int | None
    treatment_included: bool
    treatment_gap_ngn: int | None
    total_ngn: int | None
    retail_total_ngn: int | None = None
    payable_total_ngn: int | None = None
    recipe_fee_ngn: int = 0
    due_today_ngn: int | None = None
    savings_ngn: int = 0
    remaining_ngn: int
    slots: list[BudgetSlot]
    plan: RoutinePlan | None = None
    timeline: RoutineTimeline | None = None
    products: list[RoutineProduct] | None = None
    totals: RoutineTotals | None = None
    message: str
    notes: list[str]
    scan_signals: dict[str, object] | None = None
    goals: list[str] = Field(default_factory=list)
    reconciled_skin_type: str | None = None
    diagnostic_flags: list[str] = Field(default_factory=list)
    max_weekly_active_frequency: int | None = None
    season: str | None = None
    season_notes: list[str] = Field(default_factory=list)
    barrier_priority: bool = False
    spf_enforced: bool = False
    blocked_combinations: list[str] = Field(default_factory=list)
    safety_notes: list[str] = Field(default_factory=list)
    treatment_reason: str | None = None
