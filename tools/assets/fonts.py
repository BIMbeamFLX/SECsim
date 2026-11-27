"""UI fonts: two open-licence faces, cut to Latin and shipped as woff2, listed in fonts.json.

Inter is the UI face (body, chips, key caps, numbers), Chakra Petch Bold the display face
(titles, verbs). The sources are pinned files of github.com/google/fonts; the game ships a Latin
subset with only the axis ranges it uses (a static font has none), plus each licence text.

    uv run python -m tools.assets.fonts --fetch    download missing sources (pinned sums)
    uv run python -m tools.assets.fonts            build the woff2 files, compare with the pins
    uv run python -m tools.assets.fonts --pin      build and write their sizes and sums
    uv run python -m tools.assets.fonts --check    verify the installed files
    ... --root DIR                                 another checkout (source and asset folders)

The sources are only read, never changed. The intro comic's lettering fonts are not here
(apps/web/public/fonts/README.md).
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
from urllib.parse import urlsplit

from . import core

log = logging.getLogger("assets.fonts")

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = Path(__file__).with_name("fonts.json")
FONT_KEYS = frozenset(
    {
        "asset",
        "family",
        "title",
        "author",
        "author_url",
        "page_url",
        "source_url",
        "license",
        "license_url",
        "license_source_url",
        "source_path",
        "source_bytes",
        "source_sha256",
        "license_path",
        "license_sha256",
        "axes",
        "used_as",
        "outputs",
    }
)
OUTPUT_KEYS = frozenset({"path", "bytes", "sha256"})
FONT_PREFIX = f"{core.ASSET_ROOT}/fonts/"
SOURCE_PREFIX = "assets-incoming/fonts/"
# Pinned google/fonts commits only: raw.githubusercontent.com/google/fonts/<40 hex>/...
SOURCE_URL_RE = re.compile(r"^https://raw\.githubusercontent\.com/google/fonts/[0-9a-f]{40}/")
OPEN_LICENSES = frozenset({"OFL-1.1", "Apache-2.0"})
_SHA_RE = re.compile(r"^[0-9a-f]{64}$")
# What the game writes: Latin (German, Portuguese and the rest of Western Europe), typographic
# punctuation, the euro and bitcoin signs, arrows, the multiplication sign and a few marks.
# apps/web/src/fonts.ts uses the same string as unicode-range; a test keeps them equal.
UNICODE_RANGE = (
    "U+0020-007E, U+00A0-017F, U+2009-200A, U+2010-2015, U+2018-201A, U+201C-201E, "
    "U+2020-2022, U+2026, U+2030, U+2032-2033, U+2039-203A, U+2044, U+20AC, U+20BF, U+2122, "
    "U+2190-2193, U+21E7, U+2212, U+2248, U+2260, U+2264-2265, U+25B8, U+25C2, U+2713-2715"
)
# OpenType features kept in the subset (tnum: tabular figures for speed, distance, timers).
FEATURES = (
    "kern liga calt ccmp locl mark mkmk case frac tnum pnum lnum zero ss02 cv05 cv11"
).split()

Entry = dict[str, Any]


def parse_unicode_range(text: str) -> list[int]:
    """Code points of a CSS unicode-range list such as 'U+0020-007E, U+00D7'."""
    points: list[int] = []
    for part in text.split(","):
        match = re.fullmatch(r"U\+([0-9A-F]{4,6})(?:-([0-9A-F]{4,6}))?", part.strip())
        if not match:
            raise ValueError(f"bad unicode range: {part.strip()!r}")
        first = int(match.group(1), 16)
        last = int(match.group(2), 16) if match.group(2) else first
        if last < first:
            raise ValueError(f"empty unicode range: {part.strip()!r}")
        points.extend(range(first, last + 1))
    return points


def load_fonts(path: Path = MANIFEST) -> list[Entry]:
    """Read the font manifest."""
    return json.loads(path.read_text(encoding="utf-8"))


def _https(url: object) -> bool:
    return urlsplit(str(url)).scheme == "https"


def _validate_axes(index: int, axes: object) -> list[str]:
    if not isinstance(axes, dict):
        return [f"[{index}] axes is not an object"]
    errors = []
    for tag, span in axes.items():
        ok = (
            isinstance(span, list)
            and len(span) == 2
            and all(isinstance(v, int | float) and not isinstance(v, bool) for v in span)
            and span[0] <= span[1]
        )
        if not re.fullmatch(r"[a-z]{4}", str(tag)) or not ok:
            errors.append(f"[{index}] bad axis {tag}: {span}")
    return errors


def _validate_output(index: int, out: object, seen: set[str]) -> list[str]:
    if not isinstance(out, dict) or OUTPUT_KEYS - out.keys():
        return [f"[{index}] output without keys {sorted(OUTPUT_KEYS)}"]
    errors: list[str] = []
    path = str(out["path"])
    if not path.startswith(FONT_PREFIX) or not core.is_safe_member(path):
        errors.append(f"[{index}] bad output path: {path}")
    elif PurePosixPath(path).suffix not in {".woff2", ".txt"}:
        errors.append(f"[{index}] output is neither woff2 nor a licence text: {path}")
    if path in seen:
        errors.append(f"[{index}] duplicate output: {path}")
    seen.add(path)
    size = out["bytes"]
    if not isinstance(size, int) or isinstance(size, bool) or not 0 < size <= core.MAX_FILE_BYTES:
        errors.append(f"[{index}] output not pinned (bytes): {path}")
    if not _SHA_RE.match(str(out["sha256"])):
        errors.append(f"[{index}] output not pinned (sha256): {path}")
    return errors


def validate_fonts(entries: object, pinned: bool = True) -> list[str]:
    """Return the problems of a font manifest; empty means valid. pinned=False skips the pins."""
    if not isinstance(entries, list):
        return ["manifest is not a list"]
    errors: list[str] = []
    seen: set[str] = set()
    for i, entry in enumerate(entries):
        if not isinstance(entry, dict):
            errors.append(f"[{i}] not an object")
            continue
        missing = FONT_KEYS - entry.keys()
        if missing:
            errors.append(f"[{i}] missing keys: {sorted(missing)}")
            continue
        if entry["license"] not in OPEN_LICENSES:
            errors.append(f"[{i}] licence is not SIL OFL 1.1 or Apache 2.0: {entry['license']}")
        for key in ("source_url", "license_source_url"):
            if not SOURCE_URL_RE.match(str(entry[key])):
                errors.append(f"[{i}] {key} is not a pinned google/fonts file")
        for key in ("author_url", "page_url", "license_url"):
            if not _https(entry[key]):
                errors.append(f"[{i}] {key} is not https")
        for key in ("source_path", "license_path"):
            path = str(entry[key])
            if not path.startswith(SOURCE_PREFIX) or not core.is_safe_member(path):
                errors.append(f"[{i}] bad {key}: {path}")
        for key in ("source_sha256", "license_sha256"):
            if not _SHA_RE.match(str(entry[key])):
                errors.append(f"[{i}] bad {key}")
        errors.extend(_validate_axes(i, entry["axes"]))
        outputs = entry["outputs"] if isinstance(entry["outputs"], list) else []
        paths = [str(o.get("path", "")) for o in outputs if isinstance(o, dict)]
        if sorted(PurePosixPath(path).suffix for path in paths) != [".txt", ".woff2"]:
            errors.append(f"[{i}] outputs must be one woff2 and its licence text")
            continue
        for out in outputs:
            problems = _validate_output(i, out, seen)
            if not pinned:
                problems = [p for p in problems if "not pinned" not in p]
            errors.extend(problems)
    return errors


def sha256_of(path: Path) -> str:
    """Return the sha256 hex digest of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def matches(path: Path, size: int | None, sha: str) -> bool:
    """True if the file exists with this sum (and this size, when given)."""
    if not path.is_file():
        return False
    if size is not None and path.stat().st_size != size:
        return False
    return sha256_of(path) == sha


def fetch(entry: Entry, root: Path = ROOT) -> None:
    """Download the source font and its licence if missing; refuse files that miss their sum."""
    import httpx

    pairs = (
        ("source_url", "source_path", "source_sha256"),
        ("license_source_url", "license_path", "license_sha256"),
    )
    for url_key, path_key, sha_key in pairs:
        target = root / entry[path_key]
        if matches(target, None, entry[sha_key]):
            continue
        response = httpx.get(entry[url_key], follow_redirects=False, timeout=60)
        response.raise_for_status()
        if hashlib.sha256(response.content).hexdigest() != entry[sha_key]:
            raise ValueError(f"download does not match its pin: {entry[url_key]}")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(response.content)
        log.info("fetched %s", entry[path_key])


def subset_font(source: bytes, axes: dict[str, list[float]], unicodes: list[int]) -> bytes:
    """Limit the variation axes, cut to the code points and features, return woff2 bytes."""
    from fontTools import subset
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer

    font = TTFont(io.BytesIO(source), recalcTimestamp=False)
    if axes:
        limits = {tag: (lo, hi) if lo != hi else lo for tag, (lo, hi) in axes.items()}
        font = instancer.instantiateVariableFont(font, limits)
        # Reload the instanced font: the subsetter cannot work on the instancer's lazy tables.
        buffer = io.BytesIO()
        font.save(buffer)
        font = TTFont(io.BytesIO(buffer.getvalue()), recalcTimestamp=False)
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = list(FEATURES)
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    options.notdef_outline = True
    options.hinting = False
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=unicodes)
    subsetter.subset(font)
    font.flavor = "woff2"
    out = io.BytesIO()
    font.save(out)
    return out.getvalue()


def build(entry: Entry, root: Path = ROOT) -> Entry:
    """Build the woff2 and copy the licence of an entry; returns the entry with new pins."""
    source = root / entry["source_path"]
    licence = root / entry["license_path"]
    if not matches(source, entry["source_bytes"], entry["source_sha256"]):
        raise FileNotFoundError(f"source missing or changed: {entry['source_path']} (--fetch)")
    if not matches(licence, None, entry["license_sha256"]):
        raise FileNotFoundError(f"licence missing or changed: {entry['license_path']} (--fetch)")
    unicodes = parse_unicode_range(UNICODE_RANGE)
    outputs = []
    for out in entry["outputs"]:
        target = root / out["path"]
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.suffix == ".woff2":
            data = subset_font(source.read_bytes(), entry["axes"], unicodes)
        else:
            data = licence.read_bytes()
        temp = target.with_name(f".{target.name}.part")
        temp.write_bytes(data)
        temp.replace(target)
        outputs.append({**out, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()})
        log.info("built %s (%d bytes)", out["path"], len(data))
    return {**entry, "outputs": outputs}


def check(entries: list[Entry], root: Path = ROOT) -> list[str]:
    """Return the files that are missing or differ from their pin."""
    return [
        out["path"]
        for entry in entries
        for out in entry["outputs"]
        if not matches(root / out["path"], out["bytes"], out["sha256"])
    ]


def render(entries: list[Entry]) -> str:
    """Serialise the manifest the way it is committed."""
    return json.dumps(entries, indent=1, ensure_ascii=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    """Fetch, build, pin or verify the UI fonts of the manifest."""
    parser = argparse.ArgumentParser(prog="tools.assets.fonts", description=__doc__)
    parser.add_argument("--check", action="store_true", help="only verify installed files")
    parser.add_argument("--fetch", action="store_true", help="download missing sources first")
    parser.add_argument("--pin", action="store_true", help="write sizes and sums after building")
    parser.add_argument(
        "--root", type=Path, default=ROOT, help="checkout with the source and asset folders"
    )
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    logging.getLogger("fontTools").setLevel(logging.WARNING)
    logging.getLogger("httpx").setLevel(logging.WARNING)
    entries = load_fonts()
    errors = validate_fonts(entries, pinned=not args.pin)
    for error in errors:
        log.error(error)
    if errors:
        return 1
    if args.check:
        bad = check(entries, args.root)
        for path in bad:
            log.error("missing or changed: %s", path)
        if not bad:
            log.info("%d font files in place", sum(len(e["outputs"]) for e in entries))
        return 1 if bad else 0
    if args.fetch:
        for entry in entries:
            fetch(entry, args.root)
    built = [build(entry, args.root) for entry in entries]
    if args.pin:
        MANIFEST.write_text(render(built), encoding="utf-8", newline="\n")
        log.info("pinned %s", MANIFEST.name)
        return 0
    # Without --pin the new files must equal the pinned ones (the build is deterministic).
    bad = check(entries, args.root)
    for path in bad:
        log.error("built file differs from its pin: %s", path)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
