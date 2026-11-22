"""Shared parts of the monte-mercado build: palette, mesh builder, materials and textures,
export. Pure Blender helpers, used by tools/blender/asset_monte_build.py.

Blender frame: z up, front towards -y, origin at the foot. glTF frame: y up, front towards +z.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Sequence
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

OWN = "MIT"
CC_BY = "CC-BY-4.0"
BUILT_BY = "SEC Simulator (Blender build)"

# sRGB colours of the group; stored linear in the vertex colours.
PALETTE = {
    "cream": "#ECE5D3",
    "orange": "#E5772A",
    "glass": "#1F2B34",
    "frame": "#2C3034",
    "roof": "#C6CACD",
    "steel": "#8D9297",
    "rubber": "#1E1E1E",
    "paint": "#62726C",
    "galv": "#A4A9AB",
    "concrete": "#9A958C",
    "grating": "#3A3E40",
    "runner": "#6E4B2E",
    "frame_wood": "#8A6440",
    "cushion": "#86262B",
    "rope": "#C9B58A",
    "straw": "#D8BE86",
    "band": "#1A1A1A",
    "table": "#A47C52",
    "trestle": "#76563A",
    "pole": "#565C61",
    "red": "#C23A2E",
    "white": "#F1EDE2",
    "green": "#2E7A4E",
    "canvas": "#EDE0BE",
    "skirt_a": "#2F5D8A",
    "skirt_b": "#8A3B2F",
    "slate": "#2A2D2B",
    "alu": "#B9BEC3",
    "grip": "#262626",
    "wheel": "#E3772E",
    "tread": "#2A2A2A",
}
WHITE = (1.0, 1.0, 1.0)


def linear(hex_colour: str) -> tuple[float, float, float]:
    """sRGB hex to linear RGB."""
    value = hex_colour.lstrip("#")
    out = []
    for k in (0, 2, 4):
        c = int(value[k : k + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (out[0], out[1], out[2])


def col(name: str) -> tuple[float, float, float]:
    """Linear colour of a palette entry."""
    return linear(PALETTE[name])


def rounded_rect(width: float, depth: float, radius: float, seg: int) -> list[tuple[float, float]]:
    """Counter-clockwise outline of a rounded rectangle, 4 * (seg + 1) points."""
    radius = min(radius, width / 2 - 1e-4, depth / 2 - 1e-4)
    corners = (
        (width / 2 - radius, depth / 2 - radius, 0.0),
        (-width / 2 + radius, depth / 2 - radius, 90.0),
        (-width / 2 + radius, -depth / 2 + radius, 180.0),
        (width / 2 - radius, -depth / 2 + radius, 270.0),
    )
    points = []
    for cx, cy, start in corners:
        for k in range(seg + 1):
            angle = math.radians(start + 90.0 * k / max(seg, 1))
            points.append((cx + radius * math.cos(angle), cy + radius * math.sin(angle)))
    return points


def side_quads(seg: int) -> dict[str, int]:
    """Index of the straight side quad of a rounded_rect loft: +y (back), -x, -y (front), +x."""
    step = seg + 1
    return {"back": seg, "left": step + seg, "front": 2 * step + seg, "right": 3 * step + seg}


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    """Hermite step between two edges."""
    t = min(max((x - edge0) / (edge1 - edge0), 0.0), 1.0)
    return t * t * (3 - 2 * t)


UvFn = Callable[[bmesh.types.BMFace], None]


class Builder:
    """A mesh under construction: parts with a colour, a material slot and optional UVs."""

    def __init__(self, name: str, materials: Sequence[bpy.types.Material]) -> None:
        self.name = name
        self.materials = list(materials)
        self.bm = bmesh.new()
        self.colour = self.bm.loops.layers.float_color.new("Col")
        self.uv = self.bm.loops.layers.uv.new("UVMap")

    def paint(
        self,
        faces: Sequence[bmesh.types.BMFace],
        colour: tuple[float, float, float],
        material: int = 0,
        smooth: bool = False,
        uv: UvFn | None = None,
    ) -> list[bmesh.types.BMFace]:
        """Give faces a colour, material slot and shading; returns them."""
        for face in faces:
            face.material_index = material
            face.smooth = smooth
            for loop in face.loops:
                loop[self.colour] = (*colour, 1.0)
            if uv:
                uv(face)
        return list(faces)

    @staticmethod
    def faces_of(verts: Sequence[bmesh.types.BMVert]) -> list[bmesh.types.BMFace]:
        """Faces that use only the given vertices."""
        chosen = set(verts)
        found = {face for vert in verts for face in vert.link_faces}
        return [face for face in found if all(v in chosen for v in face.verts)]

    def box(
        self,
        centre: Sequence[float],
        size: Sequence[float],
        colour: tuple[float, float, float],
        *,
        rotation: Matrix | None = None,
        material: int = 0,
        uv: UvFn | None = None,
        drop: Sequence[str] = (),
    ) -> list[bmesh.types.BMFace]:
        """Axis box (optionally rotated about its centre); drop names faces to delete (+z, -z..)."""
        matrix = Matrix.Translation(Vector(centre))
        if rotation is not None:
            matrix = matrix @ rotation.to_4x4()
        matrix = matrix @ Matrix.Diagonal((*size, 1.0))
        verts = bmesh.ops.create_cube(self.bm, size=1.0, matrix=matrix)["verts"]
        faces = self.faces_of(verts)
        for face in faces:
            face.normal_update()
        if drop:
            axes = {
                "+x": (0, 1),
                "-x": (0, -1),
                "+y": (1, 1),
                "-y": (1, -1),
                "+z": (2, 1),
                "-z": (2, -1),
            }
            frame = rotation.to_3x3() if rotation is not None else Matrix.Identity(3)
            doomed = []
            for face in faces:
                normal = frame.inverted() @ face.normal
                for name in drop:
                    axis, sign = axes[name]
                    if normal[axis] * sign > 0.9:
                        doomed.append(face)
            bmesh.ops.delete(self.bm, geom=doomed, context="FACES_ONLY")
            faces = [face for face in faces if face not in doomed]
        return self.paint(faces, colour, material, False, uv)

    def tube(
        self,
        a: Sequence[float],
        b: Sequence[float],
        radius_a: float,
        radius_b: float,
        segments: int,
        colour: tuple[float, float, float],
        *,
        caps: bool = True,
        smooth: bool = True,
        material: int = 0,
        cap_colour: tuple[float, float, float] | None = None,
    ) -> list[bmesh.types.BMFace]:
        """Cylinder or cone from a to b."""
        start = Vector(a)
        axis = Vector(b) - start
        rotation = Vector((0, 0, 1)).rotation_difference(axis.normalized()).to_matrix().to_4x4()
        matrix = Matrix.Translation(start + axis / 2) @ rotation
        verts = bmesh.ops.create_cone(
            self.bm,
            cap_ends=caps,
            cap_tris=False,
            segments=segments,
            radius1=radius_a,
            radius2=radius_b,
            depth=axis.length,
            matrix=matrix,
        )["verts"]
        faces = self.faces_of(verts)
        sides = [face for face in faces if len(face.verts) == 4]
        ends = [face for face in faces if len(face.verts) != 4]
        self.paint(sides, colour, material, smooth)
        self.paint(ends, cap_colour or colour, material, False)
        return faces

    def ring(self, points: Sequence[Sequence[float]]) -> list[bmesh.types.BMVert]:
        """New vertices for a ring of points."""
        return [self.bm.verts.new(Vector(point)) for point in points]

    def band(
        self,
        lower: Sequence[bmesh.types.BMVert],
        upper: Sequence[bmesh.types.BMVert],
        closed: bool = True,
    ) -> list[bmesh.types.BMFace]:
        """Quads between two rings of equal length; outward for counter-clockwise rings."""
        count = len(lower)
        last = count if closed else count - 1
        faces = []
        for j in range(last):
            k = (j + 1) % count
            faces.append(self.bm.faces.new((lower[j], lower[k], upper[k], upper[j])))
        return faces

    def cap(self, ring: Sequence[bmesh.types.BMVert], up: bool) -> bmesh.types.BMFace:
        """N-gon over a ring, facing up (counter-clockwise ring) or down."""
        return self.bm.faces.new(list(ring) if up else list(reversed(ring)))

    def sweep(
        self,
        path: Sequence[Sequence[float]],
        side: Sequence[float],
        profile: Sequence[tuple[float, float]],
        colour: tuple[float, float, float],
        *,
        closed_profile: bool = True,
        caps: bool = False,
        smooth: bool = False,
        material: int = 0,
    ) -> list[bmesh.types.BMFace]:
        """Sweep a profile (offsets along n = side x t and along side) along a path."""
        points = [Vector(p) for p in path]
        axis = Vector(side).normalized()
        rings = []
        for i, point in enumerate(points):
            before = points[max(i - 1, 0)]
            after = points[min(i + 1, len(points) - 1)]
            tangent = (after - before).normalized()
            normal = axis.cross(tangent).normalized()
            rings.append(self.ring([point + normal * a + axis * b for a, b in profile]))
        faces = []
        for lower, upper in zip(rings, rings[1:], strict=False):
            faces.extend(self.band(lower, upper, closed_profile))
        if caps:
            faces.append(self.bm.faces.new(list(reversed(rings[0]))))
            faces.append(self.bm.faces.new(list(rings[-1])))
        return self.paint(faces, colour, material, smooth)

    def triangles(self) -> int:
        """Triangles of the mesh so far."""
        return sum(len(face.verts) - 2 for face in self.bm.faces)

    def finish(self) -> bpy.types.Object:
        """Turn the bmesh into a mesh object linked to the scene."""
        mesh = bpy.data.meshes.new(self.name)
        self.bm.normal_update()
        self.bm.to_mesh(mesh)
        self.bm.free()
        for material in self.materials:
            mesh.materials.append(material)
        attribute = mesh.color_attributes.get("Col")
        if attribute is not None:
            mesh.color_attributes.active_color = attribute
            mesh.color_attributes.render_color_index = mesh.color_attributes.find("Col")
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


# ---------------------------------------------------------------- materials and textures


def flat_material() -> bpy.types.Material:
    """Single sided material whose base colour is the vertex colour layer Col."""
    material = bpy.data.materials.get("flat")
    if material:
        return material
    material = bpy.data.materials.new("flat")
    material.use_nodes = True
    material.use_backface_culling = True
    tree = material.node_tree
    shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = 0.72
    shader.inputs["Metallic"].default_value = 0.0
    attribute = tree.nodes.new("ShaderNodeVertexColor")
    attribute.layer_name = "Col"
    tree.links.new(attribute.outputs["Color"], shader.inputs["Base Color"])
    return material


def image_from_pixels(name: str, pixels: np.ndarray, folder: Path, colour: bool) -> bpy.types.Image:
    """Save an (h, w, 3|4) float array (rows top-down, sRGB for colour) as PNG and load it."""
    height, width = pixels.shape[:2]
    rgba = np.ones((height, width, 4), dtype=np.float32)
    rgba[:, :, : pixels.shape[2]] = pixels
    image = bpy.data.images.new(name, width, height, alpha=False)
    image.pixels.foreach_set(np.ascontiguousarray(rgba[::-1]).ravel())
    image.filepath_raw = str(folder / f"{name}.png")
    image.file_format = "PNG"
    image.save()
    image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    return image


def load_scaled(path: Path, size: int, colour: bool) -> np.ndarray:
    """Pixels of an image file scaled to size x size, rows top-down, (h, w, 3)."""
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    image.scale(size, size)
    flat = np.empty(size * size * 4, dtype=np.float32)
    image.pixels.foreach_get(flat)
    bpy.data.images.remove(image)
    return flat.reshape(size, size, 4)[::-1, :, :3].copy()


def textured_material(
    name: str,
    base: bpy.types.Image,
    normal: bpy.types.Image | None = None,
    roughness: float = 0.8,
) -> bpy.types.Material:
    """Single sided material with a base colour texture and an optional normal map."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = True
    tree = material.node_tree
    shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = 0.0
    texture = tree.nodes.new("ShaderNodeTexImage")
    texture.image = base
    tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    if normal is not None:
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = normal
        bump = tree.nodes.new("ShaderNodeNormalMap")
        tree.links.new(node.outputs["Color"], bump.inputs["Color"])
        tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    return material


def wicker_material(sources: Path, folder: Path) -> bpy.types.Material:
    """Honey-toned willow weave from ambientCG Wicker 008 A at 512 px, with its normal map."""
    existing = bpy.data.materials.get("wicker")
    if existing:
        return existing
    base_dir = sources / "ambientcg/Wicker008A"
    colour = load_scaled(base_dir / "Wicker008A_2K-JPG_Color.jpg", 512, True)
    # The cane of the source is pale; Madeiran willow is honey brown.
    tint = np.array([0.98, 0.80, 0.56], dtype=np.float32)
    colour = np.clip(colour * tint * 0.95, 0.0, 1.0)
    normal = load_scaled(base_dir / "Wicker008A_2K-JPG_NormalGL.jpg", 512, False)
    return textured_material(
        "wicker",
        image_from_pixels("wicker_base", colour, folder, True),
        image_from_pixels("wicker_normal", normal, folder, False),
        roughness=0.82,
    )


def wood_planks(width: int, height: int, rng: np.random.Generator) -> np.ndarray:
    """Side of a fruit crate: three slats with gaps and two corner posts, sRGB (h, w, 3)."""
    out = np.zeros((height, width, 3), dtype=np.float32)
    out[:] = np.array([0.20, 0.14, 0.09])
    wood = np.array([0.80, 0.63, 0.43])
    ys = np.arange(height)[:, None]
    xs = np.arange(width)[None, :]
    slat_h = height // 3
    for k in range(3):
        top = k * slat_h + 3
        bottom = (k + 1) * slat_h - 4
        tone = 0.88 + 0.16 * rng.random()
        grain = 0.9 + 0.1 * np.sin(xs / 9.0 + rng.random() * 6 + 3 * np.sin(ys / 5.0 + k))
        mask = (ys >= top) & (ys < bottom)
        shade = np.where(mask, grain * tone, 0.0)
        edge = np.clip(np.minimum(ys - top, bottom - 1 - ys) / 3.0, 0.55, 1.0)
        out = np.where(mask[..., None], (wood * shade[..., None] * edge[..., None]), out)
    post = width // 14
    for x0 in (0, width - post):
        out[:, x0 : x0 + post] = (
            np.array([0.66, 0.5, 0.33])
            * (0.92 + 0.08 * np.sin(np.arange(height) / 7.0))[:, None, None]
        )
    return np.clip(out, 0.0, 1.0)


PRODUCE: dict[str, list[tuple[str, float, float]]] = {
    # name: [(sRGB colour, radius px, elongation)]
    "oranges": [("#EE8A1E", 9.5, 1.0), ("#F29A2C", 9.0, 1.0)],
    "apples": [("#B0281F", 9.0, 1.0), ("#8EB43C", 9.0, 1.0), ("#C2402A", 8.5, 1.0)],
    "passion": [("#5A2332", 7.5, 1.05), ("#E2C24A", 7.5, 1.05)],
    "tomatoes": [("#D3301F", 8.0, 0.92), ("#C22A1A", 7.5, 0.92)],
    "peppers": [("#C8281C", 9.5, 1.3), ("#3D8F2E", 9.5, 1.3), ("#E8B92A", 9.5, 1.3)],
    "anona": [("#8DAA5E", 12.0, 1.1), ("#9DB86A", 11.5, 1.1)],
    "potatoes": [("#A8824F", 9.0, 1.3), ("#B48F5B", 8.0, 1.25)],
    "lemons": [("#E9CF46", 8.5, 1.3), ("#DCC23E", 8.0, 1.3)],
}
PRODUCE_ORDER = tuple(PRODUCE)


def srgb_tuple(hex_colour: str) -> np.ndarray:
    """sRGB hex to a 0..1 array."""
    value = hex_colour.lstrip("#")
    return np.array([int(value[k : k + 2], 16) / 255 for k in (0, 2, 4)], dtype=np.float32)


def produce_tile(kind: str, size: int, rng: np.random.Generator) -> np.ndarray:
    """A heap of fruit seen from above: shaded discs on a dark crate floor, sRGB (h, w, 3)."""
    out = np.zeros((size, size, 3), dtype=np.float32)
    out[:] = np.array([0.10, 0.07, 0.05])
    light = np.array([-0.45, 0.55, 0.70])
    light /= np.linalg.norm(light)
    kinds = PRODUCE[kind]
    fruits = []
    for _ in range(int(size * size / 85)):
        colour, radius, stretch = kinds[int(rng.integers(len(kinds)))]
        r = radius * (0.88 + 0.24 * rng.random())
        fruits.append(
            (
                rng.random() * size,
                rng.random() * size,
                r,
                stretch,
                rng.random() * math.pi,
                srgb_tuple(colour) * (0.86 + 0.22 * rng.random()),
            )
        )
    fruits.sort(key=lambda f: f[1])
    ys, xs = np.mgrid[0:size, 0:size].astype(np.float32)
    for cx, cy, r, stretch, angle, colour in fruits:
        for ox in (-size, 0, size):
            for oy in (-size, 0, size):
                dx = xs - (cx + ox)
                dy = ys - (cy + oy)
                c, s = math.cos(angle), math.sin(angle)
                u = (dx * c + dy * s) / (r * stretch)
                v = (-dx * s + dy * c) / r
                d2 = u * u + v * v
                inside = d2 < 1.0
                if not inside.any():
                    continue
                nz = np.sqrt(np.clip(1.0 - d2, 0.0, 1.0))
                lambert = np.clip(-u * light[0] - v * light[1] + nz * light[2], 0.0, 1.0)
                spec = np.clip(lambert, 0, 1) ** 24 * 0.35
                shade = 0.32 + 0.75 * lambert
                pixel = colour[None, None, :] * shade[..., None] + spec[..., None]
                if kind == "anona":
                    scales = 0.85 + 0.15 * np.sign(np.sin(u * 9) * np.sin(v * 9))
                    pixel = pixel * scales[..., None]
                if kind == "tomatoes":
                    calyx = (u * u + v * v) < 0.05
                    pixel = np.where(calyx[..., None], np.array([0.15, 0.35, 0.1]), pixel)
                out = np.where(inside[..., None], pixel, out)
    return np.clip(out, 0.0, 1.0)


def market_atlas(sources: Path, folder: Path, seed: int) -> bpy.types.Material:
    """512 px atlas: produce cells (lower half), crate planks and the bananas (upper half)."""
    existing = bpy.data.materials.get("market_atlas")
    if existing:
        return existing
    rng = np.random.default_rng(seed)
    atlas = np.zeros((512, 512, 3), dtype=np.float32)
    # Rows top-down in the array; UV v = 1 - row / 512.
    for index, kind in enumerate(PRODUCE_ORDER):
        col_index = index % 4
        row_index = index // 4
        top = 256 + row_index * 128
        atlas[top : top + 128, col_index * 128 : col_index * 128 + 128] = produce_tile(
            kind, 128, rng
        )
    atlas[128:256, 0:256] = wood_planks(256, 128, rng)
    atlas[0:128, 0:256] = wood_planks(256, 128, rng)
    banana_path = sources / "polyhaven/bananas/textures/bananas_diff_1k.jpg"
    atlas[0:256, 256:512] = load_scaled(banana_path, 256, True)
    return textured_material(
        "market_atlas", image_from_pixels("market_atlas", atlas, folder, True), roughness=0.7
    )


# Atlas cells in UV space (u0, v0, u1, v1).
def produce_cell(kind: str) -> tuple[float, float, float, float]:
    """UV rectangle of a produce tile."""
    index = PRODUCE_ORDER.index(kind)
    col_index = index % 4
    row_index = index // 4
    v_top = 1.0 - (256 + row_index * 128) / 512
    return (col_index * 0.25, v_top - 0.25, col_index * 0.25 + 0.25, v_top)


PLANK_CELL = (0.0, 0.5, 0.5, 0.75)
BANANA_CELL = (0.5, 0.5, 1.0, 1.0)


def inset_cell(cell: tuple[float, float, float, float], pixels: float = 2.0) -> tuple:
    """Shrink a UV cell by a few texels so mip levels bleed less."""
    pad = pixels / 512
    return (cell[0] + pad, cell[1] + pad, cell[2] - pad, cell[3] - pad)


def planar_uv(builder: Builder, cell: tuple[float, float, float, float]) -> UvFn:
    """Map each face onto the whole cell, projected along its dominant normal axis."""

    def apply(face: bmesh.types.BMFace) -> None:
        normal = face.normal
        axis = max(range(3), key=lambda k: abs(normal[k]))
        a, b = [(1, 2), (0, 2), (0, 1)][axis]
        coords = [(loop.vert.co[a], loop.vert.co[b]) for loop in face.loops]
        lo_a = min(c[0] for c in coords)
        hi_a = max(c[0] for c in coords)
        lo_b = min(c[1] for c in coords)
        hi_b = max(c[1] for c in coords)
        u0, v0, u1, v1 = inset_cell(cell)
        for loop, (ca, cb) in zip(face.loops, coords, strict=False):
            s = (ca - lo_a) / max(hi_a - lo_a, 1e-6)
            t = (cb - lo_b) / max(hi_b - lo_b, 1e-6)
            loop[builder.uv].uv = (u0 + s * (u1 - u0), v0 + t * (v1 - v0))

    return apply


def place_copy(source: bpy.types.Object, matrix: Matrix, name: str) -> bpy.types.Object:
    """Copy of a mesh object with matrix applied to its data."""
    copy = source.copy()
    copy.data = source.data.copy()
    copy.name = name
    copy.data.transform(matrix)
    bpy.context.scene.collection.objects.link(copy)
    return copy


def join(objects: list[bpy.types.Object], name: str) -> bpy.types.Object:
    """Join mesh objects into the first one."""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    joined.data.name = name
    return joined


def triangle_count(obj: bpy.types.Object) -> int:
    """Triangles of a mesh object."""
    return sum(len(polygon.vertices) - 2 for polygon in obj.data.polygons)


def export(obj: bpy.types.Object, path: Path, with_images: bool) -> None:
    """Write one object as binary glTF: vertex colours, WebP textures, single sided.

    Only lod0 carries the images; the client gives the coarser levels the lod0 materials of
    the same name, as layers/props/library.ts does for the prop sets.
    """
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_tangents=False,
        export_attributes=False,
        export_materials="EXPORT",
        export_image_format="WEBP" if with_images else "NONE",
        export_image_quality=88,
        export_image_webp_fallback=False,
        export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )


def to_web(point: Sequence[float]) -> list[float]:
    """Blender (x, y, z up) to glTF (x, y up, z) coordinates, millimetres."""
    return [round(float(point[0]), 3), round(float(point[2]), 3), round(float(-point[1]), 3)]


def bounds_of(obj: bpy.types.Object) -> tuple[np.ndarray, np.ndarray]:
    """Lowest and highest corner of a mesh, Blender frame."""
    points = np.array([v.co[:] for v in obj.data.vertices])
    return points.min(axis=0), points.max(axis=0)


def texture_px(obj: bpy.types.Object) -> int:
    """Longest edge of the images the object's materials use."""
    longest = 0
    for material in obj.data.materials:
        if material and material.node_tree:
            for node in material.node_tree.nodes:
                if node.type == "TEX_IMAGE" and node.image:
                    longest = max(longest, *node.image.size)
    return longest
