"""Backdrop bake: coarse heights of the whole island for the distant scenery.

Run: uv run python -m tools.bake.backdrop --out apps/web/public/world
Writes backdrop.u16 and backdrop.json in the local frame of the bay (same origin as meta.json).
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx
import numpy as np

from . import terrain
from .bake import SOURCES, USER_AGENT
from .geo import DEFAULT_BBOX, BBox, Projection

log = logging.getLogger(__name__)

FORMAT_VERSION = 1
HEIGHT_FILE = "backdrop.u16"
META_FILE = "backdrop.json"
# Madeira plus the Ilhas Desertas (Ilhéu Chão, Deserta Grande, Bugio).
BACKDROP_BBOX = (-17.30, 32.38, -16.45, 32.90)
DEFAULT_CELL_M = 80.0
DEFAULT_ZOOM = 11
# Ground this high counts as solid land; lower ground must lie close to it to be kept.
SOLID_LAND_M = 5.0
COAST_REACH_CELLS = 2


@dataclass(frozen=True)
class BackdropGrid:
    """Node-registered square raster in local metres. Row 0 = north, column 0 = west."""

    cols: int
    rows: int
    cell_m: float
    x0_m: float
    z0_m: float

    def node_x(self) -> np.ndarray:
        """Return the x coordinate of every column."""
        return self.x0_m + np.arange(self.cols) * self.cell_m

    def node_z(self) -> np.ndarray:
        """Return the z coordinate of every row."""
        return self.z0_m + np.arange(self.rows) * self.cell_m

    def node_of(self, x: float, z: float) -> tuple[int, int]:
        """Return (row, col) of the node nearest to local metres, clamped to the raster."""
        col = min(max(round((x - self.x0_m) / self.cell_m), 0), self.cols - 1)
        row = min(max(round((z - self.z0_m) / self.cell_m), 0), self.rows - 1)
        return row, col


def make_backdrop_grid(bbox: BBox, proj: Projection, cell_m: float) -> BackdropGrid:
    """Build the raster covering the bbox with node positions on multiples of cell_m."""
    west, north = proj.to_local(bbox.west, bbox.north)
    east, south = proj.to_local(bbox.east, bbox.south)
    col0, col1 = math.floor(west / cell_m), math.ceil(east / cell_m)
    row0, row1 = math.floor(north / cell_m), math.ceil(south / cell_m)
    return BackdropGrid(
        cols=col1 - col0 + 1,
        rows=row1 - row0 + 1,
        cell_m=cell_m,
        x0_m=col0 * cell_m,
        z0_m=row0 * cell_m,
    )


def resample_mosaic(
    mosaic: np.ndarray, tile_x0: int, tile_y0: int, zoom: int, grid: BackdropGrid, proj: Projection
) -> np.ndarray:
    """Resample a tile mosaic bilinearly onto the backdrop raster. Returns (rows, cols) metres."""
    xx, zz = np.meshgrid(grid.node_x(), grid.node_z())
    lon, lat = proj.to_lonlat(xx, zz)
    px, py = terrain.lonlat_to_pixel(lon, lat, zoom)
    # Pixel i holds the value at its centre i + 0.5, hence the half pixel shift.
    cols = px - tile_x0 * terrain.TILE_SIZE - 0.5
    rows = py - tile_y0 * terrain.TILE_SIZE - 0.5
    return terrain.sample_bilinear(mosaic, rows, cols)


def remove_sea_artefacts(
    height: np.ndarray, core_m: float = SOLID_LAND_M, reach_cells: int = COAST_REACH_CELLS
) -> np.ndarray:
    """Set low ground far from solid land to sea level: the tiles carry streaks of 0..3 m at sea.

    Ground above 0 m survives only within reach_cells of a node higher than core_m.
    """
    near = height > core_m
    for _ in range(reach_cells):
        grown = near.copy()
        grown[1:, :] |= near[:-1, :]
        grown[:-1, :] |= near[1:, :]
        grown[:, 1:] |= near[:, :-1]
        grown[:, :-1] |= near[:, 1:]
        near = grown
    return np.where(near, height, np.minimum(height, 0.0)).astype(np.float32)


def read_origin(out_dir: Path) -> tuple[float, float]:
    """Return (lon, lat) of the bay origin: from meta.json if baked, else the default bbox."""
    meta_path = out_dir / "meta.json"
    if meta_path.exists():
        origin = json.loads(meta_path.read_text(encoding="utf-8"))["origin"]
        return float(origin["lon"]), float(origin["lat"])
    log.warning("%s missing, using the origin of the default bbox", meta_path)
    return BBox(*DEFAULT_BBOX).origin


def height_stats(height: np.ndarray, grid: BackdropGrid, proj: Projection) -> dict[str, Any]:
    """Return value range, land share and the position of the highest node."""
    row, col = np.unravel_index(int(np.argmax(height)), height.shape)
    x = float(grid.x0_m + col * grid.cell_m)
    z = float(grid.z0_m + row * grid.cell_m)
    lon, lat = proj.to_lonlat(x, z)
    return {
        "height_min_m": round(float(height.min()), 1),
        "height_max_m": round(float(height.max()), 1),
        "highest": {"x": x, "z": z, "lon": round(lon, 5), "lat": round(lat, 5)},
        "land_share": round(float((height > 0.0).mean()), 4),
    }


def build_meta(
    bbox: BBox, proj: Projection, grid: BackdropGrid, zoom: int, stats: dict[str, Any]
) -> dict[str, Any]:
    """Return the content of backdrop.json."""
    return {
        "version": FORMAT_VERSION,
        "bbox": bbox.as_dict(),
        "origin": {"lon": proj.lon0, "lat": proj.lat0},
        "grid": {
            "cols": grid.cols,
            "rows": grid.rows,
            "cell_m": grid.cell_m,
            "x0_m": grid.x0_m,
            "z0_m": grid.z0_m,
        },
        "height": {
            "file": HEIGHT_FILE,
            "scale_m": terrain.HEIGHT_SCALE_M,
            "offset_m": terrain.HEIGHT_OFFSET_M,
        },
        "sea_level_m": 0,
        "tile_zoom": zoom,
        "generated_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "sources": [s for s in SOURCES if "Terrain" in s["name"]],
        "assumptions": [
            "Sea is every node at or below 0 m in the elevation tiles, no coastline data.",
            "Heights below -100 m are clamped by the uint16 encoding.",
            f"Ground below {SOLID_LAND_M:.0f} m farther than {COAST_REACH_CELLS} cells from "
            "higher ground is treated as a tile artefact and set to sea level.",
        ],
        "stats": stats,
    }


def run(
    out_dir: Path,
    cache_dir: Path,
    bbox: BBox = BBox(*BACKDROP_BBOX),  # noqa: B008
    cell_m: float = DEFAULT_CELL_M,
    zoom: int = DEFAULT_ZOOM,
    client: httpx.Client | None = None,
) -> dict[str, Any]:
    """Bake the backdrop heights and write both files. Returns the content of backdrop.json."""
    proj = Projection(*read_origin(out_dir))
    grid = make_backdrop_grid(bbox, proj, cell_m)
    own_client = client is None
    http = client or httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=60.0)
    try:
        mosaic, tile_x0, tile_y0 = terrain.load_mosaic(http, bbox, zoom, cache_dir)
    finally:
        if own_client:
            http.close()
    height = remove_sea_artefacts(resample_mosaic(mosaic, tile_x0, tile_y0, zoom, grid, proj))
    raw = terrain.encode_height(height)
    meta = build_meta(bbox, proj, grid, zoom, height_stats(terrain.decode_height(raw), grid, proj))
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / HEIGHT_FILE).write_bytes(raw.tobytes())
    (out_dir / META_FILE).write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
    log.info("wrote %s: %d x %d nodes, cell %.0f m", HEIGHT_FILE, grid.cols, grid.rows, cell_m)
    return meta


def main(argv: list[str] | None = None) -> int:
    """Run the backdrop bake and print the statistics. Returns the process exit code."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    parser = argparse.ArgumentParser(prog="tools.bake.backdrop", description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("apps/web/public/world"))
    parser.add_argument(
        "--bbox",
        type=float,
        nargs=4,
        default=BACKDROP_BBOX,
        metavar=("WEST", "SOUTH", "EAST", "NORTH"),
    )
    parser.add_argument("--cache", type=Path, default=Path(".cache"))
    parser.add_argument("--cell", type=float, default=DEFAULT_CELL_M, help="cell size in metres")
    parser.add_argument("--zoom", type=int, default=DEFAULT_ZOOM, help="terrain tile zoom level")
    args = parser.parse_args(argv)
    try:
        meta = run(args.out, args.cache, BBox(*args.bbox), args.cell, args.zoom)
    except (httpx.HTTPError, ValueError) as exc:
        log.error("backdrop bake failed: %s: %s", type(exc).__name__, exc)
        return 1
    sys.stdout.write(json.dumps({"grid": meta["grid"], "stats": meta["stats"]}, indent=2) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
