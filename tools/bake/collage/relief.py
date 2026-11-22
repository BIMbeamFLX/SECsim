"""Relief transfer: real Madeira relief added where the composed filler is smoother than reality.

The guided solve averages the gradients of several donors and its stiff ramps spread the
corrections, so the filler between the cores comes out smoother than the real island: rounded
flanks instead of spurs, Ribeiras and rock steps. This step compares the local relief of the
composed field with the real island at the same height, in two bands (fine: below about 200 m,
spurs and Ribeiras: about 200 to 700 m), and adds the missing part from real terrain:

- In the Funchal - summit gap the real terrain continued 1:1 from both cores: the Ribeiras north
  of Funchal at the same x from the south edge, the valley heads below Arieiro from the north edge
  (weights cos / sin, so the variance holds across the gap).
- Elsewhere the band-passed relief of two real donor slopes (the incised south side from Ribeira
  Brava to Funchal, the north side from São Vicente to Santana), turned so that their valleys run
  downhill on the composed slope (8 headings, blended).

Cores stay untouched (the relief fades in from 50 m outside a core), so do the shore, the gorge
floors and land below the coast floor. The Funchal gap window rule (steepest 0.5 x 1.5 km window
at most 42 deg) is held by scaling the relief down, smoothly, where a window would exceed it.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from ..terrain import gaussian_smooth, sample_bilinear
from .fields import box_mean, chamfer, rect_dist, slope_deg, smoothstep
from .layout import CELL_M, GAP_FUNCHAL_N, GAP_X_RANGE, VALLEYS
from .real import Patch, RealRaster

BOX_M = 600.0  # cross-check metric: std of the height after a 600 m box trend
TARGET_PCT = 75.0  # target: this percentile of the real band relief at the same height
TARGET_BIN_M = 100.0
CORE_FADE_M = (50.0, 450.0)  # relief fades in between these distances outside a core
SHORE_FADE_M = 220.0
VALLEY_FADE_M = (60.0, 260.0)
GAIN_SMOOTH_M = 300.0
ASPECT_SIGMA_M = 600.0
HEADINGS = 8
GAP_FADE_M = 350.0  # the 1:1 gap relief blends into the turned donors over this distance
WINDOW_LIMIT_DEG = 41.8  # the gap rule is 42 deg; the v5 field without relief has 41.7
WINDOW_REGION_X = (-3200.0, 2350.0)  # window test region (stats.GAP_REGION_X)
WINDOW_STEPS = 24
WINDOW_DAMP = 0.85
WINDOW_SOFT_M = 150.0


@dataclass(frozen=True)
class Band:
    """A relief band: Gaussian difference sigma_lo .. sigma_hi (m), measured over box_m."""

    name: str
    sigma_lo: float
    sigma_hi: float
    box_m: float
    max_add_m: float  # at most this much band relief (std) is added anywhere


BANDS: tuple[Band, ...] = (
    Band("fine", 0.0, 200.0, 600.0, 60.0),
    Band("ribs", 200.0, 700.0, 1800.0, 140.0),
)


@dataclass(frozen=True)
class Donor:
    """A real slope used as relief texture: real rect and the azimuth its valleys run down."""

    name: str
    rect: tuple[float, float, float, float]
    downhill_deg: float  # 0 north, 90 east, 180 south


DONORS: tuple[Donor, ...] = (
    Donor("south_slopes", (-14000.0, -9500.0, 3000.0, -3000.0), 165.0),
    Donor("north_slopes", (-16000.0, -17000.0, 4000.0, -12500.0), 0.0),
)


def box_filter(a: np.ndarray, k: int) -> np.ndarray:
    """Mean over a k x k box around every node (same size, edges replicated; k made odd)."""
    r = k // 2
    p = np.pad(a.astype(np.float64), r, mode="edge")
    s = np.pad(np.cumsum(np.cumsum(p, 0), 1), ((1, 0), (1, 0)))
    n = 2 * r + 1
    return (s[n:, n:] - s[:-n, n:] - s[n:, :-n] + s[:-n, :-n]) / (n * n)


def local_relief(h: np.ndarray, cell: float = CELL_M, box_m: float = BOX_M) -> np.ndarray:
    """Local relief: std of the height after a box trend of box_m, over the same box."""
    k = max(3, int(round(box_m / cell)))
    hp = h.astype(np.float64) - box_filter(h, k)
    return np.sqrt(np.maximum(box_filter(hp * hp, k), 0.0))


def band_pass(h: np.ndarray, band: Band, cell: float) -> np.ndarray:
    """Gaussian difference of a height raster for one band."""
    lo = h.astype(np.float32) if band.sigma_lo <= 0 else gaussian_smooth(h, band.sigma_lo / cell)
    return (lo - gaussian_smooth(h, band.sigma_hi / cell)).astype(np.float32)


def band_std(b: np.ndarray, band: Band, cell: float) -> np.ndarray:
    """Local std of a band signal over the band box."""
    k = max(3, int(round(band.box_m / cell)))
    return np.sqrt(np.maximum(box_filter(b.astype(np.float64) ** 2, k), 0.0))


def height_table(h: np.ndarray, v: np.ndarray, land: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """TARGET_PCT of v per 100 m height band on land (bands with at least 200 nodes)."""
    hs, vs = h[land], v[land]
    centres, values = [], []
    for lo in np.arange(0.0, float(hs.max()), TARGET_BIN_M):
        m = (hs >= lo) & (hs < lo + TARGET_BIN_M)
        if m.sum() < 200:
            continue
        centres.append(lo + TARGET_BIN_M / 2)
        values.append(float(np.percentile(vs[m], TARGET_PCT)))
    return np.array(centres), np.array(values)


def reflect(v: np.ndarray, lo: float, hi: float) -> np.ndarray:
    """Fold coordinates into [lo, hi] by mirror tiling (continuous at the folds)."""
    w = hi - lo
    u = np.mod(v - lo, 2.0 * w)
    return lo + np.where(u > w, 2.0 * w - u, u)


def sample(field: np.ndarray, real: RealRaster, x: np.ndarray, z: np.ndarray) -> np.ndarray:
    """Bilinear sample of a raster on the real grid at real metres."""
    return sample_bilinear(field, (z - real.z0) / real.cell, (x - real.x0) / real.cell)


def donor_unit(b: np.ndarray, real: RealRaster, d: Donor) -> float:
    """Std of a band signal on the land of a donor (normalises every donor to unit relief)."""
    x0, z0, x1, z1 = d.rect
    c0, c1 = int((x0 - real.x0) / real.cell), int((x1 - real.x0) / real.cell)
    r0, r1 = int((z0 - real.z0) / real.cell), int((z1 - real.z0) / real.cell)
    land = real.h[r0:r1, c0:c1] > 60.0
    return float(b[r0:r1, c0:c1][land].std()) if land.sum() > 1 else 1.0


def turned(
    b: np.ndarray, real: RealRaster, d: Donor, xx: np.ndarray, zz: np.ndarray, head: float, k: int
) -> np.ndarray:
    """Donor band turned so that its valleys run down `head` (deg), mirror-tiled."""
    a = math.radians(head - d.downhill_deg)
    ca, sa = math.cos(a), math.sin(a)
    x0, z0, x1, z1 = d.rect
    off = 1700.0 * k  # every heading reads another part of the donor
    u = ca * xx + sa * zz + off
    v = -sa * xx + ca * zz + 0.6 * off
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    return sample(b, real, reflect(cx + u, x0, x1), reflect(cz + v, z0, z1))


def downhill_heading(h: np.ndarray, cell: float) -> np.ndarray:
    """Azimuth (deg, 0 north, 90 east) of the large-scale downhill direction per node."""
    hs = gaussian_smooth(np.maximum(h, 0.0), ASPECT_SIGMA_M / cell)
    gz, gx = np.gradient(hs.astype(np.float64), cell)
    return np.degrees(np.arctan2(-gx, gz)) % 360.0  # downhill (-gx, -gz); north is -z


def oriented(
    az: np.ndarray, xx: np.ndarray, zz: np.ndarray, real: RealRaster, b: np.ndarray
) -> np.ndarray:
    """Unit band relief from the donors, turned per node to the downhill direction."""
    step = 360.0 / HEADINGS
    acc = np.zeros(az.shape, np.float64)
    wsq = np.zeros(az.shape, np.float64)
    units = [donor_unit(b, real, d) for d in DONORS]
    for k in range(HEADINGS):
        head = k * step
        diff = np.abs((az - head + 180.0) % 360.0 - 180.0)
        w = np.clip(1.0 - diff / step, 0.0, 1.0)
        if not w.any():
            continue
        s = sum(turned(b, real, d, xx, zz, head, k) / u for d, u in zip(DONORS, units, strict=True))
        acc += w * s / math.sqrt(len(DONORS))
        wsq += w * w
    return (acc / np.sqrt(np.maximum(wsq, 1e-9))).astype(np.float32)


def gap_weight(xx: np.ndarray, zz: np.ndarray, summit: Patch) -> np.ndarray:
    """1 inside the Funchal - summit gap, fading to 0 over GAP_FADE_M outside it."""
    d = rect_dist(xx, zz, (GAP_X_RANGE[0], summit.game[3], GAP_X_RANGE[1], GAP_FUNCHAL_N))
    return smoothstep(1.0 - d / GAP_FADE_M).astype(np.float32)


def gap_unit(
    xx: np.ndarray, zz: np.ndarray, real: RealRaster, b: np.ndarray, summit: Patch
) -> np.ndarray:
    """Unit band relief of the gap: the real terrain continued 1:1 from both cores."""
    z_s = summit.game[3]
    t = np.clip((GAP_FUNCHAL_N - zz) / (GAP_FUNCHAL_N - z_s), 0.0, 1.0)
    south = sample(b, real, xx, zz)  # Funchal is at offset 0: real = game
    north = sample(b, real, xx - summit.dx, zz - summit.dz)
    ref = (xx >= GAP_X_RANGE[0]) & (xx <= GAP_X_RANGE[1]) & (zz <= GAP_FUNCHAL_N) & (zz >= z_s)
    both = np.concatenate([south[ref], north[ref]])
    unit = float(both.std()) if both.size > 1 else 1.0
    unit = unit or 1.0
    return ((np.cos(0.5 * math.pi * t) * south + np.sin(0.5 * math.pi * t) * north) / unit).astype(
        np.float32
    )


def valley_distance(xs: np.ndarray, zs: np.ndarray) -> np.ndarray:
    """Distance in m to the designed gorge floor polylines (chamfer, capped)."""
    m = np.zeros((len(zs), len(xs)), bool)
    for _, pts in VALLEYS:
        p = np.array(pts, float)
        for (ax, az, _), (bx, bz, _) in zip(p[:-1], p[1:], strict=True):
            n = max(2, int(math.hypot(bx - ax, bz - az) / 10.0))
            t = np.linspace(0.0, 1.0, n)
            c = np.round((ax + t * (bx - ax) - xs[0]) / CELL_M).astype(int)
            r = np.round((az + t * (bz - az) - zs[0]) / CELL_M).astype(int)
            ok = (c >= 0) & (c < len(xs)) & (r >= 0) & (r < len(zs))
            m[r[ok], c[ok]] = True
    return chamfer(m, int(VALLEY_FADE_M[1] / CELL_M) + 2, CELL_M)


def window_map(h: np.ndarray, land: np.ndarray, region: np.ndarray, kr: int, kc: int) -> np.ndarray:
    """Mean slope (deg) of every kr x kc window that counts for the gap rule, else -1.

    Same rule as fields.max_window: at least 90 % land and more than half in the region.
    """
    sl = slope_deg(h, CELL_M)
    w = land.astype(np.float64)
    m, share = box_mean(sl, w, kr, kc)
    reg, _ = box_mean(region.astype(np.float64), np.ones_like(w), kr, kc)
    return np.where((share >= 0.9) & (reg > 0.5), m, -1.0)


def covered(over: np.ndarray, kr: int, kc: int, shape: tuple[int, ...]) -> np.ndarray:
    """Nodes inside at least one flagged window (over[i, j]: window from node (i, j), kr x kc)."""
    pad = np.zeros(shape, np.int64)
    pad[: over.shape[0], : over.shape[1]] = over
    s = np.pad(np.cumsum(np.cumsum(pad, 0), 1), ((kr, 0), (kc, 0)))
    return (s[kr:, kc:] - s[:-kr, kc:] - s[kr:, :-kc] + s[:-kr, :-kc]) > 0


def hold_windows(
    base: np.ndarray, add: np.ndarray, land: np.ndarray, region: np.ndarray
) -> tuple[np.ndarray, float, int]:
    """Scale the relief down, smoothly, inside every gap window steeper than the limit.

    Returns the scale per node, the steepest window after scaling and the number of steps.
    """
    scale = np.ones(base.shape, np.float32)
    k_short, k_long = int(500.0 / CELL_M), int(1500.0 / CELL_M)
    worst = 0.0
    for step in range(WINDOW_STEPS + 1):
        h = base + scale * add
        hot = np.zeros(base.shape, bool)
        worst = 0.0
        for kr, kc in ((k_short, k_long), (k_long, k_short)):
            m = window_map(h, land, region, kr, kc)
            worst = max(worst, float(m.max()))
            over = m > WINDOW_LIMIT_DEG
            if over.any():
                hot |= covered(over, kr, kc, base.shape)
        if not hot.any() or step == WINDOW_STEPS:
            return scale, worst, step
        soft = np.clip(gaussian_smooth(hot.astype(np.float32), WINDOW_SOFT_M / CELL_M) * 2, 0, 1)
        scale = (scale * (1.0 - (1.0 - WINDOW_DAMP) * soft)).astype(np.float32)
    return scale, worst, WINDOW_STEPS


@dataclass
class ReliefResult:
    """Height field with the transferred relief and the figures of the step."""

    h: np.ndarray
    added: np.ndarray
    report: dict[str, object]


def add_relief(
    h: np.ndarray,
    land: np.ndarray,
    core: np.ndarray,
    xs: np.ndarray,
    zs: np.ndarray,
    patches: list[Patch],
    real: RealRaster,
    floor: np.ndarray,
) -> ReliefResult:
    """Add the missing real relief on non-core land; cores, shore and gorge floors stay."""
    xx, zz = np.meshgrid(xs, zs)
    summit = next(p for p in patches if p.name == "summit")
    hl = np.where(land, h, 0.0).astype(np.float32)
    az = downhill_heading(hl, CELL_M)
    gw = gap_weight(xx, zz, summit)
    rland = real.h > 20.0
    add = np.zeros(h.shape, np.float32)
    bands: dict[str, object] = {}
    for band in BANDS:
        rb = band_pass(real.h, band, real.cell) * smoothstep(real.h / 60.0)
        th, tv = height_table(real.h, band_std(rb, band, real.cell), rland)
        unit = (1.0 - gw) * oriented(az, xx, zz, real, rb) + gw * gap_unit(xx, zz, real, rb, summit)
        unit = unit / np.sqrt((1.0 - gw) ** 2 + gw**2)
        have = band_std(band_pass(hl, band, CELL_M), band, CELL_M)
        need = np.minimum(np.sqrt(np.maximum(np.interp(hl, th, tv) ** 2 - have**2, 0.0)),
                          band.max_add_m)  # fmt: skip
        per_unit = np.maximum(band_std(unit, band, CELL_M), 0.25)
        add += gaussian_smooth(need / per_unit, GAIN_SMOOTH_M / CELL_M) * unit
        filler = land & ~core
        bands[band.name] = {
            "target_m_at_500_1000_1500": [round(float(np.interp(v, th, tv)), 1)
                                          for v in (500, 1000, 1500)],
            "filler_have_p50_m": round(float(np.median(have[filler])), 1),
        }  # fmt: skip
    dcore = np.min(np.stack([rect_dist(xx, zz, p.game) for p in patches]), 0)
    dsea = chamfer(~land, int(SHORE_FADE_M / CELL_M) + 2, CELL_M)
    dval = valley_distance(xs, zs)
    fade = (
        smoothstep((dcore - CORE_FADE_M[0]) / (CORE_FADE_M[1] - CORE_FADE_M[0]))
        * smoothstep(dsea / SHORE_FADE_M)
        * smoothstep((dval - VALLEY_FADE_M[0]) / (VALLEY_FADE_M[1] - VALLEY_FADE_M[0]))
    )
    add = np.where(land & ~core, fade * add, 0.0).astype(np.float32)
    region = (
        (xx >= WINDOW_REGION_X[0]) & (xx <= WINDOW_REGION_X[1])
        & (zz >= summit.game[3]) & (zz <= GAP_FUNCHAL_N)
    )  # fmt: skip
    scale, worst, steps = hold_windows(hl, add, land, region)
    out = np.where(land & ~core, np.maximum(h + add * scale, floor), h).astype(np.float32)
    added = np.where(land, out - h, 0.0)
    filler = land & ~core
    before = local_relief(hl)
    after = local_relief(np.where(land, out, 0.0))
    report = {
        "bands": bands,
        "added_abs_p50_p90_p99_m": [
            round(float(np.percentile(np.abs(added[filler]), q)), 1) for q in (50, 90, 99)
        ],
        "local_relief_600m_filler_p50_before_after_m": [
            round(float(np.median(before[filler])), 1),
            round(float(np.median(after[filler])), 1),
        ],
        "gap_window_limit_deg": WINDOW_LIMIT_DEG,
        "gap_window_after_deg": round(worst, 2),
        "window_damp_steps": steps,
        "relief_scaled_nodes": int((scale < 0.999).sum()),
    }
    return ReliefResult(out, added.astype(np.float32), report)
