"""Render a contact sheet of roster characters at one common scale and measure their heights.

Run from the repository root:
  blender --background --factory-startup --python tools/blender/roster_sheet.py --
      --root assets-incoming/sec-roster --ids secrab,gigi,... [--names "SECrab,Gigi,..."]
      [--out assets-incoming/sec-roster/_sheet.png] [--heights heights.json] [--px-per-m 300]

Each <root>/<id>/model.glb is imported twice. The top row shows the front (glTF +z faces the
camera), the bottom row the same model turned 90 degrees (side view). An orthographic camera
keeps every figure at the same scale. Labels show the name and the measured height.
Heights are taken from the evaluated (deformed) mesh vertices in the imported rest frame.
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

LOG = logging.getLogger("roster_sheet")
GAP = 0.35
ROW_GAP_FACTOR = 0.35


def parse_args() -> argparse.Namespace:
    """Parse arguments after the Blender '--' separator."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--root", required=True, type=Path)
    p.add_argument("--ids", required=True)
    p.add_argument("--names", default="")
    p.add_argument("--out", type=Path)
    p.add_argument("--heights", type=Path)
    p.add_argument("--px-per-m", type=float, default=300.0)
    return p.parse_args(argv)


def import_model(path: Path, tag: str) -> bpy.types.Object:
    """Import a GLB and parent all its top-level objects to a new empty; return the empty."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new = [o for o in bpy.data.objects if o not in before]
    holder = bpy.data.objects.new(f"holder_{tag}", None)
    bpy.context.scene.collection.objects.link(holder)
    for obj in new:
        if obj.parent is None:
            obj.parent = holder
    for obj in new:
        obj["roster_tag"] = tag
    return holder


def mesh_bounds(tag: str) -> tuple[Vector, Vector]:
    """Return world bounds of evaluated mesh vertices of all objects carrying tag."""
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    low = np.full(3, math.inf)
    high = np.full(3, -math.inf)
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH" or obj.get("roster_tag") != tag:
            continue
        ev = obj.evaluated_get(deps)
        mesh = ev.to_mesh()
        n = len(mesh.vertices)
        if n:
            co = np.empty(n * 3, dtype=np.float64)
            mesh.vertices.foreach_get("co", co)
            co = co.reshape(n, 3)
            mw = np.array(ev.matrix_world)
            world = co @ mw[:3, :3].T + mw[:3, 3]
            low = np.minimum(low, world.min(axis=0))
            high = np.maximum(high, world.max(axis=0))
        ev.to_mesh_clear()
    return Vector(low), Vector(high)


def add_label(text: str, location: Vector, size: float, material: bpy.types.Material) -> None:
    """Add a centred text object facing the -Y camera."""
    curve = bpy.data.curves.new(f"label_{text}", "FONT")
    curve.body = text
    curve.size = size
    curve.align_x = "CENTER"
    curve.align_y = "TOP"
    curve.materials.append(material)
    obj = bpy.data.objects.new(f"label_{text}", curve)
    obj.location = location
    obj.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.scene.collection.objects.link(obj)


def flat_material(name: str, rgba: tuple[float, float, float, float]) -> bpy.types.Material:
    """Return an emissive flat material for labels."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Emission Color"].default_value = rgba
    bsdf.inputs["Emission Strength"].default_value = 1.0
    return mat


def setup_render(width_m: float, height_m: float, centre: Vector, px_per_m: float) -> None:
    """Create world, lights and an orthographic camera framing the given extent."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    res_x = max(int(width_m * px_per_m), 64)
    res_y = max(int(height_m * px_per_m), 64)
    scale = 1.0
    if max(res_x, res_y) > 8000:
        scale = 8000 / max(res_x, res_y)
    scene.render.resolution_x = int(res_x * scale)
    scene.render.resolution_y = int(res_y * scale)
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("sheet")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.82, 0.84, 0.86, 1)
    bg.inputs[1].default_value = 1.0
    scene.world = world
    for rot, energy in (((50, 0, -30), 3.0), ((70, 0, 150), 1.2)):
        light = bpy.data.lights.new("sun", "SUN")
        light.energy = energy
        obj = bpy.data.objects.new("sun", light)
        obj.rotation_euler = tuple(math.radians(a) for a in rot)
        scene.collection.objects.link(obj)
    cam_data = bpy.data.cameras.new("camera")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = max(width_m, height_m)
    cam_data.clip_start = 0.01
    cam_data.clip_end = 1000
    cam = bpy.data.objects.new("camera", cam_data)
    cam.location = (centre.x, -100.0, centre.z)
    cam.rotation_euler = (math.radians(90), 0, 0)
    scene.collection.objects.link(cam)
    scene.camera = cam


def main() -> None:
    """Import every roster model, lay out front and side rows, render and write heights."""
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    args = parse_args()
    ids = [i.strip() for i in args.ids.split(",") if i.strip()]
    names = [n.strip() for n in args.names.split(",")] if args.names else ids
    if len(names) != len(ids):
        raise SystemExit("--names must list one name per id")
    out = args.out or args.root / "_sheet.png"
    bpy.ops.wm.read_factory_settings(use_empty=True)

    figures = []
    for cid in ids:
        path = args.root / cid / "model.glb"
        front = import_model(path, f"{cid}_front")
        side = import_model(path, f"{cid}_side")
        side.rotation_euler = (0, 0, math.radians(90))
        bpy.context.view_layer.update()
        lo, hi = mesh_bounds(f"{cid}_front")
        slo, shi = mesh_bounds(f"{cid}_side")
        dims = hi - lo
        figures.append(
            {
                "id": cid,
                "front": front,
                "side": side,
                "lo": lo,
                "hi": hi,
                "slo": slo,
                "shi": shi,
                "dims": dims,
            }
        )
        LOG.info("%s dims x=%.3f y=%.3f z=%.3f", cid, dims.x, dims.y, dims.z)

    max_h = max(f["dims"].z for f in figures)
    row_gap = max_h * ROW_GAP_FACTOR
    label_size = max_h * 0.07
    cursor = 0.0
    label_mat = flat_material("label", (0.05, 0.05, 0.05, 1))
    for fig, name in zip(figures, names, strict=True):
        width = max(fig["dims"].x, fig["shi"].x - fig["slo"].x)
        cx = cursor + width / 2
        fc = (fig["lo"] + fig["hi"]) / 2
        sc = (fig["slo"] + fig["shi"]) / 2
        fig["front"].matrix_world = (
            Matrix.Translation((cx - fc.x, -fc.y, -fig["lo"].z)) @ fig["front"].matrix_world
        )
        bottom_z = -(max_h + row_gap)
        fig["side"].matrix_world = (
            Matrix.Translation((cx - sc.x, -sc.y, bottom_z - fig["slo"].z))
            @ fig["side"].matrix_world
        )
        add_label(f"{name}", Vector((cx, -5, -row_gap * 0.12)), label_size, label_mat)
        add_label(
            f"{fig['dims'].z:.2f} m",
            Vector((cx, -5, bottom_z - row_gap * 0.12)),
            label_size,
            label_mat,
        )
        fig["x"] = cx
        cursor += width + GAP
    total_w = cursor - GAP
    top = max_h * 1.05
    bottom = -(max_h + row_gap) - row_gap * 0.6
    margin = max_h * 0.08
    centre = Vector((total_w / 2, 0, (top + bottom) / 2))
    setup_render(total_w + 2 * margin, top - bottom + 2 * margin, centre, args.px_per_m)
    bpy.context.scene.render.filepath = str(out.resolve())
    bpy.ops.render.render(write_still=True)
    LOG.info("wrote %s", out)

    if args.heights:
        rows = {
            f["id"]: {
                "height_m": round(f["dims"].z, 3),
                "width_m": round(f["dims"].x, 3),
                "depth_m": round(f["dims"].y, 3),
            }
            for f in figures
        }
        args.heights.write_text(json.dumps(rows, indent=2), encoding="utf-8")
        LOG.info("wrote %s", args.heights)


main()
