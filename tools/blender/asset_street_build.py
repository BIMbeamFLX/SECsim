"""Build the street furniture set: street props, facade items, planters and plant sets.

Run from the repository root (textures first, see asset_street_textures.py):
  blender --background --factory-startup --python tools/blender/asset_street_build.py --
      [--sources DIR] [--textures .cache/street/textures] [--out DIR] [--only a,b]
      [--no-veg]
DIR (default: the repository root) holds assets-incoming/polyhaven/models/... (tools.assets)
and assets-incoming/sketchfab/<name>/model.glb (tools.assets.sketchfab).
Output per prop: <out>/<name>/{lod0.glb, lod1.glb, manifest.json} in the format of
tools/blender/prop_build.py (origin at the foot, or on the wall plane for facade items, front
towards +z, metres); plant sets in the format of veg_build.py below <out>/veg/.
Then run asset_street_finish.py (licence stamp, tier copies, smaller PNGs, index).
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import shutil
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))

import veg_build  # noqa: E402
import veg_core  # noqa: E402
from asset_street_specs import (  # noqa: E402
    AGAVE_VEG,
    ASSETS,
    OUTPUT_DIR,
    VEG_GROUPS,
    Asset,
    SourcePart,
    VegGroup,
    region_uv,
    sign_by_name,
)
from prop_core import lost_slices  # noqa: E402

LOG = logging.getLogger("asset_street_build")
ROOT = Path(__file__).resolve().parents[2]
DEFAULT_TEXTURES = Path(".cache/street/textures")
# Colour behind see-through parts of opaque props (fan grilles), sRGB.
DARK_SRGB = (0.07, 0.075, 0.08)
SOIL_SRGB = (0.27, 0.18, 0.12)
GUTTER = 2
FLAT_PX = 16

V3 = tuple[float, float, float]
UV = tuple[float, float]


# --- small Blender helpers -----------------------------------------------------------------


def reset_scene() -> None:
    """Start from an empty file."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def linear_to_srgb(value: float) -> float:
    """sRGB transfer function for one channel."""
    return value * 12.92 if value <= 0.0031308 else 1.055 * value ** (1 / 2.4) - 0.055


def principled(material: bpy.types.Material | None) -> bpy.types.Node | None:
    """The Principled BSDF node of a material."""
    if not material or not material.node_tree:
        return None
    return next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def make_principled(material: bpy.types.Material) -> None:
    """Rebuild an unlit material (emission and transparency mix, as KHR_materials_unlit
    imports) as a principled one with the same image as base colour and alpha."""
    if not material.node_tree or principled(material) is not None:
        return
    tree = material.node_tree
    texture = next((n for n in tree.nodes if n.type == "TEX_IMAGE" and n.image), None)
    output = next((n for n in tree.nodes if n.type == "OUTPUT_MATERIAL"), None)
    if texture is None or output is None:
        return
    node = tree.nodes.new("ShaderNodeBsdfPrincipled")
    node.inputs["Roughness"].default_value = 0.8
    tree.links.new(texture.outputs["Color"], node.inputs["Base Color"])
    if texture.image.channels == 4:
        tree.links.new(texture.outputs["Alpha"], node.inputs["Alpha"])
    tree.links.new(node.outputs["BSDF"], output.inputs["Surface"])


def brighten_flat(material: bpy.types.Material, factor: float) -> None:
    """Scale the sRGB base colour of an untextured material (dark sources)."""
    node = principled(material)
    if factor == 1.0 or node is None or node.inputs["Base Color"].is_linked:
        return
    socket = node.inputs["Base Color"]
    srgb = [min(1.0, linear_to_srgb(c) * factor) for c in socket.default_value[:3]]
    linear = [((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92 for c in srgb]
    socket.default_value = (*linear, socket.default_value[3])


def image_behind(socket: bpy.types.NodeSocket) -> bpy.types.Image | None:
    """Follow links back from a socket to the first image texture."""
    for _ in range(6):
        if not socket.is_linked:
            return None
        node = socket.links[0].from_node
        if node.type == "TEX_IMAGE":
            return node.image
        socket = next((item for item in node.inputs if item.is_linked), None)
        if socket is None:
            return None
    return None


def positions(mesh: bpy.types.Mesh) -> np.ndarray:
    """Vertex positions as an (n, 3) array."""
    flat = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get("co", flat)
    return flat.reshape(-1, 3)


def triangle_count(mesh: bpy.types.Mesh) -> int:
    """Number of triangles after triangulation."""
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def mesh_arrays(mesh: bpy.types.Mesh) -> tuple[np.ndarray, np.ndarray]:
    """Vertex positions and triangles of a mesh."""
    mesh.calc_loop_triangles()
    tris = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64)
    mesh.loop_triangles.foreach_get("vertices", tris)
    return positions(mesh), tris.reshape(-1, 3)


def select_only(objects: list[bpy.types.Object]) -> None:
    """Select exactly these objects and make the first active."""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def join(objects: list[bpy.types.Object], name: str) -> bpy.types.Object:
    """Join objects into the first one."""
    select_only(objects)
    if len(objects) > 1:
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


def transform(obj: bpy.types.Object, matrix: Matrix) -> None:
    """Apply a matrix to the mesh data."""
    obj.data.transform(matrix)
    obj.data.update()


# --- geometry kit for the built props ------------------------------------------------------


def turn(yaw: float, offset: V3 = (0.0, 0.0, 0.0)) -> Matrix:
    """Rotation about z by yaw radians, then a shift."""
    return Matrix.Translation(offset) @ Matrix.Rotation(yaw, 4, "Z")


def tilt(axis: str, angle: float, pivot: V3) -> Matrix:
    """Rotation by angle (radians) about an axis through a pivot point."""
    return (
        Matrix.Translation(pivot)
        @ Matrix.Rotation(angle, 4, axis)
        @ Matrix.Translation((-pivot[0], -pivot[1], -pivot[2]))
    )


class Kit:
    """Mesh under construction: polygons with their own corners and UVs in texture regions."""

    def __init__(self, layout: str) -> None:
        self.layout = layout
        self.points: list[V3] = []
        self.faces: list[tuple[int, ...]] = []
        self.uvs: list[list[UV]] = []
        self.smooth: list[bool] = []

    def area(self, region: str, frac: tuple[float, float, float, float] = (0, 0, 1, 1)) -> tuple:
        """UV rectangle of a region, optionally a sub rectangle (fractions)."""
        u0, v0, u1, v1 = region_uv(self.layout, region)
        a0, b0, a1, b1 = frac
        return (u0 + (u1 - u0) * a0, v0 + (v1 - v0) * b0, u0 + (u1 - u0) * a1, v0 + (v1 - v0) * b1)

    def face(
        self, points: list[V3], uvs: list[UV], smooth: bool = False, xf: Matrix | None = None
    ) -> None:
        """Add one polygon; points counter-clockwise seen from outside."""
        start = len(self.points)
        for p in points:
            q = xf @ Vector(p) if xf else Vector(p)
            self.points.append((q.x, q.y, q.z))
        self.faces.append(tuple(range(start, start + len(points))))
        self.uvs.append(list(uvs))
        self.smooth.append(smooth)

    def quad(
        self, corners: list[V3], rect: tuple, smooth: bool = False, xf: Matrix | None = None
    ) -> None:
        """Quad mapped onto a UV rectangle: corners start bottom left, counter-clockwise."""
        u0, v0, u1, v1 = rect
        self.face(corners, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], smooth, xf)

    def box(
        self,
        lo: V3,
        hi: V3,
        region: str,
        xf: Matrix | None = None,
        tile_m: float = 0.0,
        skip: str = "",
    ) -> None:
        """Axis-aligned box (then xf); each face fills the region or tile_m metres of it."""
        x0, y0, z0 = lo
        x1, y1, z1 = hi
        faces = {
            "+x": ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], y1 - y0, z1 - z0),
            "-x": ([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], y1 - y0, z1 - z0),
            "+y": ([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], x1 - x0, z1 - z0),
            "-y": ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], x1 - x0, z1 - z0),
            "+z": ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], x1 - x0, y1 - y0),
            "-z": ([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], x1 - x0, y1 - y0),
        }
        for key, (corners, a, b) in faces.items():
            if key in skip:
                continue
            frac = (0, 0, 1, 1)
            if tile_m:
                frac = (0, 0, min(1.0, a / tile_m), min(1.0, b / tile_m))
            self.quad(corners, self.area(region, frac), xf=xf)

    def hexa(self, bottom: list[V3], top: list[V3], region: str, skip: str = "") -> None:
        """Six-sided solid from four bottom and four top corners (counter-clockwise from above)."""
        rect = self.area(region)
        for i in range(4):
            j = (i + 1) % 4
            self.quad([bottom[i], bottom[j], top[j], top[i]], rect)
        if "+z" not in skip:
            self.quad(list(top), rect)
        if "-z" not in skip:
            self.quad([bottom[3], bottom[2], bottom[1], bottom[0]], rect)

    def lathe(
        self,
        profile: list[tuple[float, float]],
        sides: int,
        region: str,
        centre: V3 = (0.0, 0.0, 0.0),
        scale: tuple[float, float] = (1.0, 1.0),
        cap_top: bool = False,
        cap_bottom: bool = False,
        smooth: bool = True,
        xf: Matrix | None = None,
        v_span: tuple[float, float] = (0.0, 1.0),
    ) -> None:
        """Surface of revolution about z; u runs round (0.5 faces -y), v along the profile."""
        u0, v0, u1, v1 = self.area(region)
        start = -1.5 * math.pi
        lengths = [0.0]
        for (r0, z0), (r1, z1) in zip(profile, profile[1:], strict=False):
            lengths.append(lengths[-1] + math.hypot(r1 - r0, z1 - z0))
        total = lengths[-1] or 1.0
        cx, cy, cz = centre

        def at(i: int, j: int) -> V3:
            a = start + 2 * math.pi * i / sides
            r, z = profile[j]
            return (cx + r * math.cos(a) * scale[0], cy + r * math.sin(a) * scale[1], cz + z)

        def uv(i: int, j: int) -> UV:
            t = v_span[0] + (v_span[1] - v_span[0]) * lengths[j] / total
            return (u0 + (u1 - u0) * i / sides, v0 + (v1 - v0) * t)

        for j in range(len(profile) - 1):
            for i in range(sides):
                self.face(
                    [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)],
                    [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)],
                    smooth,
                    xf,
                )

        def cap(j: int, upward: bool) -> None:
            ring = list(range(sides)) if upward else list(reversed(range(sides)))
            corners = [at(i, j) for i in ring]
            angles = [start + 2 * math.pi * i / sides for i in ring]
            uvs = [
                (
                    u0 + (u1 - u0) * (0.5 + 0.5 * math.cos(a)),
                    v0 + (v1 - v0) * (0.5 + 0.5 * math.sin(a)),
                )
                for a in angles
            ]
            self.face(corners, uvs, False, xf)

        if cap_top and profile[-1][0] > 1e-6:
            cap(len(profile) - 1, True)
        if cap_bottom and profile[0][0] > 1e-6:
            cap(0, False)

    def tube(self, a: V3, b: V3, radius: float, sides: int, region: str, caps: str = "end") -> None:
        """Cylinder from a to b; caps "end" (at b), "both" or "none"."""
        direction = Vector(b) - Vector(a)
        rotation = direction.to_track_quat("Z", "Y").to_matrix().to_4x4()
        xf = Matrix.Translation(a) @ rotation
        self.lathe(
            [(radius, 0.0), (radius, direction.length)],
            sides,
            region,
            cap_top=caps != "none",
            cap_bottom=caps == "both",
            xf=xf,
        )

    def plate(
        self,
        outline: list[UV],
        size: tuple[float, float],
        centre: V3,
        thickness: float,
        front: str,
        back: str,
        rim: bool = True,
    ) -> None:
        """Flat plate in the x-z plane facing -y; the front maps the outline onto a region."""
        w, h = size
        cx, cy, cz = centre
        f0, g0, f1, g1 = self.area(front)
        b0, c0, b1, c1 = self.area(back)
        pts_front = [
            (cx + (u - 0.5) * w, cy - thickness / 2, cz + (v - 0.5) * h) for u, v in outline
        ]
        pts_back = [(x, cy + thickness / 2, z) for x, _, z in pts_front]
        self.face(pts_front, [(f0 + (f1 - f0) * u, g0 + (g1 - g0) * v) for u, v in outline])
        self.face(
            list(reversed(pts_back)),
            [(b0 + (b1 - b0) * u, c0 + (c1 - c0) * v) for u, v in reversed(outline)],
        )
        if not rim:
            return
        rect = (b0, c0, b0 + (b1 - b0) * 0.1, c1)
        for i in range(len(outline)):
            j = (i + 1) % len(outline)
            self.quad([pts_front[i], pts_back[i], pts_back[j], pts_front[j]], rect)

    def triangles(self) -> int:
        """Triangles after triangulation."""
        return sum(len(face) - 2 for face in self.faces)

    def to_object(self, name: str, material: bpy.types.Material) -> bpy.types.Object:
        """Mesh object: welded corners, UVs per corner, sharp edges above 50 degrees."""
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        layer = mesh.uv_layers.new(name="UVMap")
        flat_uv = [uv for face in self.uvs for uv in face]
        layer.data.foreach_set("uv", np.array(flat_uv, np.float32).ravel())
        mesh.polygons.foreach_set("use_smooth", np.array(self.smooth, bool))
        work = bmesh.new()
        work.from_mesh(mesh)
        bmesh.ops.remove_doubles(work, verts=work.verts, dist=1e-5)
        work.to_mesh(mesh)
        work.free()
        mesh.validate()
        mesh.set_sharp_from_angle(angle=math.radians(50))
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


# --- built props ----------------------------------------------------------------------------


def bin_post(kit: Kit, lod: int) -> None:
    """Litter bin (40 l) hung on a square post; opening at 0.9 m."""
    if lod == 0:
        kit.box((-0.03, 0.235, 0.0), (0.03, 0.295, 1.02), "metal", skip="-z")
        kit.box((-0.06, 0.19, 0.62), (0.06, 0.24, 0.72), "metal", skip="-z")
        kit.lathe(
            [(0.19, 0.35), (0.2, 0.42), (0.205, 0.86), (0.215, 0.9)], 12, "body", cap_bottom=True
        )
        kit.lathe([(0.215, 0.9), (0.19, 0.9), (0.185, 0.44), (0.0, 0.44)], 12, "inner")
    else:
        kit.box((-0.03, 0.235, 0.0), (0.03, 0.295, 1.0), "metal", skip="-z+z")
        kit.lathe([(0.2, 0.35), (0.21, 0.9)], 6, "body", cap_bottom=True)
        kit.lathe([(0.21, 0.9), (0.0, 0.88)], 6, "inner")


def wheelie_bin(kit: Kit, lod: int) -> None:
    """240 l wheelie bin: tapered body, lid with a front lip, handle and wheels at the back."""
    bottom = [(-0.24, -0.3, 0.06), (0.24, -0.3, 0.06), (0.24, 0.3, 0.06), (-0.24, 0.3, 0.06)]
    top = [(-0.29, -0.35, 0.97), (0.29, -0.35, 0.97), (0.29, 0.35, 0.97), (-0.29, 0.35, 0.97)]
    kit.hexa(bottom, top, "body", skip="+z")
    if lod == 0:
        kit.box((-0.3, -0.36, 0.94), (0.3, 0.36, 0.99), "body")
        kit.box((-0.31, -0.38, 0.99), (0.31, 0.37, 1.04), "lid")
        kit.box((-0.31, -0.405, 0.95), (0.31, -0.38, 1.04), "lid")
        kit.box((-0.26, 0.37, 0.9), (0.26, 0.41, 0.97), "lid")
        kit.box((-0.2, -0.32, 0.0), (0.2, -0.24, 0.07), "wheel", skip="+z")
        for x in (-0.27, 0.27):
            kit.tube((x - 0.03, 0.31, 0.1), (x + 0.03, 0.31, 0.1), 0.1, 8, "wheel", "both")
        kit.tube((-0.25, 0.31, 0.1), (0.25, 0.31, 0.1), 0.015, 4, "metal", "none")
    else:
        kit.box((-0.31, -0.39, 0.97), (0.31, 0.37, 1.04), "lid", skip="-z")
        kit.box((-0.31, 0.21, 0.0), (0.31, 0.41, 0.2), "wheel", skip="-z")


def container(kit: Kit, lod: int) -> None:
    """1100 l container on four castors, arched lid."""
    bottom = [(-0.6, -0.45, 0.2), (0.6, -0.45, 0.2), (0.6, 0.45, 0.2), (-0.6, 0.45, 0.2)]
    top = [(-0.68, -0.53, 1.2), (0.68, -0.53, 1.2), (0.68, 0.53, 1.2), (-0.68, 0.53, 1.2)]
    kit.hexa(bottom, top, "body", skip="+z")
    arch = [(-0.55, 1.2), (-0.3, 1.31), (0.0, 1.35), (0.3, 1.31), (0.55, 1.2)]
    if lod == 0:
        kit.box((-0.7, -0.55, 1.16), (0.7, 0.55, 1.21), "body")
        rect = kit.area("lid")
        for (y0, z0), (y1, z1) in zip(arch, arch[1:], strict=False):
            kit.quad([(-0.7, y0, z0), (0.7, y0, z0), (0.7, y1, z1), (-0.7, y1, z1)][::1], rect)
        for x, flip in ((-0.7, True), (0.7, False)):
            ring = [(x, y, z) for y, z in arch]
            uvs = [
                (
                    rect[0] + (rect[2] - rect[0]) * (y + 0.55) / 1.1,
                    rect[1] + (rect[3] - rect[1]) * (z - 1.2) / 0.15,
                )
                for y, z in arch
            ]
            if flip:
                kit.face(ring, uvs)
            else:
                kit.face(list(reversed(ring)), list(reversed(uvs)))
        for x in (-0.5, 0.5):
            for y in (-0.33, 0.33):
                kit.box((x - 0.05, y - 0.05, 0.12), (x + 0.05, y + 0.05, 0.2), "metal", skip="-z")
                kit.tube((x - 0.025, y, 0.07), (x + 0.025, y, 0.07), 0.07, 6, "wheel", "both")
        for x in (-0.69, 0.69):
            kit.tube((x, 0.0, 0.75), (x * 1.06, 0.0, 0.75), 0.04, 6, "metal")
    else:
        kit.box((-0.7, -0.55, 1.2), (0.7, 0.55, 1.33), "lid", skip="-z")
        kit.box((-0.58, -0.4, 0.0), (0.58, 0.4, 0.2), "wheel", skip="+z-z")


def ecoponto(kit: Kit, lod: int) -> None:
    """Three recycling bells in a row on a concrete pad: paper, packaging, glass."""
    profile = [
        (0.72, 0.1),
        (0.78, 0.45),
        (0.74, 0.85),
        (0.6, 1.18),
        (0.38, 1.42),
        (0.13, 1.53),
        (0.0, 1.55),
    ]
    coarse = [(0.74, 0.1), (0.76, 0.75), (0.5, 1.3), (0.0, 1.55)]
    for x, region in ((-1.75, "paper"), (0.0, "packaging"), (1.75, "glass")):
        if lod == 0:
            kit.lathe(profile, 14, region, centre=(x, 0.0, 0.0))
            kit.lathe([(0.06, 1.53), (0.06, 1.7), (0.0, 1.72)], 6, "knob", centre=(x, 0, 0))
        else:
            kit.lathe(coarse, 8, region, centre=(x, 0.0, 0.0))
    kit.box(
        (-2.65, -0.9, -0.05),
        (2.65, 0.9, 0.1),
        "pad",
        tile_m=2.0,
        skip="-z" if lod == 0 else "-z-y+y",
    )


def sign(kit: Kit, lod: int, name: str) -> None:
    """Road sign: plate on a round pole, clamps behind the plate."""
    spec = sign_by_name(name)
    w, h = spec.size_m
    z = spec.centre_m
    thickness = 0.02
    outline = list(spec.outline)
    pole_y = thickness / 2 + 0.035
    lo = min(v for _, v in outline)
    hi = max(v for _, v in outline)
    top = z + (hi - 0.5) * h - 0.03
    if lod == 0:
        kit.plate(outline, (w, h), (0.0, 0.0, z), thickness, "face", "back")
        kit.tube((0.0, pole_y, 0.0), (0.0, pole_y, top), 0.03, 6, "pole")
        for dz in (lo + 0.25 * (hi - lo), lo + 0.75 * (hi - lo)):
            cz = z + (dz - 0.5) * h
            kit.box((-0.04, thickness / 2, cz - 0.02), (0.04, pole_y + 0.035, cz + 0.02), "back")
    else:
        kit.plate(outline, (w, h), (0.0, 0.0, z), thickness, "face", "back", rim=False)
        kit.tube((0.0, pole_y, 0.0), (0.0, pole_y, top), 0.035, 3, "pole")


def bus_shelter(kit: Kit, lod: int) -> None:
    """Open-front shelter: four posts, sloped roof, glass back and side panels, map, bench."""
    roof = tilt("X", math.radians(-3), (0.0, 0.0, 2.45))
    kit.box((-1.8, -0.85, 2.4), (1.8, 0.85, 2.5), "roof", xf=roof)
    posts = [(-1.65, -0.62), (1.65, -0.62), (-1.65, 0.68), (1.65, 0.68)]
    for x, y in posts:
        kit.box(
            (x - 0.04, y - 0.04, 0.0),
            (x + 0.04, y + 0.04, 2.42),
            "frame",
            skip="-z+z" if lod else "-z",
        )
    glass = kit.area("glass")
    kit.quad(
        [(-1.61, 0.68, 0.15), (1.61, 0.68, 0.15), (1.61, 0.68, 2.2), (-1.61, 0.68, 2.2)], glass
    )
    kit.quad(
        [(-1.65, 0.64, 0.15), (-1.65, -0.1, 0.15), (-1.65, -0.1, 2.2), (-1.65, 0.64, 2.2)], glass
    )
    kit.box((1.62, -0.55, 0.08), (1.7, 0.6, 2.15), "frame", skip="-z")
    map_rect = kit.area("map")
    kit.quad(
        [(1.615, 0.55, 0.3), (1.615, -0.5, 0.3), (1.615, -0.5, 2.0), (1.615, 0.55, 2.0)], map_rect
    )
    kit.quad(
        [(1.705, -0.5, 0.3), (1.705, 0.55, 0.3), (1.705, 0.55, 2.0), (1.705, -0.5, 2.0)], map_rect
    )
    kit.box(
        (-1.3, 0.3, 0.44), (1.0, 0.64, 0.48), "bench", tile_m=1.0, skip="" if lod == 0 else "-z"
    )
    if lod == 0:
        for x in (-1.15, 0.85):
            kit.box((x - 0.03, 0.42, 0.0), (x + 0.03, 0.62, 0.44), "frame", skip="-z+z")
        kit.box((-1.8, -0.87, 2.38), (1.8, -0.84, 2.52), "frame", xf=roof)
        kit.box((-1.62, -0.9, 2.05), (-1.08, -0.86, 2.38), "plaque", xf=roof)


def kiosk(kit: Kit, lod: int) -> None:
    """Octagonal kiosk: stone plinth, panelled walls with two serving windows, striped awning,
    bell-shaped zinc roof with a finial. The ice cream window faces -y."""
    sides = 8
    radius = 1.15
    start = -0.5 * math.pi - math.pi / sides
    corners = [
        (
            radius * math.cos(start + 2 * math.pi * i / sides),
            radius * math.sin(start + 2 * math.pi * i / sides),
        )
        for i in range(sides + 1)
    ]
    regions = {0: "window_ice", 1: "window_news"}
    # Lathe corners sit at 90 degrees plus multiples of 45; the walls are turned by 22.5.
    octagon = turn(-math.pi / sides)
    if lod == 0:
        kit.lathe(
            [(1.22, 0.0), (1.22, 0.24), (1.15, 0.28)], sides, "plinth", smooth=False, xf=octagon
        )
    for i in range(sides):
        (x0, y0), (x1, y1) = corners[i], corners[i + 1]
        kit.quad(
            [
                (x0, y0, 0.0 if lod else 0.28),
                (x1, y1, 0.0 if lod else 0.28),
                (x1, y1, 2.35),
                (x0, y0, 2.35),
            ],
            kit.area(regions.get(i, "wall")),
        )
    if lod == 0:
        for i in (0, 1):
            a = start + 2 * math.pi * (i + 0.5) / sides
            ledge = turn(a + 0.5 * math.pi)
            kit.box(
                (-0.38, -radius * math.cos(math.pi / sides) - 0.28, 1.02),
                (0.38, -radius * math.cos(math.pi / sides) + 0.02, 1.07),
                "counter",
                xf=ledge,
            )
        kit.lathe([(1.15, 2.35), (1.3, 2.41), (1.3, 2.5)], sides, "wall", smooth=False, xf=octagon)
        kit.lathe([(1.62, 2.12), (1.3, 2.42)], sides * 2, "awning")
        kit.lathe([(1.3, 2.42), (1.62, 2.12)], sides * 2, "awning", v_span=(1.0, 0.0))
        kit.lathe(
            [(1.32, 2.5), (1.06, 2.76), (0.62, 3.14), (0.24, 3.42), (0.0, 3.5)], sides * 2, "roof"
        )
        kit.lathe([(0.07, 3.46), (0.1, 3.6), (0.035, 3.74), (0.0, 3.9)], 8, "gold")
    else:
        kit.lathe([(1.6, 2.12), (1.3, 2.35)], sides, "awning", smooth=False, xf=octagon)
        kit.lathe([(1.32, 2.35), (0.0, 3.5)], sides, "roof", smooth=False, xf=octagon)


def bench_street(kit: Kit, lod: int) -> None:
    """1.8 m bench: two cast iron frames, three seat slats and two back slats."""
    back = tilt("X", math.radians(-14), (0.0, 0.2, 0.48))
    if lod == 0:
        for x in (-0.78, 0.78):
            kit.box((x - 0.025, -0.24, 0.0), (x + 0.025, -0.18, 0.43), "iron", skip="-z")
            kit.box((x - 0.025, 0.16, 0.0), (x + 0.025, 0.22, 0.43), "iron", skip="-z")
            kit.box((x - 0.025, -0.25, 0.38), (x + 0.025, 0.24, 0.43), "iron")
            kit.box((x - 0.025, 0.17, 0.43), (x + 0.025, 0.23, 0.9), "iron", xf=back)
            kit.box((x - 0.025, -0.24, 0.6), (x + 0.025, 0.18, 0.64), "iron")
            kit.box((x - 0.025, -0.24, 0.43), (x + 0.025, -0.2, 0.6), "iron", skip="-z+z")
        for y in (-0.2, -0.07, 0.06):
            kit.box((-0.9, y, 0.43), (0.9, y + 0.11, 0.465), "wood", tile_m=1.8)
        for z in (0.58, 0.76):
            kit.box((-0.9, 0.2, z), (0.9, 0.235, z + 0.11), "wood", xf=back, tile_m=1.8)
    else:
        for x in (-0.78, 0.78):
            kit.box((x - 0.03, -0.24, 0.0), (x + 0.03, 0.22, 0.43), "iron", skip="-z")
        kit.box((-0.9, -0.2, 0.43), (0.9, 0.17, 0.465), "wood", tile_m=1.8, skip="-z")
        kit.box((-0.9, 0.2, 0.58), (0.9, 0.235, 0.87), "wood", xf=back, tile_m=1.8, skip="-z")


def agave_leaves(kit: Kit, lod: int, height: float, seed: int = 7) -> None:
    """Agave rosette: folded, tapering leaves curving out; v runs base to tip."""
    count, segments = {0: (22, 3), 1: (13, 2), 2: (10, 1)}[lod]
    rng = np.random.default_rng(seed)
    golden = math.pi * (3 - math.sqrt(5))
    rect = kit.area("leaf")
    u0, v0, u1, v1 = rect
    for k in range(count):
        inner = k / max(1, count - 1)  # 0 = outermost, 1 = innermost
        phi = k * golden + rng.uniform(-0.15, 0.15)
        length = height * (1.25 - 0.45 * inner) * rng.uniform(0.9, 1.08)
        rise = math.radians(28 + 52 * inner + rng.uniform(-6, 6))
        droop = math.radians(30 - 22 * inner)
        width = length * (0.16 if lod < 2 else 0.2)
        fold = width * 0.35 if segments > 1 else 0.0
        direction = Vector((math.cos(phi), math.sin(phi), 0.0))
        side = Vector((-math.sin(phi), math.cos(phi), 0.0))
        spine = [Vector((0, 0, 0.04)) + direction * 0.03]
        for s in range(1, segments + 1):
            t = s / segments
            angle = rise - droop * t * t
            step = length / segments
            spine.append(
                spine[-1]
                + (direction * math.cos(angle) + Vector((0, 0, 1)) * math.sin(angle)) * step
            )
        rows: list[tuple[Vector, Vector, Vector]] = []
        for s in range(segments):
            t = s / segments
            half = width * 0.5 * min(1.0, 0.6 + 1.6 * t) * (1 - t) ** 0.6
            centre = spine[s]
            normal = side.cross(spine[s + 1] - spine[s]).normalized()
            rows.append(
                (centre - side * half, centre + normal * fold * (1 - t), centre + side * half)
            )
        tip = spine[-1]
        for s in range(segments):
            t0 = s / segments
            t1 = (s + 1) / segments
            a = rows[s]
            if s + 1 < segments:
                b = rows[s + 1]
                for c in range(2):
                    uc0 = u0 + (u1 - u0) * c * 0.5
                    uc1 = u0 + (u1 - u0) * (c + 1) * 0.5
                    kit.face(
                        [tuple(a[c]), tuple(a[c + 1]), tuple(b[c + 1]), tuple(b[c])],
                        [
                            (uc0, v0 + (v1 - v0) * t0),
                            (uc1, v0 + (v1 - v0) * t0),
                            (uc1, v0 + (v1 - v0) * t1),
                            (uc0, v0 + (v1 - v0) * t1),
                        ],
                        smooth=True,
                    )
            else:
                if segments == 1:
                    kit.face(
                        [tuple(a[0]), tuple(a[2]), tuple(tip)],
                        [(u0, v0), (u1, v0), ((u0 + u1) / 2, v1)],
                        smooth=True,
                    )
                else:
                    for c in range(2):
                        uc0 = u0 + (u1 - u0) * c * 0.5
                        uc1 = u0 + (u1 - u0) * (c + 1) * 0.5
                        kit.face(
                            [tuple(a[c]), tuple(a[c + 1]), tuple(tip)],
                            [
                                (uc0, v0 + (v1 - v0) * t0),
                                (uc1, v0 + (v1 - v0) * t0),
                                ((u0 + u1) / 2, v1),
                            ],
                            smooth=True,
                        )


BUILDERS = {
    "bin_post": bin_post,
    "wheelie_bin": wheelie_bin,
    "container": container,
    "ecoponto": ecoponto,
    "bus_shelter": bus_shelter,
    "kiosk": kiosk,
    "bench_street": bench_street,
}


def kit_for(asset: Asset, lod: int) -> Kit:
    """Run the builder of a built prop for one detail level."""
    kit = Kit(asset.layout)
    if asset.builder == "sign":
        sign(kit, lod, asset.name)
    else:
        BUILDERS[asset.builder](kit, lod)
    return kit


# --- materials ------------------------------------------------------------------------------


def image_material(
    name: str,
    base: bpy.types.Image,
    roughness: float,
    alpha: bool,
    orm: bpy.types.Image | None = None,
    normal: bpy.types.Image | None = None,
    double_sided: bool = False,
) -> bpy.types.Material:
    """Principled material the glTF exporter writes with base colour, ORM and normal maps."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = not (double_sided or alpha)
    tree = material.node_tree
    node = principled(material)
    node.inputs["Roughness"].default_value = roughness
    node.inputs["Metallic"].default_value = 0.0
    base_node = tree.nodes.new("ShaderNodeTexImage")
    base_node.image = base
    tree.links.new(base_node.outputs["Color"], node.inputs["Base Color"])
    if alpha:
        clip = tree.nodes.new("ShaderNodeMath")
        clip.operation = "ROUND"
        tree.links.new(base_node.outputs["Alpha"], clip.inputs[0])
        tree.links.new(clip.outputs["Value"], node.inputs["Alpha"])
        material.surface_render_method = "DITHERED"
    if orm is not None:
        orm_node = tree.nodes.new("ShaderNodeTexImage")
        orm_node.image = orm
        split = tree.nodes.new("ShaderNodeSeparateColor")
        tree.links.new(orm_node.outputs["Color"], split.inputs["Color"])
        tree.links.new(split.outputs["Green"], node.inputs["Roughness"])
        tree.links.new(split.outputs["Blue"], node.inputs["Metallic"])
    if normal is not None:
        normal_node = tree.nodes.new("ShaderNodeTexImage")
        normal_node.image = normal
        bump = tree.nodes.new("ShaderNodeNormalMap")
        tree.links.new(normal_node.outputs["Color"], bump.inputs["Color"])
        tree.links.new(bump.outputs["Normal"], node.inputs["Normal"])
    return material


def load_image(path: Path, colour: bool = True) -> bpy.types.Image:
    """Load an image file (kept as a file reference)."""
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    return image


def flat_material(
    name: str, srgb: tuple[float, float, float], roughness: float
) -> bpy.types.Material:
    """Untextured material with a base colour given in sRGB."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    node = principled(material)
    linear = [((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92 for c in srgb]
    node.inputs["Base Color"].default_value = (*linear, 1.0)
    node.inputs["Roughness"].default_value = roughness
    return material


# --- atlas of sourced and assembled props ---------------------------------------------------


@dataclass
class Cell:
    """One material in the atlas: its pixels per map and where it went."""

    key: str
    base: np.ndarray
    orm: np.ndarray
    normal: np.ndarray
    repeats: tuple[int, int]
    flat: bool
    x: int = 0
    y: int = 0

    @property
    def size(self) -> tuple[int, int]:
        """Width and height in texels, gutter excluded."""
        return self.base.shape[1], self.base.shape[0]


def pixels_of(image: bpy.types.Image, width: int, height: int) -> np.ndarray:
    """Pixels of an image scaled to width x height, as (height, width, 4), rows bottom-up."""
    copy = image.copy()
    if tuple(copy.size) != (width, height):
        copy.scale(width, height)
    flat = np.empty(width * height * 4, dtype=np.float32)
    copy.pixels.foreach_get(flat)
    bpy.data.images.remove(copy)
    return flat.reshape(height, width, 4)


def face_repeats(obj: bpy.types.Object, index: int) -> tuple[int, int]:
    """Shift the UVs of every face of a material into the first tile; return the repeats."""
    mesh = obj.data
    uv = mesh.uv_layers.active.data
    coords = np.empty(len(mesh.loops) * 2, np.float32)
    uv.foreach_get("uv", coords)
    coords = coords.reshape(-1, 2)
    top = np.zeros(2)
    for polygon in mesh.polygons:
        if polygon.material_index != index:
            continue
        span = slice(polygon.loop_start, polygon.loop_start + polygon.loop_total)
        coords[span] -= np.floor(coords[span].min(axis=0) + 1e-4)
        top = np.maximum(top, coords[span].max(axis=0))
    uv.foreach_set("uv", coords.ravel())
    return (min(4, max(1, math.ceil(top[0] - 1e-3))), min(4, max(1, math.ceil(top[1] - 1e-3))))


def make_cell(
    material: bpy.types.Material, edge: int, repeats: tuple[int, int], keep_alpha: bool
) -> Cell:
    """Pixels of one material: tiled textures, or a flat swatch from its base colour."""
    node = principled(material)
    base_image = image_behind(node.inputs["Base Color"]) if node else None
    if base_image is None:
        colour = node.inputs["Base Color"].default_value if node else (0.5, 0.5, 0.5, 1)
        base = np.ones((FLAT_PX - 2 * GUTTER, FLAT_PX - 2 * GUTTER, 4), np.float32)
        base[..., :3] = [linear_to_srgb(c) for c in colour[:3]]
        orm = np.ones_like(base)
        orm[..., 1] = node.inputs["Roughness"].default_value if node else 0.8
        orm[..., 2] = node.inputs["Metallic"].default_value if node else 0.0
        normal = np.ones_like(base)
        normal[..., :2] = 0.5
        return Cell(material.name, base, orm, normal, (1, 1), True)
    ru, rv = repeats
    inner = edge - 2 * GUTTER
    tile_w, tile_h = max(8, inner // ru), max(8, inner // rv)

    def tiled(image: bpy.types.Image | None, default: tuple[float, ...]) -> np.ndarray:
        if image is None:
            out = np.ones((tile_h, tile_w, 4), np.float32)
            out[..., : len(default)] = default
            return np.tile(out, (rv, ru, 1))
        return np.tile(pixels_of(image, tile_w, tile_h), (rv, ru, 1))

    base = tiled(base_image, (0.5, 0.5, 0.5, 1))
    alpha_linked = node.inputs["Alpha"].is_linked
    if alpha_linked and keep_alpha:
        base = veg_core.bleed(base)
    elif alpha_linked:
        a = base[..., 3:4]
        base[..., :3] = base[..., :3] * a + np.array(DARK_SRGB) * (1 - a)
        base[..., 3] = 1.0
    else:
        base[..., 3] = 1.0
    orm_image = image_behind(node.inputs["Roughness"])
    orm = tiled(
        orm_image,
        (1.0, node.inputs["Roughness"].default_value, node.inputs["Metallic"].default_value),
    )
    normal = tiled(image_behind(node.inputs["Normal"]), (0.5, 0.5, 1.0))
    return Cell(material.name, base, orm, normal, repeats, False)


def pack_cells(cells: list[Cell]) -> tuple[int, int]:
    """Shelf-pack cells (with gutters) into the smallest power-of-two atlas; returns (w, h)."""
    order = sorted(cells, key=lambda c: (-c.size[1], -c.size[0], c.key))
    for width in (256, 512, 1024, 2048):
        x = y = shelf = 0
        fits = True
        for cell in order:
            w, h = cell.size[0] + 2 * GUTTER, cell.size[1] + 2 * GUTTER
            if w > width:
                fits = False
                break
            if x + w > width:
                x, y, shelf = 0, y + shelf, 0
            cell.x, cell.y = x + GUTTER, y + GUTTER
            x += w
            shelf = max(shelf, h)
        height = 1 << max(0, math.ceil(math.log2(max(1, y + shelf))))
        if fits and height <= width:
            return width, height
    raise RuntimeError("atlas cells do not fit")


def build_atlas(
    objects: list[bpy.types.Object], asset: Asset, cell_px: dict[str, int], folder: Path
) -> bpy.types.Material:
    """Merge every material of the objects into one atlas material and move the UVs into it."""
    cells: dict[str, Cell] = {}
    for obj in objects:
        for index, slot in enumerate(obj.material_slots):
            material = slot.material
            if material is None or material.name in cells:
                continue
            repeats = face_repeats(obj, index)
            cells[material.name] = make_cell(
                material, cell_px.get(material.name, 512), repeats, asset.alpha
            )
    width, height = pack_cells(list(cells.values()))
    maps = {name: np.zeros((height, width, 4), np.float32) for name in ("base", "orm", "normal")}
    maps["normal"][..., :] = (0.5, 0.5, 1.0, 1.0)
    maps["orm"][..., :] = (1.0, asset.roughness, 0.0, 1.0)
    for cell in cells.values():
        w, h = cell.size
        for name, data in (("base", cell.base), ("orm", cell.orm), ("normal", cell.normal)):
            padded = np.pad(data, ((GUTTER, GUTTER), (GUTTER, GUTTER), (0, 0)), mode="edge")
            maps[name][
                cell.y - GUTTER : cell.y + h + GUTTER, cell.x - GUTTER : cell.x + w + GUTTER
            ] = padded
    covered = maps["base"][..., 3] > 0
    if asset.alpha:
        maps["base"] = veg_core.bleed(maps["base"]) if covered.any() else maps["base"]
    else:
        maps["base"][~covered, :3] = maps["base"][covered][:, :3].mean(axis=0)
        maps["base"][..., 3] = 1.0
    for obj in objects:
        mesh = obj.data
        uv = mesh.uv_layers.active.data
        coords = np.empty(len(mesh.loops) * 2, np.float32)
        uv.foreach_get("uv", coords)
        coords = coords.reshape(-1, 2)
        names = [slot.material.name if slot.material else "" for slot in obj.material_slots]
        for polygon in mesh.polygons:
            cell = cells.get(names[polygon.material_index]) if names else None
            if cell is None:
                continue
            span = slice(polygon.loop_start, polygon.loop_start + polygon.loop_total)
            w, h = cell.size
            if cell.flat:
                coords[span] = ((cell.x + w / 2) / width, (cell.y + h / 2) / height)
                continue
            ru, rv = cell.repeats
            local = np.clip(coords[span] / np.array([ru, rv]), 0.0, 1.0)
            inset = 0.5 / np.array([w, h])
            local = local * (1 - 2 * inset) + inset
            coords[span, 0] = (cell.x + local[:, 0] * w) / width
            coords[span, 1] = (cell.y + local[:, 1] * h) / height
        uv.foreach_set("uv", coords.ravel())
        mesh.materials.clear()
    textured = any(not cell.flat for cell in cells.values())
    base = save_image(f"{asset.name}_base", maps["base"], True, folder, asset.alpha)
    orm = normal = None
    if textured and not asset.alpha:
        orm = save_image(f"{asset.name}_orm", maps["orm"], False, folder, False)
        normal = save_image(f"{asset.name}_normal", maps["normal"], False, folder, False)
    material = image_material(
        asset.name,
        base,
        asset.roughness,
        asset.alpha,
        orm,
        normal,
        double_sided=asset.kind == "planter" or asset.double_sided,
    )
    for obj in objects:
        obj.data.materials.append(material)
    LOG.info("%s: atlas %dx%d, %d cells", asset.name, width, height, len(cells))
    return material


def save_image(
    name: str, pixels: np.ndarray, colour: bool, folder: Path, alpha: bool
) -> bpy.types.Image:
    """Write pixels (rows bottom-up) to a PNG in folder and return the loaded image."""
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(name, width, height, alpha=alpha)
    image.pixels.foreach_set(np.ascontiguousarray(pixels, np.float32).ravel())
    image.filepath_raw = str(folder / f"{name}.png")
    image.file_format = "PNG"
    image.save()
    image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    return image


# --- sourced parts --------------------------------------------------------------------------


def import_part(path: Path, part: SourcePart, name: str) -> bpy.types.Object:
    """Import a source, keep the wanted meshes with transforms applied, join them."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    new = [obj for obj in bpy.data.objects if obj not in before]
    meshes = [obj for obj in new if obj.type == "MESH"]
    if part.objects:
        exact = [obj for obj in meshes if obj.name in part.objects]
        meshes = exact or [o for o in meshes if any(t in o.name for t in part.objects)]
    if not meshes:
        raise RuntimeError(f"{name}: no mesh matches {part.objects} in {path}")
    for obj in meshes:
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        obj.data.transform(world)
        if world.determinant() < 0:
            obj.data.flip_normals()
    for obj in new:
        if obj not in meshes:
            bpy.data.objects.remove(obj)
    for obj in meshes:
        for slot in obj.material_slots:
            if slot.material:
                make_principled(slot.material)
                brighten_flat(slot.material, part.brighten)
    joined = join(meshes, name)
    if part.weld:
        weld(joined.data, 1e-4)
    return joined


def weld(mesh: bpy.types.Mesh, distance: float) -> None:
    """Merge coincident vertices, then split edges shared by more than two faces: the
    collapse decimation cannot go below such edges."""
    work = bmesh.new()
    work.from_mesh(mesh)
    bmesh.ops.remove_doubles(work, verts=work.verts, dist=distance)
    crowded = [edge for edge in work.edges if len(edge.link_faces) > 2]
    if crowded:
        bmesh.ops.split_edges(work, edges=crowded)
    work.to_mesh(mesh)
    work.free()
    mesh.update()


def foot_centre(points: np.ndarray) -> np.ndarray:
    """Centre of the lowest 5 % of a mesh, at its lowest height."""
    low = points[:, 2].min()
    size = points[:, 2].max() - low
    base = points[points[:, 2] <= low + size * 0.05]
    centre = (base.min(axis=0) + base.max(axis=0)) / 2
    centre[2] = low
    return centre


def place_part(obj: bpy.types.Object, part: SourcePart) -> None:
    """Turn, scale to the fit, stand foot-centred on the origin, then shift."""
    transform(obj, Matrix.Rotation(math.radians(part.yaw_deg), 4, "Z"))
    points = positions(obj.data)
    scale = 1.0
    if part.fit:
        axis = "xyz".index(part.fit[0])
        scale = part.fit[1] / float(np.ptp(points[:, axis]))
    centre = foot_centre(points)
    if part.centre == "bbox":
        centre[:2] = (points[:, :2].min(axis=0) + points[:, :2].max(axis=0)) / 2
    transform(
        obj,
        Matrix.Translation(part.offset)
        @ Matrix.Scale(scale, 4)
        @ Matrix.Translation(Vector(-centre)),
    )


def mark_glow(obj: bpy.types.Object, names: tuple[str, ...]) -> None:
    """Write _GLOW = 1 on the vertices of faces with a glowing material."""
    mesh = obj.data
    slots = [slot.material.name if slot.material else "" for slot in obj.material_slots]
    glow = np.zeros(len(mesh.vertices), np.float32)
    for polygon in mesh.polygons:
        if slots[polygon.material_index] in names:
            glow[list(polygon.vertices)] = 1.0
    if not glow.any():
        raise RuntimeError(f"{obj.name}: no faces use {names}")
    attribute = mesh.attributes.new("_GLOW", "FLOAT", "POINT")
    attribute.data.foreach_set("value", glow)


def merge_textured(obj: bpy.types.Object) -> None:
    """All faces onto the textured material with most faces (materials sharing one set)."""
    counts = np.zeros(len(obj.material_slots), np.int64)
    for polygon in obj.data.polygons:
        counts[polygon.material_index] += 1
    for index in np.argsort(-counts):
        material = obj.material_slots[int(index)].material
        node = principled(material)
        if node and image_behind(node.inputs["Base Color"]):
            mesh = obj.data
            mesh.polygons.foreach_set("material_index", np.zeros(len(mesh.polygons), np.int32))
            mesh.materials.clear()
            mesh.materials.append(material)
            return
    raise RuntimeError(f"{obj.name}: no textured material")


def decimated(obj: bpy.types.Object, target: int, name: str) -> bpy.types.Object:
    """Copy decimated to about target triangles (triangulated either way)."""
    current = triangle_count(obj.data)
    copy = copy_object(obj, name)
    triangulate = copy.modifiers.new("triangulate", "TRIANGULATE")
    triangulate.keep_custom_normals = True
    if current > target * 1.03:
        decimate = copy.modifiers.new("decimate", "DECIMATE")
        decimate.ratio = target / current
        decimate.use_collapse_triangulate = True
    graph = bpy.context.evaluated_depsgraph_get()
    evaluated = copy.evaluated_get(graph)
    mesh = bpy.data.meshes.new_from_object(
        evaluated, preserve_all_data_layers=True, depsgraph=graph
    )
    copy.modifiers.clear()
    copy.data = mesh
    return copy


def drop_small_islands(obj: bpy.types.Object, share: float) -> int:
    """Delete loose parts whose diagonal is below share of the object's; returns faces."""
    work = bmesh.new()
    work.from_mesh(obj.data)
    work.faces.ensure_lookup_table()
    points = positions(obj.data)
    limit = share * float(np.linalg.norm(points.max(axis=0) - points.min(axis=0)))
    seen: set[int] = set()
    doomed: list[bmesh.types.BMFace] = []
    for face in work.faces:
        if face.index in seen:
            continue
        island = [face]
        seen.add(face.index)
        stack = [face]
        while stack:
            current = stack.pop()
            for edge in current.edges:
                for other in edge.link_faces:
                    if other.index not in seen:
                        seen.add(other.index)
                        island.append(other)
                        stack.append(other)
        corners = np.array([v.co[:] for f in island for v in f.verts])
        if np.linalg.norm(corners.max(axis=0) - corners.min(axis=0)) < limit:
            doomed.extend(island)
    bmesh.ops.delete(work, geom=doomed, context="FACES")
    work.to_mesh(obj.data)
    work.free()
    obj.data.update()
    return len(doomed)


def make_lod(
    obj: bpy.types.Object,
    target: int,
    name: str,
    keep_outline: bool,
    reference: tuple[np.ndarray, np.ndarray] | None,
) -> bpy.types.Object:
    """Decimate; raise the target while the outline loses a height slice (thin posts)."""
    current = triangle_count(obj.data)
    reference = reference or mesh_arrays(obj.data)
    wanted = target
    while True:
        lod = decimated(obj, wanted, name)
        if not keep_outline:
            return lod
        lost = lost_slices(reference, mesh_arrays(lod.data))
        if not lost or wanted >= current:
            return lod
        bpy.data.objects.remove(lod)
        wanted = min(current, int(wanted * 1.25) + 1)


def reshade(obj: bpy.types.Object, sharp_deg: float) -> None:
    """Drop imported custom normals and shade smooth with sharp edges above an angle."""
    select_only([obj])
    if obj.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    obj.data.polygons.foreach_set("use_smooth", np.ones(len(obj.data.polygons), bool))
    obj.data.set_sharp_from_angle(angle=math.radians(sharp_deg))


# --- export and manifest --------------------------------------------------------------------


def export(obj: bpy.types.Object, path: Path, with_images: bool, alpha: bool) -> None:
    """Write one object as binary glTF (JPEG textures unless the base colour needs alpha)."""
    select_only([obj])
    image_format = ("AUTO" if alpha else "JPEG") if with_images else "NONE"
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_normals=True,
        export_tangents=False,
        export_attributes=True,
        export_materials="EXPORT",
        export_image_format=image_format,
        export_jpeg_quality=88,
        export_vertex_color="NONE",
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )


def to_web(point: np.ndarray | Vector | list[float]) -> list[float]:
    """Blender (x, y, z up) to glTF (x, y up, z) coordinates, rounded to millimetres."""
    return [round(float(point[0]), 3), round(float(point[2]), 3), round(float(-point[1]), 3)]


def write_manifest(asset: Asset, target: Path, lods: list[bpy.types.Object]) -> dict:
    """manifest.json of one prop set in the format of prop_build.py, plus sources and notes."""
    points = positions(lods[0].data)
    low, high = points.min(axis=0), points.max(axis=0)
    apex = points[int(np.argmax(points[:, 2]))]
    light = None
    glow = lods[0].data.attributes.get("_GLOW")
    if glow is not None:
        values = np.empty(len(lods[0].data.vertices), np.float32)
        glow.data.foreach_get("value", values)
        lit = points[values > 0.5]
        light = to_web((lit.min(axis=0) + lit.max(axis=0)) / 2)
    manifest = {
        "name": asset.name,
        "title": asset.title,
        "author": asset.author,
        "author_url": "",
        "source": asset.page_url,
        "license": asset.license,
        "size_m": {
            "x": round(float(high[0] - low[0]), 3),
            "y": round(float(high[2] - low[2]), 3),
            "z": round(float(high[1] - low[1]), 3),
        },
        "bounds": {
            "min": [round(float(low[0]), 3), round(float(low[2]), 3), round(float(-high[1]), 3)],
            "max": [round(float(high[0]), 3), round(float(high[2]), 3), round(float(-low[1]), 3)],
        },
        "origin": asset.origin,
        "triangles": {f"lod{i}": triangle_count(obj.data) for i, obj in enumerate(lods)},
        "materials": [asset.name],
        "alpha_materials": [asset.name] if asset.alpha else [],
        "vertex_colours": False,
        "glow": light is not None,
        "light": light,
        "apex": to_web(apex),
        "paint": None,
        "texture_px": texture_px(lods[0]),
        "files": {},
        "built_with": f"Blender {bpy.app.version_string}",
        "kind": asset.kind,
        "note": asset.note,
        "sources": [
            {"title": t, "author": a, "source": s, "license": lic}
            for t, a, s, lic in (
                asset.sources or ((asset.title, asset.author, asset.page_url, asset.license),)
            )
        ],
    }
    (target / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
    return manifest


def texture_px(obj: bpy.types.Object) -> int:
    """Longest edge of the base colour texture of an object's first material."""
    node = principled(obj.material_slots[0].material) if obj.material_slots else None
    image = image_behind(node.inputs["Base Color"]) if node else None
    return max(image.size) if image else 0


def wall_shift(objects: list[bpy.types.Object]) -> None:
    """Move the wall plane (largest y, the back) to y = 0 and the lowest point to z = 0."""
    points = positions(objects[0].data)
    low, high = points.min(axis=0), points.max(axis=0)
    move = Matrix.Translation((-(low[0] + high[0]) / 2, -high[1], -low[2]))
    for obj in objects:
        transform(obj, move)


def soil_object(asset: Asset) -> bpy.types.Object:
    """Soil surface inside the pot or box."""
    soil = asset.soil
    kit = Kit("agave")
    if soil.radius_m:
        kit.lathe(
            [(soil.radius_m, soil.height_m), (0.0, soil.height_m + 0.01)], 12, "leaf", smooth=False
        )
    else:
        w, d = soil.size_m
        kit.quad(
            [
                (-w / 2, -d / 2, soil.height_m),
                (w / 2, -d / 2, soil.height_m),
                (w / 2, d / 2, soil.height_m),
                (-w / 2, d / 2, soil.height_m),
            ],
            kit.area("leaf"),
        )
    return kit.to_object(f"{asset.name}_soil", flat_material("soil", SOIL_SRGB, 0.95))


def agave_object(
    name: str, lod: int, height: float, lift: float, material: bpy.types.Material
) -> bpy.types.Object:
    """Built agave rosette standing at a height."""
    kit = Kit("agave")
    agave_leaves(kit, lod, height)
    obj = kit.to_object(name, material)
    transform(obj, Matrix.Translation((0, 0, lift)))
    return obj


def build_asset(asset: Asset, sources: Path, textures: Path, out: Path) -> dict:
    """Build lod0.glb, lod1.glb and manifest.json of one prop set."""
    reset_scene()
    target = out / asset.name
    target.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="street_build_") as scratch:
        if asset.kind == "built":
            stem = asset.name if asset.builder == "sign" else asset.builder
            png = textures / f"{stem}.png"
            material = image_material(
                asset.name, load_image(png), asset.roughness, asset.alpha, double_sided=asset.alpha
            )
            lods = [
                kit_for(asset, lod).to_object(f"{asset.name}_lod{lod}", material) for lod in (0, 1)
            ]
        else:
            parts = []
            for index, part in enumerate(asset.parts):
                obj = import_part(sources / part.file, part, f"{asset.name}_part{index}")
                if asset.glow_materials:
                    mark_glow(obj, asset.glow_materials)
                    merge_textured(obj)
                place_part(obj, part)
                parts.append(obj)
            extras: dict[int, list[bpy.types.Object]] = {0: [], 1: []}
            cell_px = {}
            for part, obj in zip(asset.parts, parts, strict=True):
                for slot in obj.material_slots:
                    if slot.material:
                        cell_px[slot.material.name] = part.cell_px
            if asset.soil:
                soil = soil_object(asset)
                extras[0].append(soil)
                extras[1].append(copy_object(soil, f"{asset.name}_soil1"))
            if asset.builder == "agave_in_pot":
                leaf = image_material("agave_leaf", load_image(textures / "agave.png"), 0.7, False)
                for lod in (0, 1):
                    extras[lod].append(
                        agave_object(f"agave{lod}", lod, 0.45, asset.soil.height_m - 0.02, leaf)
                    )
                cell_px["agave_leaf"] = 256
            build_atlas(parts + extras[0] + extras[1], asset, cell_px, Path(scratch))
            pieces: dict[int, list[bpy.types.Object]] = {0: [], 1: []}
            hard = asset.kind == "source" and asset.outline
            for part, obj in zip(asset.parts, parts, strict=True):
                fine = make_lod(obj, part.triangles[0], f"{obj.name}_0", hard, None)
                source = fine
                if asset.sharp_deg or asset.kind == "planter":
                    # Bolts, clips and stray leaf bits would eat the budget of the far level.
                    source = copy_object(fine, f"{obj.name}_trim")
                    drop_small_islands(source, 0.12 if asset.sharp_deg else 0.05)
                # The far level keeps the outline of the near one.
                coarse = make_lod(
                    source,
                    part.triangles[1],
                    f"{obj.name}_1",
                    asset.kind == "source" and asset.far_outline,
                    mesh_arrays(fine.data),
                )
                pieces[0].append(fine)
                pieces[1].append(coarse)
            lods = []
            for lod in (0, 1):
                joined = join(pieces[lod] + extras[lod], f"{asset.name}_lod{lod}")
                if asset.sharp_deg:
                    reshade(joined, asset.sharp_deg)
                lods.append(joined)
        if asset.origin == "wall":
            wall_shift(lods)
        for lod, obj in enumerate(lods):
            export(obj, target / f"lod{lod}.glb", with_images=lod == 0, alpha=asset.alpha)
        manifest = write_manifest(asset, target, lods)
    LOG.info("%s: %s, size %s", asset.name, manifest["triangles"], manifest["size_m"])
    return manifest


# --- plant sets in veg format ---------------------------------------------------------------


def prepared_source(group: VegGroup, sources: Path, scratch: Path) -> Path:
    """Copy of a source that veg_build can read: the wanted objects only, unlit materials as
    principled ones, and a colour image for every untextured material."""
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(sources / group.file))
    tokens = [token for art in group.arts for token in art.objects]
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and tokens and not any(token in obj.name for token in tokens):
            bpy.data.objects.remove(obj)
    for material in bpy.data.materials:
        make_principled(material)
        brighten_flat(material, group.brighten)
        node = principled(material)
        if node is None or image_behind(node.inputs["Base Color"]):
            continue
        colour = [linear_to_srgb(c) for c in node.inputs["Base Color"].default_value[:3]]
        image = bpy.data.images.new(f"{material.name}_colour", 8, 8, alpha=False)
        image.pixels.foreach_set(np.tile([*colour, 1.0], 64).astype(np.float32))
        image.pack()
        texture = material.node_tree.nodes.new("ShaderNodeTexImage")
        texture.image = image
        material.node_tree.links.new(texture.outputs["Color"], node.inputs["Base Color"])
    path = scratch / f"{group.name}_prepared.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", export_image_format="AUTO", export_animations=False
    )
    return path


def bbox_foot(pos: np.ndarray) -> np.ndarray:
    """Centre of the horizontal bounding box at the lowest height."""
    centre = (pos.min(axis=0) + pos.max(axis=0)) / 2
    centre[2] = pos[:, 2].min()
    return centre


def welded_soup_object(name: str, soup: veg_core.Soup) -> bpy.types.Object:
    """veg_build.soup_object with crowded edges split, so decimation reaches its target."""
    obj = SOUP_OBJECT(name, soup)
    weld(obj.data, 1e-5)
    return obj


SOUP_OBJECT = veg_build.soup_object


def build_veg(sources: Path, textures: Path, out: Path) -> list[dict]:
    """Plant sets for the vegetation layer: decimated sources plus the built agave."""
    veg_out = out / "veg"
    veg_build.OUT = veg_out
    veg_build.soup_object = welded_soup_object
    entries: list[dict] = []
    with tempfile.TemporaryDirectory(prefix="street_veg_") as scratch:
        for group in VEG_GROUPS:
            file = prepared_source(group, sources, Path(scratch))
            atlas_px = 256 if group.flat else 1024
            veg_core.ATLAS_PX = veg_build.ATLAS_PX = atlas_px
            rects = {} if group.flat else {"": (atlas_px - 4, atlas_px - 4)}
            arts = [
                veg_build.Art(
                    name=a.name,
                    species=a.species,
                    title=a.title,
                    objects=a.objects,
                    height=a.height,
                    targets=a.targets,
                    sink=a.sink,
                    crown_at=a.crown_at,
                    wind=a.wind,
                )
                for a in group.arts
            ]
            spec = veg_build.Group(
                name=group.name,
                file=file,
                kind="generic",
                source=group.source,
                license=group.license,
                author=group.author,
                arts=arts,
                rects=rects,
            )
            # A mound has no stem: its lowest leaves lie on one side, so centre on the box.
            veg_build.foot_centre = bbox_foot if group.centre == "bbox" else veg_core.foot_centre
            entries += veg_build.build_group(spec, None)
            veg_build.foot_centre = veg_core.foot_centre
        veg_core.ATLAS_PX = veg_build.ATLAS_PX = 1024
    entries.append(build_agave_veg(textures, veg_out))
    return entries


def build_agave_veg(textures: Path, veg_out: Path) -> dict:
    """Three LODs of the built agave with its leaf texture as the atlas."""
    reset_scene()
    art = AGAVE_VEG
    directory = veg_out / art.name
    directory.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(textures / "agave.png", directory / "atlas_256.png")
    material = veg_build.atlas_material(directory / "atlas_256.png")
    image = material.node_tree.nodes["Image Texture"].image
    lods = []
    top = None
    for lod in range(3):
        kit = Kit("agave")
        agave_leaves(kit, lod, art.height * 0.8)
        obj = kit.to_object(f"agave_lod{lod}", material)
        transform(obj, Matrix.Translation((0, 0, -art.sink)))
        if top is None:
            top = positions(obj.data)
        veg_build.export_lod(obj, directory / f"lod{lod}.glb")
        lods.append({"file": f"{art.name}/lod{lod}.glb", "triangles": triangle_count(obj.data)})
    pixels = np.empty(image.size[0] * image.size[1] * 4, np.float32)
    image.pixels.foreach_get(pixels)
    colour = pixels.reshape(-1, 4)[:, :3].mean(axis=0)
    height = float(top[:, 2].max())
    return {
        "name": art.name,
        "species": art.species,
        "title": art.title,
        "height": round(height, 3),
        "crown": round(height * art.crown_at, 3),
        "colour": [round(float(c), 4) for c in colour],
        "radius": round(float(np.hypot(top[:, 0], top[:, 1]).max()), 3),
        "lods": lods,
        "atlas": {"256": f"{art.name}/atlas_256.png"},
        "alphaTest": 0.0,
        "wind": {"sway": art.wind[0], "flutter": art.wind[1]},
        "source": "tools/blender/asset_street_build.py",
        "license": "MIT",
        "author": "SECsim contributors",
    }


def main() -> None:
    """Build the requested props (all by default) and the plant sets."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sources", type=Path, default=ROOT)
    parser.add_argument("--textures", type=Path, default=DEFAULT_TEXTURES)
    parser.add_argument("--out", type=Path, default=Path(OUTPUT_DIR))
    parser.add_argument("--only", default="")
    parser.add_argument("--no-veg", action="store_true")
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = parser.parse_args(argv)
    out = args.out if args.out.is_absolute() else ROOT / args.out
    textures = args.textures if args.textures.is_absolute() else ROOT / args.textures
    wanted = {name for name in args.only.split(",") if name}
    unknown = wanted - {asset.name for asset in ASSETS} - {"veg"}
    if unknown:
        raise SystemExit(f"unknown assets: {sorted(unknown)}")
    for asset in ASSETS:
        if wanted and asset.name not in wanted:
            continue
        build_asset(asset, args.sources, textures, out)
    if not args.no_veg and (not wanted or "veg" in wanted):
        entries = build_veg(args.sources, textures, out)
        manifest = {"version": 1, "plants": sorted(entries, key=lambda e: e["name"])}
        (out / "veg" / "manifest.json").write_text(
            json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
        )
        LOG.info("veg: %s", [(e["name"], [lod["triangles"] for lod in e["lods"]]) for e in entries])


if __name__ == "__main__":
    main()
