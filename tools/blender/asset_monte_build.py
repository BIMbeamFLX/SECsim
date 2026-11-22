"""Build the monte-mercado asset group: cable car gondola and pylon, Monte basket sledge, straw
hat, two market stalls, kick scooter and skateboard.

Writes per model lod0.glb, lod1.glb (lod2.glb for the gondola) and manifest.json into a raw
folder, plus monte_mercado.blend for the contact sheet. tools/blender/asset_monte_pack.py then
compresses the files (meshopt) into apps/web/public/assets/models/monte-mercado/.

Run from the repository root:
  blender --background --factory-startup --python tools/blender/asset_monte_build.py -- \
      [--sources assets-incoming] --out <raw folder> [--only name,name]
<downloads> holds polyhaven/models/bananas/bananas_1k.gltf (tools.assets fetch),
sketchfab/skateboard/model.glb (tools.assets.sketchfab) and ambientcg/Wicker008A/*.jpg (the
2K-JPG zip of https://ambientcg.com/view?id=Wicker008A, unpacked by hand: CC0, only baked into
the sledge, so the fetch manifest leaves it out).

Blender frame: z up, front towards -y, origin at the foot. glTF frame: y up, front towards +z.
Everything is stylised: flat colours in vertex colours, a few small textures (wicker weave,
crate planks, produce piles, bananas, skateboard deck).
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))

from asset_monte_core import (  # noqa: E402
    BANANA_CELL,
    BUILT_BY,
    CC_BY,
    OWN,
    PLANK_CELL,
    WHITE,
    Builder,
    bounds_of,
    col,
    export,
    flat_material,
    inset_cell,
    join,
    market_atlas,
    place_copy,
    planar_uv,
    produce_cell,
    rounded_rect,
    side_quads,
    smoothstep,
    texture_px,
    to_web,
    triangle_count,
    wicker_material,
)

LOG = logging.getLogger("asset_monte_build")


# ---------------------------------------------------------------- the models


def gondola(level: int) -> tuple[bpy.types.Object, dict]:
    """Eight-seat cabin with large windows, hanger arm and grip; rope 5.05 m above the floor."""
    builder = Builder(f"gondola_lod{level}", [flat_material()])
    hang = 5.05
    cream, glass, frame = col("cream"), col("glass"), col("frame")
    if level == 2:
        faces = builder.box((0, 0, 1.18), (1.9, 2.0, 2.36), cream)
        builder.bm.normal_update()
        for face in faces:
            for loop in face.loops:
                z = loop.vert.co.z
                if face.normal.z > 0.9:
                    colour = col("roof")
                elif face.normal.z < -0.9:
                    colour = frame
                else:
                    # Two corners per side: the window band shows as a darker upper half.
                    mix = 0.6 if z > 1.0 else 0.0
                    colour = tuple(c + (g - c) * mix for c, g in zip(cream, glass, strict=True))
                loop[builder.colour] = (*colour, 1.0)
        return builder.finish(), {"hang_m": hang}
    seg = 5 if level == 0 else 1
    if level == 0:
        rings = [
            (0.00, 1.62, 1.72, 0.10),
            (0.14, 1.86, 1.96, 0.20),
            (0.30, 1.90, 2.00, 0.20),
            (0.76, 1.90, 2.00, 0.20),
            (0.90, 1.90, 2.00, 0.20),
            (0.98, 1.90, 2.00, 0.20),
            (2.04, 1.84, 1.94, 0.20),
            (2.16, 1.80, 1.90, 0.20),
            (2.32, 1.50, 1.60, 0.18),
            (2.40, 0.90, 1.00, 0.12),
        ]
        bands = ["frame", "cream", "cream", "orange", "cream", "window", "cream", "roof", "roof"]
    else:
        rings = [
            (0.05, 1.70, 1.80, 0.15),
            (0.78, 1.90, 2.00, 0.20),
            (0.92, 1.90, 2.00, 0.20),
            (2.02, 1.84, 1.94, 0.20),
            (2.32, 1.50, 1.60, 0.18),
        ]
        bands = ["cream", "orange", "window", "roof"]
    loops = [
        builder.ring([(x, y, z) for x, y in rounded_rect(w, d, r, seg)]) for z, w, d, r in rings
    ]
    sides = set(side_quads(seg).values())
    windows = []
    for lower, upper, kind in zip(loops, loops[1:], bands, strict=False):
        faces = builder.band(lower, upper)
        if kind == "window":
            for j, face in enumerate(faces):
                if j in sides:
                    windows.append(face)
                    builder.paint([face], glass)
                else:
                    builder.paint([face], cream, smooth=True)
        else:
            builder.paint(faces, col(kind), smooth=kind != "frame")
    builder.paint([builder.cap(loops[0], up=False)], frame)
    builder.paint([builder.cap(loops[-1], up=True)], col("roof"))
    if level == 0:
        rims = bmesh.ops.inset_individual(
            builder.bm, faces=windows, thickness=0.05, depth=-0.03, use_even_offset=True
        )["faces"]
        builder.paint(rims, frame)
        # Hanger arm, doors and station carriage on the -x side: travelling along +z (glTF),
        # that is the outer side of the track, so the arm passes outside the roller batteries.
        builder.box((-0.962, 0.0, 1.17), (0.03, 0.05, 1.72), frame)
        hanger = [
            (0, 0, 2.38),
            (0, 0, 2.9),
            (-0.46, 0, 3.45),
            (-0.46, 0, 4.42),
            (-0.14, 0, 4.86),
            (0.0, 0, 4.98),
        ]
        profile = [
            (0.055 * math.cos(a), 0.055 * math.sin(a))
            for a in np.linspace(0, 2 * math.pi, 6, endpoint=False)
        ]
        builder.sweep(hanger, (0, 1, 0), profile, col("steel"), smooth=True)
        builder.box((0, 0, 2.42), (0.55, 0.32, 0.08), col("steel"))
        builder.box((0, 0, hang - 0.02), (0.24, 0.62, 0.22), frame)
        builder.box((-0.17, 0, 4.97), (0.06, 0.95, 0.07), col("steel"))
        for y in (-0.42, 0.42):
            builder.tube((-0.25, y, 4.97), (-0.19, y, 4.97), 0.085, 0.085, 6, col("rubber"))
    else:
        hanger = [(0, 0, 2.3), (-0.46, 0, 3.45), (-0.46, 0, 4.42), (0.0, 0, 4.98)]
        profile = [(0.06, 0.0), (0.0, 0.06), (-0.06, 0.0), (0.0, -0.06)]
        builder.sweep(hanger, (0, 1, 0), profile, col("steel"))
        builder.box((0, 0, hang - 0.02), (0.24, 0.62, 0.22), frame)
    return builder.finish(), {"hang_m": hang}


PYLON_ROPE_M = 16.0
PYLON_GAUGE_M = 5.6
PYLON_STRETCH_M = 1.0


def pylon(level: int) -> tuple[bpy.types.Object, dict]:
    """Tube tower with head frame and two roller batteries; rope 16 m above the foot."""
    builder = Builder(f"pylon_lod{level}", [flat_material()])
    paint, galv, rubber = col("paint"), col("galv"), col("rubber")
    half = PYLON_GAUGE_M / 2
    sheave_r = 0.245
    sheave_z = PYLON_ROPE_M - 0.025 - sheave_r
    builder.box((0, 0, -0.1), (1.5, 1.5, 1.0), col("concrete"))
    segments = 10 if level == 0 else 6
    mast = [(0.40, 0.44), (PYLON_STRETCH_M, 0.435), (14.7, 0.31)]
    loops = []
    for z, r in mast:
        loops.append(
            builder.ring(
                [
                    (r * math.cos(a), r * math.sin(a), z)
                    for a in np.linspace(0, 2 * math.pi, segments, endpoint=False)
                ]
            )
        )
    for lower, upper in zip(loops, loops[1:], strict=False):
        builder.paint(builder.band(lower, upper), paint, smooth=True)
    builder.paint([builder.cap(loops[-1], up=True)], paint)
    builder.box((0, 0, 15.2), (6.2, 0.45, 0.42), paint)
    if level == 0:
        builder.box((0, 0, 14.92), (0.8, 0.8, 0.5), paint)
        for s in (-1, 1):
            builder.tube(
                (s * 0.3, 0, 13.3),
                (s * 2.2, 0, 15.0),
                0.07,
                0.07,
                4,
                paint,
                caps=False,
                smooth=False,
            )
            builder.box((s * half, 0, 15.5), (0.22, 0.22, 0.2), col("frame"))
            builder.box((s * half, 0, sheave_z - 0.05), (0.14, 2.5, 0.2), galv)
            for y in (-0.9, -0.3, 0.3, 0.9):
                builder.tube(
                    (s * half - 0.06, y, sheave_z),
                    (s * half + 0.06, y, sheave_z),
                    sheave_r,
                    sheave_r,
                    8,
                    rubber,
                    cap_colour=col("galv"),
                )
        builder.box((0, -0.58, 15.0), (5.8, 0.6, 0.05), col("grating"))
        builder.box((0, -0.86, 16.0), (5.8, 0.04, 0.04), col("galv"))
        builder.box((0, -0.86, 15.5), (5.8, 0.04, 0.04), col("galv"))
        builder.box((0, -0.47, 7.6), (0.42, 0.04, 13.2), col("grating"))
    else:
        for s in (-1, 1):
            builder.box((s * half, 0, sheave_z), (0.2, 2.5, 0.5), col("frame"))
    anchors = {
        "rope_y_m": PYLON_ROPE_M,
        "rope_x_m": [-half, half],
        "stretch_from_y_m": PYLON_STRETCH_M,
    }
    return builder.finish(), anchors


def sledge(level: int, wicker: bpy.types.Material) -> tuple[bpy.types.Object, dict]:
    """Monte basket sledge (carro de cesto): two-seat willow basket on greased wooden runners."""
    builder = Builder(f"sledge_lod{level}", [flat_material(), wicker])
    wood, frame_wood = col("runner"), col("frame_wood")
    tile = 0.3
    # Runners: flat under the seat, curling up at the front (-y).
    path = [
        (0.84, 0.09),
        (0.74, 0.03),
        (0.3, 0.0),
        (-0.4, 0.0),
        (-0.68, 0.03),
        (-0.84, 0.13),
        (-0.93, 0.27),
    ]
    if level > 0:
        path = [(0.8, 0.05), (-0.45, 0.0), (-0.8, 0.1), (-0.92, 0.27)]
    for x in (-0.36, 0.36):
        builder.sweep(
            [(x, y, z) for y, z in path],
            (-1, 0, 0),
            [(0.09, -0.035), (0.09, 0.035), (0.0, 0.035), (0.0, -0.035)],
            wood,
            caps=level == 0,
        )
    if level == 0:
        for y in (0.55, 0.0, -0.55):
            builder.box((0, y, 0.19), (0.86, 0.07, 0.06), frame_wood)
            for x in (-0.36, 0.36):
                builder.box((x, y, 0.12), (0.05, 0.05, 0.12), frame_wood)
    else:
        builder.box((0, 0.0, 0.17), (0.8, 1.2, 0.08), frame_wood, drop=("-z",))
    # Basket: rounded tub, back rest high, arm rests along the sides, low front.
    seg = 8 if level == 0 else 2
    outline = rounded_rect(0.98, 1.45, 0.24, seg)
    outline = [(x, y + 0.03) for x, y in outline]

    def rim_height(x: float, y: float) -> float:
        back = smoothstep(0.30, 0.72, y)
        arm = smoothstep(-0.55, -0.05, y) * smoothstep(0.30, 0.46, abs(x))
        return 0.46 + max(0.18 * arm, 0.50 * back)

    def inset(points: list[tuple[float, float]], by: float) -> list[tuple[float, float]]:
        """Move each point of a counter-clockwise outline inwards by `by` metres."""
        out = []
        count = len(points)
        for i in range(count):
            x0, y0 = points[i - 1]
            x1, y1 = points[i]
            x2, y2 = points[(i + 1) % count]
            normals = []
            for dx, dy in ((x1 - x0, y1 - y0), (x2 - x1, y2 - y1)):
                length = math.hypot(dx, dy) or 1.0
                normals.append((-dy / length, dx / length))
            nx = normals[0][0] + normals[1][0]
            ny = normals[0][1] + normals[1][1]
            length = math.hypot(nx, ny) or 1.0
            out.append((x1 + nx / length * by, y1 + ny / length * by))
        return out

    perimeter = [0.0]
    for (x0, y0), (x1, y1) in zip(outline, outline[1:] + outline[:1], strict=False):
        perimeter.append(perimeter[-1] + math.hypot(x1 - x0, y1 - y0))
    total = perimeter[-1]

    def wall_uv(face: bmesh.types.BMFace) -> None:
        us = []
        for loop in face.loops:
            co = loop.vert.co
            nearest = min(
                range(len(outline)),
                key=lambda k: (outline[k][0] - co.x) ** 2 + (outline[k][1] - co.y) ** 2,
            )
            us.append(perimeter[nearest])
        if max(us) - min(us) > total / 2:
            us = [u + total if u < total / 2 else u for u in us]
        for loop, u in zip(face.loops, us, strict=False):
            loop[builder.uv].uv = (u / tile, loop.vert.co.z / tile)

    def floor_uv(face: bmesh.types.BMFace) -> None:
        for loop in face.loops:
            loop[builder.uv].uv = (loop.vert.co.x / tile, loop.vert.co.y / tile)

    bottom = builder.ring([(x * 0.93, (y - 0.03) * 0.95 + 0.03, 0.22) for x, y in outline])
    lower = builder.ring([(x, y, 0.30) for x, y in outline])
    top = builder.ring([(x, y, rim_height(x, y)) for x, y in outline])
    walls = builder.band(bottom, lower) + builder.band(lower, top)
    builder.paint(walls, WHITE, 1, True, wall_uv)
    inner_outline = inset(outline, 0.07)
    pairs = zip(inner_outline, outline, strict=True)
    inner_top = builder.ring([(x, y, rim_height(ox, oy)) for (x, y), (ox, oy) in pairs])
    if level == 0:
        rolled = zip(inset(outline, 0.035), outline, strict=True)
        roll = builder.ring([(x, y, rim_height(ox, oy) + 0.035) for (x, y), (ox, oy) in rolled])
        rim = builder.band(top, roll) + builder.band(roll, inner_top)
    else:
        rim = builder.band(top, inner_top)
    builder.paint(rim, WHITE, 1, True, wall_uv)
    inner_floor = builder.ring([(x, y, 0.30) for x, y in inner_outline])
    inner = builder.band(inner_floor, inner_top)
    for face in inner:
        face.normal_flip()
    builder.paint(inner, WHITE, 1, True, wall_uv)
    builder.paint([builder.cap(inner_floor, up=True)], WHITE, 1, False, floor_uv)
    builder.paint([builder.cap(bottom, up=False)], WHITE, 1, False, floor_uv)
    # Cushions: two seat pads and the back pad.
    cushion = col("cushion")
    if level == 0:
        for x in (-0.205, 0.205):
            builder.box((x, 0.30, 0.47), (0.39, 0.62, 0.1), cushion)
        tilt = Matrix.Rotation(math.radians(-14), 3, "X")
        builder.box((0, 0.66, 0.74), (0.80, 0.08, 0.38), cushion, rotation=tilt)
        # Push handles at the back, where the two drivers grip and hop on.
        for x in (-0.42, 0.42):
            builder.tube((x, 0.80, 0.1), (x, 0.86, 0.98), 0.022, 0.022, 6, frame_wood)
        builder.tube((-0.44, 0.86, 0.96), (0.44, 0.86, 0.96), 0.022, 0.022, 6, frame_wood)
    else:
        builder.box((0, 0.30, 0.47), (0.8, 0.62, 0.1), cushion, drop=("-z",))
    anchors = {
        "seats": [[-0.205, 0.52, -0.30], [0.205, 0.52, -0.30]],
        "drivers": [[-0.62, 0.0, -0.55], [0.62, 0.0, -0.55]],
    }
    return builder.finish(), anchors


def straw_hat(level: int) -> tuple[bpy.types.Object, dict]:
    """Boater of the sledge drivers: flat crown, black band, flat brim; origin on the brim."""
    builder = Builder(f"straw_hat_lod{level}", [flat_material()])
    straw, band = col("straw"), col("band")
    segments = 14 if level == 0 else 6
    angles = np.linspace(0, 2 * math.pi, segments, endpoint=False)

    def circle(r: float, z: float) -> list[tuple[float, float, float]]:
        return [(r * math.cos(a), r * math.sin(a), z) for a in angles]

    base = builder.ring(circle(0.097, 0.0))
    band_top = builder.ring(circle(0.096, 0.03))
    crown_top = builder.ring(circle(0.093, 0.085))
    builder.paint(builder.band(base, band_top), band, smooth=True)
    builder.paint(builder.band(band_top, crown_top), straw, smooth=True)
    builder.paint([builder.cap(crown_top, up=True)], straw)
    # Brim: the top faces up (outer ring to inner ring), the underside down, a thin outer edge.
    brim_in = builder.ring(circle(0.0975, 0.0))
    brim_out = builder.ring(circle(0.18, 0.0))
    builder.paint(builder.band(brim_out, brim_in), straw)
    thickness = 0.008 if level == 0 else 0.004
    under_in = builder.ring(circle(0.0975, -thickness))
    under_out = builder.ring(circle(0.18, -thickness))
    builder.paint(builder.band(under_in, under_out), tuple(c * 0.85 for c in straw))
    if level == 0:
        builder.paint(builder.band(under_out, brim_out), straw, smooth=True)
    return builder.finish(), {"head_circumference_m": 0.58}


def crate(
    builder: Builder,
    centre: tuple[float, float, float],
    size: tuple[float, float, float],
    produce: str,
    level: int,
    tilt_deg: float = 0.0,
    rng: np.random.Generator | None = None,
) -> None:
    """Fruit crate (atlas planks) heaped with produce (atlas pile), optionally tilted forward."""
    sx, sy, sz = size
    rotation = Matrix.Rotation(math.radians(tilt_deg), 3, "X")
    base = Vector(centre)
    if tilt_deg:
        # Rest the low edge on the surface and prop the raised edge on a wooden block.
        lift = abs(math.sin(math.radians(tilt_deg))) * sy / 2
        base.z += lift
        raised = 1.0 if tilt_deg > 0 else -1.0
        builder.box(
            (base.x, base.y + raised * (sy / 2 - 0.05), centre[2] + lift),
            (sx * 0.8, 0.06, 2 * lift),
            col("trestle"),
            drop=("-z",),
        )

    def place(point: tuple[float, float, float]) -> Vector:
        return base + rotation @ Vector(point)

    plank_uv = planar_uv(builder, PLANK_CELL)
    faces = builder.box((0, 0, 0), (sx, sy, sz), WHITE, material=1, drop=("+z",))
    verts = {v for f in faces for v in f.verts}
    for vert in verts:
        vert.co = place((vert.co.x, vert.co.y, vert.co.z + sz / 2))
    builder.bm.normal_update()
    for face in faces:
        plank_uv(face)
    # Produce heap: a dome over the opening.
    nx, ny = (5, 4) if level == 0 else (1, 1)
    cell = inset_cell(produce_cell(produce), 3.0)
    rng = rng or np.random.default_rng(1)
    grid = []
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            u = i / nx
            v = j / ny
            bump = (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2)
            jitter = 0.012 * rng.standard_normal() if 0 < i < nx and 0 < j < ny else 0.0
            z = sz - 0.004 + (0.085 * bump + jitter if level == 0 else 0.02)
            point = ((u - 0.5) * sx, (v - 0.5) * sy, z)
            row.append(builder.bm.verts.new(place(point)))
        grid.append(row)
    heap = []
    for j in range(ny):
        for i in range(nx):
            face = builder.bm.faces.new(
                (grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])
            )
            heap.append(face)
            for loop in face.loops:
                co = rotation.inverted() @ (loop.vert.co - base)
                s = co.x / sx + 0.5
                t = co.y / sy + 0.5
                loop[builder.uv].uv = (
                    cell[0] + s * (cell[2] - cell[0]),
                    cell[1] + t * (cell[3] - cell[1]),
                )
    builder.paint(heap, WHITE, 1, True)


def import_bananas(sources: Path, atlas: bpy.types.Material, target: int) -> bpy.types.Object:
    """Poly Haven bananas, decimated to about target triangles, UVs moved into the atlas."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(sources / "polyhaven/models/bananas/bananas_1k.gltf"))
    new = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    # The source holds a bunch and four loose bananas; only the bunch is used.
    new.sort(key=lambda o: len(o.data.polygons), reverse=True)
    obj = new[0]
    world = obj.matrix_world.copy()
    for other in new[1:]:
        bpy.data.objects.remove(other)
    for other in list(bpy.data.objects):
        if other not in before and other.type != "MESH":
            bpy.data.objects.remove(other)
    obj.parent = None
    obj.matrix_world = Matrix.Identity(4)
    obj.data.transform(world)
    # Centre the bunch on its bounding box with the long axis along x.
    points = np.array([v.co[:] for v in obj.data.vertices])
    size = points.max(axis=0) - points.min(axis=0)
    if size[1] > size[0]:
        obj.data.transform(Matrix.Rotation(math.radians(90), 4, "Z"))
    points = np.array([v.co[:] for v in obj.data.vertices])
    centre = (points.max(axis=0) + points.min(axis=0)) / 2
    obj.data.transform(Matrix.Translation(Vector(-centre)))
    points = np.array([v.co[:] for v in obj.data.vertices])
    obj["dims"] = [float(v) for v in points.max(axis=0) - points.min(axis=0)]
    obj.data.materials.clear()
    obj.data.materials.append(atlas)
    modifier = obj.modifiers.new("decimate", "DECIMATE")
    current = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    modifier.ratio = min(1.0, target / current)
    modifier.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier="decimate")
    mesh = obj.data
    uv = mesh.uv_layers.active
    u0, v0, u1, v1 = inset_cell(BANANA_CELL, 3.0)
    coords = np.empty(len(mesh.loops) * 2, dtype=np.float32)
    uv.data.foreach_get("uv", coords)
    coords = np.clip(coords.reshape(-1, 2), 0, 1)
    coords[:, 0] = u0 + coords[:, 0] * (u1 - u0)
    coords[:, 1] = v0 + coords[:, 1] * (v1 - v0)
    uv.data.foreach_set("uv", coords.ravel())
    uv.name = "UVMap"
    while len(mesh.uv_layers) > 1:
        mesh.uv_layers.remove(mesh.uv_layers[-1])
    layer = mesh.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    layer.data.foreach_set("color", np.ones(len(mesh.loops) * 4, dtype=np.float32))
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    return obj


STALLS = {
    "market_stall_a": {
        "stripes": ("red", "white"),
        "skirt": "skirt_a",
        "table": ("oranges", "apples", "passion"),
        "ground": ("lemons", "anona"),
    },
    "market_stall_b": {
        "stripes": ("green", "canvas"),
        "skirt": "skirt_b",
        "table": ("tomatoes", "peppers", "anona"),
        "ground": ("potatoes", "oranges"),
    },
}


def market_stall(
    name: str, level: int, atlas: bpy.types.Material, bananas: bpy.types.Object | None
) -> tuple[bpy.types.Object, dict]:
    """Trestle table with crates of produce, striped awning on four poles, hanging bananas."""
    spec = STALLS[name]
    builder = Builder(f"{name}_lod{level}", [flat_material(), atlas])
    rng = np.random.default_rng(7 if name.endswith("a") else 11)
    wood, trestle, pole = col("table"), col("trestle"), col("pole")
    top_z = 0.86
    builder.box((0, 0, top_z - 0.02), (2.0, 0.9, 0.04), wood)
    builder.box((0, -0.456, 0.6), (2.0, 0.012, 0.48), col(spec["skirt"]), drop=("+y",))
    if level == 0:
        for x in (-0.75, 0.75):
            for y0, y1 in ((-0.36, -0.08), (0.36, 0.08)):
                builder.tube(
                    (x, y0, 0.0),
                    (x, y1, top_z - 0.06),
                    0.025,
                    0.025,
                    4,
                    trestle,
                    caps=False,
                    smooth=False,
                )
            builder.tube(
                (x, -0.22, 0.4), (x, 0.22, 0.4), 0.02, 0.02, 4, trestle, caps=False, smooth=False
            )
            builder.box((x, 0, top_z - 0.07), (0.06, 0.7, 0.06), trestle)
    else:
        for x in (-0.75, 0.75):
            builder.box((x, 0, (top_z - 0.04) / 2), (0.06, 0.5, top_z - 0.04), trestle)
    # Poles: front ones lower so the awning sheds rain towards the customers.
    back_z, front_z = 2.36, 2.08
    pole_y_back, pole_y_front = 0.55, -0.55
    poles = [
        (-1.02, pole_y_front, front_z),
        (1.02, pole_y_front, front_z),
        (-1.02, pole_y_back, back_z),
        (1.02, pole_y_back, back_z),
    ]
    for x, y, z in poles:
        builder.tube((x, y, 0.0), (x, y, z), 0.025, 0.025, 4, pole, caps=False, smooth=False)
    if level == 0:
        builder.tube(
            (-1.05, pole_y_front, front_z - 0.02),
            (1.05, pole_y_front, front_z - 0.02),
            0.02,
            0.02,
            4,
            pole,
            caps=False,
            smooth=False,
        )
        builder.tube(
            (-1.05, pole_y_back, back_z - 0.02),
            (1.05, pole_y_back, back_z - 0.02),
            0.02,
            0.02,
            4,
            pole,
            caps=False,
            smooth=False,
        )
    # Awning: stripes from back to front with a little sag, top and underside, scalloped valance.
    stripes = 8
    width = 2.24
    y_back, y_front = 0.66, -0.92

    def awning_z(y: float) -> float:
        t = (y - y_back) / (y_front - y_back)
        sag = 0.05 * math.sin(math.pi * t) if level == 0 else 0.0
        return back_z + 0.03 + (front_z - 0.08 - back_z) * t - sag

    ys = [y_back, (y_back + y_front) / 2, y_front] if level == 0 else [y_back, y_front]
    for k in range(stripes):
        x0 = -width / 2 + k * width / stripes
        x1 = x0 + width / stripes
        colour = col(spec["stripes"][k % 2])
        for ya, yb in zip(ys, ys[1:], strict=False):
            za, zb = awning_z(ya), awning_z(yb)
            top = builder.bm.faces.new(
                [
                    builder.bm.verts.new(v)
                    for v in ((x0, ya, za), (x0, yb, zb), (x1, yb, zb), (x1, ya, za))
                ]
            )
            builder.paint([top], colour)
            if level == 0:
                under = builder.bm.faces.new(
                    [
                        builder.bm.verts.new(v)
                        for v in (
                            (x0, ya, za - 0.006),
                            (x1, ya, za - 0.006),
                            (x1, yb, zb - 0.006),
                            (x0, yb, zb - 0.006),
                        )
                    ]
                )
                builder.paint([under], tuple(c * 0.8 for c in colour))
        zf = awning_z(y_front)
        drop = 0.2
        if level == 0:
            mid = (x0 + x1) / 2
            outline = [
                (x0, zf),
                (x1, zf),
                (x1, zf - drop + 0.05),
                (mid, zf - drop),
                (x0, zf - drop + 0.05),
            ]
            front = builder.bm.faces.new(
                [builder.bm.verts.new((x, y_front - 0.003, z)) for x, z in reversed(outline)]
            )
            back = builder.bm.faces.new(
                [builder.bm.verts.new((x, y_front + 0.003, z)) for x, z in outline]
            )
            builder.paint([front], colour)
            builder.paint([back], tuple(c * 0.8 for c in colour))
        else:
            front = builder.bm.faces.new(
                [
                    builder.bm.verts.new((x, y_front, z))
                    for x, z in ((x0, zf - drop), (x1, zf - drop), (x1, zf), (x0, zf))
                ]
            )
            builder.paint([front], colour)
    # Crates on the table, tilted towards the customers, and two stacked beside the table.
    table_crates = [(-0.6, -0.1), (0.0, -0.1), (0.6, -0.1)]
    for (x, y), produce in zip(table_crates, spec["table"], strict=False):
        crate(builder, (x, y, top_z), (0.55, 0.38, 0.16), produce, level, tilt_deg=12.0, rng=rng)
    crate(builder, (1.32, 0.05, 0.0), (0.38, 0.55, 0.26), spec["ground"][0], level, rng=rng)
    crate(builder, (1.32, 0.05, 0.27), (0.38, 0.55, 0.16), spec["ground"][1], level, rng=rng)
    if level == 0:
        for x in (-0.33, 0.33):
            builder.box((x, -0.27, top_z + 0.2), (0.16, 0.012, 0.11), col("slate"))
            builder.tube(
                (x, -0.27, top_z + 0.03),
                (x, -0.27, top_z + 0.15),
                0.004,
                0.004,
                3,
                col("trestle"),
                caps=False,
                smooth=False,
            )
    obj = builder.finish()
    parts = [obj]
    if bananas is not None:
        # Bunches hang on strings under the front of the awning, below the valance.
        length = bananas["dims"][0]
        scale = 1.15
        spots = [(-0.5, 25.0), (0.58, -20.0)] if level == 0 else [(-0.5, 25.0)]
        for k, (x, yaw) in enumerate(spots):
            y = -0.74
            top = 1.72
            hang = (
                Matrix.Translation((x, y, top - length * scale / 2))
                @ Matrix.Rotation(math.radians(yaw), 4, "Z")
                @ Matrix.Rotation(math.radians(90), 4, "Y")
                @ Matrix.Diagonal((scale, scale, scale, 1.0))
            )
            parts.append(place_copy(bananas, hang, f"{name}_bananas_{k}"))
    if level == 0 and bananas is not None:
        strings = Builder(f"{name}_strings", [flat_material(), atlas])
        for x, _ in [(-0.5, 0.0), (0.58, 0.0)]:
            strings.tube(
                (x, -0.74, 1.70),
                (x, -0.74, awning_z(-0.74)),
                0.006,
                0.006,
                3,
                col("rope"),
                caps=False,
                smooth=False,
            )
        parts.append(strings.finish())
    joined = join(parts, f"{name}_lod{level}")
    return joined, {"counter_side": "+z"}


def kick_scooter(level: int) -> tuple[bpy.types.Object, dict]:
    """Folding kick scooter: deck, two 200 mm wheels, fork, T bar with grips."""
    builder = Builder(f"kick_scooter_lod{level}", [flat_material()])
    alu, grip, wheel, tread = col("alu"), col("grip"), col("wheel"), col("tread")
    radius = 0.10
    seg = 12 if level == 0 else 6
    for y in (-0.36, 0.36):
        builder.tube(
            (-0.017, y, radius), (0.017, y, radius), radius, radius, seg, tread, cap_colour=wheel
        )
    deck = builder.box((0, 0.04, 0.085), (0.13, 0.56, 0.035), alu)
    for face in deck:
        if face.normal.z > 0.9:
            builder.paint([face], grip)
    stem_bottom = (0, -0.345, 0.2)
    stem_top = (0, -0.30, 0.93)
    if level == 0:
        builder.tube((0, -0.25, 0.085), (0, -0.335, 0.2), 0.022, 0.022, 6, alu, caps=False)
        builder.tube((0, -0.348, 0.16), (0, -0.336, 0.34), 0.024, 0.024, 8, alu)
        builder.tube((0, -0.335, 0.34), stem_top, 0.016, 0.016, 8, alu, caps=False)
        builder.box((0, -0.333, 0.38), (0.05, 0.05, 0.05), col("frame"))
        for x in (-0.026, 0.026):
            builder.box((x, -0.355, 0.15), (0.012, 0.03, 0.12), alu)
            builder.box((x, 0.36, 0.11), (0.012, 0.05, 0.05), alu)
        builder.sweep(
            [(0, 0.28, 0.13), (0, 0.36, 0.21), (0, 0.45, 0.17)],
            (1, 0, 0),
            [(0.006, -0.035), (0.006, 0.035), (0.0, 0.035), (0.0, -0.035)],
            col("frame"),
            caps=True,
        )
        builder.tube((-0.23, -0.30, 0.93), (0.23, -0.30, 0.93), 0.012, 0.012, 8, alu, caps=False)
        builder.box((0, -0.30, 0.93), (0.05, 0.04, 0.04), alu)
        for s in (-1, 1):
            builder.tube((s * 0.12, -0.30, 0.93), (s * 0.235, -0.30, 0.93), 0.018, 0.018, 8, grip)
        # Kickstand on the left (+x): it reaches the ground when the scooter leans 8 degrees.
        builder.tube(
            (0.06, 0.12, 0.068),
            (0.16, 0.17, 0.012),
            0.008,
            0.008,
            4,
            col("frame"),
            caps=False,
            smooth=False,
        )
    else:
        builder.tube(stem_bottom, stem_top, 0.02, 0.02, 4, alu, caps=False, smooth=False)
        builder.box((0, -0.30, 0.93), (0.46, 0.03, 0.03), grip)
        builder.box((0, -0.36, 0.15), (0.06, 0.03, 0.12), alu)
    anchors = {"deck_y_m": 0.103, "bar_y_m": 0.93, "parked_lean_deg": 8.0, "lean_towards": "+x"}
    return builder.finish(), anchors


def skateboard(level: int, sources: Path, folder: Path) -> tuple[bpy.types.Object, dict]:
    """Sketchfab skateboard by IrenaSantoso: 0.80 m long, front to -y, wheels on the ground."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(sources / "sketchfab/skateboard/model.glb"))
    meshes = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    for obj in meshes:
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        obj.data.transform(world)
    for obj in list(bpy.data.objects):
        if obj not in before and obj.type != "MESH":
            bpy.data.objects.remove(obj)
    obj = join(meshes, f"skateboard_lod{level}")
    mesh = obj.data
    points = np.array([v.co[:] for v in mesh.vertices])
    size = points.max(axis=0) - points.min(axis=0)
    long_axis = int(np.argmax(size[:2]))
    if long_axis == 0:
        mesh.transform(Matrix.Rotation(math.radians(90), 4, "Z"))
    points = np.array([v.co[:] for v in mesh.vertices])
    low, high = points.min(axis=0), points.max(axis=0)
    scale = 0.80 / (high[1] - low[1])
    centre = (low + high) / 2
    mesh.transform(
        Matrix.Diagonal((scale, scale, scale, 1.0))
        @ Matrix.Translation((-centre[0], -centre[1], -low[2]))
    )
    for material in mesh.materials:
        material.use_backface_culling = True
    shared = bpy.data.materials.get("blinn1SG")
    if level > 0 and shared is not None and mesh.materials[0] != shared:
        mesh.materials[0] = shared
    if "Col" not in mesh.color_attributes:
        layer = mesh.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        layer.data.foreach_set("color", np.ones(len(mesh.loops) * 4, dtype=np.float32))
    if level == 1:
        modifier = obj.modifiers.new("decimate", "DECIMATE")
        modifier.ratio = 120 / max(1, sum(len(p.vertices) - 2 for p in mesh.polygons))
        modifier.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier="decimate")
    top = max(v.co.z for v in mesh.vertices)
    return obj, {"deck_y_m": round(float(top), 3)}


# ---------------------------------------------------------------- export and manifest

MODELS: dict[str, dict] = {
    "gondola": {
        "levels": 3,
        "title": "Cable car gondola, 8 seats",
        "origin": "foot",
        "note": "Hangs from the rope: origin hang_m below the rope, +z along the travel "
        "direction; arm, doors and carriage on -x, the outer side of either track.",
        "sources": [],
    },
    "pylon": {
        "levels": 2,
        "title": "Cable car pylon, tube tower with roller batteries",
        "origin": "foot",
        "note": "Taller pylons: move every vertex above stretch_from_y_m up by the extra height.",
        "sources": [],
    },
    "sledge": {
        "levels": 2,
        "title": "Monte basket sledge (carro de cesto)",
        "origin": "foot",
        "sources": [
            {
                "title": "Wicker 008 A",
                "author": "ambientCG",
                "license": "CC0-1.0",
                "source": "https://ambientcg.com/view?id=Wicker008A",
                "use": "Willow weave of the basket, scaled to 512 px and toned honey brown",
            }
        ],
    },
    "straw_hat": {
        "levels": 2,
        "title": "Straw boater of the sledge drivers",
        "origin": "brim",
        "sources": [],
    },
    "market_stall_a": {
        "levels": 2,
        "title": "Market stall, fruit, red and white awning",
        "origin": "foot",
        "sources": [
            {
                "title": "Bananas",
                "author": "Alexander Shulha (Poly Haven)",
                "license": "CC0-1.0",
                "source": "https://polyhaven.com/a/bananas",
                "use": "Banana bunches, decimated from 46,868 triangles, colour map at 256 px",
            }
        ],
    },
    "market_stall_b": {
        "levels": 2,
        "title": "Market stall, vegetables, green and cream awning",
        "origin": "foot",
        "sources": [
            {
                "title": "Bananas",
                "author": "Alexander Shulha (Poly Haven)",
                "license": "CC0-1.0",
                "source": "https://polyhaven.com/a/bananas",
                "use": "Banana bunches, decimated from 46,868 triangles, colour map at 256 px",
            }
        ],
    },
    "kick_scooter": {"levels": 2, "title": "Kick scooter", "origin": "foot", "sources": []},
    "skateboard": {
        "levels": 2,
        "title": "Skateboard",
        "origin": "foot",
        "author": "Ren (IrenaSantoso)",
        "author_url": "https://sketchfab.com/IrenaSantoso",
        "license": CC_BY,
        "source": "https://sketchfab.com/3d-models/skateboard-4bd311032f364db18dafffb866ddb9f3",
        "sources": [
            {
                "title": "Skateboard",
                "author": "Ren (IrenaSantoso)",
                "license": CC_BY,
                "source": "https://sketchfab.com/3d-models/skateboard-4bd311032f364db18dafffb866ddb9f3",
                "use": "Whole model: scaled to 0.80 m, turned to the game frame, second LOD",
            }
        ],
    },
}


def build_model(name: str, sources: Path, out_dir: Path, scratch: Path) -> dict:
    """Build, export and describe every level of one model."""
    spec = MODELS[name]
    target = out_dir / name
    target.mkdir(parents=True, exist_ok=True)
    levels = []
    anchors: dict = {}
    bananas = {}
    for level in range(spec["levels"]):
        if name == "gondola":
            obj, anchors = gondola(level)
        elif name == "pylon":
            obj, anchors = pylon(level)
        elif name == "sledge":
            obj, anchors = sledge(level, wicker_material(sources, scratch))
        elif name == "straw_hat":
            obj, anchors = straw_hat(level)
        elif name.startswith("market_stall"):
            atlas = market_atlas(sources, scratch, seed=5)
            if level not in bananas:
                bananas[level] = import_bananas(sources, atlas, 260 if level == 0 else 40)
            obj, anchors = market_stall(name, level, atlas, bananas[level])
        elif name == "kick_scooter":
            obj, anchors = kick_scooter(level)
        elif name == "skateboard":
            obj, anchors = skateboard(level, sources, scratch)
        else:
            raise KeyError(name)
        levels.append(obj)
    for helper in bananas.values():
        bpy.data.objects.remove(helper)
    low, high = bounds_of(levels[0])
    files = {}
    triangles = {}
    for level, obj in enumerate(levels):
        file_name = f"lod{level}.glb"
        export(obj, target / file_name, with_images=level == 0)
        triangles[f"lod{level}"] = triangle_count(obj)
        files[file_name] = {"bytes": (target / file_name).stat().st_size}
    apex_points = np.array([v.co[:] for v in levels[0].data.vertices])
    apex = apex_points[int(np.argmax(apex_points[:, 2]))]
    manifest = {
        "name": name,
        "title": spec["title"],
        "author": spec.get("author", BUILT_BY),
        "author_url": spec.get("author_url", ""),
        "source": spec.get("source", "tools/blender/asset_monte_build.py"),
        "license": spec.get("license", OWN),
        "sources": spec["sources"],
        "size_m": {
            "x": round(float(high[0] - low[0]), 3),
            "y": round(float(high[2] - low[2]), 3),
            "z": round(float(high[1] - low[1]), 3),
        },
        "bounds": {
            "min": [round(float(low[0]), 3), round(float(low[2]), 3), round(float(-high[1]), 3)],
            "max": [round(float(high[0]), 3), round(float(high[2]), 3), round(float(-low[1]), 3)],
        },
        "origin": spec["origin"],
        "front": "+z",
        "triangles": triangles,
        "materials": [m.name for m in levels[0].data.materials if m],
        "alpha_materials": [],
        "vertex_colours": True,
        "glow": False,
        "light": None,
        "apex": to_web(apex),
        "paint": None,
        "texture_px": texture_px(levels[0]),
        "anchors": anchors,
        "note": spec.get("note", ""),
        "files": files,
        "built_with": f"Blender {bpy.app.version_string}",
    }
    (target / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    for obj in levels:
        for owner in list(obj.users_collection):
            owner.objects.unlink(obj)
        collection.objects.link(obj)
    LOG.info(
        "%s: size %s, triangles %s, texture %d px",
        name,
        manifest["size_m"],
        triangles,
        manifest["texture_px"],
    )
    return manifest


def main() -> None:
    """Build the models named on the command line, or all of them."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sources", default="assets-incoming")
    parser.add_argument("--out", required=True)
    parser.add_argument("--only", default="")
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = parser.parse_args(argv)
    sources = Path(args.sources)
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    scratch = out_dir / "_textures"
    scratch.mkdir(exist_ok=True)
    wanted = [name for name in args.only.split(",") if name] or list(MODELS)
    unknown = set(wanted) - set(MODELS)
    if unknown:
        raise SystemExit(f"unknown models: {sorted(unknown)}")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    summary = {name: build_model(name, sources, out_dir, scratch)["triangles"] for name in wanted}
    bpy.ops.wm.save_as_mainfile(filepath=str(out_dir / "monte_mercado.blend"), compress=True)
    LOG.info("built %s", json.dumps(summary))


main()
