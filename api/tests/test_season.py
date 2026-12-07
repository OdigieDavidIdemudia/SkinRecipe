from datetime import date

from api.app.services.engine import budget
from api.app.services.engine.budget import current_season, select_routine


def test_harmattan_months():
    assert current_season(date(2026, 12, 4)) == "harmattan"
    assert current_season(date(2027, 2, 28)) == "harmattan"
    assert current_season(date(2026, 11, 1)) == "harmattan"
    assert current_season(date(2026, 3, 1)) is None
    assert current_season(date(2026, 7, 15)) is None


def test_harmattan_caps_actives_and_adds_notes(monkeypatch):
    monkeypatch.setattr(budget, "current_season", lambda today=None: "harmattan")
    result = select_routine(
        skin_type="oily",
        concerns=["acne"],
        budget_ngn=60_000,
        include_products=True,
    )
    assert result["season"] == "harmattan"
    assert result["season_notes"]
    assert result["max_weekly_active_frequency"] <= 2


def test_no_season_outside_harmattan(monkeypatch):
    monkeypatch.setattr(budget, "current_season", lambda today=None: None)
    result = select_routine(
        skin_type="oily",
        concerns=["acne"],
        budget_ngn=60_000,
        include_products=True,
    )
    assert result["season"] is None
    assert result["season_notes"] == []
