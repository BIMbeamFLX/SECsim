"""Command line entry: uv run python -m tools.bake --out apps/web/public/world."""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

import httpx

from .bake import BakeConfig, run
from .geo import DEFAULT_BBOX, BBox


def parse_args(argv: list[str] | None = None) -> BakeConfig:
    """Parse the command line into a BakeConfig."""
    parser = argparse.ArgumentParser(prog="tools.bake", description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("apps/web/public/world"))
    parser.add_argument(
        "--bbox",
        type=float,
        nargs=4,
        default=DEFAULT_BBOX,
        metavar=("WEST", "SOUTH", "EAST", "NORTH"),
    )
    parser.add_argument("--cache", type=Path, default=Path(".cache"))
    parser.add_argument("--locations", type=Path, default=Path("data/locations.json"))
    parser.add_argument("--cell", type=float, default=8.0, help="target cell size in metres")
    parser.add_argument("--zoom", type=int, default=14, help="terrain tile zoom level")
    parser.add_argument("--smooth", type=float, default=0.0, help="Gaussian sigma in cells")
    parser.add_argument("--no-grade", action="store_true", help="keep the natural ground")
    parser.add_argument("--no-pads", action="store_true", help="no pads under buildings")
    args = parser.parse_args(argv)
    return BakeConfig(
        bbox=BBox(*args.bbox),
        out_dir=args.out,
        cache_dir=args.cache,
        locations_file=args.locations,
        cell_m=args.cell,
        zoom=args.zoom,
        smooth_sigma_cells=args.smooth,
        grade_roads=not args.no_grade,
        grade_pads=not args.no_pads,
    )


def main(argv: list[str] | None = None) -> int:
    """Run the bake and print the statistics. Returns the process exit code.

    The first argument "collage" runs the collage island bake instead (tools/bake/collage).
    """
    args = sys.argv[1:] if argv is None else argv
    if args and args[0] == "collage":
        from .collage.bake import main as collage_main

        return collage_main(args[1:])
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    config = parse_args(args)
    try:
        meta = run(config)
    except (httpx.HTTPError, RuntimeError) as exc:
        logging.getLogger(__name__).error("bake failed: %s: %s", type(exc).__name__, exc)
        return 1
    sys.stdout.write(json.dumps(meta["stats"], indent=2) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
