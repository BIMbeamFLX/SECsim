"""Harbour grading: low, flat quays around the basins where boats berth.

The height tiles smear the vertical quay walls of a harbour into slopes several metres high, so
the land next to a basin ends up far above the water. Land nodes close to harbour water (sea
within reach of a jetty or pontoon) are set to one quay level; further inland the ground
may rise or fall from that level by at most a fixed grade, like an embankment. The client
builds the vertical quay wall on the waterline and caps the remaining slope at the same level
(apps/web/src/world/mesh/quay.ts, QUAY.harbourTopM).
"""

from __future__ import annotations

from collections import deque
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

import numpy as np
from shapely.geometry import LineString, Polygon

from .coast import LAND_MIN_HEIGHT_M, distance_to_true
from .geo import Grid
from .landcover import rasterize_polygons

RUBBLE_KINDS = frozenset({"breakwater", "groyne"})


@dataclass(frozen=True)
class HarbourConfig:
    """Tunables of the harbour grading, metres above sea level or horizontal metres."""

    quay_top_m: float = 2.2
    """Level of the quays; keep equal to QUAY.harbourTopM in the client."""
    quay_width_m: float = 16.0
    """Flat apron along the basin edge."""
    max_grade: float = 0.35
    """Steepest slope from the apron back to the graded ground, as a ratio."""
    max_reach_m: float = 90.0
    """Farthest the slope may reach from the basin edge."""
    reach_m: float = 40.0
    """Sea this close to a jetty or pontoon counts as harbour water."""
    min_sea_nodes: int = 24
    """Sea patches with fewer 4-connected nodes are land (pools and canals, not sea)."""


def fill_sea_specks(land: np.ndarray, min_nodes: int) -> np.ndarray:
    """Return the land mask with every 4-connected sea patch below min_nodes turned into land."""
    sea = ~land
    rows, cols = sea.shape
    seen = np.zeros_like(sea)
    out = land.copy()
    for start in zip(*np.nonzero(sea), strict=True):
        if seen[start]:
            continue
        seen[start] = True
        patch = [start]
        queue = deque([start])
        while queue:
            row, col = queue.popleft()
            for nr, nc in ((row - 1, col), (row + 1, col), (row, col - 1), (row, col + 1)):
                if 0 <= nr < rows and 0 <= nc < cols and sea[nr, nc] and not seen[nr, nc]:
                    seen[nr, nc] = True
                    patch.append((nr, nc))
                    queue.append((nr, nc))
        if len(patch) < min_nodes:
            index = tuple(np.array(patch).T)
            out[index] = True
    return out


def pier_polygons(piers: Sequence[Mapping[str, Any]]) -> list[Polygon]:
    """Return the outlines of jetties and pontoons drawn as lines.

    Rubble mounds are left out, and so are piers drawn as areas: those are moles and cruise
    quays, often at the foot of a cliff, not the berths of a marina.
    """
    polygons: list[Polygon] = []
    for pier in piers:
        if pier.get("kind") in RUBBLE_KINDS or not pier.get("line") or len(pier["line"]) < 2:
            continue
        width = float(pier.get("width_m") or 4.0)
        polygon = LineString(pier["line"]).buffer(width / 2.0, cap_style="flat")
        if polygon.is_valid and not polygon.is_empty and polygon.geom_type == "Polygon":
            polygons.append(polygon)
    return polygons


def harbour_water(
    grid: Grid, land: np.ndarray, piers: Sequence[Mapping[str, Any]], reach_m: float
) -> np.ndarray:
    """Return the mask of sea nodes within reach_m of a jetty or pontoon."""
    polygons = pier_polygons(piers)
    if not polygons:
        return np.zeros_like(land)
    covered = rasterize_polygons(polygons, grid)
    distance = distance_to_true(covered, grid.cell_x, grid.cell_z, reach_m + 1.0)
    return ~land & (distance <= reach_m)


def grade_harbour(
    grid: Grid,
    height: np.ndarray,
    land: np.ndarray,
    piers: Sequence[Mapping[str, Any]],
    config: HarbourConfig | None = None,
) -> tuple[np.ndarray, dict[str, Any]]:
    """Level the land along harbour basins to the quay level. Returns (height, statistics)."""
    config = config or HarbourConfig()
    water = harbour_water(grid, land, piers, config.reach_m)
    if not water.any():
        return height, {"harbour_nodes": 0, "nodes_changed": 0, "change_max_m": 0.0}
    distance = distance_to_true(water, grid.cell_x, grid.cell_z, config.max_reach_m)
    spread = np.maximum(distance - config.quay_width_m, 0.0) * config.max_grade
    spread = np.where(distance >= config.max_reach_m, np.inf, spread)
    graded = np.clip(height, config.quay_top_m - spread, config.quay_top_m + spread)
    out = np.where(land, np.maximum(graded, LAND_MIN_HEIGHT_M), height).astype(np.float32)
    change = np.abs(out - height)
    stats = {
        "harbour_nodes": int(water.sum()),
        "nodes_changed": int((change > 0.05).sum()),
        "change_max_m": round(float(change.max()), 2),
    }
    return out, stats
