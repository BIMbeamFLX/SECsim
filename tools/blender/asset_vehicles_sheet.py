"""Contact sheet of the built vehicle sets: every level, daylight, a 1.75 m figure for scale.

Run:
  blender --background --factory-startup --python tools/blender/asset_vehicles_sheet.py --
      --sets <folder with <name>/lod*.glb> --out <sheet.png> [--engine EEVEE|CYCLES] [--cull]
Renders one row per vehicle (lod0, lod1, lod2 side by side, the figure next to lod0) plus a
line-up of all lod0 models, then joins the rows into one labelled PNG (needs Pillow in the
Python that runs asset_vehicles_compose, see --compose).
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))

from asset_vehicles_specs import SPECS, hex_to_linear  # noqa: E402

# Paint shown per vehicle on the sheet (the game picks per instance from the palette).
SHOW_PAINT = {
    "car_hatch": "#8e1e1e",
    "car_sedan": "#b8bcc0",
    "car_suv": "#e9e9e6",
    "car_coupe": "#1f3555",
    "car_sport": "#7fa6c8",
    "van": "#ecece8",
    "truck_box": "#ecece8",
    "scooter_parked": "#9ed3c0",
}
FIGURE_M = 1.75
GAP_M = 1.2


def reset() -> None:
    """Empty scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def vehicle_material(name: str, paint_hex: str | None, cull: bool) -> bpy.types.Material:
    """Vertex colours, paint mixed in where _PAINT is 1, like the game shader does."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = cull
    tree = material.node_tree
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.5
    colour = tree.nodes.new("ShaderNodeAttribute")
    colour.attribute_name = "Color"
    paint = tree.nodes.new("ShaderNodeAttribute")
    paint.attribute_name = "_PAINT"
    tint = tree.nodes.new("ShaderNodeRGB")
    tint.outputs[0].default_value = (*(hex_to_linear(paint_hex) if paint_hex else (1, 1, 1)), 1)
    multiply = tree.nodes.new("ShaderNodeMix")
    multiply.data_type = "RGBA"
    multiply.blend_type = "MULTIPLY"
    tree.links.new(paint.outputs["Fac"], multiply.inputs["Factor"])
    tree.links.new(colour.outputs["Color"], multiply.inputs[6])
    tree.links.new(tint.outputs[0], multiply.inputs[7])
    tree.links.new(multiply.outputs[2], bsdf.inputs["Base Color"])
    return material


def import_level(path: Path, material: bpy.types.Material) -> bpy.types.Object:
    """Import one level and give it the sheet material."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    objs = [o for o in bpy.data.objects if o not in before]
    mesh = next(o for o in objs if o.type == "MESH")
    for obj in objs:
        if obj is not mesh:
            bpy.data.objects.remove(obj)
    names = [a.name for a in mesh.data.color_attributes]
    if "Color" not in names and names:
        mesh.data.color_attributes[names[0]].name = "Color"
    mesh.data.materials.clear()
    mesh.data.materials.append(material)
    mesh.parent = None
    return mesh


def figure(location: Vector) -> None:
    """Grey 1.75 m mannequin: legs, body, head."""
    material = bpy.data.materials.new("figure")
    material.use_nodes = True
    node = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Base Color"].default_value = (0.08, 0.09, 0.1, 1)
    parts = [
        ("cyl", (0.0, 0.0, 0.43), (0.16, 0.12, 0.43)),
        ("cyl", (0.0, 0.0, 1.17), (0.21, 0.13, 0.32)),
        ("sph", (0.0, 0.0, FIGURE_M - 0.12), (0.11, 0.11, 0.12)),
    ]
    for kind, offset, size in parts:
        if kind == "cyl":
            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1, depth=2)
        else:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1)
        obj = bpy.context.active_object
        obj.location = location + Vector(offset)
        obj.scale = size
        obj.data.materials.append(material)


def daylight(engine: str) -> None:
    """Sun at about 45 degrees and a clear sky, AgX view like the game."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE" if engine == "EEVEE" else "CYCLES"
    if engine != "EEVEE":
        scene.cycles.samples = 48
        scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    tree = world.node_tree
    sky = tree.nodes.new("ShaderNodeTexSky")
    background = next(n for n in tree.nodes if n.type == "BACKGROUND")
    background.inputs["Strength"].default_value = 0.35
    tree.links.new(sky.outputs["Color"], background.inputs["Color"])
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4.0
    sun.data.angle = math.radians(1.5)
    sun.rotation_euler = (math.radians(45), 0, math.radians(35))
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=400)
    ground = bpy.context.active_object
    material = bpy.data.materials.new("ground")
    material.use_nodes = True
    node = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Base Color"].default_value = (0.16, 0.16, 0.16, 1)
    node.inputs["Roughness"].default_value = 0.9
    ground.data.materials.append(material)


def camera_for(objs: list[bpy.types.Object], width: int, height_px: int) -> None:
    """Orthographic camera from the front left and above that frames the objects."""
    bpy.context.view_layer.update()
    points = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    direction = Vector((-0.55, -1.0, 0.62)).normalized()
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    centre = sum(points, Vector()) / len(points)
    cam.location = centre + direction * 80
    cam.rotation_euler = (centre - cam.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    inverse = cam.matrix_world.inverted()
    local = [inverse @ p for p in points]
    span_x = max(p.x for p in local) - min(p.x for p in local)
    span_y = max(p.y for p in local) - min(p.y for p in local)
    mid = Vector(
        (
            (max(p.x for p in local) + min(p.x for p in local)) / 2,
            (max(p.y for p in local) + min(p.y for p in local)) / 2,
            0,
        )
    )
    cam.location = cam.matrix_world @ mid
    aspect = width / height_px
    cam_data.ortho_scale = max(span_x, span_y * aspect) * 1.08
    cam_data.clip_end = 400
    scene = bpy.context.scene
    scene.camera = cam
    scene.render.resolution_x = width
    scene.render.resolution_y = height_px
    scene.render.film_transparent = False


def render_row(name: str, folder: Path, out: Path, engine: str, cull: bool) -> dict:
    """One vehicle: lod0, lod1, lod2 side by side, the figure next to lod0."""
    reset()
    daylight(engine)
    material = vehicle_material(name, SHOW_PAINT.get(name), cull)
    manifest = json.loads((folder / name / "manifest.json").read_text(encoding="utf-8"))
    objs = []
    x = 0.0
    width = manifest["size_m"]["x"]
    for level in range(3):
        obj = import_level(folder / name / f"lod{level}.glb", material)
        obj.location = Vector((x, 0, 0))
        objs.append(obj)
        x += width + GAP_M
    figure(Vector((-width / 2 - 0.7, -manifest["size_m"]["z"] / 2 + 0.6, 0)))
    camera_for(objs, 1500, 420)
    bpy.context.scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    return {"name": name, "triangles": manifest["triangles"], "size_m": manifest["size_m"]}


def render_lineup(names: list[str], folder: Path, out: Path, engine: str) -> None:
    """All lod0 models side by side at one scale, with the figure."""
    reset()
    daylight(engine)
    objs = []
    x = 0.0
    for name in names:
        manifest = json.loads((folder / name / "manifest.json").read_text(encoding="utf-8"))
        width = manifest["size_m"]["x"]
        material = vehicle_material(name, SHOW_PAINT.get(name), False)
        obj = import_level(folder / name / "lod0.glb", material)
        obj.location = Vector((x + width / 2, 0, 0))
        objs.append(obj)
        x += width + 0.8
    figure(Vector((-0.8, -2.0, 0)))
    camera_for(objs, 2400, 520)
    bpy.context.scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)


def main() -> None:
    """Render the rows and the line-up; write rows.json for the composer."""
    parser = argparse.ArgumentParser()
    parser.add_argument("--sets", required=True)
    parser.add_argument("--out", required=True, help="folder for the row images")
    parser.add_argument("--engine", default="EEVEE")
    parser.add_argument("--cull", action="store_true", help="hide back faces (winding check)")
    parser.add_argument("--only", default="")
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = parser.parse_args(argv)
    folder = Path(args.sets)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    wanted = {n for n in args.only.split(",") if n}
    names = [s.name for s in SPECS if (folder / s.name / "manifest.json").is_file()]
    names = [n for n in names if not wanted or n in wanted]
    rows = [render_row(n, folder, out / f"row_{n}.png", args.engine, args.cull) for n in names]
    if not wanted:
        # The scooter first: behind the bus it would be hidden.
        order = sorted(names, key=lambda name: 0 if name.startswith("scooter") else 1)
        render_lineup(order, folder, out / "lineup.png", args.engine)
    (out / "rows.json").write_text(json.dumps(rows, indent=1), encoding="utf-8")


main()
