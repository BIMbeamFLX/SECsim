"""Overpass download with cache and conversion of OSM elements to local geometry."""

from __future__ import annotations

import hashlib
import json
import logging
import time
from collections.abc import Sequence
from pathlib import Path
from typing import Any

import httpx
from shapely.geometry import LineString, Polygon
from shapely.ops import polygonize, unary_union

from .geo import BBox, Projection

log = logging.getLogger(__name__)

Element = dict[str, Any]
OVERPASS_ENDPOINTS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
)
OVERPASS_TIMEOUT_S = 180
PAUSE_BETWEEN_REQUESTS_S = 3.0


def build_queries(bbox: BBox) -> dict[str, str]:
    """Return the named Overpass QL queries for one bbox."""
    b = f"{bbox.south},{bbox.west},{bbox.north},{bbox.east}"
    head = f"[out:json][timeout:{OVERPASS_TIMEOUT_S}];"
    return {
        "buildings": f'{head}(way["building"]({b});relation["building"]({b}););out body geom;',
        "roads": f'{head}way["highway"]({b});out body geom;',
        "features": (
            f"{head}("
            f'way["landuse"]({b});relation["landuse"]({b});'
            f'way["natural"]({b});relation["natural"]({b});'
            f'way["leisure"]({b});relation["leisure"]({b});'
            f'way["water"]({b});relation["water"]({b});'
            f'way["waterway"]({b});relation["waterway"="riverbank"]({b});'
            f'way["man_made"~"^(pier|breakwater|groyne)$"]({b});'
            f'node["natural"="tree"]({b});'
            ");out body geom;"
        ),
        "pois": (
            f"{head}("
            f'nwr["name"]["amenity"]({b});nwr["name"]["tourism"]({b});'
            f'nwr["name"]["historic"]({b});'
            ");out tags center;"
        ),
    }


def fetch_overpass(
    client: httpx.Client,
    query: str,
    cache_dir: Path,
    endpoints: Sequence[str] = OVERPASS_ENDPOINTS,
) -> list[Element]:
    """Return the elements of an Overpass query, from cache or the first working endpoint."""
    key = hashlib.sha1(query.encode("utf-8")).hexdigest()[:16]
    path = cache_dir / "overpass" / f"{key}.json"
    if path.exists():
        log.info("overpass cache hit %s", path.name)
        return json.loads(path.read_text(encoding="utf-8"))["elements"]
    errors: list[str] = []
    for endpoint in endpoints:
        log.info("overpass request to %s", endpoint)
        try:
            response = client.post(endpoint, data={"data": query}, timeout=OVERPASS_TIMEOUT_S + 30)
            response.raise_for_status()
            payload = response.json()
            if "elements" not in payload:
                raise ValueError("response has no elements")
            if payload.get("remark"):
                raise ValueError(f"overpass remark: {payload['remark']}")
        except (httpx.HTTPError, ValueError) as exc:
            errors.append(f"{endpoint}: {type(exc).__name__}: {exc}")
            log.warning("overpass failed: %s", errors[-1])
            time.sleep(PAUSE_BETWEEN_REQUESTS_S)
            continue
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(payload), encoding="utf-8")
        time.sleep(PAUSE_BETWEEN_REQUESTS_S)
        return payload["elements"]
    raise RuntimeError("all Overpass endpoints failed: " + " | ".join(errors))


def element_id(element: Element) -> str:
    """Return a stable id such as "w123" or "r45" for an OSM element."""
    return f"{element['type'][0]}{element['id']}"


def local_coords(
    geometry: Sequence[dict[str, float]], proj: Projection
) -> list[tuple[float, float]]:
    """Project an Overpass geometry list ({lat, lon}) to local (x, z) metres."""
    return [proj.to_local(p["lon"], p["lat"]) for p in geometry if p is not None]


def element_line(element: Element, proj: Projection) -> list[tuple[float, float]]:
    """Return the local polyline of a way element, empty if it has no geometry."""
    return local_coords(element.get("geometry") or [], proj)


def _is_closed(coords: Sequence[tuple[float, float]]) -> bool:
    return len(coords) >= 4 and coords[0] == coords[-1]


def _rings_to_polygons(lines: list[list[tuple[float, float]]]) -> list[Polygon]:
    usable = [LineString(c) for c in lines if len(c) >= 2]
    if not usable:
        return []
    return [p for p in polygonize(unary_union(usable)) if p.area > 0.0]


def element_polygons(element: Element, proj: Projection) -> list[Polygon]:
    """Return the local polygons of a closed way or a multipolygon relation."""
    if element["type"] == "way":
        coords = element_line(element, proj)
        return [Polygon(coords)] if _is_closed(coords) else []
    if element["type"] != "relation":
        return []
    outers: list[list[tuple[float, float]]] = []
    inners: list[list[tuple[float, float]]] = []
    for member in element.get("members", []):
        if member.get("type") != "way" or not member.get("geometry"):
            continue
        coords = local_coords(member["geometry"], proj)
        (inners if member.get("role") == "inner" else outers).append(coords)
    result: list[Polygon] = []
    inner_polygons = _rings_to_polygons(inners)
    for outer in _rings_to_polygons(outers):
        holes = [i.exterior.coords for i in inner_polygons if outer.contains(i)]
        result.append(Polygon(outer.exterior.coords, holes))
    return result
