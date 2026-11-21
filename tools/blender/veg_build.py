"""Build web-ready plant sets (three LODs, one texture atlas, a manifest) from source models.

Run from the repository root:
  blender --background --factory-startup --python tools/blender/veg_build.py -- [--only NAME]
      [--preview DIR]

Output: apps/web/public/assets/models/veg/<art>/{lod0,lod1,lod2}.glb (geometry and UVs only),
<group>/atlas_{1024,512}.png and veg/manifest.json. Sources are never modified.
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import sys
from dataclasses import dataclass, field
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))

from veg_core import (  # noqa: E402
    ATLAS_PX,
    GUTTER_PX,
    Part,
    Rect,
    Soup,
    Trunk,
    bleed,
    flat,
    foot_centre,
    leaflet_blades,
    leaflet_points,
    pack,
    read_leaflets,
    stem_spines,
    stem_tubes,
    trunk_soup,
    unwrap_repeats,
)

log = logging.getLogger("veg_build")

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "apps/web/public/assets/models/veg"
SKETCHFAB = ROOT / "assets-incoming/sketchfab"
LODS = 3


@dataclass
class Art:
    """One plant set to export."""

    name: str
    species: str
    title: str
    #: Substrings of source object names to use; empty = all.
    objects: tuple[str, ...] = ()
    #: Height of the finished model above the foot, metres.
    height: float = 1.0
    #: Triangle targets per LOD.
    targets: tuple[int, int, int] = (2000, 600, 150)
    #: Metres the foot sits below the origin, so slopes do not uncover it.
    sink: float = 0.0
    trunk: Trunk | None = None
    #: Uniform scale of the crown for palms (source units to metres).
    crown_scale: float = 1.0
    #: Smaller copies around the main plant: (scale, turn in degrees, dx, dy).
    clones: tuple[tuple[float, float, float, float], ...] = ()
    #: Second, lower ring of palm fronds: turn in degrees, xy scale, z scale, z offset.
    skirt: tuple[float, float, float, float] = (105.0, 1.12, 0.5, 0.02)
    #: Height of the crown centre as a share of the model height (shading and leaf normals).
    crown_at: float = 0.6
    #: Top bend and leaf flutter of the wind shader, metres.
    wind: tuple[float, float] = (0.1, 0.05)


@dataclass
class Group:
    """One source file, one atlas, one or more arts."""

    name: str
    file: Path
    kind: str
    source: str
    license: str
    author: str
    arts: list[Art]
    #: Material name substring -> atlas rectangle (width, height) in texels, repeats included.
    rects: dict[str, tuple[int, int]] = field(default_factory=dict)
    #: Object name substrings to drop (helper shells and the like).
    drop: tuple[str, ...] = ()
    #: Extra texture file placed in the atlas under this key (palm bark for the trunk).
    extra: dict[str, Path] = field(default_factory=dict)
    #: Material name substring -> share of the triangle target per LOD.
    detail: dict[str, tuple[float, float, float]] = field(default_factory=dict)


GROUPS: list[Group] = [
    Group(
        name="canary_palm",
        file=SKETCHFAB / "canary_palm/model.glb",
        kind="palm",
        source="https://sketchfab.com/3d-models/"
        "realistic-hd-canary-island-date-palm-3140-622ffb9dc2904166a1b6f58de6cee854",
        license="CC-BY-4.0",
        author="PlantCatalog",
        drop=("trunk",),
        extra={"bark": ROOT / "apps/web/public/assets/textures/palm_bark/diff.jpg"},
        rects={
            "bark": (496, 496),
            "leaf_stk": (32, 496),
            "leaflet": (16, 496),
            "crownshaft": (508, 256),
            "dead_stk": (252, 256),
            "lf_cut": (64, 64),
        },
        arts=[
            Art(
                name="canary_palm",
                species="palm",
                title="Canary Island date palm, tall",
                height=11.8,
                targets=(8000, 2500, 600),
                trunk=Trunk(height=6.0, radius=0.36, lean=0.25),
                crown_scale=2.9,
                crown_at=0.66,
                wind=(0.22, 0.2),
            ),
            Art(
                name="canary_palm_young",
                species="palm",
                title="Canary Island date palm, young",
                height=8.0,
                targets=(8000, 2500, 600),
                trunk=Trunk(height=2.6, radius=0.4, lean=0.1),
                crown_scale=2.6,
                crown_at=0.5,
                wind=(0.12, 0.18),
            ),
        ],
    ),
    Group(
        name="banana",
        file=SKETCHFAB / "banana_b/model.glb",
        kind="generic",
        source="https://sketchfab.com/3d-models/banana-plant-85695b82c7ba4b3497a663616cc3bf25",
        license="CC-BY-4.0",
        author="evolveduk",
        rects={
            "Tree_0": (192, 744),
            "Tree_1": (372, 744),
            "Tree_2": (372, 744),
            "Tree_3": (128, 256),
            "Tree_4": (128, 256),
        },
        detail={
            "Tree_0": (0.03, 0.04, 0.08),
            "Tree_3": (0.1, 0.04, 0.0),
        },
        arts=[
            Art(
                name="banana",
                species="banana",
                title="Banana plant",
                height=3.6,
                targets=(2600, 900, 260),
                sink=0.12,
                wind=(0.1, 0.12),
            ),
            Art(
                name="banana_clump",
                species="banana",
                title="Banana plant with suckers",
                height=3.9,
                targets=(2600, 900, 260),
                sink=0.12,
                clones=((0.62, 140.0, 0.75, 0.35), (0.42, 250.0, -0.55, -0.6)),
                wind=(0.1, 0.12),
            ),
        ],
    ),
    Group(
        name="fern",
        file=ROOT / "assets-incoming/polyhaven/models/fern/fern_02_1k.gltf",
        kind="generic",
        source="https://polyhaven.com/a/fern_02",
        license="CC0-1.0",
        author="Poly Haven",
        rects={"fern_02": (1020, 1020)},
        arts=[
            Art(
                name="fern_large",
                species="fern",
                title="Fern, large",
                objects=("fern_02_b",),
                height=0.62,
                targets=(700, 240, 80),
                sink=0.03,
                crown_at=0.2,
                wind=(0.0, 0.035),
            ),
            Art(
                name="fern_small",
                species="fern",
                title="Fern, small",
                objects=("fern_02_d",),
                height=0.36,
                targets=(360, 140, 56),
                sink=0.02,
                crown_at=0.2,
                wind=(0.0, 0.03),
            ),
        ],
    ),
]


def reset_scene() -> None:
    """Start from an empty file."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def base_image(material: bpy.types.Material) -> tuple[bpy.types.Image | None, bool]:
    """Find the base colour image of a material and whether its alpha is used."""
    if not material.node_tree:
        return None, False
    shader = next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if shader is None:
        return None, False
    todo = [link.from_node for link in shader.inputs["Base Color"].links]
    seen: set[str] = set()
    while todo:
        node = todo.pop()
        if node.name in seen:
            continue
        seen.add(node.name)
        if node.type == "TEX_IMAGE" and node.image:
            return node.image, bool(node.outputs["Alpha"].links)
        for socket in node.inputs:
            todo.extend(link.from_node for link in socket.links)
    return None, False


def import_parts(group: Group) -> list[Part]:
    """Import the source and return its meshes with world transforms applied."""
    bpy.ops.import_scene.gltf(filepath=str(group.file))
    parts: list[Part] = []
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH" or any(token in obj.name for token in group.drop):
            continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        count = len(mesh.vertices)
        local = np.empty(count * 3, np.float32)
        mesh.vertices.foreach_get("co", local)
        world = np.array(obj.matrix_world, np.float32)
        pos = local.reshape(-1, 3) @ world[:3, :3].T + world[:3, 3]
        loops = np.empty(len(mesh.loops), np.int32)
        mesh.loops.foreach_get("vertex_index", loops)
        loop_uv = np.empty(len(mesh.loops) * 2, np.float32)
        mesh.uv_layers[0].data.foreach_get("uv", loop_uv)
        uv = np.zeros((count, 2), np.float32)
        uv[loops] = loop_uv.reshape(-1, 2)
        tri = np.empty(len(mesh.loop_triangles) * 3, np.int32)
        mesh.loop_triangles.foreach_get("vertices", tri)
        material = mesh.materials[0] if mesh.materials else None
        image, alpha = base_image(material) if material else (None, False)
        if image is None:
            log.warning("skip %s: no base colour image", obj.name)
            continue
        name = material.name if material else obj.name
        parts.append(Part(obj.name, name, pos, uv, tri.reshape(-1, 3), image, alpha))
    return parts


def image_pixels(image: bpy.types.Image, width: int, height: int) -> np.ndarray:
    """RGBA pixels of an image resampled to width x height, rows bottom-up."""
    work = image.copy()
    if work.size[0] != width or work.size[1] != height:
        work.scale(width, height)
    data = np.empty(width * height * 4, np.float32)
    work.pixels.foreach_get(data)
    bpy.data.images.remove(work)
    return data.reshape(height, width, 4)


def rect_size(group: Group, key: str, natural: tuple[int, int]) -> tuple[int, int]:
    """Configured rectangle of a material, or its natural size capped at 256."""
    flat = key.replace(" ", "_")
    for token, size in group.rects.items():
        if token in flat:
            return size
    return min(natural[0], 256), min(natural[1], 256)


def build_atlas(group: Group, parts: list[Part]) -> tuple[np.ndarray, dict[str, Rect]]:
    """Pack all part textures into one atlas and move the part UVs into it."""
    sizes: dict[str, tuple[int, int]] = {}
    repeats: dict[str, tuple[int, int]] = {}
    images: dict[str, tuple[bpy.types.Image, bool]] = {}
    for part in parts:
        ru, rv = unwrap_repeats(part)
        old = repeats.get(part.material, (1, 1))
        repeats[part.material] = (max(old[0], ru), max(old[1], rv))
        images[part.material] = (part.image, part.alpha)
    for key, (image, _alpha) in images.items():
        ru, rv = repeats[key]
        sizes[key] = rect_size(group, key, (image.size[0] * ru, image.size[1] * rv))
    for key, path in group.extra.items():
        images[key] = (bpy.data.images.load(str(path)), False)
        repeats[key] = (1, 1)
        sizes[key] = rect_size(group, key, (256, 256))
    rects = {rect.key: rect for rect in pack(sizes, repeats)}

    atlas = np.zeros((ATLAS_PX, ATLAS_PX, 4), np.float32)
    covered = np.zeros((ATLAS_PX, ATLAS_PX), bool)
    for key, rect in rects.items():
        image, alpha = images[key]
        ru, rv = rect.repeats
        tile_w = max(1, round(rect.w / ru))
        tile_h = max(1, round(rect.h / rv))
        tile = image_pixels(image, tile_w, tile_h)
        if not alpha:
            tile[..., 3] = 1.0
        else:
            tile = bleed(tile)
        full = np.tile(tile, (rv, ru, 1))[: rect.h, : rect.w]
        rect.w, rect.h = full.shape[1], full.shape[0]
        padded = np.pad(full, ((GUTTER_PX, GUTTER_PX), (GUTTER_PX, GUTTER_PX), (0, 0)), "edge")
        y0, x0 = rect.y - GUTTER_PX, rect.x - GUTTER_PX
        atlas[y0 : y0 + padded.shape[0], x0 : x0 + padded.shape[1]] = padded
        covered[y0 : y0 + padded.shape[0], x0 : x0 + padded.shape[1]] = True
    if covered.any():
        atlas[~covered, :3] = atlas[covered][:, :3].mean(axis=0)
    for part in parts:
        rect = rects[part.material]
        ru, rv = rect.repeats
        part.uv[:, 0] = (rect.x + part.uv[:, 0] / ru * rect.w) / ATLAS_PX
        part.uv[:, 1] = (rect.y + part.uv[:, 1] / rv * rect.h) / ATLAS_PX
    return atlas, rects


def save_atlas(atlas: np.ndarray, directory: Path) -> dict[str, str]:
    """Write the atlas as PNG in 1024 and 512 texels; returns size -> file name."""
    directory.mkdir(parents=True, exist_ok=True)
    files: dict[str, str] = {}
    image = bpy.data.images.new("atlas", ATLAS_PX, ATLAS_PX, alpha=True)
    image.alpha_mode = "STRAIGHT"
    image.pixels.foreach_set(atlas.reshape(-1))
    for size in (ATLAS_PX, ATLAS_PX // 2):
        if image.size[0] != size:
            image.scale(size, size)
        name = f"atlas_{size}.png"
        image.filepath_raw = str(directory / name)
        image.file_format = "PNG"
        image.save()
        files[str(size)] = f"{directory.name}/{name}"
    bpy.data.images.remove(image)
    return files


def soup_object(name: str, soup: Soup) -> bpy.types.Object:
    """Mesh object from a soup, welded by position, UVs kept per corner."""
    mesh = bpy.data.meshes.new(name)
    count = len(soup.pos)
    mesh.from_pydata(soup.pos.tolist(), [], np.arange(count).reshape(-1, 3).tolist())
    layer = mesh.uv_layers.new(name="UVMap")
    loops = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get("vertex_index", loops)
    layer.data.foreach_set("uv", soup.uv[loops].reshape(-1))
    work = bmesh.new()
    work.from_mesh(mesh)
    bmesh.ops.remove_doubles(work, verts=work.verts, dist=1e-5)
    work.to_mesh(mesh)
    work.free()
    mesh.validate()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def object_soup(obj: bpy.types.Object) -> Soup:
    """Read a mesh object back as a soup and remove the object."""
    mesh = obj.data
    mesh.calc_loop_triangles()
    co = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", co)
    loops = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get("vertex_index", loops)
    loop_uv = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers[0].data.foreach_get("uv", loop_uv)
    corners = np.empty(len(mesh.loop_triangles) * 3, np.int32)
    mesh.loop_triangles.foreach_get("loops", corners)
    soup = Soup(co.reshape(-1, 3)[loops[corners]], loop_uv.reshape(-1, 2)[corners])
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(mesh)
    return soup


def decimate(soup: Soup, target: int) -> Soup:
    """Collapse-decimate a soup to about target triangles."""
    if target <= 0 or soup.triangles == 0:
        return Soup.join([])
    if soup.triangles <= target:
        return soup
    obj = soup_object("decimate", soup)
    modifier = obj.modifiers.new("decimate", "DECIMATE")
    modifier.ratio = target / soup.triangles
    modifier.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return object_soup(obj)


def build_palm(art: Art, parts: list[Part], rects: dict[str, Rect]) -> list[Soup]:
    """Palm LODs: pointed leaflets, stems as tubes, the boot decimated, a generated trunk."""
    leaf_parts = [p for p in parts if "leaflet" in flat(p.material)]
    stem_parts = [p for p in parts if "leaf_stk" in flat(p.material)]
    shaft = [p for p in parts if "crownshaft" in flat(p.material)]
    scars = [p for p in parts if "dead_stk" in flat(p.material) or "lf_cut" in flat(p.material)]
    if art.trunk is None:
        raise RuntimeError(f"{art.name}: a palm needs a trunk")
    fine = [spine for p in stem_parts for spine in stem_spines(p, 16)]
    leaflets = [leaf for p in leaf_parts for leaf in read_leaflets(p, fine)]
    plan = [
        {"every": 1, "widen": 1.35, "rings": 5, "sides": 3, "shaft": 420, "scars": 1250},
        {"every": 2, "widen": 1.75, "below": 3, "rings": 3, "sides": 2, "shaft": 160, "scars": 220},
        {"group": 22, "rings": 2, "sides": 2, "shaft": 48, "scars": 0},
    ]
    turn, wide, flatten, lift = art.skirt
    out: list[Soup] = []
    for lod, step in enumerate(plan):
        spines = [spine for p in stem_parts for spine in stem_spines(p, step["rings"])]
        stems = stem_tubes(spines, step["sides"])
        if "group" in step:
            leaves = below = leaflet_blades(leaflets, step["group"])
        else:
            every = step["every"]
            sparse = step.get("below", every)
            leaves = leaflet_points(leaflets, every, step["widen"])
            below = leaflet_points(leaflets, sparse, step["widen"] * sparse / every)
        upper = Soup.join([leaves, stems])
        lower = Soup.join([below, stems]).moved(1.0, math.radians(turn), (0, 0, 0))
        lower.pos *= np.array([wide, wide, flatten], np.float32)
        lower.pos[:, 2] += lift
        crown = [upper, lower]
        crown.append(decimate(Soup.join([p.soup() for p in shaft]), step["shaft"]))
        crown.append(decimate(Soup.join([p.soup() for p in scars]), step["scars"]))
        top = (art.trunk.lean, 0.0, art.trunk.height - 0.12 * art.crown_scale)
        soup = Soup.join(
            [
                Soup.join(crown).moved(art.crown_scale, 0.0, top),
                trunk_soup(art.trunk, rects["bark"], lod),
            ]
        )
        out.append(soup)
    return out


def build_generic(group: Group, art: Art, parts: list[Part]) -> list[Soup]:
    """Decimated LODs of a model, with a configurable share of triangles per material."""
    used = [p for p in parts if not art.objects or any(token in p.name for token in art.objects)]
    if not used:
        raise RuntimeError(f"{art.name}: no source objects match {art.objects}")
    everything = np.concatenate([p.pos for p in used])
    origin = foot_centre(everything)
    scale = art.height / (everything[:, 2].max() - origin[2])
    out: list[Soup] = []
    for lod in range(LODS):
        target = art.targets[lod]
        copies = 1 + sum(scale_c**1.2 for scale_c, *_ in art.clones) if art.clones else 1
        main_target = round(target / copies)
        fixed: list[Soup] = []
        free: list[Part] = []
        budget = main_target
        for part in used:
            share = next((s[lod] for token, s in group.detail.items() if token in part.name), None)
            if share is None:
                free.append(part)
                continue
            piece = decimate(part.soup(), round(main_target * share))
            budget -= piece.triangles
            fixed.append(piece)
        total = sum(len(p.tri) for p in free)
        for part in free:
            fixed.append(decimate(part.soup(), round(budget * len(part.tri) / max(total, 1))))
        soup = Soup.join(fixed)
        soup.pos = (soup.pos - origin) * scale
        out.append(soup)
    if art.clones:
        merged: list[Soup] = []
        for lod in range(LODS):
            pieces = [out[lod]]
            for scale_c, turn, dx, dy in art.clones:
                pieces.append(out[lod].moved(scale_c, math.radians(turn), (dx, dy, 0)))
            merged.append(Soup.join(pieces))
        out = merged
    for soup in out:
        soup.pos[:, 2] -= art.sink
    return out


def atlas_material(path: Path) -> bpy.types.Material:
    """Preview material that shows the atlas with its alpha."""
    material = bpy.data.materials.new("atlas")
    material.use_nodes = True
    nodes = material.node_tree.nodes
    shader = nodes["Principled BSDF"]
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = bpy.data.images.load(str(path))
    material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    material.node_tree.links.new(texture.outputs["Alpha"], shader.inputs["Alpha"])
    shader.inputs["Roughness"].default_value = 0.8
    material.use_backface_culling = False
    return material


def render_preview(objects: list[bpy.types.Object], path: Path) -> None:
    """Render the given objects side by side from eye level for a visual check."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1500
    scene.render.resolution_y = 900
    world = bpy.data.worlds.new("preview")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.6, 0.7, 0.85, 1)
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    scene.collection.objects.link(sun)
    width = 0.0
    height = 0.0
    for obj in objects:
        size = obj.dimensions
        obj.location.x = width + size.x / 2
        width += size.x * 1.1
        height = max(height, size.z)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    reach = max(width, height * 1.7)
    camera.location = Vector((width / 2, -reach * 1.25, min(1.7, height * 0.6)))
    target = Vector((width / 2, 0, height * 0.5))
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.clip_end = 2000
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for extra in (sun, camera):
        bpy.data.objects.remove(extra)


def export_lod(obj: bpy.types.Object, path: Path) -> None:
    """Export one object as GLB without materials (y up)."""
    for other in bpy.context.scene.objects:
        other.select_set(other is obj)
    bpy.context.view_layer.objects.active = obj
    saved = list(obj.data.materials)
    obj.data.materials.clear()
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_materials="NONE",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_animations=False,
    )
    for material in saved:
        obj.data.materials.append(material)


def build_group(group: Group, preview: Path | None) -> list[dict]:
    """Build all arts of one source file and return their manifest entries."""
    if not group.file.exists():
        log.warning("SKIPPED %s: source missing: %s", group.name, group.file)
        return []
    reset_scene()
    parts = import_parts(group)
    atlas, rects = build_atlas(group, parts)
    atlas_files = save_atlas(atlas, OUT / group.name)
    material = atlas_material(OUT / atlas_files[str(ATLAS_PX)])
    opaque = atlas[atlas[..., 3] > 0.5]
    leaf_colour = opaque[:, :3].mean(axis=0) if len(opaque) else np.array([0.3, 0.45, 0.2])
    entries: list[dict] = []
    for art in group.arts:
        if group.kind == "palm":
            soups = build_palm(art, parts, rects)
        else:
            soups = build_generic(group, art, parts)
        directory = OUT / art.name
        directory.mkdir(parents=True, exist_ok=True)
        objects: list[bpy.types.Object] = []
        lods: list[dict] = []
        for lod, soup in enumerate(soups):
            obj = soup_object(f"{art.name}_lod{lod}", soup)
            for polygon in obj.data.polygons:
                polygon.use_smooth = True
            obj.data.materials.append(material)
            export_lod(obj, directory / f"lod{lod}.glb")
            lods.append({"file": f"{art.name}/lod{lod}.glb", "triangles": soup.triangles})
            objects.append(obj)
        top = soups[0].pos
        entry = {
            "name": art.name,
            "species": art.species,
            "title": art.title,
            "height": round(float(top[:, 2].max()), 3),
            "crown": round(float(top[:, 2].max()) * art.crown_at, 3),
            "colour": [round(float(c), 4) for c in leaf_colour],
            "radius": round(float(np.hypot(top[:, 0], top[:, 1]).max()), 3),
            "lods": lods,
            "atlas": atlas_files,
            "alphaTest": 0.5 if any(part.alpha for part in parts) else 0.0,
            "wind": {"sway": art.wind[0], "flutter": art.wind[1]},
            "source": group.source,
            "license": group.license,
            "author": group.author,
        }
        log.info("%s: %s", art.name, [lod["triangles"] for lod in lods])
        entries.append(entry)
        if preview:
            preview.mkdir(parents=True, exist_ok=True)
            render_preview(objects, preview / f"{art.name}.png")
        for obj in objects:
            mesh = obj.data
            bpy.data.objects.remove(obj)
            bpy.data.meshes.remove(mesh)
    return entries


def main() -> int:
    """Build the requested groups and merge their entries into the manifest."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(prog="veg_build", description=__doc__)
    parser.add_argument("--only", help="build only this group")
    parser.add_argument("--preview", type=Path, help="render a check image per art into DIR")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    manifest_path = OUT / "manifest.json"
    known: dict[str, dict] = {}
    if manifest_path.exists():
        for entry in json.loads(manifest_path.read_text(encoding="utf-8")).get("plants", []):
            known[entry["name"]] = entry
    for group in GROUPS:
        if args.only and group.name != args.only:
            continue
        for entry in build_group(group, args.preview):
            known[entry["name"]] = entry
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {"version": 1, "plants": sorted(known.values(), key=lambda e: e["name"])}
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    log.info("wrote %s with %d plants", manifest_path, len(known))
    return 0


if __name__ == "__main__":
    sys.exit(main())
