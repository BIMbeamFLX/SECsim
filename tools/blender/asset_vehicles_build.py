"""Build parked vehicle sets: lod0.glb, lod1.glb, lod2.glb and manifest.json per vehicle.

Run from the repository root:
  blender --background --factory-startup --python tools/blender/asset_vehicles_build.py --
      [--src assets-incoming] --out <staging folder> [--only name,name]
Sources: assets-incoming/polypizza/<id>/model.glb (tools.assets fetch) and
assets-incoming/kenney/car-kit/ (the "Models/GLB format" folder of the Car Kit zip, by hand).
Then compress and install with tools/blender/asset_meshopt.mjs.

Every vehicle is drawn with vertex colours only (no textures). Face attributes carry the build:
sec_col (linear RGB), sec_paint (1 = takes the instance paint), sec_glow (1 = lights up at
night) and sec_role. The exported files hold COLOR_0, _PAINT and _GLOW per vertex.
Target frame (glTF, y up): origin on the ground under the middle, front towards +z.
"""

from __future__ import annotations

import argparse
import colorsys
import hashlib
import json
import logging
import math
import sys
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))

from asset_vehicles_specs import (  # noqa: E402
    CC0_URL,
    CC_BY_URL,
    DARK,
    GLASS,
    GREY,
    HEAD,
    PAINT,
    RIM,
    SPECS,
    TAIL,
    TAXI_BLUE,
    TYRE,
    Face,
    VehicleSpec,
    credit_line,
    hex_to_linear,
    scale_factors,
)

LOG = logging.getLogger("asset_vehicles")
ROLES = ("trim", "body", "glass", "head", "tail", "tyre")
KEEP = Face()


# --------------------------------------------------------------------------- scene and mesh


def reset_scene() -> None:
    """Start from an empty file."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_flat(source: Path) -> list[bpy.types.Object]:
    """Import a glTF file; every mesh object gets its world transform baked into its data."""
    bpy.ops.import_scene.gltf(filepath=str(source))
    bpy.context.view_layer.update()
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    for obj in meshes:
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        obj.data.transform(world)
        if world.determinant() < 0:
            obj.data.flip_normals()
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            bpy.data.objects.remove(obj)
    if not meshes:
        raise RuntimeError(f"no mesh in {source}")
    return meshes


def positions(mesh: bpy.types.Mesh) -> np.ndarray:
    """Vertex positions as (n, 3)."""
    flat = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", flat)
    return flat.reshape(-1, 3)


def bounds_of(objs: list[bpy.types.Object]) -> tuple[np.ndarray, np.ndarray]:
    """Lowest and highest corner over the objects."""
    points = np.concatenate([positions(obj.data) for obj in objs])
    return points.min(axis=0), points.max(axis=0)


def triangle_count(mesh: bpy.types.Mesh) -> int:
    """Triangles after triangulation."""
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def write_face_attrs(
    mesh: bpy.types.Mesh,
    colour: np.ndarray,
    paint: np.ndarray,
    glow: np.ndarray,
    role: np.ndarray,
) -> None:
    """Store the face attributes of the build on a mesh."""
    for name, kind in (
        ("sec_col", "FLOAT_VECTOR"),
        ("sec_paint", "FLOAT"),
        ("sec_glow", "FLOAT"),
        ("sec_role", "INT"),
    ):
        if name in mesh.attributes:
            mesh.attributes.remove(mesh.attributes[name])
        mesh.attributes.new(name, kind, "FACE")
    mesh.attributes["sec_col"].data.foreach_set("vector", colour.astype(np.float32).ravel())
    mesh.attributes["sec_paint"].data.foreach_set("value", paint.astype(np.float32))
    mesh.attributes["sec_glow"].data.foreach_set("value", glow.astype(np.float32))
    mesh.attributes["sec_role"].data.foreach_set("value", role.astype(np.int32))


def read_face_attrs(mesh: bpy.types.Mesh) -> tuple[np.ndarray, ...]:
    """The face attributes of the build: colour (n, 3), paint, glow, role."""
    n = len(mesh.polygons)
    colour = np.empty(n * 3, dtype=np.float32)
    paint = np.empty(n, dtype=np.float32)
    glow = np.empty(n, dtype=np.float32)
    role = np.empty(n, dtype=np.int32)
    mesh.attributes["sec_col"].data.foreach_get("vector", colour)
    mesh.attributes["sec_paint"].data.foreach_get("value", paint)
    mesh.attributes["sec_glow"].data.foreach_get("value", glow)
    mesh.attributes["sec_role"].data.foreach_get("value", role)
    return colour.reshape(-1, 3), paint, glow, role


def join(objs: list[bpy.types.Object], name: str) -> bpy.types.Object:
    """Join objects into the first one."""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    return joined


def copy_object(obj: bpy.types.Object, name: str) -> bpy.types.Object:
    """Linked-free copy of an object in the scene."""
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.name = name
    bpy.context.scene.collection.objects.link(copy)
    return copy


# --------------------------------------------------------------------------- colours


def linear_to_srgb(value: float) -> float:
    """sRGB transfer function for one channel."""
    value = max(0.0, min(1.0, value))
    return value * 12.92 if value <= 0.0031308 else 1.055 * value ** (1 / 2.4) - 0.055


def srgb_to_linear_array(values: np.ndarray) -> np.ndarray:
    """Inverse sRGB transfer function, element-wise."""
    return np.where(values <= 0.04045, values / 12.92, ((values + 0.055) / 1.055) ** 2.4)


def luminance(rgb: np.ndarray) -> np.ndarray:
    """Relative luminance of linear RGB rows."""
    return rgb @ np.array([0.2126, 0.7152, 0.0722])


def principled(material: bpy.types.Material | None) -> bpy.types.Node | None:
    """The Principled BSDF node of a material."""
    if not material or not material.node_tree:
        return None
    return next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def base_image(material: bpy.types.Material | None) -> bpy.types.Image | None:
    """Image behind the base colour, if any."""
    node = principled(material)
    if not node or not node.inputs["Base Color"].is_linked:
        return None
    source = node.inputs["Base Color"].links[0].from_node
    return getattr(source, "image", None)


def image_linear(image: bpy.types.Image) -> np.ndarray:
    """Pixels of an image as linear RGB, (height, width, 3), rows bottom-up."""
    width, height = image.size
    flat = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(flat)
    rgb = flat.reshape(height, width, 4)[:, :, :3]
    return srgb_to_linear_array(rgb) if image.colorspace_settings.name == "sRGB" else rgb


def face_samples(obj: bpy.types.Object, mode: str) -> list[tuple[np.ndarray, np.ndarray]]:
    """Texture samples per face: (colours (k, 3) linear, weights (k,)).

    "texel" takes the texel at the centre of each triangle (palette textures), "average" a
    grid of 15 points per triangle (painted textures). Faces without a texture give their
    material colour.
    """
    mesh = obj.data
    uv = mesh.uv_layers.active.data
    cache: dict[str, np.ndarray] = {}
    steps = 4 if mode == "average" else 0
    if steps:
        grid = [
            (a / steps, b / steps, (steps - a - b) / steps)
            for a in range(steps + 1)
            for b in range(steps + 1 - a)
        ]
    else:
        grid = [(1 / 3, 1 / 3, 1 / 3)]
    weights_np = np.array(grid)
    mesh.calc_loop_triangles()
    tri_faces: dict[int, list[tuple[int, int, int]]] = {}
    for tri in mesh.loop_triangles:
        tri_faces.setdefault(tri.polygon_index, []).append(tuple(tri.loops))
    out: list[tuple[np.ndarray, np.ndarray]] = []
    for index, polygon in enumerate(mesh.polygons):
        slot = obj.material_slots[polygon.material_index] if obj.material_slots else None
        image = base_image(slot.material if slot else None)
        if image is None:
            node = principled(slot.material if slot else None)
            colour = node.inputs["Base Color"].default_value[:3] if node else (0.5, 0.5, 0.5)
            out.append((np.array([colour]), np.ones(1)))
            continue
        pixels = cache.get(image.name)
        if pixels is None:
            pixels = image_linear(image)
            cache[image.name] = pixels
        height, width = pixels.shape[:2]
        colours = []
        weights = []
        for loops in tri_faces.get(index, []):
            corners = np.array([uv[loop].uv[:] for loop in loops])
            points = weights_np @ corners
            u = np.clip((points[:, 0] % 1.0) * width, 0, width - 1).astype(int)
            v = np.clip((points[:, 1] % 1.0) * height, 0, height - 1).astype(int)
            span = corners[1:] - corners[0]
            area = abs(span[0, 0] * span[1, 1] - span[0, 1] * span[1, 0]) + 1e-9
            colours.append(pixels[v, u])
            weights.append(np.full(len(points), area / len(points)))
        if not colours:
            out.append((np.array([(0.5, 0.5, 0.5)]), np.ones(1)))
            continue
        out.append((np.concatenate(colours), np.concatenate(weights)))
    return out


def hsv(rgb_linear: np.ndarray) -> tuple[float, float, float]:
    """Hue in degrees, saturation and value of a linear colour, measured in sRGB."""
    srgb = [linear_to_srgb(float(c)) for c in rgb_linear]
    h, s, v = colorsys.rgb_to_hsv(*srgb)
    return h * 360, s, v


def classify_kenney(rgb: np.ndarray, fy: float, fz: float) -> Face:
    """Faces of a Kenney Car Kit body: bluish white is glass, the main hue is paint."""
    h, s, v = hsv(rgb)
    if 195 <= h <= 216 and 0.04 <= s <= 0.2 and v > 0.96:
        return GLASS
    if 38 <= h <= 60 and s > 0.55 and fy < 0.2:
        return HEAD
    if (h < 15 or h > 340) and s > 0.5 and fy > 0.8:
        return TAIL
    if s > 0.33 and v > 0.3:
        return PAINT
    return KEEP


CLASSIFIERS = {"kenney": classify_kenney}


def vote(
    samples: tuple[np.ndarray, np.ndarray],
    classify: Callable[[np.ndarray, float, float], Face],
    fy: float,
    fz: float,
) -> tuple[Face, np.ndarray]:
    """Rule most of a face's texture samples fall under, and the mean colour of those samples."""
    colours, weights = samples
    tally: dict[int, tuple[Face, list[int]]] = {}
    for k, colour in enumerate(colours):
        rule = classify(colour, fy, fz)
        tally.setdefault(id(rule), (rule, []))[1].append(k)
    rule, members = max(tally.values(), key=lambda item: float(weights[item[1]].sum()))
    return rule, np.average(colours[members], axis=0, weights=weights[members])


def apply_faces(obj: bpy.types.Object, spec: VehicleSpec, lo: np.ndarray, hi: np.ndarray) -> None:
    """Colour, paint, glow and role of every face of an imported object."""
    mesh = obj.data
    n = len(mesh.polygons)
    centres = np.empty(n * 3)
    mesh.polygons.foreach_get("center", centres)
    centres = centres.reshape(-1, 3)
    size = np.maximum(hi - lo, 1e-6)
    source = np.zeros((n, 3))
    rules: list[Face] = []
    if spec.texture:
        classify = CLASSIFIERS[spec.classify]
        for index, samples in enumerate(face_samples(obj, spec.texture)):
            fy = (centres[index, 1] - lo[1]) / size[1]
            fz = (centres[index, 2] - lo[2]) / size[2]
            rule, colour = vote(samples, classify, fy, fz)
            rules.append(rule)
            source[index] = colour
    else:
        for index, polygon in enumerate(mesh.polygons):
            slot = obj.material_slots[polygon.material_index] if obj.material_slots else None
            node = principled(slot.material if slot else None)
            source[index] = node.inputs["Base Color"].default_value[:3] if node else (0.5,) * 3
            name = slot.material.name if slot and slot.material else ""
            rules.append(spec.faces.get(name, KEEP))
    colour = np.array([rule.rgb if rule.rgb else source[i] for i, rule in enumerate(rules)])
    paint = np.array([rule.paint for rule in rules])
    glow = np.array([rule.glow for rule in rules])
    role = np.array([ROLES.index(rule.role) for rule in rules])
    if spec.neutral_trim:
        # Toy kits tint their greys; real trim is neutral. Keep the brightness only.
        kept = np.array([rule is KEEP for rule in rules])
        if kept.any():
            colour[kept] = luminance(colour[kept])[:, None]
    painted = paint > 0.5
    if spec.texture and painted.any():
        # Textured paint keeps its light and dark shades relative to the mean body colour.
        lum = luminance(source[painted])
        reference = float(np.median(lum)) or 1.0
        shade = np.clip(lum / reference * PAINT.rgb[0], 0.45, 1.0)
        colour[painted] = shade[:, None]
    write_face_attrs(mesh, colour, paint, glow, role)


# --------------------------------------------------------------------------- wheels


@dataclass
class Wheel:
    """A round wheel: centre (Blender frame), radius, tyre width, outer side (+1 or -1)."""

    centre: Vector
    radius: float
    width: float
    side: float


def measure_wheels(objs: list[bpy.types.Object], footprint_y: float) -> list[Wheel]:
    """Wheels of the wheel objects: vertices grouped by side and by axle."""
    points = np.concatenate([positions(obj.data) for obj in objs])
    wheels = []
    for side in (-1.0, 1.0):
        for axle in (-1.0, 1.0):
            pick = (np.sign(points[:, 0]) == side) & (np.sign(points[:, 1] - footprint_y) == axle)
            group = points[pick]
            if len(group) == 0:
                continue
            low = group.min(axis=0)
            high = group.max(axis=0)
            centre = Vector(((low + high) / 2).tolist())
            radius = float(max(high[1] - low[1], high[2] - low[2]) / 2)
            wheels.append(Wheel(centre, radius, float(high[0] - low[0]), side))
    return wheels


def add_wheel(
    bm: bmesh.types.BMesh,
    wheel: Wheel,
    segments: int,
    rim: bool,
    layers: tuple,
    both: bool = False,
) -> None:
    """Add a wheel turning about the x axis: tread, outer side (rim), inner side (rim if both)."""
    half = wheel.width / 2
    cx, cy, cz = wheel.centre

    def ring(x: float, radius: float) -> list[bmesh.types.BMVert]:
        return [
            bm.verts.new(
                (
                    x,
                    cy + math.cos(2 * math.pi * k / segments) * radius,
                    cz + math.sin(2 * math.pi * k / segments) * radius,
                )
            )
            for k in range(segments)
        ]

    rings = {side: ring(cx + side * half, wheel.radius) for side in (-1.0, 1.0)}
    faces = []
    low, high = rings[-1.0], rings[1.0]
    for k in range(segments):
        # Ordered so the tread faces away from the axle.
        quad = [low[k], low[(k + 1) % segments], high[(k + 1) % segments], high[k]]
        faces.append((bm.faces.new(quad), TYRE))
    for side, edge in rings.items():
        visible = side == wheel.side or both
        if rim and visible:
            hub = ring(cx + side * (half + 0.004), wheel.radius * 0.62)
            for k in range(segments):
                quad = [edge[k], hub[k], hub[(k + 1) % segments], edge[(k + 1) % segments]]
                faces.append((bm.faces.new(quad[::-1] if side > 0 else quad), TYRE))
            faces.append((bm.faces.new(hub if side > 0 else hub[::-1]), RIM))
        else:
            faces.append((bm.faces.new(edge if side > 0 else edge[::-1]), TYRE))
    for face, rule in faces:
        set_face(face, rule, layers)


# --------------------------------------------------------------------------- bmesh building


def face_layers(bm: bmesh.types.BMesh) -> tuple:
    """Face layers of the build in a bmesh (created when missing)."""
    col = bm.faces.layers.float_vector.get("sec_col") or bm.faces.layers.float_vector.new("sec_col")
    paint = bm.faces.layers.float.get("sec_paint") or bm.faces.layers.float.new("sec_paint")
    glow = bm.faces.layers.float.get("sec_glow") or bm.faces.layers.float.new("sec_glow")
    role = bm.faces.layers.int.get("sec_role") or bm.faces.layers.int.new("sec_role")
    return col, paint, glow, role


def set_face(face: bmesh.types.BMFace, rule: Face, layers: tuple, rgb: tuple | None = None) -> None:
    """Write a face rule into the face layers."""
    col, paint, glow, role = layers
    face[col] = Vector(rgb if rgb is not None else (rule.rgb or (0.5, 0.5, 0.5)))
    face[paint] = rule.paint
    face[glow] = rule.glow
    face[role] = ROLES.index(rule.role)


def add_box(
    bm: bmesh.types.BMesh,
    low: tuple[float, float, float],
    high: tuple[float, float, float],
    rule: Face,
    layers: tuple,
    rgb: tuple | None = None,
    bottom: bool = False,
    sides: dict[str, tuple[Face, tuple | None]] | None = None,
) -> None:
    """Axis aligned box; sides may override the rule per side (-x, +x, -y, +y, top)."""
    x0, y0, z0 = low
    x1, y1, z1 = high
    v = [
        bm.verts.new(p)
        for p in (
            (x0, y0, z0),
            (x1, y0, z0),
            (x1, y1, z0),
            (x0, y1, z0),
            (x0, y0, z1),
            (x1, y0, z1),
            (x1, y1, z1),
            (x0, y1, z1),
        )
    ]
    quads = {
        "-y": (v[0], v[1], v[5], v[4]),
        "+x": (v[1], v[2], v[6], v[5]),
        "+y": (v[2], v[3], v[7], v[6]),
        "-x": (v[3], v[0], v[4], v[7]),
        "top": (v[4], v[5], v[6], v[7]),
    }
    if bottom:
        quads["bottom"] = (v[3], v[2], v[1], v[0])
    for key, quad in quads.items():
        face = bm.faces.new(quad)
        own_rule, own_rgb = (sides or {}).get(key, (rule, rgb))
        set_face(face, own_rule, layers, own_rgb)


def add_loft(
    bm: bmesh.types.BMesh,
    sections: list[list[tuple[float, float, float]]],
    rules: list[tuple[Face, tuple | None]],
    layers: tuple,
    caps: bool = True,
) -> None:
    """Skin rings (made by ellipse, y rising) into a tube; rules per ring gap, n-gon caps."""
    rings = [[bm.verts.new(p) for p in ring] for ring in sections]
    count = len(rings[0])
    for i in range(len(rings) - 1):
        rule, rgb = rules[min(i, len(rules) - 1)]
        for k in range(count):
            quad = [
                rings[i + 1][k],
                rings[i + 1][(k + 1) % count],
                rings[i][(k + 1) % count],
                rings[i][k],
            ]
            set_face(bm.faces.new(quad), rule, layers, rgb)
    if caps:
        first_rule, first_rgb = rules[0]
        last_rule, last_rgb = rules[-1]
        set_face(bm.faces.new(rings[0]), first_rule, layers, first_rgb)
        set_face(bm.faces.new(rings[-1][::-1]), last_rule, layers, last_rgb)


def ellipse(y: float, cx: float, cz: float, rx: float, rz: float, n: int) -> list[tuple]:
    """Ring of n points in the plane y = const, counter-clockwise seen from -y."""
    return [
        (cx + math.cos(2 * math.pi * k / n) * rx, y, cz + math.sin(2 * math.pi * k / n) * rz)
        for k in range(n)
    ]


def bm_to_object(bm: bmesh.types.BMesh, name: str) -> bpy.types.Object:
    """Write a bmesh into a new object in the scene (faces are wound outwards when made)."""
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


# --------------------------------------------------------------------------- built vehicles


BUS_BODY = hex_to_linear("#f0a812")
BUS_BAND = hex_to_linear("#c8501e")
BUS_ROOF = hex_to_linear("#ecece6")
BUS_SKIRT = hex_to_linear("#3a3c40")
BUS_SIGN = hex_to_linear("#ffb52e")
BUS_W = 2.55
BUS_H = 3.05
BUS_CLEAR = 0.3
BUS_AXLES = (-6.0 + 2.75, -6.0 + 2.75 + 5.9)
BUS_WHEEL_R = 0.5


def build_bus(spec: VehicleSpec, detail: int) -> bpy.types.Object:
    """City bus, 12 m, low floor, two doors on the right (-x), no operator livery."""
    bm = bmesh.new()
    layers = face_layers(bm)
    length = spec.length_m
    y0, y1 = -length / 2, length / 2
    hw = BUS_W / 2
    body = Face(role="body")
    sign = Face(glow=1.0, role="head")
    belt, top, eave = 0.98, 2.62, BUS_H - 0.12
    arch_top = 2 * BUS_WHEEL_R + 0.08
    pillar = 0.14 if detail else 0.0
    doors = [(y0 + 0.35, y0 + 1.6), (-0.65, 0.65)]
    arches = [(axle - 0.7, axle + 0.7) for axle in BUS_AXLES]
    windows = np.linspace(y0 + 1.6, y1 - 0.4, 8 if detail else 3).tolist()
    cuts = sorted({y0, y1, *[v for pair in doors + arches for v in pair], *windows})
    for side in (-1.0, 1.0):
        x = side * hw
        for a, b in zip(cuts[:-1], cuts[1:], strict=True):
            mid = (a + b) / 2
            door = side < 0 and any(d0 <= mid <= d1 for d0, d1 in doors)
            arch = any(a0 <= mid <= a1 for a0, a1 in arches)
            if door:
                side_quad(bm, x, a, b, BUS_CLEAR, top, side, GLASS, None, layers)
            else:
                low = arch_top if arch else BUS_CLEAR
                if arch:
                    side_quad(bm, x, a, b, BUS_CLEAR, low, side, DARK, None, layers)
                side_quad(bm, x, a, b, low, belt - 0.12, side, body, BUS_BODY, layers)
                side_quad(bm, x, a, b, belt - 0.12, belt, side, body, BUS_BAND, layers)
                if pillar and b - a > 4 * pillar:
                    edge = pillar / 2
                    side_quad(bm, x, a, a + edge, belt, top, side, body, BUS_BODY, layers)
                    side_quad(bm, x, a + edge, b - edge, belt, top, side, GLASS, None, layers)
                    side_quad(bm, x, b - edge, b, belt, top, side, body, BUS_BODY, layers)
                else:
                    side_quad(bm, x, a, b, belt, top, side, GLASS, None, layers)
            side_quad(bm, x, a, b, top, eave, side, body, BUS_ROOF, layers)
    lamp = HEAD if detail else body
    lamp_rgb = None if detail else BUS_BODY
    front = [
        (-hw, hw, BUS_CLEAR, 0.5, DARK, None),
        (-hw, -hw + 0.45, 0.5, 0.75, lamp, lamp_rgb),
        (-hw + 0.45, hw - 0.45, 0.5, 0.75, body, BUS_BODY),
        (hw - 0.45, hw, 0.5, 0.75, lamp, lamp_rgb),
        (-hw, hw, 0.75, belt - 0.12, body, BUS_BODY),
        (-hw, hw, belt - 0.12, belt, body, BUS_BAND),
        (-hw, -hw + 0.08, belt, 2.5, body, BUS_BODY),
        (-hw + 0.08, hw - 0.08, belt, 2.5, GLASS, None),
        (hw - 0.08, hw, belt, 2.5, body, BUS_BODY),
        (-hw, -hw + 0.3, 2.5, eave, body, BUS_ROOF),
        (-hw + 0.3, hw - 0.3, 2.5, 2.82, sign, BUS_SIGN),
        (hw - 0.3, hw, 2.5, eave, body, BUS_ROOF),
        (-hw + 0.3, hw - 0.3, 2.82, eave, body, BUS_ROOF),
    ]
    rear = [
        (-hw, hw, BUS_CLEAR, 0.55, DARK, None),
        (-hw, -hw + 0.3, 0.55, 1.3, TAIL, None),
        (-hw + 0.3, hw - 0.3, 0.55, 1.3, GREY, None),
        (hw - 0.3, hw, 0.55, 1.3, TAIL, None),
        (-hw, hw, 1.3, 1.75, body, BUS_BODY),
        (-hw, -hw + 0.35, 1.75, 2.55, body, BUS_BODY),
        (-hw + 0.35, hw - 0.35, 1.75, 2.55, GLASS, None),
        (hw - 0.35, hw, 1.75, 2.55, body, BUS_BODY),
        (-hw, hw, 2.55, eave, body, BUS_ROOF),
    ]
    for x0, x1, z0, z1, rule, rgb in front:
        end_quad(bm, y0, x0, x1, z0, z1, -1.0, rule, rgb, layers)
    for x0, x1, z0, z1, rule, rgb in rear:
        end_quad(bm, y1, x0, x1, z0, z1, 1.0, rule, rgb, layers)
    # Roof with chamfered long edges and its two end caps.
    roof = [(-hw, eave), (-hw + 0.12, BUS_H), (hw - 0.12, BUS_H), (hw, eave)]
    for (xa, za), (xb, zb) in zip(roof[:-1], roof[1:], strict=True):
        quad = [
            bm.verts.new((xa, y0, za)),
            bm.verts.new((xb, y0, zb)),
            bm.verts.new((xb, y1, zb)),
            bm.verts.new((xa, y1, za)),
        ]
        set_face(bm.faces.new(quad), body, layers, BUS_ROOF)
    for y, facing in ((y0, -1.0), (y1, 1.0)):
        cap = [bm.verts.new((x, y, z)) for x, z in roof]
        set_face(bm.faces.new(cap if facing > 0 else cap[::-1]), body, layers, BUS_ROOF)
    corners = ((-hw, y0), (-hw, y1), (hw, y1), (hw, y0))
    bottom = [bm.verts.new((x, y, BUS_CLEAR)) for x, y in corners]
    set_face(bm.faces.new(bottom), DARK, layers)
    add_box(bm, (-0.8, -1.2, BUS_H), (0.8, 1.6, BUS_H + 0.28), body, layers, rgb=BUS_ROOF)
    if detail:
        for side in (-1.0, 1.0):
            arm = sorted((side * hw, side * (hw + 0.24)))
            add_box(bm, (arm[0], y0 - 0.1, 2.02), (arm[1], y0 - 0.02, 2.08), DARK, layers)
            tip = side * (hw + 0.24)
            add_box(bm, (tip - 0.05, y0 - 0.14, 1.72), (tip + 0.05, y0 - 0.04, 2.1), DARK, layers)
    segments = 16 if detail else 8
    for axle in BUS_AXLES:
        for side in (-1.0, 1.0):
            wheel = Wheel(Vector((side * (hw - 0.17), axle, BUS_WHEEL_R)), BUS_WHEEL_R, 0.3, side)
            add_wheel(bm, wheel, segments, bool(detail), layers)
    return bm_to_object(bm, spec.name)


def side_quad(
    bm: bmesh.types.BMesh,
    x: float,
    a: float,
    b: float,
    z0: float,
    z1: float,
    side: float,
    rule: Face,
    rgb: tuple | None,
    layers: tuple,
) -> None:
    """Quad in the plane x = const facing outwards (side)."""
    quad = [
        bm.verts.new((x, a, z0)),
        bm.verts.new((x, b, z0)),
        bm.verts.new((x, b, z1)),
        bm.verts.new((x, a, z1)),
    ]
    set_face(bm.faces.new(quad if side > 0 else quad[::-1]), rule, layers, rgb)


def end_quad(
    bm: bmesh.types.BMesh,
    y: float,
    x0: float,
    x1: float,
    z0: float,
    z1: float,
    sign: float,
    rule: Face,
    rgb: tuple | None,
    layers: tuple,
) -> None:
    """Quad in the plane y = const facing sign * y."""
    quad = [
        bm.verts.new((x0, y, z0)),
        bm.verts.new((x1, y, z0)),
        bm.verts.new((x1, y, z1)),
        bm.verts.new((x0, y, z1)),
    ]
    set_face(bm.faces.new(quad if sign < 0 else quad[::-1]), rule, layers, rgb)


SEAT = hex_to_linear("#3a2b24")
CHROME = (0.45, 0.46, 0.47)


def build_scooter(spec: VehicleSpec, detail: int) -> bpy.types.Object:
    """Generic step-through scooter on its centre stand: round rear body, leg shield."""
    bm = bmesh.new()
    layers = face_layers(bm)
    n = 12 if detail else 6
    chrome = Face(rgb=CHROME)
    mirror = Face(rgb=(0.05, 0.05, 0.055))
    cowl = [
        (0.02, 0.5, 0.14, 0.2),
        (0.18, 0.52, 0.22, 0.24),
        (0.42, 0.53, 0.25, 0.23),
        (0.62, 0.55, 0.21, 0.19),
        (0.76, 0.6, 0.1, 0.1),
    ]
    if not detail:
        cowl = [cowl[0], cowl[2], cowl[4]]
    sections = [ellipse(y, 0.0, cz, rx, rz, n) for y, cz, rx, rz in cowl]
    add_loft(bm, sections, [(PAINT, None)], layers)
    seat = [(0.0, 0.76, 0.12, 0.05), (0.3, 0.79, 0.14, 0.055), (0.6, 0.77, 0.11, 0.05)]
    seat_face = Face(rgb=SEAT, role="trim")
    sections = [ellipse(y, 0.0, cz, rx, rz, n) for y, cz, rx, rz in seat]
    add_loft(bm, sections, [(seat_face, None)], layers)
    floor = {"top": (DARK, None)}
    add_box(bm, (-0.16, -0.42, 0.24), (0.16, 0.04, 0.31), GREY, layers, sides=floor)
    shield = [(-0.5, 0.26, 0.21), (-0.53, 0.55, 0.2), (-0.53, 0.8, 0.17), (-0.5, 0.95, 0.13)]
    if not detail:
        shield = [shield[0], shield[-1]]
    rings = [
        [bm.verts.new(p) for p in ((-w, y, z), (w, y, z), (w, y + 0.05, z), (-w, y + 0.05, z))]
        for y, z, w in shield
    ]
    for a, b in zip(rings[:-1], rings[1:], strict=True):
        for k in range(4):
            quad = [a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]]
            set_face(bm.faces.new(quad), PAINT, layers)
    set_face(bm.faces.new(rings[-1]), PAINT, layers)
    add_box(bm, (-0.03, -0.56, 0.4), (0.03, -0.5, 1.0), GREY, layers)
    add_box(bm, (-0.13, -0.6, 0.95), (0.13, -0.44, 1.1), PAINT, layers)
    add_box(bm, (-0.06, -0.62, 0.99), (0.06, -0.6, 1.07), HEAD, layers)
    add_box(bm, (-0.36, -0.53, 1.03), (0.36, -0.49, 1.07), DARK, layers)
    if detail:
        for side in (-1.0, 1.0):
            x = side * 0.3
            add_box(bm, (x - 0.01, -0.52, 1.07), (x + 0.01, -0.5, 1.2), chrome, layers)
            add_box(bm, (x - 0.05, -0.53, 1.2), (x + 0.05, -0.5, 1.27), mirror, layers)
    add_box(bm, (-0.08, -0.82, 0.42), (0.08, -0.48, 0.5), PAINT, layers)
    add_box(bm, (-0.03, -0.66, 0.22), (0.03, -0.6, 0.45), GREY, layers)
    add_box(bm, (-0.05, 0.75, 0.58), (0.05, 0.8, 0.64), TAIL, layers)
    if detail:
        plate = Face(rgb=(0.8, 0.8, 0.78))
        add_box(bm, (-0.08, 0.72, 0.42), (0.08, 0.74, 0.52), plate, layers)
    for y in (-0.63, 0.55):
        wheel = Wheel(Vector((0.0, y, 0.21)), 0.21, 0.1, 1.0)
        add_wheel(bm, wheel, 14 if detail else 7, bool(detail), layers, both=True)
    return bm_to_object(bm, spec.name)


BUILDERS = {"bus": build_bus, "scooter": build_scooter}


# --------------------------------------------------------------------------- sourced vehicles


def build_sourced(spec: VehicleSpec, src: Path) -> tuple[bpy.types.Object, list[Wheel], tuple]:
    """Import, colour, orient and scale a downloaded vehicle; returns body, wheels, scale."""
    objs = import_flat(src / spec.source)
    lo, hi = bounds_of(objs)
    wheel_objs = [obj for obj in objs if spec.wheels and spec.wheels in obj.name]
    body_objs = [obj for obj in objs if obj not in wheel_objs]
    for obj in body_objs:
        apply_faces(obj, spec, lo, hi)
    wheels = measure_wheels(wheel_objs, float((lo[1] + hi[1]) / 2)) if wheel_objs else []
    for obj in wheel_objs:
        bpy.data.objects.remove(obj)
    body = join(body_objs, spec.name)
    body.data.materials.clear()
    # Front check: lamps marked as heads must sit at -y.
    colour, paint, glow, role = read_face_attrs(body.data)
    centres = np.empty(len(body.data.polygons) * 3)
    body.data.polygons.foreach_get("center", centres)
    centres = centres.reshape(-1, 3)
    heads = centres[role == ROLES.index("head")]
    tails = centres[role == ROLES.index("tail")]
    if len(heads) and len(tails) and heads[:, 1].mean() > tails[:, 1].mean():
        raise RuntimeError(f"{spec.name}: lamps say the front is +y; add a turn to the spec")
    size = (float(hi[0] - lo[0]), float(hi[1] - lo[1]), float(hi[2] - lo[2]))
    scale = scale_factors(spec, size)
    centre = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
    body.data.transform(Matrix.Diagonal((*scale, 1.0)) @ Matrix.Translation(-centre))
    for wheel in wheels:
        local = wheel.centre - centre
        wheel.centre = Vector((local.x * scale[0], local.y * scale[1], local.z * scale[2]))
        wheel.radius *= min(scale[1], scale[2])
        wheel.width *= scale[0]
    if spec.sign_depth_m:
        light_sign(body, spec.sign_depth_m)
    return body, wheels, scale


def add_stripe(obj: bpy.types.Object, spec: VehicleSpec, samples: int) -> int:
    """Blue band on both body sides (taxi), laid onto the surface found by rays from the side.

    Returns the number of triangles added. Gaps where the side turns away (wheel arches) stay
    open, so the band follows the doors.
    """
    if not spec.stripe:
        return 0
    mesh = obj.data
    points = positions(mesh)
    height = float(np.quantile(points[:, 2], 0.98))
    z0, z1 = (share * height for share in spec.stripe)
    tree = BVHTree.FromPolygons(
        [v.co.copy() for v in mesh.vertices], [list(poly.vertices) for poly in mesh.polygons]
    )
    y_low = float(points[:, 1].min()) + 0.5
    y_high = float(points[:, 1].max()) - 0.45
    bm = bmesh.new()
    bm.from_mesh(mesh)
    layers = face_layers(bm)
    added = 0
    for side in (-1.0, 1.0):
        row: list[tuple[Vector, Vector] | None] = []
        for y in np.linspace(y_low, y_high, samples):
            pair = []
            for z in (z0, z1):
                hit, normal, _index, _distance = tree.ray_cast(
                    Vector((side * 5.0, float(y), z)), Vector((-side, 0.0, 0.0))
                )
                if hit is None or abs(normal.x) < 0.45:
                    break
                pair.append(Vector((hit.x + side * 0.008, float(y), z)))
            row.append((pair[0], pair[1]) if len(pair) == 2 else None)
        for a, b in zip(row[:-1], row[1:], strict=True):
            if a is None or b is None:
                continue
            quad = [bm.verts.new(a[0]), bm.verts.new(b[0]), bm.verts.new(b[1]), bm.verts.new(a[1])]
            set_face(bm.faces.new(quad if side > 0 else quad[::-1]), TAXI_BLUE, layers)
            added += 2
    bm.to_mesh(mesh)
    bm.free()
    return added


def light_sign(body: bpy.types.Object, depth: float) -> None:
    """Faces within depth of the highest point (a roof sign) glow; the sign keeps its colour."""
    mesh = body.data
    colour, paint, glow, role = read_face_attrs(mesh)
    height = float(positions(mesh)[:, 2].max())
    centres = np.empty(len(mesh.polygons) * 3)
    mesh.polygons.foreach_get("center", centres)
    pick = centres.reshape(-1, 3)[:, 2] > height - depth
    glow[pick] = 1.0
    write_face_attrs(mesh, colour, paint, glow, role)


# --------------------------------------------------------------------------- levels of detail


def merge_close(obj: bpy.types.Object, distance: float) -> None:
    """Weld vertices closer than distance, so decimation sees one surface."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=distance)
    bm.to_mesh(obj.data)
    bm.free()


def decimated(obj: bpy.types.Object, target: int, name: str) -> bpy.types.Object:
    """Copy decimated to about target triangles; face attributes survive."""
    copy = copy_object(obj, name)
    current = triangle_count(copy.data)
    if current > target * 1.02:
        modifier = copy.modifiers.new("decimate", "DECIMATE")
        modifier.ratio = target / current
        modifier.use_collapse_triangulate = True
        graph = bpy.context.evaluated_depsgraph_get()
        mesh = bpy.data.meshes.new_from_object(
            copy.evaluated_get(graph), preserve_all_data_layers=True, depsgraph=graph
        )
        copy.modifiers.clear()
        copy.data = mesh
    return copy


def wheels_object(wheels: list[Wheel], segments: int, rim: bool, name: str) -> bpy.types.Object:
    """All wheels as one object."""
    bm = bmesh.new()
    layers = face_layers(bm)
    for wheel in wheels:
        centre = Vector((wheel.centre.x, wheel.centre.y, wheel.radius))
        lifted = Wheel(centre, wheel.radius, wheel.width, wheel.side)
        add_wheel(bm, lifted, segments, rim, layers)
    return bm_to_object(bm, name)


def dominant_colour(colour: np.ndarray, paint: np.ndarray, areas: np.ndarray) -> Face:
    """Face rule of the colour that covers the largest area (a bus is yellow, not beige)."""
    keys = np.round(colour * 20).astype(int)
    _unique, inverse = np.unique(keys, axis=0, return_inverse=True)
    inverse = inverse.ravel()
    best = int(np.argmax(np.bincount(inverse, weights=areas)))
    pick = inverse == best
    rgb = tuple(np.average(colour[pick], axis=0, weights=areas[pick]).tolist())
    painted = float(np.average(paint[pick], weights=areas[pick]) > 0.5)
    return Face(rgb=rgb, paint=painted, role="body")


def box_hull(lod0: bpy.types.Object, name: str, spec: VehicleSpec) -> bpy.types.Object:
    """Simplest level, at most three boxes: lower body, glass cabin, tall rear (van, truck)."""
    mesh = lod0.data
    colour, paint, glow, role = read_face_attrs(mesh)
    points = positions(mesh)
    count = len(mesh.polygons)
    centres = np.empty(count * 3)
    mesh.polygons.foreach_get("center", centres)
    centres = centres.reshape(-1, 3)
    areas = np.empty(count)
    mesh.polygons.foreach_get("area", areas)
    normals = np.empty(count * 3)
    mesh.polygons.foreach_get("normal", normals)
    sideways = np.abs(normals.reshape(-1, 3)[:, 0]) > 0.6
    height = float(points[:, 2].max())
    half_x = float(np.quantile(np.abs(points[:, 0]), 0.97))
    y0 = float(points[:, 1].min())
    y1 = float(points[:, 1].max())
    body = (role == ROLES.index("body")) & sideways
    if body.any():
        shell = dominant_colour(colour[body], paint[body], areas[body])
    else:
        shell = Face(rgb=(0.5, 0.5, 0.5), role="body")
    glass = role == ROLES.index("glass")
    up = (normals.reshape(-1, 3)[:, 2] > 0.6) & ~glass
    roof_face = dominant_colour(colour[up], paint[up], areas[up]) if up.any() else shell
    roof = {"top": (roof_face, None)}
    bm = bmesh.new()
    layers = face_layers(bm)
    # Without wheels the body comes down close to the ground: no bright gap far off.
    floor = min(height * 0.12, 0.08)
    if spec.kind == "scooter" or not glass.any():
        add_box(bm, (-0.2, y0 + 0.37, floor), (0.2, y1, height * 0.6), shell, layers)
        add_box(bm, (-0.14, y0 + 0.2, floor), (0.14, y0 + 0.37, height * 0.86), shell, layers)
        return bm_to_object(bm, name)
    belt = float(np.quantile(centres[glass, 2], 0.05)) - 0.04
    gy0 = float(centres[glass, 1].min())
    gy1 = float(centres[glass, 1].max())
    cab = points[(points[:, 1] >= gy0) & (points[:, 1] <= gy1)]
    top = float(np.quantile(cab[:, 2], 0.98))
    rear = points[points[:, 1] > gy1 + 0.05]
    rear_top = float(np.quantile(rear[:, 2], 0.98)) if len(rear) else belt
    if rear_top > belt + 0.15:
        # Tall rear (cargo box or van body): opaque up to its own roof.
        add_box(bm, (-half_x, y0, floor), (half_x, gy1, belt), shell, layers)
        add_box(bm, (-half_x, gy1, floor), (half_x, y1, rear_top), shell, layers, sides=roof)
    else:
        add_box(bm, (-half_x, y0, floor), (half_x, y1, belt), shell, layers)
    inset = half_x * (0.12 if spec.kind in ("car", "taxi") else 0.01)
    add_box(bm, (-half_x + inset, gy0, belt), (half_x - inset, gy1, top), GLASS, layers, sides=roof)
    return bm_to_object(bm, name)


def top_glow(obj: bpy.types.Object) -> np.ndarray:
    """Mask of the glowing faces in the top quarter of the height (a roof or route sign)."""
    mesh = obj.data
    _colour, _paint, glow, _role = read_face_attrs(mesh)
    centres = np.empty(len(mesh.polygons) * 3)
    mesh.polygons.foreach_get("center", centres)
    top = float(positions(mesh)[:, 2].max())
    return (glow > 0.5) & (centres.reshape(-1, 3)[:, 2] > top * 0.75)


def with_sign(level: bpy.types.Object, lod0: bpy.types.Object, name: str) -> bpy.types.Object:
    """A coarse level that lost the glowing sign of lod0 gets it back as one glowing box."""
    pick = top_glow(lod0)
    if not pick.any() or top_glow(level).any():
        return level
    mesh = lod0.data
    colour, _paint, _glow, _role = read_face_attrs(mesh)
    corners = sorted({v for i in np.flatnonzero(pick) for v in mesh.polygons[int(i)].vertices})
    points = positions(mesh)[corners]
    low = tuple((points.min(axis=0) - 0.01).tolist())
    high = tuple((points.max(axis=0) + 0.01).tolist())
    rgb = tuple(colour[pick].mean(axis=0).tolist())
    bm = bmesh.new()
    add_box(bm, low, high, Face(rgb=rgb, glow=1.0, role="head"), face_layers(bm))
    return join([level, bm_to_object(bm, name + "_sign")], name)


# --------------------------------------------------------------------------- export


def prepare_export(obj: bpy.types.Object) -> int:
    """Triangulate, split every edge and turn face attributes into vertex data for glTF."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.split_edges(bm, edges=bm.edges)
    bm.to_mesh(mesh)
    bm.free()
    colour, paint, glow, _role = read_face_attrs(mesh)
    count = len(mesh.vertices)
    per_vertex_colour = np.ones((count, 4), dtype=np.float32)
    per_vertex_paint = np.zeros(count, dtype=np.float32)
    per_vertex_glow = np.zeros(count, dtype=np.float32)
    for index, polygon in enumerate(mesh.polygons):
        for vertex in polygon.vertices:
            per_vertex_colour[vertex, :3] = colour[index]
            per_vertex_paint[vertex] = paint[index]
            per_vertex_glow[vertex] = glow[index]
    for name in ("sec_col", "sec_paint", "sec_glow", "sec_role"):
        mesh.attributes.remove(mesh.attributes[name])
    layer = mesh.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    layer.data.foreach_set("color", per_vertex_colour.ravel())
    mesh.color_attributes.active_color = layer
    mesh.color_attributes.render_color_index = 0
    for name, values in (("_PAINT", per_vertex_paint), ("_GLOW", per_vertex_glow)):
        attribute = mesh.attributes.new(name, "FLOAT", "POINT")
        attribute.data.foreach_set("value", values)
    mesh.polygons.foreach_set("use_smooth", np.zeros(len(mesh.polygons), dtype=bool))
    material = bpy.data.materials.get("vehicle") or bpy.data.materials.new("vehicle")
    material.use_nodes = True
    node = principled(material)
    node.inputs["Roughness"].default_value = 0.55
    if not any(n.type == "VERTEX_COLOR" for n in material.node_tree.nodes):
        attribute_node = material.node_tree.nodes.new("ShaderNodeVertexColor")
        attribute_node.layer_name = "Col"
        material.node_tree.links.new(attribute_node.outputs["Color"], node.inputs["Base Color"])
    mesh.materials.clear()
    mesh.materials.append(material)
    mesh.update()
    return triangle_count(mesh)


def export(obj: bpy.types.Object, path: Path, spec: VehicleSpec) -> None:
    """Write one object as binary glTF with vertex colours and the custom attributes."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_normals=True,
        export_tangents=False,
        export_texcoords=False,
        export_attributes=True,
        export_materials="EXPORT",
        export_image_format="NONE",
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=True,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_copyright=credit_line(spec),
    )


def to_web(point: np.ndarray | list[float]) -> list[float]:
    """Blender (x, y, z up) to glTF (x, y up, z) coordinates, millimetres."""
    return [round(float(point[0]), 3), round(float(point[2]), 3), round(float(-point[1]), 3)]


def sha256_of(path: Path) -> str:
    """Hex sha256 of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build(spec: VehicleSpec, src: Path, out_dir: Path) -> dict | None:
    """Build the three levels and the manifest of one vehicle."""
    reset_scene()
    target = out_dir / spec.name
    target.mkdir(parents=True, exist_ok=True)
    wheels: list[Wheel] = []
    if spec.builder:
        body = BUILDERS[spec.builder](spec, 1)
        simple = BUILDERS[spec.builder](spec, 0)
    else:
        source = src / spec.source
        if not source.is_file():
            LOG.warning("%s: source %s missing, skipped", spec.name, source)
            return None
        body, wheels, _scale = build_sourced(spec, src)
        merge_close(body, 0.002)
        simple = None
    lod_targets = spec.triangles
    levels: list[bpy.types.Object] = []
    if spec.builder:
        levels = [body, simple]
    else:
        fine_wheels = wheels_object(wheels, 12, True, "wheels0")
        coarse_wheels = wheels_object(wheels, 7, False, "wheels1")
        stripe = (2 * 2 * 27, 2 * 2 * 7) if spec.stripe else (0, 0)
        fine_target = lod_targets[0] - triangle_count(fine_wheels.data) - stripe[0]
        coarse_target = lod_targets[1] - triangle_count(coarse_wheels.data) - stripe[1]
        fine = decimated(body, fine_target, "lod0")
        coarse = decimated(body, coarse_target, "lod1")
        add_stripe(fine, spec, 28)
        add_stripe(coarse, spec, 8)
        if spec.sign_depth_m:
            # The simplified roof keeps no sign: only its lamps may glow.
            colour, paint, glow, role = read_face_attrs(coarse.data)
            lamps = (role == ROLES.index("head")) | (role == ROLES.index("tail"))
            write_face_attrs(coarse.data, colour, paint, np.where(lamps, glow, 0.0), role)
        levels = [join([fine, fine_wheels], "lod0"), join([coarse, coarse_wheels], "lod1")]
    # Origin: ground under the middle of the footprint.
    points = np.concatenate([positions(level.data) for level in levels])
    low = points.min(axis=0)
    high = points.max(axis=0)
    shift = Matrix.Translation((-(low[0] + high[0]) / 2, -(low[1] + high[1]) / 2, -low[2]))
    for level in levels:
        level.data.transform(shift)
    levels.append(box_hull(levels[0], "lod2", spec))
    # Taxi signs and bus route signs stay lit on every level (no pop at night).
    levels[1] = with_sign(levels[1], levels[0], "lod1")
    levels[2] = with_sign(levels[2], levels[0], "lod2")
    stats = {}
    hull = positions(levels[2].data)
    hull_low, hull_high = hull.min(axis=0), hull.max(axis=0)
    lod0_points = positions(levels[0].data)
    lo, hi = lod0_points.min(axis=0), lod0_points.max(axis=0)
    colour, paint, glow, role = read_face_attrs(levels[0].data)
    centres = np.empty(len(levels[0].data.polygons) * 3)
    levels[0].data.polygons.foreach_get("center", centres)
    centres = centres.reshape(-1, 3)
    lamps = {
        kind: [to_web(c) for c in (centres[role == ROLES.index(kind)].mean(axis=0),)]
        if (role == ROLES.index(kind)).any()
        else []
        for kind in ("head", "tail")
    }
    files = {}
    for index, level in enumerate(levels):
        triangles = prepare_export(level)
        name = f"lod{index}.glb"
        export(level, target / name, spec)
        stats[f"lod{index}"] = triangles
        files[name] = {"bytes": (target / name).stat().st_size, "sha256": sha256_of(target / name)}
    if stats["lod0"] > spec.triangles[0] or stats["lod2"] >= 40:
        LOG.warning("%s: over budget %s", spec.name, stats)
    # Solid box from the ground to the top of the hull (mirrors left out).
    half = [
        (hull_high[0] - hull_low[0]) / 2,
        hull_high[2] / 2,
        (hull_high[1] - hull_low[1]) / 2,
    ]
    manifest = {
        "name": spec.name,
        "kind": spec.kind,
        "title": spec.title,
        "author": spec.author,
        "author_url": spec.author_url,
        "source": spec.page_url,
        "license": spec.license,
        "license_url": {"CC-BY-4.0": CC_BY_URL, "CC0-1.0": CC0_URL}.get(spec.license, ""),
        "changes": spec.changes,
        "size_m": {
            "x": round(float(hi[0] - lo[0]), 3),
            "y": round(float(hi[2] - lo[2]), 3),
            "z": round(float(hi[1] - lo[1]), 3),
        },
        "bounds": {
            "min": [round(float(lo[0]), 3), round(float(lo[2]), 3), round(float(-hi[1]), 3)],
            "max": [round(float(hi[0]), 3), round(float(hi[2]), 3), round(float(-lo[1]), 3)],
        },
        "origin": "ground",
        "front": "+z",
        "collider": {
            "centre": [0.0, round(float(hull_high[2]) / 2, 3), 0.0],
            "half": [round(float(v), 3) for v in half],
        },
        "triangles": stats,
        "vertex_colours": True,
        "attributes": ["COLOR_0", "_PAINT", "_GLOW"],
        "paint": {"palette": list(spec.palette)} if spec.palette else None,
        "glow": bool((glow > 0.5).any()),
        "lamps": lamps,
        "texture_px": 0,
        "files": files,
        "built_with": f"Blender {bpy.app.version_string}",
    }
    (target / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
    LOG.info("%s: size %s, triangles %s", spec.name, manifest["size_m"], stats)
    return manifest


def main() -> None:
    """Build the vehicles named on the command line, or all of them."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--src", default="assets-incoming", help="folder with the downloads")
    parser.add_argument("--out", required=True, help="staging folder for the built sets")
    parser.add_argument("--only", default="", help="comma separated names")
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = parser.parse_args(argv)
    wanted = {name for name in args.only.split(",") if name}
    unknown = wanted - {spec.name for spec in SPECS}
    if unknown:
        raise SystemExit(f"unknown vehicles: {sorted(unknown)}")
    out_dir = Path(args.out)
    built = []
    for spec in SPECS:
        if wanted and spec.name not in wanted:
            continue
        if build(spec, Path(args.src), out_dir):
            built.append(spec.name)
    LOG.info("built: %s", built)


main()
