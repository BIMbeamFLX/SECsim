"""Pure geometry and atlas helpers of the plant build: numpy only, no Blender, testable."""

from __future__ import annotations

import logging
import math
from dataclasses import dataclass
from typing import Any

import numpy as np

log = logging.getLogger("veg_build")

ATLAS_PX = 1024
GUTTER_PX = 2


@dataclass
class Soup:
    """Triangle soup in atlas UV space: one vertex per corner, Blender axes (z up)."""

    pos: np.ndarray
    uv: np.ndarray

    @property
    def triangles(self) -> int:
        """Number of triangles."""
        return len(self.pos) // 3

    @staticmethod
    def join(soups: list[Soup]) -> Soup:
        """Concatenate soups."""
        if not soups:
            return Soup(np.zeros((0, 3), np.float32), np.zeros((0, 2), np.float32))
        return Soup(np.concatenate([s.pos for s in soups]), np.concatenate([s.uv for s in soups]))

    def moved(self, scale: float, turn: float, offset: tuple[float, float, float]) -> Soup:
        """Copy scaled, rotated about z and shifted."""
        cos, sin = math.cos(turn), math.sin(turn)
        rot = np.array([[cos, -sin, 0], [sin, cos, 0], [0, 0, 1]], np.float32)
        return Soup((self.pos * scale) @ rot.T + np.array(offset, np.float32), self.uv.copy())


@dataclass
class Part:
    """One source mesh with its material: indexed triangles and per vertex UVs."""

    name: str
    material: str
    pos: np.ndarray
    uv: np.ndarray
    tri: np.ndarray
    image: Any = None
    alpha: bool = False

    def soup(self) -> Soup:
        """Unindexed copy."""
        flat = self.tri.reshape(-1)
        return Soup(self.pos[flat].astype(np.float32), self.uv[flat].astype(np.float32))


@dataclass
class Trunk:
    """Generated palm trunk below the crown, metres after scaling."""

    height: float
    radius: float
    lean: float
    sides: tuple[int, int, int] = (12, 8, 6)


@dataclass
class Rect:
    """Placed atlas rectangle in texels, gutter excluded."""

    key: str
    x: int
    y: int
    w: int
    h: int
    repeats: tuple[int, int]


def components(tri: np.ndarray, count: int) -> np.ndarray:
    """Label of the connected component of every vertex."""
    parent = np.arange(count)

    def find(a: int) -> int:
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for a, b, c in tri.tolist():
        ra, rb, rc = find(a), find(b), find(c)
        parent[rb] = ra
        parent[rc] = ra
    return np.array([find(i) for i in range(count)])


def weld(pos: np.ndarray) -> np.ndarray:
    """Map every vertex to the first vertex at the same position."""
    keys = np.round(pos / 1e-5).astype(np.int64)
    _, index = np.unique(keys, axis=0, return_inverse=True)
    return index.reshape(-1)


def unwrap_repeats(part: Part) -> tuple[int, int]:
    """Shift every UV patch into the first tile and return the repeats the part needs."""
    labels = components(part.tri, len(part.pos))
    for label in np.unique(labels):
        mask = labels == label
        part.uv[mask] -= np.floor(part.uv[mask].min(axis=0) + 1e-4)
    top = part.uv.max(axis=0)
    return max(1, math.ceil(top[0] - 1e-3)), max(1, math.ceil(top[1] - 1e-3))


def bleed(rgba: np.ndarray, rounds: int = 12) -> np.ndarray:
    """Spread colour into transparent texels so that mip levels do not darken leaf edges."""
    colour = rgba[..., :3].copy()
    known = rgba[..., 3] > 0.3
    for _ in range(rounds):
        if known.all():
            break
        total = np.zeros_like(colour)
        weight = np.zeros(known.shape, np.float32)
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            shifted = np.roll(known, step, axis=axis)
            total += np.roll(colour, step, axis=axis) * shifted[..., None]
            weight += shifted
        grow = ~known & (weight > 0)
        colour[grow] = total[grow] / weight[grow][:, None]
        known |= grow
    if not known.all() and known.any():
        colour[~known] = colour[known].mean(axis=0)
    out = rgba.copy()
    out[..., :3] = colour
    return out


def pack(sizes: dict[str, tuple[int, int]], repeats: dict[str, tuple[int, int]]) -> list[Rect]:
    """Shelf-pack rectangles into the atlas; shrinks all of them until they fit."""
    scale = 1.0
    while scale > 0.3:
        rects: list[Rect] = []
        x = y = shelf = 0
        fits = True
        order = sorted(sizes.items(), key=lambda item: (-item[1][1], -item[1][0], item[0]))
        for key, (w0, h0) in order:
            w = max(8, round(w0 * scale))
            h = max(8, round(h0 * scale))
            if x + w + 2 * GUTTER_PX > ATLAS_PX:
                x = 0
                y += shelf
                shelf = 0
            if y + h + 2 * GUTTER_PX > ATLAS_PX or w + 2 * GUTTER_PX > ATLAS_PX:
                fits = False
                break
            rects.append(Rect(key, x + GUTTER_PX, y + GUTTER_PX, w, h, repeats[key]))
            x += w + 2 * GUTTER_PX
            shelf = max(shelf, h + 2 * GUTTER_PX)
        if fits:
            if scale < 1:
                log.warning("atlas rectangles shrunk to %.0f %%", scale * 100)
            return rects
        scale *= 0.94
    raise RuntimeError("atlas rectangles do not fit")


def islands(part: Part) -> list[np.ndarray]:
    """Vertex index lists of the geometric islands of a part (welded by position)."""
    same = weld(part.pos)
    labels = components(same[part.tri], int(same.max()) + 1)[same]
    order = np.argsort(labels, kind="stable")
    cuts = np.flatnonzero(np.diff(labels[order])) + 1
    return np.split(order, cuts)


@dataclass
class Spine:
    """Centre line of one frond stem."""

    centres: np.ndarray
    radii: np.ndarray
    #: UV range across and along the stem, and which UV axis runs along it.
    around: tuple[float, float]
    along: tuple[float, float]
    axis: int


def stem_spines(part: Part, rings: int) -> list[Spine]:
    """Centre lines of all stem islands, sampled at rings + 1 points from base to tip."""
    spines: list[Spine] = []
    for ids in islands(part):
        if len(ids) < 8:
            continue
        points = part.pos[ids]
        uvs = part.uv[ids]
        centred = points - points.mean(axis=0)
        _, _, axes = np.linalg.svd(centred, full_matrices=False)
        length = centred @ axes[0]
        match = [
            abs(np.corrcoef(length, uvs[:, k])[0, 1]) if np.ptp(uvs[:, k]) > 1e-6 else 0.0
            for k in (0, 1)
        ]
        axis = int(np.argmax(match))
        param = uvs[:, axis]
        lo, hi = float(param.min()), float(param.max())
        if hi - lo < 1e-6:
            continue
        centres = []
        radii = []
        for k in range(rings + 1):
            at = lo + (hi - lo) * k / rings
            near = np.argsort(np.abs(param - at))[: max(6, len(ids) // (rings * 2))]
            centre = points[near].mean(axis=0)
            centres.append(centre)
            radii.append(float(np.linalg.norm(points[near] - centre, axis=1).mean()))
        line = np.stack(centres)
        if np.hypot(line[0, 0], line[0, 1]) > np.hypot(line[-1, 0], line[-1, 1]):
            line = line[::-1]
            radii.reverse()
            lo, hi = hi, lo
        other = uvs[:, 1 - axis]
        spines.append(
            Spine(line, np.array(radii), (float(other.min()), float(other.max())), (lo, hi), axis)
        )
    return spines


def stem_tubes(spines: list[Spine], sides: int) -> Soup:
    """Tubes along the stem centre lines; two sides give a flat ribbon."""
    pos: list[np.ndarray] = []
    uv: list[np.ndarray] = []
    for spine in spines:
        rings = len(spine.centres) - 1
        ring_points = []
        for k in range(rings + 1):
            tangent = spine.centres[min(k + 1, rings)] - spine.centres[max(k - 1, 0)]
            tangent = tangent / max(np.linalg.norm(tangent), 1e-9)
            ref = np.array([0, 0, 1.0]) if abs(tangent[2]) < 0.9 else np.array([1.0, 0, 0])
            axis_a = np.cross(tangent, ref)
            axis_a /= np.linalg.norm(axis_a)
            axis_b = np.cross(axis_a, tangent)
            ring = []
            for s in range(sides + 1):
                if sides == 2:
                    offset = axis_a * (s - 1) * spine.radii[k] * 1.5
                else:
                    angle = s / sides * 2 * math.pi
                    offset = (axis_a * math.cos(angle) + axis_b * math.sin(angle)) * spine.radii[k]
                ring.append(spine.centres[k] + offset * 1.1)
            ring_points.append(ring)
        u0 = spine.around[0]
        u1 = u0 + min(spine.around[1] - u0, 1.0)
        v0, v1 = spine.along
        coords = []
        for k in range(rings + 1):
            row = []
            for s in range(sides + 1):
                across = u0 + (u1 - u0) * s / sides
                length = v0 + (v1 - v0) * k / rings
                row.append((length, across) if spine.axis == 0 else (across, length))
            coords.append(row)
        for k in range(rings):
            for s in range(sides):
                quad = [(k, s), (k, s + 1), (k + 1, s + 1), (k + 1, s)]
                for a, b, c in ((0, 1, 2), (0, 2, 3)):
                    pos.append(
                        np.stack([ring_points[i][j] for i, j in (quad[a], quad[b], quad[c])])
                    )
                    uv.append(np.array([coords[i][j] for i, j in (quad[a], quad[b], quad[c])]))
    if not pos:
        return Soup.join([])
    return Soup(np.concatenate(pos).astype(np.float32), np.concatenate(uv).astype(np.float32))


@dataclass
class Leaflet:
    """One leaflet reduced to its base and tip."""

    base: np.ndarray
    tip: np.ndarray
    side: np.ndarray
    base_width: float
    tip_width: float
    #: UVs of base low, base high, tip high, tip low.
    uv: np.ndarray
    #: Stem index, side of the stem (0 or 1) and position along the stem.
    stem: int = 0
    flank: int = 0
    at: float = 0.0


def read_leaflets(part: Part, spines: list[Spine]) -> list[Leaflet]:
    """Reduce every leaflet island to a base and a tip and attach it to the nearest stem."""
    samples = np.concatenate([s.centres for s in spines])
    owner = np.concatenate([np.full(len(s.centres), n) for n, s in enumerate(spines)])
    step = np.concatenate([np.arange(len(s.centres)) for s in spines])
    out: list[Leaflet] = []
    for ids in islands(part):
        if len(ids) < 4:
            continue
        points = part.pos[ids]
        centred = points - points.mean(axis=0)
        _, _, axes = np.linalg.svd(centred, full_matrices=False)
        along = centred @ axes[0]
        across = centred @ axes[1]
        span = along.max() - along.min()
        ends = []
        for mask in (along < along.min() + 0.2 * span, along > along.max() - 0.2 * span):
            local = np.flatnonzero(mask)
            lo = local[np.argmin(across[local])]
            hi = local[np.argmax(across[local])]
            mid = (points[lo] + points[hi]) / 2
            reach = np.linalg.norm(samples - mid, axis=1)
            ends.append((float(reach.min()), int(reach.argmin()), lo, hi, mid))
        ends.sort(key=lambda end: end[0])
        (_, nearest, b0, b1, base), (_, _, t0, t1, tip) = ends
        stem = int(owner[nearest])
        spine = spines[stem]
        k = int(step[nearest])
        last = len(spine.centres) - 1
        tangent = spine.centres[min(k + 1, last)] - spine.centres[max(k - 1, 0)]
        radial = np.array([spine.centres[k][0], spine.centres[k][1], 0.0])
        if np.linalg.norm(radial) < 1e-4:
            radial = np.array([1.0, 0.0, 0.0])
        flank = int(np.dot(tip - base, np.cross(tangent, radial)) > 0)
        slide = float(
            np.dot(base - spine.centres[k], tangent) / max(np.dot(tangent, tangent), 1e-9)
        )
        corners = [ids[b0], ids[b1], ids[t1], ids[t0]]
        out.append(
            Leaflet(
                base=base,
                tip=tip,
                side=axes[1],
                base_width=float(np.linalg.norm(points[b1] - points[b0])),
                tip_width=float(np.linalg.norm(points[t1] - points[t0])),
                uv=part.uv[corners],
                stem=stem,
                flank=flank,
                at=k + slide,
            )
        )
    return out


def quads_soup(corners: list[np.ndarray], uvs: list[np.ndarray]) -> Soup:
    """Soup of quads given as 4 x 3 corner and 4 x 2 UV arrays."""
    if not corners:
        return Soup.join([])
    order = [0, 1, 2, 0, 2, 3]
    return Soup(
        np.concatenate([c[order] for c in corners]).astype(np.float32),
        np.concatenate([u[order] for u in uvs]).astype(np.float32),
    )


def leaflet_points(leaflets: list[Leaflet], keep_every: int, widen: float) -> Soup:
    """Every n-th leaflet as one pointed triangle, widened to keep the coverage of the frond."""
    kept = [leaf for n, leaf in enumerate(leaflets) if n % keep_every == 0]
    if not kept:
        return Soup.join([])
    pos: list[np.ndarray] = []
    uv: list[np.ndarray] = []
    for leaf in kept:
        half = max(leaf.base_width, 1e-4) * widen / 2
        pos.append(np.stack([leaf.base - leaf.side * half, leaf.base + leaf.side * half, leaf.tip]))
        uv.append(np.stack([leaf.uv[0], leaf.uv[1], (leaf.uv[2] + leaf.uv[3]) / 2]))
    return Soup(np.concatenate(pos).astype(np.float32), np.concatenate(uv).astype(np.float32))


def leaflet_blades(leaflets: list[Leaflet], group: int) -> Soup:
    """Runs of neighbouring leaflets on one side of a stem merged into one blade quad each."""
    rows: dict[tuple[int, int], list[Leaflet]] = {}
    for leaf in leaflets:
        rows.setdefault((leaf.stem, leaf.flank), []).append(leaf)
    corners: list[np.ndarray] = []
    uvs: list[np.ndarray] = []
    for key in sorted(rows):
        row = sorted(rows[key], key=lambda leaf: leaf.at)
        for start in range(0, len(row), group):
            run = row[start : start + group + 1]
            if len(run) < 2:
                continue
            first, last = run[0], run[-1]
            corners.append(np.stack([first.base, last.base, last.tip, first.tip]))
            green = first.uv.copy()
            green[2:] = first.uv[1::-1] + (first.uv[2:] - first.uv[1::-1]) * 0.6
            uvs.append(green)
    return quads_soup(corners, uvs)


def trunk_soup(trunk: Trunk, rect: Rect, lod: int) -> Soup:
    """Tapered trunk from below the ground to its top, bark mirrored so that tiles meet."""
    sides = trunk.sides[lod]
    tile_m = math.pi * trunk.radius
    bottom = -0.5
    rows = max(2, math.ceil((trunk.height - bottom) / tile_m / (1 if lod == 0 else 2)))
    step_tiles = (trunk.height - bottom) / tile_m / rows
    rings = []
    for r in range(rows + 1):
        t = r / rows
        z = bottom + (trunk.height - bottom) * t
        flare = 1.0 + 0.3 * max(0.0, 1 - (z + 0.5) / 1.4) ** 2 + 0.12 * max(0.0, t - 0.86) / 0.14
        radius = trunk.radius * (1.04 - 0.1 * t) * flare
        centre = np.array([trunk.lean * t * t, 0.0, z])
        v_tile = r * step_tiles
        v = v_tile % 2
        v = v if v <= 1 else 2 - v
        ring = []
        for s in range(sides + 1):
            angle = s / sides * 2 * math.pi
            f = 2 * s / sides
            u = f if f <= 1 else 2 - f
            point = centre + radius * np.array([math.cos(angle), math.sin(angle), 0.0])
            ring.append((point, (u, v)))
        rings.append(ring)
    pos: list[np.ndarray] = []
    uv: list[np.ndarray] = []
    inset = 0.5

    def to_atlas(coord: tuple[float, float]) -> tuple[float, float]:
        return (
            (rect.x + inset + coord[0] * (rect.w - 2 * inset)) / ATLAS_PX,
            (rect.y + inset + coord[1] * (rect.h - 2 * inset)) / ATLAS_PX,
        )

    for r in range(rows):
        for s in range(sides):
            quad = [rings[r][s], rings[r][s + 1], rings[r + 1][s + 1], rings[r + 1][s]]
            for a, b, c in ((0, 1, 2), (0, 2, 3)):
                pos.append(np.stack([quad[a][0], quad[b][0], quad[c][0]]))
                uv.append(
                    np.array([to_atlas(quad[a][1]), to_atlas(quad[b][1]), to_atlas(quad[c][1])])
                )
    return Soup(np.concatenate(pos).astype(np.float32), np.concatenate(uv).astype(np.float32))


def flat(name: str) -> str:
    """Material name with underscores for matching."""
    return name.replace(" ", "_")


def foot_centre(pos: np.ndarray) -> np.ndarray:
    """Centre of the lowest part of a mesh: where the stem meets the ground."""
    low = pos[:, 2] <= pos[:, 2].min() + 0.04 * (pos[:, 2].max() - pos[:, 2].min())
    centre = pos[low].mean(axis=0)
    centre[2] = pos[:, 2].min()
    return centre
