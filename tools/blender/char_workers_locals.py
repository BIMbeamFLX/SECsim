"""Build the workers-locals cast: six office workers for the grey 9-to-5 intro and six Funchal
locals, rigged on the 24-joint skeleton of the game figures.

Sources (all CC0): MakeHuman assets through MPFB 2 (body proxies, skins, hair, clothes) and the
Quaternius Universal Animation Library (clips). Every figure is invented; none resembles a real
person.

Run headless with a portable Blender user directory that holds MPFB and the CC0 assets
(`<user dir>/extensions/.user/user_default/mpfb/data/{clothes,hair,skins,...}`):
  BLENDER_USER_RESOURCES=<user dir> blender --background --factory-startup
      --python char_workers_locals.py -- --anim UAL1_Standard.glb --out <dir> [--only id,id]

Builds on char_mpfb_build.py (human, clothes masks, skeleton reduction, export) and adds:
- per-figure recolours of the textures (hair, brows, clothes, skin tone, knit ribs), alternative
  CC0 textures read directly, and painted textures (straw hat from 3D, Madeiran stripes along
  the skirt's own UV grid),
- clothing faces another garment covers are dropped (waistbands under sweaters, sock collars
  under leggings), so they do not poke through,
- clip edits on top of the bone-direction retarget: calm idle and talk (feet under the hips),
  a lighter jog (smaller strides, feet kept on the ground), desk sitting for the office (sitting
  body, arms of the driving clip, typing hands) and posture offsets (tired, stooped, upright),
- one texture atlas and one material per figure (one draw call), heavy clothes decimated.
Writes <out>/<id>.glb (raw, PNG atlas) and <out>/build-report.json. Pack with char_pack.py.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import logging
import math
import os
import shutil
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

import addon_utils
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

HERE = Path(__file__).resolve().parent
_SPEC = importlib.util.spec_from_file_location("char_mpfb_build", HERE / "char_mpfb_build.py")
base = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(base)

LOG = logging.getLogger("char_workers_locals")

# Library clips. The walk and the formal walk share their legs; the formal one swings less.
IDLE, TALK, WALK, WALK_FORMAL = "Idle_Loop", "Idle_Talking_Loop", "Walk_Loop", "Walk_Formal_Loop"
JOG, SIT, DESK_ARMS = "Jog_Fwd_Loop", "Sitting_Idle_Loop", "Driving_Loop"
LEGS = [f"{s}{p}" for s in ("Left", "Right") for p in ("UpLeg", "Leg", "Foot", "ToeBase")]
ARMS = [f"{s}{p}" for s in ("Left", "Right") for p in ("Arm", "ForeArm", "Hand")]
FEET = ("LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase")
# The figures face -Y: a rotation about +X tips the upper body forwards.
LATERAL = Vector((1.0, 0.0, 0.0))
FORWARD = Vector((0.0, 1.0, 0.0))
JOG_SCALE = 0.68
TYPING_DEG = 5.0
# Inward turn of each thigh in the calm stance, degrees (the rest pose stands a little wide).
STANCE_IN_DEG = 3.0
# Brightest shading kept when a texture takes a new colour, times the median (no white patches).
REL_MAX = 1.6

# Extra forward pitch per bone, degrees, in world space. Every bone takes its own world rotation
# from the clip, so the values are cumulative: a bone gets the bend of all bones below it.
POSTURES: dict[str, dict[str, float]] = {
    "upright": {"Spine": -2.0, "neck": -2.0, "Head": -2.0},
    "tired": {
        "Spine02": 3.0,
        "Spine01": 7.0,
        "Spine": 11.0,
        "LeftShoulder": 11.0,
        "RightShoulder": 11.0,
        "neck": 12.0,
        "Head": 17.0,
    },
    "stoop": {
        "Spine02": 3.0,
        "Spine01": 7.0,
        "Spine": 12.0,
        "LeftShoulder": 12.0,
        "RightShoulder": 12.0,
        "neck": 14.0,
        "Head": 6.0,
    },
    "neutral": {},
}

# Atlas tile edge per part, pixels (power of two); the atlas is ATLAS x ATLAS.
ATLAS = 1024
TILE = {"body": 512, "clothes": 512, "small": 256, "hair": 256, "tiny": 128}
PAD = 3
# Triangle budget of clothing parts (name contains a key); heavier parts are decimated to it.
TRI_BUDGET = [
    (("shoes", "boots", "flats"), 900),
    (("glasses",), 1200),
    (("cap", "fedora"), 1200),
    (("beard",), 2800),
]
TRI_BUDGET_CLOTHES = 6000

# Alternative CC0 textures of an asset, relative to the MPFB clothes folder. MPFB does not find
# the alternative .mhmat files headless, so the build reads these images itself ("tex" op).
ALT = {
    "suit_gray": "male_elegantsuit01/toigo_male_elegant_suit_gray/male_elegantsuit01_Gray.png",
    "shirt_teal_black": "male_casualsuit01/toigo_male_casual_suit_01_teal_shirt_with_black_jeans/"
    "male_casualsuit01_TealShirt-BlackJeans.png",
}


def age(years: float) -> float:
    """MakeHuman age value: 0.5 is 25 years, 1.0 is 90 years."""
    return 0.5 + (years - 25.0) / 65.0 * 0.5


def race(african: float, asian: float, caucasian: float) -> dict[str, float]:
    """Origin mix of the base mesh."""
    return {"african": african, "asian": asian, "caucasian": caucasian}


# Recolour ops on a texture, applied in order (sRGB values):
#   ("fill_bg", luma)                         near-black background takes the fabric colour
#   ("tint", (r, g, b))                       multiply
#   ("colour", "#rrggbb", contrast)           keep the shading, take the colour
#   ("colour_where", "#rrggbb", contrast, w)   same, only where w(h, s, v) is true
#   ("paint", name)                           texture painted from 3D (see PAINTERS)
#   ("tex", path)                             read this CC0 image instead (path below clothes/)
#   ("knit", period_px, depth, w)             vertical knit ribs where w is true
#   ("bleed", tol)                            texture background (corner colour) takes the
#                                             colour of the nearest painted panel
# "hide": (part, "above" | "below", ref, margin) drops the faces of part that lie above the hem
# (or below the top edge) of ref around the torso, where ref covers them anyway.
FIGURES: list[dict] = [
    {
        "id": "office_suit",
        "role": "office",
        "label": "Office worker, grey suit",
        "height_m": 1.80,
        "phenotype": {
            "gender": 1.0,
            "age": age(52),
            "muscle": 0.42,
            "weight": 0.64,
            "height": 0.58,
            "race": race(0.0, 0.1, 0.9),
        },
        "proxy": "male1591.proxy",
        "skin": "middleage_caucasian_male.mhmat",
        "hair": ("short02.mhclo", [("colour", "#6f6a64", 1.1)]),
        "brows": [("colour", "#5a544e", 1.0)],
        "clothes": [
            ("male_elegantsuit01.mhclo", [("tex", ALT["suit_gray"])]),
            ("shoes03.mhclo", []),
            ("kwnet_at_optical_glasses.mhclo", [("colour", "#2a2622", 1.0)]),
        ],
        "posture": "tired",
        "walk": WALK_FORMAL,
        "sit": "desk",
    },
    {
        "id": "office_shirt",
        "role": "office",
        "label": "Office worker, shirt",
        "height_m": 1.86,
        "phenotype": {
            "gender": 1.0,
            "age": age(29),
            "muscle": 0.55,
            "weight": 0.44,
            "height": 0.7,
            "race": race(0.9, 0.0, 0.1),
        },
        "proxy": "male1591.proxy",
        "skin": "young_african_male.mhmat",
        "hair": ("short04.mhclo", [("colour", "#1b1714", 1.0)]),
        "clothes": [
            (
                "male_casualsuit01.mhclo",
                [("tex", ALT["shirt_teal_black"]), ("colour_where", "#8fb2d6", 1.0, "teal")],
            ),
            ("shoes03.mhclo", []),
        ],
        "posture": "tired",
        "walk": WALK_FORMAL,
        "sit": "desk",
    },
    {
        "id": "office_blouse",
        "role": "office",
        "label": "Office worker, blouse",
        "height_m": 1.62,
        "phenotype": {
            "gender": 0.0,
            "age": age(38),
            "muscle": 0.45,
            "weight": 0.5,
            "height": 0.42,
            "race": race(0.0, 0.85, 0.15),
        },
        "proxy": "female1605.proxy",
        # bob02 glittered white and hid an eye; the braid reads calmer. Warmer skin tone.
        "skin": ("middleage_asian_female.mhmat", [("tint", (0.97, 0.86, 0.74))]),
        "hair": ("braid01.mhclo", [("colour", "#1d1916", 1.0)]),
        "brows": [("colour", "#1d1916", 1.0)],
        "clothes": [
            ("female_elegantsuit01.mhclo", []),
            ("toigo_ballet_flats.mhclo", [("colour", "#1e1e20", 1.0)]),
        ],
        "posture": "tired",
        "walk": WALK_FORMAL,
        "sit": "desk",
    },
    {
        "id": "office_cardigan",
        "role": "office",
        "label": "Office worker, knit-ribbed jacket",
        "height_m": 1.72,
        "phenotype": {
            "gender": 1.0,
            "age": age(61),
            "muscle": 0.4,
            "weight": 0.56,
            "height": 0.46,
            "race": race(0.2, 0.0, 0.8),
        },
        "proxy": "male1591.proxy",
        "skin": "old_caucasian_male.mhmat",
        "hair": ("short02.mhclo", [("colour", "#b9b4ad", 1.2)]),
        "brows": [("colour", "#9c968f", 1.0)],
        "clothes": [
            (
                "male_casualsuit05.mhclo",
                [
                    ("knit", 3.0, 0.22, "jacket"),
                    ("colour_where", "#857660", 1.1, "jacket"),
                    ("colour_where", "#3b3d44", 1.0, "jeans"),
                ],
            ),
            ("shoes03.mhclo", []),
        ],
        "posture": "tired",
        "walk": WALK_FORMAL,
        "sit": "desk",
    },
    {
        "id": "office_blazer",
        "role": "office",
        "label": "Office worker, blazer",
        "height_m": 1.70,
        "phenotype": {
            "gender": 0.0,
            "age": age(27),
            "muscle": 0.48,
            "weight": 0.42,
            "height": 0.62,
            "race": race(0.15, 0.0, 0.85),
        },
        "proxy": "female1605.proxy",
        "skin": ("young_caucasian_female.mhmat", [("tint", (1.0, 0.91, 0.84))]),
        "hair": ("ponytail01.mhclo", [("colour", "#3a291e", 1.0)]),
        "brows": [("colour", "#3a291e", 1.0)],
        "clothes": [
            ("toigo_female_suit.mhclo", [("colour", "#3e4652", 1.0)]),
            ("toigo_ballet_flats.mhclo", [("colour", "#1e1e20", 1.0)]),
        ],
        "posture": "tired",
        "walk": WALK_FORMAL,
        "sit": "desk",
    },
    {
        "id": "office_knit",
        "role": "office",
        "label": "Office worker, knit pullover",
        "height_m": 1.66,
        "phenotype": {
            "gender": 0.0,
            "age": age(46),
            "muscle": 0.45,
            "weight": 0.64,
            "height": 0.52,
            "race": race(0.85, 0.0, 0.15),
        },
        "proxy": "female1605.proxy",
        "skin": "middleage_african_female.mhmat",
        "hair": ("braid01.mhclo", [("colour", "#17130f", 1.0)]),
        "brows": [("colour", "#17130f", 1.0)],
        "clothes": [
            ("toigo_fisherman_sweater.mhclo", [("fill_bg", 0.04), ("colour", "#8d8983", 1.0)]),
            ("toigo_wool_pants.mhclo", [("colour", "#34363b", 1.0)]),
            ("toigo_ballet_flats.mhclo", [("colour", "#1e1e20", 1.0)]),
        ],
        "hide": [("toigo_wool_pants", "above", "toigo_fisherman_sweater", 0.02)],
        "posture": "tired",
        "walk": WALK_FORMAL,
        "sit": "desk",
    },
    {
        "id": "office_bun",
        "role": "office",
        "label": "Office worker, knit pullover, hair in a bun",
        "height_m": 1.66,
        "phenotype": {
            "gender": 0.0,
            "age": age(46),
            "muscle": 0.45,
            "weight": 0.64,
            "height": 0.52,
            "race": race(0.85, 0.0, 0.15),
        },
        "proxy": "female1605.proxy",
        "skin": "middleage_african_female.mhmat",
        "hair": ("rehmanpolanski_hair_bun_brown.mhclo", [("colour", "#17130f", 1.0)]),
        "brows": [("colour", "#17130f", 1.0)],
        "clothes": [
            ("toigo_fisherman_sweater.mhclo", [("fill_bg", 0.04), ("colour", "#8d8983", 1.0)]),
            ("toigo_wool_pants.mhclo", [("colour", "#34363b", 1.0)]),
            ("toigo_ballet_flats.mhclo", [("colour", "#1e1e20", 1.0)]),
        ],
        "hide": [("toigo_wool_pants", "above", "toigo_fisherman_sweater", 0.02)],
        "posture": "tired",
        "walk": WALK_FORMAL,
        "sit": "desk",
    },
    {
        "id": "fisherman",
        "role": "local",
        "label": "Fisherman",
        "height_m": 1.70,
        "phenotype": {
            "gender": 1.0,
            "age": age(63),
            "muscle": 0.62,
            "weight": 0.6,
            "height": 0.42,
            "race": race(0.15, 0.0, 0.85),
        },
        "proxy": "male1591.proxy",
        "skin": ("old_caucasian_male.mhmat", [("tint", (0.92, 0.8, 0.68))]),
        "hair": ("short04.mhclo", [("colour", "#8a847c", 1.1)]),
        "brows": [("colour", "#7c766f", 1.0)],
        "clothes": [
            ("toigo_fisherman_sweater.mhclo", [("fill_bg", 0.04), ("colour", "#2b3a57", 1.0)]),
            ("toigo_wool_pants.mhclo", [("colour", "#4b473d", 1.0)]),
            ("toigo_ankle_boots_male.mhclo", []),
            ("jujube_newsboy_cap.mhclo", [("colour", "#2c3240", 1.0)]),
            # The viking beard reads as a full grey beard (the scruffy one became a white
            # spiky ring) and its .mhclo header says CC0.
            ("rehmanpolanski_beard_viking.mhclo", [("colour", "#8f8984", 1.0)]),
        ],
        "hide": [("toigo_wool_pants", "above", "toigo_fisherman_sweater", 0.02)],
        "posture": "neutral",
        "walk": WALK,
        "sit": "bench",
    },
    {
        "id": "market_woman",
        "role": "local",
        "label": "Market woman, Madeiran striped skirt",
        "height_m": 1.58,
        "phenotype": {
            "gender": 0.0,
            "age": age(52),
            "muscle": 0.5,
            "weight": 0.7,
            "height": 0.32,
            "race": race(0.1, 0.0, 0.9),
        },
        "proxy": "female1605.proxy",
        "skin": ("middleage_caucasian_female.mhmat", [("tint", (0.96, 0.87, 0.78))]),
        "hair": ("rehmanpolanski_hair_bun_brown.mhclo", [("colour", "#2f2219", 1.0)]),
        "brows": [("colour", "#2f2219", 1.0)],
        "clothes": [
            ("toigo_basic_tucked_t-shirt.mhclo", [("colour", "#ece6da", 1.0)]),
            ("toigo_long_full_skirt.mhclo", [("paint", "madeira_stripes")]),
            ("toigo_ballet_flats.mhclo", [("colour", "#1e1e20", 1.0)]),
        ],
        "hide": [("toigo_basic_tucked_t-shirt", "below", "toigo_long_full_skirt", 0.03)],
        "posture": "neutral",
        "walk": WALK,
        "sit": "bench",
    },
    {
        "id": "elder_black",
        "role": "local",
        "label": "Elderly lady in black",
        "height_m": 1.53,
        "phenotype": {
            "gender": 0.0,
            "age": age(78),
            "muscle": 0.38,
            "weight": 0.62,
            "height": 0.22,
            "race": race(0.0, 0.0, 1.0),
        },
        "proxy": "female1605.proxy",
        "skin": ("old_caucasian_female.mhmat", [("tint", (1.0, 0.9, 0.83))]),
        "hair": ("rehmanpolanski_hair_bun_brown.mhclo", [("colour", "#cdc9c2", 1.15)]),
        "brows": [("colour", "#a8a39c", 1.0)],
        "clothes": [
            ("toigo_shift_dress.mhclo", [("colour", "#161616", 1.3)]),
            ("toigo_fisherman_sweater.mhclo", [("fill_bg", 0.04), ("colour", "#1a1a1c", 1.4)]),
            ("toigo_ballet_flats.mhclo", [("colour", "#141414", 1.0)]),
        ],
        "hide": [("toigo_shift_dress", "above", "toigo_fisherman_sweater", 0.02)],
        "posture": "stoop",
        "walk": WALK_FORMAL,
        "sit": "bench",
    },
    {
        "id": "tourist",
        "role": "local",
        "label": "Tourist with sun hat",
        "height_m": 1.81,
        "phenotype": {
            "gender": 1.0,
            "age": age(46),
            "muscle": 0.38,
            "weight": 0.74,
            "height": 0.6,
            "race": race(0.0, 0.0, 1.0),
        },
        "proxy": "male1591.proxy",
        "skin": ("young_caucasian_male.mhmat", [("tint", (1.0, 0.9, 0.86))]),
        "hair": ("short04.mhclo", [("colour", "#a3825f", 1.0)]),
        "brows": [("colour", "#8a6c4e", 1.0)],
        "clothes": [
            ("namuhekam_male_polo_shirt.mhclo", [("colour", "#e2765c", 1.0)]),
            ("toigo_wool_pants.mhclo", [("colour", "#c2ae86", 1.0)]),
            ("shoes05.mhclo", []),
            ("fedora01.mhclo", [("paint", "straw_hat")]),
        ],
        "hide": [("toigo_wool_pants", "above", "namuhekam_male_polo_shirt", 0.02)],
        "posture": "neutral",
        "walk": WALK,
        "sit": "bench",
    },
    {
        "id": "waiter",
        "role": "local",
        "label": "Waiter, white jacket",
        "height_m": 1.77,
        "phenotype": {
            "gender": 1.0,
            "age": age(34),
            "muscle": 0.5,
            "weight": 0.46,
            "height": 0.55,
            "race": race(0.6, 0.0, 0.4),
        },
        "proxy": "male1591.proxy",
        "skin": "middleage_african_male.mhmat",
        "hair": ("short04.mhclo", [("colour", "#15110e", 1.0)]),
        "clothes": [
            ("toigo_suit_with_dinner_jacket.mhclo", []),
            ("shoes03.mhclo", []),
        ],
        "posture": "upright",
        "walk": WALK_FORMAL,
        "sit": "bench",
    },
    {
        "id": "jogger",
        "role": "local",
        "label": "Jogger",
        "height_m": 1.68,
        "phenotype": {
            "gender": 0.0,
            "age": age(29),
            "muscle": 0.62,
            "weight": 0.38,
            "height": 0.55,
            "race": race(0.0, 0.7, 0.3),
        },
        "proxy": "female1605.proxy",
        "skin": ("young_asian_female.mhmat", [("tint", (1.0, 0.92, 0.84))]),
        "hair": ("ponytail01.mhclo", [("colour", "#16120f", 1.0)]),
        "brows": [("colour", "#16120f", 1.0)],
        "clothes": [
            ("female_sportsuit01.mhclo", [("bleed", 0.12)]),
            ("shoes06.mhclo", []),
        ],
        # The sock collar of the trainers pokes through the tight leggings.
        "hide": [("shoes06", "above", "female_sportsuit01", 0.03)],
        "posture": "upright",
        "walk": WALK,
        "sit": "bench",
    },
    {
        # Round 20: the colleague who raises his hand in the meeting (s05b); until then a grey
        # tinted copy of the player figure without a face. The scarf is drawn by the office set.
        "id": "office_scarf",
        "role": "office",
        "label": "Office worker, grey shirt (the scarf colleague)",
        "height_m": 1.76,
        "phenotype": {
            "gender": 1.0,
            "age": age(36),
            "muscle": 0.44,
            "weight": 0.5,
            "height": 0.52,
            "race": race(0.0, 0.2, 0.8),
        },
        "proxy": "male1591.proxy",
        "skin": ("young_caucasian_male.mhmat", [("tint", (0.97, 0.89, 0.82))]),
        "hair": ("short02.mhclo", [("colour", "#4a3a2c", 1.0)]),
        "brows": [("colour", "#4a3a2c", 1.0)],
        "clothes": [
            (
                "male_casualsuit01.mhclo",
                [("tex", ALT["shirt_teal_black"]), ("colour_where", "#9a9ea4", 1.0, "teal")],
            ),
            ("shoes03.mhclo", []),
        ],
        "posture": "tired",
        "walk": WALK_FORMAL,
        "sit": "desk",
    },
    # Passengers of the intro flight (round 20): a Madeira-bound holiday crowd and the cabin
    # neighbour, an invented returning alumnus in an open orange jacket (docs/INTRO.md, s11b).
    {
        "id": "pax_neighbour",
        "role": "passenger",
        "label": "Cabin neighbour, open orange jacket, glasses",
        "height_m": 1.78,
        "phenotype": {
            "gender": 1.0,
            "age": age(34),
            "muscle": 0.45,
            "weight": 0.52,
            "height": 0.55,
            "race": race(0.25, 0.15, 0.6),
        },
        "proxy": "male1591.proxy",
        "skin": ("middleage_caucasian_male.mhmat", [("tint", (0.95, 0.85, 0.74))]),
        "hair": ("short04.mhclo", [("colour", "#2a1d15", 1.0)]),
        "brows": [("colour", "#2a1d15", 1.0)],
        "clothes": [
            (
                "male_casualsuit05.mhclo",
                [
                    ("colour_where", "#e57d22", 1.15, "jacket"),
                    ("colour_where", "#2b3140", 1.0, "jeans"),
                ],
            ),
            ("shoes05.mhclo", []),
            ("kwnet_at_optical_glasses.mhclo", [("colour", "#1d1a18", 1.0)]),
        ],
        "posture": "neutral",
        "walk": WALK,
        "sit": "bench",
    },
    {
        "id": "pax_traveller",
        "role": "passenger",
        "label": "Passenger, yellow dress, bob",
        "height_m": 1.70,
        "phenotype": {
            "gender": 0.0,
            "age": age(31),
            "muscle": 0.5,
            "weight": 0.48,
            "height": 0.55,
            "race": race(0.9, 0.0, 0.1),
        },
        "proxy": "female1605.proxy",
        "skin": "middleage_african_female.mhmat",
        "hair": ("bob02.mhclo", [("colour", "#15110e", 0.8)]),
        "brows": [("colour", "#15110e", 1.0)],
        "clothes": [
            # Not female_casualsuit02: its T-shirt carries the MakeHuman logo.
            ("toigo_shift_dress.mhclo", [("colour", "#e0ae3a", 1.1)]),
            ("toigo_ballet_flats.mhclo", [("colour", "#7a3b2e", 1.0)]),
        ],
        "posture": "neutral",
        "walk": WALK,
        "sit": "bench",
    },
    {
        "id": "pax_dad",
        "role": "passenger",
        "label": "Passenger, polo shirt",
        "height_m": 1.72,
        "phenotype": {
            "gender": 1.0,
            "age": age(44),
            "muscle": 0.48,
            "weight": 0.66,
            "height": 0.45,
            "race": race(0.0, 0.9, 0.1),
        },
        "proxy": "male1591.proxy",
        "skin": ("young_caucasian_male.mhmat", [("tint", (0.98, 0.88, 0.74))]),
        "hair": ("short02.mhclo", [("colour", "#141210", 1.0)]),
        "brows": [("colour", "#141210", 1.0)],
        "clothes": [
            ("namuhekam_male_polo_shirt.mhclo", [("colour", "#2f6f8f", 1.0)]),
            ("toigo_wool_pants.mhclo", [("colour", "#5d6b7a", 1.0)]),
            ("shoes02.mhclo", []),
        ],
        "hide": [("toigo_wool_pants", "above", "namuhekam_male_polo_shirt", 0.02)],
        "posture": "neutral",
        "walk": WALK,
        "sit": "bench",
    },
    {
        "id": "pax_student",
        "role": "passenger",
        "label": "Passenger, purple T-shirt, red ponytail, glasses",
        "height_m": 1.66,
        "phenotype": {
            "gender": 0.0,
            "age": age(23),
            "muscle": 0.45,
            "weight": 0.44,
            "height": 0.5,
            "race": race(0.0, 0.0, 1.0),
        },
        "proxy": "female1605.proxy",
        "skin": ("young_caucasian_female.mhmat", [("tint", (1.0, 0.93, 0.88))]),
        "hair": ("ponytail01.mhclo", [("colour", "#8a3b22", 1.0)]),
        "brows": [("colour", "#6e3220", 1.0)],
        "clothes": [
            ("toigo_basic_tucked_t-shirt.mhclo", [("colour", "#8e74c2", 1.0)]),
            ("toigo_wool_pants.mhclo", [("colour", "#2c2f38", 1.0)]),
            ("shoes06.mhclo", []),
            ("kwnet_at_optical_glasses.mhclo", [("colour", "#3a2a22", 1.0)]),
        ],
        "hide": [("toigo_basic_tucked_t-shirt", "below", "toigo_wool_pants", 0.03)],
        "posture": "neutral",
        "walk": WALK,
        "sit": "bench",
    },
    {
        "id": "pax_grandpa",
        "role": "passenger",
        "label": "Passenger, older man, cream sweater, cap",
        "height_m": 1.74,
        "phenotype": {
            "gender": 1.0,
            "age": age(71),
            "muscle": 0.4,
            "weight": 0.58,
            "height": 0.5,
            "race": race(0.85, 0.0, 0.15),
        },
        "proxy": "male1591.proxy",
        "skin": "middleage_african_male.mhmat",
        "hair": ("short02.mhclo", [("colour", "#cfcac2", 1.1)]),
        "brows": [("colour", "#bdb8b0", 1.0)],
        "clothes": [
            ("toigo_fisherman_sweater.mhclo", [("fill_bg", 0.04), ("colour", "#d6c8a8", 1.0)]),
            ("toigo_wool_pants.mhclo", [("colour", "#59603b", 1.0)]),
            ("shoes03.mhclo", []),
            ("jujube_newsboy_cap.mhclo", [("colour", "#6b5a43", 1.0)]),
        ],
        "hide": [("toigo_wool_pants", "above", "toigo_fisherman_sweater", 0.02)],
        "posture": "stoop",
        "walk": WALK_FORMAL,
        "sit": "bench",
    },
]


# ---------------------------------------------------------------------------------------------
# Textures


def hex_rgb(code: str) -> np.ndarray:
    """sRGB triple 0..1 of '#rrggbb'."""
    code = code.lstrip("#")
    return np.array([int(code[i : i + 2], 16) / 255.0 for i in (0, 2, 4)], dtype=np.float32)


def hsv(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Hue (degrees), saturation and value of an (..., 3) array."""
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    d = mx - mn
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0.0)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    dd = np.maximum(d, 1e-6)
    h = np.where(
        mx == r, (g - b) / dd % 6.0, np.where(mx == g, (b - r) / dd + 2.0, (r - g) / dd + 4.0)
    )
    return np.where(d > 1e-6, h * 60.0, 0.0), s, mx


# Masks for colour_where: which texels of a texture belong to a garment part, from hue (degrees),
# saturation, value and the texel position (x, y from the bottom left, 0..1).
WHERE = {
    # male_casualsuit01, teal shirt variant: the shirt panels.
    "teal": lambda h, s, v, x, y: (s > 0.18) & (h > 150) & (h < 215),
    # male_casualsuit05: the grey jacket panels; the jeans fill the bottom left of the texture.
    "jacket": lambda h, s, v, x, y: (s < 0.2) & (v > 0.12) & (v < 0.7) & ~((x < 0.61) & (y < 0.45)),
    "jeans": lambda h, s, v, x, y: (x < 0.61) & (y < 0.45) & (v > 0.05),
}


def luminance(rgb: np.ndarray) -> np.ndarray:
    """Rec. 709 luma of sRGB values (good enough to carry the shading)."""
    return rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722


def colourise(
    px: np.ndarray, target: str, contrast: float, mask: np.ndarray | None, used: np.ndarray
) -> None:
    """Give the texels the target colour and keep their shading: luma relative to the median
    luma of the texels the mesh uses (used), so empty texture areas do not skew it."""
    rgb = px[..., :3]
    lum = luminance(rgb)
    sel = px[..., 3] > 0.5 if mask is None else mask & (px[..., 3] > 0.5)
    ref_sel = sel & used if (sel & used).any() else sel
    if not ref_sel.any():
        return
    ref = float(np.median(lum[ref_sel]))
    rel = np.clip(lum / max(ref, 1e-3), 0.0, REL_MAX) ** contrast
    out = hex_rgb(target)[None, None, :] * rel[..., None]
    rgb[sel] = np.clip(out[sel], 0.0, 1.0)


def fill_background(px: np.ndarray, used: np.ndarray, below: float) -> None:
    """Paint near-black texture background with the median fabric colour (UV islands of some
    assets reach past their painted panels)."""
    lum = luminance(px[..., :3])
    dark = lum < below
    fabric = used & ~dark
    if fabric.any():
        px[..., :3][dark] = np.median(px[..., :3][fabric], axis=0)


def knit_ribs(px: np.ndarray, period: float, depth: float, mask: np.ndarray) -> None:
    """Darken thin vertical lines (ribs of a knit) where mask is true."""
    n = px.shape[1]
    x = np.arange(n, dtype=np.float32)
    rib = 1.0 - depth * (0.5 + 0.5 * np.cos(2.0 * math.pi * x / period))
    shade = np.broadcast_to(rib[None, :, None], px[..., :3].shape)
    px[..., :3][mask] *= shade[mask]


def grow(rgb: np.ndarray, have: np.ndarray) -> np.ndarray:
    """Fill every texel without colour from its nearest coloured neighbours, step by step
    (8-neighbourhood, no wrap at the borders), until all texels have one."""
    out, have = rgb.copy(), have.copy()
    h, w = have.shape
    shifts = [(dy, dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx]
    while not have.all() and have.any():
        new = have.copy()
        for dy, dx in shifts:
            dst = (slice(max(dy, 0), h + min(dy, 0)), slice(max(dx, 0), w + min(dx, 0)))
            src = (slice(max(-dy, 0), h + min(-dy, 0)), slice(max(-dx, 0), w + min(-dx, 0)))
            take = have[src] & ~new[dst]
            out[dst][take] = out[src][take]
            new[dst] |= take
        have = new
    return out


def bleed_background(px: np.ndarray, tol: float) -> None:
    """Texels of the background colour (sampled at a corner) take the colour of the nearest
    painted panel, so UV islands that reach past their panel show fabric, not background."""
    bg = np.abs(px[..., :3] - px[2, 2, :3]).max(-1) < tol
    px[..., :3] = grow(px[..., :3], ~bg)


def apply_ops(px: np.ndarray, ops: list, painted: np.ndarray | None, used: np.ndarray) -> None:
    """Run recolour ops on an (h, w, 4) float array in place."""
    for op in ops:
        kind = op[0]
        if kind == "tex":
            continue
        if kind == "bleed":
            bleed_background(px, op[1])
        elif kind == "knit":
            h, s, v = hsv(px[..., :3])
            n = px.shape[0]
            y, x = (np.mgrid[0:n, 0:n] + 0.5) / n
            knit_ribs(px, op[1], op[2], WHERE[op[3]](h, s, v, x, y))
        elif kind == "fill_bg":
            fill_background(px, used, op[1])
        elif kind == "tint":
            px[..., :3] = np.clip(px[..., :3] * np.array(op[1], dtype=np.float32), 0.0, 1.0)
        elif kind == "colour":
            colourise(px, op[1], op[2], None, used)
        elif kind == "colour_where":
            h, s, v = hsv(px[..., :3])
            n = px.shape[0]
            y, x = (np.mgrid[0:n, 0:n] + 0.5) / n
            colourise(px, op[1], op[2], WHERE[op[3]](h, s, v, x, y), used)
        elif kind == "paint" and painted is not None:
            px[...] = painted


def raster_positions(obj: bpy.types.Object, size: int) -> tuple[np.ndarray, np.ndarray]:
    """World position (rest pose) of every texel of the object's UV layout, and coverage."""
    mesh = obj.data
    mesh.calc_loop_triangles()
    uv_layer = mesh.uv_layers.active.data
    nl = len(mesh.loops)
    uv = np.empty(nl * 2, dtype=np.float64)
    uv_layer.foreach_get("uv", uv)
    uv = uv.reshape(nl, 2) * size - 0.5
    vidx = np.empty(nl, dtype=np.int64)
    mesh.loops.foreach_get("vertex_index", vidx)
    co = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get("co", co)
    mw = np.array(obj.matrix_world)
    co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
    pos = np.zeros((size, size, 3), dtype=np.float64)
    cover = np.zeros((size, size), dtype=bool)
    tris = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64)
    mesh.loop_triangles.foreach_get("loops", tris)
    for a, b, c in tris.reshape(-1, 3):
        p = uv[[a, b, c]]
        x0, y0 = np.floor(p.min(0)).astype(int)
        x1, y1 = np.ceil(p.max(0)).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0)
        x1, y1 = min(x1, size - 1), min(y1, size - 1)
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-12:
            continue
        w0 = ((p[1, 1] - p[2, 1]) * (gx - p[2, 0]) + (p[2, 0] - p[1, 0]) * (gy - p[2, 1])) / d
        w1 = ((p[2, 1] - p[0, 1]) * (gx - p[2, 0]) + (p[0, 0] - p[2, 0]) * (gy - p[2, 1])) / d
        w2 = 1.0 - w0 - w1
        inside = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
        if not inside.any():
            continue
        q = co[vidx[[a, b, c]]]
        val = w0[..., None] * q[0] + w1[..., None] * q[1] + w2[..., None] * q[2]
        pos[gy[inside], gx[inside]] = val[inside]
        cover[gy[inside], gx[inside]] = True
    return pos, cover


def dilate(img: np.ndarray, cover: np.ndarray, steps: int = 4) -> np.ndarray:
    """Grow covered texels into the empty ones next to them (no seams at island borders)."""
    out = img.copy()
    have = cover.copy()
    for _ in range(steps):
        grown = out.copy()
        new = have.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            src_have = np.roll(have, (dy, dx), axis=(0, 1))
            take = src_have & ~new
            grown[take] = np.roll(out, (dy, dx), axis=(0, 1))[take]
            new |= take
        out, have = grown, new
    return out


# UV grid of toigo_long_full_skirt: the main panel runs around the skirt along v (0.04 at the
# back seam to 0.96), down along u (0.04 .. 0.81); the waistband is a strip at u > 0.85.
SKIRT_V = (0.04, 0.96)
SKIRT_BAND_U = 0.85


def paint_madeira_stripes(obj: bpy.types.Object, size: int) -> np.ndarray:
    """Vertical stripes in the colours of the Madeiran costume, 22 repeats around the skirt,
    painted along the asset's own UV grid (bands of constant v); plain red waistband."""
    v = (np.arange(size) + 0.5) / size
    t = (v - SKIRT_V[0]) / (SKIRT_V[1] - SKIRT_V[0]) * 22.0 % 1.0
    # One repeat: wide red, then yellow, red, green, blue, black, white, blue, green, red, yellow.
    bands = [
        (0.30, "#b51f2a"),
        (0.36, "#e2b321"),
        (0.44, "#b51f2a"),
        (0.50, "#2c7a3a"),
        (0.57, "#1f4c99"),
        (0.62, "#161616"),
        (0.66, "#eeeae0"),
        (0.72, "#1f4c99"),
        (0.78, "#2c7a3a"),
        (0.92, "#b51f2a"),
        (1.01, "#e2b321"),
    ]
    column = np.zeros((size, 3), dtype=np.float32)
    lo = 0.0
    for hi, code in bands:
        column[(t >= lo) & (t < hi)] = hex_rgb(code)
        lo = hi
    rgb = np.broadcast_to(column[:, None, :], (size, size, 3)).copy()
    u = (np.arange(size) + 0.5) / size
    rgb[:, u > SKIRT_BAND_U] = hex_rgb("#9c1b25")
    rng = np.random.default_rng(7)
    rgb *= (0.93 + 0.07 * rng.random((size, size, 1))).astype(np.float32)
    return np.concatenate([rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)


def paint_straw_hat(obj: bpy.types.Object, size: int) -> np.ndarray:
    """Straw with a fine weave and a dark band around the base of the crown."""
    pos, cover = raster_positions(obj, size)
    pts = pos[cover]
    centre = pts.mean(0)
    radius = np.hypot(pos[..., 0] - centre[0], pos[..., 1] - centre[1])
    r_max = float(np.hypot(pts[:, 0] - centre[0], pts[:, 1] - centre[1]).max())
    crown = radius < 0.6 * r_max
    z0 = float(pos[..., 2][cover & crown].min())
    band = cover & crown & (pos[..., 2] < z0 + 0.03)
    yy, xx = np.mgrid[0:size, 0:size]
    weave = 0.9 + 0.1 * np.sin(xx * 1.9) * np.sin(yy * 1.9)
    rng = np.random.default_rng(11)
    rgb = hex_rgb("#d8bf86")[None, None, :] * weave[..., None].astype(np.float32)
    rgb *= (0.92 + 0.08 * rng.random((size, size, 1))).astype(np.float32)
    rgb[band] = hex_rgb("#2b241f")
    rgb = dilate(rgb.astype(np.float32), cover)
    return np.concatenate([rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)


PAINTERS = {"madeira_stripes": paint_madeira_stripes, "straw_hat": paint_straw_hat}


def base_colour_image(mat: bpy.types.Material | None) -> bpy.types.Image | None:
    """Image that feeds the base colour of a material (searched upstream), else any image."""
    if mat is None or mat.node_tree is None:
        return None
    nodes = mat.node_tree.nodes
    bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is not None:
        stack = [link.from_node for link in bsdf.inputs["Base Color"].links]
        seen = set()
        while stack:
            node = stack.pop()
            if node.name in seen:
                continue
            seen.add(node.name)
            if node.type == "TEX_IMAGE" and node.image is not None:
                return node.image
            for inp in node.inputs:
                stack.extend(link.from_node for link in inp.links)
    return next((n.image for n in nodes if n.type == "TEX_IMAGE" and n.image is not None), None)


def image_pixels(img: bpy.types.Image | None, size: int) -> np.ndarray:
    """Pixels of an image scaled to size x size, (h, w, 4) float32, bottom row first."""
    if img is None or img.size[0] == 0:
        out = np.ones((size, size, 4), dtype=np.float32)
        out[..., :3] = 0.5
        return out
    work = img.copy()
    work.scale(size, size)
    px = np.empty(size * size * 4, dtype=np.float32)
    work.pixels.foreach_get(px)
    bpy.data.images.remove(work)
    return px.reshape(size, size, 4)


# ---------------------------------------------------------------------------------------------
# Figure


def build_human(fig: dict) -> tuple[bpy.types.Object, bpy.types.Object]:
    """MPFB human with the game_engine rig, clothes and alternative materials."""
    hs = base.mpfb_module("services.humanservice").HumanService
    info = hs._create_default_human_info_dict()
    for key, value in fig["phenotype"].items():
        info["phenotype"][key] = dict(value) if key == "race" else value
    skin = fig["skin"][0] if isinstance(fig["skin"], tuple) else fig["skin"]
    info.update(
        name=fig["id"],
        rig="game_engine",
        proxy=fig["proxy"],
        eyes="low-poly.mhclo",
        eyebrows="eyebrow001.mhclo",
        eyelashes="eyelashes01.mhclo",
        hair=fig["hair"][0],
        clothes=[c for c, _ in fig["clothes"]],
        skin_mhmat=skin,
        skin_material_type="GAMEENGINE",
        eyes_material_type="MAKESKIN",
        clothes_material_type="MAKESKIN",
    )
    alt = {}
    for item, path in fig.get("alt", {}).items():
        mhclo = mpfb_data() / "clothes" / item / f"{item}.mhclo"
        uuid = next(
            line.split()[1]
            for line in mhclo.read_text(encoding="utf-8", errors="replace").splitlines()
            if line.startswith("uuid ")
        )
        alt[uuid] = path
    info["alternative_materials"] = alt
    settings = hs.get_default_deserialization_settings()
    settings["subdiv_levels"] = 0
    basemesh = hs.deserialize_from_dict(info, settings)
    rig = basemesh.parent
    if rig is None or rig.type != "ARMATURE":
        raise RuntimeError(f"{fig['id']}: no rig")
    return rig, basemesh


def readable(path: Path) -> Path:
    """A path Blender can open: on Windows, files past MAX_PATH (260 characters, deep portable
    user directories) are copied to the temp folder first."""
    if os.name != "nt" or len(str(path)) < 250:
        return path
    dst = Path(tempfile.gettempdir()) / "char_workers_locals" / path.name
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile("\\\\?\\" + str(path.resolve()), dst)
    return dst


def mpfb_data() -> Path:
    """Folder of the MPFB assets in the portable user directory."""
    return Path(bpy.utils.extension_path_user(base.MPFB, path="data"))


def part_of(obj: bpy.types.Object) -> str:
    """Asset name of a figure mesh ('male1591', 'short02', 'shoes03', ...)."""
    return obj.name.split(".")[-1]


def ops_for(fig: dict, obj: bpy.types.Object, kind: str) -> list:
    """Recolour ops of the spec for one mesh."""
    name = part_of(obj)
    if kind == "proxymeshes":
        return fig["skin"][1] if isinstance(fig["skin"], tuple) else []
    if kind == "hair":
        return fig["hair"][1]
    if kind == "eyebrows":
        return fig.get("brows", [])
    for mhclo, ops in fig["clothes"]:
        if mhclo.removesuffix(".mhclo") == name:
            return ops
    return []


def torso_points(obj: bpy.types.Object, half_width: float = 0.16) -> np.ndarray:
    """World positions (rest pose) of the vertices near the body axis (no arms or hands)."""
    co = np.empty(len(obj.data.vertices) * 3, dtype=np.float64)
    obj.data.vertices.foreach_get("co", co)
    mw = np.array(obj.matrix_world)
    co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
    return co[np.abs(co[:, 0]) < half_width]


def hide_covered(fig: dict, meshes: list[bpy.types.Object]) -> None:
    """Drop clothing faces another garment covers (a waistband under a sweater, the tucked
    hem of a shirt), which otherwise poke through."""
    by_part = {part_of(o): o for o in meshes}
    for part, side, ref, margin in fig.get("hide", []):
        obj, cover = by_part[part], torso_points(by_part[ref])
        edge = cover[:, 2].min() + margin if side == "above" else cover[:, 2].max() - margin
        mw = obj.matrix_world
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        drop = []
        for f in bm.faces:
            pts = [mw @ v.co for v in f.verts]
            zs = [q.z for q in pts]
            inside = max(abs(q.x) for q in pts) < 0.3
            if inside and (min(zs) > edge if side == "above" else max(zs) < edge):
                drop.append(f)
        bmesh.ops.delete(bm, geom=drop, context="FACES")
        bm.to_mesh(obj.data)
        bm.free()
        LOG.info("%s: %d faces %s %.3f m hidden under %s", obj.name, len(drop), side, edge, ref)


def tile_for(kind: str, name: str) -> int:
    """Atlas tile edge of a part."""
    if kind == "proxymeshes":
        return TILE["body"]
    if kind == "hair":
        return TILE["hair"]
    if kind in ("eyes", "eyebrows", "eyelashes") or "glasses" in name:
        return TILE["tiny"]
    if any(k in name for k in ("shoes", "boots", "flats", "cap", "fedora", "beard")):
        return TILE["small"]
    return TILE["clothes"]


def fit_tiles(sizes: list[int], kinds: list[str], atlas: int) -> None:
    """Halve the largest tile (never the body, later parts first) until all fit the atlas."""
    while sum(s * s for s in sizes) > atlas * atlas:
        i = max(
            (j for j in range(len(sizes)) if kinds[j] != "proxymeshes"), key=lambda j: (sizes[j], j)
        )
        sizes[i] //= 2


def pack_tiles(sizes: list[int], atlas: int) -> list[tuple[int, int]]:
    """Places for power-of-two squares, largest first, in a quadtree (they fit by area)."""
    order = sorted(range(len(sizes)), key=lambda i: (-sizes[i], i))
    free = [(0, 0, atlas)]
    places: dict[int, tuple[int, int]] = {}
    for i in order:
        s = sizes[i]
        fits = [f for f in free if f[2] >= s]
        if not fits:
            raise RuntimeError(f"atlas overflow at tile {i} ({s} px)")
        fx, fy, fs = min(fits, key=lambda f: (f[2], f[1], f[0]))
        free.remove((fx, fy, fs))
        while fs > s:
            fs //= 2
            free += [(fx + fs, fy, fs), (fx, fy + fs, fs), (fx + fs, fy + fs, fs)]
        places[i] = (fx, fy)
    return [places[i] for i in range(len(sizes))]


def tri_budget(kind: str, name: str) -> int | None:
    """Most triangles a clothing part may keep; None leaves the part alone (hair cards, body)."""
    if kind != "clothes":
        return None
    for keys, budget in TRI_BUDGET:
        if any(k in name for k in keys):
            return budget
    return TRI_BUDGET_CLOTHES


def decimate(obj: bpy.types.Object, kind: str) -> None:
    """Collapse heavy clothes to their triangle budget (weights and UVs are interpolated)."""
    budget = tri_budget(kind, part_of(obj))
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    if budget is None or tris <= budget:
        return
    mod = obj.modifiers.new("decimate", "DECIMATE")
    mod.ratio = budget / tris
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_move_to_index(modifier="decimate", index=0)
    bpy.ops.object.modifier_apply(modifier="decimate")
    after = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    LOG.info("%s: decimated %d -> %d triangles", obj.name, tris, after)


def atlas_and_join(
    fig: dict, meshes: list[bpy.types.Object], out_dir: Path
) -> tuple[bpy.types.Object, dict[str, int]]:
    """Recolour every part, pack all textures into one atlas, join the parts into one mesh;
    return the mesh and the triangles of every part."""
    objectservice = base.mpfb_module("services.objectservice").ObjectService
    kinds = [objectservice.get_object_type(o).lower() or "clothes" for o in meshes]
    roles = []
    for o in meshes:
        mat = o.material_slots[0].material if o.material_slots else None
        cutout = mat is not None and mat.name.startswith("cutout:")
        roles.append("cutout" if cutout or "glasses" in part_of(o) else "opaque")
    for o, kind in zip(meshes, kinds, strict=True):
        decimate(o, kind)
    part_tris = {part_of(o): sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes}
    sizes = [tile_for(k, part_of(o)) for o, k in zip(meshes, kinds, strict=True)]
    fit_tiles(sizes, kinds, ATLAS)
    places = pack_tiles(sizes, ATLAS)
    atlas = np.zeros((ATLAS, ATLAS, 4), dtype=np.float32)
    for o, kind, role, s, (x, y) in zip(meshes, kinds, roles, sizes, places, strict=True):
        ops = ops_for(fig, o, kind)
        mat = o.material_slots[0].material if o.material_slots else None
        inner = s - 2 * PAD
        painted = None
        paint = next((op[1] for op in ops if op[0] == "paint"), None)
        if paint:
            painted = PAINTERS[paint](o, inner)
        used = raster_positions(o, inner)[1] if ops else np.ones((inner, inner), dtype=bool)
        tex = next((op[1] for op in ops if op[0] == "tex"), None)
        if tex:
            src_img = bpy.data.images.load(str(readable(mpfb_data() / "clothes" / tex)))
            px = image_pixels(src_img, inner)
            bpy.data.images.remove(src_img)
        else:
            px = image_pixels(base_colour_image(mat), inner)
        apply_ops(px, ops, painted, used)
        if role == "opaque":
            px[..., 3] = 1.0
        tile = np.pad(px, ((PAD, PAD), (PAD, PAD), (0, 0)), mode="edge")
        atlas[y : y + s, x : x + s] = tile
        uv = np.empty(len(o.data.loops) * 2, dtype=np.float64)
        layer = o.data.uv_layers.active
        layer.data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)
        lo, hi = uv.min(0), uv.max(0)
        if (lo < -0.02).any() or (hi > 1.02).any():
            LOG.warning("%s: UVs outside 0..1 (%s .. %s), clamped", o.name, lo, hi)
        uv = np.clip(uv, 0.0, 1.0)
        uv[:, 0] = (x + PAD + uv[:, 0] * inner) / ATLAS
        uv[:, 1] = (y + PAD + uv[:, 1] * inner) / ATLAS
        layer.data.foreach_set("uv", uv.ravel())
        for extra in [u for u in o.data.uv_layers if u != layer]:
            o.data.uv_layers.remove(extra)
        layer.name = "UVMap"
        LOG.info("%s: %s %s tile %d at %d,%d", o.name, kind, role, s, x, y)
    img = bpy.data.images.new(f"atlas_{fig['id']}", ATLAS, ATLAS, alpha=True)
    img.pixels.foreach_set(atlas.ravel())
    path = out_dir / f"{fig['id']}-atlas.png"
    img.filepath_raw = str(path)
    img.file_format = "PNG"
    img.save()
    mat = bpy.data.materials.new(f"cutout:atlas:{fig['id']}")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = 0.8
    bsdf.inputs["Metallic"].default_value = 0.0
    for o in meshes:
        o.data.materials.clear()
        o.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    body = next(o for o, k in zip(meshes, kinds, strict=True) if k == "proxymeshes")
    for o in meshes:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body.name = fig["id"]
    body.data.name = fig["id"]
    return body, part_tris


# ---------------------------------------------------------------------------------------------
# Clips


@dataclass
class Frame:
    """One sampled pose: root location and world rotation of every driven bone."""

    loc: Vector
    rots: dict[str, Quaternion] = field(default_factory=dict)


@dataclass
class Rig:
    """Rest data of library and figure for the retarget."""

    src: bpy.types.Object
    tgt: bpy.types.Object
    order: list
    tgt_rest: dict
    local_rest: dict
    src_rest_q: dict
    src_rest_t: dict
    align: dict
    hips_ratio: float


def knuckles(arm: bpy.types.Object) -> dict[str, Vector]:
    """World vector from the little to the index finger knuckle of each hand (rest pose)."""
    mw = arm.matrix_world
    out = {}
    for side, s in (("Left", "l"), ("Right", "r")):
        index, pinky = arm.data.bones[f"index_01_{s}"], arm.data.bones[f"pinky_01_{s}"]
        out[side] = (mw @ index.head_local) - (mw @ pinky.head_local)
    return out


def twist_angle(axis: Vector, a: Vector, b: Vector) -> float:
    """Signed angle about axis that turns a onto b, both projected onto the plane of axis."""
    axis = axis.normalized()
    pa = (a - axis * a.dot(axis)).normalized()
    pb = (b - axis * b.dot(axis)).normalized()
    return math.atan2(axis.dot(pa.cross(pb)), pa.dot(pb))


def rig_context(src: bpy.types.Object, tgt: bpy.types.Object, tgt_knuckles: dict) -> Rig:
    """Rest matrices and the A- to T-pose alignment of every figure joint. Limbs are swung onto
    the library's rest direction; forearms and hands are also turned about the bone so the
    knuckle lines match (the palms then face the same way as in the library)."""
    sw, tw = src.matrix_world, tgt.matrix_world
    src_knuckles = knuckles(src)
    src_rest = {g: sw @ src.data.bones[s].matrix_local for g, s in base.SOURCE.items()}
    order = sorted(tgt.data.bones, key=base.depth)
    tgt_rest = {b.name: tw @ b.matrix_local for b in order}
    local_rest = {
        b.name: tgt_rest[b.parent.name].inverted() @ tgt_rest[b.name] for b in order if b.parent
    }
    align = {}
    for b in order:
        if b.name not in base.SOURCE:
            continue
        if b.name not in base.LIMBS:
            align[b.name] = Quaternion()
            continue
        sb = src.data.bones[base.SOURCE[b.name]]
        s_dir = sw.to_3x3() @ (sb.tail_local - sb.head_local)
        t_dir = tw.to_3x3() @ (b.tail_local - b.head_local)
        q = base.swing(t_dir, s_dir)
        side = "Left" if b.name.startswith("Left") else "Right"
        if b.name.endswith(("ForeArm", "Hand")):
            angle = twist_angle(s_dir, q @ tgt_knuckles[side], src_knuckles[side])
            q = Quaternion(s_dir.normalized(), angle) @ q
        align[b.name] = q
    ratio = tgt_rest["Hips"].translation.z / max(src_rest["Hips"].translation.z, 1e-6)
    return Rig(
        src=src,
        tgt=tgt,
        order=order,
        tgt_rest=tgt_rest,
        local_rest=local_rest,
        src_rest_q={k: v.to_quaternion() for k, v in src_rest.items()},
        src_rest_t={k: v.translation.copy() for k, v in src_rest.items()},
        align=align,
        hips_ratio=ratio,
    )


def sample(rig: Rig, clip: str, only_frame: float | None = None) -> list[Frame]:
    """Figure poses of a library clip on whole frames (both loop ends included)."""
    action = bpy.data.actions[clip]
    base.set_action(rig.src, action)
    f0, f1 = action.frame_range
    steps = max(int(round(f1 - f0)), 1)
    picks = [f0 + (f1 - f0) * k / steps for k in range(steps + 1)]
    if only_frame is not None:
        picks = [f0 + (f1 - f0) * only_frame]
    scene = bpy.context.scene
    sw = rig.src.matrix_world
    frames = []
    for frame in picks:
        scene.frame_set(int(math.floor(frame)), subframe=frame - math.floor(frame))
        out = Frame(loc=Vector())
        for b in rig.order:
            if b.name not in base.SOURCE:
                continue
            s_pose = sw @ rig.src.pose.bones[base.SOURCE[b.name]].matrix
            delta = s_pose.to_quaternion() @ rig.src_rest_q[b.name].inverted()
            out.rots[b.name] = delta @ rig.align[b.name] @ rig.tgt_rest[b.name].to_quaternion()
            if b.parent is None:
                shift = (s_pose.translation - rig.src_rest_t[b.name]) * rig.hips_ratio
                out.loc = rig.tgt_rest[b.name].translation + shift
        frames.append(out)
    return frames


def forward_kinematics(rig: Rig, frame: Frame) -> dict[str, Matrix]:
    """World matrix of every figure bone for a pose."""
    posed: dict[str, Matrix] = {}
    for b in rig.order:
        if b.parent is None:
            loc = frame.loc
        else:
            loc = (posed[b.parent.name] @ rig.local_rest[b.name]).translation
        rot = frame.rots.get(b.name)
        if rot is None:
            rot = posed[b.parent.name].to_quaternion() @ rig.local_rest[b.name].to_quaternion()
        posed[b.name] = Matrix.LocRotScale(loc, rot, None)
    return posed


def lowest_foot(rig: Rig, frame: Frame) -> float:
    """Height of the lowest ankle or ball joint, metres."""
    posed = forward_kinematics(rig, frame)
    return min(posed[name].translation.z for name in FEET)


def quat_mean(quats: list[Quaternion]) -> Quaternion:
    """Normalised sum of sign-aligned quaternions."""
    ref = quats[0]
    acc = Vector((0.0, 0.0, 0.0, 0.0))
    for q in quats:
        v = Vector(q)
        acc += v if v.dot(Vector(ref)) >= 0 else -v
    # Vector.normalized() ignores the fourth component; normalise as a quaternion.
    return Quaternion(acc).normalized()


def calm_stance(rig: Rig, frames: list[Frame]) -> None:
    """Legs as in the rest pose, thighs turned in a little (feet under the hips), hips still,
    half the pelvis sway."""
    rest_hips = rig.tgt_rest["Hips"]
    for f in frames:
        f.loc = rest_hips.translation.copy()
        for name in LEGS:
            f.rots[name] = rig.tgt_rest[name].to_quaternion()
        for side, sign in (("Left", 1.0), ("Right", -1.0)):
            turn = Quaternion(FORWARD, sign * math.radians(STANCE_IN_DEG))
            f.rots[f"{side}UpLeg"] = turn @ f.rots[f"{side}UpLeg"]
        f.rots["Hips"] = rest_hips.to_quaternion().slerp(f.rots["Hips"], 0.5)


def lighter_jog(rig: Rig, frames: list[Frame], k: float) -> None:
    """Shrink the swing of legs and arms about their cycle mean; keep the stance foot down."""
    before = [lowest_foot(rig, f) for f in frames]
    for name in LEGS + ARMS + ["Hips"]:
        mean = quat_mean([f.rots[name] for f in frames])
        for f in frames:
            f.rots[name] = mean.slerp(f.rots[name], k)
    for f, z0 in zip(frames, before, strict=True):
        f.loc.z += z0 - lowest_foot(rig, f)


def desk_sitting(rig: Rig, frames: list[Frame]) -> None:
    """Arms of the driving clip (hands forward at desk height) and a light typing wobble."""
    arms = sample(rig, DESK_ARMS, only_frame=0.0)[0]
    n = len(frames) - 1
    for i, f in enumerate(frames):
        for name in ARMS:
            f.rots[name] = arms.rots[name].copy()
        t = i / max(n, 1)
        for side, phase in (("Left", 0.0), ("Right", 0.5)):
            a = math.radians(TYPING_DEG) * math.sin(2 * math.pi * (4 * t + phase))
            hand = f"{side}Hand"
            f.rots[hand] = Quaternion(LATERAL, a) @ f.rots[hand]


def posture(frames: list[Frame], name: str, scale: float = 1.0) -> None:
    """Pitch the upper body forwards (positive) or back by the posture's world offsets."""
    for bone, deg in POSTURES[name].items():
        q = Quaternion(LATERAL, math.radians(deg * scale))
        for f in frames:
            if bone in f.rots:
                f.rots[bone] = q @ f.rots[bone]


def write_clip(rig: Rig, frames: list[Frame], name: str) -> float:
    """Key the poses on whole frames into an NLA track; return the length, seconds."""
    tgt = rig.tgt
    out = bpy.data.actions.new(name)
    base.set_action(tgt, out)
    for pb in tgt.pose.bones:
        pb.rotation_mode = "QUATERNION"
    prev: dict[str, Quaternion] = {}
    for k, frame in enumerate(frames):
        posed = forward_kinematics(rig, frame)
        for b in rig.order:
            if b.parent is None:
                basis = rig.tgt_rest[b.name].inverted() @ posed[b.name]
            else:
                basis = rig.local_rest[b.name].inverted() @ posed[b.parent.name].inverted()
                basis = basis @ posed[b.name]
            q = basis.to_quaternion()
            if b.name in prev and prev[b.name].dot(q) < 0:
                q.negate()
            prev[b.name] = q
            pb = tgt.pose.bones[b.name]
            pb.rotation_quaternion = q
            pb.keyframe_insert("rotation_quaternion", frame=k)
            if b.parent is None:
                pb.location = basis.translation
                pb.keyframe_insert("location", frame=k)
    track = tgt.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, out)
    if hasattr(strip, "action_slot") and len(out.slots) > 0:
        strip.action_slot = out.slots[0]
    tgt.animation_data.action = None
    return (len(frames) - 1) / bpy.context.scene.render.fps


def make_clips(fig: dict, rig: Rig) -> dict[str, dict]:
    """All clips of a figure: idle, walk, run, sit, talk; returns length and sources."""
    clips: dict[str, dict] = {}
    post = fig["posture"]

    idle = sample(rig, IDLE)
    calm_stance(rig, idle)
    posture(idle, post)
    clips["idle"] = {"frames": idle, "source": f"{IDLE} (calm stance)"}

    walk = sample(rig, fig["walk"])
    posture(walk, post, 0.8)
    clips["walk"] = {"frames": walk, "source": fig["walk"]}

    run = sample(rig, JOG)
    lighter_jog(rig, run, JOG_SCALE)
    posture(run, post, 0.4)
    clips["run"] = {"frames": run, "source": f"{JOG} (stride x{JOG_SCALE})"}

    sit = sample(rig, SIT)
    if fig["sit"] == "desk":
        desk_sitting(rig, sit)
        posture(sit, post)
        clips["sit"] = {"frames": sit, "source": f"{SIT} + arms of {DESK_ARMS} (desk, typing)"}
    else:
        posture(sit, post, 0.6)
        clips["sit"] = {"frames": sit, "source": SIT}

    talk = sample(rig, TALK)
    calm_stance(rig, talk)
    posture(talk, post, 0.7)
    clips["talk"] = {"frames": talk, "source": f"{TALK} (calm stance)"}

    out = {}
    for name, clip in clips.items():
        seconds = write_clip(rig, clip["frames"], name)
        out[name] = {"seconds": round(seconds, 3), "source": clip["source"]}
    return out


# ---------------------------------------------------------------------------------------------


def parse_args() -> argparse.Namespace:
    """Arguments after Blender's '--'."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--anim", required=True, type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--only", default="", help="comma separated figure ids")
    return p.parse_args(argv)


def build(fig: dict, anim: Path, out_dir: Path) -> dict:
    """Build, recolour, atlas, animate and export one figure."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable(base.MPFB, default_set=True, persistent=True)
    bpy.context.scene.render.fps = 24
    rig_obj, basemesh = build_human(fig)
    meshes = base.figure_meshes(rig_obj, basemesh)
    for obj in meshes:
        base.bake_masks(obj)
    bpy.data.objects.remove(basemesh, do_unlink=True)
    hands = knuckles(rig_obj)
    base.reduce_skeleton(rig_obj, meshes)
    base.material_roles(meshes)
    hide_covered(fig, meshes)
    body, parts = atlas_and_join(fig, meshes, out_dir)
    tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
    src = base.load_library(anim)
    rig = rig_context(src, rig_obj, hands)
    clips = make_clips(fig, rig)
    bpy.data.objects.remove(src, do_unlink=True)
    bpy.context.view_layer.update()
    height = max((body.matrix_world @ v.co).z for v in body.data.vertices)
    path = out_dir / f"{fig['id']}.glb"
    base.export(rig_obj, [body], path)
    return {
        "file": str(path),
        "bytes": path.stat().st_size,
        "tris": tris,
        "native_height_m": round(height, 3),
        "parts": parts,
        "bones": [b.name for b in rig_obj.data.bones],
        "clips": clips,
    }


def main() -> None:
    """Build every figure (or the --only ones) and write the report."""
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    args = parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    only = {s for s in args.only.split(",") if s}
    report_path = args.out / "build-report.json"
    report = json.loads(report_path.read_text(encoding="utf-8")) if report_path.exists() else {}
    for fig in FIGURES:
        if only and fig["id"] not in only:
            continue
        entry = build(fig, args.anim, args.out)
        entry.update(role=fig["role"], label=fig["label"], height_m=fig["height_m"])
        report[fig["id"]] = entry
        LOG.info("%s: %d bytes, %d tris", fig["id"], entry["bytes"], entry["tris"])
        report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("BUILD", json.dumps({k: (v["bytes"], v["tris"]) for k, v in report.items()}))


if __name__ == "__main__":
    main()
