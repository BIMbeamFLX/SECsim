"""Render a comparison sheet of character candidates in daylight, every figure scaled to the same
body height, next to a scale bar of that height.

Run:
  blender --background --factory-startup --python char_sheet.py --
      --items items.json --out sheet.png [--height 1.75] [--px 420]

items.json is a list of {"path", "label", "note"?, "clip"?, "anim_from"?, "walk_phase"?}.
Rows: front (idle frame 0 or rest), three-quarter view, side view mid-stride of the walk clip.
"clip" names the walk clip in the file (case-insensitive substring match); "anim_from" is a GLB
whose actions drive the figure (same bone names), e.g. a separate animation library.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

GAP_M = 0.55


def parse_args() -> argparse.Namespace:
    """Parse arguments after Blender's '--'."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--items", required=True, type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--height", type=float, default=1.75)
    p.add_argument("--px", type=int, default=420)
    p.add_argument("--title", default="")
    return p.parse_args(argv)


def import_glb(path: Path, tag: str) -> tuple[bpy.types.Object, list[bpy.types.Object]]:
    """Import a glTF under a new empty holder; return holder and the new objects."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new = [o for o in bpy.data.objects if o not in before]
    shapes = {pb.custom_shape for o in new if o.type == "ARMATURE" for pb in o.pose.bones}
    for o in [o for o in new if o in shapes]:
        new.remove(o)
        bpy.data.objects.remove(o, do_unlink=True)
    holder = bpy.data.objects.new(f"holder_{tag}", None)
    bpy.context.scene.collection.objects.link(holder)
    for o in new:
        if o.parent is None:
            o.parent = holder
        o["sheet_tag"] = tag
    return holder, new


def find_action(name_part: str, pool: list[bpy.types.Action]) -> bpy.types.Action | None:
    """First action whose name contains name_part (case-insensitive), exact match first."""
    low = name_part.lower()
    exact = [a for a in pool if a.name.lower() == low or a.name.lower().endswith("|" + low)]
    if exact:
        return exact[0]
    return next((a for a in pool if low in a.name.lower()), None)


def strip_bone_moves(action: bpy.types.Action, keep: tuple[str, ...] = ("root", "pelvis")) -> None:
    """Remove location and scale channels of all bones but the root ones (rotation-only reuse
    of a library clip on a skeleton with other bone lengths)."""
    bags = []
    for layer in getattr(action, "layers", []):
        for strip in layer.strips:
            bags.extend(strip.channelbags)
    for bag in bags:
        for fc in list(bag.fcurves):
            path = fc.data_path
            if not path.startswith('pose.bones["'):
                continue
            bone = path.split('"')[1]
            if bone not in keep and path.endswith((".location", ".scale")):
                bag.fcurves.remove(fc)


def assign(arm: bpy.types.Object, action: bpy.types.Action | None, frame: float) -> None:
    """Pose an armature with an action at a frame (None clears to rest)."""
    arm.animation_data_create()
    if arm.animation_data.nla_tracks:
        for track in arm.animation_data.nla_tracks:
            track.mute = True
    arm.animation_data.action = action
    if action is not None and hasattr(arm.animation_data, "action_slot") and len(action.slots):
        arm.animation_data.action_slot = action.slots[0]
    bpy.context.scene.frame_set(int(frame), subframe=frame - int(frame))


def bounds(objs: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    """World bounds of evaluated mesh vertices."""
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    low = np.full(3, math.inf)
    high = np.full(3, -math.inf)
    for o in objs:
        if o.type != "MESH" or o.hide_render:
            continue
        ev = o.evaluated_get(deps)
        mesh = ev.to_mesh()
        n = len(mesh.vertices)
        if n:
            co = np.empty(n * 3)
            mesh.vertices.foreach_get("co", co)
            co = co.reshape(n, 3)
            mw = np.array(ev.matrix_world)
            w = co @ mw[:3, :3].T + mw[:3, 3]
            low = np.minimum(low, w.min(axis=0))
            high = np.maximum(high, w.max(axis=0))
        ev.to_mesh_clear()
    return Vector(low), Vector(high)


def text(body: str, loc: Vector, size: float, mat: bpy.types.Material) -> None:
    """Centred label facing the -Y camera."""
    curve = bpy.data.curves.new("label", "FONT")
    curve.body = body
    curve.size = size
    curve.align_x = "CENTER"
    curve.align_y = "TOP"
    curve.materials.append(mat)
    obj = bpy.data.objects.new("label", curve)
    obj.location = loc
    obj.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.scene.collection.objects.link(obj)


def flat(name: str, rgb: tuple[float, float, float]) -> bpy.types.Material:
    """Unlit-looking material for labels and the scale bar."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
    bsdf.inputs["Emission Strength"].default_value = 1.0
    return mat


def scale_bar(
    x: float, z0: float, height: float, mat_a: bpy.types.Material, mat_b: bpy.types.Material
) -> None:
    """A bar of the given height in 0.25 m bands, standing at x."""
    band = 0.25
    n = int(round(height / band))
    for i in range(n):
        h = min(band, height - i * band)
        bpy.ops.mesh.primitive_cube_add(size=1)
        cube = bpy.context.active_object
        cube.scale = (0.05, 0.05, h)
        cube.location = (x, 0, z0 + i * band + h / 2)
        cube.data.materials.append(mat_a if i % 2 == 0 else mat_b)


def setup_scene(width_m: float, height_m: float, centre: Vector, px_per_m: float) -> None:
    """Daylight: sun plus sky fill, grey ground, AgX, orthographic camera."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = int(width_m * px_per_m)
    scene.render.resolution_y = int(height_m * px_per_m)
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Base Contrast"
    world = bpy.data.worlds.new("day")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.55, 0.68, 0.9, 1)
    bg.inputs[1].default_value = 1.2
    scene.world = world
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 4.5
    sun.angle = math.radians(2.0)
    sun.color = (1.0, 0.96, 0.9)
    sun_obj = bpy.data.objects.new("sun", sun)
    sun_obj.rotation_euler = (math.radians(48), 0, math.radians(-35))
    scene.collection.objects.link(sun_obj)
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = max(width_m, height_m)
    cam = bpy.data.objects.new("cam", cam_data)
    cam.location = (centre.x, -60.0, centre.z)
    cam.rotation_euler = (math.radians(90), 0, 0)
    scene.collection.objects.link(cam)
    scene.camera = cam


def main() -> None:
    """Lay out all items in three rows and render."""
    args = parse_args()
    items = json.loads(args.items.read_text(encoding="utf-8"))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    rows = 3
    row_h = args.height * 1.42
    label_mat = flat("label", (0.04, 0.04, 0.05))
    bar_a = flat("bar_a", (0.9, 0.45, 0.05))
    bar_b = flat("bar_b", (0.1, 0.1, 0.1))
    cursor = 0.0
    scale_bar(cursor + 0.15, -2 * row_h, args.height, bar_a, bar_b)
    for r in range(rows):
        scale_bar(cursor + 0.15, -r * row_h, args.height, bar_a, bar_b)
    text(f"{args.height:.2f} m", Vector((cursor + 0.15, -1, -0.04)), 0.09, label_mat)
    cursor += 0.6
    for idx, item in enumerate(items):
        extra: list[bpy.types.Action] = []
        if item.get("anim_from"):
            before = set(bpy.data.actions)
            _, lib_objs = import_glb(Path(item["anim_from"]), f"lib{idx}")
            extra = [a for a in bpy.data.actions if a not in before]
            if item.get("rot_only"):
                for action in extra:
                    strip_bone_moves(action)
            for o in lib_objs:
                bpy.data.objects.remove(o, do_unlink=True)
        copies = []
        widths = []
        for r in range(rows):
            before_actions = set(bpy.data.actions)
            holder, objs = import_glb(Path(item["path"]), f"i{idx}r{r}")
            own = [a for a in bpy.data.actions if a not in before_actions]
            pool = own + extra
            arm = next((o for o in objs if o.type == "ARMATURE"), None)
            if arm is not None:
                if r < 2:
                    idle = find_action(item.get("idle", "idle"), pool)
                    assign(arm, idle, 0.0)
                else:
                    walk = find_action(item.get("clip", "walk"), pool)
                    f0, f1 = walk.frame_range if walk else (0, 0)
                    assign(arm, walk, f0 + (f1 - f0) * item.get("walk_phase", 0.25))
            if r == 1:
                holder.rotation_euler = (0, 0, math.radians(-35))
            elif r == 2:
                holder.rotation_euler = (0, 0, math.radians(-90))
            lo, hi = bounds(objs)
            native = hi.z - lo.z
            s = args.height / native if r == 0 else copies[0]["scale"]
            if r == 0:
                item["native_m"] = native
            holder.scale = (s, s, s)
            lo, hi = bounds(objs)
            copies.append({"holder": holder, "objs": objs, "scale": s, "lo": lo, "hi": hi})
            widths.append(hi.x - lo.x)
        width = max(max(widths), 0.7)
        cx = cursor + width / 2
        for r, c in enumerate(copies):
            centre = (c["lo"] + c["hi"]) / 2
            c["holder"].matrix_world = (
                Matrix.Translation((cx - centre.x, -centre.y, -r * row_h - c["lo"].z))
                @ c["holder"].matrix_world
            )
        label = f"{item['label']}\n(native {item['native_m']:.2f} m)"
        if item.get("note"):
            label += "\n" + item["note"]
        text(label, Vector((cx, -1, -2 * row_h - 0.06)), 0.075, label_mat)
        cursor += width + GAP_M
    total_w = cursor
    total_h = rows * row_h + 0.15
    bpy.ops.mesh.primitive_plane_add(size=1)
    ground = bpy.context.active_object
    ground.scale = (total_w + 4, 30, 1)
    ground.location = (total_w / 2, 10, -2 * row_h - 0.002)
    gmat = bpy.data.materials.new("ground")
    gmat.use_nodes = True
    gmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.5, 0.5, 0.48, 1)
    ground.data.materials.append(gmat)
    for r in range(2):
        bpy.ops.mesh.primitive_plane_add(size=1)
        g = bpy.context.active_object
        g.scale = (total_w + 4, 30, 1)
        g.location = (total_w / 2, 10, -r * row_h - 0.002)
        g.data.materials.append(gmat)
    centre = Vector((total_w / 2, 0, -(rows - 1) * row_h + total_h / 2 - 0.35))
    setup_scene(total_w, total_h + 0.25, centre, args.px / args.height)
    if args.title:
        text(
            args.title,
            Vector((total_w / 2, -1, centre.z + (total_h + 0.25) / 2 - 0.03)),
            0.09,
            label_mat,
        )
    bpy.context.scene.render.filepath = str(args.out)
    bpy.ops.render.render(write_still=True)
    print(
        "SHEET",
        json.dumps([{k: v for k, v in i.items() if k in ("label", "native_m")} for i in items]),
    )


if __name__ == "__main__":
    main()
