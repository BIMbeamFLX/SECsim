"""Bounding box, local projection and raster grid of the world data contract."""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

M_PER_DEG_LON = 111320.0
M_PER_DEG_LAT = 110574.0
DEFAULT_BBOX = (-16.940, 32.630, -16.890, 32.684)


@dataclass(frozen=True)
class BBox:
    """Geographic bounding box in degrees (WGS84)."""

    west: float
    south: float
    east: float
    north: float

    def __post_init__(self) -> None:
        if not (self.west < self.east and self.south < self.north):
            raise ValueError(f"invalid bbox: {self}")

    @property
    def origin(self) -> tuple[float, float]:
        """Return the bbox centre as (lon, lat)."""
        return ((self.west + self.east) / 2.0, (self.south + self.north) / 2.0)

    def contains(self, lon: float, lat: float) -> bool:
        """Return True if the point lies inside or on the edge of the bbox."""
        return self.west <= lon <= self.east and self.south <= lat <= self.north

    def as_dict(self) -> dict[str, float]:
        """Return the bbox in the meta.json layout."""
        return {"west": self.west, "south": self.south, "east": self.east, "north": self.north}


@dataclass(frozen=True)
class Projection:
    """Local equirectangular projection: x = east, z = south, metres, origin (lon0, lat0)."""

    lon0: float
    lat0: float

    @property
    def _kx(self) -> float:
        return math.cos(math.radians(self.lat0)) * M_PER_DEG_LON

    def to_local[T: (float, np.ndarray)](self, lon: T, lat: T) -> tuple[T, T]:
        """Project lon/lat degrees to local (x, z) metres. Works on floats and arrays."""
        return (lon - self.lon0) * self._kx, -(lat - self.lat0) * M_PER_DEG_LAT

    def to_lonlat[T: (float, np.ndarray)](self, x: T, z: T) -> tuple[T, T]:
        """Invert to_local: local (x, z) metres to lon/lat degrees."""
        return x / self._kx + self.lon0, -z / M_PER_DEG_LAT + self.lat0


@dataclass(frozen=True)
class Grid:
    """Node-registered raster covering the full extent. Row 0 = north, column 0 = west."""

    cols: int
    rows: int
    size_x: float
    size_z: float

    @property
    def cell_x(self) -> float:
        """Return the node spacing along x in metres."""
        return self.size_x / (self.cols - 1)

    @property
    def cell_z(self) -> float:
        """Return the node spacing along z in metres."""
        return self.size_z / (self.rows - 1)

    def node_x(self) -> np.ndarray:
        """Return the x coordinate of every column."""
        return -self.size_x / 2.0 + np.arange(self.cols) * self.cell_x

    def node_z(self) -> np.ndarray:
        """Return the z coordinate of every row."""
        return -self.size_z / 2.0 + np.arange(self.rows) * self.cell_z

    def to_pixel(self, x: float, z: float) -> tuple[float, float]:
        """Convert local metres to fractional (col, row) raster coordinates."""
        return (x + self.size_x / 2.0) / self.cell_x, (z + self.size_z / 2.0) / self.cell_z

    def sample(self, raster: np.ndarray, x: float, z: float) -> float:
        """Return the bilinearly interpolated raster value at local metres (clamped)."""
        col, row = self.to_pixel(x, z)
        col = min(max(col, 0.0), self.cols - 1.0)
        row = min(max(row, 0.0), self.rows - 1.0)
        c0, r0 = min(int(col), self.cols - 2), min(int(row), self.rows - 2)
        fc, fr = col - c0, row - r0
        top = raster[r0, c0] * (1 - fc) + raster[r0, c0 + 1] * fc
        bottom = raster[r0 + 1, c0] * (1 - fc) + raster[r0 + 1, c0 + 1] * fc
        return float(top * (1 - fr) + bottom * fr)


def extent_m(bbox: BBox) -> tuple[float, float]:
    """Return the bbox extent (size_x, size_z) in metres under the local projection."""
    lon0, lat0 = bbox.origin
    x_east, z_south = Projection(lon0, lat0).to_local(bbox.east, bbox.south)
    return 2.0 * x_east, 2.0 * z_south


def make_grid(bbox: BBox, target_cell_m: float = 8.0) -> Grid:
    """Build the grid whose cell size is as close as possible to target_cell_m."""
    size_x, size_z = extent_m(bbox)
    cols = max(2, round(size_x / target_cell_m) + 1)
    rows = max(2, round(size_z / target_cell_m) + 1)
    return Grid(cols=cols, rows=rows, size_x=size_x, size_z=size_z)
