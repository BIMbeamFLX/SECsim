"""Render the contact sheet panels of the monte-mercado group from monte_mercado.blend.

Daylight as in the game (the day sky HDRI plus a sun), a 1.75 m scale figure in every panel,
all detail levels side by side. Writes one PNG per panel; tools/blender/asset_monte_pack.py
--sheet joins them into one labelled sheet.

  blender --background --factory-startup --python tools/blender/asset_monte_sheet.py -- \
      --blend <raw>/monte_mercado.blend --hdri apps/web/public/assets/hdri/day.hdr --out <dir>
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

FIGURE_M = 1.75


def figure(name: str, location: tuple[float, float, float]) -> bpy.types.Object:
    """Neutral mannequin, 1.75 m tall, standing on location, facing -y."""
    bm = bmesh.new()

    def tube(a: tuple, b: tuple, r: float) -> None:
        start, end = Vector(a), Vector(b)
        axis = end - start
        rot = Vector((0, 0, 1)).rotation_difference(axis.normalized()).to_matrix().to_4x4()
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            segments=10,
            radius1=r,
            radius2=r,
            depth=axis.length,
            matrix=Matrix.Translation(start + axis / 2) @ rot,
        )

    for x in (-0.1, 0.1):
        tube((x, 0, 0.0), (x, 0, 0.86), 0.07)
        tube((x * 2.3, 0, 0.82), (x * 2.5, 0, 1.42), 0.045)
    bmesh.ops.create_cube(
        bm,
        size=1.0,
        matrix=Matrix.Translation((0, 0, 1.13)) @ Matrix.Diagonal((0.38, 0.22, 0.6, 1)),
    )
    tube((0, 0, 1.43), (0, 0, 1.52), 0.05)
    bmesh.ops.create_uvsphere(
        bm,
        u_segments=16,
        v_segments=10,
        radius=0.115,
        matrix=Matrix.Translation((0, 0, FIGURE_M - 0.115)),
    )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    material = bpy.data.materials.new(f"{name}_mat")
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (0.32, 0.42, 0.55, 1)
    shader.inputs["Roughness"].default_value = 0.6
    mesh.materials.append(material)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    bpy.context.scene.collection.objects.link(obj)
    return obj


def setup_world(hdri: Path) -> None:
    """Day sky HDRI as world light plus a sun at 52 degrees."""
    scene = bpy.context.scene
    world = bpy.data.worlds.new("day")
    world.use_nodes = True
    tree = world.node_tree
    background = next(n for n in tree.nodes if n.type == "BACKGROUND")
    texture = tree.nodes.new("ShaderNodeTexEnvironment")
    texture.image = bpy.data.images.load(str(hdri))
    tree.links.new(texture.outputs["Color"], background.inputs["Color"])
    background.inputs["Strength"].default_value = 0.8
    scene.world = world
    sun_data = bpy.data.lights.new("sun", "SUN")
    sun_data.energy = 3.6
    sun_data.angle = math.radians(1.5)
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(38), 0, math.radians(-35))
    scene.collection.objects.link(sun)
    plane = bpy.data.meshes.new("ground")
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=200)
    bm.to_mesh(plane)
    bm.free()
    material = bpy.data.materials.new("ground_mat")
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (0.36, 0.34, 0.31, 1)
    shader.inputs["Roughness"].default_value = 0.9
    plane.materials.append(material)
    ground = bpy.data.objects.new("ground", plane)
    scene.collection.objects.link(ground)
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 48
    scene.view_settings.view_transform = "AgX"
    scene.render.image_settings.file_format = "PNG"


def all_level_objects() -> dict[str, list[bpy.types.Object]]:
    """Objects of each model collection, sorted by level."""
    out = {}
    for collection in bpy.data.collections:
        objects = sorted(collection.objects, key=lambda o: o.name)
        if objects:
            out[collection.name] = objects
    return out


def place(
    obj: bpy.types.Object, x: float, y: float = 0.0, z: float = 0.0, yaw: float = 0.0
) -> None:
    """Show an object at a spot."""
    obj.hide_render = False
    obj.location = (x, y, z)
    obj.rotation_euler = (0, 0, math.radians(yaw))


def camera_for(points: list[Vector], direction: Vector, lens: float = 50.0) -> bpy.types.Object:
    """Camera looking along -direction that frames the points."""
    scene = bpy.context.scene
    data = bpy.data.cameras.new("cam")
    data.lens = lens
    cam = bpy.data.objects.new("cam", data)
    scene.collection.objects.link(cam)
    centre = sum(points, Vector()) / len(points)
    cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    cam.location = centre + direction.normalized() * 50
    bpy.context.view_layer.update()
    coords = [c for p in points for c in p]
    location, _ = cam.camera_fit_coords(bpy.context.evaluated_depsgraph_get(), coords)
    offset = Vector(location) - centre
    cam.location = centre + offset * 1.12
    data.clip_end = 2000
    scene.camera = cam
    return cam


def corners(obj: bpy.types.Object) -> list[Vector]:
    """World corners of an object's bounding box."""
    bpy.context.view_layer.update()
    return [obj.matrix_world @ Vector(c) for c in obj.bound_box]


def render(path: Path, width: int, height: int) -> None:
    """Render the scene camera to a PNG."""
    scene = bpy.context.scene
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def stretched_copy(obj: bpy.types.Object, extra: float, above: float) -> bpy.types.Object:
    """Copy of a pylon with every vertex above `above` moved up by extra metres."""
    copy = obj.copy()
    copy.data = obj.data.copy()
    bpy.context.scene.collection.objects.link(copy)
    for vert in copy.data.vertices:
        if vert.co.z > above + 1e-4:
            vert.co.z += extra
    return copy


def rope(name: str, start: Vector, end: Vector) -> bpy.types.Object:
    """Thin dark cylinder as the haul rope."""
    bm = bmesh.new()
    axis = end - start
    rot = Vector((0, 0, 1)).rotation_difference(axis.normalized()).to_matrix().to_4x4()
    bmesh.ops.create_cone(
        bm,
        cap_ends=False,
        segments=6,
        radius1=0.025,
        radius2=0.025,
        depth=axis.length,
        matrix=Matrix.Translation(start + axis / 2) @ rot,
    )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    material = bpy.data.materials.new(f"{name}_mat")
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (0.05, 0.05, 0.05, 1)
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def main() -> None:
    """Render every panel."""
    parser = argparse.ArgumentParser()
    parser.add_argument("--blend", required=True)
    parser.add_argument("--hdri", required=True)
    parser.add_argument("--out", required=True)
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = parser.parse_args(argv)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=args.blend)
    setup_world(Path(args.hdri))
    models = all_level_objects()
    view = Vector((1.0, -1.7, 0.75))
    panels: dict[str, list[str]] = {}

    def hide_all() -> None:
        for objects in models.values():
            for obj in objects:
                obj.hide_render = True
        for obj in list(bpy.data.objects):
            if obj.name.startswith(("fig", "cam", "rope", "stretch")):
                bpy.data.objects.remove(obj)

    def shoot(
        name: str,
        shown: list[bpy.types.Object],
        labels: list[str],
        direction: Vector,
        size: tuple[int, int] = (1100, 760),
    ) -> None:
        points = [c for obj in shown for c in corners(obj)]
        camera_for(points, direction)
        render(out / f"{name}.png", *size)
        panels[name] = labels

    # 1 gondola: three levels.
    hide_all()
    g = models["gondola"]
    shown = [figure("fig", (-2.6, 0, 0))]
    for k, obj in enumerate(g):
        place(obj, k * 2.9)
        shown.append(obj)
    shoot("gondola", shown, [obj.name for obj in g], view)
    # 2 pylon with gondolas on the rope, and a pylon stretched to a 28 m rope.
    hide_all()
    p = models["pylon"]
    place(p[0], 0)
    place(p[1], 9)
    tall = stretched_copy(p[0], 12.0, 1.0)
    tall.name = "stretch_pylon"
    tall.location = (18, 0, 0)
    for x in (-2.8, 2.8):
        rope(f"rope{x}", Vector((x, -14, 16.0)), Vector((x, 14, 16.0)))
    # On the +x track the outer side is +x: the cabin turns its arm (-x) outwards.
    place(g[0], 2.8, -6.5, 16.0 - 5.05, yaw=180)
    shown = [p[0], p[1], tall, figure("fig", (1.6, -1.2, 0)), g[0]]
    shoot(
        "pylon",
        shown,
        [p[0].name, p[1].name, "pylon_lod0 stretched +12 m"],
        Vector((1.0, -1.9, 0.55)),
        (1100, 900),
    )
    # 3 sledge with drivers wearing the boater.
    hide_all()
    s = models["sledge"]
    h = models["straw_hat"]
    place(s[0], 0)
    place(s[1], 2.0)
    fig_a = figure("fig_a", (-1.3, 0.4, 0))
    fig_b = figure("fig_b", (3.3, 0.4, 0))
    place(h[0], -1.3, 0.4, FIGURE_M - 0.075)
    place(h[1], 3.3, 0.4, FIGURE_M - 0.075)
    shoot(
        "sledge",
        [s[0], s[1], fig_a, fig_b, h[0], h[1]],
        [s[0].name, s[1].name, h[0].name + " (left figure)", h[1].name + " (right figure)"],
        view,
    )
    # 4 market stalls.
    hide_all()
    stalls = models["market_stall_a"] + models["market_stall_b"]
    shown = [figure("fig", (-2.2, -0.9, 0))]
    for k, obj in enumerate(stalls):
        place(obj, k * 3.3)
        shown.append(obj)
    shoot("market", shown, [obj.name for obj in stalls], Vector((0.35, -1.7, 0.7)), (1300, 700))
    # 5 kick scooter and skateboard.
    hide_all()
    rideables = models["kick_scooter"] + models["skateboard"]
    shown = [figure("fig", (-0.9, 0.3, 0))]
    for k, obj in enumerate(rideables):
        place(obj, k * 0.75, yaw=0)
        shown.append(obj)
    shoot("rideables", shown, [obj.name for obj in rideables], Vector((1.0, -1.5, 0.7)))
    # 6 close-ups of the detailed levels.
    hide_all()
    place(g[0], 0)
    shoot("gondola_close", [g[0]], ["gondola_lod0 close"], Vector((0.9, -1.3, 0.3)), (800, 760))
    hide_all()
    place(s[0], 0, yaw=-20)
    shoot("sledge_close", [s[0]], ["sledge_lod0 close"], Vector((0.9, -1.4, 0.9)), (800, 760))
    hide_all()
    place(stalls[0], 0)
    shoot(
        "market_close",
        [stalls[0]],
        ["market_stall_a_lod0 close"],
        Vector((0.5, -1.4, 0.55)),
        (800, 760),
    )
    (out / "panels.json").write_text(json.dumps(panels, indent=1), encoding="utf-8")


main()
