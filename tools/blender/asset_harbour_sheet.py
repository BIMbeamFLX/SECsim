"""Contact sheet of the harbour and coast assets: every level in daylight next to a 1.75 m figure.

Run from the repository root:
  blender --background --factory-startup --python tools/blender/asset_harbour_sheet.py --
      <folder with <name>/lod*.glb> <tiles folder> [--cell 400x300] [--only a,b]
Writes one PNG per tile and tiles.json (name, level, triangles, size) into the tiles folder;
the labelled sheet is assembled outside Blender (asset_harbour_pack.py --sheet).
Ground at the foot, water at the waterline; armour rests on the ground.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ORDER = (
    "rock_a",
    "rock_b",
    "rock_c",
    "rock_d",
    "tetrapod",
    "yacht_cruiser",
    "yacht_large",
    "dinghy",
    "motorboat_small",
    "buoy_light",
    "marker_port",
    "marker_starboard",
    "mooring_buoy",
    "crate_wood_a",
    "crate_wood_b",
    "crate_fish",
    "barrel_plastic",
    "barrel_steel",
    "lifebuoy_stand",
    "harbour_light_red",
    "harbour_light_green",
    "lighthouse",
    "gull",
)
FIGURE_M = 1.75
Vec3 = tuple[float, float, float]


def flat(
    name: str, colour: tuple[float, float, float], roughness: float = 0.8
) -> bpy.types.Material:
    """Plain material."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    node = material.node_tree.nodes["Principled BSDF"]
    node.inputs["Base Color"].default_value = (*colour, 1.0)
    node.inputs["Roughness"].default_value = roughness
    return material


def add_box(name: str, centre: Vec3, size: Vec3, material: bpy.types.Material) -> bpy.types.Object:
    """Box primitive with a material."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    obj.data.materials.append(material)
    return obj


def add_cylinder(
    name: str, centre: Vec3, radius: float, depth: float, material: bpy.types.Material
) -> bpy.types.Object:
    """Cylinder primitive with a material."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=radius, depth=depth, location=centre)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return obj


def figure(x: float, y: float) -> list[bpy.types.Object]:
    """A 1.75 m mannequin standing at (x, y)."""
    cloth = flat("figure", (0.2, 0.3, 0.5))
    skin = flat("skin", (0.62, 0.45, 0.34))
    parts = [
        add_cylinder("leg_l", (x - 0.09, y, 0.43), 0.07, 0.86, cloth),
        add_cylinder("leg_r", (x + 0.09, y, 0.43), 0.07, 0.86, cloth),
        add_box("torso", (x, y, 1.15), (0.38, 0.22, 0.6), cloth),
        add_cylinder("arm_l", (x - 0.24, y, 1.13), 0.045, 0.62, cloth),
        add_cylinder("arm_r", (x + 0.24, y, 1.13), 0.045, 0.62, cloth),
        add_cylinder("neck", (x, y, 1.5), 0.05, 0.08, skin),
    ]
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.115, location=(x, y, FIGURE_M - 0.115))
    head = bpy.context.active_object
    head.data.materials.append(skin)
    bpy.ops.object.shade_smooth()
    parts.append(head)
    return parts


def stage(water: bool) -> None:
    """Sky, sun, ground or water."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "AgX"
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.42, 0.56, 0.78, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.9
    scene.world = world
    sun_data = bpy.data.lights.new("sun", "SUN")
    sun_data.energy = 4.0
    sun_data.angle = math.radians(1.0)
    sun_data.color = (1.0, 0.96, 0.9)
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(42), 0, math.radians(-38))
    scene.collection.objects.link(sun)
    if water:
        material = flat("water", (0.03, 0.09, 0.13), 0.12)
    else:
        material = flat("ground", (0.36, 0.35, 0.33), 0.9)
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(material)


def use_vertex_colours(obj: bpy.types.Object) -> None:
    """Multiply the base colour by the first colour attribute, as glTF viewers do."""
    if not obj.data.color_attributes:
        return
    layer = obj.data.color_attributes[0].name
    for slot in obj.material_slots:
        tree = slot.material.node_tree if slot.material else None
        if tree is None:
            continue
        node = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if node is None or any(n.type == "VERTEX_COLOR" for n in tree.nodes):
            continue
        colour = tree.nodes.new("ShaderNodeVertexColor")
        colour.layer_name = layer
        mix = tree.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        socket = node.inputs["Base Color"]
        if socket.is_linked:
            tree.links.new(socket.links[0].from_socket, mix.inputs["A"])
        else:
            mix.inputs["A"].default_value = socket.default_value
        tree.links.new(colour.outputs["Color"], mix.inputs["B"])
        tree.links.new(mix.outputs["Result"], socket)


def load(path: Path, materials: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Import one level; levels without textures take the materials of lod0 by name."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    meshes = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    obj = meshes[0]
    for slot in obj.material_slots:
        if slot.material and slot.material.name.split(".")[0] in materials:
            slot.material = materials[slot.material.name.split(".")[0]]
    use_vertex_colours(obj)
    return obj


def bounds(objects: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    """World bounds of objects."""
    bpy.context.view_layer.update()
    points = [o.matrix_world @ Vector(c) for o in objects for c in o.bound_box]
    low = Vector([min(p[i] for p in points) for i in range(3)])
    high = Vector([max(p[i] for p in points) for i in range(3)])
    return low, high


def render_tile(objects: list[bpy.types.Object], path: Path, size: tuple[int, int]) -> None:
    """Three-quarter view from the front right that frames all objects."""
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = size
    low, high = bounds(objects)
    centre = (low + high) / 2
    radius = max((high - low).length / 2, 0.6)
    data = bpy.data.cameras.new("camera")
    data.lens = 50
    data.sensor_width = 36
    camera = bpy.data.objects.new("camera", data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    direction = Vector((0.62, -0.72, 0.32)).normalized()
    distance = radius / math.tan(math.radians(17)) * 1.05
    camera.location = centre + direction * distance
    camera.rotation_euler = (centre - camera.location).to_track_quat("-Z", "Y").to_euler()
    data.clip_start = distance * 0.01
    data.clip_end = distance * 10
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(camera)


def main() -> None:
    """Render every level of every asset found in the folder."""
    args = sys.argv[sys.argv.index("--") + 1 :]
    folder = Path(args[0])
    out = Path(args[1])
    out.mkdir(parents=True, exist_ok=True)
    cell = (400, 300)
    if "--cell" in args:
        width, height = args[args.index("--cell") + 1].split("x")
        cell = (int(width), int(height))
    tiles = []
    names = [n for n in ORDER if (folder / n / "lod0.glb").is_file()]
    if "--only" in args:
        wanted = set(args[args.index("--only") + 1].split(","))
        names = [n for n in names if n in wanted]
    for name in names:
        record = json.loads((folder / name / "build.json").read_text(encoding="utf-8"))
        levels = sorted(p for p in (folder / name).glob("lod[0-9].glb"))
        poses: list[tuple[Path, str]] = [(level, "") for level in levels]
        if record.get("morph_targets"):
            poses = [
                (levels[0], ""),
                (levels[0], "flap_up"),
                (levels[0], "flap_down"),
                (levels[0], "sit"),
            ] + [(level, "") for level in levels[1:]]
        for path, pose in poses:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            stage(record["origin"] == "waterline")
            materials: dict[str, bpy.types.Material] = {}
            if path.name != "lod0.glb":
                fine = load(levels[0], {})
                for slot in fine.material_slots:
                    if slot.material:
                        materials[slot.material.name.split(".")[0]] = slot.material
                bpy.data.objects.remove(fine)
            obj = load(path, materials)
            if pose and obj.data.shape_keys:
                obj.data.shape_keys.key_blocks[pose].value = 1.0
            low, high = bounds([obj])
            lift = 0.0
            if record["origin"] == "centre":
                lift = -low.z
            if pose == "sit":
                lift = 1.0
                add_cylinder("bollard", (0, 0, 0.5), 0.16, 1.0, flat("iron", (0.08, 0.08, 0.09)))
            elif record["kind"] == "gull":
                lift = 1.9
            obj.location.z += lift
            low, high = bounds([obj])
            gap = 0.7 + 0.04 * (high - low).length
            people = figure(low.x - gap, (low.y + high.y) / 2)
            tag = f"{path.stem}{'_' + pose if pose else ''}"
            target = out / f"{name}_{tag}.png"
            render_tile([obj, *people], target, cell)
            tiles.append(
                {
                    "name": name,
                    "tile": target.name,
                    "level": tag,
                    "triangles": record["triangles"].get(path.stem, 0),
                    "size_m": record["size_m"],
                    "license": record["license"],
                }
            )
    index = out / "tiles.json"
    done = {tile["name"] for tile in tiles}
    kept = []
    if index.is_file():
        kept = [t for t in json.loads(index.read_text(encoding="utf-8")) if t["name"] not in done]
    merged = sorted(kept + tiles, key=lambda t: ORDER.index(t["name"]))
    index.write_text(json.dumps(merged, indent=1) + "\n", encoding="utf-8")


main()
