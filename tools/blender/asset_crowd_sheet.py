"""Contact sheet of the crowd figures in daylight: every LOD, tints, poses and the impostor.

Run from the repository root after asset_crowd_build.py (and asset_crowd_pack.py):
  blender --background --factory-startup --python tools/blender/asset_crowd_sheet.py --
      [--dir apps/web/public/assets/models/crowd] [--only name,name] [--out sheet.png]
      [--width 3600] [--hdri apps/web/public/assets/hdri/day_1024.hdr]
Rows: LOD0 idle (source colours), LOD0 walk (tinted), LOD0 sitting on a 0.44 m seat (tinted),
LOD1 idle, impostor front idle, impostor side walk. A 1.75 m scale bar stands in every row.
"""

from __future__ import annotations

import argparse
import json
import math
import random
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))

from asset_crowd_specs import (  # noqa: E402
    IMPOSTOR_BOX_M,
    IMPOSTOR_CELL_PX,
    IMPOSTOR_COLUMNS,
    OUTPUT_DIR,
    ROOT,
    SPECS,
    palettes_of,
    spec_by_name,
)

COLUMN_M = 1.35
ROW_M = 2.45
ROWS = (
    "LOD0 idle",
    "LOD0 walk, tinted",
    "LOD0 sit, tinted",
    "LOD1 idle",
    "impostor front",
    "impostor side walk",
)


def srgb_to_linear(hex_colour: str) -> tuple[float, float, float]:
    """'#rrggbb' -> linear RGB."""
    out = []
    for i in (1, 3, 5):
        c = int(hex_colour[i : i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (out[0], out[1], out[2])


def principled_of(material: bpy.types.Material) -> bpy.types.Node:
    """The Principled BSDF of a material, created and wired to the output if missing."""
    if getattr(material, "node_tree", None) is None:
        material.use_nodes = True
    tree = material.node_tree
    node = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if node is None:
        node = tree.nodes.new("ShaderNodeBsdfPrincipled")
        out = next((n for n in tree.nodes if n.type == "OUTPUT_MATERIAL"), None) or tree.nodes.new(
            "ShaderNodeOutputMaterial"
        )
        tree.links.new(node.outputs["BSDF"], out.inputs["Surface"])
    return node


def figure_material(
    name: str, tints: dict[str, tuple[float, float, float]], colour_layer: str
) -> bpy.types.Material:
    """Vertex colour x region tint, as the game shader does it."""
    material = bpy.data.materials.new(name)
    tree = material.node_tree
    bsdf = principled_of(material)
    bsdf.inputs["Roughness"].default_value = 0.85
    colour = tree.nodes.new("ShaderNodeVertexColor")
    colour.layer_name = colour_layer
    region = tree.nodes.new("ShaderNodeAttribute")
    region.attribute_name = "_REGION"
    scaled = tree.nodes.new("ShaderNodeMath")
    scaled.operation = "MULTIPLY"
    scaled.inputs[1].default_value = 4.0
    tree.links.new(region.outputs["Fac"], scaled.inputs[0])
    rounded = tree.nodes.new("ShaderNodeMath")
    rounded.operation = "ROUND"
    tree.links.new(scaled.outputs[0], rounded.inputs[0])
    current = colour.outputs["Color"]
    for index, key in ((1, "top"), (2, "bottom"), (3, "skin")):
        if key not in tints:
            continue
        match = tree.nodes.new("ShaderNodeMath")
        match.operation = "COMPARE"
        match.inputs[1].default_value = float(index)
        match.inputs[2].default_value = 0.1
        tree.links.new(rounded.outputs[0], match.inputs[0])
        tinted = tree.nodes.new("ShaderNodeMix")
        tinted.data_type = "RGBA"
        tinted.blend_type = "MULTIPLY"
        tree.links.new(match.outputs[0], tinted.inputs["Factor"])
        tree.links.new(current, tinted.inputs[6])
        tinted.inputs[7].default_value = (*tints[key], 1.0)
        current = tinted.outputs[2]
    tree.links.new(current, bsdf.inputs["Base Color"])
    return material


def place_figure(
    path: Path,
    x: float,
    z: float,
    clip: str | None,
    phase: float,
    yaw: float,
    tints: dict[str, tuple[float, float, float]] | None,
    clips_from: Path | None = None,
) -> None:
    """Import a figure, pose it and move it to (x, 0, z) in sheet space (z up)."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == "ARMATURE")
    meshes = [o for o in new if o.type == "MESH" and any(m.type == "ARMATURE" for m in o.modifiers)]
    for obj in new:
        if obj.type == "MESH" and obj not in meshes:
            bpy.data.objects.remove(obj, do_unlink=True)
    if arm.animation_data:
        for track in list(arm.animation_data.nla_tracks):
            arm.animation_data.nla_tracks.remove(track)
    root = arm
    while root.parent is not None:
        root = root.parent
    if clips_from is not None:
        donor = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(clips_from))
        for obj in [o for o in bpy.data.objects if o not in donor]:
            bpy.data.objects.remove(obj, do_unlink=True)
    if clip:
        action = next(
            a
            for a in reversed(bpy.data.actions)
            if a.name.split("|")[-1] == clip or a.name.startswith(clip)
        )
        arm.animation_data_create()
        arm.animation_data.action = action
        if hasattr(arm.animation_data, "action_slot") and arm.animation_data.action_slot is None:
            if len(action.slots):
                arm.animation_data.action_slot = action.slots[0]
        frame = action.frame_range[0] + (action.frame_range[1] - action.frame_range[0]) * phase
        arm["sheet_frame"] = frame
    root.rotation_mode = "XYZ"
    root.rotation_euler[2] += yaw
    root.location = (x, 0.0, z)
    if tints is not None:
        for mesh in meshes:
            layer = mesh.data.color_attributes[0].name if mesh.data.color_attributes else "Color"
            mesh.data.materials.clear()
            mesh.data.materials.append(figure_material(f"tint_{mesh.name}", tints, layer))


def impostor_plane(
    folder: Path,
    x: float,
    z: float,
    column: str,
    direction: int,
    tints: dict[str, tuple[float, float, float]],
) -> None:
    """A camera-facing quad that draws one atlas cell the way the game shader does."""
    width, height, bottom = IMPOSTOR_BOX_M
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(x, 0.0, z + bottom + height / 2))
    plane = bpy.context.active_object
    plane.scale = (width, height, 1.0)
    plane.rotation_euler = (math.radians(90), 0.0, 0.0)
    atlas = folder / "impostor_1024.webp"
    if not atlas.exists():
        atlas = folder / "impostor_1024.png"
    image = bpy.data.images.load(str(atlas), check_existing=True)
    image.colorspace_settings.name = "Non-Color"
    image.alpha_mode = "STRAIGHT"
    c = IMPOSTOR_COLUMNS.index(column)
    cw, ch = IMPOSTOR_CELL_PX
    columns = len(IMPOSTOR_COLUMNS)
    material = bpy.data.materials.new(f"impostor_{folder.name}_{column}_{direction}")
    if hasattr(material, "surface_render_method"):
        material.surface_render_method = "DITHERED"
    tree = material.node_tree
    nodes, links = tree.nodes, tree.links
    bsdf = principled_of(material)
    bsdf.inputs["Roughness"].default_value = 0.85
    uv = nodes.new("ShaderNodeTexCoord")

    def cell(x0: float, y0: float, w: float, h: float):  # noqa: ANN202
        mapping = nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (w / 1024, h / 1024, 1.0)
        mapping.inputs["Location"].default_value = (x0 / 1024, 1 - (y0 + h) / 1024, 0.0)
        links.new(uv.outputs["UV"], mapping.inputs["Vector"])
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        tex.interpolation = "Linear"
        tex.extension = "CLIP"
        links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        return tex

    albedo = cell(c * cw, direction * ch, cw, ch)
    mask = cell(columns * cw + c * cw / 2, direction * ch / 2, cw / 2, ch / 2)
    normal = cell(columns * cw + c * cw / 2, 512 + direction * ch / 2, cw / 2, ch / 2)
    to_linear = nodes.new("ShaderNodeGamma")
    to_linear.inputs["Gamma"].default_value = 2.2
    links.new(albedo.outputs["Color"], to_linear.inputs["Color"])
    sep = nodes.new("ShaderNodeSeparateColor")
    links.new(mask.outputs["Color"], sep.inputs["Color"])
    current = to_linear.outputs["Color"]
    for channel, key in ((0, "top"), (1, "bottom"), (2, "skin")):
        if key not in tints:
            continue
        tinted = nodes.new("ShaderNodeMix")
        tinted.data_type = "RGBA"
        tinted.blend_type = "MULTIPLY"
        links.new(sep.outputs[channel], tinted.inputs["Factor"])
        links.new(current, tinted.inputs[6])
        tinted.inputs[7].default_value = (*tints[key], 1.0)
        current = tinted.outputs[2]
    links.new(current, bsdf.inputs["Base Color"])
    links.new(albedo.outputs["Alpha"], bsdf.inputs["Alpha"])
    # The atlas stores x and y only: z = sqrt(1 - x^2 - y^2), as the game shader does.
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(normal.outputs["Color"], split.inputs["Color"])
    signed = []
    for channel in (0, 1):
        value = nodes.new("ShaderNodeMath")
        value.operation = "MULTIPLY_ADD"
        value.inputs[1].default_value = 2.0
        value.inputs[2].default_value = -1.0
        links.new(split.outputs[channel], value.inputs[0])
        signed.append(value)
    squares = []
    for value in signed:
        square = nodes.new("ShaderNodeMath")
        square.operation = "MULTIPLY"
        links.new(value.outputs[0], square.inputs[0])
        links.new(value.outputs[0], square.inputs[1])
        squares.append(square)
    total = nodes.new("ShaderNodeMath")
    total.operation = "ADD"
    links.new(squares[0].outputs[0], total.inputs[0])
    links.new(squares[1].outputs[0], total.inputs[1])
    rest = nodes.new("ShaderNodeMath")
    rest.operation = "SUBTRACT"
    rest.use_clamp = True
    rest.inputs[0].default_value = 1.0
    links.new(total.outputs[0], rest.inputs[1])
    root = nodes.new("ShaderNodeMath")
    root.operation = "SQRT"
    links.new(rest.outputs[0], root.inputs[0])
    blue = nodes.new("ShaderNodeMath")
    blue.operation = "MULTIPLY_ADD"
    blue.inputs[1].default_value = 0.5
    blue.inputs[2].default_value = 0.5
    links.new(root.outputs[0], blue.inputs[0])
    joined = nodes.new("ShaderNodeCombineColor")
    links.new(split.outputs[0], joined.inputs[0])
    links.new(split.outputs[1], joined.inputs[1])
    links.new(blue.outputs[0], joined.inputs[2])
    normal_map = nodes.new("ShaderNodeNormalMap")
    links.new(joined.outputs["Color"], normal_map.inputs["Color"])
    links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])
    plane.data.materials.append(material)


def scale_bar(x: float, z: float) -> None:
    """A 1.75 m post with 25 cm bands."""
    for k in range(7):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, 0.0, z + 0.125 + k * 0.25))
        cube = bpy.context.active_object
        cube.scale = (0.06, 0.06, 0.25)
        mat = bpy.data.materials.new(f"bar{k}")
        bsdf = principled_of(mat)
        bsdf.inputs["Base Color"].default_value = (
            (0.8, 0.1, 0.08, 1) if k % 2 else (0.9, 0.9, 0.9, 1)
        )
        cube.data.materials.append(mat)


def label(text: str, x: float, z: float, size: float = 0.16) -> None:
    """Flat text facing the camera."""
    curve = bpy.data.curves.new("label", "FONT")
    curve.body = text
    curve.size = size
    curve.align_x = "CENTER"
    obj = bpy.data.objects.new("label", curve)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = (x, -0.6, z)
    obj.rotation_euler = (math.radians(90), 0.0, 0.0)
    mat = bpy.data.materials.new("label")
    principled_of(mat).inputs["Base Color"].default_value = (0.02, 0.02, 0.02, 1)
    curve.materials.append(mat)


def tints_for(spec_name: str, seed: int) -> dict[str, tuple[float, float, float]]:
    """A random tint per region from the figure's palettes."""
    spec = spec_by_name(spec_name)
    rng = random.Random(seed)
    palettes = palettes_of(spec)
    out = {key: srgb_to_linear(rng.choice(values)) for key, values in palettes.items()}
    if spec.linked:
        out["bottom"] = out["top"]
    return out


def main() -> None:
    """Build the sheet scene and render it."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(prog="asset_crowd_sheet")
    parser.add_argument("--dir", default=str(OUTPUT_DIR))
    parser.add_argument("--only", default="")
    parser.add_argument("--out", default=str(ROOT / "crowd_sheet.png"))
    parser.add_argument("--width", type=int, default=3600)
    parser.add_argument("--hdri", default=str(ROOT / "apps/web/public/assets/hdri/day_1024.hdr"))
    args = parser.parse_args(argv)
    folder = Path(args.dir)
    names = [n for n in args.only.split(",") if n] or [s.name for s in SPECS]
    names = [n for n in names if (folder / n / "lod0.glb").exists()]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 15
    for i, name in enumerate(names):
        x = (i + 1) * COLUMN_M
        info = json.loads((folder / name / "build.json").read_text(encoding="utf-8"))
        tris = info["triangles"]
        label(f"{name}\n{tris['lod0']} / {tris['lod1']} tris", x, len(ROWS) * ROW_M + 0.1, 0.13)
        defaults = {k: tuple(v) for k, v in info["default_tints_linear"].items()}
        lod0 = folder / name / "lod0.glb"
        rows = [
            (lod0, "idle", 0.0, 0.0, defaults),
            (lod0, "walk", 0.25, math.radians(-35), tints_for(name, i * 3 + 1)),
            (lod0, "sit", 0.5, math.radians(-25), tints_for(name, i * 3 + 2)),
        ]
        for r, (path, clip, phase, yaw, tints) in enumerate(rows):
            z = (len(ROWS) - 1 - r) * ROW_M
            if clip == "sit" and "sit" not in info["clips"]:
                continue
            if clip == "sit":
                bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, 0.25, z + 0.22))
                seat = bpy.context.active_object
                seat.scale = (0.42, 0.42, 0.44)
            place_figure(path, x, z, clip, phase, yaw, tints)
        z = (len(ROWS) - 4) * ROW_M
        place_figure(folder / name / "lod1.glb", x, z, "idle", 0.0, 0.0, defaults, clips_from=lod0)
        impostor_plane(folder / name, x, (len(ROWS) - 5) * ROW_M, "idle", 0, defaults)
        impostor_plane(folder / name, x, 0.0, "walk2", 2, tints_for(name, i * 3 + 1))
    for r, title in enumerate(ROWS):
        z = (len(ROWS) - 1 - r) * ROW_M
        scale_bar(0.2, z)
        label(title, 0.2, z + 2.0, 0.11)
    # Pose every figure at its sheet frame: one frame is shared, so drive by NLA-free offsets.
    for obj in bpy.data.objects:
        if obj.type == "ARMATURE" and "sheet_frame" in obj:
            action = obj.animation_data.action
            strip_frame = obj["sheet_frame"]
            for curve in [
                c
                for layer in action.layers
                for strip in layer.strips
                for bag in strip.channelbags
                for c in bag.fcurves
            ]:
                value = curve.evaluate(strip_frame)
                while len(curve.keyframe_points) > 1:
                    curve.keyframe_points.remove(curve.keyframe_points[-1])
                curve.keyframe_points[0].co = (0.0, value)
    width_m = (len(names) + 1) * COLUMN_M + 0.4
    height_m = len(ROWS) * ROW_M + 0.6
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(width_m / 2, 0.0, -0.001))
    ground = bpy.context.active_object
    ground.scale = (width_m * 2, 6.0, 1.0)
    mat = bpy.data.materials.new("ground")
    principled_of(mat).inputs["Base Color"].default_value = (0.55, 0.5, 0.44, 1)
    ground.data.materials.append(mat)
    for r in range(len(ROWS)):
        bpy.ops.mesh.primitive_plane_add(size=1.0, location=(width_m / 2, 0.0, r * ROW_M - 0.002))
        shelf = bpy.context.active_object
        shelf.scale = (width_m, 1.2, 1.0)
        shelf.data.materials.append(mat)
    world = bpy.data.worlds.new("sky")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    tree = world.node_tree
    background = tree.nodes["Background"]
    hdri = Path(args.hdri)
    if hdri.exists():
        env = tree.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(str(hdri))
        tree.links.new(env.outputs["Color"], background.inputs["Color"])
        background.inputs["Strength"].default_value = 0.6
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.5
    sun.data.color = (1.0, 0.96, 0.9)
    sun.rotation_euler = (math.radians(40), 0.0, math.radians(-35))
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = max(width_m, height_m)
    cam.location = (width_m / 2, -30.0, height_m / 2 - 0.3)
    cam.rotation_euler = (math.radians(90), 0.0, 0.0)
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = args.width
    scene.render.resolution_y = round(args.width * height_m / width_m)
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(Path(args.out))
    scene.frame_set(0)
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
