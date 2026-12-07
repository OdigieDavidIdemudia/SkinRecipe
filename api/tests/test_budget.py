from pathlib import Path

from fastapi.testclient import TestClient

from api.app.config import get_settings
from api.app.main import app
from api.app.services.engine.budget import (
    Product,
    _conflict,
    load_catalog,
    select_routine,
)


def scan_summary(
    *,
    texture: int = 80,
    pores: str = "low",
    t_zone: float = 0.05,
    u_zone: float = 0.05,
    pigment: str = "none",
    assessed: bool = True,
    side_light: bool = False,
    coverage_complete: bool = True,
    unassessed: list[str] | None = None,
) -> dict[str, object]:
    return {
        "texture_score": texture,
        "pore_visibility": pores,
        "oiliness_zones": {
            "t_zone_shine_index": t_zone,
            "u_zone_shine_index": u_zone,
        },
        "hyperpigmentation_flags": {
            "detected": pigment != "none",
            "severity": pigment,
            "affected_zones": ["left_cheek"] if pigment != "none" else [],
            "pigment_assessed": assessed,
            "pigment_side_reliable": assessed and not side_light,
            "pigment_coverage": {
                "complete": coverage_complete,
                "unassessed_zones": unassessed or [],
            },
        },
        "lighting": {"side_light": side_light},
        "face_span": 0.3,
    }


def test_catalog_loads() -> None:
    catalog = load_catalog()
    assert len(catalog) >= 10
    assert all(product.category for product in catalog)


def test_real_catalog_has_real_brands_and_prices(monkeypatch) -> None:
    settings = get_settings()
    real = (
        Path(__file__).resolve().parents[1]
        / "app"
        / "data"
        / "products.json"
    )
    monkeypatch.setattr(settings, "catalog_path", real)
    load_catalog.cache_clear()
    catalog = load_catalog()
    assert len(catalog) >= 20
    assert {"CeraVe", "The Ordinary", "La Roche-Posay"} <= {
        product.brand for product in catalog
    }
    assert all(product.retail_price_ngn > 0 for product in catalog)
    assert all(
        product.barcode
        for product in catalog
        if not product.id.startswith("budget-")
    )
    assert all(
        product.source_url
        for product in catalog
        if product.id.startswith("budget-")
    )

    result = select_routine(
        skin_type="normal",
        concerns=["hyperpigmentation"],
        budget_ngn=30_000,
        include_products=True,
    )
    assert result["feasible"] is True
    assert result["products"]
    assert all(product["brand"] for product in result["products"])
    assert result["total_ngn"] <= 30_000


def test_combination_minimum_uses_partner_price() -> None:
    result = select_routine(
        skin_type="combination",
        concerns=["hyperpigmentation"],
        budget_ngn=17_500,
    )
    assert result["feasible"] is True
    assert result["minimum_viable_ngn"] == 15_630
    assert result["retail_minimum_ngn"] == 17_500
    assert result["treatment_included"] is False


def test_budget_below_minimum_reports_shortfall() -> None:
    result = select_routine(
        skin_type="combination",
        concerns=["hyperpigmentation"],
        budget_ngn=8_000,
    )
    assert result["feasible"] is False
    assert result["minimum_viable_ngn"] == 15_630
    assert result["shortfall_ngn"] == 7_630
    assert "7,630" in result["message"]
    assert result["treatment_included"] is False


def test_budget_starter_allows_two_steps_without_spf() -> None:
    result = select_routine(
        skin_type="combination",
        concerns=[],
        budget_ngn=10_000,
        include_products=True,
    )
    assert result["feasible"] is True
    assert result["starter"] is True
    assert result["missing_slots"] == ["sunscreen"]
    categories = {product["slot"] for product in result["products"]}
    assert categories == {"Cleanser", "Moisturizer"}
    assert result["totals"]["due_today_ngn"] == result["total_ngn"] + 2_000


def test_treatment_gap_at_20000() -> None:
    result = select_routine(
        skin_type="combination",
        concerns=["hyperpigmentation"],
        budget_ngn=20_000,
    )
    assert result["feasible"] is True
    assert result["treatment_included"] is False
    assert result["treatment_gap_ngn"] == 2_005
    assert "2,005" in result["message"]


def test_treatment_included_at_25000() -> None:
    result = select_routine(
        skin_type="combination",
        concerns=["hyperpigmentation"],
        budget_ngn=25_000,
    )
    assert result["feasible"] is True
    assert result["treatment_included"] is True
    assert result["total_ngn"] == 22_005
    assert result["remaining_ngn"] == 2_995
    assert result["treatment_gap_ngn"] is None
    assert "targeted step" in result["message"]


def test_acne_treatment_fits_at_partner_price() -> None:
    result = select_routine(
        skin_type="combination",
        concerns=["acne"],
        budget_ngn=25_000,
    )
    assert result["feasible"] is True
    assert result["treatment_included"] is True
    assert result["total_ngn"] == 22_430


def test_dry_skin_minimum_uses_partner_price() -> None:
    result = select_routine(
        skin_type="dry",
        concerns=["hyperpigmentation"],
        budget_ngn=10_000,
    )
    assert result["minimum_viable_ngn"] == 26_350
    assert result["retail_minimum_ngn"] == 29_500
    assert result["feasible"] is False
    assert result["shortfall_ngn"] == 16_350


def test_free_preview_hides_products() -> None:
    result = select_routine(
        skin_type="combination",
        concerns=["hyperpigmentation"],
        budget_ngn=25_000,
        include_products=False,
    )
    assert result["products"] is None
    assert result["totals"] is None
    assert all(slot["cost_ngn"] is None for slot in result["slots"])


def test_sample_products_and_totals() -> None:
    result = select_routine(
        skin_type="combination",
        concerns=["hyperpigmentation"],
        budget_ngn=25_000,
        include_products=True,
    )
    products = result["products"]
    totals = result["totals"]
    assert products is not None
    assert len(products) == 4
    assert all(product["name"] for product in products)
    assert any("SPF 50" in product["name"] for product in products)
    assert totals == {
        "retail_ngn": 25_000,
        "discounted_ngn": 22_005,
        "rebate_ngn": 0,
        "final_ngn": 22_005,
        "recipe_fee_ngn": 2_000,
        "due_today_ngn": 24_005,
        "savings_ngn": 2_995,
    }


def test_plan_and_timeline_are_included() -> None:
    result = select_routine(
        skin_type="combination",
        concerns=["hyperpigmentation"],
        budget_ngn=25_000,
        include_products=True,
    )
    plan = result["plan"]
    assert [step["slot"] for step in plan["am"]] == [
        "am_cleanser",
        "am_treatment",
        "am_moisturizer",
        "am_sunscreen",
    ]
    assert [step["slot"] for step in plan["pm"]] == [
        "pm_cleanser",
        "pm_active",
        "pm_moisturizer",
    ]
    assert plan["active_nights"] == []
    assert plan["pm"][1]["frequency"] == "Every night"
    timeline = result["timeline"]
    assert timeline["full_days"] == 84
    assert timeline["earliest_days"] == 21


def test_scheduled_active_uses_two_nights_for_exfoliant() -> None:
    result = select_routine(
        skin_type="combination",
        concerns=["acne"],
        budget_ngn=25_000,
        include_products=True,
    )
    plan = result["plan"]
    assert plan["active_nights"] == ["Monday", "Thursday"]
    assert plan["pm"][1]["frequency"] == "2 nights a week"


def test_conflict_rules() -> None:
    def product(name: str, actives: list[str]) -> Product:
        return Product(
            id=name,
            name=name,
            brand="Sample",
            category="treatment",
            active_ingredients=tuple(actives),
            suitable_skin_types=("combination",),
            target_concerns=("anti_aging",),
            retail_price_ngn=1,
            partner_discount_pct=0,
            vendor="Sample",
            in_stock=True,
            spf=None,
            usage="PM",
        )

    retinol = product("Retinol", ["retinol"])
    salicylic = product("Salicylic", ["salicylic acid"])
    niacinamide = product("Niacinamide", ["niacinamide"])
    benzoyl = product("Benzoyl", ["benzoyl peroxide"])

    assert _conflict(retinol, salicylic) is True
    assert _conflict(retinol, niacinamide) is False
    assert _conflict(salicylic, benzoyl) is True


def test_scan_pores_and_t_zone_drive_oil_control() -> None:
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=26_000,
        include_products=True,
        scan=scan_summary(pores="high", t_zone=0.15, u_zone=0.05),
    )
    assert result["feasible"] is True
    assert result["treatment_included"] is True
    assert "acne" in result["goals"]
    assert "pores" in result["treatment_reason"].lower()
    assert result["spf_enforced"] is True
    assert result["max_weekly_active_frequency"] == 2
    assert "combination_candidate" in result["diagnostic_flags"]
    assert any("Salicylic" in product["name"] for product in result["products"])


def test_scan_rough_texture_drives_dullness_treatment() -> None:
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=25_000,
        include_products=True,
        scan=scan_summary(texture=50, t_zone=0.30, u_zone=0.25),
    )
    assert result["treatment_included"] is True
    assert "dullness" in result["goals"]
    assert "texture" in result["treatment_reason"].lower()
    assert any("Niacinamide" in product["name"] for product in result["products"])


def test_scan_assessed_pigment_drives_brightening() -> None:
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=25_000,
        include_products=True,
        scan=scan_summary(pigment="mild", assessed=True),
    )
    assert result["treatment_included"] is True
    assert "hyperpigmentation" in result["goals"]
    assert "dark spots" in result["treatment_reason"].lower()
    assert any("Niacinamide" in product["name"] for product in result["products"])


def test_scan_high_pigment_caps_frequency() -> None:
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=25_000,
        scan=scan_summary(pigment="moderate", assessed=True),
    )
    assert result["max_weekly_active_frequency"] == 2
    assert "high_pigment" in result["diagnostic_flags"]
    assert result["spf_enforced"] is True
    assert "two nights" in " ".join(result["safety_notes"])


def test_scan_unassessed_pigment_is_not_a_goal() -> None:
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=25_000,
        scan=scan_summary(pigment="mild", assessed=False),
    )
    assert result["treatment_included"] is False
    assert result["goals"] == []
    assert result["scan_signals"]["pigment_caveat"] is True
    assert any(
        "Pigmentation not assessed" in item
        for item in result["scan_signals"]["basis"]
    )
    assert "pigment_not_assessed" in result["diagnostic_flags"]
    assert "didn't read dark spots" in result["message"].lower()


def test_scan_with_no_assessed_pigment_is_not_called_clear() -> None:
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=25_000,
        scan=scan_summary(pigment="none", assessed=False),
    )
    assert result["treatment_included"] is False
    assert result["scan_signals"]["pigment_caveat"] is True
    assert "didn't read dark spots" in result["message"].lower()
    assert "clear" not in result["message"].lower()
    assert any(
        "weren't checked" in note.lower()
        for note in result["safety_notes"]
    )


def test_partial_pigment_coverage_is_not_called_clear() -> None:
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=25_000,
        scan=scan_summary(
            pigment="none",
            assessed=True,
            coverage_complete=False,
            unassessed=["right_cheek"],
        ),
    )
    assert result["treatment_included"] is False
    assert result["scan_signals"]["pigment_partial"] is True
    assert "pigment_partial" in result["diagnostic_flags"]
    assert "dark spots on the right cheek" in result["message"]
    assert "clear" not in result["message"].lower()
    assert any(
        "right cheek" in note and "weren't checked" in note.lower()
        for note in result["safety_notes"]
    )


def test_partial_coverage_keeps_assessed_pigment_treatment() -> None:
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=25_000,
        include_products=True,
        scan=scan_summary(
            pigment="mild",
            assessed=True,
            coverage_complete=False,
            unassessed=["right_cheek"],
        ),
    )
    assert result["treatment_included"] is True
    assert "hyperpigmentation" in result["goals"]
    assert any(
        "right cheek" in note and "weren't checked" in note.lower()
        for note in result["safety_notes"]
    )


def test_scan_pigment_caveat_uses_user_concern_not_scan_side() -> None:
    result = select_routine(
        skin_type="normal",
        concerns=["hyperpigmentation"],
        budget_ngn=25_000,
        include_products=True,
        scan=scan_summary(pigment="mild", assessed=False),
    )
    assert result["treatment_included"] is True
    assert "dark spots" in result["treatment_reason"].lower()
    assert "assessed pigmentation" not in result["treatment_reason"].lower()
    assert result["scan_signals"]["pigment_caveat"] is True


def test_scan_sensitive_holds_back_strong_actives() -> None:
    result = select_routine(
        skin_type="sensitive",
        concerns=[],
        budget_ngn=30_000,
        include_products=True,
        scan=scan_summary(pores="high", t_zone=0.15, u_zone=0.05),
    )
    assert result["treatment_included"] is True
    names = [product["name"] for product in result["products"]]
    assert any("Niacinamide" in name for name in names)
    assert not any("Salicylic" in name for name in names)
    assert not any("Retinol" in name for name in names)
    assert "barrier" in result["treatment_reason"].lower()
    assert result["barrier_priority"] is True
    assert result["max_weekly_active_frequency"] == 2
    assert result["spf_enforced"] is True
    assert any(
        "two nights" in note for note in result["safety_notes"]
    )


def test_scan_reconciles_normal_to_combination() -> None:
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=25_000,
        scan=scan_summary(pores="moderate", t_zone=0.15, u_zone=0.05),
    )
    assert result["reconciled_skin_type"] == "combination"
    assert "acne" in result["goals"]


def test_clear_scan_has_no_treatment() -> None:
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=25_000,
        scan=scan_summary(),
    )
    assert result["feasible"] is True
    assert result["treatment_included"] is False
    assert result["goals"] == []
    assert "clear" in result["message"].lower()


def test_preview_budget_endpoint_uses_scan() -> None:
    client = TestClient(app)
    response = client.post(
        "/api/v1/recipe/preview-budget",
        json={
            "skin_type": "normal",
            "concerns": [],
            "budget_ngn": 26_000,
            "include_products": False,
            "scan": scan_summary(
                pores="high",
                t_zone=0.15,
                u_zone=0.05,
            ),
        },
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["scan_signals"]["pores_visible"] is True
    assert "acne" in payload["goals"]
    assert "pores" in payload["treatment_reason"].lower()


def test_preview_budget_endpoint() -> None:
    client = TestClient(app)
    response = client.post(
        "/api/v1/recipe/preview-budget",
        json={
            "skin_type": "combination",
            "concerns": ["hyperpigmentation"],
            "budget_ngn": 25_000,
            "include_products": False,
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["sample"] is True
    assert data["feasible"] is True
    assert data["minimum_viable_ngn"] == 15_630
    assert data["treatment_included"] is True
    assert data["products"] is None

    demo = client.post(
        "/api/v1/recipe/preview-budget",
        json={
            "skin_type": "combination",
            "concerns": ["hyperpigmentation"],
            "budget_ngn": 25_000,
            "include_products": True,
        },
    )
    assert demo.status_code == 200
    payload = demo.json()
    assert len(payload["products"]) == 4
    assert payload["totals"]["final_ngn"] == 22_005

def test_sensitivities_filter_the_catalog(monkeypatch) -> None:
    settings = get_settings()
    real = (
        Path(__file__).resolve().parents[1]
        / "app"
        / "data"
        / "products.json"
    )
    monkeypatch.setattr(settings, "catalog_path", real)
    load_catalog.cache_clear()

    result = select_routine(
        skin_type="normal",
        concerns=["hyperpigmentation"],
        budget_ngn=50_000,
        include_products=True,
        scan=scan_summary(pigment="mild", assessed=True),
        sensitivities=["retinoids", "salicylic_acid"],
    )
    assert result["feasible"] is True
    catalog = {product.id: product for product in load_catalog()}
    for line in result["products"]:
        product = catalog[line["id"]]
        text = " ".join(
            (*product.active_ingredients, product.inci.lower())
        )
        assert "retin" not in text
        assert "salicylic acid" not in text

    load_catalog.cache_clear()

def test_owned_brands_cover_slots_and_remove_their_cost() -> None:
    load_catalog.cache_clear()
    result = select_routine(
        skin_type="combination",
        concerns=[],
        brand_preferences=[
            {
                "brand": "Simple",
                "categories": ["CAT_CLEANSER", "CAT_MOISTURIZER"],
            },
            {
                "brand": "Nivea Sun",
                "categories": ["CAT_SUNSCREEN"],
            },
        ],
        budget_ngn=30_000,
        include_products=True,
        scan=scan_summary(pigment="none", assessed=True),
    )
    assert result["feasible"] is True
    assert result["minimum_viable_ngn"] == 0
    assert result["totals"]["discounted_ngn"] == 0
    assert all(
        line["price_source"] == "user_owned"
        for line in result["products"]
        if line["slot"] != "Targeted step"
    )
    assert any(
        "already own" in note.lower() for note in result["notes"]
    )


REAL_CATALOG = (
    Path(__file__).resolve().parents[1]
    / "app"
    / "data"
    / "products.json"
)


def use_real_catalog(monkeypatch) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "catalog_path", REAL_CATALOG)
    load_catalog.cache_clear()


def test_real_starter_at_5k_skips_sunscreen(monkeypatch) -> None:
    use_real_catalog(monkeypatch)
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=5_000,
        include_products=True,
    )
    assert result["feasible"] is True
    assert result["starter"] is True
    assert result["missing_slots"] == ["sunscreen"]
    assert {product["slot"] for product in result["products"]} == {
        "Cleanser",
        "Moisturizer",
    }
    assert result["total_ngn"] <= 5_000
    assert result["full_minimum_ngn"] == 9_945
    assert "Budget starter" in result["message"]
    assert "4,945" in result["message"]


def test_vaseline_only_for_dry_normal_sensitive(monkeypatch) -> None:
    use_real_catalog(monkeypatch)
    dry = select_routine(
        skin_type="dry",
        concerns=[],
        budget_ngn=5_000,
        include_products=True,
    )
    oily = select_routine(
        skin_type="oily",
        concerns=[],
        budget_ngn=5_000,
        include_products=True,
    )
    dry_brands = {product["brand"] for product in dry["products"]}
    oily_brands = {product["brand"] for product in oily["products"]}
    assert "Vaseline" in dry_brands
    assert "Vaseline" not in oily_brands
    for skin_type in ("normal", "sensitive"):
        result = select_routine(
            skin_type=skin_type,
            concerns=[],
            budget_ngn=5_000,
            include_products=True,
        )
        brands = {product["brand"] for product in result["products"]}
        assert "Vaseline" in brands
    for skin_type in ("combination",):
        result = select_routine(
            skin_type=skin_type,
            concerns=[],
            budget_ngn=5_000,
            include_products=True,
        )
        brands = {product["brand"] for product in result["products"]}
        assert "Vaseline" not in brands


def test_10k_normal_gets_a_full_routine_with_spf(monkeypatch) -> None:
    use_real_catalog(monkeypatch)
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=10_000,
        include_products=True,
    )
    assert result["feasible"] is True
    assert result["starter"] is False
    assert {product["slot"] for product in result["products"]} == {
        "Cleanser",
        "Moisturizer",
        "Sunscreen",
    }
    assert result["total_ngn"] <= 10_000
    sunscreen = next(
        product
        for product in result["products"]
        if product["slot"] == "Sunscreen"
    )
    assert sunscreen["brand"] == "NIVEA"
    assert sunscreen["vendor_type"] == "official_store"


def test_10k_oily_reports_small_gap_to_full(monkeypatch) -> None:
    use_real_catalog(monkeypatch)
    result = select_routine(
        skin_type="oily",
        concerns=[],
        budget_ngn=10_000,
        include_products=True,
    )
    assert result["feasible"] is True
    assert result["starter"] is True
    assert result["total_ngn"] == 4_000
    assert result["full_minimum_ngn"] == 10_605
    assert "605" in result["message"]


def test_high_budget_upgrades_products(monkeypatch) -> None:
    use_real_catalog(monkeypatch)
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=60_000,
        include_products=True,
    )
    assert result["feasible"] is True
    assert result["starter"] is False
    assert result["total_ngn"] > 35_000
    brands = {product["brand"] for product in result["products"]}
    assert "CeraVe" in brands
    assert "NIVEA" in brands
    assert "Dove" not in brands
    assert all(
        product["vendor_type"] == "official_store"
        for product in result["products"]
    )


def test_retired_sunscreen_sellers_are_not_selected(monkeypatch) -> None:
    use_real_catalog(monkeypatch)
    catalog = load_catalog()
    retired = {
        product.id
        for product in catalog
        if product.id in {"budget-estelin-spf50", "budget-disaar-spf50"}
    }
    assert retired == {"budget-estelin-spf50", "budget-disaar-spf50"}
    for product in catalog:
        if product.id in retired:
            assert product.in_stock is False


def test_15k_acne_gets_a_budget_serum(monkeypatch) -> None:
    use_real_catalog(monkeypatch)
    result = select_routine(
        skin_type="combination",
        concerns=["acne"],
        budget_ngn=15_000,
        include_products=True,
    )
    assert result["feasible"] is True
    assert result["starter"] is False
    assert result["treatment_included"] is True
    assert result["total_ngn"] <= 15_000
    treatment = next(
        product
        for product in result["products"]
        if product["slot"] == "Targeted step"
    )
    assert "Niacinamide" in treatment["name"] or "Salicylic" in treatment["name"]


def test_dry_skin_gets_hydration_serum_at_15k(monkeypatch) -> None:
    use_real_catalog(monkeypatch)
    result = select_routine(
        skin_type="dry",
        concerns=[],
        budget_ngn=15_000,
        include_products=True,
    )
    assert result["feasible"] is True
    assert result["treatment_included"] is True
    treatment = next(
        product
        for product in result["products"]
        if product["slot"] == "Targeted step"
    )
    assert "Hyaluronic" in treatment["name"]


def test_no_serum_without_a_matching_need(monkeypatch) -> None:
    use_real_catalog(monkeypatch)
    result = select_routine(
        skin_type="normal",
        concerns=[],
        budget_ngn=15_000,
        include_products=True,
    )
    assert result["feasible"] is True
    assert result["treatment_included"] is False


def test_preview_budget_endpoint_exposes_starter_fields() -> None:
    client = TestClient(app)
    response = client.post(
        "/api/v1/recipe/preview-budget",
        json={
            "skin_type": "combination",
            "concerns": [],
            "budget_ngn": 10_000,
            "include_products": True,
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["starter"] is True
    assert data["missing_slots"] == ["sunscreen"]
    assert data["full_minimum_ngn"] == 15_630
    assert data["feasible"] is True
    assert {product["slot"] for product in data["products"]} == {
        "Cleanser",
        "Moisturizer",
    }


def test_sensitive_skin_gets_barrier_serum_at_15k(monkeypatch) -> None:
    use_real_catalog(monkeypatch)
    result = select_routine(
        skin_type="sensitive",
        concerns=[],
        budget_ngn=15_000,
        include_products=True,
    )
    assert result["feasible"] is True
    assert result["starter"] is False
    assert result["treatment_included"] is True
    assert result["total_ngn"] <= 15_000
    treatment = next(
        product
        for product in result["products"]
        if product["slot"] == "Targeted step"
    )
    assert "Hyaluronic" in treatment["name"]
    assert "barrier" in result["treatment_reason"].lower()
