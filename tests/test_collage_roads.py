"""Offline tests of the collage road network: clipping, profiles, tunnels, galleries, JSON."""

import numpy as np
import pytest

from tools.bake.collage import bake, layout, roads, sources
from tools.bake.collage.real import place_patches
from tools.bake.geo import Projection

PROJ = Projection(*layout.ORIGIN)
C = layout.CELL_M


def flat_terrain(h: np.ndarray, x0: float = 0.0, z0: float = 0.0) -> roads.Terrain:
    xs = x0 + np.arange(h.shape[1]) * C
    zs = z0 + np.arange(h.shape[0]) * C
    return roads.Terrain(h.astype(np.float32), xs, zs, [])


def straight(x0: float, x1: float, z: float) -> np.ndarray:
    n = int((x1 - x0) / C) + 1
    return np.column_stack([np.linspace(x0, x1, n), np.full(n, z)])


def test_clip_polyline_keeps_inside_pieces():
    pts = np.array([[-10.0, 5.0], [5.0, 5.0], [5.0, 20.0], [5.0, 8.0], [20.0, 8.0]])
    pieces = roads.clip_polyline(pts, (0, 0, 10, 10))
    assert len(pieces) == 2
    assert pieces[0][0].tolist() == [0.0, 5.0] and pieces[0][-1].tolist() == [5.0, 10.0]
    assert pieces[1][-1].tolist() == [10.0, 8.0]


def test_grade_limit_holds_ends_and_grade():
    r = np.concatenate([np.zeros(40), np.full(40, 60.0)])
    out = roads.grade_limit(r, 25.0, 0.06, 0.0, 60.0)
    assert out[0] == 0.0 and out[-1] == 60.0
    assert np.abs(np.diff(out)).max() <= 0.06 * 25.0 + 1e-9


def test_merge_short_keeps_galleries():
    cls = np.array([0] * 5 + [1] * 2 + [0] * 5 + [3] * 2 + [0] * 5)
    out = roads.merge_short(cls.copy(), 25.0)
    assert (out[5:7] == 0).all() and (out[12:14] == 3).all()
    assert roads.runs(np.array([0, 1, 1, 0, 1], bool)) == [(1, 3), (4, 5)]


def test_long_bore_becomes_a_chain_within_three_km():
    # a 9 km plateau 300 m high: the expressway at 6 m runs through it
    h = np.full((40, 400), 300.0)
    h[:, :8] = 6.0
    h[:, -8:] = 6.0
    ter = flat_terrain(h, 0.0, -500.0)
    p = straight(100.0, 9800.0, 0.0)
    prof = roads.Profiler(ter, [roads.Piece("x", 0, False, False, "", p[:3])])
    pr = prof.profile(p, layout.EXPRESSWAY_GRADE, "ring", (6.0, 6.0))
    assert pr.longest_enclosed_m <= layout.MAX_ENCLOSED_M
    bores = [(j - i) * C for i, j in roads.runs(pr.cls == roads.TUNNEL)]
    assert len(bores) >= 4 and max(bores) <= layout.MAX_TUNNEL_M
    assert any("notch_cut_m" in g for g in pr.galleries)  # no natural daylight in the plateau


def test_viaduct_over_a_valley_and_sea():
    h = np.full((40, 200), 120.0)
    h[:, 80:120] = 0.0  # a bay crossing at sea level
    ter = flat_terrain(h, 0.0, -500.0)
    p = straight(100.0, 4800.0, 0.0)
    prof = roads.Profiler(ter, [roads.Piece("x", 0, False, False, "", p[:3])])
    pr = prof.profile(p, layout.EXPRESSWAY_GRADE, "ring", (120.0, 120.0))
    mid = int(len(p) / 2)
    assert pr.cls[mid] == roads.VIADUCT
    assert np.abs(np.diff(pr.road_h)).max() <= layout.EXPRESSWAY_GRADE * C + 1e-6


def test_find_tunnels_and_sections():
    p = straight(0.0, 1000.0, 0.0)
    cls = np.zeros(len(p), int)
    cls[10:30] = roads.TUNNEL
    lk = {"label": "t", "kind": "ring", "cls": cls, "pts": p}
    ter = flat_terrain(np.zeros((4, 60)), 0.0, -50.0)
    t = roads.find_tunnels([lk], ter)
    assert len(t) == 1 and t[0]["length_m"] == 500
    assert t[0]["portal_a"] == [250.0, 0.0] and t[0]["portal_b"] == [750.0, 0.0]
    secs = roads.link_sections(lk)
    assert [s["type"] for s in secs] == ["road", "tunnel", "road"]
    assert (secs[1]["from"], secs[1]["to"]) == (10, 29) and secs[2]["from"] == 30


def test_junctions_move_with_their_patch():
    patches = place_patches(layout.PATCHES, PROJ)
    j = roads.junction_points(patches)
    sm = next(p for p in patches if p.name == "summit")
    assert j["arieiro"] == (-1392 + sm.dx, -8400 + sm.dz)
    assert j["pargo"] == (-12500.0, -4200.0)
    ring = layout.LINKS[: layout.N_RING]
    assert all(a.b == b.a for a, b in zip(ring, ring[1:] + ring[:1], strict=True))


def test_roads_query_text_is_stable_for_the_cache():
    q = sources.roads_query()
    assert q == (
        '[out:json][timeout:180];way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"]'
        "(32.615,-17.3,32.89,-16.63);out tags geom;"
    )


def test_parse_inputs_without_network():
    geom = [{"lat": 32.657, "lon": -16.915}, {"lat": 32.658, "lon": -16.914}]
    els = [
        {"id": 1, "tags": {"highway": "primary", "ref": "VR1", "tunnel": "yes"}, "geometry": geom},
        {"id": 2, "tags": {"highway": "footway"}, "geometry": geom},
    ]
    rds = sources.parse_roads(els, PROJ)
    assert len(rds) == 1 and rds[0].tunnel and rds[0].pts[0].tolist() == [0.0, 0.0]
    st, line = sources.parse_aerialways(
        [{"id": 3, "tags": {"aerialway": "station", "name": "Monte"}, "geometry": geom},
         {"id": 4, "tags": {"aerialway": "gondola", "name": "Teleferico do Funchal"},
          "geometry": geom}],
        PROJ,
    )  # fmt: skip
    assert st["Monte"] == (0.0, 0.0) and line is not None and len(line) == 2
    c = sources.parse_centroids(
        [{"id": 9, "center": {"lat": 32.657, "lon": -16.915}}, {"id": 9, "center": geom[1]}], PROJ
    )
    assert c.shape == (1, 2)


def test_roads_json_shape():
    p = straight(0.0, 100.0, 0.0)
    lk = {
        "label": "x", "kind": "ring", "a": "a", "b": "b", "station": None, "length_m": 100,
        "drive_m": 100, "tunnel_m": 0, "viaduct_m": 0, "gallery_m": 50, "max_grade": 0.0,
        "longest_enclosed_m": 0, "seams": ["gallery"], "pts": p, "road_h": np.full(len(p), 7.0),
        "cls": np.array([0, 3, 3, 0, 0]),
        "galleries": [{"kind": "seam", "at": [25, 0], "i0": 1, "i1": 3, "open_side": True}],
    }  # fmt: skip
    net = roads.Network([lk], [], [], [], None, [], {"a": (0.0, 0.0)}, {"a": 7.0}, {})
    out = bake.roads_json(net)
    link = out["links"][0]
    assert link["points"][0] == [0.0, 0.0, 7.0] and link["section"] == [0, 3, 3, 0, 0]
    assert link["galleries"][0]["from"] == 1 and "i0" not in link["galleries"][0]
    assert out["section_types"]["3"] == "gallery"
    assert out["junctions"]["a"] == [0.0, 0.0, 7.0]


@pytest.mark.parametrize(
    ("win", "want"),
    [([1, 1, 1], "tunnel"), ([2, 2], "viaduct"), ([0, 3], "gallery"), ([1, 2], "mixed"),
     ([0, 1], "open")],
)  # fmt: skip
def test_seam_class(win, want):
    assert roads.seam_class(np.array(win)) == want


def test_real_link_profile_is_graded_and_bores_stay_under_ground():
    # a real road along a cliff top with a 120 m spike the A* line clips, and a short OSM tunnel
    h = np.full((40, 200), 60.0)
    h[:, 90:94] = 180.0
    h[:, 120:140] = 140.0
    ter = flat_terrain(h, 0.0, -500.0)
    p = straight(100.0, 4800.0, 0.0)
    tun = straight(3000.0, 3500.0, 0.0)
    pieces = [
        roads.Piece("x", 0, False, False, "", straight(0.0, 2990.0, 0.0)),
        roads.Piece("x", 0, True, False, "", tun),
        roads.Piece("x", 0, False, False, "", straight(3510.0, 4900.0, 0.0)),
    ]
    prof = roads.Profiler(ter, pieces).profile(p, layout.EXPRESSWAY_GRADE, "real", (60.0, 60.0))
    grade = np.abs(np.diff(prof.road_h)) / C
    assert grade.max() <= layout.REAL_GRADE + 1e-6
    cover = prof.ground - prof.road_h
    assert (cover[prof.cls == roads.TUNNEL] >= layout.MIN_TUNNEL_COVER_M).all()
    assert (prof.cls == roads.TUNNEL).any()


def test_cover_fix_turns_thin_bore_vertices_into_gallery_or_road():
    p = straight(0.0, 1000.0, 0.0)
    n = len(p)
    ground = np.full(n, 100.0)
    road = np.full(n, 80.0)
    road[10:13] = 98.5  # 1.5 m cover
    road[20:23] = 104.0  # above the ground
    cls = np.full(n, roads.TUNNEL)
    prof = roads.Profile(road, cls, ground, [None] * n, [], 0.06)
    ter = flat_terrain(np.full((10, 60), 100.0), 0.0, -100.0)
    roads.Profiler(ter, [roads.Piece("x", 0, False, False, "", p[:3])]).cover_fix(prof, p)
    assert (prof.cls[10:13] == roads.GALLERY).all() and (prof.cls[20:23] == roads.ROAD).all()
    assert any(g["kind"] == "cover" for g in prof.galleries)
    thin = (prof.cls == roads.TUNNEL) & (ground - road < layout.MIN_TUNNEL_COVER_M)
    assert not thin.any()


def test_hairpin_hints_mark_lines_steeper_than_the_limit():
    p = straight(0.0, 2000.0, 0.0)
    h = np.concatenate([np.zeros(30), np.linspace(0, 200, 21)[1:], np.full(31, 200.0)])
    hints = roads.hairpins(p, h[: len(p)], layout.MOUNTAIN_GRADE)
    assert len(hints) == 1
    assert hints[0]["grade"] > layout.MOUNTAIN_GRADE and hints[0]["drive_m"] >= 1600
    assert roads.hairpins(p, np.zeros(len(p)), layout.MOUNTAIN_GRADE) == []
