"""Terrain grading: level the height raster along roads and under buildings.

Roads get a level cross-section over carriageway and shoulder, a smoothed longitudinal profile
and a batter back to the natural ground. Buildings get a moderate pad. Sea nodes never change.
"""

from __future__ import annotations

import logging
import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

import numpy as np
from PIL import Image, ImageDraw

from .coast import LAND_MIN_HEIGHT_M
from .geo import Grid

log = logging.getLogger(__name__)

NODE_SCALE = 20.0
SAMPLE_SPACING_M = 2.0
SPLAT_CHUNK = 200_000
BLEND_PASSES = 30


@dataclass(frozen=True)
class GradeClass:
    """How one group of highway kinds shapes the ground."""

    rank: int
    """Processing order: higher ranks are graded later and win where roads overlap."""
    shoulder_m: float
    """Level strip beside the carriageway on each side (pavement, verge)."""
    strength: float
    """Share of the height difference that is removed, 1 = fully level."""
    smooth_m: float
    """Standard deviation of the smoothing along the road."""
    max_grade: float
    """Steepest longitudinal grade that is left alone, as a ratio (0.25 = 25 %)."""


MAJOR = GradeClass(rank=4, shoulder_m=1.5, strength=1.0, smooth_m=28.0, max_grade=0.10)
MAIN = GradeClass(rank=3, shoulder_m=2.0, strength=1.0, smooth_m=20.0, max_grade=0.16)
LOCAL = GradeClass(rank=2, shoulder_m=1.5, strength=1.0, smooth_m=14.0, max_grade=0.28)
MINOR = GradeClass(rank=1, shoulder_m=0.5, strength=1.0, smooth_m=9.0, max_grade=0.32)
FOOT = GradeClass(rank=0, shoulder_m=0.0, strength=0.5, smooth_m=4.0, max_grade=1.0)

GRADE_BY_KIND: dict[str, GradeClass] = {
    "motorway": MAJOR,
    "trunk": MAJOR,
    "motorway_link": MAJOR,
    "trunk_link": MAJOR,
    "primary": MAIN,
    "secondary": MAIN,
    "tertiary": MAIN,
    "primary_link": MAIN,
    "secondary_link": MAIN,
    "tertiary_link": MAIN,
    "residential": LOCAL,
    "unclassified": LOCAL,
    "living_street": LOCAL,
    "pedestrian": LOCAL,
    "busway": LOCAL,
    "service": MINOR,
    "track": MINOR,
    "footway": FOOT,
    "cycleway": FOOT,
    "path": FOOT,
    "bridleway": FOOT,
    "steps": FOOT,
}
DEFAULT_GRADE = MINOR


@dataclass(frozen=True)
class GradeConfig:
    """Tunables of the grading step, lengths in metres."""

    core_cells: float = 0.75
    """Extra level width in cells, so that the cells under the road have level corners."""
    batter_ratio: float = 1.2
    """Horizontal run of the batter per metre of cut or fill."""
    batter_min_cells: float = 1.0
    batter_max_m: float = 12.0
    max_change_m: float = 14.0
    """Largest cut or fill a road may cause; beyond it the natural ground wins."""
    pads: bool = True
    pad_max_change_m: float = 2.5
    """Largest cut or fill under a building: moderate, leaves a retaining edge."""
    pad_ring_strength: float = 0.6
    """Strength of the pad on the nodes directly around a footprint."""


@dataclass
class RoadGraph:
    """Densified road network: vertices with a height and edges along the ways."""

    x: np.ndarray
    z: np.ndarray
    edge_a: np.ndarray
    edge_b: np.ndarray
    rank: np.ndarray
    """Rank of the grade class per vertex (highest of the ways it lies on)."""
    half_m: np.ndarray
    """Level half width per vertex: half carriageway plus shoulder."""
    strength: np.ndarray
    smooth_m: np.ndarray
    max_grade: np.ndarray
    ways: list[np.ndarray]
    """Vertex indices of every graded way in drawing order."""


def grade_class(kind: str) -> GradeClass:
    """Return the grade class of a highway kind."""
    return GRADE_BY_KIND.get(kind, DEFAULT_GRADE)


def is_graded(road: Mapping[str, Any]) -> bool:
    """Return True if a road shapes the ground: not a bridge, not a tunnel, has a width."""
    return not road.get("bridge") and not road.get("tunnel") and road.get("width_m", 0) > 0


def _resample(points: Sequence[Sequence[float]], spacing: float) -> list[tuple[float, float]]:
    """Return the polyline resampled evenly by arc length, end points kept."""
    xs = np.array([p[0] for p in points], dtype=np.float64)
    zs = np.array([p[1] for p in points], dtype=np.float64)
    cum = np.concatenate([[0.0], np.cumsum(np.hypot(np.diff(xs), np.diff(zs)))])
    total = float(cum[-1])
    steps = max(1, math.ceil(total / spacing))
    at = np.linspace(0.0, total, steps + 1)
    return list(zip(np.interp(at, cum, xs).tolist(), np.interp(at, cum, zs).tolist(), strict=True))


def build_graph(roads: Sequence[Mapping[str, Any]], spacing: float = SAMPLE_SPACING_M) -> RoadGraph:
    """Densify all graded roads into one graph; ways are joined at the points they share."""
    uses: dict[tuple[int, int], int] = {}

    def key(point: Sequence[float]) -> tuple[int, int]:
        return round(point[0] * NODE_SCALE), round(point[1] * NODE_SCALE)

    graded = [road for road in roads if is_graded(road) and len(road["points"]) >= 2]
    for road in graded:
        for point in road["points"]:
            uses[key(point)] = uses.get(key(point), 0) + 1

    xs: list[float] = []
    zs: list[float] = []
    attrs: list[list[float]] = []
    shared: dict[tuple[int, int], int] = {}
    edge_a: list[int] = []
    edge_b: list[int] = []

    def vertex(
        x: float, z: float, cls: GradeClass, half: float, join: tuple[int, int] | None
    ) -> int:
        if join is not None and join in shared:
            index = shared[join]
            if cls.rank > attrs[index][0]:
                attrs[index] = [cls.rank, half, cls.strength, cls.smooth_m, cls.max_grade]
            return index
        index = len(xs)
        xs.append(x)
        zs.append(z)
        attrs.append([cls.rank, half, cls.strength, cls.smooth_m, cls.max_grade])
        if join is not None:
            shared[join] = index
        return index

    ways: list[np.ndarray] = []
    for road in graded:
        cls = grade_class(road["kind"])
        half = road["width_m"] / 2.0 + cls.shoulder_m
        points = road["points"]
        way: list[int] = []
        cuts = [0]
        cuts += [i for i in range(1, len(points) - 1) if uses[key(points[i])] > 1]
        cuts.append(len(points) - 1)
        for start, end in zip(cuts[:-1], cuts[1:], strict=True):
            piece = _resample(points[start : end + 1], spacing)
            previous = vertex(*piece[0], cls, half, key(points[start]))
            if not way:
                way.append(previous)
            for k in range(1, len(piece)):
                join = key(points[end]) if k == len(piece) - 1 else None
                current = vertex(*piece[k], cls, half, join)
                if current != previous:
                    edge_a.append(previous)
                    edge_b.append(current)
                    way.append(current)
                previous = current
        ways.append(np.array(way, dtype=np.intp))

    table = np.array(attrs, dtype=np.float64).reshape(-1, 5)
    return RoadGraph(
        x=np.array(xs, dtype=np.float64),
        z=np.array(zs, dtype=np.float64),
        edge_a=np.array(edge_a, dtype=np.intp),
        edge_b=np.array(edge_b, dtype=np.intp),
        rank=table[:, 0].astype(np.int64),
        half_m=table[:, 1],
        strength=table[:, 2],
        smooth_m=table[:, 3],
        max_grade=table[:, 4],
        ways=ways,
    )


@dataclass
class _Arm:
    """One direction in which a way leaves a junction vertex."""

    way: int
    position: int
    step: int
    dx: float
    dz: float
    rank: int
    interior: bool


def _through_pair(arms: Sequence[_Arm]) -> tuple[int, int]:
    """Return the indices of the two arms that form the through road of a junction."""
    top = max(arm.rank for arm in arms)
    for i, first in enumerate(arms):
        if not (first.interior and first.rank == top):
            continue
        for j in range(i + 1, len(arms)):
            if arms[j].way == first.way and arms[j].position == first.position:
                return i, j
    best, pair = math.inf, (0, 1)
    for i, first in enumerate(arms):
        for j in range(i + 1, len(arms)):
            second = arms[j]
            if max(first.rank, second.rank) < top:
                continue
            straightness = first.dx * second.dx + first.dz * second.dz
            score = straightness - 0.5 * (first.rank + second.rank)
            if score < best:
                best, pair = score, (i, j)
    return pair


def junction_pins(graph: RoadGraph, blend_m: float = 14.0) -> tuple[np.ndarray, np.ndarray]:
    """Find where side roads must hold the height of the road they join.

    Returns (pin, blend): pin[v] is the junction vertex whose height vertex v takes, or -1;
    blend marks the vertices behind a pinned stretch that ease back to their own profile.
    A side arm stays level across the level strip of the through road, as a real side road
    meets the edge of the carriageway it joins.
    """
    count = len(graph.x)
    pin = np.full(count, -1, dtype=np.intp)
    blend = np.zeros(count, dtype=bool)
    arms: dict[int, list[_Arm]] = {}
    seen = np.zeros(count, dtype=np.int64)
    for way in graph.ways:
        seen[np.unique(way)] += 1
        seen[way[1:-1]] += 1
    for index, way in enumerate(graph.ways):
        if len(way) < 2:
            continue
        rank = int(min(graph.rank[way[0]], graph.rank[way[len(way) // 2]], graph.rank[way[-1]]))
        for position in np.flatnonzero(seen[way] >= 3).tolist():
            vertex = int(way[position])
            for step in (1, -1):
                other = position + 2 * step
                other = min(max(other, 0), len(way) - 1)
                if other == position:
                    continue
                dx = graph.x[way[other]] - graph.x[vertex]
                dz = graph.z[way[other]] - graph.z[vertex]
                length = math.hypot(dx, dz) or 1.0
                interior = 0 < position < len(way) - 1
                arm = _Arm(index, position, step, dx / length, dz / length, rank, interior)
                arms.setdefault(vertex, []).append(arm)
    for vertex, group in arms.items():
        if len(group) < 3:
            continue
        keep = _through_pair(group)
        reach = float(graph.half_m[vertex])
        for k, arm in enumerate(group):
            if k in keep:
                continue
            way = graph.ways[arm.way]
            travelled = 0.0
            position = arm.position
            while 0 <= position + arm.step < len(way):
                here, there = way[position], way[position + arm.step]
                travelled += math.hypot(
                    graph.x[there] - graph.x[here], graph.z[there] - graph.z[here]
                )
                position += arm.step
                if travelled > reach + blend_m:
                    break
                if there in arms and len(arms[int(there)]) >= 3:
                    break
                if travelled <= reach:
                    if pin[there] < 0:
                        pin[there] = vertex
                else:
                    blend[there] = True
    blend &= pin < 0
    return pin, blend


def sample_grid(grid: Grid, raster: np.ndarray, x: np.ndarray, z: np.ndarray) -> np.ndarray:
    """Sample a raster bilinearly at arrays of local coordinates (clamped to the edge)."""
    col = np.clip((x + grid.size_x / 2.0) / grid.cell_x, 0.0, grid.cols - 1.0)
    row = np.clip((z + grid.size_z / 2.0) / grid.cell_z, 0.0, grid.rows - 1.0)
    c0 = np.minimum(col.astype(np.intp), grid.cols - 2)
    r0 = np.minimum(row.astype(np.intp), grid.rows - 2)
    fc, fr = col - c0, row - r0
    top = raster[r0, c0] * (1 - fc) + raster[r0, c0 + 1] * fc
    bottom = raster[r0 + 1, c0] * (1 - fc) + raster[r0 + 1, c0 + 1] * fc
    return top * (1 - fr) + bottom * fr


def smooth_profile(graph: RoadGraph, start: np.ndarray) -> np.ndarray:
    """Smooth vertex heights along the network; junctions stay consistent by construction.

    Each pass moves a vertex halfway to the inverse-length weighted mean of its neighbours. A
    vertex takes part for as many passes as its smoothing length asks for, and on top of that
    while one of its edges is steeper than its class allows.
    """
    count = len(graph.x)
    height = start.astype(np.float64).copy()
    if count == 0 or len(graph.edge_a) == 0:
        return height
    a, b = graph.edge_a, graph.edge_b
    length = np.maximum(np.hypot(graph.x[a] - graph.x[b], graph.z[a] - graph.z[b]), 0.05)
    inverse = 1.0 / length
    weight = np.bincount(a, inverse, count) + np.bincount(b, inverse, count)
    linked = weight > 0.0
    mean_len = float(length.mean())
    passes = np.ceil(2.0 * (graph.smooth_m / mean_len) ** 2).astype(np.int64)
    edge_limit = np.minimum(graph.max_grade[a], graph.max_grade[b])
    relief_passes = int(passes.max()) * 3
    for index in range(int(passes.max()) + relief_passes):
        total = np.bincount(a, height[b] * inverse, count) + np.bincount(
            b, height[a] * inverse, count
        )
        active = linked & (passes > index)
        if index >= int(passes.min()):
            steep = np.abs(height[a] - height[b]) / length > edge_limit
            if index >= int(passes.max()) and not steep.any():
                break
            too_steep = np.zeros(count, dtype=bool)
            too_steep[a[steep]] = True
            too_steep[b[steep]] = True
            active |= linked & too_steep
        mean = np.divide(total, weight, out=height.copy(), where=linked)
        height = np.where(active, 0.5 * height + 0.5 * mean, height)
    pin, blend = junction_pins(graph)
    pinned = pin >= 0
    if pinned.any():
        height[pinned] = height[pin[pinned]]
        for _ in range(BLEND_PASSES):
            total = np.bincount(a, height[b] * inverse, count) + np.bincount(
                b, height[a] * inverse, count
            )
            mean = np.divide(total, weight, out=height.copy(), where=linked)
            height = np.where(blend & linked, 0.5 * height + 0.5 * mean, height)
    return height


def _smoothstep(t: np.ndarray) -> np.ndarray:
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def splat_roads(
    grid: Grid,
    height: np.ndarray,
    graph: RoadGraph,
    target: np.ndarray,
    select: np.ndarray,
    config: GradeConfig,
) -> tuple[np.ndarray, np.ndarray]:
    """Return (weight, target height) rasters for the selected vertices of the graph.

    Weight is 1 on the level strip and falls to 0 over the batter, whose width grows with the
    cut or fill at the node. The target height of a node is dominated by its nearest vertices.
    """
    shape = (grid.rows, grid.cols)
    weight = np.zeros(shape, dtype=np.float64)
    acc = np.zeros(grid.rows * grid.cols, dtype=np.float64)
    acc_weight = np.zeros(grid.rows * grid.cols, dtype=np.float64)
    picked = np.flatnonzero(select)
    if picked.size == 0:
        return weight, height.astype(np.float64)
    cell = max(grid.cell_x, grid.cell_z)
    batter_min = config.batter_min_cells * cell
    batter_max = max(config.batter_max_m, batter_min)
    core_all = graph.half_m + config.core_cells * cell
    reach = float(core_all[picked].max()) + batter_max
    span_c = math.ceil(reach / grid.cell_x)
    span_r = math.ceil(reach / grid.cell_z)
    flat_height = height.reshape(-1)
    flat_weight = weight.reshape(-1)
    for begin in range(0, picked.size, SPLAT_CHUNK):
        part = picked[begin : begin + SPLAT_CHUNK]
        px, pz, pt = graph.x[part], graph.z[part], target[part]
        core, strength = core_all[part], graph.strength[part]
        col0 = np.round((px + grid.size_x / 2.0) / grid.cell_x).astype(np.intp)
        row0 = np.round((pz + grid.size_z / 2.0) / grid.cell_z).astype(np.intp)
        for dr in range(-span_r, span_r + 1):
            row = row0 + dr
            for dc in range(-span_c, span_c + 1):
                col = col0 + dc
                ok = (row >= 0) & (row < grid.rows) & (col >= 0) & (col < grid.cols)
                node_x = -grid.size_x / 2.0 + col * grid.cell_x
                node_z = -grid.size_z / 2.0 + row * grid.cell_z
                dist = np.hypot(node_x - px, node_z - pz)
                ok &= dist < core + batter_max
                if not ok.any():
                    continue
                node = row[ok] * grid.cols + col[ok]
                d = dist[ok]
                delta = np.abs(pt[ok] - flat_height[node])
                batter = np.clip(config.batter_ratio * delta, batter_min, batter_max)
                w = 1.0 - _smoothstep((d - core[ok]) / batter)
                w *= strength[ok] * (delta <= config.max_change_m)
                near = w / (1.0 + (d / 2.0) ** 2) ** 2
                np.maximum.at(flat_weight, node, w)
                acc += np.bincount(node, near * pt[ok], acc.size)
                acc_weight += np.bincount(node, near, acc.size)
    level = np.divide(acc, acc_weight, out=flat_height.astype(np.float64), where=acc_weight > 0)
    return weight, level.reshape(shape)


def grade_roads(
    grid: Grid,
    height: np.ndarray,
    land: np.ndarray,
    roads: Sequence[Mapping[str, Any]],
    config: GradeConfig,
) -> tuple[np.ndarray, np.ndarray, dict[str, Any]]:
    """Level the ground along all graded roads. Returns (height, road weight, statistics)."""
    graph = build_graph(roads)
    out = height.astype(np.float64).copy()
    road_weight = np.zeros(out.shape, dtype=np.float64)
    stats: dict[str, Any] = {"vertices": len(graph.x), "edges": len(graph.edge_a)}
    if len(graph.x) == 0:
        return out.astype(np.float32), road_weight.astype(np.float32), stats
    natural = sample_grid(grid, out, graph.x, graph.z)
    target = np.maximum(smooth_profile(graph, natural), LAND_MIN_HEIGHT_M)
    stats["profile_change_max_m"] = round(float(np.abs(target - natural).max()), 2)
    for rank in sorted(set(graph.rank.tolist())):
        weight, level = splat_roads(grid, out, graph, target, graph.rank == rank, config)
        weight = np.where(land, weight, 0.0)
        out += weight * (level - out)
        road_weight = np.maximum(road_weight * (1.0 - weight), weight)
        log.info("graded rank %d: %d nodes touched", rank, int((weight > 0).sum()))
    out = np.where(land, np.maximum(out, LAND_MIN_HEIGHT_M), height)
    change = np.abs(out - height)
    stats["nodes_changed"] = int((change > 0.05).sum())
    stats["change_max_m"] = round(float(change.max()), 2)
    changed = change[change > 0.05]
    stats["change_mean_m"] = round(float(changed.mean()), 3) if changed.size else 0.0
    return out.astype(np.float32), road_weight.astype(np.float32), stats


def rasterize_labels(grid: Grid, rings: Sequence[Sequence[Sequence[float]]]) -> np.ndarray:
    """Return an int32 raster with index + 1 of the ring covering each node, 0 for none."""
    image = Image.new("I", (grid.cols, grid.rows), 0)
    draw = ImageDraw.Draw(image)
    for index, ring in enumerate(rings):
        draw.polygon([grid.to_pixel(x, z) for x, z in ring], fill=index + 1)
    return np.asarray(image, dtype=np.int32)


def _dilate_labels(labels: np.ndarray) -> np.ndarray:
    """Grow every label by one node into unlabelled neighbours (8-neighbourhood)."""
    out = labels.copy()
    padded = np.pad(labels, 1)
    rows, cols = labels.shape
    for dr in (0, 1, 2):
        for dc in (0, 1, 2):
            shifted = padded[dr : dr + rows, dc : dc + cols]
            out = np.where(out == 0, shifted, out)
    return out


def _blur3(a: np.ndarray) -> np.ndarray:
    """Blur with the 3 x 3 binomial kernel, edges replicated; softens the pad edges."""
    padded = np.pad(a, 1, mode="edge")
    rows = padded[:-2] + 2.0 * padded[1:-1] + padded[2:]
    return (rows[:, :-2] + 2.0 * rows[:, 1:-1] + rows[:, 2:]) / 16.0


def grade_pads(
    grid: Grid,
    height: np.ndarray,
    land: np.ndarray,
    road_weight: np.ndarray,
    buildings: Sequence[Mapping[str, Any]],
    config: GradeConfig,
) -> tuple[np.ndarray, dict[str, Any]]:
    """Level the ground under every building moderately. Returns (height, statistics)."""
    count = len(buildings)
    if count == 0:
        return height, {"buildings": 0}
    inner = rasterize_labels(grid, [b["ring"] for b in buildings])
    outer = _dilate_labels(inner)
    flat = height.astype(np.float64).reshape(-1)
    inside = inner.reshape(-1)
    hit = inside > 0
    total = np.bincount(inside[hit], flat[hit], count + 1)
    nodes = np.bincount(inside[hit], minlength=count + 1)
    centre_x = np.array([np.mean([p[0] for p in b["ring"]]) for b in buildings])
    centre_z = np.array([np.mean([p[1] for p in b["ring"]]) for b in buildings])
    level = sample_grid(grid, height.astype(np.float64), centre_x, centre_z)
    level = np.concatenate([[0.0], level])
    level = np.where(nodes > 0, total / np.maximum(nodes, 1), level)
    strength = np.where(inner > 0, 1.0, config.pad_ring_strength) * (outer > 0)
    strength = strength * (1.0 - road_weight) * land
    delta = np.clip(level[outer] - height, -config.pad_max_change_m, config.pad_max_change_m)
    change = _blur3(strength * delta) * (1.0 - road_weight) * land
    out = height + change
    out = np.where(land, np.maximum(out, LAND_MIN_HEIGHT_M), height)
    change = np.abs(out - height)
    stats = {
        "buildings": count,
        "buildings_without_node": int((nodes[1:] == 0).sum()),
        "nodes_changed": int((change > 0.05).sum()),
        "change_max_m": round(float(change.max()), 2),
    }
    return out.astype(np.float32), stats


def grade_terrain(
    grid: Grid,
    height: np.ndarray,
    land: np.ndarray,
    roads: Sequence[Mapping[str, Any]],
    buildings: Sequence[Mapping[str, Any]],
    config: GradeConfig | None = None,
) -> tuple[np.ndarray, np.ndarray, dict[str, Any]]:
    """Grade roads, then building pads. Returns (height, road weight 0..1, statistics)."""
    config = config or GradeConfig()
    graded, road_weight, road_stats = grade_roads(grid, height, land, roads, config)
    stats: dict[str, Any] = {"roads": road_stats}
    if config.pads:
        graded, stats["pads"] = grade_pads(grid, graded, land, road_weight, buildings, config)
    return graded, road_weight, stats


def height_on_triangles(grid: Grid, raster: np.ndarray, x: np.ndarray, z: np.ndarray) -> np.ndarray:
    """Sample the surface the client renders: linear on the two triangles of every cell."""
    col = np.clip((x + grid.size_x / 2.0) / grid.cell_x, 0.0, grid.cols - 1.0)
    row = np.clip((z + grid.size_z / 2.0) / grid.cell_z, 0.0, grid.rows - 1.0)
    c0 = np.minimum(col.astype(np.intp), grid.cols - 2)
    r0 = np.minimum(row.astype(np.intp), grid.rows - 2)
    fx, fz = col - c0, row - r0
    h00, h10 = raster[r0, c0], raster[r0, c0 + 1]
    h01, h11 = raster[r0 + 1, c0], raster[r0 + 1, c0 + 1]
    upper = h00 + (h10 - h00) * fx + (h01 - h00) * fz
    lower = h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz)
    return np.where(fx + fz <= 1.0, upper, lower)


def crossfall_samples(
    roads: Sequence[Mapping[str, Any]], count: int, seed: int = 7
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Pick random stations on graded vehicle roads. Returns (x, z, normal x, normal z) * half."""
    usable = [
        road for road in roads if is_graded(road) and grade_class(road["kind"]).rank >= LOCAL.rank
    ]
    rng = np.random.default_rng(seed)
    out: list[tuple[float, float, float, float]] = []
    if not usable:
        empty = np.zeros(0)
        return empty, empty, empty, empty
    while len(out) < count:
        road = usable[int(rng.integers(len(usable)))]
        points = road["points"]
        i = int(rng.integers(len(points) - 1))
        (x0, z0), (x1, z1) = points[i], points[i + 1]
        length = math.hypot(x1 - x0, z1 - z0)
        if length < 1.0:
            continue
        t = float(rng.random())
        half = road["width_m"] / 2.0
        nx, nz = -(z1 - z0) / length * half, (x1 - x0) / length * half
        out.append((x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, nx, nz))
    table = np.array(out)
    return table[:, 0], table[:, 1], table[:, 2], table[:, 3]


def crossfall(
    grid: Grid, raster: np.ndarray, roads: Sequence[Mapping[str, Any]], count: int = 200
) -> dict[str, float]:
    """Measure the cross slope of the carriageway at random stations, as ratios."""
    x, z, nx, nz = crossfall_samples(roads, count)
    if x.size == 0:
        return {"samples": 0}
    left = height_on_triangles(grid, raster, x + nx, z + nz)
    right = height_on_triangles(grid, raster, x - nx, z - nz)
    slope = np.abs(left - right) / (2.0 * np.hypot(nx, nz))
    return {
        "samples": int(x.size),
        "mean": round(float(slope.mean()), 4),
        "median": round(float(np.median(slope)), 4),
        "p90": round(float(np.percentile(slope, 90)), 4),
        "max": round(float(slope.max()), 4),
    }
