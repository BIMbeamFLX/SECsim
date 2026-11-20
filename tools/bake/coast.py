"""Sea/land separation from the OSM coastline, plus the invented seabed."""

from __future__ import annotations

from collections.abc import Sequence

import numpy as np
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, unary_union

Line = Sequence[tuple[float, float]]

SEABED_SLOPE = 0.10
SEABED_SHORE_DEPTH_M = 0.5
SEABED_MAX_DEPTH_M = 60.0
LAND_MIN_HEIGHT_M = 0.5


def land_polygons(
    coastlines: Sequence[Line], bounds: tuple[float, float, float, float], probe_m: float = 0.5
) -> list[Polygon] | None:
    """Split the bounds by coastlines and return the land faces, or None if undecidable.

    Coordinates are map oriented (x = east, y = north). Following OSM, land lies on the
    left of each coastline in its drawing direction.
    """
    frame = box(*bounds)
    lines = [LineString(c) for c in coastlines if len(c) >= 2]
    clipped = [g for g in (ln.intersection(frame) for ln in lines) if not g.is_empty]
    if not clipped:
        return None
    faces = list(polygonize(unary_union([frame.exterior, *clipped])))
    if len(faces) < 2:
        return None
    votes = [0.0] * len(faces)

    def vote(x: float, y: float, weight: float) -> None:
        point = Point(x, y)
        for i, face in enumerate(faces):
            if face.contains(point):
                votes[i] += weight
                return

    for coast in coastlines:
        for (x0, y0), (x1, y1) in zip(coast[:-1], coast[1:], strict=True):
            length = float(np.hypot(x1 - x0, y1 - y0))
            mx, my = (x0 + x1) / 2.0, (y0 + y1) / 2.0
            if length == 0.0 or not frame.contains(Point(mx, my)):
                continue
            nx, ny = -(y1 - y0) / length * probe_m, (x1 - x0) / length * probe_m
            vote(mx + nx, my + ny, length)
            vote(mx - nx, my - ny, -length)
    if all(v == 0.0 for v in votes):
        return None
    return [face for face, v in zip(faces, votes, strict=True) if v > 0.0]


def distance_to_true(mask: np.ndarray, cell_x: float, cell_z: float, max_dist: float) -> np.ndarray:
    """Return the Euclidean distance in metres to the nearest True node, capped at max_dist."""
    rows, cols = mask.shape
    idx = np.arange(cols, dtype=np.float64)[None, :]
    left = np.maximum.accumulate(np.where(mask, idx, -np.inf), axis=1)
    right = np.minimum.accumulate(np.where(mask, idx, np.inf)[:, ::-1], axis=1)[:, ::-1]
    along = np.minimum(np.minimum(idx - left, right - idx) * cell_x, max_dist)
    best = along**2
    for k in range(1, min(rows - 1, int(np.ceil(max_dist / cell_z))) + 1):
        shifted = along**2 + (k * cell_z) ** 2
        best[k:, :] = np.minimum(best[k:, :], shifted[:-k, :])
        best[:-k, :] = np.minimum(best[:-k, :], shifted[k:, :])
    return np.minimum(np.sqrt(best), max_dist).astype(np.float32)


def apply_sea(height: np.ndarray, land: np.ndarray, cell_x: float, cell_z: float) -> np.ndarray:
    """Clamp land to the minimum height and replace sea nodes by an invented sloping seabed."""
    max_dist = (SEABED_MAX_DEPTH_M - SEABED_SHORE_DEPTH_M) / SEABED_SLOPE
    dist = distance_to_true(land, cell_x, cell_z, max_dist)
    seabed = -(SEABED_SHORE_DEPTH_M + SEABED_SLOPE * dist)
    return np.where(land, np.maximum(height, LAND_MIN_HEIGHT_M), seabed).astype(np.float32)
