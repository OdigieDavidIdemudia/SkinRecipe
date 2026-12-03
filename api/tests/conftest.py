from pathlib import Path

import pytest

from api.app.config import get_settings
from api.app.services import referrals
from api.app.services.engine import budget

SAMPLE = (
    Path(__file__).resolve().parents[1]
    / "app"
    / "data"
    / "sample_products.json"
)


@pytest.fixture(autouse=True)
def sample_catalog(monkeypatch):
    """Keep deterministic fixture prices for the engine tests.

    The running app uses the real Open Beauty Facts catalogue; tests use the
    small sample catalogue so pricing/selection assertions stay stable.
    """
    settings = get_settings()
    monkeypatch.setattr(settings, "catalog_path", SAMPLE)
    budget.load_catalog.cache_clear()
    referrals.reset_referrals()
    yield
    referrals.reset_referrals()
    budget.load_catalog.cache_clear()
