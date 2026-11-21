"""Mission places 1 to 21 and Penha de Águia in the game frame of the collage."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np

from ..geo import Projection
from ..terrain import sample_bilinear
from .layout import CELL_M, PENHA
from .real import Patch

PENHA_NR = 0  # Penha de Águia has no place number; 0 in the collage files


def read_places(path: Path) -> dict[int, dict[str, Any]]:
    """Places of data/locations.json by number, plus Penha de Águia as number 0."""
    data = json.loads(path.read_text(encoding="utf-8"))
    places = {int(p["nr"]): p for p in data.get("places") or data.get("orte") or []}
    lat, lon, name = PENHA
    places[PENHA_NR] = {
        "nr": PENHA_NR,
        "name": name,
        "lat": lat,
        "lon": lon,
        "verified": "OSM node/3414867404",
    }
    return places


def place_points(
    places: dict[int, dict[str, Any]],
    patches: list[Patch],
    proj: Projection,
    h: np.ndarray,
    xs: np.ndarray,
    zs: np.ndarray,
) -> list[dict[str, Any]]:
    """Every place of every patch moved by its patch offset, with ground height and edge distance.

    Places in the Funchal patch (offset 0/0) keep their bay-frame position unchanged.
    """
    out = []
    for p in patches:
        for nr in p.places:
            o = places[nr]
            x, z = proj.to_local(float(o["lon"]), float(o["lat"]))
            gx, gz = x + p.dx, z + p.dz
            g = p.game
            ground = sample_bilinear(
                h, np.array([(gz - zs[0]) / CELL_M]), np.array([(gx - xs[0]) / CELL_M])
            )[0]
            edge = min(gx - g[0], g[2] - gx, gz - g[1], g[3] - gz)
            out.append({
                "nr": nr, "name": o["name"], "patch": p.name,
                "x": round(gx, 1), "z": round(gz, 1), "ground_m": round(float(ground), 1),
                "inside_core": bool(edge >= 0), "edge_dist_m": round(float(edge)),
                "real": {"lon": float(o["lon"]), "lat": float(o["lat"])},
                "verified": o.get("verified"),
            })  # fmt: skip
    return sorted(out, key=lambda m: m["nr"])
