"""What prop_build.py makes: one spec per web-ready prop set. Pure Python, no bpy."""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from pathlib import Path

SKETCHFAB_DIR = Path("assets-incoming/sketchfab")
POLYHAVEN_DIR = Path("assets-incoming/polyhaven/models")
OUTPUT_DIR = Path("apps/web/public/assets/models/props")
CC0 = "CC0-1.0"
CC_BY = "CC-BY-4.0"


@dataclass(frozen=True)
class PaintBand:
    """Part of a hull that takes the paint of an instance: the outer skin between two heights."""

    low_m: float
    high_m: float
    # Mean luminance of the source albedo in the band; paint is scaled relative to it.
    luminance: float


@dataclass(frozen=True)
class PropSpec:
    """Recipe for one prop: source, target frame, size, detail levels and textures."""

    name: str
    source: Path
    license: str
    # Rotation about the vertical axis that turns the front (the bow) towards Blender -Y.
    yaw_deg: float = 0.0
    # Target extent in metres per Blender axis after the rotation; one axis scales uniformly.
    fit_m: dict[str, float] = field(default_factory=dict)
    # Height of the origin above the lowest point, as a fraction of the height (0 = foot).
    origin_height: float = 0.0
    # Triangle targets of lod0 and lod1.
    triangles: tuple[int, int] = (3000, 500)
    # Longest texture edge written to lod0.glb, pixels.
    texture_px: int = 1024
    # Materials whose faces glow at night (exported as vertex attribute _GLOW).
    glow_materials: tuple[str, ...] = ()
    # Merge all materials into one texture atlas (sources with many small materials).
    atlas: bool = False
    # Bake flat material colours into vertex colours and drop the materials.
    vertex_colours: bool = False
    # Materials that share the texture set of another material: merged into the first one.
    merge_materials: bool = False
    # Drop loose sheets taller than this share of the height with this share of length squared.
    drop_sheets: tuple[float, float] | None = None
    paint: PaintBand | None = None
    # Materials drawn with alpha test (their base colour texture keeps its alpha channel).
    alpha_materials: tuple[str, ...] = ()
    # Re-encode textures as JPEG (sources without alpha that ship PNG).
    jpeg: bool = False
    # Simplified levels widen parts closer to the vertical axis than this (a mast), metres.
    post_radius_m: float | None = None
    # Fixed credits for sources without an entry in credits.json.
    title: str = ""
    author: str = ""
    page_url: str = ""


SPECS: tuple[PropSpec, ...] = (
    PropSpec(
        name="fisher_boat",
        source=SKETCHFAB_DIR / "fisher_boat/model.glb",
        license=CC_BY,
        fit_m={"y": 7.0},
        origin_height=0.2,
        triangles=(3200, 260),
        texture_px=2048,
        atlas=True,
        jpeg=True,
        paint=PaintBand(low_m=0.12, high_m=1.25, luminance=0.62),
    ),
    PropSpec(
        name="fishing_boat",
        source=SKETCHFAB_DIR / "fishing_boat/model.glb",
        license=CC_BY,
        # Narrower than the source: the skiff is drawn as a slim Madeiran open boat.
        fit_m={"x": 2.0, "y": 5.4},
        origin_height=0.3,
        triangles=(2400, 160),
        jpeg=True,
        paint=PaintBand(low_m=-0.05, high_m=0.62, luminance=0.09),
    ),
    PropSpec(
        name="sailboat",
        source=SKETCHFAB_DIR / "sailboat/model.glb",
        license=CC_BY,
        fit_m={"y": 10.6},
        origin_height=0.0975,
        triangles=(2600, 220),
        drop_sheets=(0.3, 0.02),
        jpeg=True,
        paint=PaintBand(low_m=0.06, high_m=1.0, luminance=0.6),
    ),
    PropSpec(
        name="ship",
        source=POLYHAVEN_DIR / "ship/dutch_ship_medium_1k.gltf",
        license=CC0,
        yaw_deg=-90.0,
        fit_m={"y": 40.0},
        origin_height=2.0 / 24.657,
        triangles=(30000, 6000),
        alpha_materials=("dutch_ship_medium_sails",),
        title="Dutch Ship Medium",
        author="Poly Haven",
        page_url="https://polyhaven.com/a/dutch_ship_medium",
    ),
    PropSpec(
        name="street_lamp",
        source=POLYHAVEN_DIR / "street_lamp/street_lamp_01_1k.gltf",
        license=CC0,
        fit_m={"z": 4.3},
        triangles=(3000, 500),
        glow_materials=("street_lamp_01_glass", "street_lamp_01_bulb"),
        merge_materials=True,
        post_radius_m=0.05,
        title="Street Lamp 01",
        author="Poly Haven",
        page_url="https://polyhaven.com/a/street_lamp_01",
    ),
    PropSpec(
        name="street_lamp_b",
        source=SKETCHFAB_DIR / "street_lamp_b/model.glb",
        license=CC_BY,
        yaw_deg=90.0,
        fit_m={"z": 6.0},
        triangles=(2500, 400),
        glow_materials=("light",),
        jpeg=True,
        merge_materials=True,
        post_radius_m=0.05,
    ),
    PropSpec(
        name="chair",
        source=POLYHAVEN_DIR / "chair/plastic_monobloc_chair_01_1k.gltf",
        license=CC0,
        triangles=(1000, 200),
        texture_px=512,
        title="Plastic Monobloc Chair 01",
        author="Poly Haven",
        page_url="https://polyhaven.com/a/plastic_monobloc_chair_01",
    ),
    PropSpec(
        name="ping_pong_table",
        source=SKETCHFAB_DIR / "ping_pong_table/model.glb",
        license=CC_BY,
        # The playing surface is 0.76 m high; the net adds 0.159 m to the bounds.
        fit_m={"x": 2.74, "y": 1.525, "z": 0.919},
        triangles=(1172, 300),
        vertex_colours=True,
    ),
)


def spec_by_name(name: str) -> PropSpec:
    """Return the spec with this name; raises KeyError if there is none."""
    for spec in SPECS:
        if spec.name == name:
            return spec
    raise KeyError(name)


def scale_factors(spec: PropSpec, size: tuple[float, float, float]) -> tuple[float, float, float]:
    """Scale per Blender axis that brings a source of this size to the fit of the spec."""
    axes = {"x": 0, "y": 1, "z": 2}
    if not spec.fit_m:
        return (1.0, 1.0, 1.0)
    given = {axes[axis]: target / size[axes[axis]] for axis, target in spec.fit_m.items()}
    if len(given) == 1:
        factor = next(iter(given.values()))
        return (factor, factor, factor)
    mean = sum(given.values()) / len(given)
    return (given.get(0, mean), given.get(1, mean), given.get(2, mean))


def credits_for(spec: PropSpec, credits: list[dict[str, object]]) -> dict[str, str]:
    """Title, author and page of a spec: from credits.json for Sketchfab, else from the spec."""
    for entry in credits:
        if entry.get("name") == spec.name:
            return {
                "title": str(entry.get("title", "")),
                "author": str(entry.get("author", "")),
                "author_url": str(entry.get("author_url", "")),
                "source": str(entry.get("source", "")),
            }
    return {"title": spec.title, "author": spec.author, "author_url": "", "source": spec.page_url}


def sha256_of(path: Path) -> str:
    """Hex sha256 of a file."""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def write_index(out_dir: Path) -> list[str]:
    """Write props/manifest.json listing every built set under out_dir; returns the names."""
    names: list[str] = []
    for spec in SPECS:
        manifest = out_dir / spec.name / "manifest.json"
        if not manifest.is_file():
            continue
        data = json.loads(manifest.read_text(encoding="utf-8"))
        if all((out_dir / spec.name / name).is_file() for name in data.get("files", {})):
            names.append(spec.name)
    index = {"version": 1, "props": names}
    (out_dir / "manifest.json").write_text(json.dumps(index, indent=1) + "\n", encoding="utf-8")
    return names
