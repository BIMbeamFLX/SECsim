"""Build the downloaded cowork models (Sketchfab CC BY 4.0, Poly Haven CC0) for the web.

Per model: lod0.glb (textures, JPEG), lod1.glb (no images, shares lod0's material by name) and
manifest.json under apps/web/public/assets/models/cowork-tech/<name>/, like prop_build.py.
On the way: logos and lettering painted over, operating system and web page screens replaced by
our own generic screens (asset_devices_atlas.py, screens/*.png), several materials merged into
one atlas, decimated to the triangle targets, scaled to metres, origin at the foot (or the top
for hanging things), front towards Blender -y (glTF +z).

Run from the repository root; sources in the layout of assets-incoming: <incoming>/polyhaven/
models/<target>/*.gltf (tools/assets/manifest.json) and <incoming>/sketchfab/<name>/model.glb
(tools/assets/sketchfab.json):
  blender --background --factory-startup --python tools/blender/asset_cowork_build.py --
      --incoming <folder> --screens <build-folder> [--out ...] [--only a,b]
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import sys
import tempfile
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))

from asset_cowork_common import (  # noqa: E402
    OUTPUT_DIR,
    bounds_entry,
    export_glb,
    file_entry,
    positions_of,
    principled,
    reset_scene,
    textured_material,
    to_web,
    triangle_count,
    write_index,
    write_manifest,
)
from prop_core import lost_slices  # noqa: E402

LOG = logging.getLogger("asset_cowork_build")
CC0 = "CC0-1.0"
CC_BY = "CC-BY-4.0"


@dataclass(frozen=True)
class Patch:
    """Paint over a rectangle of a material's colour image (logo, lettering)."""

    material: str
    # Pixels of the source image, x0, y0, x1, y1 from the top left, end exclusive.
    rect: tuple[int, int, int, int]
    # Fill colour (sRGB bytes); None takes the median of a ring around the rectangle.
    colour: tuple[int, int, int] | None = None
    # Also clear the emission there.
    emit_off: bool = False
    # Also flatten the normal map there (logos are often embossed in it).
    flat_normal: bool = True


@dataclass(frozen=True)
class Screen:
    """Faces that show a screen get our own image, projected upright, and glow."""

    image: str
    # Faces whose UV centre lies in this box (u0, v0, u1, v1) ...
    uv_box: tuple[float, float, float, float] | None = None
    # ... or all faces of this material.
    material: str | None = None
    # Pixel rectangle of the material's image to paint (x0, y0, x1, y1 from the top left);
    # None paints a new image just for the screen (flat screen materials).
    target_px: tuple[int, int, int, int] | None = None
    # One image over all faces, or one quarter of it per connected screen (monitor wall).
    quadrants: bool = False
    glow: float = 0.85


@dataclass(frozen=True)
class Piece:
    """A part of a kit placed into the model: object name, offset (m) and turn about z (deg)."""

    object: str
    offset: tuple[float, float, float] = (0.0, 0.0, 0.0)
    turn_deg: float = 0.0


@dataclass(frozen=True)
class Spec:
    """Recipe for one downloaded model."""

    name: str
    source: str
    license: str
    title: str
    author: str
    author_url: str
    page_url: str
    kind: str
    triangles: tuple[int, int]
    texture_px: int = 512
    yaw_deg: float = 0.0
    fit_m: dict[str, float] = field(default_factory=dict)
    origin: str = "foot"
    drop_objects: tuple[str, ...] = ()
    pieces: tuple[Piece, ...] = ()
    patches: tuple[Patch, ...] = ()
    screens: tuple[Screen, ...] = ()
    # Animation frame to freeze a rigged model in.
    frame: int | None = None
    # Materials that must get a large atlas cell.
    priority: tuple[str, ...] = ()
    # Emission strength written for the merged material (lamps glow only at night in game).
    emit_strength: float = 1.0
    glow_mode: str | None = None
    # Grow a level while it loses the outline of the finer one (prop_core.lost_slices); off for
    # thin cords and cables, whose cuts vanish first and say little about the silhouette.
    outline: bool = True
    # Hanging things whose chain and cord the decimation tears apart: (cut height, radius) in
    # metres in the placed frame (origin on top). Every level loses all faces above the cut and
    # hangs on one undecimated six-sided cord from the cut up to the origin instead.
    cord: tuple[float, float] | None = None
    changes: str = ""


SF = "sketchfab"
PH = "polyhaven"


def ph(asset: str, target: str) -> str:
    """Source path of a Poly Haven model below the incoming folder."""
    return f"{PH}/models/{target}/{asset}_1k.gltf"


SPECS: tuple[Spec, ...] = (
    Spec(
        name="screen_wall",
        source=f"{SF}/cowork_screen_wall/model.glb",
        license=CC_BY,
        title="retro cyberpunk computer screens",
        author="ribot02",
        author_url="https://sketchfab.com/ribot02",
        page_url="https://sketchfab.com/3d-models/retro-cyberpunk-computer-screens-6fbdcecb1b1e4f41947b4c03b5eed8f9",
        kind="furniture",
        triangles=(900, 200),
        texture_px=1024,
        yaw_deg=180.0,
        fit_m={"x": 1.6},
        screens=(Screen("wall", material="blackScreen", quadrants=True),),
        priority=("blackScreen",),
        changes="Scaled to 1.6 m, eight materials merged into one atlas, the four screens show "
        "our own generic contents and glow, second LOD.",
    ),
    Spec(
        name="server_rack",
        source=f"{SF}/cowork_server_rack/model.glb",
        license=CC_BY,
        title="Server Rack",
        author="Spellkaze",
        author_url="https://sketchfab.com/Spellkaze",
        page_url="https://sketchfab.com/3d-models/server-rack-62f6779cb7e448b19aaf58544c3c7218",
        kind="furniture",
        triangles=(600, 80),
        fit_m={"z": 2.0},
        patches=(
            Patch("ServerMaterial", (8, 4, 124, 42)),
            Patch("ServerMaterial", (146, 5, 262, 394)),
        ),
        screens=(
            Screen("rack", uv_box=(0.14, 0.61, 0.26, 1.0), target_px=(146, 5, 262, 394), glow=1.0),
        ),
        changes="Maker name and logo painted over, the door shows our own lit server units, "
        "decimated to two LODs, textures 512 px.",
    ),
    Spec(
        name="desktop_pc",
        source=f"{SF}/cowork_desktop_pc/model.glb",
        license=CC_BY,
        title="Desktop Computer",
        author="Tytan",
        author_url="https://sketchfab.com/tylerhalterman",
        page_url="https://sketchfab.com/3d-models/desktop-computer-561abc2fc95941609fc7bc6f232895c2",
        kind="device",
        triangles=(450, 100),
        texture_px=1024,
        fit_m={"x": 0.73},
        patches=(Patch("01___Default", (80, 120, 552, 408), (22, 22, 24), emit_off=True),),
        screens=(Screen("code", uv_box=(0.70, 0.50, 1.0, 1.0), target_px=(734, 20, 1014, 486)),),
        changes="Operating system desktop on the screen replaced by a generic code editor, "
        "scaled to 0.73 m, decimated to two LODs.",
    ),
    Spec(
        name="laptop",
        source=f"{SF}/cowork_laptop/model.glb",
        license=CC_BY,
        title="Laptop | Free Download",
        author="JonParrish",
        author_url="https://sketchfab.com/JonParrish",
        page_url="https://sketchfab.com/3d-models/laptop-free-download-9eb033212e384f9c94ad3d22e8b4215e",
        kind="device",
        triangles=(434, 80),
        fit_m={"x": 0.345},
        drop_objects=("defaultMaterial",),
        patches=(Patch("Laptop", (664, 714, 780, 824)),),
        screens=(Screen("terminal", uv_box=(0.0, 0.1, 0.48, 0.395), target_px=(8, 626, 484, 918)),),
        changes="One of the two laptops kept, logo on the lid painted over, the web page on the "
        "screen replaced by a generic terminal, scaled to 0.345 m, second LOD.",
    ),
    Spec(
        name="cat",
        source=f"{SF}/cowork_cat/model.glb",
        license=CC_BY,
        title="Toon Cat FREE",
        author="Omabuarts Studio",
        author_url="https://sketchfab.com/omabuarts",
        page_url="https://sketchfab.com/3d-models/toon-cat-free-b2bd1ee7858444bda366110a2d960386",
        kind="figure",
        triangles=(600, 120),
        texture_px=64,
        fit_m={"z": 0.3},
        drop_objects=("Icosphere",),
        frame=0,
        changes="Frozen in the first frame of its animation, helper sphere removed, scaled to "
        "0.3 m, decimated to two LODs.",
    ),
    Spec(
        name="tv",
        source=ph("television_02", "cowork_tv"),
        license=CC0,
        title="Television 02",
        author="Benny Weimer (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/television_02",
        kind="device",
        triangles=(500, 80),
        screens=(Screen("blocks", uv_box=(0.749, 0.765, 0.955, 0.947)),),
        changes="The screen shows a generic picture of the timechain and glows, decimated to "
        "two LODs.",
    ),
    Spec(
        name="cable_run",
        source=ph("modular_electric_cables", "cowork_cables"),
        license=CC0,
        title="Modular Electric Cables (double cable run)",
        author="Kuutti Siitonen (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/modular_electric_cables",
        kind="cable",
        triangles=(240, 40),
        texture_px=256,
        pieces=(
            Piece("cable_double_alt_long", (0, 0, 0)),
            Piece("cable_double_alt_long", (0, 0, 0.614)),
            Piece("cable_double_alt_long", (0, 0, 1.228)),
        ),
        outline=False,
        changes="Three straight double cable pieces joined into a 1.84 m wall run, decimated.",
    ),
    Spec(
        name="wall_socket",
        source=ph("modular_electric_cables", "cowork_cables"),
        license=CC0,
        title="Modular Electric Cables (four sockets)",
        author="Kuutti Siitonen (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/modular_electric_cables",
        kind="cable",
        triangles=(600, 120),
        texture_px=256,
        pieces=(Piece("cable_plug_4x"),),
        outline=False,
        changes="Four-way wall socket from the kit, decimated.",
    ),
    Spec(
        name="junction_box",
        source=ph("modular_electric_cables", "cowork_cables"),
        license=CC0,
        title="Modular Electric Cables (junction box)",
        author="Kuutti Siitonen (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/modular_electric_cables",
        kind="cable",
        triangles=(600, 120),
        texture_px=256,
        pieces=(Piece("cable_box_4way"),),
        outline=False,
        changes="Four-way junction box, decimated.",
    ),
    Spec(
        name="desk",
        source=ph("metal_office_desk", "cowork_desk"),
        license=CC0,
        title="Metal Office Desk",
        author="Ulan Cabanilla (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/metal_office_desk",
        kind="furniture",
        triangles=(550, 100),
        changes="Drawers joined, decimated from 6 898 to two LODs, textures 512 px.",
    ),
    Spec(
        name="low_table",
        source=ph("WoodenTable_01", "cowork_work_table"),
        license=CC0,
        title="Wooden Table 01",
        author="Ethan Place (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/WoodenTable_01",
        kind="furniture",
        triangles=(300, 60),
        changes="Decimated to two LODs, textures 512 px.",
    ),
    Spec(
        name="school_chair",
        source=ph("SchoolChair_01", "cowork_school_chair"),
        license=CC0,
        title="School Chair 01",
        author="Ethan Place (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/SchoolChair_01",
        kind="furniture",
        triangles=(400, 100),
        changes="Decimated from 5 072 to two LODs, textures 512 px.",
    ),
    Spec(
        name="hanging_lamp",
        source=ph("hanging_industrial_lamp", "cowork_hanging_lamp"),
        license=CC0,
        title="Hanging Industrial Lamp",
        author="Kuutti Siitonen (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/hanging_industrial_lamp",
        kind="lamp",
        triangles=(1200, 190),
        origin="top",
        priority=("hanging_industrial_lamp",),
        emit_strength=1.0,
        glow_mode="night",
        outline=False,
        cord=(-0.53, 0.007),
        changes="Glass merged into the atlas, decimated from 9 530 to two LODs; chain and cable "
        "replaced by one plain cord; the bulb glows at night.",
    ),
    Spec(
        name="boombox",
        source=ph("boombox", "cowork_boombox"),
        license=CC0,
        title="Boombox",
        author="Thomas Paul Mouilleron (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/boombox",
        kind="device",
        triangles=(450, 320),
        priority=("boombox",),
        outline=False,
        changes="Speaker grille merged into one atlas, decimated from 10 168 to two LODs.",
    ),
    Spec(
        name="projector_screen",
        source=ph("projector_screen", "cowork_projector_screen"),
        license=CC0,
        title="Projector Screen",
        author="PeterM (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/projector_screen",
        kind="furniture",
        triangles=(500, 240),
        patches=(Patch("projector_screen_frame", (696, 452, 752, 552)),),
        changes="Maker lettering painted over, two materials merged into one atlas, decimated "
        "from 8 727 to two LODs.",
    ),
    Spec(
        name="picnic_table",
        source=ph("wooden_picnic_table", "cowork_picnic_table"),
        license=CC0,
        title="Wooden Picnic Table",
        author="Ulan Cabanilla (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/wooden_picnic_table",
        kind="furniture",
        triangles=(700, 110),
        texture_px=1024,
        yaw_deg=90.0,
        changes="Turned lengthwise, two materials merged into one atlas, decimated from 10 210 "
        "to two LODs.",
    ),
    Spec(
        name="fire_pit",
        source=ph("stone_fire_pit", "cowork_fire_pit"),
        license=CC0,
        title="Stone Fire Pit",
        author="Sebastian Platen (Poly Haven)",
        author_url="",
        page_url="https://polyhaven.com/a/stone_fire_pit",
        kind="furniture",
        triangles=(600, 90),
        changes="Decimated from 3 887 to two LODs, textures 512 px.",
    ),
)


# --- Import -----------------------------------------------------------------------------------


def import_model(path: Path, spec: Spec) -> bpy.types.Object:
    """Import, freeze modifiers and pose, keep the wanted parts and join them into one object."""
    bpy.ops.import_scene.gltf(filepath=str(path))
    scene = bpy.context.scene
    if spec.frame is not None:
        for obj in scene.objects:
            if obj.animation_data and obj.animation_data.action:
                start = int(obj.animation_data.action.frame_range[0])
                scene.frame_set(start + spec.frame)
                break
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    sources = [o for o in scene.objects if o.type == "MESH"]
    made: list[bpy.types.Object] = []
    if spec.pieces:
        by_name = {o.name: o for o in sources}
        for piece in spec.pieces:
            source = by_name[piece.object]
            mesh = source.data.copy()
            # The kit lays its pieces out side by side: keep each piece's turn, drop its offset.
            turn = source.matrix_world.to_3x3().normalized().to_4x4()
            mesh.transform(
                Matrix.Translation(piece.offset)
                @ Matrix.Rotation(math.radians(piece.turn_deg), 4, "Z")
                @ turn
            )
            obj = bpy.data.objects.new(piece.object, mesh)
            scene.collection.objects.link(obj)
            made.append(obj)
    else:
        for source in sources:
            if source.name in spec.drop_objects:
                continue
            mesh = bpy.data.meshes.new_from_object(
                source.evaluated_get(graph), preserve_all_data_layers=True, depsgraph=graph
            )
            world = source.matrix_world.copy()
            mesh.transform(world)
            if world.determinant() < 0:
                mesh.flip_normals()
            obj = bpy.data.objects.new(source.name + "_baked", mesh)
            scene.collection.objects.link(obj)
            made.append(obj)
    for obj in list(scene.objects):
        if obj not in made:
            bpy.data.objects.remove(obj)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in made:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = made[0]
    if len(made) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = spec.name
    return joined


def place(obj: bpy.types.Object, spec: Spec) -> None:
    """Turn, scale and move the mesh: origin at the foot (or the top), centred in plan."""
    mesh = obj.data
    mesh.transform(Matrix.Rotation(math.radians(spec.yaw_deg), 4, "Z"))
    points = positions_of(mesh)
    low = points.min(axis=0)
    size = points.max(axis=0) - low
    axes = {"x": 0, "y": 1, "z": 2}
    factor = 1.0
    if spec.fit_m:
        axis, target = next(iter(spec.fit_m.items()))
        factor = target / size[axes[axis]]
    centre = (points.min(axis=0) + points.max(axis=0)) / 2
    height = points.max(axis=0)[2] if spec.origin == "top" else low[2]
    move = Matrix.Translation((-centre[0], -centre[1], -height))
    mesh.transform(Matrix.Scale(factor, 4) @ move)
    mesh.update()


# --- Images -----------------------------------------------------------------------------------


def image_behind(socket: bpy.types.NodeSocket) -> bpy.types.Image | None:
    """Follow links back from a socket to the first image texture."""
    seen = 0
    while socket.is_linked and seen < 6:
        node = socket.links[0].from_node
        if node.type == "TEX_IMAGE":
            return node.image
        entry = next((item for item in node.inputs if item.is_linked), None)
        if entry is None:
            return None
        socket = entry
        seen += 1
    return None


def pixels(image: bpy.types.Image) -> np.ndarray:
    """Pixels of an image as (height, width, 4) floats, rows bottom-up."""
    width, height = image.size
    flat = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(flat)
    return flat.reshape(height, width, 4)


SCRATCH: list[Path] = []


def store(image: bpy.types.Image, data: np.ndarray) -> None:
    """Write pixels back and save them as a PNG in the scratch folder (the source stays)."""
    image.pixels.foreach_set(data.ravel())
    image.update()
    image.filepath_raw = str(SCRATCH[-1] / f"{bpy.path.clean_name(image.name)}.png")
    image.file_format = "PNG"
    image.save()


def srgb_to_linear(value: np.ndarray) -> np.ndarray:
    """Inverse sRGB transfer for 0..1 arrays."""
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def owned_image(image: bpy.types.Image) -> bpy.types.Image:
    """A packed copy we may edit (the source file stays untouched)."""
    # A new image, not image.copy(): a copy of a packed source keeps the packed bytes, and the
    # exporter would write those instead of our edits.
    width, height = image.size
    copy = bpy.data.images.new(image.name + "_edit", width, height, alpha=False)
    copy.colorspace_settings.name = image.colorspace_settings.name
    store(copy, pixels(image))
    return copy


def material_named(obj: bpy.types.Object, name: str) -> bpy.types.Material:
    """The material of the object whose name starts with name."""
    for slot in obj.material_slots:
        if slot.material and slot.material.name.split(".")[0] == name:
            return slot.material
    raise KeyError(f"{obj.name}: no material {name}")


def editable(material: bpy.types.Material, socket: str) -> bpy.types.Image | None:
    """Swap the image behind a socket for an editable copy and return it."""
    node = principled(material)
    link_socket = node.inputs[socket]
    seen = 0
    while link_socket.is_linked and seen < 6:
        source = link_socket.links[0].from_node
        if source.type == "TEX_IMAGE":
            if not source.image.name.endswith("_edit"):
                source.image = owned_image(source.image)
            return source.image
        link_socket = next((item for item in source.inputs if item.is_linked), None)
        if link_socket is None:
            return None
        seen += 1
    return None


def emission_image(material: bpy.types.Material, like: bpy.types.Image) -> bpy.types.Image:
    """The emission image of a material; creates a black one the size of like if there is none."""
    found = editable(material, "Emission Color")
    if found is not None:
        return found
    width, height = like.size
    image = bpy.data.images.new(material.name + "_emit", width, height, alpha=False)
    black = np.zeros((height, width, 4), dtype=np.float32)
    black[:, :, 3] = 1
    store(image, black)
    node = principled(material)
    texture = material.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    material.node_tree.links.new(texture.outputs["Color"], node.inputs["Emission Color"])
    node.inputs["Emission Strength"].default_value = 1.0
    return image


def apply_patches(obj: bpy.types.Object, spec: Spec) -> None:
    """Paint over logos and lettering in the colour images."""
    for patch in spec.patches:
        material = material_named(obj, patch.material)
        image = editable(material, "Base Color")
        data = pixels(image)
        height, width = data.shape[:2]
        x0, y0, x1, y1 = patch.rect
        rows = slice(height - y1, height - y0)
        cols = slice(x0, x1)
        if patch.colour is not None:
            colour = np.array(patch.colour, dtype=np.float32) / 255
        else:
            pad = 6
            ring = np.concatenate(
                [
                    data[max(0, height - y1 - pad) : height - y1, x0:x1].reshape(-1, 4),
                    data[height - y0 : min(height, height - y0 + pad), x0:x1].reshape(-1, 4),
                    data[height - y1 : height - y0, max(0, x0 - pad) : x0].reshape(-1, 4),
                    data[height - y1 : height - y0, x1 : min(width, x1 + pad)].reshape(-1, 4),
                ]
            )
            colour = np.median(ring[:, :3], axis=0)
        data[rows, cols, :3] = colour
        store(image, data)
        if patch.flat_normal:
            normal = editable(material, "Normal")
            if normal is not None:
                bumps = pixels(normal)
                nh, nw = bumps.shape[:2]
                fy, fx = nh / height, nw / width
                bumps[int(nh - y1 * fy) : int(nh - y0 * fy), int(x0 * fx) : int(x1 * fx), :3] = (
                    0.5,
                    0.5,
                    1.0,
                )
                store(normal, bumps)
        if patch.emit_off:
            emit = editable(material, "Emission Color")
            if emit is not None:
                glow = pixels(emit)
                eh = glow.shape[0]
                glow[eh - y1 : eh - y0, x0:x1, :3] = 0
                store(emit, glow)
        LOG.info("%s: patched %s %s", spec.name, patch.material, patch.rect)


def screen_pixels(folder: Path, name: str, width: int, height: int) -> np.ndarray:
    """A screen image scaled to width x height, rows bottom-up, as linear floats? No: as stored."""
    image = bpy.data.images.load(str(folder / "screens" / f"{name}.png"))
    image.scale(width, height)
    data = pixels(image)
    bpy.data.images.remove(image)
    return data


def islands(mesh: bpy.types.Mesh, faces: list[int]) -> list[list[int]]:
    """Connected groups (by shared vertices) among the given faces."""
    by_vert: dict[int, list[int]] = {}
    for index in faces:
        for vert in mesh.polygons[index].vertices:
            by_vert.setdefault(vert, []).append(index)
    seen: set[int] = set()
    groups = []
    for start in faces:
        if start in seen:
            continue
        seen.add(start)
        queue = deque([start])
        group = []
        while queue:
            face = queue.popleft()
            group.append(face)
            for vert in mesh.polygons[face].vertices:
                for other in by_vert[vert]:
                    if other not in seen:
                        seen.add(other)
                        queue.append(other)
        groups.append(group)
    return groups


def project(mesh: bpy.types.Mesh, faces: list[int], box: tuple[float, float, float, float]) -> None:
    """Planar UVs for faces: the screen upright and filling box (u0, v0, u1, v1)."""
    normal = Vector((0.0, 0.0, 0.0))
    for index in faces:
        polygon = mesh.polygons[index]
        normal += polygon.normal * polygon.area
    normal.normalize()
    up = Vector((0, 0, 1)) - normal * normal.z
    up = up.normalized() if up.length > 1e-6 else Vector((0, 1, 0))
    right = up.cross(normal).normalized()
    uv = mesh.uv_layers.active.data
    coords = {}
    for index in faces:
        polygon = mesh.polygons[index]
        for loop in polygon.loop_indices:
            point = mesh.vertices[mesh.loops[loop].vertex_index].co
            coords[loop] = (point.dot(right), point.dot(up))
    s = np.array([c[0] for c in coords.values()])
    t = np.array([c[1] for c in coords.values()])
    s0, s1, t0, t1 = s.min(), s.max(), t.min(), t.max()
    u0, v0, u1, v1 = box
    for loop, (a, b) in coords.items():
        uv[loop].uv = (
            u0 + (u1 - u0) * (a - s0) / max(s1 - s0, 1e-9),
            v0 + (v1 - v0) * (b - t0) / max(t1 - t0, 1e-9),
        )


def apply_screens(obj: bpy.types.Object, spec: Spec, screens: Path) -> None:
    """Project our screen images onto the screen faces and make them glow."""
    mesh = obj.data
    uv = mesh.uv_layers.active.data
    for screen in spec.screens:
        if screen.material is not None:
            material = material_named(obj, screen.material)
            slot = list(obj.data.materials).index(material)
            faces = [p.index for p in mesh.polygons if p.material_index == slot]
        else:
            u0, v0, u1, v1 = screen.uv_box
            faces = []
            for polygon in mesh.polygons:
                us = [uv[i].uv for i in polygon.loop_indices]
                cu = sum(u.x for u in us) / len(us)
                cv = sum(u.y for u in us) / len(us)
                if u0 <= cu <= u1 and v0 <= cv <= v1:
                    faces.append(polygon.index)
            material = obj.material_slots[mesh.polygons[faces[0]].material_index].material
        if not faces:
            raise RuntimeError(f"{spec.name}: no screen faces for {screen}")
        if screen.material is not None:
            data = screen_pixels(screens, screen.image, 512, 384)
            image = bpy.data.images.new(f"{spec.name}_screen", 512, 384, alpha=False)
            store(image, data)
            node = principled(material)
            tree = material.node_tree
            texture = tree.nodes.new("ShaderNodeTexImage")
            texture.image = image
            tree.links.new(texture.outputs["Color"], node.inputs["Base Color"])
            tree.links.new(texture.outputs["Color"], node.inputs["Emission Color"])
            node.inputs["Emission Strength"].default_value = screen.glow
            node.inputs["Roughness"].default_value = 0.2
            groups = islands(mesh, faces)
            if screen.quadrants and len(groups) >= 4:
                centres = []
                for group in groups:
                    pts = [mesh.vertices[v].co for f in group for v in mesh.polygons[f].vertices]
                    centres.append(sum(pts, Vector()) / len(pts))
                order = sorted(
                    range(len(groups)), key=lambda i: (-round(centres[i].z, 2), centres[i].x)
                )
                quads = [(0, 0.5, 0.5, 1), (0.5, 0.5, 1, 1), (0, 0, 0.5, 0.5), (0.5, 0, 1, 0.5)]
                for rank, i in enumerate(order[:4]):
                    project(mesh, groups[i], quads[rank])
            else:
                project(mesh, faces, (0, 0, 1, 1))
            LOG.info("%s: %d screen faces in %d groups", spec.name, len(faces), len(groups))
            continue
        base = editable(material, "Base Color")
        width, height = base.size
        if screen.target_px is not None:
            x0, y0, x1, y1 = screen.target_px
        else:
            u0, v0, u1, v1 = screen.uv_box
            x0, x1 = int(u0 * width), int(u1 * width)
            y0, y1 = int((1 - v1) * height), int((1 - v0) * height)
        inset = 3
        box = (
            (x0 + inset) / width,
            1 - (y1 - inset) / height,
            (x1 - inset) / width,
            1 - (y0 + inset) / height,
        )
        project(mesh, faces, box)
        content = screen_pixels(screens, screen.image, x1 - x0, y1 - y0)
        data = pixels(base)
        data[height - y1 : height - y0, x0:x1] = content
        store(base, data)
        emit = emission_image(material, base)
        glow = pixels(emit)
        eh, ew = glow.shape[:2]
        sy, sx = eh / height, ew / width
        scaled = screen_pixels(screens, screen.image, int((x1 - x0) * sx), int((y1 - y0) * sy))
        glow[
            int(eh - y1 * sy) : int(eh - y1 * sy) + scaled.shape[0],
            int(x0 * sx) : int(x0 * sx) + scaled.shape[1],
            :3,
        ] = scaled[:, :, :3] * screen.glow
        store(emit, glow)
        principled(material).inputs["Emission Strength"].default_value = 1.0
        LOG.info(
            "%s: %d screen faces, image %s into %s",
            spec.name,
            len(faces),
            screen.image,
            (x0, y0, x1, y1),
        )


# --- Atlas ------------------------------------------------------------------------------------


def flat_layer(height: int, width: int, value: tuple[float, ...]) -> np.ndarray:
    """An image layer of one colour."""
    out = np.ones((height, width, 4), dtype=np.float32)
    out[:, :, : len(value)] = value
    return out


def scaled(image: bpy.types.Image, edge: int) -> np.ndarray:
    """Pixels of an image scaled to edge x edge."""
    copy = image.copy()
    copy.scale(edge, edge)
    data = pixels(copy)
    bpy.data.images.remove(copy)
    return data


def linear_to_srgb(value: float) -> float:
    """sRGB transfer for one channel."""
    return value * 12.92 if value <= 0.0031308 else 1.055 * value ** (1 / 2.4) - 0.055


def save_png(name: str, data: np.ndarray, colour: bool, folder: Path) -> bpy.types.Image:
    """Write pixels to a PNG and load it with the right colour space."""
    height, width = data.shape[:2]
    image = bpy.data.images.new(name, width, height, alpha=False)
    image.pixels.foreach_set(data.ravel())
    image.filepath_raw = str(folder / f"{name}.png")
    image.file_format = "PNG"
    image.save()
    image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    return image


def bake_atlas(obj: bpy.types.Object, spec: Spec, folder: Path) -> bool:
    """Merge all materials into one atlas: four large cells and a strip of small ones.

    Returns True if anything glows. Emission is kept per material (image or colour times
    strength, capped at 1).
    """
    mesh = obj.data
    slots = [slot.material for slot in obj.material_slots]
    area = np.zeros(len(slots))
    for polygon in mesh.polygons:
        area[polygon.material_index] += polygon.area

    def rank(index: int) -> tuple[int, float]:
        name = slots[index].name.split(".")[0]
        return (0 if name in spec.priority else 1, -area[index])

    textured = [
        index
        for index in sorted(range(len(slots)), key=rank)
        if (node := principled(slots[index]))
        and image_behind(node.inputs["Base Color"])
        and area[index] > 0
    ]
    large = textured[:4]
    small = [index for index in range(len(slots)) if index not in large and area[index] > 0]
    px = spec.texture_px
    cell = px // 2 if len(large) > 1 else px
    strip = px // 8
    if len(small) > px // strip:
        raise RuntimeError(f"{spec.name}: too many materials for the atlas strip")
    width = px
    top = px if len(large) > 1 or not large else px
    height = top + (strip if small else 0)
    base = flat_layer(height, width, (1, 1, 1))
    orm = flat_layer(height, width, (1, 0.6, 0))
    normal = flat_layer(height, width, (0.5, 0.5, 1))
    emit = flat_layer(height, width, (0, 0, 0))
    glowing = False
    rects: dict[int, tuple[int, int, int]] = {}
    for n, index in enumerate(large):
        rects[index] = ((n % 2) * cell, (strip if small else 0) + (n // 2) * cell, cell)
    for n, index in enumerate(small):
        rects[index] = (n * strip, 0, strip)
    for index, (x, y, edge) in rects.items():
        node = principled(slots[index])
        window = (slice(y, y + edge), slice(x, x + edge))
        colour_image = image_behind(node.inputs["Base Color"])
        if colour_image:
            base[window] = scaled(colour_image, edge)
        else:
            base[window][:, :, 0:3] = [
                linear_to_srgb(c) for c in node.inputs["Base Color"].default_value[:3]
            ]
        orm_image = image_behind(node.inputs["Roughness"])
        if orm_image:
            orm[window] = scaled(orm_image, edge)
        else:
            orm[window][:, :, 1] = node.inputs["Roughness"].default_value
            orm[window][:, :, 2] = node.inputs["Metallic"].default_value
        normal_image = image_behind(node.inputs["Normal"])
        if normal_image:
            normal[window] = scaled(normal_image, edge)
        strength = min(1.0, node.inputs["Emission Strength"].default_value)
        emit_image = image_behind(node.inputs["Emission Color"])
        if strength > 0 and emit_image:
            emit[window] = scaled(emit_image, edge) * strength
            glowing = True
        elif strength > 0:
            colour = node.inputs["Emission Color"].default_value[:3]
            if max(colour) > 0:
                emit[window][:, :, 0:3] = [linear_to_srgb(c * strength) for c in colour]
                glowing = True
    for layer in (base, orm, normal, emit):
        layer[:, :, 3] = 1.0
    uv = mesh.uv_layers.active.data
    coords = np.empty(len(mesh.loops) * 2, dtype=np.float32)
    uv.foreach_get("uv", coords)
    coords = coords.reshape(-1, 2)
    wrapped = (coords < -0.01) | (coords > 1.01)
    if wrapped.any():
        LOG.warning(
            "%s: %d UVs outside 0..1 clipped by the atlas",
            spec.name,
            int(wrapped.any(axis=1).sum()),
        )
    coords = np.clip(coords, 0.0, 1.0)
    for polygon in mesh.polygons:
        x, y, edge = rects[polygon.material_index]
        span = slice(polygon.loop_start, polygon.loop_start + polygon.loop_total)
        inset = 1.0 / edge
        local = coords[span] * (1 - 2 * inset) + inset
        coords[span, 0] = (x + local[:, 0] * edge) / width
        coords[span, 1] = (y + local[:, 1] * edge) / height
    uv.foreach_set("uv", coords.ravel())
    material = textured_material(
        f"{spec.name}_atlas",
        save_png(f"{spec.name}_base", base, True, folder),
        save_png(f"{spec.name}_orm", orm, False, folder),
        save_png(f"{spec.name}_normal", normal, False, folder),
        save_png(f"{spec.name}_emit", emit, True, folder) if glowing else None,
        spec.emit_strength,
    )
    mesh.polygons.foreach_set("material_index", np.zeros(len(mesh.polygons), dtype=np.int32))
    mesh.materials.clear()
    mesh.materials.append(material)
    mesh.update()
    return glowing


def limit_textures(obj: bpy.types.Object, limit: int) -> None:
    """Scale the images of the object's materials down to the limit."""
    for slot in obj.material_slots:
        if not slot.material or not slot.material.node_tree:
            continue
        for node in slot.material.node_tree.nodes:
            if node.type != "TEX_IMAGE" or not node.image:
                continue
            width, height = node.image.size
            if max(width, height) > limit:
                factor = limit / max(width, height)
                node.image.scale(max(1, round(width * factor)), max(1, round(height * factor)))


def single_material(obj: bpy.types.Object, spec: Spec) -> bool:
    """Rename the one material stably; True if it glows."""
    material = obj.material_slots[0].material
    material.name = f"{spec.name}_mat"
    material.use_backface_culling = True
    node = principled(material)
    node.inputs["Emission Strength"].default_value = min(
        node.inputs["Emission Strength"].default_value, spec.emit_strength
    )
    if node.inputs["Alpha"].is_linked:
        material.node_tree.links.remove(node.inputs["Alpha"].links[0])
        node.inputs["Alpha"].default_value = 1.0
    material.surface_render_method = "DITHERED"
    return node.inputs["Emission Strength"].default_value > 0 and (
        node.inputs["Emission Color"].is_linked
        or max(node.inputs["Emission Color"].default_value[:3]) > 0
    )


# --- LODs -------------------------------------------------------------------------------------


def mesh_arrays(mesh: bpy.types.Mesh) -> tuple[np.ndarray, np.ndarray]:
    """Vertex positions and triangles of a mesh."""
    mesh.calc_loop_triangles()
    triangles = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64)
    mesh.loop_triangles.foreach_get("vertices", triangles)
    return positions_of(mesh), triangles.reshape(-1, 3)


def decimated(obj: bpy.types.Object, target: int, name: str) -> bpy.types.Object:
    """Copy of the object, decimated to about target triangles."""
    current = triangle_count(obj.data)
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.name = name
    bpy.context.scene.collection.objects.link(copy)
    triangulate = copy.modifiers.new("triangulate", "TRIANGULATE")
    triangulate.keep_custom_normals = True
    if current > target * 1.03:
        decimate = copy.modifiers.new("decimate", "DECIMATE")
        decimate.ratio = target / current
        decimate.use_collapse_triangulate = True
    graph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(
        copy.evaluated_get(graph), preserve_all_data_layers=True, depsgraph=graph
    )
    copy.modifiers.clear()
    copy.data = mesh
    return copy


def make_lod(
    obj: bpy.types.Object,
    target: int,
    name: str,
    reference: tuple[np.ndarray, np.ndarray],
    outline: bool = True,
) -> bpy.types.Object:
    """Decimated copy; more triangles if the outline would lose a cut (prop_core.lost_slices)."""
    current = triangle_count(obj.data)
    wanted = target
    while True:
        lod = decimated(obj, wanted, name)
        lod.data.validate(clean_customdata=False)
        if not outline:
            return lod
        lost = lost_slices(reference, mesh_arrays(lod.data))
        if not lost or wanted >= current or wanted > target * 1.6:
            if lost:
                LOG.warning(
                    "%s: cut lost at %s m (kept at %d triangles)",
                    name,
                    lost,
                    triangle_count(lod.data),
                )
            return lod
        bpy.data.objects.remove(lod)
        wanted = min(current, int(wanted * 1.2) + 1)


# --- Build ------------------------------------------------------------------------------------


def darkest_uv(obj: bpy.types.Object, faces: list[int]) -> tuple[int, tuple[float, float]]:
    """Material index and UV of the darkest base colour among faces (by the UV centre)."""
    mesh = obj.data
    uv = mesh.uv_layers.active.data
    best = (0, (0.0, 0.0))
    best_value = math.inf
    images: dict[int, np.ndarray | None] = {}
    for index in faces:
        poly = mesh.polygons[index]
        loops = list(poly.loop_indices)
        u = sum(uv[i].uv[0] for i in loops) / len(loops)
        v = sum(uv[i].uv[1] for i in loops) / len(loops)
        slot = poly.material_index
        if slot not in images:
            material = obj.material_slots[slot].material
            node = material.node_tree.nodes.get("Principled BSDF") if material else None
            image = image_behind(node.inputs["Base Color"]) if node else None
            images[slot] = pixels(image) if image else None
        data = images[slot]
        if data is None:
            continue
        height, width = data.shape[:2]
        px = data[min(height - 1, int((v % 1.0) * height)), min(width - 1, int((u % 1.0) * width))]
        value = float(px[0] + px[1] + px[2])
        if value < best_value:
            best_value, best = value, (slot, (u, v))
    return best


def with_cord(
    lod: bpy.types.Object,
    cut: float,
    radius: float,
    paint: tuple[int, tuple[float, float]] | None = None,
) -> tuple[bpy.types.Object, tuple[int, tuple[float, float]]]:
    """Copy of a level without the faces above the cut, hung on a plain six-sided cord.

    The cord takes the darkest texel of the removed faces, or paint (material slot and UV of
    the finest level, so every level shows the same cord). Returns the copy and that paint.
    """
    mesh = lod.data.copy()
    copy = bpy.data.objects.new(lod.name + "_cord", mesh)
    bpy.context.scene.collection.objects.link(copy)
    above = [p.index for p in mesh.polygons if max(mesh.vertices[v].co.z for v in p.vertices) > cut]
    if paint is None:
        paint = darkest_uv(copy, above) if above else (0, (0.0, 0.0))
    slot, (u, v) = paint
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in above], context="FACES")
    loose = [vert for vert in bm.verts if not vert.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    # The cord starts on top of what is left near the axis, so it never hangs in the air.
    near = [vert.co.z for vert in bm.verts if math.hypot(vert.co.x, vert.co.y) < 0.06]
    bottom = (max(near) if near else cut) - 0.005
    sides = 6
    ring = []
    for z in (bottom, 0.0):
        ring.append(
            [
                bm.verts.new(
                    (
                        radius * math.cos(2 * math.pi * k / sides),
                        radius * math.sin(2 * math.pi * k / sides),
                        z,
                    )
                )
                for k in range(sides)
            ]
        )
    layer = bm.loops.layers.uv.active
    for k in range(sides):
        a, b = ring[0][k], ring[0][(k + 1) % sides]
        face = bm.faces.new((a, b, ring[1][(k + 1) % sides], ring[1][k]))
        face.material_index = slot
        face.smooth = True
        for loop in face.loops:
            loop[layer].uv = (u, v)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return copy, paint


def build(spec: Spec, incoming: Path, screens: Path, out_dir: Path) -> dict | None:
    """Build one model folder; returns its manifest."""
    source = incoming / spec.source
    if not source.is_file():
        LOG.warning("%s: source %s missing, skipped", spec.name, source)
        return None
    reset_scene()
    folder = out_dir / spec.name
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="cowork_build_") as scratch:
        SCRATCH.append(Path(scratch))
        obj = import_model(source, spec)
        place(obj, spec)
        apply_patches(obj, spec)
        apply_screens(obj, spec, screens)
        used = {p.material_index for p in obj.data.polygons}
        if len(used) > 1:
            glowing = bake_atlas(obj, spec, Path(scratch))
        else:
            if len(obj.material_slots) > 1:
                keep = obj.material_slots[next(iter(used))].material
                obj.data.polygons.foreach_set(
                    "material_index", np.zeros(len(obj.data.polygons), dtype=np.int32)
                )
                obj.data.materials.clear()
                obj.data.materials.append(keep)
            glowing = single_material(obj, spec)
        limit_textures(obj, spec.texture_px)
        points = positions_of(obj.data)
        reference = mesh_arrays(obj.data)
        source_triangles = len(reference[1])
        triangles: dict[str, int] = {}
        files: dict[str, dict] = {}
        finer = reference
        previous = obj
        levels = []
        cord_paint = None
        for level, wanted in enumerate(spec.triangles):
            # Each level is decimated from the one before: far fewer flipped or lost faces
            # than one big step from the source.
            lod = make_lod(previous, wanted, f"{spec.name}_lod{level}", finer, spec.outline)
            finer = mesh_arrays(lod.data)
            name = f"lod{level}.glb"
            shipped = lod
            if spec.cord:
                shipped, cord_paint = with_cord(lod, *spec.cord, cord_paint)
            export_glb(shipped, folder / name, with_images=level == 0, jpeg=True)
            triangles[f"lod{level}"] = triangle_count(shipped.data)
            files[name] = file_entry(folder / name)
            if shipped is not lod:
                levels.append(shipped)
            levels.append(lod)
            previous = lod
        for lod in levels:
            bpy.data.objects.remove(lod)
        materials = [slot.material.name for slot in obj.material_slots if slot.material]
    size, bounds, apex = bounds_entry(points)
    light = None
    if glowing:
        light = to_web((points.min(axis=0) + points.max(axis=0)) / 2)
    manifest = {
        "name": spec.name,
        "title": spec.title,
        "author": spec.author,
        "author_url": spec.author_url,
        "source": spec.page_url,
        "license": spec.license,
        "size_m": size,
        "bounds": bounds,
        "origin": spec.origin,
        "triangles": triangles,
        "materials": materials,
        "alpha_materials": [],
        "vertex_colours": False,
        "glow": glowing,
        "light": light,
        "apex": apex,
        "paint": None,
        "texture_px": spec.texture_px,
        "files": files,
        "built_with": f"Blender {bpy.app.version_string}",
        "group": "cowork-tech",
        "kind": spec.kind,
        "collectible": None,
        "glow_mode": spec.glow_mode or ("always" if glowing else None),
        "source_triangles": source_triangles,
        "changes": spec.changes,
    }
    write_manifest(folder, manifest)
    LOG.info(
        "%s: size %s, triangles %s (source %d), glow %s",
        spec.name,
        size,
        triangles,
        source_triangles,
        glowing,
    )
    return manifest


def main() -> None:
    """Build the models named on the command line, or all of them."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--incoming", required=True)
    parser.add_argument("--screens", required=True, help="build folder with screens/*.png")
    parser.add_argument("--out", default=str(OUTPUT_DIR))
    parser.add_argument("--only", default="")
    parser.add_argument("--root", default=str(Path(__file__).resolve().parents[2]))
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = parser.parse_args(argv)
    root = Path(args.root)
    out_dir = Path(args.out) if Path(args.out).is_absolute() else root / args.out
    wanted = {name for name in args.only.split(",") if name}
    unknown = wanted - {spec.name for spec in SPECS}
    if unknown:
        raise SystemExit(f"unknown models: {sorted(unknown)}")
    summary = {}
    for spec in SPECS:
        if wanted and spec.name not in wanted:
            continue
        manifest = build(spec, Path(args.incoming), Path(args.screens), out_dir)
        if manifest:
            summary[spec.name] = manifest["triangles"]
    LOG.info("index: %s", write_index(out_dir))
    print("MODELS", json.dumps(summary))


main()
