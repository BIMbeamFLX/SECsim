"""Reference viewshed for cross-checking apps/web/src/mesh/coverage.ts (was balloon/shadow.ts).

The point of this script is to be an INDEPENDENT implementation of the same physics, so that
agreeing with the TypeScript one means something. It is deliberately a direct port of the algorithm
in `viewshed.py` — nearest-cell sampling, d^2/2kR curvature, running maximum angle — and it shares no
code with the TypeScript.

It crops a real piece of the game's DEM, writes it as JSON so the TypeScript test can load exactly the
same numbers, and prints the coverage fraction. If the two disagree by more than sampling noise,
one of them is wrong and the cheat code is not a simulation.

    .venv-bake/bin/python tools/balloon-maps/reference-viewshed.py
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "apps/web/tests/fixtures"

K = 4.0 / 3.0
R_E = 6371000.0
PIX_M = 62.2

# A real crop of the island around the summit ridge, 192 cells square = ~11.9 km.
COLS = 192
ROWS = 192
CROP_C = 470          # column offset into data/madeira_height.png
CROP_R = 90           # row offset
SEA = 0.5             # anything at or below this is sea, as viewshed.py uses
AZIMUTHS = 3600
MAX_RANGE_M = 12_000.0


def load_crop() -> np.ndarray:
    image = Image.open(ROOT / "data" / "madeira_height.png").convert("RGB")
    rgb = np.asarray(image).astype(np.float64)
    h = (rgb[:, :, 0] * 256 + rgb[:, :, 1]) / 20.0 - 200.0
    crop = h[CROP_R : CROP_R + ROWS, CROP_C : CROP_C + COLS]
    if crop.shape != (ROWS, COLS):
        raise SystemExit(f"crop is {crop.shape}, expected {(ROWS, COLS)}")
    return np.where(crop <= SEA, 0.0, crop).astype(np.float64)


def coverage(h: np.ndarray, r0: int, c0: int) -> tuple[float, int, int]:
    """Coverage of land within reach, from cell (r0, c0). Mirrors viewshed.py's ray walk."""
    rows, cols = h.shape
    h0 = float(h[r0, c0])

    steps = int(MAX_RANGE_M / PIX_M)
    reach = steps * PIX_M

    # Denominator: land cells within reach of the viewer, as shadow.ts counts them.
    land = set()
    for r in range(rows):
        for c in range(cols):
            if h[r, c] <= SEA:
                continue
            if math.hypot(c * PIX_M - c0 * PIX_M, r * PIX_M - r0 * PIX_M) <= reach:
                land.add((r, c))

    seen = set()
    az = np.linspace(0, 2 * np.pi, AZIMUTHS, endpoint=False)
    dy, dx = -np.cos(az), np.sin(az)
    for i in range(AZIMUTHS):
        max_ang = -np.inf
        for s in range(1, steps + 1):
            d = s * PIX_M
            ys = int(round(r0 + d * dy[i] / PIX_M))
            xs = int(round(c0 + d * dx[i] / PIX_M))
            if ys < 0 or xs < 0 or ys >= rows or xs >= cols:
                break
            curv = d * d / (2 * K * R_E)
            ang = (float(h[ys, xs]) - curv - h0) / d
            if ang > max_ang:
                max_ang = ang
                if h[ys, xs] > SEA:
                    seen.add((ys, xs))

    hit = sum(1 for cell in seen if cell in land)
    return hit / len(land), hit, len(land)


def main() -> None:
    h = load_crop()
    # Stand on the highest node of the crop, which is the summit ridge.
    r0, c0 = np.unravel_index(int(np.argmax(h)), h.shape)
    print(f"crop {COLS}x{ROWS} at {PIX_M} m, max {h.max():.1f} m at ({r0}, {c0})")

    frac, hit, total = coverage(h, int(r0), int(c0))
    print(f"reference coverage {100 * frac:6.2f} %  ({hit} of {total} land cells in reach)")

    OUT.mkdir(parents=True, exist_ok=True)
    payload = {
        "cols": COLS,
        "rows": ROWS,
        "cell": PIX_M,
        "seaLevel": SEA,
        "origin": [int(r0), int(c0)],
        "azimuths": AZIMUTHS,
        "maxRangeM": MAX_RANGE_M,
        "coverage": frac,
        "heights": [round(float(v), 3) for v in h.ravel()],
    }
    path = OUT / "viewshed-reference.json"
    path.write_text(json.dumps(payload), encoding="utf-8")
    print(f"wrote {path.relative_to(ROOT)} ({path.stat().st_size // 1024} kB)")


if __name__ == "__main__":
    main()
