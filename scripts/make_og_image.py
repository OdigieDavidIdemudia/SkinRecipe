"""Render the 1200x630 link-preview image used by WhatsApp, Telegram and X.

Run: .venv\\Scripts\\python.exe scripts/make_og_image.py
Writes web/public/og-image.png.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
MARK = ROOT / "web" / "public" / "brand-mark.png"
OUT = ROOT / "web" / "public" / "og-image.png"

W, H = 1200, 630
BONE = "#F7F1E7"
INK = "#211A14"
INK_SOFT = "#4A3B2E"
SAFFRON = "#D99A1A"
ROSE_SOFT = "#F6E3E9"

FONT_DIR = Path("C:/Windows/Fonts")


def font(names, size):
    for name in names:
        path = FONT_DIR / name
        if path.exists():
            return ImageFont.truetype(str(path), size)
    return ImageFont.load_default(size)


serif_bold = ["georgiab.ttf", "timesbd.ttf"]
sans = ["segoeui.ttf", "arial.ttf"]
sans_bold = ["segoeuib.ttf", "arialbd.ttf"]

img = Image.new("RGB", (W, H), BONE)
draw = ImageDraw.Draw(img)

# Soft rose panel on the right with the mark on it.
draw.rectangle([780, 0, W, H], fill=ROSE_SOFT)
mark = Image.open(MARK).convert("RGBA")
mark.thumbnail((300, 300), Image.LANCZOS)
img.paste(mark, (990 - mark.width // 2, 315 - mark.height // 2), mark)

x = 80
draw.text((x, 92), "SkinRecipe", font=font(serif_bold, 40), fill=INK)
draw.rectangle([x, 160, x + 72, 165], fill=SAFFRON)

head = font(serif_bold, 74)
draw.text((x, 205), "Skin, read", font=head, fill=INK)
draw.text((x, 290), "in daylight.", font=head, fill=INK)

body = font(sans, 32)
draw.text((x, 410), "Free skin reading. A routine in naira,", font=body, fill=INK_SOFT)
draw.text((x, 452), "inside your budget.", font=body, fill=INK_SOFT)

draw.text((x, 540), "skinrecipe-fy.web.app", font=font(sans_bold, 26), fill="#8A5200")

img.save(OUT, optimize=True)
print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB)")
