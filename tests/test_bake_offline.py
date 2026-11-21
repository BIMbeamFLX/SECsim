"""Offline tests of the download layer and the whole pipeline with a mocked transport."""

import io
import json
from pathlib import Path

import httpx
import numpy as np
import pytest
from PIL import Image

from tools.bake import osm, terrain
from tools.bake.bake import BakeConfig, filter_locations, run
from tools.bake.geo import BBox, Projection

BBOX = BBox(-16.92, 32.65, -16.91, 32.66)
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


def fixture_elements() -> list[dict]:
    """Return a tiny OSM world: coast with land in the north, a house, a road, a park."""
    house = [(0, -200), (12, -200), (12, -190), (0, -190), (0, -200)]
    park = [(-300, -300), (-200, -300), (-200, -250), (-300, -250), (-300, -300)]
    lon, lat = PROJ.to_lonlat(20.0, -100.0)
    return [
        {
            "type": "way",
            "id": 1,
            "tags": {"natural": "coastline"},
            "geometry": geom([(-900, 100), (0, 120), (900, 100)]),
        },
        {"type": "way", "id": 2, "tags": {"building": "house"}, "geometry": geom(house)},
        {
            "type": "way",
            "id": 3,
            "tags": {"highway": "residential", "name": "Rua"},
            "geometry": geom([(-900, -150), (900, -150)]),
        },
        {"type": "way", "id": 4, "tags": {"leisure": "park"}, "geometry": geom(park)},
        {"type": "node", "id": 5, "lon": lon, "lat": lat, "tags": {"natural": "tree"}},
        {
            "type": "node",
            "id": 6,
            "lon": lon,
            "lat": lat,
            "tags": {"name": "Sé", "historic": "church"},
        },
    ]


@pytest.fixture(autouse=True)
def no_pause(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(osm, "PAUSE_BETWEEN_REQUESTS_S", 0.0)


def test_fetch_tile_downloads_once_then_uses_cache(tmp_path: Path):
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(200, content=tile_png(123.5))

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        first = terrain.fetch_tile(client, 14, 7421, 6616, tmp_path)
        second = terrain.fetch_tile(client, 14, 7421, 6616, tmp_path)
    assert calls == ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/7421/6616.png"]
    assert np.all(first == 123.5) and np.array_equal(first, second)
    assert (tmp_path / "terrarium" / "14" / "7421" / "6616.png").exists()


def test_fetch_overpass_falls_back_and_caches(tmp_path: Path):
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.host)
        if request.url.host == "a.invalid":
            return httpx.Response(504)
        if request.url.host == "b.invalid":
            return httpx.Response(200, json={"elements": [], "remark": "runtime error: timeout"})
        return httpx.Response(200, json={"elements": [{"type": "node", "id": 1}]})

    endpoints = [f"https://{h}.invalid/api" for h in "abc"]
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        first = osm.fetch_overpass(client, "query", tmp_path, endpoints)
        second = osm.fetch_overpass(client, "query", tmp_path, endpoints)
    assert first == second == [{"type": "node", "id": 1}]
    assert calls == ["a.invalid", "b.invalid", "c.invalid"]


def test_fetch_overpass_reports_all_failures(tmp_path: Path):
    transport = httpx.MockTransport(lambda request: httpx.Response(429))
    with httpx.Client(transport=transport) as client, pytest.raises(RuntimeError) as error:
        osm.fetch_overpass(client, "query", tmp_path, ["https://a.invalid/api"])
    assert "a.invalid" in str(error.value) and "429" in str(error.value)
    assert not list(tmp_path.rglob("*.json"))


def test_queries_cover_the_bbox_and_all_layers():
    queries = osm.build_queries(BBOX)
    assert set(queries) == {"buildings", "roads", "features", "pois"}
    assert all("(32.65,-16.92,32.66,-16.91)" in q for q in queries.values())
    assert '"natural"' in queries["features"] and "pier|breakwater|groyne" in queries["features"]


def test_run_writes_all_contract_files(tmp_path: Path):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "s3.amazonaws.com":
            return httpx.Response(200, content=tile_png(40.0))
        return httpx.Response(200, json={"elements": fixture_elements()})

    locations = tmp_path / "locations.json"
    place = {"nr": 2, "name": "Coworking", "lat": 32.657, "lon": -16.915, "purpose": "Base"}
    locations.write_text(json.dumps({"places": [place]}), encoding="utf-8")
    out = tmp_path / "world"
    config = BakeConfig(BBOX, out, tmp_path / "cache", locations, cell_m=10.0, zoom=12)
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        meta = run(config, client)

    names = ("meta", "buildings", "roads", "features", "locations")
    files = {n: json.loads((out / f"{n}.json").read_text(encoding="utf-8")) for n in names}
    assert files["meta"] == meta and meta["version"] == 1
    cols, rows = meta["grid"]["cols"], meta["grid"]["rows"]
    raw = np.fromfile(out / "height.u16", dtype="<u2").reshape(rows, cols)
    cover = np.fromfile(out / "landcover.u8", dtype=np.uint8).reshape(rows, cols)
    height = terrain.decode_height(raw)
    assert meta["terrain"]["coast_method"] == "osm_coastline"
    assert height[0, 0] == pytest.approx(40.0) and cover[0, 0] != 1
    assert height[-1, 0] < 0.0 and cover[-1, 0] == 1
    assert height[cover != 1].min() >= 0.5 and height[cover == 1].max() < 0.0
    assert 0.2 < meta["stats"]["sea_share"] < 0.5
    assert [b["id"] for b in files["buildings"]["buildings"]] == ["w2"]
    assert files["buildings"]["buildings"][0]["height_m"] == 6.5
    road = files["roads"]["roads"][0]
    assert road["width_m"] == 6.0 and abs(road["points"][0][0]) == pytest.approx(
        meta["size_m"]["x"] / 2, abs=0.01
    )
    assert files["features"]["trees"] == [[20.0, -100.0]]
    assert files["features"]["pois"][0]["name"] == "Sé"
    assert files["locations"]["locations"][0]["ground_m"] == pytest.approx(40.0)
    assert {s["name"] for s in meta["sources"]} >= {"OpenStreetMap"}


def test_run_falls_back_to_height_threshold_without_coastline(tmp_path: Path):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "s3.amazonaws.com":
            return httpx.Response(200, content=tile_png(40.0))
        return httpx.Response(200, json={"elements": []})

    locations = tmp_path / "locations.json"
    locations.write_text('{"places": []}', encoding="utf-8")
    config = BakeConfig(
        BBOX, tmp_path / "world", tmp_path / "cache", locations, cell_m=20.0, zoom=12
    )
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        meta = run(config, client)
    assert meta["terrain"]["coast_method"] == "height_threshold_fallback"
    assert meta["stats"]["sea_share"] == 0.0


def test_filter_locations_reads_the_old_german_keys() -> None:
    """Copies of data/locations.json with "orte" and "zweck" still bake."""
    bbox = BBox(west=-16.94, south=32.63, east=-16.89, north=32.684)
    place = {"nr": 2, "name": "Coworking", "lat": 32.657, "lon": -16.915}
    proj = Projection(-16.915, 32.657)
    old = filter_locations({"orte": [place | {"zweck": "Base"}]}, bbox, proj)
    new = filter_locations({"places": [place | {"purpose": "Base"}]}, bbox, proj)
    assert old == new
    assert new[0]["purpose"] == "Base"
