"""Offline tests for the Meshy story figures: recipe, pins and the GLB helpers."""

import json
from pathlib import Path

import numpy as np
import pytest

from tools.assets import glb, own, story_meshy

ROOT = Path(__file__).resolve().parents[1]
HUMANS = {"avo", "bowline", "graca", "mapsky", "maxi", "rudi", "senhor-to", "sicher"}


def manifest() -> dict:
    return json.loads(story_meshy.MANIFEST.read_text(encoding="utf-8"))


def test_manifest_lists_nine_figures_with_sources_and_pins() -> None:
    figures = {f["asset"]: f for f in manifest()["figures"]}
    assert set(figures) == HUMANS | {"racoodni"}
    for name, entry in figures.items():
        assert entry["path"] == f"{story_meshy.DEST}/{name}.glb"
        assert entry["meshy"]["mesh"]
        assert len(entry["sha256"]) == 64
        assert 300_000 < entry["bytes"] <= 1_500_000
        assert 15_000 < entry["triangles"] <= 35_000
        assert set(entry["source_sha256"]) == set(entry["sources"])
        if name in HUMANS:
            assert entry["meshy"]["rig"]
            assert entry["clips"] == ["idle", "walk", "run"]
            assert 1.4 < entry["height_m"] < 1.9
        else:
            assert entry["clips"] == []
            assert entry["length_m"] == pytest.approx(0.47)


def test_own_manifest_pins_every_built_figure() -> None:
    pins = {e["path"]: e for e in own.load_own()}
    assert own.validate_own(list(pins.values())) == []
    for entry in manifest()["figures"]:
        assert pins[entry["path"]] == story_meshy.own_entry(entry)


def test_installed_figures_match_their_pins_when_present() -> None:
    for entry in manifest()["figures"]:
        path = ROOT / entry["path"]
        if not path.is_file():
            pytest.skip("asset folder not installed")
        assert own.matches(path, story_meshy.own_entry(entry))


def test_mean_quaternion_ignores_sign_flips() -> None:
    q = np.array([[0, 0, 0.1, 0.995], [0, 0, -0.1, -0.995], [0, 0, 0.1, 0.995]])
    mean = story_meshy.mean_quaternion(q / np.linalg.norm(q, axis=1, keepdims=True))
    assert np.allclose(mean, [0, 0, 0.1, 0.995] / np.linalg.norm([0.1, 0.995]))


def test_smooth_normals_join_seams_and_keep_creases() -> None:
    # Two triangles split along a shared, slightly bent seam, and one at a right angle.
    points = np.array(
        [
            [0, 0, 0],
            [1, 0, 0],
            [0, 1, 0],
            [1, 0, 0],
            [1, 1, 0.1],
            [0, 1, 0],
            [0, 0, 0],
            [0, 1, 0],
            [0, 0, -1],
        ],
        float,
    )
    tris = np.arange(9).reshape(3, 3)
    tris[2] = [6, 8, 7]
    area = np.cross(
        points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]]
    )
    flat = np.repeat(area / np.linalg.norm(area, axis=1, keepdims=True), 3, axis=0)
    smooth = story_meshy.smooth_normals(points, flat, tris, crease_deg=60)
    assert np.allclose(smooth[1], smooth[3])
    assert np.allclose(smooth[2], smooth[5])
    assert not np.allclose(smooth[1], flat[1])
    assert np.allclose(smooth[6:], flat[6:])


def tiny_rig() -> tuple[dict, dict]:
    doc = {
        "nodes": [
            {"name": "Hips", "translation": [0, 80, 0], "rotation": [0, 0, 0, 1]},
            {"name": "LeftArm", "translation": [0, 10, 0], "rotation": [0, 0, 0.38, 0.92]},
        ]
    }
    times = np.array([0, 0.5, 1], "<f4")
    swing = np.array([[0.2, 0, 0, 0.98], [0, 0, 0, 1], [-0.2, 0, 0, 0.98]], "<f4")
    walk = {
        ("Hips", "translation"): (times, np.array([[0, 82, 0]] * 3, "<f4")),
        ("LeftArm", "rotation"): (times, swing / np.linalg.norm(swing, axis=1, keepdims=True)),
        ("LeftArm", "scale"): (times, np.ones((3, 3), "<f4")),
    }
    return doc, walk


def test_idle_keeps_rest_pose_and_lowers_the_arms_to_the_walk_mean() -> None:
    doc, walk = tiny_rig()
    idle = story_meshy.idle_tracks(doc, walk)
    assert set(idle) == {("Hips", "translation"), ("LeftArm", "rotation")}
    assert np.allclose(idle[("Hips", "translation")][1], [[0, 80, 0]] * 2)
    assert idle[("Hips", "translation")][0].tolist() == [0, story_meshy.IDLE_SECONDS]
    keys = idle[("LeftArm", "rotation")][1]
    # The arm hangs at the walk mean and swings about it.
    assert np.allclose(story_meshy.mean_quaternion(keys.astype(float)), [0, 0, 0, 1], atol=1e-3)


def test_idle_breathes_in_a_closed_loop_about_model_axes() -> None:
    # The arm's parent is turned a quarter about y: the sway must still pitch about model x.
    doc = {
        "nodes": [
            {"name": "Hips", "rotation": [0, 0.7071068, 0, 0.7071068], "children": [1]},
            {"name": "LeftArm", "rotation": [0, 0, 0, 1]},
        ]
    }
    times = np.array([0, 1], "<f4")
    walk = {("LeftArm", "rotation"): (times, np.array([[0, 0, 0, 1]] * 2, "<f4"))}
    times, keys = story_meshy.idle_tracks(doc, walk)[("LeftArm", "rotation")]
    assert times[0] == 0 and times[-1] == pytest.approx(story_meshy.IDLE_SECONDS)
    assert np.diff(times) == pytest.approx(story_meshy.IDLE_STEP)
    assert np.allclose(keys[0], keys[-1], atol=1e-6)
    hips = np.array([0, 0.7071068, 0, 0.7071068])
    world = [story_meshy.quat_mul(hips, k.astype(float)) for k in keys]
    swing = [story_meshy.quat_mul(w, story_meshy.quat_inv(hips)) for w in world]
    peak = max(swing, key=lambda q: abs(q[0]))
    assert np.degrees(2 * np.arcsin(abs(peak[0]))) == pytest.approx(2.0, abs=0.05)
    assert np.allclose([q[1] for q in swing], 0, atol=1e-6)
    assert np.allclose([q[2] for q in swing], 0, atol=1e-6)


def test_place_static_scales_length_and_stands_on_the_ground() -> None:
    doc = {
        "asset": {"version": "2.0"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "matrix": story_meshy.IDENTITY["matrix"]}],
        "meshes": [{"primitives": [{"attributes": {}, "indices": 0}]}],
        "accessors": [],
        "bufferViews": [],
        "buffers": [],
    }
    out = bytearray()
    points = np.array([[-1, -0.5, -2], [1, -0.5, 2], [0, 0.5, 0]], float)
    normals = np.array([[0, 1, 0]] * 3, float)
    indices = np.array([0, 1, 2], "<u4")
    out.extend(indices.tobytes())
    doc["bufferViews"].append({"buffer": 0, "byteOffset": 0, "byteLength": 12})
    doc["accessors"].append({"bufferView": 0, "componentType": 5125, "count": 3, "type": "SCALAR"})
    attrs = doc["meshes"][0]["primitives"][0]["attributes"]
    attrs["POSITION"] = story_meshy.append_accessor(doc, out, points, "VEC3")
    attrs["NORMAL"] = story_meshy.append_accessor(doc, out, normals, "VEC3")
    placed_doc, binary = glb.read_glb(
        story_meshy.place_static(glb.write_glb(doc, bytes(out)), 0.47, 60)
    )
    attrs = placed_doc["meshes"][0]["primitives"][0]["attributes"]
    placed = story_meshy.read_accessor(placed_doc, binary, attrs["POSITION"])
    assert placed[:, 2].max() - placed[:, 2].min() == pytest.approx(0.47)
    assert placed[:, 1].min() == pytest.approx(0)
    assert placed[:, 0].min() == pytest.approx(-placed[:, 0].max())
    assert story_meshy.triangles(glb.write_glb(placed_doc, binary)) == 1


def test_region_faces_takes_sideways_faces_inside_the_box() -> None:
    points = np.array(
        [[0.2, 0.05, 0], [0.2, 0.08, 0], [0.2, 0.05, 0.03], [0, 0.05, 0], [0.03, 0.05, 0]],
        float,
    )
    tris = np.array([[0, 1, 2], [3, 4, 0]])
    side = story_meshy.region_faces(points, tris, [-0.3, 0, -0.1], [0.3, 0.1, 0.1], 0.5)
    assert side.tolist() == [True, False]
    outside = story_meshy.region_faces(points, tris, [-0.3, 0, 0.05], [0.3, 0.1, 0.1], 0.5)
    assert outside.tolist() == [False, False]


def test_face_colour_ignores_a_thin_line_across_the_face() -> None:
    image = np.full((64, 64, 3), 0.8)
    image[:, 30:32] = 0.1
    uv = np.array([[0.1, 0.1], [0.9, 0.1], [0.1, 0.9]])
    colour = story_meshy.face_colours(image, uv, np.array([[0, 1, 2]]))
    assert np.allclose(colour, 0.8)


def test_smoothing_is_held_by_the_rim_and_ignores_other_material() -> None:
    # A strip of four faces: dark cloth, held light rim, free mark, held light rim.
    key = np.arange(10)
    tris = np.array([[0, 1, 2], [1, 2, 3], [2, 3, 4], [3, 4, 5]])
    colour = np.array([[0.1] * 3, [0.8] * 3, [0.3] * 3, [0.8] * 3])
    free = np.array([False, False, True, False])
    held = np.array([False, True, False, True])
    vertex = story_meshy.smooth_colours(key, tris, colour, free, held, steps=20)
    assert np.allclose(vertex[[2, 3, 4]], 0.8, atol=1e-3)
    assert np.allclose(vertex[0], 0)


def test_repaint_fills_the_face_with_its_corner_colours_plus_grain() -> None:
    image = np.zeros((32, 32, 3))
    uv = np.array([[0.1, 0.1], [0.9, 0.1], [0.1, 0.9]])
    corners = np.array([[[0.5, 0.5, 0.5]] * 3])
    grain = np.full((32, 32, 3), 0.01)
    out = story_meshy.repaint_faces(image, uv, np.array([[0, 1, 2]]), corners, grain, 1.0)
    assert np.allclose(out[8, 8], 0.51)
    assert np.allclose(out[30, 30], 0)


def test_only_maxi_has_a_plain_texture_region() -> None:
    figures = {f["asset"]: f for f in manifest()["figures"]}
    assert [name for name, f in figures.items() if "plain_texture" in f] == ["maxi"]
    recipe = manifest()["recipe"]["plain_texture"]
    assert set(recipe) >= {"min_light", "smooth_steps", "grow_px", "grain"}
