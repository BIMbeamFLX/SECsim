"""Build the harbour and coast asset group: armour rocks, a tetrapod, yachts, small boats, buoys,
quay props, harbour lights, a lighthouse and gulls.

Run from the repository root:
  blender --background --factory-startup --python tools/blender/asset_harbour_build.py --
      --incoming <folder> --stage <folder> [--only name,name]

<folder> (default assets-incoming) holds the raw downloads: polyhaven/models/<target>/
<asset>_1k.gltf, sketchfab/<name>/model.glb and kenney/watercraft-kit/<file>.glb with
Textures/colormap.png, as listed in the manifest and credit fragments of the group. The
tetrapod takes the concrete texture set of the game (apps/web/public/assets/textures/concrete).
Writes
<stage>/<name>/lod0.glb, lod1.glb (and lod2.glb for armour) plus build.json; the pack step
(tools/blender/asset_harbour_pack.py) compresses them and writes the manifests.
Target frame (glTF, y up): metres; origin at the foot, on the waterline or, for armour that is
turned at random, at the centre; front or bow towards +z.
"""

from __future__ import annotations

import argparse
import colorsys
import json
import logging
import math
import sys
import tempfile
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))

from prop_core import lost_slices  # noqa: E402

LOG = logging.getLogger("asset_harbour_build")
CC0 = "CC0-1.0"
CC_BY = "CC-BY-4.0"
# Built here: own work of the project, under the licence of the project.
OWN = "own"
PH = "polyhaven/models"
SF = "sketchfab"
KENNEY = "kenney/watercraft-kit"
KENNEY_PAGE = "https://kenney.nl/assets/watercraft-kit"
CONCRETE = Path("apps/web/public/assets/textures/concrete")
# An sRGB colour as bytes.
Rgb = tuple[int, int, int]
# Mean albedo of the armour stone, sRGB: dark grey basalt between basalt_rock and coast_rock.
BASALT_SRGB = (74, 70, 64)


@dataclass(frozen=True)
class Spec:
    """Recipe for one asset: source, frame, size, detail levels, textures and credits."""

    name: str
    kind: str
    source: str = ""
    license: str = CC0
    title: str = ""
    author: str = ""
    author_url: str = ""
    page_url: str = ""
    used_as: str = ""
    changes: str = ""
    # Rotation about the vertical axis that turns the front (the bow) towards Blender -Y.
    yaw_deg: float = 0.0
    # Target extent in metres per Blender axis after the rotation; one axis scales uniformly.
    fit_m: dict[str, float] = field(default_factory=dict)
    # foot, waterline or centre.
    origin: str = "foot"
    # Waterline as a share of the height, or None for the widest horizontal cut (buoys).
    origin_height: float | None = 0.0
    triangles: tuple[int, ...] = (600, 120)
    texture_px: int = 1024
    alpha_materials: tuple[str, ...] = ()
    # Hull band (metres above the waterline) that takes the paint of an instance.
    paint: tuple[float, float] | None = None
    glow_materials: tuple[str, ...] = ()
    # Faces whose emission texture is bright glow at night instead (the emission is dropped).
    glow_emission: bool = False
    # Repaint the red of the source as green (starboard marks).
    green: bool = False
    # Rocks: longest extent in metres and the least share of it for the other two extents.
    size_m: float = 0.0
    min_ratio: float = 0.0
    # Built lights: colour of the bands, sRGB.
    colour: tuple[int, int, int] = (0, 0, 0)
    # Coarser levels as a remeshed hull with vertex colours (parts that fall apart decimated).
    proxy: bool = False
    # Drop thin wire-like loose parts that span the model (the grab line of a lifebuoy).
    drop_wires: bool = False


def ph(asset: str, target: str) -> str:
    """Path of a Poly Haven model below the incoming folder (target as in tools/assets)."""
    return f"{PH}/{target}/{asset}_1k.gltf"


def ph_page(asset: str) -> str:
    """Poly Haven page of an asset."""
    return f"https://polyhaven.com/a/{asset}"


ROCK_CHANGES = (
    "Stretched to armour stone proportions, scaled to 2.2 m, decimated to 600, 120 and 40 "
    "triangles, colour, normals and occlusion of the scan baked onto new UVs and toned to dark "
    "basalt."
)
TIER = " Textures also shipped at 512 and 256 px."
SPECS: tuple[Spec, ...] = (
    Spec(
        "rock_a",
        "rock",
        ph("rock_07", "rock_a"),
        title="Rock 07",
        author="Jenelle van Heerden",
        page_url=ph_page("rock_07"),
        used_as="Armour stones on breakwaters and rubble mounds",
        changes=ROCK_CHANGES + TIER,
        origin="centre",
        triangles=(600, 120, 40),
        size_m=2.2,
        min_ratio=0.5,
    ),
    Spec(
        "rock_b",
        "rock",
        ph("rock_09", "rock_b"),
        title="Rock 09",
        author="Jenelle van Heerden",
        page_url=ph_page("rock_09"),
        used_as="Armour stones on breakwaters and rubble mounds",
        changes=ROCK_CHANGES + TIER,
        origin="centre",
        triangles=(600, 120, 40),
        size_m=2.2,
        min_ratio=0.42,
    ),
    Spec(
        "rock_c",
        "rock",
        ph("boulder_01", "rock_c"),
        title="Boulder 01",
        author="Rico Cilliers",
        page_url=ph_page("boulder_01"),
        used_as="Armour stones on breakwaters and rubble mounds",
        changes=ROCK_CHANGES + TIER,
        origin="centre",
        triangles=(600, 120, 40),
        size_m=2.2,
        min_ratio=0.5,
    ),
    Spec(
        "rock_d",
        "rock",
        ph("namaqualand_boulder_05", "rock_d"),
        title="Namaqualand Boulder 05",
        author="Jenelle van Heerden, Dario Barresi",
        page_url=ph_page("namaqualand_boulder_05"),
        used_as="Armour stones on breakwaters and rubble mounds",
        changes=ROCK_CHANGES + TIER,
        origin="centre",
        triangles=(600, 120, 40),
        size_m=2.2,
        min_ratio=0.45,
    ),
    Spec(
        "tetrapod",
        "tetrapod",
        title="Tetrapod armour unit",
        author="SEC Simulator",
        used_as="Concrete armour units on breakwaters",
        changes="Built in Blender; concrete texture (Poly Haven concrete_wall_008) and occlusion "
        "baked." + TIER,
        origin="centre",
        triangles=(400, 100, 40),
        license=OWN,
    ),
    Spec(
        "yacht_cruiser",
        "prop",
        f"{SF}/yacht_cruiser/model.glb",
        license=CC_BY,
        title="Free Low Poly Yacth",
        author="GameAssetsFin",
        author_url="https://sketchfab.com/MarkoJantti",
        page_url="https://sketchfab.com/3d-models/free-low-poly-yacth-fafb7f55aeae460a8dbac92968a9a141",
        used_as="Motor cruisers in the marina",
        changes="Scaled to 10.4 x 3.2 m and raised to 2.95 m, decimated to two LODs, hull "
        "repainted per boat." + TIER,
        yaw_deg=180.0,
        fit_m={"x": 3.2, "y": 10.4, "z": 2.95},
        origin="waterline",
        origin_height=0.1,
        triangles=(2500, 250),
        paint=(0.12, 0.95),
        proxy=True,
    ),
    Spec(
        "yacht_large",
        "prop",
        f"{SF}/yacht_large/model.glb",
        license=CC_BY,
        title="Yacht",
        author="Sergei",
        author_url="https://sketchfab.com/sergeif",
        page_url="https://sketchfab.com/3d-models/yacht-0dd451f295d049cea20c17d3ffa87ee3",
        used_as="Large motor yachts at the harbour quays",
        changes="Scaled to 32 m, decimated to two LODs." + TIER,
        fit_m={"y": 32.0},
        origin="waterline",
        origin_height=0.19,
        triangles=(2500, 500),
        proxy=True,
    ),
    Spec(
        "dinghy",
        "kenney",
        f"{KENNEY}/boat-row-small.glb",
        title="Watercraft Kit: boat-row-small",
        author="Kenney",
        author_url="https://kenney.nl",
        page_url=KENNEY_PAGE,
        used_as="Tenders and rowing dinghies (placeholder)",
        changes="Scaled to 2.6 m, palette baked into vertex colours, second LOD.",
        fit_m={"y": 2.6},
        origin="waterline",
        origin_height=0.22,
        triangles=(170, 70),
    ),
    Spec(
        "motorboat_small",
        "kenney",
        f"{KENNEY}/boat-speed-a.glb",
        title="Watercraft Kit: boat-speed-a",
        author="Kenney",
        author_url="https://kenney.nl",
        page_url=KENNEY_PAGE,
        used_as="Small motor boats (placeholder)",
        changes="Scaled to 4.8 m, palette baked into vertex colours, second LOD.",
        fit_m={"y": 4.8},
        origin="waterline",
        origin_height=0.16,
        triangles=(160, 70),
    ),
    Spec(
        "buoy_light",
        "prop",
        ph("ocean_buoy", "buoy_light"),
        title="Ocean Buoy",
        author="Mateusz Sadek",
        page_url=ph_page("ocean_buoy"),
        used_as="Light buoys off the harbour",
        changes="Decimated to two LODs, lamp glows at night instead of the emission map." + TIER,
        origin="waterline",
        origin_height=None,
        triangles=(600, 120),
        glow_emission=True,
    ),
    Spec(
        "marker_port",
        "prop",
        ph("lateral_sea_marker", "marker"),
        title="Lateral Sea Marker",
        author="James Ray Cock, Kuutti Siitonen",
        page_url=ph_page("lateral_sea_marker"),
        used_as="Red port marks at harbour and marina entrances",
        changes="Scaled to 4.2 m, decimated to two LODs." + TIER,
        fit_m={"z": 4.2},
        origin="waterline",
        origin_height=None,
        triangles=(800, 160),
        proxy=True,
    ),
    Spec(
        "marker_starboard",
        "prop",
        ph("lateral_sea_marker", "marker"),
        title="Lateral Sea Marker",
        author="James Ray Cock, Kuutti Siitonen",
        page_url=ph_page("lateral_sea_marker"),
        used_as="Green starboard marks at harbour and marina entrances",
        changes="Scaled to 4.2 m, repainted green, decimated to two LODs." + TIER,
        fit_m={"z": 4.2},
        origin="waterline",
        origin_height=None,
        triangles=(800, 160),
        green=True,
        proxy=True,
    ),
    Spec(
        "mooring_buoy",
        "mooring",
        title="Mooring buoy",
        author="SEC Simulator",
        used_as="Mooring buoys in the marina",
        changes="Built in Blender.",
        origin="waterline",
        triangles=(96, 40),
        license=OWN,
    ),
    Spec(
        "crate_wood_a",
        "prop",
        ph("wooden_crate_01", "crate_wood_a"),
        title="Wooden Crate 01",
        author="James Ray Cock",
        page_url=ph_page("wooden_crate_01"),
        used_as="Crates on the quays",
        changes="Decimated to two LODs, textures at 512 px." + " Also shipped at 256 px.",
        triangles=(200, 40),
        texture_px=512,
        proxy=True,
    ),
    Spec(
        "crate_wood_b",
        "prop",
        ph("wooden_crate_02", "crate_wood_b"),
        title="Wooden Crate 02",
        author="James Ray Cock, Jurita Burger",
        page_url=ph_page("wooden_crate_02"),
        used_as="Crates on the quays",
        changes="Decimated to two LODs, textures at 512 px." + " Also shipped at 256 px.",
        triangles=(200, 40),
        texture_px=512,
    ),
    Spec(
        "crate_fish",
        "prop",
        ph("plastic_crate_02", "crate_fish"),
        title="Plastic Crate 02",
        author="Fabi_G",
        page_url=ph_page("plastic_crate_02"),
        used_as="Fish crates on the quays",
        changes="Decimated to two LODs, textures at 512 px." + " Also shipped at 256 px.",
        triangles=(250, 50),
        texture_px=512,
        alpha_materials=("plastic_crate_02",),
    ),
    Spec(
        "barrel_plastic",
        "prop",
        ph("Barrel_02", "barrel_plastic"),
        title="Barrel 02",
        author="Jorge Camacho",
        page_url=ph_page("Barrel_02"),
        used_as="Plastic drums on the quays",
        changes="Decimated to two LODs, textures at 512 px." + " Also shipped at 256 px.",
        triangles=(300, 60),
        texture_px=512,
    ),
    Spec(
        "barrel_steel",
        "prop",
        ph("barrel_03", "barrel_steel"),
        title="Barrel 03",
        author="Serhii Khromov",
        page_url=ph_page("barrel_03"),
        used_as="Steel drums on the quays",
        changes="Decimated to two LODs, textures at 512 px." + " Also shipped at 256 px.",
        triangles=(300, 60),
        texture_px=512,
        proxy=True,
    ),
    Spec(
        "lifebuoy_stand",
        "stand",
        ph("lifebuoy", "lifebuoy"),
        title="Lifebuoy",
        author="Hank Kaamura",
        page_url=ph_page("lifebuoy"),
        used_as="Lifebuoys on posts along the quays",
        changes="Decimated, hung on a built post, textures at 512 px. Also shipped at 256 px.",
        triangles=(260, 80),
        texture_px=512,
        drop_wires=True,
    ),
    Spec(
        "harbour_light_red",
        "light",
        title="Harbour light, red",
        author="SEC Simulator",
        used_as="Port-hand light towers on pier heads",
        changes="Built in Blender.",
        triangles=(300, 70),
        colour=(186, 32, 28),
        license=OWN,
    ),
    Spec(
        "harbour_light_green",
        "light",
        title="Harbour light, green",
        author="SEC Simulator",
        used_as="Starboard-hand light towers on pier heads",
        changes="Built in Blender.",
        triangles=(300, 70),
        colour=(22, 122, 58),
        license=OWN,
    ),
    Spec(
        "lighthouse",
        "vcol",
        f"{SF}/lighthouse/model.glb",
        license=CC_BY,
        title="Lighthouse, Low Poly",
        author="FLAREMEDIA",
        author_url="https://sketchfab.com/flaremedia",
        page_url="https://sketchfab.com/3d-models/lighthouse-low-poly-8cbfa6920c8e45a9a9abf37adb74dbf8",
        used_as="Lighthouse on the far eastern cape",
        changes="Scaled to 14 m, materials baked into vertex colours, lantern glows at night, "
        "second LOD.",
        fit_m={"z": 14.0},
        triangles=(1100, 220),
        glow_materials=("Glass",),
    ),
    Spec(
        "gull",
        "gull",
        f"{SF}/gull/model.glb",
        license=CC_BY,
        title="1 seagull",
        author="vicente betoret ferrero",
        author_url="https://sketchfab.com/deathcow",
        page_url="https://sketchfab.com/3d-models/1-seagull-c6017a4c52a544a6a3f8244c80bb9e2c",
        used_as="Gulls over the sea and on the quays",
        changes="Scaled to a 1.4 m wingspan; glide pose with wing-up, wing-down and sitting "
        "poses baked as morph targets; second LOD.",
        origin="centre",
        triangles=(199, 70),
    ),
)


# --- scene and mesh helpers -------------------------------------------------------------------


def reset_scene() -> None:
    """Start from an empty file."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def positions_of(mesh: bpy.types.Mesh) -> np.ndarray:
    """Vertex positions as an (n, 3) array."""
    flat = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get("co", flat)
    return flat.reshape(-1, 3)


def set_positions(mesh: bpy.types.Mesh, points: np.ndarray) -> None:
    """Write vertex positions from an (n, 3) array."""
    mesh.vertices.foreach_set("co", points.astype(np.float32).ravel())
    mesh.update()


def triangle_count(mesh: bpy.types.Mesh) -> int:
    """Number of triangles after triangulation."""
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def mesh_arrays(mesh: bpy.types.Mesh) -> tuple[np.ndarray, np.ndarray]:
    """Vertex positions and triangles (vertex indices) of a mesh."""
    mesh.calc_loop_triangles()
    triangles = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64)
    mesh.loop_triangles.foreach_get("vertices", triangles)
    return positions_of(mesh), triangles.reshape(-1, 3)


def link(obj: bpy.types.Object) -> bpy.types.Object:
    """Put an object into the scene."""
    bpy.context.scene.collection.objects.link(obj)
    return obj


def activate(obj: bpy.types.Object, *others: bpy.types.Object) -> None:
    """Select obj (and others) and make obj the active object."""
    bpy.ops.object.select_all(action="DESELECT")
    for item in (obj, *others):
        item.select_set(True)
    bpy.context.view_layer.objects.active = obj


def import_joined(source: Path) -> bpy.types.Object:
    """Import a glTF file and join all meshes into one object with applied transforms."""
    bpy.ops.import_scene.gltf(filepath=str(source), merge_vertices=True)
    bpy.context.view_layer.update()
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"no mesh in {source}")
    for obj in meshes:
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        obj.data.transform(world)
        if world.determinant() < 0:
            obj.data.flip_normals()
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            bpy.data.objects.remove(obj)
    activate(meshes[0], *meshes[1:])
    if len(meshes) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = "asset"
    LOG.info("%s: %d split vertices welded", source.parent.name, weld(joined, 1e-5))
    return joined


def fresh_mesh(name: str, points: np.ndarray, triangles: np.ndarray) -> bpy.types.Object:
    """Object with a new mesh from positions and triangles: no UVs, no custom normals."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points.tolist(), [], triangles.tolist())
    mesh.validate()
    mesh.update()
    return link(bpy.data.objects.new(name, mesh))


def decimated(obj: bpy.types.Object, target: int, name: str) -> bpy.types.Object:
    """Copy of the object, triangulated and decimated to about target triangles."""
    current = triangle_count(obj.data)
    copy = obj.copy()
    copy.data = obj.data.copy()
    if copy.data.shape_keys:
        copy.shape_key_clear()
    copy.name = name
    link(copy)
    triangulate = copy.modifiers.new("triangulate", "TRIANGULATE")
    triangulate.keep_custom_normals = True
    if current > target * 1.03:
        decimate = copy.modifiers.new("decimate", "DECIMATE")
        decimate.ratio = target / current
        decimate.use_collapse_triangulate = True
    graph = bpy.context.evaluated_depsgraph_get()
    evaluated = copy.evaluated_get(graph)
    mesh = bpy.data.meshes.new_from_object(
        evaluated, preserve_all_data_layers=True, depsgraph=graph
    )
    copy.modifiers.clear()
    if mesh.validate(clean_customdata=False):
        LOG.info("%s: invalid geometry removed after decimation", name)
    copy.data = mesh
    return copy


def make_lod(
    obj: bpy.types.Object,
    target: int,
    name: str,
    reference: tuple[np.ndarray, np.ndarray] | None = None,
    cap: int | None = None,
) -> bpy.types.Object:
    """Decimated copy; adds triangles (up to cap) while a height the reference cuts is lost.

    If even the cap loses a cut, more triangles do not help: the copy at the target wins.
    """
    reference = reference or mesh_arrays(obj.data)
    limit = cap or triangle_count(obj.data)
    first = decimated(obj, min(target, limit), name)
    lost = lost_slices(reference, mesh_arrays(first.data))
    wanted = min(target, limit)
    while lost and wanted < limit:
        wanted = min(limit, int(wanted * 1.25) + 1)
        lod = decimated(obj, wanted, name)
        if not lost_slices(reference, mesh_arrays(lod.data)):
            bpy.data.objects.remove(first)
            LOG.info("%s: %d triangles keep every cut", name, wanted)
            return lod
        bpy.data.objects.remove(lod)
    if lost:
        LOG.warning(
            "%s: cut lost at %s m even with %d triangles, kept %d",
            name,
            lost,
            limit,
            triangle_count(first.data),
        )
    return first


def lod_chain(obj: bpy.types.Object, targets: tuple[int, ...], name: str) -> list[bpy.types.Object]:
    """Levels of detail, each decimated from the one before and at most half its triangles."""
    levels: list[bpy.types.Object] = []
    previous = obj
    for level, target in enumerate(targets):
        cap = None if level == 0 else max(target, triangle_count(previous.data) // 2)
        reference = None if level == 0 else mesh_arrays(previous.data)
        lod = make_lod(previous, target, f"{name}_lod{level}", reference, cap)
        levels.append(lod)
        previous = lod
    return levels


def weld(obj: bpy.types.Object, distance: float = 1e-4) -> int:
    """Merge coincident vertices (scans ship split ones); returns the number removed."""
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    before = len(mesh.verts)
    bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=distance)
    removed = before - len(mesh.verts)
    mesh.to_mesh(obj.data)
    mesh.free()
    obj.data.update()
    return removed


def smooth_all(obj: bpy.types.Object, sharp_deg: float | None = None) -> None:
    """Smooth shading, with sharp edges above sharp_deg if given."""
    mesh = obj.data
    mesh.shade_smooth()
    if sharp_deg is not None:
        mesh.set_sharp_from_angle(angle=math.radians(sharp_deg))


def smart_uv(obj: bpy.types.Object, margin: float = 0.01) -> None:
    """Unwrap with Smart UV Project into the active UV layer."""
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    activate(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=margin)
    bpy.ops.object.mode_set(mode="OBJECT")


def fit_scale(fit: dict[str, float], size: np.ndarray) -> np.ndarray:
    """Scale per axis that brings an object of this size to the fit (one axis: uniform)."""
    axes = {"x": 0, "y": 1, "z": 2}
    if not fit:
        return np.ones(3)
    given = {axes[axis]: target / float(size[axes[axis]]) for axis, target in fit.items()}
    if len(given) == 1:
        return np.full(3, next(iter(given.values())))
    mean = sum(given.values()) / len(given)
    return np.array([given.get(axis, mean) for axis in range(3)])


def widest_height(points: np.ndarray, bins: int = 60) -> float:
    """Height of the widest horizontal cut (the float of a buoy), from the vertices."""
    low = points[:, 2].min()
    high = points[:, 2].max()
    centre = (points[:, :2].min(axis=0) + points[:, :2].max(axis=0)) / 2
    reach = np.hypot(points[:, 0] - centre[0], points[:, 1] - centre[1])
    rows = np.minimum(((points[:, 2] - low) / (high - low) * bins).astype(int), bins - 1)
    best = np.zeros(bins)
    np.maximum.at(best, rows, reach)
    row = int(np.argmax(best))
    return float(low + (row + 0.5) / bins * (high - low))


def place(obj: bpy.types.Object, spec: Spec) -> None:
    """Turn, scale and move the mesh into the target frame."""
    mesh = obj.data
    mesh.transform(Matrix.Rotation(math.radians(spec.yaw_deg), 4, "Z"))
    points = positions_of(mesh)
    low = points.min(axis=0)
    size = points.max(axis=0) - low
    scale = fit_scale(spec.fit_m, size)
    if spec.origin == "centre":
        origin = low + size / 2
    elif spec.origin == "waterline":
        if spec.origin_height is None:
            height = widest_height(points)
        else:
            height = low[2] + size[2] * spec.origin_height
        origin = np.array([low[0] + size[0] / 2, low[1] + size[1] / 2, height])
    else:
        base = points[points[:, 2] <= low[2] + size[2] * 0.05]
        origin = np.array([*(base[:, :2].min(axis=0) + base[:, :2].max(axis=0)) / 2, low[2]])
    move = Matrix.Translation(Vector(-origin))
    mesh.transform(Matrix.Diagonal((*scale, 1.0)) @ move)
    mesh.update()


def set_point_attribute(mesh: bpy.types.Mesh, name: str, values: np.ndarray) -> None:
    """Store one float per vertex under a name the glTF exporter writes out."""
    attribute = mesh.attributes.get(name) or mesh.attributes.new(name, "FLOAT", "POINT")
    attribute.data.foreach_set("value", values.astype(np.float32))


def principled(material: bpy.types.Material | None) -> bpy.types.Node | None:
    """The Principled BSDF node of a material."""
    if not material or not material.node_tree:
        return None
    return next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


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


def image_array(image: bpy.types.Image) -> np.ndarray:
    """Pixels of an image as (height, width, 4), rows bottom-up."""
    width, height = image.size
    flat = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(flat)
    return flat.reshape(height, width, 4)


def sample(pixels: np.ndarray, uv: np.ndarray) -> np.ndarray:
    """Nearest texel of each UV (wrapped), as (n, 4)."""
    height, width = pixels.shape[:2]
    col = np.floor((uv[:, 0] % 1.0) * width).astype(int).clip(0, width - 1)
    row = np.floor((uv[:, 1] % 1.0) * height).astype(int).clip(0, height - 1)
    return pixels[row, col]


def loop_uvs(mesh: bpy.types.Mesh) -> np.ndarray:
    """UV of every loop of the active layer, as (n, 2)."""
    flat = np.empty(len(mesh.loops) * 2, dtype=np.float32)
    mesh.uv_layers.active.data.foreach_get("uv", flat)
    return flat.reshape(-1, 2)


def srgb_to_linear(value: np.ndarray) -> np.ndarray:
    """sRGB transfer, inverse."""
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(value: np.ndarray) -> np.ndarray:
    """sRGB transfer."""
    value = np.clip(value, 0.0, 1.0)
    return np.where(value <= 0.0031308, value * 12.92, 1.055 * value ** (1 / 2.4) - 0.055)


def luminance(linear_rgb: np.ndarray) -> np.ndarray:
    """Relative luminance of linear RGB rows."""
    return linear_rgb[..., 0] * 0.2126 + linear_rgb[..., 1] * 0.7152 + linear_rgb[..., 2] * 0.0722


def save_png(name: str, pixels: np.ndarray, colour: bool, folder: Path) -> bpy.types.Image:
    """Write (h, w, 4) pixels to a PNG in folder and return the loaded image."""
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(name, width, height, alpha=False)
    image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    out = pixels.copy()
    out[:, :, 3] = 1.0
    image.pixels.foreach_set(out.ravel())
    image.filepath_raw = str(folder / f"{name}.png")
    image.file_format = "PNG"
    image.save()
    return image


def flat_material(name: str, roughness: float = 0.7) -> bpy.types.Material:
    """Plain material that takes its colour from the vertex colour layer Col."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    node = principled(material)
    node.inputs["Roughness"].default_value = roughness
    attribute = material.node_tree.nodes.new("ShaderNodeVertexColor")
    attribute.layer_name = "Col"
    material.node_tree.links.new(attribute.outputs["Color"], node.inputs["Base Color"])
    return material


def baked_material(
    name: str, base: bpy.types.Image, normal: bpy.types.Image | None, roughness: float
) -> bpy.types.Material:
    """Material with a base colour texture, an optional normal map and a fixed roughness."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    tree = material.node_tree
    node = principled(material)
    node.inputs["Roughness"].default_value = roughness
    node.inputs["Metallic"].default_value = 0.0
    base_node = tree.nodes.new("ShaderNodeTexImage")
    base_node.image = base
    tree.links.new(base_node.outputs["Color"], node.inputs["Base Color"])
    if normal is not None:
        normal_node = tree.nodes.new("ShaderNodeTexImage")
        normal_node.image = normal
        bump = tree.nodes.new("ShaderNodeNormalMap")
        tree.links.new(normal_node.outputs["Color"], bump.inputs["Color"])
        tree.links.new(bump.outputs["Normal"], node.inputs["Normal"])
    return material


def single_material(obj: bpy.types.Object, material: bpy.types.Material) -> None:
    """Give every face the same material."""
    mesh = obj.data
    mesh.polygons.foreach_set("material_index", np.zeros(len(mesh.polygons), dtype=np.int32))
    mesh.materials.clear()
    mesh.materials.append(material)
    mesh.update()


def corner_colours(obj: bpy.types.Object, colours: np.ndarray) -> None:
    """Write linear RGBA per loop into the colour layer Col and make it the active one."""
    mesh = obj.data
    layer = mesh.color_attributes.get("Col") or mesh.color_attributes.new(
        "Col", "FLOAT_COLOR", "CORNER"
    )
    layer.data.foreach_set("color", colours.astype(np.float32).ravel())
    mesh.color_attributes.active_color = layer
    mesh.color_attributes.render_color_index = mesh.color_attributes.find("Col")


def limit_textures(obj: bpy.types.Object, limit: int) -> None:
    """Scale the images of the object's materials down to the limit."""
    for slot in obj.material_slots:
        if not slot.material or not slot.material.node_tree:
            continue
        for node in slot.material.node_tree.nodes:
            if node.type != "TEX_IMAGE" or not node.image:
                continue
            width, height = node.image.size
            longest = max(width, height)
            if longest > limit:
                factor = limit / longest
                node.image.scale(max(1, round(width * factor)), max(1, round(height * factor)))


def copyright_text(spec: Spec) -> str:
    """Licence note for asset.copyright."""
    if spec.license == OWN:
        return f"{spec.title}, own work of the SEC Simulator project"
    who = f"{spec.title} by {spec.author}" if spec.author else spec.title
    parts = [who, spec.license, spec.page_url]
    return ", ".join(part for part in parts if part) + "; modified for SEC Simulator"


def export(
    obj: bpy.types.Object,
    path: Path,
    spec: Spec,
    with_images: bool,
    vertex_colours: bool = False,
    morph: bool = False,
) -> None:
    """Write one object as binary glTF."""
    activate(obj)
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_normals=True,
        export_tangents=False,
        export_attributes=True,
        export_materials="EXPORT",
        export_image_format="AUTO" if with_images else "NONE",
        export_vertex_color="ACTIVE" if vertex_colours else "NONE",
        export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=vertex_colours,
        export_animations=False,
        export_skins=False,
        export_morph=morph,
        export_morph_normal=morph,
        export_morph_tangent=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_copyright=copyright_text(spec),
    )


def to_web(point: np.ndarray | list[float]) -> list[float]:
    """Blender (x, y, z up) to glTF (x, y up, z) coordinates, rounded to millimetres."""
    return [round(float(point[0]), 3), round(float(point[2]), 3), round(float(-point[1]), 3)]


class Record:
    """What the build writes to build.json next to the levels."""

    def __init__(self, spec: Spec, target: Path) -> None:
        self.spec = spec
        self.target = target
        self.data: dict[str, object] = {
            "name": spec.name,
            "kind": spec.kind,
            "title": spec.title,
            "author": spec.author,
            "author_url": spec.author_url,
            "source": spec.page_url,
            "license": spec.license,
            "used_as": spec.used_as,
            "changes": spec.changes,
            "origin": spec.origin,
            "triangles": {},
            "alpha_materials": list(spec.alpha_materials),
            "vertex_colours": False,
            "glow": False,
            "light": None,
            "paint": None,
            "morph_targets": [],
            "texture_px": spec.texture_px,
            "built_with": f"Blender {bpy.app.version_string}",
        }

    def frame(self, obj: bpy.types.Object) -> None:
        """Size, bounds and apex of the finest level."""
        points = positions_of(obj.data)
        low = points.min(axis=0)
        high = points.max(axis=0)
        apex = points[int(np.argmax(points[:, 2]))]
        self.data["size_m"] = {
            "x": round(float(high[0] - low[0]), 3),
            "y": round(float(high[2] - low[2]), 3),
            "z": round(float(high[1] - low[1]), 3),
        }
        self.data["bounds"] = {
            "min": [round(float(low[0]), 3), round(float(low[2]), 3), round(float(-high[1]), 3)],
            "max": [round(float(high[0]), 3), round(float(high[2]), 3), round(float(-low[1]), 3)],
        }
        self.data["apex"] = to_web(apex)
        self.data["materials"] = [s.material.name for s in obj.material_slots if s.material]

    def level(self, level: int, obj: bpy.types.Object, **flags: bool) -> None:
        """Export one level and note its triangles."""
        name = f"lod{level}.glb"
        export(obj, self.target / name, self.spec, **flags)
        self.data["triangles"][f"lod{level}"] = triangle_count(obj.data)  # type: ignore[index]

    def write(self) -> None:
        """Write build.json."""
        path = self.target / "build.json"
        path.write_text(json.dumps(self.data, indent=1) + "\n", encoding="utf-8")
        LOG.info(
            "%s: size %s, triangles %s",
            self.spec.name,
            self.data.get("size_m"),
            self.data["triangles"],
        )


# --- glow, paint and colour edits -------------------------------------------------------------


def mark_glow_materials(obj: bpy.types.Object, names: tuple[str, ...]) -> np.ndarray | None:
    """_GLOW = 1 on vertices of faces with these materials; returns the centre of them."""
    mesh = obj.data
    slots = [slot.material.name if slot.material else "" for slot in obj.material_slots]
    glow = np.zeros(len(mesh.vertices), dtype=np.float32)
    for polygon in mesh.polygons:
        if slots[polygon.material_index] in names:
            glow[list(polygon.vertices)] = 1.0
    if not glow.any():
        raise RuntimeError(f"no faces use {names}")
    set_point_attribute(mesh, "_GLOW", glow)
    points = positions_of(mesh)[glow > 0.5]
    return (points.min(axis=0) + points.max(axis=0)) / 2


def mark_glow_emission(obj: bpy.types.Object) -> np.ndarray | None:
    """_GLOW = 1 where the emission texture is bright; the emission itself is removed."""
    mesh = obj.data
    node = principled(obj.material_slots[0].material)
    emission = image_behind(node.inputs["Emission Color"]) if node else None
    if emission is None:
        return None
    pixels = image_array(emission)
    uvs = loop_uvs(mesh)
    glow = np.zeros(len(mesh.vertices), dtype=np.float32)
    for polygon in mesh.polygons:
        span = slice(polygon.loop_start, polygon.loop_start + polygon.loop_total)
        centre = uvs[span].mean(axis=0, keepdims=True)
        texel = sample(pixels, np.concatenate([uvs[span], centre]))
        if texel[:, :3].max(axis=1).mean() > 0.35:
            glow[list(polygon.vertices)] = 1.0
    for link_ in list(node.inputs["Emission Color"].links):
        node.id_data.links.remove(link_)
    node.inputs["Emission Strength"].default_value = 0.0
    if not glow.any():
        return None
    set_point_attribute(mesh, "_GLOW", glow)
    points = positions_of(mesh)[glow > 0.5]
    return (points.min(axis=0) + points.max(axis=0)) / 2


def repaint_green(obj: bpy.types.Object) -> int:
    """Turn the saturated red of the base colour texture into navigation green."""
    node = principled(obj.material_slots[0].material)
    image = image_behind(node.inputs["Base Color"]) if node else None
    if image is None:
        raise RuntimeError("no base colour texture to repaint")
    copy = image.copy()
    copy.name = f"{image.name}_green"
    pixels = image_array(copy)
    flat = pixels.reshape(-1, 4)
    changed = 0
    for index in range(len(flat)):
        r, g, b = flat[index, :3]
        hue, sat, val = colorsys.rgb_to_hsv(r, g, b)
        if sat > 0.3 and (hue < 0.07 or hue > 0.93):
            flat[index, :3] = colorsys.hsv_to_rgb(0.37, min(1.0, sat * 0.95), val * 0.72)
            changed += 1
    copy.pixels.foreach_set(flat.ravel())
    copy.update()
    for slot in obj.material_slots:
        for item in slot.material.node_tree.nodes:
            if item.type == "TEX_IMAGE" and item.image == image:
                item.image = copy
    return changed


def outermost(points: np.ndarray, across: int, along: int, cells: tuple[int, int]) -> np.ndarray:
    """True for points that lie on the outside along `across`, per cell of (along, height)."""
    low = points.min(axis=0)
    size = np.maximum(points.max(axis=0) - low, 1e-6)
    col = np.minimum(
        ((points[:, along] - low[along]) / size[along] * cells[0]).astype(int), cells[0] - 1
    )
    row = np.minimum(((points[:, 2] - low[2]) / size[2] * cells[1]).astype(int), cells[1] - 1)
    key = col * cells[1] + row
    reach = np.abs(points[:, across])
    best = np.zeros(cells[0] * cells[1])
    np.maximum.at(best, key, reach)
    return reach >= best[key] * 0.9 - 0.02


def mark_paint(obj: bpy.types.Object, band: tuple[float, float]) -> float:
    """_PAINT = 1 on the outer hull skin inside the band; returns the band's mean luminance."""
    mesh = obj.data
    points = positions_of(mesh)
    normals = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get("normal", normals)
    normals = normals.reshape(-1, 3)
    inside = (points[:, 2] >= band[0]) & (points[:, 2] <= band[1])
    paint = np.zeros(len(points), dtype=np.float32)
    if inside.any():
        part = points[inside]
        side = outermost(part, 0, 1, (48, 10)) & (normals[inside, 0] * np.sign(part[:, 0]) > 0.15)
        end = outermost(part, 1, 0, (16, 10)) & (normals[inside, 1] * np.sign(part[:, 1]) > 0.5)
        paint[np.flatnonzero(inside)[side | end]] = 1.0
    set_point_attribute(mesh, "_PAINT", paint)
    node = principled(obj.material_slots[0].material)
    image = image_behind(node.inputs["Base Color"]) if node else None
    if image is None or not paint.any():
        return 0.6
    loops = np.empty(len(mesh.loops), dtype=np.int64)
    mesh.loops.foreach_get("vertex_index", loops)
    painted = paint[loops] > 0.5
    texels = sample(image_array(image), loop_uvs(mesh)[painted])
    return float(luminance(srgb_to_linear(texels[:, :3])).mean())


# --- baking -----------------------------------------------------------------------------------


def use_cycles(samples: int) -> None:
    """Cycles on the CPU for baking."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.render.bake.margin = 6


def bake_into(
    low: bpy.types.Object,
    high: bpy.types.Object | None,
    kind: str,
    px: int,
    colour: bool,
    extrusion: float = 0.05,
    reach: float = 0.2,
) -> np.ndarray:
    """Bake one pass of high (or low itself) into a new image on low; returns its pixels."""
    image = bpy.data.images.new(f"bake_{kind}", px, px, alpha=False)
    image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    material = low.material_slots[0].material
    node = material.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    material.node_tree.nodes.active = node
    if high is not None:
        activate(low, high)
    else:
        activate(low)
    options: dict[str, object] = {"type": kind, "margin": 6, "use_clear": True}
    if kind == "DIFFUSE":
        options["pass_filter"] = {"COLOR"}
    if kind == "NORMAL":
        options["normal_space"] = "TANGENT"
    if high is not None:
        options.update(
            use_selected_to_active=True, cage_extrusion=extrusion, max_ray_distance=reach
        )
    bpy.ops.object.bake(**options)
    pixels = image_array(image).copy()
    material.node_tree.nodes.remove(node)
    bpy.data.images.remove(image)
    return pixels


def bake_material_slot(obj: bpy.types.Object) -> None:
    """A single plain material on obj, the target of the bakes."""
    material = bpy.data.materials.new("bake_target")
    material.use_nodes = True
    single_material(obj, material)


def tone_basalt(colour: np.ndarray, occlusion: np.ndarray) -> np.ndarray:
    """Tone a baked colour to dark basalt, keep its contrast and a little of its hue."""
    linear = srgb_to_linear(colour[:, :, :3])
    lum = luminance(linear)
    mean = float(np.median(lum))
    target = srgb_to_linear(np.array(BASALT_SRGB) / 255.0)
    detail = (lum / max(mean, 1e-4)) ** 0.85
    hue = linear / np.maximum(lum[..., None], 1e-4)
    hue = 1.0 + (hue - 1.0) * 0.1
    ao = 0.5 + 0.5 * occlusion[:, :, :1]
    toned = target[None, None, :] * detail[..., None] * hue * ao
    out = colour.copy()
    out[:, :, :3] = linear_to_srgb(toned)
    return out


def scan_to_lods(
    high: bpy.types.Object,
    spec: Spec,
    folder: Path,
    extrusion: float,
    reach: float,
    tone: Callable[[np.ndarray, np.ndarray], np.ndarray],
) -> list[bpy.types.Object]:
    """Decimated levels of a dense mesh with colour, normals and occlusion baked onto lod0."""
    rough = decimated(high, spec.triangles[0], "tmp")
    points, triangles = mesh_arrays(rough.data)
    bpy.data.objects.remove(rough)
    lod0 = fresh_mesh(f"{spec.name}_lod0", points, triangles)
    smooth_all(lod0)
    smart_uv(lod0)
    bake_material_slot(lod0)
    use_cycles(4)
    colour = bake_into(lod0, high, "DIFFUSE", spec.texture_px, True, extrusion, reach)
    normal = bake_into(lod0, high, "NORMAL", spec.texture_px, False, extrusion, reach)
    use_cycles(48)
    occlusion = bake_into(lod0, high, "AO", spec.texture_px, False, extrusion, reach)
    base = tone(colour, occlusion)
    material = baked_material(
        f"{spec.name}",
        save_png(f"{spec.name}_base", base, True, folder),
        save_png(f"{spec.name}_normal", normal, False, folder),
        roughness=0.88,
    )
    single_material(lod0, material)
    levels = [lod0]
    for level, target in enumerate(spec.triangles[1:], start=1):
        lod = decimated(lod0, target, f"{spec.name}_lod{level}")
        levels.append(lod)
    return levels


# --- coarse levels ----------------------------------------------------------------------------


def drop_wire_parts(obj: bpy.types.Object) -> int:
    """Delete loose parts that span most of the model but have little surface; returns faces."""
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    mesh.verts.ensure_lookup_table()
    points = np.array([v.co[:] for v in mesh.verts])
    extent = float((points.max(axis=0) - points.min(axis=0)).max())
    seen: set[int] = set()
    doomed: list[bmesh.types.BMFace] = []
    for start in mesh.verts:
        if start.index in seen:
            continue
        seen.add(start.index)
        stack = [start]
        island = []
        while stack:
            vert = stack.pop()
            island.append(vert)
            for edge in vert.link_edges:
                other = edge.other_vert(vert)
                if other.index not in seen:
                    seen.add(other.index)
                    stack.append(other)
        faces = {face for vert in island for face in vert.link_faces}
        co = np.array([v.co[:] for v in island])
        span = float((co.max(axis=0) - co.min(axis=0)).max())
        area = sum(face.calc_area() for face in faces)
        if span > 0.5 * extent and area < 0.3 * span * span:
            doomed.extend(faces)
    removed = len(doomed)
    bmesh.ops.delete(mesh, geom=doomed, context="FACES")
    mesh.to_mesh(obj.data)
    mesh.free()
    obj.data.update()
    return removed


def barycentric(point: np.ndarray, a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    """Barycentric weights of a point (projected) in a triangle."""
    v0, v1, v2 = b - a, c - a, point - a
    d00, d01, d11 = v0 @ v0, v0 @ v1, v1 @ v1
    d20, d21 = v2 @ v0, v2 @ v1
    denom = d00 * d11 - d01 * d01
    if abs(denom) < 1e-12:
        return np.array([1.0, 0.0, 0.0])
    v = (d11 * d20 - d01 * d21) / denom
    w = (d00 * d21 - d01 * d20) / denom
    weights = np.clip(np.array([1.0 - v - w, v, w]), 0.0, 1.0)
    return weights / max(weights.sum(), 1e-9)


def proxy_lod(
    fine: bpy.types.Object, target: int, name: str, material_name: str
) -> bpy.types.Object:
    """Coarse level from a voxel hull of fine: decimated, coloured from fine's texture.

    Decimating models built from many thin shells (hulls, buoy cages, crates) tears them
    apart; the hull of their volume decimates cleanly. Colour, _PAINT and _GLOW come from the
    nearest point of fine.
    """
    copy = fine.copy()
    copy.data = fine.data.copy()
    link(copy)
    points = positions_of(copy.data)
    remesh = copy.modifiers.new("remesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = float((points.max(axis=0) - points.min(axis=0)).max()) / 64
    graph = bpy.context.evaluated_depsgraph_get()
    dense = bpy.data.meshes.new_from_object(copy.evaluated_get(graph), depsgraph=graph)
    copy.modifiers.clear()
    copy.data = dense
    rough = decimated(copy, target, "proxy_tmp")
    bpy.data.objects.remove(copy)
    coarse_points, triangles = mesh_arrays(rough.data)
    bpy.data.objects.remove(rough)
    lod = fresh_mesh(name, coarse_points, triangles)
    mesh = fine.data
    mesh.calc_loop_triangles()
    tri_verts = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64)
    mesh.loop_triangles.foreach_get("vertices", tri_verts)
    tri_verts = tri_verts.reshape(-1, 3)
    tri_loops = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64)
    mesh.loop_triangles.foreach_get("loops", tri_loops)
    tri_loops = tri_loops.reshape(-1, 3)
    fine_points = positions_of(mesh)
    tree = BVHTree.FromPolygons([Vector(p) for p in fine_points], tri_verts.tolist())
    node = principled(fine.material_slots[0].material)
    image = image_behind(node.inputs["Base Color"]) if node else None
    pixels = None
    if image is not None:
        # Box filter by 8 in numpy: Image.copy() would reload an edited image from its file.
        full = image_array(image)
        rows, cols = full.shape[0] // 8 * 8, full.shape[1] // 8 * 8
        pixels = full[:rows, :cols].reshape(rows // 8, 8, cols // 8, 8, 4).mean(axis=(1, 3))
    uvs = loop_uvs(mesh) if mesh.uv_layers else None
    point_attributes = {
        key: np.zeros(len(mesh.vertices), dtype=np.float32)
        for key in ("_PAINT", "_GLOW")
        if key in mesh.attributes
    }
    for key, values in point_attributes.items():
        mesh.attributes[key].data.foreach_get("value", values)
    colours = np.ones((len(coarse_points), 3), dtype=np.float32)
    moved = {key: np.zeros(len(coarse_points), dtype=np.float32) for key in point_attributes}
    for index, co in enumerate(coarse_points):
        _, _, face, _ = tree.find_nearest(Vector(co))
        if face is None:
            continue
        a, b, c = tri_verts[face]
        weights = barycentric(np.asarray(co), fine_points[a], fine_points[b], fine_points[c])
        if pixels is not None and uvs is not None:
            uv = weights @ uvs[tri_loops[face]]
            colours[index] = srgb_to_linear(sample(pixels, uv[None, :])[0, :3])
        for key, values in point_attributes.items():
            moved[key][index] = float(weights @ values[[a, b, c]])
    loops = np.empty(len(lod.data.loops), dtype=np.int64)
    lod.data.loops.foreach_get("vertex_index", loops)
    corner = np.ones((len(loops), 4), dtype=np.float32)
    corner[:, :3] = colours[loops]
    corner_colours(lod, corner)
    for key, values in moved.items():
        set_point_attribute(lod.data, key, (values > 0.5).astype(np.float32))
    single_material(lod, flat_material(material_name, 0.6))
    smooth_all(lod, 55.0)
    return lod


def levels_of(obj: bpy.types.Object, spec: Spec, record: Record) -> list[bpy.types.Object]:
    """Level 0 decimated; coarser levels decimated from it or, with proxy, rebuilt as hulls."""
    if not spec.proxy:
        return lod_chain(obj, spec.triangles, spec.name)
    levels = lod_chain(obj, spec.triangles[:1], spec.name)
    for level, target in enumerate(spec.triangles[1:], start=1):
        levels.append(proxy_lod(levels[0], target, f"{spec.name}_lod{level}", f"{spec.name}_far"))
    record.data["far_material"] = f"{spec.name}_far"
    return levels


# --- builders ---------------------------------------------------------------------------------


def build_rock(spec: Spec, incoming: Path, record: Record, folder: Path) -> None:
    """Armour stone from a scan: armour proportions, 2.2 m, baked levels."""
    high = import_joined(incoming / spec.source)
    LOG.info("%s: %d more vertices welded", spec.name, weld(high, 1e-4))
    points = positions_of(high.data)
    low = points.min(axis=0)
    size = points.max(axis=0) - low
    longest = float(size.max())
    stretch = np.maximum(size, longest * spec.min_ratio) / size
    scale = stretch * spec.size_m / longest
    move = Matrix.Translation(Vector(-(low + size / 2)))
    high.data.transform(Matrix.Diagonal((*scale, 1.0)) @ move)
    high.data.update()
    levels = scan_to_lods(high, spec, folder, 0.06, 0.25, tone_basalt)
    record.frame(levels[0])
    for level, lod in enumerate(levels):
        record.level(level, lod, with_images=level == 0)


def leg_mesh(direction: Vector, segments: int) -> bmesh.types.BMesh:
    """One tetrapod leg: a frustum from inside the centre out to a chamfered tip."""
    mesh = bmesh.new()
    start, end = -0.15, 1.22
    radius_in, radius_out = 0.44, 0.255
    bmesh.ops.create_cone(
        mesh,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius_in + (radius_in - radius_out) * 0.15 / (end - start),
        radius2=radius_out,
        depth=end - start,
    )
    tip = [
        edge for edge in mesh.edges if all(v.co.z > (end - start) / 2 - 1e-4 for v in edge.verts)
    ]
    bmesh.ops.bevel(mesh, geom=tip, offset=0.06, segments=3, affect="EDGES", profile=0.5)
    rotation = Vector((0, 0, 1)).rotation_difference(direction).to_matrix().to_4x4()
    bmesh.ops.transform(
        mesh,
        matrix=rotation @ Matrix.Translation((0, 0, start + (end - start) / 2)),
        verts=mesh.verts,
    )
    return mesh


def concrete_material(texture_dir: Path) -> bpy.types.Material:
    """Box-projected concrete with a bump from its colour and a darker mottle."""
    material = bpy.data.materials.new("concrete_source")
    material.use_nodes = True
    tree = material.node_tree
    node = principled(material)
    coords = tree.nodes.new("ShaderNodeTexCoord")
    mapping = tree.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1 / 2.7, 1 / 2.7, 1 / 2.7)
    tree.links.new(coords.outputs["Object"], mapping.inputs["Vector"])
    image = tree.nodes.new("ShaderNodeTexImage")
    image.image = bpy.data.images.load(str(texture_dir / "diff_1024.jpg"))
    image.projection = "BOX"
    image.projection_blend = 0.25
    tree.links.new(mapping.outputs["Vector"], image.inputs["Vector"])
    noise = tree.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 1.6
    noise.inputs["Detail"].default_value = 4.0
    tree.links.new(coords.outputs["Object"], noise.inputs["Vector"])
    ramp = tree.nodes.new("ShaderNodeMapRange")
    ramp.inputs["From Min"].default_value = 0.35
    ramp.inputs["From Max"].default_value = 0.7
    ramp.inputs["To Min"].default_value = 0.78
    ramp.inputs["To Max"].default_value = 1.06
    tree.links.new(noise.outputs["Fac"], ramp.inputs["Value"])
    mix = tree.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    tree.links.new(image.outputs["Color"], mix.inputs["A"])
    tree.links.new(ramp.outputs["Result"], mix.inputs["B"])
    tree.links.new(mix.outputs["Result"], node.inputs["Base Color"])
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    bump.inputs["Distance"].default_value = 0.004
    tree.links.new(image.outputs["Color"], bump.inputs["Height"])
    tree.links.new(bump.outputs["Normal"], node.inputs["Normal"])
    return material


# Sea-weathered concrete: share of the khaki texture's hue kept, brightness, cool cast.
CONCRETE_HUE = 0.3
CONCRETE_GAIN = 0.8
CONCRETE_CAST = np.array([0.96, 1.0, 1.05])


def tone_concrete(colour: np.ndarray, occlusion: np.ndarray) -> np.ndarray:
    """Concrete colour with occlusion, weathered towards a darker, cooler grey."""
    linear = srgb_to_linear(colour[:, :, :3])
    grey = luminance(linear)[..., None]
    weathered = (grey + (linear - grey) * CONCRETE_HUE) * CONCRETE_GAIN * CONCRETE_CAST
    out = colour.copy()
    out[:, :, :3] = linear_to_srgb(weathered * (0.45 + 0.55 * occlusion[:, :, :1]))
    return out


def build_tetrapod(spec: Spec, root: Path, record: Record, folder: Path) -> None:
    """Four-legged armour unit, 2.4 m across: union of four legs, smoothed, baked levels."""
    directions = [
        Vector((0.0, 0.0, 1.0)),
        Vector((0.9428, 0.0, -0.3333)),
        Vector((-0.4714, 0.8165, -0.3333)),
        Vector((-0.4714, -0.8165, -0.3333)),
    ]
    joined = bmesh.new()
    for direction in directions:
        leg = leg_mesh(direction, 48)
        scratch = bpy.data.meshes.new("leg")
        leg.to_mesh(scratch)
        leg.free()
        joined.from_mesh(scratch)
        bpy.data.meshes.remove(scratch)
    mesh = bpy.data.meshes.new("tetrapod_high")
    joined.to_mesh(mesh)
    joined.free()
    high = link(bpy.data.objects.new("tetrapod_high", mesh))
    remesh = high.modifiers.new("remesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = 0.018
    smooth = high.modifiers.new("smooth", "CORRECTIVE_SMOOTH")
    smooth.factor = 0.5
    smooth.iterations = 12
    smooth.use_only_smooth = True
    graph = bpy.context.evaluated_depsgraph_get()
    dense = bpy.data.meshes.new_from_object(high.evaluated_get(graph), depsgraph=graph)
    high.modifiers.clear()
    high.data = dense
    smooth_all(high)
    single_material(high, concrete_material(root / CONCRETE))
    points = positions_of(high.data)
    centre = (points.min(axis=0) + points.max(axis=0)) / 2
    high.data.transform(Matrix.Translation(Vector(-centre)))
    LOG.info("tetrapod: dense mesh %d triangles", triangle_count(high.data))
    levels = scan_to_lods(high, spec, folder, 0.03, 0.12, tone_concrete)
    record.frame(levels[0])
    for level, lod in enumerate(levels):
        record.level(level, lod, with_images=level == 0)


def build_prop(spec: Spec, incoming: Path, record: Record) -> None:
    """Textured prop from Poly Haven or Sketchfab: frame, glow, paint and two levels."""
    obj = import_joined(incoming / spec.source)
    place(obj, spec)
    light = None
    if spec.glow_materials:
        light = mark_glow_materials(obj, spec.glow_materials)
    if spec.glow_emission:
        light = mark_glow_emission(obj)
    if spec.green:
        LOG.info("%s: %d texels repainted green", spec.name, repaint_green(obj))
    if spec.paint:
        luminance_ = mark_paint(obj, spec.paint)
        record.data["paint"] = {"luminance": round(luminance_, 3)}
    limit_textures(obj, spec.texture_px)
    record.frame(obj)
    record.data["glow"] = light is not None
    record.data["light"] = to_web(light) if light is not None else None
    for level, lod in enumerate(levels_of(obj, spec, record)):
        far = spec.proxy and level > 0
        record.level(level, lod, with_images=level == 0, vertex_colours=far)


def drop_uvs(obj: bpy.types.Object, keep: int = 0) -> None:
    """Remove all UV layers, or all but the first `keep`."""
    layers = obj.data.uv_layers
    while len(layers) > keep:
        layers.remove(layers[len(layers) - 1])


def palette_to_vertex_colours(obj: bpy.types.Object, material_name: str) -> None:
    """Sample the base colour texture (a palette) per corner into Col; one flat material."""
    mesh = obj.data
    colours = np.ones((len(mesh.loops), 4), dtype=np.float32)
    uvs = loop_uvs(mesh) if mesh.uv_layers else None
    for polygon in mesh.polygons:
        slot = obj.material_slots[polygon.material_index].material
        node = principled(slot)
        span = slice(polygon.loop_start, polygon.loop_start + polygon.loop_total)
        image = image_behind(node.inputs["Base Color"]) if node else None
        if image is not None and uvs is not None:
            pixels = image_cache(image)
            centre = uvs[span].mean(axis=0, keepdims=True)
            texel = sample(pixels, centre)[0]
            colours[span, :3] = srgb_to_linear(texel[:3])
        elif node is not None:
            colours[span, :3] = node.inputs["Base Color"].default_value[:3]
    corner_colours(obj, colours)
    single_material(obj, flat_material(material_name, 0.55))
    drop_uvs(obj)


_IMAGES: dict[str, np.ndarray] = {}


def image_cache(image: bpy.types.Image) -> np.ndarray:
    """Pixels of an image, read once."""
    if image.name not in _IMAGES:
        _IMAGES[image.name] = image_array(image)
    return _IMAGES[image.name]


def build_vertex_coloured(spec: Spec, incoming: Path, record: Record) -> None:
    """Flat-coloured model (Kenney kit, lighthouse): colours into vertices, two levels."""
    _IMAGES.clear()
    obj = import_joined(incoming / spec.source)
    place(obj, spec)
    light = mark_glow_materials(obj, spec.glow_materials) if spec.glow_materials else None
    palette_to_vertex_colours(obj, spec.name)
    if light is not None:
        glow = np.empty(len(obj.data.vertices), dtype=np.float32)
        obj.data.attributes["_GLOW"].data.foreach_get("value", glow)
        loops = np.empty(len(obj.data.loops), dtype=np.int64)
        obj.data.loops.foreach_get("vertex_index", loops)
        colours = np.empty(len(obj.data.loops) * 4, dtype=np.float32)
        obj.data.color_attributes["Col"].data.foreach_get("color", colours)
        colours = colours.reshape(-1, 4)
        colours[glow[loops] > 0.5, :3] = (0.62, 0.66, 0.68)
        corner_colours(obj, colours)
    record.frame(obj)
    record.data["vertex_colours"] = True
    record.data["glow"] = light is not None
    record.data["light"] = to_web(light) if light is not None else None
    record.data["texture_px"] = 0
    for level, lod in enumerate(lod_chain(obj, spec.triangles, spec.name)):
        record.level(level, lod, with_images=False, vertex_colours=True)


class Shape:
    """Faces with a colour and a glow flag, turned into a mesh with corner colours."""

    def __init__(self) -> None:
        self.points: list[tuple[float, float, float]] = []
        self.faces: list[list[int]] = []
        self.colours: list[tuple[float, float, float]] = []
        self.glow: list[bool] = []

    def ring(
        self,
        radius: float,
        z: float,
        sides: int,
        turn: float = 0.0,
        centre: tuple[float, float] = (0.0, 0.0),
    ) -> list[int]:
        """Add a horizontal ring of points; returns their indices."""
        first = len(self.points)
        for k in range(sides):
            angle = turn + 2 * math.pi * k / sides
            self.points.append(
                (centre[0] + radius * math.cos(angle), centre[1] + radius * math.sin(angle), z)
            )
        return list(range(first, first + sides))

    def box(
        self, low: tuple[float, float, float], high: tuple[float, float, float], colour: Rgb
    ) -> None:
        """Axis-aligned box with outward faces."""
        first = len(self.points)
        for z in (low[2], high[2]):
            for x, y in (
                (low[0], low[1]),
                (high[0], low[1]),
                (high[0], high[1]),
                (low[0], high[1]),
            ):
                self.points.append((x, y, z))
        a = first
        for face in (
            [a, a + 3, a + 2, a + 1],
            [a + 4, a + 5, a + 6, a + 7],
            [a, a + 1, a + 5, a + 4],
            [a + 1, a + 2, a + 6, a + 5],
            [a + 2, a + 3, a + 7, a + 6],
            [a + 3, a, a + 4, a + 7],
        ):
            self.faces.append(face)
            self.colours.append(colour)
            self.glow.append(False)

    def band(self, lower: list[int], upper: list[int], colour: Rgb, glow: bool = False) -> None:
        """Quads between two rings."""
        sides = len(lower)
        for k in range(sides):
            n = (k + 1) % sides
            self.faces.append([lower[k], lower[n], upper[n], upper[k]])
            self.colours.append(colour)
            self.glow.append(glow)

    def cap(self, ring: list[int], colour: Rgb, up: bool) -> None:
        """Polygon over a ring, facing up or down."""
        self.faces.append(list(ring) if up else list(reversed(ring)))
        self.colours.append(colour)
        self.glow.append(False)

    def solid(
        self,
        profile: list[tuple[float, float]],
        sides: int,
        colour: Rgb,
        glow: bool = False,
        top: bool = True,
        bottom: bool = False,
        turn: float = 0.0,
        centre: tuple[float, float] = (0.0, 0.0),
    ) -> None:
        """Body of revolution through (radius, z) pairs, separate points, optional caps."""
        rings = [self.ring(radius, z, sides, turn, centre) for radius, z in profile]
        for lower, upper in zip(rings, rings[1:], strict=False):
            self.band(lower, upper, colour, glow)
        if top:
            self.cap(rings[-1], colour, True)
        if bottom:
            self.cap(rings[0], colour, False)

    def to_object(self, name: str, material: str) -> bpy.types.Object:
        """Mesh object with corner colours Col (linear) and _GLOW per vertex."""
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.validate()
        obj = link(bpy.data.objects.new(name, mesh))
        colours = np.ones((len(mesh.loops), 4), dtype=np.float32)
        glow = np.zeros(len(mesh.vertices), dtype=np.float32)
        for polygon, colour, lit in zip(mesh.polygons, self.colours, self.glow, strict=True):
            span = slice(polygon.loop_start, polygon.loop_start + polygon.loop_total)
            colours[span, :3] = srgb_to_linear(np.array(colour) / 255.0)
            if lit:
                glow[list(polygon.vertices)] = 1.0
        corner_colours(obj, colours)
        set_point_attribute(mesh, "_GLOW", glow)
        single_material(obj, flat_material(material, 0.6))
        smooth_all(obj, 50.0)
        return obj


WHITE = (236, 235, 228)
GREY = (128, 126, 120)
DARK = (52, 54, 57)
GLASS = (246, 232, 190)


def light_tower(colour: tuple[int, int, int], sides: int, detail: bool) -> Shape:
    """Pier-head light: plinth, banded tower, gallery, lantern and roof, about 5.8 m."""
    shape = Shape()
    shape.solid([(0.78, 0.0), (0.78, 0.45), (0.62, 0.55)], sides, GREY, turn=math.pi / sides)
    bands = 5
    for k in range(bands):
        z0 = 0.55 + 4.1 * k / bands
        z1 = 0.55 + 4.1 * (k + 1) / bands
        r0 = 0.46 - 0.08 * k / bands
        r1 = 0.46 - 0.08 * (k + 1) / bands
        shape.solid([(r0, z0), (r1, z1)], sides, colour if k % 2 == 0 else WHITE, top=False)
    shape.solid([(0.66, 4.65), (0.66, 4.73)], sides, DARK, bottom=True)
    if detail:
        rail = [shape.ring(0.62, 4.73 + h, sides) for h in (0.48, 0.52)]
        shape.band(rail[0], rail[1], DARK)
        inner = [shape.ring(0.61, 4.73 + h, sides) for h in (0.48, 0.52)]
        shape.band(inner[1], inner[0], DARK)
        for k in range(0, sides, 2):
            angle = 2 * math.pi * k / sides
            post = (0.615 * math.cos(angle), 0.615 * math.sin(angle))
            shape.solid([(0.02, 4.73), (0.02, 5.23)], 3, DARK, top=False, centre=post)
    shape.solid([(0.3, 4.73), (0.3, 4.8)], sides, DARK, top=False)
    shape.solid([(0.27, 4.8), (0.27, 5.3)], sides, GLASS, glow=True, top=False)
    shape.solid([(0.36, 5.3), (0.32, 5.36), (0.06, 5.62)], sides, colour, top=False)
    shape.solid([(0.035, 5.6), (0.035, 5.82)], max(4, sides // 2), DARK)
    return shape


def build_light(spec: Spec, record: Record) -> None:
    """Harbour light tower in the colour of its side, two levels built directly."""
    fine = light_tower(spec.colour, 10, True).to_object(f"{spec.name}_lod0", spec.name)
    coarse = light_tower(spec.colour, 6, False).to_object(f"{spec.name}_lod1", spec.name)
    record.frame(fine)
    record.data.update(vertex_colours=True, glow=True, light=to_web([0.0, 0.0, 5.05]))
    record.data["texture_px"] = 0
    record.level(0, fine, with_images=False, vertex_colours=True)
    record.level(1, coarse, with_images=False, vertex_colours=True)


def mooring_shape(sides: int, rings: int) -> Shape:
    """White mooring buoy with a dark rubber collar and a pick-up eye; waterline at z 0."""
    shape = Shape()
    radius = 0.36
    bottom = -0.26
    profile = []
    for k in range(rings + 1):
        angle = -math.pi / 2 + math.pi * k / rings
        profile.append(
            (max(0.02, radius * math.cos(angle)), bottom + radius + radius * math.sin(angle))
        )
    split = rings // 2 + 1
    shape.solid(profile[: split + 1], sides, WHITE, top=False, bottom=True)
    shape.solid(
        [
            (profile[split][0] * 1.04, profile[split][1]),
            (profile[split][0] * 1.04, profile[split][1] + 0.05),
        ],
        sides,
        DARK,
        top=False,
    )
    shape.solid(profile[split:], sides, WHITE, top=True)
    shape.solid(
        [
            (0.05, bottom + 2 * radius - 0.01),
            (0.05, bottom + 2 * radius + 0.1),
            (0.08, bottom + 2 * radius + 0.12),
        ],
        max(4, sides // 2),
        DARK,
    )
    return shape


def build_mooring(spec: Spec, record: Record) -> None:
    """Mooring buoy, two levels built directly; the patch tints it per instance."""
    fine = mooring_shape(8, 6).to_object(f"{spec.name}_lod0", spec.name)
    coarse = mooring_shape(5, 4).to_object(f"{spec.name}_lod1", spec.name)
    record.frame(fine)
    record.data.update(vertex_colours=True, texture_px=0)
    record.level(0, fine, with_images=False, vertex_colours=True)
    record.level(1, coarse, with_images=False, vertex_colours=True)


def free_block(mesh: bpy.types.Mesh, px: int, block: int = 8) -> tuple[int, int] | None:
    """Pixel row and column of a block that no UV triangle touches, with a block of margin."""
    cells = px // block
    used = np.zeros((cells, cells), dtype=bool)
    uvs = loop_uvs(mesh).clip(0.0, 1.0)
    mesh.calc_loop_triangles()
    loops = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64)
    mesh.loop_triangles.foreach_get("loops", loops)
    corners = uvs[loops.reshape(-1, 3)]
    low = np.floor(corners.min(axis=1) * cells).astype(int).clip(0, cells - 1)
    high = np.floor(corners.max(axis=1) * cells).astype(int).clip(0, cells - 1)
    for (col0, row0), (col1, row1) in zip(low, high, strict=True):
        used[max(row0 - 1, 0) : row1 + 2, max(col0 - 1, 0) : col1 + 2] = True
    free = np.argwhere(~used)
    if len(free) == 0:
        return None
    row, col = free[len(free) // 2]
    return int(row * block), int(col * block)


def paint_block(
    image: bpy.types.Image, row: int, col: int, block: int, values: dict[int, float]
) -> None:
    """Set channels of one pixel block of an image."""
    pixels = image_array(image)
    for channel, value in values.items():
        pixels[row : row + block, col : col + block, channel] = value
    image.pixels.foreach_set(pixels.ravel())
    image.update()


def flat_patch(obj: bpy.types.Object, colour_srgb: tuple[int, int, int]) -> np.ndarray:
    """Paint an even patch into an unused corner of the textures; returns its UV."""
    node = principled(obj.material_slots[0].material)
    base = image_behind(node.inputs["Base Color"])
    px = base.size[0]
    block = 8
    spot = free_block(obj.data, px, block)
    if spot is None:
        raise RuntimeError("no free texture block for the flat parts")
    row, col = spot
    colour = np.array(colour_srgb) / 255.0
    paint_block(base, row, col, block, {0: colour[0], 1: colour[1], 2: colour[2]})
    rough = image_behind(node.inputs["Roughness"])
    if rough is not None:
        paint_block(rough, row, col, block, {0: 1.0, 1: 0.55, 2: 0.0})
    normal = image_behind(node.inputs["Normal"])
    if normal is not None:
        paint_block(normal, row, col, block, {0: 0.5, 1: 0.5, 2: 1.0})
    return np.array([(col + block / 2) / px, (row + block / 2) / px])


def build_stand(spec: Spec, incoming: Path, record: Record) -> None:
    """Lifebuoy on a white post; the post samples a white patch painted into a free block."""
    ring = import_joined(incoming / spec.source)
    if spec.drop_wires:
        LOG.info("%s: %d faces of wire parts dropped", spec.name, drop_wire_parts(ring))
    points = positions_of(ring.data)
    low = points.min(axis=0)
    size = points.max(axis=0) - low
    # Upright ring in the x-z plane in front (-y) of the post, centre 1.05 m above the foot.
    centre = low + size / 2
    depth = float(size[1])
    ring.data.transform(
        Matrix.Translation((0.0, -0.05 - depth / 2, 1.05)) @ Matrix.Translation(Vector(-centre))
    )
    limit_textures(ring, spec.texture_px)
    uv = flat_patch(ring, WHITE)
    inner_top = 1.05 + float(size[2]) * 0.29
    post = Shape()
    post.solid([(0.045, 0.0), (0.045, 1.55)], 6, WHITE)
    post.box((-0.015, -0.06 - depth, inner_top), (0.015, -0.03, inner_top + 0.03), WHITE)
    post_obj = post.to_object("post", "post")
    post_obj.data.attributes.remove(post_obj.data.attributes["_GLOW"])
    post_obj.data.color_attributes.remove(post_obj.data.color_attributes["Col"])
    mesh = post_obj.data
    mesh.uv_layers.new(name=ring.data.uv_layers.active.name)
    post_uv = np.tile(uv, len(mesh.loops)).astype(np.float32)
    mesh.uv_layers.active.data.foreach_set("uv", post_uv)
    single_material(post_obj, ring.material_slots[0].material)
    post_triangles = triangle_count(post_obj.data)
    fine = lod_chain(ring, (spec.triangles[0] - post_triangles,), "ring")[0]
    activate(fine, post_obj)
    bpy.ops.object.join()
    fine.name = f"{spec.name}_lod0"
    levels = [fine]
    if spec.proxy:
        for level, target in enumerate(spec.triangles[1:], start=1):
            levels.append(proxy_lod(fine, target, f"{spec.name}_lod{level}", f"{spec.name}_far"))
        record.data["far_material"] = f"{spec.name}_far"
    else:
        levels += lod_chain(fine, spec.triangles[1:], f"{spec.name}_coarse")
    record.frame(levels[0])
    for level, lod in enumerate(levels):
        far = spec.proxy and level > 0
        record.level(level, lod, with_images=level == 0, vertex_colours=far)


# --- gull -------------------------------------------------------------------------------------


# Sitting gull: sweep of the inner and outer wing towards the tail, droop and leg turn, degrees.
SIT_SWEEP_DEG = (78.0, 15.0)
SIT_DROOP_DEG = 30.0
SIT_LEG_DEG = 75.0


def turn_bone(arm: bpy.types.Object, name: str, axis_world: Vector, angle: float) -> None:
    """Turn a pose bone about a world axis through its head."""
    bone = arm.pose.bones[name]
    to_arm = arm.matrix_world.to_3x3().inverted()
    axis = (to_arm @ axis_world).normalized()
    head = bone.head.copy()
    turn = Matrix.Translation(head) @ Matrix.Rotation(angle, 4, axis) @ Matrix.Translation(-head)
    bone.matrix = turn @ bone.matrix
    bpy.context.view_layer.update()


def evaluated_points(obj: bpy.types.Object) -> np.ndarray:
    """World positions of an object's evaluated (deformed) vertices."""
    graph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(graph)
    mesh = evaluated.to_mesh()
    points = np.array([obj.matrix_world @ v.co for v in mesh.vertices])
    evaluated.to_mesh_clear()
    return points


def build_gull(spec: Spec, incoming: Path, record: Record) -> None:
    """Gull with a glide pose and morph targets flap_up, flap_down and sit."""
    bpy.ops.import_scene.gltf(filepath=str(incoming / spec.source))
    scene = bpy.context.scene
    body = next(o for o in scene.objects if o.type == "MESH" and o.vertex_groups)
    arm = next(o for o in scene.objects if o.type == "ARMATURE")
    scene.frame_set(0)
    bpy.context.view_layer.update()
    saved = {
        pb.name: (pb.location.copy(), pb.rotation_quaternion.copy(), pb.scale.copy())
        for pb in arm.pose.bones
    }
    arm.animation_data_clear()
    for empty in scene.objects:
        if empty.animation_data:
            empty.animation_data_clear()
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.location, pb.rotation_quaternion, pb.scale = saved[pb.name]
    bpy.context.view_layer.update()
    glide = evaluated_points(body)
    centre_x = (glide[:, 0].min() + glide[:, 0].max()) / 2
    wings = sorted(
        (b.name for b in arm.pose.bones if b.name.startswith("Wing")),
        key=lambda n: n,
    )
    side = {}
    for name in wings:
        head = arm.matrix_world @ arm.pose.bones[name].head
        side[name] = 1.0 if head.x > centre_x else -1.0
    inner = [n for n in wings if n[5:8] == "003"]
    outer = [n for n in wings if n[5:8] == "004"]
    forward = Vector((0.0, -1.0, 0.0))
    up = Vector((0.0, 0.0, 1.0))

    def reset() -> None:
        for pb in arm.pose.bones:
            pb.location, pb.rotation_quaternion, pb.scale = saved[pb.name]
        bpy.context.view_layer.update()

    # A positive angle about the forward axis lifts a wing on either side (side is -1 or 1).
    def flap(inner_deg: float, outer_deg: float) -> np.ndarray:
        reset()
        for name in inner:
            turn_bone(arm, name, forward, side[name] * math.radians(inner_deg))
        for name in outer:
            turn_bone(arm, name, forward, side[name] * math.radians(outer_deg))
        return evaluated_points(body)

    flap_up = flap(38.0, 18.0)
    flap_down = flap(-32.0, -12.0)
    reset()
    for name in inner:
        turn_bone(arm, name, up, side[name] * math.radians(SIT_SWEEP_DEG[0]))
        turn_bone(arm, name, forward, side[name] * math.radians(-SIT_DROOP_DEG))
        arm.pose.bones[name].scale = arm.pose.bones[name].scale * Vector((1.0, 0.55, 1.0))
        bpy.context.view_layer.update()
    for name in outer:
        turn_bone(arm, name, up, side[name] * math.radians(SIT_SWEEP_DEG[1]))
        arm.pose.bones[name].scale = arm.pose.bones[name].scale * Vector((1.0, 0.75, 1.0))
        bpy.context.view_layer.update()
    legs = [b.name for b in arm.pose.bones if b.name.startswith("Leg")]
    for name in legs:
        turn_bone(arm, name, Vector((1.0, 0.0, 0.0)), math.radians(SIT_LEG_DEG))
    sit = evaluated_points(body)
    reset()

    span = glide[:, 0].max() - glide[:, 0].min()
    scale = 1.4 / span
    near = np.abs(glide[:, 0] - centre_x) < span * 0.08
    origin = np.array([centre_x, np.median(glide[near, 1]), np.median(glide[near, 2])])
    poses = {
        "glide": (glide - origin) * scale,
        "flap_up": (flap_up - origin) * scale,
        "flap_down": (flap_down - origin) * scale,
    }
    seated = (sit - origin) * scale
    seated[:, 2] -= seated[:, 2].min()
    seated[:, 1] -= np.median(seated[near, 1])
    poses["sit"] = seated
    for empty in list(scene.objects):
        if empty is not body:
            empty.select_set(False)
    gull = body.copy()
    gull.data = body.data.copy()
    gull.parent = None
    gull.matrix_world = Matrix.Identity(4)
    gull.modifiers.clear()
    gull.vertex_groups.clear()
    link(gull)
    for obj in list(scene.objects):
        if obj is not gull:
            bpy.data.objects.remove(obj)
    set_positions(gull.data, poses["glide"])
    drop_uvs(gull, keep=1)
    activate(gull)
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
    smooth_all(gull, 60.0)
    gull.name = f"{spec.name}_lod0"
    record.frame(gull)
    coarse = decimated(gull, spec.triangles[1], f"{spec.name}_lod1")
    gull.shape_key_add(name="Basis", from_mix=False)
    for name in ("flap_up", "flap_down", "sit"):
        key = gull.shape_key_add(name=name, from_mix=False)
        key.data.foreach_set("co", poses[name].astype(np.float32).ravel())
        key.value = 0.0
    base = poses["glide"]
    fine_points = positions_of(coarse.data)
    distance = np.linalg.norm(fine_points[:, None, :] - base[None, :, :], axis=2)
    nearest = np.argsort(distance, axis=1)[:, :3]
    weight = 1.0 / np.maximum(np.take_along_axis(distance, nearest, axis=1), 1e-4)
    weight /= weight.sum(axis=1, keepdims=True)
    coarse.shape_key_add(name="Basis", from_mix=False)
    for name in ("flap_up", "flap_down", "sit"):
        offset = poses[name] - base
        moved = fine_points + (offset[nearest] * weight[..., None]).sum(axis=1)
        key = coarse.shape_key_add(name=name, from_mix=False)
        key.data.foreach_set("co", moved.astype(np.float32).ravel())
        key.value = 0.0
    record.data["morph_targets"] = ["flap_up", "flap_down", "sit"]
    record.data["sit_origin"] = "foot"
    record.data["texture_px"] = max(max(i.size) for i in bpy.data.images if i.size[0] > 0)
    record.level(0, gull, with_images=True, morph=True)
    record.level(1, coarse, with_images=False, morph=True)


def build(spec: Spec, root: Path, incoming: Path, stage: Path) -> None:
    """Build one asset into stage/<name>/."""
    reset_scene()
    target = stage / spec.name
    target.mkdir(parents=True, exist_ok=True)
    record = Record(spec, target)
    with tempfile.TemporaryDirectory(prefix="harbour_build_") as scratch:
        folder = Path(scratch)
        if spec.kind == "rock":
            build_rock(spec, incoming, record, folder)
        elif spec.kind == "tetrapod":
            build_tetrapod(spec, root, record, folder)
        elif spec.kind == "prop":
            build_prop(spec, incoming, record)
        elif spec.kind in ("kenney", "vcol"):
            build_vertex_coloured(spec, incoming, record)
        elif spec.kind == "light":
            build_light(spec, record)
        elif spec.kind == "mooring":
            build_mooring(spec, record)
        elif spec.kind == "stand":
            build_stand(spec, incoming, record)
        elif spec.kind == "gull":
            build_gull(spec, incoming, record)
        else:
            raise ValueError(spec.kind)
    record.write()


def main() -> None:
    """Build the assets named on the command line, or all of them."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--incoming", default="assets-incoming")
    parser.add_argument("--stage", required=True)
    parser.add_argument("--only", default="")
    parser.add_argument("--root", default=str(Path(__file__).resolve().parents[2]))
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = parser.parse_args(argv)
    wanted = {name for name in args.only.split(",") if name}
    unknown = wanted - {spec.name for spec in SPECS}
    if unknown:
        raise SystemExit(f"unknown assets: {sorted(unknown)}")
    failed = []
    for spec in SPECS:
        if wanted and spec.name not in wanted:
            continue
        try:
            build(spec, Path(args.root), Path(args.incoming), Path(args.stage))
        except Exception:  # noqa: BLE001 - report every asset, then fail at the end
            LOG.exception("%s failed", spec.name)
            failed.append(spec.name)
    if failed:
        raise SystemExit(f"failed: {failed}")


main()
