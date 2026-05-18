"""Generate the TradeVan Windows .ico from the icon.svg design.

Translates webapp/public/icon.svg (viewBox 0 0 512 512) into Pillow
ImageDraw calls, renders at 4x for clean anti-aliasing, downsamples with
LANCZOS, and writes a multi-resolution `tradevan.ico` at the repo root.

Run:
    ./venv/bin/python scripts/make_icon.py
"""
import os

from PIL import Image, ImageDraw

# colors from icon.svg
NAVY = (11, 17, 32)        # #0b1120
SURFACE = (19, 28, 49)     # #131c31
BORDER = (42, 54, 80)      # #2a3650
GOLD = (242, 169, 59)      # #f2a93b

BASE = 512        # SVG viewBox size
SCALE = 4         # supersampling factor
S = BASE * SCALE  # 2048 px working canvas


def _s(*coords):
    """Scale a flat list of SVG coordinates to the working canvas."""
    return [c * SCALE for c in coords]


def _pts(pairs):
    """Scale a list of (x, y) pairs to the working canvas."""
    return [(x * SCALE, y * SCALE) for x, y in pairs]


def draw_logo():
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # full navy background  <rect width="512" height="512" fill="#0b1120"/>
    d.rectangle([0, 0, S, S], fill=NAVY)

    # inner rounded surface panel with subtle border
    # <rect x="40" y="40" width="432" height="432" rx="100" .../>
    d.rounded_rectangle(
        _s(40, 40, 472, 472),
        radius=100 * SCALE,
        fill=SURFACE,
        outline=BORDER,
        width=3 * SCALE,
    )

    # van body — tall cargo box + lower cabin at the front
    # M84 172 H300 L368 248 H432 V360 H84 Z (with stroke-width 14, round join)
    van = _pts([
        (84, 172), (300, 172), (368, 248),
        (432, 248), (432, 360), (84, 360),
    ])
    d.polygon(van, fill=GOLD)
    # emulate the rounded stroke around the body outline
    d.line(van + [van[0]], fill=GOLD, width=14 * SCALE, joint="curve")

    # cabin window  M312 250 L362 250 L344 214 L312 214 Z
    window = _pts([(312, 250), (362, 250), (344, 214), (312, 214)])
    d.polygon(window, fill=SURFACE)

    # trading line climbing across the cargo panel
    # M116 322 L172 256 L214 296 L286 206
    chart = _pts([(116, 322), (172, 256), (214, 296), (286, 206)])
    d.line(chart, fill=NAVY, width=26 * SCALE, joint="curve")

    # up arrowhead  M244 206 H286 V248
    arrow = _pts([(244, 206), (286, 206), (286, 248)])
    d.line(arrow, fill=NAVY, width=26 * SCALE, joint="curve")

    # round line caps / joins (Pillow lines have flat caps)
    for x, y in chart + arrow:
        r = 13 * SCALE
        d.ellipse([x - r, y - r, x + r, y + r], fill=NAVY)

    # wheels — dark tyre + gold hub
    for cx, cy in [(172, 362), (356, 362)]:
        rt = 54 * SCALE
        rh = 22 * SCALE
        d.ellipse(_s(cx - 54, cy - 54, cx + 54, cy + 54), fill=NAVY)
        d.ellipse([cx * SCALE - rt, cy * SCALE - rt,
                   cx * SCALE + rt, cy * SCALE + rt], fill=NAVY)
        d.ellipse([cx * SCALE - rh, cy * SCALE - rh,
                   cx * SCALE + rh, cy * SCALE + rh], fill=GOLD)

    return img


def main():
    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_path = os.path.join(repo_root, "tradevan.ico")

    master = draw_logo()
    sizes = [16, 32, 48, 64, 128, 256]
    frames = [master.resize((n, n), Image.LANCZOS) for n in sizes]

    frames[-1].save(
        out_path,
        format="ICO",
        sizes=[(n, n) for n in sizes],
        append_images=frames[:-1],
    )
    print(f"wrote {out_path}")


if __name__ == "__main__":
    main()
