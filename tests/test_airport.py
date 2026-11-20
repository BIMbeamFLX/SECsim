"""Tests of the airport patch bake: aeroway parsing, runway profile, deck, columns, placement."""

import io
import json
import math
from pathlib import Path

import httpx
import numpy as np
import pytest
from PIL import Image
from shapely.geometry import Polygon

from tools.bake import airport, osm
from tools.bake.geo import BBox, Grid, Projection

BBOX = BBox(-16.80, 32.68, -16.78, 32.70)
PROJ = Projection(*BBOX.origin)


def tile_png(height_m: float) -> bytes:
    """Encode a constant-height Terrarium tile."""
    value = round((height_m + 32768.0) * 256.0)
    rgb = np.empty((256, 256, 3), dtype=np.uint8)
    rgb[..., 0], rgb[..., 1], rgb[..., 2] = value >> 16, (value >> 8) & 255, value & 255
    buffer = io.BytesIO()
    Image.fromarray(rgb).save(buffer, format="PNG")
    return buffer.getvalue()


def geom(points_m: list[tuple[float, float]]) -> list[dict[str, float]]:
    """Build an Overpass geometry list from local (x, z) metres."""
    return [dict(zip(("lon", "lat"), PROJ.to_lonlat(x, z), strict=True)) for x, z in points_m]


def runway_elements() -> list[dict]:
    """A runway from south-west to north-east whose last part is a bridge over the shore."""
    deck = [(150, -150), (420, -420), (370, -470), (100, -200), (150, -150)]
    return [
        {
            "type": "way",
            "id": 1,
            "tags": {"aeroway": "runway", "ref": "05/23", "width": "45"},
            "geometry": geom([(-500, 500), (100, -100)]),
        },
        {
            "type": "way",
            "id": 2,
            "tags": {"aeroway": "runway", "ref": "05/23", "bridge": "yes"},
            "geometry": geom([(100, -100), (400, -400)]),
        },
        {
            "type": "way",
            "id": 3,
            "tags": {"aeroway": "taxiway", "width": "23"},
            "geometry": geom([(-300, 300), (-300, 200)]),
        },
        {"type": "way", "id": 4, "tags": {"man_made": "bridge"}, "geometry": geom(deck)},
        {
            "type": "way",
            "id": 5,
            "tags": {"aeroway": "terminal", "name": "T", "height": "12 m"},
            "geometry": geom([(-200, 0), (-150, 0), (-150, 40), (-200, 40), (-200, 0)]),
        },
        {
            "type": "node",
            "id": 6,
            "lon": PROJ.to_lonlat(300.0, -300.0)[0],
            "lat": PROJ.to_lonlat(300.0, -300.0)[1],
            "tags": {"aeroway": "threshold", "ref": "23"},
        },
    ]


def test_query_asks_for_aeroways_and_bridges():
    query = airport.build_query(BBOX)
    assert '"aeroway"' in query and '"man_made"="bridge"' in query
    assert "(32.68,-16.8,32.7,-16.78)" in query


def test_parse_sorts_elements_and_reads_tags():
    aero = airport.parse_aeroways(runway_elements(), PROJ)
    assert len(aero.runways) == 2 and [r["bridge"] for r in aero.runways] == [False, True]
    assert aero.runways[0]["width_m"] == 45.0 and aero.runways[1]["width_m"] == 45.0
    assert aero.taxiways[0]["width_m"] == 23.0
    assert aero.terminals[0]["height_m"] == 12.0 and aero.terminals[0]["name"] == "T"
    assert aero.thresholds[0]["ref"] == "23"
    assert len(aero.bridges) == 1


def test_axis_points_north_east_and_reports_heading():
    aero = airport.parse_aeroways(runway_elements(), PROJ)
    axis = airport.runway_axis(aero.runways)
    assert axis.start[0] < axis.end[0] and axis.start[1] > axis.end[1]
    assert axis.length == pytest.approx(math.hypot(900, 900), rel=1e-3)
    assert axis.heading_deg == pytest.approx(45.0, abs=0.2)
    s, d = axis.station(*axis.point(300.0, 12.0))
    assert s == pytest.approx(300.0) and d == pytest.approx(12.0)
    # Left of a north-east heading is north-west: smaller x, smaller z (north is -z).
    x, z = axis.point(0.0, 10.0)
    assert x < axis.start[0] and z < axis.start[1]


def test_bridge_ranges_merge_touching_parts():
    aero = airport.parse_aeroways(runway_elements(), PROJ)
    axis = airport.runway_axis(aero.runways)
    ranges = airport.bridge_ranges(aero.runways, axis)
    assert len(ranges) == 1
    lo, hi = ranges[0]
    assert lo == pytest.approx(math.hypot(600, 600), abs=1.0)
    assert hi == pytest.approx(axis.length, abs=1.0)


def test_limit_grade_caps_every_step():
    out = airport.limit_grade(np.array([0.0, 10.0, 0.0, 0.0]), 25.0, 0.012)
    assert np.all(np.abs(np.diff(out)) <= 25.0 * 0.012 + 1e-9)


def test_profile_holds_level_over_the_bridge():
    axis = airport.Axis((0.0, 0.0), (1000.0, 0.0))

    def ground(x: float, z: float) -> float:
        # Natural ground rises 2 % along the land part; the bridge part reads lower.
        return 0.02 * x if x < 600 else 3.0

    profile = airport.runway_profile(axis, ground, [(600.0, 1000.0)], step_m=25, sigma_m=50)
    stations = np.arange(len(profile)) * 25.0
    on_deck = profile[stations > 650]
    assert np.ptp(on_deck) < 1e-6
    assert np.all(np.abs(np.diff(profile)) <= 25 * airport.MAX_GRADE + 1e-9)
    assert profile[-1] > 5.0


def test_deck_outline_needs_a_bridged_carrier():
    aero = airport.parse_aeroways(runway_elements(), PROJ)
    road_bridge = Polygon([(-400, -400), (-300, -400), (-300, -300), (-400, -300)])
    small = Polygon([(200, -195), (210, -205), (200, -215), (190, -205)])
    aero.bridges = [road_bridge, small]
    assert airport.deck_outline(aero) is None
    big = Polygon([(100, -60), (460, -420), (360, -520), (0, -160)])
    aero.bridges = [road_bridge, small, big]
    deck = airport.deck_outline(aero)
    assert deck is not None and deck.area == pytest.approx(big.area)


def test_carve_keeps_ground_below_the_deck_and_leaves_the_sea():
    grid = Grid(cols=41, rows=41, size_x=400.0, size_z=400.0)
    xx, zz = np.meshgrid(grid.node_x(), grid.node_z())
    height = np.full(xx.shape, 50.0, dtype=np.float32)
    sea = zz > 150
    height[sea] = -5.0
    deck = Polygon([(-100, -100), (100, -100), (100, 100), (-100, 100)])
    out, changed = airport.carve_under_deck(height, sea, grid, deck, lambda x, z: 0 * x + 55.0)
    inside = (np.abs(xx) < 90) & (np.abs(zz) < 90)
    assert changed > 0
    assert out[inside].max() <= 55.0 - airport.DECK_CLEARANCE_M + 1e-4
    assert np.all(out[sea] == -5.0)
    assert np.all(out[(np.abs(xx) > 150) & ~sea] == 50.0)


def test_level_pavement_flattens_under_the_runway_with_a_batter():
    grid = Grid(cols=61, rows=61, size_x=600.0, size_z=600.0)
    xx, zz = np.meshgrid(grid.node_x(), grid.node_z())
    height = (20.0 + 0.1 * zz).astype(np.float32)
    sea = np.zeros(xx.shape, dtype=bool)
    strip = Polygon([(-200, -20), (200, -20), (200, 20), (-200, 20)])
    out, changed = airport.level_pavement(height, sea, grid, strip, lambda x, z: 0 * x + 30.0, None)
    on = (np.abs(xx) < 190) & (np.abs(zz) < 15)
    far = np.abs(zz) > 20 + airport.PAVEMENT_BATTER_M + 5
    assert changed > 0
    assert np.allclose(out[on], 30.0 - airport.PAVEMENT_DROP_M, atol=1e-4)
    assert np.allclose(out[far], height[far])


def test_pillars_sit_inside_the_deck_on_a_grid():
    axis = airport.Axis((0.0, 0.0), (1000.0, 0.0))
    deck = Polygon([(500, -90), (1000, -90), (1000, 90), (500, 90)])
    pillars = airport.plan_pillars(deck, axis, lambda x, z: 60.0, lambda x, z: 5.0)
    inner = deck.buffer(-airport.PILLAR_EDGE_M)
    # 10 rows of 50 m along; across, 8 of the 20 m lines keep 4 m from the edge.
    assert len(pillars) == 10 * 8
    for x, z, bottom, top in pillars:
        assert inner.contains(Polygon([(x - 0.1, z), (x + 0.1, z), (x, z + 0.1)]))
        assert bottom == 5.0 and top == 60.0 - airport.DECK_THICKNESS_M
    assert airport.plan_pillars(deck, axis, lambda x, z: 60.0, lambda x, z: 58.0) == []


def test_bay_placement_maps_points_exactly():
    bay = {"origin": {"lon": -16.915, "lat": 32.657}}
    origin = (-16.775, 32.696)
    placement = airport.bay_placement(bay, origin)
    local = Projection(*origin)
    bay_proj = Projection(-16.915, 32.657)
    for x, z in [(0.0, 0.0), (1500.0, -1200.0), (-1800.0, 1700.0)]:
        lon, lat = local.to_lonlat(x, z)
        bx, bz = bay_proj.to_local(lon, lat)
        mx = placement["scale_x"] * x + placement["offset_m"]["x"]
        mz = z + placement["offset_m"]["z"]
        assert mx == pytest.approx(bx, abs=0.01) and mz == pytest.approx(bz, abs=0.01)


@pytest.fixture(autouse=True)
def no_pause(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(osm, "PAUSE_BETWEEN_REQUESTS_S", 0.0)


def test_build_airport_writes_contract_and_airport_json(tmp_path: Path):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "s3.amazonaws.com":
            return httpx.Response(200, content=tile_png(40.0))
        body = request.read().decode("utf-8")
        if "aeroway" in body:
            elements = runway_elements()
            elements[3]["geometry"] = geom(
                [(100, -60), (460, -420), (360, -520), (0, -160), (100, -60)]
            )
            return httpx.Response(200, json={"elements": elements})
        return httpx.Response(200, json={"elements": []})

    locations = tmp_path / "locations.json"
    locations.write_text('{"places": []}', encoding="utf-8")
    config = airport.AirportConfig(
        out_dir=tmp_path / "world-airport",
        cache_dir=tmp_path / "cache",
        bay_meta=tmp_path / "unused.json",
        locations_file=locations,
        bbox=BBOX,
        cell_m=10.0,
        zoom=12,
    )
    bay = {"origin": {"lon": -16.915, "lat": 32.657}}
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        result = airport.build_airport(config, client, bay)

    out = config.out_dir
    written = json.loads((out / "airport.json").read_text(encoding="utf-8"))
    meta = json.loads((out / "meta.json").read_text(encoding="utf-8"))
    assert written == result and meta["airport"] == "airport.json"
    assert meta["placement"] == result["placement"]
    assert result["runway"]["heading_deg"] == pytest.approx(45.0, abs=0.5)
    assert result["deck"] is not None and result["stats"]["pillars"] > 0
    assert result["runway"]["thresholds"][0]["ref"] == "23"
    heights = np.array(result["runway"]["profile"]["heights_m"])
    assert np.all(np.abs(heights - 40.0) < 1.0)
    for name in ("height.u16", "landcover.u8", "roads.json", "buildings.json"):
        assert (out / name).exists()
