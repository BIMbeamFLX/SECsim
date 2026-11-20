"""CLI: uv run python -m tools.assets [--resolve] [--verify] [--export-only]."""

import argparse
import logging
import sys

from . import export, fetch, verify


def main() -> int:
    """Fetch the approved assets by manifest, derive texture sizes; optionally resolve, verify."""
    parser = argparse.ArgumentParser(prog="tools.assets", description=__doc__)
    parser.add_argument("--resolve", action="store_true", help="rebuild manifest from the catalog")
    parser.add_argument("--verify", action="store_true", help="check files after fetching")
    parser.add_argument(
        "--export-only", action="store_true", help="only derive sizes and the texture manifest"
    )
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    code = 0 if args.export_only else fetch.run(resolve=args.resolve)
    code = max(code, 1 if export.export_textures(fetch.ROOT, fetch.load_manifest()) else 0)
    if args.verify:
        code = max(code, 1 if verify.verify_all(fetch.ROOT, fetch.load_manifest()) else 0)
    return code


if __name__ == "__main__":
    sys.exit(main())
