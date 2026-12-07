"""Render the home-screen icons for the installable web app.

Run: .venv\\Scripts\\python.exe scripts/make_app_icons.py
Writes web/public/icon-192.png, icon-512.png, icon-maskable-512.png and
apple-touch-icon.png (180).
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
MARK = ROOT / "Logo" / "skinrecipe-mark.png"
PUBLIC = ROOT / "web" / "public"
BONE = (247, 241, 231, 255)


def render(size: int, mark_share: float, name: str) -> None:
    canvas = Image.new("RGBA", (size, size), BONE)
    mark = Image.open(MARK).convert("RGBA")
    target = int(size * mark_share)
    mark.thumbnail((target, target), Image.LANCZOS)
    canvas.paste(mark, ((size - mark.width) // 2, (size - mark.height) // 2), mark)
    canvas.convert("RGB").save(PUBLIC / name, optimize=True)
    print("wrote", name)


render(192, 0.72, "icon-192.png")
render(512, 0.72, "icon-512.png")
# Maskable icons are cropped to a circle or squircle: keep the mark inside the
# central 60% safe zone.
render(512, 0.56, "icon-maskable-512.png")
render(180, 0.70, "apple-touch-icon.png")
