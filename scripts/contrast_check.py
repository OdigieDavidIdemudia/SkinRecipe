"""Check proposed brand pairs against WCAG contrast floors.

Usage: python scripts/contrast_check.py
"""

from __future__ import annotations


def channel(value: int) -> float:
    srgb = value / 255
    return srgb / 12.92 if srgb <= 0.04045 else ((srgb + 0.055) / 1.055) ** 2.4


def luminance(hex_color: str) -> float:
    value = hex_color.lstrip("#")
    red, green, blue = (int(value[index : index + 2], 16) for index in (0, 2, 4))
    return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)


def ratio(foreground: str, background: str) -> float:
    light = max(luminance(foreground), luminance(background))
    dark = min(luminance(foreground), luminance(background))
    return (light + 0.05) / (dark + 0.05)


PAIRS = [
    # Light
    ("light ink / bone", "#211A14", "#F7F1E7", 4.5),
    ("light ink-soft / bone", "#4A3B2E", "#F7F1E7", 4.5),
    ("light muted / bone", "#6B5C4B", "#F7F1E7", 4.5),
    ("light muted / sand", "#6B5C4B", "#E9DFD0", 4.5),
    ("light accent-text / bone", "#8A5200", "#F7F1E7", 4.5),
    ("light accent-text / paper", "#8A5200", "#FFFCF7", 4.5),
    ("light accent-ink / saffron", "#211A14", "#D99A1A", 4.5),
    ("light accent-ink / saffron-hover", "#211A14", "#C4880F", 4.5),
    ("light ready / ready-soft", "#2F7A4F", "#E4F2E9", 4.5),
    ("light warning / warning-soft", "#8A4F00", "#F7E8CF", 4.5),
    ("light blocker / blocker-soft", "#A62B22", "#F7E3E0", 4.5),
    ("light border-strong / bone (UI)", "#8A735C", "#F7F1E7", 3.0),
    # Dark
    ("dark ink / espresso", "#F7F1E7", "#16110D", 4.5),
    ("dark ink-soft / espresso", "#D8C9B6", "#16110D", 4.5),
    ("dark muted / espresso", "#C9BCAE", "#16110D", 4.5),
    ("dark muted / sunken", "#C9BCAE", "#2A2119", 4.5),
    ("dark accent-text / espresso", "#F2C14E", "#16110D", 4.5),
    ("dark accent-ink / saffron", "#1A1208", "#F2C14E", 4.5),
    ("dark ready / ready-soft", "#6FCF97", "#122A1D", 4.5),
    ("dark warning / warning-soft", "#F2B84B", "#33260C", 4.5),
    ("dark blocker / blocker-soft", "#F08A82", "#351414", 4.5),
    ("dark border-strong / espresso (UI)", "#8A735C", "#16110D", 3.0),
]


def main() -> None:
    failures = 0
    for label, foreground, background, floor in PAIRS:
        value = ratio(foreground, background)
        status = "PASS" if value >= floor else "FAIL"
        if status == "FAIL":
            failures += 1
        print(f"{status:4} {value:5.2f}  floor {floor:.1f}  {label}")
    print(f"\n{len(PAIRS) - failures}/{len(PAIRS)} pairs pass")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
