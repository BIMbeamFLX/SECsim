"""Draw the shared 512 px atlas of the cowork tech devices and the screen images (PIL, no Blender).

Generic hardware only: no brands, no lettering, no logos. Writes into the build folder:
  atlas_base.png, atlas_orm.png (R occlusion, G roughness, B metalness), atlas_emit.png,
  atlas.json (cell rectangles in 64 px units, read by asset_devices_build.py and
  asset_cowork_build.py) and screens/<name>.png (screen contents of the downloaded models).

Run: uv run python tools/blender/asset_devices_atlas.py <build-folder>
"""

from __future__ import annotations

import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

SIZE = 512
UNIT = 64

# Cell name -> (column, row, width, height) in 64 px units, row 0 at the top of the image.
CELLS: dict[str, tuple[int, int, int, int]] = {
    "pcb_green": (0, 0, 2, 2),
    "pcb_dark": (2, 0, 2, 2),
    "solar": (4, 0, 2, 2),
    "fan": (6, 0, 2, 2),
    "oled": (0, 2, 2, 1),
    "signer_screen": (2, 2, 2, 1),
    "led_strip": (4, 2, 2, 1),
    "ports": (6, 2, 2, 1),
    "plastic_black": (0, 3, 1, 1),
    "plastic_grey": (1, 3, 1, 1),
    "plastic_white": (2, 3, 1, 1),
    "orange": (3, 3, 1, 1),
    "aluminium": (4, 3, 1, 1),
    "copper": (5, 3, 1, 1),
    "rubber": (6, 3, 1, 1),
    "galvanised": (7, 3, 1, 1),
    "led_green": (0, 4, 1, 1),
    "led_orange": (1, 4, 1, 1),
    "led_red": (2, 4, 1, 1),
    "led_cyan": (3, 4, 1, 1),
    "ssd_label": (4, 4, 1, 1),
    "fins": (5, 4, 1, 1),
    "embers": (6, 4, 1, 1),
    "steel_black": (7, 4, 1, 1),
    "vents": (0, 5, 2, 1),
    "sbc_ports": (2, 5, 2, 1),
    "wood": (4, 5, 1, 1),
    "cables": (5, 5, 1, 1),
    "grate": (6, 5, 1, 1),
    "wood_dark": (7, 5, 1, 1),
    "chip": (0, 6, 1, 1),
    "header": (1, 6, 1, 1),
    "glass_white": (2, 6, 1, 1),
    "rust": (3, 6, 1, 1),
    "node_front": (4, 6, 2, 1),
    "orange_dark": (6, 6, 1, 1),
    "concrete": (7, 6, 1, 1),
    "grill_top": (0, 7, 2, 1),
    "sausage": (2, 7, 1, 1),
    "hinge": (3, 7, 1, 1),
}

Box = tuple[int, int, int, int]


class Atlas:
    """Three images painted together: base colour, occlusion/roughness/metal, emission."""

    def __init__(self) -> None:
        self.base = Image.new("RGB", (SIZE, SIZE), (128, 128, 128))
        self.orm = Image.new("RGB", (SIZE, SIZE), (255, 140, 0))
        self.emit = Image.new("RGB", (SIZE, SIZE), (0, 0, 0))
        self.db = ImageDraw.Draw(self.base)
        self.do = ImageDraw.Draw(self.orm)
        self.de = ImageDraw.Draw(self.emit)
        self.rng = random.Random(21)

    def box(self, name: str) -> Box:
        """Pixel rectangle (x0, y0, x1, y1) of a cell, end exclusive."""
        col, row, w, h = CELLS[name]
        return (col * UNIT, row * UNIT, (col + w) * UNIT, (row + h) * UNIT)

    def fill(self, name: str, colour: tuple[int, int, int], rough: float, metal: float) -> Box:
        """Fill a cell with a flat material."""
        b = self.box(name)
        self.db.rectangle((b[0], b[1], b[2] - 1, b[3] - 1), fill=colour)
        self.do.rectangle((b[0], b[1], b[2] - 1, b[3] - 1), fill=orm(rough, metal))
        return b

    def noise(self, name: str, amount: int, scale: int = 1) -> None:
        """Add grain to the base colour of a cell."""
        x0, y0, x1, y1 = self.box(name)
        px = self.base.load()
        for y in range(y0, y1, scale):
            for x in range(x0, x1, scale):
                d = self.rng.randint(-amount, amount)
                for dy in range(scale):
                    for dx in range(scale):
                        if y + dy < y1 and x + dx < x1:
                            r, g, b = px[x + dx, y + dy]
                            px[x + dx, y + dy] = (clamp(r + d), clamp(g + d), clamp(b + d))


def clamp(value: float) -> int:
    """Clamp to a byte."""
    return max(0, min(255, int(value)))


def orm(rough: float, metal: float, occlusion: float = 1.0) -> tuple[int, int, int]:
    """ORM pixel from factors."""
    return (clamp(occlusion * 255), clamp(rough * 255), clamp(metal * 255))


def pcb(a: Atlas, name: str, board: tuple[int, int, int], trace: tuple[int, int, int]) -> None:
    """Solder mask with traces, vias and gold pads, deterministic."""
    x0, y0, x1, y1 = a.fill(name, board, 0.42, 0.0)
    rng = random.Random(name)
    for _ in range(46):
        x = rng.randrange(x0 + 4, x1 - 4)
        y = rng.randrange(y0 + 4, y1 - 4)
        length = rng.randrange(10, 60)
        if rng.random() < 0.5:
            end = (min(x1 - 3, x + length), y)
        else:
            end = (x, min(y1 - 3, y + length))
        a.db.line((x, y, *end), fill=trace, width=1)
        if rng.random() < 0.5:
            bend = (end[0] + 8, end[1] + 8)
            if bend[0] < x1 - 3 and bend[1] < y1 - 3:
                a.db.line((*end, *bend), fill=trace, width=1)
    gold = (206, 170, 82)
    for _ in range(40):
        x = rng.randrange(x0 + 3, x1 - 6)
        y = rng.randrange(y0 + 3, y1 - 6)
        a.db.rectangle((x, y, x + 2, y + 1), fill=gold)
        a.do.rectangle((x, y, x + 2, y + 1), fill=orm(0.3, 1.0))
    for _ in range(30):
        x = rng.randrange(x0 + 3, x1 - 3)
        y = rng.randrange(y0 + 3, y1 - 3)
        a.db.ellipse((x - 1, y - 1, x + 1, y + 1), fill=gold)
    # Mounting holes in the corners.
    for cx, cy in ((x0 + 7, y0 + 7), (x1 - 8, y0 + 7), (x0 + 7, y1 - 8), (x1 - 8, y1 - 8)):
        a.db.ellipse((cx - 4, cy - 4, cx + 4, cy + 4), fill=gold)
        a.db.ellipse((cx - 2, cy - 2, cx + 2, cy + 2), fill=(20, 20, 20))


def solar(a: Atlas) -> None:
    """Monocrystalline cells with bus bars on a white back sheet."""
    x0, y0, x1, y1 = a.fill("solar", (215, 218, 222), 0.4, 0.0)
    n = 4
    step = (x1 - x0) / n
    for i in range(n):
        for j in range(n):
            cx0 = int(x0 + i * step + 2)
            cy0 = int(y0 + j * step + 2)
            cx1 = int(x0 + (i + 1) * step - 2)
            cy1 = int(y0 + (j + 1) * step - 2)
            a.db.rectangle((cx0, cy0, cx1, cy1), fill=(20, 34, 72))
            a.do.rectangle((cx0, cy0, cx1, cy1), fill=orm(0.12, 0.25))
            # Cut corners of mono cells.
            for px, py in ((cx0, cy0), (cx1, cy0), (cx0, cy1), (cx1, cy1)):
                a.db.point((px, py), fill=(215, 218, 222))
            for k in range(1, 3):
                bx = cx0 + (cx1 - cx0) * k // 3
                a.db.line((bx, cy0, bx, cy1), fill=(160, 168, 178), width=1)
            for k in range(1, 8):
                fy = cy0 + (cy1 - cy0) * k // 8
                a.db.line((cx0, fy, cx1, fy), fill=(34, 52, 98), width=1)


def fan(a: Atlas) -> None:
    """A 40 mm fan seen from above: frame, curved blades, hub with a plain orange disc."""
    x0, y0, x1, y1 = a.fill("fan", (28, 28, 30), 0.6, 0.0)
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    r = (x1 - x0) / 2 - 6
    a.db.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(12, 12, 13))
    for blade in range(7):
        start = blade * 2 * math.pi / 7
        points = []
        for t in range(9):
            ang = start + t * 0.09
            rad = r * 0.3 + (r * 0.66) * t / 8
            points.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
        for t in range(8, -1, -1):
            ang = start + t * 0.09 + 0.55
            rad = r * 0.3 + (r * 0.66) * t / 8
            points.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
        a.db.polygon(points, fill=(58, 60, 64))
    a.db.ellipse((cx - r * 0.32, cy - r * 0.32, cx + r * 0.32, cy + r * 0.32), fill=(36, 36, 38))
    a.db.ellipse((cx - r * 0.2, cy - r * 0.2, cx + r * 0.2, cy + r * 0.2), fill=(240, 140, 30))
    for hx, hy in ((x0 + 8, y0 + 8), (x1 - 9, y0 + 8), (x0 + 8, y1 - 9), (x1 - 9, y1 - 9)):
        a.db.ellipse((hx - 3, hy - 3, hx + 3, hy + 3), fill=(10, 10, 10))


def oled(a: Atlas) -> None:
    """Small monochrome status display: bars, a signal icon and a dot row, glowing cyan."""
    x0, y0, x1, y1 = a.fill("oled", (6, 7, 10), 0.08, 0.0)
    cyan = (110, 225, 255)
    lines = [
        (x0 + 8, y0 + 10, 70),
        (x0 + 8, y0 + 22, 46),
        (x0 + 8, y0 + 34, 88),
        (x0 + 8, y0 + 46, 30),
    ]
    for x, y, w in lines:
        for draw in (a.db, a.de):
            draw.rectangle((x, y, x + w, y + 4), fill=cyan)
    for i in range(4):
        h = 4 + i * 4
        for draw in (a.db, a.de):
            draw.rectangle((x1 - 34 + i * 7, y0 + 26 - h, x1 - 30 + i * 7, y0 + 26), fill=cyan)
    for i in range(6):
        for draw in (a.db, a.de):
            draw.ellipse((x1 - 50 + i * 7, y1 - 14, x1 - 46 + i * 7, y1 - 10), fill=cyan)


def signer_screen(a: Atlas) -> None:
    """Signer display: a square dot pattern (no real code) and a confirm tick."""
    x0, y0, x1, y1 = a.fill("signer_screen", (10, 12, 16), 0.08, 0.0)
    rng = random.Random("signer")
    size = 40
    qx = x0 + 10
    qy = y0 + 12
    cell = size // 10
    for i in range(10):
        for j in range(10):
            corner = (i < 3 and j < 3) or (i > 6 and j < 3) or (i < 3 and j > 6)
            if corner or rng.random() < 0.45:
                for draw in (a.db, a.de):
                    draw.rectangle(
                        (
                            qx + i * cell,
                            qy + j * cell,
                            qx + i * cell + cell - 1,
                            qy + j * cell + cell - 1,
                        ),
                        fill=(225, 230, 235),
                    )
    tick = [(x1 - 62, y0 + 34), (x1 - 52, y0 + 44), (x1 - 30, y0 + 20)]
    for draw in (a.db, a.de):
        draw.line(tick, fill=(80, 230, 120), width=5)
        draw.rectangle((x1 - 70, y1 - 14, x1 - 20, y1 - 10), fill=(247, 147, 26))


def led_strip(a: Atlas) -> None:
    """Router front: dark gloss with a row of status lights."""
    x0, y0, x1, y1 = a.fill("led_strip", (30, 31, 34), 0.25, 0.0)
    colours = [
        (80, 255, 110),
        (80, 255, 110),
        (60, 200, 255),
        (60, 200, 255),
        (255, 170, 40),
        (80, 255, 110),
    ]
    for i, colour in enumerate(colours):
        cx = x0 + 14 + i * 20
        cy = (y0 + y1) // 2
        for draw in (a.db, a.de):
            draw.ellipse((cx - 3, cy - 3, cx + 3, cy + 3), fill=colour)


def ports(a: Atlas) -> None:
    """Back panel with network ports and a power socket."""
    x0, y0, x1, y1 = a.fill("ports", (24, 24, 26), 0.5, 0.0)
    for i in range(5):
        px = x0 + 8 + i * 22
        a.db.rectangle((px, y0 + 18, px + 16, y0 + 40), fill=(170, 172, 176))
        a.do.rectangle((px, y0 + 18, px + 16, y0 + 40), fill=orm(0.35, 1.0))
        a.db.rectangle((px + 3, y0 + 22, px + 13, y0 + 36), fill=(10, 10, 10))
        a.db.rectangle((px + 2, y0 + 12, px + 6, y0 + 15), fill=(90, 220, 90))
        a.de.rectangle((px + 2, y0 + 12, px + 6, y0 + 15), fill=(60, 200, 60))
    a.db.ellipse((x1 - 14, y0 + 22, x1 - 4, y0 + 32), fill=(12, 12, 12))


def brushed(a: Atlas, name: str, colour: tuple[int, int, int], rough: float, metal: float) -> None:
    """Metal with fine horizontal brush lines."""
    x0, y0, x1, y1 = a.fill(name, colour, rough, metal)
    rng = random.Random(name)
    for y in range(y0, y1):
        d = rng.randint(-10, 10)
        a.db.line((x0, y, x1 - 1, y), fill=tuple(clamp(c + d) for c in colour))


def led(a: Atlas, name: str, colour: tuple[int, int, int]) -> None:
    """Glowing light: bright centre, the cell glows entirely."""
    x0, y0, x1, y1 = a.fill(name, colour, 0.2, 0.0)
    a.de.rectangle((x0, y0, x1 - 1, y1 - 1), fill=colour)
    cx = (x0 + x1) // 2
    cy = (y0 + y1) // 2
    white = tuple(clamp(c * 0.4 + 160) for c in colour)
    for draw in (a.db, a.de):
        draw.ellipse((cx - 14, cy - 14, cx + 14, cy + 14), fill=white)


def ssd_label(a: Atlas) -> None:
    """Plain drive label: a dark field and a bar pattern, no text."""
    x0, y0, x1, y1 = a.fill("ssd_label", (64, 66, 72), 0.5, 0.2)
    a.db.rectangle((x0 + 6, y0 + 8, x1 - 7, y0 + 30), fill=(30, 30, 34))
    a.db.rectangle((x0 + 10, y0 + 14, x0 + 26, y0 + 24), fill=(247, 147, 26))
    rng = random.Random("ssd")
    x = x0 + 8
    while x < x1 - 8:
        w = rng.choice((1, 1, 2, 3))
        a.db.rectangle((x, y0 + 40, x + w - 1, y1 - 10), fill=(20, 20, 20))
        x += w + rng.choice((1, 2))


def fins(a: Atlas) -> None:
    """Heat sink fins: aluminium with dark gaps."""
    x0, y0, x1, y1 = a.fill("fins", (176, 180, 186), 0.35, 1.0)
    for x in range(x0 + 3, x1, 8):
        a.db.rectangle((x, y0, x + 2, y1 - 1), fill=(60, 62, 66))
        a.do.rectangle((x, y0, x + 2, y1 - 1), fill=orm(0.6, 0.6, 0.5))


def embers(a: Atlas) -> None:
    """Glowing charcoal: dark lumps with orange and red glow between them."""
    x0, y0, x1, y1 = a.fill("embers", (40, 22, 16), 0.95, 0.0)
    rng = random.Random("embers")
    a.de.rectangle((x0, y0, x1 - 1, y1 - 1), fill=(120, 30, 6))
    for _ in range(26):
        cx = rng.randrange(x0, x1)
        cy = rng.randrange(y0, y1)
        r = rng.randrange(3, 8)
        hot = rng.choice([(255, 120, 30), (255, 80, 20), (255, 170, 60)])
        for draw in (a.db, a.de):
            draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=hot)
    for _ in range(30):
        cx = rng.randrange(x0, x1)
        cy = rng.randrange(y0, y1)
        r = rng.randrange(3, 7)
        a.db.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(24, 20, 20))
        a.de.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(18, 4, 0))


def steel_black(a: Atlas) -> None:
    """Black painted steel with a little rust."""
    a.fill("steel_black", (34, 34, 36), 0.72, 0.5)
    a.noise("steel_black", 6, 2)
    x0, y0, x1, y1 = a.box("steel_black")
    rng = random.Random("rust")
    for _ in range(10):
        cx = rng.randrange(x0, x1)
        cy = rng.randrange(y0, y1)
        a.db.ellipse((cx - 2, cy - 1, cx + 2, cy + 1), fill=(96, 54, 30))


def vents(a: Atlas) -> None:
    """Dark plastic with horizontal vent slots."""
    x0, y0, x1, y1 = a.fill("vents", (44, 45, 48), 0.55, 0.0)
    for y in range(y0 + 8, y1 - 6, 7):
        a.db.rectangle((x0 + 8, y, x1 - 9, y + 3), fill=(12, 12, 13))
        a.do.rectangle((x0 + 8, y, x1 - 9, y + 3), fill=orm(0.8, 0.0, 0.4))


def sbc_ports(a: Atlas) -> None:
    """Side of a single board computer: two USB stacks and a network jack in metal."""
    x0, y0, x1, y1 = a.fill("sbc_ports", (40, 100, 60), 0.45, 0.0)
    for i, w in enumerate((30, 30, 36)):
        px = x0 + 6 + i * 40
        a.db.rectangle((px, y0 + 8, px + w, y1 - 8), fill=(186, 188, 192))
        a.do.rectangle((px, y0 + 8, px + w, y1 - 8), fill=orm(0.3, 1.0))
        if i < 2:
            for k in range(2):
                yy = y0 + 14 + k * 22
                a.db.rectangle((px + 4, yy, px + w - 4, yy + 8), fill=(30, 70, 160))
        else:
            a.db.rectangle((px + 6, y0 + 18, px + w - 6, y1 - 16), fill=(15, 15, 15))


def wood(a: Atlas, name: str, colour: tuple[int, int, int]) -> None:
    """Wood with grain lines along u."""
    x0, y0, x1, y1 = a.fill(name, colour, 0.7, 0.0)
    rng = random.Random(name)
    for y in range(y0, y1, 3):
        d = rng.randint(-18, 8)
        a.db.line((x0, y, x1 - 1, y + rng.randint(-1, 1)), fill=tuple(clamp(c + d) for c in colour))


def cables(a: Atlas) -> None:
    """Cable bundle: coloured cables side by side, running along u."""
    x0, y0, x1, y1 = a.fill("cables", (20, 20, 20), 0.6, 0.0)
    colours = [
        (20, 20, 22),
        (190, 40, 36),
        (30, 30, 32),
        (40, 90, 190),
        (210, 190, 60),
        (24, 24, 26),
        (230, 230, 230),
        (247, 147, 26),
        (26, 26, 28),
    ]
    band = (y1 - y0) / len(colours)
    for i, colour in enumerate(colours):
        ya = int(y0 + i * band)
        yb = int(y0 + (i + 1) * band) - 1
        a.db.rectangle((x0, ya, x1 - 1, yb), fill=colour)
        a.db.line((x0, ya, x1 - 1, ya), fill=tuple(clamp(c + 40) for c in colour))
        a.db.line((x0, yb, x1 - 1, yb), fill=tuple(clamp(c * 0.5) for c in colour))


def grate(a: Atlas) -> None:
    """Grill grate: steel bars over the dark."""
    x0, y0, x1, y1 = a.fill("grate", (14, 12, 12), 0.9, 0.0)
    for x in range(x0 + 2, x1, 6):
        a.db.rectangle((x, y0, x + 2, y1 - 1), fill=(120, 122, 126))
        a.do.rectangle((x, y0, x + 2, y1 - 1), fill=orm(0.4, 1.0))


def grill_top(a: Atlas) -> None:
    """Grill seen from above: steel bars over glowing charcoal."""
    x0, y0, x1, y1 = a.fill("grill_top", (36, 20, 14), 0.95, 0.0)
    rng = random.Random("grill")
    a.de.rectangle((x0, y0, x1 - 1, y1 - 1), fill=(90, 22, 4))
    for _ in range(60):
        cx = rng.randrange(x0, x1)
        cy = rng.randrange(y0, y1)
        r = rng.randrange(2, 6)
        hot = rng.choice([(255, 120, 30), (255, 84, 20), (255, 170, 60)])
        for draw in (a.db, a.de):
            draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=hot)
    for _ in range(50):
        cx = rng.randrange(x0, x1)
        cy = rng.randrange(y0, y1)
        r = rng.randrange(2, 5)
        a.db.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(22, 18, 18))
        a.de.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(14, 3, 0))
    for y in range(y0 + 2, y1, 6):
        a.db.rectangle((x0, y, x1 - 1, y + 1), fill=(130, 132, 136))
        a.do.rectangle((x0, y, x1 - 1, y + 1), fill=orm(0.4, 1.0))
        a.de.rectangle((x0, y, x1 - 1, y + 1), fill=(0, 0, 0))


def sausage(a: Atlas) -> None:
    """Grilled sausage skin with darker grill marks."""
    x0, y0, x1, y1 = a.fill("sausage", (150, 74, 46), 0.45, 0.0)
    for x in range(x0 + 6, x1, 14):
        a.db.line((x, y0, x + 8, y1 - 1), fill=(70, 34, 22), width=3)


def chip(a: Atlas) -> None:
    """A chip package: dark top with a pin-one dot."""
    x0, y0, x1, y1 = a.fill("chip", (26, 26, 28), 0.5, 0.0)
    a.db.rectangle((x0 + 2, y0 + 2, x1 - 3, y1 - 3), outline=(60, 60, 64))
    a.db.ellipse((x0 + 8, y0 + 8, x0 + 12, y0 + 12), fill=(80, 80, 84))


def header(a: Atlas) -> None:
    """Pin header: a black strip with two rows of gold pins."""
    x0, y0, x1, y1 = a.fill("header", (18, 18, 18), 0.6, 0.0)
    for x in range(x0 + 3, x1 - 2, 6):
        for y in (y0 + 18, y0 + 40):
            a.db.rectangle((x, y, x + 2, y + 2), fill=(210, 176, 80))
            a.do.rectangle((x, y, x + 2, y + 2), fill=orm(0.3, 1.0))


def node_front(a: Atlas) -> None:
    """Front of the mini PC: dark face, a power ring and the orange 'syncing' light."""
    x0, y0, x1, y1 = a.fill("node_front", (36, 37, 40), 0.4, 0.2)
    cy = (y0 + y1) // 2
    a.db.ellipse((x0 + 12, cy - 6, x0 + 24, cy + 6), outline=(200, 200, 205), width=2)
    for draw in (a.db, a.de):
        draw.ellipse((x0 + 14, cy - 4, x0 + 22, cy + 4), fill=(120, 220, 255))
        draw.rectangle((x0 + 40, cy - 2, x0 + 52, cy + 2), fill=(247, 147, 26))
    for i in range(2):
        px = x1 - 44 + i * 20
        a.db.rectangle((px, cy - 6, px + 12, cy + 4), fill=(16, 16, 16))
        a.db.rectangle((px + 2, cy - 4, px + 10, cy - 1), fill=(30, 80, 170))


def draw_atlas(out: Path) -> None:
    """Paint every cell and write the three images and atlas.json."""
    a = Atlas()
    pcb(a, "pcb_green", (28, 96, 58), (52, 140, 82))
    pcb(a, "pcb_dark", (22, 24, 30), (60, 64, 76))
    solar(a)
    fan(a)
    oled(a)
    signer_screen(a)
    led_strip(a)
    ports(a)
    a.fill("plastic_black", (24, 24, 26), 0.55, 0.0)
    a.noise("plastic_black", 3)
    a.fill("plastic_grey", (70, 72, 78), 0.5, 0.0)
    a.noise("plastic_grey", 3)
    a.fill("plastic_white", (228, 228, 222), 0.45, 0.0)
    a.noise("plastic_white", 3)
    a.fill("orange", (240, 128, 20), 0.45, 0.0)
    a.noise("orange", 4)
    brushed(a, "aluminium", (172, 176, 182), 0.35, 1.0)
    brushed(a, "copper", (188, 116, 62), 0.3, 1.0)
    a.fill("rubber", (30, 30, 31), 0.9, 0.0)
    a.noise("rubber", 2)
    a.fill("galvanised", (152, 156, 160), 0.5, 0.9)
    a.noise("galvanised", 12, 3)
    led(a, "led_green", (70, 255, 100))
    led(a, "led_orange", (255, 150, 20))
    led(a, "led_red", (255, 50, 36))
    led(a, "led_cyan", (70, 220, 255))
    ssd_label(a)
    fins(a)
    embers(a)
    steel_black(a)
    vents(a)
    sbc_ports(a)
    wood(a, "wood", (150, 104, 62))
    cables(a)
    grate(a)
    wood(a, "wood_dark", (92, 58, 34))
    chip(a)
    header(a)
    a.fill("glass_white", (236, 238, 236), 0.3, 0.0)
    a.fill("rust", (110, 62, 36), 0.85, 0.3)
    a.noise("rust", 14, 2)
    node_front(a)
    a.fill("orange_dark", (196, 96, 18), 0.5, 0.0)
    a.fill("concrete", (150, 146, 140), 0.9, 0.0)
    a.noise("concrete", 10, 2)
    grill_top(a)
    sausage(a)
    a.fill("hinge", (90, 92, 96), 0.5, 0.8)
    out.mkdir(parents=True, exist_ok=True)
    a.base.save(out / "atlas_base.png", optimize=True)
    a.orm.save(out / "atlas_orm.png", optimize=True)
    a.emit.save(out / "atlas_emit.png", optimize=True)
    layout = {"size": SIZE, "unit": UNIT, "cells": CELLS}
    (out / "atlas.json").write_text(json.dumps(layout, indent=1) + "\n", encoding="utf-8")


# --- Screen contents of the downloaded models (generic, no text, no logos) -------------------

BG = (12, 16, 22)


def code_lines(
    draw: ImageDraw.ImageDraw, box: Box, seed: str, palette: list[tuple[int, int, int]]
) -> None:
    """Rows of coloured bars that read as source code."""
    x0, y0, x1, y1 = box
    rng = random.Random(seed)
    y = y0 + 6
    indent = 0
    while y < y1 - 8:
        x = x0 + 8 + indent * 12
        for _ in range(rng.randint(1, 4)):
            w = rng.randint(10, 46)
            if x + w > x1 - 6:
                break
            draw.rectangle((x, y, x + w, y + 3), fill=rng.choice(palette))
            x += w + 6
        y += 9
        indent = max(0, min(4, indent + rng.choice((-1, 0, 0, 1))))


def screen_code(size: tuple[int, int]) -> Image.Image:
    """Editor with a file tree and syntax colours."""
    image = Image.new("RGB", size, BG)
    d = ImageDraw.Draw(image)
    w, h = size
    d.rectangle((0, 0, w * 0.22, h), fill=(18, 22, 30))
    code_lines(d, (0, 10, int(w * 0.22), h), "tree", [(120, 130, 150)])
    d.rectangle((0, 0, w, 8), fill=(30, 34, 44))
    code_lines(
        d,
        (int(w * 0.22), 12, w, h),
        "code",
        [(247, 147, 26), (120, 200, 255), (200, 120, 255), (170, 220, 120), (200, 205, 215)],
    )
    return image


def screen_terminal(size: tuple[int, int]) -> Image.Image:
    """Terminal with green output and an orange progress bar (a node catching up)."""
    image = Image.new("RGB", size, (6, 8, 6))
    d = ImageDraw.Draw(image)
    w, h = size
    code_lines(
        d, (0, 0, w, int(h * 0.78)), "term", [(90, 230, 120), (60, 170, 90), (150, 240, 170)]
    )
    d.rectangle((10, h - 26, w - 10, h - 14), outline=(247, 147, 26), width=2)
    d.rectangle((13, h - 23, int(w * 0.72), h - 17), fill=(247, 147, 26))
    return image


def screen_blocks(size: tuple[int, int]) -> Image.Image:
    """A chain of blocks, newest glowing, with fill levels: the timechain at a glance."""
    image = Image.new("RGB", size, (16, 18, 34))
    d = ImageDraw.Draw(image)
    w, h = size
    n = 5
    side = int(w / (n + 1.2))
    y = h // 2 - side // 2
    rng = random.Random("blocks")
    for i in range(n):
        x = int(10 + i * (side + 6))
        full = 0.35 + 0.6 * rng.random()
        d.rectangle((x, y, x + side, y + side), fill=(60, 40, 110))
        d.rectangle((x, int(y + side * (1 - full)), x + side, y + side), fill=(150, 90, 220))
        if i < n - 1:
            d.line(
                (x + side, y + side // 2, x + side + 6, y + side // 2),
                fill=(200, 200, 220),
                width=2,
            )
    x = int(10 + (n - 1) * (side + 6))
    d.rectangle((x - 2, y - 2, x + side + 2, y + side + 2), outline=(247, 147, 26), width=3)
    d.rectangle((10, h - 20, w - 10, h - 14), fill=(40, 44, 70))
    d.rectangle((10, h - 20, int(w * 0.4), h - 14), fill=(247, 147, 26))
    return image


def screen_mesh(size: tuple[int, int]) -> Image.Image:
    """Mesh network map: an island outline with nodes and links."""
    image = Image.new("RGB", size, (8, 18, 26))
    d = ImageDraw.Draw(image)
    w, h = size
    rng = random.Random("mesh")
    outline = []
    for i in range(24):
        ang = i / 24 * 2 * math.pi
        rx = w * 0.42 * (1 + 0.12 * math.sin(ang * 3))
        ry = h * 0.28 * (1 + 0.1 * math.cos(ang * 2))
        outline.append((w / 2 + math.cos(ang) * rx, h / 2 + math.sin(ang) * ry))
    d.polygon(outline, fill=(20, 44, 40), outline=(60, 120, 100))
    nodes = [(rng.uniform(w * 0.15, w * 0.85), rng.uniform(h * 0.3, h * 0.7)) for _ in range(11)]
    for i, a in enumerate(nodes):
        for b in nodes[i + 1 :]:
            if math.dist(a, b) < w * 0.26:
                d.line((*a, *b), fill=(70, 200, 255), width=1)
    for x, y in nodes:
        d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(247, 147, 26))
    return image


def screen_chart(size: tuple[int, int]) -> Image.Image:
    """A rising line chart over a grid."""
    image = Image.new("RGB", size, (14, 14, 18))
    d = ImageDraw.Draw(image)
    w, h = size
    for x in range(0, w, w // 8):
        d.line((x, 0, x, h), fill=(30, 30, 38))
    for y in range(0, h, h // 6):
        d.line((0, y, w, y), fill=(30, 30, 38))
    rng = random.Random("chart")
    points = []
    level = h * 0.8
    for i in range(30):
        level = max(h * 0.12, level - rng.uniform(-6, 12))
        points.append((i * w / 29, level))
    d.line(points, fill=(247, 147, 26), width=3)
    return image


def screen_rack(size: tuple[int, int]) -> Image.Image:
    """Rack door of tinted glass: server units with status lights, a vent at the bottom."""
    w, h = size
    image = Image.new("RGB", size, (10, 11, 13))
    d = ImageDraw.Draw(image)
    rng = random.Random("rack")
    d.rectangle((3, 3, w - 4, h - 4), outline=(40, 42, 46), width=2)
    y = 10
    while y < h * 0.84:
        units = rng.choice((1, 1, 2, 2, 3))
        unit_h = int(units * h * 0.035)
        d.rectangle((8, y, w - 9, y + unit_h - 2), fill=(26, 27, 31))
        for k in range(units * 2):
            sy = y + 3 + k * (unit_h - 6) // max(1, units * 2)
            d.line((14, sy, w * 0.55, sy), fill=(14, 14, 16), width=1)
        for k in range(rng.randint(2, 5)):
            colour = rng.choice(
                [(70, 255, 110), (70, 255, 110), (70, 255, 110), (255, 160, 40), (80, 190, 255)]
            )
            lx = int(w * 0.62) + k * 8
            d.rectangle((lx, y + 3, lx + 3, y + 5), fill=colour)
        if rng.random() < 0.2:
            d.rectangle(
                (int(w * 0.62), y + unit_h - 9, w - 14, y + unit_h - 5), fill=(60, 200, 230)
            )
        y += unit_h + 3
    for vy in range(int(h * 0.87), h - 10, 6):
        d.rectangle((12, vy, w - 13, vy + 2), fill=(36, 37, 40))
    return image


def screen_wall(size: tuple[int, int]) -> Image.Image:
    """Four screens in one image (2 x 2 quadrants) for the monitor wall."""
    w, h = size
    image = Image.new("RGB", size, BG)
    quads = [screen_mesh, screen_blocks, screen_terminal, screen_chart]
    for i, make in enumerate(quads):
        part = make((w // 2, h // 2))
        image.paste(part, ((i % 2) * (w // 2), (i // 2) * (h // 2)))
    return image


def draw_screens(out: Path) -> None:
    """Write every screen image, slightly softened like a real display."""
    folder = out / "screens"
    folder.mkdir(parents=True, exist_ok=True)
    makers = {
        "code": screen_code,
        "terminal": screen_terminal,
        "blocks": screen_blocks,
        "mesh": screen_mesh,
        "chart": screen_chart,
        "wall": screen_wall,
        "rack": screen_rack,
    }
    sizes = {"wall": (512, 384), "rack": (128, 432)}
    for name, make in makers.items():
        image = make(sizes.get(name, (256, 192)))
        image = image.filter(ImageFilter.GaussianBlur(0.4))
        image.save(folder / f"{name}.png", optimize=True)


def main() -> int:
    """Draw the atlas and the screens into the folder given on the command line."""
    out = Path(sys.argv[1])
    draw_atlas(out)
    draw_screens(out)
    print("atlas and screens in", out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
