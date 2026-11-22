"""Clip sheet of cast figures: every figure in every clip (idle, walk, run, sit, talk), 3/4 view.

Rows are clips, columns are figures at their game height (heightM), each row with a 1.75 m bar
in 0.25 m bands. Poses are taken at a fixed phase of each clip.

Run:
  blender --background --factory-startup --python char_cohort_clips.py --
      --dir <glb dir> --cast cohort-flat.json --out clips.png [--phase 0.3]
GLBs may be meshopt-free previews (Blender's importer does not decode meshopt).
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

BAR_M = 1.75
COLUMN_M = 0.95
ROW_M = 2.2
YAW_DEG = -55.0


def parse_args() -> argparse.Namespace:
    """Arguments after Blender's '--'."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--dir", required=True, type=Path)
    p.add_argument("--cast", required=True, type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--phase", type=float, default=0.3)
    p.add_argument("--px-per-m", type=float, default=150.0)
    return p.parse_args(argv)


def place(
    path: Path, tag: str, clip: str, phase: float, height: float, x: float, z0: float
) -> bool:
    """Import a figure, pose it in a clip at a phase, scale to height, stand it at (x, z0).

    Returns False if the file has no such clip (the figure then stands in its rest pose).
    """
    before = set(bpy.data.actions)
    holder, objs = sheet.import_glb(path, tag)
    pool = [a for a in bpy.data.actions if a not in before]
    arm = next((o for o in objs if o.type == "ARMATURE"), None)
    action = sheet.find_action(clip, pool)
    if arm is not None:
        sheet.assign(arm, sheet.find_action("idle", pool), 0.0)
        lo, hi = sheet.bounds(objs)
        s = height / (hi.z - lo.z)
        f0, f1 = action.frame_range if action is not None else (0.0, 0.0)
        sheet.assign(arm, action, f0 + (f1 - f0) * phase)
    else:
        lo, hi = sheet.bounds(objs)
        s = height / (hi.z - lo.z)
    holder.scale = (s, s, s)
    holder.rotation_euler = (0, 0, math.radians(YAW_DEG))
    lo, hi = sheet.bounds(objs)
    centre = (lo + hi) / 2
    holder.matrix_world = (
        Matrix.Translation((x - centre.x, -centre.y, z0 - lo.z)) @ holder.matrix_world
    )
    return action is not None


def main() -> None:
    """Lay out clips as rows and figures as columns, render."""
    args = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cast = json.loads(args.cast.read_text(encoding="utf-8"))
    clips = cast[0]["clips"]
    ink = sheet.flat("ink", (0.12, 0.12, 0.14))
    bar_a = sheet.flat("bar_a", (0.85, 0.6, 0.25))
    bar_b = sheet.flat("bar_b", (0.35, 0.35, 0.38))
    missing = []
    for r, clip in enumerate(clips):
        z0 = -r * ROW_M
        sheet.scale_bar(-0.6, z0, BAR_M, bar_a, bar_b)
        sheet.text(clip, Vector((-0.6, 0.0, z0 + BAR_M + 0.12)), 0.11, ink)
        for c, fig in enumerate(cast):
            x = 0.35 + c * COLUMN_M
            ok = place(
                args.dir / f"{fig['id']}.glb",
                f"{fig['id']}_{clip}",
                clip,
                args.phase,
                fig["height_m"],
                x,
                z0,
            )
            if not ok:
                missing.append(f"{fig['id']}:{clip}")
            if r == 0:
                label = fig["id"].replace("hacker_", "")
                sheet.text(label, Vector((x, 0.0, z0 + BAR_M + 0.3)), 0.08, ink)
    width = 0.35 + len(cast) * COLUMN_M + 0.9
    top = BAR_M + 0.5
    bottom = -(len(clips) - 1) * ROW_M - 0.15
    centre = Vector((-0.9 + width / 2, 0.0, (top + bottom) / 2))
    sheet.setup_scene(width, top - bottom, centre, args.px_per_m)
    bpy.context.scene.render.filepath = str(args.out)
    bpy.ops.render.render(write_still=True)
    print("CLIPS", json.dumps({"clips": clips, "missing": missing}))


if __name__ == "__main__":
    main()
