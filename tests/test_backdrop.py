"""Offline tests of the backdrop bake (mocked tile transport, no network)."""

import io
import json
from pathlib import Path

import httpx
import numpy as np
import pytest
from PIL import Image

from tools.bake import backdrop, terrain
from tools.bake.geo import DEFAULT_BBOX, BBox, Projection

ORIGIN = BBox(*DEFAULT_BBOX).origin
PROJ = Projection(*ORIGIN)
SMALL_BBOX = BBox(-17.0, 32.6, -16.8, 32.75)


def tile_png(height_m: float) -> bytes:
    """Encode a constant-height Terrarium tile."""
    value = round((height_m + 32768.0) * 256.0)
    rgb = np.empty((256, 256, 3), dtype=np.uint8)
    rgb[..., 0], rgb[..., 1], rgb[..., 2] = value >> 16, (value >> 8) & 255, value & 255
    buffer = io.BytesIO()
    Image.fromarray(rgb).save(buffer, format="PNG")
    return buffer.getvalue()


def mock_client(heights_by_tile_x: dict[int, float], default_m: float) -> httpx.Client:
    """Return a client whose tiles are flat, the height chosen by tile column."""

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["user-agent"] == "secsim-bake/0.1"
        x = int(request.url.path.split("/")[-2])
        return httpx.Response(200, content=tile_png(heights_by_tile_x.get(x, default_m)))

    return httpx.Client(
        transport=httpx.MockTransport(handler), headers={"User-Agent": backdrop.USER_AGENT}
    )


def test_grid_covers_bbox_on_cell_multiples():
    grid = backdrop.make_backdrop_grid(BBox(*backdrop.BACKDROP_BBOX), PROJ, 80.0)
    west, north = PROJ.to_local(-17.30, 32.90)
    east, south = PROJ.to_local(-16.45, 32.38)
    assert grid.x0_m % 80.0 == 0.0 and grid.z0_m % 80.0 == 0.0
    assert grid.x0_m <= west < grid.x0_m + 80.0
    assert grid.z0_m <= north < grid.z0_m + 80.0
    assert grid.node_x()[-1] >= east and grid.node_z()[-1] >= south
    assert (grid.cols, grid.rows) == (998, 720)


def test_grid_contains_origin_node():
    grid = backdrop.make_backdrop_grid(SMALL_BBOX, PROJ, 80.0)
    row, col = grid.node_of(0.0, 0.0)
    assert grid.node_x()[col] == 0.0 and grid.node_z()[row] == 0.0
    assert grid.node_of(-1e9, 1e9) == (grid.rows - 1, 0)


def test_resample_follows_linear_surface():
    zoom = 11
    grid = backdrop.make_backdrop_grid(SMALL_BBOX, PROJ, 80.0)
    x0, x1, y0, y1 = terrain.tile_range(SMALL_BBOX, zoom)
    height, width = (y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256
    mosaic = np.tile(np.arange(width, dtype=np.float32) + 0.5, (height, 1))
    out = backdrop.resample_mosaic(mosaic, x0, y0, zoom, grid, PROJ)
    lon, _ = PROJ.to_lonlat(grid.node_x(), np.zeros(grid.cols))
    expected = terrain.lonlat_to_pixel(lon, np.full(grid.cols, 32.7), zoom)[0] - x0 * 256
    assert out.shape == (grid.rows, grid.cols)
    assert np.allclose(out[5], expected, atol=0.01)


def test_run_writes_contract_files(tmp_path: Path):
    zoom = 11
    x0, x1, _, _ = terrain.tile_range(SMALL_BBOX, zoom)
    assert x1 > x0
    out = tmp_path / "world"
    out.mkdir()
    (out / "meta.json").write_text(json.dumps({"origin": {"lon": ORIGIN[0], "lat": ORIGIN[1]}}))
    with mock_client({x1: 1200.0}, default_m=-3000.0) as client:
        meta = backdrop.run(out, tmp_path / "cache", SMALL_BBOX, 80.0, zoom, client)

    assert json.loads((out / "backdrop.json").read_text(encoding="utf-8")) == meta
    grid = meta["grid"]
    raw = np.frombuffer((out / "backdrop.u16").read_bytes(), dtype="<u2")
    assert raw.size == grid["cols"] * grid["rows"]
    height = terrain.decode_height(raw).reshape(grid["rows"], grid["cols"])
    assert height[0, 0] == pytest.approx(-100.0)
    assert height[0, -1] == pytest.approx(1200.0, abs=0.05)
    assert meta["origin"] == {"lon": ORIGIN[0], "lat": ORIGIN[1]}
    assert meta["height"] == {"file": "backdrop.u16", "scale_m": 0.1, "offset_m": -100.0}
    assert meta["stats"]["height_min_m"] == -100.0
    assert meta["stats"]["height_max_m"] == 1200.0
    assert 0.0 < meta["stats"]["land_share"] < 1.0
    assert meta["stats"]["highest"]["x"] > 0.0
    assert all("Terrain" in source["name"] for source in meta["sources"])
    assert len(meta["sources"]) == 1


def test_run_uses_cache_on_second_run(tmp_path: Path):
    with mock_client({}, default_m=50.0) as client:
        backdrop.run(tmp_path, tmp_path / "cache", SMALL_BBOX, 200.0, 11, client)

    def refuse(request: httpx.Request) -> httpx.Response:
        raise AssertionError(f"unexpected download {request.url}")

    with httpx.Client(transport=httpx.MockTransport(refuse)) as offline:
        meta = backdrop.run(tmp_path, tmp_path / "cache", SMALL_BBOX, 200.0, 11, offline)
    assert meta["stats"]["height_max_m"] == 50.0


def test_read_origin_falls_back_to_default_bbox(tmp_path: Path):
    assert backdrop.read_origin(tmp_path) == ORIGIN


def test_remove_sea_artefacts_keeps_coast_drops_streaks():
    height = np.zeros((9, 9), dtype=np.float32)
    height[4, 0] = 40.0
    height[4, 1:] = 1.5
    height[0, 8] = 2.0
    out = backdrop.remove_sea_artefacts(height, core_m=5.0, reach_cells=2)
    assert out[4, 0] == 40.0
    assert out[4, 1] == 1.5 and out[4, 2] == 1.5
    assert out[4, 3] == 0.0 and out[4, 8] == 0.0
    assert out[0, 8] == 0.0
    below = backdrop.remove_sea_artefacts(np.full((3, 3), -7.0, dtype=np.float32))
    assert (below == -7.0).all()


BAY = BBox(*DEFAULT_BBOX)


def test_town_grid_surrounds_the_bay():
    grid = backdrop.make_town_grid(BAY, PROJ, reach_m=1000.0, cell_m=32.0)
    west, north = PROJ.to_local(BAY.west, BAY.north)
    east, south = PROJ.to_local(BAY.east, BAY.south)
    assert grid.x0_m % 32.0 == 0.0 and grid.z0_m % 32.0 == 0.0
    assert grid.x0_m <= west - 1000.0 < grid.x0_m + 32.0
    assert grid.z0_m <= north - 1000.0 < grid.z0_m + 32.0
    assert grid.x0_m + grid.cols * 32.0 >= east + 1000.0
    assert grid.z0_m + grid.rows * 32.0 >= south + 1000.0
    box = backdrop.town_bbox(grid, PROJ)
    assert box.west < BAY.west and box.north > BAY.north
    assert 'way["building"]' in backdrop.town_query(box)
    assert "out ids center" in backdrop.town_query(box)


def test_rasterize_counts_centroids_per_cell():
    grid = backdrop.TownGrid(cols=4, rows=3, cell_m=32.0, x0_m=-64.0, z0_m=-32.0)

    def at(x: float, z: float) -> dict:
        lon, lat = PROJ.to_lonlat(x, z)
        return {"type": "way", "id": 1, "center": {"lon": lon, "lat": lat}}

    elements = [at(-60.0, -30.0), at(-50.0, -20.0), at(40.0, 50.0), at(500.0, 0.0), {"id": 2}]
    counts = backdrop.rasterize_centres(elements, PROJ, grid)
    assert counts.shape == (3, 4) and counts.dtype == np.uint8
    assert counts[0, 0] == 2 and counts[2, 3] == 1
    assert counts.sum() == 3
    many = backdrop.rasterize_centres([at(1.0, 1.0)] * 300, PROJ, grid)
    assert many.max() == 255


def test_run_with_town_writes_the_raster(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr("tools.bake.osm.time.sleep", lambda _seconds: None)
    out = tmp_path / "world"
    out.mkdir()
    meta_in = {"origin": {"lon": ORIGIN[0], "lat": ORIGIN[1]}, "bbox": BAY.as_dict()}
    (out / "meta.json").write_text(json.dumps(meta_in))
    centre = {"lon": BAY.west - 0.01, "lat": ORIGIN[1]}
    queries: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["user-agent"] == "secsim-bake/0.1"
        if request.method == "POST":
            queries.append(request.content.decode())
            elements = [{"id": k, "center": centre} for k in range(5)]
            return httpx.Response(200, json={"elements": elements})
        return httpx.Response(200, content=tile_png(120.0))

    client = httpx.Client(
        transport=httpx.MockTransport(handler), headers={"User-Agent": backdrop.USER_AGENT}
    )
    with client:
        meta = backdrop.run(out, tmp_path / "cache", SMALL_BBOX, 200.0, 11, client, town=True)
    assert len(queries) == 8 * backdrop.TOWN_QUERY_SPLIT**2
    town = meta["town"]
    assert town["file"] == "backdrop-town.u8" and town["buildings"] == 5
    raw = np.frombuffer((out / "backdrop-town.u8").read_bytes(), dtype=np.uint8)
    assert raw.size == town["cols"] * town["rows"]
    assert raw.max() == 5 and raw.sum() == 5
    assert any("OpenStreetMap" in source["name"] for source in meta["sources"])


def test_town_is_skipped_without_a_baked_bay(tmp_path: Path):
    with mock_client({}, default_m=50.0) as client:
        meta = backdrop.run(tmp_path, tmp_path / "cache", SMALL_BBOX, 200.0, 11, client, town=True)
    assert "town" not in meta
    assert not (tmp_path / "backdrop-town.u8").exists()


def test_ring_boxes_tile_the_surroundings_without_the_bay():
    outer = BBox(-17.1, 32.5, -16.7, 32.8)
    boxes = backdrop.ring_boxes(outer, BAY, 2)
    assert len(boxes) == 32
    assert min(b.west for b in boxes) == outer.west
    assert max(b.north for b in boxes) == pytest.approx(outer.north)
    area = sum((b.east - b.west) * (b.north - b.south) for b in boxes)
    whole = (outer.east - outer.west) * (outer.north - outer.south)
    bay = (BAY.east - BAY.west) * (BAY.north - BAY.south)
    assert area == pytest.approx(whole - bay)
    lon, lat = BAY.origin
    assert not any(b.west < lon < b.east and b.south < lat < b.north for b in boxes)


def town_world(tmp_path: Path) -> Path:
    """Create a world folder whose meta.json carries the bay bbox."""
    out = tmp_path / "world"
    out.mkdir()
    meta_in = {"origin": {"lon": ORIGIN[0], "lat": ORIGIN[1]}, "bbox": BAY.as_dict()}
    (out / "meta.json").write_text(json.dumps(meta_in))
    return out


def test_town_retries_busy_boxes_and_gives_up(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    sleeps: list[float] = []
    monkeypatch.setattr("tools.bake.backdrop.time.sleep", sleeps.append)

    def backoffs() -> list[float]:
        """Return the pauses between attempts, without the pauses between requests."""
        return [s for s in sleeps if s >= backdrop.TOWN_BACKOFF_S]

    out = town_world(tmp_path)
    busy = {"left": 20}

    def handler(request: httpx.Request) -> httpx.Response:
        if busy["left"] > 0:
            busy["left"] -= 1
            return httpx.Response(502, text="at capacity")
        return httpx.Response(200, json={"elements": []})

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        town = backdrop.bake_town(out, tmp_path / "cache", PROJ, client)
    assert town is not None and town["buildings"] == 0
    assert backoffs() == [backdrop.TOWN_BACKOFF_S]

    def refuse(request: httpx.Request) -> httpx.Response:
        return httpx.Response(502, text="at capacity")

    sleeps.clear()
    (out / backdrop.TOWN_FILE).unlink()
    with httpx.Client(transport=httpx.MockTransport(refuse)) as client:
        assert backdrop.bake_town(out, tmp_path / "empty-cache", PROJ, client) is None
    assert len(backoffs()) == backdrop.TOWN_ATTEMPTS - 1
    assert backoffs()[-1] == backdrop.TOWN_BACKOFF_S * 2 ** (backdrop.TOWN_ATTEMPTS - 2)
    assert not (out / backdrop.TOWN_FILE).exists()
