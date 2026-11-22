"""Graded alignment of the mountain roads: switchbacks instead of hairpin hints.

A* on the 25 m height grid with the heading as part of the state (32 directions: every step of
up to 3 cells, so a leg can run within 9.3 deg of any contour and climb a face up to about 0.75
at 12 %). A move costs its length, more the steeper the terrain along it (soft limit
SWITCHBACK_GRADE, steep above SWITCHBACK_STEEP; the grade is the steeper of the smoothed field
and the raw nodes, so a cliff the smoothing hides still counts), and a move against the climb
of the segment costs its height again (a dip needs a bridge or a fill). A heading change costs
extra (more on steep ground: SWITCHBACK_TURN_SLOPE), at most SWITCHBACK_MAX_TURN x 22.5 deg per
move. The road therefore climbs a steep face in legs across the slope and turns where a turn is
cheap: on shoulders and benches, as real mountain roads do. Inside a core the real road is
preferred, the rest is dear (no earthworks allowed there). The vertical profile is graded
afterwards (roads.Profiler).
"""

from __future__ import annotations

import heapq
import math

import numpy as np

from .layout import (
    CELL_M,
    SWITCHBACK_CORE_FACTOR,
    SWITCHBACK_COUNTER,
    SWITCHBACK_GRADE,
    SWITCHBACK_MARGIN_M,
    SWITCHBACK_MAX_TURN,
    SWITCHBACK_STEEP,
    SWITCHBACK_TURN_M,
    SWITCHBACK_TURN_SLOPE,
    SWITCHBACK_VIA_M,
)

# Headings as (d row, d col): every primitive step up to 3 cells, counter-clockwise from +x.
# 32 directions, no two more than 18.5 deg apart, so a leg can run within 9.3 deg of any contour
# (a 12 % climb on a face up to 0.75 steep).
DIRS: tuple[tuple[int, int], ...] = tuple(
    sorted(
        {
            (dr, dc)
            for dr in range(-3, 4)
            for dc in range(-3, 4)
            if (dr or dc) and math.gcd(dr, dc) == 1
        },
        key=lambda d: math.atan2(d[0], d[1]) % (2 * math.pi),
    )
)
ND = len(DIRS)


def _bend(a: int, b: int) -> float:
    """Heading change from DIRS[a] to DIRS[b] in steps of 22.5 deg."""
    d = math.atan2(*DIRS[b]) - math.atan2(*DIRS[a])
    return abs((d + math.pi) % (2 * math.pi) - math.pi) / (math.pi / 8)


BEND: tuple[tuple[float, ...], ...] = tuple(
    tuple(_bend(a, b) for b in range(ND)) for a in range(ND)
)


def blur(h: np.ndarray) -> np.ndarray:
    """3x3 box filter twice (edges kept): the grade is read on the field smoothed at ~25 m."""
    for _ in range(2):
        p = np.pad(h, 1, mode="edge")
        h = sum(p[i : i + h.shape[0], j : j + h.shape[1]] for i in range(3) for j in range(3)) / 9
    return h


def move_factor(grade: float) -> float:
    """Cost factor of a move by its terrain grade."""
    return (
        1.0 + 10.0 * max(0.0, grade - SWITCHBACK_GRADE) + 300.0 * max(0.0, grade - SWITCHBACK_STEEP)
    )


def route(
    h: np.ndarray,
    xs: np.ndarray,
    zs: np.ndarray,
    pts: list[tuple[float, float]],
    core: np.ndarray | None = None,
    road: np.ndarray | None = None,
) -> np.ndarray:
    """Graded alignment through pts (game m) on the grid h(zs, xs). Returns an (n, 2) polyline.

    core marks nodes where no earthworks are allowed, road the real roads (preferred in cores).
    A via point is reached anywhere within SWITCHBACK_VIA_M (the graded line may pass beside
    it) and the heading carries over there, so it is passed without a kink.
    """
    lo = np.min(np.array(pts), 0) - SWITCHBACK_MARGIN_M
    hi = np.max(np.array(pts), 0) + SWITCHBACK_MARGIN_M
    c0 = max(0, int((lo[0] - xs[0]) / CELL_M))
    c1 = min(len(xs), int((hi[0] - xs[0]) / CELL_M) + 1)
    r0 = max(0, int((lo[1] - zs[0]) / CELL_M))
    r1 = min(len(zs), int((hi[1] - zs[0]) / CELL_M) + 1)
    raw = h[r0:r1, c0:c1].astype(np.float64)
    hs = blur(raw)
    land = h[r0:r1, c0:c1] > 1.0
    gz, gx = np.gradient(hs, CELL_M)
    bend = 1.0 + SWITCHBACK_TURN_SLOPE * np.hypot(gx, gz)  # turns are dear on steep ground
    dear = np.ones(hs.shape)
    if core is not None:
        cr = core[r0:r1, c0:c1]
        rd = road[r0:r1, c0:c1] if road is not None else np.zeros(cr.shape, bool)
        dear = np.where(cr & ~rd, SWITCHBACK_CORE_FACTOR, 1.0)
    out: list[np.ndarray] = []
    head: int | None = None
    a = pts[0]
    for i, b in enumerate(pts[1:]):
        last = i == len(pts) - 2
        reach = 0.0 if last else SWITCHBACK_VIA_M
        cells, head = _segment(hs, raw, land, dear, bend, a, b, xs[c0], zs[r0], head, reach)
        seg = np.array([[xs[c0] + c * CELL_M, zs[r0] + r * CELL_M] for r, c in cells], float)
        if not out:
            seg[0] = pts[0]
        if last:
            seg[-1] = b
        out.append(seg if not out else seg[1:])
        a = (float(seg[-1, 0]), float(seg[-1, 1]))
    return np.vstack(out)


def _segment(
    hs: np.ndarray,
    raw: np.ndarray,
    land: np.ndarray,
    dear: np.ndarray,
    bend: np.ndarray,
    a: tuple[float, float],
    b: tuple[float, float],
    x0: float,
    z0: float,
    head: int | None,
    reach: float = 0.0,
) -> tuple[list[tuple[int, int]], int]:
    """A* over (row, col, heading) from a to within reach of b; cells and arrival heading."""
    rows, cols = hs.shape
    sa = (int(round((a[1] - z0) / CELL_M)), int(round((a[0] - x0) / CELL_M)))
    sb = (int(round((b[1] - z0) / CELL_M)), int(round((b[0] - x0) / CELL_M)))
    hb = float(hs[sb])
    climb = 1.0 if hb >= float(hs[sa]) else -1.0
    lens = [CELL_M * math.hypot(dr, dc) for dr, dc in DIRS]

    def est(r: int, c: int) -> float:
        dist = CELL_M * math.hypot(r - sb[0], c - sb[1])
        if reach > 0.0:
            return max(0.0, dist - reach)
        return max(dist, abs(float(hs[r, c]) - hb) / SWITCHBACK_STEEP)

    g: dict[tuple[int, int, int], float] = {}
    came: dict[tuple[int, int, int], tuple[int, int, int]] = {}
    pq: list[tuple[float, tuple[int, int, int]]] = []
    for d in range(ND) if head is None else (head,):
        s = (sa[0], sa[1], d)
        g[s] = 0.0
        heapq.heappush(pq, (est(*sa), s))
    goal = None
    while pq:
        f, u = heapq.heappop(pq)
        gu = g[u]
        if f > gu + est(u[0], u[1]) + 1e-6:
            continue
        if CELL_M * math.hypot(u[0] - sb[0], u[1] - sb[1]) <= reach + 1e-6:
            goal = u
            break
        hu = float(hs[u[0], u[1]])
        for d in range(ND):
            q = BEND[u[2]][d]
            if q > SWITCHBACK_MAX_TURN + 1e-6:
                continue
            dr, dc = DIRS[d]
            r, c = u[0] + dr, u[1] + dc
            if not (0 <= r < rows and 0 <= c < cols) or not land[r, c]:
                continue
            length = lens[d]
            rise = float(hs[r, c]) - hu
            # the grade is the steeper of the smoothed field and the raw nodes: a cliff the
            # smoothing hides still costs its real climb
            steep = max(abs(rise), abs(float(raw[r, c]) - float(raw[u[0], u[1]])))
            grade = steep / length
            cost = length * move_factor(grade) * float(dear[r, c])
            if rise * climb < 0.0:  # lost height must be climbed again (dips need bridges)
                cost += SWITCHBACK_COUNTER * abs(rise)
            if q > 1.0 + 1e-6:  # a gentle bend is free of the slope factor
                cost += SWITCHBACK_TURN_M * q * q * float(bend[u[0], u[1]])
            else:
                cost += SWITCHBACK_TURN_M * q * q
            v = (r, c, d)
            nv = gu + cost
            if nv < g.get(v, 1e18):
                g[v] = nv
                came[v] = u
                heapq.heappush(pq, (nv + est(r, c), v))
    if goal is None:
        raise RuntimeError(f"no graded route from {a} to {b}")
    path = [goal]
    while path[-1] in came:
        path.append(came[path[-1]])
    path.reverse()
    return [(s[0], s[1]) for s in path], goal[2]


def turns(p: np.ndarray, span_m: float = 100.0, min_deg: float = 150.0) -> list[dict[str, float]]:
    """Switchback turns of a polyline: heading change over span_m above min_deg, apex vertices."""
    seg = np.hypot(*np.diff(p, axis=0).T)
    ang = np.unwrap(np.arctan2(*np.diff(p, axis=0).T[::-1]))
    k = max(1, int(round(span_m / max(float(seg.mean()), 1e-9))))
    out: list[dict[str, float]] = []
    i = 0
    while i + k < len(ang):
        change = math.degrees(abs(ang[i + k] - ang[i]))
        if change >= min_deg:
            j = i + k // 2 + 1
            out.append({"at": j, "x": round(float(p[j, 0])), "z": round(float(p[j, 1])),
                        "turn_deg": round(change)})  # fmt: skip
            i += k
        else:
            i += 1
    return out
