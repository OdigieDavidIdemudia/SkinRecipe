import pytest
from fastapi.testclient import TestClient

from api.app.auth import AuthUser, current_user
from api.app.config import get_settings
from api.app.main import app
from api.app.services.entitlements import reset_memory

settings = get_settings()


@pytest.fixture(autouse=True)
def clean_store():
    reset_memory()
    app.dependency_overrides.pop(current_user, None)
    yield
    reset_memory()
    app.dependency_overrides.pop(current_user, None)


def as_user(uid: str = "account-user", email: str = "user@example.com") -> None:
    app.dependency_overrides[current_user] = lambda: AuthUser(
        uid=uid, email=email, name="Ada", email_verified=True
    )


def profile_payload(**overrides) -> dict[str, object]:
    payload = {
        "name": "Ada",
        "vibe": "girl",
        "goals": ["clearer_skin"],
        "age_range": "25–34",
        "skin_type": "combination",
        "budget": "30000",
        "sensitivities": ["fragrance"],
        "irritation_triggers": [],
        "routine_baseline": "water_or_bath_soap_only",
        "sun_exposure": "mostly_indoors",
        "finish_preference": "dewy_hydrated_glow",
        "brand_preferences": [
            {"brand": "Simple", "categories": ["CAT_CLEANSER"]}
        ],
        "terms_version": settings.terms_version,
        "privacy_version": settings.privacy_version,
        "accepted": True,
    }
    payload.update(overrides)
    return payload


def test_profile_requires_explicit_acceptance() -> None:
    as_user()
    client = TestClient(app)
    response = client.put(
        "/api/v1/account/profile",
        json=profile_payload(accepted=False),
    )
    assert response.status_code == 400


def test_stale_legal_version_is_rejected() -> None:
    as_user()
    client = TestClient(app)
    response = client.put(
        "/api/v1/account/profile",
        json=profile_payload(terms_version="2020-01-01"),
    )
    assert response.status_code == 409


def test_profile_is_saved_and_returned() -> None:
    as_user()
    client = TestClient(app)
    saved = client.put(
        "/api/v1/account/profile", json=profile_payload()
    )
    assert saved.status_code == 200
    data = saved.json()
    assert data["profile"]["name"] == "Ada"
    assert data["profile"]["vibe"] == "girl"
    assert data["profile"]["brand_preferences"][0]["brand"] == "Simple"
    assert data["terms_version"] == settings.terms_version
    assert data["terms_accepted_at"]

    fetched = client.get("/api/v1/account/profile")
    assert fetched.status_code == 200
    assert fetched.json()["profile"]["skin_type"] == "combination"


def test_skin_tone_can_be_corrected_after_a_scan() -> None:
    as_user()
    client = TestClient(app)
    assert (
        client.put(
            "/api/v1/account/profile", json=profile_payload()
        ).status_code
        == 200
    )

    saved = client.put(
        "/api/v1/account/tone", json={"skin_tone": "deep"}
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["skin_tone"] == "deep"

    profile = client.get("/api/v1/account/profile").json()
    assert profile["profile"]["skin_tone"] == "deep"


def test_under_18_is_rejected() -> None:
    as_user()
    client = TestClient(app)
    response = client.put(
        "/api/v1/account/profile",
        json=profile_payload(age_range="Under 18"),
    )
    assert response.status_code == 400

def test_recipe_history_and_delete() -> None:
    as_user()
    client = TestClient(app)
    from api.app.services.entitlements import create_recipe

    recipe_id = create_recipe(
        firebase_uid="account-user",
        email="user@example.com",
        guest_token=None,
        reference=None,
        status="free",
        amount_ngn=0,
        payload={"routine": {"products": []}},
    )
    listed = client.get("/api/v1/account/recipes")
    assert listed.status_code == 200
    assert len(listed.json()["recipes"]) == 1
    removed = client.delete(f"/api/v1/account/recipes/{recipe_id}")
    assert removed.status_code == 200
    assert client.get("/api/v1/account/recipes").json()["recipes"] == []


def test_scan_event_is_saved_for_admin_summary() -> None:
    as_user()
    client = TestClient(app)
    response = client.post(
        "/api/v1/account/scans",
        json={
            "scan_id": "11111111-1111-1111-1111-111111111111",
            "scan": {"texture_score": 72, "pore_visibility": "low"},
        },
    )
    assert response.status_code == 200
    from api.app.services import admin as admin_service

    assert admin_service.summary()["scans"] == 1


def test_admin_endpoints_require_allowlisted_email(monkeypatch) -> None:
    as_user()
    client = TestClient(app)
    assert client.get("/api/v1/admin/summary").status_code == 403

    monkeypatch.setattr(settings, "admin_emails", "user@example.com")
    assert client.get("/api/v1/admin/me").status_code == 200
    assert client.get("/api/v1/admin/summary").status_code == 200
