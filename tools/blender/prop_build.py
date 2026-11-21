"""Build web-ready prop sets: lod0.glb, lod1.glb and manifest.json per prop.

Run from the repository root:
  blender --background --factory-startup --python tools/blender/prop_build.py --
      [--only name,name] [--out apps/web/public/assets/models/props]
Target frame (glTF, y up): origin at the foot or on the waterline, front or bow towards +z.
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))

from prop_core import lost_slices, widen_posts  # noqa: E402
from prop_specs import (  # noqa: E402
    OUTPUT_DIR,
    SKETCHFAB_DIR,
    SPECS,
    PropSpec,
    credits_for,
    scale_factors,
    sha256_of,
    write_index,
)

LOG = logging.getLogger("prop_build")
GLASS_SRGB = (0.1, 0.13, 0.16)


def reset_scene() -> None:
    """Start from an empty file."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_joined(source: Path) -> bpy.types.Object:
    """Import a glTF file and join all meshes into one object with applied transforms."""
    bpy.ops.import_scene.gltf(filepath=str(source))
    bpy.context.view_layer.update()
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"no mesh in {source}")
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
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = "prop"
    return joined


def positions_of(mesh: bpy.types.Mesh) -> np.ndarray:
    """Vertex positions as an (n, 3) array."""
    flat = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get("co", flat)
    return flat.reshape(-1, 3)


def drop_sheets(obj: bpy.types.Object, spec: PropSpec) -> int:
    """Delete large, tall and wide loose sheets (set sails); returns faces removed."""
    if spec.drop_sheets is None:
        return 0
    height_share, area_share = spec.drop_sheets
    points = positions_of(obj.data)
    size = points.max(axis=0) - points.min(axis=0)
    length = max(size[0], size[1])
    area_limit = area_share * length**2
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    mesh.verts.ensure_lookup_table()
    seen: set[int] = set()
    doomed: list[bmesh.types.BMFace] = []
    for start in mesh.verts:
        if start.index in seen:
            continue
        seen.add(start.index)
        stack = [start]
        island: list[bmesh.types.BMVert] = []
        while stack:
            vert = stack.pop()
            island.append(vert)
            for edge in vert.link_edges:
                other = edge.other_vert(vert)
                if other.index not in seen:
                    seen.add(other.index)
                    stack.append(other)
        faces = {face for vert in island for face in vert.link_faces}
        area = sum(face.calc_area() for face in faces)
        heights = [vert.co.z for vert in island]
        spans = [
            max(vert.co[axis] for vert in island) - min(vert.co[axis] for vert in island)
            for axis in (0, 1)
        ]
        tall = max(heights) - min(heights) > size[2] * height_share
        if tall and max(spans) > length * 0.1 and area > area_limit:
            doomed.extend(faces)
    removed = len(doomed)
    bmesh.ops.delete(mesh, geom=doomed, context="FACES")
    mesh.to_mesh(obj.data)
    mesh.free()
    obj.data.update()
    return removed


def place(obj: bpy.types.Object, spec: PropSpec) -> None:
    """Turn, scale and move the mesh into the target frame."""
    mesh = obj.data
    mesh.transform(Matrix.Rotation(math.radians(spec.yaw_deg), 4, "Z"))
    points = positions_of(mesh)
    low = points.min(axis=0)
    size = points.max(axis=0) - low
    scale = scale_factors(spec, (float(size[0]), float(size[1]), float(size[2])))
    origin_z = low[2] + size[2] * spec.origin_height
    base = points[points[:, 2] <= max(origin_z, low[2] + size[2] * 0.05)]
    centre = (base.min(axis=0) + base.max(axis=0)) / 2
    move = Matrix.Translation((-centre[0], -centre[1], -origin_z))
    mesh.transform(Matrix.Diagonal((*scale, 1.0)) @ move)
    mesh.update()


def set_point_attribute(mesh: bpy.types.Mesh, name: str, values: np.ndarray) -> None:
    """Store one float per vertex under a name the glTF exporter writes out."""
    attribute = mesh.attributes.get(name) or mesh.attributes.new(name, "FLOAT", "POINT")
    attribute.data.foreach_set("value", values.astype(np.float32))


def mark_glow(obj: bpy.types.Object, spec: PropSpec) -> list[float] | None:
    """Write _GLOW = 1 on vertices of the glowing materials; returns their centre."""
    if not spec.glow_materials:
        return None
    mesh = obj.data
    names = [slot.material.name if slot.material else "" for slot in obj.material_slots]
    glow = np.zeros(len(mesh.vertices), dtype=np.float32)
    for polygon in mesh.polygons:
        if names[polygon.material_index] in spec.glow_materials:
            for index in polygon.vertices:
                glow[index] = 1.0
    if not glow.any():
        raise RuntimeError(f"{spec.name}: no faces use {spec.glow_materials}")
    set_point_attribute(mesh, "_GLOW", glow)
    points = positions_of(mesh)[glow > 0.5]
    centre = (points.min(axis=0) + points.max(axis=0)) / 2
    return [float(value) for value in centre]


def outermost(points: np.ndarray, across: int, along: int, cells: tuple[int, int]) -> np.ndarray:
    """True for points that lie on the outside along `across`, per cell of (along, height)."""
    low = points.min(axis=0)
    size = np.maximum(points.max(axis=0) - low, 1e-6)
    col = np.minimum(
        ((points[:, along] - low[along]) / size[along] * cells[0]).astype(int), cells[0] - 1
    )
    row = np.minimum(((points[:, 2] - low[2]) / size[2] * cells[1]).astype(int), cells[1] - 1)
    key = col * cells[1] + row
    reach = np.abs(points[:, across])
    best = np.zeros(cells[0] * cells[1])
    np.maximum.at(best, key, reach)
    return reach >= best[key] * 0.9 - 0.02


def mark_paint(obj: bpy.types.Object, spec: PropSpec) -> int:
    """Write _PAINT = 1 on the outer skin of the hull inside the paint band; returns the count."""
    if spec.paint is None:
        return 0
    mesh = obj.data
    points = positions_of(mesh)
    normals = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get("normal", normals)
    normals = normals.reshape(-1, 3)
    band = (points[:, 2] >= spec.paint.low_m) & (points[:, 2] <= spec.paint.high_m)
    paint = np.zeros(len(points), dtype=np.float32)
    if band.any():
        inside = points[band]
        side = outermost(inside, 0, 1, (48, 10)) & (normals[band, 0] * np.sign(inside[:, 0]) > 0.15)
        end = outermost(inside, 1, 0, (16, 10)) & (normals[band, 1] * np.sign(inside[:, 1]) > 0.5)
        paint[np.flatnonzero(band)[side | end]] = 1.0
    set_point_attribute(mesh, "_PAINT", paint)
    return int(paint.sum())


def principled(material: bpy.types.Material) -> bpy.types.Node | None:
    """The Principled BSDF node of a material."""
    if not material.node_tree:
        return None
    return next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def image_behind(socket: bpy.types.NodeSocket) -> bpy.types.Image | None:
    """Follow links back from a socket to the first image texture."""
    seen = 0
    while socket.is_linked and seen < 6:
        node = socket.links[0].from_node
        if node.type == "TEX_IMAGE":
            return node.image
        entry = next((item for item in node.inputs if item.is_linked), None)
        if entry is None:
            return None
        socket = entry
        seen += 1
    return None


def linear_to_srgb(value: float) -> float:
    """sRGB transfer function for one channel."""
    return value * 12.92 if value <= 0.0031308 else 1.055 * value ** (1 / 2.4) - 0.055


def bake_vertex_colours(obj: bpy.types.Object) -> None:
    """Replace flat materials by one vertex colour layer and a single plain material."""
    mesh = obj.data
    colours = []
    for slot in obj.material_slots:
        node = principled(slot.material) if slot.material else None
        colours.append(tuple(node.inputs["Base Color"].default_value) if node else (1, 1, 1, 1))
    layer = mesh.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    values = np.ones((len(mesh.loops), 4), dtype=np.float32)
    for polygon in mesh.polygons:
        values[polygon.loop_start : polygon.loop_start + polygon.loop_total] = colours[
            polygon.material_index
        ]
    layer.data.foreach_set("color", values.ravel())
    mesh.color_attributes.active_color = layer
    mesh.color_attributes.render_color_index = 0
    plain = bpy.data.materials.new("flat")
    plain.use_nodes = True
    node = principled(plain)
    node.inputs["Roughness"].default_value = 0.8
    attribute = plain.node_tree.nodes.new("ShaderNodeVertexColor")
    attribute.layer_name = "Col"
    plain.node_tree.links.new(attribute.outputs["Color"], node.inputs["Base Color"])
    single_material(obj, plain)


def single_material(obj: bpy.types.Object, material: bpy.types.Material) -> None:
    """Give every face the same material."""
    mesh = obj.data
    mesh.polygons.foreach_set("material_index", np.zeros(len(mesh.polygons), dtype=np.int32))
    mesh.materials.clear()
    mesh.materials.append(material)
    mesh.update()


def merge_materials(obj: bpy.types.Object) -> None:
    """Fold all materials into the textured one with the most faces."""
    counts = np.zeros(len(obj.material_slots), dtype=np.int64)
    for polygon in obj.data.polygons:
        counts[polygon.material_index] += 1
    best = None
    for index in np.argsort(-counts):
        material = obj.material_slots[int(index)].material
        node = principled(material) if material else None
        if node and image_behind(node.inputs["Base Color"]):
            best = material
            break
    if best is None:
        raise RuntimeError("no textured material to merge into")
    single_material(obj, best)


def pixels_of(image: bpy.types.Image, width: int, height: int) -> np.ndarray:
    """Pixels of an image scaled to width x height, as (height, width, 4), rows bottom-up."""
    copy = image.copy()
    if tuple(copy.size) != (width, height):
        copy.scale(width, height)
    flat = np.empty(width * height * 4, dtype=np.float32)
    copy.pixels.foreach_get(flat)
    bpy.data.images.remove(copy)
    return flat.reshape(height, width, 4)


def save_image(name: str, pixels: np.ndarray, colour: bool, folder: Path) -> bpy.types.Image:
    """Write pixels to a PNG in folder and return the loaded image."""
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(name, width, height, alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = str(folder / f"{name}.png")
    image.file_format = "PNG"
    image.save()
    image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    return image


def textured_material(
    name: str,
    base: bpy.types.Image,
    orm: bpy.types.Image,
    normal: bpy.types.Image,
) -> bpy.types.Material:
    """Material with base colour, roughness/metal and normal textures the exporter understands."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    tree = material.node_tree
    node = principled(material)
    base_node = tree.nodes.new("ShaderNodeTexImage")
    base_node.image = base
    tree.links.new(base_node.outputs["Color"], node.inputs["Base Color"])
    orm_node = tree.nodes.new("ShaderNodeTexImage")
    orm_node.image = orm
    split = tree.nodes.new("ShaderNodeSeparateColor")
    tree.links.new(orm_node.outputs["Color"], split.inputs["Color"])
    tree.links.new(split.outputs["Green"], node.inputs["Roughness"])
    tree.links.new(split.outputs["Blue"], node.inputs["Metallic"])
    normal_node = tree.nodes.new("ShaderNodeTexImage")
    normal_node.image = normal
    bump = tree.nodes.new("ShaderNodeNormalMap")
    tree.links.new(normal_node.outputs["Color"], bump.inputs["Color"])
    tree.links.new(bump.outputs["Normal"], node.inputs["Normal"])
    return material


def bake_atlas(obj: bpy.types.Object, spec: PropSpec, folder: Path) -> None:
    """Merge all materials into one atlas: four large cells and a strip of small ones."""
    mesh = obj.data
    slots = [slot.material for slot in obj.material_slots]
    area = np.zeros(len(slots))
    for polygon in mesh.polygons:
        area[polygon.material_index] += polygon.area
    textured = [
        index
        for index in np.argsort(-area)
        if (node := principled(slots[int(index)])) and image_behind(node.inputs["Base Color"])
    ]
    large = [int(index) for index in textured[:4]]
    small = [index for index in range(len(slots)) if index not in large]
    cell = spec.texture_px // 2
    strip = spec.texture_px // 8
    if len(small) > spec.texture_px // strip:
        raise RuntimeError(f"{spec.name}: too many materials for the atlas strip")
    width = spec.texture_px
    height = spec.texture_px + (strip if small else 0)
    base = np.ones((height, width, 4), dtype=np.float32)
    orm = np.ones((height, width, 4), dtype=np.float32)
    normal = np.ones((height, width, 4), dtype=np.float32)
    normal[:, :, 0:2] = 0.5
    rects: dict[int, tuple[int, int, int]] = {}
    for n, index in enumerate(large):
        rects[index] = ((n % 2) * cell, (strip if small else 0) + (n // 2) * cell, cell)
    for n, index in enumerate(small):
        rects[index] = (n * strip, 0, strip)
    for index, (x, y, edge) in rects.items():
        node = principled(slots[index])
        window = (slice(y, y + edge), slice(x, x + edge))
        colour_image = image_behind(node.inputs["Base Color"])
        glassy = node.inputs["Alpha"].is_linked
        if colour_image and not glassy:
            base[window] = pixels_of(colour_image, edge, edge)
        else:
            flat = (
                GLASS_SRGB
                if glassy
                else [linear_to_srgb(c) for c in node.inputs["Base Color"].default_value[:3]]
            )
            base[window][:, :, 0:3] = flat
        orm_image = image_behind(node.inputs["Roughness"])
        if orm_image and not glassy:
            orm[window] = pixels_of(orm_image, edge, edge)
        else:
            orm[window][:, :, 1] = 0.08 if glassy else node.inputs["Roughness"].default_value
            orm[window][:, :, 2] = 0.0 if glassy else node.inputs["Metallic"].default_value
        normal_image = image_behind(node.inputs["Normal"])
        if normal_image and not glassy:
            normal[window] = pixels_of(normal_image, edge, edge)
    for layer in (base, orm, normal):
        layer[:, :, 3] = 1.0

    uv = mesh.uv_layers.active.data
    coords = np.empty(len(mesh.loops) * 2, dtype=np.float32)
    uv.foreach_get("uv", coords)
    coords = np.clip(coords.reshape(-1, 2), 0.0, 1.0)
    for polygon in mesh.polygons:
        x, y, edge = rects[polygon.material_index]
        span = slice(polygon.loop_start, polygon.loop_start + polygon.loop_total)
        inset = 0.5 / edge
        local = coords[span] * (1 - 2 * inset) + inset
        coords[span, 0] = (x + local[:, 0] * edge) / width
        coords[span, 1] = (y + local[:, 1] * edge) / height
    uv.foreach_set("uv", coords.ravel())
    material = textured_material(
        f"{spec.name}_atlas",
        save_image(f"{spec.name}_base", base, True, folder),
        save_image(f"{spec.name}_orm", orm, False, folder),
        save_image(f"{spec.name}_normal", normal, False, folder),
    )
    single_material(obj, material)


def limit_textures(obj: bpy.types.Object, limit: int) -> None:
    """Scale the images of the object's materials down to the limit."""
    for slot in obj.material_slots:
        if not slot.material or not slot.material.node_tree:
            continue
        for node in slot.material.node_tree.nodes:
            if node.type != "TEX_IMAGE" or not node.image:
                continue
            width, height = node.image.size
            longest = max(width, height)
            if longest > limit:
                factor = limit / longest
                node.image.scale(max(1, round(width * factor)), max(1, round(height * factor)))


def triangle_count(mesh: bpy.types.Mesh) -> int:
    """Number of triangles after triangulation."""
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def mesh_arrays(mesh: bpy.types.Mesh) -> tuple[np.ndarray, np.ndarray]:
    """Vertex positions and triangles (vertex indices) of a mesh."""
    mesh.calc_loop_triangles()
    triangles = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64)
    mesh.loop_triangles.foreach_get("vertices", triangles)
    return positions_of(mesh), triangles.reshape(-1, 3)


def make_lod(
    obj: bpy.types.Object,
    target: int,
    name: str,
    reference: tuple[np.ndarray, np.ndarray] | None = None,
    post_radius: float | None = None,
) -> bpy.types.Object:
    """Copy decimated to about target triangles, with more if the outline would break up.

    Collapsing edges turns thin long parts such as a lamp mast into a flat sliver or nothing
    first. Every height the reference (the source, or the next finer level) cuts must keep
    its cut, so the head never floats. With post_radius the post near the vertical axis is
    widened to that radius before decimating: it stays visible far away, and a thicker post
    costs the decimation more to remove.
    """
    reference = reference or mesh_arrays(obj.data)
    source = obj
    if post_radius:
        source = obj.copy()
        source.data = obj.data.copy()
        bpy.context.scene.collection.objects.link(source)
        moved = widen_lod_posts(source, post_radius)
        LOG.info("%s: %d post vertices widened to %.3f m", name, moved, post_radius)
    current = triangle_count(source.data)
    wanted = target
    while True:
        lod = decimated(source, wanted, name)
        lost = lost_slices(reference, mesh_arrays(lod.data))
        if not lost or wanted >= current:
            if lost:
                LOG.warning("%s: cut lost at %s m even undecimated", name, lost)
            break
        LOG.info("%s: %d triangles lose the cut at %s m, adding more", name, wanted, lost)
        bpy.data.objects.remove(lod)
        wanted = min(current, int(wanted * 1.25) + 1)
    if source is not obj:
        bpy.data.objects.remove(source)
    return lod


def widen_lod_posts(lod: bpy.types.Object, radius: float) -> int:
    """Widen parts of a mesh closer to the vertical axis than radius."""
    mesh = lod.data
    points, moved = widen_posts(positions_of(mesh), radius)
    mesh.vertices.foreach_set("co", points.astype(np.float32).ravel())
    mesh.update()
    return moved


def decimated(obj: bpy.types.Object, target: int, name: str) -> bpy.types.Object:
    """Copy of the object, decimated to about target triangles."""
    current = triangle_count(obj.data)
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.name = name
    bpy.context.scene.collection.objects.link(copy)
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


def export(obj: bpy.types.Object, path: Path, spec: PropSpec, with_images: bool) -> None:
    """Write one object as binary glTF."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if with_images:
        image_format = "JPEG" if spec.jpeg else "AUTO"
    else:
        image_format = "NONE"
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
        export_vertex_color="ACTIVE" if spec.vertex_colours else "NONE",
        export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=spec.vertex_colours,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )


def to_web(point: list[float] | np.ndarray) -> list[float]:
    """Blender (x, y, z up) to glTF (x, y up, z) coordinates, rounded to millimetres."""
    return [round(float(point[0]), 3), round(float(point[2]), 3), round(float(-point[1]), 3)]


def build(spec: PropSpec, root: Path, out_dir: Path, credits: list[dict[str, object]]) -> None:
    """Build both detail levels and the manifest of one prop."""
    source = root / spec.source
    if not source.is_file():
        LOG.warning("%s: source %s is missing, skipped", spec.name, source)
        return
    reset_scene()
    target = out_dir / spec.name
    target.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="prop_build_") as scratch:
        obj = import_joined(source)
        removed = drop_sheets(obj, spec)
        place(obj, spec)
        light = mark_glow(obj, spec)
        painted = mark_paint(obj, spec)
        if spec.vertex_colours:
            bake_vertex_colours(obj)
        elif spec.atlas:
            bake_atlas(obj, spec, Path(scratch))
        elif spec.merge_materials:
            merge_materials(obj)
        limit_textures(obj, spec.texture_px)
        points = positions_of(obj.data)
        low = points.min(axis=0)
        high = points.max(axis=0)
        apex = points[int(np.argmax(points[:, 2]))]
        triangles: dict[str, int] = {}
        files: dict[str, dict[str, object]] = {}
        finer: tuple[np.ndarray, np.ndarray] | None = None
        for level, wanted in enumerate(spec.triangles):
            post = spec.post_radius_m if level > 0 else None
            lod = make_lod(obj, wanted, f"{spec.name}_lod{level}", finer, post)
            finer = mesh_arrays(lod.data)
            if post:
                widen_lod_posts(lod, post)
            name = f"lod{level}.glb"
            export(lod, target / name, spec, with_images=level == 0)
            triangles[f"lod{level}"] = triangle_count(lod.data)
            files[name] = {
                "bytes": (target / name).stat().st_size,
                "sha256": sha256_of(target / name),
            }
            bpy.data.objects.remove(lod)
        materials = [slot.material.name for slot in obj.material_slots if slot.material]
    manifest = {
        "name": spec.name,
        **credits_for(spec, credits),
        "license": spec.license,
        "size_m": {
            "x": round(float(high[0] - low[0]), 3),
            "y": round(float(high[2] - low[2]), 3),
            "z": round(float(high[1] - low[1]), 3),
        },
        "bounds": {
            "min": [round(float(low[0]), 3), round(float(low[2]), 3), round(float(-high[1]), 3)],
            "max": [round(float(high[0]), 3), round(float(high[2]), 3), round(float(-low[1]), 3)],
        },
        "origin": "waterline" if spec.origin_height > 0 else "foot",
        "triangles": triangles,
        "materials": materials,
        "alpha_materials": list(spec.alpha_materials),
        "vertex_colours": spec.vertex_colours,
        "glow": light is not None,
        "light": to_web(light) if light else None,
        "apex": to_web(apex),
        "paint": {"luminance": spec.paint.luminance} if spec.paint else None,
        "texture_px": spec.texture_px,
        "files": files,
        "built_with": f"Blender {bpy.app.version_string}",
    }
    (target / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
    LOG.info(
        "%s: size %s, triangles %s, sheets removed %d, paint vertices %d",
        spec.name,
        manifest["size_m"],
        triangles,
        removed,
        painted,
    )


def main() -> None:
    """Build the props named on the command line, or all of them."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", default="", help="comma separated prop names")
    parser.add_argument("--out", default=str(OUTPUT_DIR))
    parser.add_argument("--root", default=str(Path(__file__).resolve().parents[2]))
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = parser.parse_args(argv)
    root = Path(args.root)
    out_dir = Path(args.out) if Path(args.out).is_absolute() else root / args.out
    wanted = {name for name in args.only.split(",") if name}
    unknown = wanted - {spec.name for spec in SPECS}
    if unknown:
        raise SystemExit(f"unknown props: {sorted(unknown)}")
    credits_path = root / SKETCHFAB_DIR / "credits.json"
    credits = json.loads(credits_path.read_text(encoding="utf-8")) if credits_path.is_file() else []
    for spec in SPECS:
        if wanted and spec.name not in wanted:
            continue
        build(spec, root, out_dir, credits)
    LOG.info("index: %s", write_index(out_dir))


main()
