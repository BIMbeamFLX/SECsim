"""Collage layout v5, accepted by Felix on 2026-11-21 (about 174 km², axis ratio 2.11).

Bay frame of the detailed world: x east, z south, metres, origin lon -16.915 / lat 32.657.
Real rects are local real-island metres; a patch moves by a pure translation (no scale, no
rotation) so that its core centre lands on the game centre. Every value here is part of the
frozen layout; change it only together with docs/WORLD-COLLAGE.md.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

CELL_M = 25.0
ORIGIN = (-16.915, 32.657)  # lon, lat of the bay frame (public/world/meta.json)
# Real island raster: Terrarium z13 resampled to 25 m in the bay frame.
REAL_BBOX = (-17.30, 32.615, -16.63, 32.89)
REAL_ZOOM = 13

Rect = tuple[float, float, float, float]


def rect(cx: float, cz: float, w: float = 1500.0, h: float = 1500.0) -> Rect:
    """Real local rect (x0, z0, x1, z1) from centre and size, metres."""
    return (cx - w / 2, cz - h / 2, cx + w / 2, cz + h / 2)


@dataclass(frozen=True)
class PatchSpec:
    """One 1:1 patch: real core rect and the game centre it moves to (None = stays)."""

    name: str
    places: tuple[int, ...]
    real: Rect
    target: tuple[float, float] | None
    kind: str


PATCHES: tuple[PatchSpec, ...] = (
    PatchSpec("funchal_bay", (2, 3, 4, 5, 6, 7, 8, 9), (-2350, -3000, 2350, 3000), None, "fixed"),
    PatchSpec("camara_de_lobos", (10,), rect(-5600, 500), (-3700, 300), "landmark"),
    PatchSpec("cabo_girao", (11,), rect(-8400, 50), (-6100, -1150), "landmark"),
    PatchSpec("garajau", (), rect(5950, 1650), (3800, 1450), "extra"),
    PatchSpec("airport", (1,), (11950, -5750, 14400, -3300), (7300, -1300), "landmark"),
    PatchSpec("machico", (15,), rect(13850, -7250), (7975, -4025), "landmark"),
    PatchSpec("sao_lourenco", (16,), (20300, -10600, 24500, -7600), (14200, -5875), "landmark"),
    PatchSpec("penha_de_aguia", (0,), rect(7000, -13600), (4150, -4800), "extra"),
    PatchSpec("santana", (17,), rect(3150, -16750), (1500, -7400), "landmark"),
    PatchSpec("summit", (13, 14), (-3200, -11650, -1000, -8400), (-2100, -6425), "landmark"),
    PatchSpec("sao_vicente", (18,), rect(-12400, -16450), (-5550, -8450), "landmark"),
    PatchSpec("paul_da_serra", (19,), rect(-17100, -11150), (-7200, -5100), "landmark"),
    PatchSpec("rabacal", (12,), rect(-20100, -11400), (-9500, -5300), "landmark"),
    PatchSpec("porto_moniz", (20,), rect(-23900, -23400), (-12200, -8050), "landmark"),
    PatchSpec("ponta_pargo", (21,), rect(-32300, -17600), (-13200, -5350), "landmark"),
)
# Real coast pieces moved into a gap as guidance only (never fixed, not 1:1).
FILL_DONORS: tuple[PatchSpec, ...] = (
    PatchSpec("seixal_coast", (), rect(-17900, -18300), (-8500, -8100), "donor"),
    PatchSpec("north_coast", (), (-4500, -20000, -500, -18300), (-2250, -10250), "donor"),
)
# Designed coastline in the filler, game km, clockwise from Funchal west.
COAST_KM: tuple[tuple[float, float], ...] = (
    (-2.35, 2.35), (-2.5, 2.3), (-2.7, 2.2), (-2.95, 2.1), (-3.25, 1.95), (-3.6, 1.6),
    (-3.85, 1.3), (-4.4, 1.0), (-5.0, 0.3), (-5.6, -0.3), (-6.3, -0.55), (-7.25, -0.9),
    (-7.7, -1.75), (-8.0, -2.4), (-8.9, -2.65), (-10.1, -2.85), (-11.2, -3.35), (-12.0, -3.75),
    (-12.6, -3.9), (-13.6, -4.1), (-14.4, -4.5), (-14.5, -5.6), (-13.8, -6.3), (-13.4, -6.95),
    (-13.2, -7.7), (-13.1, -8.5), (-12.2, -9.0), (-11.4, -7.35), (-11.0, -7.25), (-10.5, -7.45),
    (-9.7, -7.55), (-8.9, -7.75), (-7.7, -8.1), (-7.1, -8.75), (-6.5, -9.25), (-5.0, -9.3),
    (-4.0, -9.8), (-3.0, -10.2), (-2.1, -10.3), (-1.2, -10.2), (-0.4, -10.05), (0.1, -9.7),
    (0.6, -9.2), (1.1, -8.5), (1.7, -8.45), (2.4, -8.0), (3.0, -7.0), (3.05, -6.0), (3.7, -5.85),
    (4.5, -5.75), (5.3, -5.55), (5.9, -5.3), (6.5, -5.55), (7.2, -5.75), (8.0, -5.45),
    (8.8, -5.5), (9.6, -5.7), (10.4, -5.8), (11.2, -6.2), (12.1, -6.55), (16.5, -7.3),
    (16.5, -4.2), (12.1, -5.65), (11.85, -5.4), (11.55, -5.55), (11.2, -5.35), (10.75, -5.15),
    (10.35, -5.4), (9.95, -5.05), (9.5, -4.8), (9.1, -4.2), (8.7, -2.8), (8.3, -2.1), (7.3, -1.0),
    (6.3, 0.0), (5.4, 0.8), (4.6, 1.4), (4.0, 2.3), (3.0, 1.8), (2.6, 1.45), (2.1, 1.3),
    (0.0, 1.6), (-2.0, 2.45),
)  # fmt: skip
# Designed gorge floors (game m, floor height m), Dirichlet lines of the solve.
VALLEYS: tuple[tuple[str, tuple[tuple[float, float, float], ...]], ...] = (
    ("ribeira_brava", ((-7900, -2200, 4.0), (-6600, -2700, 85.0), (-5700, -3200, 140.0),
                       (-5100, -3900, 200.0), (-4900, -4800, 260.0))),
    ("ribeira_sao_vicente", ((-5100, -7725, 57.0), (-4900, -7100, 110.0),
                             (-4750, -6500, 170.0))),
)  # fmt: skip
# Summit fix: Terrarium flattens the peaks; lift them to OSM ele (nr: lat, lon, ele m).
SUMMITS: dict[int, tuple[float, float, float]] = {
    14: (32.75888, -16.94276, 1862.0),
    13: (32.73557, -16.92865, 1818.0),
}
PENHA = (32.7794691, -16.8412636, "Penha de Águia")  # OSM node/3414867404, ele 590, place 0

# Seams (see docs/WORLD-COLLAGE.md, Seams).
TAU_M = 300.0  # softmax width of the donor weights
WARP = 0.45  # seam meander: distances stretched by exp(+-WARP * noise)
LEVELS: tuple[tuple[float, int], ...] = (
    (400.0, 3000),
    (200.0, 800),
    (100.0, 500),
    (50.0, 500),
    (25.0, 600),
)  # cell m, SOR iterations
OMEGA = 1.8
EXTENT_MARGIN_M = 2400.0  # solve extent around the cores, snapped to 400 m
S_IN = 150.0  # rim width outside each core
R_T = 900.0  # real coast fades into the designed coast between S_IN and R_T
CLIFF_FADE = 0.7  # m/m: a real cliff cut by a core edge runs out into the filler at 35 deg
SD_STEPS = 44  # chamfer range of the real signed distances (cells)
COAST_CLIFF = (120.0, 80.0)  # sea cliff where the designed coast cuts donor land: mean, noise
SYNTH_SLOPE, SYNTH_MAX = 0.35, 400.0  # guidance on new land where every donor is sea
FLOOR_SLOPE = 0.08  # minimum rise of new land from the shore
COAST_ROUGH = (90.0, 40.0)  # coast noise amplitude at 260 m and 110 m beyond the rims
COAST_ROUGH_D = 220.0  # noise on the core distance that fades the real coast
CONFLICT_FROM_M = 75.0  # contested real coasts: designed coast decides beyond this distance
STIFF_K, STIFF_FRAC, STIFF_MIN, STIFF_MAX = 14.0, 0.5, 100.0, 800.0  # stiff ramp around cores
COAST_CAP = math.tan(math.radians(50))  # filler coast: at most 50 deg mean rise from the shore
VALLEY_MEANDER_M = 90.0
SEABED_SLOPE, SEABED_MAX = 0.10, 60.0  # bake rule: depth 0.5 m + 10 % of the distance to land
SEA_RING_M = 1000.0  # output raster reaches at least this far beyond the land
LOCAL_ROAD_TOLERANCE_M = 2.0  # local road polylines simplified to this deviation

# Funchal - summit gap donor (designed, see gap.py).
GAP_FUNCHAL_N = -3000.0  # game z of the Funchal core north edge (real = game)
GAP_REAL_S = -8400.0  # real z of the summit core south edge
GAP_X_RANGE = (-3200.0, -600.0)
GAP_SIGMA_X = 600.0
GAP_ALPHA_MID = 0.8
GAP_ALPHA_RAMP = 0.3
GAP_STEP_BETA = 0.3
GAP_EDGE_SLOPE = 0.45
GAP_SIGMA_FINE = 60.0
GAP_SIGMA_Z = 200.0
GAP_EDGE_KEEP = 250.0

# Front ridge (Felix 2026-11-21, ridge.py): a Poiso-like ridge in the filler between Funchal
# and the summit, so from the bay only the top of the massif shows above it.
RIDGE_EYE = (0.0, 2500.0, 50.0)  # bay eye the crest is designed for: x, z, height (m)
# Crest points (game x, game z, view angle above the eye's horizon in deg), west to east.
RIDGE_CREST: tuple[tuple[float, float, float], ...] = (
    (-4400.0, -3850.0, 6.8), (-3500.0, -4000.0, 8.4), (-2600.0, -4250.0, 9.4),
    (-1800.0, -4380.0, 10.0), (-1000.0, -4380.0, 10.3), (-200.0, -4280.0, 9.9),
    (700.0, -4100.0, 9.7), (1600.0, -4000.0, 8.7), (2600.0, -3850.0, 7.3),
)  # fmt: skip
RIDGE_PASS = (-450.0, -4300.0, 45.0, 260.0)  # Poiso pass: x, z, saddle depth, half width (m)
RIDGE_X_FADE = (-4450.0, -3700.0, 1700.0, 2900.0)  # ridge share 0 -> 1 -> 1 -> 0 along x
RIDGE_REACH_M = (1100.0, 900.0)  # the ridge reaches this far in front of / behind the crest
RIDGE_FRONT_SLOPE = 0.62  # crest flanks far from the crest (m/m), front and back
RIDGE_BACK_SLOPE = 0.80
RIDGE_KNOLL_M = 30.0  # knolls and notches: the crest drops up to twice this below its angle
RIDGE_ROUND_M = 140.0  # rounding radius of the crest profile
RIDGE_MAX_CUT_SLOPE = 0.84  # behind the crest no cut face is steeper than this (m/m, 40 deg)
RIDGE_MARGIN_M = 40.0  # ground behind the crest stays this far below the bay sightline
RIDGE_TROUGH = (240.0, 120.0, 40.0)  # trough behind the crest: centre u, half width, depth (m)
RIDGE_CORE_FADE_M = (40.0, 240.0)  # the ridge fades in between these distances from a core
RIDGE_SMOOTH_M = 100.0  # the ridge reshapes the field smoothed at this sigma; texture stays

# ---------------------------------------------------------------- road network (measure5)
# Junctions: (patch, real x, real z) on the real road, or (None, game x, game z).
JUNCTIONS: dict[str, tuple[str | None, float, float]] = {
    "funchal": ("funchal_bay", -30, -640), "funchal_w": ("funchal_bay", -2350, 391),
    "funchal_e": ("funchal_bay", 2350, -280), "monte": ("funchal_bay", 992, -3000),
    "camara_e": ("camara_de_lobos", -4850, 172), "camara": ("camara_de_lobos", -5745, -250),
    "cabo_girao_e": ("cabo_girao", -7650, -407), "cabo_girao_w": ("cabo_girao", -9150, -203),
    "ribeira_brava": (None, -7800, -2600), "encumeada": (None, -4850, -5650),
    "pargo": (None, -12500, -4200), "moniz": ("porto_moniz", -23426, -22650),
    "sao_vicente_w": ("sao_vicente", -13150, -16823),
    "sao_vicente_e": ("sao_vicente", -11650, -16818),
    "sao_vicente_s": ("sao_vicente", -11993, -15700),
    "santana_w": ("santana", 2619, -17500), "santana_e": ("santana", 3900, -16842),
    "penha_w": ("penha_de_aguia", 6250, -13939), "penha_s": ("penha_de_aguia", 6773, -12850),
    "machico_w": ("machico", 13100, -7134), "machico_s": ("machico", 13770, -6500),
    "machico_n": ("machico", 13450, -8000),
    "airport_n": ("airport", 13950, -5750), "airport_w": ("airport", 11950, -3548),
    "garajau_n": ("garajau", 6500, 900), "garajau_w": ("garajau", 5200, 1356),
    "canical": (None, 10200, -5550), "sao_lourenco": ("sao_lourenco", 20400, -9350),
    "paul": ("paul_da_serra", -16350, -11523), "paul_w": ("paul_da_serra", -17850, -10740),
    "rabacal": ("rabacal", -20396, -10650), "rabacal_w": ("rabacal", -20850, -11058),
    "arieiro": ("summit", -1392, -8400),
}  # fmt: skip
JUNCTION_HEIGHT_OVERRIDE = {"ribeira_brava": 320.0}  # ring and VE4 meet on the gorge flank


@dataclass(frozen=True)
class LinkSpec:
    """One road link: kind ring / spur (designed expressway), real (OSM road), mountain."""

    a: str
    b: str
    label: str
    kind: str
    station: str | None = None
    via: tuple[tuple[float, float], ...] = ()


LINKS: tuple[LinkSpec, ...] = (
    LinkSpec("funchal", "funchal_w", "VR1 Funchal (real)", "real"),
    LinkSpec("funchal_w", "camara", "VR1 Socorridos", "ring"),
    LinkSpec("camara", "cabo_girao_e", "VR1 Estreito", "ring", "Estreito",
             ((-4100, -1300), (-4500, -1750))),
    LinkSpec("cabo_girao_e", "cabo_girao_w", "VR1 Cabo Girao (real)", "real"),
    LinkSpec("cabo_girao_w", "ribeira_brava", "VR1 Quinta Grande - Ribeira Brava", "ring",
             "Quinta Grande"),
    LinkSpec("ribeira_brava", "pargo", "south-west expressway (Ponta do Sol, Calheta)", "ring",
             "Calheta", ((-9600, -2600), (-10400, -2650), (-11200, -3100))),
    LinkSpec("pargo", "moniz", "west expressway (Achadas da Cruz)", "ring", "Achadas da Cruz",
             ((-12350, -6400),)),
    LinkSpec("moniz", "sao_vicente_w", "north coast west (Seixal)", "ring", "Seixal",
             ((-10300, -7350), (-9100, -7650), (-8200, -7875))),
    LinkSpec("sao_vicente_w", "sao_vicente_e", "VE2/VE1 Sao Vicente (real)", "real"),
    LinkSpec("sao_vicente_e", "santana_w", "north coast (Sao Jorge)", "ring", "Sao Jorge",
             ((-4000, -9550), (-3000, -9975), (-2000, -10075), (-1000, -9975), (0, -9475))),
    LinkSpec("santana_w", "santana_e", "VE1 Santana (real)", "real"),
    LinkSpec("santana_e", "penha_s", "VE1 Faial", "ring", "Faial", ((3200, -6900),)),
    LinkSpec("penha_s", "machico_w", "VE1 Porto da Cruz - Machico", "ring", "Porto da Cruz"),
    LinkSpec("machico_w", "machico_s", "VR1 Machico (real)", "real"),
    LinkSpec("machico_s", "airport_n", "VR1 Machico - airport (real)", "real"),
    LinkSpec("airport_n", "airport_w", "VR1 airport (real)", "real"),
    LinkSpec("airport_w", "garajau_n", "VR1 Santa Cruz - Canico", "ring", "Canico",
             ((5500, -1650),)),
    LinkSpec("garajau_n", "garajau_w", "VR1 Garajau (real)", "real"),
    LinkSpec("garajau_w", "funchal_e", "VR1 Funchal east", "ring"),
    LinkSpec("funchal_e", "funchal", "VR1 Funchal (real)", "real"),
    LinkSpec("machico_n", "canical", "VE1 Canical", "spur", "Canical"),
    LinkSpec("canical", "sao_lourenco", "ER214 to Ponta de Sao Lourenco", "spur"),
    LinkSpec("penha_s", "penha_w", "VE1 Penha de Aguia (real)", "real"),
    LinkSpec("ribeira_brava", "sao_vicente_s", "VE4 Encumeada", "spur", "Encumeada",
             ((-6600, -2700), (-5700, -3200), (-5100, -3900), (-4900, -4800), (-4750, -6500),
              (-4900, -7100))),
    LinkSpec("ribeira_brava", "encumeada", "ER104 Serra de Agua - Encumeada", "mountain", None,
             ((-6600, -2700), (-5700, -3200), (-5100, -3900))),
    LinkSpec("encumeada", "paul", "ER110 Encumeada - Paul da Serra", "mountain"),
    LinkSpec("paul_w", "rabacal", "ER105 Paul da Serra - Rabacal", "mountain"),
    LinkSpec("pargo", "rabacal_w", "Prazeres - Rabacal road", "mountain"),
    LinkSpec("monte", "arieiro", "ER103/ER202 Monte - Poiso - Arieiro", "mountain", None,
             ((RIDGE_PASS[0], RIDGE_PASS[1]),)),
)  # fmt: skip
N_RING = 20  # the first 20 links form the coast ring, clockwise from Funchal
# Airport terminal fast-travel point, real local metres (inside the airport patch).
AIRPORT_TERMINAL_REAL = (13085.0, -4050.0)
CABLE_CAR_STATIONS = ("Funchal", "Monte")  # OSM aerialway=station names in the Funchal patch

# Road design rules (docs/WORLD-COLLAGE.md, Expressway).
ROAD_STEP_M = 50.0  # A* cell
ROAD_SAMPLE_M = 25.0
EXPRESSWAY_GRADE = 0.06
MOUNTAIN_GRADE = 0.12
MAX_TUNNEL_M = 3000.0
GALLERY_M = 100.0
SEAM_GALLERY_M = 120.0
MAX_ENCLOSED_M = 3000.0
DAYLIGHT_M = 3.0
COVER_M = 50.0
SEAM_DIVE_M = 28.0
TUNNEL_COVER_M = 10.0  # tunnel where the road lies this far under the terrain
VIADUCT_CLEAR_M = 8.0  # viaduct where the road lies this far above it, or over sea
REAL_GRADE = 0.10  # real main roads: profile graded to at most 10 % (relaxed if ends need)
MAX_REAL_GRADE = 0.25  # above this a real link carries a hairpin hint
MIN_TUNNEL_COVER_M = 3.0  # a bore vertex lies at least this far under the terrain
HAIRPIN_WINDOW_M = 100.0  # hairpin hint where the line rises more than the limit over this
STATION_MIN_TUNNEL_M = 500.0
NOTCH_MAX_M = 15.0  # deeper daylight notches take the relief back around them
NOTCH_RELIEF_M = 400.0  # corridor along such a link in which the relief yields
EMBANK_BELOW_M = 0.5  # embankment under an open road over a dip: top this far under the deck
EMBANK_SLOPE = 0.67  # embankment side slope (1:1.5)
EMBANK_MAX_M = 15.0  # deeper gaps under an open road get no fill
CUT_BELOW_M = 0.3  # road cut: the ground is lowered this far under the deck of an open road
CUT_SLOPE = 1.0  # cut face slope (1:1, 45 deg)
CUT_HOLD_M = 2.0  # a cut leaves the ground at most this far under any other open road vertex
CUT_MAX_M = 25.0  # no node is cut deeper (the uphill node of a cell on a steep cross slope)
# Switchbacks of the mountain roads (switchback.py, round 7).
SWITCHBACK_GRADE = 0.09  # terrain grade along a move above which the move gets dearer
SWITCHBACK_STEEP = 0.13  # and much dearer above this
SWITCHBACK_MAX_TURN = 3  # a move may turn at most this times 22.5 deg
SWITCHBACK_TURN_M = 2.0  # turn cost: this times the heading steps squared (m)
SWITCHBACK_TURN_SLOPE = 2.0  # sharper turns: times 1 + this x the terrain slope at the turn
SAME_LEG_M = 60.0  # road vertices closer than this along their link belong to one leg
SWITCHBACK_MARGIN_M = 1500.0  # search box around the link's points
SWITCHBACK_COUNTER = 20.0  # cost per metre of height lost against the climb (m)
SWITCHBACK_VIA_M = 150.0  # a via point counts as passed within this distance
SWITCHBACK_CORE_FACTOR = 3.0  # off the real road inside a core (no earthworks there)
SWITCHBACK_SMOOTH = 3  # Chaikin passes on the graded alignment
# Bench: a mountain road that floats over or sinks into a cross slope moves sideways onto it.
BENCH_FROM_M = 2.0  # a vertex this far off the ground looks for the ground beside it
BENCH_MAX_M = 80.0  # at most this far to either side
BENCH_LEG_M = 32.0  # and never closer than this to another leg of its road
BENCH_SHEAR = 0.6  # the offset changes by at most this per metre along the road
BENCH_PASSES = 4  # shift, smooth, resample and grade again this often
BRIDGE_GAP_M = 6.0  # an open designed or mountain road this far over the ground is a bridge
PORTAL_BURY_M = 2.0  # an open designed road this far under the ground next to a bore: gallery
