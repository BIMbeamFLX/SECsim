"""Tests for tag rules, ring orientation and the vector layers."""

import pytest
from shapely.geometry import box

from tools.bake import rules, vector
from tools.bake.bake import filter_locations
from tools.bake.geo import BBox, Projection
from tools.bake.osm import element_polygons

PROJ = Projection(0.0, 0.0)
FRAME = box(-500.0, -500.0, 500.0, 500.0)


def geom(points_m: list[tuple[float, float]]) -> list[dict[str, float]]:
    """Build an Overpass geometry list from local (x, z) metres."""
    return [dict(zip(("lon", "lat"), PROJ.to_lonlat(x, z), strict=True)) for x, z in points_m]


def way(osm_id: int, points_m: list[tuple[float, float]], **tags: str) -> dict:
    """Build an Overpass way element; underscores in tag names stand for colons."""
    fixed = {k.replace("__", ":"): v for k, v in tags.items()}
    return {"type": "way", "id": osm_id, "tags": fixed, "geometry": geom(points_m)}


SQUARE_CW_FROM_ABOVE = [(0, 0), (10, 0), (10, 10), (0, 10), (0, 0)]


@pytest.mark.parametrize(
    ("text", "expected"),
    [("12", 12.0), ("7.5 m", 7.5), ("3,5m", 3.5), ("30 ft", 9.144), ("high", None), (None, None)],
)
def test_parse_length(text, expected):
    result = rules.parse_length_m(text)
    assert result == (pytest.approx(expected) if expected is not None else None)


def test_road_width_rules():
    assert rules.road_width_m({"highway": "residential", "width": "4.5", "lanes": "2"}) == (
        4.5,
        "tag",
    )
    assert rules.road_width_m({"highway": "primary", "lanes": "3"}) == (9.6, "lanes")
    assert rules.road_width_m({"highway": "steps"}) == (2.0, "default")
    assert rules.road_width_m({"highway": "path", "width": "narrow"}) == (1.5, "default")
    assert rules.road_width_m({"highway": "something_new"}) == (4.0, "default")


def test_building_height_rules():
    assert rules.building_height_m({"building": "yes", "height": "21 m"}, 100.0) == (21.0, "tag")
    assert rules.building_height_m({"building": "yes", "building:levels": "4"}, 100.0) == (
        13.0,
        "levels",
    )
    assert rules.building_height_m({"building": "church"}, 100.0) == (15.0, "default")
    assert rules.building_height_m({"building": "yes"}, 30.0) == (3.5, "default")
    assert rules.building_height_m({"building": "yes"}, 5000.0) == (14.0, "default")
    assert rules.building_height_m({"building": "yes", "height": "0"}, 100.0)[1] == "default"


def test_landcover_class_rules():
    assert rules.landcover_class({"landuse": "residential"}) == rules.LC_URBAN
    assert rules.landcover_class({"natural": "wood"}) == rules.LC_FOREST
    assert rules.landcover_class({"leisure": "park", "landuse": "residential"}) == rules.LC_GRASS
    assert rules.landcover_class({"natural": "beach"}) == rules.LC_SAND
    assert rules.landcover_class({"natural": "coastline"}) is None
    assert set(rules.LANDCOVER_DRAW_ORDER) == set(rules.LANDCOVER_CLASSES) - {0, 1}


def test_ring_orientation_seen_from_above():
    # x = east, z = south: east, then north (z falls), then west is counter-clockwise on a map.
    ccw = [[0.0, 0.0], [10.0, 0.0], [10.0, -10.0], [0.0, -10.0]]
    assert vector.is_ccw_from_above(ccw)
    assert not vector.is_ccw_from_above(ccw[::-1])
    assert vector.signed_area(ccw) == pytest.approx(-100.0)


def test_clean_ring_uncloses_dedupes_and_orients():
    ring = vector.clean_ring([(0, 0), (0, 0), (10, 0), (10, 10), (0, 10), (0, 0)])
    assert ring is not None and len(ring) == 4 and ring[0] != ring[-1]
    assert vector.is_ccw_from_above(ring)
    hole = vector.clean_ring([(0, 0), (10, 0), (10, -10), (0, -10)], ccw=False)
    assert hole is not None and not vector.is_ccw_from_above(hole)
    assert vector.clean_ring([(0, 0), (5, 5), (0, 0)]) is None
    assert vector.clean_ring([(0, 0), (5, 5), (10, 10)]) is None


def test_build_buildings_filters_and_fills_fields():
    outer = [(100, 100), (140, 100), (140, 140), (100, 140), (100, 100)]
    inner = [(110, 110), (130, 110), (130, 130), (110, 130), (110, 110)]
    relation = {
        "type": "relation",
        "id": 7,
        "tags": {"type": "multipolygon", "building": "apartments"},
        "members": [
            {"type": "way", "role": "outer", "geometry": geom(outer[:3])},
            {"type": "way", "role": "outer", "geometry": geom(outer[2:])},
            {"type": "way", "role": "inner", "geometry": geom(inner)},
        ],
    }
    elements = [
        way(1, SQUARE_CW_FROM_ABOVE, building="yes", building__levels="3", roof__shape="hipped"),
        way(2, [(0, 0), (1, 0), (1, 1), (0, 1), (0, 0)], building="yes"),
        way(3, [(0, 0), (5, 0), (9, 0)], building="yes"),
        way(4, [(900, 0), (920, 0), (920, 20), (900, 20), (900, 0)], building="yes"),
        way(5, SQUARE_CW_FROM_ABOVE, highway="pedestrian"),
        relation,
    ]
    buildings, stats = vector.build_buildings(elements, PROJ, FRAME)
    assert [b["id"] for b in buildings] == ["w1", "r7"]
    assert stats["discarded_degenerate"] == 2 and stats["discarded_outside"] == 1
    first, second = buildings
    assert first["height_m"] == 10.0 and first["levels"] == 3 and first["roof_shape"] == "hipped"
    assert first["height_source"] == "levels" and first["kind"] == "yes"
    assert len(first["ring"]) == 4 and vector.is_ccw_from_above(first["ring"])
    assert second["kind"] == "apartments" and second["height_m"] == 13.0
    assert len(second["holes"]) == 1 and not vector.is_ccw_from_above(second["holes"][0])


def test_multipolygon_assembles_split_outer():
    relation = {
        "type": "relation",
        "id": 1,
        "members": [
            {"type": "way", "role": "outer", "geometry": geom([(0, 0), (10, 0), (10, 10)])},
            {"type": "way", "role": "outer", "geometry": geom([(10, 10), (0, 10), (0, 0)])},
        ],
    }
    polygons = element_polygons(relation, PROJ)
    assert len(polygons) == 1 and polygons[0].area == pytest.approx(100.0, rel=1e-6)


def test_build_roads_clips_and_tags():
    elements = [
        way(1, [(-600, 0), (0, 0), (600, 0)], highway="secondary", lanes="2", name="Estrada"),
        way(2, [(0, -10), (0, 10)], highway="steps", bridge="yes", layer="1", surface="paved"),
        way(3, [(0, 0), (5, 0)], highway="proposed"),
        way(4, [(800, 0), (900, 0)], highway="path"),
        way(5, SQUARE_CW_FROM_ABOVE, highway="pedestrian", area="yes"),
        way(6, [(0, 0), (20, 0)], highway="service", tunnel="building_passage"),
    ]
    roads, areas, stats = vector.build_roads(elements, PROJ, FRAME)
    by_id = {r["id"]: r for r in roads}
    assert set(by_id) == {"w1", "w2", "w6"}
    assert by_id["w1"]["points"][0] == [-500.0, 0.0] and by_id["w1"]["points"][-1] == [500.0, 0.0]
    assert by_id["w1"]["width_m"] == 6.4 and by_id["w1"]["name"] == "Estrada"
    assert by_id["w1"]["bridge"] is False and by_id["w1"]["tunnel"] is False
    assert by_id["w2"]["bridge"] is True and by_id["w2"]["layer"] == 1
    assert by_id["w2"]["width_m"] == 2.0 and by_id["w2"]["surface"] == "paved"
    assert by_id["w6"]["tunnel"] is True
    assert len(areas) == 1 and areas[0]["kind"] == "pedestrian"
    assert stats["skipped_kind"] == 1 and stats["discarded_outside_or_degenerate"] == 1
    assert all("oneway" not in r for r in roads)


def test_build_roads_marks_one_way_streets():
    elements = [
        way(1, [(0, 0), (50, 0)], highway="residential", oneway="yes"),
        way(2, [(0, 10), (50, 10)], highway="residential", oneway="-1"),
        way(3, [(0, 20), (50, 20)], highway="tertiary", junction="roundabout"),
        way(4, [(0, 30), (50, 30)], highway="tertiary", junction="roundabout", oneway="no"),
        way(5, [(0, 40), (50, 40)], highway="residential"),
    ]
    roads, _, stats = vector.build_roads(elements, PROJ, FRAME)
    by_id = {r["id"]: r.get("oneway") for r in roads}
    assert by_id == {"w1": 1, "w2": -1, "w3": 1, "w4": None, "w5": None}
    assert stats["oneway"] == 3


def test_road_oneway_values():
    assert vector.road_oneway({"oneway": "true"}) == 1
    assert vector.road_oneway({"oneway": "reverse"}) == -1
    assert vector.road_oneway({"oneway": "alternating"}) == 0
    assert vector.road_oneway({"highway": "motorway"}) == 1
    assert vector.road_oneway({}) == 0


def test_build_features_sorts_elements():
    lon, lat = PROJ.to_lonlat(50.0, -50.0)
    far_lon, far_lat = PROJ.to_lonlat(5000.0, 0.0)
    big = [(-900, -100), (100, -100), (100, 100), (-900, 100), (-900, -100)]
    elements = [
        {"type": "node", "id": 1, "lon": lon, "lat": lat, "tags": {"natural": "tree"}},
        {"type": "node", "id": 2, "lon": far_lon, "lat": far_lat, "tags": {"natural": "tree"}},
        way(3, big, leisure="park", name="Jardim"),
        way(4, SQUARE_CW_FROM_ABOVE, leisure="swimming_pool"),
        way(5, [(0, 0), (60, 0)], man_made="pier"),
        way(6, SQUARE_CW_FROM_ABOVE, man_made="breakwater"),
        way(7, [(0, 0), (0, 100)], waterway="stream", name="Ribeira"),
        way(8, [(0, 200), (16, 200)], natural="tree_row"),
        way(9, [(0, 0), (60, 0)], natural="coastline"),
    ]
    pois = [
        {
            "type": "node",
            "id": 1,
            "lon": lon,
            "lat": lat,
            "tags": {"name": "Bar", "amenity": "bar"},
        },
        {
            "type": "way",
            "id": 2,
            "center": {"lon": lon, "lat": lat},
            "tags": {"name": "Museu", "tourism": "museum", "amenity": "x"},
        },
        {"type": "node", "id": 3, "lon": lon, "lat": lat, "tags": {"amenity": "bench"}},
    ]
    features, stats = vector.build_features(elements, pois, PROJ, FRAME)
    assert features["trees"] == [[50.0, -50.0], [0.0, 200.0], [8.0, 200.0], [16.0, 200.0]]
    assert len(features["areas"]) == 1
    park = features["areas"][0]
    assert park["kind"] == "park" and park["name"] == "Jardim"
    assert min(p[0] for p in park["ring"]) == -500.0 and vector.is_ccw_from_above(park["ring"])
    assert [w["kind"] for w in features["water"]] == ["swimming_pool"]
    assert features["piers"][0] == {
        "kind": "pier",
        "line": [[0.0, 0.0], [60.0, 0.0]],
        "width_m": 4.0,
    }
    assert "ring" in features["piers"][1] and features["piers"][1]["kind"] == "breakwater"
    assert features["waterways"][0]["name"] == "Ribeira"
    assert [(p["name"], p["kind"]) for p in features["pois"]] == [
        ("Bar", "bar"),
        ("Museu", "museum"),
    ]
    assert stats["trees"] == 4 and stats["trees_from_rows"] == 3


def test_filter_locations_keeps_only_bbox_and_marks_unverified():
    bbox = BBox(-16.94, 32.63, -16.89, 32.684)
    source = {
        "places": [
            {"nr": 1, "name": "Airport", "lat": 32.6979, "lon": -16.7745, "purpose": "Intro"},
            {"nr": 2, "name": "Coworking", "lat": 32.657, "lon": -16.915, "purpose": "Base"},
        ]
    }
    result = filter_locations(source, bbox, Projection(*bbox.origin))
    assert len(result) == 1
    place = result[0]
    assert (place["nr"], place["purpose"], place["verified"]) == (2, "Base", False)
    assert (place["x"], place["z"]) == (0.0, 0.0)
