"""Build rigged game figures from MakeHuman parts (MPFB 2) with clips from the Universal
Animation Library (Quaternius, CC0), on the 24-joint skeleton of the game figures.

Run headless with a portable Blender user directory that holds MPFB and its CC0 assets:
  BLENDER_USER_RESOURCES=<dir> blender --background --factory-startup
      --python char_mpfb_build.py -- --spec cast.json --anim UAL1_Standard.glb --out <dir>

The spec lists figures (phenotype, proxy, skin, eyes, brows, lashes, hair, clothes) and the
clip map (game clip name -> library clip name). Per figure the script:
1. builds the human with the MPFB game_engine rig (UE mannequin bone names),
2. bakes the clothes masks into the body proxy and drops the base mesh,
3. renames the skeleton to the game names (Hips, Spine02 .. Head, LeftUpLeg ..) and merges the
   finger, root and twist weights into the kept joints (22 deforming joints + 2 head markers),
4. retargets every clip by bone direction (rest poses differ: A-pose against T-pose),
5. exports a GLB, Y-up, metres, one NLA track per clip.
"""

from __future__ import annotations

import argparse
import importlib
import json
import logging
import math
import sys
from pathlib import Path
from types import ModuleType

import addon_utils
import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

LOG = logging.getLogger("char_mpfb_build")
MPFB = "bl_ext.user_default.mpfb"

# MPFB game_engine bone -> game joint name (same names as the Street-of-SEC roster rigs).
RENAME = {
    "pelvis": "Hips",
    "spine_01": "Spine02",
    "spine_02": "Spine01",
    "spine_03": "Spine",
    "neck_01": "neck",
    "head": "Head",
    "clavicle_l": "LeftShoulder",
    "upperarm_l": "LeftArm",
    "lowerarm_l": "LeftForeArm",
    "hand_l": "LeftHand",
    "clavicle_r": "RightShoulder",
    "upperarm_r": "RightArm",
    "lowerarm_r": "RightForeArm",
    "hand_r": "RightHand",
    "thigh_l": "LeftUpLeg",
    "calf_l": "LeftLeg",
    "foot_l": "LeftFoot",
    "ball_l": "LeftToeBase",
    "thigh_r": "RightUpLeg",
    "calf_r": "RightLeg",
    "foot_r": "RightFoot",
    "ball_r": "RightToeBase",
}
# Animation library bone (UE mannequin names) for each game joint.
SOURCE = {game: ("Head" if mpfb == "head" else mpfb) for mpfb, game in RENAME.items()}
HEAD_MARKERS = ("head_end", "headfront")
# Joints whose rest direction is aligned to the library's T-pose; the torso keeps its own.
LIMBS = {
    f"{side}{part}"
    for side in ("Left", "Right")
    for part in ("Shoulder", "Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot", "ToeBase")
}


def parse_args() -> argparse.Namespace:
    """Parse the arguments after Blender's '--'."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--spec", required=True, type=Path)
    p.add_argument("--anim", required=True, type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--only", default="", help="comma separated figure ids")
    return p.parse_args(argv)


def mpfb_module(name: str) -> ModuleType:
    """Import a module of the MPFB extension."""
    return importlib.import_module(f"{MPFB}.{name}")


def build_human(fig: dict) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Build one MPFB human from a figure spec; return (rig, base mesh)."""
    hs = mpfb_module("services.humanservice").HumanService
    info = hs._create_default_human_info_dict()
    pheno = info["phenotype"]
    for key, value in fig.get("phenotype", {}).items():
        if key == "race":
            pheno["race"] = dict(value)
        else:
            pheno[key] = value
    info["name"] = fig["id"]
    info["rig"] = "game_engine"
    info["proxy"] = fig.get("proxy", "")
    info["eyes"] = fig.get("eyes", "low-poly.mhclo")
    info["eyebrows"] = fig.get("eyebrows", "")
    info["eyelashes"] = fig.get("eyelashes", "")
    info["hair"] = fig.get("hair", "")
    info["clothes"] = list(fig.get("clothes", []))
    info["skin_mhmat"] = fig["skin"]
    info["skin_material_type"] = "GAMEENGINE"
    info["eyes_material_type"] = "MAKESKIN"
    info["clothes_material_type"] = "MAKESKIN"
    settings = hs.get_default_deserialization_settings()
    settings["subdiv_levels"] = 0
    basemesh = hs.deserialize_from_dict(info, settings)
    rig = basemesh.parent
    if rig is None or rig.type != "ARMATURE":
        raise RuntimeError(f"{fig['id']}: no rig")
    return rig, basemesh


def bake_masks(obj: bpy.types.Object) -> None:
    """Delete the vertices hidden by MASK modifiers and remove those modifiers."""
    masks = [m for m in obj.modifiers if m.type == "MASK" and m.vertex_group]
    if not masks:
        return
    drop: set[int] = set()
    for mod in masks:
        group = obj.vertex_groups.get(mod.vertex_group)
        index = group.index if group else -1
        for v in obj.data.vertices:
            inside = any(g.group == index and g.weight > mod.threshold for g in v.groups)
            if inside == mod.invert_vertex_group:
                drop.add(v.index)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in sorted(drop)], context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    for mod in masks:
        obj.modifiers.remove(mod)
    LOG.info("%s: %d vertices under clothes removed", obj.name, len(drop))


def figure_meshes(rig: bpy.types.Object, basemesh: bpy.types.Object) -> list[bpy.types.Object]:
    """Meshes deformed by the rig, without the base mesh."""
    return [
        o
        for o in bpy.data.objects
        if o.type == "MESH"
        and o is not basemesh
        and any(m.type == "ARMATURE" and m.object is rig for m in o.modifiers)
    ]


def kept_ancestor(bone: bpy.types.Bone) -> str | None:
    """Nearest ancestor (or self) that survives the reduction, as an MPFB name."""
    while bone is not None:
        if bone.name in RENAME:
            return bone.name
        bone = bone.parent
    return None


def reduce_skeleton(rig: bpy.types.Object, meshes: list[bpy.types.Object]) -> None:
    """Merge weights of dropped bones into kept ones, delete them, rename to game names."""
    target = {b.name: kept_ancestor(b) for b in rig.data.bones}
    for obj in meshes:
        groups = {g.index: g.name for g in obj.vertex_groups}
        for mpfb_name in RENAME:
            if obj.vertex_groups.get(mpfb_name) is None:
                obj.vertex_groups.new(name=mpfb_name)
        for v in obj.data.vertices:
            moved: dict[str, float] = {}
            for g in v.groups:
                name = groups[g.group]
                if name in target and target[name] not in (None, name):
                    moved[target[name]] = moved.get(target[name], 0.0) + g.weight
                    g.weight = 0.0
            for name, weight in moved.items():
                obj.vertex_groups[name].add([v.index], weight, "ADD")
        for name in list(groups.values()):
            if name in target and name not in RENAME:
                obj.vertex_groups.remove(obj.vertex_groups[name])
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    edit = rig.data.edit_bones
    pelvis = edit["pelvis"]
    pelvis.parent = None
    for eb in list(edit):
        if eb.name not in RENAME:
            edit.remove(eb)
    head = edit["head"]
    length = (head.tail - head.head).length
    end = edit.new(HEAD_MARKERS[0])
    end.head = head.tail
    end.tail = head.tail + (head.tail - head.head).normalized() * length * 0.3
    end.parent = head
    front = edit.new(HEAD_MARKERS[1])
    front.head = head.head.lerp(head.tail, 0.5) + Vector((0.0, -0.1, 0.0))
    front.tail = front.head + Vector((0.0, -0.03, 0.0))
    front.parent = head
    bpy.ops.object.mode_set(mode="OBJECT")
    for name in HEAD_MARKERS:
        rig.data.bones[name].use_deform = False
    for mpfb_name, game_name in RENAME.items():
        rig.data.bones[mpfb_name].name = game_name
    for obj in meshes:
        for mpfb_name, game_name in RENAME.items():
            group = obj.vertex_groups.get(mpfb_name)
            if group is not None:
                group.name = game_name


def depth(bone: bpy.types.Bone) -> int:
    """Number of ancestors of a bone."""
    n = 0
    while bone.parent is not None:
        bone = bone.parent
        n += 1
    return n


def swing(from_dir: Vector, to_dir: Vector) -> Quaternion:
    """Shortest rotation taking one direction onto another."""
    return from_dir.normalized().rotation_difference(to_dir.normalized())


def load_library(path: Path) -> bpy.types.Object:
    """Import the animation library GLB and return its armature (meshes removed)."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == "ARMATURE")
    for o in new:
        if o.type == "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    return arm


def set_action(obj: bpy.types.Object, action: bpy.types.Action) -> None:
    """Assign an action and its first slot to an object."""
    obj.animation_data_create()
    obj.animation_data.action = action
    if hasattr(obj.animation_data, "action_slot") and len(action.slots) > 0:
        obj.animation_data.action_slot = action.slots[0]


def retarget(src: bpy.types.Object, tgt: bpy.types.Object, clip: str, name: str) -> float:
    """Bake one library clip onto the game rig as an NLA track; return its length, seconds."""
    action = bpy.data.actions[clip]
    set_action(src, action)
    f0, f1 = action.frame_range
    steps = max(int(round(f1 - f0)), 1)
    sw = src.matrix_world
    tw = tgt.matrix_world
    src_rest = {g: sw @ src.data.bones[s].matrix_local for g, s in SOURCE.items()}
    tgt_bones = sorted(tgt.data.bones, key=depth)
    tgt_rest = {b.name: tw @ b.matrix_local for b in tgt_bones}
    # Swing that lays each target limb onto the library's rest direction (A- to T-pose).
    align: dict[str, Quaternion] = {}
    for b in tgt_bones:
        if b.name not in SOURCE:
            continue
        if b.name not in LIMBS:
            align[b.name] = Quaternion()
            continue
        sb = src.data.bones[SOURCE[b.name]]
        s_dir = sw.to_3x3() @ (sb.tail_local - sb.head_local)
        t_dir = tw.to_3x3() @ (b.tail_local - b.head_local)
        align[b.name] = swing(t_dir, s_dir)
    hips_ratio = tgt_rest["Hips"].translation.z / max(src_rest["Hips"].translation.z, 1e-6)
    out = bpy.data.actions.new(name)
    set_action(tgt, out)
    for pb in tgt.pose.bones:
        pb.rotation_mode = "QUATERNION"
    scene = bpy.context.scene
    for k in range(steps + 1):
        frame = f0 + (f1 - f0) * k / steps
        scene.frame_set(int(math.floor(frame)), subframe=frame - math.floor(frame))
        posed: dict[str, Matrix] = {}
        for b in tgt_bones:
            rest = tgt_rest[b.name]
            parent = b.parent
            if b.name in SOURCE:
                s_pose = sw @ src.pose.bones[SOURCE[b.name]].matrix
                delta = s_pose.to_quaternion() @ src_rest[b.name].to_quaternion().inverted()
                rot = delta @ align[b.name] @ rest.to_quaternion()
                if parent is None:
                    shift = (s_pose.translation - src_rest[b.name].translation) * hips_ratio
                    loc = rest.translation + shift
                else:
                    local = tgt_rest[parent.name].inverted() @ rest
                    loc = (posed[parent.name] @ local).translation
                world = Matrix.LocRotScale(loc, rot, None)
            else:
                world = posed[parent.name] @ tgt_rest[parent.name].inverted() @ rest
            posed[b.name] = world
            if parent is None:
                basis = rest.inverted() @ world
            else:
                local_rest = tgt_rest[parent.name].inverted() @ rest
                basis = local_rest.inverted() @ posed[parent.name].inverted() @ world
            pb = tgt.pose.bones[b.name]
            pb.rotation_quaternion = basis.to_quaternion()
            pb.location = basis.translation if parent is None else Vector()
            # Keys on whole frames: a loop of 22.4 frames becomes 22, about 2 % faster.
            pb.keyframe_insert("rotation_quaternion", frame=k)
            if parent is None:
                pb.keyframe_insert("location", frame=k)
    # Sanity check: hand, foot and head of library and figure at the first frame, world metres.
    scene.frame_set(0)
    bpy.context.view_layer.update()
    for joint in ("LeftHand", "LeftFoot", "Head"):
        sp = (sw @ src.pose.bones[SOURCE[joint]].matrix).translation
        tp = (tw @ tgt.pose.bones[joint].matrix).translation
        LOG.info(
            "%s %s src %s tgt %s",
            name,
            joint,
            tuple(round(v, 2) for v in sp),
            tuple(round(v, 2) for v in tp),
        )
    track = tgt.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, out)
    if hasattr(strip, "action_slot") and len(out.slots) > 0:
        strip.action_slot = out.slots[0]
    tgt.animation_data.action = None
    return steps / scene.render.fps


def export(rig: bpy.types.Object, meshes: list[bpy.types.Object], path: Path) -> None:
    """Export rig and meshes as GLB with one animation per NLA track."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in [rig, *meshes]:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = rig
    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion()
        pb.location = Vector()
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_force_sampling=True,
        export_frame_step=1,
        export_skins=True,
        export_morph=False,
        export_def_bones=False,
        export_image_format="AUTO",
    )


CUTOUT_HINTS = ("beard", "moustache", "mustache")


def material_roles(meshes: list[bpy.types.Object]) -> None:
    """Name materials by role; only hair, brows, lashes and beards keep their alpha.

    Body, clothes and eyes become opaque (the skin texture is transparent outside its UV
    islands, which made the whole body alpha-blended). The role prefix ("cutout:" or
    "opaque:") tells char_glb_fix.py the glTF alpha mode.
    """
    objectservice = mpfb_module("services.objectservice").ObjectService
    for obj in meshes:
        kind = objectservice.get_object_type(obj).lower()
        cutout = kind in ("hair", "eyebrows", "eyelashes") or any(
            h in obj.name.lower() for h in CUTOUT_HINTS
        )
        for slot in obj.material_slots:
            mat = slot.material
            if mat is None or mat.name.startswith(("cutout:", "opaque:")):
                continue
            if not cutout and mat.node_tree is not None:
                for node in mat.node_tree.nodes:
                    if node.type == "BSDF_PRINCIPLED":
                        for link in list(node.inputs["Alpha"].links):
                            mat.node_tree.links.remove(link)
                        node.inputs["Alpha"].default_value = 1.0
            role = "cutout" if cutout else "opaque"
            mat.name = f"{role}:{kind or 'mesh'}:{obj.name.split('.')[-1]}"


def mesh_report(meshes: list[bpy.types.Object]) -> dict:
    """Triangles and materials per mesh."""
    out = {}
    for o in meshes:
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        out[o.name] = {"tris": tris, "materials": [m.name for m in o.data.materials if m]}
    return out


def main() -> None:
    """Build every figure of the spec."""
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    args = parse_args()
    spec = json.loads(args.spec.read_text(encoding="utf-8"))
    only = {s for s in args.only.split(",") if s}
    args.out.mkdir(parents=True, exist_ok=True)
    report = {}
    for fig in spec["figures"]:
        if only and fig["id"] not in only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        addon_utils.enable(MPFB, default_set=True, persistent=True)
        bpy.context.scene.render.fps = 24
        rig, basemesh = build_human(fig)
        meshes = figure_meshes(rig, basemesh)
        if not fig.get("proxy"):
            meshes.append(basemesh)
        for obj in meshes:
            bake_masks(obj)
        if fig.get("proxy"):
            bpy.data.objects.remove(basemesh, do_unlink=True)
        reduce_skeleton(rig, meshes)
        material_roles(meshes)
        src = load_library(args.anim)
        lengths = {name: retarget(src, rig, clip, name) for name, clip in spec["clips"].items()}
        bpy.data.objects.remove(src, do_unlink=True)
        path = args.out / f"{fig['id']}.glb"
        export(rig, meshes, path)
        report[fig["id"]] = {
            "file": str(path),
            "bytes": path.stat().st_size,
            "meshes": mesh_report(meshes),
            "tris": sum(v["tris"] for v in mesh_report(meshes).values()),
            "bones": [b.name for b in rig.data.bones],
            "clips_s": lengths,
        }
        LOG.info(
            "%s: %d bytes, %d tris",
            fig["id"],
            report[fig["id"]]["bytes"],
            report[fig["id"]]["tris"],
        )
    (args.out / "build-report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("BUILD", json.dumps({k: (v["bytes"], v["tris"]) for k, v in report.items()}))


if __name__ == "__main__":
    main()
