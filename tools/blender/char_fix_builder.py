"""Repair the face of builder.glb: drop the shattered head inside the hood, fit a void and eyes.

Run from the repository root:
  blender --background --factory-startup --python tools/blender/char_fix_builder.py --
      --src apps/web/public/models/builder.glb --out <dir>/builder-fixed.glb [--report r.json]

The source file is never written. What the script changes (Blender frame: z up, the figure
looks towards -y, metres):

- char1 loses every loose part that lies wholly in the head (z >= HEAD_MIN_Z) except the hood:
  the broken Meshy face inside the hood and the slivers that float beside the cheeks.
- Builder_FaceVoid (a flat egg in front of the hood rim) is replaced by Builder_HoodVoid, a
  closed ellipsoid that fills the hood, weighted to the Head joint.
- The eyes are bent onto the front of the void (Builder_Glow_L/R) and glow at EYE_STRENGTH.
  The new names keep the old BUILDER_DEPTH_FIXES of the game from matching.
- Hood rim and collar are Taubin-smoothed (decimation spikes), and a fabric tube fills the
  collar, so no lining shows beside the chin (the game's screen-space AO turns it black).
- Armature, clips and texture are exported unchanged; char1 keeps its weights and UVs.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

LOG = logging.getLogger("char_fix_builder")
SOURCE_SHA256 = "28a316a837bc581f69691bf57e13f6f8366da2fca9fa1d2d013e62bc09f53e79"
HEAD_MIN_Z = 1.45
# Share of the removed head's half extents the void keeps (x, y, z): clear of the hood inside.
VOID_SHRINK = Vector((0.9, 0.9, 0.95))
# Eye glow: rear sunk into the void, front proud of it, metres. The source's strength 8 sits at
# the game's bloom threshold (2.2): flush eyes lose their glow beyond about 3 m; 12 keeps it.
EYE_SINK_M = 0.002
EYE_PROUD_M = 0.008
EYE_STRENGTH = 12.0
# Hood rim and collar (world box, metres): Taubin smoothing takes the decimation spikes out.
SMOOTH_BOX = (Vector((-0.15, -0.2, 1.36)), Vector((0.15, 0.05, 1.82)))
SMOOTH_STEPS = 10
# Fabric tube in the collar (metres): ring heights, taper into the void, clearance, radius limits.
NECK_Z = (1.38, 1.42, 1.46, 1.50, 1.53)
NECK_TAPER = (1.0, 1.0, 1.0, 1.0, 0.55)
NECK_GAP_M = 0.004
NECK_RADIUS_M = (0.04, 0.13)
NECK_SEGMENTS = 32


def parse_args() -> argparse.Namespace:
    """Parse arguments after the Blender '--' separator."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--src", required=True, type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--report", type=Path)
    p.add_argument("--eye-strength", type=float, default=EYE_STRENGTH)
    p.add_argument("--smooth-steps", type=int, default=SMOOTH_STEPS)
    return p.parse_args(argv)


def world_points(obj: bpy.types.Object) -> list[Vector]:
    """Rest-pose vertex positions of a mesh object in world space."""
    return [obj.matrix_world @ v.co for v in obj.data.vertices]


def loose_parts(obj: bpy.types.Object) -> list[list[int]]:
    """Face index lists of edge-connected parts; vertices split at UV seams count as one."""
    key = [tuple(round(c, 4) for c in v.co) for v in obj.data.vertices]
    parent = list(range(len(obj.data.polygons)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    owner: dict[tuple, int] = {}
    for poly in obj.data.polygons:
        ids = list(poly.vertices)
        for a, b in zip(ids, ids[1:] + ids[:1], strict=True):
            edge = tuple(sorted((key[a], key[b])))
            if edge in owner:
                parent[find(poly.index)] = find(owner[edge])
            else:
                owner[edge] = poly.index
    parts: dict[int, list[int]] = {}
    for poly in obj.data.polygons:
        parts.setdefault(find(poly.index), []).append(poly.index)
    return list(parts.values())


def strip_head(char: bpy.types.Object) -> tuple[Vector, Vector, list[int]]:
    """Delete the head parts of char1 except the hood; return the face's bounds and part sizes."""
    points = world_points(char)
    top = max(range(len(points)), key=lambda i: points[i].z)
    doomed: list[int] = []
    sizes: list[int] = []
    for part in sorted(loose_parts(char), key=len, reverse=True):
        verts = {v for f in part for v in char.data.polygons[f].vertices}
        if top in verts or min(points[v].z for v in verts) < HEAD_MIN_Z:
            continue
        if not sizes:  # the largest removed part is the face; the rest are slivers
            low = Vector(min(points[v][k] for v in verts) for k in range(3))
            high = Vector(max(points[v][k] for v in verts) for k in range(3))
        doomed += part
        sizes.append(len(part))
    bm = bmesh.new()
    bm.from_mesh(char.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in doomed], context="FACES")
    bm.to_mesh(char.data)
    bm.free()
    return low, high, sizes


def smooth_box(obj: bpy.types.Object, low: Vector, high: Vector, steps: int) -> int:
    """Taubin-smooth the vertices inside a world box; copies split at UV seams move together."""
    points = world_points(obj)
    keys = [tuple(round(c, 4) for c in v.co) for v in obj.data.vertices]
    index: dict[tuple, int] = {}
    group = [index.setdefault(k, len(index)) for k in keys]
    pos = [Vector()] * len(index)
    for i, g in enumerate(group):
        pos[g] = points[i]
    links: list[set[int]] = [set() for _ in index]
    for edge in obj.data.edges:
        a, b = (group[v] for v in edge.vertices)
        if a != b:
            links[a].add(b)
            links[b].add(a)
    inside = [
        g
        for g in range(len(index))
        if links[g] and all(lo <= c <= hi for c, lo, hi in zip(pos[g], low, high, strict=True))
    ]
    for _ in range(steps):
        for factor in (0.5, -0.53):  # shrink, then inflate: no net loss of volume
            moved = {}
            for g in inside:
                mean = sum((pos[n] for n in links[g]), Vector()) / len(links[g])
                moved[g] = pos[g] + (mean - pos[g]) * factor
            for g, p in moved.items():
                pos[g] = p
    to_local = obj.matrix_world.inverted()
    for i, v in enumerate(obj.data.vertices):
        v.co = to_local @ pos[group[i]]
    return len(inside)


def neck_radii(points: list[Vector], axis: Vector, z: float) -> list[float]:
    """Free radius around the neck axis per angle at height z: nearest char1 vertex, less gap."""
    lo, hi = NECK_RADIUS_M
    bins = [hi + NECK_GAP_M] * NECK_SEGMENTS
    for p in points:
        if abs(p.z - z) > 0.025:
            continue
        dx, dy = p.x - axis.x, p.y - axis.y
        k = round(np.arctan2(dy, dx) / (2 * np.pi) * NECK_SEGMENTS) % NECK_SEGMENTS
        bins[k] = min(bins[k], (dx * dx + dy * dy) ** 0.5)
    # a bin without vertices takes the tighter neighbour; then clamp
    near = [min(bins[k - 1], bins[k], bins[(k + 1) % NECK_SEGMENTS]) for k in range(NECK_SEGMENTS)]
    return [min(max(r - NECK_GAP_M, lo), hi) for r in near]


def fabric_uv(char: bpy.types.Object) -> Vector:
    """UV centre of a front-facing jacket face below the collar with the median texel shade."""
    image = next(n.image for n in char.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")
    width, height = image.size
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    shade = pixels.reshape(height, width, 4)[..., :3].mean(axis=2)
    uv = char.data.uv_layers.active.data
    found: list[tuple[float, Vector]] = []
    for poly in char.data.polygons:
        c = char.matrix_world @ poly.center
        normal = (char.matrix_world.to_3x3() @ poly.normal).normalized()
        if not (1.36 <= c.z <= 1.46 and 0.08 <= abs(c.x) <= 0.2 and normal.y < -0.5):
            continue
        centre = sum((uv[i].uv for i in poly.loop_indices), Vector((0, 0))) / poly.loop_total
        x = min(int(centre.x % 1 * width), width - 1)
        y = min(int(centre.y % 1 * height), height - 1)
        found.append((float(shade[y, x]), centre))
    found.sort(key=lambda f: f[0])
    return found[len(found) // 2][1]


def add_neck(char: bpy.types.Object, armature: bpy.types.Object) -> int:
    """Fabric tube inside the collar, joined into char1; return its triangles.

    Without it the collar lining shows through gaps beside the chin, and the screen-space
    ambient occlusion of the game turns that lining black at every tint.
    """
    points = world_points(char)
    axis = armature.matrix_world @ armature.pose.bones["neck"].head
    tapers = zip(NECK_Z, NECK_TAPER, strict=True)
    rings = [[r * t for r in neck_radii(points, axis, z)] for z, t in tapers]
    mesh = bpy.data.meshes.new("neck")
    verts = []
    for z, radii in zip(NECK_Z, rings, strict=True):
        for k, r in enumerate(radii):
            a = 2 * np.pi * k / NECK_SEGMENTS
            verts.append((axis.x + r * np.cos(a), axis.y + r * np.sin(a), z))
    n = NECK_SEGMENTS
    faces = [
        (j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k)
        for j in range(len(NECK_Z) - 1)
        for k in range(n)
    ]
    mesh.from_pydata(verts, [], faces)
    mesh.uv_layers.new(name=char.data.uv_layers.active.name)
    target = fabric_uv(char)
    for loop in mesh.uv_layers[0].data:
        loop.uv = target
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.materials.append(char.data.materials[0])
    neck = bpy.data.objects.new("neck", mesh)
    bpy.context.scene.collection.objects.link(neck)
    neck.parent = armature
    neck.matrix_parent_inverse = armature.matrix_world.inverted()
    # skin weights of the nearest char1 vertex, so the tube follows the collar
    tree = KDTree(len(points))
    for i, p in enumerate(points):
        tree.insert(p, i)
    tree.balance()
    names = {g.index: g.name for g in char.vertex_groups}
    for v in mesh.vertices:
        _, nearest, _ = tree.find(Vector(v.co))
        for g in char.data.vertices[nearest].groups:
            group = neck.vertex_groups.get(names[g.group]) or neck.vertex_groups.new(
                name=names[g.group]
            )
            group.add([v.index], g.weight, "REPLACE")
    for obj in bpy.context.view_layer.objects:
        obj.select_set(obj in (char, neck))
    bpy.context.view_layer.objects.active = char
    bpy.ops.object.join()
    return len(faces) * 2


def skin_to_head(obj: bpy.types.Object, armature: bpy.types.Object) -> None:
    """Weight every vertex fully to the Head joint and deform with the armature."""
    group = obj.vertex_groups.new(name="Head")
    group.add(range(len(obj.data.vertices)), 1.0, "REPLACE")
    obj.modifiers.new("Armature", "ARMATURE").object = armature


def add_void(
    centre: Vector, radii: Vector, armature: bpy.types.Object, material: bpy.types.Material
) -> bpy.types.Object:
    """Closed ellipsoid, smooth shaded, child of the armature at the rest pose."""
    mesh = bpy.data.meshes.new("Builder_HoodVoid")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=1.0)
    for v in bm.verts:
        v.co = Vector(c * r for c, r in zip(v.co, radii, strict=True)) + centre
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.materials.append(material)
    obj = bpy.data.objects.new("Builder_HoodVoid", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = armature
    obj.matrix_parent_inverse = armature.matrix_world.inverted()
    skin_to_head(obj, armature)
    return obj


def void_front_y(x: float, z: float, centre: Vector, radii: Vector) -> float:
    """Front (-y) surface of the void at (x, z); the rim of its outline outside it."""
    q = 1 - ((x - centre.x) / radii.x) ** 2 - ((z - centre.z) / radii.z) ** 2
    return centre.y - radii.y * max(q, 0.0) ** 0.5


def bend_eye(eye: bpy.types.Object, centre: Vector, radii: Vector) -> None:
    """Lay an eye onto the front of the void: rear EYE_SINK_M inside, front EYE_PROUD_M out."""
    to_local = eye.matrix_world.inverted()
    points = world_points(eye)
    front = min(p.y for p in points)
    rear = max(p.y for p in points)
    for v, p in zip(eye.data.vertices, points, strict=True):
        t = (p.y - front) / (rear - front)
        surface = void_front_y(p.x, p.z, centre, radii)
        y = surface + EYE_SINK_M - (1 - t) * (EYE_SINK_M + EYE_PROUD_M)
        v.co = to_local @ Vector((p.x, y, p.z))


def outside_hood(void: bpy.types.Object, char: bpy.types.Object) -> int:
    """Vertices of the posed void that face sideways or back and are not covered by char1."""
    deps = bpy.context.evaluated_depsgraph_get()
    char_ev = char.evaluated_get(deps)
    tree = BVHTree.FromObject(char, deps)
    to_char = char_ev.matrix_world.inverted()
    void_ev = void.evaluated_get(deps)
    mesh = void_ev.to_mesh()
    count = 0
    for v in mesh.vertices:
        normal = (void_ev.matrix_world.to_3x3() @ v.normal).normalized()
        if normal.y < -0.35:
            continue  # faces the opening of the hood
        origin = to_char @ (void_ev.matrix_world @ v.co)
        direction = (to_char.to_3x3() @ normal).normalized()
        if tree.ray_cast(origin, direction, 50.0)[0] is None:
            count += 1
    void_ev.to_mesh_clear()
    return count


def worst_pose(void: bpy.types.Object, char: bpy.types.Object, armature: bpy.types.Object) -> dict:
    """Largest number of uncovered void vertices over every second frame of every clip."""
    scene = bpy.context.scene
    worst = {"clip": None, "frame": None, "uncovered": -1}
    for action in bpy.data.actions:
        armature.animation_data.action = action
        if hasattr(armature.animation_data, "action_slot") and action.slots:
            armature.animation_data.action_slot = action.slots[0]
        start, end = (int(f) for f in action.frame_range)
        for frame in range(start, end + 1, 2):
            scene.frame_set(frame)
            n = outside_hood(void, char)
            if n > worst["uncovered"]:
                worst = {"clip": action.name, "frame": frame, "uncovered": n}
    armature.animation_data.action = None
    return worst


def main() -> None:
    """Load, repair, check and export the Builder figure."""
    logging.basicConfig(level=logging.INFO, format="%(name)s: %(message)s")
    args = parse_args()
    digest = hashlib.sha256(args.src.read_bytes()).hexdigest()
    if digest != SOURCE_SHA256:
        raise SystemExit(f"unexpected source {digest}; the cuts are tuned to {SOURCE_SHA256}")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(args.src))
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.parent is None:
            bpy.data.objects.remove(obj)  # bone display shape added by the importer
    armature = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    action = armature.animation_data.action if armature.animation_data else None
    armature.animation_data_create().action = None
    for bone in armature.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()

    char = bpy.data.objects["char1"]
    tris_before = sum(len(p.vertices) - 2 for p in char.data.polygons)
    low, high, removed = strip_head(char)
    centre = (low + high) / 2
    radii = Vector(h * s for h, s in zip((high - low) / 2, VOID_SHRINK, strict=True))
    smoothed = smooth_box(char, *SMOOTH_BOX, args.smooth_steps) if args.smooth_steps else 0
    neck_tris = add_neck(char, armature)

    old_void = bpy.data.objects["Builder_FaceVoid"]
    material = old_void.data.materials[0]
    bpy.data.objects.remove(old_void)
    void = add_void(centre, radii, armature, material)
    eye_material = None
    for side in ("L", "R"):
        eye = bpy.data.objects[f"Builder_Eye_{side}_Emissive"]
        bend_eye(eye, centre, radii)
        eye.name = eye.data.name = f"Builder_Glow_{side}"
        eye_material = eye.data.materials[0]
    strength = eye_material.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
    strength.default_value = args.eye_strength
    bpy.context.view_layer.update()

    worst = worst_pose(void, char, armature)
    armature.animation_data.action = action
    for bone in armature.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(args.out),
        export_format="GLB",
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_armature=True,
        export_image_format="AUTO",
        export_yup=True,
    )
    report = {
        "source_sha256": digest,
        "out": str(args.out),
        "out_bytes": args.out.stat().st_size,
        "removed_parts_faces": removed,
        "char1_tris": [tris_before, sum(len(p.vertices) - 2 for p in char.data.polygons)],
        "void_centre_m": [round(c, 4) for c in centre],
        "void_radii_m": [round(r, 4) for r in radii],
        "void_tris": sum(len(p.vertices) - 2 for p in void.data.polygons),
        "smoothed_vertices": smoothed,
        "neck_tris": neck_tris,
        "eye_strength": strength.default_value,
        "worst_uncovered_void_vertices": worst,
    }
    LOG.info(json.dumps(report))
    if args.report:
        args.report.write_text(json.dumps(report, indent=1))


main()
