"""Collage bake: compose the compact island v5 and write public/world-collage.

Run: uv run python -m tools.bake collage --out apps/web/public/world-collage
Inputs come from the cache (.cache/terrarium z13, .cache/overpass) or are downloaded once.
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import sys
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx
import numpy as np

from .. import terrain
from ..bake import SOURCES, USER_AGENT
from ..geo import Projection
from . import cover, layout, places, roads, sources, stats
from .compose import Composition, compose, seabed
from .fields import shape_stats
from .real import Patch, RealRaster, fix_summits, load_real, place_donors, place_patches

log = logging.getLogger(__name__)
FORMAT_VERSION = 1
LAND_MIN_M = 0.1
"""Lowest land height on the output grid: one u16 step above 0, so 'land is above 0' holds."""
FILES = {
    "height": "height.u16",
    "landcover": "landcover.u8",
    "town": "town.u8",
    "patches": "patches.json",
    "roads": "roads.json",
    "locations": "locations.json",
}
ASSUMPTIONS = [
    "Layout v5 accepted by Felix on 2026-11-21; patches move by pure translation, no scale.",
    "Heights: Terrarium z13 resampled to 25 m. Core land equals that raster 1:1; the summit "
    "core carries the summit fix (Gaussian bump to OSM ele 1862 / 1818 m).",
    "Filler land between the cores is designed (guided Poisson), not real terrain.",
    "Seabed is invented: depth = 0.5 m + 0.10 x distance to land, at most 60 m.",
    "Landcover: OSM landuse/natural inside the cores, rules elsewhere; laurel forest between "
    "about 600 and 1400 m, down to about 400 m on north-facing slopes.",
    "Settlement: OSM building centroids inside the cores only; the filler has no buildings.",
    "Roads: designed expressway and mountain roads; tunnel / viaduct / gallery by the design "
    "rules, not surveyed; real roads inside cores follow OSM.",
    "lon/lat is valid only inside a core (real = game - offset).",
]


@dataclass(frozen=True)
class CollageConfig:
    """Settings of one collage bake."""

    out_dir: Path
    cache_dir: Path
    locations_file: Path
    world_dir: Path
    preview: Path | None = None


@dataclass
class OutputGrid:
    """Node raster of the written files: node (row, col) at (x0 + col, z0 + row) x cell."""

    x0: float
    z0: float
    cols: int
    rows: int
    cell: float = layout.CELL_M

    def xs(self) -> np.ndarray:
        """Return the x coordinate of every column."""
        return self.x0 + np.arange(self.cols) * self.cell

    def zs(self) -> np.ndarray:
        """Return the z coordinate of every row."""
        return self.z0 + np.arange(self.rows) * self.cell


def output_grid(comp: Composition) -> OutputGrid:
    """Solve grid widened so the sea reaches at least SEA_RING_M beyond the land everywhere."""
    st = shape_stats(comp.land, comp.xs, comp.zs)
    r = layout.SEA_RING_M
    x0 = min(math.floor((st["x_m"][0] - r) / 400.0) * 400.0, float(comp.xs[0]))
    z0 = min(math.floor((st["z_m"][0] - r) / 400.0) * 400.0, float(comp.zs[0]))
    x1 = max(math.ceil((st["x_m"][1] + r) / 400.0) * 400.0, float(comp.xs[-1]))
    z1 = max(math.ceil((st["z_m"][1] + r) / 400.0) * 400.0, float(comp.zs[-1]))
    cell = layout.CELL_M
    return OutputGrid(x0, z0, round((x1 - x0) / cell) + 1, round((z1 - z0) / cell) + 1)


def widen(comp: Composition, grid: OutputGrid) -> tuple[np.ndarray, np.ndarray]:
    """Height and land on the output grid; the new sea follows the seabed rule.

    Land keeps at least LAND_MIN_M: coast nodes just above 0 would otherwise round to 0 m.
    """
    c0 = round((comp.xs[0] - grid.x0) / grid.cell)
    r0 = round((comp.zs[0] - grid.z0) / grid.cell)
    land = np.zeros((grid.rows, grid.cols), bool)
    land[r0 : r0 + comp.h.shape[0], c0 : c0 + comp.h.shape[1]] = comp.land
    h = np.full((grid.rows, grid.cols), -layout.SEABED_MAX, np.float32)
    h[r0 : r0 + comp.h.shape[0], c0 : c0 + comp.h.shape[1]] = comp.h
    sea = seabed(h, land)
    h = np.where(land, np.maximum(h, LAND_MIN_M), sea).astype(np.float32)
    return h, land


def patch_entry(p: Patch, nrs: dict[int, str]) -> dict[str, Any]:
    """patches.json entry of one patch."""
    return {
        "name": p.name, "kind": p.kind,
        "places": [{"nr": n, "name": nrs.get(n, "")} for n in p.places],
        "bbox": {"west": p.bbox[0], "south": p.bbox[1], "east": p.bbox[2], "north": p.bbox[3]},
        "real_rect_m": list(p.real), "offset_m": {"dx": p.dx, "dz": p.dz},
        "core_rect_m": list(p.game), "rim_rect_m": list(p.rim),
    }  # fmt: skip


def r1(v: np.ndarray) -> list[Any]:
    """Round an array to 0.1 and return plain lists."""
    return np.round(np.asarray(v, dtype=np.float64), 1).tolist()


def roads_json(net: roads.Network) -> dict[str, Any]:
    """Content of roads.json."""
    links = []
    for i, lk in enumerate(net.links):
        pts = np.column_stack([lk["pts"], lk["road_h"]])
        gal = [
            {k: v for k, v in g.items() if k not in ("i0", "i1")} | {"from": g["i0"], "to": g["i1"]}
            for g in lk["galleries"]
        ]
        links.append({
            "id": i, "label": lk["label"], "kind": lk["kind"], "a": lk["a"], "b": lk["b"],
            "station": lk["station"], "length_m": lk["length_m"], "drive_m": lk["drive_m"],
            "tunnel_m": lk["tunnel_m"], "viaduct_m": lk["viaduct_m"], "gallery_m": lk["gallery_m"],
            "max_grade": lk["max_grade"], "longest_enclosed_m": lk["longest_enclosed_m"],
            "seams": lk["seams"], "points": r1(pts), "section": [int(c) for c in lk["cls"]],
            "sections": roads.link_sections(lk), "galleries": gal,
        })  # fmt: skip
    return {
        "version": FORMAT_VERSION,
        "frame": "bay",
        "section_types": {str(k): v for k, v in roads.SECTION_NAMES.items()},
        "links": links,
        "tunnels": net.tunnels,
        "stations": net.stations,
        "junctions": {
            k: [round(v[0], 1), round(v[1], 1), round(net.junction_heights[k], 1)]
            for k, v in net.junctions.items()
        },
        "local_roads": [
            {
                "patch": pc.patch,
                "rank": pc.rank,
                "ref": pc.ref,
                "tunnel": pc.tunnel,
                "bridge": pc.bridge,
                "points": r1(pc.pts),
            }
            for pc in net.pieces
        ],
        "trails": [{"name": "PR1", "tunnel": t["tunnel"], "points": r1(t["pts"])} for t in net.pr1],
        "cable_car": r1(net.cable_line) if net.cable_line is not None else [],
    }


def write_json(path: Path, data: Any) -> None:
    """Write compact UTF-8 JSON."""
    path.write_text(
        json.dumps(data, separators=(",", ":"), ensure_ascii=False, default=float), encoding="utf-8"
    )


def run(config: CollageConfig, client: httpx.Client | None = None) -> dict[str, Any]:
    """Bake the collage and write every file. Returns the content of meta.json."""
    t0 = time.perf_counter()
    timings: dict[str, float] = {}

    def lap(name: str, since: float) -> float:
        now = time.perf_counter()
        timings[name] = round(now - since, 1)
        log.info("%s: %.1f s", name, now - since)
        return now

    proj = Projection(*layout.ORIGIN)
    own = client is None
    http = client or httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=60.0)
    try:
        terrarium = load_real(http, config.cache_dir, proj)
        patches = place_patches(layout.PATCHES, proj)
        inputs = sources.fetch_inputs(http, config.cache_dir, proj, patches)
    finally:
        if own:
            http.close()
    real = RealRaster(terrarium.h.copy(), terrarium.x0, terrarium.z0, terrarium.cell)
    summit_fix = fix_summits(real, proj)
    fills = place_donors(layout.FILL_DONORS, proj)
    t = lap("inputs", t0)
    comp = compose(patches, fills, real)
    t = lap("compose", t)
    net = roads.build_network(comp.h, comp.xs, comp.zs, patches, inputs, proj)
    t = lap("roads", t)
    grid = output_grid(comp)
    h, land = widen(comp, grid)
    xs, zs = grid.xs(), grid.zs()
    st = shape_stats(land, xs, zs)
    tgrid = cover.town_grid((st["x_m"][0], st["x_m"][1]), (st["z_m"][0], st["z_m"][1]))
    town = cover.town_counts(inputs.buildings, patches, tgrid)
    lc, lc_rep = cover.landcover(h, land, xs, zs, patches, inputs.cover, proj, town, tgrid)
    t = lap("cover", t)
    nrs = places.read_places(config.locations_file)
    marks = places.place_points(nrs, patches, proj, h, xs, zs)
    funchal = next(p for p in patches if p.name == "funchal_bay")
    measured = {
        "shape": stats.shape(land, xs, zs, terrarium) | {"max_height_m": round(float(h.max()), 1)},
        "cores": stats.core_fidelity(h, xs, zs, land, patches, real, terrarium, LAND_MIN_M),
        "funchal_gap": stats.gap_report(h, xs, zs, patches),
        "detail_world": stats.detail_world_match(h, xs, zs, funchal, config.world_dir),
        "roads": net.stats,
        "landcover": lc_rep,
        "town_buildings": int(town.sum(dtype=np.int64)),
        "places_outside_core": [m["nr"] for m in marks if not m["inside_core"]],
        "compose": comp.report,
        "summit_fix": summit_fix,
    }
    t = lap("measure", t)
    out = config.out_dir
    out.mkdir(parents=True, exist_ok=True)
    (out / FILES["height"]).write_bytes(terrain.encode_height(h).tobytes())
    (out / FILES["landcover"]).write_bytes(lc.astype(np.uint8).tobytes())
    (out / FILES["town"]).write_bytes(town.tobytes())
    names = {m["nr"]: m["name"] for m in marks}
    write_json(out / FILES["patches"], {
        "version": FORMAT_VERSION, "frame": "bay", "layout": "v5",
        "patches": [patch_entry(p, names) for p in patches],
        "fill_donors": [patch_entry(p, names) for p in fills],
    })  # fmt: skip
    write_json(out / FILES["roads"], roads_json(net))
    write_json(out / FILES["locations"], {"version": FORMAT_VERSION, "places": marks})
    meta: dict[str, Any] = {
        "version": FORMAT_VERSION,
        "kind": "collage",
        "layout": "v5",
        "origin": {"lon": proj.lon0, "lat": proj.lat0},
        "grid": {"cols": grid.cols, "rows": grid.rows, "cell_m": grid.cell, "x0_m": grid.x0,
                 "z0_m": grid.z0},
        "height": {"file": FILES["height"], "scale_m": terrain.HEIGHT_SCALE_M,
                   "offset_m": terrain.HEIGHT_OFFSET_M},
        "landcover": {"file": FILES["landcover"], "classes": cover.CLASSES},
        "town": {"file": FILES["town"], **tgrid.as_dict()},
        "files": {k: FILES[k] for k in ("patches", "roads", "locations")},
        "sea_level_m": 0,
        "generated_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "sources": SOURCES,
        "assumptions": ASSUMPTIONS,
        "stats": measured,
        "timings_s": timings,
    }  # fmt: skip
    if config.preview is not None:
        from .preview import render

        render(config.preview, h, xs, zs, terrarium, patches, net, marks, measured)
        t = lap("preview", t)
    timings["total"] = round(time.perf_counter() - t0, 1)
    write_json(out / "meta.json", meta)
    sizes = {p.name: p.stat().st_size for p in sorted(out.iterdir()) if p.is_file()}
    log.info("wrote %s: %d files, %.2f MB", out, len(sizes), sum(sizes.values()) / 1e6)
    return meta


def summary(meta: dict[str, Any]) -> dict[str, Any]:
    """The figures the acceptance criteria name."""
    s = meta["stats"]
    return {
        "land_km2": s["shape"]["land_km2"],
        "axis_ratio": s["shape"]["axis_ratio"],
        "core_max_abs_dev_m": s["cores"]["max_abs_dev_m"],
        "core_u16_code_mismatches": s["cores"]["u16_code_mismatches"],
        "funchal_gap_max_window_deg": s["funchal_gap"]["max_window_deg"],
        "longest_tunnel_m": s["roads"]["longest_tunnel_m"],
        "longest_enclosed_m": s["roads"]["longest_enclosed_m"],
        "ring": s["roads"]["ring"],
        "stations": s["roads"]["stations"],
        "detail_world": s["detail_world"],
        "timings_s": meta["timings_s"],
    }


def parse_args(argv: list[str] | None = None) -> CollageConfig:
    """Parse the command line of the collage bake."""
    parser = argparse.ArgumentParser(prog="tools.bake collage", description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("apps/web/public/world-collage"))
    parser.add_argument("--cache", type=Path, default=Path(".cache"))
    parser.add_argument("--locations", type=Path, default=Path("data/locations.json"))
    parser.add_argument(
        "--world",
        type=Path,
        default=Path("apps/web/public/world"),
        help="baked detail world to compare the Funchal core with",
    )
    parser.add_argument("--preview", type=Path, default=None, help="write a preview PNG here")
    a = parser.parse_args(argv)
    return CollageConfig(a.out, a.cache, a.locations, a.world, a.preview)


def main(argv: list[str] | None = None) -> int:
    """Run the collage bake and print the key figures. Returns the process exit code."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    config = parse_args(argv)
    try:
        meta = run(config)
    except (httpx.HTTPError, RuntimeError, ValueError) as exc:
        log.error("collage bake failed: %s: %s", type(exc).__name__, exc)
        return 1
    sys.stdout.write(json.dumps(summary(meta), indent=2) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
