"""Build crowd figures (passers-by): lod0.glb, lod1.glb, impostor atlas and build.json per figure.

Run from the repository root:
  blender --background --factory-startup --python tools/blender/asset_crowd_build.py --
      [--only name,name] [--src assets-incoming/polypizza] [--out .cache/crowd] [--no-impostor]
Then tools/blender/asset_crowd_pack.py compresses the files (meshopt, WebP) into
apps/web/public/assets/models/crowd and writes the manifests.

Target frame (glTF, y up): origin at the feet, hips over the origin, face towards +z, metres.
LOD0 carries the clips (idle, walk, sit or wave, 15 fps); LOD1 has the same skeleton and no clips,
so LOD0's clips drive it by joint name. Colours are vertex colours (COLOR_0); _REGION holds the
tint region / 4 (0 fixed, 0.25 top, 0.5 bottom, 0.75 skin). Tinted regions carry a grey shade,
so tint x shade is the colour; the default tints are the source colours (build.json).
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import re
import struct
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))

from asset_crowd_specs import (  # noqa: E402
    ANATOMY_PARENT,
    CLIP_FPS,
    CLIPS,
    DROP_BONES,
    IMPOSTOR_BOX_M,
    IMPOSTOR_CELL_PX,
    IMPOSTOR_COLUMNS,
    IMPOSTOR_DIRECTIONS,
    IMPOSTOR_WALK_PHASES,
    LOD0_TRIANGLES,
    LOD1_TRIANGLES,
    REGIONS,
    RETARGET,
    SIT_DONOR,
    SOURCE_DIR,
    SPECS,
    STAGING_DIR,
    FigureSpec,
    spec_by_name,
)

LOG = logging.getLogger("asset_crowd_build")
SOURCE_FPS = 24.0
# Bones whose vertices form the seat when sitting.
SEAT_BONES = ("Hips", "Body", "Abdomen", "UpperLeg.L", "UpperLeg.R")
# Seat height the sit clip is lifted to: the cafe chairs (props/chair) sit at 0.43 to 0.45 m.
SEAT_TARGET_M = 0.44


# ---------------------------------------------------------------- import and clean-up


def reset_scene() -> None:
    """Start from an empty file."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_figure(path: Path) -> tuple[bpy.types.Object, list[bpy.types.Object]]:
    """Import a GLB; return its armature and skinned meshes, other objects removed."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new = [obj for obj in bpy.data.objects if obj not in before]
    arm = next(obj for obj in new if obj.type == "ARMATURE")
    meshes = [
        obj
        for obj in new
        if obj.type == "MESH" and any(mod.type == "ARMATURE" for mod in obj.modifiers)
    ]
    world = arm.matrix_world.copy()
    arm.parent = None
    arm.matrix_world = world
    for obj in new:
        if obj is not arm and obj not in meshes:
            bpy.data.objects.remove(obj, do_unlink=True)
    return arm, meshes


def principled(material: bpy.types.Material | None) -> bpy.types.Node | None:
    """The Principled BSDF node of a material, if any."""
    if material is None or not material.use_nodes:
        return None
    return next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def gltf_colours(path: Path) -> dict[str, tuple[float, float, float]]:
    """Linear baseColorFactor per material name, read from the GLB's JSON chunk.

    The importer turns some factors into node links (where the file has white COLOR_0), so the
    file is the reliable source; the sources carry no colour textures.
    """
    data = path.read_bytes()
    offset = 12
    while offset < len(data):
        length, kind = struct.unpack_from("<II", data, offset)
        if kind == 0x4E4F534A:
            gltf = json.loads(data[offset + 8 : offset + 8 + length])
            break
        offset += 8 + length
    else:
        raise ValueError(f"{path} has no JSON chunk")
    out = {}
    for material in gltf.get("materials", []):
        factor = material.get("pbrMetallicRoughness", {}).get("baseColorFactor", [1, 1, 1, 1])
        out[material.get("name", "")] = (float(factor[0]), float(factor[1]), float(factor[2]))
    return out


def plain_name(name: str) -> str:
    """Material name without Blender's '.001' suffix."""
    return re.sub(r"\.\d{3}$", "", name)


def luminance(colour: tuple[float, float, float]) -> float:
    """Relative luminance of a linear colour."""
    return 0.2126 * colour[0] + 0.7152 * colour[1] + 0.0722 * colour[2]


def region_of(spec: FigureSpec, part: str, material: str) -> str:
    """Tint region of a face by mesh part and material name."""
    return spec.regions.get(f"{part}/{material}") or spec.regions.get(f"*/{material}") or "fixed"


def tag_faces(
    spec: FigureSpec, meshes: list[bpy.types.Object], colours: dict[str, tuple[float, float, float]]
) -> dict[str, list[float]]:
    """Store region and colour per face; returns the default (linear) tint per region."""

    def colour_of(slot: bpy.types.MaterialSlot) -> tuple[float, float, float]:
        return (
            colours.get(plain_name(slot.material.name), (0.8, 0.8, 0.8))
            if slot.material
            else (0.8, 0.8, 0.8)
        )

    defaults: dict[str, tuple[float, float, float]] = {}
    for key, region in spec.regions.items():
        if region in defaults:
            continue
        part, material = key.split("/")
        for obj in meshes:
            if part not in ("*", obj.name):
                continue
            for slot in obj.material_slots:
                if slot.material and plain_name(slot.material.name) == material:
                    defaults[region] = colour_of(slot)
                    break
            if region in defaults:
                break
    for obj in meshes:
        mesh = obj.data
        regions = mesh.attributes.new("crowd_region", "INT", "FACE")
        values = mesh.attributes.new("crowd_colour", "FLOAT_COLOR", "FACE")
        per_slot: list[tuple[int, tuple[float, float, float, float]]] = []
        for slot in obj.material_slots:
            name = plain_name(slot.material.name) if slot.material else ""
            region = region_of(spec, obj.name, name)
            colour = colour_of(slot)
            if region != "fixed" and region in defaults:
                shade = min(luminance(colour) / max(luminance(defaults[region]), 1e-6), 1.6)
                value = (shade, shade, shade, 1.0)
            else:
                region = "fixed"
                value = (*colour, 1.0)
            per_slot.append((REGIONS.index(region), value))
        if not per_slot:
            per_slot = [(0, (0.8, 0.8, 0.8, 1.0))]
        for poly in mesh.polygons:
            index, value = per_slot[min(poly.material_index, len(per_slot) - 1)]
            regions.data[poly.index].value = index
            values.data[poly.index].color = value
    return {region: list(colour) for region, colour in defaults.items()}


def join_meshes(meshes: list[bpy.types.Object]) -> bpy.types.Object:
    """Join the skinned parts into one mesh object."""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    body.name = "figure"
    return body


def merge_group_weights(obj: bpy.types.Object, sources: list[str], target: str) -> None:
    """Add the weights of the source vertex groups to the target group; drop the sources."""
    groups = obj.vertex_groups
    into = groups.get(target) or groups.new(name=target)
    indices = {groups[name].index for name in sources if name in groups}
    if not indices:
        return
    for vert in obj.data.vertices:
        extra = sum(g.weight for g in vert.groups if g.group in indices)
        if extra > 0:
            into.add([vert.index], extra, "ADD")
    for name in sources:
        if name in groups:
            groups.remove(groups[name])


def drop_bones(arm: bpy.types.Object, body: bpy.types.Object, family: str) -> list[str]:
    """Remove finger and IK helper bones; finger weights go to the wrist. Returns removed names."""
    rule = DROP_BONES[family]
    names = [b.name for b in arm.data.bones]
    doomed: list[str] = []
    for side in ("L", "R"):
        fingers = [n for n in names if n.endswith(f".{side}") and n.startswith(rule["prefixes"])]
        merge_group_weights(body, fingers, f"{rule['into']}.{side}")
        doomed += fingers
    for helper in rule["helpers"]:
        if helper in names:
            doomed.append(helper)
            if helper in body.vertex_groups:
                body.vertex_groups.remove(body.vertex_groups[helper])
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for name in doomed:
        bone = arm.data.edit_bones.get(name)
        if bone is not None:
            arm.data.edit_bones.remove(bone)
    bpy.ops.object.mode_set(mode="OBJECT")
    return doomed


# ---------------------------------------------------------------- clips


def action_slot_fix(arm: bpy.types.Object, action: bpy.types.Action) -> None:
    """Assign an action and make sure a slot is bound (Blender 4.4+ slotted actions)."""
    arm.animation_data.action = action
    anim = arm.animation_data
    if hasattr(anim, "action_slot") and anim.action_slot is None and len(action.slots):
        anim.action_slot = action.slots[0]


def fcurves_of(action: bpy.types.Action) -> list[bpy.types.FCurve]:
    """All F-curves of an action, slotted or not."""
    curves: list[bpy.types.FCurve] = []
    for layer in getattr(action, "layers", []):
        for strip in layer.strips:
            for bag in strip.channelbags:
                curves.extend(bag.fcurves)
    if not curves and hasattr(action, "fcurves"):
        curves.extend(action.fcurves)
    return curves


def set_frame(scene: bpy.types.Scene, frame: float) -> None:
    """Go to a fractional frame."""
    whole = math.floor(frame)
    scene.frame_set(int(whole), subframe=float(frame - whole))


Pose = dict[str, Matrix]


def sample_action(
    arm: bpy.types.Object, action: bpy.types.Action, first: float, last: float, count: int
) -> list[Pose]:
    """count + 1 poses (matrix_basis per bone) evenly from first to last frame of the source."""
    scene = bpy.context.scene
    action_slot_fix(arm, action)
    poses: list[Pose] = []
    for k in range(count + 1):
        set_frame(scene, first + (last - first) * k / count)
        poses.append({pb.name: pb.matrix_basis.copy() for pb in arm.pose.bones})
    return poses


def blend_pose(a: Pose, b: Pose, weight: float) -> Pose:
    """Pose between a and b: translations lerped, rotations slerped."""
    out: Pose = {}
    for name, ma in a.items():
        mb = b.get(name, ma)
        la, ra, sa = ma.decompose()
        lb, rb, sb = mb.decompose()
        out[name] = Matrix.LocRotScale(
            la.lerp(lb, weight), ra.slerp(rb, weight), sa.lerp(sb, weight)
        )
    return out


def close_loop(poses: list[Pose]) -> list[Pose]:
    """Blend the last quarter of a looping clip into its first pose, so the loop is seamless."""
    n = len(poses) - 1
    start = int(n * 0.75)
    out = list(poses)
    for k in range(start, n + 1):
        out[k] = blend_pose(poses[k], poses[0], (k - start) / max(n - start, 1))
    return out


def key_poses(arm: bpy.types.Object, poses: list[Pose], name: str) -> bpy.types.Action:
    """Key every pose at frames 0..n into a new action with linear interpolation."""
    action = bpy.data.actions.new(name)
    arm.animation_data_create()
    arm.animation_data.action = action
    previous: dict[str, Quaternion] = {}
    for frame, pose in enumerate(poses):
        for bone, matrix in pose.items():
            pb = arm.pose.bones.get(bone)
            if pb is None:
                continue
            pb.rotation_mode = "QUATERNION"
            loc, rot, scale = matrix.decompose()
            if bone in previous:
                rot.make_compatible(previous[bone])
            previous[bone] = rot
            pb.location = loc
            pb.rotation_quaternion = rot
            pb.scale = scale
            for path in ("location", "rotation_quaternion", "scale"):
                pb.keyframe_insert(path, frame=frame, group=bone)
    for curve in fcurves_of(action):
        for point in curve.keyframe_points:
            point.interpolation = "LINEAR"
    action.use_fake_user = True
    return action


def find_action(suffix: str) -> bpy.types.Action:
    """The imported action whose name ends in '|' + suffix."""
    for action in bpy.data.actions:
        if action.name.split("|")[-1] == suffix:
            return action
    raise KeyError(f"no action {suffix}")


def bake_own_clips(arm: bpy.types.Object, spec: FigureSpec) -> dict[str, bpy.types.Action]:
    """Resample the figure's own clips to CLIP_FPS; returns output name -> action."""
    sex = "Man" if spec.sex == "m" else "Female"
    baked: dict[str, bpy.types.Action] = {}
    for out_name, (suffix, first, last, loop) in CLIPS[spec.family].items():
        source = find_action(suffix.format(sex=sex))
        f0 = first if first is not None else source.frame_range[0]
        f1 = last if last is not None else source.frame_range[1]
        count = max(2, round((f1 - f0) / SOURCE_FPS * CLIP_FPS))
        poses = sample_action(arm, source, f0, f1, count)
        if loop:
            poses = close_loop(poses)
        baked[out_name] = key_poses(arm, poses, out_name)
    return baked


def hierarchy(arm: bpy.types.Object) -> list[bpy.types.Bone]:
    """Bones with every parent before its children."""
    out: list[bpy.types.Bone] = []

    def visit(bone: bpy.types.Bone) -> None:
        out.append(bone)
        for child in bone.children:
            visit(child)

    for bone in arm.data.bones:
        if bone.parent is None:
            visit(bone)
    return out


def retarget_sit(
    arm: bpy.types.Object, donor_path: Path, idle: bpy.types.Action
) -> bpy.types.Action:
    """Sit clip for a modular figure: the donor's sitting loop, rotations copied per bone.

    Root bones keep their pose of the idle clip: one rig (hiker_m) holds a constant offset on its
    root in every clip, with a rest pose 5 m away, and the sit clip must stand where idle stands.
    """
    scene = bpy.context.scene
    action_slot_fix(arm, idle)
    set_frame(scene, 0.0)
    stance = {
        b.name: arm.pose.bones[b.name].matrix.copy() for b in arm.data.bones if b.parent is None
    }
    donor, donor_meshes = import_figure(donor_path)
    for obj in donor_meshes:
        bpy.data.objects.remove(obj, do_unlink=True)
    sex_action = next(a for a in bpy.data.actions if a.name.endswith("_Sitting"))
    _suffix, first, last, _loop = CLIPS["basic"]["sit"]
    count = max(2, round((last - first) / SOURCE_FPS * CLIP_FPS))
    rest_s = {b.name: b.matrix_local.copy() for b in donor.data.bones}
    rest_t = {b.name: b.matrix_local.copy() for b in arm.data.bones}
    up_s, up_t = up_axis(donor), up_axis(arm)
    height_s = (rest_s["Head"].translation - rest_s["Foot.L"].translation).dot(up_s)
    height_t = (rest_t["Head"].translation - rest_t["Foot.L"].translation).dot(up_t)
    ratio = height_t / height_s
    order = [b for b in hierarchy(arm) if b.name in RETARGET]
    # Feet hang off the root: place them after the legs.
    order.sort(key=lambda b: 1 if b.name in ANATOMY_PARENT else 0)
    root_name = next(iter(stance))
    carry = stance[root_name] @ rest_t[root_name].inverted()
    action_slot_fix(donor, sex_action)
    poses: list[Pose] = []
    for k in range(count + 1):
        set_frame(scene, first + (last - first) * k / count)
        pose_s = {pb.name: pb.matrix.copy() for pb in donor.pose.bones}
        target: dict[str, Matrix] = dict(stance)
        for bone in order:
            name = bone.name
            src = RETARGET[name]
            delta = pose_s[src].to_quaternion() @ rest_s[src].to_quaternion().inverted()
            standing = carry.to_quaternion() @ rest_t[name].to_quaternion()
            rotation = (delta @ standing).to_matrix().to_4x4()
            parent = ANATOMY_PARENT.get(name) or (bone.parent.name if bone.parent else None)
            if name == "Body" or parent is None or parent in stance or parent not in target:
                head = (
                    carry @ rest_t[name].translation
                    + (pose_s[src].translation - rest_s[src].translation) * ratio
                )
            else:
                head = target[parent] @ rest_t[parent].inverted() @ rest_t[name].translation
            target[name] = Matrix.Translation(head) @ rotation
        drop = min(
            (target[f].translation - carry @ rest_t[f].translation).dot(up_t)
            for f in ("Foot.L", "Foot.R")
        )
        for name in target:
            if name not in stance:
                target[name] = Matrix.Translation(up_t * -drop) @ target[name]
        basis: Pose = {}
        for bone in hierarchy(arm):
            if bone.name not in target:
                basis[bone.name] = Matrix.Identity(4)
                continue
            matrix = target[bone.name]
            if bone.parent is None:
                basis[bone.name] = rest_t[bone.name].inverted() @ matrix
            else:
                parent_pose = target.get(bone.parent.name, rest_t[bone.parent.name])
                local = rest_t[bone.parent.name].inverted() @ rest_t[bone.name]
                basis[bone.name] = (parent_pose @ local).inverted() @ matrix
        poses.append(basis)
    donor_data = donor.data
    bpy.data.objects.remove(donor, do_unlink=True)
    bpy.data.armatures.remove(donor_data)
    return key_poses(arm, close_loop(poses), "sit")


def up_axis(arm: bpy.types.Object) -> Vector:
    """World up (+z) as a unit vector in the armature's own space."""
    return (arm.matrix_world.to_3x3().inverted() @ Vector((0.0, 0.0, 1.0))).normalized()


def descendants(arm: bpy.types.Object, name: str) -> set[str]:
    """A bone and all bones below it."""
    out: set[str] = set()

    def visit(bone: bpy.types.Bone) -> None:
        out.add(bone.name)
        for child in bone.children:
            visit(child)

    visit(arm.data.bones[name])
    return out


def solve_knee(
    hip: Vector, ankle: Vector, old_hip: Vector, old_knee: Vector, thigh: float, shin: float
) -> Vector:
    """Knee of a two-bone leg from hip to ankle, bent the way the old knee was."""
    axis = ankle - hip
    reach = max(min(axis.length, thigh + shin - 1e-6), 1e-6)
    along = axis.normalized()
    side = (old_knee - old_hip) - along * (old_knee - old_hip).dot(along)
    if side.length < 1e-9:
        forward = Vector((0.0, -1.0, 0.0))
        side = forward - along * forward.dot(along)
    side.normalize()
    cos_a = max(-1.0, min(1.0, (thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach)))
    angle = math.acos(cos_a)
    return hip + (along * math.cos(angle) + side * math.sin(angle)) * thigh


def lift_sit(
    arm: bpy.types.Object, body: bpy.types.Object, action: bpy.types.Action
) -> bpy.types.Action:
    """Raise the sitting body to SEAT_TARGET_M; the planted feet stay, the knees are re-solved."""
    seat = seat_of(arm, body, action)["heightM"]
    lift = (SEAT_TARGET_M - seat) / arm.matrix_world.to_scale()[2]
    if abs(lift) < 1e-6:
        return action
    up = up_axis(arm)
    scene = bpy.context.scene
    action_slot_fix(arm, action)
    rest = {b.name: b.matrix_local.copy() for b in arm.data.bones}
    raised = descendants(arm, "Body")
    shift = Matrix.Translation(up * lift)
    poses: list[Pose] = []
    for frame in range(int(action.frame_range[1]) + 1):
        set_frame(scene, float(frame))
        old = {pb.name: pb.matrix.copy() for pb in arm.pose.bones}
        new = {name: (shift @ m if name in raised else m.copy()) for name, m in old.items()}
        for side in ("L", "R"):
            up, low, foot = f"UpperLeg.{side}", f"LowerLeg.{side}", f"Foot.{side}"
            hip0, knee0, ankle = old[up].translation, old[low].translation, old[foot].translation
            hip = new[up].translation
            knee = solve_knee(
                hip, ankle, hip0, knee0, (knee0 - hip0).length, (ankle - knee0).length
            )
            turn_up = (knee0 - hip0).rotation_difference(knee - hip).to_matrix().to_4x4()
            new[up] = (
                Matrix.Translation(hip) @ turn_up @ old[up].to_quaternion().to_matrix().to_4x4()
            )
            turn_low = (ankle - knee0).rotation_difference(ankle - knee).to_matrix().to_4x4()
            new[low] = (
                Matrix.Translation(knee) @ turn_low @ old[low].to_quaternion().to_matrix().to_4x4()
            )
        basis: Pose = {}
        for bone in hierarchy(arm):
            matrix = new[bone.name]
            if bone.parent is None:
                basis[bone.name] = rest[bone.name].inverted() @ matrix
            else:
                local = rest[bone.parent.name].inverted() @ rest[bone.name]
                basis[bone.name] = (new[bone.parent.name] @ local).inverted() @ matrix
        poses.append(basis)
    name = action.name
    bpy.data.actions.remove(action)
    return key_poses(arm, poses, name)


def remove_source_actions(keep: list[bpy.types.Action]) -> None:
    """Delete every action that is not a baked clip."""
    for action in list(bpy.data.actions):
        if action not in keep:
            bpy.data.actions.remove(action)


# ---------------------------------------------------------------- geometry


def world_points(objects: list[bpy.types.Object]) -> np.ndarray:
    """Evaluated (posed) vertex positions of the objects in world space."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    chunks = []
    for obj in objects:
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        flat = np.empty(len(mesh.vertices) * 3)
        mesh.vertices.foreach_get("co", flat)
        points = flat.reshape(-1, 3)
        matrix = np.array(evaluated.matrix_world)
        chunks.append(points @ matrix[:3, :3].T + matrix[:3, 3])
        evaluated.to_mesh_clear()
    return np.concatenate(chunks)


def stance(
    arm: bpy.types.Object, objects: list[bpy.types.Object], idle: bpy.types.Action
) -> tuple[np.ndarray, Vector]:
    """World vertices and hips of the figure as it stands: the rest pose, or the first idle
    frame where the rest pose lies elsewhere (more than 5 cm off at the hips)."""
    arm.data.pose_position = "REST"
    bpy.context.view_layer.update()
    rest_hips = arm.matrix_world @ arm.pose.bones["Hips"].head
    points = world_points(objects)
    arm.data.pose_position = "POSE"
    action_slot_fix(arm, idle)
    set_frame(bpy.context.scene, 0.0)
    idle_hips = arm.matrix_world @ arm.pose.bones["Hips"].head
    if (idle_hips - rest_hips).length > 0.05:
        return world_points(objects), idle_hips
    return points, rest_hips


def normalise(
    arm: bpy.types.Object, body: bpy.types.Object, height_m: float, idle: bpy.types.Action
) -> float:
    """Scale to height_m as it stands, feet on z = 0, hips over the origin; returns the factor."""
    points, _ = stance(arm, [body], idle)
    factor = height_m / float(points[:, 2].max() - points[:, 2].min())
    arm.scale = arm.scale * factor
    bpy.context.view_layer.update()
    points, hips = stance(arm, [body], idle)
    arm.location = arm.location - Vector((hips.x, hips.y, float(points[:, 2].min())))
    bpy.context.view_layer.update()
    return factor


def triangle_count(mesh: bpy.types.Mesh) -> int:
    """Triangles of a mesh after triangulation."""
    return sum(len(poly.vertices) - 2 for poly in mesh.polygons)


def weld(obj: bpy.types.Object) -> None:
    """Merge coincident vertices so the parts decimate as one surface."""
    mesh = obj.data
    flat = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", flat)
    points = flat.reshape(-1, 3)
    size = float(np.ptp(points, axis=0).max())
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=size * 2e-4)
    bm.to_mesh(mesh)
    bm.free()


def with_active(obj: bpy.types.Object) -> None:
    """Make obj the only selected and the active object."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def decimate(obj: bpy.types.Object, target: int) -> int:
    """Collapse-decimate below the armature to at most target triangles; returns the count."""
    with_active(obj)
    for _ in range(6):
        count = triangle_count(obj.data)
        if count <= target:
            break
        mod = obj.modifiers.new("decimate", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.use_collapse_triangulate = True
        mod.ratio = max(0.02, target / count * 0.985)
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
        bpy.ops.object.modifier_apply(modifier=mod.name)
        clean_mesh(obj.data)
    return triangle_count(obj.data)


def clean_mesh(mesh: bpy.types.Mesh) -> None:
    """Remove zero-area faces and loose parts the decimation leaves; fix invalid data."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-7, edges=bm.edges)
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(mesh)
    bm.free()
    mesh.validate(clean_customdata=False)


def clear_custom_normals(obj: bpy.types.Object) -> None:
    """Drop imported split normals; shading comes from the angle rule."""
    with_active(obj)
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except RuntimeError:
        pass


def finish_mesh(obj: bpy.types.Object, smooth_deg: float) -> None:
    """Split along colour borders, write COLOR_0 and _REGION per vertex, set smooth shading."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    region_layer = bm.faces.layers.int.get("crowd_region")
    colour_layer = bm.faces.layers.float_color.get("crowd_colour")

    def key(face: bmesh.types.BMFace) -> tuple:
        return (face[region_layer], tuple(round(c, 4) for c in face[colour_layer]))

    seams = [
        e
        for e in bm.edges
        if len(e.link_faces) == 2 and key(e.link_faces[0]) != key(e.link_faces[1])
    ]
    bmesh.ops.split_edges(bm, edges=seams)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    clean_mesh(mesh)
    face_region = np.empty(len(mesh.polygons), dtype=np.int32)
    mesh.attributes["crowd_region"].data.foreach_get("value", face_region)
    face_colour = np.empty(len(mesh.polygons) * 4, dtype=np.float32)
    mesh.attributes["crowd_colour"].data.foreach_get("color", face_colour)
    face_colour = face_colour.reshape(-1, 4)
    point_region = np.zeros(len(mesh.vertices), dtype=np.float32)
    point_colour = np.ones((len(mesh.vertices), 4), dtype=np.float32)
    for poly in mesh.polygons:
        for index in poly.vertices:
            point_region[index] = face_region[poly.index] / 4.0
            point_colour[index] = face_colour[poly.index]
    region = mesh.attributes.new("_REGION", "FLOAT", "POINT")
    region.data.foreach_set("value", point_region)
    colour = mesh.color_attributes.new("albedo", "FLOAT_COLOR", "POINT")
    colour.data.foreach_set("color", point_colour.ravel())
    mesh.color_attributes.active_color = colour
    mesh.color_attributes.render_color_index = mesh.color_attributes.find("albedo")
    mask = mesh.color_attributes.new("mask", "FLOAT_COLOR", "POINT")
    mask_values = np.zeros((len(mesh.vertices), 4), dtype=np.float32)
    mask_values[:, 3] = 1.0
    for channel, index in ((0, 1), (1, 2), (2, 3)):
        mask_values[:, channel] = (np.rint(point_region * 4) == index).astype(np.float32)
    mask.data.foreach_set("color", mask_values.ravel())
    mesh.color_attributes.active_color = colour
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(smooth_deg))


def single_material(obj: bpy.types.Object) -> None:
    """One matte material that shows the vertex colours."""
    material = bpy.data.materials.get("crowd_figure") or bpy.data.materials.new("crowd_figure")
    material.use_nodes = True
    tree = material.node_tree
    bsdf = principled(material)
    bsdf.inputs["Roughness"].default_value = 0.85
    bsdf.inputs["Metallic"].default_value = 0.0
    attr = tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "albedo"
    tree.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    obj.data.materials.clear()
    obj.data.materials.append(material)
    for poly in obj.data.polygons:
        poly.material_index = 0


def copy_object(obj: bpy.types.Object, name: str) -> bpy.types.Object:
    """Duplicate an object with its own mesh data, same parent and modifiers."""
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.name = name
    bpy.context.scene.collection.objects.link(copy)
    return copy


# ---------------------------------------------------------------- measurements


def to_gltf(point: Vector | np.ndarray) -> list[float]:
    """Blender (x, y, z) -> glTF (x, z, -y), rounded."""
    return [round(float(point[0]), 4), round(float(point[2]), 4), round(float(-point[1]), 4)]


def walk_speed(arm: bpy.types.Object, action: bpy.types.Action) -> float:
    """Ground speed that matches the walk clip, m/s: the planted foot's backward speed."""
    scene = bpy.context.scene
    action_slot_fix(arm, action)
    last = action.frame_range[1]
    steps = int(last * 8)
    tracks = {"Foot.L": [], "Foot.R": []}
    for k in range(steps + 1):
        set_frame(scene, last * k / steps)
        for name in tracks:
            tracks[name].append(np.array(arm.matrix_world @ arm.pose.bones[name].head))
    dt = last / steps / CLIP_FPS
    speeds = []
    for points in tracks.values():
        track = np.array(points)
        low = track[:, 2].min()
        planted = track[:, 2] <= low + 0.02
        for k in range(1, len(track) - 1):
            if planted[k - 1] and planted[k] and planted[k + 1]:
                speeds.append((track[k + 1, 1] - track[k - 1, 1]) / (2 * dt))
    return round(float(np.median(speeds)), 3) if speeds else 0.0


def seat_of(arm: bpy.types.Object, body: bpy.types.Object, action: bpy.types.Action) -> dict:
    """Seat contact in the middle of the sit clip: height of the seat and hip point (glTF)."""
    scene = bpy.context.scene
    action_slot_fix(arm, action)
    set_frame(scene, action.frame_range[1] / 2)
    points = world_points([body])
    groups = {g.index: g.name for g in body.vertex_groups}
    hips = arm.matrix_world @ arm.pose.bones["Hips"].head
    picked = []
    for vert in body.data.vertices:
        if not vert.groups:
            continue
        best = max(vert.groups, key=lambda g: g.weight)
        point = points[vert.index]
        # The buttocks: seat-bone vertices within 12 cm of the hips along the facing axis.
        if groups.get(best.group) in SEAT_BONES and abs(point[1] - hips.y) < 0.12:
            picked.append(vert.index)
    seat_z = float(np.percentile(points[picked, 2], 5)) if picked else 0.45
    knees = [arm.matrix_world @ arm.pose.bones[f"LowerLeg.{s}"].head for s in ("L", "R")]
    return {
        "heightM": round(seat_z, 3),
        "point": to_gltf(Vector((hips.x, hips.y, seat_z))),
        "kneeHeightM": round(float(max(k.z for k in knees)), 3),
        "frontM": round(float(-min(k.y for k in knees)), 3),
    }


# ---------------------------------------------------------------- export


EXPORT_KEYS: set[str] | None = None


def export_glb(path: Path, objects: list[bpy.types.Object], animations: bool) -> None:
    """Export the given objects as GLB; the exporter's unsupported options are skipped."""
    global EXPORT_KEYS
    if EXPORT_KEYS is None:
        EXPORT_KEYS = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    options = {
        "filepath": str(path),
        "export_format": "GLB",
        "use_selection": True,
        "export_yup": True,
        "export_apply": False,
        "export_normals": True,
        "export_tangents": False,
        "export_texcoords": False,
        "export_attributes": True,
        "export_materials": "EXPORT",
        "export_vertex_color": "ACTIVE",
        "export_all_vertex_colors": False,
        "export_active_vertex_color_when_no_material": True,
        "export_skins": True,
        "export_influence_nb": 4,
        "export_all_influences": False,
        "export_def_bones": False,
        "export_rest_position_armature": True,
        "export_animations": animations,
        "export_animation_mode": "ACTIONS",
        "export_force_sampling": True,
        "export_frame_step": 1,
        "export_frame_range": False,
        "export_optimize_animation_size": True,
        "export_anim_single_armature": True,
        "export_reset_pose_bones": True,
        "export_bake_animation": False,
        "export_morph": False,
        "export_cameras": False,
        "export_lights": False,
        "export_extras": False,
    }
    bpy.ops.export_scene.gltf(
        **{k: v for k, v in options.items() if k in EXPORT_KEYS or k == "filepath"}
    )


def push_to_nla(arm: bpy.types.Object, actions: dict[str, bpy.types.Action]) -> None:
    """One NLA track per clip, so the exporter writes each as an animation."""
    anim = arm.animation_data
    for track in list(anim.nla_tracks):
        anim.nla_tracks.remove(track)
    for name, action in actions.items():
        track = anim.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 0, action)
        strip.name = name
    anim.action = None


# ---------------------------------------------------------------- impostor


def emission_material(name: str, build: str) -> bpy.types.Material:
    """Unlit material for the impostor passes: albedo, mask or view-space normal."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    emit = tree.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0
    tree.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    if build in ("albedo", "mask"):
        attr = tree.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = build
        tree.links.new(attr.outputs["Color"], emit.inputs["Color"])
    else:
        geo = tree.nodes.new("ShaderNodeNewGeometry")
        to_cam = tree.nodes.new("ShaderNodeVectorTransform")
        to_cam.vector_type = "NORMAL"
        to_cam.convert_from = "WORLD"
        to_cam.convert_to = "CAMERA"
        tree.links.new(geo.outputs["Normal"], to_cam.inputs["Vector"])
        half = tree.nodes.new("ShaderNodeVectorMath")
        half.operation = "MULTIPLY_ADD"
        # Blender's camera space looks down +z; the atlas stores z towards the viewer.
        half.inputs[1].default_value = (0.5, 0.5, -0.5)
        half.inputs[2].default_value = (0.5, 0.5, 0.5)
        tree.links.new(to_cam.outputs["Vector"], half.inputs[0])
        tree.links.new(half.outputs["Vector"], emit.inputs["Color"])
    return material


def setup_impostor_scene() -> bpy.types.Object:
    """Camera and render settings for the impostor cells; returns the camera."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "32"
    scene.render.filter_size = 1.2
    if hasattr(scene, "eevee"):
        scene.eevee.taa_render_samples = 16
    world = bpy.data.worlds.new("black")
    world.color = (0, 0, 0)
    scene.world = world
    width, height, bottom = IMPOSTOR_BOX_M
    camera = bpy.data.objects.new("impostor_cam", bpy.data.cameras.new("impostor_cam"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type = "ORTHO"
    camera.data.sensor_fit = "VERTICAL"
    camera.data.ortho_scale = height
    camera.location = (0.0, -20.0, bottom + height / 2)
    camera.rotation_euler = (math.radians(90), 0.0, 0.0)
    camera.data.clip_start = 1.0
    camera.data.clip_end = 40.0
    return camera


def render_cell(path: Path, size: tuple[int, int]) -> np.ndarray:
    """Render the current frame into an (h, w, 4) float array, rows from the top, straight alpha."""
    scene = bpy.context.scene
    width, height, _ = IMPOSTOR_BOX_M
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    # Cells cover width x height metres: stretch the pixels horizontally.
    scene.render.pixel_aspect_x = width / height * size[1] / size[0]
    scene.render.pixel_aspect_y = 1.0
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(path), check_existing=False)
    w, h = image.size
    flat = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(flat)
    bpy.data.images.remove(image)
    pixels = flat.reshape(h, w, 4)[::-1].copy()
    alpha = pixels[:, :, 3:4]
    pixels[:, :, :3] = np.where(alpha > 1e-4, pixels[:, :, :3] / np.maximum(alpha, 1e-4), 0.0)
    return pixels


def pose_for_column(arm: bpy.types.Object, clips: dict[str, bpy.types.Action], column: str) -> bool:
    """Pose the figure for an atlas column; False if the figure has no such pose."""
    scene = bpy.context.scene
    if column.startswith("walk"):
        action = clips["walk"]
        phase = int(column[4:]) / IMPOSTOR_WALK_PHASES
        action_slot_fix(arm, action)
        set_frame(scene, action.frame_range[1] * phase)
        return True
    action = clips.get(column)
    if action is None:
        return False
    action_slot_fix(arm, action)
    set_frame(scene, 0.0 if column == "idle" else action.frame_range[1] / 2)
    return True


def srgb(linear: np.ndarray) -> np.ndarray:
    """Linear -> sRGB transfer, 0..1."""
    linear = np.clip(linear, 0.0, 1.0)
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)


def dilate(rgb: np.ndarray, alpha: np.ndarray, steps: int) -> np.ndarray:
    """Spread opaque colours into transparent pixels so filtering shows no dark fringe."""
    filled = alpha > 0.02
    out = rgb.copy()
    for _ in range(steps):
        total = np.zeros_like(out)
        count = np.zeros(filled.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)):
            shifted = np.roll(np.roll(filled, dy, 0), dx, 1)
            colour = np.roll(np.roll(out, dy, 0), dx, 1)
            total += colour * shifted[:, :, None]
            count += shifted
        grow = (~filled) & (count > 0)
        out[grow] = total[grow] / count[grow][:, None]
        filled = filled | grow
    return out


def downsample(rgba: np.ndarray) -> np.ndarray:
    """Halve an RGBA float image: colour weighted by alpha, plain mean where empty."""
    h, w = rgba.shape[0] // 2, rgba.shape[1] // 2
    blocks = rgba[: h * 2, : w * 2].reshape(h, 2, w, 2, 4)
    alpha = blocks[..., 3].sum(axis=(1, 3))
    weighted = (blocks[..., :3] * blocks[..., 3:4]).sum(axis=(1, 3))
    plain = blocks[..., :3].mean(axis=(1, 3))
    rgb = np.where(alpha[..., None] > 1e-4, weighted / np.maximum(alpha, 1e-4)[..., None], plain)
    return np.concatenate([rgb, (alpha / 4)[..., None]], axis=2)


def max_pool(rgb: np.ndarray) -> np.ndarray:
    """Halve an image keeping the largest value of each 2 x 2 block."""
    h, w = rgb.shape[0] // 2, rgb.shape[1] // 2
    return rgb[: h * 2, : w * 2].reshape(h, 2, w, 2, -1).max(axis=(1, 3))


def grow(rgb: np.ndarray) -> np.ndarray:
    """3 x 3 maximum filter: tint regions reach one texel into their neighbours."""
    out = rgb.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            out = np.maximum(out, np.roll(np.roll(rgb, dy, 0), dx, 1))
    return out


def flatten_empty(
    rgb: np.ndarray,
    alpha: np.ndarray,
    cell: tuple[int, int],
    steps: int,
    fill: tuple[float, float, float] | None,
) -> np.ndarray:
    """Dilate colours a few texels, then give the rest of each empty cell area one flat colour
    (the cell's mean, or fill): mipmaps stay clean and the PNG compresses."""
    out = dilate(rgb, alpha, steps)
    reached = alpha > 0.02
    for _ in range(steps):
        reached = grow(reached[..., None].astype(np.float32))[..., 0] > 0.5
    cw, ch = cell
    for y0 in range(0, rgb.shape[0], ch):
        for x0 in range(0, rgb.shape[1], cw):
            a = alpha[y0 : y0 + ch, x0 : x0 + cw]
            colour = (
                np.array(fill)
                if fill is not None
                else (
                    rgb[y0 : y0 + ch, x0 : x0 + cw][a > 0.5].mean(axis=0)
                    if (a > 0.5).any()
                    else np.array([0.5, 0.5, 0.5])
                )
            )
            block = out[y0 : y0 + ch, x0 : x0 + cw]
            block[~reached[y0 : y0 + ch, x0 : x0 + cw]] = colour
    return out


def save_png(pixels: np.ndarray, path: Path) -> None:
    """Write an (h, w, 4) array in 0..1 (rows from the top) as an 8-bit PNG, values as they are."""
    h, w = pixels.shape[:2]
    image = bpy.data.images.new(path.stem, w, h, alpha=True, float_buffer=False)
    image.colorspace_settings.name = "Non-Color"
    image.alpha_mode = "STRAIGHT"
    image.pixels.foreach_set(np.clip(pixels[::-1], 0, 1).astype(np.float32).ravel())
    image.filepath_raw = str(path)
    image.file_format = "PNG"
    image.save()
    bpy.data.images.remove(image)


def render_impostor(
    arm: bpy.types.Object, body: bpy.types.Object, clips: dict[str, bpy.types.Action], folder: Path
) -> dict:
    """Render 8 directions x 10 poses in three passes and write impostor_1024/512.png."""
    setup_impostor_scene()
    passes = {
        name: emission_material(f"impostor_{name}", name) for name in ("albedo", "mask", "normal")
    }
    base = arm.matrix_world.copy()
    cw, ch = IMPOSTOR_CELL_PX
    columns = len(IMPOSTOR_COLUMNS)
    rows = IMPOSTOR_DIRECTIONS
    full = {
        name: np.zeros((rows * ch, columns * cw, 4), dtype=np.float32)
        for name in ("albedo", "mask")
    }
    normal = np.zeros((rows * ch // 2, columns * cw // 2, 4), dtype=np.float32)
    present = {column: pose_for_column(arm, clips, column) for column in IMPOSTOR_COLUMNS}
    original = list(body.data.materials)
    with tempfile.TemporaryDirectory() as tmp:
        cell_file = Path(tmp) / "cell.exr"
        for name, material in passes.items():
            body.data.materials.clear()
            body.data.materials.append(material)
            half = name == "normal"
            size = (cw // 2, ch // 2) if half else (cw, ch)
            for d in range(rows):
                arm.matrix_world = Matrix.Rotation(-d * 2 * math.pi / rows, 4, "Z") @ base
                for c, column in enumerate(IMPOSTOR_COLUMNS):
                    if not present[column]:
                        continue
                    pose_for_column(arm, clips, column)
                    cell = render_cell(cell_file, size)
                    target = normal if half else full[name]
                    target[d * size[1] : (d + 1) * size[1], c * size[0] : (c + 1) * size[0]] = cell
    arm.matrix_world = base
    body.data.materials.clear()
    for material in original:
        body.data.materials.append(material)
    albedo = full["albedo"]
    coverage = albedo[..., 3]
    albedo_rgb = srgb(flatten_empty(albedo[..., :3], coverage, (cw, ch), 3, None))
    # Masks: any tinted texel marks its 2 x 2 block, then one more texel around, so a tinted
    # pixel always samples a full tint (no white fringe); the shader normalises overlaps.
    mask_full = full["mask"][..., :3] * (full["mask"][..., 3:4] > 0.1)
    mask = grow(max_pool(mask_full))
    normal_rgb = flatten_empty(
        normal[..., :3], normal[..., 3], (cw // 2, ch // 2), 2, (0.5, 0.5, 1.0)
    )
    # Only x and y are stored (6 bits each, z = sqrt(1 - x^2 - y^2) in the shader): the
    # constant blue channel and the coarser steps halve the compressed size.
    normal_rgb[..., :2] = np.floor(np.clip(normal_rgb[..., :2], 0, 1) * 63 + 0.5) / 63
    normal_rgb[..., 2] = 1.0
    width = columns * cw
    atlas = np.zeros((1024, 1024, 4), dtype=np.float32)
    atlas[: rows * ch, :width, :3] = albedo_rgb
    atlas[: rows * ch, :width, 3] = coverage
    atlas[: rows * ch // 2, width : width + width // 2, :3] = mask
    atlas[512 : 512 + rows * ch // 2, width : width + width // 2, :3] = normal_rgb
    atlas[:, width:, 3] = 1.0
    save_png(atlas, folder / "impostor_1024.png")
    small = np.zeros((512, 512, 4), dtype=np.float32)
    small[:, : width // 2] = downsample(atlas[:, :width])
    small[:256, width // 2 : width // 2 + width // 4, :3] = max_pool(mask)
    small[256:, width // 2 : width // 2 + width // 4] = downsample(
        atlas[512:, width : width + width // 2]
    )
    small[:, width // 2 :, 3] = 1.0
    save_png(small, folder / "impostor_512.png")
    return {"columns": list(IMPOSTOR_COLUMNS), "present": present}


# ---------------------------------------------------------------- figure


def build_figure(spec: FigureSpec, src: Path, out_dir: Path, impostor: bool) -> dict:
    """Build one figure into out_dir/<name>/; returns its build record."""
    reset_scene()
    bpy.context.scene.render.fps = 24
    arm, meshes = import_figure(src / spec.source_id / "model.glb")
    source_triangles = sum(triangle_count(o.data) for o in meshes)
    defaults = tag_faces(spec, meshes, gltf_colours(src / spec.source_id / "model.glb"))
    body = join_meshes(meshes)
    removed = drop_bones(arm, body, spec.family)
    clips = bake_own_clips(arm, spec)
    bpy.context.scene.render.fps = CLIP_FPS
    if spec.family == "modular":
        donor = spec_by_name(SIT_DONOR[spec.sex])
        bpy.context.scene.render.fps = 24
        clips["sit"] = retarget_sit(arm, src / donor.source_id / "model.glb", clips["idle"])
        bpy.context.scene.render.fps = CLIP_FPS
    remove_source_actions(list(clips.values()))
    factor = normalise(arm, body, spec.height_m, clips["idle"])
    weld(body)
    clear_custom_normals(body)
    lod0 = copy_object(body, "lod0")
    lod1 = copy_object(body, "lod1")
    bpy.data.objects.remove(body, do_unlink=True)
    tris0 = decimate(lod0, LOD0_TRIANGLES)
    tris1 = decimate(lod1, LOD1_TRIANGLES)
    for obj in (lod0, lod1):
        finish_mesh(obj, 40.0)
        single_material(obj)
    tris0, tris1 = triangle_count(lod0.data), triangle_count(lod1.data)
    folder = out_dir / spec.name
    folder.mkdir(parents=True, exist_ok=True)
    speed = walk_speed(arm, clips["walk"])
    seat = None
    if "sit" in clips:
        clips["sit"] = lift_sit(arm, lod0, clips["sit"])
        seat = seat_of(arm, lod0, clips["sit"])
    rest, _ = stance(arm, [lod0], clips["idle"])
    lod1.hide_render = True
    atlas = render_impostor(arm, lod0, clips, folder) if impostor else None
    lod1.hide_render = False
    for obj in (lod0, lod1):
        for name in ("crowd_region", "crowd_colour", "mask"):
            if name in obj.data.attributes:
                obj.data.attributes.remove(obj.data.attributes[name])
    push_to_nla(arm, clips)
    export_glb(folder / "lod0.glb", [arm, lod0], animations=True)
    export_glb(folder / "lod1.glb", [arm, lod1], animations=False)
    clip_info = {
        name: {
            "seconds": round(action.frame_range[1] / CLIP_FPS, 4),
            "keys": int(action.frame_range[1]) + 1,
            "loop": True,
        }
        for name, action in clips.items()
    }
    record = {
        "name": spec.name,
        "triangles": {"source": source_triangles, "lod0": tris0, "lod1": tris1},
        "joints": len(arm.data.bones),
        "removed_bones": len(removed),
        "scale_factor": round(factor, 5),
        "height_m": round(float(rest[:, 2].max() - rest[:, 2].min()), 3),
        "bounds_rest": {"min": to_gltf(rest.min(axis=0)), "max": to_gltf(rest.max(axis=0))},
        "walk_speed_mps": speed,
        "seat": seat,
        "clips": clip_info,
        "default_tints_linear": defaults,
        "impostor": atlas,
    }
    (folder / "build.json").write_text(json.dumps(record, indent=1), encoding="utf-8")
    LOG.info(
        "%s: lod0 %d, lod1 %d tris, %.2f m/s, clips %s",
        spec.name,
        tris0,
        tris1,
        speed,
        sorted(clips),
    )
    return record


def main() -> None:
    """Parse the arguments after '--' and build the figures."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(prog="asset_crowd_build", description=__doc__)
    parser.add_argument("--only", default="", help="comma separated figure names")
    parser.add_argument("--src", default=str(SOURCE_DIR))
    parser.add_argument("--out", default=str(STAGING_DIR))
    parser.add_argument("--no-impostor", action="store_true")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    names = [n for n in args.only.split(",") if n]
    specs = [spec_by_name(n) for n in names] if names else SPECS
    for spec in specs:
        build_figure(spec, Path(args.src), Path(args.out), not args.no_impostor)


if __name__ == "__main__":
    main()
