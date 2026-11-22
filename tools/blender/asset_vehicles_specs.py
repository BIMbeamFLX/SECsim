"""What asset_vehicles_build.py makes: one spec per parked vehicle set. Pure Python, no bpy.

Frame of the specs (Blender): z up, front towards -Y, origin on the ground under the middle of
the footprint. The exported glTF is y up with the front towards +z.
"""

from __future__ import annotations

from dataclasses import dataclass, field

CC0 = "CC0-1.0"
CC_BY = "CC-BY-4.0"
CC0_URL = "https://creativecommons.org/publicdomain/zero/1.0/"
CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/"
# Built here by script: the project owner decides the licence.
OWN = "own assets of the project owner"

# Paint the instances may take (sRGB hex), the first entries are the most common.
CAR_PALETTE = (
    "#e9e9e6",
    "#b8bcc0",
    "#e9e9e6",
    "#6e7378",
    "#1e2124",
    "#1f3555",
    "#8e1e1e",
    "#7fa6c8",
    "#cbbf9f",
    "#2e4a3a",
)
VAN_PALETTE = ("#ecece8", "#ecece8", "#c3c6c8", "#e9e2cf", "#365a8c")
SCOOTER_PALETTE = ("#9ed3c0", "#b8322f", "#e8dfc6", "#7bb4d9")


@dataclass(frozen=True)
class Face:
    """How faces of one source material are drawn: colour, paint share and glow."""

    # Linear RGB; None keeps the source colour.
    rgb: tuple[float, float, float] | None = None
    # 1 where the instance paint replaces the colour (rgb then holds the shade of the paint).
    paint: float = 0.0
    # 1 where the face lights up at night (lamps, signs).
    glow: float = 0.0
    # Role used for the front check and the simple levels: body, glass, head, tail, tyre, trim.
    role: str = "trim"


GLASS = Face(rgb=(0.022, 0.03, 0.038), role="glass")
TYRE = Face(rgb=(0.018, 0.018, 0.02), role="tyre")
RIM = Face(rgb=(0.32, 0.33, 0.34), role="trim")
HEAD = Face(rgb=(0.95, 0.9, 0.75), glow=1.0, role="head")
TAIL = Face(rgb=(0.6, 0.03, 0.02), glow=1.0, role="tail")
DARK = Face(rgb=(0.03, 0.03, 0.032), role="trim")
GREY = Face(rgb=(0.12, 0.12, 0.125), role="trim")
PAINT = Face(rgb=(0.82, 0.82, 0.82), paint=1.0, role="body")
PAINT_DARK = Face(rgb=(0.62, 0.62, 0.62), paint=1.0, role="body")
TAXI_YELLOW = Face(rgb=(0.9, 0.52, 0.0), role="body")
TAXI_BLUE = Face(rgb=(0.02, 0.09, 0.32), role="body")

# Quaternius car materials, shared by the pack.
QUATERNIUS_FACES = {
    "Windows": GLASS,
    "Black": DARK,
    "Grey": GREY,
    "Headlights": HEAD,
    "TailLights": TAIL,
    "Material.007": GREY,
}


@dataclass(frozen=True)
class VehicleSpec:
    """Recipe for one vehicle set: source, size, faces, detail levels and credits."""

    name: str
    kind: str
    # File below assets-incoming (polypizza/<id>/model.glb, kenney/<kit>/<file>.glb), or ""
    # for a vehicle built here (see builder).
    source: str
    license: str
    title: str
    author: str
    author_url: str
    page_url: str
    # Target length (y extent) in metres; width and height scale on their own when given.
    length_m: float
    width_m: float | None = None
    height_m: float | None = None
    # Triangle targets of lod0 and lod1; lod2 is a box hull below 40 triangles.
    triangles: tuple[int, int] = (1800, 300)
    # Material name -> face rule; materials not listed keep their colour.
    faces: dict[str, Face] = field(default_factory=dict)
    # How colours come from a textured source: "" (material colours), "average", "texel".
    texture: str = ""
    # Classifier for textured sources (see asset_vehicles_build.classify_*).
    classify: str = ""
    # Object names that contain this are wheels: replaced by simple round wheels.
    wheels: str = ""
    # Procedural builder name for vehicles made here.
    builder: str = ""
    palette: tuple[str, ...] = ()
    # Taxi stripe: (low, high) share of the height on the body sides, linear RGB.
    stripe: tuple[float, float] | None = None
    # Depth below the highest point within which faces belong to a roof sign that glows, m.
    sign_depth_m: float | None = None
    # Turn the colours of faces no rule claims into neutral greys (toy kits tint them).
    neutral_trim: bool = False
    changes: str = ""


QUATERNIUS_PAGE = "https://quaternius.com/packs/cars.html"
POLY_PIZZA = "https://poly.pizza/m/"

SPECS: tuple[VehicleSpec, ...] = (
    VehicleSpec(
        name="car_hatch",
        kind="car",
        source="polypizza/unqqkULtRU/model.glb",
        license=CC0,
        title="Car (Cars Pack, NormalCar2)",
        author="Quaternius",
        author_url="https://quaternius.com",
        page_url=f"{POLY_PIZZA}unqqkULtRU",
        length_m=4.05,
        width_m=1.92,
        faces={**QUATERNIUS_FACES, "LightBlue": PAINT},
        wheels="Wheel",
        palette=CAR_PALETTE,
        changes="scaled to 4.05 m, paint and lights as vertex colours, simple wheels, LODs",
    ),
    VehicleSpec(
        name="car_sedan",
        kind="car",
        source="polypizza/Cz6yDaUcM9/model.glb",
        license=CC0,
        title="Car (Cars Pack, NormalCar1)",
        author="Quaternius",
        author_url="https://quaternius.com",
        page_url=f"{POLY_PIZZA}Cz6yDaUcM9",
        length_m=4.5,
        faces={**QUATERNIUS_FACES, "Blue": PAINT},
        wheels="Wheel",
        palette=CAR_PALETTE,
        changes="scaled to 4.5 m, paint and lights as vertex colours, simple wheels, LODs",
    ),
    VehicleSpec(
        name="car_suv",
        kind="car",
        source="polypizza/xsMtZhBkxL/model.glb",
        license=CC0,
        title="SUV (Cars Pack)",
        author="Quaternius",
        author_url="https://quaternius.com",
        page_url=f"{POLY_PIZZA}xsMtZhBkxL",
        length_m=4.45,
        width_m=2.08,
        faces={**QUATERNIUS_FACES, "White": PAINT},
        wheels="Wheel",
        palette=CAR_PALETTE,
        changes="scaled to 4.45 m, paint and lights as vertex colours, simple wheels, LODs",
    ),
    VehicleSpec(
        name="car_coupe",
        kind="car",
        source="polypizza/OyqKvX9xNh/model.glb",
        license=CC0,
        title="Sports Car (Cars Pack, SportsCar)",
        author="Quaternius",
        author_url="https://quaternius.com",
        page_url=f"{POLY_PIZZA}OyqKvX9xNh",
        length_m=4.3,
        faces={**QUATERNIUS_FACES, "Orange": PAINT, "DarkOrange": PAINT_DARK},
        wheels="Wheel",
        palette=CAR_PALETTE,
        changes="scaled to 4.3 m, paint and lights as vertex colours, simple wheels, LODs",
    ),
    VehicleSpec(
        name="taxi",
        kind="taxi",
        source="polypizza/x43lOScTpN/model.glb",
        license=CC0,
        title="Taxi (Cars Pack)",
        author="Quaternius",
        author_url="https://quaternius.com",
        page_url=f"{POLY_PIZZA}x43lOScTpN",
        length_m=4.55,
        faces={**QUATERNIUS_FACES, "Yellow": TAXI_YELLOW},
        wheels="Wheel",
        stripe=(0.4, 0.47),
        sign_depth_m=0.085,
        changes=(
            "scaled to 4.55 m, repainted yellow with a blue side stripe (Funchal look), roof sign"
            " glows, lights as vertex colours, simple wheels, LODs"
        ),
    ),
    VehicleSpec(
        name="car_sport",
        kind="car",
        source="polypizza/1mkmFkAz5v/model.glb",
        license=CC0,
        title="Sports Car (Cars Pack, SportsCar2)",
        author="Quaternius",
        author_url="https://quaternius.com",
        page_url=f"{POLY_PIZZA}1mkmFkAz5v",
        length_m=4.35,
        width_m=1.9,
        faces={**QUATERNIUS_FACES, "White": PAINT},
        wheels="Wheel",
        palette=CAR_PALETTE,
        changes="scaled to 4.35 x 1.9 m, paint and lights as vertex colours, simple wheels, LODs",
    ),
    VehicleSpec(
        name="van",
        kind="van",
        source="kenney/car-kit/van.glb",
        license=CC0,
        title="Van (Car Kit 3.1)",
        author="Kenney",
        author_url="https://kenney.nl",
        page_url="https://kenney.nl/assets/car-kit",
        length_m=4.9,
        width_m=1.95,
        height_m=2.2,
        texture="texel",
        classify="kenney",
        wheels="wheel",
        neutral_trim=True,
        palette=VAN_PALETTE,
        changes=(
            "stretched to 4.9 x 1.95 x 2.2 m, palette texture into vertex colours, body as paint,"
            " simple wheels, LODs"
        ),
    ),
    VehicleSpec(
        name="truck_box",
        kind="truck",
        source="kenney/car-kit/delivery.glb",
        license=CC0,
        title="Delivery (Car Kit 3.1)",
        author="Kenney",
        author_url="https://kenney.nl",
        page_url="https://kenney.nl/assets/car-kit",
        length_m=6.6,
        width_m=2.25,
        height_m=3.05,
        texture="texel",
        classify="kenney",
        wheels="wheel",
        neutral_trim=True,
        palette=VAN_PALETTE,
        changes=(
            "stretched to 6.6 x 2.25 x 3.05 m, palette texture into vertex colours, box as"
            " paint, simple wheels, LODs"
        ),
    ),
    VehicleSpec(
        name="bus_city",
        kind="bus",
        source="",
        builder="bus",
        license=OWN,
        title="City bus",
        author="SEC Simulator",
        author_url="",
        page_url="",
        length_m=12.0,
        triangles=(3000, 500),
        changes="built in Blender by tools/blender/asset_vehicles_build.py, no operator livery",
    ),
    VehicleSpec(
        name="scooter_parked",
        kind="scooter",
        source="",
        builder="scooter",
        license=OWN,
        title="Parked scooter",
        author="SEC Simulator",
        author_url="",
        page_url="",
        length_m=1.64,
        triangles=(900, 160),
        palette=SCOOTER_PALETTE,
        changes="built in Blender by tools/blender/asset_vehicles_build.py, generic, no brand",
    ),
)


def spec_by_name(name: str) -> VehicleSpec:
    """Return the spec with this name; raises KeyError if there is none."""
    for spec in SPECS:
        if spec.name == name:
            return spec
    raise KeyError(name)


def srgb_to_linear(value: float) -> float:
    """sRGB transfer function, inverse, for one channel in 0..1."""
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def hex_to_linear(code: str) -> tuple[float, float, float]:
    """'#rrggbb' to linear RGB."""
    raw = code.lstrip("#")
    return tuple(srgb_to_linear(int(raw[i : i + 2], 16) / 255) for i in (0, 2, 4))  # type: ignore[return-value]


def scale_factors(
    spec: VehicleSpec, size: tuple[float, float, float]
) -> tuple[float, float, float]:
    """Scale per axis that brings a source of this size (x, y, z) to the spec's size."""
    uniform = spec.length_m / size[1]
    sx = spec.width_m / size[0] if spec.width_m else uniform
    sz = spec.height_m / size[2] if spec.height_m else uniform
    return (sx, uniform, sz)


def credit_line(spec: VehicleSpec) -> str:
    """Licence note for asset.copyright of the exported files."""
    owner = f"{spec.title} by {spec.author}" if spec.author else spec.title
    parts = [owner, spec.license, spec.page_url]
    note = "built for SEC Simulator" if spec.builder else "modified for SEC Simulator"
    return ", ".join(part for part in parts if part) + f"; {note}"
