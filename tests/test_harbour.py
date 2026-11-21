"""Tests for the harbour grading: quay aprons along basins and no sea specks inland."""

import numpy as np
import pytest

from tools.bake import harbour
from tools.bake.coast import LAND_MIN_HEIGHT_M
from tools.bake.geo import Grid


def _grid(cols: int, rows: int, cell: float = 8.0) -> Grid:
    return Grid(cols=cols, rows=rows, size_x=(cols - 1) * cell, size_z=(rows - 1) * cell)


def test_fill_sea_specks_keeps_the_sea_and_closes_small_patches():
    land = np.ones((12, 12), dtype=bool)
    land[8:, :] = False
    land[2, 2] = False
    land[3, 3] = False
    land[5, 5:7] = False
    out = harbour.fill_sea_specks(land, min_nodes=4)
    assert out[2, 2] and out[3, 3] and out[5, 5] and out[5, 6]
    assert not out[8:, :].any()


def test_fill_sea_specks_closes_a_diagonal_channel():
    land = np.ones((10, 10), dtype=bool)
    land[9, :] = False
    for i in range(8):
        land[i, i] = False
    out = harbour.fill_sea_specks(land, min_nodes=4)
    assert all(out[i, i] for i in range(8))
    assert not out[9, :].any()


def test_pier_polygons_keep_only_lines_and_buffer_them():
    piers = [
        {"kind": "pier", "line": [[0.0, 0.0], [10.0, 0.0]], "width_m": 4.0},
        {"kind": "breakwater", "ring": [[0, 0], [5, 0], [5, 5], [0, 5]]},
        {"kind": "pier", "ring": [[0, 0], [5, 0], [5, 5], [0, 5]]},
        {"kind": "pier"},
    ]
    polygons = harbour.pier_polygons(piers)
    assert len(polygons) == 1
    assert polygons[0].area == pytest.approx(40.0)


def _basin() -> tuple[Grid, np.ndarray, np.ndarray, list[dict]]:
    """Land in the north half rising to 12 m, sea in the south half, a pontoon in the sea."""
    grid = _grid(21, 21)
    rows = np.arange(21)[:, None].repeat(21, axis=1)
    land = rows < 10
    height = np.where(land, 12.0 - rows * 0.5, -3.0).astype(np.float32)
    z_sea = grid.node_z()[14]
    pontoon = {"kind": "pier", "line": [[0.0, z_sea - 30.0], [0.0, z_sea]], "width_m": 3.0}
    return grid, height, land, [pontoon]


def test_grade_harbour_levels_the_quay_and_blends_inland():
    grid, height, land, piers = _basin()
    config = harbour.HarbourConfig()
    out, stats = harbour.grade_harbour(grid, height, land, piers, config)
    assert stats["harbour_nodes"] > 0 and stats["nodes_changed"] > 0
    assert out[9, 10] == pytest.approx(config.quay_top_m)
    assert out[0, 10] == pytest.approx(height[0, 10])
    column = out[:10, 10]
    assert np.all(np.diff(column) <= 1e-5)
    assert np.array_equal(out[10:], height[10:])
    assert out[land].min() >= LAND_MIN_HEIGHT_M


def test_grade_harbour_without_piers_changes_nothing():
    grid, height, land, _ = _basin()
    out, stats = harbour.grade_harbour(grid, height, land, [])
    assert stats["nodes_changed"] == 0
    assert np.array_equal(out, height)


def test_grade_harbour_ignores_breakwaters():
    grid, height, land, piers = _basin()
    piers[0]["kind"] = "breakwater"
    out, _ = harbour.grade_harbour(grid, height, land, piers)
    assert np.array_equal(out, height)
