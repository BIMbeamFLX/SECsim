"""Offline tests for the texture export: catalog consistency, packing, sizes, manifest."""

import json
from pathlib import Path

from PIL import Image

from tools.assets import catalog, core, export


def make_entry(name: str, stem: str, source: str = "polyhaven") -> dict:
    """Build a fetch manifest entry for one texture file."""
    return {
        "asset": f"asset_{name}",
        "kind": "texture",
        "source": source,
        "page_url": f"https://example.invalid/{name}",
        "url": "https://dl.polyhaven.org/file/x.jpg",
        "license": "CC0-1.0",
        "path": f"{export.TEXTURE_DIR}/{name}/{stem}.jpg",
        "bytes": 1,
        "sha256": "a" * 64,
    }


def write_image(path: Path, size: int, colour: tuple[int, int, int]) -> None:
    """Write a flat test image."""
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.new("RGB", (size, size), colour).save(path, quality=95)


def test_catalog_names_are_unique_and_sized():
    names = [*catalog.POLYHAVEN_TEXTURES.values(), *catalog.AMBIENTCG_TEXTURES.values()]
    assert len(names) == len(set(names))
    assert set(names) == set(catalog.TEXTURE_TILE_M)
    assert all(0.2 <= size <= 30 for size in catalog.TEXTURE_TILE_M.values())
    assert "foam" not in names, "no layer uses foam: it is neither fetched nor shipped"
    for wanted in ("grass", "grass_lawn", "pebbles", "sand_dark", "calcada", "moss"):
        assert wanted in names


def test_download_host_of_ambientcg_is_allowed():
    assert core.is_allowed_url("https://acg-download.struffelproductions.com/file/x.zip")
    assert not core.is_allowed_url("http://acg-download.struffelproductions.com/file/x.zip")
    assert not core.is_allowed_url("https://struffelproductions.com/file/x.zip")


def test_group_texture_entries_ignores_other_kinds():
    entries = [make_entry("grass", "diff"), make_entry("grass", "nor")]
    entries.append(make_entry("ship", "hull") | {"kind": "model"})
    groups = export.group_texture_entries(entries)
    assert list(groups) == ["grass"]
    assert set(groups["grass"]) == {"diff", "nor"}


def test_list_missing_maps():
    assert export.list_missing_maps(["diff", "nor", "arm"]) == []
    assert export.list_missing_maps(["diff", "nor", "rough"]) == []
    assert export.list_missing_maps(["diff", "arm"]) == ["nor"]
    assert export.list_missing_maps(["diff", "nor", "ao"]) == ["arm|rough"]


def test_build_size_files_names_and_order():
    files = export.build_size_files("grass", 2048, (2048, 1024, 512))
    assert list(files) == ["2048", "1024", "512"]
    assert files["2048"] == {
        "map": "grass/diff.jpg",
        "normalMap": "grass/nor.jpg",
        "arm": "grass/arm.jpg",
    }
    assert files["512"]["arm"] == "grass/arm_512.jpg"
    small = export.build_size_files("moss", 1024, (2048, 1024, 512))
    assert list(small) == ["1024", "512"]
    assert small["1024"]["map"] == "moss/diff.jpg"


def test_pack_arm_channels():
    rough = Image.new("L", (4, 4), 200)
    ao = Image.new("L", (2, 2), 90)
    packed = export.pack_arm(rough, ao, None)
    assert packed.size == (4, 4)
    assert packed.getpixel((1, 1)) == (90, 200, 0)
    assert export.pack_arm(rough, None, Image.new("L", (4, 4), 7)).getpixel((0, 0)) == (255, 200, 7)


def test_measure_mean_srgb_is_linear_light():
    image = Image.new("RGB", (32, 32), (0, 0, 0))
    image.paste((255, 255, 255), (0, 0, 16, 32))
    mean = export.measure_mean_srgb(image)
    assert mean[0] == mean[1] == mean[2]
    assert 180 <= mean[0] <= 192
    assert export.measure_mean_srgb(Image.new("RGB", (8, 8), (40, 90, 200))) == [40, 90, 200]


def test_export_textures_derives_sizes_and_manifest(tmp_path):
    base = tmp_path / export.TEXTURE_DIR
    for stem, colour in (("diff", (80, 120, 40)), ("nor", (128, 128, 255)), ("arm", (255, 200, 0))):
        write_image(base / "grass" / f"{stem}.jpg", 2048, colour)
    write_image(base / "foam" / "diff.jpg", 1024, (200, 200, 200))
    write_image(base / "foam" / "nor.jpg", 1024, (128, 128, 255))
    write_image(base / "foam" / "rough.jpg", 1024, (60, 60, 60))
    entries = [make_entry("grass", stem) for stem in ("diff", "nor", "arm")]
    entries += [make_entry("foam", stem, "ambientcg") for stem in ("diff", "nor", "rough")]
    entries += [make_entry("gone", stem) for stem in ("diff", "nor", "arm")]

    assert export.export_textures(tmp_path, entries) == 1

    manifest = json.loads((base / export.MANIFEST_NAME).read_text(encoding="utf-8"))
    assert set(manifest["textures"]) == {"grass", "foam"}
    grass = manifest["textures"]["grass"]
    assert grass["license"] == "CC0-1.0"
    assert grass["source"] == "polyhaven"
    assert grass["repeatMeters"] == catalog.TEXTURE_TILE_M["grass"]
    assert list(grass["sizes"]) == ["2048", "1024", "512"]
    assert all(abs(a - b) <= 3 for a, b in zip(grass["mean"], (80, 120, 40), strict=True))
    for files in manifest["textures"].values():
        for size, roles in files["sizes"].items():
            for rel in roles.values():
                with Image.open(base / rel) as image:
                    assert image.size == (int(size), int(size))
    with Image.open(base / "foam" / "arm.jpg") as arm:
        red, green, blue = arm.getpixel((10, 10))
    assert red >= 250
    assert abs(green - 60) <= 3
    assert blue <= 5

    stamp = (base / "grass" / "diff_512.jpg").stat().st_mtime_ns
    assert export.export_textures(tmp_path, entries) == 1
    assert (base / "grass" / "diff_512.jpg").stat().st_mtime_ns == stamp


def test_export_textures_without_asset_directory_writes_nothing(tmp_path):
    assert export.export_textures(tmp_path, []) == 0
    assert not (tmp_path / export.TEXTURE_DIR).exists()
