"""Buildings, roads and features: OSM elements to the JSON layers of the data contract."""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable, Sequence
from typing import Any

from shapely import make_valid
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.base import BaseGeometry

from .geo import Projection
from .osm import Element, element_id, element_line, element_polygons
from .rules import ROAD_SKIP_KINDS, building_height_m, building_kind, parse_length_m, road_width_m

Ring = list[list[float]]
MIN_BUILDING_AREA_M2 = 4.0
MIN_AREA_M2 = 10.0
MIN_LINE_LENGTH_M = 0.5
TREE_ROW_SPACING_M = 8.0
PIER_WIDTH_BY_KIND_M = {"pier": 4.0, "breakwater": 8.0, "groyne": 3.0}
WATERWAY_WIDTH_BY_KIND_M = {"river": 12.0, "canal": 8.0, "stream": 3.0, "drain": 1.5, "ditch": 1.0}
WATER_LEISURE = frozenset({"swimming_pool"})


def signed_area(ring: Sequence[Sequence[float]]) -> float:
    """Return the shoelace area of a ring in the (x, z) plane; sign encodes orientation."""
    total = 0.0
    for (x0, z0), (x1, z1) in zip(ring, [*ring[1:], ring[0]], strict=True):
        total += x0 * z1 - x1 * z0
    return total / 2.0


def is_ccw_from_above(ring: Sequence[Sequence[float]]) -> bool:
    """Return True if the ring runs counter-clockwise seen from above (+y looking down).

    With x = east and z = south this is the map view, so the (x, z) shoelace area is negative.
    """
    return signed_area(ring) < 0.0


def clean_ring(coords: Iterable[Sequence[float]], ccw: bool = True) -> Ring | None:
    """Round, deduplicate, unclose and orient a ring. None if fewer than 3 points remain."""
    ring: Ring = []
    for x, z in coords:
        point = [round(float(x), 2), round(float(z), 2)]
        if not ring or ring[-1] != point:
            ring.append(point)
    if len(ring) > 1 and ring[0] == ring[-1]:
        ring.pop()
    if len(ring) < 3 or signed_area(ring) == 0.0:
        return None
    if is_ccw_from_above(ring) != ccw:
        ring.reverse()
    return ring


def _polygons_of(geometry: BaseGeometry) -> list[Polygon]:
    if geometry.is_empty:
        return []
    if isinstance(geometry, Polygon):
        return [geometry]
    return [g for part in getattr(geometry, "geoms", []) for g in _polygons_of(part)]


def _lines_of(geometry: BaseGeometry) -> list[LineString]:
    if geometry.is_empty:
        return []
    if isinstance(geometry, LineString):
        return [geometry]
    return [g for part in getattr(geometry, "geoms", []) for g in _lines_of(part)]


def repair_polygon(polygon: Polygon, min_area_m2: float) -> list[Polygon]:
    """Return valid polygon parts with at least min_area_m2, empty if degenerate."""
    geometry = polygon if polygon.is_valid else make_valid(polygon)
    return [p for p in _polygons_of(geometry) if p.area >= min_area_m2]


def polygon_rings(polygon: Polygon) -> tuple[Ring, list[Ring]] | None:
    """Return (outer ring CCW from above, holes clockwise) or None if the outer ring is bad."""
    outer = clean_ring(polygon.exterior.coords, ccw=True)
    if outer is None:
        return None
    holes = [clean_ring(i.coords, ccw=False) for i in polygon.interiors]
    return outer, [h for h in holes if h is not None]


def build_buildings(
    elements: Iterable[Element], proj: Projection, frame: Polygon
) -> tuple[list[dict[str, Any]], Counter[str]]:
    """Convert OSM building elements to contract records. Returns (buildings, statistics)."""
    stats: Counter[str] = Counter()
    buildings: list[dict[str, Any]] = []
    for element in elements:
        tags = element.get("tags") or {}
        if "building" not in tags or tags["building"] == "no":
            continue
        raw = element_polygons(element, proj)
        parts = [p for polygon in raw for p in repair_polygon(polygon, MIN_BUILDING_AREA_M2)]
        if not parts:
            stats["discarded_degenerate"] += 1
            continue
        for index, part in enumerate(parts):
            if not frame.contains(part.representative_point()):
                stats["discarded_outside"] += 1
                continue
            rings = polygon_rings(part)
            if rings is None:
                stats["discarded_degenerate"] += 1
                continue
            height, source = building_height_m(tags, part.area)
            stats[f"height_{source}"] += 1
            record: dict[str, Any] = {
                "id": element_id(element) + (f"_{index}" if len(parts) > 1 else ""),
                "ring": rings[0],
                "height_m": height,
                "height_source": source,
                "kind": building_kind(tags),
            }
            if rings[1]:
                record["holes"] = rings[1]
            levels = tags.get("building:levels")
            if levels and levels.replace(".", "", 1).isdigit():
                record["levels"] = float(levels) if "." in levels else int(levels)
            for key, tag in (
                ("roof_shape", "roof:shape"),
                ("colour", "building:colour"),
                ("roof_colour", "roof:colour"),
                ("name", "name"),
            ):
                if tags.get(tag):
                    record[key] = tags[tag]
            buildings.append(record)
    stats["kept"] = len(buildings)
    return buildings, stats


def _round_points(coords: Iterable[Sequence[float]]) -> Ring:
    points: Ring = []
    for x, z in coords:
        point = [round(float(x), 2), round(float(z), 2)]
        if not points or points[-1] != point:
            points.append(point)
    return points


def clip_line(coords: Sequence[Sequence[float]], frame: Polygon) -> list[Ring]:
    """Clip a polyline to the frame and return the remaining parts as point lists."""
    if len(coords) < 2:
        return []
    parts = _lines_of(LineString(coords).intersection(frame))
    result = [_round_points(p.coords) for p in parts if p.length >= MIN_LINE_LENGTH_M]
    return [points for points in result if len(points) >= 2]


def _area_records(
    polygons: Iterable[Polygon], frame: Polygon, base: dict[str, Any]
) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    for polygon in polygons:
        for valid in repair_polygon(polygon, MIN_AREA_M2):
            for part in _polygons_of(valid.intersection(frame)):
                rings = polygon_rings(part) if part.area >= MIN_AREA_M2 else None
                if rings is None:
                    continue
                record = {**base, "ring": rings[0]}
                if rings[1]:
                    record["holes"] = rings[1]
                records.append(record)
    return records


def road_oneway(tags: dict[str, str]) -> int:
    """Driving direction of a way: 1 along its nodes, -1 against them, 0 both ways.

    Roundabouts and motorways are one-way unless tagged otherwise (OSM convention).
    """
    value = tags.get("oneway", "").strip().lower()
    if value in ("yes", "true", "1"):
        return 1
    if value in ("-1", "reverse"):
        return -1
    if value in ("no", "false", "0", "reversible", "alternating"):
        return 0
    if tags.get("junction") in ("roundabout", "circular") or tags.get("highway") == "motorway":
        return 1
    return 0


def build_roads(
    elements: Iterable[Element], proj: Projection, frame: Polygon
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], Counter[str]]:
    """Convert highway ways. Returns (roads, pedestrian areas, statistics)."""
    stats: Counter[str] = Counter()
    roads: list[dict[str, Any]] = []
    areas: list[dict[str, Any]] = []
    for element in elements:
        tags = element.get("tags") or {}
        kind = tags.get("highway")
        if element["type"] != "way" or not kind or kind in ROAD_SKIP_KINDS:
            stats["skipped_kind"] += 1
            continue
        coords = element_line(element, proj)
        if tags.get("area") == "yes":
            base = {"kind": kind, "key": "highway"}
            areas.extend(_area_records(element_polygons(element, proj), frame, base))
            stats["as_area"] += 1
            continue
        width, source = road_width_m(tags)
        parts = clip_line(coords, frame)
        if not parts:
            stats["discarded_outside_or_degenerate"] += 1
            continue
        for index, points in enumerate(parts):
            record: dict[str, Any] = {
                "id": element_id(element) + (f"_{index}" if len(parts) > 1 else ""),
                "kind": kind,
                "width_m": width,
                "bridge": tags.get("bridge", "no") != "no",
                "tunnel": tags.get("tunnel", "no") != "no",
                "points": points,
            }
            for key in ("name", "surface"):
                if tags.get(key):
                    record[key] = tags[key]
            if tags.get("layer", "").lstrip("-").isdigit():
                record["layer"] = int(tags["layer"])
            direction = road_oneway(tags)
            if direction:
                record["oneway"] = direction
                stats["oneway"] += 1
            roads.append(record)
            stats[f"width_{source}"] += 1
    stats["kept"] = len(roads)
    return roads, areas, stats


def _trees_along(coords: Sequence[Sequence[float]], frame: Polygon) -> Ring:
    trees: Ring = []
    for part in clip_line(coords, frame):
        line = LineString(part)
        steps = max(1, int(line.length // TREE_ROW_SPACING_M))
        for i in range(steps + 1):
            point = line.interpolate(i / steps, normalized=True)
            trees.append([round(point.x, 2), round(point.y, 2)])
    return trees


def build_features(
    elements: Iterable[Element], pois: Iterable[Element], proj: Projection, frame: Polygon
) -> tuple[dict[str, Any], Counter[str]]:
    """Convert landuse, water, pier, tree and POI elements to the features.json content."""
    stats: Counter[str] = Counter()
    trees: Ring = []
    areas: list[dict[str, Any]] = []
    piers: list[dict[str, Any]] = []
    water: list[dict[str, Any]] = []
    waterways: list[dict[str, Any]] = []
    for element in elements:
        tags = element.get("tags") or {}
        if element["type"] == "node":
            x, z = proj.to_local(element["lon"], element["lat"])
            if tags.get("natural") == "tree" and frame.covers(Point(x, z)):
                trees.append([round(x, 2), round(z, 2)])
            continue
        polygons = element_polygons(element, proj)
        man_made = tags.get("man_made")
        if man_made in PIER_WIDTH_BY_KIND_M:
            if polygons:
                piers.extend(_area_records(polygons, frame, {"kind": man_made}))
            else:
                width = parse_length_m(tags.get("width")) or PIER_WIDTH_BY_KIND_M[man_made]
                for points in clip_line(element_line(element, proj), frame):
                    piers.append({"kind": man_made, "line": points, "width_m": width})
            continue
        if tags.get("natural") == "tree_row":
            row = _trees_along(element_line(element, proj), frame)
            stats["trees_from_rows"] += len(row)
            trees.extend(row)
            continue
        is_water = (
            tags.get("natural") == "water"
            or "water" in tags
            or tags.get("waterway") in ("riverbank", "dock")
            or tags.get("landuse") in ("reservoir", "basin")
            or tags.get("leisure") in WATER_LEISURE
        )
        if is_water and polygons:
            kind = tags.get("water") or tags.get("leisure") or tags.get("landuse") or "water"
            water.extend(_area_records(polygons, frame, {"kind": kind}))
            continue
        if "waterway" in tags and not polygons:
            kind = tags["waterway"]
            width = parse_length_m(tags.get("width")) or WATERWAY_WIDTH_BY_KIND_M.get(kind, 2.0)
            for points in clip_line(element_line(element, proj), frame):
                record = {"kind": kind, "width_m": width, "points": points}
                record["tunnel"] = tags.get("tunnel", "no") != "no"
                if tags.get("name"):
                    record["name"] = tags["name"]
                waterways.append(record)
            continue
        for key in ("natural", "leisure", "landuse"):
            if key in tags and tags[key] != "coastline" and polygons:
                base = {"kind": tags[key], "key": key}
                if tags.get("name"):
                    base["name"] = tags["name"]
                areas.extend(_area_records(polygons, frame, base))
                break
    points_of_interest = build_pois(pois, proj, frame)
    features = {
        "trees": trees,
        "areas": areas,
        "piers": piers,
        "water": water,
        "pois": points_of_interest,
        "waterways": waterways,
    }
    for key, value in features.items():
        stats[key] = len(value)
    return features, stats


def build_pois(
    elements: Iterable[Element], proj: Projection, frame: Polygon
) -> list[dict[str, Any]]:
    """Convert named amenity, tourism and historic elements to POI records."""
    result: list[dict[str, Any]] = []
    for element in elements:
        tags = element.get("tags") or {}
        centre = element.get("center") or element
        if not tags.get("name") or "lon" not in centre:
            continue
        x, z = proj.to_local(centre["lon"], centre["lat"])
        if not frame.covers(Point(x, z)):
            continue
        key = next((k for k in ("tourism", "historic", "amenity") if k in tags), None)
        if key is None:
            continue
        record = {"name": tags["name"], "kind": tags[key], "key": key}
        result.append({**record, "x": round(x, 2), "z": round(z, 2)})
    return result
