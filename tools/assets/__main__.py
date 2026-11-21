"""CLI: uv run python -m tools.assets [--resolve] [--verify] [--export-only].

Fetches by manifest, then derives texture and sky sizes and post-processes built models.
"""

import argparse
import logging
import sys

from . import export, fetch, glb, verify


def main() -> int:
    """Fetch the approved assets, derive sizes, post-process models; optionally resolve, verify."""
    parser = argparse.ArgumentParser(prog="tools.assets", description=__doc__)
    parser.add_argument("--resolve", action="store_true", help="rebuild manifest from the catalog")
    parser.add_argument("--verify", action="store_true", help="check files after fetching")
    parser.add_argument(
        "--export-only",
        action="store_true",
        help="only derive sizes, the texture manifest and the model copies (no network)",
    )
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    code = 0 if args.export_only else fetch.run(resolve=args.resolve)
    entries = fetch.load_manifest()
    code = max(code, 1 if export.export_textures(fetch.ROOT, entries) else 0)
    code = max(code, 1 if export.export_hdris(fetch.ROOT, entries) else 0)
    code = max(code, 1 if glb.export_models(fetch.ROOT) else 0)
    if args.verify:
        code = max(code, 1 if verify.verify_all(fetch.ROOT, fetch.load_manifest()) else 0)
    return code


if __name__ == "__main__":
    sys.exit(main())
