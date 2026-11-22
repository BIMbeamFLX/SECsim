"""Render one contact-sheet cell per street prop and plant set: all LODs next to a 1.75 m figure.

Run from the repository root after asset_street_build.py:
  blender --background --factory-startup --python tools/blender/asset_street_sheet.py --
      --out DIR [--models apps/web/public/assets/models/street] [--only a,b]
Daylight as in the game: the day sky HDRI of the client plus a sun at 50 degrees; calcada
ground from the client textures. Writes DIR/<name>.png and DIR/cells.json (triangles, bytes).
Facade items (origin "wall") are shown on a wall, the lamp and the aircon at their mounting
height.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT / "apps/web/public/assets/models/street"
HDRI = ROOT / "apps/web/public/assets/hdri/day_1024.hdr"
GROUND = ROOT / "apps/web/public/assets/textures/calcada/diff_512.jpg"
# Height of the lowest point of a facade item above the ground, metres.
MOUNT_M = {"wall_lamp": 2.3, "aircon": 2.4, "aircon_rusted": 2.4}
FIGURE_M = 1.75


def reset() -> None:
    """Empty scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(
    name: str, colour: tuple[float, float, float, float], roughness: float = 0.8
) -> bpy.types.Material:
    """Plain material."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes["Principled BSDF"]
    node.inputs["Base Color"].default_value = colour
    node.inputs["Roughness"].default_value = roughness
    return mat


def figure(x: float) -> list[bpy.types.Object]:
    """Grey 1.75 m mannequin standing at x, facing -y."""
    grey = material("figure", (0.1, 0.105, 0.11, 1.0), 0.9)
    parts = []
    s = FIGURE_M / 1.75

    def add(obj: bpy.types.Object) -> None:
        obj.data.materials.append(grey)
        for polygon in obj.data.polygons:
            polygon.use_smooth = True
        parts.append(obj)

    for side in (-1, 1):
        bpy.ops.mesh.primitive_cylinder_add(
            radius=0.065 * s, depth=0.86 * s, location=(x + side * 0.1 * s, 0, 0.43 * s)
        )
        add(bpy.context.active_object)
        bpy.ops.mesh.primitive_cylinder_add(
            radius=0.045 * s, depth=0.62 * s, location=(x + side * 0.24 * s, 0, 1.17 * s)
        )
        add(bpy.context.active_object)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.17 * s, depth=0.62 * s, location=(x, 0, 1.17 * s))
    torso = bpy.context.active_object
    torso.scale = (1.0, 0.62, 1.0)
    add(torso)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.11 * s, location=(x, 0, 1.63 * s))
    add(bpy.context.active_object)
    return parts


def import_glb(path: Path) -> list[bpy.types.Object]:
    """Import a GLB and return its mesh objects."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [o for o in bpy.data.objects if o not in before and o.type == "MESH"]


def bounds(objects: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    """World bounds of objects."""
    bpy.context.view_layer.update()
    low = Vector((math.inf,) * 3)
    high = Vector((-math.inf,) * 3)
    for obj in objects:
        for corner in obj.bound_box:
            p = obj.matrix_world @ Vector(corner)
            for i in range(3):
                low[i] = min(low[i], p[i])
                high[i] = max(high[i], p[i])
    return low, high


def move(objects: list[bpy.types.Object], offset: Vector) -> None:
    """Shift top-level objects."""
    for obj in objects:
        if obj.parent is None:
            obj.location += offset


def setup_world(ground_size: float) -> None:
    """Sky HDRI, sun and a calcada ground plane."""
    scene = bpy.context.scene
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    tree = world.node_tree
    background = tree.nodes["Background"]
    if HDRI.is_file():
        env = tree.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(str(HDRI))
        tree.links.new(env.outputs["Color"], background.inputs["Color"])
        background.inputs["Strength"].default_value = 0.8
    else:
        background.inputs["Color"].default_value = (0.55, 0.65, 0.8, 1)
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.2
    sun.data.angle = math.radians(1.5)
    sun.rotation_euler = (math.radians(40), 0.0, math.radians(-35))
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=ground_size, location=(0, 0, 0))
    plane = bpy.context.active_object
    ground = bpy.data.materials.new("ground")
    ground.use_nodes = True
    node = ground.node_tree.nodes["Principled BSDF"]
    node.inputs["Roughness"].default_value = 0.9
    if GROUND.is_file():
        tex = ground.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(GROUND))
        mapping = ground.node_tree.nodes.new("ShaderNodeMapping")
        coords = ground.node_tree.nodes.new("ShaderNodeTexCoord")
        mapping.inputs["Scale"].default_value = (ground_size / 5.4, ground_size / 5.4, 1)
        ground.node_tree.links.new(coords.outputs["UV"], mapping.inputs["Vector"])
        ground.node_tree.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        ground.node_tree.links.new(tex.outputs["Color"], node.inputs["Base Color"])
    plane.data.materials.append(ground)
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"


def wall(x0: float, x1: float, height: float) -> None:
    """Plastered wall behind facade items (its front face at y = 0)."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, 0.1, height / 2))
    block = bpy.context.active_object
    block.scale = (x1 - x0, 0.2, height)
    block.data.materials.append(material("plaster", (0.82, 0.74, 0.6, 1.0), 0.9))


def render_cell(
    name: str, lods: list[Path], out: Path, size: tuple[int, int], mount: float, on_wall: bool
) -> None:
    """One cell: figure, then every LOD left to right, framed from the front left."""
    reset()
    groups = [import_glb(path) for path in lods]
    # Simplified levels carry no textures: the client draws them with the material of lod0.
    shared = {
        slot.material.name.split(".")[0]: slot.material
        for obj in groups[0]
        for slot in obj.material_slots
        if slot.material
    }
    for objects in groups[1:]:
        for obj in objects:
            for slot in obj.material_slots:
                if slot.material and slot.material.name.split(".")[0] in shared:
                    slot.material = shared[slot.material.name.split(".")[0]]
    x = 0.0
    people = figure(0.0)
    x = 0.55
    placed: list[bpy.types.Object] = []
    for objects in groups:
        low, high = bounds(objects)
        width = high.x - low.x
        move(objects, Vector((x - low.x + 0.15, 0.0, mount)))
        x += width + 0.45
        placed += objects
    low, high = bounds(placed + people)
    if on_wall:
        wall(low.x - 0.5, high.x + 0.5, max(high.z + 0.6, 3.2))
    setup_world(max(40.0, (high.x - low.x) * 6))
    centre = (low + high) / 2
    span = max(high.x - low.x, (high.z - low.z) * size[0] / size[1])
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.lens = 50
    bpy.context.scene.collection.objects.link(camera)
    bpy.context.scene.camera = camera
    fov = 2 * math.atan(36 / 2 / camera.data.lens)
    distance = span * 0.62 / math.tan(fov / 2) + (high.y - low.y)
    direction = Vector((-0.28, -1.0, 0.36)).normalized()
    camera.location = centre + direction * distance
    camera.rotation_euler = (centre - camera.location).to_track_quat("-Z", "Y").to_euler()
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = str(out / f"{name}.png")
    bpy.ops.render.render(write_still=True)


def main() -> None:
    """Render a cell per prop folder and per plant set."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--models", type=Path, default=MODELS)
    parser.add_argument("--only", default="")
    args = parser.parse_args(argv)
    args.out.mkdir(parents=True, exist_ok=True)
    wanted = {n for n in args.only.split(",") if n}
    cells = []
    for folder in sorted(p for p in args.models.iterdir() if (p / "manifest.json").is_file()):
        if folder.name == "veg" or (wanted and folder.name not in wanted):
            continue
        manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
        lods = [folder / "lod0.glb", folder / "lod1.glb"]
        wall_item = manifest.get("origin") == "wall"
        render_cell(
            folder.name, lods, args.out, (720, 450), MOUNT_M.get(folder.name, 0.0), wall_item
        )
        files = manifest.get("files") or {
            p.name: {"bytes": p.stat().st_size} for p in folder.glob("*.glb")
        }
        cells.append(
            {
                "name": folder.name,
                "title": manifest.get("title", ""),
                "kind": manifest.get("kind", ""),
                "license": manifest.get("license", ""),
                "triangles": manifest["triangles"],
                "size_m": manifest["size_m"],
                "bytes": {k: v["bytes"] for k, v in files.items()},
                "texture_px": manifest.get("texture_px"),
            }
        )
    veg = args.models / "veg" / "manifest.json"
    if veg.is_file():
        for plant in json.loads(veg.read_text(encoding="utf-8"))["plants"]:
            if wanted and plant["name"] not in wanted:
                continue
            lods = [args.models / "veg" / lod["file"] for lod in plant["lods"]]
            render_veg_cell(plant, lods, args.models / "veg", args.out)
            cells.append(
                {
                    "name": plant["name"],
                    "title": plant["title"],
                    "kind": "veg",
                    "license": plant["license"],
                    "triangles": {
                        f"lod{i}": lod["triangles"] for i, lod in enumerate(plant["lods"])
                    },
                    "size_m": {"y": plant["height"], "x": plant["radius"] * 2},
                    "bytes": {
                        Path(lod["file"]).name: (args.models / "veg" / lod["file"]).stat().st_size
                        for lod in plant["lods"]
                    },
                    "texture_px": max(int(k) for k in plant["atlas"]),
                }
            )
    (args.out / "cells.json").write_text(json.dumps(cells, indent=1), encoding="utf-8")


def render_veg_cell(plant: dict, lods: list[Path], folder: Path, out: Path) -> None:
    """Plant sets carry no material: give them their atlas with alpha before rendering."""
    atlas = folder / plant["atlas"][max(plant["atlas"], key=int)]
    original = import_glb

    def textured(path: Path) -> list[bpy.types.Object]:
        objects = original(path)
        mat = bpy.data.materials.get("veg_atlas")
        if mat is None:
            mat = bpy.data.materials.new("veg_atlas")
            mat.use_nodes = True
            tree = mat.node_tree
            node = tree.nodes["Principled BSDF"]
            tex = tree.nodes.new("ShaderNodeTexImage")
            tex.image = bpy.data.images.load(str(atlas))
            tree.links.new(tex.outputs["Color"], node.inputs["Base Color"])
            if plant.get("alphaTest", 0) > 0:
                tree.links.new(tex.outputs["Alpha"], node.inputs["Alpha"])
                mat.surface_render_method = "DITHERED"
            node.inputs["Roughness"].default_value = 0.8
            mat.use_backface_culling = False
        for obj in objects:
            obj.data.materials.clear()
            obj.data.materials.append(mat)
        return objects

    globals()["import_glb"] = textured
    try:
        render_cell(plant["name"], lods, out, (720, 450), 0.0, False)
    finally:
        globals()["import_glb"] = original


if __name__ == "__main__":
    main()
