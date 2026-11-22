"""Street furniture, facade items and planters: specs, texture layouts, sign shapes. No bpy.

Shared by asset_street_textures.py (paints the textures of the built props with Pillow),
asset_street_build.py (Blender build) and asset_street_sheet.py (contact sheet).
Blender axes: z up, the front of every prop faces -y (glTF +z after export).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

CC0 = "CC0-1.0"
CC_BY = "CC-BY-4.0"
OWN = "MIT"
OWN_AUTHOR = "SECsim contributors"
OWN_SOURCE = "tools/blender/asset_street_build.py"
POLYHAVEN = "Poly Haven"

# Output below apps/web/public/assets/models/ (props format per folder, veg format in veg/).
OUTPUT_DIR = "apps/web/public/assets/models/street"
# Sources below the repository root (tools.assets and tools.assets.sketchfab put them there).
POLYHAVEN_DIR = "assets-incoming/polyhaven/models"
SKETCHFAB_DIR = "assets-incoming/sketchfab"

# Texture layouts of the built props: name -> (edge px, {region: (x0, y0, x1, y1)}), y down.
LAYOUTS: dict[str, tuple[int, dict[str, tuple[int, int, int, int]]]] = {
    "bin_post": (
        256,
        {"body": (0, 0, 256, 160), "inner": (0, 160, 128, 256), "metal": (128, 160, 256, 256)},
    ),
    "wheelie_bin": (
        256,
        {
            "body": (0, 0, 256, 128),
            "lid": (0, 128, 256, 192),
            "wheel": (0, 192, 128, 256),
            "metal": (128, 192, 256, 256),
        },
    ),
    "container": (
        512,
        {
            "body": (0, 0, 512, 256),
            "lid": (0, 256, 512, 384),
            "wheel": (0, 384, 256, 512),
            "metal": (256, 384, 512, 512),
        },
    ),
    "ecoponto": (
        512,
        {
            "paper": (0, 0, 512, 128),
            "packaging": (0, 128, 512, 256),
            "glass": (0, 256, 512, 384),
            "knob": (0, 384, 256, 512),
            "pad": (256, 384, 512, 512),
        },
    ),
    "sign": (
        512,
        {"face": (32, 0, 480, 448), "back": (0, 448, 256, 512), "pole": (256, 448, 512, 512)},
    ),
    "bus_shelter": (
        512,
        {
            "glass": (0, 0, 256, 256),
            "roof": (256, 0, 512, 128),
            "frame": (256, 128, 512, 192),
            "bench": (256, 192, 512, 256),
            "map": (0, 256, 256, 512),
            "plaque": (256, 256, 512, 384),
            "plinth": (256, 384, 512, 512),
        },
    ),
    "kiosk": (
        512,
        {
            "wall": (0, 0, 256, 256),
            "window_ice": (256, 0, 384, 256),
            "window_news": (384, 0, 512, 256),
            "roof": (0, 256, 256, 384),
            "awning": (256, 256, 512, 384),
            "plinth": (0, 384, 256, 512),
            "gold": (256, 384, 384, 512),
            "counter": (384, 384, 512, 512),
        },
    ),
    "agave": (256, {"leaf": (0, 0, 256, 256)}),
    "bench_street": (512, {"wood": (0, 0, 512, 256), "iron": (0, 256, 512, 512)}),
}


def octagon() -> list[tuple[float, float]]:
    """Regular octagon with flat top, in the unit square (v up)."""
    k = 1 / (2 + math.sqrt(2))
    return [(k, 0), (1 - k, 0), (1, k), (1, 1 - k), (1 - k, 1), (k, 1), (0, 1 - k), (0, k)]


def disc(sides: int = 16) -> list[tuple[float, float]]:
    """Regular polygon approximating a circle, in the unit square."""
    step = 2 * math.pi / sides
    return [(0.5 + 0.5 * math.cos(step * i), 0.5 + 0.5 * math.sin(step * i)) for i in range(sides)]


SQUARE = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
# Inverted triangle (point down), equilateral, in the unit square: top edge at v = 1.
YIELD = [(0.5, 1 - math.sqrt(3) / 2), (1.0, 1.0), (0.0, 1.0)]


@dataclass(frozen=True)
class SignSpec:
    """One road sign: plate outline in the unit square and its size in metres."""

    name: str
    title: str
    outline: tuple[tuple[float, float], ...]
    # Width and height of the unit square in metres.
    size_m: tuple[float, float]
    # Height of the plate centre above the ground, metres.
    centre_m: float = 2.45


SIGNS: tuple[SignSpec, ...] = (
    SignSpec("sign_stop", "Stop sign", tuple(octagon()), (0.7, 0.7)),
    SignSpec("sign_yield", "Give way sign", tuple(YIELD), (0.9, 0.9), centre_m=2.35),
    SignSpec("sign_no_entry", "No entry sign", tuple(disc(16)), (0.6, 0.6)),
    SignSpec("sign_one_way", "One-way street sign", tuple(SQUARE), (0.6, 0.6)),
    SignSpec("sign_parking", "Parking sign", tuple(SQUARE), (0.6, 0.6)),
    SignSpec("sign_pedestrian_zone", "Pedestrian zone sign", tuple(SQUARE), (0.6, 0.6)),
    SignSpec("sign_bus_stop", "Bus stop sign", tuple(SQUARE), (0.6, 0.6)),
)


@dataclass(frozen=True)
class SourcePart:
    """A piece taken from a downloaded model."""

    # Relative to the sources root.
    file: str
    # Substrings of object names to keep; empty keeps all meshes.
    objects: tuple[str, ...] = ()
    # Turn about z (degrees) that brings the front of the source to -y.
    yaw_deg: float = 0.0
    # Uniform fit: (axis, metres) for the size along x, y or z after the turn.
    fit: tuple[str, float] | None = None
    # Shift after fitting; the part stands foot-centred at the origin before it, metres.
    offset: tuple[float, float, float] = (0.0, 0.0, 0.0)
    # Triangle targets of lod0 and lod1 for this part.
    triangles: tuple[int, int] = (500, 100)
    # Texture cell edge in the atlas for each textured material of the part, pixels.
    cell_px: int = 512
    # Merge coincident vertices first: sources exported as loose quads lose thin stems to
    # the decimation otherwise.
    weld: bool = False
    # Factor on the sRGB base colour of untextured materials (a dark source).
    brighten: float = 1.0
    # Stand on the centre of the lowest leaves ("foot") or of the bounding box ("bbox", for a
    # mound without a stem whose lowest leaves lie on one side).
    centre: str = "foot"


@dataclass(frozen=True)
class Soil:
    """Soil surface inside a pot or box: a disc or a rectangle, metres."""

    height_m: float
    radius_m: float = 0.0
    size_m: tuple[float, float] = (0.0, 0.0)


@dataclass(frozen=True)
class Asset:
    """One web-ready prop set (props format: lod0.glb, lod1.glb, manifest.json)."""

    name: str
    title: str
    kind: str  # "source", "planter" or "built"
    license: str
    author: str
    page_url: str
    parts: tuple[SourcePart, ...] = ()
    # Built props: builder function name in asset_street_build and texture layout name.
    builder: str = ""
    layout: str = ""
    # Longest atlas edge for sourced props, pixels.
    texture_px: int = 512
    # "foot": origin on the ground below the centre; "wall": origin on the wall plane, at the
    # lowest point, the prop reaching out towards the front.
    origin: str = "foot"
    # Materials whose faces glow at night (written as vertex attribute _GLOW).
    glow_materials: tuple[str, ...] = ()
    # Base colour with alpha cut (leaves, glass frit); written as PNG.
    alpha: bool = False
    # Roughness of built props and of planter atlases (no ORM map there).
    roughness: float = 0.8
    # Hard-surface props: drop imported custom normals, sharpen edges above this angle.
    sharp_deg: float | None = None
    # Sourced props: raise the triangle target until every height slice keeps its outline.
    outline: bool = True
    # Thin sheet-metal shells: the simplified level may keep the inner side only.
    double_sided: bool = False
    # Sourced props: the far level keeps every height slice of the near level.
    far_outline: bool = True
    # Built props only: triangle counts are whatever the builder makes; listed for the docs.
    soil: Soil | None = None
    note: str = ""
    # Extra credits (assembled props): (title, author, page, licence) of every source.
    sources: tuple[tuple[str, str, str, str], ...] = field(default_factory=tuple)


def ph(asset: str, folder: str) -> str:
    """Path of a Poly Haven glTF (1k) below the sources root."""
    return f"{POLYHAVEN_DIR}/{folder}/{asset}_1k.gltf"


def sf(name: str) -> str:
    """Path of a Sketchfab download below the sources root."""
    return f"{SKETCHFAB_DIR}/{name}/model.glb"


PH_PAGE = "https://polyhaven.com/a/"
EXOTIC = (
    "Exotic Low-Poly Plants Pack",
    "dicramble",
    "https://sketchfab.com/3d-models/exotic-low-poly-plants-pack-fceb7deeae26441c8b394426568c2cab",
    CC_BY,
)
HYDRANGEA = (
    "Hydrangea",
    "hui.an.michelle.li",
    "https://sketchfab.com/3d-models/hydrangea-d2213888b4974bd8a58a8c82e70a79db",
    CC_BY,
)
ALOE = (
    "Aloe Vera",
    "Aiman.Ghani",
    "https://sketchfab.com/3d-models/aloe-vera-039478621559470a9bc8b80e62d916c4",
    CC_BY,
)
POT = ("Planter Pot Clay", POLYHAVEN, PH_PAGE + "planter_pot_clay", CC0)
BOX = ("Planter Box 01", POLYHAVEN, PH_PAGE + "planter_box_01", CC0)
OWN_AGAVE = ("Agave rosette", OWN_AUTHOR, OWN_SOURCE, OWN)

POT_FILE = ph("planter_pot_clay", "planter_pot")
# The flat colours of the exotic pack are darker than the other plants of the game.
EXOTIC_BRIGHTEN = 1.35

ASSETS: tuple[Asset, ...] = (
    # --- Poly Haven, decimated -------------------------------------------------------------
    Asset(
        "bench_painted",
        "Painted Wooden Bench",
        "source",
        CC0,
        POLYHAVEN,
        PH_PAGE + "painted_wooden_bench",
        parts=(SourcePart(ph("painted_wooden_bench", "bench_painted"), triangles=(630, 170)),),
        note="Two LODs, textures 512 px.",
    ),
    Asset(
        "potted_plant_small",
        "Potted Plant 04",
        "source",
        CC0,
        POLYHAVEN,
        PH_PAGE + "potted_plant_04",
        parts=(
            SourcePart(ph("potted_plant_04", "potted_plant"), triangles=(700, 150), cell_px=256),
        ),
        outline=False,
        far_outline=False,
        note="Decimated to two LODs, textures 256 px.",
    ),
    Asset(
        "aircon",
        "Exterior Aircon Unit",
        "source",
        CC0,
        POLYHAVEN,
        PH_PAGE + "exterior_aircon_unit",
        parts=(
            SourcePart(
                ph("exterior_aircon_unit", "aircon"),
                objects=("exterior_aircon_unit",),
                triangles=(400, 220),
                cell_px=256,
            ),
        ),
        origin="wall",
        sharp_deg=35.0,
        outline=False,
        double_sided=True,
        note="Clean unit only, decimated to two LODs, two materials merged into one atlas, "
        "fan grille as a flat dark colour, origin on the wall plane.",
    ),
    Asset(
        "aircon_rusted",
        "Exterior Aircon Unit (rusted)",
        "source",
        CC0,
        POLYHAVEN,
        PH_PAGE + "exterior_aircon_unit",
        parts=(
            SourcePart(
                ph("exterior_aircon_unit", "aircon"),
                objects=("exterior_aircon_unit_rusted",),
                triangles=(400, 220),
                cell_px=256,
            ),
        ),
        origin="wall",
        sharp_deg=35.0,
        outline=False,
        double_sided=True,
        note="Rusted unit only, decimated to two LODs, two materials merged into one atlas, "
        "fan grille as a flat dark colour, origin on the wall plane.",
    ),
    Asset(
        "utility_box",
        "Utility Box 01",
        "source",
        CC0,
        POLYHAVEN,
        PH_PAGE + "utility_box_01",
        parts=(SourcePart(ph("utility_box_01", "utility_box"), triangles=(300, 60)),),
        sharp_deg=35.0,
        note="Decimated to two LODs, textures 512 px.",
    ),
    Asset(
        "utility_box_wide",
        "Utility Box 02",
        "source",
        CC0,
        POLYHAVEN,
        PH_PAGE + "utility_box_02",
        parts=(SourcePart(ph("utility_box_02", "utility_box_wide"), triangles=(300, 60)),),
        sharp_deg=35.0,
        note="Decimated to two LODs, textures 512 px.",
    ),
    Asset(
        "wall_lamp",
        "Street Lamp 02",
        "source",
        CC0,
        POLYHAVEN,
        PH_PAGE + "street_lamp_02",
        parts=(SourcePart(ph("street_lamp_02", "wall_lamp"), triangles=(1500, 300)),),
        origin="wall",
        glow_materials=("street_lamp_02_glass", "street_lamp_02_bulb"),
        note="Decimated to two LODs, materials merged, glass glows at night, origin on the "
        "wall plane.",
    ),
    Asset(
        "cafe_table",
        "Outdoor Table Chair Set 01 (table)",
        "source",
        CC0,
        POLYHAVEN,
        PH_PAGE + "outdoor_table_chair_set_01",
        parts=(
            SourcePart(
                ph("outdoor_table_chair_set_01", "cafe_set"),
                objects=("outdoor_table_chair_set_01_table",),
                triangles=(500, 110),
            ),
        ),
        note="Table taken out of the set, decimated to two LODs, textures 512 px.",
    ),
    Asset(
        "cafe_chair",
        "Outdoor Table Chair Set 01 (chair)",
        "source",
        CC0,
        POLYHAVEN,
        PH_PAGE + "outdoor_table_chair_set_01",
        parts=(
            SourcePart(
                ph("outdoor_table_chair_set_01", "cafe_set"),
                objects=("outdoor_table_chair_set_01_chair_01",),
                yaw_deg=180.0,
                triangles=(600, 130),
            ),
        ),
        note="One chair taken out of the set and turned to face +z, decimated to two LODs.",
    ),
    # --- Planted pots and boxes (one atlas with alpha) -------------------------------------
    Asset(
        "planter_strelitzia",
        "Clay pot with bird of paradise",
        "planter",
        CC_BY,
        "dicramble; Poly Haven",
        EXOTIC[2],
        parts=(
            SourcePart(POT_FILE, fit=("z", 0.48), triangles=(260, 64), cell_px=128),
            SourcePart(
                sf("exotic_plants"),
                objects=("Strelicia",),
                fit=("z", 1.25),
                offset=(0, 0, 0.40),
                triangles=(1150, 200),
                weld=True,
                brighten=EXOTIC_BRIGHTEN,
            ),
        ),
        alpha=True,
        roughness=0.85,
        soil=Soil(height_m=0.43, radius_m=0.25),
        sources=(POT, EXOTIC),
        note="Pot scaled to 0.48 m, strelitzia scaled to 1.25 m and set into it, soil added, "
        "both decimated, colours merged into one atlas.",
    ),
    Asset(
        "planter_fatsia",
        "Clay pot with fatsia",
        "planter",
        CC_BY,
        "dicramble; Poly Haven",
        EXOTIC[2],
        parts=(
            SourcePart(POT_FILE, fit=("z", 0.40), triangles=(260, 64), cell_px=128),
            SourcePart(
                sf("exotic_plants"),
                objects=("Fatsia",),
                fit=("z", 0.9),
                offset=(0, 0, 0.30),
                triangles=(900, 200),
                weld=True,
                brighten=EXOTIC_BRIGHTEN,
            ),
        ),
        alpha=True,
        roughness=0.85,
        soil=Soil(height_m=0.36, radius_m=0.21),
        sources=(POT, EXOTIC),
        note="Pot scaled to 0.40 m, fatsia scaled to 0.9 m and set into it, soil added, both "
        "decimated, colours merged into one atlas.",
    ),
    Asset(
        "planter_aloe",
        "Clay pot with aloe",
        "planter",
        CC_BY,
        "Aiman.Ghani; Poly Haven",
        ALOE[2],
        parts=(
            SourcePart(POT_FILE, fit=("z", 0.30), triangles=(220, 56), cell_px=128),
            SourcePart(
                sf("aloe"), fit=("z", 0.5), offset=(0, 0, 0.22), triangles=(900, 190), cell_px=384
            ),
        ),
        alpha=True,
        roughness=0.85,
        soil=Soil(height_m=0.27, radius_m=0.155),
        sources=(POT, ALOE),
        note="Pot scaled to 0.30 m, aloe scaled to 0.5 m and set into it, soil added, both "
        "decimated, textures merged into one atlas.",
    ),
    Asset(
        "planter_agave",
        "Clay pot with agave",
        "planter",
        OWN,
        "Poly Haven; SECsim contributors",
        PH_PAGE + "planter_pot_clay",
        parts=(SourcePart(POT_FILE, fit=("z", 0.36), triangles=(240, 60), cell_px=128),),
        builder="agave_in_pot",
        layout="agave",
        alpha=False,
        roughness=0.8,
        soil=Soil(height_m=0.32, radius_m=0.185),
        sources=(POT, OWN_AGAVE),
        note="Pot scaled to 0.36 m with a built agave rosette and soil.",
    ),
    Asset(
        "planter_box_hydrangea",
        "Planter box with hydrangea",
        "planter",
        CC_BY,
        "hui.an.michelle.li; Poly Haven",
        HYDRANGEA[2],
        parts=(
            SourcePart(ph("planter_box_01", "planter_box"), triangles=(520, 110), cell_px=128),
            SourcePart(
                sf("hydrangea"),
                fit=("x", 0.98),
                offset=(0, 0, 0.30),
                triangles=(880, 190),
                cell_px=384,
                centre="bbox",
            ),
        ),
        alpha=True,
        roughness=0.85,
        soil=Soil(height_m=0.37, size_m=(0.84, 0.36)),
        sources=(BOX, HYDRANGEA),
        note="Box decimated, hydrangea scaled to the box length and set into it, soil added, "
        "textures merged into one atlas.",
    ),
    # --- Built from scratch (own geometry and textures) -------------------------------------
    Asset(
        "bin_post",
        "Litter bin on a post",
        "built",
        OWN,
        OWN_AUTHOR,
        OWN_SOURCE,
        builder="bin_post",
        layout="bin_post",
        roughness=0.55,
    ),
    Asset(
        "wheelie_bin",
        "Wheelie bin 240 l",
        "built",
        OWN,
        OWN_AUTHOR,
        OWN_SOURCE,
        builder="wheelie_bin",
        layout="wheelie_bin",
        roughness=0.6,
        note="Light grey: take its colour from the instance tint.",
    ),
    Asset(
        "container",
        "Waste container 1100 l",
        "built",
        OWN,
        OWN_AUTHOR,
        OWN_SOURCE,
        builder="container",
        layout="container",
        roughness=0.6,
        note="Light grey: take its colour from the instance tint.",
    ),
    Asset(
        "ecoponto",
        "Recycling bells (paper, packaging, glass)",
        "built",
        OWN,
        OWN_AUTHOR,
        OWN_SOURCE,
        builder="ecoponto",
        layout="ecoponto",
        roughness=0.5,
    ),
    Asset(
        "bus_shelter",
        "Bus shelter",
        "built",
        OWN,
        OWN_AUTHOR,
        OWN_SOURCE,
        builder="bus_shelter",
        layout="bus_shelter",
        alpha=True,
        roughness=0.45,
    ),
    Asset(
        "kiosk",
        "Kiosk for papers and ice cream",
        "built",
        OWN,
        OWN_AUTHOR,
        OWN_SOURCE,
        builder="kiosk",
        layout="kiosk",
        roughness=0.6,
    ),
    Asset(
        "bench_street",
        "Street bench",
        "built",
        OWN,
        OWN_AUTHOR,
        OWN_SOURCE,
        builder="bench_street",
        layout="bench_street",
        roughness=0.7,
    ),
    *(
        Asset(
            sign.name,
            sign.title,
            "built",
            OWN,
            OWN_AUTHOR,
            OWN_SOURCE,
            builder="sign",
            layout="sign",
            roughness=0.45,
        )
        for sign in SIGNS
    ),
)


@dataclass(frozen=True)
class VegArt:
    """A plant set in the format of veg/manifest.json (three LODs, shared atlas)."""

    name: str
    species: str
    title: str
    objects: tuple[str, ...]
    height: float
    targets: tuple[int, int, int]
    sink: float = 0.02
    crown_at: float = 0.5
    wind: tuple[float, float] = (0.04, 0.05)


@dataclass(frozen=True)
class VegGroup:
    """One source with its atlas: file below the sources root, credits and arts."""

    name: str
    file: str
    source: str
    license: str
    author: str
    arts: tuple[VegArt, ...]
    # Untextured source: a small atlas is enough (colour swatches only).
    flat: bool = False
    # Origin below the lowest leaves ("foot") or below the bounding box centre ("bbox").
    centre: str = "foot"
    # Factor on the sRGB base colour of untextured materials.
    brighten: float = 1.0


VEG_GROUPS: tuple[VegGroup, ...] = (
    VegGroup(
        "exotic",
        sf("exotic_plants"),
        EXOTIC[2],
        CC_BY,
        EXOTIC[1],
        arts=(
            VegArt(
                "strelitzia",
                "strelitzia",
                "Bird of paradise",
                ("Strelicia",),
                1.5,
                (1500, 520, 160),
                crown_at=0.55,
                wind=(0.05, 0.06),
            ),
            VegArt(
                "fatsia",
                "fatsia",
                "Fatsia",
                ("Fatsia",),
                1.1,
                (1200, 420, 140),
                crown_at=0.55,
                wind=(0.04, 0.05),
            ),
        ),
        flat=True,
        brighten=EXOTIC_BRIGHTEN,
    ),
    VegGroup(
        "hydrangea",
        sf("hydrangea"),
        HYDRANGEA[2],
        CC_BY,
        HYDRANGEA[1],
        arts=(
            VegArt(
                "hydrangea",
                "hydrangea",
                "Hydrangea",
                (),
                1.0,
                (1240, 480, 160),
                crown_at=0.55,
                wind=(0.03, 0.05),
            ),
        ),
        centre="bbox",
    ),
    VegGroup(
        "aloe",
        sf("aloe"),
        ALOE[2],
        CC_BY,
        ALOE[1],
        arts=(
            VegArt(
                "aloe", "agave", "Aloe", (), 0.6, (1400, 480, 150), crown_at=0.4, wind=(0.0, 0.02)
            ),
        ),
    ),
)

# The agave set is built (asset_street_build.agave_leaves), not decimated from a source.
AGAVE_VEG = VegArt(
    "agave", "agave", "Agave", (), 0.95, (240, 96, 40), crown_at=0.4, wind=(0.0, 0.015)
)


def asset_by_name(name: str) -> Asset:
    """Return the asset spec with this name; raises KeyError if there is none."""
    for asset in ASSETS:
        if asset.name == name:
            return asset
    raise KeyError(name)


def sign_by_name(name: str) -> SignSpec:
    """Return the sign spec with this name; raises KeyError if there is none."""
    for sign in SIGNS:
        if sign.name == name:
            return sign
    raise KeyError(name)


def region_uv(layout: str, region: str) -> tuple[float, float, float, float]:
    """UV rectangle (u0, v0, u1, v1) of a texture region, v up, with a half texel inset."""
    edge, regions = LAYOUTS[layout]
    x0, y0, x1, y1 = regions[region]
    inset = 0.5
    return (
        (x0 + inset) / edge,
        1 - (y1 - inset) / edge,
        (x1 - inset) / edge,
        1 - (y0 + inset) / edge,
    )
