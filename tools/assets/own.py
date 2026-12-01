"""Own files: figures built here or copied from the roster, pinned by sha256 in own.json.

They have no public download host, so the repo keeps only this manifest; the files live in the
gitignored asset folder (and later on the asset server, VITE_ASSET_BASE).

    uv run python -m tools.assets.own --check          verify the installed files
    uv run python -m tools.assets.own --from DIR ...   install from staging folders

A staging folder either mirrors the asset folder (DIR/models/cast/...) or holds files named
by their sha256 (DIR/<sha256>.glb, as the roster game builds in naped_snow/local-models/blossom).
Sources are only read, never changed.
"""

import argparse
import hashlib
import json
import logging
import re
import shutil
import sys
from pathlib import Path, PurePosixPath
from typing import Any

from . import core

log = logging.getLogger("assets")

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = Path(__file__).with_name("own.json")
OWN_KEYS = frozenset({"asset", "path", "source", "origin", "license", "bytes", "sha256"})
OWN_SOURCES = frozenset({"own-build", "roster", "meshy"})
OWN_PREFIX = f"{core.ASSET_ROOT}/models/"
_SHA_RE = re.compile(r"^[0-9a-f]{64}$")

Entry = dict[str, Any]


def load_own(path: Path = MANIFEST) -> list[Entry]:
    """Read the own-files manifest."""
    return json.loads(path.read_text(encoding="utf-8"))


def validate_own(entries: object) -> list[str]:
    """Return the problems of an own-files manifest; empty means valid."""
    if not isinstance(entries, list):
        return ["manifest is not a list"]
    errors: list[str] = []
    seen: set[str] = set()
    for i, entry in enumerate(entries):
        if not isinstance(entry, dict):
            errors.append(f"[{i}] not an object")
            continue
        missing = OWN_KEYS - entry.keys()
        if missing:
            errors.append(f"[{i}] missing keys: {sorted(missing)}")
            continue
        path = str(entry["path"])
        if not path.startswith(OWN_PREFIX) or not core.is_safe_member(path):
            errors.append(f"[{i}] bad path: {path}")
        elif PurePosixPath(path).suffix != ".glb":
            errors.append(f"[{i}] not a glb: {path}")
        if path in seen:
            errors.append(f"[{i}] duplicate path: {path}")
        seen.add(path)
        if entry["source"] not in OWN_SOURCES:
            errors.append(f"[{i}] bad source: {entry['source']}")
        size = entry["bytes"]
        if (
            not isinstance(size, int)
            or isinstance(size, bool)
            or not 0 < size <= core.MAX_FILE_BYTES
        ):
            errors.append(f"[{i}] bad bytes: {size}")
        if not _SHA_RE.match(str(entry["sha256"])):
            errors.append(f"[{i}] bad sha256")
    return errors


def sha256_of(path: Path) -> str:
    """Return the sha256 hex digest of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def matches(path: Path, entry: Entry) -> bool:
    """Return True if the file exists with the pinned size and sum."""
    return (
        path.is_file()
        and path.stat().st_size == entry["bytes"]
        and sha256_of(path) == entry["sha256"]
    )


def find_source(entry: Entry, dirs: list[Path]) -> Path | None:
    """First staged file for an entry: mirrored path, then <sha256>.glb, matching the pin."""
    rel = PurePosixPath(entry["path"]).relative_to(core.ASSET_ROOT)
    for folder in dirs:
        for candidate in (folder / Path(*rel.parts), folder / f"{entry['sha256']}.glb"):
            if matches(candidate, entry):
                return candidate
    return None


def install(entries: list[Entry], dirs: list[Path], root: Path = ROOT) -> list[str]:
    """Copy every entry not yet installed from the staging folders; returns the missing ones."""
    missing: list[str] = []
    for entry in entries:
        target = root / entry["path"]
        if matches(target, entry):
            continue
        source = find_source(entry, dirs)
        if source is None:
            missing.append(entry["path"])
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        log.info("installed %s", entry["path"])
    return missing


def check(entries: list[Entry], root: Path = ROOT) -> list[str]:
    """Return the paths that are missing or differ from their pin."""
    return [e["path"] for e in entries if not matches(root / e["path"], e)]


def main(argv: list[str] | None = None) -> int:
    """Verify or install the own files of the manifest."""
    parser = argparse.ArgumentParser(prog="tools.assets.own", description=__doc__)
    parser.add_argument("--from", dest="dirs", type=Path, nargs="+", default=[])
    parser.add_argument("--check", action="store_true", help="only verify installed files")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    entries = load_own()
    errors = validate_own(entries)
    if errors:
        for error in errors:
            log.error(error)
        return 1
    bad = check(entries) if args.check or not args.dirs else install(entries, args.dirs)
    for path in bad:
        log.error("missing or changed: %s", path)
    if not bad:
        log.info("%d own files in place", len(entries))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
