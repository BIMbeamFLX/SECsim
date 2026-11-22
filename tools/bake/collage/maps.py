"""Shading maps of the collage for the client: sky openness, curvature and a rock mask (u8).

All three lie on the height raster. They make ridges, Ribeiras and rock faces readable from far
away, where the mesh is thinned out and the client's per-node normals alone look smooth:

- openness (ao.u8): share of the sky above the local tangent plane, 16 headings, horizons
  searched up to 1.6 km. Valleys and gorges are dark, ridges and plains open (255).
- curvature (curvature.u8): 128 + 127 tanh(h - Gauss 50 m over 20 m + h - Gauss 150 m over
  60 m); above 128 convex (ridges, spurs), below 128 concave (valley floors).
- rock (rock.u8): bare rock share: steep faces (34 to 52 deg), sharp convex edges, the summit
  belt above about 1650 m and OSM rock inside the cores; broken up by noise, 0 at sea.
"""

from __future__ import annotations

import math

import numpy as np

from ..terrain import gaussian_smooth
from .fields import noise, slope_deg, smoothstep

HEADINGS = 16
REACH_M = (25.0, 50.0, 75.0, 100.0, 150.0, 200.0, 300.0, 400.0, 600.0, 800.0, 1100.0, 1600.0)
PLANE_SIGMA_M = 50.0  # tangent plane from the gradient of the height smoothed this much
CURV_SCALES = ((50.0, 20.0), (150.0, 60.0))  # (Gauss sigma m, height difference for tanh 1)
ROCK_SLOPE_DEG = (34.0, 52.0)
ROCK_HIGH_M = 1650.0
ROCK_CLASS = 7  # cover.ROCK
URBAN_CLASS = 2  # cover.URBAN


def shifted(a: np.ndarray, dr: int, dc: int) -> np.ndarray:
    """a moved by (dr, dc) cells: out[r, c] = a[r + dr, c + dc], edges replicated."""
    rows, cols = a.shape
    ri = np.clip(np.arange(rows) + dr, 0, rows - 1)
    ci = np.clip(np.arange(cols) + dc, 0, cols - 1)
    return a[np.ix_(ri, ci)]


def openness(h: np.ndarray, cell: float) -> np.ndarray:
    """Sky share above the local tangent plane in 0..1 (1 = open)."""
    g = np.maximum(h, 0.0).astype(np.float32)
    gz, gx = np.gradient(gaussian_smooth(g, PLANE_SIGMA_M / cell).astype(np.float64), cell)
    acc = np.zeros(h.shape, np.float64)
    for k in range(HEADINGS):
        a = 2.0 * math.pi * k / HEADINGS
        ux, uz = math.sin(a), -math.cos(a)
        best = np.zeros(h.shape, np.float64)
        for d in REACH_M:
            dc, dr = int(round(d * ux / cell)), int(round(d * uz / cell))
            if dc == 0 and dr == 0:
                continue
            dist = math.hypot(dc, dr) * cell
            plane = gx * dc * cell + gz * dr * cell  # tangent plane rise toward that node
            best = np.maximum(best, (shifted(g, dr, dc) - g - plane) / dist)
        acc += 1.0 - np.sin(np.arctan(best))
    return (acc / HEADINGS).astype(np.float32)


def curvature(h: np.ndarray, cell: float) -> np.ndarray:
    """Signed curvature in -1..1: positive on ridges, negative in valleys (two scales)."""
    g = np.maximum(h, 0.0).astype(np.float32)
    c = sum((g - gaussian_smooth(g, s / cell)) / depth for s, depth in CURV_SCALES)
    return np.tanh(c).astype(np.float32)


def rock_share(
    h: np.ndarray, land: np.ndarray, cover: np.ndarray, xs: np.ndarray, zs: np.ndarray
) -> np.ndarray:
    """Bare rock share in 0..1 per node (see module doc)."""
    cell = float(xs[1] - xs[0])
    xx, zz = np.meshgrid(xs, zs)
    sl = slope_deg(np.maximum(h, 0.0), cell)
    curv = curvature(h, cell)
    n = 0.5 * noise(xx, zz, 120.0, 2100) + 0.3 * noise(xx, zz, 45.0, 2101)
    lo, hi = ROCK_SLOPE_DEG
    steep = smoothstep((sl - lo + 6.0 * n) / (hi - lo))
    edge = smoothstep((curv - 0.55) / 0.35) * smoothstep((sl - 25.0) / 15.0)
    high = smoothstep((h - ROCK_HIGH_M + 80.0 * n) / 120.0)
    r = np.maximum.reduce([steep, 0.7 * edge, 0.8 * high])
    r = np.where(cover == ROCK_CLASS, np.maximum(r, 0.85), r)
    r = np.where(cover == URBAN_CLASS, 0.4 * r, r)
    return np.where(land, r, 0.0).astype(np.float32)


def to_u8(v: np.ndarray, lo: float, hi: float) -> np.ndarray:
    """Map lo..hi linearly to 0..255 (rounded, clipped)."""
    return np.clip(np.round((v - lo) / (hi - lo) * 255.0), 0, 255).astype(np.uint8)


def shading_maps(
    h: np.ndarray, land: np.ndarray, cover: np.ndarray, xs: np.ndarray, zs: np.ndarray
) -> dict[str, np.ndarray]:
    """The three u8 maps on the height raster: ao, curvature, rock."""
    cell = float(xs[1] - xs[0])
    ao = np.where(land, openness(h, cell), 1.0)
    curv = np.where(land, curvature(h, cell), 0.0)
    return {
        "ao": to_u8(ao, 0.0, 1.0),
        "curvature": np.clip(np.round(128.0 + 127.0 * curv), 1, 255).astype(np.uint8),
        "rock": to_u8(rock_share(h, land, cover, xs, zs), 0.0, 1.0),
    }


MAP_KEYS = ("ao", "curvature", "rock")
MEANING = {
    "ao": "sky share above the local tangent plane, 0 closed .. 255 open (horizons to 1.6 km)",
    "curvature": "128 flat, above 128 convex (ridges), below 128 concave (valleys); 2 scales",
    "rock": "bare rock share 0 .. 255 (steep faces, sharp edges, summit belt, OSM rock)",
}


def map_stats(m: dict[str, np.ndarray], land: np.ndarray) -> dict[str, list[int]]:
    """p10 / p50 / p90 of every map on land."""
    return {k: [int(np.percentile(m[k][land], q)) for q in (10, 50, 90)] for k in MAP_KEYS}
