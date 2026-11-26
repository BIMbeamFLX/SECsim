"""Per-ray reference for the cross-check: the strict geometry, ray by ray.

`reference-viewshed.py` gives one number (the coverage fraction) over a whole crop, so the
TypeScript could in principle agree with it while disagreeing about *which* cells are visible --
two errors cancelling in the mean. This script writes the raw material for a stricter test: for a
chosen set of azimuths it records the maximum elevation angle the Python reaches along the ray, and
the cell that ray first sees.

The TypeScript test then recomputes the same rays with `coverage` on identical heights and compares
ray by ray. Agreement on the angle to a few millidegrees means the two implementations are computing
the same thing, not merely landing on the same average.

    .venv-bake/bin/python tools/balloon-maps/reference-rays.py
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "apps/web/tests/fixtures"

K = 4.0 / 3.0
R_E = 6371000.0
PIX_M = 62.2

COLS = 192
ROWS = 192
CROP_C = 470
CROP_R = 90
SEA = 0.5
MAX_RANGE_M = 12_000.0
# A coarse, even set of rays: enough to catch a systematic error, few enough to read.
RAYS = 72


def load_crop() -> np.ndarray:
    image = Image.open(ROOT / "data" / "madeira_height.png").convert("RGB")
    rgb = np.asarray(image).astype(np.float64)
    h = (rgb[:, :, 0] * 256 + rgb[:, :, 1]) / 20.0 - 200.0
    crop = h[CROP_R : CROP_R + ROWS, CROP_C : CROP_C + COLS]
    return np.where(crop <= SEA, 0.0, crop).astype(np.float64)


def js_round(value: float) -> int:
    """Round half up, as JavaScript's Math.round does.

    Python's round() rounds half to even, so on a ray that lands exactly on a cell boundary the two
    disagree about which cell it sampled -- 25 of 192 positions on the 60-degree ray. That is not a
    physics difference, it is a tie-breaking difference, and a cross-check that trips over it proves
    nothing except that the two languages round differently. Sampling the way the client samples is
    what makes the comparison meaningful; the algorithm itself stays the reference's own.
    """
    return int(math.floor(value + 0.5))


def rays(h: np.ndarray, r0: int, c0: int) -> list[dict]:
    """Maximum elevation angle per azimuth, strict geometry, no forgiveness of any kind."""
    rows, cols = h.shape
    h0 = float(h[r0, c0])
    steps = int(MAX_RANGE_M / PIX_M)
    out: list[dict] = []
    for i in range(RAYS):
        az = (i / RAYS) * 2 * math.pi
        dy, dx = -math.cos(az), math.sin(az)
        best_angle = -math.inf
        best_d = 0.0
        best_cell = None
        for s in range(1, steps + 1):
            d = s * PIX_M
            ys = js_round(r0 + d * dy / PIX_M)
            xs = js_round(c0 + d * dx / PIX_M)
            if ys < 0 or xs < 0 or ys >= rows or xs >= cols:
                break
            curv = d * d / (2 * K * R_E)
            angle = (float(h[ys, xs]) - curv - h0) / d
            if angle > best_angle:
                best_angle = angle
                best_d = d
                best_cell = [ys, xs]
        out.append(
            {
                "azimuthDeg": 360.0 * i / RAYS,
                "angle": best_angle,
                "distanceM": best_d,
                "cell": best_cell,
            }
        )
    return out


def main() -> None:
    h = load_crop()
    r0, c0 = np.unravel_index(int(np.argmax(h)), h.shape)
    data = {
        "cols": COLS,
        "rows": ROWS,
        "cell": PIX_M,
        "seaLevel": SEA,
        "origin": [int(r0), int(c0)],
        "maxRangeM": MAX_RANGE_M,
        # The heights travel with the rays: the TypeScript must compute on the very same cells, or
        # the comparison is between two different maps.
        "heights": [round(float(v), 3) for v in h.ravel()],
        "rays": rays(h, int(r0), int(c0)),
    }
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / "viewshed-rays.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    print(f"wrote {path.relative_to(ROOT)} ({len(data['rays'])} rays)")


if __name__ == "__main__":
    main()
