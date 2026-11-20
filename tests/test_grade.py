"""Tests of the terrain grading: road benches, profiles, junctions, pads and the sea."""

import json
from pathlib import Path

import httpx
import numpy as np
import pytest

from tests.test_bake_offline import BBOX, fixture_elements, tile_png
from tools.bake import grade, osm, terrain
from tools.bake.bake import ROADMASK_FILE, BakeConfig, run
from tools.bake.geo import Grid

GRID = Grid(cols=101, rows=101, size_x=400.0, size_z=400.0)


def hillside(slope: float = 0.3) -> np.ndarray:
    """Return a plane rising towards the north: 100 m at z = 0, slope as a ratio."""
    zz = np.repeat(GRID.node_z()[:, None], GRID.cols, axis=1)
    return (100.0 - slope * zz).astype(np.float32)


def road(points: list[list[float]], kind: str = "residential", **extra: object) -> dict:
    """Build a road record of the data contract."""
    base = {"id": "w1", "kind": kind, "width_m": 6.0, "bridge": False, "tunnel": False}
    return {**base, "points": points, **extra}


def all_land() -> np.ndarray:
    return np.ones((GRID.rows, GRID.cols), dtype=bool)


def test_contour_road_gets_a_level_cross_section():
    roads = [road([[-180.0, 2.0], [180.0, 2.0]])]
    natural = hillside()
    graded, weight, stats = grade.grade_roads(GRID, natural, all_land(), roads, grade.GradeConfig())
    before = grade.crossfall(GRID, natural, roads, 50)
    after = grade.crossfall(GRID, graded, roads, 50)
    assert before["mean"] == pytest.approx(0.3, abs=0.01)
    assert after["max"] < 0.01
    assert weight.max() == pytest.approx(1.0)
    assert stats["nodes_changed"] > 0
    x = np.array([0.0])
    centre = grade.height_on_triangles(GRID, graded, x, np.array([2.0]))[0]
    assert centre == pytest.approx(100.0 - 0.3 * 2.0, abs=0.05)


def test_ground_far_from_the_road_is_untouched():
    roads = [road([[-180.0, 2.0], [180.0, 2.0]])]
    natural = hillside()
    graded, weight, _ = grade.grade_roads(GRID, natural, all_land(), roads, grade.GradeConfig())
    far = np.abs(GRID.node_z()) > 40.0
    assert np.array_equal(graded[far], natural[far])
    assert weight[far].max() == 0.0


def test_batter_is_not_steeper_than_configured():
    roads = [road([[-180.0, 2.0], [180.0, 2.0]])]
    config = grade.GradeConfig(batter_ratio=1.5)
    graded, _, _ = grade.grade_roads(GRID, hillside(), all_land(), roads, config)
    column = graded[:, GRID.cols // 2].astype(np.float64)
    steepest = np.abs(np.diff(column)).max() / GRID.cell_z
    assert steepest < 1.2


def test_profile_smoothing_removes_a_bump_and_keeps_the_grade():
    natural = hillside(0.0)
    xx = np.repeat(GRID.node_x()[None, :], GRID.rows, axis=0)
    natural = (natural + 0.05 * xx + 3.0 * np.exp(-((xx / 6.0) ** 2))).astype(np.float32)
    roads = [road([[-180.0, 0.0], [180.0, 0.0]])]
    graph = grade.build_graph(roads)
    start = grade.sample_grid(GRID, natural.astype(np.float64), graph.x, graph.z)
    smooth = grade.smooth_profile(graph, start)
    line = 100.0 + 0.05 * graph.x
    assert np.abs(start - line).max() > 2.5
    assert np.abs(smooth - line).max() < 1.3
    inner = np.abs(graph.x) < 100.0
    assert np.abs(np.diff(smooth[inner]) / np.diff(graph.x[inner])).max() < 0.12


def test_ways_share_their_junction_vertex():
    main = road([[-100.0, 0.0], [0.0, 0.0], [100.0, 0.0]])
    side = road([[0.0, 0.0], [0.0, -100.0]], id="w2")
    graph = grade.build_graph([main, side])
    at_origin = np.flatnonzero((np.abs(graph.x) < 1e-6) & (np.abs(graph.z) < 1e-6))
    assert at_origin.size == 1
    joined = int(((graph.edge_a == at_origin[0]) | (graph.edge_b == at_origin[0])).sum())
    assert joined == 3


def test_side_road_stays_level_across_the_through_road():
    main = road([[-100.0, 0.0], [0.0, 0.0], [100.0, 0.0]])
    side = road([[0.0, 0.0], [0.0, -100.0]], id="w2")
    graph = grade.build_graph([main, side])
    pin, blend = grade.junction_pins(graph)
    origin = int(np.flatnonzero((np.abs(graph.x) < 1e-6) & (np.abs(graph.z) < 1e-6))[0])
    pinned = np.flatnonzero(pin == origin)
    assert pinned.size > 0
    assert np.all(np.abs(graph.x[pinned]) < 1e-6) and graph.z[pinned].min() >= -4.6
    assert blend.any() and not blend[np.abs(graph.z) < 1e-6].any()
    natural = hillside()
    start = grade.sample_grid(GRID, natural.astype(np.float64), graph.x, graph.z)
    smooth = grade.smooth_profile(graph, start)
    assert np.allclose(smooth[pinned], smooth[origin])


def test_bridges_and_tunnels_are_left_alone():
    natural = hillside()
    for flag in ("bridge", "tunnel"):
        roads = [road([[-180.0, 2.0], [180.0, 2.0]], **{flag: True})]
        graded, weight, _ = grade.grade_roads(GRID, natural, all_land(), roads, grade.GradeConfig())
        assert np.array_equal(graded, natural)
        assert weight.max() == 0.0


def test_footpaths_are_graded_only_lightly():
    natural = hillside()
    config = grade.GradeConfig()
    street, _, _ = grade.grade_roads(
        GRID, natural, all_land(), [road([[-180.0, 2.0], [180.0, 2.0]])], config
    )
    path = [road([[-180.0, 2.0], [180.0, 2.0]], kind="footway", width_m=2.0)]
    light, weight, _ = grade.grade_roads(GRID, natural, all_land(), path, config)
    assert weight.max() == pytest.approx(0.5)
    assert 0.0 < np.abs(light - natural).max() < 0.6 * np.abs(street - natural).max()


def test_higher_class_wins_where_roads_overlap():
    natural = hillside()
    low = road([[-180.0, 6.0], [180.0, 6.0]], kind="service", width_m=4.0)
    high = road([[-180.0, 0.0], [180.0, 0.0]], kind="primary", width_m=9.0, id="w2")
    graded, _, _ = grade.grade_roads(GRID, natural, all_land(), [low, high], grade.GradeConfig())
    after = grade.crossfall(GRID, graded, [high], 50)
    assert after["max"] < 0.01


def test_sea_nodes_never_change_and_land_stays_above_water():
    natural = hillside(0.02) - 100.0
    land = natural > 0.5
    natural = np.where(land, natural, -5.0).astype(np.float32)
    roads = [road([[-150.0, -180.0], [150.0, 180.0]])]
    buildings = [{"ring": [[-20.0, -40.0], [0.0, -40.0], [0.0, -20.0], [-20.0, -20.0]]}]
    graded, weight, _ = grade.grade_terrain(GRID, natural, land, roads, buildings)
    assert np.array_equal(graded[~land], natural[~land])
    assert graded[land].min() >= 0.5
    assert weight[~land].max() == 0.0
    assert np.isfinite(graded).all()


def test_pad_levels_the_ground_under_a_building_moderately():
    natural = hillside(0.2)
    ring = [[-10.0, -70.0], [10.0, -70.0], [10.0, -50.0], [-10.0, -50.0]]
    road_weight = np.zeros(natural.shape, dtype=np.float32)
    config = grade.GradeConfig()
    graded, stats = grade.grade_pads(
        GRID, natural, all_land(), road_weight, [{"ring": ring}], config
    )
    inside = (np.abs(GRID.node_x())[None, :] < 9.0) & (np.abs(GRID.node_z() + 60.0)[:, None] < 9.0)
    assert np.ptp(natural[inside]) == pytest.approx(3.2, abs=0.1)
    assert np.ptp(graded[inside]) < 0.5 * np.ptp(natural[inside])
    assert np.abs(graded - natural).max() <= config.pad_max_change_m
    assert stats["buildings"] == 1 and stats["nodes_changed"] > 0
    far = np.abs(GRID.node_z() + 60.0) > 30.0
    assert np.array_equal(graded[far], natural[far])


def test_pad_spares_the_road():
    natural = hillside(0.2)
    ring = [[-10.0, -70.0], [10.0, -70.0], [10.0, -50.0], [-10.0, -50.0]]
    road_weight = np.ones(natural.shape, dtype=np.float32)
    graded, _ = grade.grade_pads(
        GRID, natural, all_land(), road_weight, [{"ring": ring}], grade.GradeConfig()
    )
    assert np.array_equal(graded, natural)


def test_run_writes_graded_height_and_roadmask(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(osm, "PAUSE_BETWEEN_REQUESTS_S", 0.0)

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "s3.amazonaws.com":
            return httpx.Response(200, content=tile_png(40.0))
        return httpx.Response(200, json={"elements": fixture_elements()})

    locations = tmp_path / "locations.json"
    locations.write_text('{"places": []}', encoding="utf-8")
    out = tmp_path / "world"
    config = BakeConfig(BBOX, out, tmp_path / "cache", locations, cell_m=10.0, zoom=12)
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        meta = run(config, client)
    cols, rows = meta["grid"]["cols"], meta["grid"]["rows"]
    mask = np.fromfile(out / ROADMASK_FILE, dtype=np.uint8).reshape(rows, cols)
    cover = np.fromfile(out / "landcover.u8", dtype=np.uint8).reshape(rows, cols)
    height = terrain.decode_height(np.fromfile(out / "height.u16", dtype="<u2"))
    assert meta["version"] == 1 and meta["revision"] == 2
    assert meta["roadmask"] == {"file": ROADMASK_FILE, "scale": 1.0 / 255.0}
    assert mask.max() == 255 and mask[cover == 1].max() == 0
    assert meta["terrain"]["grading"]["roads"]["vertices"] > 0
    assert height.reshape(rows, cols)[cover != 1].min() >= 0.5
    assert json.loads((out / "meta.json").read_text(encoding="utf-8")) == meta

    plain = BakeConfig(
        BBOX,
        tmp_path / "plain",
        tmp_path / "cache",
        locations,
        cell_m=10.0,
        zoom=12,
        grade_roads=False,
    )
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        meta = run(plain, client)
    assert meta["terrain"]["grading"] is None
    assert np.fromfile(tmp_path / "plain" / ROADMASK_FILE, dtype=np.uint8).max() == 0
