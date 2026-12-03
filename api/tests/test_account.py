import pytest
from fastapi.testclient import TestClient

from api.app.auth import AuthUser, current_user
from api.app.main import app
from api.app.services.entitlements import reset_memory


@pytest.fixture(autouse=True)
def clean_store():
    reset_memory()
    app.dependency_overrides.pop(current_user, None)
    yield
    reset_memory()
    app.dependency_overrides.pop(current_user, None)


def as_user(uid: str = "account-user", email: str = "user@example.com") -> None:
    app.dependency_overrides[current_user] = lambda: AuthUser(
        uid=uid, email=email, name="Ada"
    )


def profile_payload(**overrides) -> dict[str, object]:
    payload = {
        "name": "Ada",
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
        "terms_version": "2026-12-03",
        "privacy_version": "2026-12-03",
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


def test_profile_is_saved_and_returned() -> None:
    as_user()
    client = TestClient(app)
    saved = client.put(
        "/api/v1/account/profile", json=profile_payload()
    )
    assert saved.status_code == 200
    data = saved.json()
    assert data["profile"]["name"] == "Ada"
    assert data["profile"]["brand_preferences"][0]["brand"] == "Simple"
    assert data["terms_version"] == "2026-12-03"
    assert data["terms_accepted_at"]

    fetched = client.get("/api/v1/account/profile")
    assert fetched.status_code == 200
    assert fetched.json()["profile"]["skin_type"] == "combination"


def test_under_18_is_rejected() -> None:
    as_user()
    client = TestClient(app)
    response = client.put(
        "/api/v1/account/profile",
        json=profile_payload(age_range="Under 18"),
    )
    assert response.status_code == 400
