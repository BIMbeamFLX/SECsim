"""Pure geometry helpers of the prop build (no Blender): outline checks and post widening.

Coordinates are Blender's: z up, the prop standing on its origin.
"""

from __future__ import annotations

import numpy as np

# Heights, as fractions of the prop's height, at which a simplified level must keep geometry.
SLICE_FRACTIONS = tuple(round(0.04 * step, 2) for step in range(1, 25))


# A cut counts as kept when its narrower horizontal extent is at least this share.
KEPT_EXTENT = 0.5
# Gaps up to this height between stacked parts are not visible at the distances of lod1, m.
SEAM_M = 0.03


def slice_extents(points: np.ndarray, triangles: np.ndarray, heights: np.ndarray) -> np.ndarray:
    """Horizontal extent (x, y) of the mesh cut at each height; zero where nothing is cut."""
    corners = points[triangles]
    out = np.zeros((len(heights), 2))
    for row, height in enumerate(heights):
        cut: list[np.ndarray] = []
        for a, b in ((0, 1), (1, 2), (2, 0)):
            za = corners[:, a, 2]
            zb = corners[:, b, 2]
            hit = (za - height) * (zb - height) <= 0
            hit &= za != zb
            if not hit.any():
                continue
            share = (height - za[hit]) / (zb[hit] - za[hit])
            start = corners[hit, a, :2]
            cut.append(start + (corners[hit, b, :2] - start) * share[:, None])
        if cut:
            flat = np.concatenate(cut)
            out[row] = flat.max(axis=0) - flat.min(axis=0)
    return out


def lost_slices(
    reference: tuple[np.ndarray, np.ndarray],
    simplified: tuple[np.ndarray, np.ndarray],
) -> list[float]:
    """Heights (metres) where the simplified mesh lost the cut of the reference mesh.

    A cut is lost when it is missing or its narrower horizontal extent has shrunk to a sliver,
    as when a decimated round mast collapses into a flat strip that vanishes edge on. Small
    side parts that go away do not count; they only change the wider extent. Neither does a
    seam that opens by less than SEAM_M between two parts stacked on each other.
    """
    points, _ = reference
    low = float(points[:, 2].min())
    size = float(points[:, 2].max()) - low
    if size <= 0:
        return []
    heights = low + size * np.array(SLICE_FRACTIONS)
    before = slice_extents(*reference, heights).min(axis=1)
    after = np.max(
        [slice_extents(*simplified, heights + shift).min(axis=1) for shift in (-SEAM_M, 0, SEAM_M)],
        axis=0,
    )
    lost = (before > 1e-3) & (after < before * KEPT_EXTENT)
    return [round(float(h), 3) for h in heights[lost]]


def widen_posts(points: np.ndarray, radius: float) -> tuple[np.ndarray, int]:
    """Push vertices closer than radius to the vertical axis out to it; returns the count.

    A thin mast vanishes between pixels at a distance; the simplified level keeps it at least
    this thick. Vertices on the axis itself (cap centres) stay.
    """
    out = points.copy()
    reach = np.hypot(out[:, 0], out[:, 1])
    thin = (reach < radius) & (reach > 1e-4)
    scale = radius / reach[thin]
    out[thin, 0] *= scale
    out[thin, 1] *= scale
    return out, int(thin.sum())
