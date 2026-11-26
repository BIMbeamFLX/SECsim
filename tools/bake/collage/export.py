"""Export the composed collage heightfield into the repo (issue #6).

The game island lives in apps/web/public/world-collage/, which is gitignored. This writes the
height grid as a lossless 16-bit grey PNG with the same codes as height.u16, plus a meta file
with grid, layout, patches, checksum and attribution, so anyone can work on the game island
without a local bake. Run after the full bake:

    uv run python -m tools.bake.collage.export
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

log = logging.getLogger(__name__)

SRC = Path("apps/web/public/world-collage")
OUT = Path("data")
PNG = "collage_height.png"
META = "collage_height.meta.json"
LAND_ABOVE_M = 0.0


def read_codes(src: Path) -> tuple[np.ndarray, dict[str, Any]]:
    """Height codes (rows x cols, uint16) and meta of a baked collage."""
    meta = json.loads((src / "meta.json").read_text(encoding="utf-8"))
    grid = meta["grid"]
    codes = np.fromfile(src / meta["height"]["file"], dtype="<u2")
    return codes.reshape(grid["rows"], grid["cols"]), meta


def heights_of(codes: np.ndarray, meta: dict[str, Any]) -> np.ndarray:
    """Heights in metres from codes."""
    ht = meta["height"]
    return codes.astype(np.float64) * ht["scale_m"] + ht["offset_m"]


def land_km2(codes: np.ndarray, meta: dict[str, Any], rects: list[list[float]] | None) -> float:
    """Land area, km², optionally only inside game rects (x0, z0, x1, z1, edges inclusive)."""
    grid = meta["grid"]
    land = heights_of(codes, meta) > LAND_ABOVE_M
    if rects is not None:
        xs = grid["x0_m"] + np.arange(grid["cols"]) * grid["cell_m"]
        zs = grid["z0_m"] + np.arange(grid["rows"]) * grid["cell_m"]
        xx, zz = np.meshgrid(xs, zs)
        inside = np.zeros_like(land)
        for x0, z0, x1, z1 in rects:
            inside |= (xx >= x0) & (xx <= x1) & (zz >= z0) & (zz <= z1)
        land &= inside
    return float(land.sum()) * grid["cell_m"] ** 2 / 1e6


def export(src: Path = SRC, out: Path = OUT) -> dict[str, Any]:
    """Write the PNG and its meta into out; return the meta."""
    codes, meta = read_codes(src)
    patches = json.loads((src / "patches.json").read_text(encoding="utf-8"))
    out.mkdir(parents=True, exist_ok=True)
    Image.fromarray(codes.astype(np.uint16)).save(out / PNG, optimize=True)
    cores = [p["core_rect_m"] for p in patches["patches"]]
    record = {
        "version": 1,
        "what": "Composed game island (collage) heightfield, exported from the bake (issue #6).",
        "file": PNG,
        "format": "PNG, 16-bit grey, lossless; pixel codes identical to world-collage/height.u16",
        "frame": "bay frame: x east, z south, metres; origin lon/lat below; row 0 is north",
        "origin": meta["origin"],
        "layout": meta["layout"],
        "grid": meta["grid"],
        "height": {
            "scale_m": meta["height"]["scale_m"],
            "offset_m": meta["height"]["offset_m"],
            "decode": "height_m = code * scale_m + offset_m",
        },
        "sea_level_m": meta["sea_level_m"],
        "bake_generated_at": meta["generated_at"],
        "sha256_codes_le": hashlib.sha256(codes.astype("<u2").tobytes()).hexdigest(),
        "stats": {
            "land_km2": round(land_km2(codes, meta, None), 2),
            "core_land_km2": round(land_km2(codes, meta, cores), 2),
            "max_height_m": round(float(heights_of(codes, meta).max()), 1),
        },
        "patches": patches["patches"],
        "fill_donors": patches.get("fill_donors", []),
        "notes": [
            "lon/lat is defined only inside a core rect: there the game point minus offset_m "
            "is the real point. Rims, filler, front ridge and seabed are designed terrain.",
            "Fill donors are guidance only, not 1:1 terrain.",
        ],
        "assumptions": meta["assumptions"],
        "sources": meta["sources"],
        "attribution": "© OpenStreetMap contributors (ODbL 1.0); terrain: Terrain Tiles "
        "(Terrarium) on AWS Open Data, U.S. Geological Survey (3DEP, GMTED2010, SRTM) and "
        "others, see "
        "https://github.com/tilezen/joerd/blob/master/docs/attribution.md",
    }
    (out / META).write_text(
        json.dumps(record, indent=1, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    log.info("wrote %s (%d bytes)", out / PNG, (out / PNG).stat().st_size)
    return record


def main(argv: list[str] | None = None) -> int:
    """Command line entry."""
    parser = argparse.ArgumentParser(prog="tools.bake.collage.export", description=__doc__)
    parser.add_argument("--src", type=Path, default=SRC)
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    if not (args.src / "meta.json").exists():
        log.error("no baked collage in %s; run the collage bake first", args.src)
        return 1
    export(args.src, args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
