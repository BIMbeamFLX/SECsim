"""Checks of the baked collage in apps/web/public/world-collage (skipped when not baked)."""

import json
import os
from pathlib import Path

import numpy as np
import pytest

from tools.bake.collage import bake, layout, maps
from tools.bake.terrain import sample_bilinear

OUT = Path(
    os.environ.get(
        "SECSIM_COLLAGE_DIR",
        Path(__file__).resolve().parents[1] / "apps" / "web" / "public" / "world-collage",
    )
)
pytestmark = pytest.mark.skipif(not (OUT / "meta.json").exists(), reason="collage not baked")
SIZE_LIMIT_B = 6_000_000


def meta() -> dict:
    return json.loads((OUT / "meta.json").read_text(encoding="utf-8"))


def heights(m: dict) -> np.ndarray:
    g, ht = m["grid"], m["height"]
    raw = np.fromfile(OUT / ht["file"], dtype="<u2").reshape(g["rows"], g["cols"])
    return raw.astype(np.float32) * ht["scale_m"] + ht["offset_m"]


def test_files_stay_under_six_mb_and_maps_match_the_grid():
    m = meta()
    total = sum(p.stat().st_size for p in OUT.iterdir() if p.is_file())
    assert total < SIZE_LIMIT_B
    n = m["grid"]["cols"] * m["grid"]["rows"]
    for key in maps.MAP_KEYS:
        assert (OUT / m["maps"][key]["file"]).stat().st_size == n
    assert set(bake.FILES.values()) <= {p.name for p in OUT.iterdir()}


def test_acceptance_figures_hold():
    s = meta()["stats"]
    assert abs(s["shape"]["land_km2"] - 174.0) <= 3.0 and s["shape"]["axis_ratio"] >= 2.1
    assert s["cores"]["max_abs_dev_m"] == 0.0 and s["cores"]["u16_code_mismatches"] == 0
    assert s["funchal_gap"]["max_window_deg"] <= 42.0
    assert s["roads"]["longest_tunnel_m"] <= 3000 and s["roads"]["longest_enclosed_m"] <= 3000


def test_real_links_are_driveable_and_bores_lie_under_the_terrain():
    m = meta()
    g = m["grid"]
    h = heights(m)
    roads = json.loads((OUT / "roads.json").read_text(encoding="utf-8"))
    tunnel = next(int(k) for k, v in roads["section_types"].items() if v == "tunnel")
    for lk in roads["links"]:
        p = np.array(lk["points"], float)
        sec = np.array(lk["section"])
        seg = np.hypot(*np.diff(p[:, :2], axis=0).T)
        grade = np.abs(np.diff(p[:, 2])) / np.maximum(seg, 1e-9)
        if lk["kind"] == "real":
            assert grade.max() <= 0.25 or lk["hairpins"], lk["label"]
        if lk["kind"] == "mountain" and grade.max() > layout.MOUNTAIN_GRADE * 1.5:
            assert lk["hairpins"], lk["label"]
        ground = sample_bilinear(h, (p[:, 1] - g["z0_m"]) / 25.0, (p[:, 0] - g["x0_m"]) / 25.0)
        bore = sec == tunnel
        # 0.1 m rounding of the road heights in the file, 0.1 m for the u16 heights
        assert (ground[bore] - p[bore, 2] >= layout.MIN_TUNNEL_COVER_M - 0.25).all(), lk["label"]


def test_upper_gap_carries_real_cross_relief():
    m = meta()
    g = m["grid"]
    h = heights(m).astype(np.float64)
    xs = g["x0_m"] + np.arange(g["cols"]) * 25.0
    zs = g["z0_m"] + np.arange(g["rows"]) * 25.0
    cols = (xs >= -2300) & (xs <= -1000)
    k = np.ones(25) / 25
    for z in (-4200.0, -4300.0, -4400.0, -4500.0):  # about 1350 to 1560 m
        r = int(round((z - zs[0]) / 25.0))
        row = h[r]
        trend = np.convolve(np.pad(row, 12, mode="edge"), k, "valid")
        assert 17.0 <= float((row - trend)[cols].std()) <= 40.0


def test_designed_and_mountain_roads_sit_on_their_earthworks():
    m = meta()
    g = m["grid"]
    h = heights(m)
    roads = json.loads((OUT / "roads.json").read_text(encoding="utf-8"))
    patches = json.loads((OUT / "patches.json").read_text(encoding="utf-8"))["patches"]
    xs = g["x0_m"] + np.arange(g["cols"]) * 25.0
    zs = g["z0_m"] + np.arange(g["rows"]) * 25.0
    xx, zz = np.meshgrid(xs, zs)
    core = np.zeros(h.shape, bool)
    for p in patches:
        q = p["core_rect_m"]
        core |= (xx >= q[0]) & (xx <= q[2]) & (zz >= q[1]) & (zz <= q[3])
    for lk in roads["links"]:
        if lk["kind"] == "real":
            continue
        p = np.array(lk["points"], float)
        sec = np.array(lk["section"])
        fc, fr = (p[:, 0] - xs[0]) / 25.0, (p[:, 1] - zs[0]) / 25.0
        touch = np.zeros(len(p), bool)  # a grid node around the vertex lies in a core
        for c in (np.floor(fc), np.ceil(fc)):
            for r in (np.floor(fr), np.ceil(fr)):
                touch |= core[r.astype(int), c.astype(int)]
        ground = sample_bilinear(h, fr, fc)
        open_ = sec == 0
        deck = np.where(open_, np.maximum(p[:, 2], ground), p[:, 2])
        assert not (open_ & ~touch & (p[:, 2] - ground > 6.0)).any(), lk["label"]
        if lk["kind"] in ("ring", "spur"):
            buried = (open_ | (sec == 2)) & ~touch & (ground - p[:, 2] > 2.0)
            assert not buried.any(), lk["label"]
        if lk["label"].startswith("ER103/ER202"):
            seg = np.hypot(*np.diff(p[:, :2], axis=0).T)
            free = ~(touch[1:] | touch[:-1])
            assert (np.abs(np.diff(deck)) / seg)[free].max() <= 0.15
            assert len(lk["turns"]) >= 2
