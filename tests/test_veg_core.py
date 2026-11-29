"""Pure helpers of the plant build (tools/blender/veg_core.py); no Blender, no network."""

import math
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools" / "blender"))

import veg_core as core  # noqa: E402


def strip(base, tip, width, offset=0):
    """Flat leaflet-like strip of two quads from base to tip as an indexed mesh."""
    base = np.array(base, float)
    tip = np.array(tip, float)
    mid = (base + tip) / 2
    side = np.array([0.0, width / 2, 0.0])
    pos = np.array(
        [base - side, base + side, mid - side, mid + side, tip - side * 0.2, tip + side * 0.2]
    )
    uv = np.array([[0, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [1, 1]], float)
    tri = np.array([[0, 1, 3], [0, 3, 2], [2, 3, 5], [2, 5, 4]]) + offset
    return pos, uv, tri


def tube(length, radius, rings=6, sides=8):
    """Tube along +x with u around and v along."""
    pos, uv, tri = [], [], []
    for k in range(rings + 1):
        for s in range(sides + 1):
            angle = s / sides * 2 * math.pi
            pos.append([length * k / rings, radius * math.cos(angle), 1 + radius * math.sin(angle)])
            uv.append([s / sides, k / rings])
    for k in range(rings):
        for s in range(sides):
            a = k * (sides + 1) + s
            b = a + sides + 1
            tri += [[a, a + 1, b + 1], [a, b + 1, b]]
    return np.array(pos, float), np.array(uv, float), np.array(tri)


def test_pack_places_rectangles_without_overlap():
    sizes = {"a": (496, 496), "b": (32, 496), "c": (508, 256), "d": (252, 256), "e": (64, 64)}
    rects = core.pack(sizes, {key: (1, 1) for key in sizes})
    assert {rect.key for rect in rects} == set(sizes)
    for rect in rects:
        assert rect.x >= core.GUTTER_PX and rect.y >= core.GUTTER_PX
        assert rect.x + rect.w + core.GUTTER_PX <= core.ATLAS_PX
        assert rect.y + rect.h + core.GUTTER_PX <= core.ATLAS_PX
    for i, a in enumerate(rects):
        for b in rects[i + 1 :]:
            apart_x = a.x + a.w + core.GUTTER_PX <= b.x or b.x + b.w + core.GUTTER_PX <= a.x
            apart_y = a.y + a.h + core.GUTTER_PX <= b.y or b.y + b.h + core.GUTTER_PX <= a.y
            assert apart_x or apart_y


def test_pack_shrinks_until_everything_fits():
    sizes = {f"r{i}": (600, 600) for i in range(4)}
    rects = core.pack(sizes, {key: (1, 1) for key in sizes})
    assert len(rects) == 4
    assert all(rect.w < 600 for rect in rects)


def test_pack_gives_up_on_impossible_input():
    sizes = {f"r{i}": (1000, 1000) for i in range(40)}
    with pytest.raises(RuntimeError):
        core.pack(sizes, {key: (1, 1) for key in sizes})


def test_bleed_fills_transparent_texels_with_neighbour_colour():
    rgba = np.zeros((8, 8, 4), np.float32)
    rgba[3:5, 3:5] = [0.2, 0.6, 0.1, 1.0]
    out = core.bleed(rgba)
    assert np.allclose(out[..., :3], [0.2, 0.6, 0.1], atol=1e-5)
    assert np.array_equal(out[..., 3], rgba[..., 3])


def test_unwrap_repeats_moves_patches_into_the_first_tile():
    pos, uv, tri = strip([0, 0, 0], [1, 0, 0], 0.2)
    uv = uv + [3.0, -2.0]
    uv[:, 0] *= 1.0
    part = core.Part("p", "m", pos, uv.copy(), tri)
    assert core.unwrap_repeats(part) == (1, 1)
    assert part.uv.min() >= -1e-6 and part.uv.max() <= 1 + 1e-6

    wide = core.Part("p", "m", pos, uv * [2.5, 1.0], tri)
    assert core.unwrap_repeats(wide) == (3, 1)


def test_islands_follow_geometry_not_vertex_splits():
    a_pos, a_uv, a_tri = strip([0, 0, 0], [1, 0, 0], 0.2)
    b_pos, b_uv, b_tri = strip([0, 5, 0], [1, 5, 0], 0.2, offset=6)
    part = core.Part(
        "p",
        "m",
        np.concatenate([a_pos, b_pos]),
        np.concatenate([a_uv, b_uv]),
        np.concatenate([a_tri, b_tri]),
    )
    found = core.islands(part)
    assert sorted(len(ids) for ids in found) == [6, 6]


def test_stem_spine_runs_from_the_axis_outwards():
    pos, uv, tri = tube(2.0, 0.05)
    stem = core.Part("stem", "leaf stk", pos[::-1].copy(), uv[::-1].copy(), len(pos) - 1 - tri)
    (spine,) = core.stem_spines(stem, 4)
    assert spine.axis == 1
    assert spine.centres.shape == (5, 3)
    assert np.hypot(*spine.centres[0, :2]) < np.hypot(*spine.centres[-1, :2])
    assert np.allclose(spine.radii, 0.05, atol=0.01)
    soup = core.stem_tubes([spine], 3)
    assert soup.triangles == 4 * 3 * 2
    ribbon = core.stem_tubes([spine], 2)
    assert ribbon.triangles == 4 * 2 * 2


def test_leaflets_attach_to_the_stem_and_become_triangles_or_blades():
    stem_pos, stem_uv, stem_tri = tube(2.0, 0.03)
    stem = core.Part("stem", "leaf stk", stem_pos, stem_uv, stem_tri)
    spines = core.stem_spines(stem, 8)
    pos, uv, tri = [], [], []
    count = 12
    for n in range(count):
        x = 0.2 + 1.6 * n / (count - 1)
        for sign in (-1, 1):
            p, t, f = strip(
                [x, sign * 0.03, 1], [x + 0.1, sign * 0.5, 1], 0.04, offset=len(pos) * 6
            )
            p = p[:, [0, 1, 2]]
            pos.append(p)
            uv.append(t)
            tri.append(f)
    leaves = core.Part(
        "leaves", "leaflet", np.concatenate(pos), np.concatenate(uv), np.concatenate(tri)
    )
    leaflets = core.read_leaflets(leaves, spines)
    assert len(leaflets) == count * 2
    for leaf in leaflets:
        assert abs(leaf.base[1]) < abs(leaf.tip[1])
    assert {leaf.flank for leaf in leaflets} == {0, 1}
    assert core.leaflet_points(leaflets, 1, 1.0).triangles == count * 2
    assert core.leaflet_points(leaflets, 3, 2.0).triangles == count * 2 // 3
    blades = core.leaflet_blades(leaflets, 4)
    assert 0 < blades.triangles <= count
    assert np.isfinite(blades.pos).all()


def test_trunk_reaches_below_ground_and_keeps_uvs_inside_its_rectangle():
    rect = core.Rect("bark", 2, 2, 496, 496, (1, 1))
    trunk = core.Trunk(height=6.0, radius=0.36, lean=0.25)
    for lod, sides in enumerate(trunk.sides):
        soup = core.trunk_soup(trunk, rect, lod)
        assert soup.triangles % (sides * 2) == 0
        assert soup.pos[:, 2].min() < -0.3
        assert soup.pos[:, 2].max() == pytest.approx(6.0, abs=1e-4)
        assert soup.uv.min() >= rect.x / core.ATLAS_PX
        assert soup.uv.max() <= (rect.x + rect.w) / core.ATLAS_PX
        # Every side triangle must span the bark tile vertically, including coarse levels.
        v_spans = np.ptp(soup.uv[:, 1].reshape(-1, 3), axis=1)
        np.testing.assert_allclose(v_spans, (rect.h - 1) / core.ATLAS_PX)
    assert core.trunk_soup(trunk, rect, 0).triangles > core.trunk_soup(trunk, rect, 2).triangles


def test_soup_moved_scales_turns_and_shifts():
    soup = core.Soup(
        np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1]], np.float32), np.zeros((3, 2), np.float32)
    )
    moved = soup.moved(2.0, math.pi / 2, (0, 0, 5))
    assert np.allclose(moved.pos[0], [0, 2, 5], atol=1e-5)
    assert np.allclose(moved.pos[2], [0, 0, 7], atol=1e-5)
    assert core.Soup.join([soup, moved]).triangles == 2
    assert core.Soup.join([]).triangles == 0


def test_foot_centre_is_the_lowest_part():
    pos = np.array([[0.2, 0.1, 0.0], [0.22, 0.1, 0.01], [3, 3, 2.0], [-3, 1, 2.5]])
    centre = core.foot_centre(pos)
    assert centre[2] == 0.0
    assert centre[0] == pytest.approx(0.21)
