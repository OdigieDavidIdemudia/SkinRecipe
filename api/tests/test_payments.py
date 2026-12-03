import hashlib
import hmac
import json

import pytest
from fastapi.testclient import TestClient

from api.app.auth import AuthUser, current_user
from api.app.config import get_settings
from api.app.main import app
from api.app.services import paystack
from api.app.services.entitlements import get_recipe_by_reference, reset_memory

settings = get_settings()


@pytest.fixture(autouse=True)
def clean_store():
    reset_memory()
    app.dependency_overrides.pop(current_user, None)
    yield
    reset_memory()
    app.dependency_overrides.pop(current_user, None)


def payload(guest_token: str) -> dict[str, object]:
    return {
        "guest_token": guest_token,
        "budget_ngn": 25_000,
        "skin_type": "combination",
        "concerns": ["hyperpigmentation"],
    }


def as_user(uid: str, email: str) -> None:
    app.dependency_overrides[current_user] = lambda: AuthUser(
        uid=uid, email=email, name="Test user"
    )


def test_launch_promo_returns_a_free_recipe() -> None:
    client = TestClient(app)
    response = client.post(
        "/api/v1/payments/initialize",
        json=payload("guest-promo-0001"),
    )
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "free"
    assert data["recipe_id"]
    assert data["recipe"]["plan"]["am"]
    assert data["recipe"]["totals"]["due_today_ngn"] == 24_005


def test_promo_is_one_per_account_and_reports_remaining() -> None:
    client = TestClient(app)
    client.post(
        "/api/v1/payments/initialize",
        json=payload("guest-promo-0002"),
    )
    again = client.post(
        "/api/v1/payments/initialize",
        json=payload("guest-promo-0002"),
    )
    assert again.status_code == 503
    assert again.json()["detail"].startswith("Payments are not configured")
    status = client.get("/api/v1/payments/promo").json()
    assert status["total"] == 25
    assert status["claimed"] == 1
    assert status["remaining"] == 24


def test_promo_eligibility_is_per_account() -> None:
    client = TestClient(app)
    before = client.get("/api/v1/payments/promo/me")
    assert before.status_code == 200
    assert before.json()["eligible"] is True

    client.post(
        "/api/v1/payments/initialize",
        json=payload("guest-promo-0003"),
    )

    after = client.get("/api/v1/payments/promo/me").json()
    assert after["eligible"] is False
    assert after["remaining"] == 24


def test_recipe_lookup_is_owned_by_the_signed_in_user() -> None:
    client = TestClient(app)
    created = client.post(
        "/api/v1/payments/initialize",
        json=payload("guest-promo-0003"),
    ).json()
    recipe_id = created["recipe_id"]

    ok = client.get(f"/api/v1/payments/recipe/{recipe_id}")
    assert ok.status_code == 200
    assert ok.json()["recipe"]["plan"]["pm"]

    as_user("someone-else", "else@example.com")
    denied = client.get(f"/api/v1/payments/recipe/{recipe_id}")
    assert denied.status_code == 404


def test_payment_requires_sign_in_in_production(monkeypatch) -> None:
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "allow_insecure_auth", False)
    client = TestClient(app)
    response = client.post(
        "/api/v1/payments/initialize",
        json=payload("guest-promo-0004"),
    )
    assert response.status_code == 401


def test_unconfigured_payments_return_503(monkeypatch) -> None:
    monkeypatch.setattr(settings, "promo_free_slots", 0)
    monkeypatch.setattr(settings, "paystack_secret_key", None)
    monkeypatch.setattr(settings, "demo_unlock", False)
    client = TestClient(app)
    response = client.post(
        "/api/v1/payments/initialize",
        json=payload("guest-promo-0005"),
    )
    assert response.status_code == 503


def test_demo_unlock_returns_the_recipe(monkeypatch) -> None:
    monkeypatch.setattr(settings, "promo_free_slots", 0)
    monkeypatch.setattr(settings, "paystack_secret_key", None)
    monkeypatch.setattr(settings, "demo_unlock", True)
    client = TestClient(app)
    response = client.post(
        "/api/v1/payments/initialize",
        json=payload("guest-promo-0006"),
    )
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "demo"
    assert data["recipe"]["timeline"]["full_days"] == 84


def test_paystack_initialize_and_verify(monkeypatch) -> None:
    monkeypatch.setattr(settings, "promo_free_slots", 0)
    monkeypatch.setattr(settings, "paystack_secret_key", "sk_test_example")
    monkeypatch.setattr(settings, "demo_unlock", False)

    def fake_initialize(**kwargs):
        assert kwargs["amount_kobo"] == 200_000
        assert kwargs["reference"].startswith("SR-")
        return {
            "authorization_url": "https://checkout.paystack.com/test",
            "access_code": "access_test",
        }

    monkeypatch.setattr(paystack, "initialize", fake_initialize)
    client = TestClient(app)
    response = client.post(
        "/api/v1/payments/initialize",
        json=payload("guest-promo-0007"),
    )
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "pending"
    assert data["authorization_url"] == "https://checkout.paystack.com/test"
    reference = data["reference"]

    monkeypatch.setattr(
        paystack,
        "verify",
        lambda ref: {"status": "success", "amount": 200_000, "reference": ref},
    )
    verified = client.post(
        "/api/v1/payments/verify",
        json={"reference": reference},
    )
    assert verified.status_code == 200
    assert verified.json()["status"] == "paid"
    assert verified.json()["recipe"]["plan"]["am"]


def test_webhook_marks_a_paid_recipe(monkeypatch) -> None:
    secret = "sk_test_webhook"
    monkeypatch.setattr(settings, "promo_free_slots", 0)
    monkeypatch.setattr(settings, "paystack_secret_key", secret)
    monkeypatch.setattr(settings, "demo_unlock", False)
    monkeypatch.setattr(
        paystack,
        "initialize",
        lambda **kwargs: {
            "authorization_url": "https://checkout.paystack.com/test",
            "access_code": "access_test",
        },
    )
    client = TestClient(app)
    created = client.post(
        "/api/v1/payments/initialize",
        json=payload("guest-promo-0009"),
    ).json()

    raw = json.dumps(
        {
            "event": "charge.success",
            "data": {
                "reference": created["reference"],
                "amount": 200_000,
                "currency": "NGN",
            },
        }
    ).encode()
    signature = hmac.new(
        secret.encode(), raw, hashlib.sha512
    ).hexdigest()
    response = client.post(
        "/api/v1/payments/webhook",
        content=raw,
        headers={"x-paystack-signature": signature},
    )
    assert response.status_code == 200
    assert get_recipe_by_reference(created["reference"])["status"] == "paid"


def test_webhook_rejects_a_bad_signature(monkeypatch) -> None:
    monkeypatch.setattr(settings, "paystack_secret_key", "sk_test_webhook")
    client = TestClient(app)
    response = client.post(
        "/api/v1/payments/webhook",
        content=b'{"event":"charge.success"}',
        headers={"x-paystack-signature": "bad"},
    )
    assert response.status_code == 401


def test_verify_rejects_another_account(monkeypatch) -> None:
    monkeypatch.setattr(settings, "promo_free_slots", 0)
    monkeypatch.setattr(settings, "paystack_secret_key", "sk_test_example")
    monkeypatch.setattr(settings, "demo_unlock", False)
    monkeypatch.setattr(
        paystack,
        "initialize",
        lambda **kwargs: {
            "authorization_url": "https://checkout.paystack.com/test",
            "access_code": "access_test",
        },
    )
    client = TestClient(app)
    created = client.post(
        "/api/v1/payments/initialize",
        json=payload("guest-promo-0008"),
    ).json()

    as_user("another-account", "another@example.com")
    response = client.post(
        "/api/v1/payments/verify",
        json={"reference": created["reference"]},
    )
    assert response.status_code == 403
