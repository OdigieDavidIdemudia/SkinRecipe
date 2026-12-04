from api.app.services.engine.budget import select_routine
from api.app.services.scan.tone import band_for_ita


def test_ita_bands_are_broad_and_monotonic() -> None:
    assert band_for_ita(70) == "light"
    assert band_for_ita(41) == "light"
    assert band_for_ita(40.9) == "medium"
    assert band_for_ita(10) == "medium"
    assert band_for_ita(9.9) == "deep"
    assert band_for_ita(-45) == "deep"


def test_deep_tone_adds_pih_and_sunscreen_notes() -> None:
    result = select_routine(
        skin_type="combination",
        skin_tone="deep",
        concerns=["hyperpigmentation"],
        budget_ngn=40_000,
        include_products=True,
    )
    notes = " ".join(result["notes"]).lower()
    assert "post-blemish marks" in notes
    assert "dries clear" in notes


def test_light_tone_adds_gentle_redness_note() -> None:
    result = select_routine(
        skin_type="normal",
        skin_tone="light",
        concerns=["dullness"],
        budget_ngn=40_000,
    )
    notes = " ".join(result["notes"]).lower()
    assert "redness" in notes
    assert "post-blemish" not in notes
