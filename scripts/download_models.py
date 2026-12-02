"""Download the MediaPipe face landmarker used by the scan pipeline."""

from pathlib import Path
from urllib.request import urlretrieve

URL = (
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/"
    "face_landmarker/float16/1/face_landmarker.task"
)
DEST = Path(__file__).resolve().parents[1] / "api" / "models" / "face_landmarker.task"


def main() -> None:
    DEST.parent.mkdir(parents=True, exist_ok=True)
    if DEST.exists():
        print(f"Model already present: {DEST}")
        return
    print(f"Downloading {URL}")
    urlretrieve(URL, DEST)
    print(f"Saved {DEST} ({DEST.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
