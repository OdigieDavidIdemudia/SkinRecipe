from __future__ import annotations

import csv
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
FIELDS = [
    "file",
    "participant_id",
    "skin_tone",
    "lighting",
    "device",
    "makeup",
    "pose",
    "repeat_group",
    "label_texture",
    "label_pores",
    "label_pigment",
    "label_side",
    "label_lighting",
    "consent_ref",
    "notes",
]


def make_row(
    file: str,
    *,
    pose: str,
    group: str = "",
    texture: int = 70,
    pigment: str = "none",
    side: str = "none",
    consent: str = "C001",
) -> dict[str, str]:
    return {
        "file": file,
        "participant_id": "P01",
        "skin_tone": "deep",
        "lighting": "daylight-indirect",
        "device": "android-front",
        "makeup": "none",
        "pose": pose,
        "repeat_group": group,
        "label_texture": str(texture),
        "label_pores": "low",
        "label_pigment": pigment,
        "label_side": side,
        "label_lighting": "even",
        "consent_ref": consent,
        "notes": "",
    }


def run_validator(tmp_path: Path, rows: list[dict[str, str]]) -> subprocess.CompletedProcess[str]:
    images = tmp_path / "faces"
    images.mkdir()
    for row in rows:
        (images / row["file"]).write_bytes(b"x")

    manifest = tmp_path / "faces.csv"
    with manifest.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)

    return subprocess.run(
        [
            sys.executable,
            "-m",
            "api.tools.validate_calibration_set",
            "--images",
            str(images),
            "--manifest",
            str(manifest),
        ],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )


def valid_rows() -> list[dict[str, str]]:
    return [
        make_row("P01_front_r1.jpg", pose="front", group="P01_front", texture=72),
        make_row("P01_front_r2.jpg", pose="front", group="P01_front", texture=70),
        make_row("P01_front_r3.jpg", pose="front", group="P01_front", texture=71),
        make_row(
            "P01_left.jpg",
            pose="left",
            texture=68,
            pigment="mild",
            side="right_cheek",
        ),
        make_row(
            "P01_right.jpg",
            pose="right",
            texture=69,
            pigment="mild",
            side="left_cheek",
        ),
    ]


def test_valid_manifest(tmp_path: Path) -> None:
    result = run_validator(tmp_path, valid_rows())
    assert result.returncode == 0, result.stdout + result.stderr
    assert "Manifest is valid." in result.stdout


def test_missing_consent_is_rejected(tmp_path: Path) -> None:
    rows = valid_rows()
    rows[0]["consent_ref"] = ""
    result = run_validator(tmp_path, rows)
    assert result.returncode == 1
    assert "consent_ref is empty" in result.stdout


def test_pigment_without_a_side_is_rejected(tmp_path: Path) -> None:
    rows = valid_rows()
    rows[1]["label_side"] = "none"
    rows[1]["label_pigment"] = "mild"
    result = run_validator(tmp_path, rows)
    assert result.returncode == 1
    assert "label_side cannot be none" in result.stdout


def test_repeat_group_cannot_mix_lighting(tmp_path: Path) -> None:
    rows = valid_rows()
    rows[1]["lighting"] = "indoor-cool"
    result = run_validator(tmp_path, rows)
    assert result.returncode == 1
    assert "repeat_group P01_front mixes lighting" in result.stdout
