"""Offline tests of the collage landcover and settlement raster."""

import numpy as np

from tools.bake.collage import cover, layout
from tools.bake.collage.real import place_patch
from tools.bake.geo import Projection

PROJ = Projection(*layout.ORIGIN)
C = layout.CELL_M


def test_osm_tags_map_to_collage_classes():
    assert cover.osm_class({"landuse": "residential"}) == cover.URBAN
    assert cover.osm_class({"natural": "wood"}) == cover.FOREST
    assert cover.osm_class({"natural": "bare_rock"}) == cover.ROCK
    assert cover.osm_class({"natural": "beach"}) == cover.SAND
    assert cover.osm_class({"landuse": "farmland"}) == cover.GRASS
    assert cover.osm_class({"natural": "water"}) is None


def test_rules_put_laurel_in_the_north_band_and_sea_offshore():
    # a ridge running west-east: south face rises north, north face falls north
    xs = np.arange(-3000.0, 3001.0, C)
    zs = np.arange(-8000.0, 8001.0, C)
    xx, zz = np.meshgrid(xs, zs)
    h = (1500.0 - 0.25 * np.abs(zz)).astype(np.float32)
    land = h > 0
    out = cover.rule_cover(np.where(land, h, -20.0), land, xs, zs)
    north_band = (zz < 0) & (h > 700) & (h < 1300)
    south_band = (zz > 0) & (h > 700) & (h < 1300)
    lau_n = float((out[north_band] == cover.LAUREL).mean())
    lau_s = float((out[south_band] == cover.LAUREL).mean())
    assert lau_n > 0.9 and lau_n > lau_s
    assert (out[~land] == cover.SEA).all()
    assert (out[land & (h < 150)] != cover.LAUREL).all()


def test_spread_classes_grows_rings():
    a = np.zeros((7, 7), np.uint8)
    a[3, 3] = cover.ROCK
    out = cover.spread_classes(a, 2)
    assert out[3, 5] == cover.ROCK and out[3, 6] == 0 and out[1, 3] == cover.ROCK


def test_rasterize_osm_moves_areas_with_the_patch():
    spec = layout.PatchSpec("t", (), (0, 0, 500, 500), (5250, 250), "landmark")
    p = place_patch(spec, PROJ)
    assert (p.dx, p.dz) == (5000.0, 0.0)
    lon0, lat0 = PROJ.to_lonlat(100.0, 100.0)
    lon1, lat1 = PROJ.to_lonlat(300.0, 300.0)
    ring = [(lon0, lat0), (lon1, lat0), (lon1, lat1), (lon0, lat1), (lon0, lat0)]
    el = {"type": "way", "id": 1, "tags": {"natural": "wood"},
          "geometry": [{"lon": a, "lat": b} for a, b in ring]}  # fmt: skip
    polys = cover.class_polygons([el, el], PROJ)
    assert len(polys[cover.FOREST]) == 1
    xs = np.arange(4900.0, 5600.0, C)
    zs = np.arange(-100.0, 600.0, C)
    out = cover.rasterize_osm(polys, p, xs, zs, (0, len(zs), 0, len(xs)))
    col = int((5200.0 - xs[0]) / C)
    row = int((200.0 - zs[0]) / C)
    assert out[row, col] == cover.FOREST
    assert out[row, int((5400.0 - xs[0]) / C)] == 0
    assert int((out == cover.FOREST).sum()) == 9 * 9  # nodes 100..300 m, edges included


def test_town_counts_only_core_buildings_moved_by_offset():
    spec = layout.PatchSpec("t", (), (0, 0, 500, 500), (5250, 250), "landmark")
    p = place_patch(spec, PROJ)
    grid = cover.town_grid((4800.0, 5800.0), (-200.0, 700.0))
    assert grid.x0_m % 32 == 0 and grid.z0_m % 32 == 0
    cents = np.array([[10.0, 10.0], [12.0, 12.0], [900.0, 10.0]])
    counts = cover.town_counts(cents, [p], grid)
    assert int(counts.sum()) == 2
    col = int((5010.0 - grid.x0_m) // 32)
    row = int((10.0 - grid.z0_m) // 32)
    assert counts[row, col] == 2


def test_osm_wins_is_full_inside_and_empty_far_out():
    spec = layout.PatchSpec("t", (), (0, 0, 1500, 1500), None, "landmark")
    p = place_patch(spec, PROJ)
    xx, zz = np.meshgrid(np.arange(-600.0, 2101.0, C), np.arange(-600.0, 2101.0, C))
    w = cover.osm_wins(xx, zz, p, 0)
    deep = (xx > 200) & (xx < 1300) & (zz > 200) & (zz < 1300)
    far = (xx < -cover.OSM_REACH_M) | (zz < -cover.OSM_REACH_M)
    assert w[deep].all() and not w[far].any()
    edge = (xx > 0) & (xx < 1500) & (zz < 0) & (zz > -cover.OSM_REACH_M)
    assert 0.0 < float(w[edge].mean()) < 1.0  # ragged, not a straight line


def test_town_counts_continue_the_town_just_outside_a_core():
    spec = layout.PatchSpec("t", (), (0, 0, 1500, 1500), None, "landmark")
    p = place_patch(spec, PROJ)
    grid = cover.town_grid((-1000.0, 2500.0), (-1000.0, 2500.0))
    xs = np.arange(1510.0, 1800.0, 4.0)
    cents = np.column_stack([np.repeat(xs, 40), np.tile(np.linspace(100, 1400, 40), len(xs))])
    counts = cover.town_counts(cents, [p], grid)
    col = (np.arange(grid.cols) + 0.5) * grid.cell_m + grid.x0_m
    near = counts[:, (col > 1500) & (col < 1600)].sum()
    far = counts[:, (col > 1700) & (col < 1800)].sum()
    assert near > far > 0 or (near > 0 and far == 0)  # ragged fade, never beyond SPILL_M
    beyond = np.array([[1500.0 + cover.SPILL_M + 20.0, 700.0]])
    assert int(cover.town_counts(beyond, [p], grid).sum()) == 0


def test_villages_stay_on_low_gentle_ground_outside_cores():
    xs = np.arange(-4000.0, 4001.0, C)
    zs = np.arange(-4000.0, 4001.0, C)
    xx, zz = np.meshgrid(xs, zs)
    h = (1400.0 - 0.18 * (zz + 4000.0)).astype(np.float32)  # 1400 m north to 0 m south
    land = h > 1.0
    spec = layout.PatchSpec("t", (), (-4000, -4000, -3000, -3000), None, "landmark")
    p = place_patch(spec, PROJ)
    grid = cover.town_grid((-4000.0, 4000.0), (-4000.0, 4000.0))
    road = [np.column_stack([np.linspace(-3500, 3500, 200), np.full(200, 1500.0)])]
    v = cover.village_counts(h, land, xs, zs, [p], road, grid)
    cz = grid.z0_m + (np.arange(grid.rows) + 0.5) * grid.cell_m
    high = cz < -1800  # above about 800 m
    assert v.sum() > 100 and int(v[high].sum()) == 0
    cx = grid.x0_m + (np.arange(grid.cols) + 0.5) * grid.cell_m
    in_core = np.ix_((cz > -4000) & (cz < -2700), (cx > -4000) & (cx < -2700))
    assert int(v[in_core].sum()) == 0


def test_osm_cover_hands_over_inside_and_outside_the_core():
    spec = layout.PatchSpec("t", (), (0, 0, 1500, 1500), None, "landmark")
    p = place_patch(spec, PROJ)
    xx, zz = np.meshgrid(np.arange(-1000.0, 2501.0, C), np.arange(-1000.0, 2501.0, C))
    unsuited = cover.osm_wins(xx, zz, p, 0, np.zeros(xx.shape))
    suited = cover.osm_wins(xx, zz, p, 0, np.ones(xx.shape))
    band = (xx > 0) & (xx < 1500) & (zz > -400) & (zz < 200)
    assert suited[band].mean() > unsuited[band].mean()
    deep = (xx > 600) & (xx < 900) & (zz > 600) & (zz < 900)
    assert unsuited[deep].all()
