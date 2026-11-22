"""Coarse landcover and settlement density of the collage island.

Landcover: OSM landuse/natural areas of each patch (moved with the patch) inside the cores and
their 300 m pad, rules everywhere else. The OSM cover hands over to the rules in a band 300 to
800 m wide (noise) where the rule suitability of the OSM class decides, so no core rectangle shows.
The rules are a mosaic: laurel forest (Laurisilva) between about 600 and 1400 m, lower and denser
on north-facing slopes, exotic forest from 200 to 300 m with clearings, terraces with tree patches
below. Settlement, buildings per 32 m cell (as backdrop-town.u8): OSM building centroids of each
core moved into the game frame, the real buildings up to 300 m outside a core with a ragged fade,
and scattered villages in the filler along the roads and on the terrace belt below about 700 m,
mostly on the south side, like the scattered settlement of Madeira.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

import numpy as np
from PIL import Image, ImageDraw

from .. import osm
from ..geo import Projection
from ..terrain import gaussian_smooth
from .fields import chamfer, noise, rect_dist, resample, slope_deg, smoothstep
from .layout import CELL_M
from .real import Patch
from .sources import COVER_PAD_M

SEA, URBAN, FOREST, GRASS, SAND, ROCK, LAUREL = 1, 2, 3, 5, 6, 7, 9
CLASSES = {
    "0": "unknown", "1": "sea", "2": "urban", "3": "forest", "5": "grass", "6": "sand",
    "7": "rock", "9": "laurel",
}  # fmt: skip
URBAN_TAGS = {
    "residential", "commercial", "industrial", "retail", "construction", "garages", "railway",
    "brownfield", "education", "institutional", "religious", "military", "port",
}  # fmt: skip
GRASS_TAGS = {
    "farmland", "farmyard", "orchard", "vineyard", "meadow", "grass", "allotments",
    "greenhouse_horticulture", "plant_nursery", "village_green", "recreation_ground",
    "grassland", "heath", "scrub", "fell",
}  # fmt: skip
FOREST_TAGS = {"forest", "wood"}
SAND_TAGS = {"beach", "sand", "shingle"}
ROCK_TAGS = {"bare_rock", "scree", "rock", "stone", "cliff"}
PRIORITY = (GRASS, FOREST, SAND, ROCK, URBAN)  # later classes overwrite earlier ones
LAUREL_BAND_M = (600.0, 1400.0)
LAUREL_NORTH_DROP_M = 200.0  # on north-facing slopes the band starts this much lower
LAUREL_FADE_M = 150.0
LAUREL_THRESHOLD = 0.5
ASPECT_SIGMA_M = 1200.0  # aspect of the large-scale terrain (north side of the island)
ROCK_SLOPE_DEG = 52.0  # vegetation clings to most of the steep slopes; bare above this
ROCK_ABOVE_M = 1650.0
PLATEAU_ABOVE_M = 1300.0
PLATEAU_SLOPE_DEG = 20.0
HEATH_ABOVE_M = 1400.0
SCREE_FROM_M = 1350.0  # rock patches in the heath from here, all rock above ROCK_ABOVE_M
GENTLE_ROCK_DEG = 28.0  # OSM rock below this slope turns partly into heath
FOREST_FROM_M = 200.0
SAND_BELOW_M, SAND_SHORE_M, SAND_SLOPE_DEG = 3.0, 50.0, 10.0
URBAN_MIN_BUILDINGS = 2  # buildings per 32 m town cell that make the node urban
TOWN_CELL_M = 32.0
TOWN_MARGIN_M = 500.0
OSM_FADE_IN_M = 150.0  # the OSM cover hands over from this far inside the core ...
OSM_REACH_M = 800.0  # ... over a noisy band of 300 to this many metres (classes grown outward)
OSM_BAND_M = (300.0, 800.0)
SPILL_M = 300.0  # real buildings this far outside a core continue the town, ragged fade
VILLAGE_TOP_M = (500.0, 760.0)  # villages thin out between these heights
VILLAGE_SLOPE_DEG = (22.0, 34.0)  # and between these slopes
VILLAGE_ROAD_M = (120.0, 520.0)  # full density near a road, none beyond the second value
VILLAGE_PEAK = 9.0  # buildings per 32 m cell in the middle of a village


def osm_class(tags: dict[str, str]) -> int | None:
    """Collage landcover class of an OSM area, None when it does not decide the cover."""
    lu, nat = tags.get("landuse", ""), tags.get("natural", "")
    if lu in URBAN_TAGS:
        return URBAN
    if lu in FOREST_TAGS or nat in FOREST_TAGS:
        return FOREST
    if nat in SAND_TAGS:
        return SAND
    if nat in ROCK_TAGS:
        return ROCK
    if lu in GRASS_TAGS or nat in GRASS_TAGS:
        return GRASS
    return None


def class_polygons(elements: list[dict[str, Any]], proj: Projection) -> dict[int, list[Any]]:
    """Real local polygons of the OSM areas, grouped by collage class (each element once)."""
    polys: dict[int, list[Any]] = {k: [] for k in PRIORITY}
    seen: set[str] = set()
    for e in elements:
        key = osm.element_id(e)
        cls = osm_class(e.get("tags", {}))
        if cls is None or key in seen:
            continue
        seen.add(key)
        polys[cls].extend(osm.element_polygons(e, proj))
    return polys


def rasterize_osm(
    polys: dict[int, list[Any]],
    patch: Patch,
    xs: np.ndarray,
    zs: np.ndarray,
    window: tuple[int, int, int, int],
) -> np.ndarray:
    """OSM classes on the nodes of a window (r0, r1, c0, c1) of the game grid, 0 = none."""
    r0, r1, c0, c1 = window
    w, h = c1 - c0, r1 - r0
    gx0, gz0 = float(xs[c0]), float(zs[r0])
    out = np.zeros((h, w), np.uint8)

    def px(coords: Any) -> list[tuple[float, float]]:
        return [
            ((x + patch.dx - gx0) / CELL_M + 0.5, (z + patch.dz - gz0) / CELL_M + 0.5)
            for x, z in coords
        ]

    for cls in PRIORITY:
        for poly in polys[cls]:
            bx0, bz0, bx1, bz1 = poly.bounds
            if bx1 + patch.dx < gx0 or bx0 + patch.dx > gx0 + w * CELL_M:
                continue
            if bz1 + patch.dz < gz0 or bz0 + patch.dz > gz0 + h * CELL_M:
                continue
            img = Image.new("L", (w, h), 0)
            dr = ImageDraw.Draw(img)
            dr.polygon(px(poly.exterior.coords), fill=1)
            for ring in poly.interiors:
                dr.polygon(px(ring.coords), fill=0)
            out[np.asarray(img, bool)] = cls
    return out


def northness(h: np.ndarray) -> np.ndarray:
    """0..1: how much the large-scale terrain faces north (ground rising toward the south)."""
    k = 4
    hs = gaussian_smooth(np.maximum(h[::k, ::k], 0.0), ASPECT_SIGMA_M / (CELL_M * k))
    dz = np.gradient(hs.astype(np.float64), CELL_M * k, axis=0)
    xs = np.arange(hs.shape[1]) * k
    zs = np.arange(hs.shape[0]) * k
    full = resample(
        dz.astype(np.float32),
        xs.astype(float),
        zs.astype(float),
        np.arange(h.shape[1], dtype=float),
        np.arange(h.shape[0], dtype=float),
    )
    return smoothstep((full + 0.02) / 0.12)


def laurel_score(h: np.ndarray, north: np.ndarray, xx: np.ndarray, zz: np.ndarray) -> np.ndarray:
    """Laurel likelihood: height band (lower on north slopes) times aspect, plus patch noise."""
    lo = LAUREL_BAND_M[0] - LAUREL_NORTH_DROP_M * north
    band = smoothstep((h - lo) / LAUREL_FADE_M) * smoothstep((LAUREL_BAND_M[1] - h) / LAUREL_FADE_M)
    return band * (0.6 + 0.4 * north) + 0.2 * noise(xx, zz, 400.0, 1300)


def rule_cover(h: np.ndarray, land: np.ndarray, xs: np.ndarray, zs: np.ndarray) -> np.ndarray:
    """Landcover by rules alone, as a mosaic: sea, sand, rock, heath, laurel, forest, terraces."""
    xx, zz = np.meshgrid(xs, zs)
    slope = slope_deg(h, CELL_M)
    north = northness(h)
    out = np.full(h.shape, GRASS, np.uint8)
    edge = FOREST_FROM_M + 100.0 * north + 140.0 * noise(xx, zz, 600.0, 1320)
    out[h >= edge] = FOREST
    out[laurel_score(h, north, xx, zz) > LAUREL_THRESHOLD] = LAUREL
    # clearings and pastures in the forest belt, tree patches among the terraces
    clear = noise(xx, zz, 260.0, 1330) + 0.5 * noise(xx, zz, 90.0, 1331)
    out[(out == FOREST) & (h < 1100.0) & (clear > 0.75)] = GRASS
    grove = noise(xx, zz, 300.0, 1332) + 0.5 * noise(xx, zz, 110.0, 1333)
    out[(out == GRASS) & (h > 60.0) & (h < 900.0) & (grove > 0.7)] = FOREST
    out[(h >= PLATEAU_ABOVE_M) & (slope < PLATEAU_SLOPE_DEG)] = GRASS
    out[h >= HEATH_ABOVE_M + 80.0 * noise(xx, zz, 400.0, 1334)] = GRASS
    # the summit belt is a mosaic of heath and bare rock, rock taking over with height
    scree = noise(xx, zz, 220.0, 1335) + 0.5 * noise(xx, zz, 80.0, 1336)
    out[(h > SCREE_FROM_M) & (scree > 0.9 - (h - SCREE_FROM_M) / 400.0)] = ROCK
    out[(slope > ROCK_SLOPE_DEG) | (h > ROCK_ABOVE_M + 60.0 * noise(xx, zz, 300.0, 1310))] = ROCK
    shore = chamfer(~land, int(SAND_SHORE_M / CELL_M) + 1, CELL_M) <= SAND_SHORE_M
    out[shore & (h < SAND_BELOW_M) & (slope < SAND_SLOPE_DEG)] = SAND
    out[~land] = SEA
    return out


@dataclass(frozen=True)
class TownGrid:
    """Cell-registered settlement raster: cell (row, col) starts at (x0 + col, z0 + row) x cell."""

    cols: int
    rows: int
    cell_m: float
    x0_m: float
    z0_m: float

    def as_dict(self) -> dict[str, float | int]:
        """Return the raster layout for meta.json."""
        return {
            "cols": self.cols,
            "rows": self.rows,
            "cell_m": self.cell_m,
            "x0_m": self.x0_m,
            "z0_m": self.z0_m,
        }


def town_grid(land_x: tuple[float, float], land_z: tuple[float, float]) -> TownGrid:
    """Settlement raster over the land extent plus TOWN_MARGIN_M, on multiples of 32 m."""
    c0 = math.floor((land_x[0] - TOWN_MARGIN_M) / TOWN_CELL_M)
    c1 = math.ceil((land_x[1] + TOWN_MARGIN_M) / TOWN_CELL_M)
    r0 = math.floor((land_z[0] - TOWN_MARGIN_M) / TOWN_CELL_M)
    r1 = math.ceil((land_z[1] + TOWN_MARGIN_M) / TOWN_CELL_M)
    return TownGrid(c1 - c0, r1 - r0, TOWN_CELL_M, c0 * TOWN_CELL_M, r0 * TOWN_CELL_M)


def town_counts(centroids: np.ndarray, patches: list[Patch], grid: TownGrid) -> np.ndarray:
    """Buildings per cell, moved with the patch; uint8, capped at 255.

    Every centroid inside a core counts. Centroids up to SPILL_M outside a core continue the
    town with a ragged fade (noise at 150 m and 60 m), so no settlement ends at a core edge.
    """
    counts = np.zeros((grid.rows, grid.cols), np.int32)
    for p in patches:
        if len(centroids) == 0:
            break
        x0, z0, x1, z1 = p.real
        out_x = np.maximum(np.maximum(x0 - centroids[:, 0], 0), centroids[:, 0] - x1)
        out_z = np.maximum(np.maximum(z0 - centroids[:, 1], 0), centroids[:, 1] - z1)
        d = np.hypot(out_x, out_z)
        near = d < SPILL_M
        gx = centroids[near, 0] + p.dx
        gz = centroids[near, 1] + p.dz
        dn = d[near]
        n = 0.3 * noise(gx, gz, 150.0, 1500) + 0.15 * noise(gx, gz, 60.0, 1501)
        keep = (dn == 0) | (smoothstep(1.0 - dn / SPILL_M) > 0.5 + n)
        col = np.floor((gx[keep] - grid.x0_m) / grid.cell_m).astype(np.int64)
        row = np.floor((gz[keep] - grid.z0_m) / grid.cell_m).astype(np.int64)
        ok = (col >= 0) & (col < grid.cols) & (row >= 0) & (row < grid.rows)
        np.add.at(counts, (row[ok], col[ok]), 1)
    return np.minimum(counts, 255).astype(np.uint8)


def road_distance(roads: list[np.ndarray], grid: TownGrid, reach_m: float) -> np.ndarray:
    """Distance in m from every town cell to the nearest road vertex (chamfer, capped)."""
    hit = np.zeros((grid.rows, grid.cols), bool)
    for pts in roads:
        if len(pts) == 0:
            continue
        col = np.floor((pts[:, 0] - grid.x0_m) / grid.cell_m).astype(np.int64)
        row = np.floor((pts[:, 1] - grid.z0_m) / grid.cell_m).astype(np.int64)
        ok = (col >= 0) & (col < grid.cols) & (row >= 0) & (row < grid.rows)
        hit[row[ok], col[ok]] = True
    return chamfer(hit, int(reach_m / grid.cell_m) + 2, grid.cell_m)


def village_counts(
    h: np.ndarray,
    land: np.ndarray,
    xs: np.ndarray,
    zs: np.ndarray,
    patches: list[Patch],
    roads: list[np.ndarray],
    grid: TownGrid,
) -> np.ndarray:
    """Scattered villages in the filler, buildings per town cell (uint8).

    Clusters of noise (700 m and 220 m) on the terrace belt: below about 700 m, slopes under
    about 30 deg, denser near a road (open sections and local roads), mostly on the south side;
    none inside a core, at the shore or on the 300 m spill band of the real towns.
    """
    cx = grid.x0_m + (np.arange(grid.cols) + 0.5) * grid.cell_m
    cz = grid.z0_m + (np.arange(grid.rows) + 0.5) * grid.cell_m
    xx, zz = np.meshgrid(cx, cz)
    hh = resample(h, xs, zs, cx, cz)
    ll = resample(land.astype(np.float32), xs, zs, cx, cz) > 0.99
    sl = resample(slope_deg(h, CELL_M).astype(np.float32), xs, zs, cx, cz)
    nn = resample(northness(h).astype(np.float32), xs, zs, cx, cz)
    dcore = np.min(np.stack([rect_dist(xx, zz, p.game) for p in patches]), 0)
    droad = road_distance(roads, grid, VILLAGE_ROAD_M[1])
    shore = chamfer(~ll, 4, grid.cell_m)
    c = 0.6 * noise(xx, zz, 700.0, 1520) + 0.4 * noise(xx, zz, 220.0, 1521)
    road = 0.35 + 0.65 * smoothstep(
        (VILLAGE_ROAD_M[1] - droad) / (VILLAGE_ROAD_M[1] - VILLAGE_ROAD_M[0])
    )
    v = (
        smoothstep((c - 0.05) / 0.3)
        * smoothstep((VILLAGE_TOP_M[1] - hh) / (VILLAGE_TOP_M[1] - VILLAGE_TOP_M[0]))
        * smoothstep((VILLAGE_SLOPE_DEG[1] - sl) / (VILLAGE_SLOPE_DEG[1] - VILLAGE_SLOPE_DEG[0]))
        * road
        * (1.0 - 0.6 * nn)
        * smoothstep((dcore - SPILL_M) / 200.0)
        * smoothstep((shore - 40.0) / 60.0)
        * ll
    )
    # scattered, not filled: houses and hamlets on a fine noise, a few empty cells everywhere
    scatter = smoothstep((noise(xx, zz, 70.0, 1523) + 0.6 * noise(xx, zz, 35.0, 1524) + 0.45) / 0.9)
    jitter = 0.5 * (1.0 + noise(xx, zz, 32.0, 1522))
    return np.clip(np.floor(VILLAGE_PEAK * v * scatter + jitter - 0.25), 0, 255).astype(np.uint8)


def spread_classes(cls: np.ndarray, steps: int) -> np.ndarray:
    """Grow non-zero classes into zero cells, one 4-neighbour ring per step (W, E, N, S order)."""
    out = cls.copy()
    for _ in range(steps):
        empty = out == 0
        if not empty.any():
            break
        grown = out.copy()
        for src, dst in (
            ((slice(None), slice(None, -1)), (slice(None), slice(1, None))),
            ((slice(None), slice(1, None)), (slice(None), slice(None, -1))),
            ((slice(None, -1), slice(None)), (slice(1, None), slice(None))),
            ((slice(1, None), slice(None)), (slice(None, -1), slice(None))),
        ):
            take = empty[dst] & (grown[dst] == 0) & (out[src] > 0)
            grown[dst][take] = out[src][take]
        out = grown
    return out


def signed_core_dist(xx: np.ndarray, zz: np.ndarray, p: Patch) -> np.ndarray:
    """Distance to the core edge in m: negative inside the core, positive outside."""
    g = p.game
    inside = np.minimum.reduce([xx - g[0], g[2] - xx, zz - g[1], g[3] - zz])
    return np.where(inside >= 0, -inside, rect_dist(xx, zz, g))


def osm_wins(
    xx: np.ndarray, zz: np.ndarray, p: Patch, seed: int, suit: np.ndarray | None = None
) -> np.ndarray:
    """Where OSM decides the cover: deep in the core always, a ragged hand-over band around.

    The band is 300 to 800 m wide (noise at 1.5 km) and reaches half its width into the core.
    Across it the OSM share falls from 1 to 0; where the OSM class also suits the rules there
    (suit, 0..1) it holds farther, where it does not the rules win earlier. Noise at 90 m and
    300 m picks the winner, so no cover ends in a straight line at the core edge. Deeper than
    the band plus OSM_FADE_IN_M inside, OSM always wins.
    """
    lo, hi = OSM_BAND_M
    width = lo + (hi - lo) * (0.5 + 0.5 * noise(xx, zz, 1500.0, 1480 + seed))
    signed = signed_core_dist(xx, zz, p)
    inner = 0.5 * width
    share = smoothstep((width - signed) / (width + inner))
    s = np.full(xx.shape, 0.5) if suit is None else suit
    score = share * (0.35 + 0.65 * s) + 0.25 * share * share
    n = 0.2 * noise(xx, zz, 90.0, 1400 + seed) + 0.15 * noise(xx, zz, 300.0, 1450 + seed)
    return (score > 0.5 + n) | (signed <= -(inner + OSM_FADE_IN_M))


def suitability(cls: np.ndarray, h: np.ndarray, slope: np.ndarray, lau: np.ndarray) -> np.ndarray:
    """How well a cover class fits the height and slope rules at each node, 0..1."""
    out = np.full(h.shape, 0.5, np.float32)
    rock = np.maximum(smoothstep((slope - 38.0) / 16.0), smoothstep((h - 1450.0) / 250.0))
    forest = smoothstep((h - 150.0) / 200.0) * smoothstep((1500.0 - h) / 200.0)
    grass = np.maximum(smoothstep((450.0 - h) / 300.0), smoothstep((h - 1250.0) / 200.0))
    urban = smoothstep((700.0 - h) / 250.0) * smoothstep((35.0 - slope) / 12.0)
    sand = smoothstep((15.0 - h) / 15.0)
    for k, v in ((ROCK, rock), (FOREST, np.maximum(forest, lau)), (GRASS, grass),
                 (URBAN, urban), (SAND, sand)):  # fmt: skip
        out = np.where(cls == k, v, out)
    return out


def landcover(
    h: np.ndarray,
    land: np.ndarray,
    xs: np.ndarray,
    zs: np.ndarray,
    patches: list[Patch],
    elements: list[dict[str, Any]],
    proj: Projection,
    town: np.ndarray,
    tgrid: TownGrid,
) -> tuple[np.ndarray, dict[str, Any]]:
    """Landcover per node: rules, OSM areas of the cores and pads (grown out, ragged hand-over),
    then urban under every town cell with enough buildings."""
    out = rule_cover(h, land, xs, zs)
    xx, zz = np.meshgrid(xs, zs)
    north = northness(h)
    slope = slope_deg(h, CELL_M)
    osm_nodes = 0
    polys = class_polygons(elements, proj)
    reach = OSM_REACH_M
    for i, p in enumerate(patches):
        g = p.game
        c0 = int(np.searchsorted(xs, g[0] - reach))
        c1 = int(np.searchsorted(xs, g[2] + reach, side="right"))
        r0 = int(np.searchsorted(zs, g[1] - reach))
        r1 = int(np.searchsorted(zs, g[3] + reach, side="right"))
        win = (slice(r0, r1), slice(c0, c1))
        known = signed_core_dist(xx[win], zz[win], p) <= COVER_PAD_M
        sub = np.where(known, rasterize_osm(polys, p, xs, zs, (r0, r1, c0, c1)), 0)
        nat = np.where(sub == URBAN, 0, sub).astype(np.uint8)
        sub = np.where(known, sub, spread_classes(nat, int(reach / CELL_M)))
        lau = laurel_score(h[win], north[win], xx[win], zz[win]) > LAUREL_THRESHOLD
        suit = suitability(sub, h[win], slope[win], lau)
        hit = (sub > 0) & land[win] & osm_wins(xx[win], zz[win], p, i, suit)
        cls = sub.copy()
        cls[(cls == FOREST) & lau] = LAUREL
        # OSM bare rock on gentle ground is heath with rock outcrops, as in the rule belt
        scree = noise(xx[win], zz[win], 220.0, 1335) + 0.5 * noise(xx[win], zz[win], 80.0, 1336)
        cls[(cls == ROCK) & (slope[win] < GENTLE_ROCK_DEG) & (scree < 0.2)] = GRASS
        region = out[win]
        region[hit] = cls[hit]
        osm_nodes += int(hit.sum())
    # nodes under a town cell with enough buildings are urban
    col = np.floor((xx - tgrid.x0_m) / tgrid.cell_m).astype(np.int64)
    row = np.floor((zz - tgrid.z0_m) / tgrid.cell_m).astype(np.int64)
    ok = (col >= 0) & (col < tgrid.cols) & (row >= 0) & (row < tgrid.rows)
    dense = np.zeros(h.shape, bool)
    dense[ok] = town[row[ok], col[ok]] >= URBAN_MIN_BUILDINGS
    urban_from_town = int((dense & land & (out != URBAN)).sum())
    out[dense & land] = URBAN
    out[~land] = SEA
    land_n = max(int(land.sum()), 1)
    share = {
        CLASSES[str(k)]: round(float((out[land] == k).sum()) / land_n, 4)
        for k in (URBAN, FOREST, LAUREL, GRASS, SAND, ROCK)
    }
    laurel_h = h[land & (out == LAUREL)]
    rep = {
        "land_share": share,
        "nodes_from_osm_areas": osm_nodes,
        "nodes_urban_from_town": urban_from_town,
        "laurel_height_p10_p50_p90_m": [
            round(float(np.percentile(laurel_h, q))) for q in (10, 50, 90)
        ]
        if laurel_h.size
        else [],
    }
    return out, rep
