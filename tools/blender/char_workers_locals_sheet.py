"""Contact sheet of the workers-locals cast. Per block of figures: a front row (idle), a side row
(walk, mid-stride), a side row (sit clip) and a row of face close-ups. Every figure stands at its
game height next to the 1.75 m scale bar (0.25 m bands); the face row shows the top of the same
bar (1.25 to 1.75 m in 5 cm bands), so the faces keep their true heights. Daylight.

Run:
  blender --background --factory-startup --python char_workers_locals_sheet.py --
      --items items.json --out sheet.png [--per-row 6] [--px 330] [--face-px 760]

items.json: list of {"path", "label", "height_m", "short"?, "note"?, "sit"?} ("short" names
the face close-up, default the label); GLBs must be readable by
Blender's importer (no meshopt), e.g. the --preview output of char_pack.py.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
_SPEC = importlib.util.spec_from_file_location("char_sheet", HERE / "char_sheet.py")
sheet = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(sheet)

BAR_M = 1.75
SPACING = 0.82
FACE_SPACING = 0.46
# Height band of the face row, metres above the ground.
FACE_BAND = (1.2, 2.0)


def parse_args() -> argparse.Namespace:
    """Arguments after Blender's '--'."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--items", required=True, type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--per-row", type=int, default=6)
    p.add_argument("--px", type=float, default=330.0, help="pixels per metre, body rows")
    p.add_argument("--face-px", type=float, default=760.0, help="pixels per metre, faces")
    return p.parse_args(argv)


def bar(x: float, z0: float, z1: float, band: float, mats: tuple) -> None:
    """Scale bar from z0 to z1 in bands of alternating colour (bands counted from the ground,
    so the colours match the full bar), standing at x."""
    first = int(round(z0 / band))
    for i in range(first, int(round(z1 / band))):
        bpy.ops.mesh.primitive_cube_add(size=1)
        cube = bpy.context.active_object
        cube.scale = (0.03 if band < 0.1 else 0.05, 0.05, band)
        cube.location = (x, 0, i * band + band / 2)
        cube.data.materials.append(mats[i % 2])


def place(item: dict, idx: int, pose: str, yaw_deg: float) -> tuple:
    """Import a figure and pose it: idle frame 0, walk mid-stride or sit frame 0."""
    before = set(bpy.data.actions)
    holder, objs = sheet.import_glb(Path(item["path"]), f"i{idx}{pose}")
    arm = next((o for o in objs if o.type == "ARMATURE"), None)
    if arm is not None:
        pool = [a for a in bpy.data.actions if a not in before]
        if pose == "walk":
            walk = sheet.find_action("walk", pool)
            f0, f1 = walk.frame_range if walk else (0, 0)
            sheet.assign(arm, walk, f0 + (f1 - f0) * 0.25)
        elif pose == "sit":
            sheet.assign(arm, sheet.find_action("sit", pool), 0.0)
        else:
            sheet.assign(arm, sheet.find_action("idle", pool), 0.0)
    holder.rotation_euler = (0, 0, math.radians(yaw_deg))
    lo, hi = sheet.bounds(objs)
    return holder, objs, lo, hi


def render(path: Path, width_m: float, height_m: float, centre: Vector, px: float) -> np.ndarray:
    """Render the current scene with an orthographic daylight setup; return RGBA pixels."""
    sheet.setup_scene(width_m, height_m, centre, px)
    scene = bpy.context.scene
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(str(path))
    w, h = img.size
    pix = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(pix)
    bpy.data.images.remove(img)
    return pix.reshape(h, w, 4)


def ground(width: float, z: float) -> None:
    """Grey ground plane under a row."""
    bpy.ops.mesh.primitive_plane_add(size=1)
    g = bpy.context.active_object
    g.scale = (width + 6, 40, 1)
    g.location = (width / 2, 10, z - 0.002)
    mat = bpy.data.materials.get("ground") or bpy.data.materials.new("ground")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.5, 0.5, 0.48, 1)
    g.data.materials.append(mat)


def new_row() -> tuple:
    """Empty scene with label and bar materials."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    label = sheet.flat("label", (0.04, 0.04, 0.05))
    mats = (sheet.flat("bar_a", (0.9, 0.45, 0.05)), sheet.flat("bar_b", (0.1, 0.1, 0.1)))
    return label, mats


def body_row(items: list[dict], start: int, pose: str, px: float, tmp: Path) -> np.ndarray:
    """One row of full figures at game height, with the 1.75 m bar on the left. idle: front;
    walk and sit: side view (facing left)."""
    label, mats = new_row()
    bar(0.15, 0.0, BAR_M, 0.25, mats)
    sheet.text(f"{BAR_M:.2f} m", Vector((0.15, -1, -0.05)), 0.08, label)
    yaw = 0.0 if pose == "idle" else -90.0
    for i, item in enumerate(items):
        holder, objs, lo, hi = place(item, start + i, pose, yaw)
        s = item["height_m"] / max(hi.z - lo.z, 1e-6) if pose == "idle" else item["_scale"]
        item["_scale"] = s
        holder.scale = (s, s, s)
        lo, hi = sheet.bounds(objs)
        cx = 0.75 + i * SPACING
        c = (lo + hi) / 2
        holder.matrix_world = Matrix.Translation((cx - c.x, -c.y, -lo.z)) @ holder.matrix_world
        if pose == "idle":
            text = f"{item['label']}\n{item['height_m']:.2f} m"
            if item.get("note"):
                text += f"\n{item['note']}"
            sheet.text(text, Vector((cx, -1, -0.05)), 0.055, label)
        elif pose == "sit":
            sheet.text(f"sit: {item.get('sit', '')}", Vector((cx, -1, -0.05)), 0.05, label)
    width = 0.75 + len(items) * SPACING - 0.2
    ground(width, 0.0)
    height = {"idle": 2.12, "walk": 1.98, "sit": 1.98}[pose]
    z_low = {"idle": -0.26, "walk": -0.06, "sit": -0.2}[pose]
    centre = Vector((width / 2, 0, z_low + height / 2))
    return render(tmp / f"row-{pose}-{start}.png", width, height, centre, px)


def face_row(items: list[dict], start: int, px: float, tmp: Path) -> np.ndarray:
    """Heads at their true height (feet on the ground), turned 20 degrees, next to the top of
    the 1.75 m bar in 5 cm bands; labels above the heads."""
    label, mats = new_row()
    bar(0.1, 1.25, BAR_M, 0.05, mats)
    sheet.text("1.75 m", Vector((0.1, -1, BAR_M + 0.045)), 0.022, label)
    sheet.text("1.25 m", Vector((0.1, -1, 1.25 - 0.012)), 0.022, label)
    for i, item in enumerate(items):
        holder, objs, lo, hi = place(item, start + i, "idle", -20.0)
        s = item["_scale"]
        holder.scale = (s, s, s)
        lo, hi = sheet.bounds(objs)
        cx = 0.42 + i * FACE_SPACING
        c = (lo + hi) / 2
        holder.matrix_world = Matrix.Translation((cx - c.x, -c.y, -lo.z)) @ holder.matrix_world
        name = item.get("short", item["label"])
        sheet.text(name, Vector((cx, -1, FACE_BAND[1] - 0.01)), 0.022, label)
    width = 0.42 + len(items) * FACE_SPACING - 0.2
    height = FACE_BAND[1] - FACE_BAND[0]
    centre = Vector((width / 2, 0, (FACE_BAND[0] + FACE_BAND[1]) / 2))
    return render(tmp / f"row-face-{start}.png", width, height, centre, px)


def stack(rows: list[np.ndarray]) -> np.ndarray:
    """Stack row images (bottom row first in Blender pixel order) with a white gap."""
    width = max(r.shape[1] for r in rows)
    out = []
    for r in rows:
        pad = np.ones((r.shape[0], width - r.shape[1], 4), dtype=np.float32)
        out.append(np.concatenate([r, pad], axis=1))
        out.append(np.ones((12, width, 4), dtype=np.float32))
    return np.concatenate(out[::-1], axis=0)


def main() -> None:
    """Render all blocks and write one PNG."""
    args = parse_args()
    items = json.loads(args.items.read_text(encoding="utf-8"))
    tmp = args.out.parent / "sheet-rows"
    tmp.mkdir(parents=True, exist_ok=True)
    rows = []
    for start in range(0, len(items), args.per_row):
        block = items[start : start + args.per_row]
        rows.append(body_row(block, start, "idle", args.px, tmp))
        rows.append(body_row(block, start, "walk", args.px, tmp))
        rows.append(body_row(block, start, "sit", args.px, tmp))
        rows.append(face_row(block, start, args.face_px, tmp))
    pixels = stack(rows)
    h, w = pixels.shape[:2]
    img = bpy.data.images.new("sheet", w, h, alpha=True)
    img.pixels.foreach_set(pixels.ravel())
    img.filepath_raw = str(args.out)
    img.file_format = "PNG"
    img.save()
    print("SHEET", w, h, len(items))


if __name__ == "__main__":
    main()
