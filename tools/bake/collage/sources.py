"""OSM inputs of the collage bake (Overpass, cached in .cache/overpass) and their parsing.

Fetching and parsing are separate, so tests feed elements without network.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx
import numpy as np

from .. import osm
from ..geo import BBox, Projection
from .layout import REAL_BBOX, S_IN
from .real import Patch

log = logging.getLogger(__name__)
Element = dict[str, Any]
ROAD_KINDS = ("motorway", "trunk", "primary", "secondary", "tertiary")
ROAD_RANK = {"motorway": 0, "trunk": 0, "primary": 1, "secondary": 2, "tertiary": 3}
PR1_RELATION = 2235102  # PR1 Vereda do Areeiro, Arieiro - Ruivo
COVER_PAD_M = 2 * S_IN  # OSM areas and buildings are read this far around each core


def roads_query() -> str:
    """Overpass query: main roads of the whole island (same text as the prototype, cached)."""
    w, s, e, n = REAL_BBOX
    b = f"{s},{w},{n},{e}"
    kinds = "|".join(ROAD_KINDS)
    return f'[out:json][timeout:180];way["highway"~"^({kinds})$"]({b});out tags geom;'


def pr1_query() -> str:
    """Overpass query: the member ways of the PR1 relation."""
    return f"[out:json][timeout:90];relation({PR1_RELATION});way(r);out geom;"


def aerialway_query() -> str:
    """Overpass query: aerialways of the island (cable car stations)."""
    return '[out:json][timeout:90];way["aerialway"](32.615,-17.30,32.89,-16.63);out tags geom;'


def patch_bbox(p: Patch, proj: Projection, pad_m: float = COVER_PAD_M) -> BBox:
    """Real lon/lat bbox of a core plus pad_m."""
    x0, z0, x1, z1 = p.real
    w, n = proj.to_lonlat(x0 - pad_m, z0 - pad_m)
    e, s = proj.to_lonlat(x1 + pad_m, z1 + pad_m)
    return BBox(w, s, e, n)


def _box(b: BBox) -> str:
    return f"{b.south:.5f},{b.west:.5f},{b.north:.5f},{b.east:.5f}"


def buildings_query(boxes: list[BBox]) -> str:
    """Overpass query: centroids of all buildings in the boxes."""
    parts = "".join(f'way["building"]({_box(b)});' for b in boxes)
    return f"[out:json][timeout:{osm.OVERPASS_TIMEOUT_S}];({parts});out ids center qt;"


def cover_query(boxes: list[BBox]) -> str:
    """Overpass query: landuse and natural areas in the boxes, with geometry."""
    parts = "".join(
        f'way["landuse"]({_box(b)});relation["landuse"]({_box(b)});'
        f'way["natural"]({_box(b)});relation["natural"]({_box(b)});'
        for b in boxes
    )
    return f"[out:json][timeout:{osm.OVERPASS_TIMEOUT_S}];({parts});out body geom;"


@dataclass
class Road:
    """A real road way in real local metres."""

    osm_id: int
    kind: str
    ref: str
    tunnel: bool
    bridge: bool
    pts: np.ndarray


@dataclass
class OsmInputs:
    """Everything the collage reads from OSM, in real local metres."""

    roads: list[Road] = field(default_factory=list)
    pr1: list[tuple[bool, np.ndarray]] = field(default_factory=list)  # (tunnel, pts)
    cable_stations: dict[str, tuple[float, float]] = field(default_factory=dict)
    cable_line: np.ndarray | None = None
    buildings: np.ndarray = field(default_factory=lambda: np.zeros((0, 2)))  # centroids x, z
    cover: list[Element] = field(default_factory=list)


def _xz(geometry: list[dict[str, float]], proj: Projection) -> np.ndarray:
    lon = np.array([p["lon"] for p in geometry if p])
    lat = np.array([p["lat"] for p in geometry if p])
    x, z = proj.to_local(lon, lat)
    return np.round(np.stack([x, z], 1), 1)


def parse_roads(elements: list[Element], proj: Projection) -> list[Road]:
    """Main road ways with geometry, rounded to 0.1 m."""
    out = []
    for e in elements:
        g = e.get("geometry")
        if not g:
            continue
        t = e.get("tags", {})
        if t.get("highway") not in ROAD_RANK:
            continue
        out.append(
            Road(
                int(e["id"]),
                t["highway"],
                t.get("ref", ""),
                t.get("tunnel", "no") != "no",
                t.get("bridge", "no") != "no",
                _xz(g, proj),
            )
        )
    return out


def parse_pr1(elements: list[Element], proj: Projection) -> list[tuple[bool, np.ndarray]]:
    """PR1 member ways as (tunnel, points)."""
    out = []
    for e in elements:
        if e.get("geometry"):
            out.append((e.get("tags", {}).get("tunnel", "no") != "no", _xz(e["geometry"], proj)))
    return out


def parse_aerialways(
    elements: list[Element], proj: Projection
) -> tuple[dict[str, tuple[float, float]], np.ndarray | None]:
    """Cable-car stations by name (first node) and the Funchal gondola line."""
    stations: dict[str, tuple[float, float]] = {}
    line = None
    for e in elements:
        t = e.get("tags", {})
        g = e.get("geometry")
        if not g:
            continue
        pts = _xz(g, proj)
        name = t.get("name") or ""
        if t.get("aerialway") == "station" and name and name not in stations:
            stations[name] = (float(pts[0, 0]), float(pts[0, 1]))
        if t.get("aerialway") == "gondola" and "Funchal" in name and line is None:
            line = pts
    return stations, line


def parse_centroids(elements: list[Element], proj: Projection) -> np.ndarray:
    """Building centroids (x, z) in real local metres, one per OSM id."""
    seen: dict[int, tuple[float, float]] = {}
    for e in elements:
        c = e.get("center")
        if c:
            seen[int(e["id"])] = proj.to_local(c["lon"], c["lat"])
    if not seen:
        return np.zeros((0, 2))
    return np.array([seen[k] for k in sorted(seen)], dtype=np.float64)


def fetch_inputs(
    client: httpx.Client, cache_dir: Path, proj: Projection, patches: list[Patch]
) -> OsmInputs:
    """Fetch (or read from the cache) every OSM input of the collage."""
    boxes = [patch_bbox(p, proj) for p in patches]
    inputs = OsmInputs()
    inputs.roads = parse_roads(osm.fetch_overpass(client, roads_query(), cache_dir), proj)
    inputs.pr1 = parse_pr1(osm.fetch_overpass(client, pr1_query(), cache_dir), proj)
    stations, line = parse_aerialways(
        osm.fetch_overpass(client, aerialway_query(), cache_dir), proj
    )
    inputs.cable_stations, inputs.cable_line = stations, line
    inputs.buildings = parse_centroids(
        osm.fetch_overpass(client, buildings_query(boxes), cache_dir), proj
    )
    inputs.cover = osm.fetch_overpass(client, cover_query(boxes), cache_dir)
    log.info(
        "osm: %d roads, %d pr1 ways, %d stations, %d buildings, %d areas",
        len(inputs.roads),
        len(inputs.pr1),
        len(stations),
        len(inputs.buildings),
        len(inputs.cover),
    )
    return inputs
