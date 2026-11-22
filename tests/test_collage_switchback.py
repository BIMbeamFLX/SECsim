"""Offline tests of the switchback alignment, the pinned grade limit and the deck settling."""

from types import SimpleNamespace

import numpy as np

from tools.bake.collage import layout, roads, switchback
from tools.bake.collage.bake import earthworks, settle_decks
from tools.bake.terrain import sample_bilinear

C = layout.CELL_M


def slope_field(rows: int = 60, cols: int = 80, grade: float = 0.4) -> tuple[np.ndarray, ...]:
    """A plane rising northwards (towards -z) at grade, with x and z node coordinates."""
    xs = np.arange(cols) * C
    zs = np.arange(rows) * C
    h = 50.0 + grade * (zs.max() - zs)[:, None] + 0.0 * xs[None, :]
    return h.astype(np.float32), xs, zs


def test_route_climbs_a_steep_face_across_the_slope():
    h, xs, zs = slope_field(grade=0.25)
    a, b = (1000.0, 1350.0), (1000.0, 300.0)  # 1050 m apart, 262 m higher
    p = switchback.route(h, xs, zs, [a, b])
    p = roads.resample_line(roads.smooth_line(p, layout.SWITCHBACK_SMOOTH))
    ground = sample_bilinear(h, p[:, 1] / C, p[:, 0] / C)
    seg = np.hypot(*np.diff(p, axis=0).T)
    assert seg.sum() > 1.5 * 1050.0  # legs across the slope, not the fall line
    grade = np.abs(np.diff(ground)) / seg
    assert np.median(grade) <= layout.SWITCHBACK_STEEP + 0.01
    assert np.abs(np.diff(p[:, 0])).sum() > 1000.0  # it swings sideways
    assert p[0].tolist() == list(a) and p[-1].tolist() == list(b)


def test_turns_find_a_hairpin():
    t = np.linspace(-0.5 * np.pi, -1.5 * np.pi, 13)  # half circle, radius 30 m, west side
    arc = np.column_stack([500.0 + 30.0 * np.cos(t), 530.0 + 30.0 * np.sin(t)])
    line = np.vstack([[800.0, 500.0], arc, [800.0, 560.0]])
    assert len(switchback.turns(roads.resample_line(line))) == 1
    assert switchback.turns(roads.resample_line(np.array([[0.0, 0.0], [900.0, 0.0]]))) == []


def test_route_passes_a_via_point_within_reach():
    h, xs, zs = slope_field(grade=0.05)
    via = (1400.0, 800.0)
    p = switchback.route(h, xs, zs, [(200.0, 1300.0), via, (1800.0, 300.0)])
    assert np.hypot(p[:, 0] - via[0], p[:, 1] - via[1]).min() <= layout.SWITCHBACK_VIA_M


def test_grade_limit_keeps_pinned_samples_and_grades_the_rest():
    r = np.concatenate([np.linspace(0.0, 80.0, 21), np.full(20, 80.0)])
    pin = np.zeros(len(r), bool)
    pin[30:33] = True  # reachable from both ends at 12 %
    out = roads.grade_limit(r, 25.0, 0.12, 0.0, 80.0, pin)
    assert np.allclose(out[pin], r[pin]) and out[0] == 0.0 and out[-1] == 80.0
    steps = np.abs(np.diff(out)) / 25.0
    free = ~(pin[1:] & pin[:-1])
    assert steps[free].max() <= 0.12 + 1e-9


def comp_of(h: np.ndarray) -> SimpleNamespace:
    """A composition stand-in on a 25 m grid starting at x 0, z 0."""
    return SimpleNamespace(
        h=h.astype(np.float32),
        xs=np.arange(h.shape[1]) * C,
        zs=np.arange(h.shape[0]) * C,
        land=np.ones(h.shape, bool),
        core=np.zeros(h.shape, bool),
    )


def link(pts: np.ndarray, road_h: np.ndarray, kind: str, cls: np.ndarray | None = None) -> dict:
    """A link with every vertex open unless cls is given."""
    return {
        "pts": pts, "road_h": road_h, "kind": kind, "galleries": [],
        "cls": np.full(len(pts), roads.ROAD) if cls is None else cls,
    }  # fmt: skip


def test_a_road_climbing_through_a_cut_is_not_held_by_its_own_leg():
    xs = np.arange(40) * C
    h = np.tile(100.0 + 0.12 * xs, (40, 1))  # a slope the road climbs at 12 % ...
    h[:, 15:25] += 8.0  # ... and a hump across it: consecutive vertices differ by 3 m
    comp = comp_of(h)
    x = np.linspace(100.0, 900.0, 33)
    pts = np.column_stack([x, np.full(len(x), 500.0)])
    lk = link(pts, 100.0 + 0.12 * x, "mountain")
    earthworks(comp, SimpleNamespace(links=[lk]))
    ground = sample_bilinear(comp.h, pts[:, 1] / C, pts[:, 0] / C)
    assert (ground - lk["road_h"] <= 0.31).all()


def test_settle_decks_bridges_deep_gaps_and_covers_buried_designed_roads():
    comp = comp_of(np.full((40, 40), 100.0))
    x = np.linspace(100.0, 900.0, 33)
    pts = np.column_stack([x, np.full(len(x), 500.0)])
    high = np.full(len(x), 100.0)
    high[10:15] = 100.0 + layout.BRIDGE_GAP_M + 5.0  # a gap no fill closes
    low = np.full(len(x), 100.0)
    low[20:23] = 100.0 - layout.PORTAL_BURY_M - 3.0
    real = link(pts, high.copy(), "real")
    net = SimpleNamespace(links=[link(pts, high, "mountain"), link(pts, low, "spur"), real])
    rep = settle_decks(comp, net)
    m, s = net.links[0]["cls"], net.links[1]["cls"]
    assert (m[9:16] == roads.VIADUCT).all() and m[8] == roads.ROAD and m[16] == roads.ROAD
    assert (s[20:23] == roads.GALLERY).all() and net.links[1]["galleries"][0]["kind"] == "cover"
    assert (real["cls"] == roads.ROAD).all()
    assert rep["bridges"] == 1 and rep["gallery_vertices"] == 3


def test_node_levels_cut_only_the_uphill_nodes_of_a_cross_slope():
    h = np.array([10.0, 10.0, 30.0, 30.0])
    w = np.full(4, 0.25)
    cut = bake_node_levels(h, w, 15.0, -1.0)
    assert np.allclose(cut, [10.0, 10.0, 20.0, 20.0], atol=1e-6)  # bilinear 15, downhill kept
    fill = bake_node_levels(h, w, 25.0, 1.0)
    assert np.allclose(fill, [20.0, 20.0, 30.0, 30.0], atol=1e-6)  # uphill kept


def bake_node_levels(h: np.ndarray, w: np.ndarray, level: float, sign: float) -> np.ndarray:
    """node_levels on four nodes 0..3 of a flat height array."""
    from tools.bake.collage.bake import node_levels

    return node_levels(h, np.arange(4), w, level, sign)


def test_a_road_on_a_cross_slope_is_cut_to_a_bench_not_a_trench():
    zs = np.arange(40) * C
    h = np.tile((200.0 + 0.7 * zs)[:, None], (1, 40))  # a 0.7 slope rising towards +z
    comp = comp_of(h)
    x = np.linspace(100.0, 900.0, 33)
    upper = np.column_stack([x, np.full(len(x), 512.5)])  # between two node rows
    lower = np.column_stack([x, np.full(len(x), 437.5)])  # 75 m downhill: a stacked leg
    ground = 200.0 + 0.7 * np.array([512.5, 437.5])
    net = SimpleNamespace(
        links=[link(upper, np.full(len(x), ground[0]), "mountain"),
               link(lower, np.full(len(x), ground[1] - 3.0), "mountain")]
    )  # fmt: skip
    before = comp.h.copy()
    earthworks(comp, net)
    for lk in net.links:
        g = sample_bilinear(comp.h, lk["pts"][:, 1] / C, lk["pts"][:, 0] / C)
        # the lower road sits in a shallow cut (0.3 m under the deck), not a trench; the
        # upper one keeps its ground
        assert np.abs(g - lk["road_h"]).max() <= 0.31
    # only the uphill node row of the lower road is cut, the downhill one keeps its height
    on = slice(5, 35)  # the columns along the roads
    assert (comp.h[17, on] == before[17, on]).all() and (comp.h[18, on] < before[18, on] - 5).all()


def test_bench_offsets_move_a_road_off_its_viaduct_onto_the_slope_beside_it():
    zs = np.arange(60) * C
    h = np.tile((200.0 + 0.6 * zs)[:, None], (1, 60)).astype(np.float32)
    ter = roads.Terrain(h, np.arange(60) * C, zs, [])
    x = np.linspace(200.0, 1200.0, 41)
    p = np.column_stack([x, np.full(len(x), 700.0)])
    r = np.full(len(x), 200.0 + 0.6 * 700.0 + 15.0)  # 15 m over the slope: 25 m uphill
    off = roads.bench_offsets(p, r, ter)
    mid = off[15:26]
    assert np.allclose(mid[:, 0], 0.0, atol=1e-6)
    assert np.allclose(mid[:, 1], 25.0, atol=0.5)  # onto the slope at road height
    assert off[0].tolist() == [0.0, 0.0] and off[-1].tolist() == [0.0, 0.0]
    step = np.hypot(*np.diff(off, axis=0).T)
    assert step.max() <= layout.BENCH_SHEAR * 25.0 + 1e-6
