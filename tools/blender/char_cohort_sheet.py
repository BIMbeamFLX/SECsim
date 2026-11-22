"""Contact sheet of cast figures in daylight: front, side, back and a face close-up, scale bars.

Body rows show every figure at its game height (heightM) next to a 1.75 m bar in 0.25 m bands;
the face row shows each head scaled to a 1.75 m body, next to the top of the same bar.

Run:
  blender --background --factory-startup --python char_cohort_sheet.py --
      --dir <glb dir> --cast cohort-flat.json --out sheet.png [--px-per-m 300]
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
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("char_sheet", HERE / "char_sheet.py")
sheet = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sheet)

BAR_M = 1.75
COLUMN_M = 0.78
FACE_ZOOM = 2.7
FACE_BAND = (1.36, 1.86)
# Body rows: label and turn of the figure about Z, degrees (0 = front).
VIEWS = (("front", 0), ("side", -90), ("back", 180))


def parse_args() -> argparse.Namespace:
    """Arguments after Blender's '--'."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--dir", required=True, type=Path)
    p.add_argument("--cast", required=True, type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--px-per-m", type=float, default=300.0)
    p.add_argument("--suffix", default=".glb")
    p.add_argument("--note", default="")
    return p.parse_args(argv)


def place(path: Path, tag: str, height: float, yaw_deg: float, x: float, z0: float) -> float:
    """Import a figure in its idle pose, scale it to height, turn it, stand it at (x, z0).

    Returns the native height of the file (bind pose, before scaling).
    """
    before = set(bpy.data.actions)
    holder, objs = sheet.import_glb(path, tag)
    pool = [a for a in bpy.data.actions if a not in before]
    arm = next((o for o in objs if o.type == "ARMATURE"), None)
    if arm is not None:
        sheet.assign(arm, sheet.find_action("idle", pool), 0.0)
    lo, hi = sheet.bounds(objs)
    native = hi.z - lo.z
    s = height / native
    holder.scale = (s, s, s)
    holder.rotation_euler = (0, 0, math.radians(yaw_deg))
    lo, hi = sheet.bounds(objs)
    centre = (lo + hi) / 2
    holder.matrix_world = (
        Matrix.Translation((x - centre.x, -centre.y, z0 - lo.z)) @ holder.matrix_world
    )
    return native


def render(path: Path, width_m: float, height_m: float, centre: Vector, px_per_m: float) -> None:
    """Daylight render of the current scene to path."""
    sheet.setup_scene(width_m, height_m, centre, px_per_m)
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def ground(width: float, z: float) -> None:
    """Grey ground plane at height z."""
    bpy.ops.mesh.primitive_plane_add(size=1)
    g = bpy.context.active_object
    g.scale = (width + 6, 30, 1)
    g.location = (width / 2, 10, z - 0.002)
    mat = bpy.data.materials.get("ground") or bpy.data.materials.new("ground")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.5, 0.5, 0.48, 1)
    g.data.materials.append(mat)


def body_rows(cast: list[dict], args: argparse.Namespace, out: Path) -> dict[str, float]:
    """Front, side and back rows at game height; returns native heights."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    label = sheet.flat("label", (0.04, 0.04, 0.05))
    bar_a = sheet.flat("bar_a", (0.9, 0.45, 0.05))
    bar_b = sheet.flat("bar_b", (0.1, 0.1, 0.1))
    row_h = 2.3
    rows = len(VIEWS)
    natives = {}
    for r in range(rows):
        sheet.scale_bar(0.25, -r * row_h, BAR_M, bar_a, bar_b)
        ground(0.6 + COLUMN_M * len(cast), -r * row_h)
        sheet.text(VIEWS[r][0], Vector((0.25, -1, -r * row_h + BAR_M + 0.14)), 0.06, label)
    bottom = -(rows - 1) * row_h
    sheet.text(f"{BAR_M:.2f} m", Vector((0.25, -1, bottom - 0.05)), 0.07, label)
    for i, fig in enumerate(cast):
        x = 0.6 + COLUMN_M * (i + 0.5)
        path = args.dir / f"{fig['id']}{args.suffix}"
        for r, (_, yaw) in enumerate(VIEWS):
            native = place(path, f"v{r}f{i}", fig["height_m"], yaw, x, -r * row_h)
            natives.setdefault(fig["id"], native)
        sheet.text(
            f"{fig['name']}\ngame {fig['height_m']:.2f} m, file {natives[fig['id']]:.2f} m",
            Vector((x, -1, bottom - 0.05)),
            0.05,
            label,
        )
    width = 0.6 + COLUMN_M * len(cast)
    height = rows * row_h + 0.15
    centre = Vector((width / 2, 0, bottom + height / 2 - 0.42))
    render(out, width, height, centre, args.px_per_m)
    return natives


def face_row(cast: list[dict], args: argparse.Namespace, out: Path) -> None:
    """Heads scaled to a 1.75 m body, three-quarter view, with the top of the 1.75 m bar."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    label = sheet.flat("label", (0.04, 0.04, 0.05))
    bar_a = sheet.flat("bar_a", (0.9, 0.45, 0.05))
    bar_b = sheet.flat("bar_b", (0.1, 0.1, 0.1))
    col = COLUMN_M / FACE_ZOOM
    bar_x = 0.6 / FACE_ZOOM / 2
    sheet.scale_bar(bar_x, 0.0, BAR_M, bar_a, bar_b)
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH" and obj.name.startswith("Cube"):
            obj.scale.x = obj.scale.y = 0.02
    sheet.text("1.50 m", Vector((bar_x + 0.035, -1, 1.52)), 0.012, label)
    sheet.text("1.75 m", Vector((bar_x + 0.035, -1, 1.77)), 0.012, label)
    for i, fig in enumerate(cast):
        x = 0.6 / FACE_ZOOM + col * (i + 0.5)
        place(args.dir / f"{fig['id']}{args.suffix}", f"h{i}", BAR_M, -22, x, 0.0)
        short = fig["name"].split("(")[-1].rstrip(")")
        sheet.text(short, Vector((x, -1, FACE_BAND[1] - 0.006)), 0.014, label)
    width = 0.6 / FACE_ZOOM + col * len(cast)
    centre = Vector((width / 2, 0, (FACE_BAND[0] + FACE_BAND[1]) / 2))
    render(out, width, FACE_BAND[1] - FACE_BAND[0], centre, args.px_per_m * FACE_ZOOM)


def stack(top: Path, bottom: Path, out: Path) -> None:
    """Stack two renders of equal width into one PNG."""
    a = bpy.data.images.load(str(top))
    b = bpy.data.images.load(str(bottom))
    pa = np.array(a.pixels[:], np.float32).reshape(a.size[1], a.size[0], 4)
    pb = np.array(b.pixels[:], np.float32).reshape(b.size[1], b.size[0], 4)
    w = min(pa.shape[1], pb.shape[1])
    both = np.concatenate([pb[:, :w], pa[:, :w]], axis=0)
    img = bpy.data.images.new("sheet", w, both.shape[0], alpha=False)
    img.pixels.foreach_set(both.ravel())
    img.filepath_raw = str(out)
    img.file_format = "PNG"
    img.save()


def main() -> None:
    """Render both parts and stack them."""
    args = parse_args()
    cast = json.loads(args.cast.read_text(encoding="utf-8"))
    bodies = args.out.with_name(args.out.stem + "-bodies.png")
    faces = args.out.with_name(args.out.stem + "-faces.png")
    natives = body_rows(cast, args, bodies)
    face_row(cast, args, faces)
    stack(bodies, faces, args.out)
    print("SHEET", json.dumps({k: round(v, 3) for k, v in natives.items()}))


if __name__ == "__main__":
    main()
