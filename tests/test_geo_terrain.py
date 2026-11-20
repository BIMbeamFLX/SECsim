"""Tests for projection, grid, Terrarium decoding and resampling."""

import numpy as np
import pytest

from tools.bake import terrain
from tools.bake.geo import DEFAULT_BBOX, M_PER_DEG_LAT, BBox, Grid, Projection, make_grid

BBOX = BBox(*DEFAULT_BBOX)


def test_projection_origin_and_axes():
    proj = Projection(*BBOX.origin)
    assert proj.to_local(*BBOX.origin) == (0.0, 0.0)
    x, z = proj.to_local(BBOX.origin[0] + 0.01, BBOX.origin[1] + 0.01)
    assert x == pytest.approx(0.01 * np.cos(np.radians(32.657)) * 111320.0)
    assert z == pytest.approx(-0.01 * M_PER_DEG_LAT)


def test_projection_roundtrip_with_arrays():
    proj = Projection(-16.915, 32.657)
    lon = np.array([-16.94, -16.9, -16.89])
    lat = np.array([32.63, 32.65, 32.684])
    lon2, lat2 = proj.to_lonlat(*proj.to_local(lon, lat))
    assert np.allclose(lon, lon2) and np.allclose(lat, lat2)


def test_bbox_rejects_swapped_edges():
    with pytest.raises(ValueError):
        BBox(1.0, 0.0, 0.0, 1.0)


def test_default_grid_matches_contract():
    grid = make_grid(BBOX)
    assert (grid.cols, grid.rows) == (587, 747)
    assert grid.size_x == pytest.approx(4686.1, abs=0.5)
    assert grid.size_z == pytest.approx(5971.0, abs=0.5)
    assert grid.cell_x == pytest.approx(8.0, abs=0.05)
    assert grid.node_x()[0] == pytest.approx(-grid.size_x / 2)
    assert grid.node_z()[-1] == pytest.approx(grid.size_z / 2)
    assert grid.to_pixel(0.0, 0.0) == pytest.approx(((grid.cols - 1) / 2, (grid.rows - 1) / 2))


def test_grid_sample_interpolates():
    grid = Grid(cols=3, rows=3, size_x=20.0, size_z=20.0)
    raster = np.array([[0.0, 10.0, 20.0]] * 3)
    assert grid.sample(raster, -5.0, 0.0) == pytest.approx(5.0)
    assert grid.sample(raster, 999.0, 0.0) == pytest.approx(20.0)


def test_decode_terrarium_known_values():
    rgb = np.array([[[128, 0, 0], [128, 100, 128], [127, 246, 0], [134, 70, 64]]], dtype=np.uint8)
    assert terrain.decode_terrarium(rgb).tolist() == [[0.0, 100.5, -10.0, 1606.25]]


def test_lonlat_to_pixel_and_tile_range():
    px, py = terrain.lonlat_to_pixel(0.0, 0.0, 3)
    assert (px, py) == pytest.approx((1024.0, 1024.0))
    assert terrain.tile_range(BBOX, 14) == (7421, 7423, 6616, 6619)


def test_sample_bilinear_ramp_and_clamp():
    src = np.arange(12, dtype=np.float32).reshape(3, 4)
    rows = np.array([0.0, 0.5, 2.0, 9.0])
    cols = np.array([0.0, 1.5, 3.0, -4.0])
    assert terrain.sample_bilinear(src, rows, cols).tolist() == [0.0, 3.5, 11.0, 8.0]


def test_resample_to_grid_follows_linear_surface():
    zoom, bbox = 14, BBox(-16.92, 32.65, -16.91, 32.66)
    grid, proj = make_grid(bbox, 20.0), Projection(*bbox.origin)
    x0, x1, y0, y1 = terrain.tile_range(bbox, zoom)
    height, width = (y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256
    mosaic = np.tile(np.arange(width, dtype=np.float32) + 0.5, (height, 1))
    out = terrain.resample_to_grid(mosaic, x0, y0, zoom, grid, proj)
    lon, _ = proj.to_lonlat(grid.node_x(), np.zeros(grid.cols))
    expected = terrain.lonlat_to_pixel(lon, np.full(grid.cols, 32.655), zoom)[0] - x0 * 256
    assert out.shape == (grid.rows, grid.cols)
    assert np.allclose(out[0], expected, atol=0.01)


def test_gaussian_smooth_keeps_constant_and_reduces_step():
    flat = np.full((6, 7), 5.0, dtype=np.float32)
    assert np.allclose(terrain.gaussian_smooth(flat, 1.2), 5.0)
    step = np.zeros((9, 9), dtype=np.float32)
    step[:, 5:] = 10.0
    smooth = terrain.gaussian_smooth(step, 1.0)
    assert 0.0 < smooth[4, 4] < smooth[4, 5] < 10.0
    assert terrain.gaussian_smooth(step, 0.0) is not step
    assert np.array_equal(terrain.gaussian_smooth(step, 0.0), step)


def test_slope_of_45_degree_ramp():
    ramp = np.tile(np.arange(5, dtype=np.float32) * 8.0, (4, 1))
    assert np.allclose(terrain.slope_degrees(ramp, 8.0, 8.0), 45.0)


def test_height_encoding_roundtrip_and_clamp():
    metres = np.array([-100.0, -60.0, 0.0, 0.5, 882.64, 9000.0], dtype=np.float32)
    raw = terrain.encode_height(metres)
    assert raw.dtype == np.dtype("<u2")
    assert raw.tolist() == [0, 400, 1000, 1005, 9826, 65535]
    assert np.allclose(terrain.decode_height(raw)[:5], metres[:5], atol=0.05)
