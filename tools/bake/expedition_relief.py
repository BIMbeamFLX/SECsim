"""Bake lightweight, north-referenced field-location terrain from the island's Terrarium DEM."""

from __future__ import annotations

import base64
import json
import math
from pathlib import Path

import httpx
import numpy as np

from .collage.layout import ORIGIN
from .collage.real import fix_summits, load_real
from .geo import Projection

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "apps/web/src/world/expeditions/relief.json"
# (latitude, longitude, forward bearing clockwise from north). A field stride is one metre.
SITES = {
    "arieiro": (32.73518, -16.92845, -28),
    "ruivo": (32.75879, -16.94250, 155),
    "ridge": (32.74650, -16.93600, -146),
    "ponta": (32.72815, -16.68262, 0),
    "funchal": (32.64370, -16.91220, 0),
}


def harbour_buildings(projection: Projection) -> list[list[int]]:
    """Keep one measured roof mass per distance-scaled cell from the Funchal world bake."""
    source = ROOT / "apps/web/public/world/buildings.json"
    buildings = json.loads(source.read_text(encoding="utf-8"))["buildings"]
    lat, lon, _ = SITES["funchal"]
    cx, cz = projection.to_local(lon, lat)
    cells = {}
    for building in buildings:
        ring = np.asarray(building["ring"])
        x, z = ring.mean(axis=0) - [cx, cz]
        if abs(x) > 1600 or not -2700 < z < -45:
            continue
        edges = ring - np.roll(ring, 1, axis=0)
        axis = edges[np.argmax((edges**2).sum(axis=1))]
        length = np.linalg.norm(axis)
        if length < 2:
            continue
        u, v = axis / length
        width = np.ptp(ring @ [u, v])
        depth = np.ptp(ring @ [-v, u])
        area = width * depth
        spacing = 36 if abs(z) < 650 else 65 if abs(z) < 1400 else 100
        cell = (spacing, round(x / spacing), round(z / spacing))
        if min(width, depth) < 3 or (cell in cells and cells[cell][0] >= area):
            continue
        cells[cell] = (
            area,
            [
                round(x),
                round(z),
                round(width),
                round(depth),
                round(building["height_m"]),
                round(math.degrees(math.atan2(-v, u))),
                int(building.get("roof_shape") == "flat"),
            ],
        )
    return [mass for _, mass in cells.values()]


def main() -> None:
    """Sample the same corrected island raster as the collage on a denser near-field grid."""
    projection = Projection(*ORIGIN)
    with httpx.Client(timeout=30) as client:
        terrain = load_real(client, ROOT / ".cache", projection)
    fix_summits(terrain, projection)
    half = [*range(25, 251, 25), *range(300, 901, 50), *range(1000, 3601, 100)]
    axis = [-v for v in reversed(half)] + [0] + half
    x, z = np.meshgrid(axis, axis)
    result = {}
    for key, (lat, lon, bearing) in SITES.items():
        a = math.radians(bearing)
        cx, cz = projection.to_local(lon, lat)
        values = terrain.at(
            cx + x * math.cos(a) - z * math.sin(a),
            cz + x * math.sin(a) + z * math.cos(a),
        )
        # Signed integer metres retain sub-tile coastline changes within the source accuracy.
        result[key] = base64.b64encode(np.rint(values).astype("<i2").tobytes()).decode("ascii")
    data = {
        "source": (
            "Tilezen Terrarium z13. Buildings © OpenStreetMap contributors "
            "https://www.openstreetmap.org/copyright. See world-collage credits."
        ),
        "axis": axis,
        "sites": result,
        "buildings": harbour_buildings(projection),
    }
    OUTPUT.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
