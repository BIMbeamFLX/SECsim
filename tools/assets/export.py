"""Derive per-tier texture files and write the texture manifest the client reads."""

import json
import logging
from collections.abc import Iterable
from pathlib import Path, PurePosixPath

from PIL import Image

from . import catalog, core, hdri
from .core import Entry

log = logging.getLogger("assets")

# Edge lengths the client may ask for, largest first (quality high, medium, low).
TEXTURE_SIZES = (2048, 1024, 512)
TEXTURE_DIR = f"{core.ASSET_ROOT}/textures"
MANIFEST_NAME = "manifest.json"
ROLE_STEMS = {"map": "diff", "normalMap": "nor", "arm": "arm"}
JPEG_QUALITY = 90


def group_texture_entries(entries: Iterable[Entry]) -> dict[str, dict[str, Entry]]:
    """Group texture entries of the fetch manifest as registry name -> file stem -> entry."""
    groups: dict[str, dict[str, Entry]] = {}
    for entry in entries:
        if entry["kind"] != "texture":
            continue
        path = PurePosixPath(entry["path"])
        groups.setdefault(path.parent.name, {})[path.stem] = entry
    return groups


def list_missing_maps(stems: Iterable[str]) -> list[str]:
    """Return the maps a set lacks: colour, normal and either arm or roughness are required."""
    have = set(stems)
    missing = [stem for stem in ("diff", "nor") if stem not in have]
    if "arm" not in have and "rough" not in have:
        missing.append("arm|rough")
    return missing


def build_size_files(name: str, source_px: int, sizes: Iterable[int]) -> dict[str, dict[str, str]]:
    """Map each offered size to the files of its roles, relative to the texture directory."""
    offered = sorted({min(size, source_px) for size in sizes}, reverse=True)
    files: dict[str, dict[str, str]] = {}
    for size in offered:
        suffix = "" if size == source_px else f"_{size}"
        files[str(size)] = {role: f"{name}/{stem}{suffix}.jpg" for role, stem in ROLE_STEMS.items()}
    return files


def pack_arm(rough: Image.Image, ao: Image.Image | None, metal: Image.Image | None) -> Image.Image:
    """Pack AO (R), roughness (G) and metalness (B) into one image, like a Poly Haven arm map."""
    green = rough.convert("L")
    red = ao.convert("L").resize(green.size) if ao else Image.new("L", green.size, 255)
    blue = metal.convert("L").resize(green.size) if metal else Image.new("L", green.size, 0)
    return Image.merge("RGB", (red, green, blue))


def measure_mean_srgb(image: Image.Image) -> list[int]:
    """Return the mean colour of an sRGB image, averaged in linear light, as sRGB bytes."""
    small = image.convert("RGB").resize((32, 32), Image.Resampling.BOX)
    raw = small.tobytes()
    count = len(raw) // 3
    sums = [sum((byte / 255) ** 2.2 for byte in raw[k::3]) for k in range(3)]
    return [round((value / count) ** (1 / 2.2) * 255) for value in sums]


def _is_fresh(target: Path, sources: Iterable[Path]) -> bool:
    """Return True if target exists and is not older than any of its sources."""
    if not target.is_file():
        return False
    stamp = target.stat().st_mtime
    return all(source.stat().st_mtime <= stamp for source in sources)


def derive_set(folder: Path, sizes: Iterable[int] = TEXTURE_SIZES) -> tuple[int, list[int]]:
    """Write arm.jpg (if only single maps exist) and the smaller sizes. Returns (px, mean)."""
    arm = folder / "arm.jpg"
    rough = folder / "rough.jpg"
    if rough.is_file():
        optional = (folder / "ao.jpg", folder / "metal.jpg")
        parts = [rough, *(path for path in optional if path.is_file())]
        if not _is_fresh(arm, parts):
            opened = {path.stem: Image.open(path) for path in parts}
            packed = pack_arm(opened["rough"], opened.get("ao"), opened.get("metal"))
            packed.save(arm, quality=JPEG_QUALITY + 2)
            log.info("packed %s", arm.as_posix())
    with Image.open(folder / "diff.jpg") as colour:
        source_px = colour.width
        mean = measure_mean_srgb(colour)
    for size in sizes:
        if size >= source_px:
            continue
        for stem in ROLE_STEMS.values():
            source = folder / f"{stem}.jpg"
            target = folder / f"{stem}_{size}.jpg"
            if _is_fresh(target, [source]):
                continue
            with Image.open(source) as image:
                scaled = image.convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
                scaled.save(target, quality=JPEG_QUALITY)
    return source_px, mean


def export_textures(root: Path, entries: list[Entry]) -> int:
    """Derive all texture sets on disk and write the client manifest. Returns problem count."""
    base = root / TEXTURE_DIR
    textures: dict[str, dict] = {}
    problems = 0
    for name, files in sorted(group_texture_entries(entries).items()):
        folder = base / name
        missing = list_missing_maps(files)
        absent = [stem for stem in files if not (folder / f"{stem}.jpg").is_file()]
        if missing or absent:
            problems += 1
            log.warning("SKIPPED texture %s: missing %s", name, ", ".join(missing + absent))
            continue
        try:
            source_px, mean = derive_set(folder)
        except (OSError, ValueError, SyntaxError) as exc:
            problems += 1
            log.warning("SKIPPED texture %s: %s: %s", name, type(exc).__name__, exc)
            continue
        first = next(iter(files.values()))
        textures[name] = {
            "asset": first["asset"],
            "source": first["source"],
            "page_url": first["page_url"],
            "license": first["license"],
            "repeatMeters": catalog.TEXTURE_TILE_M.get(name, catalog.DEFAULT_TILE_M),
            "mean": mean,
            "sizes": build_size_files(name, source_px, TEXTURE_SIZES),
        }
    if not base.is_dir():
        return problems
    manifest = {"version": 1, "textures": textures}
    (base / MANIFEST_NAME).write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    log.info("texture manifest: %d sets in %s/%s", len(textures), TEXTURE_DIR, MANIFEST_NAME)
    return problems


def export_hdris(root: Path, entries: list[Entry]) -> int:
    """Write the per-tier copies of every downloaded .hdr sky. Returns the problem count."""
    problems = 0
    for entry in entries:
        path = root / entry["path"]
        if entry["kind"] != "hdri" or path.suffix != ".hdr":
            continue
        if not path.is_file():
            problems += 1
            log.warning("SKIPPED hdri %s: file missing", entry["path"])
            continue
        try:
            hdri.derive_hdri(path)
        except (OSError, ValueError, IndexError) as exc:
            problems += 1
            log.warning("SKIPPED hdri %s: %s: %s", entry["path"], type(exc).__name__, exc)
    return problems
