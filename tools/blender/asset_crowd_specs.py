"""Crowd figures (passers-by): sources, heights, tint regions and clips for asset_crowd_build.py.

Every figure is a CC0 model by Quaternius, downloaded from its Poly Pizza page. Two rig families:
- "modular": Ultimate Modular Men / Women packs, 62 joints, idle, walk and wave clips;
  the sit clip is retargeted from a "basic" figure.
- "basic": Animated Men / Women packs, 31 joints, idle, walk and sit clips.
Pure data, no bpy: the build and the checks both import it.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE_DIR = ROOT / "assets-incoming/polypizza"
# Blender output before compression (git-ignored), and the shipped folder.
STAGING_DIR = ROOT / ".cache/crowd"
OUTPUT_DIR = ROOT / "apps/web/public/assets/models/crowd"

LICENSE = "CC0-1.0"
LICENSE_URL = "https://creativecommons.org/publicdomain/zero/1.0/"
AUTHOR = "Quaternius"
AUTHOR_URL = "https://quaternius.com"

PACKS = {
    "modular_men": (
        "Ultimate Modular Men Pack",
        "https://quaternius.com/packs/ultimatemodularcharacters.html",
    ),
    "modular_women": (
        "Ultimate Modular Women Pack",
        "https://quaternius.com/packs/ultimatemodularwomen.html",
    ),
    "basic_men": ("Animated Men Pack", "https://quaternius.com/packs/animatedmen.html"),
    "basic_women": ("Animated Women Pack", "https://quaternius.com/packs/animatedwomen.html"),
}

# Tint regions; the vertex attribute _REGION holds index / 4.
REGIONS = ("fixed", "top", "bottom", "skin")

# Triangle limits per level.
LOD0_TRIANGLES = 1500
LOD1_TRIANGLES = 450
# Clips are resampled to this rate.
CLIP_FPS = 15

# Impostor atlas: rows are view directions, columns are poses (8 walk phases, idle, sit).
IMPOSTOR_DIRECTIONS = 8
IMPOSTOR_WALK_PHASES = 8
IMPOSTOR_COLUMNS = (
    "walk0",
    "walk1",
    "walk2",
    "walk3",
    "walk4",
    "walk5",
    "walk6",
    "walk7",
    "idle",
    "sit",
)
# Cell size of the albedo block at 1024 px; mask and normal blocks are half that.
IMPOSTOR_CELL_PX = (64, 128)
# World box a cell covers, metres: width, height, bottom (below the feet).
IMPOSTOR_BOX_M = (1.25, 2.0, -0.04)

# sRGB palettes for per-instance tints, chosen for a summer day in Funchal.
TOPS = (
    "#f2f0ea",
    "#e8dcc0",
    "#8fb8de",
    "#24344f",
    "#b23a36",
    "#e07a5f",
    "#d9a441",
    "#6b7342",
    "#3f7d5a",
    "#2f7f86",
    "#232323",
    "#8a8d91",
    "#d98aa6",
    "#9b86c4",
    "#d9773a",
    "#5f7fa6",
)
BOTTOMS = (
    "#3c5a80",
    "#283a55",
    "#222222",
    "#c8b58e",
    "#8b8060",
    "#6e7073",
    "#e9e6df",
    "#26324a",
    "#59603b",
    "#6a4a33",
)
SKINS = ("#f1d3b8", "#e6bc98", "#d39f7a", "#b47b57", "#8d5a3b", "#5f3b26")
SUITS = ("#2e3135", "#27344b", "#1b1b1d", "#6d7075", "#b9a27c", "#3b3f46")
DRESSES = ("#a8332f", "#4f7d4c", "#2b3a5c", "#d8b43a", "#ece7dc", "#d77fa0", "#7fa9d1", "#222222")
WORK_TOPS = ("#878276", "#5f6b78", "#2f3a4a", "#9a9a96", "#3e4a3a")
HIKE_TOPS = ("#3e5a3a", "#b23a36", "#2f5f8a", "#d9773a", "#6b7342", "#d9a441", "#4a4a4a")
HIKE_BOTTOMS = ("#6a5a39", "#59603b", "#4a4a4a", "#283a55", "#8b8060")


@dataclass(frozen=True)
class FigureSpec:
    """One crowd figure: where it comes from and how it is cut up."""

    name: str
    title: str
    source_id: str
    pack: str
    sex: str
    height_m: float
    # "Mesh/Material" or "*/Material" -> region; the first entry of a region gives its colour.
    regions: dict[str, str]
    # Top and bottom share one tint (suits).
    linked: bool = False
    palettes: dict[str, tuple[str, ...]] = field(default_factory=dict)

    @property
    def family(self) -> str:
        """Rig family: 'modular' or 'basic'."""
        return self.pack.split("_")[0]

    @property
    def page_url(self) -> str:
        """Poly Pizza page of the model."""
        return f"https://poly.pizza/m/{self.source_id}"


def _figure(
    name: str,
    title: str,
    source_id: str,
    pack: str,
    sex: str,
    height_m: float,
    regions: dict[str, str],
    **extra: object,
) -> FigureSpec:
    regions = {**regions, "*/Skin": "skin"}
    return FigureSpec(name, title, source_id, pack, sex, height_m, regions, **extra)  # type: ignore[arg-type]


SPECS: list[FigureSpec] = [
    _figure(
        "suit_m",
        "Business Man",
        "JFrLIKqvCH",
        "modular_men",
        "m",
        1.80,
        {"Suit_Body/Suit": "top", "Suit_Legs/Suit": "bottom"},
        linked=True,
        palettes={"top": SUITS},
    ),
    _figure(
        "tee_m",
        "Casual Character",
        "kZ3DmIoGip",
        "modular_men",
        "m",
        1.78,
        {
            "Casual2_Body/LightBrown": "top",
            "Casual2_Legs/LightBlue": "bottom",
            "*/Skin_Darker": "skin",
        },
    ),
    _figure(
        "beach_m",
        "Beach Character",
        "DojKLcO34E",
        "modular_men",
        "m",
        1.78,
        {"Beach_Body/LightBrown": "top", "Beach_Legs/Red_Dark": "bottom"},
    ),
    _figure(
        "hoodie_m",
        "Hoodie Character",
        "gKLBoRsyKe",
        "modular_men",
        "m",
        1.76,
        {"Casual_Body/Purple": "top", "Casual_Legs/LightBlue": "bottom"},
    ),
    _figure(
        "worker_m",
        "Worker",
        "Yg2bQZO6Hj",
        "modular_men",
        "m",
        1.80,
        {
            "Worker_Body/LightBrown": "top",
            "Worker_Legs/Brown": "bottom",
            "Worker_Legs/Brown2": "bottom",
        },
        palettes={"top": WORK_TOPS},
    ),
    _figure(
        "hiker_m",
        "Adventurer",
        "5EGWBMpuXq",
        "modular_men",
        "m",
        1.80,
        {
            "Adventurer_Body/Green": "top",
            "Adventurer_Body/LightGreen": "top",
            "Adventurer_Legs/Brown": "bottom",
            "Adventurer_Legs/Brown2": "bottom",
        },
        palettes={"top": HIKE_TOPS, "bottom": HIKE_BOTTOMS},
    ),
    _figure(
        "punk_m",
        "Punk",
        "BTALZymknF",
        "modular_men",
        "m",
        1.86,
        {"Punk_Body/Black": "top", "Punk_Legs/LightBlue": "bottom"},
    ),
    _figure(
        "elder_m",
        "Man in Suit",
        "mQnGoME1ez",
        "basic_men",
        "m",
        1.74,
        {"BaseHuman/Shirt": "top", "BaseHuman/Pants": "bottom"},
        linked=True,
        palettes={"top": SUITS},
    ),
    _figure(
        "shirt_m",
        "Man",
        "fjHyMd5Wxw",
        "basic_men",
        "m",
        1.78,
        {"BaseHuman/Shirt": "top", "BaseHuman/Pants": "bottom"},
    ),
    _figure(
        "sleeves_m",
        "Man in Long Sleeves",
        "DLptRuewTn",
        "basic_men",
        "m",
        1.80,
        {"BaseHuman/Shirt": "top", "BaseHuman/Pants": "bottom"},
    ),
    _figure(
        "shorts_m",
        "Man",
        "HMnuH5geEG",
        "basic_men",
        "m",
        1.76,
        {"BaseHuman/Shirt": "top", "BaseHuman/Pants": "bottom"},
    ),
    _figure(
        "blouse_f",
        "Animated Woman",
        "qJ2gsTUBHL",
        "modular_women",
        "f",
        1.66,
        {"Casual_Body/White": "top", "Casual_Legs/Orange": "bottom"},
    ),
    _figure(
        "sundress_f",
        "Animated Woman",
        "nIItLV9nxS",
        "modular_women",
        "f",
        1.66,
        {"Formal_Body/LimeGreen": "top", "Formal_Legs/LimeGreen": "top"},
        palettes={"top": DRESSES},
    ),
    _figure(
        "hiker_f",
        "Adventurer",
        "ZwF0K7WBmu",
        "modular_women",
        "f",
        1.66,
        {"Adventurer_Body/LightGreen": "top", "Adventurer_Legs/LightGreen": "bottom"},
        palettes={"top": HIKE_TOPS, "bottom": HIKE_BOTTOMS},
    ),
    _figure(
        "punk_f",
        "Punk",
        "djXoqejw6w",
        "modular_women",
        "f",
        1.70,
        {"Punk_Body/Pink": "top", "Punk_Legs/Black": "bottom"},
    ),
    _figure(
        "tee_f",
        "Woman Casual",
        "jpKRgGDxhk",
        "basic_women",
        "f",
        1.66,
        {"Female/Shirt": "top", "Female/Pants": "bottom"},
    ),
    _figure(
        "tank_f",
        "Woman in Tank Top",
        "XqzeZGB7iU",
        "basic_women",
        "f",
        1.68,
        {"BaseHuman.000/Shirt": "top", "BaseHuman.000/Pants": "bottom"},
    ),
    _figure(
        "dress_f",
        "Woman in Dress",
        "zMyPlQXBzq",
        "basic_women",
        "f",
        1.66,
        {"Female/Dress": "top"},
        palettes={"top": DRESSES},
    ),
    _figure(
        "jacket_f",
        "Woman",
        "AQsd9ngvKU",
        "basic_women",
        "f",
        1.66,
        {"Female/Jacket": "top", "Female/LightJacket": "top", "Female/Pants": "bottom"},
    ),
]

# Load order of the client (it takes the first N per tier): everyday clothes first, men and
# women alternating, the conspicuous outfits last.
PRIORITY = (
    "tee_m",
    "tee_f",
    "shirt_m",
    "dress_f",
    "shorts_m",
    "tank_f",
    "beach_m",
    "blouse_f",
    "suit_m",
    "jacket_f",
    "elder_m",
    "sundress_f",
    "sleeves_m",
    "hiker_f",
    "hoodie_m",
    "punk_f",
    "hiker_m",
    "worker_m",
    "punk_m",
)

# Clips per family: output name -> (source action suffix, first frame, last frame, loop).
# Frames are those of the source at 24 fps; None = whole action. "{sex}" is Man or Female.
CLIPS = {
    "modular": {
        "idle": ("Idle_Neutral", None, None, True),
        "walk": ("Walk", None, None, True),
        "wave": ("Wave", None, None, True),
    },
    "basic": {
        "idle": ("{sex}_Idle", None, None, True),
        "walk": ("{sex}_Walk", None, None, True),
        "sit": ("{sex}_Sitting", 50.0, 200.0, True),
    },
}
# Sit clip of the modular figures: retargeted from these basic figures (by sex).
SIT_DONOR = {"m": "shorts_m", "f": "tee_f"}

# Bones dropped from the rigs; their weights go to the listed bone.
DROP_BONES = {
    "modular": {
        "prefixes": ("Index", "Middle", "Ring", "Pinky", "Thumb"),
        "into": "Wrist",
        "helpers": ("PT.L", "PT.R"),
    },
    "basic": {
        "prefixes": ("MiddleHand", "Fingers", "Thumb"),
        "into": "Palm",
        "helpers": ("PoleTarget.L", "PoleTarget.R"),
    },
}
# Modular bone <- basic bone for the sit retarget (rotations in armature space).
RETARGET = {
    "Body": "Body",
    "Hips": "Hips",
    "Abdomen": "Abdomen",
    "Torso": "Torso",
    "Chest": "Torso",
    "Neck": "Neck",
    "Head": "Head",
    "Shoulder.L": "Shoulder.L",
    "UpperArm.L": "UpperArm.L",
    "LowerArm.L": "LowerArm.L",
    "Wrist.L": "Palm.L",
    "Shoulder.R": "Shoulder.R",
    "UpperArm.R": "UpperArm.R",
    "LowerArm.R": "LowerArm.R",
    "Wrist.R": "Palm.R",
    "UpperLeg.L": "UpperLeg.L",
    "LowerLeg.L": "LowerLeg.L",
    "Foot.L": "Foot.L",
    "UpperLeg.R": "UpperLeg.R",
    "LowerLeg.R": "LowerLeg.R",
    "Foot.R": "Foot.R",
}
# Anatomical parent of bones that hang off the rig root (IK-style feet).
ANATOMY_PARENT = {"Foot.L": "LowerLeg.L", "Foot.R": "LowerLeg.R"}


def spec_by_name(name: str) -> FigureSpec:
    """The spec of one figure; raises KeyError."""
    for spec in SPECS:
        if spec.name == name:
            return spec
    raise KeyError(name)


def palettes_of(spec: FigureSpec) -> dict[str, tuple[str, ...]]:
    """Tint palettes of a figure: its overrides on top of the shared ones."""
    base = {"top": TOPS, "bottom": BOTTOMS, "skin": SKINS}
    return {**base, **spec.palettes}
