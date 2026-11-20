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
}

# ambientCG textures, 1K JPG zip: asset id -> registry name.
AMBIENTCG_TEXTURES: dict[str, str] = {
    "Grass004": "grass",
    "Gravel041": "pebbles",
    "Ground095A": "sand_dark",
    "PavingStones151": "calcada",
    "Foam003": "foam",
}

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
