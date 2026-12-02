"""Fetch the MediaPipe face landmarker model at build time.

The 3.7 MB model is deliberately not committed. Render runs this before the
web service starts. Local development already has the file.
"""

from pathlib import Path
from urllib.request import urlretrieve

URL = (
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/"
    "face_landmarker/float16/1/face_landmarker.task"
)
DEST = Path(__file__).resolve().parents[1] / "api" / "models" / "face_landmarker.task"


def main() -> None:
    if DEST.exists() and DEST.stat().st_size > 1_000_000:
        print(f"model already present: {DEST}")
        return
    DEST.parent.mkdir(parents=True, exist_ok=True)
    print(f"downloading {URL}")
    urlretrieve(URL, DEST)
    print(f"saved {DEST} ({DEST.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
