"""The approved asset list. Nothing outside this list is ever fetched."""

# Poly Haven textures, 2K JPG: asset id -> registry name.
POLYHAVEN_TEXTURES: dict[str, str] = {
    "dark_rock_02": "basalt_rock",
    "rock_3": "coast_rock",
    "red_laterite_soil_stones": "soil",
    "forest_leaves_02": "forest_floor",
    "asphalt_02": "asphalt",
    "cobblestone_04": "cobble_basalt",
    "concrete_wall_008": "concrete",
    "stacked_stone_wall": "stone_wall",
    "white_stucco": "plaster",
    "roof_tiles": "roof_tile",
    "ceramic_roof_01": "roof_tile_b",
    "palm_bark": "palm_bark",
    "leafy_grass": "grass",
    "sparse_grass": "grass_sparse",
    "withered_grass": "grass_dry",
    "brown_mud_leaves_01": "soil_leaves",
}

# ambientCG textures, 2K JPG zip: asset id -> registry name.
AMBIENTCG_TEXTURES: dict[str, str] = {
    "Grass004": "grass_lawn",
    "Ground037": "moss",
    "Gravel041": "pebbles",
    "Ground095A": "sand_dark",
    "PavingStones151": "calcada",
}

# World size of one texture tile in metres by registry name. Poly Haven values are the
# "dimensions" of the API (mm); ambientCG gives centimetres or nothing (then estimated).
TEXTURE_TILE_M: dict[str, float] = {
    "basalt_rock": 2.0,
    "coast_rock": 1.5,
    "soil": 2.0,
    "forest_floor": 3.0,
    "asphalt": 3.0,
    "cobble_basalt": 2.0,
    "concrete": 2.7,
    "stone_wall": 2.0,
    "plaster": 2.0,
    # The API says 2 m, but the image shows 22 tiles across: 4.4 m gives 20 cm canal tiles.
    "roof_tile": 4.4,
    "roof_tile_b": 3.5,
    "palm_bark": 1.9,
    "grass": 2.0,
    "grass_sparse": 2.0,
    "grass_dry": 2.0,
    "soil_leaves": 1.3,
    "grass_lawn": 1.4,
    "moss": 2.1,
    "pebbles": 1.5,
    "sand_dark": 2.0,
    "calcada": 5.4,
}
DEFAULT_TILE_M = 2.0

# Sky HDRIs, 2K: asset id -> target name.
POLYHAVEN_HDRIS: dict[str, str] = {
    "kloofendal_48d_partly_cloudy_puresky": "day",
    "belfast_sunset_puresky": "golden",
}
AMBIENTCG_HDRIS: dict[str, str] = {
    "EveningSkyHDRI011B": "evening",
    "NightSkyHDRI008": "night",
}

# Poly Haven models, glTF with 1k textures: asset id -> target name.
POLYHAVEN_MODELS: dict[str, str] = {
    "dutch_ship_medium": "ship",
    "street_lamp_01": "street_lamp",
    "fern_02": "fern",
    "plastic_monobloc_chair_01": "chair",
}

# Authors of the Poly Haven assets as the API lists them (api.polyhaven.com/info/<id>, read
# 2026-11-20). CC0 needs no credit; the credits page names them anyway.
POLYHAVEN_AUTHORS: dict[str, tuple[str, ...]] = {
    "dark_rock_02": ("Amal Kumar",),
    "rock_3": ("Rob Tuytel",),
    "red_laterite_soil_stones": ("Amal Kumar",),
    "forest_leaves_02": ("Rob Tuytel",),
    "asphalt_02": ("Rob Tuytel",),
    "cobblestone_04": ("Charlotte Baglioni",),
    "concrete_wall_008": ("Dario Barresi", "Charlotte Baglioni"),
    "stacked_stone_wall": ("Dimitrios Savva",),
    "white_stucco": ("Amal Kumar",),
    "roof_tiles": ("Stephan Seeliger",),
    "ceramic_roof_01": ("Rob Tuytel",),
    "palm_bark": ("Charlotte Baglioni",),
    "leafy_grass": ("Charlotte Baglioni",),
    "sparse_grass": ("Amal Kumar",),
    "withered_grass": ("Charlotte Baglioni",),
    "brown_mud_leaves_01": ("Rob Tuytel",),
    "kloofendal_48d_partly_cloudy_puresky": ("Greg Zaal", "Jarod Guest"),
    "belfast_sunset_puresky": ("Greg Zaal", "Dimitrios Savva", "Jarod Guest"),
    "dutch_ship_medium": ("James Ray Cock", "Rico Cilliers", "Nicolò Zubbini"),
    "street_lamp_01": ("Josh Dean",),
    "fern_02": ("Rob Tuytel", "Rico Cilliers"),
    "plastic_monobloc_chair_01": ("Kuutti Siitonen",),
}
