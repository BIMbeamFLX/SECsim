"""Post-process the built GLBs: licence note in asset.copyright, smaller texture copies per tier.

Runs after tools/blender (prop_build.py, veg_build.py); needs no Blender.
"""

import hashlib
import io
import json
import logging
import struct
from pathlib import Path
from typing import Any

from PIL import Image

from . import core

log = logging.getLogger("assets")

PROPS_DIR = f"{core.ASSET_ROOT}/models/props"
VEG_DIR = f"{core.ASSET_ROOT}/models/veg"
# Longest texture edge of the lighter copies of lod0.glb (PROP_TEXTURE_LIMIT in library.ts).
TEXTURE_TIERS = (512, 1024)
JPEG_QUALITY = 88
_MAGIC = b"glTF"
_JSON = b"JSON"
_BIN = b"BIN\x00"

Doc = dict[str, Any]


def read_glb(data: bytes) -> tuple[Doc, bytes]:
    """Split a binary glTF into its JSON document and its binary chunk."""
    magic, version, _length = struct.unpack_from("<4sII", data, 0)
    if magic != _MAGIC or version != 2:
        raise ValueError("not a glTF 2.0 binary")
    json_length, json_type = struct.unpack_from("<I4s", data, 12)
    if json_type != _JSON:
        raise ValueError("first chunk is not JSON")
    doc = json.loads(data[20 : 20 + json_length])
    offset = 20 + json_length
    binary = b""
    if offset + 8 <= len(data):
        bin_length, bin_type = struct.unpack_from("<I4s", data, offset)
        if bin_type == _BIN:
            binary = data[offset + 8 : offset + 8 + bin_length]
    return doc, binary


def _pad(data: bytes, filler: bytes) -> bytes:
    return data + filler * (-len(data) % 4)


def write_glb(doc: Doc, binary: bytes) -> bytes:
    """Assemble a binary glTF from a JSON document and a binary chunk."""
    text = _pad(json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode(), b" ")
    chunks = struct.pack("<I4s", len(text), _JSON) + text
    if binary:
        body = _pad(binary, b"\x00")
        chunks += struct.pack("<I4s", len(body), _BIN) + body
    return struct.pack("<4sII", _MAGIC, 2, 12 + len(chunks)) + chunks


def copyright_text(title: str, author: str, license_id: str, source: str) -> str:
    """Licence note for asset.copyright: title, author, licence, page, and that it was changed."""
    parts = [f"{title} by {author}" if author else title, license_id, source]
    return ", ".join(part for part in parts if part) + "; modified for SEC Simulator"


def stamp(doc: Doc, text: str) -> bool:
    """Set asset.copyright; returns True if the document changed."""
    asset = doc.setdefault("asset", {"version": "2.0"})
    if asset.get("copyright") == text:
        return False
    asset["copyright"] = text
    return True


def largest_image_px(doc: Doc, binary: bytes) -> int:
    """Longest edge over all embedded images, 0 if there are none."""
    largest = 0
    for _index, blob in _image_blobs(doc, binary):
        with Image.open(io.BytesIO(blob)) as image:
            largest = max(largest, *image.size)
    return largest


def _view_bytes(doc: Doc, binary: bytes) -> list[bytes]:
    views = doc.get("bufferViews", [])
    if any(view.get("buffer", 0) != 0 for view in views):
        raise ValueError("more than one buffer")
    return [
        binary[view.get("byteOffset", 0) : view.get("byteOffset", 0) + view["byteLength"]]
        for view in views
    ]


def _image_blobs(doc: Doc, binary: bytes) -> list[tuple[int, bytes]]:
    views = _view_bytes(doc, binary)
    return [
        (image["bufferView"], views[image["bufferView"]])
        for image in doc.get("images", [])
        if "bufferView" in image
    ]


def _shrink(blob: bytes, mime: str, limit: int) -> bytes | None:
    """Re-encoded image no longer than limit on its longest edge, or None if it fits."""
    with Image.open(io.BytesIO(blob)) as image:
        width, height = image.size
        if max(width, height) <= limit:
            return None
        factor = limit / max(width, height)
        size = (max(1, round(width * factor)), max(1, round(height * factor)))
        out = io.BytesIO()
        if mime == "image/png":
            image.resize(size, Image.Resampling.LANCZOS).save(out, format="PNG", optimize=True)
        else:
            small = image.convert("RGB").resize(size, Image.Resampling.LANCZOS)
            small.save(out, format="JPEG", quality=JPEG_QUALITY)
        return out.getvalue()


def shrink_images(doc: Doc, binary: bytes, limit: int) -> tuple[Doc, bytes]:
    """Copy of the GLB content with every embedded image scaled down to limit pixels."""
    doc = json.loads(json.dumps(doc))
    blobs = _view_bytes(doc, binary)
    for image in doc.get("images", []):
        if "bufferView" not in image:
            continue
        index = image["bufferView"]
        small = _shrink(blobs[index], str(image.get("mimeType", "image/jpeg")), limit)
        if small is not None:
            blobs[index] = small
    packed = bytearray()
    for view, blob in zip(doc.get("bufferViews", []), blobs, strict=True):
        packed += b"\x00" * (-len(packed) % 4)
        view["byteOffset"] = len(packed)
        view["byteLength"] = len(blob)
        packed += blob
    if doc.get("buffers"):
        doc["buffers"][0]["byteLength"] = len(packed)
    return doc, bytes(packed)


def _write_if_changed(path: Path, data: bytes) -> bool:
    if path.is_file() and path.read_bytes() == data:
        return False
    path.write_bytes(data)
    return True


def _stamp_file(path: Path, text: str) -> tuple[Doc, bytes]:
    doc, binary = read_glb(path.read_bytes())
    if stamp(doc, text):
        path.write_bytes(write_glb(doc, binary))
    return doc, binary


def tier_name(limit: int) -> str:
    """File name of the copy of lod0.glb whose textures are at most limit pixels."""
    return f"lod0_{limit}.glb"


def process_prop(folder: Path) -> None:
    """Stamp lod0/lod1, write the lighter lod0 copies and record all files in manifest.json."""
    manifest_path = folder / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    text = copyright_text(
        str(manifest.get("title", folder.name)),
        str(manifest.get("author", "")),
        str(manifest.get("license", "")),
        str(manifest.get("source", "")),
    )
    doc, binary = _stamp_file(folder / "lod0.glb", text)
    _stamp_file(folder / "lod1.glb", text)
    largest = largest_image_px(doc, binary)
    for limit in TEXTURE_TIERS:
        target = folder / tier_name(limit)
        if largest > limit:
            small_doc, small_binary = shrink_images(doc, binary, limit)
            _write_if_changed(target, write_glb(small_doc, small_binary))
        elif target.is_file():
            target.unlink()
    files: dict[str, dict[str, int | str]] = {}
    for name in ["lod0.glb", "lod1.glb", *(tier_name(limit) for limit in TEXTURE_TIERS)]:
        path = folder / name
        if path.is_file():
            data = path.read_bytes()
            files[name] = {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    if manifest.get("files") != files:
        manifest["files"] = files
        manifest_path.write_text(
            json.dumps(manifest, indent=1, ensure_ascii=False) + "\n", encoding="utf-8"
        )


def process_veg(folder: Path) -> None:
    """Stamp every LOD of every plant listed in veg/manifest.json."""
    manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    for plant in manifest.get("plants", []):
        text = copyright_text(
            str(plant.get("title", plant.get("name", ""))),
            str(plant.get("author", "")),
            str(plant.get("license", "")),
            str(plant.get("source", "")),
        )
        for lod in plant.get("lods", []):
            path = folder / str(lod["file"])
            if core.is_safe_member(str(lod["file"])) and path.is_file():
                _stamp_file(path, text)


def export_models(root: Path) -> int:
    """Post-process all built props and plants that exist. Returns the problem count."""
    problems = 0
    props = root / PROPS_DIR
    folders = sorted(props.iterdir()) if props.is_dir() else []
    jobs = [(folder, process_prop) for folder in folders if (folder / "manifest.json").is_file()]
    veg = root / VEG_DIR
    if (veg / "manifest.json").is_file():
        jobs.append((veg, process_veg))
    for folder, job in jobs:
        try:
            job(folder)
        except (OSError, ValueError, KeyError, struct.error) as exc:
            problems += 1
            log.warning("SKIPPED %s: %s: %s", folder.as_posix(), type(exc).__name__, exc)
    log.info("models: %d folders post-processed", len(jobs) - problems)
    return problems
