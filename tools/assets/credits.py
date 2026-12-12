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

from . import art2d, catalog, fetch, fonts, music, sketchfab

log = logging.getLogger("assets.credits")

OUTPUT = fetch.ROOT / "apps/web/public/credits.json"
# Icon libraries and the icons taken from them (built by apps/web/scripts/build-icons.mjs).
ICON_MANIFEST = fetch.ROOT / "apps/web/src/ui/icons.manifest.json"
CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/"
CC_BY_SA_URL = "https://creativecommons.org/licenses/by-sa/4.0/"
CC0_URL = "https://creativecommons.org/publicdomain/zero/1.0/"
SOURCE_NAMES = {"polyhaven": "Poly Haven", "ambientcg": "ambientCG", "polypizza": "Poly Pizza"}

# Licence text of each map data source, by the source name in tools.bake.bake.SOURCES.
DATA_LICENSE_URLS: dict[str, str] = {
    "OpenStreetMap": "https://opendatacommons.org/licenses/odbl/1-0/",
    "Terrain Tiles (Mapzen/Tilezen on AWS Open Data, Terrarium)": (
        "https://github.com/tilezen/joerd/blob/master/docs/attribution.md"
    ),
}

# Note on the props that also ship a copy with smaller textures (tools/assets/glb.py).
TIER_NOTE = " Textures also shipped scaled down to 512 px for the low quality tier."
# Note on models that ship in public/assets but no layer places yet.
NOT_PLACED = " (shipped, not placed yet)"

# Sketchfab models (CC BY 4.0) the game uses: where, and what was changed.
USED_SKETCHFAB: dict[str, tuple[str, str]] = {
    "canary_palm": (
        "Canary Island date palms, grown and young",
        "Crown scaled, a second frond ring and a trunk added, leaflets rebuilt as single "
        "triangles, three LODs, textures merged into one atlas. A young palm with a short "
        "trunk is built from the same crown.",
    ),
    "banana_b": (
        "Banana plants",
        "Three LODs, a variant with two suckers, textures merged into one atlas.",
    ),
    "fisher_boat": (
        "Motor boats in the marina",
        "Scaled to 7 m, decimated to two LODs, seven materials merged into one atlas, "
        "hull repainted per boat." + TIER_NOTE,
    ),
    "fishing_boat": (
        "Rowing boats in the marina",
        "Scaled to 5.4 m long and narrowed to 2.0 m, decimated to two LODs, hull repainted "
        "per boat." + TIER_NOTE,
    ),
    "sailboat": (
        "Sailing boats in the marina",
        "Sails removed, scaled to 10.6 m, decimated to two LODs, hull repainted per boat."
        + TIER_NOTE,
    ),
    "ping_pong_table": (
        "Table tennis table at the coworking space",
        "Scaled to 2.74 x 1.525 m, material colours baked into vertex colours, second LOD.",
    ),
    "street_lamp_b": (
        "Street lamps outside the old town",
        "Scaled to 6 m, decimated to two LODs, glass glows at night." + TIER_NOTE,
    ),
    "exotic_plants": (
        "Bird of paradise and fatsia in flower beds and clay pots",
        "Strelitzia and fatsia taken out of the pack, flat colours lifted by 35 %, vertices "
        "welded, scaled to 1.5 m and 1.1 m with three LODs for the vegetation layer, and to "
        "1.25 m and 0.9 m in clay pots with two LODs; colours merged into one atlas.",
    ),
    "hydrangea": (
        "Hydrangeas in flower beds and planter boxes",
        "Unlit material rebuilt as a lit one, centred, scaled to 1 m with three LODs for the "
        "vegetation layer, and to the length of a planter box with two LODs; texture merged "
        "into one atlas.",
    ),
    "aloe": (
        "Aloes in flower beds and clay pots",
        "Scaled to 0.6 m with three LODs for the vegetation layer, and to 0.5 m in a clay pot "
        "with two LODs; texture merged into one atlas.",
    ),
    "yacht_cruiser": (
        "Motor cruisers in the marina",
        "Scaled to 10.4 x 3.2 m and raised to 2.95 m, decimated to two LODs, hull repainted per "
        "boat. Textures also shipped at 512 and 256 px. The model is the author's version of "
        "'Low poly boat' by SDC PERFORMANCE (https://sketchfab.com/3d-models/"
        "low-poly-boat-1e71ba6166ed49fdbaa508c1e593a386, CC BY 4.0).",
    ),
    "yacht_large": (
        "Large motor yachts at the harbour quays" + NOT_PLACED,
        "Scaled to 32 m, decimated to two LODs. Textures also shipped at 512 and 256 px.",
    ),
    "gull": (
        "Gulls over the sea and on the quays",
        "Scaled to a 1.4 m wingspan; glide pose with wing-up, wing-down and sitting poses baked "
        "as morph targets; second LOD.",
    ),
    "lighthouse": (
        "Lighthouse on the far eastern cape" + NOT_PLACED,
        "Scaled to 14 m, materials baked into vertex colours, lantern glows at night, second LOD.",
    ),
    "cowork_screen_wall": (
        "Monitor wall in the coworking courtyard",
        "Scaled to 1.6 m, eight materials merged into one atlas, the four screens show our own "
        "generic contents and glow, second LOD." + TIER_NOTE,
    ),
    "cowork_server_rack": (
        "Server rack in the coworking courtyard",
        "Maker name and logo painted over, the door shows our own lit server units, decimated "
        "to two LODs, textures 512 px.",
    ),
    "cowork_desktop_pc": (
        "Desktop computer on the cowork desk",
        "Operating system desktop on the screen replaced by a generic code editor, scaled to "
        "0.73 m, decimated to two LODs." + TIER_NOTE,
    ),
    "cowork_laptop": (
        "Laptops in the coworking courtyard",
        "One of the two laptops kept, logo on the lid painted over, the web page on the screen "
        "replaced by a generic terminal, scaled to 0.345 m, second LOD.",
    ),
    "cowork_cat": (
        "The cowork cat on the router",
        "Frozen in the first frame of its animation, helper sphere removed, scaled to 0.3 m, "
        "decimated to two LODs.",
    ),
    "skateboard": (
        "Skateboards parked at the cowork and the flat",
        "Scaled to 0.80 m and turned to the game frame, second LOD with 120 triangles, texture "
        "as WebP, meshopt compressed.",
    ),
}

# What the game draws with each texture set of the registry; sets not listed are not credited.
TEXTURE_USES: dict[str, str] = {
    "asphalt": "Asphalt of streets",
    "basalt_rock": "Basalt rock on terrain, harbour boulders and stone plinths",
    "calcada": "Calçada pavement and paved ground",
    "coast_rock": "Coastal rock on terrain",
    "cobble_basalt": "Basalt cobbles of lanes and building plinths",
    "concrete": "Concrete of quays, piers, steps and road structures",
    "forest_floor": "Forest floor on terrain",
    "grass": "Grass on terrain",
    "grass_dry": "Dry grass on terrain",
    "grass_lawn": "Lawns on terrain",
    "grass_sparse": "Sparse grass on terrain",
    "moss": "Moss on terrain",
    "palm_bark": "Bark of palm and tree trunks",
    "pebbles": "Pebble beaches on terrain",
    "plaster": "Plastered facades",
    "roof_tile": "Roof tiles",
    "roof_tile_b": "Roof tiles, second type",
    "sand_dark": "Dark volcanic sand on terrain",
    "soil": "Soil on terrain and unpaved paths",
    "soil_leaves": "Soil with leaves on terrain",
    "stone_wall": "Stone walls of buildings and retaining walls",
}

# What the game does with each downloaded Poly Haven model.
MODEL_NOTES: dict[str, tuple[str, str]] = {
    "dutch_ship_medium": (
        "Pirate ship at the quay",
        "Decimated to 30 000 and 6 000 triangles, scaled to 40 m, flag replaced." + TIER_NOTE,
    ),
    "street_lamp_01": (
        "Street lamps in the old town",
        "Scaled to 4.3 m, decimated to two LODs, glass glows at night." + TIER_NOTE,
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

ARMOUR_STONE = (
    "Armour stones on breakwaters and rubble mounds",
    "Stretched to armour stone proportions, scaled to 2.2 m, decimated to 600, 120 and 40 "
    "triangles, colour, normals and occlusion of the scan baked onto new UVs and toned to dark "
    "basalt. Textures also shipped at 512 and 256 px.",
)
QUAY_SMALL = " Textures at 512 px, also shipped at 256 px."
MODEL_NOTES.update(
    {
        # Street furniture, facade items and planters.
        "planter_box_01": (
            "Planter boxes with hydrangeas",
            "Decimated to 520 and 110 triangles, soil added, texture at 128 px in a shared atlas.",
        ),
        "planter_pot_clay": (
            "Clay pots with strelitzia, fatsia, aloe and agave",
            "Scaled to 0.30 to 0.48 m, decimated to about 250 and 60 triangles, soil added, "
            "texture at 128 px in a shared atlas.",
        ),
        "exterior_aircon_unit": (
            "Aircon units on old town facades",
            "Clean and rusted unit taken apart, decimated to 400 and 220 triangles, fan grille "
            "painted onto a dark fan, two materials in one atlas, origin on the wall.",
        ),
        "utility_box_01": (
            "Utility boxes at junctions",
            "Decimated to 300 and 60 triangles, textures at 512 px.",
        ),
        "utility_box_02": (
            "Wide utility boxes at junctions",
            "Decimated to 300 and 76 triangles, textures at 512 px.",
        ),
        "street_lamp_02": (
            "Wall lamps in the old town",
            "Decimated to 1500 and 300 triangles, materials merged, glass glows at night, origin "
            "on the wall.",
        ),
        "painted_wooden_bench": ("Painted wooden bench" + NOT_PLACED, "Decimated to two LODs."),
        "potted_plant_04": ("Small potted plant" + NOT_PLACED, "Decimated to two LODs."),
        "outdoor_table_chair_set_01": (
            "Cafe table and chair" + NOT_PLACED,
            "Table and one chair taken from the set, decimated to two LODs each.",
        ),
        # Harbour and coast kit.
        "rock_07": ARMOUR_STONE,
        "rock_09": ARMOUR_STONE,
        "boulder_01": ARMOUR_STONE,
        "namaqualand_boulder_05": ARMOUR_STONE,
        "ocean_buoy": (
            "Light buoys off the harbour",
            "Decimated to two LODs, lamp glows at night instead of the emission map. Textures "
            "also shipped at 512 and 256 px.",
        ),
        "lateral_sea_marker": (
            "Red port and green starboard marks at harbour and marina entrances",
            "Scaled to 4.2 m, decimated to two LODs, a copy repainted green. Textures also "
            "shipped at 512 and 256 px.",
        ),
        "lifebuoy": (
            "Lifebuoys on posts along the quays",
            "Decimated, hung on a built post." + QUAY_SMALL,
        ),
        "wooden_crate_01": ("Crates" + NOT_PLACED, "Decimated to two LODs." + QUAY_SMALL),
        "wooden_crate_02": ("Crates on the quays", "Decimated to two LODs." + QUAY_SMALL),
        "plastic_crate_02": ("Fish crates on the quays", "Decimated to two LODs." + QUAY_SMALL),
        "Barrel_02": ("Plastic drums on the quays", "Decimated to two LODs." + QUAY_SMALL),
        "barrel_03": ("Steel drums on the quays", "Decimated to two LODs." + QUAY_SMALL),
        # Cowork tech and Friday barbecue.
        "television_02": (
            "Old TV on the device table of the cowork",
            "The screen shows a generic picture of the timechain and glows, decimated to two LODs.",
        ),
        "modular_electric_cables": (
            "Cable run, wall socket and junction box" + NOT_PLACED,
            "Kit pieces joined and decimated.",
        ),
        "metal_office_desk": (
            "Desk in the hacker corner of the cowork",
            "Drawers joined, decimated from 6 898 to two LODs, textures 512 px.",
        ),
        "WoodenTable_01": (
            "Low table with the collectible devices",
            "Decimated to two LODs, textures 512 px.",
        ),
        "SchoolChair_01": (
            "Chairs at the cowork desk",
            "Decimated from 5 072 to two LODs, textures 512 px.",
        ),
        "hanging_industrial_lamp": (
            "Lamps under the cowork pergola",
            "Glass merged into the atlas, decimated from 9 530 to two LODs, chain and cable "
            "replaced by one plain cord; the bulb glows at night.",
        ),
        "boombox": (
            "Boombox at the Friday barbecue",
            "Speaker grille merged into one atlas, decimated from 10 168 to two LODs.",
        ),
        "projector_screen": (
            "Demo Day screen in the coworking courtyard",
            "Maker lettering painted over, two materials merged into one atlas, decimated from "
            "8 727 to two LODs.",
        ),
        "wooden_picnic_table": (
            "Picnic tables at the Friday barbecue",
            "Turned lengthwise, two materials merged into one atlas, decimated from 10 210 to two "
            "LODs." + TIER_NOTE,
        ),
        "stone_fire_pit": (
            "Fire pit at the Friday barbecue",
            "Decimated from 3 887 to two LODs, textures 512 px.",
        ),
        # Market stalls.
        "bananas": (
            "Banana bunches hanging at the market stalls",
            "Only the bunch (25 876 triangles) used, decimated to 260 and 40 triangles; colour "
            "map at 256 px in the stall atlas.",
        ),
    }
)

# Poly Pizza figures and cars (catalog.POLYPIZZA_MODELS): what the game does with them.
CROWD_CHANGES = (
    "Parts joined, finger bones merged into the wrists, decimated to 1500 and 450 triangles, "
    "material colours baked into vertex colours with tint regions, clips resampled to 15 fps, "
    "a sit clip retargeted or lifted to a 0.44 m seat, impostor atlas rendered, meshopt."
)
CAR_CHANGES = (
    "material colours baked into vertex colours, body takes the paint of each car, simple "
    "wheels, three LODs, meshopt compressed."
)
VEHICLE_NOTES: dict[str, tuple[str, str]] = {
    "vehicles_car_hatch": ("Parked hatchbacks", "Scaled to 4.05 x 1.92 m, " + CAR_CHANGES),
    "vehicles_car_sedan": ("Parked saloon cars", "Scaled to 4.5 m, " + CAR_CHANGES),
    "vehicles_car_suv": ("Parked SUVs", "Scaled to 4.45 x 2.08 m, " + CAR_CHANGES),
    "vehicles_car_coupe": ("Parked coupes", "Scaled to 4.3 m, " + CAR_CHANGES),
    "vehicles_car_sport": ("Parked sports cars", "Scaled to 4.35 x 1.9 m, " + CAR_CHANGES),
    "vehicles_taxi": (
        "Taxis at the taxi ranks",
        "Scaled to 4.55 m, repainted yellow with a blue side stripe, roof sign glows at night "
        "on every level, simple wheels, three LODs, meshopt compressed.",
    ),
}
MODEL_NOTES.update(
    {
        asset: VEHICLE_NOTES.get(asset, ("Passers-by and cafe guests", CROWD_CHANGES))
        for asset in catalog.POLYPIZZA_MODELS
    }
)

HDRI_NOTE = (
    "Lighting and reflections",
    "Copies at 1024, 512 and 256 px width derived; sun cut out, reduced to a small table of the "
    "upper hemisphere; the visible sky is procedural.",
)
TEXTURE_CHANGES = (
    "Copies at 1024 and 512 px derived, the 2048 px original is used at high quality; "
    "colour steered towards the Madeira palette."
)
PACKED_CHANGES = "Roughness and ambient occlusion packed into one image. "

# Files shipped in apps/web/public/models, see CREDITS.md there.
BUNDLED: list[dict[str, str]] = [
    {
        "kind": "model",
        "title": "Scooter",
        "author": "Alex (Meshy community)",
        "license": "CC0 1.0",
        "license_url": CC0_URL,
        "source": "https://www.meshy.ai/",
        "used_as": "Scooter",
        "changes": "Recoloured and remeshed; wheels, stand and decals are drawn at runtime. "
        "Licence per the Meshy terms of service, section 3.3, for community models. "
        "Page URL to be added by Felix; the generation prompt named a known scooter design, "
        "so regenerate without the brand reference before public release.",
    },
    {
        "kind": "model",
        "title": "Builder and Gigi",
        "author": "Street of SEC avatar pipeline",
        "license": "own assets of the project owner",
        "source": "",
        "used_as": "Player figure and NPC Gigi",
        "changes": "The Builder's face is a fabric wrap with glowing eyes, built on the file by "
        "tools/blender/char_builder_wrap.py; otherwise none.",
    },
    {
        "kind": "model",
        "title": "Cowork host (models/story/pablo.glb)",
        "author": "MakeHuman community assets; clips by Quaternius",
        "license": "CC0 1.0",
        "license_url": CC0_URL,
        "source": "https://static.makehumancommunity.org/assets/assetpacks/"
        "makehuman_system_assets.html",
        "used_as": "NPC Pablo, the cohort's host: an invented figure with no likeness of him",
        "changes": "Body, skin, hair and clothes from the MakeHuman system assets, built with "
        "MPFB by tools/blender/char_cohort_flat.py; clips retargeted from the Quaternius "
        "Universal Animation Library (CC0), skeleton cut to the 24 game joints. Dressed by "
        "tools/assets/pablo_host.py in an original apron with shoulder straps, a neckerchief, a "
        "service towel and a table tennis paddle.",
    },
]

# Objects drawn in code after a real one: no third-party file ships, the source is named and
# linked (no affiliate link).
DRAWN_AFTER: list[dict[str, str]] = [
    {
        "kind": "design",
        "title": "Seal stone '600 000 000 000'",
        "author": "www.600.wtf",
        "author_url": "https://www.600.wtf",
        "license": "drawn in code, no third-party file",
        "source": "https://www.600.wtf",
        "used_as": "The seal stone of the SEAL! minigame and of the intro's airport sign",
        "changes": "Drawn as a stylised SVG (apps/web/src/cinematic/art/stone.ts) after the "
        "project owner's description: a hand-sized stone engraved '600 000 000 000' and "
        "'www.600.wtf'; its stamp face carries the seal the player rolls.",
    },
]


# Texts a talk adapts (apps/web/src/talks): share-alike, so the talk's text and the voice clips
# cut from the reading keep their licence. The kick-off cuts Gigi's Riga talk and nothing else.
KICKOFF_TALK = "Gigi's week 1 kick-off talk (apps/web/src/talks/gigi.data.ts)"
TEXTS: list[dict[str, str]] = [
    {
        "kind": "text",
        "title": "Cryptography is Not Enough (talk, Baltic Honeybadger, Riga, 2022)",
        "author": "Gigi",
        "author_url": "https://dergigi.com",
        "license": "CC BY-SA 4.0",
        "license_url": CC_BY_SA_URL,
        "source": "https://dergigi.com/2022/09/10/cryptography-is-not-enough/",
        "used_as": KICKOFF_TALK + ": its lines and voice clips cut from his reading "
        "(tools/assets/voice.json); text, slides and reading are his",
        "changes": "Cut and arranged: Gigi's lines are verbatim cuts, played in his own recorded "
        "voice; the room's lines are new. The voice "
        "clips are an adaptation under CC BY-SA 4.0 wherever they are hosted; the talk's text is "
        "shared under CC BY-SA 4.0.",
    },
]

# Works the intro quotes (apps/web/src/cinematic/script/quotes.ts): short quotes, each shown with
# its source line; nothing else of the works is used. One entry per author of a filled slot.
QUOTED: list[dict[str, str]] = [
    {
        "kind": "text",
        "title": "A Cypherpunk's Manifesto (1993)",
        "author": "Eric Hughes",
        "license": "Quoted verbatim, with credit",
        "source": "https://www.activism.net/cypherpunk/manifesto.html",
        "used_as": "Two sentences on the intro's zine pages, each with its source line: the motto "
        "as the stamp on page Z1, the second sentence on page Z2",
        "changes": "Quoted word for word from the source, checked on 2026-12-10; nothing else of "
        "the essay is used.",
    },
    {
        "kind": "text",
        "title": "Momo (1973)",
        "author": "Michael Ende",
        "license": "Short quotes in our own translation, with credit",
        "source": "https://de.wikiquote.org/wiki/Michael_Ende",
        "used_as": "Three quotes in the intro, each with its source line: the bank's poster "
        "(s02), the box on the grey gentleman's ledger (s05) and the caption over the bay (s26)",
        "changes": "Our own English translation of the German original (K. Thienemann Verlag, "
        "Stuttgart 1973), at most two sentences each, checked against the cited source. The grey "
        "gentlemen and the Time-Savings Bank are open references to the novel; the riddle on the "
        "first card is ours, inspired by it.",
    },
]

# Recordings made for the game with a text-to-speech voice; the words are ours. The licence is the
# voice model's, as its repository and model card state it; what the render did not record is
# named as open, never filled in.
RECORDINGS: list[dict[str, str]] = [
    {
        "kind": "recording",
        "title": "Mapsky's recorded pitch (apps/web/src/talks/wepeace-pitch.ogg)",
        "author": "Piper text-to-speech, voice ru_RU-denis-medium (dataset 'denis')",
        "license": "Voice model MIT (rhasspy/piper-voices); its dataset and its rdh base model CC0",
        "source": "https://huggingface.co/rhasspy/piper-voices/tree/main/ru/ru_RU/denis/medium",
        "used_as": "Mapsky's 28 s pitch on the opening slide of his pitch (R), shown with captions",
        "changes": "Our script (apps/web/tests/fixtures/pitch-captions.tsv), rendered with Piper "
        "(https://github.com/OHF-voice/piper1-gpl) in six takes on 2026-11-27, joined, and cut "
        "before Gigi's line on 2026-12-09. The voice model used is byte-equal to the published "
        "ru_RU-denis-medium.onnx (sha256 879bc365…ce841, checked on 2026-12-11). Piper version: "
        "the voice's own config records 1.5.0; the render command was not logged, and the only "
        "Piper found on the machine that rendered it is piper-tts 1.8.0 (GPL-3.0-or-later).",
    },
]


# CC0 sources fetched by hand (no file API): credited although CC0 needs no credit.
MANUAL_CC0: list[dict[str, str]] = [
    {
        "kind": "model",
        "title": "Car Kit 3.1 (van, delivery)",
        "author": "Kenney",
        "license": "CC0 1.0",
        "license_url": CC0_URL,
        "source": "https://kenney.nl/assets/car-kit",
        "used_as": "Parked delivery vans and box trucks",
        "changes": "Stretched to 4.9 x 1.95 x 2.2 m and 6.6 x 2.25 x 3.05 m, palette texture "
        "baked into vertex colours, trim made neutral grey, body takes the paint of each "
        "vehicle, simple wheels, three LODs, meshopt compressed.",
    },
    {
        "kind": "model",
        "title": "Watercraft Kit 2.1 (boat-row-small, boat-speed-a)",
        "author": "Kenney",
        "license": "CC0 1.0",
        "license_url": CC0_URL,
        "source": "https://kenney.nl/assets/watercraft-kit",
        "used_as": "Dinghy and small motor boat" + NOT_PLACED,
        "changes": "Scaled to 2.6 m and 4.8 m, palette baked into vertex colours, second LOD.",
    },
    {
        "kind": "texture",
        "title": "Wicker 008 A",
        "author": "ambientCG",
        "license": "CC0 1.0",
        "license_url": CC0_URL,
        "source": "https://ambientcg.com/view?id=Wicker008A",
        "used_as": "Willow weave of the Monte basket sledges",
        "changes": "Colour toned honey brown and scaled to 512 px with its normal map, baked "
        "into the sledge model.",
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


def author_of(asset: str, source: str) -> str:
    """Authors of a CC0 asset as its source lists them, with the source: 'A, B (Poly Haven)'."""
    site = SOURCE_NAMES.get(source, source)
    names: tuple[str, ...] = ()
    if source == "polyhaven":
        names = catalog.POLYHAVEN_AUTHORS.get(asset, ())
    elif source == "polypizza" and asset in catalog.POLYPIZZA_MODELS:
        names = (str(catalog.POLYPIZZA_MODELS[asset]["author"]),)
    return f"{', '.join(names)} ({site})" if names else site


def polypizza_title(asset: str) -> str:
    """Title of a Poly Pizza model with its pack and our set: 'Taxi (Cars Pack, taxi)'."""
    item = catalog.POLYPIZZA_MODELS[asset]
    return f"{item['title']} ({item['pack']}, {asset.split('_', 1)[1]})"


def cc0_entries(manifest: list[dict[str, Any]]) -> list[dict[str, str]]:
    """One credit per downloaded CC0 asset that the game uses."""
    out: dict[str, dict[str, str]] = {}
    for item in manifest:
        asset, kind = str(item["asset"]), str(item["kind"])
        if asset in out:
            continue
        registry_name = Path(str(item["path"])).parent.name
        if kind == "texture":
            if registry_name not in TEXTURE_USES:
                continue
            packed = PACKED_CHANGES if item["source"] == "ambientcg" else ""
            used_as, changes = TEXTURE_USES[registry_name], packed + TEXTURE_CHANGES
        elif kind == "hdri":
            used_as, changes = HDRI_NOTE
        elif asset in MODEL_NOTES:
            used_as, changes = MODEL_NOTES[asset]
        else:
            continue
        out[asset] = {
            "kind": kind,
            "title": polypizza_title(asset)
            if asset in catalog.POLYPIZZA_MODELS
            else asset_title(asset),
            "author": author_of(asset, str(item["source"])),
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


def load_icon_manifest() -> dict[str, Any]:
    """Read the icon manifest of the web client."""
    return json.loads(ICON_MANIFEST.read_text(encoding="utf-8"))


def icon_entries(icons: dict[str, Any]) -> list[dict[str, str]]:
    """Credit every icon library of the manifest, naming the icons taken from it."""
    drawn = [*icons["icons"].values(), icons["favicon"]]
    entries = []
    for key, library in icons["libraries"].items():
        names = sorted({entry["src"] for entry in drawn if entry["lib"] == key})
        if not names:
            raise ValueError(f"icon library {key} is listed but no icon uses it")
        notice = f" {library['notice']}" if "notice" in library else ""
        entries.append(
            {
                "kind": "icons",
                "title": f"{library['title']} {library['version']}",
                "author": library["author"],
                "author_url": library["author_url"],
                "license": library["license"],
                "license_url": library["license_url"],
                "source": library["source"],
                "used_as": library["used_as"],
                "changes": f"{len(names)} icons inlined as SVG, drawn in the colour of the text "
                f"around them: {', '.join(names)}.{notice}",
            }
        )
    # Own icons ("own") are the project's own drawings under its licence: no library credit.
    unknown = sorted({entry["lib"] for entry in drawn} - set(icons["libraries"]) - {"own"})
    if unknown:
        raise ValueError(f"icons name unknown libraries: {', '.join(unknown)}")
    return entries


# What the game does with a track of tools/assets/music.json; the rest play on the radio.
MUSIC_USES: dict[str, str] = {
    "webfivefourthreetwoone": (
        "Music: the theme of the game. The score of the intro, quietly under the pause menu, "
        "and the opener of WEB5 FM on the scooter radio"
    ),
}
RADIO_USE = "Music: a track of WEB5 FM, the scooter radio"
MUSIC_CHANGES = (
    "Streamed directly from Wavlake through its OP3 play counter, so every play counts for the "
    "artist. Only when the stream fails, a local copy plays: loudness normalised to "
    "{lufs:g} LUFS, cover art and tags removed, {formats}."
)
CODEC_NAMES = {"libopus": "Opus", "libmp3lame": "MP3"}


def _formats(outputs: list[dict[str, Any]]) -> str:
    """The copy formats in order of preference: "Opus" or "Opus with an MP3 fallback"."""
    names = [CODEC_NAMES[str(out["codec"])] for out in outputs]
    if len(names) == 1:
        return names[0]
    return f"{', '.join(names[:-1])} with an {names[-1]} fallback"


def music_entries(tracks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """One credit per on-air track, with the artist's page to listen and support.

    A held track ("on_air": false) is not in the game, so it gets no credit either. The
    release's number of tracks lets the credits call a one-track release a single.
    """
    out: list[dict[str, Any]] = []
    for track in tracks:
        if track.get("on_air") is not True:
            continue
        asset = str(track["asset"])
        out.append(
            {
                "kind": "music",
                "title": str(track["title"]),
                "author": str(track["artist"]),
                "album": str(track["album"]),
                "album_tracks": int(track["album_tracks"]),
                "license": "Used with the artist's consent",
                "source": str(track["page_url"]),
                "support_url": str(track["page_url"]),
                "support_label": "Listen and support on Wavlake",
                "used_as": MUSIC_USES.get(asset, RADIO_USE),
                "changes": f"From the album {track['album']}, {track['license']}. "
                + MUSIC_CHANGES.format(
                    lufs=float(track["target_lufs"]), formats=_formats(track["outputs"])
                ),
            }
        )
    return out


def _font_axes(axes: dict[str, list[float]]) -> str:
    """Credit text for the axis ranges a face keeps; a static face has none."""
    if not axes:
        return "a static weight (no variation axes)"
    spans = ", ".join(f"{tag} {lo:g} to {hi:g}" for tag, (lo, hi) in axes.items())
    return f"variation axes limited to {spans}"


# What the game changed in each font of tools/assets/fonts.json.
FONT_CHANGES = (
    "Cut to Latin (Western Europe, typographic punctuation, euro and bitcoin signs, arrows), "
    "{axes}, shipped as woff2 with the licence text next to it. "
    "Source: github.com/google/fonts."
)


def font_entries(faces: list[dict[str, Any]]) -> list[dict[str, str]]:
    """One credit per UI font, with its licence (SIL OFL 1.1 or Apache 2.0)."""
    names = {"OFL-1.1": "SIL OFL 1.1", "Apache-2.0": "Apache 2.0"}
    return [
        {
            "kind": "font",
            "title": str(face["title"]),
            "author": str(face["author"]),
            "author_url": str(face["author_url"]),
            "license": names[str(face["license"])],
            "license_url": str(face["license_url"]),
            "source": str(face["page_url"]),
            "used_as": str(face["used_as"]),
            "changes": FONT_CHANGES.format(axes=_font_axes(face["axes"])),
        }
        for face in faces
    ]


ART_CHANGES = (
    "{pictures}, {origin}. PNG masters converted to WebP (alpha kept lossless) by "
    "tools/assets/art2d.py and loaded from the asset base; the game sets every word itself. "
    "Pictures: {titles}."
)
# What each batch of 2D art shows in the game (credits "used as").
ART_USED_AS: dict[int, str] = {
    1: "Backdrops, intro props, lock-in pictures, portraits, week crests and the SicherPhone frame",
    2: "Lock-in walls, objects, bank props, print icons, stage and audience; SEAL! dice, props "
    "and cabin views; the CATCH! cup; table tennis paddles; Mapsky's pitch slides; how-to "
    "backgrounds and the levada terraces",
    3: "Week 1 world signs and print, room papers and wax seals, intro print, phone map frame, "
    "logbook header, day cards, taxi pictures, collectibles, the Builder's body, Mapsky's week 2 "
    "slides, First Light stickers, airport signs and grey office textures",
    4: "The intro zine, grey office signs and pizza, bedroom print, cabin print and tail mark, "
    "airport cardboard, phone Demo Day plates, the barbecue invitation, week 2 and 3 room "
    "papers and bank props, Bench Day props, the GrapheneOS phone, the long stamp and Zé's "
    "portrait",
    5: "The white rabbit that leads the Monday Walk in week 1",
    6: "Week 1 day cards from Tuesday to Friday, the kick-scooter rental plate at the Lido and "
    "the tunnel still of the Walk's cut to Câmara de Lobos",
    8: "The Market Hall coffee vendor's world cutout for week 1",
    9: "The Market Hall coffee vendor's faces beside his lines in week 1",
    10: "Gigi's kick-off talk slides in week 1",
}


def art_entries(rows: list[dict[str, Any]]) -> list[dict[str, str]]:
    """One credit per batch of 2D art (tools/assets/art2d.json), naming every picture."""
    batches: dict[int, list[dict[str, Any]]] = {}
    for row in rows:
        batches.setdefault(int(row["batch"]), []).append(row)
    out = []
    for batch, items in sorted(batches.items()):
        origins = sorted({str(item["origin"]) for item in items})
        licenses = sorted({str(item["license"]) for item in items})
        if len(licenses) != 1:
            raise ValueError(f"2D art batch {batch} mixes licences: {', '.join(licenses)}")
        if batch not in ART_USED_AS:
            raise ValueError(f"2D art batch {batch} has no entry in ART_USED_AS")
        out.append(
            {
                "kind": "art",
                "title": f"2D art, batch {batch}",
                "author": "ChatGPT, for SECsim",
                "license": licenses[0][:1].upper() + licenses[0][1:],
                "source": "",
                "used_as": ART_USED_AS[batch],
                "changes": ART_CHANGES.format(
                    pictures=f"{len(items)} picture{'' if len(items) == 1 else 's'}",
                    origin="; ".join(origins),
                    titles="; ".join(str(item["title"]) for item in items),
                ),
            }
        )
    return out


def build_credits(
    manifest: list[dict[str, Any]],
    records: list[dict[str, Any]],
    icons: dict[str, Any] | None = None,
    tracks: list[dict[str, Any]] | None = None,
    faces: list[dict[str, Any]] | None = None,
    art: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Assemble the credits: map data, music, assets, fonts, art, texts, quotes, recordings, CC0."""
    data = [
        {
            "title": source["name"],
            "attribution": source["attribution"],
            "license": source["license"],
            "license_url": DATA_LICENSE_URLS[source["name"]],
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
        "assets": [
            *music_entries(tracks if tracks is not None else music.load_music()),
            *sketchfab_entries(records),
            *icon_entries(icons if icons is not None else load_icon_manifest()),
            *font_entries(faces if faces is not None else fonts.load_fonts()),
            *BUNDLED,
            *art_entries(art if art is not None else art2d.load_art()),
            *DRAWN_AFTER,
            *TEXTS,
            *QUOTED,
            *RECORDINGS,
            *MANUAL_CC0,
            *cc0_entries(manifest),
        ],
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
    text = render(build_credits(fetch.load_manifest(), sketchfab.load_records()))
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
