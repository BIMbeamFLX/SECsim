"""View from the bay: perspective ray cast of a height field, for before / after / real panels.

Run: uv run python -m tools.bake.collage.view --out docs/img/view.png
       --panel "Real island=real" --panel "Collage=apps/web/public/world-collage"
A panel source is a baked collage folder (meta.json + height.u16) or the word "real" (the real
island from the Terrarium cache; Funchal is 1:1 at offset 0, so the same camera sees it). A
folder source ending in "+maps" also applies the baked shading maps (ao, curvature, rock) the
way a client could: openness and curvature darken valleys and lift ridges, rock is grey.
"""

from __future__ import annotations

import argparse
import json
import logging
import math
from dataclasses import dataclass
from pathlib import Path

import httpx
import numpy as np
from PIL import Image, ImageDraw

from ..bake import USER_AGENT
from ..geo import Projection
from ..terrain import sample_bilinear
from .layout import ORIGIN
from .preview import font
from .real import fix_summits, load_real

log = logging.getLogger(__name__)
SUN_AZ_DEG, SUN_ALT_DEG = 255.0, 28.0  # sun from the west-south-west
ROCK_FROM_DEG, ROCK_SPAN_DEG = 38.0, 14.0
HAZE_M = 30000.0
HORIZON = 0.62  # horizon row as a share of the image height


@dataclass(frozen=True)
class Camera:
    """Camera in the bay frame: position, eye height above sea, heading (0 = north), view."""

    x: float = 0.0
    z: float = 2500.0
    y: float = 50.0
    heading_deg: float = 0.0
    fov_deg: float = 72.0
    width: int = 1600
    height: int = 560


@dataclass
class Field:
    """A node raster in game metres, with the baked shading maps when asked for (0..1)."""

    h: np.ndarray
    x0: float
    z0: float
    cell: float
    ao: np.ndarray | None = None
    curvature: np.ndarray | None = None
    rock: np.ndarray | None = None


def load_baked(folder: Path, with_maps: bool = False) -> Field:
    """Height field of a baked collage folder (meta.json + height.u16), maps on request."""
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    g, ht = meta["grid"], meta["height"]
    raw = np.fromfile(folder / ht["file"], dtype="<u2").reshape(g["rows"], g["cols"])
    h = raw.astype(np.float32) * ht["scale_m"] + ht["offset_m"]
    f = Field(h, g["x0_m"], g["z0_m"], g["cell_m"])
    if with_maps:

        def u8(key: str) -> np.ndarray:
            a = np.fromfile(folder / meta["maps"][key]["file"], dtype=np.uint8)
            return a.reshape(g["rows"], g["cols"]).astype(np.float32) / 255.0

        f.ao, f.curvature, f.rock = u8("ao"), u8("curvature") * 2.0 - 1.0, u8("rock")
    return f


def load_real_field(cache: Path) -> Field:
    """The real island (Terrarium z13 at 25 m, summit fix) in the bay frame."""
    proj = Projection(*ORIGIN)
    with httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=60.0) as client:
        real = load_real(client, cache, proj)
    fix_summits(real, proj)
    return Field(real.h, real.x0, real.z0, real.cell)


def shading(f: Field) -> np.ndarray:
    """Colour per node: lowland green, laurel, upland heath, rock on steep faces, sea; lit."""
    gz, gx = np.gradient(f.h.astype(np.float64), f.cell)
    n = np.sqrt(gx * gx + gz * gz + 1.0)
    az, alt = math.radians(SUN_AZ_DEG), math.radians(SUN_ALT_DEG)
    lx, lz, ly = math.sin(az) * math.cos(alt), -math.cos(az) * math.cos(alt), math.sin(alt)
    lam = np.clip((-gx * lx + ly - gz * lz) / n, 0.0, 1.0)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    t = np.clip(f.h / 1850.0, 0, 1)[..., None]
    low = np.array([128, 150, 84], np.float32)
    mid = np.array([62, 104, 58], np.float32)
    high = np.array([150, 128, 96], np.float32)
    rock = np.array([118, 104, 92], np.float32)
    up = np.clip((t - 0.35) / 0.5, 0, 1)
    base = np.where(t < 0.35, low + (mid - low) * (t / 0.35), mid + (high - mid) * up)
    steep = np.clip((slope - ROCK_FROM_DEG) / ROCK_SPAN_DEG, 0, 1)
    if f.rock is not None:
        steep = f.rock
    base = base * (1 - steep[..., None]) + rock * steep[..., None]
    light = 0.22 + 1.05 * lam
    if f.ao is not None and f.curvature is not None:
        light = light * (0.35 + 0.65 * f.ao**1.5) * (1.0 + 0.3 * f.curvature)
    out = base * light[..., None]
    sea = np.array([38, 86, 140], np.float32)
    return np.where((f.h <= 0.5)[..., None], sea, out).astype(np.float32)


def render(f: Field, cam: Camera, title: str) -> Image.Image:
    """Perspective view: per image column a ray over the terrain, nearest hit per pixel row."""
    col = shading(f)
    hg = np.maximum(f.h, 0.0)
    focal = (cam.width / 2) / math.tan(math.radians(cam.fov_deg / 2))
    horizon = cam.height * HORIZON
    r = np.concatenate(
        [np.arange(20.0, 2000.0, 4.0), np.arange(2000.0, 8000.0, 10.0),
         np.arange(8000.0, 24000.0, 20.0)]
    )  # fmt: skip
    img = np.zeros((cam.height, cam.width, 3), np.float32)
    rows = np.arange(cam.height)
    sky_top, sky_bot = np.array([120, 160, 205.0]), np.array([214, 226, 236.0])
    haze = np.array([200, 214, 228], np.float32)
    sky = sky_top + (sky_bot - sky_top) * np.clip(rows / horizon, 0, 1)[:, None]
    head = math.radians(cam.heading_deg)
    for px in range(cam.width):
        ang = math.atan((px - cam.width / 2) / focal)
        dx, dz = math.sin(head + ang), -math.cos(head + ang)
        rr = (cam.z + r * dz - f.z0) / f.cell
        cc = (cam.x + r * dx - f.x0) / f.cell
        hh = sample_bilinear(hg, rr, cc)
        cs = np.stack([sample_bilinear(col[..., j], rr, cc) for j in range(3)], -1)
        y = horizon - (hh - cam.y) / (r * math.cos(ang)) * focal
        ymin = np.minimum.accumulate(y)
        k = np.searchsorted(-ymin, -rows - 0.5, side="left")
        hit = k < len(r)
        kk = np.minimum(k, len(r) - 1)
        fog = (1.0 - np.exp(-r[kk] / HAZE_M))[:, None]
        img[:, px] = np.where(hit[:, None], cs[kk] * (1 - fog) + haze * fog, sky)
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    dr = ImageDraw.Draw(im)
    dr.rectangle([0, 0, cam.width, 30], fill=(245, 243, 238))
    dr.text((10, 4), title, font=font(17, True), fill=(20, 20, 20))
    return im


def panel(images: list[Image.Image], cam: Camera) -> Image.Image:
    """Stack the views with a footer naming the camera."""
    foot = 26
    out = Image.new("RGB", (cam.width, cam.height * len(images) + foot), (245, 243, 238))
    for i, im in enumerate(images):
        out.paste(im, (0, i * cam.height))
    text = (
        f"Camera x {cam.x:.0f} m, z {cam.z:.0f} m, {cam.y:.0f} m above sea, heading "
        f"{cam.heading_deg:.0f} deg (0 = north), {cam.fov_deg:.0f} deg field of view, no vertical "
        "exaggeration. Sun from the west-south-west, 28 deg high. Rock colour above 38 deg."
    )
    ImageDraw.Draw(out).text((10, cam.height * len(images) + 4), text, font=font(13),
                             fill=(40, 40, 40))  # fmt: skip
    return out


def main(argv: list[str] | None = None) -> int:
    """Render the panels named on the command line. Returns the process exit code."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    ap = argparse.ArgumentParser(prog="tools.bake.collage.view", description=__doc__)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--panel", action="append", required=True, help='"Title=folder|real"')
    ap.add_argument("--cache", type=Path, default=Path(".cache"))
    ap.add_argument("--cam", type=float, nargs=4, default=(0.0, 2500.0, 50.0, 0.0),
                    metavar=("X", "Z", "Y", "HEADING"))  # fmt: skip
    ap.add_argument("--fov", type=float, default=72.0)
    a = ap.parse_args(argv)
    cam = Camera(a.cam[0], a.cam[1], a.cam[2], a.cam[3], a.fov)
    images = []
    for spec in a.panel:
        title, src = spec.split("=", 1)
        if src == "real":
            f = load_real_field(a.cache)
        else:
            f = load_baked(Path(src.removesuffix("+maps")), src.endswith("+maps"))
        images.append(render(f, cam, title))
    panel(images, cam).save(a.out)
    log.info("wrote %s", a.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
