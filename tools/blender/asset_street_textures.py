"""Paint the textures of the built street props with Pillow (no Blender, no downloads).

Run from the repository root before asset_street_build.py:
  uv run python tools/blender/asset_street_textures.py [--out .cache/street/textures]
Layouts (regions per texture) are in asset_street_specs.LAYOUTS. No brands, no legible words
except the international STOP and P; pictograms are drawn from simple shapes.
"""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))

from asset_street_specs import LAYOUTS, SIGNS, SignSpec  # noqa: E402

LOG = logging.getLogger("asset_street_textures")
DEFAULT_OUT = Path(".cache/street/textures")

Rgb = tuple[int, int, int]
Box = tuple[int, int, int, int]
# Pillow fill: RGB or RGBA bytes.
Fill = tuple[int, ...]


def smooth_noise(height: int, width: int, cell: int, seed: int) -> np.ndarray:
    """Value noise in 0..1, bicubic between random values every cell pixels."""
    rng = np.random.default_rng(seed)
    grid = rng.random((height // cell + 3, width // cell + 3))
    small = Image.fromarray((grid * 255).astype(np.uint8))
    big = small.resize(((width // cell + 3) * cell, (height // cell + 3) * cell), Image.BICUBIC)
    return np.asarray(big, np.float32)[cell : cell + height, cell : cell + width] / 255


def fill(
    image: Image.Image,
    box: Box,
    colour: Rgb,
    seed: int,
    grain: float = 0.08,
    cell: int = 24,
    streaks: float = 0.0,
) -> None:
    """Fill a region with a colour, modulated by soft noise and optional vertical streaks."""
    x0, y0, x1, y1 = box
    h, w = y1 - y0, x1 - x0
    tone = 1 + grain * (smooth_noise(h, w, cell, seed) - 0.5) * 2
    tone += grain * 0.5 * (smooth_noise(h, w, max(2, cell // 6), seed + 1) - 0.5)
    if streaks:
        rng = np.random.default_rng(seed + 2)
        columns = rng.random(w) ** 3 * streaks
        fade = np.linspace(0.2, 1.0, h)[:, None]
        tone -= columns[None, :] * fade
    pixels = np.clip(np.array(colour, np.float32)[None, None, :] * tone[..., None], 0, 255)
    alpha = np.full((h, w, 1), 255, np.float32)
    image.paste(
        Image.fromarray(np.concatenate([pixels, alpha], -1).astype(np.uint8), "RGBA"), (x0, y0)
    )


def grime(
    image: Image.Image, box: Box, seed: int, bottom: float = 0.25, strength: float = 0.35
) -> None:
    """Darken the lower share of a region (v down in the image: the bottom rows)."""
    x0, y0, x1, y1 = box
    region = np.asarray(image.crop(box), np.float32)
    h = y1 - y0
    ramp = np.clip((np.arange(h) / h - (1 - bottom)) / bottom, 0, 1)[:, None]
    noise = smooth_noise(h, x1 - x0, 12, seed)
    factor = 1 - strength * ramp * (0.6 + 0.4 * noise)
    region[..., :3] *= factor[..., None]
    image.paste(Image.fromarray(region.astype(np.uint8), "RGBA"), (x0, y0))


def font(size: int) -> ImageFont.FreeTypeFont:
    """Pillow's bundled Aileron (CC0) at a pixel size."""
    return ImageFont.load_default(size=size)


def text_centre(
    draw: ImageDraw.ImageDraw,
    centre: tuple[float, float],
    text: str,
    size: int,
    colour: Rgb,
    weight: int,
) -> None:
    """Draw bold-looking text centred on a point (stroke in the same colour widens it)."""
    face = font(size)
    left, top, right, bottom = draw.textbbox((0, 0), text, font=face, stroke_width=weight)
    x = centre[0] - (right - left) / 2 - left
    y = centre[1] - (bottom - top) / 2 - top
    draw.text((x, y), text, font=face, fill=colour, stroke_width=weight, stroke_fill=colour)


def dots(
    draw: ImageDraw.ImageDraw,
    box: Box,
    step: int,
    radius: float,
    colour: Fill,
    offset_rows: bool = True,
) -> None:
    """Grid of round dots inside a box (perforations, frit)."""
    x0, y0, x1, y1 = box
    for row, y in enumerate(range(y0 + step // 2, y1, step)):
        shift = step // 2 if offset_rows and row % 2 else 0
        for x in range(x0 + step // 2 + shift, x1, step):
            draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=colour)


# --- textures -----------------------------------------------------------------------------


def paint_bin_post() -> Image.Image:
    """Litter bin: green perforated body, dark inside, galvanised post."""
    edge, r = LAYOUTS["bin_post"]
    image = Image.new("RGBA", (edge, edge))
    green = (54, 86, 62)
    fill(image, r["body"], green, 11, grain=0.06)
    draw = ImageDraw.Draw(image)
    x0, y0, x1, y1 = r["body"]
    band = (x0, y0 + 30, x1, y1 - 34)
    dots(draw, band, 9, 2.2, (22, 30, 25, 255))
    draw.rectangle((x0, y0, x1, y0 + 10), fill=(70, 104, 78, 255))
    draw.rectangle((x0, y1 - 8, x1, y1), fill=(44, 70, 50, 255))
    grime(image, r["body"], 12, bottom=0.3, strength=0.3)
    fill(image, r["inner"], (34, 33, 30), 13, grain=0.15)
    fill(image, r["metal"], (148, 150, 148), 14, grain=0.08, streaks=0.15)
    return image


def paint_bins(name: str) -> Image.Image:
    """Wheelie bin and 1100 l container: light grey plastic for the instance tint."""
    edge, r = LAYOUTS[name]
    image = Image.new("RGBA", (edge, edge))
    fill(image, r["body"], (206, 206, 200), 21, grain=0.05)
    draw = ImageDraw.Draw(image)
    x0, y0, x1, y1 = r["body"]
    step = (x1 - x0) // 8
    for x in range(x0 + step // 2, x1, step):
        draw.rectangle((x - 2, y0, x + 2, y1), fill=(178, 178, 172, 255))
        draw.rectangle((x + 3, y0, x + 4, y1), fill=(222, 222, 216, 255))
    draw.rectangle((x0, y0, x1, y0 + (y1 - y0) // 10), fill=(196, 196, 190, 255))
    grime(image, r["body"], 22, bottom=0.35, strength=0.35)
    fill(image, r["lid"], (214, 214, 208), 23, grain=0.04)
    lx0, ly0, lx1, ly1 = r["lid"]
    draw.rectangle((lx0, ly1 - (ly1 - ly0) // 6, lx1, ly1), fill=(190, 190, 184, 255))
    fill(image, r["wheel"], (26, 26, 26), 24, grain=0.1)
    wx0, wy0, wx1, wy1 = r["wheel"]
    cx, cy, rad = (wx0 + wx1) / 2, (wy0 + wy1) / 2, (wx1 - wx0) * 0.22
    draw.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=(92, 92, 90, 255))
    fill(image, r["metal"], (122, 122, 120), 25, grain=0.1)
    return image


def pictogram(
    draw: ImageDraw.ImageDraw, kind: str, centre: tuple[float, float], size: float, colour: Fill
) -> None:
    """Recycling pictograms: paper stack, bottle and can, bottle."""
    cx, cy = centre
    s = size
    if kind == "paper":
        for i in range(3):
            o = i * s * 0.12
            draw.rectangle(
                (cx - s * 0.35 + o, cy - s * 0.42 + o, cx + s * 0.2 + o, cy + s * 0.3 + o),
                outline=colour,
                width=max(2, int(s * 0.07)),
            )
        for k in range(3):
            y = cy - s * 0.05 + k * s * 0.13
            draw.line((cx - s * 0.05, y, cx + s * 0.3, y), fill=colour, width=max(2, int(s * 0.05)))
    elif kind == "packaging":
        draw.rounded_rectangle(
            (cx - s * 0.42, cy - s * 0.1, cx - s * 0.08, cy + s * 0.45),
            radius=s * 0.08,
            fill=colour,
        )
        draw.rectangle((cx - s * 0.32, cy - s * 0.32, cx - s * 0.18, cy - s * 0.1), fill=colour)
        draw.rounded_rectangle(
            (cx + s * 0.05, cy - s * 0.15, cx + s * 0.42, cy + s * 0.45),
            radius=s * 0.05,
            fill=colour,
        )
    else:
        draw.rounded_rectangle(
            (cx - s * 0.2, cy - s * 0.12, cx + s * 0.2, cy + s * 0.46), radius=s * 0.1, fill=colour
        )
        draw.polygon(
            [
                (cx - s * 0.2, cy - s * 0.06),
                (cx - s * 0.07, cy - s * 0.3),
                (cx + s * 0.07, cy - s * 0.3),
                (cx + s * 0.2, cy - s * 0.06),
            ],
            fill=colour,
        )
        draw.rectangle((cx - s * 0.07, cy - s * 0.46, cx + s * 0.07, cy - s * 0.28), fill=colour)


def paint_ecoponto() -> Image.Image:
    """Recycling bells in blue, yellow and green with pictogram panels and openings."""
    edge, r = LAYOUTS["ecoponto"]
    image = Image.new("RGBA", (edge, edge))
    colours = {"paper": (34, 92, 168), "packaging": (232, 186, 38), "glass": (40, 122, 64)}
    for n, (kind, colour) in enumerate(colours.items()):
        box = r[kind]
        fill(image, box, colour, 31 + n, grain=0.07, streaks=0.12)
        draw = ImageDraw.Draw(image)
        x0, y0, x1, y1 = box
        h = y1 - y0
        # Front of the bell is u = 0.5; the band runs bottom (row y1) to top (row y0).
        cx = (x0 + x1) / 2
        panel = (cx - h * 0.3, y0 + h * 0.3, cx + h * 0.3, y0 + h * 0.82)
        draw.rounded_rectangle(panel, radius=h * 0.06, fill=(240, 240, 236, 255))
        pictogram(draw, kind, (cx, (panel[1] + panel[3]) / 2), h * 0.44, colour + (255,))
        slot = (cx - h * 0.22, y0 + h * 0.12, cx + h * 0.22, y0 + h * 0.22)
        if kind == "paper":
            draw.rounded_rectangle(slot, radius=h * 0.03, fill=(18, 18, 20, 255))
        else:
            draw.ellipse(
                (cx - h * 0.1, y0 + h * 0.08, cx + h * 0.1, y0 + h * 0.26), fill=(18, 18, 20, 255)
            )
        draw.rectangle((x0, y1 - h * 0.06, x1, y1), fill=tuple(int(c * 0.7) for c in colour))
        grime(image, box, 35 + n, bottom=0.35, strength=0.3)
    fill(image, r["knob"], (90, 92, 92), 38, grain=0.1)
    fill(image, r["pad"], (152, 149, 142), 39, grain=0.12, cell=16)
    return image


def sign_face(sign: SignSpec, size: int) -> Image.Image:
    """Draw the face of one sign into a square of size pixels (y down)."""
    s = size
    image = Image.new("RGBA", (s, s), (255, 255, 255, 255))
    draw = ImageDraw.Draw(image)
    red, white, blue = (196, 30, 38, 255), (246, 246, 242, 255), (24, 82, 170, 255)

    def poly(points: list[tuple[float, float]], inset: float) -> list[tuple[float, float]]:
        cx = sum(p[0] for p in points) / len(points)
        cy = sum(p[1] for p in points) / len(points)
        return [((x - cx) * (1 - inset) + cx, (y - cy) * (1 - inset) + cy) for x, y in points]

    outline = [(u * s, (1 - v) * s) for u, v in sign.outline]
    if sign.name == "sign_stop":
        draw.rectangle((0, 0, s, s), fill=red)
        draw.polygon(poly(outline, 0.0), fill=white)
        draw.polygon(poly(outline, 0.07), fill=red)
        text_centre(draw, (s / 2, s / 2), "STOP", int(s * 0.27), white[:3], int(s * 0.012))
    elif sign.name == "sign_yield":
        draw.rectangle((0, 0, s, s), fill=red)
        draw.polygon(outline, fill=red)
        draw.polygon(poly(outline, 0.36), fill=white)
    elif sign.name == "sign_no_entry":
        draw.rectangle((0, 0, s, s), fill=red)
        draw.ellipse((0, 0, s, s), fill=red)
        draw.rectangle((s * 0.16, s * 0.41, s * 0.84, s * 0.59), fill=white)
    else:
        draw.rectangle((0, 0, s, s), fill=blue)
        m = s * 0.035
        draw.rounded_rectangle(
            (m, m, s - m, s - m), radius=s * 0.06, outline=white, width=max(2, int(s * 0.018))
        )
        if sign.name == "sign_one_way":
            draw.rectangle((s * 0.43, s * 0.42, s * 0.57, s * 0.82), fill=white)
            draw.polygon(
                [(s * 0.25, s * 0.46), (s * 0.5, s * 0.16), (s * 0.75, s * 0.46)], fill=white
            )
        elif sign.name == "sign_parking":
            text_centre(draw, (s / 2, s * 0.5), "P", int(s * 0.7), white[:3], int(s * 0.015))
        elif sign.name == "sign_pedestrian_zone":
            walker(draw, (s * 0.4, s * 0.5), s * 0.55, white)
            walker(draw, (s * 0.63, s * 0.6), s * 0.36, white)
        elif sign.name == "sign_bus_stop":
            bus(draw, (s * 0.5, s * 0.5), s * 0.62, white, blue)
    return image


def walker(
    draw: ImageDraw.ImageDraw, centre: tuple[float, float], height: float, colour: Fill
) -> None:
    """Simple walking figure: head, torso, two legs and arms; height in pixels."""
    cx, cy = centre
    h = height
    w = max(3, int(h * 0.09))
    head = h * 0.09
    top = cy - h / 2
    draw.ellipse((cx - head, top, cx + head, top + 2 * head), fill=colour)
    hip = (cx, top + h * 0.58)
    neck = (cx + h * 0.01, top + h * 0.22)
    draw.line([neck, hip], fill=colour, width=int(w * 1.4))
    draw.line([hip, (cx - h * 0.16, cy + h / 2)], fill=colour, width=w)
    draw.line(
        [hip, (cx + h * 0.06, top + h * 0.78), (cx + h * 0.2, cy + h / 2)], fill=colour, width=w
    )
    draw.line([(cx, top + h * 0.28), (cx - h * 0.15, top + h * 0.5)], fill=colour, width=w)
    draw.line([(cx, top + h * 0.28), (cx + h * 0.14, top + h * 0.46)], fill=colour, width=w)


def bus(
    draw: ImageDraw.ImageDraw, centre: tuple[float, float], width: float, colour: Fill, back: Fill
) -> None:
    """Bus pictogram seen from the front: body, windscreen, lights, wheels."""
    cx, cy = centre
    w = width
    h = w * 1.05
    body = (cx - w / 2, cy - h / 2, cx + w / 2, cy + h * 0.38)
    draw.rounded_rectangle(body, radius=w * 0.1, fill=colour)
    draw.rounded_rectangle(
        (cx - w * 0.4, cy - h * 0.4, cx + w * 0.4, cy + h * 0.02), radius=w * 0.05, fill=back
    )
    for side in (-1, 1):
        lx = cx + side * w * 0.32
        draw.ellipse((lx - w * 0.06, cy + h * 0.14, lx + w * 0.06, cy + h * 0.26), fill=back)
        draw.rectangle((lx - w * 0.07, cy + h * 0.38, lx + w * 0.07, cy + h * 0.5), fill=colour)


def paint_sign(sign: SignSpec) -> Image.Image:
    """Sign texture: face, grey back and galvanised pole."""
    edge, r = LAYOUTS["sign"]
    image = Image.new("RGBA", (edge, edge), (160, 162, 160, 255))
    x0, y0, x1, y1 = r["face"]
    face = sign_face(sign, x1 - x0)
    image.paste(face, (x0, y0))
    fill(image, (0, y0, x0, y1), (160, 162, 160), 41, grain=0.05)
    fill(image, (x1, y0, edge, y1), (160, 162, 160), 42, grain=0.05)
    fill(image, r["back"], (150, 152, 150), 43, grain=0.08)
    fill(image, r["pole"], (166, 168, 166), 44, grain=0.06, streaks=0.1)
    return image


def paint_bus_shelter() -> Image.Image:
    """Shelter: glass with frit (alpha), roof, frame, bench, route map, bus plaque, plinth."""
    edge, r = LAYOUTS["bus_shelter"]
    image = Image.new("RGBA", (edge, edge), (0, 0, 0, 255))
    draw = ImageDraw.Draw(image)
    x0, y0, x1, y1 = r["glass"]
    draw.rectangle((x0, y0, x1, y1), fill=(176, 190, 196, 0))
    frame = (58, 60, 64, 255)
    border = 7
    draw.rectangle((x0, y0, x1, y0 + border), fill=frame)
    draw.rectangle((x0, y1 - border, x1, y1), fill=frame)
    draw.rectangle((x0, y0, x0 + border, y1), fill=frame)
    draw.rectangle((x1 - border, y0, x1, y1), fill=frame)
    h = y1 - y0
    # Bird-safety frit: a band of dots at eye height and a solid strip near the top.
    dots(
        draw,
        (x0 + border, y0 + int(h * 0.36), x1 - border, y0 + int(h * 0.46)),
        10,
        2.6,
        (236, 238, 236, 255),
    )
    draw.rectangle(
        (x0 + border, y0 + int(h * 0.07), x1 - border, y0 + int(h * 0.13)),
        fill=(226, 228, 226, 255),
    )
    fill(image, r["roof"], (72, 74, 78), 51, grain=0.06)
    rx0, ry0, rx1, ry1 = r["roof"]
    for x in range(rx0, rx1, 32):
        draw.line((x, ry0, x, ry1), fill=(58, 60, 64, 255), width=2)
    fill(image, r["frame"], (56, 58, 62), 52, grain=0.05)
    fill(image, r["bench"], (150, 152, 154), 53, grain=0.05)
    dots(draw, r["bench"], 8, 1.8, (96, 98, 100, 255))
    mx0, my0, mx1, my1 = r["map"]
    draw.rectangle((mx0, my0, mx1, my1), fill=(240, 240, 234, 255))
    draw.rectangle((mx0, my0, mx1, my0 + 30), fill=(24, 70, 150, 255))
    for gx in range(mx0 + 16, mx1, 24):
        draw.line((gx, my0 + 40, gx, my1 - 10), fill=(220, 222, 214, 255))
    for gy in range(my0 + 40, my1, 24):
        draw.line((mx0 + 10, gy, mx1 - 10, gy), fill=(220, 222, 214, 255))
    lines = [
        ((200, 50, 50), [(0.1, 0.25), (0.35, 0.3), (0.5, 0.5), (0.9, 0.55)]),
        ((40, 110, 190), [(0.15, 0.8), (0.4, 0.62), (0.5, 0.5), (0.7, 0.25), (0.9, 0.2)]),
        ((60, 150, 70), [(0.1, 0.55), (0.5, 0.5), (0.6, 0.85), (0.85, 0.9)]),
    ]
    for colour, points in lines:
        path = [
            (mx0 + 10 + u * (mx1 - mx0 - 20), my0 + 40 + v * (my1 - my0 - 50)) for u, v in points
        ]
        draw.line(path, fill=colour + (255,), width=6, joint="curve")
        for p in path:
            draw.ellipse(
                (p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5),
                fill=(255, 255, 255, 255),
                outline=colour + (255,),
                width=2,
            )
    px0, py0, px1, py1 = r["plaque"]
    draw.rectangle((px0, py0, px1, py1), fill=(24, 82, 170, 255))
    bus(
        draw,
        ((px0 + px1) / 2, (py0 + py1) / 2),
        (py1 - py0) * 0.62,
        (246, 246, 242, 255),
        (24, 82, 170, 255),
    )
    fill(image, r["plinth"], (150, 148, 142), 54, grain=0.12, cell=16)
    return image


def paint_kiosk() -> Image.Image:
    """Kiosk: panelled green walls, two serving windows, zinc roof, striped awning."""
    edge, r = LAYOUTS["kiosk"]
    image = Image.new("RGBA", (edge, edge))
    green, light, dark = (38, 84, 58), (62, 112, 82), (24, 56, 38)
    fill(image, r["wall"], green, 61, grain=0.05)
    draw = ImageDraw.Draw(image)
    x0, y0, x1, y1 = r["wall"]
    # Two raised panels with light upper and dark lower edges.
    for top, bottom in ((y0 + 14, y0 + 110), (y0 + 130, y1 - 14)):
        draw.rectangle((x0 + 18, top, x1 - 18, bottom), outline=light, width=5)
        draw.line((x0 + 22, bottom - 2, x1 - 22, bottom - 2), fill=dark, width=4)
        draw.line((x1 - 20, top + 4, x1 - 20, bottom - 2), fill=dark, width=4)
    for key, inside in (("window_ice", "ice"), ("window_news", "news")):
        wx0, wy0, wx1, wy1 = r[key]
        fill(image, r[key], green, 62, grain=0.04)
        glass = (wx0 + 10, wy0 + 14, wx1 - 10, wy1 - 70)
        draw.rectangle(glass, fill=(40, 50, 54, 255))
        gx0, gy0, gx1, gy1 = glass
        if inside == "ice":
            draw.rectangle((gx0 + 8, gy0 + 10, gx1 - 8, gy1 - 10), fill=(250, 232, 206, 255))
            cx = (gx0 + gx1) / 2
            cone_top = gy0 + (gy1 - gy0) * 0.55
            draw.polygon(
                [(cx - 26, cone_top), (cx + 26, cone_top), (cx, gy1 - 18)], fill=(214, 160, 92, 255)
            )
            for k in range(4):
                draw.line(
                    (cx - 22 + k * 12, cone_top, cx - 4 + k * 6, gy1 - 30),
                    fill=(176, 120, 60, 255),
                    width=2,
                )
            for dx, dy, colour in (
                (-14, -18, (240, 150, 170)),
                (14, -18, (150, 214, 170)),
                (0, -40, (120, 76, 50)),
            ):
                draw.ellipse(
                    (cx + dx - 20, cone_top + dy - 20, cx + dx + 20, cone_top + dy + 20),
                    fill=colour + (255,),
                )
        else:
            for row in range(4):
                y = gy0 + 12 + row * ((gy1 - gy0 - 20) // 4)
                draw.rectangle((gx0 + 6, y + 30, gx1 - 6, y + 34), fill=(120, 96, 70, 255))
                for col in range(4):
                    cx0 = gx0 + 10 + col * ((gx1 - gx0 - 16) // 4)
                    tone = [
                        (200, 60, 60),
                        (230, 200, 80),
                        (70, 120, 190),
                        (230, 230, 225),
                        (90, 160, 110),
                    ][(row * 3 + col) % 5]
                    draw.rectangle((cx0, y + 4, cx0 + 20, y + 30), fill=tone + (255,))
                    draw.rectangle((cx0 + 3, y + 8, cx0 + 17, y + 12), fill=(250, 250, 250, 255))
        draw.rectangle((wx0 + 6, wy1 - 64, wx1 - 6, wy1 - 8), outline=light, width=4)
    fill(image, r["roof"], (106, 124, 118), 63, grain=0.06, streaks=0.08)
    rx0, ry0, rx1, ry1 = r["roof"]
    for x in range(rx0 + 8, rx1, 32):
        draw.line((x, ry0, x, ry1), fill=(140, 156, 150, 255), width=3)
    ax0, ay0, ax1, ay1 = r["awning"]
    for k, x in enumerate(range(ax0, ax1, 32)):
        colour = (196, 46, 44) if k % 2 == 0 else (240, 236, 226)
        fill(image, (x, ay0, min(ax1, x + 32), ay1), colour, 64 + k, grain=0.04)
    fill(image, r["plinth"], (72, 72, 74), 70, grain=0.14, cell=12)
    px0, py0, px1, py1 = r["plinth"]
    for y in range(py0, py1, 32):
        draw.line((px0, y, px1, y), fill=(52, 52, 54, 255), width=2)
    fill(image, r["gold"], (188, 150, 62), 71, grain=0.12)
    fill(image, r["counter"], (128, 88, 54), 72, grain=0.1, cell=8)
    return image


def paint_agave() -> Image.Image:
    """Agave leaf: pale glaucous base, darker tip, light margins with teeth, brown end spine."""
    edge, r = LAYOUTS["agave"]
    x0, y0, x1, y1 = r["leaf"]
    w, h = x1 - x0, y1 - y0
    v = 1 - (np.arange(h) / (h - 1))[:, None]  # 0 at the base (bottom row), 1 at the tip
    u = (np.arange(w) / (w - 1))[None, :]
    base = np.array([150, 172, 146], np.float32)
    tip = np.array([74, 104, 98], np.float32)
    colour = base * (1 - v[..., None] ** 0.7) + tip * v[..., None] ** 0.7
    edge_band = np.clip(1 - np.minimum(u, 1 - u) / 0.09, 0, 1)
    margin = np.array([196, 190, 132], np.float32)
    colour = colour * (1 - 0.55 * edge_band[..., None]) + margin * 0.55 * edge_band[..., None]
    rib = np.exp(-(((u - 0.5) / 0.04) ** 2))
    colour *= (1 + 0.06 * rib)[..., None]
    colour *= (0.93 + 0.14 * smooth_noise(h, w, 16, 81))[..., None]
    spine = (v > 0.965) & (np.abs(u - 0.5) < 0.05 + 2.0 * (v - 0.965))
    colour[np.broadcast_to(spine, colour.shape[:2])] = (64, 46, 30)
    rgba = np.concatenate([np.clip(colour, 0, 255), np.full((h, w, 1), 255, np.float32)], -1)
    image = Image.new("RGBA", (edge, edge))
    image.paste(Image.fromarray(rgba.astype(np.uint8), "RGBA"), (x0, y0))
    draw = ImageDraw.Draw(image)
    for k in range(1, 14):
        y = y0 + int(h * k / 14)
        for x in (x0 + 1, x1 - 2):
            draw.rectangle((x, y, x + 1, y + 1), fill=(84, 62, 38, 255))
    return image


def paint_bench_street() -> Image.Image:
    """Oiled wooden slats with long grain along u, dark green cast iron."""
    edge, r = LAYOUTS["bench_street"]
    image = Image.new("RGBA", (edge, edge))
    x0, y0, x1, y1 = r["wood"]
    w, h = x1 - x0, y1 - y0
    rng = np.random.default_rng(91)
    streaks = rng.random((h // 2, 12))
    stretched = Image.fromarray((streaks * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    grain = np.asarray(stretched, np.float32) / 255
    rings = np.sin(np.arange(h)[:, None] * 0.9 + grain * 9)
    tone = 0.8 + 0.12 * grain + 0.05 * rings + 0.08 * (smooth_noise(h, w, 64, 93) - 0.5)
    for y in range(0, h, h // 4):
        tone[y : y + 2] *= 0.7
    wood = np.array([156, 104, 64], np.float32)[None, None, :] * tone[..., None]
    rgba = np.concatenate([np.clip(wood, 0, 255), np.full((h, w, 1), 255, np.float32)], -1)
    image.paste(Image.fromarray(rgba.astype(np.uint8), "RGBA"), (x0, y0))
    fill(image, r["iron"], (36, 48, 42), 94, grain=0.12, cell=10)
    return image


def save(image: Image.Image, path: Path, alpha: bool) -> None:
    """Write PNG; opaque textures drop their alpha channel."""
    path.parent.mkdir(parents=True, exist_ok=True)
    (image if alpha else image.convert("RGB")).save(path, optimize=True)
    LOG.info("wrote %s", path.as_posix())


def main() -> None:
    """Paint every texture of the built props."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    out = args.out
    save(paint_bin_post(), out / "bin_post.png", False)
    save(paint_bins("wheelie_bin"), out / "wheelie_bin.png", False)
    save(paint_bins("container"), out / "container.png", False)
    save(paint_ecoponto(), out / "ecoponto.png", False)
    for sign in SIGNS:
        save(paint_sign(sign), out / f"{sign.name}.png", False)
    save(paint_bus_shelter(), out / "bus_shelter.png", True)
    save(paint_kiosk(), out / "kiosk.png", False)
    save(paint_agave(), out / "agave.png", False)
    save(paint_bench_street(), out / "bench_street.png", False)


if __name__ == "__main__":
    main()
