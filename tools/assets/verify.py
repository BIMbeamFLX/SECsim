"""Check downloaded files: image dimensions, glTF references, triangle counts, sums."""

import json
import logging
import re
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote

from PIL import Image

from . import core
from .core import Entry

log = logging.getLogger("assets")

_HDR_SIZE = re.compile(rb"[-+]Y (\d+) [-+]X (\d+)")


def read_image_size(path: Path) -> tuple[int, int]:
    """Return (width, height) of a jpg/png via Pillow or of a Radiance .hdr via its header."""
    if path.suffix.lower() == ".hdr":
        match = _HDR_SIZE.search(path.read_bytes()[:4096])
        if not match:
            raise ValueError(f"no resolution line in {path.name}")
        return int(match.group(2)), int(match.group(1))
    with Image.open(path) as image:
        image.verify()
        return image.size


def list_gltf_uris(gltf: dict) -> list[str]:
    """Return all external URIs a glTF document references."""
    nodes = [*gltf.get("buffers", []), *gltf.get("images", [])]
    uris = [str(node["uri"]) for node in nodes if "uri" in node]
    return [unquote(uri) for uri in uris if not uri.startswith("data:")]


def count_gltf_triangles(gltf: dict) -> int:
    """Count triangles over all mesh primitives (not multiplied by node instances)."""
    accessors = gltf.get("accessors", [])
    total = 0
    for mesh in gltf.get("meshes", []):
        for primitive in mesh.get("primitives", []):
            if primitive.get("mode", 4) != 4:
                continue
            index = primitive.get("indices", primitive.get("attributes", {}).get("POSITION"))
            if index is not None:
                total += accessors[index]["count"] // 3
    return total


def verify_all(root: Path, entries: list[Entry]) -> int:
    """Log dimensions, glTF checks and sums. Returns the number of problems."""
    problems = 0
    sums: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for entry in entries:
        path = root / entry["path"]
        group = f"{entry['kind']}/{entry['source']}"
        sums[group][0] += 1
        sums[group][1] += path.stat().st_size if path.is_file() else 0
        suffix = path.suffix.lower()
        try:
            if suffix in (".jpg", ".png", ".hdr"):
                width, height = read_image_size(path)
                log.info("%s %dx%d %d bytes", entry["path"], width, height, entry["bytes"])
            elif suffix == ".gltf":
                gltf = json.loads(path.read_text(encoding="utf-8"))
                missing = [
                    uri
                    for uri in list_gltf_uris(gltf)
                    if not core.is_safe_member(uri) or not (path.parent / uri).is_file()
                ]
                if missing:
                    raise ValueError(f"missing or unsafe uris: {missing}")
                log.info(
                    "%s %d triangles, all uris local", entry["path"], count_gltf_triangles(gltf)
                )
        except (OSError, ValueError, KeyError, IndexError, SyntaxError) as exc:
            problems += 1
            log.error("BROKEN %s: %s", entry["path"], exc)
    for group, (count, size) in sorted(sums.items()):
        log.info("sum %s: %d files, %.2f MB", group, count, size / 1e6)
    count = sum(c for c, _ in sums.values())
    log.info("sum total: %d files, %.2f MB", count, sum(s for _, s in sums.values()) / 1e6)
    return problems
