"""Offline tests for the GLB post-processing and the per-tier sky files."""

import io
import json
import struct

import numpy as np
from PIL import Image

from tools.assets import glb, hdri


def jpeg(width: int, height: int) -> bytes:
    """Encode a small grey test image."""
    out = io.BytesIO()
    Image.new("RGB", (width, height), (90, 120, 150)).save(out, format="JPEG")
    return out.getvalue()


def sample_glb(image: bytes) -> bytes:
    """GLB with a 12-byte geometry view followed by one embedded image."""
    geometry = struct.pack("<3f", 1.0, 2.0, 3.0)
    doc = {
        "asset": {"version": "2.0", "generator": "test"},
        "buffers": [{"byteLength": 12 + len(image)}],
        "bufferViews": [
            {"buffer": 0, "byteOffset": 0, "byteLength": 12},
            {"buffer": 0, "byteOffset": 12, "byteLength": len(image)},
        ],
        "images": [{"bufferView": 1, "mimeType": "image/jpeg"}],
    }
    return glb.write_glb(doc, geometry + image)


def test_glb_round_trip_and_stamp() -> None:
    """Reading what was written gives the same content; stamping is idempotent."""
    doc, binary = glb.read_glb(sample_glb(jpeg(8, 8)))
    assert binary[:12] == struct.pack("<3f", 1.0, 2.0, 3.0)
    text = glb.copyright_text("Boat", "Someone", "CC-BY-4.0", "https://example.invalid/boat")
    assert text.startswith("Boat by Someone, CC-BY-4.0, https://example.invalid/boat; modified")
    assert glb.stamp(doc, text)
    assert not glb.stamp(doc, text)
    again, _ = glb.read_glb(glb.write_glb(doc, binary))
    assert again["asset"]["copyright"] == text
    assert again["asset"]["generator"] == "test"


def test_shrink_images_keeps_geometry_and_aligns_views() -> None:
    """Only the image shrinks; the geometry bytes and 4-byte alignment survive."""
    doc, binary = glb.read_glb(sample_glb(jpeg(64, 32)))
    assert glb.largest_image_px(doc, binary) == 64
    small_doc, small_binary = glb.shrink_images(doc, binary, 16)
    views = small_doc["bufferViews"]
    assert small_binary[:12] == binary[:12]
    assert all(view["byteOffset"] % 4 == 0 for view in views)
    assert small_doc["buffers"][0]["byteLength"] == len(small_binary)
    start, length = views[1]["byteOffset"], views[1]["byteLength"]
    with Image.open(io.BytesIO(small_binary[start : start + length])) as image:
        assert image.size == (16, 8)
    assert doc["bufferViews"][1]["byteLength"] != length, "the input document is not modified"


def test_process_prop_writes_tiers_and_records_files(tmp_path) -> None:
    """A prop with 1024 px textures gets a 512 copy, no 1024 copy, and all files listed."""
    (tmp_path / "lod0.glb").write_bytes(sample_glb(jpeg(1024, 1024)))
    (tmp_path / "lod1.glb").write_bytes(sample_glb(jpeg(8, 8)))
    (tmp_path / "lod0_1024.glb").write_bytes(b"stale")
    manifest = {"name": "boat", "title": "Boat", "author": "A", "license": "CC0-1.0"}
    (tmp_path / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    glb.process_prop(tmp_path)
    written = json.loads((tmp_path / "manifest.json").read_text(encoding="utf-8"))
    assert sorted(written["files"]) == ["lod0.glb", "lod0_512.glb", "lod1.glb"]
    assert not (tmp_path / "lod0_1024.glb").exists()
    doc, binary = glb.read_glb((tmp_path / "lod0_512.glb").read_bytes())
    assert glb.largest_image_px(doc, binary) == 512
    assert doc["asset"]["copyright"].startswith("Boat by A, CC0-1.0")


def test_rgbe_round_trip_and_downsample() -> None:
    """Decoded values stay within one mantissa step of the brightest channel of the pixel."""
    rng = np.random.default_rng(1)
    rgb = (rng.random((8, 32, 3)) * 50).astype(np.float32)
    rgb[0, :] = 0.0
    rgb[1, :] = 7.0
    decoded = hdri.decode_rgbe(hdri.encode_rgbe(rgb))
    assert decoded.shape == rgb.shape
    step = rgb.max(axis=2, keepdims=True) / 128
    assert np.all(np.abs(decoded - rgb) <= step)
    assert np.all(decoded[0] == 0.0)
    small = hdri.downsample(rgb, 4)
    assert small.shape == (2, 8, 3)
    assert np.isclose(small[0, 0, 0], rgb[:4, :4, 0].mean())


def test_derive_hdri_writes_one_file_per_width(tmp_path) -> None:
    """Every requested width gets a file next to the source, named <stem>_<width>.hdr."""
    source = tmp_path / "day.hdr"
    source.write_bytes(hdri.encode_rgbe(np.ones((16, 64, 3), dtype=np.float32)))
    written = hdri.derive_hdri(source, (32, 16))
    assert [path.name for path in written] == ["day_32.hdr", "day_16.hdr"]
    assert hdri.decode_rgbe(written[1].read_bytes()).shape == (4, 16, 3)
    assert hdri.derive_hdri(source, (32, 16)) == [], "fresh copies are not written again"


def test_check_downloads_reports_missing_and_differing(tmp_path) -> None:
    """A missing model.glb and one with other bytes are reported separately."""
    from tools.assets import sketchfab

    records = [
        {"name": "a", "bytes": 3, "sha256_download": ""},
        {"name": "b", "bytes": 3, "sha256_download": ""},
    ]
    (tmp_path / "b").mkdir()
    (tmp_path / "b" / "model.glb").write_bytes(b"four")
    assert sketchfab.check_downloads(records, tmp_path) == (["a"], ["b"])
