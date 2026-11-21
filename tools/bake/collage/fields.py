"""Raster helpers of the collage bake: noise, distances, masks, components, windows.

All functions work on numpy arrays in game metres (x east, z south) and are deterministic.
"""

from __future__ import annotations

import math
from collections import deque

import numpy as np

from ..terrain import sample_bilinear

Rect = tuple[float, float, float, float]
SQRT2_CHAMFER = 1.414  # diagonal step of chamfer() (kept from the accepted v5 prototype)
SQRT2 = 1.41421356
NOISE_SPAN_M = 60000.0  # value-noise lattice covers +-30 km around the origin


def noise(x: np.ndarray, z: np.ndarray, cell_m: float, seed: int) -> np.ndarray:
    """Smooth value noise in [-1, 1] on a world-fixed lattice (same at every grid resolution)."""
    rng = np.random.default_rng(seed)
    n = int(NOISE_SPAN_M / cell_m) + 3
    g = rng.uniform(-1, 1, (n, n))
    cx = (x + NOISE_SPAN_M / 2) / cell_m
    cz = (z + NOISE_SPAN_M / 2) / cell_m
    c0, r0 = np.floor(cx).astype(int), np.floor(cz).astype(int)
    fx, fz = cx - c0, cz - r0
    fx, fz = fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)
    return (
        g[r0, c0] * (1 - fx) * (1 - fz)
        + g[r0, c0 + 1] * fx * (1 - fz)
        + g[r0 + 1, c0] * (1 - fx) * fz
        + g[r0 + 1, c0 + 1] * fx * fz
    )


def smoothstep(t: np.ndarray) -> np.ndarray:
    """Cubic ease of t clipped to [0, 1]."""
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def softmax(logits: np.ndarray) -> np.ndarray:
    """Softmax over axis 0."""
    w = np.exp(logits - logits.max(0))
    return w / w.sum(0)


def rect_dist(x: np.ndarray, z: np.ndarray, r: Rect) -> np.ndarray:
    """Euclidean distance from points to an axis-aligned rect (x0, z0, x1, z1), 0 inside."""
    x0, z0, x1, z1 = r
    dx = np.maximum(np.maximum(x0 - x, 0), x - x1)
    dz = np.maximum(np.maximum(z0 - z, 0), z - z1)
    return np.hypot(dx, dz)


def chamfer(src: np.ndarray, steps: int, cell: float) -> np.ndarray:
    """Approximate distance in m to the nearest True cell (8-neighbour chamfer, steps passes)."""
    d = np.where(src, 0.0, 1e9)
    diag = cell * SQRT2_CHAMFER
    for _ in range(steps):
        p = np.pad(d, 1, constant_values=1e9)
        cand = [
            p[1:-1, :-2] + cell,
            p[1:-1, 2:] + cell,
            p[:-2, 1:-1] + cell,
            p[2:, 1:-1] + cell,
            p[:-2, :-2] + diag,
            p[:-2, 2:] + diag,
            p[2:, :-2] + diag,
            p[2:, 2:] + diag,
        ]
        d = np.minimum(d, np.minimum.reduce(cand))
    return d


def signed_dist(mask: np.ndarray, steps: int, cell: float) -> np.ndarray:
    """Signed distance in m to the mask edge: positive inside, negative outside, clipped."""
    lim = steps * cell
    d_in = np.minimum(chamfer(~mask, steps, cell), lim)
    d_out = np.minimum(chamfer(mask, steps, cell), lim)
    return np.where(mask, d_in, -d_out).astype(np.float32)


def shift_max(e: np.ndarray, steps: int, fade: float, cell: float) -> np.ndarray:
    """Max-plus propagation: E(x) = max_j (E_j - fade * dist), 8-neighbour chamfer."""
    e = e.copy()
    a = fade * cell
    b = fade * cell * SQRT2
    for _ in range(steps):
        p = np.pad(e, 1, constant_values=-1e9)
        e = np.maximum.reduce(
            [
                e,
                p[1:-1, :-2] - a,
                p[1:-1, 2:] - a,
                p[:-2, 1:-1] - a,
                p[2:, 1:-1] - a,
                p[:-2, :-2] - b,
                p[:-2, 2:] - b,
                p[2:, :-2] - b,
                p[2:, 2:] - b,
            ]
        )
    return e


def inside_poly(x: np.ndarray, z: np.ndarray, poly: list[tuple[float, float]]) -> np.ndarray:
    """Even-odd point-in-polygon test, vectorised over the grid."""
    ins = np.zeros(x.shape, bool)
    n = len(poly)
    for i in range(n):
        x1, z1 = poly[i]
        x2, z2 = poly[(i + 1) % n]
        if z1 == z2:
            continue
        hit = ((z1 > z) != (z2 > z)) & (x < (x2 - x1) * (z - z1) / (z2 - z1) + x1)
        ins ^= hit
    return ins


def edge_cells(mask: np.ndarray) -> np.ndarray:
    """True where a mask cell has a 4-neighbour outside the mask."""
    nb = np.zeros_like(mask)
    nb[1:, :] |= ~mask[:-1, :]
    nb[:-1, :] |= ~mask[1:, :]
    nb[:, 1:] |= ~mask[:, :-1]
    nb[:, :-1] |= ~mask[:, 1:]
    return mask & nb


def label_components(mask: np.ndarray) -> tuple[np.ndarray, int]:
    """4-connected component labels (BFS, row-major seed order). Returns (labels, count)."""
    lab = np.zeros(mask.shape, np.int32)
    rows, cols = mask.shape
    n = 0
    flat = mask.ravel()
    lf = lab.ravel()
    for start in np.flatnonzero(flat):
        if lf[start]:
            continue
        n += 1
        lf[start] = n
        q = deque([int(start)])
        while q:
            i = q.popleft()
            r, c = divmod(i, cols)
            for j, ok in (
                (i - 1, c > 0),
                (i + 1, c < cols - 1),
                (i - cols, r > 0),
                (i + cols, r < rows - 1),
            ):
                if ok and flat[j] and not lf[j]:
                    lf[j] = n
                    q.append(j)
    return lab, n


def resample(
    h: np.ndarray, xs: np.ndarray, zs: np.ndarray, xs2: np.ndarray, zs2: np.ndarray
) -> np.ndarray:
    """Bilinear resample of a node raster (xs, zs) onto finer nodes (xs2, zs2)."""
    cell = xs[1] - xs[0]
    xx, zz = np.meshgrid(xs2, zs2)
    return sample_bilinear(h, (zz - zs[0]) / cell, (xx - xs[0]) / cell)


def smooth_x(a: np.ndarray, cell: float, sigma_m: float) -> np.ndarray:
    """Gaussian smoothing along axis 1 (x), edge-padded, float64."""
    s = sigma_m / cell
    r = max(1, int(3 * s))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / max(s, 1e-6)) ** 2)
    k /= k.sum()
    p = np.pad(a, ((0, 0), (r, r)), mode="edge")
    out = np.zeros_like(a, dtype=np.float64)
    for i, w in enumerate(k):
        out += w * p[:, i : i + a.shape[1]]
    return out


def slope_deg(h: np.ndarray, cell: float) -> np.ndarray:
    """Per-cell slope in degrees (central differences)."""
    gz, gx = np.gradient(h.astype(np.float64), cell)
    return np.degrees(np.arctan(np.hypot(gx, gz)))


def box_mean(a: np.ndarray, w: np.ndarray, kr: int, kc: int) -> tuple[np.ndarray, np.ndarray]:
    """Weighted mean over every kr x kc box (valid part) and the weight share of the box."""
    s_ = np.pad(np.cumsum(np.cumsum(a * w, 0), 1), ((1, 0), (1, 0)))
    w_ = np.pad(np.cumsum(np.cumsum(w, 0), 1), ((1, 0), (1, 0)))
    s = s_[kr:, kc:] - s_[:-kr, kc:] - s_[kr:, :-kc] + s_[:-kr, :-kc]
    n = w_[kr:, kc:] - w_[:-kr, kc:] - w_[kr:, :-kc] + w_[:-kr, :-kc]
    return s / np.maximum(n, 1e-9), n / (kr * kc)


def max_window(
    h: np.ndarray,
    land: np.ndarray,
    cell: float,
    a_m: float = 500.0,
    b_m: float = 1500.0,
    region: np.ndarray | None = None,
    min_land: float = 0.9,
) -> tuple[float, int, int, int, int]:
    """Steepest mean slope over a_m x b_m windows, both orientations: (deg, r0, c0, kr, kc).

    A window counts when at least min_land of it is land and, with a region, when more than
    half of it lies in the region.
    """
    sl = slope_deg(h, cell)
    w = land.astype(np.float64)
    best = (-1.0, 0, 0, 0, 0)
    for kr, kc in ((int(a_m / cell), int(b_m / cell)), (int(b_m / cell), int(a_m / cell))):
        m, share = box_mean(sl, w, kr, kc)
        ok = share >= min_land
        if region is not None:
            reg, _ = box_mean(region.astype(np.float64), np.ones_like(w), kr, kc)
            ok &= reg > 0.5
        m = np.where(ok, m, -1.0)
        i = np.unravel_index(int(np.argmax(m)), m.shape)
        if m[i] > best[0]:
            best = (float(m[i]), int(i[0]), int(i[1]), kr, kc)
    return best


def shape_stats(land: np.ndarray, xs: np.ndarray, zs: np.ndarray) -> dict[str, object]:
    """Area, extent and principal-axis elongation of the land."""
    cell = float(xs[1] - xs[0])
    xx, zz = np.meshgrid(xs, zs)
    lr, lc = np.nonzero(land)
    cov = np.cov(np.stack([xx[land], zz[land]]))
    ev, vec = np.linalg.eigh(cov)
    ang = math.degrees(math.atan2(vec[1, 1], vec[0, 1]))
    return {
        "land_km2": round(float(land.sum()) * cell * cell / 1e6, 1),
        "x_m": [float(xs[lc.min()]), float(xs[lc.max()])],
        "z_m": [float(zs[lr.min()]), float(zs[lr.max()])],
        "size_km": [
            round(float(xs[lc.max()] - xs[lc.min()]) / 1000, 1),
            round(float(zs[lr.max()] - zs[lr.min()]) / 1000, 1),
        ],
        "axis_ratio": round(math.sqrt(ev[1] / ev[0]), 2),
        "major_axis_deg_from_east": round(ang, 1),
    }
