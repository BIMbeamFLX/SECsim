"""CLI: uv run python -m tools.assets [--resolve] [--verify]."""

import argparse
import logging
import sys

from . import fetch, verify


def main() -> int:
    """Fetch the approved assets by manifest; optionally resolve and verify."""
    parser = argparse.ArgumentParser(prog="tools.assets", description=__doc__)
    parser.add_argument("--resolve", action="store_true", help="rebuild manifest from the catalog")
    parser.add_argument("--verify", action="store_true", help="check files after fetching")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    code = fetch.run(resolve=args.resolve)
    if args.verify:
        code = max(code, 1 if verify.verify_all(fetch.ROOT, fetch.load_manifest()) else 0)
    return code


if __name__ == "__main__":
    sys.exit(main())
