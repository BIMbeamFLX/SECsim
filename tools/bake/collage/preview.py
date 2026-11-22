"""Preview PNG of the baked collage: hillshade, cores, roads, stations, places, real inset.

Same layout as the prototype preview (docs/img/world-collage-preview.png), drawn from the files
the bake writes, so the picture shows what the client gets.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from .layout import CELL_M
from .real import Patch, RealRaster
from .roads import GALLERY, TUNNEL, VIADUCT, Network

PX_M = 24.0  # metres per pixel on the main map
MAP_MARGIN_M = 900.0
WHITE, BLACK = (255, 255, 255), (20, 20, 20)
EXPR, MOUNT, BLUE, GAL = (232, 72, 24), (255, 186, 70), (30, 110, 230), (0, 230, 255)
RED = (220, 30, 40)
FONT_DIRS = (Path("C:/Windows/Fonts"), Path("/usr/share/fonts/truetype/dejavu"))
FONT_FILES = (("arial.ttf", "arialbd.ttf"), ("DejaVuSans.ttf", "DejaVuSans-Bold.ttf"))
SHORT = {
    1: "1 Airport", 10: "10 Câmara de Lobos", 11: "11 Cabo Girão", 12: "12 Rabaçal",
    13: "13 Pico do Arieiro", 14: "14 Pico Ruivo", 15: "15 Machico",
    16: "16 Ponta de São Lourenço", 17: "17 Santana", 18: "18 São Vicente",
    19: "19 Paul da Serra", 20: "20 Porto Moniz", 21: "21 Ponta do Pargo", 0: "Penha de Águia",
}  # fmt: skip
LABEL_OFFSET = {
    12: (-60, -22), 21: (-10, 10), 20: (-40, 8), 14: (9, -10), 13: (9, -6), 19: (-40, 8),
    11: (-40, 9), 16: (-120, 10), 10: (-30, 9), 18: (8, -2), 17: (8, -8), 15: (9, -8), 1: (-8, 9),
    0: (9, -8),
}  # fmt: skip


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """A TrueType font if one is installed, else the PIL default."""
    for folder, names in zip(FONT_DIRS, FONT_FILES, strict=True):
        path = folder / names[1 if bold else 0]
        if path.exists():
            return ImageFont.truetype(str(path), size)
    return ImageFont.load_default()


def colour_ramp(h: np.ndarray) -> np.ndarray:
    """Hypsometric tint for land (laurel greens to rock)."""
    stops = [(0, (196, 190, 140)), (60, (150, 170, 100)), (350, (98, 140, 70)),
             (800, (58, 105, 55)), (1150, (90, 110, 70)), (1450, (140, 125, 90)),
             (1650, (150, 128, 105)), (1900, (175, 165, 155))]  # fmt: skip
    hs = np.array([s[0] for s in stops], float)
    out = np.zeros(h.shape + (3,))
    for k in range(3):
        out[..., k] = np.interp(h, hs, [s[1][k] for s in stops])
    return out


def hillshade(h: np.ndarray, cell: float, az: float = 315.0, alt: float = 40.0) -> np.ndarray:
    """Lambert hillshade 0..1, light from the north-west, heights x1.5."""
    dz, dx = np.gradient(h.astype(np.float64) * 1.5, cell, cell)
    n = np.sqrt(dx * dx + 1.0 + dz * dz)
    a, e = math.radians(az), math.radians(alt)
    lx, ly, lz = math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)
    return np.clip((-dx * lx + ly + dz * lz) / n, 0, 1)


def shade_rgb(h: np.ndarray, cell: float) -> np.ndarray:
    """Hypsometric tint times hillshade on land, depth tint at sea."""
    land = h > 0
    rgb = colour_ramp(h) * (0.35 + 0.75 * hillshade(h, cell)[..., None])
    t = np.clip(-h / 60.0, 0, 1)[..., None]
    sea = np.array([150, 200, 225.0]) * (1 - t) + np.array([30, 78, 135.0]) * t
    return np.clip(np.where(land[..., None], rgb, sea), 0, 255).astype(np.uint8)


class Canvas:
    """Drawing helpers in game metres."""

    def __init__(self, im: Image.Image, x0: float, z0: float, top: int) -> None:
        self.im = im
        self.dr = ImageDraw.Draw(im)
        self.x0, self.z0, self.top = x0, z0, top

    def px(self, x: float, z: float) -> tuple[float, float]:
        """Game metres to canvas pixels."""
        return ((x - self.x0) / PX_M, (z - self.z0) / PX_M + self.top)

    def text(self, xy: tuple[float, float], s: str, size: int = 13, fill: Any = WHITE) -> None:
        """Outlined label."""
        self.dr.text(xy, s, font=font(size, True), fill=fill, stroke_width=2, stroke_fill=BLACK)

    def dashed(self, a: tuple[float, float], b: tuple[float, float], fill: Any, width: int) -> None:
        """Dashed segment."""
        length = math.hypot(b[0] - a[0], b[1] - a[1])
        s = 0.0
        while s < length:
            e = min(s + 4, length)
            p = (a[0] + (b[0] - a[0]) * s / length, a[1] + (b[1] - a[1]) * s / length)
            q = (a[0] + (b[0] - a[0]) * e / length, a[1] + (b[1] - a[1]) * e / length)
            self.dr.line([p, q], fill=fill, width=width)
            s += 7

    def frame(self, r: tuple[float, float, float, float], inset: int = 3) -> None:
        """Dotted frame drawn a few pixels outside a core rect."""
        a, b = self.px(r[0], r[1]), self.px(r[2], r[3])
        x0, y0, x1, y1 = a[0] - inset, a[1] - inset, b[0] + inset, b[1] + inset
        for p, q in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)),
                     ((x0, y1), (x0, y0))):  # fmt: skip
            length = math.hypot(q[0] - p[0], q[1] - p[1])
            s = 0.0
            while s < length:
                e = min(s + 2, length)
                u, v = s / length, e / length
                a_ = (p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u)
                b_ = (p[0] + (q[0] - p[0]) * v, p[1] + (q[1] - p[1]) * v)
                self.dr.line([a_, b_], fill=WHITE, width=1)
                s += 6


def draw_roads(cv: Canvas, net: Network) -> None:
    """Real roads in cores, cable car, mountain roads, expressway by section type."""
    for pc in sorted(net.pieces, key=lambda q: -q.rank):
        if pc.rank > 2:
            continue
        pts = [cv.px(*q) for q in pc.pts]
        main = pc.rank <= 1
        cv.dr.line(pts, fill=(255, 214, 80) if main else (245, 245, 245), width=2 if main else 1)
    if net.cable_line is not None:
        cv.dr.line([cv.px(*q) for q in net.cable_line], fill=BLUE, width=2)
    for lk in net.links:
        if lk["kind"] == "mountain":
            pts = [cv.px(*q) for q in lk["pts"]]
            cv.dr.line(pts, fill=(90, 50, 10), width=4)
            cv.dr.line(pts, fill=MOUNT, width=2)
    for lk in net.links:
        if lk["kind"] == "mountain":
            continue
        pts = [cv.px(*q) for q in lk["pts"]]
        for i in range(len(pts) - 1):
            c = int(lk["cls"][i + 1])
            seg = [pts[i], pts[i + 1]]
            if c == TUNNEL:
                cv.dashed(seg[0], seg[1], BLACK, 3)
            elif c == VIADUCT:
                cv.dr.line(seg, fill=WHITE, width=7)
                cv.dr.line(seg, fill=EXPR, width=3)
            elif c == GALLERY:
                cv.dr.line(seg, fill=BLACK, width=7)
                cv.dr.line(seg, fill=GAL, width=3)
            else:
                cv.dr.line(seg, fill=(120, 30, 10), width=6)
                cv.dr.line(seg, fill=EXPR, width=4)
    for t in net.pr1:
        pts = [cv.px(*v) for v in t["pts"]]
        for i in range(0, len(pts) - 1, 2):
            cv.dr.line([pts[i], pts[i + 1]], fill=(110, 40, 0), width=3)


def render(
    path: Path,
    h: np.ndarray,
    xs: np.ndarray,
    zs: np.ndarray,
    real: RealRaster,
    patches: list[Patch],
    net: Network,
    marks: list[dict[str, Any]],
    measured: dict[str, Any],
) -> None:
    """Write the preview PNG."""
    st = measured["shape"]
    x0m, x1m = st["x_m"][0] - MAP_MARGIN_M, st["x_m"][1] + MAP_MARGIN_M
    z0m, z1m = st["z_m"][0] - MAP_MARGIN_M - 300, st["z_m"][1] + MAP_MARGIN_M
    c0, c1 = max(0, int((x0m - xs[0]) / CELL_M)), int((x1m - xs[0]) / CELL_M)
    r0, r1 = max(0, int((z0m - zs[0]) / CELL_M)), int((z1m - zs[0]) / CELL_M)
    crop = h[r0:r1, c0:c1]
    k = CELL_M / PX_M
    map_im = Image.fromarray(shade_rgb(crop, CELL_M)).resize(
        (int(crop.shape[1] * k), int(crop.shape[0] * k)), Image.Resampling.LANCZOS
    )
    mw, mh = map_im.size
    top = 62
    width = mw + 470
    im = Image.new("RGB", (width, max(mh + top, 1100)), (246, 244, 238))
    im.paste(map_im, (0, top))
    cv = Canvas(im, float(xs[c0]), float(zs[r0]), top)
    draw_roads(cv, net)
    for p in patches:
        cv.frame(p.game)
        a = cv.px(p.game[0], p.game[1])
        cv.text((a[0], a[1] - 16), p.name, 10, (255, 255, 210))
    for s in net.stations:
        x, y = cv.px(s["x"], s["z"])
        cv.dr.rectangle([x - 5, y - 5, x + 5, y + 5], fill=BLUE, outline=WHITE, width=2)
    for m in marks:
        x, y = cv.px(m["x"], m["z"])
        if m["nr"] in (0, 13, 14):
            cv.dr.polygon([(x, y - 7), (x - 6, y + 4), (x + 6, y + 4)], fill=RED, outline=WHITE)
        else:
            cv.dr.ellipse([x - 4, y - 4, x + 4, y + 4], fill=RED, outline=WHITE)
        if m["nr"] in SHORT:
            ox, oy = LABEL_OFFSET.get(m["nr"], (8, -8))
            cv.text((x + ox, y + oy), SHORT[m["nr"]])
    fb = next(p for p in patches if p.name == "funchal_bay").game
    b = cv.px(fb[0], fb[3])
    cv.text((b[0] + 8, b[1] - 40), "2-9 Funchal (offset 0/0, 1:1)")
    sx, sy, seg = 24, top + mh - 34, 1000 / PX_M
    for i in range(5):
        cv.dr.rectangle([sx + i * seg, sy, sx + (i + 1) * seg, sy + 8],
                        fill=BLACK if i % 2 == 0 else WHITE, outline=BLACK)  # fmt: skip
    for i in (0, 1, 2, 5):
        cv.text((sx + i * seg - 6, sy + 11), f"{i} km")
    nx, ny = mw - 36, top + 54
    cv.dr.polygon([(nx, ny - 30), (nx - 10, ny), (nx + 10, ny)], fill=WHITE, outline=BLACK)
    cv.text((nx - 5, ny + 3), "N")
    rg, gap, rd = measured["roads"]["ring"], measured["funchal_gap"], measured["roads"]
    cv.dr.text((14, 8), "SEC Simulator: collage island v5, baked (tools/bake/collage)",
               font=font(19, True), fill=BLACK)  # fmt: skip
    sub = (
        f"Land {st['land_km2']} km² ({st['size_km'][0]} x {st['size_km'][1]} km, axis ratio "
        f"{st['axis_ratio']}), {len(patches)} real 1:1 patches. Coast ring {rg['km']} km, "
        f"{rg['min_16']:.0f} min at 16 m/s. 1 px = {PX_M:.0f} m, north up."
    )
    cv.dr.text((14, 36), sub, font=font(13), fill=(50, 50, 50))
    lines = [
        f"Cores: max deviation {measured['cores']['max_abs_dev_m']} m on land.",
        f"Funchal - summit gap {gap['gap_m']} m, steepest 0.5 x 1.5 km window "
        f"{gap['max_window_deg']}°.",
        f"Longest tunnel {rd['longest_tunnel_m']} m, longest enclosed run "
        f"{rd['longest_enclosed_m']} m.",
        f"Ring {rg['tunnel_km']} km tunnel, {rg['viaduct_km']} km viaduct; "
        f"{rd['stations']} fast-travel stations.",
        "Legend: orange expressway, white-edged viaduct, black dashes tunnel,",
        "cyan gallery, yellow mountain road, blue squares stations, dots = core frames.",
    ]
    x_side, y = mw + 14, top + 4
    for s in lines:
        cv.dr.text((x_side, y), s, font=font(12), fill=(40, 40, 40))
        y += 17
    step = 5
    rs = real.h[::step, ::step]
    real_im = Image.fromarray(shade_rgb(rs, real.cell * step))
    sc = (width - x_side - 12) / real_im.width
    real_im = real_im.resize(
        (int(real_im.width * sc), int(real_im.height * sc)), Image.Resampling.LANCZOS
    )
    y += 12
    cv.dr.text((x_side, y), "Inset: real Madeira, patches in real position", font=font(13, True),
               fill=BLACK)  # fmt: skip
    im.paste(real_im, (x_side, y + 18))
    for p in patches:
        a0, b0, a1, b1 = p.real
        q0 = (x_side + (a0 - real.x0) / (real.cell * step) * sc,
              y + 18 + (b0 - real.z0) / (real.cell * step) * sc)  # fmt: skip
        q1 = (x_side + (a1 - real.x0) / (real.cell * step) * sc,
              y + 18 + (b1 - real.z0) / (real.cell * step) * sc)  # fmt: skip
        cv.dr.rectangle([*q0, *q1], outline=WHITE, width=1)
    im = im.crop((0, 0, width, max(top + mh, int(y + 18 + real_im.height + 10))))
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, optimize=True)
