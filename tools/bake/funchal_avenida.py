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
from collections.abc import Callable
from pathlib import Path

import numpy as np
import rasterio
from rasterio.warp import transform
from scipy.ndimage import distance_transform_edt, gaussian_filter1d, map_coordinates
from scipy.optimize import minimize
from scipy.sparse import csr_matrix
from shapely import distance, line_locate_point, points
from shapely.geometry import LineString, MultiLineString

WORLD = Path("apps/web/public/world")
OUTPUT = Path("apps/web/src/world/avenida-survey.json")
CITY_STREETS = {"Avenida Arriaga", "Rua da Carreira"}


def _smooth(values: np.ndarray) -> np.ndarray:
    t = np.clip(values, 0, 1)
    return t * t * (3 - 2 * t)


def _terrain_weights(
    coords: np.ndarray, half: np.ndarray, cell: np.ndarray, shape: tuple
) -> csr_matrix:
    """Interpolation weights on the two triangles used by Rapier and the road renderer."""
    uv = (coords + half) / cell
    cols, rows = np.floor(uv).astype(int).T
    u, v = (uv - np.floor(uv)).T
    lower = u + v > 1
    i = rows * shape[1] + cols
    nodes = np.column_stack((i + lower * (shape[1] + 1), i + 1, i + shape[1]))
    weights = np.column_stack(
        (abs(1 - u - v), np.where(lower, 1 - v, u), np.where(lower, 1 - u, v))
    )
    return csr_matrix(
        (weights.ravel(), (np.repeat(np.arange(len(i)), 3), nodes.ravel())),
        shape=(len(i), np.prod(shape)),
    )


def _ease_joins(
    roads: list[dict],
    coords: np.ndarray,
    nodes: np.ndarray,
    old: np.ndarray,
    proposed: np.ndarray,
    half: np.ndarray,
    cell: np.ndarray,
    sample: Callable,
) -> np.ndarray:
    """Remove artificial grade spikes where the surveyed blocks meet the previous terrain."""
    lower, upper = coords.min(axis=0) - 10, coords.max(axis=0) + 10
    starts, ends, benches = [], [], []
    for rd in roads:
        if (
            rd["bridge"]
            or rd["tunnel"]
            or rd["kind"]
            not in {
                "primary",
                "secondary",
                "tertiary",
                "residential",
                "unclassified",
                "service",
                "living_street",
                "pedestrian",
                "busway",
                "primary_link",
                "secondary_link",
                "tertiary_link",
            }
        ):
            continue
        line = np.asarray(rd["points"])
        for a, b in zip(line[:-1], line[1:], strict=True):
            length = np.linalg.norm(b - a)
            if length < 1 or np.any(np.maximum(a, b) < lower) or np.any(np.minimum(a, b) > upper):
                continue
            tangent = (b - a) / length
            stations = a + np.linspace(0, length, math.ceil(length) + 1)[:, None] * tangent
            for across, span in enumerate((3 * tangent, 2 * tangent[::-1] * [1, -1])):
                starts.extend(stations - span)
                ends.extend(stations + span)
                benches.extend([bool(across and rd.get("name") in CITY_STREETS)] * len(stations))
    a, b = np.array(starts), np.array(ends)
    diff = _terrain_weights(b, half, cell, old.shape) - _terrain_weights(a, half, cell, old.shape)
    previous = diff @ old.ravel()
    measured = sample(b) - sample(a)
    # Allow interpolation error. Intervals already matching either surface need no adjustment.
    tolerance = 0.045 * np.linalg.norm(b - a, axis=1)
    lo, hi = np.minimum(previous, measured) - tolerance, np.maximum(previous, measured) + tolerance
    delta = diff @ proposed.ravel()
    lo, hi = np.minimum(lo, 0), np.maximum(hi, 0)
    # A level carriageway is valid even when both raw rasters include the adjacent hillside.
    keep_bank = np.asarray(benches)
    limit = np.maximum(0.12, np.abs(delta[keep_bank]))
    lo[keep_bank], hi[keep_bank] = -limit, limit
    active = diff[:, nodes].tocsr()
    transpose = active.T.tocsr()

    def loss(correction: np.ndarray) -> tuple[float, np.ndarray]:
        slopes = delta + active @ correction
        error = slopes - np.clip(slopes, lo, hi)
        return (
            0.5 * (correction @ correction + 300 * (error @ error)),
            correction + 300 * (transpose @ error),
        )

    fit = minimize(
        loss,
        np.zeros(len(nodes)),
        jac=True,
        method="L-BFGS-B",
        options={"ftol": 1e-9, "maxiter": 1500},
    )
    if not fit.success:
        raise ValueError(f"Could not fit road transitions: {fit.message}")
    return fit.x


def _fit_streets(roads: list[dict], xy: np.ndarray, heights: np.ndarray, sample: Callable) -> None:
    """Carry the surveyed centreline across the carriageway and taper into the adjacent blocks."""
    nearby = points(xy)
    closest = np.full(len(xy), np.inf)
    natural = heights.copy()
    for road in roads:
        if road.get("bridge") or road.get("name") not in CITY_STREETS:
            continue
        path = LineString(road["points"])
        if path.length < 1:
            continue
        radius = road["width_m"] / 2 + 5
        xmin, zmin, xmax, zmax = path.bounds
        margin = radius + 9
        candidates = np.flatnonzero(
            (xy[:, 0] >= xmin - margin)
            & (xy[:, 0] <= xmax + margin)
            & (xy[:, 1] >= zmin - margin)
            & (xy[:, 1] <= zmax + margin)
        )
        dist = distance(path, nearby[candidates])
        keep = (dist < margin) & (dist < closest[candidates])
        ids, dist = candidates[keep], dist[keep]
        if not len(ids):
            continue
        stations = np.linspace(0, path.length, math.ceil(path.length / 2) + 1)
        centre = np.array([path.interpolate(s).coords[0] for s in stations])
        levels = gaussian_filter1d(sample(centre), 2, mode="nearest")
        along = line_locate_point(path, nearby[ids])
        profile = np.interp(along, stations, levels)
        blend = _smooth((margin - dist) / 9)
        heights[ids] = natural[ids] + blend * (profile - natural[ids])
        closest[ids] = dist


def bake_survey(source: Path) -> list[list[int]]:
    """Return grid index, surveyed height in centimetres and blend percentage for each node."""
    meta = json.loads((WORLD / "meta.json").read_bytes())
    roads = json.loads((WORLD / "roads.json").read_bytes())["roads"]
    waterfront = MultiLineString(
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
    city = MultiLineString([r["points"] for r in roads if r.get("name") in CITY_STREETS])
    xmin, zmin, xmax, zmax = waterfront.union(city).bounds
    c0, r0 = np.floor(([xmin, zmin] + half - 165) / cell).astype(int)
    c1, r1 = np.ceil(([xmax, zmax] + half + 165) / cell).astype(int)
    rows, cols = np.mgrid[r0 : r1 + 1, c0 : c1 + 1]
    xy = np.column_stack((cols.ravel(), rows.ravel())) * cell - half
    # Full survey through the blocks bordering the avenue; hand off to existing hills over 120 m.
    # São João's authored channel, bridge landings and retaining walls share an absolute
    # elevation. The bare-earth survey there describes the stream bed below the crossing.
    waterways = json.loads((WORLD / "features.json").read_bytes())["waterways"]
    channel = MultiLineString(
        [w["points"] for w in waterways if w.get("name") == "Ribeira de São João"]
    )
    bank_distance = distance(points(xy), channel)
    influence = np.zeros(len(xy))
    # Carreira crosses the valley at São Paulo. Arriaga skirts the downstream channel,
    # where the previous waterfront grade already reaches the next block.
    for street, transition in (("Rua da Carreira", 220), ("Avenida Arriaga", 14)):
        line = MultiLineString([r["points"] for r in roads if r.get("name") == street])
        corridor = _smooth((165 - distance(points(xy), line)) / 120)
        # Keep the high, terraced blocks north of Carreira on their authored terrain.
        corridor *= _smooth((xy[:, 1] - 775) / 65)
        influence = np.maximum(influence, corridor * _smooth((bank_distance - 20) / transition))
    influence = np.maximum(influence, _smooth((165 - distance(points(xy), waterfront)) / 120))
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
        # At a handoff, fit the wheel tracks to the *blended* centreline. Mixing the
        # roadside slopes after fitting would tip the carriageway towards the channel.
        base = np.fromfile(WORLD / meta["height"]["file"], dtype="<u2").astype(float)
        base = base.reshape(cover.shape) * meta["height"]["scale_m"] + meta["height"]["offset_m"]
        for name in ("avenida-do-mar", "marina-approach"):
            overlay = np.array(json.loads((OUTPUT.parent / f"{name}-heights.json").read_bytes()))
            base.flat[overlay[:, 0].astype(int)] = overlay[:, 1]
        weights = weight[active].copy()
        combined = base.flat[nodes] + (heights - base.flat[nodes]) * weights / 100
        fitted = combined.copy()

        def profile_at(coords: np.ndarray) -> np.ndarray:
            ij = ((coords + half) / cell).T[::-1]
            original = map_coordinates(base, ij, order=1, mode="nearest")
            mix = map_coordinates(weight.reshape(rows.shape), ij - [[r0], [c0]], order=1)
            return original + (sample(coords) - original) * mix / 100

        _fit_streets(roads, xy[active], fitted, profile_at)
        # Fade out the bench itself at the first affected nodes beside the fixed landings.
        fitted = combined + (fitted - combined) * _smooth(weights / 10)
        previous = base.copy()
        previous_share = _smooth((165 - distance(nodes_xy, waterfront)) / 120)
        previous_share *= _smooth((shore.ravel()[nodes] - 8) / 22)
        previous.flat[nodes] += (heights - previous.flat[nodes]) * previous_share
        proposed = base.copy()
        proposed.flat[nodes] = fitted
        correctable = (distance(nodes_xy, channel) > 20) & (shore.ravel()[nodes] > 30)
        fitted[correctable] += _ease_joins(
            roads, xy[active], nodes[correctable], previous, proposed, half, cell, sample
        )
        changed = np.abs(fitted - combined) > 0.01
        heights[changed] = fitted[changed]
        weights[changed] = 100
    valid = (heights > 0) & np.isfinite(heights)
    return (
        np.column_stack((nodes, np.maximum(50, np.rint(heights * 100)), weights))[valid]
        .astype(int)
        .tolist()
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("geotiff", type=Path)
    args = cli.parse_args()
    OUTPUT.write_text(json.dumps(bake_survey(args.geotiff), separators=(",", ":")) + "\n")
