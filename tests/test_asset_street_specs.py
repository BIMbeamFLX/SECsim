"""Offline tests for the street furniture recipes: pure data, no Blender, no network."""

import pytest

from tools.blender import asset_street_specs as specs


def test_names_are_unique_and_licences_known():
    names = [asset.name for asset in specs.ASSETS]
    assert len(names) == len(set(names))
    for asset in specs.ASSETS:
        assert asset.license in (specs.CC0, specs.CC_BY, specs.OWN)
        assert asset.kind in ("source", "planter", "built")
        assert asset.origin in ("foot", "wall")
        if asset.kind == "built":
            assert asset.builder and asset.layout in specs.LAYOUTS
        else:
            assert asset.parts


def test_part_budgets_fit_the_brief():
    """Near level at most 1500 triangles, far level at most 300, per prop."""
    for asset in specs.ASSETS:
        near = sum(part.triangles[0] for part in asset.parts)
        far = sum(part.triangles[1] for part in asset.parts)
        assert near <= 1500, asset.name
        assert far <= 300, asset.name
        for part in asset.parts:
            assert part.triangles[0] > part.triangles[1] > 0
            assert part.cell_px in (128, 256, 384, 512)
            assert part.file.startswith((specs.POLYHAVEN_DIR, specs.SKETCHFAB_DIR))


def test_credits_name_every_third_party_source():
    for asset in specs.ASSETS:
        if asset.kind == "planter":
            assert len(asset.sources) >= 2, asset.name
        for _title, author, page, licence in asset.sources:
            assert author and page.startswith(("https://", "tools/"))
            assert licence in (specs.CC0, specs.CC_BY, specs.OWN)
        if any(licence == specs.CC_BY for *_, licence in asset.sources):
            assert asset.license == specs.CC_BY, asset.name


@pytest.mark.parametrize("layout", sorted(specs.LAYOUTS))
def test_texture_regions_stay_inside_and_apart(layout):
    edge, regions = specs.LAYOUTS[layout]
    boxes = list(regions.values())
    for x0, y0, x1, y1 in boxes:
        assert 0 <= x0 < x1 <= edge and 0 <= y0 < y1 <= edge
    for i, a in enumerate(boxes):
        for b in boxes[i + 1 :]:
            assert a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1]
    for name in regions:
        u0, v0, u1, v1 = specs.region_uv(layout, name)
        assert 0 < u0 < u1 < 1 and 0 < v0 < v1 < 1


@pytest.mark.parametrize("sign", specs.SIGNS, ids=lambda sign: sign.name)
def test_sign_outlines_are_counter_clockwise_in_the_unit_square(sign):
    points = sign.outline
    assert all(0 <= u <= 1 and 0 <= v <= 1 for u, v in points)
    area = sum(
        points[i][0] * points[(i + 1) % len(points)][1]
        - points[(i + 1) % len(points)][0] * points[i][1]
        for i in range(len(points))
    )
    assert area > 0
    assert 0.5 <= sign.size_m[0] <= 0.95
    assert 2.2 <= sign.centre_m <= 2.6
    assert specs.sign_by_name(sign.name) is sign


def test_plant_sets_have_three_shrinking_levels():
    arts = [art for group in specs.VEG_GROUPS for art in group.arts] + [specs.AGAVE_VEG]
    assert {art.name for art in arts} >= {"strelitzia", "hydrangea", "agave", "aloe"}
    for art in arts:
        assert art.targets[0] > art.targets[1] > art.targets[2] > 0
        assert art.targets[0] <= 1500
        assert 0.3 <= art.height <= 2.0
