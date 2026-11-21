"""Designed donor for the Funchal - summit gap (v5).

The gap between the Funchal core (north edge z -3000) and the summit core (south edge zS) is
guided by a designed field: a stepped trend between the two smoothed edge profiles plus the real
relief of the whole real strip between them (real z -3000 .. -8400, 5.4 km), compressed along z
into the gap. The real Ribeiras that leave Funchal northward run on toward the summits. The
relief is damped in the middle of the gap; at both edges it equals the real relief, so the donor
meets both cores with the real heights. Outside the gap the field is the real terrain, 1:1.
"""

from __future__ import annotations

import math

import numpy as np

from .fields import smooth_x
from .layout import (
    GAP_ALPHA_MID,
    GAP_ALPHA_RAMP,
    GAP_EDGE_KEEP,
    GAP_EDGE_SLOPE,
    GAP_FUNCHAL_N,
    GAP_REAL_S,
    GAP_SIGMA_FINE,
    GAP_SIGMA_X,
    GAP_SIGMA_Z,
    GAP_STEP_BETA,
)
from .real import RealRaster

PROFILE_SAMPLES = 2001


def compress_map(gap_m: float, n: int = PROFILE_SAMPLES) -> tuple[np.ndarray, np.ndarray]:
    """Map u (game m north of the Funchal edge, 0..gap) to real m north of it (0..strip)."""
    strip = GAP_FUNCHAL_N - GAP_REAL_S
    t = np.linspace(0.0, 1.0, n)
    pl = np.clip((np.minimum(t, 1.0 - t) - 0.05) / 0.25, 0.0, 1.0)
    pl = pl * pl * (3.0 - 2.0 * pl)
    k = 1.0 + (strip / gap_m - 1.0) / np.trapezoid(pl, t)
    fp = 1.0 + (k - 1.0) * pl
    f = np.concatenate([[0.0], np.cumsum(0.5 * (fp[1:] + fp[:-1]) * np.diff(t))])
    return t * gap_m, f * strip / f[-1]


def trend_profile(gap_m: float, n: int = PROFILE_SAMPLES) -> tuple[np.ndarray, np.ndarray]:
    """Normalised stepped trend P(u) in 0..1: gentle edges, two steeper flights and a bench."""
    t = np.linspace(0.0, 1.0, n)
    fp = 1.0 - GAP_STEP_BETA * np.cos(4.0 * math.pi * t)
    edge = np.clip(np.minimum(t, 1.0 - t) / 0.22, 0.0, 1.0)
    edge = edge * edge * (3.0 - 2.0 * edge)
    fp = fp * (GAP_EDGE_SLOPE + (1.0 - GAP_EDGE_SLOPE) * edge)
    p = np.concatenate([[0.0], np.cumsum(0.5 * (fp[1:] + fp[:-1]) * np.diff(t))])
    return t * gap_m, p / p[-1]


def gap_field(real: RealRaster, xx: np.ndarray, zz: np.ndarray, z_summit: float) -> np.ndarray:
    """Designed donor heights on a regular grid (game m); z_summit: summit core south edge."""
    gap = GAP_FUNCHAL_N - z_summit
    xs = xx[0]
    cell = float(xs[1] - xs[0]) if len(xs) > 1 else 25.0
    u0 = GAP_FUNCHAL_N - zz
    u = np.clip(u0, 0.0, gap)
    ug, f = compress_map(gap)
    zr = np.where(
        u0 < 0.0,
        zz,
        np.where(u0 > gap, GAP_REAL_S - (u0 - gap), GAP_FUNCHAL_N - np.interp(u, ug, f)),
    )
    pad = int(3 * GAP_SIGMA_X / cell) + 2
    xp = np.concatenate(
        [xs[0] - cell * np.arange(pad, 0, -1), xs, xs[-1] + cell * np.arange(1, pad + 1)]
    )
    xpp = np.broadcast_to(xp, (zz.shape[0], len(xp)))

    def padz(a: np.ndarray) -> np.ndarray:
        return np.concatenate([np.repeat(a[:, :1], pad, 1), a, np.repeat(a[:, -1:], pad, 1)], 1)

    fine_ok = cell < 2 * GAP_SIGMA_FINE
    rc = real.at(xpp, padz(zr)).astype(np.float64)
    rs = smooth_x(rc, cell, GAP_SIGMA_X)
    rf = smooth_x(rc, cell, GAP_SIGMA_FINE) if fine_ok else rc
    band = (rf - rs)[:, pad:-pad]  # Ribeira scale (about 150 m to 1.5 km across the slope)
    fine_c = (rc - rf)[:, pad:-pad]
    # isotropic fine texture: the real terrain just north of Funchal, 1:1 (not compressed)
    ri = real.at(xpp, padz(GAP_FUNCHAL_N - u)).astype(np.float64)
    fine_i = (ri - (smooth_x(ri, cell, GAP_SIGMA_FINE) if fine_ok else ri))[:, pad:-pad]
    # keep N-S valleys and ridges, drop E-W steps the compression would sharpen
    band_s = smooth_x(band.T, cell, GAP_SIGMA_Z).T if zz.shape[0] > 1 else band
    ke = np.clip(1.0 - np.minimum(u, gap - u) / GAP_EDGE_KEEP, 0.0, 1.0)
    band = ke * band + (1.0 - ke) * band_s
    fine = ke * fine_c + (1.0 - ke) * fine_i
    row = np.full((1, len(xp)), GAP_FUNCHAL_N)
    hf = smooth_x(real.at(xp[None, :], row).astype(np.float64), cell, GAP_SIGMA_X)[0, pad:-pad]
    row = np.full((1, len(xp)), GAP_REAL_S)
    hs = smooth_x(real.at(xp[None, :], row).astype(np.float64), cell, GAP_SIGMA_X)[0, pad:-pad]
    ut, p = trend_profile(gap)
    trend = hf[None, :] + (hs - hf)[None, :] * np.interp(u, ut, p)
    t = u / gap
    a = np.clip(np.minimum(t, 1.0 - t) / GAP_ALPHA_RAMP, 0.0, 1.0)
    a = a * a * (3.0 - 2.0 * a)
    alpha = 1.0 + (GAP_ALPHA_MID - 1.0) * a
    inside = trend + alpha * band + fine
    out = np.where((u0 < 0.0) | (u0 > gap), rc[:, pad:-pad], inside)
    return out.astype(np.float32)
