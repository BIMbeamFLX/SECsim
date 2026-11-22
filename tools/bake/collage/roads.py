"""Expressway, real links and mountain roads of the collage (port of the v5 prototype).

Alignment: A* on 50 m cells (contours preferred, real main roads inside patches at half cost,
new surface road through 1:1 terrain at 2.5x, shore at 1.5x) through via points, Chaikin
smoothed, 25 m samples. Profile: at most 6 % between real road heights with a 28 m dive at
every seam; tunnel where the road lies over 10 m under the terrain, viaduct where it lies over
8 m above it or over sea. Bores over 3 km become chains split by galleries, enclosed runs over
3 km get a daylight gallery, open seam crossings a cut-and-cover gallery or a viaduct.

Real links (OSM main roads inside the cores) get a graded profile too: the open road follows the
smoothed terrain, OSM tunnels and bridges run straight between their open ends, and the whole
line is graded to at most 10 % between the junction heights. No bore vertex lies less than 3 m
under the terrain: such vertices become a cut-and-cover gallery, or open road where the road
lies above the ground. Lines steeper than the road limit (mountain roads, relaxed real links)
carry hairpin hints for the client.
"""

from __future__ import annotations

import heapq
import logging
import math
from dataclasses import dataclass, field
from typing import Any

import numpy as np

from ..geo import Projection
from ..terrain import sample_bilinear
from .fields import Rect
from .layout import (
    AIRPORT_TERMINAL_REAL,
    BENCH_FROM_M,
    BENCH_LEG_M,
    BENCH_MAX_M,
    BENCH_PASSES,
    BENCH_SHEAR,
    CABLE_CAR_STATIONS,
    CELL_M,
    COVER_M,
    DAYLIGHT_M,
    EXPRESSWAY_GRADE,
    GALLERY_M,
    HAIRPIN_WINDOW_M,
    JUNCTION_HEIGHT_OVERRIDE,
    JUNCTIONS,
    LINKS,
    MAX_ENCLOSED_M,
    MAX_REAL_GRADE,
    MAX_TUNNEL_M,
    MIN_TUNNEL_COVER_M,
    MOUNTAIN_GRADE,
    N_RING,
    REAL_GRADE,
    ROAD_SAMPLE_M,
    ROAD_STEP_M,
    SAME_LEG_M,
    SEAM_DIVE_M,
    SEAM_GALLERY_M,
    STATION_MIN_TUNNEL_M,
    SWITCHBACK_SMOOTH,
    TUNNEL_COVER_M,
    VIADUCT_CLEAR_M,
    LinkSpec,
)
from .real import Patch
from .sources import ROAD_RANK, OsmInputs
from .switchback import route, turns

log = logging.getLogger(__name__)
ROAD, TUNNEL, VIADUCT, GALLERY = 0, 1, 2, 3
SECTION_NAMES = {ROAD: "road", TUNNEL: "tunnel", VIADUCT: "viaduct", GALLERY: "gallery"}
NB = ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1))
MIN_RUN_M = 60.0  # shorter section runs merge into the previous one (galleries stay)


def clip_polyline(pts: np.ndarray, r: Rect) -> list[np.ndarray]:
    """Clip a polyline to a rect (Liang-Barsky per segment); returns the inside pieces."""
    x0, z0, x1, z1 = r
    pieces: list[np.ndarray] = []
    cur: list[np.ndarray] = []
    for a, b in zip(pts[:-1], pts[1:], strict=True):
        d = b - a
        t0, t1 = 0.0, 1.0
        ok = True
        for p, q in ((-d[0], a[0] - x0), (d[0], x1 - a[0]), (-d[1], a[1] - z0), (d[1], z1 - a[1])):
            if p == 0:
                if q < 0:
                    ok = False
                    break
            else:
                t = q / p
                if p < 0:
                    t0 = max(t0, t)
                else:
                    t1 = min(t1, t)
        if not ok or t0 > t1:
            if len(cur) > 1:
                pieces.append(np.array(cur))
            cur = []
            continue
        pa, pb = a + t0 * d, a + t1 * d
        if not cur or np.hypot(*(np.array(cur[-1]) - pa)) > 0.01:
            if len(cur) > 1:
                pieces.append(np.array(cur))
            cur = [pa]
        cur.append(pb)
        if t1 < 1.0:
            pieces.append(np.array(cur))
            cur = []
    if len(cur) > 1:
        pieces.append(np.array(cur))
    return pieces


@dataclass
class Piece:
    """A real OSM road piece inside one core, moved into the game frame."""

    patch: str
    rank: int
    tunnel: bool
    bridge: bool
    ref: str
    pts: np.ndarray


def real_pieces(inputs: OsmInputs, patches: list[Patch]) -> list[Piece]:
    """Clip every real main road to every core and move it with its patch."""
    out = []
    for rd in inputs.roads:
        for p in patches:
            for piece in clip_polyline(rd.pts, p.real):
                out.append(
                    Piece(
                        p.name,
                        ROAD_RANK[rd.kind],
                        rd.tunnel,
                        rd.bridge,
                        rd.ref,
                        piece + np.array([p.dx, p.dz]),
                    )
                )
    return out


@dataclass
class Terrain:
    """The composed height field and the coarse A* grid."""

    h: np.ndarray
    xs: np.ndarray
    zs: np.ndarray
    patches: list[Patch]
    hc: np.ndarray = field(init=False)
    cx0: float = field(init=False)
    cz0: float = field(init=False)

    def __post_init__(self) -> None:
        k = int(ROAD_STEP_M / CELL_M)
        r, c = self.h.shape[0] // k * k, self.h.shape[1] // k * k
        self.hc = self.h[:r, :c].reshape(r // k, k, c // k, k).mean((1, 3))
        self.cx0 = float(self.xs[0]) + (k - 1) * CELL_M / 2
        self.cz0 = float(self.zs[0]) + (k - 1) * CELL_M / 2

    def at(self, x: np.ndarray | float, z: np.ndarray | float) -> np.ndarray:
        """Bilinear terrain height at game metres."""
        x = np.atleast_1d(np.asarray(x, float))
        z = np.atleast_1d(np.asarray(z, float))
        return sample_bilinear(self.h, (z - self.zs[0]) / CELL_M, (x - self.xs[0]) / CELL_M)

    def core_share(self, x: float, z: float) -> float:
        """Share of the bilinear ground at (x, z) that comes from grid nodes inside a core."""
        fc = (x - float(self.xs[0])) / CELL_M
        fr = (z - float(self.zs[0])) / CELL_M
        c0, r0 = math.floor(fc), math.floor(fr)
        share = 0.0
        for dc, wc in ((0, 1.0 - (fc - c0)), (1, fc - c0)):
            for dr, wr in ((0, 1.0 - (fr - r0)), (1, fr - r0)):
                nx = float(self.xs[0]) + (c0 + dc) * CELL_M
                nz = float(self.zs[0]) + (r0 + dr) * CELL_M
                if wc * wr > 0.0 and self.patch_of(nx, nz):
                    share += wc * wr
        return share

    def patch_of(self, x: float, z: float) -> str | None:
        """Name of the core containing the point, else None."""
        for p in self.patches:
            g = p.game
            if g[0] <= x <= g[2] and g[1] <= z <= g[3]:
                return p.name
        return None


class Router:
    """A* alignment on the coarse grid with cost rules per road kind."""

    def __init__(self, ter: Terrain, pieces: list[Piece]) -> None:
        self.ter = ter
        hc = ter.hc
        rows, cols = hc.shape
        cx = ter.cx0 + np.arange(cols) * ROAD_STEP_M
        cz = ter.cz0 + np.arange(rows) * ROAD_STEP_M
        xx, zz = np.meshgrid(cx, cz)
        self.patch_c = np.zeros(hc.shape, bool)
        for p in ter.patches:
            g = p.game
            self.patch_c |= (xx >= g[0]) & (xx <= g[2]) & (zz >= g[1]) & (zz <= g[3])
        self.road_c = np.zeros(hc.shape, bool)
        self.core_f = np.zeros(ter.h.shape, bool)  # cores and real roads on the 25 m grid
        self.road_f = np.zeros(ter.h.shape, bool)
        fx, fz = np.meshgrid(ter.xs, ter.zs)
        for p in ter.patches:
            g = p.game
            self.core_f |= (fx >= g[0]) & (fx <= g[2]) & (fz >= g[1]) & (fz <= g[3])
        for pc in pieces:
            if pc.rank > 2:
                continue
            for a, b in zip(pc.pts[:-1], pc.pts[1:], strict=True):
                for t in np.linspace(0, 1, max(2, int(np.hypot(*(b - a)) / 10))):
                    q = a + t * (b - a)
                    r_ = int(round((q[1] - ter.zs[0]) / CELL_M))
                    c_ = int(round((q[0] - ter.xs[0]) / CELL_M))
                    if 0 <= r_ < ter.h.shape[0] and 0 <= c_ < ter.h.shape[1]:
                        self.road_f[r_, c_] = True
        for pc in pieces:
            if pc.rank > 2:
                continue
            pts = pc.pts
            for a, b in zip(pts[:-1], pts[1:], strict=True):
                n = max(2, int(np.hypot(*(b - a)) / 20))
                for t in np.linspace(0, 1, n):
                    q = a + t * (b - a)
                    r_ = int(round((q[1] - ter.cz0) / ROAD_STEP_M))
                    c_ = int(round((q[0] - ter.cx0) / ROAD_STEP_M))
                    if 0 <= r_ < rows and 0 <= c_ < cols:
                        self.road_c[r_, c_] = True

    def _cell(self, pt: tuple[float, float]) -> tuple[int, int]:
        hc = self.ter.hc
        r_ = int(round((pt[1] - self.ter.cz0) / ROAD_STEP_M))
        c_ = int(round((pt[0] - self.ter.cx0) / ROAD_STEP_M))
        if hc[r_, c_] < 1.0:  # snap to land
            ok = np.argwhere(hc > 1.0)
            k = int(np.argmin((ok[:, 0] - r_) ** 2 + (ok[:, 1] - c_) ** 2))
            r_, c_ = int(ok[k, 0]), int(ok[k, 1])
        return r_, c_

    def _factor(self, mode: str, v: tuple[int, int], grade: float) -> float:
        hc, road, patch = self.ter.hc, self.road_c, self.patch_c
        if mode == "real":  # stay on the real road inside the patch
            return 0.25 if road[v] else 4.0
        if mode == "mountain":  # switchbacks, no tunnels: grade above 10 % is expensive
            fac = 1.0 + 25.0 * max(0.0, grade - 0.10)
            return fac * 2.0 if patch[v] and not road[v] else fac
        fac = 1.0 + 3.0 * min(grade, 0.30)  # expressway: follow contours, structures cross
        if hc[v] < 40.0:
            fac *= 1.5
        if road[v] and patch[v]:
            fac *= 0.5
        elif patch[v]:
            fac *= 2.5
        return fac

    def graded(self, pts: list[tuple[float, float]]) -> np.ndarray:
        """Switchback alignment of a mountain road through pts (switchback.py)."""
        t = self.ter
        return route(t.h, t.xs, t.zs, pts, self.core_f, self.road_f)

    def astar(self, a: tuple[float, float], b: tuple[float, float], mode: str) -> np.ndarray:
        """Horizontal alignment from a to b (game m). mode: expressway, mountain, real."""
        hc = self.ter.hc
        rows, cols = hc.shape
        s0, s1 = self._cell(a), self._cell(b)
        hmin = 0.25 if mode == "real" else 0.5
        g = {s0: 0.0}
        came: dict[tuple[int, int], tuple[int, int]] = {}
        pq = [(0.0, s0)]
        while pq:
            f, u = heapq.heappop(pq)
            if u == s1:
                break
            gu = g[u]
            if f > gu + hmin * ROAD_STEP_M * math.hypot(u[0] - s1[0], u[1] - s1[1]) + 1e-6:
                continue
            for dr, dc in NB:
                v = (u[0] + dr, u[1] + dc)
                if not (0 <= v[0] < rows and 0 <= v[1] < cols) or hc[v] < 1.0:
                    continue
                step = ROAD_STEP_M * (1.41421356 if dr and dc else 1.0)
                grade = abs(float(hc[v] - hc[u])) / step
                nv = gu + step * self._factor(mode, v, grade)
                if nv < g.get(v, 1e18):
                    g[v] = nv
                    came[v] = u
                    est = hmin * ROAD_STEP_M * math.hypot(v[0] - s1[0], v[1] - s1[1])
                    heapq.heappush(pq, (nv + est, v))
        path = [s1]
        while path[-1] != s0:
            path.append(came[path[-1]])
        path.reverse()
        p = np.array(
            [[self.ter.cx0 + c_ * ROAD_STEP_M, self.ter.cz0 + r_ * ROAD_STEP_M] for r_, c_ in path],
            float,
        )
        if len(p) > 2:
            return np.vstack([np.array(a, float), p[1:-1], np.array(b, float)])
        return np.array([a, b], float)


def smooth_line(p: np.ndarray, it: int = 3) -> np.ndarray:
    """Chaikin corner cutting, ends kept."""
    for _ in range(it):
        q = 0.75 * p[:-1] + 0.25 * p[1:]
        r = 0.25 * p[:-1] + 0.75 * p[1:]
        p = np.vstack([p[:1], np.column_stack([q, r]).reshape(-1, 2), p[-1:]])
    return p


def bench_offsets(p: np.ndarray, r: np.ndarray, ter: Terrain) -> np.ndarray:
    """Sideways offset per vertex that puts a mountain road onto the slope beside it.

    A vertex more than BENCH_FROM_M over (or under) the ground looks along its normal, up to
    BENCH_MAX_M to either side, for the nearest point where the ground reaches its road height:
    a road along a cross slope then runs on a bench cut into the slope instead of on a viaduct
    beside it (or in a deep cut). Vertices that touch a core, and gaps with no slope beside them
    (a valley crossing), keep 0. The offsets change by at most BENCH_SHEAR per metre and never
    bring a vertex within BENCH_LEG_M of another leg of the same road.
    """
    n = len(p)
    t = np.gradient(p, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1), 1e-9)[:, None]
    nrm = np.column_stack([-t[:, 1], t[:, 0]])
    g = ter.at(p[:, 0], p[:, 1])
    near = [(dx, dz) for dx in (-CELL_M, CELL_M) for dz in (-CELL_M, CELL_M)]
    core = np.array([any(ter.patch_of(x + dx, z + dz) for dx, dz in near) for x, z in p])
    steps = np.arange(2.5, BENCH_MAX_M + 1e-6, 2.5)
    off = np.zeros(n)
    for i in np.flatnonzero((np.abs(r - g) > BENCH_FROM_M) & ~core):
        sign = 1.0 if r[i] > g[i] else -1.0  # over the ground: look for higher ground
        best = 0.0
        for side in (1.0, -1.0):
            q = p[i] + side * steps[:, None] * nrm[i]
            d = sign * (ter.at(q[:, 0], q[:, 1]) - r[i])  # >= 0 once the ground is reached
            k = np.flatnonzero(d >= 0.0)
            if not len(k):
                continue
            k0 = int(k[0])
            prev = sign * (g[i] - r[i]) if k0 == 0 else d[k0 - 1]
            o = steps[k0] - 2.5 * d[k0] / max(d[k0] - prev, 1e-9)
            if best == 0.0 or o < abs(best):
                best = side * o
        off[i] = best
    # a gap with no slope beside it stays a bridge: no shift there, the neighbours taper to it
    lim = BENCH_SHEAR * np.concatenate([[0.0], np.hypot(*np.diff(p, axis=0).T)])
    fixed = core.copy()
    fixed[0] = fixed[-1] = True
    off[fixed] = 0.0

    def taper() -> None:
        for _ in range(2):
            for i in range(1, n):
                if not fixed[i]:
                    off[i] = np.clip(off[i], off[i - 1] - lim[i], off[i - 1] + lim[i])
            for i in range(n - 2, -1, -1):
                if not fixed[i]:
                    off[i] = np.clip(off[i], off[i + 1] - lim[i + 1], off[i + 1] + lim[i + 1])

    taper()
    s = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    for i in np.flatnonzero(off):
        other = np.abs(s - s[i]) > SAME_LEG_M
        if not other.any():
            continue
        for _ in range(8):  # back off towards the line until the other legs are clear
            if np.min(np.hypot(*(p[other] - (p[i] + off[i] * nrm[i])).T)) >= BENCH_LEG_M:
                break
            off[i] *= 0.6
            fixed[i] = True
        else:
            off[i] = 0.0
    taper()  # the neighbours of a vertex held back by another leg taper to it
    return off[:, None] * nrm


def resample_line(p: np.ndarray, step: float = ROAD_SAMPLE_M) -> np.ndarray:
    """Polyline resampled at a fixed step."""
    seg = np.hypot(*np.diff(p, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(s[-1] / step) + 1)
    t = np.linspace(0, s[-1], n)
    return np.column_stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])])


def grade_limit(
    r: np.ndarray,
    ds: float | np.ndarray,
    gmax: float,
    r0: float,
    r1: float,
    pin: np.ndarray | None = None,
) -> np.ndarray:
    """Closest grade-limited profile: band to both ends, then forward and backward clamps.

    ds is the sample step, or the length of every segment (n - 1 values) on a curved line.
    pin marks samples that keep their value r (and the ends); the rest is graded to them, so
    the grade holds everywhere except between two pinned samples.
    """
    n = len(r)
    lim = np.broadcast_to(gmax * np.asarray(ds, float), (max(n - 1, 0),))
    cum = np.concatenate([[0.0], np.cumsum(lim)])
    if pin is None:
        lo = np.maximum(r0 - cum, r1 - (cum[-1] - cum))
        hi = np.minimum(r0 + cum, r1 + (cum[-1] - cum))
        x = np.clip(r, lo, hi)
        fixed = np.zeros(n, bool)
    else:
        x = np.asarray(r, float).copy()
        x[0], x[-1] = r0, r1
        fixed = pin.copy()
    fixed[0] = fixed[-1] = True

    def fwd(v: np.ndarray) -> np.ndarray:
        v = v.copy()
        for i in range(1, n):
            if not fixed[i]:
                v[i] = min(max(v[i], v[i - 1] - lim[i - 1]), v[i - 1] + lim[i - 1])
        return v

    def bwd(v: np.ndarray) -> np.ndarray:
        v = v.copy()
        for i in range(n - 2, -1, -1):
            if not fixed[i]:
                v[i] = min(max(v[i], v[i + 1] - lim[i]), v[i + 1] + lim[i])
        return v

    out = 0.5 * (bwd(fwd(x)) + fwd(bwd(x)))
    out[0], out[-1] = r0, r1
    return out


def merge_short(cls: np.ndarray, ds: float) -> np.ndarray:
    """Merge section runs shorter than MIN_RUN_M into the previous class (galleries stay)."""
    i = 0
    while i < len(cls):
        j = i
        while j < len(cls) and cls[j] == cls[i]:
            j += 1
        if (j - i) * ds < MIN_RUN_M and i > 0 and cls[i] != GALLERY:
            cls[i:j] = cls[i - 1]
        i = j
    return cls


def runs(mask: np.ndarray) -> list[tuple[int, int]]:
    """Index runs [i, j) where mask is True."""
    out, i = [], 0
    while i < len(mask):
        if not mask[i]:
            i += 1
            continue
        j = i
        while j < len(mask) and mask[j]:
            j += 1
        out.append((i, j))
        i = j
    return out


@dataclass
class Profile:
    """Road elevation and section class per sample, galleries and enclosed-run statistics."""

    road_h: np.ndarray
    cls: np.ndarray
    ground: np.ndarray
    names: list[str | None]
    crossings: list[int]
    grade_used: float
    galleries: list[dict[str, Any]] = field(default_factory=list)
    open_side: np.ndarray | None = None
    longest_enclosed_m: float = 0.0


class Profiler:
    """Vertical profile and structures of one link."""

    def __init__(self, ter: Terrain, pieces: list[Piece]) -> None:
        self.ter = ter
        cand = [pc for pc in pieces if pc.rank <= 2]
        self.cand = cand
        self.allp = np.vstack([pc.pts for pc in cand])
        self.owner = np.concatenate([[k] * len(pc.pts) for k, pc in enumerate(cand)])

    def real_classes(self, p: np.ndarray) -> np.ndarray:
        """Class per sample from the nearest real main road: tunnel, bridge (viaduct), else road."""
        cls = np.zeros(len(p), int)
        for i, q in enumerate(p):
            dd = np.hypot(self.allp[:, 0] - q[0], self.allp[:, 1] - q[1])
            k = int(dd.argmin())
            if dd[k] < 60:
                pc = self.cand[self.owner[k]]
                cls[i] = TUNNEL if pc.tunnel else VIADUCT if pc.bridge else ROAD
        return cls

    def side_margin(self, p: np.ndarray, r: np.ndarray) -> np.ndarray:
        """Lower of the two side terrains (max at 30, 45, 60 m off the axis) minus road height."""
        t = np.gradient(p, axis=0)
        t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-9)[:, None]
        nrm = np.stack([-t[:, 1], t[:, 0]], 1)
        sides = []
        for sgn in (1.0, -1.0):
            hs = np.max(
                [
                    self.ter.at(p[:, 0] + sgn * o * nrm[:, 0], p[:, 1] + sgn * o * nrm[:, 1])
                    for o in (30.0, 45.0, 60.0)
                ],
                0,
            )
            sides.append(hs)
        return np.minimum(sides[0], sides[1]) - r

    def profile(
        self, p: np.ndarray, gmax: float, kind: str, ends: tuple[float, float] | None = None
    ) -> Profile:
        """Road elevation and class per 25 m sample for one link."""
        s = self.ter.at(p[:, 0], p[:, 1])
        ds = float(np.hypot(*np.diff(p, axis=0).T).mean())
        names = [self.ter.patch_of(x, z) for x, z in p]
        crossings = [i for i in range(1, len(p)) if names[i] != names[i - 1]]
        if kind == "mountain":  # switchback alignment: the line is graded along the terrain
            return self.mountain_profile(p, s, gmax, names, crossings)
        if kind == "real":
            prof = self.real_profile(p, s, ds, names, crossings, ends)
            self.cover_fix(prof, p)
            return prof
        k = 9
        t = np.convolve(np.pad(s, k // 2, mode="edge"), np.ones(k) / k, mode="valid")
        idx = np.arange(len(p))
        for c in crossings:  # dive at seams: tunnel under a ridge, viaduct over a valley
            t -= SEAM_DIVE_M * np.exp(-(((idx - c) * ds / 140.0) ** 2))
        t = np.maximum(t, 6.0)
        r0, r1 = ends if ends else (float(max(s[0], 6.0)), float(max(s[-1], 6.0)))
        need = abs(r1 - r0) / (ds * (len(p) - 1))
        if need > 0.9 * gmax:  # end heights fixed by the real roads: relax and report
            gmax = need / 0.9
        r = grade_limit(t, ds, gmax, r0, r1)
        cls = np.zeros(len(p), int)
        cls[(s - r) > TUNNEL_COVER_M] = TUNNEL
        cls[((r - s) > VIADUCT_CLEAR_M) | (s < 0.5)] = VIADUCT
        cls = merge_short(cls, ds)
        prof = Profile(r, cls, s, names, crossings, gmax)
        self._structures(prof, p, ds)
        self.cover_fix(prof, p)
        return prof

    def mountain_profile(
        self,
        p: np.ndarray,
        s: np.ndarray,
        gmax: float,
        names: list[str | None],
        crossings: list[int],
    ) -> Profile:
        """Graded profile of a mountain road on its switchback alignment.

        Outside the cores the line keeps gmax (earthworks take up the rest); inside a core (no
        earthworks, real terrain) it lies on the terrain and the graded line meets it there.
        """
        ground = np.maximum(s, 2.0)
        base = np.convolve(np.pad(ground, 2, mode="edge"), np.ones(5) / 5, "valid")
        # on the terrain wherever the ground of the vertex comes mostly from core nodes (no
        # earthworks there); a vertex that only grazes a core corner is graded like the rest
        core = np.array([self.ter.core_share(x, z) >= 0.5 for x, z in p])
        base[core] = ground[core]
        seg = np.hypot(*np.diff(p, axis=0).T)
        r0, r1 = float(ground[0]), float(ground[-1])
        gmax = max(gmax, abs(r1 - r0) / max(float(seg.sum()), 1.0) / 0.9)
        r = grade_limit(base, seg, gmax, r0, r1, core)
        return Profile(r, np.zeros(len(p), int), s, names, crossings, gmax)

    def real_profile(
        self,
        p: np.ndarray,
        s: np.ndarray,
        ds: float,
        names: list[str | None],
        crossings: list[int],
        ends: tuple[float, float] | None,
    ) -> Profile:
        """Graded profile of a real link: open road on the terrain, tunnels and bridges straight.

        The open samples follow the terrain (9-sample mean); OSM tunnel and bridge samples take
        the straight line between their open neighbours; the line is graded to REAL_GRADE (more
        only where the end heights demand it) and classified against the terrain.
        """
        osm = self.real_classes(p)
        base = np.convolve(np.pad(np.maximum(s, 2.0), 4, mode="edge"), np.ones(9) / 9, "valid")
        idx = np.arange(len(p))
        open_ = osm == ROAD
        if open_.sum() >= 2:
            base = np.where(open_, base, np.interp(idx, idx[open_], base[open_]))
        r0, r1 = ends if ends else (float(base[0]), float(base[-1]))
        need = abs(r1 - r0) / (ds * max(len(p) - 1, 1))
        gmax = max(REAL_GRADE, need / 0.9)
        r = grade_limit(base, ds, gmax, r0, r1)
        cover = s - r
        cls = np.full(len(p), ROAD, int)
        cls[(cover > TUNNEL_COVER_M) | ((osm == TUNNEL) & (cover >= MIN_TUNNEL_COVER_M))] = TUNNEL
        cls[(osm == TUNNEL) & (cover >= 0.0) & (cover < MIN_TUNNEL_COVER_M)] = GALLERY
        lifted = ((r - s) > VIADUCT_CLEAR_M) | (s < 0.5) | ((osm == VIADUCT) & ((r - s) > 2.0))
        cls[lifted] = VIADUCT
        cls = merge_short(cls, ds)
        prof = Profile(r, cls, s, names, crossings, gmax)
        prof.galleries = [
            {"kind": "cut", "at": p[(i + j) // 2].round(0).tolist(),
             "cover_m": round(float(np.min(cover[i:j])), 1), "i0": i, "i1": j}
            for i, j in runs(cls == GALLERY)
        ]  # fmt: skip
        mg = self.side_margin(p, r)
        openf = np.zeros(len(p), bool)
        for g_ in prof.galleries:
            g_["side_margin_m"] = round(float(np.mean(mg[g_["i0"] : g_["i1"]])), 1)
            g_["open_side"] = g_["side_margin_m"] <= DAYLIGHT_M
            openf[g_["i0"] : g_["i1"]] = g_["open_side"]
        prof.open_side = openf
        enclosed = runs((cls == TUNNEL) | ((cls == GALLERY) & ~openf))
        prof.longest_enclosed_m = max([(j - i) * ds for i, j in enclosed] + [0.0])
        return prof

    def cover_fix(self, prof: Profile, p: np.ndarray) -> None:
        """No bore vertex less than MIN_TUNNEL_COVER_M under the terrain.

        Such vertices become a cut-and-cover gallery (kind "cover") where the road lies under
        the ground, open road or viaduct where it lies above it.
        """
        cls, s, r = prof.cls, prof.ground, prof.road_h
        cover = s - r
        thin = (cls == TUNNEL) & (cover < MIN_TUNNEL_COVER_M)
        if not thin.any():
            return
        cls[thin & (cover >= 0.0)] = GALLERY
        above = thin & (cover < 0.0)
        cls[above] = np.where(-cover[above] > VIADUCT_CLEAR_M, VIADUCT, ROAD)
        mg = self.side_margin(p, r)
        openf = prof.open_side if prof.open_side is not None else np.zeros(len(p), bool)
        known = np.zeros(len(p), bool)
        for g_ in prof.galleries:
            known[g_["i0"] : g_["i1"]] = True
        for i, j in runs((cls == GALLERY) & ~known):
            margin = round(float(np.mean(mg[i:j])), 1)
            prof.galleries.append({
                "kind": "cover", "at": p[(i + j) // 2].round(0).tolist(),
                "cover_m": round(float(np.min(cover[i:j])), 1), "i0": i, "i1": j,
                "side_margin_m": margin, "open_side": margin <= DAYLIGHT_M,
            })  # fmt: skip
            openf[i:j] = margin <= DAYLIGHT_M
        prof.open_side = openf
        ds = float(np.hypot(*np.diff(p, axis=0).T).mean())
        enclosed = runs((cls == TUNNEL) | ((cls == GALLERY) & ~openf))
        prof.longest_enclosed_m = max([(j - i) * ds for i, j in enclosed] + [0.0])

    def _structures(self, prof: Profile, p: np.ndarray, ds: float) -> None:
        """Seam galleries, tunnel chains, open/closed galleries and daylight windows."""
        cls, s, r = prof.cls, prof.ground, prof.road_h
        galleries: list[dict[str, Any]] = []
        kc = max(1, int(round(COVER_M / ds)))
        for c in prof.crossings:  # open seam crossing: short cut-and-cover gallery
            lo, hi = max(0, c - kc), min(len(cls), c + kc + 1)
            if not ((cls[lo:hi] == TUNNEL) | (cls[lo:hi] == VIADUCT)).all():
                half = int(SEAM_GALLERY_M / ds / 2)
                i0, i1 = int(max(0, c - half)), int(min(len(cls), c + half))
                cls[i0:i1] = GALLERY
                galleries.append(
                    {
                        "kind": "seam",
                        "at": p[c].round(0).tolist(),
                        "cover_m": round(float(s[c] - r[c]), 1),
                        "i0": i0,
                        "i1": i1,
                    }
                )
        gl = max(2, int(GALLERY_M / ds))
        margin = int(300.0 / ds)
        mg = self.side_margin(p, r)
        msm = np.convolve(mg, np.ones(gl) / gl, mode="same")

        def split(i0: int, j0: int) -> None:
            """Split a bore longer than MAX_TUNNEL_M at the spot with most daylight."""
            if (j0 - i0) * ds <= MAX_TUNNEL_M:
                return
            mx = int(MAX_TUNNEL_M / ds)
            lo_, hi_ = max(i0 + margin, j0 - mx), min(j0 - margin, i0 + mx)
            if lo_ >= hi_:
                lo_, hi_ = i0 + margin, i0 + mx
            win = np.arange(lo_, hi_)
            if len(win) == 0:
                return
            k_ = int(win[int(np.argmin(msm[win]))])
            a0, b0 = k_ - gl // 2, k_ - gl // 2 + gl
            cls[a0:b0] = GALLERY
            galleries.append(
                {
                    "kind": "chain",
                    "at": p[k_].round(0).tolist(),
                    "cover_m": round(float(s[k_] - r[k_]), 1),
                    "i0": int(a0),
                    "i1": int(b0),
                }
            )
            split(i0, a0)
            split(b0, j0)

        for i0, j0 in runs(cls == TUNNEL):
            split(i0, j0)
        openf = np.zeros(len(cls), bool)

        def classify(g_: dict[str, Any]) -> None:
            m_ = float(np.mean(mg[g_["i0"] : g_["i1"]]))
            g_["side_margin_m"] = round(m_, 1)
            g_["open_side"] = m_ <= DAYLIGHT_M
            openf[g_["i0"] : g_["i1"]] = g_["open_side"]

        for g_ in galleries:  # road well above the ground all along: a viaduct covers the seam
            if g_["kind"] == "seam" and float(np.max((s - r)[g_["i0"] : g_["i1"]])) < -8.0:
                cls[g_["i0"] : g_["i1"]] = VIADUCT
                g_["kind"] = "seam_viaduct"
        galleries = [g_ for g_ in galleries if g_["kind"] != "seam_viaduct"]
        for g_ in galleries:
            classify(g_)

        def enclosed() -> list[tuple[int, int]]:
            return runs((cls == TUNNEL) | ((cls == GALLERY) & ~openf))

        for _ in range(10):
            long_ = [(i0, j0) for i0, j0 in enclosed() if (j0 - i0) * ds > MAX_ENCLOSED_M]
            if not long_:
                break
            for i0, j0 in long_:
                mx = int(MAX_ENCLOSED_M / ds) - gl
                lo_, hi_ = max(i0 + gl, j0 - mx - gl), min(j0 - gl, i0 + mx)
                if lo_ >= hi_:
                    lo_, hi_ = i0 + gl, i0 + mx
                win = np.arange(lo_, hi_)
                k_ = int(win[int(np.argmin(msm[win]))])
                a0, b0 = k_ - gl // 2, k_ - gl // 2 + gl
                cls[a0:b0] = GALLERY
                hit = [q for q in galleries if q["i0"] < b0 and a0 < q["i1"]]
                if hit:  # the best daylight spot is a gallery already: open that one
                    g_ = hit[0]
                    a0, b0 = min(a0, g_["i0"]), max(b0, g_["i1"])
                    cls[a0:b0] = GALLERY
                    g_.update({"kind": g_["kind"] + "+daylight", "i0": int(a0), "i1": int(b0)})
                else:
                    g_ = {
                        "kind": "daylight",
                        "at": p[k_].round(0).tolist(),
                        "cover_m": round(float(s[k_] - r[k_]), 1),
                        "i0": int(a0),
                        "i1": int(b0),
                    }
                classify(g_)
                if not g_["open_side"]:  # no natural daylight: a side notch is cut into the slope
                    g_["notch_cut_m"] = round(g_["side_margin_m"] - DAYLIGHT_M, 1)
                    g_["open_side"] = True
                    openf[a0:b0] = True
                if not hit:
                    galleries.append(g_)
        prof.galleries = galleries
        prof.open_side = openf
        prof.longest_enclosed_m = max([(j0 - i0) * ds for i0, j0 in enclosed()] + [0.0])


@dataclass
class Network:
    """Built road network in the game frame."""

    links: list[dict[str, Any]]
    tunnels: list[dict[str, Any]]
    stations: list[dict[str, Any]]
    pieces: list[Piece]
    cable_line: np.ndarray | None
    pr1: list[dict[str, Any]]
    junctions: dict[str, tuple[float, float]]
    junction_heights: dict[str, float]
    stats: dict[str, Any]


def junction_points(patches: list[Patch]) -> dict[str, tuple[float, float]]:
    """Junctions in game metres (patch points move with their patch)."""
    pmap = {p.name: p for p in patches}
    out = {}
    for k, (name, x, z) in JUNCTIONS.items():
        if name is None:
            out[k] = (float(x), float(z))
        else:
            out[k] = (x + pmap[name].dx, z + pmap[name].dz)
    return out


def junction_height(ter: Terrain, pieces: list[Piece], x: float, z: float) -> float:
    """Road height at a junction: terrain, or next to a real tunnel the nearest open main road."""
    main = [pc for pc in pieces if pc.rank <= 1]
    best_d, best = 1e18, None
    for pc in main:
        dd = float(np.hypot(pc.pts[:, 0] - x, pc.pts[:, 1] - z).min())
        if dd < best_d:
            best_d, best = dd, pc
    if best is None or best_d > 60 or not best.tunnel:
        return float(max(ter.at(x, z)[0], 6.0))
    cand = [q for pc in main if not pc.tunnel and pc.patch == best.patch for q in pc.pts]
    q = min(cand, key=lambda q: math.hypot(q[0] - x, q[1] - z))
    return float(max(ter.at(*q)[0], 6.0))


def seam_class(win: np.ndarray) -> str:
    """How a seam crossing is covered: tunnel, viaduct, gallery, mixed or open."""
    if (win == TUNNEL).all():
        return "tunnel"
    if (win == VIADUCT).all():
        return "viaduct"
    if (win == GALLERY).any():
        return "gallery"
    return "mixed" if (win > 0).all() else "open"


def build_link(
    spec: LinkSpec,
    ter: Terrain,
    router: Router,
    profiler: Profiler,
    jpts: dict[str, tuple[float, float]],
    jh: dict[str, float],
) -> dict[str, Any]:
    """Align, profile and describe one link."""
    pmap = {p.name: p for p in ter.patches}
    pts = [jpts[spec.a], *spec.via, jpts[spec.b]]
    mode = "mountain" if spec.kind == "mountain" else "real" if spec.kind == "real" else "express"
    if mode == "mountain":
        p = resample_line(smooth_line(router.graded(pts), SWITCHBACK_SMOOTH))
        for _ in range(BENCH_PASSES):  # onto the slope: benches instead of viaducts beside it
            shift = bench_offsets(p, profiler.profile(p, MOUNTAIN_GRADE, spec.kind).road_h, ter)
            if np.abs(shift).max() < 1.0:
                break
            p = resample_line(smooth_line(p + shift, 1))
    else:
        parts = [router.astar(pts[i], pts[i + 1], mode)[:-1] for i in range(len(pts) - 1)]
        p = np.vstack([*parts, np.array([jpts[spec.b]])])
        p = resample_line(smooth_line(p, 2 if spec.kind == "real" else 3))
    designed = spec.kind in ("ring", "spur")
    prof = profiler.profile(
        p,
        MOUNTAIN_GRADE if spec.kind == "mountain" else EXPRESSWAY_GRADE,
        spec.kind,
        (jh[spec.a], jh[spec.b]) if spec.kind != "mountain" else None,
    )
    cls, r = prof.cls, prof.road_h
    seg = np.hypot(*np.diff(p, axis=0).T)
    if spec.kind == "mountain":  # hairpins the line still lacks would be driven at 12 %
        drive = np.maximum(seg, np.abs(np.diff(r)) / MOUNTAIN_GRADE)
    elif designed and prof.grade_used > 0.0601:
        drive = seg * (prof.grade_used / EXPRESSWAY_GRADE)
    else:
        drive = seg
    segcls = cls[1:]
    in_p = np.array([n is not None for n in prof.names])[1:]
    gr = np.abs(np.diff(r)) / np.maximum(seg, 1)

    def same(u: str | None, v: str | None) -> bool:
        return bool(u and v and (pmap[u].dx, pmap[u].dz) == (pmap[v].dx, pmap[v].dz))

    seams = []
    for c in prof.crossings:
        na, nb = prof.names[c - 1], prof.names[c]
        ea, eb = ter.patch_of(*jpts[spec.a]), ter.patch_of(*jpts[spec.b])
        if same(na, nb) or (spec.kind == "real" and same(ea, eb)):
            seams.append("real")  # same offset on both sides: real terrain, no seam
            continue
        seams.append(seam_class(cls[max(0, c - 2) : min(len(cls), c + 3)]))
    openf = prof.open_side if prof.open_side is not None else np.zeros(len(p), bool)
    if spec.kind == "mountain":
        hint = hairpins(p, r, MOUNTAIN_GRADE)
    elif spec.kind == "real" and prof.grade_used > MAX_REAL_GRADE:
        hint = hairpins(p, r, MAX_REAL_GRADE)
    else:
        hint = []
    return {
        "a": spec.a, "b": spec.b, "label": spec.label, "kind": spec.kind,
        "station": spec.station,
        "length_m": round(float(seg.sum())),
        "tunnel_m": round(float(seg[segcls == TUNNEL].sum())),
        "viaduct_m": round(float(seg[segcls == VIADUCT].sum())),
        "gallery_m": round(float(seg[segcls == GALLERY].sum())),
        "in_patch_m": round(float(seg[in_p].sum())),
        "max_grade": round(float(gr.max()), 3), "grade_limit": round(prof.grade_used, 3),
        "seams": seams, "galleries": prof.galleries,
        "longest_enclosed_m": round(prof.longest_enclosed_m),
        "drive_m": round(float(drive.sum())), "rise_m": round(float(r.max() - r.min())),
        "pts": p, "cls": cls, "road_h": r, "open": openf,
        "hairpins": hint, "turns": turns(p) if spec.kind == "mountain" else [],
    }  # fmt: skip


def find_tunnels(links: list[dict[str, Any]], ter: Terrain) -> list[dict[str, Any]]:
    """Single bores with both portals."""
    out = []
    for li, lk in enumerate(links):
        cls, p = lk["cls"], lk["pts"]
        for i, j in runs(cls == TUNNEL):
            length = float(np.hypot(*np.diff(p[i : j + 1 if j < len(p) else j], axis=0).T).sum())
            names = {ter.patch_of(*p[k]) for k in range(i, min(j + 1, len(p)))}
            end = p[min(j, len(p) - 1)]
            out.append({
                "link": li, "label": lk["label"], "kind": lk["kind"], "length_m": round(length),
                "portal_a": p[i].round(0).tolist(), "portal_b": end.round(0).tolist(),
                "seam": len(names) > 1,
            })  # fmt: skip
    return out


def stations(
    links: list[dict[str, Any]],
    tunnels: list[dict[str, Any]],
    patches: list[Patch],
    inputs: OsmInputs,
    proj: Projection,
) -> list[dict[str, Any]]:
    """Fast-travel stations: Funchal cable car, airport terminal, portals of the longest bores."""
    del proj
    pmap = {p.name: p for p in patches}
    fb, ap = pmap["funchal_bay"], pmap["airport"]
    out: list[dict[str, Any]] = []
    for name in CABLE_CAR_STATIONS:
        if name in inputs.cable_stations:
            x, z = inputs.cable_stations[name]
            out.append(
                {
                    "name": f"Cable car {name}",
                    "kind": "cable car",
                    "x": round(x + fb.dx),
                    "z": round(z + fb.dz),
                }
            )
    tx, tz = AIRPORT_TERMINAL_REAL
    out.append(
        {"name": "Airport", "kind": "airport", "x": round(tx + ap.dx), "z": round(tz + ap.dz)}
    )
    best: dict[int, dict[str, Any]] = {}
    for t in tunnels:
        lk = links[t["link"]]
        if not lk["station"] or t["length_m"] < STATION_MIN_TUNNEL_M:
            continue
        if t["link"] not in best or t["length_m"] > best[t["link"]]["length_m"]:
            best[t["link"]] = t
    for li, t in sorted(best.items()):
        for end, key in (("a", "portal_a"), ("b", "portal_b")):
            out.append(
                {
                    "name": f"{links[li]['station']} tunnel",
                    "kind": "tunnel portal",
                    "x": t[key][0],
                    "z": t[key][1],
                    "tunnel_m": t["length_m"],
                    "end": end,
                    "pair": f"{links[li]['station']} tunnel",
                }
            )
    return out


def pr1_game(inputs: OsmInputs, patches: list[Patch]) -> list[dict[str, Any]]:
    """PR1 trail ways clipped to the summit core and moved into the game frame."""
    sm = next(p for p in patches if p.name == "summit")
    out = []
    for tunnel, pts in inputs.pr1:
        for piece in clip_polyline(pts, sm.real):
            out.append({"tunnel": tunnel, "pts": piece + np.array([sm.dx, sm.dz])})
    return out


def network_stats(links: list[dict[str, Any]], tunnels: list[dict[str, Any]]) -> dict[str, Any]:
    """Ring, network and tunnel figures."""
    ring_links = links[:N_RING]
    ring = {
        "km": round(sum(lk["length_m"] for lk in ring_links) / 1000, 1),
        "tunnel_km": round(sum(lk["tunnel_m"] for lk in ring_links) / 1000, 1),
        "viaduct_km": round(sum(lk["viaduct_m"] for lk in ring_links) / 1000, 1),
        "gallery_km": round(sum(lk["gallery_m"] for lk in ring_links) / 1000, 2),
        "real_km": round(
            sum(lk["length_m"] for lk in ring_links if lk["kind"] == "real") / 1000, 1
        ),
        "drive_km": round(sum(lk["drive_m"] for lk in ring_links) / 1000, 1),
    }
    ring["min_16"] = round(ring["drive_km"] * 1000 / 16.0 / 60, 1)
    net = {
        k: round(sum(lk["length_m"] for lk in links if lk["kind"] == k) / 1000, 1)
        for k in ("ring", "real", "spur", "mountain")
    }
    seams = [s for lk in links if lk["kind"] != "mountain" for s in lk["seams"]]
    bores = [t for t in tunnels if t["kind"] != "real"]
    enclosed = sorted(((lk["longest_enclosed_m"], lk["label"]) for lk in links), reverse=True)
    return {
        "ring": ring, "network_km": net,
        "seam_crossings": {k: seams.count(k) for k in sorted(set(seams))},
        "designed_bores": len(bores),
        "longest_designed_bore_m": max(t["length_m"] for t in bores),
        "longest_tunnel_m": max(t["length_m"] for t in tunnels),
        "tunnels_over_3000_m": sum(1 for t in tunnels if t["length_m"] > MAX_TUNNEL_M),
        "longest_enclosed_m": enclosed[0][0], "longest_enclosed_link": enclosed[0][1],
        "daylight_notches": [
            {"link": lk["label"], "at": g["at"], "cut_m": g["notch_cut_m"]}
            for lk in links for g in lk["galleries"] if "notch_cut_m" in g
        ],
    }  # fmt: skip


def build_network(
    h: np.ndarray,
    xs: np.ndarray,
    zs: np.ndarray,
    patches: list[Patch],
    inputs: OsmInputs,
    proj: Projection,
) -> Network:
    """Build every link, tunnel, station and the PR1 trail on the composed height field."""
    ter = Terrain(h, xs, zs, patches)
    pieces = real_pieces(inputs, patches)
    router = Router(ter, pieces)
    profiler = Profiler(ter, pieces)
    jpts = junction_points(patches)
    jh = {k: JUNCTION_HEIGHT_OVERRIDE.get(k, junction_height(ter, pieces, *jpts[k])) for k in jpts}
    links = []
    for spec in LINKS:
        links.append(build_link(spec, ter, router, profiler, jpts, jh))
        lk = links[-1]
        log.info(
            "%-46s %-8s %5.2f km tunnel %4.2f viaduct %4.2f gallery %4.2f seams %s",
            lk["label"],
            lk["kind"],
            lk["length_m"] / 1000,
            lk["tunnel_m"] / 1000,
            lk["viaduct_m"] / 1000,
            lk["gallery_m"] / 1000,
            lk["seams"],
        )
    ring = links[:N_RING]
    if not all(x["b"] == y["a"] for x, y in zip(ring, ring[1:] + ring[:1], strict=True)):
        raise RuntimeError("coast ring is not closed")
    tunnels = find_tunnels(links, ter)
    st = stations(links, tunnels, patches, inputs, proj)
    cable = None
    if inputs.cable_line is not None:
        fb = next(p for p in patches if p.name == "funchal_bay")
        cable = inputs.cable_line + np.array([fb.dx, fb.dz])
    figures = network_stats(links, tunnels) | {"stations": len(st)}
    return Network(links, tunnels, st, pieces, cable, pr1_game(inputs, patches), jpts, jh, figures)


def hairpins(
    p: np.ndarray, line_h: np.ndarray, limit: float, window_m: float = HAIRPIN_WINDOW_M
) -> list[dict[str, Any]]:
    """Runs where the line rises faster than limit over window_m: the road needs hairpins.

    Each hint names the vertex range, the rise and the mean grade of the line there and the
    driven length the road needs at the limit (rise / limit).
    """
    seg = np.hypot(*np.diff(p, axis=0).T)
    s = np.concatenate([[0.0], np.cumsum(seg)])
    k = max(1, int(round(window_m / max(float(seg.mean()), 1e-9))))
    if len(p) <= k:
        return []
    steep = np.zeros(len(p), bool)
    g = np.abs(line_h[k:] - line_h[:-k]) / np.maximum(s[k:] - s[:-k], 1e-9)
    for i in np.flatnonzero(g > limit + 1e-3):  # a line graded to the limit needs none
        steep[i : i + k + 1] = True
    out = []
    for i, j in runs(steep):
        rise = float(abs(line_h[j - 1] - line_h[i]))
        length = float(s[j - 1] - s[i])
        out.append({
            "from": i, "to": j - 1, "rise_m": round(rise, 1),
            "grade": round(rise / max(length, 1e-9), 3), "drive_m": round(rise / limit),
        })  # fmt: skip
    return out


def link_sections(lk: dict[str, Any]) -> list[dict[str, Any]]:
    """Runs of equal vertex class: [{type, from, to}], vertex indices, to inclusive."""
    cls = lk["cls"]
    out = []
    i = 0
    while i < len(cls):
        j = i
        while j + 1 < len(cls) and cls[j + 1] == cls[i]:
            j += 1
        out.append({"type": SECTION_NAMES[int(cls[i])], "from": i, "to": j})
        i = j + 1
    return out


def profile_checks(
    net: Network,
    h: np.ndarray,
    xs: np.ndarray,
    zs: np.ndarray,
    core: np.ndarray | None = None,
) -> dict[str, Any]:
    """Road profile figures against the baked terrain, per link kind.

    Steepest 25 m step of the road line and of the drawn deck (the client lays open road on
    max(road, ground)), bore vertices less than MIN_TUNNEL_COVER_M under the terrain (should be
    0), hairpin hints and built switchback turns. Open and viaduct vertices more than 2 m under
    the ground and open vertices more than 6 m over it, split into free land and core land (a
    vertex whose grid nodes touch a core, where no earthworks are allowed); the free deck step
    leaves out segments with such a vertex.
    """
    ter = Terrain(h, xs, zs, [])
    out: dict[str, Any] = {}
    for kind in ("real", "ring", "spur", "mountain"):
        lks = [lk for lk in net.links if lk["kind"] == kind]
        if not lks:
            continue
        e = {"max_grade_25m": 0.0, "deck_max_grade_25m": 0.0, "deck_free_max_grade_25m": 0.0,
             "deck_free_steps_over_15pct": 0, "thin_bore_vertices": 0, "hairpin_hints": 0,
             "switchback_turns": 0, "buried_2m": [0, 0], "floating_6m": [0, 0]}  # fmt: skip
        for lk in lks:
            p, r, cls = lk["pts"], lk["road_h"], lk["cls"]
            seg = np.maximum(np.hypot(*np.diff(p, axis=0).T), 1e-9)
            s = ter.at(p[:, 0], p[:, 1])
            open_ = cls == ROAD
            deck = np.where(open_, np.maximum(r, s), r)
            line = np.abs(np.diff(r)) / seg
            step = np.abs(np.diff(deck)) / seg
            in_core = np.zeros(len(p), bool)
            if core is not None:
                fc, fr = (p[:, 0] - xs[0]) / CELL_M, (p[:, 1] - zs[0]) / CELL_M
                for c_ in (np.floor(fc), np.ceil(fc)):
                    for r_ in (np.floor(fr), np.ceil(fr)):
                        rr = np.clip(r_.astype(int), 0, core.shape[0] - 1)
                        cc = np.clip(c_.astype(int), 0, core.shape[1] - 1)
                        in_core |= core[rr, cc]
            free = ~(in_core[1:] | in_core[:-1])
            free_step = step[free] if free.any() else np.zeros(1)
            e["max_grade_25m"] = max(e["max_grade_25m"], round(float(line.max()), 3))
            e["deck_max_grade_25m"] = max(e["deck_max_grade_25m"], round(float(step.max()), 3))
            e["deck_free_max_grade_25m"] = max(
                e["deck_free_max_grade_25m"], round(float(free_step.max()), 3)
            )
            e["deck_free_steps_over_15pct"] += int((free_step > 0.15).sum())
            e["thin_bore_vertices"] += int(
                ((cls == TUNNEL) & (s - r < MIN_TUNNEL_COVER_M - 1e-6)).sum()
            )
            e["hairpin_hints"] += len(lk.get("hairpins", []))
            e["switchback_turns"] += len(lk.get("turns", []))
            buried = (open_ | (cls == VIADUCT)) & (s - r > 2.0)
            floating = open_ & (r - s > 6.0)
            for k_, m in (("buried_2m", buried), ("floating_6m", floating)):
                e[k_] = [e[k_][0] + int((m & ~in_core).sum()), e[k_][1] + int((m & in_core).sum())]
        out[kind] = e
    return out
