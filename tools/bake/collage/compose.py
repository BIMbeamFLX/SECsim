"""Compose the collage height field: land mask, guided Poisson with stiff ramps, cap, seabed.

Port of the accepted v5 prototype (compose5.py). Steps:
1. Land/sea mask: the real coast of each patch continues in its rim and fades into the designed
   coast (signed-distance blend); contested real coasts and the filler follow the designed coast.
2. Guided Poisson (red-black SOR, cascade 400 to 25 m): cores fixed 1:1, sea pinned to 0, gorge
   floors fixed, donor gradients as guidance, stiff ramps around every core.
3. Low new land raised to a floor, coast cap at 50 deg relaxed near cores.
4. Relief transfer (relief.py): real relief added where the filler is smoother than reality.
5. Front ridge (ridge.py): a Poiso-like ridge in the Funchal - summit gap for the view from the bay.
6. Seabed rule.
"""

from __future__ import annotations

import logging
import math
from dataclasses import dataclass, field

import numpy as np

from ..terrain import gaussian_smooth
from .fields import (
    chamfer,
    edge_cells,
    inside_poly,
    label_components,
    noise,
    rect_dist,
    resample,
    shift_max,
    signed_dist,
    smoothstep,
    softmax,
)
from .gap import gap_field
from .layout import (
    CELL_M,
    CLIFF_FADE,
    COAST_CAP,
    COAST_CLIFF,
    COAST_KM,
    COAST_ROUGH,
    COAST_ROUGH_D,
    CONFLICT_FROM_M,
    EXTENT_MARGIN_M,
    FLOOR_SLOPE,
    GAP_FUNCHAL_N,
    GAP_X_RANGE,
    LEVELS,
    OMEGA,
    R_T,
    S_IN,
    SD_STEPS,
    SEABED_MAX,
    SEABED_SLOPE,
    STIFF_FRAC,
    STIFF_K,
    STIFF_MAX,
    STIFF_MIN,
    SYNTH_MAX,
    SYNTH_SLOPE,
    TAU_M,
    VALLEY_MEANDER_M,
    VALLEYS,
    WARP,
)
from .real import Patch, RealRaster
from .relief import add_relief, valley_distance
from .ridge import add_ridge

log = logging.getLogger(__name__)
COAST = [(x * 1000.0, z * 1000.0) for x, z in COAST_KM]
GUIDE_SYNTH_WEIGHT = 0.02  # weight of the synthetic rise in the guidance blend


def snap(v: float, step: float = 400.0) -> float:
    """Round to a multiple of step."""
    return round(v / step) * step


def solve_extent(patches: list[Patch]) -> tuple[float, float, float, float]:
    """Solve extent (x0, z0, x1, z1): cores plus EXTENT_MARGIN_M, snapped to 400 m."""
    m = EXTENT_MARGIN_M
    return (
        snap(min(p.game[0] for p in patches) - m),
        snap(min(p.game[1] for p in patches) - m),
        snap(max(p.game[2] for p in patches) + m),
        snap(max(p.game[3] for p in patches) + m),
    )


def core_dists(xx: np.ndarray, zz: np.ndarray, patches: list[Patch]) -> tuple[np.ndarray, ...]:
    """Distance to the nearest and second-nearest core rect (m)."""
    d = np.stack([rect_dist(xx, zz, p.game) for p in patches]).astype(np.float32)
    d.sort(axis=0)
    return d[0], d[1]


def patch_logits(xx: np.ndarray, zz: np.ndarray, patches: list[Patch]) -> np.ndarray:
    """Noise-warped softmax logits over the distance to each core (seam meander)."""
    out = []
    for i, p in enumerate(patches):
        d = rect_dist(xx, zz, p.game)
        warp = np.exp(
            WARP * (0.6 * noise(xx, zz, 3000.0, 100 + i) + 0.4 * noise(xx, zz, 1100.0, 200 + i))
        )
        out.append((-d * warp / TAU_M).astype(np.float32))
    return np.stack(out)


@dataclass
class LandMask:
    """Land/sea decision on the 25 m grid before the height solve."""

    land: np.ndarray
    core: np.ndarray
    rim_a: np.ndarray  # share of the real coast in the blend (1 near cores, 0 in the filler)
    islets_removed: int
    lakes_filled: int


def land_mask(xs: np.ndarray, zs: np.ndarray, patches: list[Patch], real: RealRaster) -> LandMask:
    """Land/sea mask: real coast near cores, designed coast elsewhere, signed-distance blend."""
    xx, zz = np.meshgrid(xs, zs)
    w = softmax(patch_logits(xx, zz, patches))
    num = np.zeros(xx.shape, np.float32)
    num2 = np.zeros(xx.shape, np.float32)
    den = np.zeros(xx.shape, np.float32)
    dmin = np.full(xx.shape, 1e9, np.float32)
    a = np.zeros(xx.shape, np.float32)
    core = np.zeros(xx.shape, bool)
    core_land = np.zeros(xx.shape, bool)
    pad = R_T + 300.0
    for i, p in enumerate(patches):
        g = p.game
        c0 = max(0, int((g[0] - pad - xs[0]) / CELL_M))
        c1 = min(len(xs), int((g[2] + pad - xs[0]) / CELL_M) + 1)
        r0 = max(0, int((g[1] - pad - zs[0]) / CELL_M))
        r1 = min(len(zs), int((g[3] + pad - zs[0]) / CELL_M) + 1)
        sx, sz = xx[r0:r1, c0:c1], zz[r0:r1, c0:c1]
        m = real.at(sx - p.dx, sz - p.dz) > 0.0
        sd_i = signed_dist(m, SD_STEPS, CELL_M)
        d = rect_dist(sx, sz, g)
        # the real-coast share fades with a noisy distance, so the coast does not run parallel
        # to the core edge where a clipped real signed distance meets the designed one
        rough = COAST_ROUGH_D * noise(sx, sz, 300.0, 620 + i) + 0.4 * COAST_ROUGH_D * noise(
            sx, sz, 120.0, 640 + i
        )
        dn = d + smoothstep((d - S_IN) / 200.0) * rough
        ai = smoothstep((R_T - dn) / (R_T - S_IN)).astype(np.float32)
        wi = w[i, r0:r1, c0:c1] * ai + 1e-6 * (d == 0)
        num[r0:r1, c0:c1] += wi * sd_i
        num2[r0:r1, c0:c1] += wi * sd_i * sd_i
        den[r0:r1, c0:c1] += wi
        dmin[r0:r1, c0:c1] = np.minimum(dmin[r0:r1, c0:c1], d)
        a[r0:r1, c0:c1] = np.maximum(a[r0:r1, c0:c1], ai)
        ins = d == 0
        core[r0:r1, c0:c1] |= ins
        core_land[r0:r1, c0:c1] |= ins & m
    sd_real = num / np.maximum(den, 1e-9)
    # where the real coasts of two nearby patches disagree, the designed coast decides
    std = np.sqrt(np.maximum(num2 / np.maximum(den, 1e-9) - sd_real * sd_real, 0.0))
    conflict = smoothstep((std - 40.0) / 150.0) * smoothstep((dmin - CONFLICT_FROM_M) / 150.0)
    wx = (
        260.0 * noise(xx, zz, 900.0, 600)
        + 110.0 * noise(xx, zz, 320.0, 602)
        + 45.0 * noise(xx, zz, 130.0, 604)
    )
    wz = (
        260.0 * noise(xx, zz, 900.0, 601)
        + 110.0 * noise(xx, zz, 320.0, 603)
        + 45.0 * noise(xx, zz, 130.0, 605)
    )
    design = inside_poly(xx + wx, zz + wz, COAST)
    sd_des = signed_dist(design, 60, CELL_M)
    a = a * (1.0 - conflict)
    sd = a * sd_real + (1.0 - a) * sd_des
    rough = smoothstep((dmin - S_IN - 25.0) / 250.0)
    sd = sd + rough * (
        COAST_ROUGH[0] * noise(xx, zz, 260.0, 610) + COAST_ROUGH[1] * noise(xx, zz, 110.0, 611)
    )
    land = sd > 0.0
    land[core] = core_land[core]
    # keep the main island and land near the cores (real islets); fill enclosed sea
    lab, n = label_components(land)
    sizes = np.bincount(lab.ravel(), minlength=n + 1)
    sizes[0] = 0
    keep = np.zeros(n + 1, bool)
    keep[int(sizes.argmax())] = True
    keep[np.unique(lab[(a >= 0.999) & land])] = True
    keep[0] = False
    islets_removed = int((land & ~keep[lab]).sum())
    land &= keep[lab]
    slab, _ = label_components(~land)
    lakes = ~land & (slab != slab[0, 0]) & ~core
    land |= lakes
    return LandMask(land, core, a, islets_removed, int(lakes.sum()))


def stiffness(land: np.ndarray, xs: np.ndarray, zs: np.ndarray, patches: list[Patch]) -> np.ndarray:
    """Edge stiffness per cell: the correction gradient 1/w grows as a smoothstep over W.

    W = STIFF_FRAC x (distance to the next core or the sea), clipped to STIFF_MIN..STIFF_MAX.
    """
    xx, zz = np.meshgrid(xs, zs)
    d1, d2 = core_dists(xx, zz, patches)
    dsea = chamfer(~land, 60, CELL_M)
    w_ramp = np.clip(STIFF_FRAC * (d1 + np.minimum(d2, dsea)), STIFF_MIN, STIFF_MAX)
    s = smoothstep(d1 / w_ramp)
    e = 1.0 / (1.0 + STIFF_K)
    return (1.0 / (e + (1.0 - e) * s)).astype(np.float32)


def solve_weighted(
    h: np.ndarray,
    fixed: np.ndarray,
    val: np.ndarray,
    gx: np.ndarray,
    gz: np.ndarray,
    wc: np.ndarray,
    iters: int,
) -> tuple[np.ndarray, float, float]:
    """Red-black SOR for div(w grad h) = div(w g) with Dirichlet cells; returns residuals too."""
    wx = 0.5 * (wc[:, 1:] + wc[:, :-1])
    wz = 0.5 * (wc[1:, :] + wc[:-1, :])
    den = np.zeros_like(h)
    const = np.zeros_like(h)
    den[:, :-1] += wx
    den[:, 1:] += wx
    den[:-1, :] += wz
    den[1:, :] += wz
    const[:, :-1] -= wx * gx
    const[:, 1:] += wx * gx
    const[:-1, :] -= wz * gz
    const[1:, :] += wz * gz
    rr, cc = np.indices(h.shape)
    colours = [((rr + cc) % 2 == k) & ~fixed for k in (0, 1)]
    h = h.copy()
    h[fixed] = val[fixed]

    def neighbours(v: np.ndarray) -> np.ndarray:
        ns = np.zeros_like(v)
        ns[:, :-1] += wx * v[:, 1:]
        ns[:, 1:] += wx * v[:, :-1]
        ns[:-1, :] += wz * v[1:, :]
        ns[1:, :] += wz * v[:-1, :]
        return ns

    for _ in range(iters):
        for m in colours:
            new = (neighbours(h) + const) / den
            h[m] = (1 - OMEGA) * h[m] + OMEGA * new[m]
    res = np.abs((neighbours(h) + const) / den - h)[~fixed]
    return h, float(res.max()), float(res.mean())


def valley_lines(xs: np.ndarray, zs: np.ndarray, free: np.ndarray) -> tuple[np.ndarray, ...]:
    """Gorge floors as Dirichlet cells: every VALLEYS polyline, meandered, with its floor height."""
    cell = float(xs[1] - xs[0])
    m = np.zeros((len(zs), len(xs)), bool)
    v = np.zeros((len(zs), len(xs)), np.float32)
    for i, (_, pts) in enumerate(VALLEYS):
        p = np.array(pts, float)
        for (ax, az, af), (bx, bz, bf) in zip(p[:-1], p[1:], strict=True):
            n = max(2, int(math.hypot(bx - ax, bz - az) / 5.0))
            t = np.linspace(0.0, 1.0, n)
            x = ax + t * (bx - ax)
            z = az + t * (bz - az)
            x = x + VALLEY_MEANDER_M * noise(x, z, 700.0, 820 + i)
            z = z + VALLEY_MEANDER_M * noise(x, z, 700.0, 840 + i)
            f = af + t * (bf - af)
            c_ = np.round((x - xs[0]) / cell).astype(int)
            r_ = np.round((z - zs[0]) / cell).astype(int)
            ok = (c_ >= 0) & (c_ < len(xs)) & (r_ >= 0) & (r_ < len(zs))
            m[r_[ok], c_[ok]] = True
            v[r_[ok], c_[ok]] = f[ok]
    m &= free
    return m, v


@dataclass
class Level:
    """One cascade level: grid, Dirichlet data, guidance and the initial blend."""

    xs: np.ndarray
    zs: np.ndarray
    fixed: np.ndarray
    val: np.ndarray
    gx: np.ndarray
    gz: np.ndarray
    blend: np.ndarray
    sea: np.ndarray


def level_problem(
    patches: list[Patch],
    fills: list[Patch],
    real: RealRaster,
    ext: tuple[float, float, float, float],
    cell: float,
    mask: LandMask,
    xs25: np.ndarray,
    zs25: np.ndarray,
    synth25: np.ndarray,
) -> Level:
    """Guidance (blended donor gradients) and Dirichlet data for one cascade level.

    A donor guides an edge only where it is land at both ends, or where its sea meets mask sea
    (the real coast continues). Where no donor is valid, synth (a rise from the shore) guides.
    """
    gx0, gz0, gx1, gz1 = ext
    xs = np.arange(gx0, gx1 + 0.1, cell)
    zs = np.arange(gz0, gz1 + 0.1, cell)
    xx, zz = np.meshgrid(xs, zs)
    r = np.clip(np.round((zs - zs25[0]) / CELL_M).astype(int), 0, len(zs25) - 1)
    c = np.clip(np.round((xs - xs25[0]) / CELL_M).astype(int), 0, len(xs25) - 1)
    synth = synth25[np.ix_(r, c)]
    fixed = np.zeros(xx.shape, bool)
    val = np.zeros(xx.shape, np.float32)
    donors = []
    for p in patches:
        d = real.at(xx - p.dx, zz - p.dz)
        inside = rect_dist(xx, zz, p.game) == 0
        fixed |= inside
        val[inside] = d[inside]
        donors.append(d)
    fl = []
    for i, p in enumerate(fills):
        d = rect_dist(xx, zz, p.game)
        warp = np.exp(WARP * noise(xx, zz, 1500.0, 500 + i))
        fl.append((-d * warp / TAU_M).astype(np.float32))
        donors.append(real.at(xx - p.dx, zz - p.dz))
    summit = next(p for p in patches if p.name == "summit")
    z_s = summit.game[3]
    dg = rect_dist(xx, zz, (GAP_X_RANGE[0], z_s, GAP_X_RANGE[1], GAP_FUNCHAL_N))
    fl.append((-dg * np.exp(WARP * noise(xx, zz, 1500.0, 590)) / TAU_M).astype(np.float32))
    donors.append(gap_field(real, xx, zz, z_s))
    w = softmax(np.concatenate([patch_logits(xx, zz, patches), np.stack(fl)]))
    dn = np.stack(donors)
    msea = ~mask.land[np.ix_(r, c)]
    valid = (dn > 0.0) | msea[None]
    # at the shore a real coast keeps its cliff; where the designed coast cuts donor land the
    # guidance drops only by a sea cliff of COAST_CLIFF, the rest is a harmonic taper
    cliff = COAST_CLIFF[0] + COAST_CLIFF[1] * noise(xx, zz, 1200.0, 700)
    dc = np.where(
        msea[None], np.where(dn > 0.0, np.maximum(dn - cliff[None], 0.0), 0.0), np.maximum(dn, 0.0)
    )
    w0 = GUIDE_SYNTH_WEIGHT
    wx = 0.5 * (w[:, :, 1:] + w[:, :, :-1]) * (valid[:, :, 1:] & valid[:, :, :-1])
    wz = 0.5 * (w[:, 1:, :] + w[:, :-1, :]) * (valid[:, 1:, :] & valid[:, :-1, :])
    gx = (
        ((wx * (dc[:, :, 1:] - dc[:, :, :-1])).sum(0) + w0 * (synth[:, 1:] - synth[:, :-1]))
        / (wx.sum(0) + w0)
    ).astype(np.float32)
    gz = (
        ((wz * (dc[:, 1:, :] - dc[:, :-1, :])).sum(0) + w0 * (synth[1:, :] - synth[:-1, :]))
        / (wz.sum(0) + w0)
    ).astype(np.float32)
    blend = np.where(msea, 0.0, (w * np.where(dn > 0, dn, synth)).sum(0)).astype(np.float32)
    sea = msea & ~fixed
    sea[0, :] = sea[-1, :] = sea[:, 0] = sea[:, -1] = True
    sea &= ~fixed
    return Level(xs, zs, fixed, val, gx, gz, blend, sea)


def coast_cap(
    h: np.ndarray,
    land: np.ndarray,
    core: np.ndarray,
    rim: np.ndarray,
    xs: np.ndarray,
    zs: np.ndarray,
) -> tuple[np.ndarray, int, float]:
    """Cap non-core land at about 20 m + tan(50 deg) x shore distance, relaxed near cores.

    Core edge and rim cells are sources of the relaxation, so a real cliff top next to a core is
    never cut into a cone; beyond, the excess fades at CLIFF_FADE. Smoothed shore distance and a
    noisy slope keep capped cliffs from being planar facets.
    """
    xx, zz = np.meshgrid(xs, zs)
    dsea = gaussian_smooth(chamfer(~land, 90, CELL_M).astype(np.float32), 2.0)
    slope = COAST_CAP * (1.0 + 0.15 * noise(xx, zz, 350.0, 900))
    cap = (
        10.0
        + slope * dsea
        + 12.0 * (1.0 + noise(xx, zz, 160.0, 901)) * np.clip(dsea / 100.0, 0.0, 1.0)
    )
    edge = (edge_cells(core) & land) | (rim & land)
    e = np.where(edge, np.maximum(h - cap, 0.0), -1e9).astype(np.float32)
    emax = float(e.max())
    e = shift_max(e, int(max(emax, 1.0) / (CLIFF_FADE * CELL_M)) + 2, CLIFF_FADE, CELL_M)
    capv = cap + np.maximum(e, 0.0)
    m = land & ~core & (h > capv)
    return np.where(m, capv, h).astype(np.float32), int(m.sum()), emax


def seabed(h: np.ndarray, land: np.ndarray) -> np.ndarray:
    """Bake rule: depth = 0.5 m + 0.10 x distance to land, capped at 60 m."""
    d = chamfer(land, int(SEABED_MAX / SEABED_SLOPE / CELL_M) + 2, CELL_M)
    depth = np.minimum(SEABED_MAX, 0.5 + SEABED_SLOPE * d)
    return np.where(land, h, -depth).astype(np.float32)


@dataclass
class Composition:
    """Result of the compose step on the 25 m solve grid."""

    h: np.ndarray
    xs: np.ndarray
    zs: np.ndarray
    land: np.ndarray
    core: np.ndarray
    rim_a: np.ndarray
    core_value: np.ndarray  # source height in the cores (Dirichlet values), 0 elsewhere
    report: dict[str, object] = field(default_factory=dict)
    relief: np.ndarray | None = None  # heights added by the relief transfer (relief.py)


def compose(patches: list[Patch], fills: list[Patch], real: RealRaster) -> Composition:
    """Run mask, cascade solve and post-processing. Returns the composed 25 m height field."""
    ext = solve_extent(patches)
    xs25 = np.arange(ext[0], ext[2] + 0.1, CELL_M)
    zs25 = np.arange(ext[1], ext[3] + 0.1, CELL_M)
    mask = land_mask(xs25, zs25, patches, real)
    land, core = mask.land, mask.core
    log.info("mask: %d land cells, %d islet cells removed", int(land.sum()), mask.islets_removed)
    dsea25 = np.minimum(chamfer(~land, 80, CELL_M), 2000.0)
    synth25 = np.where(land, np.minimum(SYNTH_SLOPE * dsea25, SYNTH_MAX), 0.0).astype(np.float32)
    w25 = stiffness(land, xs25, zs25, patches)
    h: np.ndarray | None = None
    prev: tuple[np.ndarray, np.ndarray] | None = None
    residuals = []
    lv: Level | None = None
    for cell, iters in LEVELS:
        lv = level_problem(patches, fills, real, ext, cell, mask, xs25, zs25, synth25)
        h = lv.blend.copy() if h is None or prev is None else resample(h, *prev, lv.xs, lv.zs)
        v2 = lv.val.copy()
        v2[lv.sea] = 0.0
        v2[lv.fixed & (lv.val <= 0.0)] = 0.0  # core sea: shore level now, seabed rule afterwards
        ri = np.clip(np.round((lv.zs - zs25[0]) / CELL_M).astype(int), 0, len(zs25) - 1)
        ci = np.clip(np.round((lv.xs - xs25[0]) / CELL_M).astype(int), 0, len(xs25) - 1)
        vm, vv = valley_lines(lv.xs, lv.zs, ~lv.fixed & ~lv.sea)
        v2[vm] = vv[vm]
        h, rmax, rmean = solve_weighted(
            h, lv.fixed | lv.sea | vm, v2, lv.gx, lv.gz, w25[np.ix_(ri, ci)], iters
        )
        residuals.append({"cell_m": cell, "max": round(rmax, 4), "mean": round(rmean, 5)})
        log.info("level %.0f m %s residual max %.3f mean %.4f", cell, h.shape, rmax, rmean)
        prev = (lv.xs, lv.zs)
    assert h is not None and lv is not None
    if not np.array_equal(lv.fixed, core):
        raise RuntimeError("core cells of the solve differ from the mask cores")
    core_err = float(np.abs(h[core & land] - lv.val[core & land]).max())
    floor = 1.0 + FLOOR_SLOPE * np.minimum(dsea25, 400.0)
    low = land & ~core & (h < floor)
    h[low] = floor[low]
    d1, _ = core_dists(*np.meshgrid(xs25, zs25), patches)
    h, capped, emax = coast_cap(h, land, core, (d1 > 0) & (d1 <= S_IN), xs25, zs25)
    rel = add_relief(h, land, core, xs25, zs25, patches, real, floor)
    h = rel.h
    log.info("relief: %s", rel.report)
    rid = add_ridge(h, land, core, xs25, zs25, patches, valley_distance(xs25, zs25))
    h = rid.h
    log.info("front ridge: %s", rid.report)
    h[~land & ~core] = np.minimum(h[~land & ~core], 0.0)
    h = seabed(h, land)
    report = {
        "extent_m": list(ext),
        "grid": [len(xs25), len(zs25)],
        "core_max_abs_change_m": core_err,
        "coast_cap_cells": capped,
        "max_core_edge_excess_m": round(emax, 1),
        "raised_to_floor_cells": int(low.sum()),
        "islet_cells_removed": mask.islets_removed,
        "lake_cells_filled": mask.lakes_filled,
        "solve_residuals": residuals,
        "relief": rel.report,
        "front_ridge": rid.report,
    }
    return Composition(h, xs25, zs25, land, core, mask.rim_a, lv.val, report, rel.added)
