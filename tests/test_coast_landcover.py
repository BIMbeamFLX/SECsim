"""Tests for the land mask, the invented seabed and the landcover raster."""

import numpy as np
import pytest
from shapely.geometry import Polygon, box

from tools.bake import coast
from tools.bake.geo import Grid
from tools.bake.landcover import build_landcover, rasterize_polygons
from tools.bake.rules import LC_FOREST, LC_GRASS, LC_ROCK, LC_SCRUB, LC_SEA, LC_URBAN

BOUNDS = (-100.0, -100.0, 100.0, 100.0)


def test_land_is_left_of_eastbound_coastline():
    faces = coast.land_polygons([[(-150.0, 0.0), (0.0, 10.0), (150.0, 0.0)]], BOUNDS)
    assert faces is not None and len(faces) == 1
    assert faces[0].contains(box(-1, 50, 1, 51)) and not faces[0].contains(box(-1, -51, 1, -50))


def test_reversed_coastline_flips_land():
    faces = coast.land_polygons([[(150.0, 0.0), (-150.0, 0.0)]], BOUNDS)
    assert faces is not None and faces[0].contains(box(-1, -51, 1, -50))


def test_split_coastline_ways_and_island():
    ways = [[(-150.0, 0.0), (0.0, 0.0)], [(0.0, 0.0), (150.0, 0.0)]]
    island = [(-10.0, -60.0), (10.0, -60.0), (10.0, -40.0), (-10.0, -40.0), (-10.0, -60.0)]
    faces = coast.land_polygons([*ways, island], BOUNDS)
    assert faces is not None
    assert sum(f.area for f in faces) == pytest.approx(200 * 100 + 400)


def test_missing_coastline_returns_none():
    assert coast.land_polygons([], BOUNDS) is None
    assert coast.land_polygons([[(500.0, 0.0), (600.0, 0.0)]], BOUNDS) is None


def test_distance_to_true_is_euclidean_and_capped():
    mask = np.zeros((7, 7), dtype=bool)
    mask[3, 3] = True
    dist = coast.distance_to_true(mask, 2.0, 2.0, 7.0)
    assert dist[3, 3] == 0.0
    assert dist[3, 5] == pytest.approx(4.0)
    assert dist[1, 2] == pytest.approx(np.hypot(2.0, 4.0))
    assert dist[0, 0] == pytest.approx(7.0)
    assert np.all(coast.distance_to_true(np.zeros((3, 3), dtype=bool), 1.0, 1.0, 5.0) == 5.0)


def test_apply_sea_keeps_land_above_and_sea_below_zero():
    land = np.zeros((4, 200), dtype=bool)
    land[:, :3] = True
    height = np.full((4, 200), 0.1, dtype=np.float32)
    height[:, 0] = 30.0
    out = coast.apply_sea(height, land, 8.0, 8.0)
    assert out[0, 0] == 30.0 and out[0, 1] == coast.LAND_MIN_HEIGHT_M
    assert out[0, 3] == pytest.approx(-(0.5 + 0.1 * 8.0))
    assert np.all(np.diff(out[0, 3:]) <= 0.0)
    assert out.min() == pytest.approx(-coast.SEABED_MAX_DEPTH_M)


def test_rasterize_polygon_with_hole():
    grid = Grid(cols=21, rows=21, size_x=200.0, size_z=200.0)
    square = Polygon(
        [(-50, -50), (50, -50), (50, 50), (-50, 50)], [[(-20, -20), (20, -20), (20, 20), (-20, 20)]]
    )
    mask = rasterize_polygons([square, box(70, 70, 95, 95)], grid)
    assert mask[10 - 4, 10 - 4] and mask[18, 18]
    assert not mask[10, 10] and not mask[1, 1] and not mask[10, 17]
    # x maps to columns and z to rows: a wide, flat box covers more columns than rows.
    wide = rasterize_polygons([box(-80, -10, 80, 10)], grid)
    assert wide.any(axis=0).sum() > wide.any(axis=1).sum()


def test_build_landcover_rules():
    grid = Grid(cols=41, rows=11, size_x=400.0, size_z=100.0)
    shape = (grid.rows, grid.cols)
    land = np.ones(shape, dtype=bool)
    land[:, :5] = False
    height = np.full(shape, 100.0, dtype=np.float32)
    height[:, 30:] = 500.0
    slope = np.zeros(shape, dtype=np.float32)
    slope[0, 20] = 55.0
    park = box(-120, -50, -80, 50)
    house = box(-20, -5, -10, 5)
    cover, stats = build_landcover(grid, {LC_GRASS: [park]}, [house], land, height, slope)
    assert cover[5, 2] == LC_SEA
    assert cover[5, 10] == LC_GRASS
    assert cover[5, 18] == LC_URBAN
    assert cover[0, 20] == LC_ROCK
    assert cover[10, 25] == LC_SCRUB
    assert cover[5, 35] == LC_FOREST
    assert stats["assumed_rock_steep"] == 1 and stats["assumed_forest_high"] == 11 * 11
    assert not (cover == 0).any()
