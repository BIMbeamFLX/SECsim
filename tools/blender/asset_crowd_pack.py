"""Compress the built crowd figures into the shipped folder and write their manifests.

Run from the repository root after asset_crowd_build.py:
  uv run python tools/blender/asset_crowd_pack.py [--staging .cache/crowd]
      [--out apps/web/public/assets/models/crowd] [--gltf-transform <cli>] [--only name,name]
      [--sources assets-incoming/polypizza]
Per figure: lod0.glb and lod1.glb through `gltf-transform optimize --compress meshopt`
(quantised geometry, resampled clips), the impostor atlases as lossless WebP that keep the
colour under transparent texels, then <name>/manifest.json and the index manifest.json.
The glTF-Transform CLI is not a project dependency: pass its path (version 4.5 was used).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))

from asset_crowd_specs import (  # noqa: E402
    AUTHOR,
    AUTHOR_URL,
    CLIP_FPS,
    IMPOSTOR_BOX_M,
    IMPOSTOR_CELL_PX,
    IMPOSTOR_COLUMNS,
    IMPOSTOR_DIRECTIONS,
    LICENSE,
    LICENSE_URL,
    OUTPUT_DIR,
    PACKS,
    PRIORITY,
    REGIONS,
    SOURCE_DIR,
    SPECS,
    STAGING_DIR,
    FigureSpec,
    palettes_of,
    spec_by_name,
)

LOG = logging.getLogger("asset_crowd_pack")
INDEX_VERSION = 1


def sha256_of(path: Path) -> str:
    """Hex sha256 of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def to_hex(linear: list[float]) -> str:
    """Linear RGB -> '#rrggbb' (sRGB)."""
    out = []
    for value in linear[:3]:
        value = min(max(value, 0.0), 1.0)
        encoded = value * 12.92 if value <= 0.0031308 else 1.055 * value ** (1 / 2.4) - 0.055
        out.append(round(encoded * 255))
    return "#{:02x}{:02x}{:02x}".format(*out)


def optimise_glb(cli: str, source: Path, target: Path) -> None:
    """meshopt-compress a GLB with glTF-Transform (no simplification, no textures)."""
    command = [
        cli,
        "optimize",
        str(source),
        str(target),
        "--compress",
        "meshopt",
        "--texture-compress",
        "false",
        "--simplify",
        "false",
    ]
    subprocess.run(command, check=True, capture_output=True, shell=cli.endswith(".cmd"))


def to_webp(source: Path, target: Path) -> None:
    """Lossless WebP that keeps RGB under alpha 0 (the dilated impostor fringe)."""
    with Image.open(source) as image:
        image.convert("RGBA").save(
            target, format="WEBP", lossless=True, quality=100, method=6, exact=True
        )


def impostor_info() -> dict:
    """Layout of the impostor atlas, as the client reads it (sizes at 1024; halve at 512)."""
    cw, ch = IMPOSTOR_CELL_PX
    columns = len(IMPOSTOR_COLUMNS)
    width, height, bottom = IMPOSTOR_BOX_M
    return {
        "files": {"1024": "impostor_1024.webp", "512": "impostor_512.webp"},
        "directions": IMPOSTOR_DIRECTIONS,
        "columns": list(IMPOSTOR_COLUMNS),
        "albedo": {"origin": [0, 0], "cell": [cw, ch]},
        "mask": {"origin": [columns * cw, 0], "cell": [cw // 2, ch // 2]},
        "normal": {"origin": [columns * cw, 512], "cell": [cw // 2, ch // 2]},
        "box_m": {"width": width, "height": height, "bottom": bottom},
        "rules": [
            "Pixel origins are from the top left of the 1024 atlas; halve them for 512.",
            "Row d shows the figure seen from yaw d * 45 degrees: d 0 from the front (+z), "
            "d 2 from the figure's left (+x), counter-clockwise seen from above.",
            "Columns walk0..walk7 are the walk clip at k / 8 of its length, then idle, sit.",
            "Albedo is sRGB with straight alpha; tinted regions are stored white times shade.",
            "Mask RGB = weight of top, bottom, skin (grown by one texel; normalise by the sum "
            "where it exceeds 1). Normal RG = view-space x (right), y (up) as n * 0.5 + 0.5, "
            "z = sqrt(1 - x^2 - y^2) towards the viewer; B is constant.",
            "Load as NoColorSpace with premultiplyAlpha 'none'; decode the albedo in the shader.",
        ],
    }


def figure_manifest(spec: FigureSpec, build: dict, folder: Path) -> dict:
    """The manifest.json of one shipped figure."""
    pack_title, pack_url = PACKS[spec.pack]
    files = {}
    for name in ("lod0.glb", "lod1.glb", "impostor_1024.webp", "impostor_512.webp"):
        path = folder / name
        if path.exists():
            files[name] = {"bytes": path.stat().st_size, "sha256": sha256_of(path)}
    defaults = {region: to_hex(colour) for region, colour in build["default_tints_linear"].items()}
    palettes = {
        region: list(values) for region, values in palettes_of(spec).items() if region in defaults
    }
    return {
        "name": spec.name,
        "title": spec.title,
        "author": AUTHOR,
        "author_url": AUTHOR_URL,
        "source": spec.page_url,
        "pack": {"title": pack_title, "url": pack_url},
        "license": LICENSE,
        "license_url": LICENSE_URL,
        "sex": spec.sex,
        "rig": spec.family,
        "height_m": build["height_m"],
        "origin": "feet, hips over the origin",
        "forward": "+z",
        "joints": build["joints"],
        "triangles": {"lod0": build["triangles"]["lod0"], "lod1": build["triangles"]["lod1"]},
        "clips": {
            name: {"seconds": clip["seconds"], "fps": CLIP_FPS, "loop": clip["loop"]}
            for name, clip in build["clips"].items()
        },
        "clips_in": "lod0.glb (lod1.glb has the same joints and no clips)",
        "walk_speed_mps": build["walk_speed_mps"],
        "seat": None
        if build["seat"] is None
        else {
            "height_m": build["seat"]["heightM"],
            "point": build["seat"]["point"],
        },
        "regions": {"attribute": "_REGION", "decode": "round(value * 4)", "slots": list(REGIONS)},
        "tints": {"default": defaults, "linked": spec.linked, "palettes": palettes},
        "impostor": impostor_info(),
        "files": files,
        "built_with": "Blender 5.1, glTF-Transform 4.5 (meshopt), Pillow (WebP)",
    }


def pack_figure(spec: FigureSpec, staging: Path, out: Path, cli: str) -> dict:
    """Compress one figure into out/<name>/ and write its manifest; returns the manifest."""
    source = staging / spec.name
    build = json.loads((source / "build.json").read_text(encoding="utf-8"))
    target = out / spec.name
    target.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name in ("lod0.glb", "lod1.glb"):
            work = Path(tmp) / name
            shutil.copyfile(source / name, work)
            optimise_glb(cli, work, target / name)
    for size in ("1024", "512"):
        png = source / f"impostor_{size}.png"
        if png.exists():
            to_webp(png, target / f"impostor_{size}.webp")
    manifest = figure_manifest(spec, build, target)
    (target / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
    sizes = {k: v["bytes"] for k, v in manifest["files"].items()}
    LOG.info("%s: %s", spec.name, sizes)
    return manifest


def source_records(sources: Path) -> list[dict]:
    """Download records of the source GLBs (bytes, sha256), from the folder the build read."""
    records = []
    for spec in SPECS:
        path = sources / spec.source_id / "model.glb"
        if path.exists():
            records.append(
                {"name": spec.name, "bytes": path.stat().st_size, "sha256": sha256_of(path)}
            )
    return records


def main() -> int:
    """Pack the figures; exit code 1 if a staged figure is missing."""
    parser = argparse.ArgumentParser(prog="asset_crowd_pack", description=__doc__)
    parser.add_argument("--staging", default=str(STAGING_DIR))
    parser.add_argument("--out", default=str(OUTPUT_DIR))
    parser.add_argument("--gltf-transform", default="gltf-transform")
    parser.add_argument("--only", default="")
    parser.add_argument("--sources", default=str(SOURCE_DIR))
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    staging, out = Path(args.staging), Path(args.out)
    names = [n for n in args.only.split(",") if n] or [s.name for s in SPECS]
    missing = [n for n in names if not (staging / n / "build.json").exists()]
    if missing:
        LOG.error("not built: %s", ", ".join(missing))
        return 1
    manifests = [pack_figure(spec_by_name(n), staging, out, args.gltf_transform) for n in names]
    present = {p.name for p in out.iterdir() if (p / "manifest.json").exists()}
    shipped = [n for n in PRIORITY if n in present] + sorted(present - set(PRIORITY))
    index = {
        "version": INDEX_VERSION,
        "figures": shipped,
        "license": LICENSE,
        "note": "Generated by tools/blender/asset_crowd_pack.py; see <name>/manifest.json. "
        "Order = load priority (the client takes the first N per quality tier).",
    }
    (out / "manifest.json").write_text(json.dumps(index, indent=1) + "\n", encoding="utf-8")
    total = sum(f["bytes"] for m in manifests for f in m["files"].values())
    LOG.info(
        "%d figures, %d bytes; sources %s",
        len(manifests),
        total,
        len(source_records(Path(args.sources))),
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
