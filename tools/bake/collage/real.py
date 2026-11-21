"""Real island raster (Terrarium z13 at 25 m in the bay frame), summit fix and patch geometry."""

from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path

import httpx
import numpy as np

from .. import terrain
from ..geo import BBox, Projection
from .fields import Rect
from .layout import CELL_M, REAL_BBOX, REAL_ZOOM, S_IN, SUMMITS, PatchSpec

OUTSIDE_M = -50.0  # real_at outside the raster: open sea
SUMMIT_SMOOTH_M = (600.0, 600.0)  # full smoothing within 600 m of a summit, fading to 1200 m
SUMMIT_BUMP_SIGMA_M = 140.0
SUMMIT_SEARCH_M = 150.0


@dataclass
class RealRaster:
    """Node raster of the real island: node (row, col) at (x0 + col * cell, z0 + row * cell)."""

    h: np.ndarray
    x0: float
    z0: float
    cell: float

    def at(self, x: np.ndarray, z: np.ndarray) -> np.ndarray:
        """Bilinear height at real local metres; outside the raster OUTSIDE_M (sea)."""
        cols = (x - self.x0) / self.cell
        rows = (z - self.z0) / self.cell
        v = terrain.sample_bilinear(self.h, rows, cols)
        out = (cols < 0) | (rows < 0) | (cols > self.h.shape[1] - 1) | (rows > self.h.shape[0] - 1)
        v[out] = OUTSIDE_M
        return v

    def node_x(self) -> np.ndarray:
        """Return the x coordinate of every column."""
        return self.x0 + np.arange(self.h.shape[1]) * self.cell

    def node_z(self) -> np.ndarray:
        """Return the z coordinate of every row."""
        return self.z0 + np.arange(self.h.shape[0]) * self.cell


def resample_real(
    mosaic: np.ndarray,
    tile_x0: int,
    tile_y0: int,
    zoom: int,
    proj: Projection,
    bbox: BBox,
    cell: float = CELL_M,
) -> RealRaster:
    """Resample a tile mosaic onto a cell-multiple raster covering bbox in the bay frame."""
    wx, sz = proj.to_local(bbox.west, bbox.south)
    ex, nz = proj.to_local(bbox.east, bbox.north)
    xs = np.arange(np.floor(wx / cell) * cell, ex, cell)
    zs = np.arange(np.floor(nz / cell) * cell, sz, cell)
    xx, zz = np.meshgrid(xs, zs)
    lon, lat = proj.to_lonlat(xx, zz)
    px, py = terrain.lonlat_to_pixel(lon, lat, zoom)
    h = terrain.sample_bilinear(
        mosaic, py - tile_y0 * terrain.TILE_SIZE - 0.5, px - tile_x0 * terrain.TILE_SIZE - 0.5
    )
    return RealRaster(h.astype(np.float32), float(xs[0]), float(zs[0]), cell)


def load_real(client: httpx.Client, cache_dir: Path, proj: Projection) -> RealRaster:
    """Return the real 25 m raster of the island (tiles from the cache or downloaded)."""
    bbox = BBox(*REAL_BBOX)
    mosaic, tx0, ty0 = terrain.load_mosaic(client, bbox, REAL_ZOOM, cache_dir)
    return resample_real(mosaic, tx0, ty0, REAL_ZOOM, proj, bbox)


def fix_summits(real: RealRaster, proj: Projection) -> dict[int, dict[str, float]]:
    """Smooth Terrarium step bands near the summits and lift them to OSM ele (in place).

    Within 600 m of a summit the raster is replaced by its Gauss-smoothed copy (fading out to
    1200 m), then a Gaussian bump (sigma 140 m) lifts the highest node within 150 m to ele.
    """
    xx, zz = np.meshgrid(real.node_x(), real.node_z())
    r = real.h
    rep: dict[int, dict[str, float]] = {}
    sm = terrain.gaussian_smooth(r.astype(np.float32), 2.0)
    full, fade = SUMMIT_SMOOTH_M
    for nr, (lat, lon, ele) in SUMMITS.items():
        x, z = proj.to_local(lon, lat)
        d = np.hypot(xx - x, zz - z)
        wsm = np.clip(1.0 - (d - full) / fade, 0, 1)
        r[:] = r * (1 - wsm) + sm * wsm
        before = float(r[d < SUMMIT_SEARCH_M].max())
        bump = (ele - before) * np.exp(-(d**2) / (2 * SUMMIT_BUMP_SIGMA_M**2))
        r += bump.astype(r.dtype)
        rep[nr] = {
            "raster_max_150m_before_m": round(before, 1),
            "target_osm_m": ele,
            "after_m": round(float(r[d < SUMMIT_SEARCH_M].max()), 1),
        }
    return rep


@dataclass(frozen=True)
class Patch:
    """A placed patch: real core rect, offset (dx, dz), game core rect and rim rect."""

    name: str
    places: tuple[int, ...]
    kind: str
    bbox: tuple[float, float, float, float]  # real lon/lat W, S, E, N
    real: Rect
    dx: float
    dz: float
    game: Rect
    rim: Rect


def place_patch(spec: PatchSpec, proj: Projection, cell: float = CELL_M) -> Patch:
    """Snap the real rect to the raster and move its centre to the game target (25 m steps)."""
    real = spec.real
    x0, z0 = math.floor(real[0] / cell) * cell, math.floor(real[1] / cell) * cell
    x1, z1 = math.ceil(real[2] / cell) * cell, math.ceil(real[3] / cell) * cell
    if spec.target is None:
        dx = dz = 0.0
    else:
        dx = round((spec.target[0] - (x0 + x1) / 2) / cell) * cell
        dz = round((spec.target[1] - (z0 + z1) / 2) / cell) * cell
    w, n = proj.to_lonlat(x0, z0)
    e, s = proj.to_lonlat(x1, z1)
    g = (x0 + dx, z0 + dz, x1 + dx, z1 + dz)
    return Patch(
        name=spec.name,
        places=spec.places,
        kind=spec.kind,
        bbox=(round(w, 4), round(s, 4), round(e, 4), round(n, 4)),
        real=(x0, z0, x1, z1),
        dx=float(dx),
        dz=float(dz),
        game=g,
        rim=(g[0] - S_IN, g[1] - S_IN, g[2] + S_IN, g[3] + S_IN),
    )


def place_patches(specs: tuple[PatchSpec, ...], proj: Projection) -> list[Patch]:
    """Place every patch and refuse overlapping rims."""
    out = [place_patch(s, proj) for s in specs]
    for i, a in enumerate(out):
        for b in out[i + 1 :]:
            ra, rb = a.rim, b.rim
            if ra[0] < rb[2] and rb[0] < ra[2] and ra[1] < rb[3] and rb[1] < ra[3]:
                raise ValueError(f"rims overlap: {a.name} and {b.name}")
    return out


def place_donors(specs: tuple[PatchSpec, ...], proj: Projection) -> list[Patch]:
    """Place fill donors (guidance only, may overlap rims)."""
    return [place_patch(s, proj) for s in specs]
