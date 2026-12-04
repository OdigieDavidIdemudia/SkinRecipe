from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from api.app.auth import AuthUser, current_user
from api.app.config import get_settings
from api.app.main import app
from api.app.services import paystack, referrals
from api.app.services.entitlements import (
    get_recipe_by_reference,
    reset_memory,
)

settings = get_settings()


@pytest.fixture(autouse=True)
def clean_store():
    reset_memory()
    referrals.reset_referrals()
    app.dependency_overrides.pop(current_user, None)
    yield
    reset_memory()
    referrals.reset_referrals()
    app.dependency_overrides.pop(current_user, None)


def as_user(uid: str, email: str, *, verified: bool = True) -> None:
    app.dependency_overrides[current_user] = lambda: AuthUser(
        uid=uid, email=email, name="Test user", email_verified=verified
    )


def profile_payload(referral_code: str | None = None) -> dict[str, object]:
    payload = {
        "name": "Ada",
        "goals": ["clearer_skin"],
        "age_range": "25–34",
        "skin_type": "combination",
        "budget": "30000",
        "sensitivities": [],
        "irritation_triggers": [],
        "routine_baseline": "basic_cleanse_moisturize_no_spf",
        "sun_exposure": "mostly_indoors",
        "finish_preference": "dewy_hydrated_glow",
        "brand_preferences": [],
        "terms_version": settings.terms_version,
        "privacy_version": settings.privacy_version,
        "accepted": True,
    }
    if referral_code:
        payload["referral_code"] = referral_code
    return payload


def create_profile(
    client: TestClient,
    uid: str,
    email: str,
    *,
    referral_code: str | None = None,
    network: str | None = None,
) -> None:
    as_user(uid, email)
    headers = {}
    if network:
        headers = {
            "x-forwarded-for": f"10.0.0.{network}",
            "user-agent": f"qa-{network}",
        }
    response = client.put(
        "/api/v1/account/profile",
        json=profile_payload(referral_code),
        headers=headers,
    )
    assert response.status_code == 200, response.text


def complete_scan(client: TestClient, uid: str, email: str) -> None:
    as_user(uid, email)
    response = client.post(
        "/api/v1/account/scans",
        json={
            "scan_id": str(uuid4()),
            "scan": {
                "texture_score": 58,
                "pore_visibility": "moderate",
                "oiliness_zones": {
                    "t_zone_shine_index": 0.42,
                    "u_zone_shine_index": 0.21,
                },
            },
        },
    )
    assert response.status_code == 200, response.text


def referral_code_for(client: TestClient, uid: str, email: str) -> str:
    as_user(uid, email)
    response = client.get("/api/v1/referrals/me")
    assert response.status_code == 200, response.text
    return response.json()["code"]


def test_referral_is_created_and_qualified_after_a_scan() -> None:
    client = TestClient(app)
    create_profile(client, "referrer-1", "referrer1@example.com", network=1)
    code = referral_code_for(client, "referrer-1", "referrer1@example.com")
    assert len(code) == 7

    create_profile(
        client,
        "referred-1",
        "referred1@example.com",
        referral_code=code,
        network=2,
    )
    complete_scan(client, "referred-1", "referred1@example.com")

    as_user("referrer-1", "referrer1@example.com")
    summary = client.get("/api/v1/referrals/me").json()
    assert summary["qualified"] == 1
    assert summary["pending"] == 0
    assert summary["next_milestone"] == 2
    assert summary["rewards"] == []


def test_self_referral_is_blocked() -> None:
    client = TestClient(app)
    create_profile(client, "self-1", "self1@example.com", network=3)
    code = referral_code_for(client, "self-1", "self1@example.com")

    assert (
        referrals.apply_referral_code(
            firebase_uid="self-1",
            email="self1@example.com",
            code=code,
            ip_hash="ip",
            ua_hash="ua",
        )
        is False
    )


def test_two_referrals_unlock_the_first_milestone() -> None:
    client = TestClient(app)
    create_profile(client, "referrer-2", "referrer2@example.com", network=4)
    code = referral_code_for(client, "referrer-2", "referrer2@example.com")

    for index in (5, 6):
        uid = f"referred-{index}"
        email = f"referred{index}@example.com"
        create_profile(client, uid, email, referral_code=code, network=index)
        complete_scan(client, uid, email)

    as_user("referrer-2", "referrer2@example.com")
    summary = client.get("/api/v1/referrals/me").json()
    assert summary["qualified"] == 2
    milestone = next(
        item for item in summary["milestones"] if item["milestone"] == 2
    )
    assert milestone["reward"]["status"] == "READY_TO_CLAIM"

    claimed = client.post(
        "/api/v1/referrals/claim", json={"milestone": 2}
    )
    assert claimed.status_code == 200, claimed.text
    reward = claimed.json()["reward"]
    assert reward["status"] == "CLAIMED"
    assert reward["reward_type"] == "discount"
    assert reward["amount_ngn"] == 500


def test_claimed_discount_is_applied_to_checkout(
    monkeypatch,
) -> None:
    monkeypatch.setattr(settings, "promo_free_slots", 0)
    monkeypatch.setattr(settings, "paystack_secret_key", "sk_test_referral")
    monkeypatch.setattr(
        paystack,
        "initialize",
        lambda **_: {
            "authorization_url": "https://checkout.paystack.test/ref",
            "access_code": "access",
        },
    )

    client = TestClient(app)
    create_profile(client, "referrer-3", "referrer3@example.com", network=7)
    code = referral_code_for(client, "referrer-3", "referrer3@example.com")

    for index in (8, 9):
        uid = f"referred-{index}"
        email = f"referred{index}@example.com"
        create_profile(client, uid, email, referral_code=code, network=index)
        complete_scan(client, uid, email)

    as_user("referrer-3", "referrer3@example.com")
    client.post("/api/v1/referrals/claim", json={"milestone": 2})

    response = client.post(
        "/api/v1/payments/initialize",
        json={
            "budget_ngn": 30000,
            "skin_type": "combination",
            "concerns": ["hyperpigmentation"],
        },
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["status"] == "pending"
    assert "1,500" in data["message"]
    stored = get_recipe_by_reference(data["reference"])
    assert stored["amount_ngn"] == 1500


def test_admin_can_approve_and_void_a_referral() -> None:
    client = TestClient(app)
    create_profile(client, "referrer-5", "referrer5@example.com", network=20)
    code = referral_code_for(client, "referrer-5", "referrer5@example.com")
    create_profile(
        client,
        "referred-20",
        "referred20@example.com",
        referral_code=code,
        network=21,
    )

    as_user("admin-1", settings.admin_emails.split(",")[0])
    listed = client.get("/api/v1/admin/referrals")
    assert listed.status_code == 200, listed.text
    assert listed.json()["total"] == 1

    approved = client.post(
        "/api/v1/admin/referrals/referred-20/approve"
    )
    assert approved.status_code == 200, approved.text
    as_user("referrer-5", "referrer5@example.com")
    assert client.get("/api/v1/referrals/me").json()["qualified"] == 1

    as_user("admin-1", settings.admin_emails.split(",")[0])
    voided = client.post("/api/v1/admin/referrals/referred-20/void")
    assert voided.status_code == 200, voided.text
    as_user("referrer-5", "referrer5@example.com")
    assert client.get("/api/v1/referrals/me").json()["qualified"] == 0


def test_referred_friend_gets_ten_percent_off_first_paid_unlock(
    monkeypatch,
) -> None:
    monkeypatch.setattr(settings, "paystack_secret_key", "sk_test_friend")
    monkeypatch.setattr(
        paystack,
        "initialize",
        lambda **_: {
            "authorization_url": "https://checkout.paystack.test/friend",
            "access_code": "friend",
        },
    )
    monkeypatch.setattr(
        paystack,
        "verify",
        lambda ref: {
            "status": "success",
            "amount": 180_000,
            "currency": "NGN",
            "reference": ref,
        },
    )

    client = TestClient(app)
    create_profile(client, "referrer-6", "referrer6@example.com", network=30)
    code = referral_code_for(client, "referrer-6", "referrer6@example.com")
    create_profile(
        client,
        "referred-30",
        "referred30@example.com",
        referral_code=code,
        network=31,
    )
    complete_scan(client, "referred-30", "referred30@example.com")

    as_user("referred-30", "referred30@example.com")
    summary = client.get("/api/v1/referrals/me").json()
    assert summary["friend_discount_ngn"] == 200

    response = client.post(
        "/api/v1/payments/initialize",
        json={
            "budget_ngn": 30000,
            "skin_type": "combination",
            "concerns": ["hyperpigmentation"],
        },
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["status"] == "pending"
    assert "10% friend referral" in data["message"]
    assert get_recipe_by_reference(data["reference"])["amount_ngn"] == 1800

    verified = client.post(
        "/api/v1/payments/verify",
        json={"reference": data["reference"]},
    )
    assert verified.status_code == 200
    assert referrals.get_friend_discount("referred-30") is None


def test_free_reward_requires_verified_email_or_google(monkeypatch) -> None:
    client = TestClient(app)
    create_profile(client, "referrer-7", "referrer7@example.com", network=40)
    code = referral_code_for(client, "referrer-7", "referrer7@example.com")

    for index in range(41, 47):
        uid = f"referred-{index}"
        email = f"referred{index}@example.com"
        create_profile(client, uid, email, referral_code=code, network=index)
        complete_scan(client, uid, email)

    as_user("referrer-7", "referrer7@example.com", verified=False)
    denied = client.post(
        "/api/v1/referrals/claim", json={"milestone": 6}
    )
    assert denied.status_code == 403
    assert "Verify your email" in denied.json()["detail"]

    as_user("referrer-7", "referrer7@example.com", verified=True)
    allowed = client.post(
        "/api/v1/referrals/claim", json={"milestone": 6}
    )
    assert allowed.status_code == 200, allowed.text


def test_six_referrals_unlock_a_free_recipe(monkeypatch) -> None:
    monkeypatch.setattr(settings, "promo_free_slots", 0)
    client = TestClient(app)
    create_profile(client, "referrer-4", "referrer4@example.com", network=10)
    code = referral_code_for(client, "referrer-4", "referrer4@example.com")

    for index in range(11, 17):
        uid = f"referred-{index}"
        email = f"referred{index}@example.com"
        create_profile(client, uid, email, referral_code=code, network=index)
        complete_scan(client, uid, email)

    as_user("referrer-4", "referrer4@example.com")
    summary = client.get("/api/v1/referrals/me").json()
    assert summary["qualified"] == 6
    milestone = next(
        item for item in summary["milestones"] if item["milestone"] == 6
    )
    assert milestone["reward"]["vendor_discount_pct"] == 5

    claimed = client.post(
        "/api/v1/referrals/claim", json={"milestone": 6}
    ).json()
    assert claimed["reward"]["vendor_code"].startswith("SKIN6-")

    response = client.post(
        "/api/v1/payments/initialize",
        json={
            "budget_ngn": 30000,
            "skin_type": "combination",
            "concerns": ["hyperpigmentation"],
        },
    )
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "free"
    assert response.json()["message"].startswith("Your Ingredient Insider")
