"""Offline tests for the asset fetch tool: pure functions only, no network."""

import pytest

from tools.assets import core
from tools.assets.verify import count_gltf_triangles, list_gltf_uris

SHA = "a" * 64


def make_entry(**over):
    entry = {
        "asset": "dark_rock_02",
        "kind": "texture",
        "source": "polyhaven",
        "page_url": "https://polyhaven.com/a/dark_rock_02",
        "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/x/x_diff_2k.jpg",
        "license": "CC0-1.0",
        "path": "apps/web/public/assets/textures/basalt_rock/diff.jpg",
        "bytes": 1234,
        "sha256": SHA,
    }
    return entry | over


@pytest.mark.parametrize(
    "name",
    ["a.jpg", "textures/a_1k.jpg", "deep/er/file.bin", "Grass004_1K-JPG_Color.jpg"],
)
def test_safe_member_accepts_relative(name):
    assert core.is_safe_member(name)


@pytest.mark.parametrize(
    "name",
    ["", "/etc/passwd", "../a.jpg", "a/../../b.jpg", "a/./b.jpg", "a//b.jpg", "C:/x.jpg"]
    + ["a\\..\\b.jpg", "dir/", "a\x00.jpg", ".."],
)
def test_safe_member_rejects_escapes(name):
    assert not core.is_safe_member(name)


def test_allowed_url():
    assert core.is_allowed_url("https://api.polyhaven.com/files/x")
    assert core.is_allowed_url("https://ambientcg.com/get?file=Grass004_1K-JPG.zip")
    assert not core.is_allowed_url("http://dl.polyhaven.org/x.jpg")
    assert not core.is_allowed_url("https://evil.example/dl.polyhaven.org/x.jpg")
    assert not core.is_allowed_url("https://dl.polyhaven.org.evil.example/x.jpg")


def test_kept_extensions():
    assert core.has_kept_ext("a/b.JPG")
    assert core.has_kept_ext("scene.gltf")
    assert not core.has_kept_ext("run.py")
    assert not core.has_kept_ext("model.blend")
    assert not core.has_kept_ext("noext")


def test_build_target_path():
    base = "apps/web/public/assets"
    assert (
        core.build_target_path("texture", "grass", "diff.jpg") == f"{base}/textures/grass/diff.jpg"
    )
    assert core.build_target_path("hdri", "day", "hdr") == f"{base}/hdri/day.hdr"
    path = core.build_target_path("model", "ship", "textures/hull_1k.jpg")
    assert path == "assets-incoming/polyhaven/models/ship/textures/hull_1k.jpg"


@pytest.mark.parametrize(
    ("kind", "name", "rel"),
    [
        ("texture", "grass", "../diff.jpg"),
        ("texture", "../grass", "diff.jpg"),
        ("texture", "grass", "evil.py"),
        ("model", "ship", "/abs.bin"),
        ("hdri", "day", "jpg"),
        ("sound", "x", "a.jpg"),
    ],
)
def test_build_target_path_rejects(kind, name, rel):
    with pytest.raises(ValueError):
        core.build_target_path(kind, name, rel)


def test_validate_manifest_ok():
    member = make_entry(
        source="ambientcg",
        url="https://ambientcg.com/get?file=Grass004_1K-JPG.zip",
        path="apps/web/public/assets/textures/grass/diff.jpg",
        member="Grass004_1K-JPG_Color.jpg",
    )
    assert core.validate_manifest([make_entry(), member]) == []


@pytest.mark.parametrize(
    "over",
    [
        {"url": "https://example.com/x.jpg"},
        {"license": "CC-BY-4.0"},
        {"path": "apps/web/src/x.jpg"},
        {"path": "apps/web/public/assets/textures/../../x.jpg"},
        {"path": "apps/web/public/assets/textures/a/x.exe"},
        {"path": "apps/web/public/assets/models/a/x.jpg"},
        {"bytes": 0},
        {"bytes": 61 * 1024 * 1024},
        {"bytes": "12"},
        {"sha256": "abc"},
        {"source": "sketchfab"},
        {"kind": "sound"},
        {"member": "../x.jpg"},
    ],
)
def test_validate_manifest_rejects(over):
    assert core.validate_manifest([make_entry(**over)])


def test_validate_manifest_structure():
    assert core.validate_manifest({}) == ["manifest is not a list"]
    assert core.validate_manifest(["x"])
    broken = make_entry()
    del broken["sha256"]
    assert "missing keys" in core.validate_manifest([broken])[0]
    assert any("duplicate" in e for e in core.validate_manifest([make_entry(), make_entry()]))


def node(name, size=10):
    return {"url": f"https://dl.polyhaven.org/file/{name}", "size": size, "md5": "m"}


def test_plan_polyhaven_texture():
    files = {
        "Diffuse": {"2k": {"jpg": node("d.jpg"), "png": node("d.png")}},
        "nor_gl": {"2k": {"jpg": node("n.jpg")}},
        "nor_dx": {"2k": {"jpg": node("x.jpg")}},
        "arm": {"2k": {"jpg": node("a.jpg")}, "4k": {"jpg": node("a4.jpg")}},
    }
    entries = core.plan_polyhaven_texture("rock_3", "coast_rock", files)
    assert [e["path"].rsplit("/", 1)[1] for e in entries] == ["diff.jpg", "nor.jpg", "arm.jpg"]
    assert [e["url"].rsplit("/", 1)[1] for e in entries] == ["d.jpg", "n.jpg", "a.jpg"]
    assert entries[0]["page_url"] == "https://polyhaven.com/a/rock_3"
    del files["arm"]
    with pytest.raises(KeyError):
        core.plan_polyhaven_texture("rock_3", "coast_rock", files)


def test_plan_polyhaven_hdri_prefers_hdr():
    files = {"hdri": {"2k": {"exr": node("s.exr"), "hdr": node("s.hdr")}}}
    assert core.plan_polyhaven_hdri("sky", "day", files)[0]["path"].endswith("hdri/day.hdr")
    del files["hdri"]["2k"]["hdr"]
    assert core.plan_polyhaven_hdri("sky", "day", files)[0]["path"].endswith("hdri/day.exr")
    with pytest.raises(KeyError):
        core.plan_polyhaven_hdri("sky", "day", {"hdri": {"4k": {}}})


def test_plan_polyhaven_model_keeps_structure():
    include = {"textures/m_diff_1k.jpg": node("t.jpg"), "m.bin": node("m.bin")}
    files = {"gltf": {"1k": {"gltf": node("Models/gltf/1k/m/m_1k.gltf") | {"include": include}}}}
    paths = [e["path"] for e in core.plan_polyhaven_model("m", "ship", files)]
    base = "assets-incoming/polyhaven/models/ship"
    assert paths == [f"{base}/m_1k.gltf", f"{base}/m.bin", f"{base}/textures/m_diff_1k.jpg"]
    include["../../escape.bin"] = node("e.bin")
    with pytest.raises(ValueError):
        core.plan_polyhaven_model("m", "ship", files)


def test_pick_ambientcg_texture_members():
    members = [
        "Grass004.png",
        "Grass004_1K-JPG.usdc",
        "Grass004_1K-JPG_AmbientOcclusion.jpg",
        "Grass004_1K-JPG_Color.jpg",
        "Grass004_1K-JPG_Displacement.jpg",
        "Grass004_1K-JPG_NormalDX.jpg",
        "Grass004_1K-JPG_NormalGL.jpg",
        "Grass004_1K-JPG_Roughness.jpg",
        "../x_Color.jpg",
    ]
    assert core.pick_ambientcg_texture_members(members) == {
        "ao.jpg": "Grass004_1K-JPG_AmbientOcclusion.jpg",
        "diff.jpg": "Grass004_1K-JPG_Color.jpg",
        "nor.jpg": "Grass004_1K-JPG_NormalGL.jpg",
        "rough.jpg": "Grass004_1K-JPG_Roughness.jpg",
    }
    with pytest.raises(KeyError):
        core.pick_ambientcg_texture_members(["A_1K-JPG_Color.jpg", "A_1K-JPG_NormalDX.jpg"])


def test_pick_ambientcg_hdri_member():
    assert core.pick_ambientcg_hdri_member(["a.jpg", "S_2K-HDR.exr"]) == "S_2K-HDR.exr"
    assert core.pick_ambientcg_hdri_member(["S.exr", "S.hdr"]) == "S.hdr"
    with pytest.raises(KeyError):
        core.pick_ambientcg_hdri_member(["a.jpg", "../S.hdr"])


def test_gltf_helpers():
    gltf = {
        "buffers": [{"uri": "m.bin"}, {"uri": "data:application/octet-stream;base64,AA=="}],
        "images": [{"uri": "textures/a%20b.jpg"}, {"bufferView": 0}],
        "accessors": [{"count": 300}, {"count": 90}],
        "meshes": [
            {
                "primitives": [
                    {"indices": 0, "attributes": {"POSITION": 1}},
                    {"attributes": {"POSITION": 1}},
                    {"indices": 0, "mode": 1},
                ]
            }
        ],
    }
    assert list_gltf_uris(gltf) == ["m.bin", "textures/a b.jpg"]
    assert count_gltf_triangles(gltf) == 130


def test_validate_manifest_polypizza_model():
    entry = make_entry(
        asset="crowd_tee_m",
        kind="model",
        source="polypizza",
        page_url="https://poly.pizza/m/kZ3DmIoGip",
        url="https://static.poly.pizza/90a9e2d4-053f-42f1-99a2-8f5e1180ea7f.glb",
        path="assets-incoming/polypizza/kZ3DmIoGip/model.glb",
    )
    assert core.validate_manifest([entry]) == []
    elsewhere = {**entry, "path": "assets-incoming/polyhaven/models/tee/model.glb"}
    assert core.validate_manifest([elsewhere])
    assert core.is_allowed_url("https://static.poly.pizza/x.glb")


def test_plan_polypizza_model_pins_the_catalog_file():
    item = {"id": "x43lOScTpN", "url": "https://static.poly.pizza/a.glb", "bytes": 10}
    entry = core.plan_polypizza_model("vehicles_taxi", item | {"sha256": "0" * 64})
    assert entry["path"] == "assets-incoming/polypizza/x43lOScTpN/model.glb"
    assert entry["page_url"] == "https://poly.pizza/m/x43lOScTpN"
    assert entry["sha256"] == "0" * 64 and entry["bytes"] == 10
    assert core.validate_manifest([entry]) == []
    with pytest.raises(ValueError):
        core.plan_polypizza_model("bad", item | {"id": "../x", "sha256": "0" * 64})
