"""Pack the harbour and coast assets built by asset_harbour_build.py for the web.

Per asset: tier copies of lod0.glb with smaller textures (lod0_512.glb, lod0_256.glb), all
textures as WebP, geometry with EXT_meshopt_compression, a manifest.json in the format of the
prop sets plus the group index manifest.json. Needs Node and glTF Transform 4.5
(`npx @gltf-transform/cli@4.5.1` or a local install, passed with --gltf-transform).

Run from the repository root (plain Python, no Blender):
  uv run python tools/blender/asset_harbour_pack.py --stage <folder> --out <folder>
      [--gltf-transform "node <path>/cli.js"] [--only a,b] [--sheet <tiles folder> <sheet.png>]
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import logging
import shlex
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

LOG = logging.getLogger("asset_harbour_pack")
GROUP = "harbour"
# Smallest texture edge of a tier copy; the client picks lod0_<px>.glb by its texture size.
MIN_TIER_PX = 256
WEBP_QUALITY = "88"


def read_glb_json(path: Path) -> dict:
    """JSON chunk of a binary glTF."""
    data = path.read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20 : 20 + length])


def tier_sizes(texture_px: int) -> list[int]:
    """Texture edges of the tier copies below the full size, at least MIN_TIER_PX."""
    sizes = []
    size = texture_px // 2
    while size >= MIN_TIER_PX:
        sizes.append(size)
        size //= 2
    return sizes


def sha256_of(path: Path) -> str:
    """Hex sha256 of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(tool: list[str], *args: str) -> None:
    """Run one glTF Transform command; raises on failure."""
    result = subprocess.run([*tool, *args], capture_output=True, text=True, check=False)
    if result.returncode != 0:
        raise RuntimeError(f"{' '.join(args[:1])} failed: {result.stderr.strip()[-400:]}")


def pack_file(tool: list[str], source: Path, target: Path, texture_px: int | None) -> None:
    """Resize (if texture_px), WebP and meshopt one GLB."""
    with tempfile.TemporaryDirectory(prefix="harbour_pack_") as scratch:
        current = source
        has_images = bool(read_glb_json(source).get("images"))
        if has_images and texture_px:
            resized = Path(scratch) / "resized.glb"
            run(
                tool,
                "resize",
                str(current),
                str(resized),
                "--width",
                str(texture_px),
                "--height",
                str(texture_px),
            )
            current = resized
        if has_images:
            webp = Path(scratch) / "webp.glb"
            run(tool, "webp", str(current), str(webp), "--quality", WEBP_QUALITY)
            current = webp
        run(tool, "meshopt", str(current), str(target), "--level", "medium")


def triangles_of(doc: dict) -> int:
    """Triangles of all primitives (indexed or not)."""
    total = 0
    for mesh in doc.get("meshes", []):
        for primitive in mesh["primitives"]:
            accessor = primitive.get("indices", primitive["attributes"]["POSITION"])
            total += doc["accessors"][accessor]["count"] // 3
    return total


def pack_asset(tool: list[str], folder: Path, out: Path) -> dict:
    """Pack one asset folder; returns its manifest."""
    record = json.loads((folder / "build.json").read_text(encoding="utf-8"))
    name = record["name"]
    target = out / name
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    files: dict[str, dict[str, object]] = {}
    texture_px = int(record.get("texture_px") or 0)
    levels = sorted(folder.glob("lod[0-9].glb"))
    for level in levels:
        pack_file(tool, level, target / level.name, None)
        files[level.name] = {"texture_px": texture_px if level.name == "lod0.glb" else 0}
    lod0 = folder / "lod0.glb"
    if read_glb_json(lod0).get("images"):
        for size in tier_sizes(texture_px):
            copy = target / f"lod0_{size}.glb"
            pack_file(tool, lod0, copy, size)
            files[copy.name] = {"texture_px": size}
    for file_name, entry in files.items():
        path = target / file_name
        doc = read_glb_json(path)
        entry["bytes"] = path.stat().st_size
        entry["sha256"] = sha256_of(path)
        entry["triangles"] = triangles_of(doc)
        entry["extensions"] = sorted(doc.get("extensionsUsed", []))
    manifest = {key: value for key, value in record.items() if key != "built_with"}
    manifest["files"] = files
    manifest["compression"] = {"geometry": "EXT_meshopt_compression", "images": "image/webp"}
    manifest["built_with"] = record.get("built_with")
    (target / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
    LOG.info("%s: %s", name, {k: (v["bytes"], v["triangles"]) for k, v in files.items()})
    return manifest


def assemble_sheet(tiles: Path, sheet: Path, columns: int = 6) -> None:
    """Labelled contact sheet from the tiles of asset_harbour_sheet.py."""
    from PIL import Image, ImageDraw, ImageFont

    entries = json.loads((tiles / "tiles.json").read_text(encoding="utf-8"))
    width, height = Image.open(tiles / entries[0]["tile"]).size
    rows = (len(entries) + columns - 1) // columns
    canvas = Image.new("RGB", (columns * width, rows * height + 28), "white")
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype("arial.ttf", 15)
    except OSError:
        font = ImageFont.load_default()
    draw.text(
        (6, 6),
        "Harbour and coast assets, every level in daylight next to a 1.75 m figure "
        "(water at the waterline, ground at the foot).",
        fill=(0, 0, 0),
        font=font,
    )
    for index, entry in enumerate(entries):
        x = (index % columns) * width
        y = 28 + (index // columns) * height
        canvas.paste(Image.open(tiles / entry["tile"]).convert("RGB"), (x, y))
        size = entry["size_m"]
        label = (
            f"{entry['name']} {entry['level']}  {entry['triangles']} tris  "
            f"{size['x']} x {size['y']} x {size['z']} m"
        )
        draw.rectangle([x, y, x + width, y + 20], fill=(255, 255, 255))
        draw.text((x + 4, y + 2), label, fill=(0, 0, 0), font=font)
        draw.rectangle([x, y, x + width - 1, y + height - 1], outline=(200, 200, 200))
    buffer = io.BytesIO()
    canvas.save(buffer, format="PNG", optimize=True)
    sheet.write_bytes(buffer.getvalue())
    LOG.info("sheet %s: %d tiles, %s px", sheet, len(entries), canvas.size)


def main(argv: list[str] | None = None) -> int:
    """Pack every staged asset and write the group index."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", type=Path)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--gltf-transform", default="npx --yes @gltf-transform/cli@4.5.1")
    parser.add_argument("--sheet", nargs=2, type=Path, metavar=("TILES", "PNG"))
    parser.add_argument("--only", default="", help="comma separated assets to pack again")
    args = parser.parse_args(argv)
    if args.stage and args.out:
        tool = shlex.split(args.gltf_transform, posix=True)
        args.out.mkdir(parents=True, exist_ok=True)
        wanted = {name for name in args.only.split(",") if name}
        names = []
        for folder in sorted(p for p in args.stage.iterdir() if (p / "build.json").is_file()):
            if not wanted or folder.name in wanted:
                pack_asset(tool, folder, args.out)
            if (args.out / folder.name / "manifest.json").is_file():
                names.append(folder.name)
        index = {"version": 1, "group": GROUP, "props": names}
        (args.out / "manifest.json").write_text(
            json.dumps(index, indent=1) + "\n", encoding="utf-8"
        )
        LOG.info("index: %d assets in %s", len(names), args.out / "manifest.json")
    if args.sheet:
        assemble_sheet(*args.sheet)
    return 0


if __name__ == "__main__":
    sys.exit(main())
