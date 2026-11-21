"""Coarse landcover and settlement density of the collage island.

Landcover: OSM landuse/natural areas of each patch (moved with the patch) inside the cores,
rules everywhere else. Laurel forest (Laurisilva) grows between about 600 and 1400 m, lower and
denser on north-facing slopes. Settlement: OSM building centroids of each core counted per
32 m cell, as backdrop-town.u8, moved into the game frame.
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
FOREST_FROM_M = 200.0
SAND_BELOW_M, SAND_SHORE_M, SAND_SLOPE_DEG = 3.0, 50.0, 10.0
URBAN_MIN_BUILDINGS = 2  # buildings per 32 m town cell that make the node urban
TOWN_CELL_M = 32.0
TOWN_MARGIN_M = 500.0
OSM_FADE_IN_M = 100.0  # OSM areas fade from this far inside the core ...
OSM_REACH_M = 400.0  # ... to this far outside it (natural classes grown outward)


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
    """Landcover by rules alone: sea, sand, rock, plateau grass, laurel, forest, low grass."""
    xx, zz = np.meshgrid(xs, zs)
    slope = slope_deg(h, CELL_M)
    north = northness(h)
    out = np.full(h.shape, GRASS, np.uint8)
    out[h >= FOREST_FROM_M + 100.0 * north] = FOREST
    out[laurel_score(h, north, xx, zz) > LAUREL_THRESHOLD] = LAUREL
    out[(h >= PLATEAU_ABOVE_M) & (slope < PLATEAU_SLOPE_DEG)] = GRASS
    out[h >= HEATH_ABOVE_M] = GRASS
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
    """Buildings per cell: centroids inside a core, moved with the patch; uint8, capped at 255."""
    counts = np.zeros((grid.rows, grid.cols), np.int32)
    for p in patches:
        x0, z0, x1, z1 = p.real
        if len(centroids) == 0:
            break
        ins = (
            (centroids[:, 0] >= x0) & (centroids[:, 0] <= x1)
            & (centroids[:, 1] >= z0) & (centroids[:, 1] <= z1)
        )  # fmt: skip
        gx = centroids[ins, 0] + p.dx
        gz = centroids[ins, 1] + p.dz
        col = np.floor((gx - grid.x0_m) / grid.cell_m).astype(np.int64)
        row = np.floor((gz - grid.z0_m) / grid.cell_m).astype(np.int64)
        ok = (col >= 0) & (col < grid.cols) & (row >= 0) & (row < grid.rows)
        np.add.at(counts, (row[ok], col[ok]), 1)
    return np.minimum(counts, 255).astype(np.uint8)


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


def osm_wins(xx: np.ndarray, zz: np.ndarray, p: Patch, seed: int) -> np.ndarray:
    """Where OSM decides the cover: deep in the core always, a ragged fade outside it.

    The OSM share falls from 1 at OSM_FADE_IN_M inside the core edge to 0 at OSM_REACH_M
    outside; noise at 90 m and 300 m picks the winner, so OSM areas (grown outward from the
    core) do not end in a straight line at the core edge.
    """
    g = p.game
    inside = np.minimum.reduce([xx - g[0], g[2] - xx, zz - g[1], g[3] - zz])
    signed = np.where(inside >= 0, -inside, rect_dist(xx, zz, g))
    share = smoothstep((OSM_REACH_M - signed) / (OSM_REACH_M + OSM_FADE_IN_M))
    n = 0.25 * noise(xx, zz, 90.0, 1400 + seed) + 0.2 * noise(xx, zz, 300.0, 1450 + seed)
    return share > 0.5 + n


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
    """Landcover per node: rules, OSM areas of the cores (grown out, ragged fade), towns."""
    out = rule_cover(h, land, xs, zs)
    xx, zz = np.meshgrid(xs, zs)
    north = northness(h)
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
        core = rect_dist(xx[win], zz[win], g) == 0
        sub = np.where(core, rasterize_osm(polys, p, xs, zs, (r0, r1, c0, c1)), 0)
        nat = np.where(sub == URBAN, 0, sub).astype(np.uint8)
        sub = np.where(core, sub, spread_classes(nat, int(reach / CELL_M)))
        hit = (sub > 0) & land[win] & osm_wins(xx[win], zz[win], p, i)
        cls = sub.copy()
        lau = laurel_score(h[win], north[win], xx[win], zz[win]) > LAUREL_THRESHOLD
        cls[(cls == FOREST) & lau] = LAUREL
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
