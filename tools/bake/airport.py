"""Airport detail patch: Madeira airport in the world data contract plus its runway deck.

Run: uv run python -m tools.bake.airport --out apps/web/public/world-airport
First the normal bake (tools.bake.bake.run) writes the contract files for the airport bbox with
its own origin. Then this step reads the OSM aeroways, levels the ground under the pavement to a
smooth runway profile, lowers the ground under the deck on columns (the part of the runway that
OSM tags bridge=yes, built over the shore) and writes airport.json: runway, deck, columns,
taxiways, aprons, terminals and the placement in the frame of the bay (bay meta.json).
The deck is its own geometry for the client; it is never baked into the height grid.
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx
import numpy as np
import shapely
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

from . import coast, osm, terrain
from .bake import USER_AGENT, BakeConfig, run
from .geo import BBox, Grid, Projection, make_grid

log = logging.getLogger(__name__)

AIRPORT_VERSION = 1
AIRPORT_FILE = "airport.json"
# Madeira airport (Santa Cruz) with the deck on columns and the slopes around it.
AIRPORT_BBOX = (-16.795, 32.680, -16.755, 32.712)
DEFAULT_OUT = Path("apps/web/public/world-airport")
DEFAULT_BAY_META = Path("apps/web/public/world/meta.json")
# Profile of the runway surface along its axis: sample step and smoothing, metres.
PROFILE_STEP_M = 25.0
PROFILE_SIGMA_M = 250.0
# Steepest longitudinal grade of the profile (assumption, ICAO-like limit).
MAX_GRADE = 0.012
# Graded ground under pavement lies this far below the pavement surface.
PAVEMENT_DROP_M = 0.25
# Width of the batter from the levelled pavement to the natural ground.
PAVEMENT_BATTER_M = 40.0
# Runway shoulder on each side beyond the tagged width.
RUNWAY_SHOULDER_M = 7.5
DEFAULT_RUNWAY_WIDTH_M = 45.0
DEFAULT_TAXIWAY_WIDTH_M = 23.0
# Terminal height when OSM has no height tag (assumption).
TERMINAL_HEIGHT_M = 12.0
# Deck on columns (public figures, approx.: about 1000 m x 180 m on 180 columns of 3 m).
DECK_THICKNESS_M = 3.0
DECK_MIN_AREA_M2 = 5000.0
# Ground under the deck stays at least this far below the deck surface.
DECK_CLEARANCE_M = 8.0
# The ground lowering reaches this far beyond the deck outline.
DECK_CARVE_MARGIN_M = 6.0
PILLAR_SPACING_ALONG_M = 50.0
PILLAR_SPACING_ACROSS_M = 20.0
PILLAR_DIAMETER_M = 3.0
# Columns keep this distance to the deck edge; shorter columns than this are dropped.
PILLAR_EDGE_M = 4.0
PILLAR_MIN_HEIGHT_M = 3.0
LAPLACE_ITERATIONS = 1500


@dataclass(frozen=True)
class Axis:
    """Runway centre line from its south-west end; station s in metres, offset d to the left."""

    start: tuple[float, float]
    end: tuple[float, float]

    @property
    def length(self) -> float:
        """Return the axis length in metres."""
        return math.dist(self.start, self.end)

    @property
    def direction(self) -> tuple[float, float]:
        """Return the unit vector from start to end in (x, z)."""
        dx, dz = self.end[0] - self.start[0], self.end[1] - self.start[1]
        length = math.hypot(dx, dz)
        return dx / length, dz / length

    @property
    def heading_deg(self) -> float:
        """Return the true heading from start to end, degrees clockwise from north."""
        ux, uz = self.direction
        return math.degrees(math.atan2(ux, -uz)) % 360.0

    def station(self, x: np.ndarray | float, z: np.ndarray | float) -> tuple[Any, Any]:
        """Return (s, d): distance along the axis and signed offset (left of travel positive)."""
        ux, uz = self.direction
        rx, rz = x - self.start[0], z - self.start[1]
        # Left of the travel direction seen from above (north up) is (uz, -ux) in (x, z).
        return rx * ux + rz * uz, rx * uz - rz * ux

    def point(self, s: float, d: float = 0.0) -> tuple[float, float]:
        """Return local (x, z) at station s and left offset d."""
        ux, uz = self.direction
        return (self.start[0] + ux * s + uz * d, self.start[1] + uz * s - ux * d)


@dataclass
class Aeroways:
    """OSM aeroway features in local metres."""

    runways: list[dict[str, Any]] = field(default_factory=list)
    taxiways: list[dict[str, Any]] = field(default_factory=list)
    aprons: list[dict[str, Any]] = field(default_factory=list)
    terminals: list[dict[str, Any]] = field(default_factory=list)
    thresholds: list[dict[str, Any]] = field(default_factory=list)
    bridges: list[Polygon] = field(default_factory=list)


def build_query(bbox: BBox) -> str:
    """Return the Overpass query for aeroways and bridge outlines in the bbox."""
    b = f"{bbox.south},{bbox.west},{bbox.north},{bbox.east}"
    return (
        f"[out:json][timeout:{osm.OVERPASS_TIMEOUT_S}];("
        f'nwr["aeroway"]({b});way["man_made"="bridge"]({b});'
        ");out body geom;"
    )


def _number(text: str | None, default: float) -> float:
    """Return the leading positive number of an OSM value such as "45" or "12 m", else default."""
    try:
        value = float((text or "").split()[0])
    except (ValueError, IndexError):
        return default
    return value if value > 0 else default


def _rounded(points: list[tuple[float, float]]) -> list[list[float]]:
    return [[round(x, 2), round(z, 2)] for x, z in points]


def parse_aeroways(elements: list[osm.Element], proj: Projection) -> Aeroways:
    """Sort the Overpass elements into runways, taxiways, aprons, terminals and bridges."""
    out = Aeroways()
    for element in elements:
        tags = element.get("tags") or {}
        kind = tags.get("aeroway")
        if element["type"] == "node":
            if kind == "threshold":
                x, z = proj.to_local(element["lon"], element["lat"])
                out.thresholds.append({"ref": tags.get("ref", ""), "x": x, "z": z})
            continue
        if element["type"] != "way":
            continue
        line = osm.element_line(element, proj)
        if len(line) < 2:
            continue
        bridge = tags.get("bridge", "no") not in ("no", "")
        if kind == "runway":
            width = _number(tags.get("width"), DEFAULT_RUNWAY_WIDTH_M)
            out.runways.append(
                {
                    "id": osm.element_id(element),
                    "ref": tags.get("ref", ""),
                    "width_m": width,
                    "bridge": bridge,
                    "points": line,
                }
            )
        elif kind == "taxiway":
            width = _number(tags.get("width"), DEFAULT_TAXIWAY_WIDTH_M)
            out.taxiways.append(
                {"id": osm.element_id(element), "width_m": width, "bridge": bridge, "points": line}
            )
        elif kind == "apron":
            for polygon in osm.element_polygons(element, proj):
                out.aprons.append({"id": osm.element_id(element), "polygon": polygon})
        elif kind == "terminal":
            for polygon in osm.element_polygons(element, proj):
                height = _number(tags.get("height"), TERMINAL_HEIGHT_M)
                out.terminals.append(
                    {
                        "id": osm.element_id(element),
                        "name": tags.get("name", ""),
                        "polygon": polygon,
                        "height_m": height,
                    }
                )
        elif tags.get("man_made") == "bridge":
            out.bridges.extend(p for p in osm.element_polygons(element, proj) if p.is_valid)
    return out


def runway_axis(runways: list[dict[str, Any]]) -> Axis:
    """Return the axis through all runway points, oriented from the south-west end."""
    points = np.array([p for runway in runways for p in runway["points"]], dtype=np.float64)
    if len(points) < 2:
        raise RuntimeError("no runway in the OSM data")
    centre = points.mean(axis=0)
    _, _, vt = np.linalg.svd(points - centre)
    ux, uz = vt[0]
    # Point the axis north-east: east positive, north is -z.
    if ux - uz < 0:
        ux, uz = -ux, -uz
    t = (points - centre) @ np.array([ux, uz])
    a = centre + t.min() * np.array([ux, uz])
    b = centre + t.max() * np.array([ux, uz])
    return Axis((float(a[0]), float(a[1])), (float(b[0]), float(b[1])))


def bridge_ranges(runways: list[dict[str, Any]], axis: Axis) -> list[tuple[float, float]]:
    """Return the merged station ranges of runway parts tagged as bridges."""
    spans = []
    for runway in runways:
        if not runway["bridge"]:
            continue
        stations = [axis.station(x, z)[0] for x, z in runway["points"]]
        spans.append((min(stations), max(stations)))
    merged: list[tuple[float, float]] = []
    for lo, hi in sorted(spans):
        if merged and lo <= merged[-1][1] + 1.0:
            merged[-1] = (merged[-1][0], max(merged[-1][1], hi))
        else:
            merged.append((lo, hi))
    return merged


def limit_grade(heights: np.ndarray, step_m: float, max_grade: float) -> np.ndarray:
    """Clamp the slope between neighbours to max_grade; the mean of a forward and a backward
    pass keeps the result centred and still within the limit."""
    rise = step_m * max_grade
    forward = heights.astype(np.float64).copy()
    for i in range(1, len(forward)):
        forward[i] = min(max(forward[i], forward[i - 1] - rise), forward[i - 1] + rise)
    backward = heights.astype(np.float64).copy()
    for i in range(len(backward) - 2, -1, -1):
        backward[i] = min(max(backward[i], backward[i + 1] - rise), backward[i + 1] + rise)
    return (forward + backward) / 2.0


def runway_profile(
    axis: Axis,
    sample: Any,
    on_bridge: list[tuple[float, float]],
    step_m: float = PROFILE_STEP_M,
    sigma_m: float = PROFILE_SIGMA_M,
    max_grade: float = MAX_GRADE,
) -> np.ndarray:
    """Return the runway surface height every step_m from the south-west end.

    The natural ground is sampled on the land part only, smoothed and grade-limited; over the
    bridge the profile continues from the nearest land station (the deck is level there).
    """
    count = int(math.ceil(axis.length / step_m)) + 1
    stations = np.minimum(np.arange(count) * step_m, axis.length)
    land = np.array([not any(lo <= s <= hi for lo, hi in on_bridge) for s in stations])
    if not land.any():
        raise RuntimeError("the whole runway is tagged as a bridge")
    raw = np.array([sample(*axis.point(float(s))) for s in stations], dtype=np.float64)
    idx = np.arange(count)
    filled = np.interp(idx, idx[land], raw[land])
    radius = max(1, int(round(3 * sigma_m / step_m)))
    kernel = np.exp(-0.5 * (np.arange(-radius, radius + 1) * step_m / sigma_m) ** 2)
    # Full convolution cut to the centre: "same" mode grows when the kernel is the longer one.
    weights = np.convolve(land.astype(np.float64), kernel)[radius : radius + count]
    smooth = np.convolve(np.where(land, filled, 0.0), kernel)[radius : radius + count]
    profile = np.where(weights > 1e-6, smooth / np.maximum(weights, 1e-6), filled)
    profile = limit_grade(profile, step_m, max_grade)
    # Off the land part, hold the value of the nearest land station: a level deck.
    return np.interp(idx, idx[land], profile[land])


def profile_at(profile: np.ndarray, step_m: float, s: np.ndarray | float) -> Any:
    """Interpolate the profile at stations s (clamped to the runway)."""
    stations = np.arange(len(profile)) * step_m
    return np.interp(s, stations, profile)


def deck_outline(aero: Aeroways) -> Polygon | None:
    """Return the union of the bridge outlines that carry a runway or taxiway on columns."""
    lines = [
        LineString(item["points"])
        for item in aero.runways + aero.taxiways
        if item["bridge"] and len(item["points"]) >= 2
    ]
    if not lines:
        return None
    carriers = unary_union(lines)
    parts = [p for p in aero.bridges if p.area >= DECK_MIN_AREA_M2 and p.intersects(carriers)]
    if not parts:
        return None
    union = unary_union(parts)
    if union.geom_type == "MultiPolygon":
        union = max(union.geoms, key=lambda g: g.area)
    return union if isinstance(union, Polygon) else None


def _node_coords(grid: Grid) -> tuple[np.ndarray, np.ndarray]:
    return np.meshgrid(grid.node_x(), grid.node_z())


def laplace_fill(height: np.ndarray, mask: np.ndarray, iterations: int) -> np.ndarray:
    """Replace the masked nodes by a smooth membrane spanned by the unmasked neighbours."""
    out = height.astype(np.float64).copy()
    rows, cols = np.nonzero(mask)
    if len(rows) == 0:
        return out
    r0, r1 = max(rows.min() - 1, 0), min(rows.max() + 2, height.shape[0])
    c0, c1 = max(cols.min() - 1, 0), min(cols.max() + 2, height.shape[1])
    sub = out[r0:r1, c0:c1]
    sub_mask = mask[r0:r1, c0:c1]
    sub[sub_mask] = sub[~sub_mask].mean() if (~sub_mask).any() else 0.0
    for _ in range(iterations):
        padded = np.pad(sub, 1, mode="edge")
        mean = (padded[:-2, 1:-1] + padded[2:, 1:-1] + padded[1:-1, :-2] + padded[1:-1, 2:]) / 4
        sub[sub_mask] = mean[sub_mask]
    out[r0:r1, c0:c1] = sub
    return out


def carve_under_deck(
    height: np.ndarray,
    sea: np.ndarray,
    grid: Grid,
    deck: Polygon,
    deck_height: Any,
    clearance_m: float = DECK_CLEARANCE_M,
    margin_m: float = DECK_CARVE_MARGIN_M,
    iterations: int = LAPLACE_ITERATIONS,
) -> tuple[np.ndarray, int]:
    """Lower the land under the deck: a smooth fill from the surroundings, below the deck.

    deck_height(x, z) returns the deck surface; sea nodes keep their (invented) seabed.
    Returns the new heights and the number of nodes changed.
    """
    xx, zz = _node_coords(grid)
    inside = shapely.contains_xy(deck.buffer(margin_m), xx, zz)
    filled = laplace_fill(height, inside, iterations)
    ceiling = deck_height(xx, zz) - clearance_m
    lowered = np.minimum(np.minimum(height, filled), ceiling)
    target = inside & ~sea
    out = height.astype(np.float32).copy()
    out[target] = np.maximum(lowered[target], coast.LAND_MIN_HEIGHT_M).astype(np.float32)
    changed = int(np.count_nonzero(np.abs(out - height) > 0.05))
    return out, changed


def pavement_outline(aero: Aeroways, axis: Axis) -> Polygon | Any:
    """Return the union of runway (with shoulders), taxiways and aprons."""
    parts = []
    for runway in aero.runways:
        width = runway["width_m"] + 2 * RUNWAY_SHOULDER_M
        parts.append(LineString(runway["points"]).buffer(width / 2, cap_style="flat"))
    for taxiway in aero.taxiways:
        parts.append(LineString(taxiway["points"]).buffer(taxiway["width_m"] / 2 + 2.0))
    parts.extend(apron["polygon"] for apron in aero.aprons)
    if not parts:
        a, b = axis.start, axis.end
        parts.append(LineString([a, b]).buffer(DEFAULT_RUNWAY_WIDTH_M / 2))
    return unary_union(parts)


def level_pavement(
    height: np.ndarray,
    sea: np.ndarray,
    grid: Grid,
    pavement: Any,
    surface: Any,
    exclude: Polygon | None,
    batter_m: float = PAVEMENT_BATTER_M,
) -> tuple[np.ndarray, int]:
    """Level the ground under pavement to surface(x, z) minus PAVEMENT_DROP_M, with a batter.

    Nodes inside `exclude` (the deck) are left alone; returns heights and changed node count.
    """
    xx, zz = _node_coords(grid)
    reach = pavement.buffer(batter_m)
    near = shapely.contains_xy(reach, xx, zz) & ~sea
    if exclude is not None:
        near &= ~shapely.contains_xy(exclude.buffer(DECK_CARVE_MARGIN_M), xx, zz)
    out = height.astype(np.float32).copy()
    if not near.any():
        return out, 0
    px, pz = xx[near], zz[near]
    distance = shapely.distance(pavement, shapely.points(px, pz))
    t = np.clip(1.0 - distance / batter_m, 0.0, 1.0)
    weight = t * t * (3.0 - 2.0 * t)
    target = surface(px, pz) - PAVEMENT_DROP_M
    out[near] = (weight * target + (1.0 - weight) * height[near]).astype(np.float32)
    out[near] = np.maximum(out[near], coast.LAND_MIN_HEIGHT_M)
    changed = int(np.count_nonzero(np.abs(out - height) > 0.05))
    return out, changed


def plan_pillars(
    deck: Polygon,
    axis: Axis,
    deck_height: Any,
    ground: Any,
    along_m: float = PILLAR_SPACING_ALONG_M,
    across_m: float = PILLAR_SPACING_ACROSS_M,
) -> list[list[float]]:
    """Return columns [x, z, bottom_m, top_m] on a grid aligned with the runway axis."""
    inner = deck.buffer(-PILLAR_EDGE_M)
    if inner.is_empty:
        return []
    corners = np.array(deck.exterior.coords)
    s, d = axis.station(corners[:, 0], corners[:, 1])
    s0 = math.floor(s.min() / along_m) * along_m + along_m / 2
    d0 = math.floor(d.min() / across_m) * across_m + across_m / 2
    pillars: list[list[float]] = []
    for si in np.arange(s0, s.max(), along_m):
        for di in np.arange(d0, d.max(), across_m):
            x, z = axis.point(float(si), float(di))
            if not inner.contains(shapely.Point(x, z)):
                continue
            top = float(deck_height(x, z)) - DECK_THICKNESS_M
            bottom = float(ground(x, z))
            if top - bottom < PILLAR_MIN_HEIGHT_M:
                continue
            pillars.append([round(x, 2), round(z, 2), round(bottom, 2), round(top, 2)])
    return pillars


def bay_placement(bay_meta: dict[str, Any], origin: tuple[float, float]) -> dict[str, Any]:
    """Return the affine map from the airport frame to the bay frame.

    x_bay = scale_x * x + offset_x and z_bay = z + offset_z, exact for the equirectangular
    projections of both files (they share the metres per degree of latitude).
    """
    lon0, lat0 = bay_meta["origin"]["lon"], bay_meta["origin"]["lat"]
    bay = Projection(lon0, lat0)
    ox, oz = bay.to_local(origin[0], origin[1])
    scale_x = math.cos(math.radians(lat0)) / math.cos(math.radians(origin[1]))
    return {
        "frame": "bay",
        "bay_origin": {"lon": lon0, "lat": lat0},
        "offset_m": {"x": round(ox, 3), "z": round(oz, 3)},
        "scale_x": round(scale_x, 8),
    }


def _ring(polygon: Polygon) -> list[list[float]]:
    coords = list(polygon.exterior.coords)[:-1]
    if Polygon(coords).exterior.is_ccw:
        coords.reverse()
    return _rounded(coords)


def _read_grid(out: Path, meta: dict[str, Any]) -> tuple[Grid, np.ndarray, np.ndarray]:
    grid = Grid(
        cols=meta["grid"]["cols"],
        rows=meta["grid"]["rows"],
        size_x=meta["size_m"]["x"],
        size_z=meta["size_m"]["z"],
    )
    shape = (grid.rows, grid.cols)
    height = terrain.decode_height(np.fromfile(out / "height.u16", dtype="<u2").reshape(shape))
    cover = np.fromfile(out / "landcover.u8", dtype=np.uint8).reshape(shape)
    return grid, height, cover


@dataclass(frozen=True)
class AirportConfig:
    """Settings of one airport bake run."""

    out_dir: Path
    cache_dir: Path
    bay_meta: Path
    locations_file: Path
    bbox: BBox = BBox(*AIRPORT_BBOX)
    cell_m: float = 8.0
    zoom: int = 14


def build_airport(
    config: AirportConfig, client: httpx.Client, bay_meta: dict[str, Any]
) -> dict[str, Any]:
    """Bake the contract files, level and carve the airfield; returns airport.json."""
    bbox = config.bbox
    meta = run(
        BakeConfig(
            bbox=bbox,
            out_dir=config.out_dir,
            cache_dir=config.cache_dir,
            locations_file=config.locations_file,
            cell_m=config.cell_m,
            zoom=config.zoom,
        ),
        client,
    )
    proj = Projection(*bbox.origin)
    aero = parse_aeroways(osm.fetch_overpass(client, build_query(bbox), config.cache_dir), proj)
    if not aero.runways:
        raise RuntimeError("no aeroway=runway in the bbox")
    axis = runway_axis(aero.runways)
    on_bridge = bridge_ranges(aero.runways, axis)

    natural_grid = make_grid(bbox, config.cell_m)
    mosaic, tx, ty = terrain.load_mosaic(client, bbox, config.zoom, config.cache_dir)
    natural = terrain.resample_to_grid(mosaic, tx, ty, config.zoom, natural_grid, proj)
    profile = runway_profile(axis, lambda x, z: natural_grid.sample(natural, x, z), on_bridge)

    def surface(x: Any, z: Any) -> Any:
        return profile_at(profile, PROFILE_STEP_M, axis.station(x, z)[0])

    grid, height, cover = _read_grid(config.out_dir, meta)
    sea = cover == 1
    deck = deck_outline(aero)
    pavement = pavement_outline(aero, axis)
    height, levelled = level_pavement(height, sea, grid, pavement, surface, deck)
    carved, pillars = 0, []
    if deck is not None:
        height, carved = carve_under_deck(height, sea, grid, deck, surface)
        pillars = plan_pillars(deck, axis, surface, lambda x, z: grid.sample(height, x, z))
    terrain.encode_height(height).tofile(config.out_dir / "height.u16")

    thresholds = []
    for item in aero.thresholds:
        s, _ = axis.station(item["x"], item["z"])
        thresholds.append(
            {
                "ref": item["ref"],
                "x": round(item["x"], 2),
                "z": round(item["z"], 2),
                "station_m": round(float(s), 1),
            }
        )
    main = max(aero.runways, key=lambda r: LineString(r["points"]).length)
    placement = bay_placement(bay_meta, bbox.origin)
    deck_from = min((lo for lo, _ in on_bridge), default=None)
    deck_to = max((hi for _, hi in on_bridge), default=None)
    airport: dict[str, Any] = {
        "version": AIRPORT_VERSION,
        "placement": placement,
        "runway": {
            "ref": main["ref"],
            "width_m": main["width_m"],
            "length_m": round(axis.length, 1),
            "heading_deg": round(axis.heading_deg, 2),
            "start": _rounded([axis.start])[0],
            "end": _rounded([axis.end])[0],
            "thresholds": thresholds,
            "profile": {
                "step_m": PROFILE_STEP_M,
                "heights_m": [round(float(h), 2) for h in profile],
            },
        },
        "deck": None
        if deck is None
        else {
            "ring": _ring(deck),
            "from_m": None if deck_from is None else round(deck_from, 1),
            "to_m": None if deck_to is None else round(deck_to, 1),
            "thickness_m": DECK_THICKNESS_M,
            "area_m2": round(deck.area),
        },
        "pillars": {"diameter_m": PILLAR_DIAMETER_M, "items": pillars},
        "taxiways": [
            {
                "id": t["id"],
                "width_m": t["width_m"],
                "bridge": t["bridge"],
                "points": _rounded(t["points"]),
            }
            for t in aero.taxiways
        ],
        "aprons": [{"id": a["id"], "ring": _ring(a["polygon"])} for a in aero.aprons],
        "terminals": [
            {
                "id": t["id"],
                "name": t["name"],
                "ring": _ring(t["polygon"]),
                "height_m": t["height_m"],
            }
            for t in aero.terminals
        ],
        "sources": meta["sources"],
        "assumptions": [
            "Runway surface: natural ground along the axis, smoothed (sigma 250 m), grade "
            "limited to 1.2 %; over the deck it is held level.",
            "Ground under pavement is levelled 0.25 m below it with a 40 m batter.",
            "Ground under the deck is a smooth fill from its surroundings, at least 8 m below "
            "the deck; the real slope under the deck is not surveyed.",
            "Columns: 3 m diameter on a 50 m x 20 m grid along the runway (public figures: "
            "about 180 columns); their real positions are not mapped.",
        ],
        "stats": {
            "levelled_nodes": levelled,
            "carved_nodes": carved,
            "pillars": len(pillars),
            "taxiways": len(aero.taxiways),
            "aprons": len(aero.aprons),
            "terminals": len(aero.terminals),
            "deck_profile_m": [round(float(profile.min()), 1), round(float(profile.max()), 1)],
        },
    }
    meta["airport"] = AIRPORT_FILE
    meta["placement"] = placement
    meta["stats"]["height_min_m"] = round(float(height.min()), 1)
    meta["stats"]["height_max_m"] = round(float(height.max()), 1)
    _write(config.out_dir / "meta.json", meta)
    _write(config.out_dir / AIRPORT_FILE, airport)
    return airport


def _write(path: Path, payload: dict[str, Any]) -> None:
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    path.write_text(text, encoding="utf-8", newline="\n")
    log.info("wrote %s (%d bytes)", path, path.stat().st_size)


def parse_args(argv: list[str] | None = None) -> AirportConfig:
    """Parse the command line into an AirportConfig."""
    parser = argparse.ArgumentParser(prog="tools.bake.airport", description=__doc__)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--bay", type=Path, default=DEFAULT_BAY_META, help="bay meta.json")
    parser.add_argument("--cache", type=Path, default=Path(".cache"))
    parser.add_argument("--locations", type=Path, default=Path("data/locations.json"))
    parser.add_argument("--cell", type=float, default=8.0)
    parser.add_argument("--zoom", type=int, default=14)
    parser.add_argument(
        "--bbox",
        type=float,
        nargs=4,
        default=AIRPORT_BBOX,
        metavar=("WEST", "SOUTH", "EAST", "NORTH"),
    )
    args = parser.parse_args(argv)
    return AirportConfig(
        out_dir=args.out,
        cache_dir=args.cache,
        bay_meta=args.bay,
        locations_file=args.locations,
        bbox=BBox(*args.bbox),
        cell_m=args.cell,
        zoom=args.zoom,
    )


def main(argv: list[str] | None = None) -> int:
    """Run the airport bake and print its statistics. Returns the process exit code."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    config = parse_args(argv)
    try:
        bay_meta = json.loads(config.bay_meta.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        log.error("bay meta.json unreadable (%s): run the bay bake first", exc)
        return 1
    try:
        with httpx.Client(
            headers={"User-Agent": USER_AGENT}, timeout=60.0, follow_redirects=True
        ) as client:
            airport = build_airport(config, client, bay_meta)
    except (httpx.HTTPError, RuntimeError) as exc:
        log.error("airport bake failed: %s: %s", type(exc).__name__, exc)
        return 1
    sys.stdout.write(json.dumps(airport["stats"], indent=2) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
