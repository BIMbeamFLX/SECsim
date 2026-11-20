"""Landcover raster: polygon rasterisation and the fill rules for untagged land."""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable, Mapping

import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import Polygon

from .coast import distance_to_true
from .geo import Grid
from .rules import (
    LANDCOVER_DRAW_ORDER,
    LC_FOREST,
    LC_ROCK,
    LC_SCRUB,
    LC_SEA,
    LC_UNKNOWN,
    LC_URBAN,
)

ROCK_SLOPE_DEG = 40.0
FOREST_ABOVE_M = 300.0
URBAN_NEAR_BUILDING_M = 20.0


def rasterize_polygons(polygons: Iterable[Polygon], grid: Grid) -> np.ndarray:
    """Return a (rows, cols) bool mask of the nodes covered by local (x, z) polygons."""
    size = (grid.cols, grid.rows)
    image = Image.new("1", size, 0)
    draw = ImageDraw.Draw(image)
    result = np.zeros((grid.rows, grid.cols), dtype=bool)
    for polygon in polygons:
        outer = [grid.to_pixel(x, z) for x, z in polygon.exterior.coords]
        if not polygon.interiors:
            draw.polygon(outer, fill=1)
            continue
        single = Image.new("1", size, 0)
        single_draw = ImageDraw.Draw(single)
        single_draw.polygon(outer, fill=1)
        for interior in polygon.interiors:
            single_draw.polygon([grid.to_pixel(x, z) for x, z in interior.coords], fill=0)
        result |= np.asarray(single, dtype=bool)
    return result | np.asarray(image, dtype=bool)


def build_landcover(
    grid: Grid,
    polygons_by_class: Mapping[int, list[Polygon]],
    building_polygons: Iterable[Polygon],
    land: np.ndarray,
    height: np.ndarray,
    slope_deg: np.ndarray,
) -> tuple[np.ndarray, Counter[str]]:
    """Return the uint8 landcover raster and counts of nodes decided by each fill rule."""
    cover = np.full((grid.rows, grid.cols), LC_UNKNOWN, dtype=np.uint8)
    for class_id in LANDCOVER_DRAW_ORDER:
        cover[rasterize_polygons(polygons_by_class.get(class_id, []), grid)] = class_id
    stats: Counter[str] = Counter()
    stats["nodes_from_osm_areas"] = int(((cover != LC_UNKNOWN) & land).sum())
    built = rasterize_polygons(building_polygons, grid)
    near = distance_to_true(built, grid.cell_x, grid.cell_z, 4 * URBAN_NEAR_BUILDING_M)
    open_land = (cover == LC_UNKNOWN) & land
    rules = (
        ("assumed_rock_steep", slope_deg > ROCK_SLOPE_DEG, LC_ROCK),
        ("assumed_urban_near_building", near <= URBAN_NEAR_BUILDING_M, LC_URBAN),
        ("assumed_scrub_low", height < FOREST_ABOVE_M, LC_SCRUB),
        ("assumed_forest_high", np.ones_like(land), LC_FOREST),
    )
    for name, condition, class_id in rules:
        selected = open_land & condition
        cover[selected] = class_id
        open_land &= ~selected
        stats[name] = int(selected.sum())
    cover[~land] = LC_SEA
    return cover, stats
