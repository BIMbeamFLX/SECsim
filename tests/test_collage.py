"""Offline tests of the collage bake: fields, layout, patches, gap donor, solve, stats, output."""

import json
import math
from pathlib import Path

import numpy as np
import pytest

from tools.bake import terrain
from tools.bake.collage import bake, compose, fields, gap, layout, places, stats
from tools.bake.collage.real import (
    RealRaster,
    fix_summits,
    place_patch,
    place_patches,
    resample_real,
)
from tools.bake.geo import BBox, Projection

PROJ = Projection(*layout.ORIGIN)
C = layout.CELL_M


def grid(x0: float, z0: float, cols: int, rows: int) -> tuple[np.ndarray, np.ndarray]:
    return x0 + np.arange(cols) * C, z0 + np.arange(rows) * C


def cone(xs: np.ndarray, zs: np.ndarray, top: float = 500.0, radius: float = 2000.0) -> np.ndarray:
    xx, zz = np.meshgrid(xs, zs)
    return (top * (1.0 - np.hypot(xx, zz) / radius)).astype(np.float32)


# ---------------------------------------------------------------- fields


def test_noise_is_deterministic_smooth_and_bounded():
    x = np.linspace(-5000, 5000, 400)
    z = np.full_like(x, 1234.0)
    a = fields.noise(x, z, 300.0, 7)
    assert np.array_equal(a, fields.noise(x, z, 300.0, 7))
    assert not np.array_equal(a, fields.noise(x, z, 300.0, 8))
    assert a.min() >= -1.0 and a.max() <= 1.0
    assert np.abs(np.diff(a)).max() < 0.2  # 25 m steps on a 300 m lattice


def test_chamfer_and_signed_distance():
    m = np.zeros((21, 21), bool)
    m[10, 10] = True
    d = fields.chamfer(m, 15, C)
    assert d[10, 10] == 0.0 and d[10, 15] == pytest.approx(5 * C)
    assert d[15, 15] == pytest.approx(5 * C * fields.SQRT2_CHAMFER)
    blob = np.zeros((21, 21), bool)
    blob[5:16, 5:16] = True
    sd = fields.signed_dist(blob, 10, C)
    assert sd[10, 10] > 0 and sd[0, 0] < 0
    assert sd[10, 10] == pytest.approx(6 * C)


def test_inside_poly_and_rect_dist():
    xx, zz = np.meshgrid(np.arange(-3, 4.0), np.arange(-3, 4.0))
    ins = fields.inside_poly(xx, zz, [(-2, -2), (2, -2), (2, 2), (-2, 2)])
    assert ins[3, 3] and not ins[0, 0]
    d = fields.rect_dist(np.array([0.0, 5.0, 4.0]), np.array([0.0, 0.0, 5.0]), (-1, -1, 1, 1))
    assert d.tolist() == pytest.approx([0.0, 4.0, 5.0])


def test_label_components_counts_islands():
    m = np.zeros((6, 6), bool)
    m[0:2, 0:2] = True
    m[4:6, 3:6] = True
    m[3, 0] = True
    lab, n = fields.label_components(m)
    assert n == 3
    assert len({lab[0, 0], lab[5, 5], lab[3, 0]}) == 3


def test_max_window_on_a_plane_finds_its_angle():
    xs, zs = grid(0, 0, 120, 120)
    xx, _ = np.meshgrid(xs, zs)
    h = xx * math.tan(math.radians(30.0))
    v, *_ = fields.max_window(h, np.ones(h.shape, bool), C, 500, 1500)
    assert v == pytest.approx(30.0, abs=0.01)


def test_shape_stats_area_and_axis_ratio_of_an_ellipse():
    xs, zs = grid(-10000, -5000, 801, 401)
    xx, zz = np.meshgrid(xs, zs)
    land = (xx / 8000.0) ** 2 + (zz / 4000.0) ** 2 <= 1.0
    st = fields.shape_stats(land, xs, zs)
    assert st["land_km2"] == pytest.approx(math.pi * 8 * 4, rel=0.01)
    assert st["axis_ratio"] == pytest.approx(2.0, abs=0.02)


# ---------------------------------------------------------------- layout and patches


def test_layout_places_every_mission_place_once():
    nrs = [n for p in layout.PATCHES for n in p.places]
    assert sorted(nrs) == [0, *range(1, 22)]
    assert layout.PATCHES[0].name == "funchal_bay" and layout.PATCHES[0].target is None


def test_patches_snap_and_keep_funchal_at_offset_zero():
    patches = place_patches(layout.PATCHES, PROJ)
    fb = patches[0]
    assert (fb.dx, fb.dz) == (0.0, 0.0) and fb.game == fb.real
    for p in patches:
        assert p.dx % C == 0 and p.dz % C == 0
        assert all(v % C == 0 for v in p.game)
        assert p.rim[0] == p.game[0] - layout.S_IN


def test_overlapping_rims_are_refused():
    a = layout.PatchSpec("a", (), (0, 0, 1000, 1000), (0, 0), "x")
    b = layout.PatchSpec("b", (), (0, 0, 1000, 1000), (1200, 0), "x")
    with pytest.raises(ValueError, match="rims overlap"):
        place_patches((a, b), PROJ)
    assert place_patch(b, PROJ).dx == 700.0


def test_every_place_lies_inside_its_core():
    patches = place_patches(layout.PATCHES, PROJ)
    xs, zs = grid(-20000, -16000, 1700, 1000)
    h = np.ones((len(zs), len(xs)), np.float32)
    marks = places.place_points(
        places.read_places(Path("data/locations.json")), patches, PROJ, h, xs, zs
    )
    assert len(marks) == 22
    assert all(m["inside_core"] for m in marks)
    by_nr = {m["nr"]: m for m in marks}
    x, z = PROJ.to_local(by_nr[7]["real"]["lon"], by_nr[7]["real"]["lat"])
    assert (by_nr[7]["x"], by_nr[7]["z"]) == (round(x, 1), round(z, 1))  # Funchal unchanged


# ---------------------------------------------------------------- real raster and summit fix


def test_resample_real_puts_nodes_on_cell_multiples():
    bbox = BBox(-16.93, 32.64, -16.90, 32.67)
    mosaic = np.full((2048, 2048), 123.0, np.float32)
    x0, _, y0, _ = terrain.tile_range(bbox, 13)
    r = resample_real(mosaic, x0, y0, 13, PROJ, bbox)
    assert r.x0 % C == 0 and r.z0 % C == 0
    assert np.allclose(r.h, 123.0)
    assert r.at(np.array([r.x0 - 100.0]), np.array([r.z0]))[0] == -50.0


def test_fix_summits_lifts_peaks_to_osm_ele():
    lat, lon, ele = layout.SUMMITS[14]
    x, z = PROJ.to_local(lon, lat)
    x0, z0 = math.floor((x - 3000) / C) * C, math.floor((z - 3000) / C) * C
    xs, zs = grid(x0, z0, 241, 241)
    xx, zz = np.meshgrid(xs, zs)
    h = (1800.0 - 0.2 * np.hypot(xx - x, zz - z)).astype(np.float32)
    real = RealRaster(h, x0, z0, C)
    rep = fix_summits(real, PROJ)
    assert rep[14]["after_m"] == pytest.approx(ele, abs=1.0)
    assert real.h[0, 0] == pytest.approx(h[0, 0])  # far away untouched


# ---------------------------------------------------------------- gap donor


def test_gap_maps_cover_the_whole_strip():
    u, f = gap.compress_map(1800.0)
    assert f[0] == 0.0 and f[-1] == pytest.approx(layout.GAP_FUNCHAL_N - layout.GAP_REAL_S)
    assert np.all(np.diff(f) > 0) and u[-1] == 1800.0
    _, p = gap.trend_profile(1800.0)
    assert p[0] == 0.0 and p[-1] == 1.0 and np.all(np.diff(p) >= 0)


def test_gap_field_meets_the_real_terrain_at_both_ends():
    xs, zs = grid(-5000, -12000, 241, 401)
    xx, zz = np.meshgrid(xs, zs)
    real_h = (800.0 - 0.1 * zz + 40.0 * np.sin(xx / 300.0)).astype(np.float32)
    real = RealRaster(real_h, float(xs[0]), float(zs[0]), C)
    z_s = -4800.0
    gx, gz = np.meshgrid(np.arange(-3000.0, -800.0, C), np.arange(-5200.0, -2600.0, C))
    out = gap.gap_field(real, gx, gz, z_s)
    edge = gz[:, 0] == layout.GAP_FUNCHAL_N
    want = real.at(gx[edge], gz[edge])
    assert np.abs(out[edge] - want).max() < 0.01
    north = gz[:, 0] == z_s
    want = real.at(gx[north], np.full_like(gx[north], layout.GAP_REAL_S))
    assert np.abs(out[north] - want).max() < 0.01
    south = gz[:, 0] > layout.GAP_FUNCHAL_N
    assert np.array_equal(out[south], real.at(gx[south], gz[south]))


# ---------------------------------------------------------------- solve and post-processing


def test_weighted_solve_keeps_fixed_cells_bit_identical():
    rng = np.random.default_rng(3)
    h = np.zeros((30, 40), np.float32)
    fixed = np.zeros(h.shape, bool)
    fixed[:, :5] = True
    fixed[:, -5:] = True
    val = rng.uniform(0, 900, h.shape).astype(np.float32)
    g = np.zeros((30, 39), np.float32), np.zeros((29, 40), np.float32)
    out, rmax, _ = compose.solve_weighted(h, fixed, val, *g, np.ones(h.shape, np.float32), 400)
    assert np.array_equal(out[fixed], val[fixed])
    assert rmax < 0.5


def test_weighted_solve_is_harmonic_between_two_edges():
    h = np.zeros((10, 41), np.float32)
    fixed = np.zeros(h.shape, bool)
    fixed[:, 0] = fixed[:, -1] = True
    val = np.zeros(h.shape, np.float32)
    val[:, -1] = 400.0
    gx, gz = np.zeros((10, 40), np.float32), np.zeros((9, 41), np.float32)
    out, _, _ = compose.solve_weighted(h, fixed, val, gx, gz, np.ones(h.shape, np.float32), 3000)
    assert out[5] == pytest.approx(np.linspace(0, 400, 41), abs=0.5)


def test_seabed_follows_the_bake_rule():
    land = np.zeros((5, 60), bool)
    land[:, :10] = True
    h = np.where(land, 50.0, 0.0).astype(np.float32)
    out = compose.seabed(h, land)
    assert out[2, 5] == 50.0
    assert out[2, 10] == pytest.approx(-(0.5 + 0.1 * C))
    assert out[2, 59] == -layout.SEABED_MAX


def test_coast_cap_limits_new_land_but_not_cores():
    xs, zs = grid(0, 0, 60, 20)
    land = np.zeros((20, 60), bool)
    land[:, 10:] = True
    core = np.zeros_like(land)
    core[:, 40:] = True
    h = np.where(land, 900.0, 0.0).astype(np.float32)
    rim = np.zeros_like(land)
    out, capped, _ = compose.coast_cap(h, land, core, rim, xs, zs)
    assert capped > 0
    assert np.array_equal(out[core], h[core])
    assert out[10, 11] < 200.0  # 25 m from the shore, at most about 50 deg


def test_solve_extent_snaps_to_400_m():
    patches = place_patches(layout.PATCHES, PROJ)
    ext = compose.solve_extent(patches)
    assert ext == (-16400.0, -11600.0, 18800.0, 5600.0)


# ---------------------------------------------------------------- measurements


def test_core_fidelity_reports_zero_for_copied_cores():
    patches = place_patches(layout.PATCHES[:1], PROJ)
    xs, zs = grid(-3000, -3500, 241, 281)
    rx, rz = grid(-4000, -4000, 321, 321)
    real = RealRaster(cone(rx, rz, 600.0, 3500.0), float(rx[0]), float(rz[0]), C)
    xx, zz = np.meshgrid(xs, zs)
    h = real.at(xx, zz)
    land = h > 0
    rep = stats.core_fidelity(h, xs, zs, land, patches, real, real)
    assert rep["max_abs_dev_m"] == 0.0 and rep["u16_code_mismatches"] == 0
    assert rep["per_patch"]["funchal_bay"]["bit_identical_to_terrarium"]
    h2 = h.copy()
    h2[140, 120] += 0.3
    rep = stats.core_fidelity(h2, xs, zs, land, patches, real, real)
    assert rep["max_abs_dev_m"] == pytest.approx(0.3, abs=1e-3)
    assert rep["u16_code_mismatches"] == 1


def test_gap_report_measures_a_steady_climb():
    patches = place_patches(layout.PATCHES, PROJ)
    xs, zs = grid(-4000, -6000, 281, 161)
    _, zz = np.meshgrid(xs, zs)
    h = (600.0 + (-3000.0 - zz) * math.tan(math.radians(25.0))).astype(np.float32)
    rep = stats.gap_report(h, xs, zs, patches)
    assert rep["gap_m"] == 1800
    assert rep["max_window_deg"] == pytest.approx(25.0, abs=0.1)
    assert rep["mean_grade_deg"] == pytest.approx(25.0, abs=0.1)


def test_detail_world_match_reads_the_world_format(tmp_path: Path):
    patches = place_patches(layout.PATCHES[:1], PROJ)
    size = {"x": 1000.0, "z": 800.0}
    cols, rows = 126, 101
    world = np.full((rows, cols), 100.0, np.float32)
    (tmp_path / "height.u16").write_bytes(terrain.encode_height(world).tobytes())
    meta = {"grid": {"cols": cols, "rows": rows}, "size_m": size,
            "height": {"file": "height.u16", "scale_m": 0.1, "offset_m": -100.0}}  # fmt: skip
    (tmp_path / "meta.json").write_text(json.dumps(meta))
    xs, zs = grid(-1000, -1000, 81, 81)
    h = np.full((81, 81), 99.0, np.float32)
    rep = stats.detail_world_match(h, xs, zs, patches[0], tmp_path)
    assert rep is not None and rep["shared_land_nodes"] == 41 * 33
    assert rep["world_minus_collage_mean_m"] == pytest.approx(1.0)
    assert stats.detail_world_match(h, xs, zs, patches[0], tmp_path / "none") is None


# ---------------------------------------------------------------- output grid


def test_output_grid_keeps_the_sea_ring_around_the_land():
    xs, zs = grid(-2000, -1000, 161, 81)
    xx, zz = np.meshgrid(xs, zs)
    land = np.hypot(xx, zz) < 800.0
    h = np.where(land, 100.0, -60.0).astype(np.float32)
    comp = compose.Composition(h, xs, zs, land, np.zeros_like(land), np.zeros(land.shape), h)
    g = bake.output_grid(comp)
    assert g.x0 <= -800 - layout.SEA_RING_M and g.z0 <= -800 - layout.SEA_RING_M
    assert g.xs()[-1] >= 800 + layout.SEA_RING_M and g.zs()[-1] >= 800 + layout.SEA_RING_M
    assert g.x0 % 400 == 0 and g.z0 % 400 == 0
    hw, lw = bake.widen(comp, g)
    assert int(lw.sum()) == int(land.sum())
    assert hw[0, 0] == -layout.SEABED_MAX
    assert hw.max() == 100.0


def test_widen_keeps_coast_land_above_zero_after_encoding() -> None:
    xs, zs = grid(-2000, -1000, 161, 81)
    xx, zz = np.meshgrid(xs, zs)
    land = np.hypot(xx, zz) < 800.0
    # A coast ring of land just above 0 m that would round to the 0 m code.
    h = np.where(land, np.where(np.hypot(xx, zz) > 700.0, 0.02, 50.0), -60.0).astype(np.float32)
    comp = compose.Composition(h, xs, zs, land, np.zeros_like(land), np.zeros(land.shape), h)
    hw, lw = bake.widen(comp, bake.output_grid(comp))
    decoded = terrain.decode_height(terrain.encode_height(hw))
    assert decoded[lw].min() > 0.0
    assert hw[lw].max() == 50.0


def test_output_grid_crops_a_wide_solve_grid_to_the_ring():
    xs, zs = grid(-6000, -6000, 481, 481)
    xx, zz = np.meshgrid(xs, zs)
    land = np.hypot(xx, zz) < 800.0
    h = np.where(land, 100.0, -60.0).astype(np.float32)
    comp = compose.Composition(h, xs, zs, land, np.zeros_like(land), np.zeros(land.shape), h)
    g = bake.output_grid(comp)
    assert g.x0 > xs[0] and g.xs()[-1] < xs[-1]  # cropped, not the 12 km solve grid
    assert g.x0 >= -800 - layout.SEA_RING_M - 400 and g.x0 <= -800 - layout.SEA_RING_M
    hw, lw = bake.widen(comp, g)
    assert int(lw.sum()) == int(land.sum()) and hw.max() == 100.0


def test_simplify_keeps_corners_and_drops_collinear_vertices():
    pts = np.array([[0.0, 0.0], [10.0, 0.1], [20.0, 0.0], [20.0, 30.0], [20.5, 40.0]])
    out = bake.simplify(pts, 2.0)
    assert out.tolist() == [[0.0, 0.0], [20.0, 0.0], [20.5, 40.0]]
    assert bake.r0(out) == [[0, 0], [20, 0], [20, 40]]
