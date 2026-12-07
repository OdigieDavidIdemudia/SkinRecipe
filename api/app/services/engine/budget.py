from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from itertools import product as iter_product
import json
from pathlib import Path

from ...config import get_settings
from ..scan.constants import ZONE_LABELS

CATALOG_PATH = Path(__file__).resolve().parents[2] / "data" / "sample_products.json"

REQUIRED_SLOTS = (
    ("cleanser", "Cleanser"),
    ("moisturizer", "Moisturizer"),
    ("sunscreen", "Sunscreen"),
)

RETINOIDS = {
    "retinol",
    "retinaldehyde",
    "adapalene",
    "tretinoin",
    "granactive retinoid",
    "hydroxypinacolone retinoate",
}
EXFOLIANTS = {"glycolic acid", "lactic acid", "salicylic acid"}
BENZOYL_PEROXIDE = {"benzoyl peroxide"}
BRIGHTENING = {
    "ascorbic acid",
    "niacinamide",
    "azelaic acid",
    "tranexamic acid",
    "arbutin",
}
ACTIVE_WITH_SPF = RETINOIDS | EXFOLIANTS | BRIGHTENING

STRONG_ACTIVES = EXFOLIANTS | RETINOIDS | BENZOYL_PEROXIDE
SENSITIVITY_INGREDIENTS = {
    "fragrance": ("fragrance", "parfum"),
    "alcohol": ("alcohol denat", "denatured alcohol", "ethanol"),
    "essential_oils": (
        "essential oil",
        "lavender oil",
        "tea tree oil",
        "citrus oil",
    ),
    "salicylic_acid": ("salicylic acid",),
    "retinoids": (
        "retinol",
        "retinal",
        "retinyl",
        "adapalene",
        "tretinoin",
    ),
}
CONCERN_LABELS = {
    "acne": "breakouts",
    "hyperpigmentation": "dark spots",
    "dullness": "dullness",
    "anti_aging": "fine lines",
    "barrier_repair": "barrier support",
    "hydration": "dehydration",
}
SCAN_TEXTURE_ROUGH = 60.0
SCAN_TEXTURE_DEHYDRATED = 55.0
SCAN_T_ZONE_DELTA = 0.08
SCAN_U_ZONE_LOW = 0.20

RECIPE_FEE_NGN = 2_000

# Harmattan: the dry, dusty north-east trade wind, roughly November to
# February across Nigeria.
HARMATTAN_MONTHS = frozenset({11, 12, 1, 2})
HARMATTAN_NOTES = (
    "Harmattan is here: apply moisturizer on slightly damp skin, morning and "
    "night.",
    "On very dry days, add a thin layer of petroleum jelly or a balm over "
    "moisturizer at night, and on your lips.",
    "Keep the targeted step to two nights a week until the air is less dry.",
    "Keep wearing sunscreen. Hazy harmattan days still have strong sun.",
    "Wash with lukewarm water, not hot, and pat dry.",
)


def current_season(today: date | None = None) -> str | None:
    """Return "harmattan" in harmattan months (Lagos date), else None."""
    today = today or datetime.now(timezone(timedelta(hours=1))).date()
    return "harmattan" if today.month in HARMATTAN_MONTHS else None
ACTIVE_NIGHTS = {
    2: ("Monday", "Thursday"),
    3: ("Monday", "Wednesday", "Friday"),
}
TIMELINE_WINDOWS = {
    "acne": ("breakouts", 14, 28, 56),
    "hyperpigmentation": ("dark spots", 21, 42, 84),
    "dullness": ("texture and dullness", 21, 42, 84),
    "anti_aging": ("fine lines", 21, 42, 84),
    "barrier_repair": ("barrier comfort", 21, 42, 84),
    "hydration": ("hydration and surface feel", 7, 14, 28),
}
TIMELINE_MILESTONES = (
    (7, "Hydration and how the surface feels"),
    (21, "First tone and texture checkpoint"),
    (45, "Mid-cycle review"),
)


@dataclass(frozen=True)
class ScanSignals:
    texture_rough: bool
    pores_visible: bool
    t_zone_oily: bool
    pigment: bool
    pigment_caveat: bool
    pigment_partial: bool
    unassessed_zones: tuple[str, ...]
    barrier_risk: bool
    barrier_priority: bool
    dehydrated: bool
    high_pigment: bool
    reconciled_skin_type: str | None
    diagnostic_flags: tuple[str, ...]
    max_weekly_active_frequency: int
    goals: tuple[str, ...]
    scan_goals: tuple[str, ...]
    basis: tuple[str, ...]

    def as_dict(self) -> dict[str, object]:
        return {
            "texture_rough": self.texture_rough,
            "pores_visible": self.pores_visible,
            "t_zone_oily": self.t_zone_oily,
            "pigment": self.pigment,
            "pigment_caveat": self.pigment_caveat,
            "pigment_partial": self.pigment_partial,
            "unassessed_zones": list(self.unassessed_zones),
            "barrier_risk": self.barrier_risk,
            "barrier_priority": self.barrier_priority,
            "dehydrated": self.dehydrated,
            "high_pigment": self.high_pigment,
            "reconciled_skin_type": self.reconciled_skin_type,
            "diagnostic_flags": list(self.diagnostic_flags),
            "max_weekly_active_frequency": self.max_weekly_active_frequency,
            "goals": list(self.goals),
            "scan_goals": list(self.scan_goals),
            "basis": list(self.basis),
        }


@dataclass(frozen=True)
class Product:
    id: str
    name: str
    brand: str
    category: str
    active_ingredients: tuple[str, ...]
    suitable_skin_types: tuple[str, ...]
    target_concerns: tuple[str, ...]
    retail_price_ngn: int
    partner_discount_pct: float
    vendor: str
    in_stock: bool
    spf: int | None
    usage: str
    barcode: str = ""
    image_url: str = ""
    inci: str = ""
    price_source: str = ""
    last_verified: str = ""
    source: str = ""
    source_url: str = ""
    buy_url: str = ""
    vendor_type: str = ""
    tier: int = 2


def _normalize(values: list[str]) -> tuple[str, ...]:
    return tuple(str(value).strip().lower() for value in values)


@lru_cache
def load_catalog() -> tuple[Product, ...]:
    path = get_settings().catalog_path
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    return tuple(
        Product(
            id=item["id"],
            name=item["name"],
            brand=item.get("brand", ""),
            category=item["category"],
            active_ingredients=_normalize(item.get("active_ingredients", [])),
            suitable_skin_types=_normalize(item.get("suitable_skin_types", [])),
            target_concerns=_normalize(item.get("target_concerns", [])),
            retail_price_ngn=int(item["retail_price_ngn"]),
            partner_discount_pct=float(item.get("partner_discount_pct", 0)),
            vendor=item.get("vendor", ""),
            in_stock=bool(item.get("in_stock", True)),
            spf=item.get("spf"),
            usage=item.get("usage", ""),
            barcode=str(item.get("barcode") or ""),
            image_url=str(item.get("image_url") or ""),
            inci=str(item.get("inci") or ""),
            price_source=str(item.get("price_source") or ""),
            last_verified=str(item.get("last_verified") or ""),
            source=str(item.get("source") or ""),
            source_url=str(item.get("source_url") or ""),
            buy_url=str(item.get("buy_url") or ""),
            vendor_type=str(item.get("vendor_type") or ""),
            tier=int(item.get("tier", 2)),
        )
        for item in raw
    )


def _avoid_terms(sensitivities: list[str] | None) -> tuple[str, ...]:
    terms: set[str] = set()
    for key in sensitivities or []:
        terms.update(SENSITIVITY_INGREDIENTS.get(str(key).strip().lower(), ()))
    return tuple(sorted(terms))


def _avoids(product: Product, terms: tuple[str, ...]) -> bool:
    if not terms:
        return False
    text = " ".join(
        (*product.active_ingredients, product.inci.lower())
    )
    return any(term in text for term in terms)


def _texture_flags(product: Product) -> set[str]:
    text = f"{product.name} {product.usage}".lower()
    flags: set[str] = set()
    if any(
        word in text
        for word in ("light", "gel", "fluid", "water", "matte", "oil-free")
    ):
        flags.add("light")
    if any(
        word in text
        for word in ("cream", "rich", "balm", "ointment", "butter")
    ):
        flags.add("rich")
    if any(word in text for word in ("hydrat", "moistur", "glow", "dew")):
        flags.add("hydrating")
    if product.category == "sunscreen":
        flags.add("spf")
    return flags


OWNED_SLOT_MAP = {
    "CAT_CLEANSER": "cleanser",
    "CAT_SOAP_WASH": "cleanser",
    "CAT_MOISTURIZER": "moisturizer",
    "CAT_SUNSCREEN": "sunscreen",
    "CAT_SERUM_TREATMENT": "treatment",
    "CAT_TONER_ESSENCE": "treatment",
    "CAT_SCRUB_EXFOLIANT": "treatment",
}
OWNED_CATEGORY_LABELS = {
    "CAT_CLEANSER": "cleanser",
    "CAT_SOAP_WASH": "face wash",
    "CAT_MOISTURIZER": "moisturiser",
    "CAT_SUNSCREEN": "sunscreen",
    "CAT_SERUM_TREATMENT": "serum",
    "CAT_TONER_ESSENCE": "toner",
    "CAT_SCRUB_EXFOLIANT": "scrub",
}


def _owned_products(
    brand_preferences: list[dict[str, object]] | None,
) -> dict[str, Product]:
    owned: dict[str, Product] = {}
    for preference in brand_preferences or []:
        brand = str(preference.get("brand") or "").strip()
        if not brand:
            continue
        for raw_category in preference.get("categories") or []:
            category = str(raw_category).strip().upper()
            slot = OWNED_SLOT_MAP.get(category)
            if not slot or slot in owned:
                continue
            label = OWNED_CATEGORY_LABELS.get(category, "product")
            owned[slot] = Product(
                id=f"owned-{slot}-{brand.lower().replace(' ', '-')}",
                name=f"Your {brand} {label}",
                brand=brand,
                category=slot,
                active_ingredients=(),
                suitable_skin_types=(),
                target_concerns=(),
                retail_price_ngn=0,
                partner_discount_pct=0,
                vendor="Your own",
                in_stock=True,
                spf=50 if slot == "sunscreen" else None,
                usage="Use the product you already own.",
                price_source=(
                    "user_owned_scrub"
                    if category == "CAT_SCRUB_EXFOLIANT"
                    else "user_owned"
                ),
            )
    return owned


def _texture_penalty(
    product: Product,
    *,
    lightweight: bool = False,
    dewy: bool = False,
    high_sun: bool = False,
) -> int:
    flags = _texture_flags(product)
    penalty = 0
    if lightweight and "rich" in flags and "light" not in flags:
        penalty += 3
    if dewy and "matte" in flags:
        penalty += 2
    if high_sun and product.category == "sunscreen":
        if (product.spf or 0) < 50:
            penalty += 2
        if "light" in flags:
            penalty -= 1
    return penalty


def _scan_float(value: object) -> float | None:
    try:
        return float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None


def _zones_text(zones: tuple[str, ...] | list[str]) -> str:
    labels = [f"the {ZONE_LABELS.get(zone, zone)}" for zone in zones]
    if not labels:
        return "part of the face"
    if len(labels) == 1:
        return labels[0]
    return " and ".join([", ".join(labels[:-1]), labels[-1]])


def derive_scan_signals(
    scan: dict[str, object] | None,
    skin_type: str | None,
    concerns: tuple[str, ...],
) -> ScanSignals:
    normalized_skin = (skin_type or "").strip().lower() or None
    barrier_risk = normalized_skin == "sensitive" or "barrier_repair" in concerns

    if not scan:
        goals = concerns
        if barrier_risk and "barrier_repair" not in goals:
            goals = goals + ("barrier_repair",)
        if normalized_skin == "dry" and "hydration" not in goals:
            goals = goals + ("hydration",)
        return ScanSignals(
            texture_rough=False,
            pores_visible=False,
            t_zone_oily=False,
            pigment=False,
            pigment_caveat=False,
            pigment_partial=False,
            unassessed_zones=(),
            barrier_risk=barrier_risk,
            barrier_priority=barrier_risk,
            dehydrated=False,
            high_pigment=False,
            reconciled_skin_type=normalized_skin,
            diagnostic_flags=("sensitive_barrier",) if barrier_risk else (),
            max_weekly_active_frequency=2 if barrier_risk else 3,
            goals=goals,
            scan_goals=(),
            basis=(),
        )

    texture = _scan_float(scan.get("texture_score"))
    pores = str(scan.get("pore_visibility") or "").strip().lower()
    oil = scan.get("oiliness_zones") or {}
    if not isinstance(oil, dict):
        oil = {}
    t_zone = _scan_float(oil.get("t_zone_shine_index"))
    u_zone = _scan_float(oil.get("u_zone_shine_index"))

    flags = scan.get("hyperpigmentation_flags") or {}
    if not isinstance(flags, dict):
        flags = {}
    severity = str(flags.get("severity") or "none").strip().lower()
    detected = bool(flags.get("detected")) and severity != "none"
    assessed_value = flags.get("pigment_assessed")
    assessed = True if assessed_value is None else bool(assessed_value)
    lighting = scan.get("lighting") or {}
    side_light = (
        bool(lighting.get("side_light"))
        if isinstance(lighting, dict)
        else False
    )

    coverage = flags.get("pigment_coverage")
    unassessed_zones: list[str] = []
    coverage_complete = True
    if isinstance(coverage, dict):
        coverage_complete = coverage.get("complete", True) is not False
        raw_zones = coverage.get("unassessed_zones") or []
        if isinstance(raw_zones, list):
            unassessed_zones = [str(zone) for zone in raw_zones if str(zone)]
    pigment_partial = assessed and not side_light and not coverage_complete
    pigment_caveat = not assessed or side_light or pigment_partial
    pigment = detected and assessed and not side_light
    texture_rough = texture is not None and texture < SCAN_TEXTURE_ROUGH
    pores_visible = pores in {"moderate", "high"}
    t_zone_oily = (
        t_zone is not None
        and u_zone is not None
        and (t_zone - u_zone) >= SCAN_T_ZONE_DELTA
    )
    dehydrated = (
        texture is not None
        and u_zone is not None
        and texture < SCAN_TEXTURE_DEHYDRATED
        and u_zone < SCAN_U_ZONE_LOW
    )
    high_pigment = pigment and severity in {"moderate", "severe"}
    barrier_priority = barrier_risk or dehydrated

    reconciled_skin = normalized_skin
    if t_zone_oily and normalized_skin in {None, "normal", "oily"}:
        reconciled_skin = "combination"

    scan_goals: list[str] = []
    if pores_visible or t_zone_oily:
        scan_goals.append("acne")
    if texture_rough:
        scan_goals.append("dullness")
    if pigment:
        scan_goals.append("hyperpigmentation")
    if barrier_priority:
        scan_goals.append("barrier_repair")
    if dehydrated:
        scan_goals.append("hydration")
    scan_goals = list(dict.fromkeys(scan_goals))
    goals = scan_goals + [
        concern for concern in concerns if concern not in scan_goals
    ]
    if normalized_skin == "dry" and "hydration" not in goals:
        goals.append("hydration")

    diagnostic_flags: list[str] = []
    if t_zone_oily and normalized_skin in {None, "normal", "oily"}:
        diagnostic_flags.append("combination_candidate")
    if dehydrated:
        diagnostic_flags.append("dehydrated_barrier")
    if barrier_risk:
        diagnostic_flags.append("sensitive_barrier")
    if high_pigment:
        diagnostic_flags.append("high_pigment")
    if not assessed or side_light:
        diagnostic_flags.append("pigment_not_assessed")
    elif pigment_partial:
        diagnostic_flags.append("pigment_partial")

    basis: list[str] = []
    if pores_visible:
        basis.append("Visible pores")
    if t_zone_oily:
        basis.append("T-zone shine")
    if texture_rough:
        basis.append("Rough texture")
    if pigment:
        basis.append("Assessed pigmentation")
    if not assessed or side_light:
        basis.append("Pigmentation not assessed in this light")
    elif pigment_partial:
        basis.append(
            f"Pigmentation not assessed on {_zones_text(unassessed_zones)}"
        )
    if barrier_priority:
        basis.append("Barrier support; strong exfoliants held back")
    if dehydrated:
        basis.append("Dehydration signal")
    for concern in concerns:
        if concern not in scan_goals:
            basis.append(
                f"Your concern: {CONCERN_LABELS.get(concern, concern)}"
            )
    if not basis:
        basis.append("No strong scan flags")

    return ScanSignals(
        texture_rough=texture_rough,
        pores_visible=pores_visible,
        t_zone_oily=t_zone_oily,
        pigment=pigment,
        pigment_caveat=pigment_caveat,
        pigment_partial=pigment_partial,
        unassessed_zones=tuple(unassessed_zones),
        barrier_risk=barrier_risk,
        barrier_priority=barrier_priority,
        dehydrated=dehydrated,
        high_pigment=high_pigment,
        reconciled_skin_type=reconciled_skin,
        diagnostic_flags=tuple(dict.fromkeys(diagnostic_flags)),
        max_weekly_active_frequency=(
            2 if barrier_priority or high_pigment else 3
        ),
        goals=tuple(goals),
        scan_goals=tuple(scan_goals),
        basis=tuple(dict.fromkeys(basis)),
    )


def _suitable(product: Product, skin_type: str | None) -> bool:
    if not product.in_stock:
        return False
    if not skin_type:
        return True
    return skin_type in product.suitable_skin_types


def _conflict(first: Product, second: Product) -> bool:
    first_actives = set(first.active_ingredients)
    second_actives = set(second.active_ingredients)

    retinoid_exfoliant = (
        first_actives & RETINOIDS and second_actives & EXFOLIANTS
    ) or (second_actives & RETINOIDS and first_actives & EXFOLIANTS)
    if retinoid_exfoliant:
        return True

    acid_benzoyl = (
        first_actives & EXFOLIANTS and second_actives & BENZOYL_PEROXIDE
    ) or (second_actives & EXFOLIANTS and first_actives & BENZOYL_PEROXIDE)
    return bool(acid_benzoyl)


def _select_required(
    catalog: tuple[Product, ...],
    skin_type: str | None,
    avoid: tuple[str, ...] = (),
    *,
    lightweight: bool = False,
    dewy: bool = False,
    high_sun: bool = False,
    owned: dict[str, Product] | None = None,
    slots: tuple[tuple[str, str], ...] = REQUIRED_SLOTS,
    budget: int | None = None,
) -> tuple[list[Product] | None, str | None]:
    fixed: dict[str, Product] = {}
    groups: list[tuple[str, str, list[Product]]] = []
    for category, label in slots:
        if owned and category in owned:
            fixed[category] = owned[category]
            continue
        candidates = [
            product
            for product in catalog
            if product.category == category
            and _suitable(product, skin_type)
            and (category != "sunscreen" or (product.spf or 0) >= 30)
            and not _avoids(product, avoid)
        ]
        if not candidates:
            return None, label
        groups.append((category, label, candidates))

    def build(combo: tuple[Product, ...]) -> list[Product]:
        chosen = dict(fixed)
        for (category, _, _), product in zip(groups, combo):
            chosen[category] = product
        return [chosen[category] for category, _ in slots]

    best_fit: tuple[tuple[int, int, int, tuple[str, ...]], list[Product]] | None = None
    cheapest: tuple[tuple[int, int, tuple[str, ...]], list[Product]] | None = None
    combos = iter_product(*(group[2] for group in groups)) if groups else [()]
    for combo in combos:
        selected = build(combo)
        if any(
            _conflict(first, second)
            for index, first in enumerate(selected)
            for second in selected[index + 1 :]
        ):
            continue
        total = sum(_payable(product) for product in selected)
        texture = sum(
            _texture_penalty(
                product,
                lightweight=lightweight,
                dewy=dewy,
                high_sun=high_sun,
            )
            for product in selected
        )
        tier = sum(product.tier for product in selected)
        official = sum(
            1 for product in selected if product.vendor_type == "official_store"
        )
        ids = tuple(product.id for product in selected)
        cheap_key = (texture, total, ids)
        if cheapest is None or cheap_key < cheapest[0]:
            cheapest = (cheap_key, selected)
        if budget is not None and total <= budget:
            fit_key = (texture, -tier, -official, total, ids)
            if best_fit is None or fit_key < best_fit[0]:
                best_fit = (fit_key, selected)

    if budget is not None and best_fit is not None:
        return best_fit[1], None
    if cheapest is not None:
        return cheapest[1], None
    return None, slots[0][1]


def _treatment_candidates(
    catalog: tuple[Product, ...],
    skin_type: str | None,
    concerns: tuple[str, ...],
    selected: list[Product],
    *,
    scan_goals: tuple[str, ...] = (),
    barrier_priority: bool = False,
    avoid: tuple[str, ...] = (),
    lightweight: bool = False,
    dewy: bool = False,
    high_sun: bool = False,
) -> list[tuple[Product, int, int]]:
    wanted = set(concerns)
    if not wanted:
        return []

    scan_wanted = set(scan_goals)
    candidates: list[tuple[Product, int, int]] = []
    for product in catalog:
        if product.category != "treatment" or not _suitable(product, skin_type):
            continue
        if _avoids(product, avoid):
            continue
        if any(_conflict(product, chosen) for chosen in selected):
            continue
        if barrier_priority and set(product.active_ingredients) & STRONG_ACTIVES:
            continue
        matches = len(wanted & set(product.target_concerns))
        if matches == 0:
            continue
        scan_matches = len(scan_wanted & set(product.target_concerns))
        candidates.append((product, matches, scan_matches))

    candidates.sort(
        key=lambda item: (
            _texture_penalty(
                item[0],
                lightweight=lightweight,
                dewy=dewy,
                high_sun=high_sun,
            ),
            -item[0].tier,
            -item[2],
            -item[1],
            _payable(item[0]),
            item[0].id,
        )
    )
    return candidates


def _treatment_reason(
    product: Product,
    signals: ScanSignals,
    user_concerns: tuple[str, ...],
) -> str | None:
    scan_matches = [
        concern
        for concern in signals.scan_goals
        if concern in product.target_concerns
    ]
    if scan_matches:
        reasons: list[str] = []
        for concern in scan_matches[:2]:
            if concern == "acne":
                parts = []
                if signals.pores_visible:
                    parts.append("visible pores")
                if signals.t_zone_oily:
                    parts.append("shine in your T-zone")
                reasons.append(
                    " and ".join(parts) or "breakout-prone skin"
                )
            elif concern == "dullness":
                reasons.append("the texture your scan read")
            elif concern == "hyperpigmentation":
                reasons.append("the dark spots your scan could read")
            elif concern == "barrier_repair":
                reasons.append("skin that needs barrier support")
            elif concern == "anti_aging":
                reasons.append("the fine lines you mentioned")
        if reasons:
            return "Picked because of " + " and ".join(reasons) + "."

    user_matches = [
        concern for concern in user_concerns if concern in product.target_concerns
    ]
    if user_matches:
        label = CONCERN_LABELS.get(user_matches[0], user_matches[0])
        return f"Picked because you told us {label} matter to you."
    if "hydration" in product.target_concerns:
        if signals.barrier_priority:
            return "Picked to add water-based hydration and support your barrier."
        return "Picked to add water-based hydration for dry skin."
    if signals.barrier_priority:
        return "A gentler pick while your barrier settles."
    return None


def _payable(product: Product) -> int:
    return int(
        round(product.retail_price_ngn * (1 - product.partner_discount_pct / 100))
    )


def _product_line(slot: str, product: Product) -> dict[str, object]:
    discounted = _payable(product)
    return {
        "id": product.id,
        "slot": slot,
        "name": product.name,
        "brand": product.brand,
        "vendor": product.vendor,
        "retail_price_ngn": product.retail_price_ngn,
        "discount_pct": product.partner_discount_pct,
        "discounted_price_ngn": discounted,
        "payable_price_ngn": discounted,
        "usage": product.usage,
        "barcode": product.barcode,
        "image_url": product.image_url,
        "price_source": product.price_source,
        "buy_url": product.buy_url,
        "vendor_type": product.vendor_type,
    }


def _build_timeline(
    goals: tuple[str, ...],
    barrier_priority: bool,
) -> dict[str, object]:
    windows = [
        TIMELINE_WINDOWS[goal]
        for goal in goals
        if goal in TIMELINE_WINDOWS
    ]
    if not windows:
        windows = [("hydration and surface feel", 7, 14, 28)]

    earliest = max(window[1] for window in windows)
    typical = max(window[2] for window in windows)
    full = max(window[3] for window in windows)
    if barrier_priority:
        earliest += 7
        typical += 7

    focus = list(dict.fromkeys(window[0] for window in windows))
    return {
        "focus": focus,
        "earliest_days": earliest,
        "typical_days": typical,
        "full_days": full,
        "milestones": [
            {"day": day, "label": label}
            for day, label in TIMELINE_MILESTONES
            if day <= full
        ],
        "note": (
            "Skin changes are gradual. Some people notice a difference in "
            f"{earliest}-{typical} days; a fuller cycle is about {full} days."
        ),
    }


def _plan_step(
    number: int,
    slot: str,
    label: str,
    product: Product,
    instruction: str,
    frequency: str,
) -> dict[str, object]:
    return {
        "step": number,
        "slot": slot,
        "label": label,
        "product_id": product.id,
        "product": product.name,
        "instruction": instruction,
        "frequency": frequency,
    }


def _build_plan(
    required: list[Product],
    treatment: Product | None,
    max_frequency: int,
) -> dict[str, object]:
    by_category = {product.category: product for product in required}
    cleanser = by_category["cleanser"]
    moisturizer = by_category["moisturizer"]
    sunscreen = by_category.get("sunscreen")

    am: list[dict[str, object]] = [
        _plan_step(
            1,
            "am_cleanser",
            "Cleanse",
            cleanser,
            "Wash with lukewarm water and pat dry.",
            "Every morning",
        )
    ]
    pm: list[dict[str, object]] = [
        _plan_step(
            1,
            "pm_cleanser",
            "Cleanse",
            cleanser,
            "Wash away the day, then pat dry.",
            "Every night",
        )
    ]

    treatment_am = bool(treatment and "AM" in treatment.usage.upper())
    treatment_pm = bool(treatment and "PM" in treatment.usage.upper())
    scheduled = bool(
        treatment_pm
        and treatment
        and set(treatment.active_ingredients) & (EXFOLIANTS | RETINOIDS)
    )
    nights: list[str] = []
    if scheduled:
        nights = list(ACTIVE_NIGHTS.get(max_frequency, ACTIVE_NIGHTS[3]))
        frequency = f"{len(nights)} nights a week"
    else:
        frequency = "Every night"

    if treatment and treatment_am:
        am.append(
            _plan_step(
                len(am) + 1,
                "am_treatment",
                "Targeted step",
                treatment,
                "Press in a thin layer and let it settle.",
                "Every morning",
            )
        )
    am.append(
        _plan_step(
            len(am) + 1,
            "am_moisturizer",
            "Moisturise",
            moisturizer,
            "Smooth over the face while still slightly damp.",
            "Every morning",
        )
    )
    if sunscreen is not None:
        am.append(
            _plan_step(
                len(am) + 1,
                "am_sunscreen",
                "Protect",
                sunscreen,
                "Use two fingers' worth. This is the step that protects your progress.",
                "Every morning",
            )
        )

    if treatment and treatment_pm:
        pm.append(
            _plan_step(
                len(pm) + 1,
                "pm_active",
                "Targeted step",
                treatment,
                "Use a thin layer on dry skin. Skip if the skin stings.",
                frequency,
            )
        )
    pm.append(
        _plan_step(
            len(pm) + 1,
            "pm_moisturizer",
            "Moisturise",
            moisturizer,
            "Seal in moisture before bed.",
            "Every night",
        )
    )

    return {
        "am": am,
        "pm": pm,
        "active_nights": nights,
        "active_frequency": max_frequency if scheduled else None,
        "beginner_note": (
            "Start the targeted step slowly. If your skin stings or flakes, "
            "drop to one night a week and build up."
            if scheduled
            else None
        ),
    }


def select_routine(
    *,
    skin_type: str | None = None,
    skin_tone: str | None = None,
    concerns: list[str] | None = None,
    sensitivities: list[str] | None = None,
    irritation_triggers: list[str] | None = None,
    routine_baseline: str | None = None,
    sun_exposure: str | None = None,
    finish_preference: str | None = None,
    brand_preferences: list[dict[str, object]] | None = None,
    budget_ngn: int = 0,
    include_products: bool = False,
    scan: dict[str, object] | None = None,
) -> dict[str, object]:
    catalog = load_catalog()
    normalized_skin = (skin_type or "").strip().lower() or None
    normalized_concerns = tuple(
        dict.fromkeys(
            str(concern).strip().lower()
            for concern in (concerns or [])
            if str(concern).strip()
        )
    )
    budget = max(0, int(budget_ngn))
    avoid = _avoid_terms(sensitivities)
    triggers = {
        str(item).strip().lower()
        for item in (irritation_triggers or [])
        if str(item).strip()
    }
    baseline = (routine_baseline or "").strip().lower() or None
    sun = (sun_exposure or "").strip().lower() or None
    finish = (finish_preference or "").strip().lower() or None
    lightweight = (
        "heavy_creams_oils_clog" in triggers
        or finish == "lightweight_matte_low_shine"
    )
    dewy = finish == "dewy_hydrated_glow"
    high_sun = sun == "high_outdoor_commute"
    consultation_barrier = bool(
        triggers
        & {"harsh_soaps_strong_acids", "fragrance_or_random_products"}
    )
    owned = _owned_products(brand_preferences)
    signals = derive_scan_signals(scan, normalized_skin, normalized_concerns)
    barrier_priority = signals.barrier_priority or consultation_barrier
    effective_skin = signals.reconciled_skin_type
    notes: list[str] = []
    for slot, product in owned.items():
        if slot == "treatment":
            continue
        notes.append(
            f"You already own {product.name.removeprefix('Your ')}; we "
            "didn't spend your budget replacing it."
        )
    if high_sun:
        notes.append(
            "You're outdoors a lot, so choose a lightweight SPF 50+ and "
            "reapply every 2–3 hours."
        )
    elif sun == "moderate_in_and_out":
        notes.append("Keep SPF on every morning, even when you're in and out.")
    if baseline == "basic_cleanse_moisturize_no_spf":
        notes.append(
            "Adding daily SPF is the fastest way to protect your progress and "
            "help dark spots fade."
        )
    elif baseline == "water_or_bath_soap_only":
        notes.append(
            "Start with the three basics and add the targeted step slowly."
        )
    elif baseline == "already_using_actives_serums":
        notes.append("We avoided stacking strong actives on the same night.")
    if consultation_barrier:
        notes.append(
            "We kept strong exfoliants and fragrance out while your barrier "
            "settles."
        )
    if finish == "lightweight_matte_low_shine":
        notes.append(
            "Textures are matched to your lightweight, low-shine preference."
        )
    elif finish == "dewy_hydrated_glow":
        notes.append(
            "Textures are matched to your dewy, hydrated preference."
        )
    if "heavy_creams_oils_clog" in triggers:
        notes.append("We chose lighter textures to avoid clogging.")

    tone = (skin_tone or "").strip().lower()
    if tone == "deep":
        notes.append(
            "Deeper skin can show post-blemish marks for longer. Daily SPF "
            "and a slow start with the targeted step help protect your progress."
        )
    elif tone == "medium":
        notes.append(
            "Medium skin can show post-blemish marks. Daily SPF and a gradual "
            "start with the targeted step help protect your progress."
        )
    elif tone == "light":
        notes.append(
            "Lighter skin can show redness from strong actives more visibly. "
            "We kept the ramp gentle and SPF daily."
        )
    if tone in {"medium", "deep"}:
        notes.append(
            "Choose a sunscreen that dries clear on your tone, and reapply "
            "when you are outdoors."
        )

    cheapest_required, _ = _select_required(
        catalog,
        effective_skin,
        avoid,
        lightweight=lightweight,
        dewy=dewy,
        high_sun=high_sun,
        owned=owned,
        budget=None,
    )

    reserve = 0
    if signals.goals:
        reserve_candidates = _treatment_candidates(
            catalog,
            effective_skin,
            signals.goals,
            [],
            scan_goals=signals.scan_goals,
            barrier_priority=barrier_priority,
            avoid=avoid,
            lightweight=lightweight,
            dewy=dewy,
            high_sun=high_sun,
        )
        if reserve_candidates:
            reserve = min(
                _payable(candidate[0]) for candidate in reserve_candidates
            )

    required_budget = budget
    if reserve and cheapest_required is not None:
        cheapest_full = sum(_payable(product) for product in cheapest_required)
        if budget >= cheapest_full + reserve:
            required_budget = budget - reserve

    required, missing_label = _select_required(
        catalog,
        effective_skin,
        avoid,
        lightweight=lightweight,
        dewy=dewy,
        high_sun=high_sun,
        owned=owned,
        budget=required_budget,
    )
    if required is None:
        slots = [
            {
                "key": category,
                "label": label,
                "required": True,
                "covered": False,
                "cost_ngn": None,
            }
            for category, label in REQUIRED_SLOTS
        ]
        slots.append(
            {
                "key": "treatment",
                "label": "Treatment",
                "required": False,
                "covered": False,
                "cost_ngn": None,
            }
        )
        return {
            "sample": True,
            "budget_ngn": budget,
            "minimum_viable_ngn": None,
            "feasible": False,
            "shortfall_ngn": 0,
            "treatment_threshold_ngn": None,
            "treatment_included": False,
            "treatment_gap_ngn": None,
            "total_ngn": None,
            "remaining_ngn": 0,
            "slots": slots,
            "products": None,
            "totals": None,
            "message": (
                f"We don't have a suitable {missing_label.lower()} for your "
                "profile yet."
            ),
            "notes": notes,
            "scan_signals": signals.as_dict() if scan else None,
            "goals": list(signals.goals),
            "reconciled_skin_type": effective_skin,
            "diagnostic_flags": list(signals.diagnostic_flags),
            "max_weekly_active_frequency": (
                min(signals.max_weekly_active_frequency, 2)
                if barrier_priority
                else signals.max_weekly_active_frequency
            ),
            "barrier_priority": barrier_priority,
            "spf_enforced": False,
            "blocked_combinations": [
                "strong exfoliants/retinoids (barrier priority)"
            ]
            if barrier_priority
            else [],
            "safety_notes": [
                "No active treatment selected."
            ],
            "treatment_reason": None,
        }

    minimum = sum(_payable(product) for product in required)
    retail_minimum = sum(product.retail_price_ngn for product in required)
    full_minimum = minimum
    feasible = budget >= minimum
    shortfall = max(0, minimum - budget)
    starter = False
    missing_slots: list[str] = []

    if not feasible:
        starter_required = None
        if cheapest_required is not None:
            starter_required = [
                product
                for product in cheapest_required
                if product.category in {"cleanser", "moisturizer"}
            ]
        if starter_required and len(starter_required) == 2:
            starter_minimum = sum(_payable(product) for product in starter_required)
            if budget >= starter_minimum:
                required = starter_required
                minimum = starter_minimum
                retail_minimum = sum(
                    product.retail_price_ngn for product in starter_required
                )
                feasible = True
                shortfall = 0
                starter = True
                missing_slots = ["sunscreen"]
                notes.append(
                    "This is a budget starter routine, not a full routine. "
                    "Sunscreen is the next step when your budget allows."
                )
                if effective_skin == "sensitive":
                    notes.append(
                        "Sensitive skin: patch-test the cleanser on your jaw "
                        "and keep contact brief. Switch to a fragrance-free "
                        "cleanser when your budget allows."
                    )

    owned_treatment = None if starter else owned.get("treatment")
    treatment: Product | None = None
    treatment_candidates: list[tuple[Product, int, int]] = []

    if owned_treatment is not None:
        treatment = owned_treatment
        treatment_threshold = minimum
        if owned_treatment.price_source == "user_owned_scrub":
            notes.append(
                "You already use a scrub; keep it to 1–2 nights a week and "
                "don't pair it with strong acids or retinoids."
            )
        else:
            notes.append(
                "You already use a treatment; we didn't spend your budget "
                "replacing it."
            )
    elif starter:
        treatment_candidates = []
        treatment_threshold = None
    else:
        treatment_candidates = _treatment_candidates(
            catalog,
            effective_skin,
            signals.goals,
            required,
            scan_goals=signals.scan_goals,
            barrier_priority=barrier_priority,
            avoid=avoid,
            lightweight=lightweight,
            dewy=dewy,
            high_sun=high_sun,
        )
        cheapest_treatment = (
            treatment_candidates[0][0] if treatment_candidates else None
        )
        treatment_threshold = (
            minimum + _payable(cheapest_treatment)
            if cheapest_treatment
            else None
        )
        if feasible:
            affordable = [
                product
                for product, _, _ in treatment_candidates
                if minimum + _payable(product) <= budget
            ]
            if affordable:
                treatment = affordable[0]

    total = minimum + (_payable(treatment) if treatment else 0)
    retail_total = retail_minimum + (
        treatment.retail_price_ngn if treatment else 0
    )
    remaining = max(0, budget - total)
    savings = max(0, retail_total - total)
    due_today = total + RECIPE_FEE_NGN
    treatment_gap = (
        max(0, treatment_threshold - budget)
        if treatment_threshold and treatment is None
        else None
    )

    treatment_reason = (
        _treatment_reason(treatment, signals, normalized_concerns)
        if treatment is not None
        else None
    )
    routine_max_weekly = signals.max_weekly_active_frequency
    if barrier_priority:
        routine_max_weekly = min(routine_max_weekly, 2)
    if treatment and set(treatment.active_ingredients) & (EXFOLIANTS | RETINOIDS):
        routine_max_weekly = min(routine_max_weekly, 2)
    season = current_season()
    if season == "harmattan":
        # Dry, dusty harmattan air strips the barrier: keep actives to two
        # nights a week at most.
        routine_max_weekly = min(routine_max_weekly, 2)
    season_notes = []
    if season == "harmattan":
        season_notes = [
            note
            for note in HARMATTAN_NOTES
            if treatment is not None or "targeted step" not in note
        ]

    if starter:
        full_gap = max(0, full_minimum - budget)
        message = (
            "Budget starter: cleanser and moisturizer fit. Add "
            f"₦{full_gap:,} to reach the full routine with SPF."
        )
    elif not feasible:
        message = f"Add ₦{shortfall:,} to cover the basics."
    elif not signals.goals:
        if scan and signals.pigment_partial:
            message = (
                "The basics fit. We couldn't read dark spots on "
                f"{_zones_text(signals.unassessed_zones)}."
            )
        elif scan and signals.pigment_caveat:
            message = "The basics fit. We didn't read dark spots in this light."
        elif scan:
            message = "The basics fit. Your scan looks clear."
        else:
            message = (
                "These are the basics that fit your budget. Add a concern to "
                "tailor the next step."
            )
    elif treatment is not None:
        message = "Your budget covers the basics and a targeted step."
    elif treatment_threshold is not None:
        message = (
            f"The basics fit. Add ₦{treatment_gap:,} for a targeted step."
        )
    else:
        message = "The basics fit. No targeted step fits that concern yet."

    plan = _build_plan(required, treatment, routine_max_weekly)
    timeline = _build_timeline(signals.goals, barrier_priority)

    required_by_category = {product.category: product for product in required}
    slots: list[dict[str, object]] = []
    for category, label in REQUIRED_SLOTS:
        product = required_by_category.get(category)
        slots.append(
            {
                "key": category,
                "label": label,
                "required": True,
                "covered": product is not None and feasible,
                "cost_ngn": (
                    _payable(product)
                    if include_products and product is not None
                    else None
                ),
            }
        )
    slots.append(
        {
            "key": "treatment",
            "label": "Targeted step",
            "required": False,
            "covered": treatment is not None,
            "cost_ngn": (
                _payable(treatment)
                if include_products and treatment is not None
                else None
            ),
        }
    )

    result: dict[str, object] = {
        "sample": True,
        "budget_ngn": budget,
        "minimum_viable_ngn": minimum,
        "retail_minimum_ngn": retail_minimum,
        "feasible": feasible,
        "starter": starter,
        "missing_slots": missing_slots,
        "full_minimum_ngn": full_minimum,
        "shortfall_ngn": shortfall,
        "treatment_threshold_ngn": treatment_threshold,
        "treatment_included": treatment is not None,
        "treatment_gap_ngn": treatment_gap,
        "total_ngn": total,
        "retail_total_ngn": retail_total,
        "payable_total_ngn": total,
        "recipe_fee_ngn": RECIPE_FEE_NGN,
        "due_today_ngn": due_today,
        "savings_ngn": savings,
        "remaining_ngn": remaining,
        "slots": slots,
        "plan": plan,
        "timeline": timeline,
        "products": None,
        "totals": None,
        "message": message,
        "notes": notes,
        "scan_signals": signals.as_dict() if scan else None,
        "goals": list(signals.goals),
        "reconciled_skin_type": effective_skin,
        "diagnostic_flags": list(signals.diagnostic_flags),
        "max_weekly_active_frequency": routine_max_weekly,
        "season": season,
        "season_notes": season_notes,
        "barrier_priority": barrier_priority,
        "spf_enforced": bool(
            treatment
            and set(treatment.active_ingredients) & ACTIVE_WITH_SPF
        ),
        "blocked_combinations": [
            "strong exfoliants/retinoids (barrier priority)"
        ]
        if barrier_priority
        else [],
        "safety_notes": [
            note
            for note in (
                "Budget starter: sunscreen is missing. Add SPF 30+ as soon "
                "as you can."
                if starter
                else None,
                "SPF 30+ is part of this routine."
                if treatment
                and set(treatment.active_ingredients) & ACTIVE_WITH_SPF
                else None,
                "The targeted step is capped at two nights a week."
                if routine_max_weekly == 2
                else None,
                "Ease in: use the targeted step on the nights shown, not "
                "every night."
                if treatment
                and set(treatment.active_ingredients) & (EXFOLIANTS | RETINOIDS)
                else None,
                "Strong exfoliants are held back while your barrier settles."
                if barrier_priority
                else None,
                "Dark spots weren't checked in this light."
                if signals.pigment_caveat and not signals.pigment_partial
                else None,
                "Dark spots weren't checked on "
                f"{_zones_text(signals.unassessed_zones)}."
                if signals.pigment_partial
                else None,
                "No targeted step needed."
                if treatment is None and not starter
                else None,
            )
            if note
        ],
        "treatment_reason": treatment_reason,
    }

    if include_products and feasible:
        lines: list[dict[str, object]] = []
        for category, label in REQUIRED_SLOTS:
            product = required_by_category.get(category)
            if product is not None:
                lines.append(_product_line(label, product))
        if treatment is not None:
            lines.append(_product_line("Targeted step", treatment))

        bundle_retail = sum(
            int(line["retail_price_ngn"]) for line in lines
        )
        bundle_payable = sum(
            int(line["payable_price_ngn"]) for line in lines
        )
        result["products"] = lines
        result["totals"] = {
            "retail_ngn": bundle_retail,
            "discounted_ngn": bundle_payable,
            "rebate_ngn": 0,
            "final_ngn": bundle_payable,
            "recipe_fee_ngn": RECIPE_FEE_NGN,
            "due_today_ngn": bundle_payable + RECIPE_FEE_NGN,
            "savings_ngn": bundle_retail - bundle_payable,
        }

    return result
