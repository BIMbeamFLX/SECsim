"""Front ridge: a designed Poiso-like ridge in the filler between Funchal and the summit massif.

Felix (2026-11-21): the view from the bay is layered and only the top of the massif shows. On
the real island the Poiso ridge does this; in the compact collage the massif is 7.7 km from the
bay instead of 11.3 km and nothing stands in front of it.

The ridge is designed for the bay eye (RIDGE_EYE). Each crest point carries a view angle: the
crest stands that many degrees above the eye's horizon. Behind the crest the ground is held
below the sightline over the crest (minus a margin and a trough), so from the bay the crest is
the skyline and only what rises above that line (the top of the massif) shows. The road over the
ridge crosses at a saddle (RIDGE_PASS, the Poiso pass), as ER103/ER202 does on the real island.

The ridge works on the smoothed field and adds the difference, so the relief texture stays. Cores
stay untouched: the change fades out RIDGE_CORE_FADE_M from every core and away from the gorge
floors and the shore.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from ..terrain import gaussian_smooth
from .fields import chamfer, max_window, noise, rect_dist, shift_max, smoothstep
from .layout import (
    CELL_M,
    RIDGE_BACK_SLOPE,
    RIDGE_CORE_FADE_M,
    RIDGE_CREST,
    RIDGE_EYE,
    RIDGE_FRONT_SLOPE,
    RIDGE_KNOLL_M,
    RIDGE_MARGIN_M,
    RIDGE_MAX_CUT_SLOPE,
    RIDGE_PASS,
    RIDGE_REACH_M,
    RIDGE_ROUND_M,
    RIDGE_SMOOTH_M,
    RIDGE_TROUGH,
    RIDGE_X_FADE,
)
from .real import Patch

SMOOTH_K_M = 30.0  # width of the smooth min / max that joins crest, ceiling and terrain


def smax(a: np.ndarray, b: np.ndarray, k: float = SMOOTH_K_M) -> np.ndarray:
    """Smooth maximum (polynomial, width k)."""
    h = np.clip(0.5 + 0.5 * (a - b) / k, 0.0, 1.0)
    return b + (a - b) * h + k * h * (1.0 - h)


def smin(a: np.ndarray, b: np.ndarray, k: float = SMOOTH_K_M) -> np.ndarray:
    """Smooth minimum (polynomial, width k)."""
    return -smax(-a, -b, k)


def crest_line(x: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Crest z and view angle (deg) at x, interpolated between the RIDGE_CREST points."""
    p = np.array(RIDGE_CREST, float)
    return np.interp(x, p[:, 0], p[:, 1]), np.interp(x, p[:, 0], p[:, 2])


def eye_dist(x: np.ndarray, z: np.ndarray) -> np.ndarray:
    """Horizontal distance from the bay eye (m)."""
    return np.hypot(x - RIDGE_EYE[0], z - RIDGE_EYE[1])


@dataclass
class RidgeResult:
    """Height field with the front ridge and the figures of the step."""

    h: np.ndarray
    added: np.ndarray
    report: dict[str, object]


def crest_frame(xx: np.ndarray, zz: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Meandering crest z per node and u (m north of the crest, + behind)."""
    zc, _ = crest_line(xx[0])
    zc = zc[None, :] + 110.0 * noise(xx, zz * 0.0, 900.0, 1210)  # crest meanders
    return zc, zc - zz


def ridge_target(
    hs: np.ndarray, xx: np.ndarray, zz: np.ndarray, floor: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    """Designed heights on the smoothed field: crest raised, ground behind it held down.

    The ground behind is never cut below floor (the slope limit from the untouched land).
    Returns the target and the crest height per node.
    """
    _, theta = crest_line(xx[0])
    zc, u = crest_frame(xx, zz)
    rc = eye_dist(xx, zc)
    hc = RIDGE_EYE[2] + rc * np.tan(np.radians(theta))[None, :]
    # knolls and notches, always at or below the designed angle
    knolls = 0.5 * (noise(xx, zz * 0.0, 520.0, 1211) + noise(xx, zz * 0.0, 1300.0, 1212))
    hc = hc - RIDGE_KNOLL_M * (1.0 - knolls)
    px, pdepth, pwidth = RIDGE_PASS[0], RIDGE_PASS[2], RIDGE_PASS[3]
    hc = hc - pdepth * np.exp(-(((xx - px) / pwidth) ** 2))
    rr = RIDGE_ROUND_M
    slope = np.where(u < 0.0, RIDGE_FRONT_SLOPE, RIDGE_BACK_SLOPE)
    crest = hc - slope * (np.sqrt(u * u + rr * rr) - rr)
    raised = smax(hs, crest)
    # sightline from the eye over the crest; behind the crest the ground stays below it
    line = RIDGE_EYE[2] + eye_dist(xx, zz) * (hc - RIDGE_EYE[2]) / rc
    ut, wt, dt = RIDGE_TROUGH
    margin = RIDGE_MARGIN_M * smoothstep(u / 200.0) + dt * np.exp(-(((u - ut) / wt) ** 2))
    ceiling = np.where(u > 0.0, smax(line - margin, floor), 1e6)
    target = np.where(u > 0.0, smin(raised, ceiling), raised)
    return target.astype(np.float32), hc.astype(np.float32)


def ridge_weight(
    xx: np.ndarray,
    zz: np.ndarray,
    u: np.ndarray,
    land: np.ndarray,
    patches: list[Patch],
    valley_d: np.ndarray,
) -> np.ndarray:
    """Share of the designed ridge per node: 0 in cores, at the shore, on gorge floors, far off."""
    x0, x1, x2, x3 = RIDGE_X_FADE
    wx = smoothstep((xx - x0) / (x1 - x0)) * (1.0 - smoothstep((xx - x2) / (x3 - x2)))
    front, back = RIDGE_REACH_M
    wu = smoothstep((u + front) / 400.0) * (1.0 - smoothstep((u - back) / 400.0))
    dcore = np.min(np.stack([rect_dist(xx, zz, p.game) for p in patches]), 0)
    c0, c1 = RIDGE_CORE_FADE_M
    wc = smoothstep((dcore - c0) / (c1 - c0))
    dsea = chamfer(~land, 24, CELL_M)
    ws = smoothstep(dsea / 500.0)
    wv = smoothstep((valley_d - 60.0) / 300.0)
    return (wx * wu * wc * ws * wv * land).astype(np.float32)


def bay_view(h: np.ndarray, xs: np.ndarray, zs: np.ndarray, summit: Patch) -> dict[str, float]:
    """From the bay eye, over the azimuths of the ridge: what shows behind the crest.

    behind: land 150 m to 1.5 km north of the crest. Reports the share of the filler there
    (outside the summit core) seen from the eye, and the largest angle by which anything behind
    the crest (the top of the massif) rises above the crest and everything in front.
    """
    ex, ez, ey = RIDGE_EYE
    cell = float(xs[1] - xs[0])
    seen = total = 0
    above = []
    g = summit.game
    for ang in np.arange(-32.0, 20.0, 0.5):
        a = math.radians(ang)
        r = np.arange(200.0, 14000.0, cell / 2)
        x, z = ex + r * math.sin(a), ez - r * math.cos(a)
        c = np.round((x - xs[0]) / cell).astype(int)
        rw = np.round((z - zs[0]) / cell).astype(int)
        ok = (c >= 0) & (c < len(xs)) & (rw >= 0) & (rw < len(zs))
        r, x, z, c, rw = r[ok], x[ok], z[ok], c[ok], rw[ok]
        hh = h[rw, c]
        e = np.degrees(np.arctan2(hh - ey, r))
        _, u = crest_frame(x[None, :], z[None, :])
        behind = (u[0] > 150.0) & (u[0] < 1500.0) & (hh > 0)
        front = u[0] <= 0.0
        if not behind.any() or not front.any():
            continue
        prev = np.maximum.accumulate(np.concatenate([[-90.0], e[:-1]]))
        filler = behind & ~((x >= g[0]) & (x <= g[2]) & (z >= g[1]) & (z <= g[3]))
        seen += int((filler & (e > prev - 0.05)).sum())
        total += int(filler.sum())
        above.append(float(e[behind].max() - e[front].max()))
    return {
        "filler_behind_crest_seen_pct": round(100.0 * seen / max(total, 1), 1),
        "massif_above_crest_deg_max": round(max(above), 2) if above else 0.0,
    }


def add_ridge(
    h: np.ndarray,
    land: np.ndarray,
    core: np.ndarray,
    xs: np.ndarray,
    zs: np.ndarray,
    patches: list[Patch],
    valley_d: np.ndarray,
) -> RidgeResult:
    """Raise the front ridge and hold the ground behind it below the bay sightline."""
    xx, zz = np.meshgrid(xs, zs)
    hl = np.where(land, h, 0.0).astype(np.float32)
    hs = gaussian_smooth(hl, RIDGE_SMOOTH_M / CELL_M)
    _, u = crest_frame(xx, zz)
    w = ridge_weight(xx, zz, u, land, patches, valley_d)
    # slope limit: the cut never leaves a face steeper than RIDGE_MAX_CUT_SLOPE below the
    # untouched land around it (cores, the far side, the ends of the ridge)
    src = np.where((w < 0.05) & land, hs, -1e9).astype(np.float32)
    steps = int((RIDGE_REACH_M[1] + 400.0) / CELL_M) + 2  # reaches across the whole zone
    floor = shift_max(src, steps, RIDGE_MAX_CUT_SLOPE, CELL_M)
    target, hc = ridge_target(hs, xx, zz, floor)
    delta = gaussian_smooth(w * (target - hs), 40.0 / CELL_M)
    delta = np.where(land & ~core, delta, 0.0).astype(np.float32)
    out = (h + delta).astype(np.float32)
    summit = next(p for p in patches if p.name == "summit")
    zone = w > 0.01
    sm = summit.game
    region = (xx >= -3200.0) & (xx <= 2350.0) & (zz >= sm[3]) & (zz <= -3000.0)
    win = max_window(np.where(land, out, 0.0).astype(np.float64), land, CELL_M, region=region)
    pcol = int(round((RIDGE_PASS[0] - xs[0]) / CELL_M))
    report = {
        "crest_m_min_max": [round(float(hc[zone].min())), round(float(hc[zone].max()))],
        "raised_max_m": round(float(delta.max()), 1),
        "lowered_max_m": round(float(-delta.min()), 1),
        "changed_km2": round(float((np.abs(delta) > 1.0).sum()) * CELL_M * CELL_M / 1e6, 2),
        "pass_xz_h": [RIDGE_PASS[0], RIDGE_PASS[1],
                      round(float(hc[int(round((RIDGE_PASS[1] - zs[0]) / CELL_M)), pcol]))],
        "gap_window_after_deg": round(win[0], 2),
        "bay_view_before": bay_view(hl, xs, zs, summit),
        "bay_view_after": bay_view(np.where(land, out, 0.0), xs, zs, summit),
    }  # fmt: skip
    return RidgeResult(out, delta, report)
