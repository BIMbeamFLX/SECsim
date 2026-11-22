"""Offline tests of the road cut and fill along open road sections."""

from types import SimpleNamespace

import numpy as np

from tools.bake.collage import layout, roads
from tools.bake.collage.bake import earthworks
from tools.bake.terrain import sample_bilinear

C = layout.CELL_M


def field(h: np.ndarray, core: np.ndarray | None = None) -> SimpleNamespace:
    """A composition stand-in on a 25 m grid starting at x 0, z 0."""
    n_r, n_c = h.shape
    return SimpleNamespace(
        h=h.astype(np.float32),
        xs=np.arange(n_c) * C,
        zs=np.arange(n_r) * C,
        land=np.ones(h.shape, bool),
        core=np.zeros(h.shape, bool) if core is None else core,
    )


def link(pts: np.ndarray, road_h: np.ndarray, kind: str = "mountain") -> dict:
    """An open link (every vertex a plain road section)."""
    return {"pts": pts, "road_h": road_h, "cls": np.full(len(pts), roads.ROAD), "kind": kind}


def ground_at(comp: SimpleNamespace, pts: np.ndarray) -> np.ndarray:
    """Bilinear ground height under the vertices."""
    return sample_bilinear(comp.h, pts[:, 1] / C, pts[:, 0] / C)


def test_cut_lowers_a_hump_under_the_road_and_keeps_cores():
    h = np.full((40, 40), 100.0)
    h[15:25, 10:30] = 108.0  # an 8 m hump across the road
    core = np.zeros(h.shape, bool)
    core[15:25, 26:30] = True
    comp = field(h, core)
    x = np.linspace(100.0, 900.0, 33)
    pts = np.column_stack([x, np.full(len(x), 500.0)])
    lk = link(pts, np.full(len(x), 100.0))
    rep = earthworks(comp, SimpleNamespace(links=[lk]))
    gap = lk["road_h"] - ground_at(comp, pts)
    free = x < 26 * C - C
    assert (gap[free] > -0.01).all()
    assert rep["cut_nodes"] > 0 and rep["cut_max_m"] <= layout.CUT_MAX_M
    assert np.array_equal(comp.h[core], h[core])


def test_cut_holds_a_stacked_hairpin_leg():
    h = np.full((40, 40), 100.0)
    comp = field(h)
    x = np.linspace(200.0, 800.0, 25)
    low = np.column_stack([x, np.full(len(x), 500.0)])
    high = np.column_stack([x, np.full(len(x), 510.0)])  # the next leg, 10 m off, 6 m higher
    legs = [link(low, np.full(len(x), 94.0)), link(high, np.full(len(x), 100.0))]
    earthworks(comp, SimpleNamespace(links=legs))
    assert (100.0 - ground_at(comp, high) <= layout.CUT_HOLD_M + 0.01).all()


def test_fill_reaches_every_kind_but_never_buries_another_leg():
    h = np.full((40, 40), 100.0)
    x = np.linspace(200.0, 800.0, 25)
    pts = np.column_stack([x, np.full(len(x), 500.0)])
    for kind in ("mountain", "ring"):
        comp = field(h)
        earthworks(comp, SimpleNamespace(links=[link(pts, np.full(len(x), 105.0), kind)]))
        assert bool((comp.h > 100.5).any())
    comp = field(h)
    low = np.column_stack([x, np.full(len(x), 510.0)])  # a leg 10 m off, 4 m lower
    legs = [link(pts, np.full(len(x), 105.0)), link(low, np.full(len(x), 101.0))]
    earthworks(comp, SimpleNamespace(links=legs))
    assert (ground_at(comp, low) <= 101.0 - layout.CUT_BELOW_M + 0.01).all()
