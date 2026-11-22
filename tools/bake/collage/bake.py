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
from ..terrain import sample_bilinear
from . import cover, layout, maps, places, roads, sources, stats
from .compose import Composition, compose, seabed
from .fields import chamfer, shape_stats, shift_max, smoothstep
from .real import Patch, RealRaster, fix_summits, load_real, place_donors, place_patches

log = logging.getLogger(__name__)
FORMAT_VERSION = 1
LAND_MIN_M = 0.1
"""Lowest land height on the output grid: one u16 step above 0, so 'land is above 0' holds."""
FILES = {
    "height": "height.u16",
    "landcover": "landcover.u8",
    "town": "town.u8",
    "ao": "ao.u8",
    "curvature": "curvature.u8",
    "rock": "rock.u8",
    "patches": "patches.json",
    "roads": "roads.json",
    "locations": "locations.json",
}
ASSUMPTIONS = [
    "Layout v5 accepted by Felix on 2026-11-21; patches move by pure translation, no scale.",
    "Heights: Terrarium z13 resampled to 25 m. Core land equals that raster 1:1; the summit "
    "core carries the summit fix (Gaussian bump to OSM ele 1862 / 1818 m).",
    "Filler land between the cores is designed (guided Poisson), not real terrain; real relief "
    "from donor slopes is added where the filler is smoother than the real island at that height.",
    "Seabed is invented: depth = 0.5 m + 0.10 x distance to land, at most 60 m.",
    "Landcover: OSM landuse/natural inside the cores, rules elsewhere; laurel forest between "
    "about 600 and 1400 m, down to about 400 m on north-facing slopes.",
    "Settlement: OSM building centroids inside the cores and up to 300 m outside (ragged fade); "
    "villages in the filler are designed (noise clusters near roads below about 700 m).",
    "Roads: designed expressway and mountain roads; tunnel / viaduct / gallery by the design "
    "rules, not surveyed; real roads inside cores follow OSM, their profile is graded (10 %).",
    "Front ridge: a designed Poiso-like ridge between Funchal and the summit core, shaped for "
    "the view from the bay (crest at a set angle above the bay horizon, ground behind it held "
    "below that sightline, cut faces at most 40 deg); the mountain road crosses it at a pass.",
    "Open road sections get earthworks outside cores: a cut where the graded road lies under the "
    "ground (to 0.3 m under the deck, faces 1:1), an embankment over a dip (0.5 m, 1:1.5).",
    "Shading maps (ao, curvature, rock) are derived from the baked heights and landcover.",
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
    """Land extent plus SEA_RING_M of sea on every side, snapped to 400 m (crops the solve grid)."""
    st = shape_stats(comp.land, comp.xs, comp.zs)
    r = layout.SEA_RING_M
    x0 = math.floor((st["x_m"][0] - r) / 400.0) * 400.0
    z0 = math.floor((st["z_m"][0] - r) / 400.0) * 400.0
    x1 = math.ceil((st["x_m"][1] + r) / 400.0) * 400.0
    z1 = math.ceil((st["z_m"][1] + r) / 400.0) * 400.0
    cell = layout.CELL_M
    return OutputGrid(x0, z0, round((x1 - x0) / cell) + 1, round((z1 - z0) / cell) + 1)


def widen(comp: Composition, grid: OutputGrid) -> tuple[np.ndarray, np.ndarray]:
    """Height and land on the output grid (crop or pad); new sea follows the seabed rule.

    Land keeps at least LAND_MIN_M: coast nodes just above 0 would otherwise round to 0 m.
    """
    c0 = round((comp.xs[0] - grid.x0) / grid.cell)
    r0 = round((comp.zs[0] - grid.z0) / grid.cell)
    rows, cols = comp.h.shape
    dst_r = slice(max(r0, 0), min(r0 + rows, grid.rows))
    dst_c = slice(max(c0, 0), min(c0 + cols, grid.cols))
    src_r = slice(dst_r.start - r0, dst_r.stop - r0)
    src_c = slice(dst_c.start - c0, dst_c.stop - c0)
    if int(comp.land.sum()) != int(comp.land[src_r, src_c].sum()):
        raise ValueError("output grid cuts off land")
    land = np.zeros((grid.rows, grid.cols), bool)
    land[dst_r, dst_c] = comp.land[src_r, src_c]
    h = np.full((grid.rows, grid.cols), -layout.SEABED_MAX, np.float32)
    h[dst_r, dst_c] = comp.h[src_r, src_c]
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


def simplify(pts: np.ndarray, tol: float) -> np.ndarray:
    """Douglas-Peucker: drop vertices closer than tol to the simplified line (ends kept)."""
    if len(pts) < 3:
        return pts
    keep = np.zeros(len(pts), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        a, b = pts[i], pts[j]
        ab = b - a
        n = float(np.hypot(*ab))
        q = pts[i + 1 : j] - a
        d = np.abs(ab[0] * q[:, 1] - ab[1] * q[:, 0]) / n if n > 0 else np.hypot(q[:, 0], q[:, 1])
        k = int(np.argmax(d))
        if d[k] > tol:
            keep[i + 1 + k] = True
            stack += [(i, i + 1 + k), (i + 1 + k, j)]
    return pts[keep]


def r0(v: np.ndarray) -> list[Any]:
    """Round an array to whole metres and return plain lists of ints."""
    return np.round(np.asarray(v, dtype=np.float64)).astype(np.int64).tolist()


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
            "hairpins": lk.get("hairpins", []),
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
                "points": r0(simplify(pc.pts, layout.LOCAL_ROAD_TOLERANCE_M)),
            }
            for pc in net.pieces
        ],
        "trails": [{"name": "PR1", "tunnel": t["tunnel"], "points": r1(t["pts"])} for t in net.pr1],
        "cable_car": r1(net.cable_line) if net.cable_line is not None else [],
    }


def settle_notches(
    comp: Composition,
    net: roads.Network,
    patches: list[Patch],
    inputs: sources.OsmInputs,
    proj: Projection,
) -> tuple[roads.Network, list[dict[str, Any]]]:
    """Take the relief back along links whose daylight notch is deeper than NOTCH_MAX_M.

    The relief transfer can close the low side of a slope where an enclosed run needs its
    daylight gallery, and it can move the alignment. Such a link is aligned once more on the
    field without relief; along that line (corridor NOTCH_RELIEF_M) the relief yields and the
    roads are rebuilt, at most twice.
    """
    done: list[dict[str, Any]] = []
    if comp.relief is None:
        return net, done
    cell = float(comp.xs[1] - comp.xs[0])
    plain: roads.Network | None = None
    for _ in range(2):
        deep = [
            (i, g) for i, lk in enumerate(net.links) for g in lk["galleries"]
            if g.get("notch_cut_m", 0.0) > layout.NOTCH_MAX_M
        ]  # fmt: skip
        if not deep:
            break
        if plain is None:
            base = (comp.h - comp.relief).astype(np.float32)
            plain = roads.build_network(base, comp.xs, comp.zs, patches, inputs, proj)
        line = np.zeros(comp.h.shape, bool)
        for i, g in deep:
            for pts in (net.links[i]["pts"], plain.links[i]["pts"]):
                c = np.round((pts[:, 0] - comp.xs[0]) / cell).astype(int)
                r = np.round((pts[:, 1] - comp.zs[0]) / cell).astype(int)
                ok = (c >= 0) & (c < line.shape[1]) & (r >= 0) & (r < line.shape[0])
                line[r[ok], c[ok]] = True
            done.append({"link": net.links[i]["label"], "at": g["at"], "cut_m": g["notch_cut_m"]})
        d = chamfer(line, int(layout.NOTCH_RELIEF_M / cell) + 2, cell)
        w = smoothstep(1.0 - d / layout.NOTCH_RELIEF_M).astype(np.float32)
        comp.h = (comp.h - w * comp.relief).astype(np.float32)
        comp.relief = (comp.relief * (1.0 - w)).astype(np.float32)
        net = roads.build_network(comp.h, comp.xs, comp.zs, patches, inputs, proj)
    return net, done


def road_nodes(
    comp: Composition,
    net: roads.Network,
    sign: float,
    below: float,
    limit: float,
    skip: tuple[str, ...] = (),
    gap_min: float | None = None,
    section: int = roads.ROAD,
) -> np.ndarray:
    """Deck height minus below at the four grid nodes around open road vertices off the ground.

    sign +1: vertices above the ground (gap below .. limit), max per node, rest -1e9.
    sign -1: vertices under the ground (depth below .. limit), min per node, rest +1e9.
    gap_min replaces the lower gap bound (below) of the selection; links of a kind in skip
    are left out; section picks the vertices of another section type (default open road).
    """
    cell = float(comp.xs[1] - comp.xs[0])
    e = np.full(comp.h.shape, -1e9 * sign, np.float32)
    put = np.maximum.at if sign > 0 else np.minimum.at
    for lk in net.links:
        if lk["kind"] in skip:
            continue
        ground = sample_bilinear(
            comp.h, (lk["pts"][:, 1] - comp.zs[0]) / cell, (lk["pts"][:, 0] - comp.xs[0]) / cell
        )
        gap = sign * (lk["road_h"] - ground)
        lo = below if gap_min is None else gap_min
        m = (lk["cls"] == section) & (gap > lo) & (gap <= limit)
        pts, top = lk["pts"][m], lk["road_h"][m] - below
        fc = (pts[:, 0] - comp.xs[0]) / cell
        fr = (pts[:, 1] - comp.zs[0]) / cell
        for c in (np.floor(fc).astype(int), np.ceil(fc).astype(int)):
            for r in (np.floor(fr).astype(int), np.ceil(fr).astype(int)):
                ok = (c >= 0) & (c < e.shape[1]) & (r >= 0) & (r < e.shape[0])
                put(e, (r[ok], c[ok]), top[ok].astype(np.float32))
    return e


def earthworks(comp: Composition, net: roads.Network) -> dict[str, Any]:
    """Cut and fill along open road sections, never in a core.

    The graded profile can leave an open road (no tunnel, viaduct or gallery) under the ground
    of a slope or ridge (less than TUNNEL_COVER_M, so no bore) or floating over a dip of the
    relief; the client lays the deck on max(road, ground) and builds no earthworks, so a buried
    road would follow the terrain instead of its grade. Cut: the ground is lowered to
    CUT_BELOW_M under the deck, the cut faces rise at CUT_SLOPE. Fill: up to EMBANK_BELOW_M under
    the deck, side slope EMBANK_SLOPE. Neither moves a node more than its *_MAX_M.
    """
    cell = float(comp.xs[1] - comp.xs[0])
    free = comp.land & ~comp.core
    e = road_nodes(comp, net, 1.0, layout.EMBANK_BELOW_M, layout.EMBANK_MAX_M, ("mountain",))
    e = shift_max(e, 4, layout.EMBANK_SLOPE, cell)
    fill = free & (e > comp.h) & (e - comp.h <= layout.EMBANK_MAX_M)
    lift = np.where(fill, e - comp.h, 0.0)
    comp.h = np.where(fill, e, comp.h).astype(np.float32)
    c = road_nodes(comp, net, -1.0, layout.CUT_BELOW_M, layout.CUT_MAX_M)
    c = -shift_max(-c, 4, layout.CUT_SLOPE, cell)
    # a cut never drops the ground more than CUT_HOLD_M under any other open road vertex
    # (stacked hairpin legs share grid nodes): the conflict is split, the cut stays shallower
    hold = road_nodes(comp, net, 1.0, layout.CUT_HOLD_M, 1e9, gap_min=-1e9)
    # nor does it thin the rock over a bore below MIN_TUNNEL_COVER_M (at the portals)
    bore = road_nodes(
        comp, net, 1.0, -layout.MIN_TUNNEL_COVER_M, 1e9, gap_min=-1e9, section=roads.TUNNEL
    )
    c = np.maximum(c, np.maximum(hold, bore))
    cut = free & (c < comp.h) & (comp.h - c <= layout.CUT_MAX_M)
    drop = np.where(cut, comp.h - c, 0.0)
    comp.h = np.where(cut, c, comp.h).astype(np.float32)
    return {
        "cut_nodes": int(cut.sum()),
        "cut_max_m": round(float(drop.max()), 1),
        "cut_over_2m_nodes": int((drop > 2.0).sum()),
        "filled_nodes": int(fill.sum()),
        "fill_max_m": round(float(lift.max()), 1),
        "fill_over_2m_nodes": int((lift > 2.0).sum()),
    }


def open_roads(net: roads.Network) -> list[np.ndarray]:
    """Vertices of every open road section (no tunnel, viaduct or gallery) and local road."""
    out = [lk["pts"][lk["cls"] == roads.ROAD] for lk in net.links]
    out += [pc.pts for pc in net.pieces if not (pc.tunnel or pc.bridge)]
    return out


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
    net, notch_rep = settle_notches(comp, net, patches, inputs, proj)
    earth_rep = earthworks(comp, net)
    t = lap("roads", t)
    grid = output_grid(comp)
    h, land = widen(comp, grid)
    xs, zs = grid.xs(), grid.zs()
    st = shape_stats(land, xs, zs)
    tgrid = cover.town_grid((st["x_m"][0], st["x_m"][1]), (st["z_m"][0], st["z_m"][1]))
    real_town = cover.town_counts(inputs.buildings, patches, tgrid)
    village = cover.village_counts(h, land, xs, zs, patches, open_roads(net), tgrid)
    town = np.minimum(real_town.astype(np.int32) + village, 255).astype(np.uint8)
    lc, lc_rep = cover.landcover(h, land, xs, zs, patches, inputs.cover, proj, town, tgrid)
    shading = maps.shading_maps(h, land, lc, xs, zs)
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
        "town_buildings_real_village": [
            int(real_town.sum(dtype=np.int64)),
            int(village.sum(dtype=np.int64)),
        ],
        "maps": maps.map_stats(shading, land),
        "road_checks": roads.profile_checks(net, h, xs, zs),
        "places_outside_core": [m["nr"] for m in marks if not m["inside_core"]],
        "compose": comp.report | {"relief_notches": notch_rep, "earthworks": earth_rep},
        "summit_fix": summit_fix,
    }
    t = lap("measure", t)
    out = config.out_dir
    out.mkdir(parents=True, exist_ok=True)
    (out / FILES["height"]).write_bytes(terrain.encode_height(h).tobytes())
    (out / FILES["landcover"]).write_bytes(lc.astype(np.uint8).tobytes())
    (out / FILES["town"]).write_bytes(town.tobytes())
    for key in maps.MAP_KEYS:
        (out / FILES[key]).write_bytes(shading[key].tobytes())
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
        "maps": {key: {"file": FILES[key], "meaning": maps.MEANING[key]} for key in maps.MAP_KEYS},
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
