"""Small Paystack client using the standard library only."""

from __future__ import annotations

import json
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

from ..config import get_settings

settings = get_settings()
BASE_URL = "https://api.paystack.co"


class PaystackError(Exception):
    pass


def _request(
    path: str,
    *,
    method: str = "GET",
    payload: dict[str, object] | None = None,
) -> dict[str, object]:
    secret = (settings.paystack_secret_key or "").strip()
    if not secret:
        raise PaystackError("Paystack is not configured.")

    body = json.dumps(payload).encode() if payload is not None else None
    request = Request(
        BASE_URL + path,
        data=body,
        method=method,
        headers={
            "Authorization": f"Bearer {secret}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            # Paystack's edge blocks Python's default urllib user agent.
            "User-Agent": "SkinRecipe/1.0 (+https://skinrecipe-fy.web.app)",
        },
    )
    try:
        with urlopen(request, timeout=20) as response:
            data = json.loads(response.read().decode())
    except HTTPError as error:
        try:
            detail = json.loads(error.read().decode())
            message = detail.get("message")
        except Exception:  # noqa: BLE001
            message = None
        raise PaystackError(message or "Paystack rejected the request.") from error
    except URLError as error:
        raise PaystackError("Paystack is unreachable.") from error

    if not data.get("status"):
        raise PaystackError(data.get("message") or "Paystack rejected the request.")
    return data.get("data") or {}


def initialize(
    *,
    email: str,
    amount_kobo: int,
    reference: str,
    callback_url: str,
    metadata: dict[str, object],
) -> dict[str, object]:
    return _request(
        "/transaction/initialize",
        method="POST",
        payload={
            "email": email,
            "amount": amount_kobo,
            "reference": reference,
            "callback_url": callback_url,
            "metadata": metadata,
        },
    )


def verify(reference: str) -> dict[str, object]:
    return _request(f"/transaction/verify/{quote(reference)}")
