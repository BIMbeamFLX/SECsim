"""Finish the street furniture set after asset_street_build.py (plain Python, no Blender).

Run from the repository root:
  uv run python tools/blender/asset_street_finish.py [--out apps/web/public/assets/models/...]
Per prop: base colour PNGs with alpha are stored as palette PNGs (about a third of the bytes),
then tools.assets.glb stamps the licence note into every GLB, writes the lighter lod0 copies
per texture tier and lists all files with bytes and sha256 in manifest.json. Plant sets get
the licence note too. Last, the index manifest.json lists every finished prop.
"""

from __future__ import annotations

import argparse
import io
import json
import logging
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from tools.assets import glb  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))

from asset_street_specs import OUTPUT_DIR  # noqa: E402

LOG = logging.getLogger("asset_street_finish")


def palette_png(blob: bytes) -> bytes | None:
    """The PNG as 256 colours with alpha, or None if that is not smaller."""
    with Image.open(io.BytesIO(blob)) as image:
        if image.mode != "RGBA":
            return None
        small = image.quantize(
            colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE
        )
        out = io.BytesIO()
        small.save(out, format="PNG", optimize=True)
    data = out.getvalue()
    return data if len(data) < len(blob) else None


def shrink_alpha_pngs(path: Path) -> int:
    """Re-encode the RGBA PNGs of a GLB as palette PNGs; returns the bytes saved."""
    doc, binary = glb.read_glb(path.read_bytes())
    blobs = glb._view_bytes(doc, binary)
    saved = 0
    for image in doc.get("images", []):
        if image.get("mimeType") != "image/png" or "bufferView" not in image:
            continue
        index = image["bufferView"]
        smaller = palette_png(blobs[index])
        if smaller is not None:
            saved += len(blobs[index]) - len(smaller)
            blobs[index] = smaller
    if not saved:
        return 0
    packed = bytearray()
    for view, blob in zip(doc.get("bufferViews", []), blobs, strict=True):
        packed += b"\x00" * (-len(packed) % 4)
        view["byteOffset"] = len(packed)
        view["byteLength"] = len(blob)
        packed += blob
    doc["buffers"][0]["byteLength"] = len(packed)
    path.write_bytes(glb.write_glb(doc, bytes(packed)))
    return saved


def main() -> int:
    """Finish every prop folder and the plant sets below the output directory."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / OUTPUT_DIR)
    args = parser.parse_args()
    names: list[str] = []
    for folder in sorted(p for p in args.out.iterdir() if (p / "manifest.json").is_file()):
        if folder.name == "veg":
            continue
        manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
        if manifest.get("alpha_materials"):
            saved = shrink_alpha_pngs(folder / "lod0.glb")
            LOG.info("%s: palette PNG saves %d bytes", folder.name, saved)
        glb.process_prop(folder)
        names.append(folder.name)
    veg = args.out / "veg"
    if (veg / "manifest.json").is_file():
        glb.process_veg(veg)
    index = {"version": 1, "props": names}
    if (veg / "manifest.json").is_file():
        index["veg"] = "veg/manifest.json"
    (args.out / "manifest.json").write_text(json.dumps(index, indent=1) + "\n", encoding="utf-8")
    LOG.info("index: %d props", len(names))
    return 0


if __name__ == "__main__":
    sys.exit(main())
