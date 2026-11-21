"""Measurements of the collage: shape, core fidelity, Funchal gap windows, detail-world match."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import numpy as np

from .. import terrain
from ..geo import Grid
from .fields import max_window, rect_dist, shape_stats, slope_deg
from .layout import CELL_M, GAP_FUNCHAL_N
from .real import Patch, RealRaster

GAP_REGION_X = (-3200.0, 2350.0)  # window test region of the v5 cross-check (gapwin5)
GAP_GRADE_X = (-2350.0, -1000.0)  # columns over which the mean edge-to-edge grade is taken


def core_fidelity(
    h: np.ndarray,
    xs: np.ndarray,
    zs: np.ndarray,
    land: np.ndarray,
    patches: list[Patch],
    source: RealRaster,
    terrarium: RealRaster,
    land_floor_m: float = 0.0,
) -> dict[str, Any]:
    """Per core: land cells, max |h - source| (summit-fixed raster), bit identity to Terrarium.

    Also compares the uint16 codes of the output with the codes of the source on core land.
    The sources are raised to land_floor_m first, as the bake raises low coast land; the count
    of raised nodes is reported as coast_floor_nodes.
    """
    xx, zz = np.meshgrid(xs, zs)
    out: dict[str, Any] = {}
    worst = 0.0
    code_mismatch = 0
    floored = 0
    for p in patches:
        ins = (rect_dist(xx, zz, p.game) == 0) & land
        src = source.at(xx[ins] - p.dx, zz[ins] - p.dz)
        floored += int((src < land_floor_m).sum())
        src = np.maximum(src, land_floor_m).astype(src.dtype)
        raw = terrarium.at(xx[ins] - p.dx, zz[ins] - p.dz)
        raw = np.maximum(raw, land_floor_m).astype(raw.dtype)
        dev = float(np.abs(h[ins] - src).max()) if ins.any() else 0.0
        mism = int((terrain.encode_height(h[ins]) != terrain.encode_height(src)).sum())
        worst = max(worst, dev)
        code_mismatch += mism
        out[p.name] = {
            "land_km2": round(float(ins.sum()) * CELL_M * CELL_M / 1e6, 2),
            "max_abs_dev_m": round(dev, 4),
            "bit_identical_to_terrarium": bool(np.array_equal(h[ins], raw)),
            "u16_code_mismatches": mism,
        }
    return {
        "per_patch": out,
        "max_abs_dev_m": round(worst, 4),
        "u16_code_mismatches": code_mismatch,
        "coast_floor_nodes": floored,
    }


def gap_report(
    h: np.ndarray, xs: np.ndarray, zs: np.ndarray, patches: list[Patch]
) -> dict[str, Any]:
    """Funchal - summit gap: steepest 0.5 x 1.5 km window, slope percentiles, mean grade."""
    sm = next(p for p in patches if p.name == "summit").game
    land = h > 0
    xx, zz = np.meshgrid(xs, zs)
    gap = (xx >= GAP_REGION_X[0]) & (xx <= GAP_REGION_X[1]) & (zz >= sm[3]) & (zz <= GAP_FUNCHAL_N)
    hh = h.astype(np.float64)
    v, r0, c0, kr, kc = max_window(hh, land, CELL_M, 500.0, 1500.0, gap)
    sl = slope_deg(hh, CELL_M)[gap & land]
    cols = (xs >= GAP_GRADE_X[0]) & (xs <= GAP_GRADE_X[1])
    rn = int(round((sm[3] - zs[0]) / CELL_M))
    rs = int(round((GAP_FUNCHAL_N - zs[0]) / CELL_M))
    hs, hn = float(hh[rs, cols].mean()), float(hh[rn, cols].mean())
    width = GAP_FUNCHAL_N - sm[3]
    return {
        "gap_m": round(width),
        "max_window_deg": round(v, 1),
        "window_at": [
            float(xs[c0] + kc * CELL_M / 2),
            float(zs[r0] + kr * CELL_M / 2),
            "NS" if kr > kc else "EW",
        ],
        "slope_p50_p90_p99_deg": [round(float(np.percentile(sl, q)), 1) for q in (50, 90, 99)],
        "over45_pct": round(float((sl > 45).mean() * 100), 1),
        "edge_heights_m": [round(hs), round(hn)],
        "mean_grade_deg": round(math.degrees(math.atan((hn - hs) / width)), 1),
    }


def detail_world_match(
    h: np.ndarray, xs: np.ndarray, zs: np.ndarray, funchal: Patch, world_dir: Path
) -> dict[str, Any] | None:
    """Height difference on land between the collage and the baked detail world (public/world).

    Shared points are the collage nodes inside the Funchal core and inside the world extent where
    both are land; the world is sampled bilinearly. None when the world is not baked.
    """
    meta_path = world_dir / "meta.json"
    if not meta_path.exists():
        return None
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    g = meta["grid"]
    grid = Grid(g["cols"], g["rows"], meta["size_m"]["x"], meta["size_m"]["z"])
    raw = np.fromfile(world_dir / meta["height"]["file"], dtype="<u2")
    world = (
        raw.astype(np.float32) * meta["height"]["scale_m"] + meta["height"]["offset_m"]
    ).reshape(grid.rows, grid.cols)
    xx, zz = np.meshgrid(xs, zs)
    hx, hz = grid.size_x / 2, grid.size_z / 2
    ins = (rect_dist(xx, zz, funchal.game) == 0) & (np.abs(xx) <= hx) & (np.abs(zz) <= hz)
    cols = (xx[ins] + hx) / grid.cell_x
    rows = (zz[ins] + hz) / grid.cell_z
    w = terrain.sample_bilinear(world, rows, cols)
    c = h[ins]
    both = (w > 0.5) & (c > 0.0)
    d = (w - c)[both].astype(np.float64)
    a = np.abs(d)
    only_c = int(((c > 0.0) & ~(w > 0.5)).sum())
    only_w = int(((w > 0.5) & ~(c > 0.0)).sum())
    return {
        "shared_land_nodes": int(both.sum()),
        "world_minus_collage_mean_m": round(float(d.mean()), 2),
        "abs_p50_p90_p99_m": [round(float(np.percentile(a, q)), 2) for q in (50, 90, 99)],
        "abs_max_m": round(float(a.max()), 2),
        "rms_m": round(float(np.sqrt((d * d).mean())), 2),
        "land_only_in_collage_nodes": only_c,
        "land_only_in_world_nodes": only_w,
        "note": "world: z14 tiles at 8 m, graded under roads and buildings, OSM coastline; "
        "collage: z13 at 25 m, ungraded. The client shows the detail world inside the bay.",
    }


def shape(land: np.ndarray, xs: np.ndarray, zs: np.ndarray, real: RealRaster) -> dict[str, Any]:
    """Shape of the collage land and the real island for reference."""
    st = shape_stats(land, xs, zs)
    rl = real.h > 0
    rs = shape_stats(rl, real.node_x(), real.node_z())
    st["axis_ratio_real_madeira"] = rs["axis_ratio"]
    st["real_madeira_km2"] = rs["land_km2"]
    st["max_height_m"] = None
    return st
