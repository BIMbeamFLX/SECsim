"""Sketchfab models (CC BY 4.0): check the manual downloads and write the credit records.

Sketchfab downloads need an account, so they are fetched by hand: open each page listed in
tools/assets/sketchfab.json, download the "glb" format and save it as
assets-incoming/sketchfab/<name>/model.glb. Then run

  uv run python -m tools.assets.sketchfab

It checks every file and writes assets-incoming/sketchfab/credits.json, which the Blender
builds read. Exit code 1 if a file is missing.
"""

import argparse
import hashlib
import json
import logging
import sys
from pathlib import Path
from typing import Any

from . import fetch

log = logging.getLogger("assets.sketchfab")

RECORDS = Path(__file__).with_name("sketchfab.json")
INCOMING = fetch.ROOT / "assets-incoming/sketchfab"
RECORD_KEYS = frozenset(
    {"name", "uid", "title", "author", "author_url", "license_url", "source", "bytes"}
)


def load_records(path: Path = RECORDS) -> list[dict[str, Any]]:
    """Load the committed list of Sketchfab models; raises if a record lacks a key."""
    records = json.loads(path.read_text(encoding="utf-8"))
    for record in records:
        missing = RECORD_KEYS - record.keys()
        if missing:
            raise KeyError(f"record {record.get('name', '?')} lacks {sorted(missing)}")
    return records


def check_downloads(records: list[dict[str, Any]], folder: Path) -> tuple[list[str], list[str]]:
    """Return (missing, differing) model names: no model.glb, or other bytes than recorded."""
    missing: list[str] = []
    differing: list[str] = []
    for record in records:
        path = folder / str(record["name"]) / "model.glb"
        if not path.is_file():
            missing.append(str(record["name"]))
            continue
        data = path.read_bytes()
        expected = record.get("sha256_download")
        if len(data) != record["bytes"] or (
            expected and hashlib.sha256(data).hexdigest() != expected
        ):
            differing.append(str(record["name"]))
    return missing, differing


def main(argv: list[str] | None = None) -> int:
    """Check the downloads and write credits.json for the Blender builds."""
    parser = argparse.ArgumentParser(prog="tools.assets.sketchfab", description=__doc__)
    parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    records = load_records()
    missing, differing = check_downloads(records, INCOMING)
    for record in records:
        if record["name"] in missing:
            log.error("missing %s/model.glb: download from %s", record["name"], record["source"])
        elif record["name"] in differing:
            log.warning("%s/model.glb differs from the recorded download", record["name"])
    if missing:
        return 1
    target = INCOMING / "credits.json"
    target.write_text(json.dumps(records, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    log.info("%d models ok, wrote %s", len(records), target.as_posix())
    return 0


if __name__ == "__main__":
    sys.exit(main())
