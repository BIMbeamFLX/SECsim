"""Write apps/web/public/credits.json: every third-party asset and data source the game uses.

CLI: uv run python -m tools.assets.credits [--check].
"""

import argparse
import json
import logging
import sys
from pathlib import Path
from typing import Any

from tools.bake.bake import SOURCES

from . import fetch

log = logging.getLogger("assets.credits")

OUTPUT = fetch.ROOT / "apps/web/public/credits.json"
SKETCHFAB_CREDITS = fetch.ROOT / "assets-incoming/sketchfab/credits.json"
CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/"
CC0_URL = "https://creativecommons.org/publicdomain/zero/1.0/"
SOURCE_NAMES = {"polyhaven": "Poly Haven", "ambientcg": "ambientCG"}

# Sketchfab models (CC BY 4.0) the game uses: where, and what was changed.
USED_SKETCHFAB: dict[str, tuple[str, str]] = {
    "canary_palm": (
        "Canary Island date palms",
        "Crown scaled, a second frond ring and a trunk added, leaflets rebuilt as single "
        "triangles, three LODs, textures merged into one atlas.",
    ),
    "banana_b": (
        "Banana plants",
        "Three LODs, a variant with two suckers, textures merged into one atlas.",
    ),
    "fisher_boat": (
        "Motor boats in the marina",
        "Scaled to 7 m, decimated to two LODs, seven materials merged into one atlas, "
        "hull repainted per boat.",
    ),
    "fishing_boat": (
        "Rowing boats in the marina",
        "Scaled to 5.4 m, decimated to two LODs, hull repainted per boat.",
    ),
    "sailboat": (
        "Sailing boats in the marina",
        "Sails removed, scaled to 10.6 m, decimated to two LODs, hull repainted per boat.",
    ),
    "ping_pong_table": (
        "Table tennis table at the coworking space",
        "Scaled to 2.74 x 1.525 m, second LOD.",
    ),
    "street_lamp_b": (
        "Street lamps outside the old town",
        "Scaled to 6 m, decimated to two LODs, glass glows at night.",
    ),
}

# Texture sets of the registry that no layer uses yet.
UNUSED_TEXTURES = frozenset({"foam"})

# What the game does with each downloaded Poly Haven model.
MODEL_NOTES: dict[str, tuple[str, str]] = {
    "dutch_ship_medium": (
        "Pirate ship at the quay",
        "Decimated to 30 000 and 6 000 triangles, scaled to 40 m, flag replaced.",
    ),
    "street_lamp_01": (
        "Street lamps in the old town",
        "Scaled to 4.3 m, decimated to two LODs, glass glows at night.",
    ),
    "plastic_monobloc_chair_01": (
        "Cafe chairs",
        "Decimated to two LODs, tinted per cafe.",
    ),
    "fern_02": (
        "Ferns on the forest floor",
        "Two plants picked, three LODs each, textures merged into one atlas.",
    ),
}

HDRI_NOTE = (
    "Lighting and reflections",
    "Sun cut out, reduced to a small table of the upper hemisphere; the visible sky is procedural.",
)
TEXTURE_CHANGES = "Resized to 1024 and 512 px; colour steered towards the Madeira palette."
PACKED_CHANGES = "Roughness and ambient occlusion packed into one image. "

# Files shipped in apps/web/public/models, see CREDITS.md there.
BUNDLED: list[dict[str, str]] = [
    {
        "kind": "model",
        "title": "Scooter",
        "author": "Meshy community model, author not recorded",
        "license": "unconfirmed",
        "source": "https://www.meshy.ai/",
        "used_as": "Scooter",
        "changes": "Recoloured and remeshed; wheels, stand and decals are drawn at runtime.",
    },
    {
        "kind": "model",
        "title": "Builder and Gigi",
        "author": "Street of SEC avatar pipeline",
        "license": "own assets of the project owner",
        "source": "",
        "used_as": "Player figure and NPC",
        "changes": "None.",
    },
]


def asset_title(asset: str) -> str:
    """Readable title of an asset id: 'dark_rock_02' -> 'Dark Rock 02', 'Grass004' -> 'Grass 004'"""
    words = asset.replace("_", " ").split()
    if len(words) == 1:
        head = words[0].rstrip("0123456789ABCD")
        tail = words[0][len(head) :]
        words = [head, tail] if head and tail else words
    return " ".join(word[:1].upper() + word[1:] for word in words)


def cc0_entries(manifest: list[dict[str, Any]]) -> list[dict[str, str]]:
    """One credit per downloaded CC0 asset that the game uses."""
    out: dict[str, dict[str, str]] = {}
    for item in manifest:
        asset, kind = str(item["asset"]), str(item["kind"])
        if asset in out:
            continue
        registry_name = Path(str(item["path"])).parent.name
        if kind == "texture":
            if registry_name in UNUSED_TEXTURES:
                continue
            packed = PACKED_CHANGES if item["source"] == "ambientcg" else ""
            used_as, changes = f"Texture set '{registry_name}'", packed + TEXTURE_CHANGES
        elif kind == "hdri":
            used_as, changes = HDRI_NOTE
        elif asset in MODEL_NOTES:
            used_as, changes = MODEL_NOTES[asset]
        else:
            continue
        out[asset] = {
            "kind": kind,
            "title": asset_title(asset),
            "author": SOURCE_NAMES.get(str(item["source"]), str(item["source"])),
            "license": "CC0 1.0",
            "license_url": CC0_URL,
            "source": str(item["page_url"]),
            "used_as": used_as,
            "changes": changes,
        }
    return sorted(out.values(), key=lambda entry: (entry["kind"], entry["title"]))


def sketchfab_entries(credits: list[dict[str, Any]]) -> list[dict[str, str]]:
    """One credit per used CC BY model; raises if a used model has no record or another licence."""
    by_name = {str(entry["name"]): entry for entry in credits}
    out: list[dict[str, str]] = []
    for name, (used_as, changes) in USED_SKETCHFAB.items():
        if name not in by_name:
            raise KeyError(f"no credit record for the used model '{name}'")
        entry = by_name[name]
        if "creativecommons.org/licenses/by/4.0" not in str(entry["license_url"]):
            raise ValueError(f"'{name}' is not CC BY 4.0: {entry['license_url']}")
        out.append(
            {
                "kind": "model",
                "title": str(entry["title"]),
                "author": str(entry["author"]),
                "author_url": str(entry["author_url"]),
                "license": "CC BY 4.0",
                "license_url": CC_BY_URL,
                "source": str(entry["source"]),
                "used_as": used_as,
                "changes": changes,
            }
        )
    return sorted(out, key=lambda entry: entry["title"] + entry["author"])


def build_credits(
    manifest: list[dict[str, Any]], sketchfab: list[dict[str, Any]]
) -> dict[str, Any]:
    """Assemble the credits document: map data, attribution-required assets, CC0 assets."""
    data = [
        {
            "title": source["name"],
            "attribution": source["attribution"],
            "license": source["license"],
            "source": source["url"],
            "used_as": used_as,
        }
        for source, used_as in zip(
            SOURCES,
            ("Buildings, roads, land cover, coast line, places", "Terrain heights"),
            strict=True,
        )
    ]
    return {
        "version": 1,
        "note": "Generated by tools.assets.credits; do not edit by hand.",
        "data": data,
        "assets": [*sketchfab_entries(sketchfab), *BUNDLED, *cc0_entries(manifest)],
    }


def render(credits: dict[str, Any]) -> str:
    """Serialise the credits document the way it is committed."""
    return json.dumps(credits, indent=1, ensure_ascii=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    """Write credits.json, or with --check only compare it. Returns the exit code."""
    parser = argparse.ArgumentParser(prog="tools.assets.credits", description=__doc__)
    parser.add_argument("--check", action="store_true", help="fail if the file is out of date")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    if not SKETCHFAB_CREDITS.exists():
        log.error("missing %s: credits.json left unchanged", SKETCHFAB_CREDITS)
        return 1
    sketchfab = json.loads(SKETCHFAB_CREDITS.read_text(encoding="utf-8"))
    text = render(build_credits(fetch.load_manifest(), sketchfab))
    if args.check:
        current = OUTPUT.read_text(encoding="utf-8") if OUTPUT.exists() else ""
        if current != text:
            log.error("%s is out of date", OUTPUT)
            return 1
        log.info("%s is up to date", OUTPUT)
        return 0
    OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    log.info("%s: %d assets", OUTPUT, len(json.loads(text)["assets"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
