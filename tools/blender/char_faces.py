"""Render head close-ups of the sheet items (idle frame 0, body height 1.75 m, turned 20 degrees).

Run:
  blender --background --factory-startup --python char_faces.py --
      --items items.json --out faces.png [--px 900]
Uses the helpers of char_sheet.py next to this file.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("char_sheet", HERE / "char_sheet.py")
sheet = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sheet)

HEIGHT = 1.75
SPACING = 0.62
BAND = (1.34, 1.92)


def main() -> None:
    """Import each item once, pose, scale, place and render the head band."""
    argv = sys.argv[sys.argv.index("--") + 1 :]
    p = argparse.ArgumentParser()
    p.add_argument("--items", required=True, type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--px", type=int, default=900)
    args = p.parse_args(argv)
    items = json.loads(args.items.read_text(encoding="utf-8"))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    label_mat = sheet.flat("label", (0.04, 0.04, 0.05))
    for idx, item in enumerate(items):
        extra = []
        if item.get("anim_from"):
            before = set(bpy.data.actions)
            _, lib = sheet.import_glb(Path(item["anim_from"]), f"lib{idx}")
            extra = [a for a in bpy.data.actions if a not in before]
            if item.get("rot_only"):
                for action in extra:
                    sheet.strip_bone_moves(action)
            for o in lib:
                bpy.data.objects.remove(o, do_unlink=True)
        before = set(bpy.data.actions)
        holder, objs = sheet.import_glb(Path(item["path"]), f"f{idx}")
        pool = [a for a in bpy.data.actions if a not in before] + extra
        arm = next((o for o in objs if o.type == "ARMATURE"), None)
        if arm is not None:
            sheet.assign(arm, sheet.find_action(item.get("idle", "idle"), pool), 0.0)
        holder.rotation_euler = (0, 0, math.radians(-20))
        lo, hi = sheet.bounds(objs)
        s = HEIGHT / (hi.z - lo.z)
        holder.scale = (s, s, s)
        lo, hi = sheet.bounds(objs)
        cx = idx * SPACING
        centre = (lo + hi) / 2
        holder.matrix_world = (
            Matrix.Translation((cx - centre.x, -centre.y, -lo.z)) @ holder.matrix_world
        )
        sheet.text(
            item["label"].split(":")[0] + ": " + item.get("short", ""),
            Vector((cx, -1, BAND[1] - 0.012)),
            0.026,
            label_mat,
        )
    width = len(items) * SPACING
    centre = Vector((width / 2 - SPACING / 2, 0, (BAND[0] + BAND[1]) / 2))
    sheet.setup_scene(width, BAND[1] - BAND[0], centre, args.px)
    cam = bpy.context.scene.camera
    cam.data.ortho_scale = width
    bpy.context.scene.render.filepath = str(args.out)
    bpy.ops.render.render(write_still=True)
    print("FACES", len(items))


if __name__ == "__main__":
    main()
