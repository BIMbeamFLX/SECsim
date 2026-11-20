"""Render preview images of every GLB in a folder with Blender (background mode).

Imports each GLB, measures its bounding box in metres, and renders either
one preview per file or a labelled contact sheet (grid with names) per folder.

Usage:
  blender --background --factory-startup --python preview_sheet.py -- \
      <folder> [--single] [--out <png>] [--report <json>] [--cell 384]

  --single   one PNG per GLB in <folder>/_previews/<name>.png
  default    one contact sheet <folder>/_sheet.png (override with --out)
  --report   write bbox/triangle data per file as JSON
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


def parse_args() -> dict:
    """Parse arguments after the '--' separator."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    opts: dict = {"folder": None, "single": False, "out": None, "report": None, "cell": 384}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--single":
            opts["single"] = True
        elif a in ("--out", "--report", "--cell"):
            opts[a[2:]] = argv[i + 1]
            i += 1
        else:
            opts["folder"] = Path(a)
        i += 1
    opts["cell"] = int(opts["cell"])
    return opts


def reset_scene() -> None:
    """Start from an empty scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_glb(path: Path) -> list[bpy.types.Object]:
    """Import a GLB and return the new mesh objects."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [o for o in bpy.data.objects if o not in before and o.type == "MESH"]


def world_bbox(objs: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    """Return world-space min and max corners of the objects."""
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def triangle_count(objs: list[bpy.types.Object]) -> int:
    """Count triangles of the mesh objects."""
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs)


def setup_render(width: int, height: int) -> None:
    """Configure a fast Workbench render with textures and soft light."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.display.shading.show_shadows = False
    scene.display.shading.show_cavity = True
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.film_transparent = False
    world = bpy.data.worlds.new("bg")
    world.color = (0.18, 0.18, 0.2)
    scene.world = world
    scene.render.image_settings.file_format = "PNG"


def add_camera(
    target: Vector,
    distance: float,
    ortho_scale: float | None = None,
    direction: Vector | None = None,
) -> None:
    """Add a camera looking at target (default: from the front-right, slightly above)."""
    cam_data = bpy.data.cameras.new("cam")
    if ortho_scale:
        cam_data.type = "ORTHO"
        cam_data.ortho_scale = ortho_scale
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    direction = (direction or Vector((1.0, -1.4, 0.9))).normalized()
    cam.location = target + direction * distance
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam_data.clip_end = distance * 10
    bpy.context.scene.camera = cam


def add_label(text: str, location: Vector, size: float) -> None:
    """Add a flat white text label facing the camera direction."""
    curve = bpy.data.curves.new("label", "FONT")
    curve.body = text
    curve.size = size
    curve.align_x = "CENTER"
    obj = bpy.data.objects.new("label", curve)
    obj.location = location
    obj.rotation_euler = (math.radians(45), 0, 0)
    mat = bpy.data.materials.new("white")
    mat.diffuse_color = (1, 1, 1, 1)
    curve.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)


def plausibility(extent: Vector) -> str:
    """Flag the Meshy default normalization (longest side 1.9 to 2.0 m)."""
    longest = max(extent)
    if 1.85 <= longest <= 2.05:
        return "normalized-2m (scale to real size)"
    return "ok" if 0.02 < longest < 80 else "suspicious"


def render_single(files: list[Path], folder: Path, cell: int) -> list[dict]:
    """Render one preview per file into folder/_previews."""
    out_dir = folder / "_previews"
    out_dir.mkdir(exist_ok=True)
    rows = []
    for f in files:
        reset_scene()
        objs = import_glb(f)
        lo, hi = world_bbox(objs)
        extent = hi - lo
        rows.append(info_row(f, objs, extent))
        setup_render(cell, cell)
        center = (lo + hi) / 2
        add_camera(center, max(extent) * 2.6)
        bpy.context.scene.render.filepath = str(out_dir / (f.stem + ".png"))
        bpy.ops.render.render(write_still=True)
    return rows


def info_row(f: Path, objs: list[bpy.types.Object], extent: Vector) -> dict:
    """Build the per-file report row."""
    return {
        "file": f.name,
        "triangles": triangle_count(objs),
        "bbox_m": [round(v, 3) for v in extent],
        "check": plausibility(extent),
    }


def render_sheet(files: list[Path], out: Path, cell: int) -> list[dict]:
    """Place all models in a labelled grid (each scaled to a 1 m cell) and render once."""
    reset_scene()
    cols = max(1, math.ceil(math.sqrt(len(files))))
    rows_n = math.ceil(len(files) / cols)
    pitch = 2.0
    rows = []
    for idx, f in enumerate(files):
        objs = import_glb(f)
        lo, hi = world_bbox(objs)
        extent = hi - lo
        rows.append(info_row(f, objs, extent))
        scale = 1.0 / max(max(extent), 1e-6)
        center = (lo + hi) / 2
        offset = Vector(((idx % cols) * pitch, -(idx // cols) * pitch, 0))
        roots = [o for o in objs if o.parent is None or o.parent not in objs]
        for o in roots:
            o.location = (o.location - Vector((center.x, center.y, lo.z))) * scale + offset
            o.scale = o.scale * scale
        add_label(f.stem, offset + Vector((0, -0.75, 0)), 0.16)
    setup_render(cell * cols, cell * rows_n)
    grid_center = Vector(((cols - 1) * pitch / 2, -(rows_n - 1) * pitch / 2, 0.3))
    add_camera(
        grid_center,
        40,
        ortho_scale=max(cols, rows_n) * pitch * 1.05,
        direction=Vector((0.0, -1.0, 1.0)),
    )
    bpy.context.scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    return rows


def main() -> None:
    """Entry point."""
    opts = parse_args()
    folder: Path = opts["folder"]
    files = sorted(p for p in folder.glob("*.glb"))
    if not files:
        print("no GLB files in", folder)
        return
    if opts["single"]:
        report = render_single(files, folder, opts["cell"])
    else:
        out = Path(opts["out"]) if opts["out"] else folder / "_sheet.png"
        report = render_sheet(files, out, opts["cell"])
    for row in report:
        print("PREVIEW", json.dumps(row))
    if opts["report"]:
        Path(opts["report"]).write_text(json.dumps(report, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
