"""Elevation: Terrarium tile download, decoding, mosaic and resampling to the grid."""

from __future__ import annotations

import io
import logging
import math
from pathlib import Path

import httpx
import numpy as np
from PIL import Image

from .geo import BBox, Grid, Projection

log = logging.getLogger(__name__)

TILE_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
TILE_SIZE = 256
HEIGHT_SCALE_M = 0.1
HEIGHT_OFFSET_M = -100.0


def decode_terrarium(rgb: np.ndarray) -> np.ndarray:
    """Decode a Terrarium RGB array (..., 3) uint8 to metres: R*256 + G + B/256 - 32768."""
    c = rgb.astype(np.float64)
    return (c[..., 0] * 256.0 + c[..., 1] + c[..., 2] / 256.0 - 32768.0).astype(np.float32)


def lonlat_to_pixel[T: (float, np.ndarray)](lon: T, lat: T, zoom: int) -> tuple[T, T]:
    """Convert lon/lat degrees to global Web Mercator pixel coordinates at a zoom level."""
    n = TILE_SIZE * (2**zoom)
    px = (lon + 180.0) / 360.0 * n
    py = (1.0 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2.0 * n
    return px, py


def tile_range(bbox: BBox, zoom: int, margin_px: float = 2.0) -> tuple[int, int, int, int]:
    """Return the inclusive tile range (x0, x1, y0, y1) covering the bbox plus a margin."""
    px0, py0 = lonlat_to_pixel(bbox.west, bbox.north, zoom)
    px1, py1 = lonlat_to_pixel(bbox.east, bbox.south, zoom)
    last = 2**zoom - 1

    def tile(v: float) -> int:
        return min(last, max(0, math.floor(v / TILE_SIZE)))

    return (
        tile(px0 - margin_px),
        tile(px1 + margin_px),
        tile(py0 - margin_px),
        tile(py1 + margin_px),
    )


def fetch_tile(client: httpx.Client, zoom: int, x: int, y: int, cache_dir: Path) -> np.ndarray:
    """Return one decoded elevation tile, downloading it only if it is not cached."""
    path = cache_dir / "terrarium" / str(zoom) / str(x) / f"{y}.png"
    if not path.exists():
        url = TILE_URL.format(z=zoom, x=x, y=y)
        log.info("download %s", url)
        response = client.get(url)
        response.raise_for_status()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(response.content)
    with Image.open(io.BytesIO(path.read_bytes())) as image:
        rgb = np.asarray(image.convert("RGB"))
    if rgb.shape != (TILE_SIZE, TILE_SIZE, 3):
        raise ValueError(f"unexpected tile shape {rgb.shape} for {path}")
    return decode_terrarium(rgb)


def load_mosaic(
    client: httpx.Client, bbox: BBox, zoom: int, cache_dir: Path
) -> tuple[np.ndarray, int, int]:
    """Return (mosaic, x0, y0): stitched tiles and the tile index of the top-left tile."""
    x0, x1, y0, y1 = tile_range(bbox, zoom)
    mosaic = np.zeros(((y1 - y0 + 1) * TILE_SIZE, (x1 - x0 + 1) * TILE_SIZE), dtype=np.float32)
    for ty in range(y0, y1 + 1):
        for tx in range(x0, x1 + 1):
            tile = fetch_tile(client, zoom, tx, ty, cache_dir)
            r, c = (ty - y0) * TILE_SIZE, (tx - x0) * TILE_SIZE
            mosaic[r : r + TILE_SIZE, c : c + TILE_SIZE] = tile
    return mosaic, x0, y0


def sample_bilinear(src: np.ndarray, rows: np.ndarray, cols: np.ndarray) -> np.ndarray:
    """Sample src at fractional (row, col) index positions, clamped to the array edge."""
    r = np.clip(rows, 0.0, src.shape[0] - 1.0)
    c = np.clip(cols, 0.0, src.shape[1] - 1.0)
    r0 = np.minimum(np.floor(r).astype(np.intp), src.shape[0] - 2)
    c0 = np.minimum(np.floor(c).astype(np.intp), src.shape[1] - 2)
    fr, fc = r - r0, c - c0
    top = src[r0, c0] * (1.0 - fc) + src[r0, c0 + 1] * fc
    bottom = src[r0 + 1, c0] * (1.0 - fc) + src[r0 + 1, c0 + 1] * fc
    return (top * (1.0 - fr) + bottom * fr).astype(np.float32)


def resample_to_grid(
    mosaic: np.ndarray, tile_x0: int, tile_y0: int, zoom: int, grid: Grid, proj: Projection
) -> np.ndarray:
    """Resample a tile mosaic bilinearly onto the node grid. Returns (rows, cols) metres."""
    xx, zz = np.meshgrid(grid.node_x(), grid.node_z())
    lon, lat = proj.to_lonlat(xx, zz)
    px, py = lonlat_to_pixel(lon, lat, zoom)
    # Pixel i holds the value at its centre i + 0.5, hence the half pixel shift.
    cols = px - tile_x0 * TILE_SIZE - 0.5
    rows = py - tile_y0 * TILE_SIZE - 0.5
    return sample_bilinear(mosaic, rows, cols)


def gaussian_smooth(a: np.ndarray, sigma: float) -> np.ndarray:
    """Blur a 2D array with a separable Gaussian (sigma in cells), edges replicated."""
    if sigma <= 0.0:
        return a.astype(np.float32)
    radius = max(1, math.ceil(3.0 * sigma))
    k = np.exp(-0.5 * (np.arange(-radius, radius + 1) / sigma) ** 2)
    k /= k.sum()
    out = a.astype(np.float64)
    for axis in (0, 1):
        pad = [(radius, radius) if i == axis else (0, 0) for i in range(2)]
        padded = np.pad(out, pad, mode="edge")
        size = out.shape[axis]
        acc = np.zeros_like(out)
        for i, weight in enumerate(k):
            acc += weight * np.take(padded, np.arange(i, i + size), axis=axis)
        out = acc
    return out.astype(np.float32)


def slope_degrees(height: np.ndarray, cell_x: float, cell_z: float) -> np.ndarray:
    """Return the terrain slope in degrees for every node."""
    dz, dx = np.gradient(height.astype(np.float64), cell_z, cell_x)
    return np.degrees(np.arctan(np.hypot(dx, dz))).astype(np.float32)


def encode_height(height_m: np.ndarray) -> np.ndarray:
    """Encode metres to the uint16 little-endian height format of the data contract."""
    raw = np.round((height_m.astype(np.float64) - HEIGHT_OFFSET_M) / HEIGHT_SCALE_M)
    return np.clip(raw, 0, 65535).astype("<u2")


def decode_height(raw: np.ndarray) -> np.ndarray:
    """Decode the uint16 height format back to metres."""
    return raw.astype(np.float32) * HEIGHT_SCALE_M + HEIGHT_OFFSET_M
