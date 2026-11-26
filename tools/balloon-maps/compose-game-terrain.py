"""Compose the GAME-frame island terrain from the real tiles plus the bake's patch offsets.

Why this exists
---------------
The compact island is a collage: 1:1 patches cut out of the real raster and moved by design
offsets. `apps/web/public/world-collage/` is gitignored, so the composed heightfield is not on
GitHub. But everything needed to reproduce it locally is: the real Terrarium tiles (cached under
`.cache/terrarium`) and the patch table in `tools/bake/collage/layout.py`.

This is not the bake. It does not design the filler, hide seams, grade roads or lift summits. It
places the REAL patches at their GAME offsets on a common grid, which is enough to answer the two
questions the balloon mesh asks: where a mast is, and what it can see.

What it deliberately cannot do: cover the filler between patches (designed Poisson terrain, not
real), so coverage inside gaps is unknown and the island is not area-complete. Any figure this
produces is a lower bound on what the game island sees, and the source of each is stated.

    .venv-bake/bin/python tools/balloon-maps/compose-game-terrain.py
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from tools.bake.collage import layout  # noqa: E402
from tools.bake.collage.real import fix_summits, load_real, place_patches  # noqa: E402
from tools.bake.geo import Projection  # noqa: E402

CELL = layout.CELL_M
PROJ = Projection(*layout.ORIGIN)


def main() -> None:
    patches = place_patches(layout.PATCHES, PROJ)
    donors = place_patches(layout.FILL_DONORS, PROJ)

    # Extent of the composed island: every game patch rect, plus a margin.
    x0 = min(p.game[0] for p in patches + donors)
    z0 = min(p.game[1] for p in patches + donors)
    x1 = max(p.game[2] for p in patches + donors)
    z1 = max(p.game[3] for p in patches + donors)
    margin = 12_000.0  # sea margin so a viewshed can see off the coast
    x0, z0, x1, z1 = x0 - margin, z0 - margin, x1 + margin, z1 + margin
    cols = int(round((x1 - x0) / CELL)) + 1
    rows = int(round((z1 - z0) / CELL)) + 1
    print(f"game grid {cols} x {rows} at {CELL:.0f} m, extent x {x0:.0f}..{x1:.0f} z {z0:.0f}..{z1:.0f}")

    # The real raster, one tile mosaic, shared by every patch.
    import httpx

    with httpx.Client(timeout=60.0, headers={"User-Agent": "SECsim-balloon-maps"}) as client:
        real = load_real(client, ROOT / ".cache", PROJ)
    print(f"real raster {real.h.shape[1]} x {real.h.shape[0]} at {real.cell:.0f} m")

    # The bake smooths Terrarium's step bands near the peaks and lifts the highest node to the OSM
    # elevation, because Terrarium flattens summits. Skipping it put Ruivo at 1815 m instead of
    # 1862 m, which is a 47 m error in every link budget that starts there. This runs the bake's own
    # function rather than reimplementing it.
    report = fix_summits(real, PROJ)
    for nr, rep in report.items():
        print(
            f"  summit {nr}: raster {rep['raster_max_150m_before_m']:.1f} m -> "
            f"{rep['after_m']:.1f} m (OSM {rep['target_osm_m']:.0f} m)"
        )

    # Compose: sea everywhere, then each patch's real terrain pasted at its game position.
    out = np.full((rows, cols), -50.0, dtype=np.float32)
    covered = np.zeros((rows, cols), dtype=bool)

    def paste(p) -> None:
        rx0, rz0, rx1, rz1 = p.real
        # Indices into the real raster.
        c0 = int(round((rx0 - real.x0) / real.cell))
        r0 = int(round((rz0 - real.z0) / real.cell))
        nc = int(round((rx1 - rx0) / real.cell))
        nr = int(round((rz1 - rz0) / real.cell))
        if nc <= 0 or nr <= 0:
            return
        block = real.h[r0 : r0 + nr, c0 : c0 + nc]
        if block.shape != (nr, nc):
            return
        # Indices into the game grid.
        gc0 = int(round((p.game[0] - x0) / CELL))
        gr0 = int(round((p.game[1] - z0) / CELL))
        out[gr0 : gr0 + nr, gc0 : gc0 + nc] = block
        covered[gr0 : gr0 + nr, gc0 : gc0 + nc] = True

    for p in patches:
        paste(p)
    for p in donors:
        paste(p)

    land = out > 0.1
    print(f"covered {100.0 * covered.mean():.1f}% of the grid, land {100.0 * land.sum() / covered.sum():.1f}% of covered")

    # Where the sites land in the game frame, and how high the composed terrain puts them.
    print("\nsite elevations in the composed game frame:")
    for name, (lat, lon) in SITES.items():
        x, z = PROJ.to_local(lon, lat)
        # Which patch owns this real position, and therefore which offset applies?
        patch = None
        for p in patches:
            if p.real[0] <= x <= p.real[2] and p.real[1] <= z <= p.real[3]:
                patch = p
                break
        if patch is None:
            print(f"  {name:11s} real x={x:8.0f} z={z:8.0f}  -> not inside any patch")
            continue
        gx, gz = x + patch.dx, z + patch.dz
        c = int(round((gx - x0) / CELL))
        r = int(round((gz - z0) / CELL))
        h = out[r, c] if 0 <= r < rows and 0 <= c < cols else float("nan")
        print(
            f"  {name:11s} real x={x:8.0f} z={z:8.0f}  patch {patch.name:16s} "
            f"game x={gx:8.0f} z={gz:8.0f}  h={h:7.1f} m"
        )

    np.save(ROOT / "tools/balloon-maps/game_terrain.npy", out)
    (ROOT / "tools/balloon-maps/game_terrain.meta.txt").write_text(
        f"x0={x0}\nz0={z0}\ncell={CELL}\ncols={cols}\nrows={rows}\n", encoding="utf-8"
    )
    print("\nwrote game_terrain.npy + game_terrain.meta.txt")


SITES = {
    "Ruivo": (32.7585, -16.9422),
    "Arieiro": (32.7356, -16.9287),
    "Poiso": (32.7167, -16.9000),
    "BicaCana": (32.7547, -17.0575),
    "PaulSerra": (32.7500, -17.1300),
    "Airport": (32.6947, -16.7781),
    "Funchal": (32.6482, -16.9082),
    "Harbour": (32.6455, -16.9103),
}

if __name__ == "__main__":
    main()
