"""2D art: accepted PNG masters from assets-incoming/2d, published as WebP below the asset base.

The repo keeps only art2d.json (one row per file, pinned by sha256); the PNG masters stay in the
gitignored delivery folder and the WebP files in the gitignored asset folder (and later on the
asset server, VITE_ASSET_BASE). The client reads them through apps/web/src/art2d.ts.

    uv run python -m tools.assets.art2d                  convert and verify every row
    uv run python -m tools.assets.art2d --from DIR       read the masters from another folder
    uv run python -m tools.assets.art2d --check          only verify the published files
    uv run python -m tools.assets.art2d --pin            record new sums after a row changes

WebP keeps the alpha channel lossless (alpha_quality 100), so alpha 255 inside stays 255; the
colour is lossy at the quality of the row. Masters are only read, never changed.

Detail gate: a full-screen row (at least FULL_SCREEN_WIDTH wide) must carry real detail at its
size. The picture is shrunk to half and enlarged back; a master that was only resampled up from
a small render loses almost nothing on that trip, so an RMS difference below MIN_DETAIL_RMS is
rejected. A row may name a `detail_waiver` (why it is kept for now, e.g. sent back for -v2).

Cutouts: a row with `cutout` true reads a figure drawn on white (an approved A-pose concept) and
cuts it from its ground with tools/assets/concept_cutouts.py before encoding, so a world cutout
always comes from its approved master.
"""

import argparse
import hashlib
import io
import json
import logging
import re
import sys
from pathlib import Path, PurePosixPath
from typing import Any

from PIL import Image, ImageChops, ImageStat

from . import concept_cutouts, core

log = logging.getLogger("assets")

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = Path(__file__).with_name("art2d.json")
INCOMING = ROOT / "assets-incoming" / "2d"
ART_ROOT = f"{core.ASSET_ROOT}/art2d"
ART_KEYS = frozenset(
    {
        "asset",
        "title",
        "batch",
        "order",
        "source",
        "path",
        "width",
        "height",
        "quality",
        "alpha",
        "origin",
        "license",
        "source_sha256",
        "bytes",
        "sha256",
    }
)
OPTIONAL_KEYS = frozenset({"detail_waiver", "cutout"})
MAX_EDGE = 4096
FULL_SCREEN_WIDTH = 1920
MIN_DETAIL_RMS = 1.5
_SHA_RE = re.compile(r"^[0-9a-f]{64}$")
_ORDER_RE = re.compile(r"^b[0-9]+[a-z]?-[a-z0-9-]+$")

Entry = dict[str, Any]


def load_art(path: Path = MANIFEST) -> list[Entry]:
    """Read the 2D art manifest."""
    return json.loads(path.read_text(encoding="utf-8"))


def _is_count(value: object, low: int, high: int) -> bool:
    """Return True if value is an int (not a bool) in [low, high]."""
    return isinstance(value, int) and not isinstance(value, bool) and low <= value <= high


def validate_art(entries: object, pinned: bool = True) -> list[str]:
    """Return the problems of a 2D art manifest; empty means valid. pinned=False skips sums."""
    if not isinstance(entries, list):
        return ["manifest is not a list"]
    errors: list[str] = []
    seen: set[str] = set()
    for i, entry in enumerate(entries):
        if not isinstance(entry, dict):
            errors.append(f"[{i}] not an object")
            continue
        missing = ART_KEYS - entry.keys()
        if missing:
            errors.append(f"[{i}] missing keys: {sorted(missing)}")
            continue
        path = str(entry["path"])
        if not path.startswith("art2d/") or not core.is_safe_member(path):
            errors.append(f"[{i}] bad path: {path}")
        elif PurePosixPath(path).suffix != ".webp":
            errors.append(f"[{i}] not a webp: {path}")
        if path in seen:
            errors.append(f"[{i}] duplicate path: {path}")
        seen.add(path)
        order, source = str(entry["order"]), str(entry["source"])
        if not _ORDER_RE.match(order):
            errors.append(f"[{i}] bad order id: {order}")
        if (
            not core.is_safe_member(source)
            or not source.startswith(f"{order}/{order}")
            or PurePosixPath(source).suffix != ".png"
        ):
            errors.append(f"[{i}] bad source: {source}")
        if not (_is_count(entry["width"], 1, MAX_EDGE) and _is_count(entry["height"], 1, MAX_EDGE)):
            errors.append(f"[{i}] bad size: {entry['width']}x{entry['height']}")
        if not _is_count(entry["quality"], 1, 100):
            errors.append(f"[{i}] bad quality: {entry['quality']}")
        if not isinstance(entry["alpha"], bool):
            errors.append(f"[{i}] alpha is not a bool")
        waiver = entry.get("detail_waiver")
        if waiver is not None and not (isinstance(waiver, str) and waiver.strip()):
            errors.append(f"[{i}] detail_waiver is not a reason")
        cutout = entry.get("cutout")
        if cutout is not None and not isinstance(cutout, bool):
            errors.append(f"[{i}] cutout is not a bool")
        elif cutout and entry["alpha"] is not True:
            errors.append(f"[{i}] a cutout needs alpha")
        if not pinned:
            continue
        if not _is_count(entry["bytes"], 1, core.MAX_FILE_BYTES):
            errors.append(f"[{i}] bad bytes: {entry['bytes']}")
        for key in ("sha256", "source_sha256"):
            if not _SHA_RE.match(str(entry[key])):
                errors.append(f"[{i}] bad {key}")
    return errors


def sha256_hex(data: bytes) -> str:
    """Return the sha256 hex digest of some bytes."""
    return hashlib.sha256(data).hexdigest()


def detail_rms(image: Image.Image) -> float:
    """RMS difference (0-255) between a picture and its half-size round trip; low means soft."""
    rgb = image.convert("RGB")
    half = (max(1, rgb.width // 2), max(1, rgb.height // 2))
    back = rgb.resize(half, Image.Resampling.LANCZOS).resize(rgb.size, Image.Resampling.LANCZOS)
    rms = ImageStat.Stat(ImageChops.difference(rgb, back)).rms
    return (sum(v * v for v in rms) / len(rms)) ** 0.5


def check_detail(image: Image.Image, entry: Entry) -> None:
    """Raise if a full-screen row is too soft at its size, unless the row carries a waiver."""
    if entry["width"] < FULL_SCREEN_WIDTH:
        return
    rms = detail_rms(image)
    if rms >= MIN_DETAIL_RMS:
        return
    if entry.get("detail_waiver"):
        log.warning("%s soft (detail %.2f): %s", entry["path"], rms, entry["detail_waiver"])
        return
    raise ValueError(
        f"too soft for full screen: detail {rms:.2f} < {MIN_DETAIL_RMS} "
        "(resampled up from a small render? ask for a native render)"
    )


def encode_webp(master: Image.Image, entry: Entry) -> bytes:
    """Encode a master as the WebP of its row; raises if alpha does not survive exactly."""
    mode = "RGBA" if entry["alpha"] else "RGB"
    if entry["alpha"] and "A" not in master.getbands():
        raise ValueError("the row wants alpha, the master has none")
    image = master.convert(mode)
    size = (entry["width"], entry["height"])
    if image.size != size:
        if image.width < size[0] or image.height < size[1]:
            raise ValueError(f"master {image.width}x{image.height} is smaller than {size}")
        # Pillow scales RGBA premultiplied, so no dark fringe appears at the edges.
        image = image.resize(size, Image.Resampling.LANCZOS)
    check_detail(image, entry)
    buffer = io.BytesIO()
    image.save(buffer, "WEBP", quality=entry["quality"], alpha_quality=100, method=6)
    data = buffer.getvalue()
    if entry["alpha"]:
        with Image.open(io.BytesIO(data)) as decoded:
            alpha = decoded.convert("RGBA").getchannel("A").tobytes()
        if alpha != image.getchannel("A").tobytes():
            raise ValueError("alpha changed in the WebP")
    return data


def convert(entry: Entry, incoming: Path) -> tuple[bytes, str]:
    """Read a row's master, cut out if the row says so; return (webp bytes, master sha256)."""
    raw = (incoming / Path(*PurePosixPath(entry["source"]).parts)).read_bytes()
    with Image.open(io.BytesIO(raw)) as master:
        master.load()
        picture = concept_cutouts.cut_concept(master) if entry.get("cutout") else master
        return encode_webp(picture, entry), sha256_hex(raw)


def target_of(entry: Entry, root: Path = ROOT) -> Path:
    """Where a row's WebP is written: below the asset folder."""
    return root / core.ASSET_ROOT / Path(*PurePosixPath(entry["path"]).parts)


def publish(
    entries: list[Entry], incoming: Path, root: Path = ROOT, pin: bool = False
) -> list[str]:
    """Convert every row, write its WebP and compare with the pins; returns the problems.

    With pin=True the sums and sizes of the rows are updated in place instead of compared.
    """
    problems: list[str] = []
    for entry in entries:
        try:
            data, master_sha = convert(entry, incoming)
        except (OSError, ValueError, SyntaxError) as exc:
            problems.append(f"{entry['path']}: {type(exc).__name__}: {exc}")
            continue
        if pin:
            entry.update(source_sha256=master_sha, bytes=len(data), sha256=sha256_hex(data))
        elif master_sha != entry["source_sha256"]:
            problems.append(f"{entry['path']}: master {entry['source']} differs from its pin")
            continue
        elif sha256_hex(data) != entry["sha256"] or len(data) != entry["bytes"]:
            problems.append(f"{entry['path']}: WebP differs from its pin")
            continue
        target = target_of(entry, root)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        log.info("%s %dx%d %d bytes", entry["path"], entry["width"], entry["height"], len(data))
    return problems


def check(entries: list[Entry], root: Path = ROOT) -> list[str]:
    """Return the paths whose published file is missing or differs from its pin."""
    bad = []
    for entry in entries:
        target = target_of(entry, root)
        if not target.is_file() or sha256_hex(target.read_bytes()) != entry["sha256"]:
            bad.append(entry["path"])
    return bad


def save_art(entries: list[Entry], path: Path = MANIFEST) -> None:
    """Write the manifest the way it is committed."""
    text = json.dumps(entries, indent=2, ensure_ascii=False) + "\n"
    path.write_text(text, encoding="utf-8", newline="\n")


def main(argv: list[str] | None = None) -> int:
    """Publish, pin or verify the 2D art of the manifest."""
    parser = argparse.ArgumentParser(prog="tools.assets.art2d", description=__doc__)
    parser.add_argument("--from", dest="incoming", type=Path, default=INCOMING)
    parser.add_argument("--check", action="store_true", help="only verify published files")
    parser.add_argument("--pin", action="store_true", help="record the sums of a new conversion")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    entries = load_art()
    errors = validate_art(entries, pinned=not args.pin)
    if args.check:
        errors += [f"missing or changed: {path}" for path in check(entries)]
    else:
        errors += publish(entries, args.incoming, pin=args.pin)
        if args.pin and not errors:
            save_art(entries)
    for error in errors:
        log.error(error)
    if not errors:
        log.info("%d 2D art files in place below %s", len(entries), ART_ROOT)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
