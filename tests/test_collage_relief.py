"""Offline tests of the relief transfer and the shading maps of the collage."""

import numpy as np

from tools.bake.collage import layout, maps, relief
from tools.bake.collage.real import RealRaster, place_patch
from tools.bake.geo import Projection

PROJ = Projection(*layout.ORIGIN)
C = layout.CELL_M


def ramp_with_ribs(cols: int, rows: int, amp: float, x0: float = 0.0, z0: float = 0.0):
    xs = x0 + np.arange(cols) * C
    zs = z0 + np.arange(rows) * C
    xx, zz = np.meshgrid(xs, zs)
    h = 600.0 - 0.3 * (zz - z0) + amp * np.sin(2 * np.pi * xx / 400.0)
    return xs, zs, h.astype(np.float32)


def test_local_relief_measures_the_ribs_not_the_slope():
    _, _, smooth = ramp_with_ribs(120, 120, 0.0)
    _, _, ribbed = ramp_with_ribs(120, 120, 30.0)
    mid = (slice(40, 80), slice(40, 80))
    assert relief.local_relief(smooth)[mid].max() < 0.5
    # a 400 m sine of amplitude 30 m (std 21 m) leaks partly through the 625 m box trend
    assert 15.0 < float(np.median(relief.local_relief(ribbed)[mid])) < 30.0


def test_reflect_folds_into_the_range_and_is_continuous():
    v = np.array([-150.0, -10.0, 0.0, 50.0, 100.0, 130.0, 260.0])
    out = relief.reflect(v, 0.0, 100.0)
    assert out.min() >= 0.0 and out.max() <= 100.0
    assert out.tolist() == [50.0, 10.0, 0.0, 50.0, 100.0, 70.0, 60.0]


def test_covered_marks_every_node_of_a_flagged_window():
    over = np.zeros((8, 8), bool)
    over[2, 3] = True
    cov = relief.covered(over, 3, 2, (10, 10))
    assert cov.sum() == 6 and cov[2:5, 3:5].all()


def test_hold_windows_keeps_the_gap_rule():
    xs, zs, base = ramp_with_ribs(160, 120, 0.0)  # 16.7 deg plane
    rng = np.random.default_rng(1)
    add = (300.0 * rng.standard_normal(base.shape)).astype(np.float32)
    land = np.ones(base.shape, bool)
    region = np.ones(base.shape, bool)
    scale, worst, _ = relief.hold_windows(base, add, land, region)
    assert worst <= relief.WINDOW_LIMIT_DEG + 1e-6
    assert scale.min() < 1.0


def test_add_relief_leaves_cores_alone_and_roughens_the_filler():
    xs, zs, h = ramp_with_ribs(321, 281, 0.0, -4000.0, -7000.0)
    h = h + 1500.0  # 2100 m in the north to 400 m in the south, all land
    rx, rz = np.meshgrid(-36000.0 + np.arange(1600) * C, -26000.0 + np.arange(1200) * C)
    real_h = 900.0 + 80.0 * np.sin(rx / 140.0) * np.cos(rz / 230.0) + 60.0 * np.sin(rx / 500.0)
    real = RealRaster(real_h.astype(np.float32), -36000.0, -26000.0, C)
    core = layout.PatchSpec("summit", (13,), (-2500, -6900, -1500, -6000), None, "landmark")
    fb = layout.PatchSpec("funchal_bay", (2,), (-3900, -2000, -3300, -1500), None, "fixed")
    patches = [place_patch(core, PROJ), place_patch(fb, PROJ)]
    xx, zz = np.meshgrid(xs, zs)
    is_core = np.zeros(h.shape, bool)
    for p in patches:
        g = p.game
        is_core |= (xx >= g[0]) & (xx <= g[2]) & (zz >= g[1]) & (zz <= g[3])
    land = np.ones(h.shape, bool)
    land[:, :4] = False
    floor = np.full(h.shape, 1.0, np.float32)
    out = relief.add_relief(h, land, is_core, xs, zs, patches, real, floor)
    assert np.isfinite(out.h).all()
    assert np.array_equal(out.h[is_core], h[is_core])
    assert (out.h[land & ~is_core] >= floor[land & ~is_core]).all()
    assert np.array_equal(out.h[~land], h[~land])
    far = land & ~is_core & (relief.local_relief(h) < 1.0)
    assert float(np.median(relief.local_relief(out.h)[far])) > 10.0


def test_openness_darkens_valleys_not_ridges_or_planes():
    xs = np.arange(0.0, 3000.0, C)
    xx, zz = np.meshgrid(xs, xs)
    v = (300.0 + 0.2 * zz + 0.15 * np.abs(xx - 1500.0)).astype(np.float32)  # V valley
    ao = maps.openness(v, C)
    floor_, flank = ao[60, 60], ao[60, 20]
    assert floor_ < 0.93 and flank > 0.95 and floor_ < flank - 0.05
    px, _ = np.meshgrid(np.arange(0.0, 5000.0, C), np.arange(0.0, 5000.0, C))
    plane = (100.0 + 0.4 * px).astype(np.float32)  # edges replicate, so test 1.6 km inside
    assert maps.openness(plane, C)[70:-70, 70:-70].min() > 0.99


def test_curvature_sign_and_rock_on_a_cliff():
    xs = np.arange(0.0, 2000.0, C)
    xx, zz = np.meshgrid(xs, xs)
    ridge = (800.0 - 0.6 * np.abs(xx - 1000.0)).astype(np.float32)
    c = maps.curvature(ridge, C)
    assert c[40, 40] > 0.3 and abs(float(c[40, 10])) < 0.05
    cliff = np.where(xx < 1000.0, 50.0, 50.0 + 2.0 * (xx - 1000.0)).clip(max=600.0)
    cliff = cliff.astype(np.float32)
    land = np.ones(cliff.shape, bool)
    r = maps.rock_share(cliff, land, np.zeros(cliff.shape, np.uint8), xs, xs)
    assert r[40, 45] > 0.9 and r[40, 10] == 0.0
    m = maps.shading_maps(cliff, land, np.zeros(cliff.shape, np.uint8), xs, xs)
    assert set(m) == set(maps.MAP_KEYS)
    assert all(a.dtype == np.uint8 and a.shape == cliff.shape for a in m.values())
