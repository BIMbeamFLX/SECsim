"""Render the cowork-tech contact sheet cells: every model with all its LODs in daylight.

Per model folder (lod0.glb, lod1.glb, manifest.json) one cell: lod0 left, lod1 right, seen
three-quarter from the front, a 1.75 m figure beside models taller than 0.5 m and a 0.1 m cube
beside small ones. One overview cell shows all models at true scale with the figure.
asset_cowork_sheet_compose.py adds the captions and joins the cells into one image.

Run: blender --background --factory-startup --python tools/blender/asset_cowork_sheet.py --
       <models-folder> <cells-folder> [--only a,b] [--px 520]
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

FIGURE_M = 1.75


def reset() -> None:
    """Empty scene with daylight: sun, sky colour, filmic AgX."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.film_transparent = False
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    background = world.node_tree.nodes["Background"]
    background.inputs[0].default_value = (0.42, 0.6, 0.85, 1)
    background.inputs[1].default_value = 1.1
    scene.world = world
    sun_data = bpy.data.lights.new("sun", "SUN")
    sun_data.energy = 4.0
    sun_data.color = (1.0, 0.95, 0.88)
    sun_data.angle = math.radians(1.5)
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(42), 0, math.radians(-35))
    scene.collection.objects.link(sun)
    try:
        scene.eevee.use_shadows = True
    except AttributeError:
        pass


def material(
    name: str, colour: tuple[float, float, float], rough: float = 0.8
) -> bpy.types.Material:
    """Plain material."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes["Principled BSDF"]
    node.inputs["Base Color"].default_value = (*colour, 1)
    node.inputs["Roughness"].default_value = rough
    return mat


def ground(size: float) -> None:
    """Pale paving under the models."""
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(material("ground", (0.55, 0.52, 0.47)))


def figure(x: float, y: float) -> None:
    """Grey 1.75 m reference figure: legs, body, head."""
    grey = material("figure", (0.62, 0.64, 0.68), 0.6)
    parts = [
        ("CYL", (x - 0.09, y, 0.42), (0.07, 0.07, 0.42)),
        ("CYL", (x + 0.09, y, 0.42), (0.07, 0.07, 0.42)),
        ("CYL", (x, y, 1.16), (0.2, 0.12, 0.34)),
        ("CYL", (x - 0.27, y, 1.12), (0.05, 0.05, 0.32)),
        ("CYL", (x + 0.27, y, 1.12), (0.05, 0.05, 0.32)),
        ("SPH", (x, y, 1.64), (0.11, 0.11, 0.11)),
    ]
    for kind, location, scale in parts:
        if kind == "CYL":
            bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=1, depth=2, location=location)
        else:
            bpy.ops.mesh.primitive_uv_sphere_add(
                segments=12, ring_count=8, radius=1, location=location
            )
        obj = bpy.context.active_object
        obj.scale = scale
        obj.data.materials.append(grey)


def cube(x: float, y: float, edge: float) -> None:
    """Reference cube of a given edge."""
    bpy.ops.mesh.primitive_cube_add(size=edge, location=(x, y, edge / 2))
    bpy.context.active_object.data.materials.append(material("cube", (0.9, 0.9, 0.9), 0.5))


def load(path: Path, offset: Vector, turn: float = 0.0) -> list[bpy.types.Object]:
    """Import a GLB and move its roots by offset; returns the mesh objects."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new = [o for o in bpy.data.objects if o not in before]
    for obj in new:
        if obj.parent is None:
            obj.location = obj.location + offset
            obj.rotation_euler.z += turn
    bpy.context.view_layer.update()
    return [o for o in new if o.type == "MESH"]


def base_name(name: str) -> str:
    """Material name without Blender's .001 suffix."""
    head, _, tail = name.rpartition(".")
    return head if head and tail.isdigit() else name


def share_materials(fine: list[bpy.types.Object], coarse: list[bpy.types.Object]) -> None:
    """Give lod1 the materials of lod0, as the game does (lod1.glb carries no images)."""
    by_name = {
        base_name(slot.material.name): slot.material
        for obj in fine
        for slot in obj.material_slots
        if slot.material
    }
    for obj in coarse:
        for slot in obj.material_slots:
            if slot.material and base_name(slot.material.name) in by_name:
                slot.material = by_name[base_name(slot.material.name)]


def cull_back_faces() -> None:
    """One-sided materials, as three.js draws them."""
    for mat in bpy.data.materials:
        mat.use_backface_culling = True


def bounds(objs: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    """World bounds of objects."""
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def camera(lo: Vector, hi: Vector, px: tuple[int, int], direction: Vector) -> None:
    """Orthographic camera framing the box from a direction."""
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = px
    centre = (lo + hi) / 2
    extent = (hi - lo).length
    data = bpy.data.cameras.new("cam")
    data.type = "ORTHO"
    aspect = px[0] / px[1]
    # Project the box corners on the camera plane to size the view.
    d = direction.normalized()
    right = d.cross(Vector((0, 0, 1))).normalized()
    up = right.cross(d).normalized()
    corners = [Vector((x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
    w = max(abs((c - centre).dot(right)) for c in corners) * 2
    h = max(abs((c - centre).dot(up)) for c in corners) * 2
    data.ortho_scale = max(w, h * aspect) * 1.12
    data.clip_start = extent * 0.01
    data.clip_end = extent * 20 + 10
    cam = bpy.data.objects.new("cam", data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = centre - d * (extent * 3 + 2)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam


def render(path: Path) -> None:
    """Render the current scene to a PNG."""
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


VIEW = Vector((-0.75, 1.0, -0.55))  # from front right, above: looking along +y, -x, down


def cell(folder: Path, out: Path, px: int) -> dict:
    """lod0 and lod1 of one model side by side with a size reference."""
    manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    size = manifest["size_m"]
    width = max(size["x"], size["z"], 0.05)
    reset()
    hanging = manifest.get("origin") == "top"
    lift = Vector((0, 0, size["y"])) if hanging else Vector((0, 0, 0))
    gap = width * 1.35
    fine = load(folder / "lod0.glb", Vector((0, 0, 0)) + lift)
    coarse = load(folder / "lod1.glb", Vector((gap, 0, 0)) + lift)
    share_materials(fine, coarse)
    cull_back_faces()
    objs = fine + coarse
    tall = max(size.values()) >= 0.5
    if tall:
        figure(-width * 0.6 - 0.45, 0.0)
    else:
        cube(-width * 0.5 - 0.09, 0.0, 0.1)
    lo, hi = bounds(objs)
    if tall:
        lo.x = min(lo.x, -width * 0.6 - 0.75)
        hi.z = max(hi.z, FIGURE_M)
    else:
        lo.x = min(lo.x, -width * 0.5 - 0.14)
        hi.z = max(hi.z, 0.1)
    lo.z = 0.0
    ground(max(hi.x - lo.x, hi.y - lo.y) * 8 + 4)
    camera(lo, hi, (px, int(px * 0.62)), VIEW)
    render(out / f"{folder.name}.png")
    return {
        "name": folder.name,
        "title": manifest.get("title", folder.name),
        "triangles": manifest["triangles"],
        "size_m": size,
        "reference": "figure 1.75 m" if tall else "cube 0.1 m",
        "texture_px": manifest.get("texture_px"),
        "bytes": {k: v["bytes"] for k, v in manifest.get("files", {}).items()},
        "license": manifest.get("license"),
        "author": manifest.get("author"),
    }


def overview(folders: list[Path], out: Path, px: int) -> None:
    """All models (lod0) in a row at true scale, the figure at the left."""
    reset()
    figure(-0.6, 0.0)
    x = 0.0
    objs = []
    for folder in sorted(
        folders, key=lambda f: -json.loads((f / "manifest.json").read_text())["size_m"]["y"]
    ):
        manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
        size = manifest["size_m"]
        hanging = manifest.get("origin") == "top"
        w = size["x"]
        if manifest["name"] == "cable_bundle":
            continue
        lift = Vector((0, 0, size["y"] + 1.0)) if hanging else Vector((0, 0, 0))
        objs += load(folder / "lod0.glb", Vector((x + w / 2, 0, 0)) + lift)
        x += w + 0.25
    cull_back_faces()
    lo, hi = bounds(objs)
    lo.x = -1.0
    lo.z = 0.0
    hi.z = max(hi.z, FIGURE_M)
    ground((hi.x - lo.x) * 3 + 6)
    camera(lo, hi, (px * 3, int(px * 0.75)), Vector((-0.2, 1.0, -0.35)))
    render(out / "_overview.png")


def icon(folder: Path, px: int) -> Path:
    """HUD icon of a collectible: lod0 three-quarter view on a transparent background.

    Written next to the model as icon.png and named in its manifest (key "icon").
    """
    reset()
    bpy.context.scene.render.film_transparent = True
    objs = load(folder / "lod0.glb", Vector((0, 0, 0)), math.radians(-25))
    cull_back_faces()
    lo, hi = bounds(objs)
    camera(lo, hi, (px, px), Vector((-0.55, 1.0, -0.75)))
    path = folder / "icon.png"
    render(path)
    manifest_path = folder / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["icon"] = "icon.png"
    manifest_path.write_text(
        json.dumps(manifest, indent=1, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    return path


def main() -> None:
    """Render a cell per model folder and the overview (cells.json), or with --icons the icons."""
    args = sys.argv[sys.argv.index("--") + 1 :]
    # Absolute: Blender resolves relative render paths elsewhere than the working directory.
    models = Path(args[0]).resolve()
    out = Path(args[1]).resolve()
    only = set()
    px = 520
    if "--only" in args:
        only = set(args[args.index("--only") + 1].split(","))
    if "--px" in args:
        px = int(args[args.index("--px") + 1])
    out.mkdir(parents=True, exist_ok=True)
    folders = sorted(p for p in models.iterdir() if (p / "manifest.json").is_file())
    if only:
        folders = [f for f in folders if f.name in only]
    if "--icons" in args:
        for folder in folders:
            manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
            if manifest.get("collectible"):
                print("ICON", icon(folder, 256))
        return
    rows = [cell(folder, out, px) for folder in folders]
    if not only:
        overview(folders, out, px)
    (out / "cells.json").write_text(json.dumps(rows, indent=1), encoding="utf-8")


main()
