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
