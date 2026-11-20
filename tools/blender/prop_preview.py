"""Render a contact sheet of a glTF model: side, front, top and a three-quarter view.

Run: blender --background --factory-startup --python tools/blender/prop_preview.py --
     <model.glb> <out.png> [size_px]
The views look along Blender -Y (side), -X (front), -Z (top); axis colours X red, Y green.
"""

import logging
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

LOG = logging.getLogger("prop_preview")


def scene_bounds() -> tuple[Vector, Vector]:
    """Return the world bounds of all meshes in the scene."""
    low = Vector((math.inf,) * 3)
    high = Vector((-math.inf,) * 3)
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            world = obj.matrix_world @ Vector(corner)
            for axis in range(3):
                low[axis] = min(low[axis], world[axis])
                high[axis] = max(high[axis], world[axis])
    return low, high


def add_axis(length: float) -> None:
    """Add thin emissive bars along +X (red) and +Y (green) from the origin."""
    for axis, colour in ((0, (1, 0, 0, 1)), (1, (0, 1, 0, 1))):
        size = [length * 0.01] * 3
        size[axis] = length * 0.5
        location = [0.0, 0.0, 0.0]
        location[axis] = length * 0.5
        bpy.ops.mesh.primitive_cube_add(size=2, location=location)
        bar = bpy.context.active_object
        bar.scale = size
        material = bpy.data.materials.new(f"axis{axis}")
        material.use_nodes = True
        nodes = material.node_tree.nodes
        nodes["Principled BSDF"].inputs["Emission Color"].default_value = colour
        nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 3
        nodes["Principled BSDF"].inputs["Base Color"].default_value = colour
        bar.data.materials.append(material)


def render_view(camera: bpy.types.Object, eye: Vector, target: Vector, path: Path) -> None:
    """Point the camera from eye at target and render to path."""
    camera.location = eye
    direction = target - eye
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def main() -> None:
    """Import the model, light it and write four views next to each other."""
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    args = sys.argv[sys.argv.index("--") + 1 :]
    source = Path(args[0])
    target_path = Path(args[1])
    size = int(args[2]) if len(args) > 2 else 512
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    bpy.context.view_layer.update()
    low, high = scene_bounds()
    centre = (low + high) / 2
    extent = max(high - low)
    LOG.info("bounds %s %s", [round(v, 3) for v in low], [round(v, 3) for v in high])
    add_axis(extent * 0.6)

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.film_transparent = False
    world = bpy.data.worlds.new("preview")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.62, 0.7, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    scene.world = world
    sun_data = bpy.data.lights.new("sun", "SUN")
    sun_data.energy = 3
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(50), 0, math.radians(35))
    scene.collection.objects.link(sun)
    camera_data = bpy.data.cameras.new("camera")
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = extent * 1.15
    camera_data.clip_start = extent * 0.01
    camera_data.clip_end = extent * 20
    camera = bpy.data.objects.new("camera", camera_data)
    scene.collection.objects.link(camera)
    scene.camera = camera

    reach = extent * 4
    views = {
        "side": Vector((0, -reach, 0)),
        "front": Vector((reach, 0, 0)),
        "top": Vector((0, -reach * 0.001, reach)),
        "quarter": Vector((reach * 0.6, -reach * 0.7, reach * 0.4)),
    }
    parts: list[Path] = []
    for name, offset in views.items():
        part = target_path.with_name(f"{target_path.stem}_{name}.png")
        render_view(camera, centre + offset, centre, part)
        parts.append(part)

    sheet = bpy.data.images.new("sheet", size * len(parts), size)
    import numpy as np

    canvas = np.zeros((size, size * len(parts), 4), dtype=np.float32)
    for i, part in enumerate(parts):
        image = bpy.data.images.load(str(part))
        pixels = np.empty(size * size * 4, dtype=np.float32)
        image.pixels.foreach_get(pixels)
        canvas[:, i * size : (i + 1) * size, :] = pixels.reshape(size, size, 4)
        part.unlink()
    sheet.pixels.foreach_set(canvas.ravel())
    sheet.filepath_raw = str(target_path)
    sheet.file_format = "PNG"
    sheet.save()
    LOG.info("wrote %s", target_path)


main()
