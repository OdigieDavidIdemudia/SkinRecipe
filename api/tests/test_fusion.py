from fastapi.testclient import TestClient
import pytest

from api.app.main import app
from api.app.services.scan.errors import ScanError
from api.app.services.scan.fusion import fuse_views


def view_scan(
    *,
    texture: int = 82,
    pores: str = "low",
    t_zone: float = 0.08,
    u_zone: float = 0.06,
    pigment: str = "none",
    zones: list[str] | None = None,
    assessed: bool = True,
    side_light: bool = False,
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
            "affected_zones": zones or [],
            "pigment_assessed": assessed,
            "pigment_side_reliable": assessed and not side_light,
        },
        "lighting": {"side_light": side_light},
        "face_span": 0.27,
    }


def test_front_drives_t_zone_and_pigment() -> None:
    result = fuse_views(
        [
            {
                "pose": "front",
                "scan": view_scan(
                    pigment="mild",
                    zones=["forehead"],
                ),
            },
            {
                "pose": "left",
                "scan": view_scan(t_zone=0.115, u_zone=0.035),
            },
            {
                "pose": "right",
                "scan": view_scan(
                    pigment="mild",
                    zones=["left_cheek"],
                    assessed=False,
                    side_light=True,
                ),
            },
        ]
    )
    scan = result["scan"]
    assert scan["texture_score"] == 82
    assert scan["oiliness_zones"]["t_zone_shine_index"] == 0.08
    assert scan["hyperpigmentation_flags"]["severity"] == "mild"
    assert scan["hyperpigmentation_flags"]["affected_zones"] == ["forehead"]
    assert scan["hyperpigmentation_flags"]["pigment_assessed"] is True
    assert scan["lighting"]["side_light"] is False
    assert result["used_views"] == ["front", "left", "right"]


def test_side_views_fill_both_cheeks() -> None:
    result = fuse_views(
        [
            {
                "pose": "front",
                "scan": view_scan(assessed=True),
            },
            {
                "pose": "left",
                "scan": view_scan(
                    pigment="mild",
                    zones=["right_cheek", "forehead"],
                ),
            },
            {
                "pose": "right",
                "scan": view_scan(
                    pigment="mild",
                    zones=["left_cheek"],
                ),
            },
        ]
    )
    flags = result["scan"]["hyperpigmentation_flags"]
    assert flags["severity"] == "mild"
    assert flags["affected_zones"] == [
        "forehead",
        "left_cheek",
        "right_cheek",
    ]
    assert flags["pigment_assessed"] is True


def test_side_view_central_pigment_is_preserved() -> None:
    result = fuse_views(
        [
            {
                "pose": "front",
                "scan": view_scan(assessed=False, side_light=True),
            },
            {
                "pose": "left",
                "scan": view_scan(assessed=False, side_light=True),
            },
            {
                "pose": "right",
                "scan": view_scan(
                    pigment="mild",
                    zones=["nose"],
                ),
            },
        ]
    )
    flags = result["scan"]["hyperpigmentation_flags"]
    assert flags["severity"] == "mild"
    assert flags["affected_zones"] == ["nose"]
    assert flags["pigment_assessed"] is True
    assert flags["pigment_side_reliable"] is True


def test_front_does_not_claim_cheek_zones() -> None:
    result = fuse_views(
        [
            {
                "pose": "front",
                "scan": view_scan(
                    pigment="mild",
                    zones=["left_cheek", "right_cheek", "forehead"],
                ),
            },
        ]
    )
    flags = result["scan"]["hyperpigmentation_flags"]
    assert flags["severity"] == "mild"
    assert flags["affected_zones"] == ["forehead"]
    assert flags["pigment_side_reliable"] is True


def test_side_view_covers_its_cheek() -> None:
    result = fuse_views(
        [
            {
                "pose": "front",
                "scan": view_scan(
                    pigment="mild",
                    zones=["left_cheek", "right_cheek"],
                ),
            },
            {
                "pose": "left",
                "scan": view_scan(
                    pigment="mild",
                    zones=["right_cheek"],
                ),
            },
        ]
    )
    flags = result["scan"]["hyperpigmentation_flags"]
    assert flags["affected_zones"] == ["right_cheek"]
    assert flags["pigment_side_reliable"] is True


def test_far_cheek_from_a_side_view_is_ignored() -> None:
    result = fuse_views(
        [
            {
                "pose": "left",
                "scan": view_scan(
                    pigment="mild",
                    zones=["left_cheek", "right_cheek"],
                ),
            },
        ]
    )
    flags = result["scan"]["hyperpigmentation_flags"]
    assert flags["affected_zones"] == ["right_cheek"]


def test_no_assessed_view_withholds_pigment() -> None:
    result = fuse_views(
        [
            {
                "pose": "front",
                "scan": view_scan(
                    pigment="mild",
                    zones=["forehead"],
                    assessed=False,
                    side_light=True,
                ),
            },
            {
                "pose": "left",
                "scan": view_scan(
                    assessed=False,
                    side_light=True,
                ),
            },
        ]
    )
    flags = result["scan"]["hyperpigmentation_flags"]
    assert flags["pigment_assessed"] is False
    assert flags["severity"] == "none"
    assert flags["affected_zones"] == []
    assert result["scan"]["lighting"]["side_light"] is True
    assert any("not assessed" in note for note in result["basis"])


def test_single_side_view_leaves_the_other_cheek_unassessed() -> None:
    result = fuse_views(
        [
            {
                "pose": "front",
                "scan": view_scan(assessed=False, side_light=True),
            },
            {
                "pose": "left",
                "scan": view_scan(assessed=False, side_light=True),
            },
            {
                "pose": "right",
                "scan": view_scan(pigment="none"),
            },
        ]
    )
    flags = result["scan"]["hyperpigmentation_flags"]
    assert flags["pigment_assessed"] is True
    assert flags["pigment_coverage"] == {
        "complete": False,
        "unassessed_zones": ["right_cheek"],
    }


def test_assessed_front_covers_both_cheeks() -> None:
    result = fuse_views(
        [
            {
                "pose": "front",
                "scan": view_scan(pigment="none"),
            },
            {
                "pose": "left",
                "scan": view_scan(assessed=False, side_light=True),
            },
        ]
    )
    flags = result["scan"]["hyperpigmentation_flags"]
    assert flags["pigment_coverage"] == {
        "complete": True,
        "unassessed_zones": [],
    }


def test_both_side_views_complete_coverage() -> None:
    result = fuse_views(
        [
            {
                "pose": "front",
                "scan": view_scan(assessed=False, side_light=True),
            },
            {"pose": "left", "scan": view_scan(pigment="none")},
            {"pose": "right", "scan": view_scan(pigment="none")},
        ]
    )
    flags = result["scan"]["hyperpigmentation_flags"]
    assert flags["pigment_coverage"] == {
        "complete": True,
        "unassessed_zones": [],
    }


def test_no_assessed_view_reports_full_unassessed_coverage() -> None:
    result = fuse_views(
        [
            {
                "pose": "front",
                "scan": view_scan(assessed=False, side_light=True),
            },
        ]
    )
    coverage = result["scan"]["hyperpigmentation_flags"]["pigment_coverage"]
    assert coverage["complete"] is False
    assert set(coverage["unassessed_zones"]) == {
        "forehead",
        "left_cheek",
        "right_cheek",
        "nose",
        "chin",
    }


def test_fusion_requires_a_view() -> None:
    with pytest.raises(ScanError) as error:
        fuse_views([])
    assert error.value.code == "no_scan"


def test_fusion_endpoint_returns_coverage() -> None:
    client = TestClient(app)
    response = client.post(
        "/api/v1/scan/fuse",
        json={
            "views": [
                {
                    "pose": "front",
                    "scan": view_scan(assessed=False, side_light=True),
                },
                {
                    "pose": "left",
                    "scan": view_scan(assessed=False, side_light=True),
                },
                {
                    "pose": "right",
                    "scan": view_scan(pigment="none"),
                },
            ]
        },
    )
    assert response.status_code == 200
    flags = response.json()["scan"]["hyperpigmentation_flags"]
    assert flags["pigment_coverage"] == {
        "complete": False,
        "unassessed_zones": ["right_cheek"],
    }


def test_fusion_endpoint() -> None:
    client = TestClient(app)
    response = client.post(
        "/api/v1/scan/fuse",
        json={
            "views": [
                {
                    "pose": "front",
                    "scan": view_scan(
                        pigment="mild",
                        zones=["forehead"],
                    ),
                },
                {
                    "pose": "left",
                    "scan": view_scan(t_zone=0.12, u_zone=0.03),
                },
            ]
        },
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["scan"]["texture_score"] == 82
    assert payload["scan"]["hyperpigmentation_flags"]["severity"] == "mild"
    assert payload["used_views"] == ["front", "left"]
    assert payload["basis"]
