# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "rasterio", "scipy", "shapely"]
# ///
"""Bake the Madeira 2 m DTM into the central Funchal road corridor on the existing game grid.

Run from the repository root with uv run tools/bake/funchal_avenida.py MDT_2m.tif.
The source GeoTIFF is published by DROTe at
https://irig-storage.madeira.gov.pt/irig-catalogo/MDT_2m.zip.
"""

import argparse
import json
import math
from pathlib import Path

import numpy as np
import rasterio
from rasterio.warp import transform
from scipy.ndimage import distance_transform_edt, gaussian_filter1d
from shapely import distance, line_locate_point, points
from shapely.geometry import LineString, MultiLineString

WORLD = Path("apps/web/public/world")
OUTPUT = Path("apps/web/src/world/avenida-survey.json")


def _smooth(values: np.ndarray) -> np.ndarray:
    t = np.clip(values, 0, 1)
    return t * t * (3 - 2 * t)


def bake_survey(source: Path) -> list[list[int]]:
    """Return grid index, surveyed height in centimetres and blend percentage for each node."""
    meta = json.loads((WORLD / "meta.json").read_bytes())
    roads = json.loads((WORLD / "roads.json").read_bytes())["roads"]
    streets = MultiLineString(
        [
            road["points"]
            for road in roads
            if "Silvestre Ribeiro" in road.get("name", "")
            or (
                "Avenida do Mar" in road.get("name", "")
                and all(200 < x < 750 for x, _ in road["points"])
            )
        ]
    )
    grid = meta["grid"]
    cell = np.array([grid["cell_x_m"], grid["cell_z_m"]])
    half = np.array([meta["size_m"]["x"], meta["size_m"]["z"]]) / 2
    xmin, zmin, xmax, zmax = streets.bounds
    c0, r0 = np.floor(([xmin, zmin] + half - 165) / cell).astype(int)
    c1, r1 = np.ceil(([xmax, zmax] + half + 165) / cell).astype(int)
    rows, cols = np.mgrid[r0 : r1 + 1, c0 : c1 + 1]
    xy = np.column_stack((cols.ravel(), rows.ravel())) * cell - half
    # Full survey through the blocks bordering the avenue; hand off to existing hills over 120 m.
    influence = _smooth((165 - distance(points(xy), streets)) / 120)
    cover = np.fromfile(WORLD / "landcover.u8", dtype=np.uint8).reshape(grid["rows"], grid["cols"])
    shore = distance_transform_edt(cover != 1, sampling=cell[::-1])
    weight = np.rint(100 * influence * _smooth((shore[rows, cols].ravel() - 8) / 22))
    active = weight > 0
    nodes = (rows * grid["cols"] + cols).ravel()[active]
    origin = meta["origin"]
    with rasterio.open(source) as dtm:
        if dtm.crs.to_epsg() != 5016 or dtm.res != (2, 2):
            raise ValueError("Expected the DROTe EPSG:5016 two-metre Madeira terrain model")

        def sample(coords: np.ndarray) -> np.ndarray:
            lon = origin["lon"] + coords[:, 0] / (111320 * math.cos(math.radians(origin["lat"])))
            lat = origin["lat"] - coords[:, 1] / 110574
            x, y = transform("EPSG:4326", dtm.crs, lon, lat)
            return np.array([s[0] for s in dtm.sample(zip(x, y, strict=True))])

        heights = sample(xy[active])
        # The marina access descends between retaining edges. Carry its surveyed centre
        # profile across both wheel tracks so the coarse triangles do not bank into a wall.
        by_id = {road["id"]: road["points"] for road in roads}
        ramp_points = list(reversed(by_id["w560521887"]))
        for way in ("w117194813", "w1475098526", "w385504492", "w385504493"):
            ramp_points.extend(by_id[way][1:])
        ramp = LineString(ramp_points)
        stations = np.linspace(0, ramp.length, math.ceil(ramp.length) + 1)
        levels = sample(np.array([ramp.interpolate(s).coords[0] for s in stations]))
        levels = gaussian_filter1d(levels, 3, mode="nearest")
        nodes_xy = points(xy[active])
        along = line_locate_point(ramp, nodes_xy)
        blend = _smooth((16 - distance(ramp, nodes_xy)) / 8)
        heights += blend * (np.interp(along, stations, levels) - heights)
    valid = (heights > 0) & np.isfinite(heights)
    return (
        np.column_stack((nodes, np.maximum(50, np.rint(heights * 100)), weight[active]))[valid]
        .astype(int)
        .tolist()
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("geotiff", type=Path)
    args = cli.parse_args()
    OUTPUT.write_text(json.dumps(bake_survey(args.geotiff), separators=(",", ":")) + "\n")
