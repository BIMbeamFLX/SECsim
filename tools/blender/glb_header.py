"""Read only the glTF header of GLB files and print size, triangles, meshes, materials and textures.

Usage: python -I glb_header.py <file-or-folder> [...] [--json out.json]
"""

from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

GLB_MAGIC = 0x46546C67
CHUNK_JSON = 0x4E4F534A
CHUNK_BIN = 0x004E4942


def read_glb(path: Path) -> tuple[dict, bytes]:
    """Return the JSON chunk and the binary chunk of a GLB file."""
    data = path.read_bytes()
    magic, _version, _length = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC:
        raise ValueError(f"{path} is not a GLB file")
    offset = 12
    gltf: dict = {}
    binary = b""
    while offset < len(data):
        chunk_len, chunk_type = struct.unpack_from("<II", data, offset)
        chunk = data[offset + 8 : offset + 8 + chunk_len]
        if chunk_type == CHUNK_JSON:
            gltf = json.loads(chunk)
        elif chunk_type == CHUNK_BIN:
            binary = chunk
        offset += 8 + chunk_len
    return gltf, binary


def image_size(blob: bytes) -> tuple[int, int] | None:
    """Return (width, height) of a PNG, JPEG or WebP blob from its header."""
    if blob[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", blob[16:24])
    if blob[:2] == b"\xff\xd8":
        i = 2
        while i < len(blob) - 9:
            if blob[i] != 0xFF:
                i += 1
                continue
            marker = blob[i + 1]
            if marker in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", blob[i + 5 : i + 9])
                return w, h
            seg_len = struct.unpack(">H", blob[i + 2 : i + 4])[0]
            i += 2 + seg_len
    if blob[:4] == b"RIFF" and blob[8:12] == b"WEBP":
        if blob[12:16] == b"VP8X":
            w = 1 + int.from_bytes(blob[24:27], "little")
            h = 1 + int.from_bytes(blob[27:30], "little")
            return w, h
    return None


def summarize(path: Path) -> dict:
    """Summarize one GLB: bytes, triangles, meshes, materials, texture sizes, raw bbox."""
    gltf, binary = read_glb(path)
    accessors = gltf.get("accessors", [])
    triangles = 0
    lo = [float("inf")] * 3
    hi = [float("-inf")] * 3
    for mesh in gltf.get("meshes", []):
        for prim in mesh.get("primitives", []):
            if prim.get("mode", 4) != 4:
                continue
            if "indices" in prim:
                triangles += accessors[prim["indices"]]["count"] // 3
            else:
                triangles += accessors[prim["attributes"]["POSITION"]]["count"] // 3
            pos = accessors[prim["attributes"]["POSITION"]]
            if "min" in pos and "max" in pos:
                lo = [min(a, b) for a, b in zip(lo, pos["min"], strict=True)]
                hi = [max(a, b) for a, b in zip(hi, pos["max"], strict=True)]
    textures = []
    views = gltf.get("bufferViews", [])
    for img in gltf.get("images", []):
        size = None
        if "bufferView" in img:
            view = views[img["bufferView"]]
            start = view.get("byteOffset", 0)
            size = image_size(binary[start : start + 64 * 1024])
        textures.append(list(size) if size else None)
    extent = [round(high - low, 4) for low, high in zip(lo, hi, strict=True)] if triangles else None
    return {
        "file": str(path),
        "bytes": path.stat().st_size,
        "triangles": triangles,
        "meshes": len(gltf.get("meshes", [])),
        "materials": len(gltf.get("materials", [])),
        "textures": textures,
        "raw_extent": extent,
        "generator": gltf.get("asset", {}).get("generator"),
        "node_names": [n.get("name") for n in gltf.get("nodes", [])][:4],
    }


def main(argv: list[str]) -> None:
    """Print one JSON line per GLB found in the given paths."""
    out = None
    if "--json" in argv:
        i = argv.index("--json")
        out = Path(argv[i + 1])
        argv = argv[:i] + argv[i + 2 :]
    files: list[Path] = []
    for arg in argv:
        p = Path(arg)
        files += sorted(p.rglob("*.glb")) if p.is_dir() else [p]
    rows = [summarize(f) for f in files]
    for row in rows:
        print(json.dumps(row))
    if out:
        out.write_text(json.dumps(rows, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1:])
