"""Build the cohort cast: the Pablo placeholder and six invented cohort hackers.

The flatmates (BrainOrb, BitBlitBoi, Franchovy, Shadrach) are Street of SEC roster characters
with their own game builds (naped_snow/local-models/game-models.json); they are not built here.

Realistic but simple figures from CC0 MakeHuman parts (MPFB 2), dressed and recoloured by
char_dress.py, on the 24-joint game rig with clips from the Quaternius Universal Animation
Library (CC0). Every figure is invented: no likeness of a real person is intended (Pablo is a
placeholder host without likeness). Each GLB holds one mesh with two atlas materials.

Run headless with a portable Blender user directory that holds MPFB and the CC0 assets:
  BLENDER_USER_RESOURCES=<dir> blender --background --factory-startup
      --python char_cohort_flat.py -- --anim UAL1_Standard.glb --out <dir> [--only pablo]
Writes <out>/<id>.glb (raw, before packing), cohort-flat.json (cast sheet for the game) and
build-report.json. Pack with char_cohort_pack.py.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import logging
import math
import sys
from pathlib import Path
from types import ModuleType

import addon_utils
import bpy
from mathutils import Matrix, Quaternion, Vector

HERE = Path(__file__).resolve().parent
LOG = logging.getLogger("char_cohort_flat")

ORANGE = "#f7931a"
# Game clip -> source: a library clip, "calm" (synthetic stand) or "calm_legs:<clip>" (the
# clip above the hips on calm legs). The library idle stands wide and sporty, which reads as
# a fighter's stance on a quiet NPC, so idle is synthetic and talk keeps only its gestures.
CLIPS = {
    "idle": "calm",
    "walk": "Walk_Loop",
    "run": "Jog_Fwd_Loop",
    "sit": "Sitting_Idle_Loop",
    "talk": "calm_legs:Idle_Talking_Loop",
}
# Calm stand: arm and leg angle from vertical, elbow bend, breathing, head motion, hip sway.
CALM = {
    "seconds": 4.0,
    "arm_deg": 8.0,
    "leg_deg": 2.5,
    "elbow_deg": 12.0,
    "breath_deg": 0.9,
    "head_deg": 2.0,
    "sway_m": 0.003,
}
LEGS = {"Hips"} | {
    f"{s}{p}" for s in ("Left", "Right") for p in ("UpLeg", "Leg", "Foot", "ToeBase")
}
# Garments whose texture is a white silhouette on black instead of an alpha cut: texels darker
# than this luma are holes (their faces are removed).
SILHOUETTE = {"joepal_crude_t-shirt_female": 0.25}
# Shoes and dense garments are decimated to these triangle counts.
MAX_TRIS = {"shoes": 1100, "garment": 5200, "hair": 4000}

EYES = {"eyes": "low-poly.mhclo", "eyebrows": "eyebrow001.mhclo", "eyelashes": "eyelashes01.mhclo"}
MALE = {"proxy": "male1591.proxy", **EYES}
FEMALE = {"proxy": "female1605.proxy", **EYES}

CAST: list[dict] = [
    {
        **MALE,
        "id": "pablo",
        "name": "Pablo",
        "role": "host placeholder without likeness: sand shirt, badge on a lanyard",
        "height_m": 1.78,
        "phenotype": {
            "gender": 1.0,
            "age": 0.62,
            "muscle": 0.55,
            "weight": 0.6,
            "height": 0.51,
            "race": {"caucasian": 0.8, "african": 0.1, "asian": 0.1},
        },
        "skin": "middleage_caucasian_male.mhmat",
        "hair": "short02.mhclo",
        "clothes": ["male_casualsuit06.mhclo", "shoes02.mhclo"],
        "paint": {
            "male_casualsuit06": [
                {"region": "upper", "colour": "#d8c39b", "clean": True},
                {"region": "lower", "colour": "#968466", "detail": 0.9},
            ],
            "shoes02": [{"colour": "#6b4a2f"}],
            "short02": [{"colour": "#3a2a1f"}],
        },
        "wear": [{"kind": "lanyard", "cord": ORANGE, "card": "#f3f0e8"}],
    },
    {
        **MALE,
        "id": "hacker_bandana",
        "name": "Cohort hacker (bandana)",
        "role": "cohort: pirate bandana, charcoal hoodie, orange cords",
        "height_m": 1.8,
        "phenotype": {
            "gender": 1.0,
            "age": 0.54,
            "muscle": 0.6,
            "weight": 0.5,
            "height": 0.465,
            "race": {"african": 0.85, "caucasian": 0.15, "asian": 0.0},
        },
        "skin": "young_african_male.mhmat",
        "hair": "",
        "clothes": ["male_casualsuit02.mhclo", "shoes03.mhclo", "wdg_scruffy_beard.mhclo"],
        "paint": {
            "male_casualsuit02": [
                {"region": "upper", "colour": "#363940", "clean": True},
                {"region": "lower", "colour": "#1c1d20", "detail": 0.9},
            ],
        },
        "wear": [
            {
                "kind": "hoodie",
                "garment": "male_casualsuit02",
                "colour": "#363940",
                "strings": ORANGE,
            },
            {"kind": "bandana", "colour": "#a3161d", "dots": "#f2eee6"},
        ],
    },
    {
        **FEMALE,
        "id": "hacker_headscarf",
        "name": "Cohort hacker (headscarf)",
        "role": "cohort: orange pirate headscarf, black tee, laptop backpack",
        "height_m": 1.66,
        "phenotype": {
            "gender": 0.0,
            "age": 0.5,
            "muscle": 0.5,
            "weight": 0.4,
            "height": 0.59,
            "race": {"asian": 0.9, "caucasian": 0.1, "african": 0.0},
        },
        "skin": "young_asian_female.mhmat",
        "hair": "long01.mhclo",
        "clothes": [
            "joepal_crude_t-shirt_female.mhclo",
            "cortu_jeans_shorts.mhclo",
            "shoes05.mhclo",
        ],
        "paint": {
            "joepal_crude_t-shirt_female": [{"colour": "#1f2024"}],
            "long01": [{"colour": "#18130f"}],
        },
        "wear": [
            {"kind": "loosen", "garment": "joepal_crude_t-shirt_female", "amount": 0.006},
            {
                "kind": "hide_under",
                "garment": "cortu_jeans_shorts",
                "cover": "joepal_crude_t-shirt_female",
            },
            {"kind": "headscarf", "colour": "#e8851a", "dots": "#fff4e2"},
            {"kind": "backpack", "colour": "#26282c", "accent": ORANGE, "straps": "#1b1c1f"},
        ],
    },
    {
        **MALE,
        "id": "hacker_eyepatch",
        "name": "Cohort hacker (eyepatch)",
        "role": "cohort: eyepatch gag, Breton stripes, ginger beard, messenger bag",
        "height_m": 1.76,
        "phenotype": {
            "gender": 1.0,
            "age": 0.56,
            "muscle": 0.5,
            "weight": 0.55,
            "height": 0.5,
            "race": {"caucasian": 0.95, "african": 0.0, "asian": 0.05},
        },
        "skin": "young_caucasian_male.mhmat",
        "hair": "short02.mhclo",
        "clothes": [
            "elvs_crude_t-shirt_male.mhclo",
            "cortu_cargo_pants.mhclo",
            "shoes02.mhclo",
            "wdg_scruffy_beard.mhclo",
        ],
        "paint": {
            "elvs_crude_t-shirt_male": [
                {"op": "stripes", "colours": ["#f1ede4", "#1d2a4d"], "period": 0.042}
            ],
            "cortu_cargo_pants": [{"colour": "#7a7155"}],
            "shoes02": [{"colour": "#3b3b3d"}],
            "short02": [{"colour": "#8a4a22"}],
            "wdg_scruffy_beard": [{"colour": "#7a3f1c"}],
        },
        "wear": [
            {"kind": "loosen", "garment": "elvs_crude_t-shirt_male", "amount": 0.007},
            {
                "kind": "hide_under",
                "garment": "cortu_cargo_pants",
                "cover": "elvs_crude_t-shirt_male",
            },
            {"kind": "eyepatch", "colour": "#141414"},
            {"kind": "messenger", "colour": "#7a5c3a", "flap": "#5e4529", "strap": "#202020"},
        ],
    },
    {
        **FEMALE,
        "id": "hacker_afro",
        "name": "Cohort hacker (afro)",
        "role": "cohort: orange headband, heather hoodie with orange cords",
        "height_m": 1.74,
        "phenotype": {
            "gender": 0.0,
            "age": 0.52,
            "muscle": 0.55,
            "weight": 0.5,
            "height": 0.545,
            "race": {"african": 0.9, "caucasian": 0.1, "asian": 0.0},
        },
        "skin": "young_african_female.mhmat",
        "hair": "afro01.mhclo",
        "clothes": ["male_casualsuit02.mhclo", "shoes05.mhclo"],
        "paint": {
            "male_casualsuit02": [{"region": "upper", "colour": "#8f9298", "clean": True}],
            "afro01": [{"colour": "#15100c"}],
        },
        "wear": [
            {
                "kind": "hoodie",
                "garment": "male_casualsuit02",
                "colour": "#8f9298",
                "strings": ORANGE,
            },
            {"kind": "headband", "colour": ORANGE},
        ],
    },
    {
        **MALE,
        "id": "hacker_og",
        "name": "Cohort hacker (OG)",
        "role": "cohort: the old cypherpunk, grey beard, black hoodie, messenger bag",
        "height_m": 1.74,
        "phenotype": {
            "gender": 1.0,
            "age": 0.78,
            "muscle": 0.45,
            "weight": 0.65,
            "height": 0.43,
            "race": {"african": 0.6, "caucasian": 0.3, "asian": 0.1},
        },
        "skin": "middleage_african_male.mhmat",
        "hair": "short04.mhclo",
        "clothes": ["male_casualsuit02.mhclo", "shoes03.mhclo", "wdg_scruffy_beard.mhclo"],
        "paint": {
            "male_casualsuit02": [
                {"region": "upper", "colour": "#141518", "clean": True},
                {"region": "lower", "colour": "#3a3d42", "detail": 0.9},
            ],
            "short04": [{"colour": "#9b9a95"}],
            "wdg_scruffy_beard": [{"colour": "#a6a49e"}],
        },
        "wear": [
            {
                "kind": "hoodie",
                "garment": "male_casualsuit02",
                "colour": "#141518",
                "strings": ORANGE,
            },
            {"kind": "messenger", "colour": "#2e3034", "flap": "#232528", "strap": ORANGE},
        ],
    },
    {
        **FEMALE,
        "id": "hacker_ponytail",
        "name": "Cohort hacker (ponytail)",
        "role": "cohort: auburn ponytail, olive tee, black cargo, orange backpack",
        "height_m": 1.68,
        "phenotype": {
            "gender": 0.0,
            "age": 0.5,
            "muscle": 0.5,
            "weight": 0.45,
            "height": 0.55,
            "race": {"caucasian": 0.6, "asian": 0.2, "african": 0.2},
        },
        "skin": "young_caucasian_female.mhmat",
        "hair": "ponytail01.mhclo",
        "clothes": [
            "joepal_crude_t-shirt_female.mhclo",
            "cortu_cargo_pants.mhclo",
            "shoes05.mhclo",
        ],
        "paint": {
            "joepal_crude_t-shirt_female": [{"colour": "#5a6340"}],
            "cortu_cargo_pants": [{"colour": "#1f2023"}],
            "ponytail01": [{"colour": "#5c2c19"}],
        },
        "wear": [
            {"kind": "loosen", "garment": "joepal_crude_t-shirt_female", "amount": 0.006},
            {
                "kind": "hide_under",
                "garment": "cortu_cargo_pants",
                "cover": "joepal_crude_t-shirt_female",
            },
            {"kind": "backpack", "colour": "#d0741a", "accent": "#1f2023", "straps": "#1f2023"},
        ],
    },
]


def load(name: str) -> ModuleType:
    """Import a sibling script as a module."""
    spec = importlib.util.spec_from_file_location(name, HERE / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def parse_args() -> argparse.Namespace:
    """Parse the arguments after Blender's '--'."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--anim", required=True, type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--only", default="", help="comma separated figure ids")
    return p.parse_args(argv)


def calm_rotations(dirs: dict[str, Vector], t: float) -> dict[str, Quaternion]:
    """World rotation added to each joint's rest rotation for a calm stand at phase t (0..1).

    Arms hang close to the body with a slight elbow bend, legs stand nearly straight, the chest
    breathes and the head looks about a little. Feet keep their rest orientation (flat soles).
    """
    w = 2 * math.pi * t
    own: dict[str, Quaternion] = {
        "Spine01": Quaternion((1, 0, 0), math.radians(CALM["breath_deg"]) * math.sin(w)),
        "Head": Quaternion((0, 0, 1), math.radians(CALM["head_deg"]) * math.sin(w + 0.6))
        @ Quaternion((1, 0, 0), math.radians(CALM["head_deg"] * 0.4) * math.sin(2 * w)),
    }
    arm_a, elbow, leg_a = (math.radians(CALM[k]) for k in ("arm_deg", "elbow_deg", "leg_deg"))
    for side, sign in (("Left", 1), ("Right", -1)):
        arm = Vector((sign * math.sin(arm_a), 0.0, -math.cos(arm_a)))
        fore = Vector((arm.x * math.cos(elbow), -math.sin(elbow), arm.z * math.cos(elbow)))
        down = dirs[f"{side}Arm"].rotation_difference(arm)
        own[f"{side}Arm"] = down
        own[f"{side}ForeArm"] = (down @ dirs[f"{side}ForeArm"]).rotation_difference(fore)
        leg = Vector((sign * math.sin(leg_a), 0.0, -math.cos(leg_a)))
        own[f"{side}UpLeg"] = dirs[f"{side}Leg_full"].rotation_difference(leg)
    return own


def total_rotations(tgt_bones: list, own: dict[str, Quaternion]) -> dict[str, Quaternion]:
    """Own rotations accumulated down the hierarchy; feet and toes keep their rest turn."""
    total: dict[str, Quaternion] = {}
    for b in tgt_bones:
        parent = total.get(b.parent.name, Quaternion()) if b.parent else Quaternion()
        if b.name.endswith(("Foot", "ToeBase")):
            total[b.name] = Quaternion()
        else:
            total[b.name] = own.get(b.name, Quaternion()) @ parent
    return total


def bake(
    base: ModuleType, src: bpy.types.Object, tgt: bpy.types.Object, source: str, name: str
) -> float:
    """Bake a clip onto the game rig as an NLA track; returns its length in seconds.

    source is a library clip name (retargeted like char_mpfb_build.retarget), "calm" (the
    synthetic stand) or "calm_legs:<clip>" (the clip above the hips, the calm stand below).
    """
    clip = None if source == "calm" else source.split(":")[-1]
    calm_below = source.startswith("calm_legs:")
    scene = bpy.context.scene
    if clip is not None:
        action = bpy.data.actions[clip]
        base.set_action(src, action)
        f0, f1 = action.frame_range
    else:
        f0, f1 = 0.0, CALM["seconds"] * scene.render.fps
    steps = max(int(round(f1 - f0)), 1)
    sw, tw = src.matrix_world, tgt.matrix_world
    src_rest = {g: sw @ src.data.bones[s].matrix_local for g, s in base.SOURCE.items()}
    tgt_bones = sorted(tgt.data.bones, key=base.depth)
    tgt_rest = {b.name: tw @ b.matrix_local for b in tgt_bones}
    dirs = {b.name: (tw.to_3x3() @ (b.tail_local - b.head_local)).normalized() for b in tgt_bones}
    for side in ("Left", "Right"):
        hip, ankle = tgt.data.bones[f"{side}UpLeg"], tgt.data.bones[f"{side}Foot"]
        dirs[f"{side}Leg_full"] = (tw.to_3x3() @ (ankle.head_local - hip.head_local)).normalized()
    align: dict[str, Quaternion] = {}
    for b in tgt_bones:
        if b.name not in base.SOURCE:
            continue
        if b.name not in base.LIMBS:
            align[b.name] = Quaternion()
            continue
        sb = src.data.bones[base.SOURCE[b.name]]
        s_dir = sw.to_3x3() @ (sb.tail_local - sb.head_local)
        t_dir = tw.to_3x3() @ (b.tail_local - b.head_local)
        align[b.name] = base.swing(t_dir, s_dir)
    hips_ratio = tgt_rest["Hips"].translation.z / max(src_rest["Hips"].translation.z, 1e-6)
    out = bpy.data.actions.new(name)
    base.set_action(tgt, out)
    for pb in tgt.pose.bones:
        pb.rotation_mode = "QUATERNION"
    for k in range(steps + 1):
        phase = k / steps
        if clip is not None:
            frame = f0 + (f1 - f0) * phase
            scene.frame_set(int(math.floor(frame)), subframe=frame - math.floor(frame))
        calm = (
            total_rotations(tgt_bones, calm_rotations(dirs, phase))
            if clip is None or calm_below
            else {}
        )
        posed: dict[str, Matrix] = {}
        for b in tgt_bones:
            rest = tgt_rest[b.name]
            parent = b.parent
            synthetic = b.name in base.SOURCE and (clip is None or (calm_below and b.name in LEGS))
            if synthetic:
                rot = calm[b.name] @ rest.to_quaternion()
                if parent is None:
                    sway = CALM["sway_m"] * math.sin(2 * math.pi * phase)
                    loc = rest.translation + Vector((sway, 0.0, 0.0))
                else:
                    loc = (posed[parent.name] @ tgt_rest[parent.name].inverted() @ rest).translation
                world = Matrix.LocRotScale(loc, rot, None)
            elif b.name in base.SOURCE:
                s_pose = sw @ src.pose.bones[base.SOURCE[b.name]].matrix
                delta = s_pose.to_quaternion() @ src_rest[b.name].to_quaternion().inverted()
                rot = delta @ align[b.name] @ rest.to_quaternion()
                if parent is None:
                    shift = (s_pose.translation - src_rest[b.name].translation) * hips_ratio
                    loc = rest.translation + shift
                else:
                    loc = (posed[parent.name] @ tgt_rest[parent.name].inverted() @ rest).translation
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
            pb.keyframe_insert("rotation_quaternion", frame=k)
            if parent is None:
                pb.keyframe_insert("location", frame=k)
    scene.frame_set(0)
    bpy.context.view_layer.update()
    feet = [(tw @ tgt.pose.bones[f"{s}Foot"].matrix).translation for s in ("Left", "Right")]
    hands = [(tw @ tgt.pose.bones[f"{s}Hand"].matrix).translation for s in ("Left", "Right")]
    LOG.info(
        "%s (%s): feet %.3f m apart, hands %.3f m apart, lowest ankle z %.3f",
        name,
        source,
        (feet[0] - feet[1]).length,
        (hands[0] - hands[1]).length,
        min(f.z for f in feet),
    )
    track = tgt.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, out)
    if hasattr(strip, "action_slot") and len(out.slots) > 0:
        strip.action_slot = out.slots[0]
    tgt.animation_data.action = None
    return steps / scene.render.fps


def native_height(obj: bpy.types.Object) -> float:
    """Height of the figure mesh in the bind pose, metres."""
    co = [obj.matrix_world @ v.co for v in obj.data.vertices]
    return max(c.z for c in co) - min(c.z for c in co)


def build(fig: dict, args: argparse.Namespace, base: ModuleType, dress: ModuleType) -> dict:
    """Build, dress, merge, animate and export one figure."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable(base.MPFB, default_set=True, persistent=True)
    bpy.context.scene.render.fps = 24
    rig, basemesh = base.build_human(fig)
    meshes = base.figure_meshes(rig, basemesh)
    object_type = base.mpfb_module("services.objectservice").ObjectService.get_object_type
    tex_dir = args.out / "tex" / fig["id"]
    tex_dir.mkdir(parents=True, exist_ok=True)
    figure = dress.Figure(rig, dress.classify(meshes, object_type), tex_dir)
    # Garments are cut to their texture's shape first, so the body under them is judged on
    # what really covers it.
    for part in figure.parts:
        if part.kind in ("garment", "shoes"):
            dark = SILHOUETTE.get(part.asset, 0.0)
            cut = dress.trim_transparent(part, keep=0.7 if dark else 0.5, dark=dark)
            if cut:
                figure.log.append(f"{part.asset}: {cut} transparent faces removed")
    covers = [p.obj for p in figure.parts if p.kind in ("garment", "shoes")]
    for part in figure.parts:
        if part.kind == "body":
            removed, kept = dress.bake_masks_covered(part.obj, covers)
            figure.log.append(f"body: {removed} vertices under clothes removed, {kept} kept")
        else:
            base.bake_masks(part.obj)
    bpy.data.objects.remove(basemesh, do_unlink=True)
    base.reduce_skeleton(rig, meshes)
    for part in figure.parts:
        limit = MAX_TRIS.get(part.kind)
        tris = sum(len(p.vertices) - 2 for p in part.obj.data.polygons)
        if limit and tris > limit:
            dress.decimate(part, limit / tris)
            after = sum(len(p.vertices) - 2 for p in part.obj.data.polygons)
            figure.log.append(f"{part.asset}: decimated {tris} -> {after} tris")
    seed = sum(ord(c) for c in fig["id"])
    for asset, ops in fig.get("paint", {}).items():
        figure.log += dress.paint(figure.part(asset), ops, seed)
        if figure.part(asset).kind in ("garment", "shoes"):
            dress.pad_edges(figure.part(asset))
    for item in fig.get("wear", []):
        dress.WEAR[item["kind"]](figure, item)
    body = figure.kind("body")[0].obj
    tucked = dress.tuck_under(body, [p.obj for p in figure.parts if p.kind == "garment"])
    figure.log.append(f"body: {tucked} vertices tucked under the garments")
    mesh = dress.merge(figure, fig["id"])
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    height = native_height(mesh)
    src = base.load_library(args.anim)
    lengths = {name: bake(base, src, rig, source, name) for name, source in CLIPS.items()}
    bpy.data.objects.remove(src, do_unlink=True)
    path = args.out / f"{fig['id']}.glb"
    base.export(rig, [mesh], path)
    for line in figure.log:
        LOG.info("%s: %s", fig["id"], line)
    return {
        "file": str(path),
        "bytes": path.stat().st_size,
        "tris": tris,
        "verts": len(mesh.data.vertices),
        "materials": [m.name for m in mesh.data.materials],
        "native_height_m": round(height, 3),
        "bones": [b.name for b in rig.data.bones],
        "clips_s": {k: round(v, 3) for k, v in lengths.items()},
        "log": figure.log,
    }


def main() -> None:
    """Build every figure of the cast (or the --only subset)."""
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    args = parse_args()
    base = load("char_mpfb_build")
    dress = load("char_dress")
    only = {s for s in args.only.split(",") if s}
    args.out.mkdir(parents=True, exist_ok=True)
    report_path = args.out / "build-report.json"
    report = json.loads(report_path.read_text()) if report_path.exists() else {}
    for fig in CAST:
        if only and fig["id"] not in only:
            continue
        report[fig["id"]] = build(fig, args, base, dress)
        LOG.info(
            "%s: %d bytes, %d tris, %.2f m",
            fig["id"],
            report[fig["id"]]["bytes"],
            report[fig["id"]]["tris"],
            report[fig["id"]]["native_height_m"],
        )
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    sheet = [
        {k: f[k] for k in ("id", "name", "role", "height_m")} | {"clips": list(CLIPS)} for f in CAST
    ]
    (args.out / "cohort-flat.json").write_text(json.dumps(sheet, indent=2), encoding="utf-8")
    print("BUILD", json.dumps({k: (v["bytes"], v["tris"]) for k, v in report.items()}))


if __name__ == "__main__":
    main()
