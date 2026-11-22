"""Offline tests of the front ridge between Funchal and the summit massif."""

import math

import numpy as np

from tools.bake.collage import layout, ridge
from tools.bake.collage.fields import slope_deg
from tools.bake.collage.real import place_patch
from tools.bake.geo import Projection

PROJ = Projection(*layout.ORIGIN)
C = layout.CELL_M


def gap_slope():
    """A plain slope from the bay (south) up to a summit core (north), all land."""
    xs = -5200.0 + np.arange(361) * C
    zs = -6000.0 + np.arange(161) * C
    xx, zz = np.meshgrid(xs, zs)
    h = np.clip(650.0 + 0.55 * (-3000.0 - zz), 300.0, None).astype(np.float32)
    summit = layout.PatchSpec("summit", (13,), (-3200, -6000, -1000, -4800), None, "landmark")
    funchal = layout.PatchSpec("funchal_bay", (2,), (-2350, -3100, 2350, -3000), None, "fixed")
    patches = [place_patch(summit, PROJ), place_patch(funchal, PROJ)]
    core = np.zeros(h.shape, bool)
    for p in patches:
        g = p.game
        core |= (xx >= g[0]) & (xx <= g[2]) & (zz >= g[1]) & (zz <= g[3])
    land = np.ones(h.shape, bool)
    land[:, :2] = land[:, -2:] = False
    land[:2, :] = False
    return xs, zs, h, land, core, patches


def run(xs, zs, h, land, core, patches):
    far = np.full(h.shape, 1e6, np.float32)  # no gorge floor nearby
    return ridge.add_ridge(h, land, core, xs, zs, patches, far)


def test_ridge_keeps_cores_and_sea_and_cuts_no_cliff():
    xs, zs, h, land, core, patches = gap_slope()
    out = run(xs, zs, h, land, core, patches)
    assert np.isfinite(out.h).all()
    assert np.array_equal(out.h[core], h[core])
    assert np.array_equal(out.h[~land], h[~land])
    inner = np.zeros(h.shape, bool)
    inner[4:-4, 4:-4] = True
    sl = slope_deg(out.h, C)[inner & land]
    assert float(sl.max()) < 60.0 and float((sl > 50.0).mean()) < 0.005


def test_crest_is_the_skyline_from_the_bay():
    xs, zs, h, land, core, patches = gap_slope()
    out = run(xs, zs, h, land, core, patches)
    ex, ez, ey = layout.RIDGE_EYE
    col = int(round((-2000.0 - xs[0]) / C))  # straight under the summit core
    z = zs
    r = np.hypot(xs[col] - ex, z - ez)
    ang = np.degrees(np.arctan2(out.h[:, col] - ey, r))
    zc, theta = ridge.crest_line(np.array([xs[col]]))
    behind = (z < zc[0] - 150.0) & (z > zc[0] - 300.0)
    front = z >= zc[0] - 150.0
    # the crest stands at its design angle; behind it the ground is cut down toward the
    # sightline (as far as the 40 deg slope limit from the massif allows)
    top = float(ang[front].max())
    assert top > float(theta[0]) - 1.0
    assert (out.h[behind, col] < h[behind, col] - 20.0).all()
    before = np.degrees(np.arctan2(h[:, col] - ey, r))
    assert float(ang[behind].max()) < float(before[behind].max()) - 0.15
    assert out.report["raised_max_m"] > 0 and out.report["lowered_max_m"] > 0


def test_crest_line_runs_west_to_east_and_angles_stay_below_the_massif():
    p = np.array(layout.RIDGE_CREST)
    assert (np.diff(p[:, 0]) > 0).all()
    assert p[:, 2].max() < 12.9  # Pico do Arieiro stands 12.9 deg over the bay horizon
    px, pz = layout.RIDGE_PASS[:2]
    zc, _ = ridge.crest_line(np.array([px]))
    assert abs(float(zc[0]) - pz) < 200.0
    assert math.isclose(ridge.smax(np.array(500.0), np.array(-500.0)).item(), 500.0, abs_tol=1e-6)
