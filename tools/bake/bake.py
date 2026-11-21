"""Bake pipeline: download, convert and write the world files of the data contract."""

from __future__ import annotations

import json
import logging
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx
import numpy as np
from shapely.geometry import Polygon, box

from . import coast, grade, harbour, landcover, osm, terrain, vector
from .geo import BBox, Grid, Projection, make_grid
from .rules import LANDCOVER_CLASSES, landcover_class

log = logging.getLogger(__name__)

USER_AGENT = "secsim-bake/0.1"
FORMAT_VERSION = 1
FORMAT_REVISION = 2
ROADMASK_FILE = "roadmask.u8"
FALLBACK_LAND_THRESHOLD_M = 0.5
SOURCES: list[dict[str, str]] = [
    {
        "name": "OpenStreetMap",
        "license": "ODbL 1.0",
        "attribution": "© OpenStreetMap contributors",
        "url": "https://www.openstreetmap.org/copyright",
    },
    {
        "name": "Terrain Tiles (Mapzen/Tilezen on AWS Open Data, Terrarium)",
        "license": "mixed open sources, see attribution document",
        "attribution": (
            "United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data "
            "courtesy of the U.S. Geological Survey. Full list: "
            "https://github.com/tilezen/joerd/blob/master/docs/attribution.md"
        ),
        "url": "https://registry.opendata.aws/terrain-tiles/",
    },
]


@dataclass(frozen=True)
class BakeConfig:
    """Settings of one bake run."""

    bbox: BBox
    out_dir: Path
    cache_dir: Path
    locations_file: Path
    cell_m: float = 8.0
    zoom: int = 14
    smooth_sigma_cells: float = 0.0
    grade_roads: bool = True
    grade_pads: bool = True


def filter_locations(source: dict[str, Any], bbox: BBox, proj: Projection) -> list[dict[str, Any]]:
    """Return the mission locations inside the bbox in the locations.json contract layout.

    Reads the English keys ("places", "purpose"); the former German keys ("orte", "zweck")
    still work as a fallback for old copies of data/locations.json.
    """
    result: list[dict[str, Any]] = []
    for place in source.get("places", source.get("orte", [])):
        if not bbox.contains(place["lon"], place["lat"]):
            continue
        x, z = proj.to_local(place["lon"], place["lat"])
        result.append(
            {
                "nr": place["nr"],
                "name": place["name"],
                "purpose": place.get("purpose", place.get("zweck", "")),
                "lat": place["lat"],
                "lon": place["lon"],
                "x": round(x, 2),
                "z": round(z, 2),
                "verified": False,
            }
        )
    return result


def build_land_mask(
    features: list[osm.Element], proj: Projection, grid: Grid, raw_height: np.ndarray
) -> tuple[np.ndarray, str]:
    """Return (land mask, method): from the OSM coastline, else from a height threshold."""
    coastlines = []
    for element in features:
        if element["type"] == "way" and (element.get("tags") or {}).get("natural") == "coastline":
            coastlines.append([(x, -z) for x, z in osm.element_line(element, proj)])
    half_x, half_z = grid.size_x / 2.0, grid.size_z / 2.0
    faces = coast.land_polygons(coastlines, (-half_x, -half_z, half_x, half_z))
    if not faces:
        log.warning("coastline unusable (%d ways): falling back to height", len(coastlines))
        return raw_height > FALLBACK_LAND_THRESHOLD_M, "height_threshold_fallback"
    local = [
        Polygon(
            [(x, -y) for x, y in face.exterior.coords],
            [[(x, -y) for x, y in ring.coords] for ring in face.interiors],
        )
        for face in faces
    ]
    return landcover.rasterize_polygons(local, grid), "osm_coastline"


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    path.write_text(text, encoding="utf-8", newline="\n")
    log.info("wrote %s (%d bytes)", path, path.stat().st_size)


def _download(
    config: BakeConfig, client: httpx.Client
) -> tuple[np.ndarray, int, int, dict[str, list[osm.Element]]]:
    mosaic, tile_x0, tile_y0 = terrain.load_mosaic(
        client, config.bbox, config.zoom, config.cache_dir
    )
    elements = {
        name: osm.fetch_overpass(client, query, config.cache_dir)
        for name, query in osm.build_queries(config.bbox).items()
    }
    return mosaic, tile_x0, tile_y0, elements


def run(config: BakeConfig, client: httpx.Client | None = None) -> dict[str, Any]:
    """Run the whole bake and return the content of meta.json."""
    bbox = config.bbox
    proj = Projection(*bbox.origin)
    grid = make_grid(bbox, config.cell_m)
    frame = box(-grid.size_x / 2.0, -grid.size_z / 2.0, grid.size_x / 2.0, grid.size_z / 2.0)
    log.info("grid %d x %d, cell %.3f x %.3f m", grid.cols, grid.rows, grid.cell_x, grid.cell_z)

    if client is None:
        headers = {"User-Agent": USER_AGENT}
        with httpx.Client(headers=headers, timeout=60.0, follow_redirects=True) as own:
            mosaic, tile_x0, tile_y0, elements = _download(config, own)
    else:
        mosaic, tile_x0, tile_y0, elements = _download(config, client)

    raw = terrain.resample_to_grid(mosaic, tile_x0, tile_y0, config.zoom, grid, proj)
    land, coast_method = build_land_mask(elements["features"], proj, grid, raw)
    land = harbour.fill_sea_specks(land, harbour.HarbourConfig().min_sea_nodes)
    smooth = terrain.gaussian_smooth(raw, config.smooth_sigma_cells)
    natural = coast.apply_sea(smooth, land, grid.cell_x, grid.cell_z)
    slope = terrain.slope_degrees(np.where(land, natural, coast.LAND_MIN_HEIGHT_M), *_cells(grid))

    buildings, building_stats = vector.build_buildings(elements["buildings"], proj, frame)
    roads, road_areas, road_stats = vector.build_roads(elements["roads"], proj, frame)
    features, feature_stats = vector.build_features(
        elements["features"], elements["pois"], proj, frame
    )
    features["areas"].extend(road_areas)
    feature_stats["areas"] = len(features["areas"])

    height, road_weight, grading = natural, np.zeros(natural.shape, dtype=np.float32), None
    if config.grade_roads:
        grade_config = grade.GradeConfig(pads=config.grade_pads)
        height, road_weight, grading = grade.grade_terrain(
            grid, natural, land, roads, buildings, grade_config
        )
        grading["crossfall_before"] = grade.crossfall(grid, natural, roads)
        grading["crossfall_after"] = grade.crossfall(grid, height, roads)
        log.info("crossfall before %s", grading["crossfall_before"])
        log.info("crossfall after %s", grading["crossfall_after"])
        height, grading["harbour"] = harbour.grade_harbour(grid, height, land, features["piers"])
        log.info("harbour %s", grading["harbour"])

    by_class: dict[int, list[Polygon]] = defaultdict(list)
    for element in elements["features"]:
        class_id = landcover_class(element.get("tags") or {})
        if class_id is not None:
            by_class[class_id].extend(osm.element_polygons(element, proj))
    footprints = [Polygon(b["ring"], b.get("holes")) for b in buildings]
    cover, cover_stats = landcover.build_landcover(grid, by_class, footprints, land, natural, slope)

    source = json.loads(config.locations_file.read_text(encoding="utf-8"))
    locations = filter_locations(source, bbox, proj)
    for place in locations:
        place["ground_m"] = round(grid.sample(height, place["x"], place["z"]), 1)

    out = config.out_dir
    out.mkdir(parents=True, exist_ok=True)
    terrain.encode_height(height).tofile(out / "height.u16")
    cover.tofile(out / "landcover.u8")
    np.round(road_weight * 255.0).astype(np.uint8).tofile(out / ROADMASK_FILE)
    _write_json(out / "buildings.json", {"buildings": buildings})
    _write_json(out / "roads.json", {"roads": roads})
    _write_json(out / "features.json", features)
    _write_json(out / "locations.json", {"locations": locations})

    class_share = {
        LANDCOVER_CLASSES[i]: round(float((cover == i).mean()), 4) for i in LANDCOVER_CLASSES
    }
    lon0, lat0 = bbox.origin
    meta: dict[str, Any] = {
        "version": FORMAT_VERSION,
        "revision": FORMAT_REVISION,
        "bbox": bbox.as_dict(),
        "origin": {"lon": lon0, "lat": lat0},
        "size_m": {"x": round(grid.size_x, 3), "z": round(grid.size_z, 3)},
        "grid": {
            "cols": grid.cols,
            "rows": grid.rows,
            "cell_x_m": grid.cell_x,
            "cell_z_m": grid.cell_z,
        },
        "height": {
            "file": "height.u16",
            "scale_m": terrain.HEIGHT_SCALE_M,
            "offset_m": terrain.HEIGHT_OFFSET_M,
        },
        "landcover": {
            "file": "landcover.u8",
            "classes": {str(k): v for k, v in LANDCOVER_CLASSES.items()},
        },
        "roadmask": {"file": ROADMASK_FILE, "scale": 1.0 / 255.0},
        "sea_level_m": 0,
        "generated_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "sources": SOURCES,
        "terrain": {
            "tile_zoom": config.zoom,
            "smooth_sigma_cells": config.smooth_sigma_cells,
            "coast_method": coast_method,
            "seabed": "invented: depth = 0.5 m + 0.10 * distance to land, capped at 60 m",
            "grading": grading,
        },
        "assumptions": [
            "Seabed is invented, not bathymetry.",
            "Building heights with height_source 'default' are assumed from kind and footprint.",
            "Building heights with height_source 'levels' use 3.0 m per level plus 1.0 m.",
            "Road widths without width or lanes tag use a table per highway class.",
            "Landcover outside OSM areas is assumed: slope > 40 deg rock, within 20 m of a "
            "building urban, below 300 m scrub, above forest.",
            "Trees from natural=tree_row are placed every 8 m along the row.",
            "Ground is graded along roads (level cross-section, smoothed profile, batter) and "
            "moderately under buildings; cuts and fills are invented, not surveyed.",
        ],
        "stats": {
            "height_min_m": round(float(height.min()), 1),
            "height_max_m": round(float(height.max()), 1),
            "sea_share": round(float((~land).mean()), 4),
            "landcover_share": class_share,
            "landcover_rules": dict(cover_stats),
            "buildings": dict(building_stats),
            "roads": dict(road_stats),
            "features": dict(feature_stats),
            "locations": len(locations),
        },
    }
    _write_json(out / "meta.json", meta)
    return meta


def _cells(grid: Grid) -> tuple[float, float]:
    return grid.cell_x, grid.cell_z
