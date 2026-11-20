"""Pure tag rules: building heights, road widths and landcover classes."""

from __future__ import annotations

import re
from collections.abc import Mapping

Tags = Mapping[str, str]

LANDCOVER_CLASSES: dict[int, str] = {
    0: "unknown",
    1: "sea",
    2: "urban",
    3: "forest",
    4: "farmland",
    5: "grass",
    6: "sand",
    7: "rock",
    8: "scrub",
}
LC_UNKNOWN, LC_SEA, LC_URBAN, LC_FOREST, LC_FARMLAND, LC_GRASS, LC_SAND, LC_ROCK, LC_SCRUB = range(
    9
)
# Later entries are drawn on top of earlier ones, so more specific classes come last.
LANDCOVER_DRAW_ORDER = (LC_URBAN, LC_FARMLAND, LC_SCRUB, LC_FOREST, LC_GRASS, LC_ROCK, LC_SAND)

_LANDCOVER_BY_TAG: dict[str, dict[str, int]] = {
    "landuse": {
        "residential": LC_URBAN,
        "commercial": LC_URBAN,
        "retail": LC_URBAN,
        "industrial": LC_URBAN,
        "construction": LC_URBAN,
        "education": LC_URBAN,
        "institutional": LC_URBAN,
        "religious": LC_URBAN,
        "garages": LC_URBAN,
        "railway": LC_URBAN,
        "harbour": LC_URBAN,
        "port": LC_URBAN,
        "military": LC_URBAN,
        "brownfield": LC_URBAN,
        "forest": LC_FOREST,
        "farmland": LC_FARMLAND,
        "farmyard": LC_FARMLAND,
        "orchard": LC_FARMLAND,
        "vineyard": LC_FARMLAND,
        "allotments": LC_FARMLAND,
        "plant_nursery": LC_FARMLAND,
        "greenhouse_horticulture": LC_FARMLAND,
        "grass": LC_GRASS,
        "meadow": LC_GRASS,
        "village_green": LC_GRASS,
        "recreation_ground": LC_GRASS,
        "cemetery": LC_GRASS,
        "greenfield": LC_GRASS,
        "quarry": LC_ROCK,
    },
    "natural": {
        "wood": LC_FOREST,
        "grassland": LC_GRASS,
        "scrub": LC_SCRUB,
        "heath": LC_SCRUB,
        "beach": LC_SAND,
        "sand": LC_SAND,
        "shingle": LC_SAND,
        "bare_rock": LC_ROCK,
        "scree": LC_ROCK,
        "rock": LC_ROCK,
        "cliff": LC_ROCK,
    },
    "leisure": {
        "park": LC_GRASS,
        "garden": LC_GRASS,
        "pitch": LC_GRASS,
        "golf_course": LC_GRASS,
        "playground": LC_GRASS,
        "dog_park": LC_GRASS,
        "nature_reserve": LC_FOREST,
    },
}

ROAD_LANE_WIDTH_M = 3.2
ROAD_DEFAULT_WIDTH_M = 4.0
ROAD_WIDTH_BY_KIND_M: dict[str, float] = {
    "motorway": 11.0,
    "trunk": 10.0,
    "primary": 9.0,
    "secondary": 8.0,
    "tertiary": 7.0,
    "unclassified": 5.5,
    "residential": 6.0,
    "living_street": 5.0,
    "service": 4.0,
    "pedestrian": 5.0,
    "track": 3.0,
    "busway": 4.0,
    "cycleway": 2.0,
    "footway": 2.0,
    "steps": 2.0,
    "path": 1.5,
    "bridleway": 1.5,
    "motorway_link": 5.5,
    "trunk_link": 5.5,
    "primary_link": 5.0,
    "secondary_link": 5.0,
    "tertiary_link": 5.0,
}
ROAD_SKIP_KINDS = frozenset(
    {"proposed", "construction", "razed", "abandoned", "platform", "bus_stop", "elevator"}
    | {"corridor", "rest_area", "services", "escape", "raceway", "via_ferrata"}
)

LEVEL_HEIGHT_M = 3.0
LEVEL_BASE_M = 1.0
BUILDING_HEIGHT_BY_KIND_M: dict[str, float] = {
    "house": 6.5,
    "detached": 6.5,
    "semidetached_house": 6.5,
    "terrace": 7.0,
    "bungalow": 4.0,
    "residential": 9.0,
    "apartments": 13.0,
    "dormitory": 13.0,
    "hotel": 16.0,
    "commercial": 10.0,
    "retail": 7.0,
    "office": 13.0,
    "supermarket": 6.0,
    "industrial": 8.0,
    "warehouse": 8.0,
    "school": 10.0,
    "university": 12.0,
    "college": 12.0,
    "hospital": 14.0,
    "public": 10.0,
    "civic": 10.0,
    "government": 10.0,
    "church": 15.0,
    "cathedral": 22.0,
    "chapel": 8.0,
    "monastery": 10.0,
    "stadium": 15.0,
    "sports_hall": 9.0,
    "parking": 9.0,
    "garage": 3.0,
    "garages": 3.0,
    "carport": 2.8,
    "shed": 2.8,
    "hut": 2.8,
    "cabin": 3.0,
    "kiosk": 3.0,
    "roof": 3.5,
    "greenhouse": 3.0,
    "farm_auxiliary": 4.0,
    "barn": 6.0,
    "ruins": 3.0,
    "service": 3.0,
    "toilets": 3.0,
    "transformer_tower": 6.0,
}
# Untyped buildings: (maximum footprint in m2, assumed height in m).
BUILDING_HEIGHT_BY_AREA_M: tuple[tuple[float, float], ...] = (
    (40.0, 3.5),
    (120.0, 6.5),
    (400.0, 9.0),
    (1500.0, 12.0),
    (float("inf"), 14.0),
)
BUILDING_MIN_HEIGHT_M = 2.0
BUILDING_MAX_HEIGHT_M = 200.0

_NUMBER = re.compile(r"^\s*(-?\d+(?:[.,]\d+)?)\s*(m|metres?|meters?|ft|feet|')?\s*$", re.I)


def parse_length_m(text: str | None) -> float | None:
    """Parse an OSM length such as "12", "7.5 m" or "30 ft" to metres, None if unusable."""
    if text is None:
        return None
    match = _NUMBER.match(text)
    if not match:
        return None
    value = float(match.group(1).replace(",", "."))
    unit = (match.group(2) or "m").lower()
    return value * 0.3048 if unit in ("ft", "feet", "'") else value


def parse_number(text: str | None) -> float | None:
    """Parse a plain number such as building:levels or lanes, None if unusable."""
    if text is None:
        return None
    try:
        return float(text.strip().replace(",", "."))
    except ValueError:
        return None


def road_width_m(tags: Tags) -> tuple[float, str]:
    """Return (width in metres, source) where source is "tag", "lanes" or "default"."""
    width = parse_length_m(tags.get("width"))
    if width is not None and 0.3 <= width <= 60.0:
        return round(width, 2), "tag"
    lanes = parse_number(tags.get("lanes"))
    if lanes is not None and 1.0 <= lanes <= 12.0:
        return round(lanes * ROAD_LANE_WIDTH_M, 2), "lanes"
    return ROAD_WIDTH_BY_KIND_M.get(tags.get("highway", ""), ROAD_DEFAULT_WIDTH_M), "default"


def building_kind(tags: Tags) -> str:
    """Return the building kind: the building tag value, "yes" if untyped."""
    return tags.get("building") or "yes"


def building_height_m(tags: Tags, area_m2: float) -> tuple[float, str]:
    """Return (height in metres, source) where source is "tag", "levels" or "default"."""
    height = parse_length_m(tags.get("height") or tags.get("building:height"))
    if height is not None and BUILDING_MIN_HEIGHT_M <= height <= BUILDING_MAX_HEIGHT_M:
        return round(height, 2), "tag"
    levels = parse_number(tags.get("building:levels"))
    if levels is not None and 1.0 <= levels <= 60.0:
        return round(levels * LEVEL_HEIGHT_M + LEVEL_BASE_M, 2), "levels"
    by_kind = BUILDING_HEIGHT_BY_KIND_M.get(building_kind(tags))
    if by_kind is not None:
        return by_kind, "default"
    for max_area, assumed in BUILDING_HEIGHT_BY_AREA_M:
        if area_m2 <= max_area:
            return assumed, "default"
    return BUILDING_HEIGHT_BY_AREA_M[-1][1], "default"


def landcover_class(tags: Tags) -> int | None:
    """Return the landcover class id for an OSM area, None if the tags do not map."""
    for key in ("natural", "leisure", "landuse"):
        found = _LANDCOVER_BY_TAG[key].get(tags.get(key, ""))
        if found is not None:
            return found
    return None
