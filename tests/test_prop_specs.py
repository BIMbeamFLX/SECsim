"""Offline tests for the prop build recipes: pure functions only, no Blender, no network."""

import json

import pytest

from tools.blender import prop_specs
from tools.blender.prop_specs import PropSpec, credits_for, scale_factors, spec_by_name, write_index

REAL_SIZE_M = {
    "fisher_boat": ("y", 5, 8),
    "fishing_boat": ("y", 5, 8),
    "sailboat": ("y", 8, 12),
    "ship": ("y", 35, 45),
    "street_lamp": ("z", 4, 6),
    "street_lamp_b": ("z", 4, 6),
}


def test_names_are_unique_and_sources_typed():
    names = [spec.name for spec in prop_specs.SPECS]
    assert len(names) == len(set(names)) == 8
    for spec in prop_specs.SPECS:
        assert spec.license in (prop_specs.CC0, prop_specs.CC_BY)
        assert spec.source.suffix in (".glb", ".gltf")
        assert spec.triangles[0] >= spec.triangles[1] > 0
        assert spec.texture_px in (512, 1024, 2048)


@pytest.mark.parametrize("name", sorted(REAL_SIZE_M))
def test_real_sizes(name):
    axis, low, high = REAL_SIZE_M[name]
    assert low <= spec_by_name(name).fit_m[axis] <= high


def test_table_tennis_is_regulation_size():
    fit = spec_by_name("ping_pong_table").fit_m
    assert fit["x"] == 2.74
    assert fit["y"] == 1.525
    assert 0.76 < fit["z"] < 0.76 + 0.2


def test_ship_and_lamp_triangle_targets():
    assert spec_by_name("ship").triangles == (30000, 6000)
    assert spec_by_name("street_lamp").triangles == (3000, 500)


def test_poly_haven_sets_are_cc0_with_credits():
    for name in ("ship", "street_lamp", "chair"):
        spec = spec_by_name(name)
        assert spec.license == prop_specs.CC0
        assert spec.page_url.startswith("https://polyhaven.com/a/")
        assert credits_for(spec, [])["author"] == "Poly Haven"


def test_sketchfab_credits_come_from_the_credits_file():
    credits = [{"name": "sailboat", "title": "Sailboat", "author": "Sergei", "source": "https://x"}]
    found = credits_for(spec_by_name("sailboat"), credits)
    assert found == {
        "title": "Sailboat",
        "author": "Sergei",
        "author_url": "",
        "source": "https://x",
    }


def test_spec_by_name_unknown():
    with pytest.raises(KeyError):
        spec_by_name("submarine")


def test_scale_uniform_from_one_axis():
    spec = PropSpec(name="a", source=prop_specs.OUTPUT_DIR, license=prop_specs.CC0, fit_m={"y": 7})
    assert scale_factors(spec, (2.0, 3.5, 1.0)) == (2.0, 2.0, 2.0)


def test_scale_per_axis_fills_missing_with_mean():
    spec = PropSpec(
        name="a", source=prop_specs.OUTPUT_DIR, license=prop_specs.CC0, fit_m={"x": 2, "y": 9}
    )
    assert scale_factors(spec, (1.0, 3.0, 5.0)) == (2.0, 3.0, 2.5)


def test_scale_without_fit_is_identity():
    spec = PropSpec(name="a", source=prop_specs.OUTPUT_DIR, license=prop_specs.CC0)
    assert scale_factors(spec, (4.0, 5.0, 6.0)) == (1.0, 1.0, 1.0)


def test_sha256_of(tmp_path):
    path = tmp_path / "x.bin"
    path.write_bytes(b"abc")
    expected = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    assert prop_specs.sha256_of(path) == expected


def test_write_index_lists_complete_sets_only(tmp_path):
    for name, complete in (("ship", True), ("chair", False)):
        folder = tmp_path / name
        folder.mkdir()
        files = {"lod0.glb": {}, "lod1.glb": {}}
        (folder / "manifest.json").write_text(json.dumps({"files": files}), encoding="utf-8")
        (folder / "lod0.glb").write_bytes(b"x")
        if complete:
            (folder / "lod1.glb").write_bytes(b"x")
    assert write_index(tmp_path) == ["ship"]
    index = json.loads((tmp_path / "manifest.json").read_text(encoding="utf-8"))
    assert index == {"version": 1, "props": ["ship"]}
