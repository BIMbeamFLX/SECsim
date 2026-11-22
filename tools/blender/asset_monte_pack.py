"""Pack the raw monte-mercado build for the web and join the contact sheet.

Reads the raw folder of tools/blender/asset_monte_build.py, compresses every lod*.glb with
meshopt (glTF Transform CLI), writes the licence note into asset.copyright, records bytes and
sha256 in each manifest.json and writes the group index. With --panels it joins the panels of
tools/blender/asset_monte_sheet.py into one labelled contact sheet.

  uv run python tools/blender/asset_monte_pack.py --raw <raw> \
      --out apps/web/public/assets/models/monte-mercado --gltf-transform <path to cli.js> \
      [--panels <panel dir> --sheet <sheet.png>]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import subprocess
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from tools.assets.glb import copyright_text, read_glb, stamp, write_glb  # noqa: E402

LOG = logging.getLogger("asset_monte_pack")
GROUP = "monte-mercado"


def sha256_of(path: Path) -> str:
    """Hex sha256 of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def glb_facts(path: Path) -> dict[str, Any]:
    """Triangles, extensions and image types of a binary glTF."""
    doc, _ = read_glb(path.read_bytes())
    triangles = 0
    attributes: set[str] = set()
    for mesh in doc.get("meshes", []):
        for primitive in mesh["primitives"]:
            attributes.update(primitive["attributes"])
            if "indices" in primitive:
                triangles += doc["accessors"][primitive["indices"]]["count"] // 3
            else:
                triangles += doc["accessors"][primitive["attributes"]["POSITION"]]["count"] // 3
    return {
        "triangles": triangles,
        "extensions": sorted(doc.get("extensionsUsed", [])),
        "images": sorted({image.get("mimeType", "") for image in doc.get("images", [])}),
        "attributes": sorted(attributes),
    }


def compress(cli: Path, source: Path, target: Path) -> None:
    """Meshopt-compress one GLB with the glTF Transform CLI."""
    subprocess.run(
        ["node", str(cli), "meshopt", str(source), str(target), "--level", "high"],
        check=True,
        capture_output=True,
    )


def licence_note(manifest: dict[str, Any]) -> str:
    """asset.copyright text: the model and every third-party source in it."""
    if manifest["source"].startswith("tools/"):
        parts = [
            f"{manifest['title']}, built for SEC Simulator, {manifest['license']}, "
            f"{manifest['source']}"
        ]
    else:
        parts = [
            copyright_text(
                manifest["title"], manifest["author"], manifest["license"], manifest["source"]
            )
        ]
    for source in manifest.get("sources", []):
        if source["source"] != manifest["source"]:
            parts.append(
                f"{source['title']} by {source['author']}, {source['license']}, {source['source']}"
            )
    return "; ".join(parts)


def pack_model(folder: Path, out_dir: Path, cli: Path) -> dict[str, Any]:
    """Compress and stamp the files of one model and write its manifest."""
    manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    target = out_dir / manifest["name"]
    target.mkdir(parents=True, exist_ok=True)
    note = licence_note(manifest)
    files: dict[str, dict[str, Any]] = {}
    for name in sorted(manifest["files"]):
        compress(cli, folder / name, target / name)
        doc, binary = read_glb((target / name).read_bytes())
        stamp(doc, note)
        (target / name).write_bytes(write_glb(doc, binary))
        facts = glb_facts(target / name)
        level = name.removesuffix(".glb")
        if facts["triangles"] != manifest["triangles"][level]:
            raise RuntimeError(
                f"{manifest['name']}/{name}: {facts['triangles']} triangles, "
                f"build said {manifest['triangles'][level]}"
            )
        if "EXT_meshopt_compression" not in facts["extensions"]:
            raise RuntimeError(f"{manifest['name']}/{name}: not meshopt compressed")
        files[name] = {
            "bytes": (target / name).stat().st_size,
            "raw_bytes": (folder / name).stat().st_size,
            "sha256": sha256_of(target / name),
            "extensions": facts["extensions"],
            "images": facts["images"],
        }
    manifest["files"] = files
    manifest["compression"] = "EXT_meshopt_compression"
    (target / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
    LOG.info(
        "%s: %s",
        manifest["name"],
        {name: (f["raw_bytes"], f["bytes"]) for name, f in files.items()},
    )
    return manifest


def join_sheet(panels: Path, manifests: dict[str, dict[str, Any]], sheet: Path) -> None:
    """Lay the rendered panels out in two columns with a caption per panel."""
    from PIL import Image, ImageDraw, ImageFont

    labels = json.loads((panels / "panels.json").read_text(encoding="utf-8"))

    def caption(label: str) -> str:
        name, _, rest = label.partition(" ")
        model, _, level = name.rpartition("_lod")
        manifest = manifests.get(model)
        if not manifest or not level.isdigit():
            return label
        info = manifest["files"][f"lod{level}.glb"]
        tris = manifest["triangles"][f"lod{level}"]
        text = f"{name}: {tris} tris, {info['bytes'] / 1024:.0f} KB"
        return f"{text} {rest}".strip()

    width = 1100
    tiles = []
    try:
        font = ImageFont.truetype("arial.ttf", 20)
        title_font = ImageFont.truetype("arialbd.ttf", 24)
    except OSError:
        font = title_font = ImageFont.load_default()
    for name, names in labels.items():
        image = Image.open(panels / f"{name}.png").convert("RGB")
        scale = width / image.width
        image = image.resize((width, round(image.height * scale)), Image.Resampling.LANCZOS)
        lines = [caption(label) for label in names]
        pad = 34 + 26 * len(lines)
        tile = Image.new("RGB", (width, image.height + pad), (245, 244, 240))
        tile.paste(image, (0, pad))
        draw = ImageDraw.Draw(tile)
        draw.text((14, 6), name, fill=(20, 20, 20), font=title_font)
        for k, line in enumerate(lines):
            draw.text((14, 36 + 26 * k), line, fill=(40, 40, 40), font=font)
        tiles.append(tile)
    columns = 2
    heights = [0] * columns
    placed = []
    for tile in tiles:
        column = heights.index(min(heights))
        placed.append((tile, column * (width + 16), heights[column]))
        heights[column] += tile.height + 16
    header = 60
    canvas = Image.new("RGB", (columns * width + 16, max(heights) + header), (225, 223, 218))
    draw = ImageDraw.Draw(canvas)
    draw.text(
        (16, 14),
        "monte-mercado: cable car, basket sledge, market stalls, rideables. "
        "Scale figure 1.75 m, day sky HDRI plus sun, Blender EEVEE.",
        fill=(20, 20, 20),
        font=title_font,
    )
    for tile, x, y in placed:
        canvas.paste(tile, (x, y + header))
    canvas.save(sheet)
    LOG.info("sheet %s: %dx%d", sheet, canvas.width, canvas.height)


def main() -> int:
    """Pack every model of the raw folder; optionally join the contact sheet."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--gltf-transform", required=True, help="path to the CLI's cli.js")
    parser.add_argument("--panels", default="")
    parser.add_argument("--sheet", default="")
    args = parser.parse_args()
    raw = Path(args.raw)
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    manifests = {}
    for folder in sorted(p for p in raw.iterdir() if (p / "manifest.json").is_file()):
        manifest = pack_model(folder, out_dir, Path(args.gltf_transform))
        manifests[manifest["name"]] = manifest
    index = {"version": 1, "group": GROUP, "models": sorted(manifests)}
    (out_dir / "manifest.json").write_text(json.dumps(index, indent=1) + "\n", encoding="utf-8")
    if args.panels:
        join_sheet(Path(args.panels), manifests, Path(args.sheet))
    return 0


if __name__ == "__main__":
    sys.exit(main())
