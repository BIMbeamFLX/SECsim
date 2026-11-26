"""Game-frame viewshed on the COMPOSED terrain, with the filler gap stated as a gap.

The composed heightfield from `compose-game-terrain.py` has real terrain only in the bake's 1:1
patches. Between them lies designed filler that no external input contains, and this raster has
nothing there — it reads as sea. A viewshed cast straight across it produces nonsense: Pico Ruivo
appears unable to see Funchal, because a 1.8 km strip of ocean sits between the summit patch and the
bay patch.

This script refuses to lie about that. It casts the rays and then reports each result twice:

- **reach-limited**: the ray stops at the first cell with no patch coverage, so everything it counts
  is genuinely visible over real terrain. This UNDERCOUNTS, because a viewer standing on a summit in
  game would see over the filler.
- **optimistic**: the ray treats missing coverage as sea level and continues. This OVERCOUNTS in the
  other direction, because it lets a ray pass through what is actually a ridge.

The truth is between the two, and the width of the interval is a direct measure of how much the
missing filler matters. Where the two numbers are close, the answer is trustworthy today.

    .venv-bake/bin/python tools/balloon-maps/game-viewshed.py
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from tools.bake.collage import layout  # noqa: E402
from tools.bake.collage.real import place_patch  # noqa: E402
from tools.bake.geo import Projection  # noqa: E402

K = 4 / 3
R_E = 6371000.0

# The summits, in the game frame, read off the composed raster at the highest node of the summit
# patch after fix_summits. Mirrors GAME_SUMMITS in apps/web/src/balloon/frames.ts.
SUMMITS = {
    "Ruivo": (-2625.0, -7675.0, 1861.3),
    "Arieiro": (-1225.0, -5075.0, 1815.9),
}

# Places the ballot cares about, in the game frame.
PLACES = {
    "Funchal": (637.0, 973.0),
    "Harbour": (440.0, 1272.0),
    "Airport": (6956.0, -944.0),
}


def load() -> tuple[np.ndarray, float, float, float]:
    h = np.load(ROOT / "tools/balloon-maps/game_terrain.npy")
    meta = dict(
        line.strip().split("=")
        for line in (ROOT / "tools/balloon-maps/game_terrain.meta.txt").read_text().splitlines()
        if "=" in line
    )
    return h, float(meta["x0"]), float(meta["z0"]), float(meta["cell"])


def covered_mask() -> np.ndarray:
    """Which cells have real terrain behind them, from the bake's own patch rects."""
    h, x0, z0, cell = load()
    rows, cols = h.shape
    proj = Projection(*layout.ORIGIN)
    mask = np.zeros((rows, cols), dtype=bool)
    for spec in tuple(layout.PATCHES) + tuple(layout.FILL_DONORS):
        p = place_patch(spec, proj)
        c0 = max(0, int(round((p.game[0] - x0) / cell)))
        c1 = min(cols, int(round((p.game[2] - x0) / cell)))
        r0 = max(0, int(round((p.game[1] - z0) / cell)))
        r1 = min(rows, int(round((p.game[3] - z0) / cell)))
        mask[r0:r1, c0:c1] = True
    return mask


def viewshed(
    x: float,
    z: float,
    stop_at_gap: bool,
    h: np.ndarray,
    x0: float,
    z0: float,
    cell: float,
    cover: np.ndarray,
    r_max: float = 45_000.0,
    azimuths: int = 3600,
) -> np.ndarray:
    rows, cols = h.shape
    c0 = int(round((x - x0) / cell))
    r0 = int(round((z - z0) / cell))
    h0 = max(0.0, float(h[r0, c0]))
    out = np.zeros((rows, cols), dtype=bool)
    out[r0, c0] = True
    az = np.linspace(0, 2 * np.pi, azimuths, endpoint=False)
    dy, dx = -np.cos(az), np.sin(az)
    max_ang = np.full(azimuths, -np.inf)
    # Per-ray flag: has this ray left coverage? Once it has, a stop_at_gap ray is dead.
    dead = np.zeros(azimuths, dtype=bool)
    steps = int(r_max / cell)
    for i in range(1, steps + 1):
        d = i * cell
        ys = np.rint(r0 + d * dy / cell).astype(np.int32)
        xs = np.rint(c0 + d * dx / cell).astype(np.int32)
        inside = (ys >= 0) & (ys < rows) & (xs >= 0) & (xs < cols)
        if not inside.any():
            continue
        idx = np.flatnonzero(inside)
        if stop_at_gap:
            gaps = ~cover[ys[idx], xs[idx]]
            dead[idx[gaps]] = True
            idx = idx[~gaps]
            if idx.size == 0:
                continue
        curv = d * d / (2 * K * R_E)
        ang = (np.maximum(h[ys[idx], xs[idx]], 0.0) - curv - h0) / d
        vis = ang > max_ang[idx]
        if vis.any():
            j = idx[vis]
            max_ang[j] = ang[vis]
            out[ys[j], xs[j]] = True
    return out


def main() -> None:
    h, x0, z0, cell = load()
    cover = covered_mask()
    land = (h > 0.1) & cover
    print(f"patch-covered land {land.sum() * cell * cell / 1e6:.1f} km2 of a ~174 km2 island")
    print("so the numbers below describe ONLY the 1:1 patches, never the filler\n")

    for name, (sx, sz, sh) in SUMMITS.items():
        print(f"{name} ({sh:.1f} m)")
        reach = viewshed(sx, sz, True, h, x0, z0, cell, cover)
        opt = viewshed(sx, sz, False, h, x0, z0, cell, cover)
        for label, m in (("reach-limited", reach), ("optimistic", opt)):
            seen = (m & land).sum()
            print(
                f"  {label:14s} {100 * seen / land.sum():5.1f} % of patched land "
                f"({seen * cell * cell / 1e6:5.1f} km2)"
            )
        for pname, (px, pz) in PLACES.items():
            c = int(round((px - x0) / cell))
            r = int(round((pz - z0) / cell))
            print(
                f"  sees {pname:8s}: reach-limited {'YES' if reach[r, c] else 'no '}"
                f"   optimistic {'YES' if opt[r, c] else 'no '}"
            )
        print()

    gap = ~cover
    print(f"cells with no real terrain: {100 * gap.mean():.1f} % of the grid")


if __name__ == "__main__":
    main()
