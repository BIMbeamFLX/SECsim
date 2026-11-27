"""Builder face wrap: the hood fabric continues as a face wrap; only the eyes glow through a slit.

Felix chose this face for the player figure (round 19b, CLAUDE.md "Design answers").

Run from the repository root (Blender 5.1, background, factory startup):
  blender --background --factory-startup --python tools/blender/char_builder_wrap.py --
      --src apps/web/public/assets/models/roster/builder.glb --out <dir>/builder-wrap-raw.glb
      [--report r.json]
  node tools/blender/asset_meshopt.mjs --file <dir>/builder-wrap-raw.glb
      <stage>/models/roster/builder-wrap.glb
  uv run python -m tools.assets.own --from <stage>

Input is the installed builder.glb (sha256 d5936070..., output of char_fix_builder.py); it is
only read and stays installed, so the old void face remains reproducible. Blender frame: z up,
the figure looks towards -y, metres.

- Builder_Wrap: a scarf pulled up over nose, mouth and cheeks to just under the eyes and loose
  around the throat (a cowl that drops into the jacket collar), plus a band over the brow. One
  narrow slit between them; it closes towards the temples. The shape is the old void ellipsoid
  inflated, with a nose tent, chin, cheekbones, diagonal pull folds towards the ears, a steep
  diagonal layer edge (the outer turn), slack U folds under the chin and loose turns at the sides
  of the cowl (v7: fewer, softer turns so it never reads as bandage). The brow band is tilted
  and stands proud of the cap above it with a rolled, lit top edge and a shadow line (v8: the
  edge was smoothed away before). Rolled hems at the slit. Sides and crown are tucked inside
  the hood.
- Material: a copy of the hood material (metallic, rough, self-lit by its texture) on a texture
  of its own: the mean hood colour with a little cloth noise and baked occlusion. The game's body
  tint multiplies it like the hood, so a grey or brown builder gets a grey or brown wrap.
- Builder_HoodVoid stays as the darkness behind the slit; faces hidden by the wrap are removed.
- Eyes (Builder_Glow_L/R) are unchanged, so their glow and the tint's glow colour stay.
- char1: the old fabric neck tube goes, the collar flaps are pulled back onto the cowl, the
  hood rim is de-spiked and smoothed (border as a curve, then the band beside it).
- Armature, clips and every other weight and UV are exported unchanged.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

Arr = np.ndarray | float  # relief functions run on scalars and on texel arrays
LOG = logging.getLogger("char_builder_wrap")
SOURCE_SHA256 = "d5936070efc7f51fe6c64219e0ae2be6ba4007ddcb703157b1de221253074da4"

# The old void, an ellipsoid: centre and semi axes (half width, front, back, half height).
C = Vector((0.0, 0.0287, 1.626))
SEMI_W, SEMI_F, SEMI_B, SEMI_H = 0.078, 0.065, 0.0643, 0.142
# Cowl below the chin: (z, half width, front, back) rows, interpolated.
COWL = (
    (1.425, 0.086, 0.088, 0.070),
    (1.46, 0.086, 0.090, 0.069),
    (1.495, 0.080, 0.083, 0.066),
    (1.525, 0.071, 0.069, 0.061),
    (1.548, 0.064, 0.060, 0.058),
)
COWL_BLEND = (1.545, 1.588)  # neck roll below, inflated void above
OFFSET_M = 0.0065  # wrap over the void
BAND_OFFSET_M = 0.0095  # brow band over the void, proud of the lower wrap where they overlap
ANGLE_MAX = 2.05  # radians either side of straight ahead
COLUMNS = 34
COLUMN_FOCUS = 1.45
Z_LOW = 1.425
# Diagonal layer edge across the lower face: the outer turn of the wrap lies below the line
# z = LAYER_Z0 + LAYER_SLOPE * x, LAYER_STEP_M proud, with a rolled lip at its edge.
LAYER_Z0, LAYER_SLOPE, LAYER_STEP_M = 1.603, 0.85, 0.0050
# Brow band: below BAND_TOP_Z it is proud of the cap above by BAND_STEP_M.
BAND_TOP_Z, BAND_STEP_M = 1.725, 0.0075
HOOD_DEEPEN_M = 0.024
HOOD_FADE_Y = (0.11, 0.0)
HOOD_FADE_Z = (1.52, 1.62)
WRAP_ALBEDO_GAIN = 1.0  # wrap texture brightness over the hood median (sRGB)
WRAP_EMISSION = 0.25  # the game caps textured self-light at this (MATERIAL_LIMITS)
FOLD_M = 0.0048  # tension folds from the nose
ROLL_PITCH, ROLL_CLIMB, ROLL_STEP_M = 0.048, 0.016, 0.0045  # loose neck turns (sides, back)
DRAPE_M, DRAPE_PITCH, DRAPE_CURVE = 0.0042, 0.021, 7.0  # sagging U folds under the chin
CAVITY_GAIN = 0.0011  # texture darkening per unit of relief curvature (1/m)
BORDER_DARK = 0.32  # woven border stripes along the slit
CROWN_Z = 1.762
SMOOTH_ABOVE_Z = 1.745  # the cap above the brow band edge is smoothed into the hood (v7: 1.73)
# Slit: lower wrap top edge and brow band lower edge (z at the front), and how they close.
SLIT_LOW_Z = 1.6635
SLIT_HIGH_Z = 1.6935
CLOSE_A = (0.98, 1.32)
# Hems: rolled edge at the slit (up, back) in metres.
HEM = ((0.0022, 0.0030), (0.0018, 0.0075))
TUCK_M = 0.0045  # wrap kept this far inside the hood fabric
TEX = 512
AO_RAYS = 48
AO_REACH_M = 0.12
AO_STRENGTH = 0.62
CLOTH_NOISE = 0.07
# char1 repairs
NECK_TUBE_Z = (1.37, 1.54)
RIM_BOX = (Vector((-0.17, -0.15, 1.37)), Vector((0.17, 0.10, 1.82)))
RIM_STEPS = 30
SPIKE_RATIO = 0.55
FLAP_Z = (1.40, 1.48)
FLAP_X = 0.15
FLAP_GAP_M = 0.010


def parse_args() -> argparse.Namespace:
    """Parse arguments after the Blender '--' separator."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--src", required=True, type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--report", type=Path)
    return p.parse_args(argv)


def smoothstep(a: float, b: float, x: float) -> float:
    """Hermite step from a to b (b < a gives a falling step)."""
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def tris(obj: bpy.types.Object) -> int:
    """Triangles of a mesh object."""
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


# --- base shape -------------------------------------------------------------------------------


def ellipse_point(a: float, w: float, f: float, b: float) -> tuple[float, float]:
    """Point at angle a (0 = ahead, -y) on a horizontal ellipse with front f and back b."""
    s, c = math.sin(a), math.cos(a)
    d = f if c >= 0 else b
    r = 1.0 / math.sqrt((s / w) ** 2 + (c / d) ** 2)
    return r * s, -r * c


def void_frame(a: float, z: float) -> tuple[Vector, Vector]:
    """Point and outward normal on the void ellipsoid at angle a, height z."""
    q = max(min((z - C.z) / SEMI_H, 0.999), -0.999)
    k = math.sqrt(1 - q * q)
    w, f, b = SEMI_W * k, SEMI_F * k, SEMI_B * k
    x, y = ellipse_point(a, w, f, b)
    d = SEMI_F if y <= 0 else SEMI_B
    n = Vector((x / SEMI_W**2, y / d**2, (z - C.z) / SEMI_H**2)).normalized()
    return Vector((x, C.y + y, z)), n


def cowl_frame(a: float, z: float) -> tuple[Vector, Vector]:
    """Point and outward normal on the cowl at angle a, height z."""
    rows = COWL
    if z <= rows[0][0]:
        w, f, b = rows[0][1:]
    elif z >= rows[-1][0]:
        w, f, b = rows[-1][1:]
    else:
        i = next(i for i in range(len(rows) - 1) if rows[i][0] <= z <= rows[i + 1][0])
        t = (z - rows[i][0]) / (rows[i + 1][0] - rows[i][0])
        w, f, b = (rows[i][k] + (rows[i + 1][k] - rows[i][k]) * t for k in (1, 2, 3))
    x, y = ellipse_point(a, w, f, b)
    d = f if y <= 0 else b
    n = Vector((x / w**2, y / d**2, 0.0)).normalized()
    return Vector((x, C.y + y, z)), n


def base_frame(a: float, z: float, offset: float) -> tuple[Vector, Vector]:
    """Wrap surface before relief: cowl below, inflated void above, blended between."""
    t = smoothstep(*COWL_BLEND, z)
    if t >= 1:
        p, n = void_frame(a, z)
        return p + n * offset, n
    pc, nc = cowl_frame(a, z)
    if t <= 0:
        return pc + nc * offset, nc
    pv, nv = void_frame(a, z)
    pv += nv * offset
    pc += nc * offset
    n = (nc * (1 - t) + nv * t).normalized()
    return pc * (1 - t) + pv * t, n


# --- relief (numpy, so the texture can evaluate it per texel) -------------------------------


def sstep(a: float, b: float, x: Arr) -> Arr:
    """Vectorised smoothstep from a to b."""
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def gauss(x: Arr, z: Arr, cx: float, cz: float, sx: float, sz: float) -> Arr:
    """2D gaussian bump of height 1."""
    return np.exp(-(((x - cx) / sx) ** 2) - ((z - cz) / sz) ** 2)


def nose_tent(x: Arr, z: Arr) -> Arr:
    """Fabric stretched over the nose: a rounded ridge up to the tip, then a drape to the chin.

    v8: a round (gaussian) cross-section and a lower, wider tip, so the front view reads as a
    nose under cloth, not as a beak.
    """
    t = sstep(1.672, 1.636, z)
    upper = (0.004 + 0.0110 * t**1.3) * np.exp(-((x / (0.014 + 0.010 * t)) ** 2))
    s = sstep(1.636, 1.57, z)
    h = 0.0150 * (1 - s) + 0.0055 * s - 0.0040 * np.sin(np.pi * s)
    lower = h * np.exp(-((x / (0.024 + 0.040 * s**0.7)) ** 2))
    return np.where(z >= 1.636, upper, lower)


def pull_folds(x: Arr, z: Arr, a: Arr) -> Arr:
    """Tension folds fanning from the nose tip back towards the ears, where the wrap is tied."""
    ax = np.abs(x)
    dz = z - 1.634
    r = np.hypot(ax, dz)
    ang = np.arctan2(dz, np.maximum(ax, 1e-6))  # 0 = straight sideways, negative = down
    ridge = (0.5 + 0.5 * np.cos((ang + 0.12) * 7.5)) ** 4
    fade = sstep(0.014, 0.034, r) * sstep(0.11, 0.07, r)
    fade = fade * sstep(1.668, 1.652, z) * sstep(1.535, 1.56, z) * sstep(1.9, 1.35, np.abs(a))
    fade = fade * sstep(0.75, 0.25, ang) * sstep(-1.45, -1.0, ang)
    return FOLD_M * ridge * fade


def roll_turns(z: Arr, a: Arr) -> Arr:
    """Loose turns of the scarf around the neck, strongest at the sides and back."""
    s = (z + ROLL_CLIMB * a - 1.43) / ROLL_PITCH
    f = s - np.floor(s)  # 0 at a turn's lower edge, 1 at its top
    lap = ROLL_STEP_M * (1 - f) ** 2.2 + 0.0012 * np.exp(-((f / 0.15) ** 2))
    side = 0.25 + 0.75 * sstep(0.5, 1.3, np.abs(a))
    return lap * side * sstep(1.43, 1.45, z) * sstep(1.56, 1.53, z)


def drape(x: Arr, z: Arr, a: Arr) -> Arr:
    """Slack cloth sagging under the chin: soft U folds that rise towards the ears."""
    ph = (z - 1.432 - DRAPE_CURVE * x * x) / DRAPE_PITCH
    fold = (0.5 + 0.5 * np.cos(2 * np.pi * ph)) ** 2.5
    front = sstep(1.3, 0.55, np.abs(a))
    return DRAPE_M * fold * front * sstep(1.43, 1.455, z) * sstep(1.555, 1.525, z)


def layer_dist(x: Arr, z: Arr) -> Arr:
    """Signed distance (z) below the diagonal layer edge."""
    return (LAYER_Z0 + LAYER_SLOPE * x) - z


def layer_edge(x: Arr, z: Arr, a: Arr) -> Arr:
    """Outer turn of the wrap below a diagonal line, with a rolled lip at its edge."""
    d = layer_dist(x, z)
    step = LAYER_STEP_M * sstep(-0.0015, 0.0035, d)
    lip = 0.0024 * np.exp(-(((d - 0.003) / 0.0028) ** 2))
    return (step + lip) * sstep(1.75, 1.2, np.abs(a)) * sstep(1.535, 1.565, z)


def relief_lower(x: Arr, z: Arr, a: Arr) -> Arr:
    """Forward relief of the lower wrap, metres."""
    front = sstep(1.4, 0.5, np.abs(a))
    r = nose_tent(x, z) * front
    r = r + 0.0055 * gauss(x, z, 0.0, 1.566, 0.030, 0.016) * front  # chin
    r = r + 0.0030 * gauss(np.abs(x), z, 0.046, 1.651, 0.016, 0.012)  # cheekbones
    return r + pull_folds(x, z, a) + layer_edge(x, z, a) + roll_turns(z, a) + drape(x, z, a)


def band_dist(z: Arr, a: Arr) -> Arr:
    """Signed distance (z) below the top edge of the brow band."""
    return BAND_TOP_Z + 0.004 * a**2 - 0.0065 * a - z  # tilted: wound, not a headband


def relief_band(x: Arr, z: Arr, a: Arr) -> Arr:
    """Forward relief of the brow band: proud of the cap above, a rolled top edge, a wrinkle."""
    d = band_dist(z, a)
    r = BAND_STEP_M * sstep(-0.001, 0.003, d) + 0.0026 * np.exp(-(((d - 0.0028) / 0.0025) ** 2))
    r = r + 0.0022 * gauss(np.abs(x), z, 0.032, 1.703, 0.03, 0.007)
    r = r + 0.0014 * np.exp(-(((z - 0.2 * np.abs(x) - 1.716) / 0.0035) ** 2)) * sstep(
        1.4, 0.8, np.abs(a)
    )
    return r - BAND_STEP_M


def painted_shade(x: Arr, z: Arr, a: Arr, lower: bool) -> Arr:
    """Texture shading that geometry alone is too coarse for: fold cavities, lap shadows, hems."""
    rel = relief_lower if lower else relief_band
    h = 0.0015
    lap = (
        rel(x + h, z, a) + rel(x - h, z, a) + rel(x, z + h, a) + rel(x, z - h, a) - 4 * rel(x, z, a)
    ) / (h * h)
    shade = 1.0 - CAVITY_GAIN * np.clip(lap, 0, None) + 0.5 * CAVITY_GAIN * np.clip(-lap, 0, None)
    if lower:
        d = layer_dist(x, z)  # the outer turn throws a shadow line onto the turn above it
        shade = shade * (
            1 - 0.3 * np.exp(-(((d + 0.0012) / 0.0022) ** 2)) * sstep(1.75, 1.2, np.abs(a))
        )
        s = (z + ROLL_CLIMB * a - 1.43) / ROLL_PITCH
        f = s - np.floor(s)
        roll = sstep(1.43, 1.45, z) * sstep(1.565, 1.535, z)
        side = 0.25 + 0.75 * sstep(0.5, 1.3, np.abs(a))
        shade = shade * (1 - 0.3 * side * roll * np.exp(-(((1 - f) / 0.1) ** 2)))
        edge = slit_low(a) - z  # woven border: two thin dark stripes under the slit hem
    else:
        edge = z - slit_high(a)
        d = band_dist(z, a)  # the band's top edge throws a shadow onto the cap; lit rolled lip
        shade = shade * (1 - 0.55 * np.exp(-(((d + 0.0012) / 0.0022) ** 2)))
        shade = shade * (1 + 0.12 * np.exp(-(((d - 0.0028) / 0.0018) ** 2)))
    stripes = np.exp(-(((edge - 0.0055) / 0.0007) ** 2)) + np.exp(
        -(((edge - 0.0085) / 0.0007) ** 2)
    )
    return np.clip(shade * (1 - BORDER_DARK * stripes), 0.25, 1.3)


# --- wrap mesh --------------------------------------------------------------------------------


def slit_low(a: float) -> float:
    """Top edge of the lower wrap (z): a little peak over the nose bridge, rising at the temples."""
    return SLIT_LOW_Z + 0.0015 * np.exp(-((a / 0.35) ** 2)) + 0.034 * sstep(*CLOSE_A, np.abs(a))


def slit_high(a: float) -> float:
    """Lower edge of the brow band (z): dropping at the temples to close the slit."""
    return (
        SLIT_HIGH_Z
        + 0.0012 * (a / 0.7) ** 2
        - 0.030 * sstep(CLOSE_A[0] + 0.03, CLOSE_A[1] + 0.08, np.abs(a))
    )


def angles() -> list[float]:
    """Column angles, packed on the face."""
    out = []
    for k in range(COLUMNS + 1):
        u = -1 + 2 * k / COLUMNS
        out.append(ANGLE_MAX * math.copysign(abs(u) ** COLUMN_FOCUS, u))
    return out


def lower_ts() -> list[float]:
    """Row parameters of the lower wrap, 0 = bottom, 1 = slit edge; finer towards the top."""
    n = 22
    return [1 - (1 - k / n) ** 1.35 for k in range(n + 1)]


def band_ts() -> list[float]:
    """Row parameters of the brow band, 0 = slit edge, 1 = crown."""
    # Dense around the top edge (t about 0.45), so the step survives as geometry.
    return [0.0, 0.07, 0.16, 0.25, 0.32, 0.37, 0.40, 0.43, 0.46, 0.49, 0.53, 0.6, 0.7, 0.85, 1.0]


def surface_point(a: float, z: float, part: str) -> Vector:
    """Wrap point at angle a and height z on the lower wrap or the brow band."""
    if part == "lower":
        p, n = base_frame(a, z, OFFSET_M)
        return p + n * float(relief_lower(p.x, z, a))
    p, n = base_frame(a, z, BAND_OFFSET_M)
    return p + n * float(relief_band(p.x, z, a))


def hem_points(edge: Vector, a: float, z: float, part: str, up: float) -> list[Vector]:
    """Rolled hem beyond the slit edge: a lip that turns back into the dark."""
    _, n = base_frame(a, z, OFFSET_M)
    out = []
    for du, back in HEM:
        out.append(edge + Vector((0, 0, du * up)) - n * back)
    return out


def build_wrap() -> tuple[list[Vector], list[tuple], list[tuple[float, float]], dict]:
    """Vertices, quads, per-vertex UVs and the grid layout of both wrap parts."""
    cols = angles()
    verts: list[Vector] = []
    uvs: list[tuple[float, float]] = []
    faces: list[tuple] = []
    layout = {}
    nc = len(cols)

    def grid(rows_pts: list[list[Vector]], v0: float, v1: float, name: str) -> None:
        base = len(verts)
        nr = len(rows_pts)
        for j, row in enumerate(rows_pts):
            for k, p in enumerate(row):
                verts.append(p)
                uvs.append((0.01 + 0.98 * k / (nc - 1), v0 + (v1 - v0) * j / (nr - 1)))
        for j in range(nr - 1):
            for k in range(nc - 1):
                i = base + j * nc + k
                faces.append((i, i + 1, i + nc + 1, i + nc))
        layout[name] = (base, nr, v0, v1)

    params: list[tuple[float, float]] = []  # (angle, height) of every vertex, hems at their edge
    rows = []
    for t in lower_ts():
        zs = [Z_LOW + (float(slit_low(a)) - Z_LOW) * t for a in cols]
        rows.append([surface_point(a, z, "lower") for a, z in zip(cols, zs, strict=True)])
        params += list(zip(cols, zs, strict=True))
    hems = [
        hem_points(rows[-1][k], a, float(slit_low(a)), "lower", +1.0) for k, a in enumerate(cols)
    ]
    for h in range(len(HEM)):
        rows.append([hems[k][h] for k in range(nc)])
        params += [(a, float(slit_low(a))) for a in cols]
    grid(rows, 0.01, 0.60, "lower")

    rows = []
    hems = []
    for a in cols:
        z = float(slit_high(a))
        hems.append(hem_points(surface_point(a, z, "band"), a, z, "band", -1.0))
    for h in reversed(range(len(HEM))):
        rows.append([hems[k][h] for k in range(nc)])
        params += [(a, float(slit_high(a))) for a in cols]
    for t in band_ts():
        zs = [float(slit_high(a)) + (CROWN_Z - float(slit_high(a))) * t for a in cols]
        rows.append([surface_point(a, z, "band") for a, z in zip(cols, zs, strict=True)])
        params += list(zip(cols, zs, strict=True))
    grid(rows, 0.64, 0.99, "band")
    layout["cols"] = nc
    layout["params"] = np.array(params)
    return verts, faces, uvs, layout


def tuck_inside(verts: list[Vector], char_bvh: BVHTree, layout: dict) -> int:
    """Keep the wrap inside the hood: a vertex beyond char1 (seen from the head axis) moves in."""
    moved = 0
    for i, p in enumerate(verts):
        o = Vector((0.0, C.y, min(max(p.z, 1.40), 1.80)))
        d = p - o
        dist = d.length
        if dist < 1e-6:
            continue
        hit = char_bvh.ray_cast(o, d / dist, dist + TUCK_M)
        if hit[0] is not None and hit[3] < dist + TUCK_M:
            verts[i] = o + d / dist * max(hit[3] - TUCK_M, 0.02)
            moved += 1
    return moved


def smooth_grid(verts: list[Vector], layout: dict, mask: set[int], steps: int) -> None:
    """Taubin smoothing of masked grid vertices against their grid neighbours."""
    nc = layout["cols"]
    nbrs: dict[int, list[int]] = {}
    for name in ("lower", "band"):
        base, nr, _, _ = layout[name]
        for j in range(nr):
            for k in range(nc):
                i = base + j * nc + k
                nb = []
                if k > 0:
                    nb.append(i - 1)
                if k < nc - 1:
                    nb.append(i + 1)
                if j > 0:
                    nb.append(i - nc)
                if j < nr - 1:
                    nb.append(i + nc)
                nbrs[i] = nb
    for _ in range(steps):
        for f in (0.5, -0.53):
            new = {
                i: verts[i]
                + (sum((verts[n] for n in nbrs[i]), Vector()) / len(nbrs[i]) - verts[i]) * f
                for i in mask
            }
            for i, p in new.items():
                verts[i] = p


# --- char1 repairs ----------------------------------------------------------------------------


def welded(obj: bpy.types.Object) -> tuple[list[int], list[Vector], list[set[int]], dict]:
    """Group seam copies: per-vertex group, group world positions, neighbours, edge counts."""
    keys = [tuple(round(c, 5) for c in v.co) for v in obj.data.vertices]
    index: dict[tuple, int] = {}
    group = [index.setdefault(k, len(index)) for k in keys]
    pos = [Vector()] * len(index)
    for i, g in enumerate(group):
        pos[g] = obj.matrix_world @ obj.data.vertices[i].co
    links: list[set[int]] = [set() for _ in index]
    count: dict[tuple[int, int], int] = {}
    for poly in obj.data.polygons:
        ids = [group[v] for v in poly.vertices]
        for a, b in zip(ids, ids[1:] + ids[:1], strict=True):
            if a == b:
                continue
            links[a].add(b)
            links[b].add(a)
            e = (min(a, b), max(a, b))
            count[e] = count.get(e, 0) + 1
    return group, pos, links, count


def write_back(obj: bpy.types.Object, group: list[int], pos: list[Vector]) -> None:
    """Write grouped world positions back to the mesh."""
    to_local = obj.matrix_world.inverted()
    for i, v in enumerate(obj.data.vertices):
        v.co = to_local @ pos[group[i]]


def inside(p: Vector, box: tuple[Vector, Vector]) -> bool:
    """Point inside an axis box."""
    return all(lo <= c <= hi for c, lo, hi in zip(p, box[0], box[1], strict=True))


def remove_neck_tube(char: bpy.types.Object) -> int:
    """Delete the faces of the old fabric tube: one UV point per face, in the collar."""
    uv = char.data.uv_layers.active.data
    doomed = []
    for poly in char.data.polygons:
        points = {tuple(round(c, 6) for c in uv[i].uv) for i in poly.loop_indices}
        z = (char.matrix_world @ poly.center).z
        if len(points) == 1 and NECK_TUBE_Z[0] <= z <= NECK_TUBE_Z[1]:
            doomed.append(poly.index)
    bm = bmesh.new()
    bm.from_mesh(char.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in doomed], context="FACES")
    bm.to_mesh(char.data)
    bm.free()
    return len(doomed)


def flatten_flap(char: bpy.types.Object, y_near: float) -> int:
    """Pull the collar in front of the throat back to just in front of the cowl, then smooth."""
    group, pos, links, _ = welded(char)
    z0, z1 = FLAP_Z
    y_far = -0.10
    moved = []
    for g, p in enumerate(pos):
        if not z0 <= p.z <= z1 + 0.03 or abs(p.x) > FLAP_X:
            continue
        t = smoothstep(z0, z1, p.z)
        side = min(max((FLAP_X - abs(p.x)) / 0.05, 0.0), 1.0)
        limit = y_far + (y_near - y_far) * t * side
        if p.y < limit:
            pos[g] = Vector((p.x, limit, p.z))
            moved.append(g)
    region = set(moved)
    for _ in range(2):
        region |= {n for g in region for n in links[g]}
    for _ in range(16):
        for f in (0.5, -0.53):
            nxt = {
                g: pos[g] + (sum((pos[n] for n in links[g]), Vector()) / len(links[g]) - pos[g]) * f
                for g in region
                if links[g]
            }
            for g, p in nxt.items():
                pos[g] = p
    write_back(char, group, pos)
    return len(moved)


def smooth_rim(char: bpy.types.Object) -> dict:
    """De-spike the hood rim and collar, smooth the open border as a curve, then the band."""
    group, pos, links, count = welded(char)
    border: dict[int, set[int]] = {}
    for (a, b), n in count.items():
        if n == 1 and inside(pos[a], RIM_BOX) and inside(pos[b], RIM_BOX):
            border.setdefault(a, set()).add(b)
            border.setdefault(b, set()).add(a)
    chain = [g for g, nb in border.items() if len(nb) == 2]
    band = set(border)
    for _ in range(3):
        band |= {n for g in band for n in links[g]}
    band = [g for g in band if g not in border and inside(pos[g], RIM_BOX) and links[g]]
    spikes = 0
    for _ in range(4):
        moved = {}
        for g in band:
            nb = links[g]
            mean = sum((pos[n] for n in nb), Vector()) / len(nb)
            scale = sum(((pos[n] - pos[g]).length for n in nb), 0.0) / len(nb)
            if len(nb) >= 3 and scale > 0 and (mean - pos[g]).length > SPIKE_RATIO * scale:
                moved[g] = mean
        for g, p in moved.items():
            pos[g] = p
        spikes += len(moved)
    for _ in range(RIM_STEPS):
        for f in (0.5, -0.52):
            moved = {
                g: pos[g] + ((pos[a] + pos[b]) / 2 - pos[g]) * f
                for g in chain
                for a, b in [tuple(border[g])]
            }
            for g, p in moved.items():
                pos[g] = p
    for _ in range(RIM_STEPS // 2):
        for f in (0.5, -0.53):
            moved = {
                g: pos[g] + (sum((pos[n] for n in links[g]), Vector()) / len(links[g]) - pos[g]) * f
                for g in band
            }
            for g, p in moved.items():
                pos[g] = p
    write_back(char, group, pos)
    return {
        "rim_border_vertices": len(chain),
        "rim_band_vertices": len(band),
        "spike_moves": spikes,
    }


# --- texture, occlusion, material, skin -------------------------------------------------------


def hood_colour(char: bpy.types.Object) -> np.ndarray:
    """Mean texel (as stored, sRGB) under the hood faces above the eyes."""
    mat = char.data.materials[0]
    image = next(n.image for n in mat.node_tree.nodes if n.type == "TEX_IMAGE")
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    uv = char.data.uv_layers.active.data
    samples = []
    for poly in char.data.polygons:
        if (char.matrix_world @ poly.center).z < 1.62:
            continue
        for li in poly.loop_indices:
            u, v = uv[li].uv
            samples.append(px[min(int(v % 1 * h), h - 1), min(int(u % 1 * w), w - 1), :3])
    return np.median(np.array(samples), axis=0)


def occlusion(
    verts: list[Vector], faces: list[tuple], others: list[bpy.types.Object]
) -> np.ndarray:
    """Share of cosine-weighted rays per wrap vertex that hit the hood, void or wrap nearby."""
    pts = list(verts)
    polys = [list(f) for f in faces]
    for obj in others:
        base = len(pts)
        pts += [obj.matrix_world @ v.co for v in obj.data.vertices]
        polys += [[base + i for i in p.vertices] for p in obj.data.polygons]
    tree = BVHTree.FromPolygons(pts, polys, all_triangles=False)
    mesh = bpy.data.meshes.new("tmp")
    mesh.from_pydata(verts, [], faces)
    rng = np.random.default_rng(19)
    u = rng.random((AO_RAYS, 2))
    r, phi = np.sqrt(u[:, 0]), 2 * np.pi * u[:, 1]
    local = np.stack([r * np.cos(phi), r * np.sin(phi), np.sqrt(1 - u[:, 0])], axis=1)
    occ = np.zeros(len(verts))
    for i, v in enumerate(mesh.vertices):
        n = v.normal.copy()
        radial = verts[i] - Vector((0.0, C.y, verts[i].z))
        if n.dot(radial) < 0:
            n = -n  # outward side: the one a viewer sees
        p = verts[i] + n * 0.0015
        basis = n.to_track_quat("Z", "Y").to_matrix()
        occ[i] = (
            sum(tree.ray_cast(p, basis @ Vector(d), AO_REACH_M)[0] is not None for d in local)
            / AO_RAYS
        )
    bpy.data.meshes.remove(mesh)
    return occ


def bake_texture(
    path: Path, colour: np.ndarray, occ: np.ndarray, layout: dict, verts: list[Vector]
) -> bpy.types.Image:
    """Wrap texture: hood colour, cloth noise, occlusion and painted folds over the UV grid."""
    nc = layout["cols"]
    img = np.ones((TEX, TEX, 4), np.float32)
    rng = np.random.default_rng(7)
    # image rows run bottom-up in Blender, like UV v
    yy, xx = (np.mgrid[0:TEX, 0:TEX] + 0.5) / TEX
    shade = np.full((TEX, TEX), 1.0, np.float32)
    px = np.array([v.x for v in verts])
    prm = layout["params"]
    for name in ("lower", "band"):
        base, nr, v0, v1 = layout[name]

        def lerp(
            values: np.ndarray,
            sel: np.ndarray,
            base: int = base,
            nr: int = nr,
            v0: float = v0,
            v1: float = v1,
        ) -> np.ndarray:
            grid = values[base : base + nr * nc].reshape(nr, nc)
            fj = np.clip((yy[sel] - v0) / (v1 - v0) * (nr - 1), 0, nr - 1.0001)
            fk = np.clip((xx[sel] - 0.01) / 0.98 * (nc - 1), 0, nc - 1.0001)
            j, k = fj.astype(int), fk.astype(int)
            tj, tk = fj - j, fk - k
            return (
                grid[j, k] * (1 - tj) * (1 - tk)
                + grid[j, k + 1] * (1 - tj) * tk
                + grid[j + 1, k] * tj * (1 - tk)
                + grid[j + 1, k + 1] * tj * tk
            )

        sel = (yy >= v0 - 0.01) & (yy <= v1 + 0.01)
        ao = 1.0 - AO_STRENGTH * lerp(occ, sel)
        paint = painted_shade(
            lerp(px, sel), lerp(prm[:, 1], sel), lerp(prm[:, 0], sel), name == "lower"
        )
        shade[sel] = ao * paint
    # cloth: fine grain plus a soft diagonal twill, low amplitude
    grain = rng.normal(0, 1, (TEX, TEX)).astype(np.float32)
    k = np.ones(3) / 3
    grain = np.apply_along_axis(lambda r: np.convolve(r, k, "same"), 1, grain)
    twill = np.sin((xx + yy) * TEX * 2 * np.pi / 6.0)
    cloth = 1.0 + CLOTH_NOISE * (0.8 * grain / grain.std() * 0.5 + 0.12 * twill)
    colour = np.clip(colour * WRAP_ALBEDO_GAIN, 0, 1)
    lin = np.where(colour <= 0.04045, colour / 12.92, ((colour + 0.055) / 1.055) ** 2.4)
    for c in range(3):
        v = lin[c] * shade * cloth
        img[..., c] = np.where(
            v <= 0.0031308, v * 12.92, 1.055 * np.power(np.clip(v, 0, 1), 1 / 2.4) - 0.055
        )
    image = bpy.data.images.new("Builder_Wrap_Fabric", TEX, TEX, alpha=False)
    image.pixels.foreach_set(img.ravel())
    image.filepath_raw = str(path)
    image.file_format = "PNG"
    image.save()
    image.source = "FILE"
    image.reload()
    return image


def wrap_material(template: bpy.types.Material, image: bpy.types.Image) -> bpy.types.Material:
    """The hood material on the wrap texture: same metallic, roughness and self-light."""
    mat = template.copy()
    mat.name = "Builder_Wrap"
    for node in mat.node_tree.nodes:
        if node.type == "TEX_IMAGE":
            node.image = image
            node.interpolation = "Linear"
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    # diffuse cloth, so the folds take light; the hood's metal factor would flatten them
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.86
    bsdf.inputs["Emission Strength"].default_value = WRAP_EMISSION
    return mat


def deepen_hood(char: bpy.types.Object, depth: float) -> int:
    """Move the front of the hood forward, the back stays: a deeper hood over the wrap."""
    group, pos, _, _ = welded(char)
    (yb, yf), (z0, z1) = HOOD_FADE_Y, HOOD_FADE_Z
    moved = 0
    for g, p in enumerate(pos):
        if abs(p.x) > 0.16:
            continue
        w = smoothstep(z0, z1, p.z) * smoothstep(yb, yf, p.y)
        if w > 0:
            pos[g] = p + Vector((0.0, -depth * w, 0.0))
            moved += 1
    write_back(char, group, pos)
    return moved


def skin(obj: bpy.types.Object, armature: bpy.types.Object) -> None:
    """Head above the chin, neck in the throat, upper spine where the cowl enters the collar."""
    head = obj.vertex_groups.new(name="Head")
    neck = obj.vertex_groups.new(name="neck")
    spine = obj.vertex_groups.new(name="Spine")
    for v in obj.data.vertices:
        z = (obj.matrix_world @ v.co).z
        h = smoothstep(1.50, 1.565, z)
        s = smoothstep(1.47, 1.42, z)
        n = max(0.0, 1 - h - s)
        for g, w in ((head, h), (neck, n), (spine, s)):
            if w > 1e-4:
                g.add([v.index], w, "REPLACE")
    obj.parent = armature
    obj.matrix_parent_inverse = armature.matrix_world.inverted()
    obj.modifiers.new("Armature", "ARMATURE").object = armature


def trim_void(void: bpy.types.Object, wrap_bvh: BVHTree) -> int:
    """Delete void faces a ray from the front never reaches: only the slit window stays."""
    bm = bmesh.new()
    bm.from_mesh(void.data)
    doomed = []
    for f in bm.faces:
        c = void.matrix_world @ f.calc_center_median()
        if c.z < 1.645 or c.z > 1.715 or c.y > C.y + 0.01:
            doomed.append(f)
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bm.to_mesh(void.data)
    bm.free()
    return len(doomed)


def eye_visible(wrap_bvh: BVHTree, eye: bpy.types.Object) -> bool:
    """A straight-ahead ray onto the eye centre does not hit the wrap first."""
    pts = [eye.matrix_world @ v.co for v in eye.data.vertices]
    c = sum(pts, Vector()) / len(pts)
    front = min(p.y for p in pts)
    hit = wrap_bvh.ray_cast(Vector((c.x, -1.0, c.z)), Vector((0, 1, 0)), 2.0)
    return hit[0] is None or hit[0].y > front


def uncovered(obj: bpy.types.Object, char: bpy.types.Object) -> int:
    """Posed wrap vertices beyond 80 degrees from ahead, above the collar, not covered by char1."""
    deps = bpy.context.evaluated_depsgraph_get()
    char_ev = char.evaluated_get(deps)
    tree = BVHTree.FromObject(char, deps)
    to_char = char_ev.matrix_world.inverted()
    ev = obj.evaluated_get(deps)
    mesh = ev.to_mesh()
    head = bpy.data.objects["Armature"].pose.bones["Head"]
    hm = bpy.data.objects["Armature"].matrix_world @ head.matrix
    count = 0
    for v in mesh.vertices:
        p = ev.matrix_world @ v.co
        local = hm.inverted() @ p
        rest = obj.data.vertices[v.index].co
        rest_w = obj.matrix_world @ rest
        a = math.atan2(rest_w.x, -(rest_w.y - C.y))
        if abs(a) < 1.4 or rest_w.z < 1.52:
            continue
        outward = (p - hm @ Vector((0.0, local.y, 0.0))).normalized()
        if tree.ray_cast(to_char @ p, (to_char.to_3x3() @ outward).normalized(), 1.0)[0] is None:
            count += 1
    ev.to_mesh_clear()
    return count


def worst_pose(obj: bpy.types.Object, char: bpy.types.Object, armature: bpy.types.Object) -> dict:
    """Largest number of uncovered side wrap vertices over every second frame of every clip."""
    scene = bpy.context.scene
    worst = {"clip": None, "frame": None, "uncovered": -1}
    for action in bpy.data.actions:
        armature.animation_data.action = action
        if hasattr(armature.animation_data, "action_slot") and action.slots:
            armature.animation_data.action_slot = action.slots[0]
        start, end = (int(f) for f in action.frame_range)
        for frame in range(start, end + 1, 2):
            scene.frame_set(frame)
            n = uncovered(obj, char)
            if n > worst["uncovered"]:
                worst = {"clip": action.name, "frame": frame, "uncovered": n}
    armature.animation_data.action = None
    return worst


def main() -> None:
    """Load, repair the hood, build and bake the wrap, check and export."""
    logging.basicConfig(level=logging.INFO, format="%(name)s: %(message)s")
    args = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(args.src))
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.parent is None:
            bpy.data.objects.remove(obj)  # bone display shape added by the importer
    armature = bpy.data.objects["Armature"]
    action = armature.animation_data.action if armature.animation_data else None
    armature.animation_data_create().action = None
    for bone in armature.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    char = bpy.data.objects["char1"]
    void = bpy.data.objects["Builder_HoodVoid"]
    before = {o.name: tris(o) for o in bpy.data.objects if o.type == "MESH"}

    tube = remove_neck_tube(char)
    _, cowl_front = cowl_frame(0.0, FLAP_Z[1])[0].to_tuple()[0:2]
    flap = flatten_flap(char, cowl_front - OFFSET_M - FLAP_GAP_M)
    rim = smooth_rim(char)
    deepened = deepen_hood(char, HOOD_DEEPEN_M)
    bpy.context.view_layer.update()

    verts, faces, uvs, layout = build_wrap()
    deps = bpy.context.evaluated_depsgraph_get()
    char_bvh = BVHTree.FromObject(char, deps)
    tucked_first = tuck_inside(verts, char_bvh, layout)
    moved = {
        i
        for i, p in enumerate(verts)
        if abs(math.atan2(p.x, -(p.y - C.y))) > 1.2 or p.z > SMOOTH_ABOVE_Z or p.z < 1.47
    }
    smooth_grid(verts, layout, moved, 6)
    tucked = tuck_inside(verts, char_bvh, layout)

    mesh = bpy.data.meshes.new("Builder_Wrap")
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    uv = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        poly.use_smooth = True
        for vi, li in zip(poly.vertices, poly.loop_indices, strict=True):
            uv.data[li].uv = uvs[vi]
    wrap = bpy.data.objects.new("Builder_Wrap", mesh)
    bpy.context.scene.collection.objects.link(wrap)
    bpy.context.view_layer.update()
    wrap_bvh = BVHTree.FromPolygons(verts, [list(f) for f in faces], all_triangles=False)
    void_trimmed = trim_void(void, wrap_bvh)

    occ = occlusion(verts, faces, [char, void])
    colour = hood_colour(char)
    image = bake_texture(args.out.with_name("builder-wrap-fabric.png"), colour, occ, layout, verts)
    mesh.materials.append(wrap_material(char.data.materials[0], image))
    skin(wrap, armature)
    eyes = {s: eye_visible(wrap_bvh, bpy.data.objects[f"Builder_Glow_{s}"]) for s in "LR"}
    bpy.context.view_layer.update()
    rest_uncovered = uncovered(wrap, char)
    worst = worst_pose(wrap, char, armature)
    armature.animation_data.action = action
    for bone in armature.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(args.out),
        export_format="GLB",
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_armature=True,
        export_image_format="AUTO",
        export_yup=True,
    )
    after = {o.name: tris(o) for o in bpy.data.objects if o.type == "MESH"}
    report = {
        "source_sha256": hashlib.sha256(args.src.read_bytes()).hexdigest(),
        "out": str(args.out),
        "out_bytes": args.out.stat().st_size,
        "tris_before": before,
        "tris_after": after,
        "total_tris": [sum(before.values()), sum(after.values())],
        "neck_tube_faces_removed": tube,
        "flap_vertices_moved": flap,
        **rim,
        "hood_vertices_deepened": deepened,
        "uncovered_side_vertices_rest": rest_uncovered,
        "wrap_vertices": len(verts),
        "wrap_tucked": [tucked_first, tucked],
        "void_faces_removed": void_trimmed,
        "hood_colour_srgb": [round(float(c), 3) for c in colour],
        "occlusion_mean": round(float(occ.mean()), 3),
        "eyes_visible": eyes,
        "worst_uncovered_side_vertices": worst,
    }
    LOG.info("REPORT %s", json.dumps(report))
    if args.report:
        args.report.write_text(json.dumps(report, indent=1))


main()
