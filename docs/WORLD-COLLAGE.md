# World collage: compact Madeira from 1:1 patches

Status: layout v3 with a measured prototype (2026-11-21). Nothing in the bake or client is built yet.

![Collage preview](img/world-collage-preview.png)

## Decided by Felix

First round (2026-11-20):
- The whole island is playable but as small as possible while keeping Madeira's character. No
  scaling, no rotation: cut and splice ("zusammenstutzen").
- Funchal bay stays 1:1 and bit-identical (offset 0/0). Places 1 and 10 to 21 are 1:1 patches.
  Penha de Águia is an extra patch.
- Seams hide behind tunnels, ridges, valleys and cloud.
- A designed VR1-style expressway with tunnels and viaducts is the fast axis. Real roads stay as
  local roads. The scooter (16 m/s) is enough for the peaks. Fast travel at cable-car and tunnel
  stations.
- The intro flies over the real island and switches to the collage in the banking turn.

Second round (2026-11-20):
- The island may grow a little, about 150 to 165 km², so the silhouette becomes elongated like
  Madeira (axis ratio clearly above 2; real Madeira 2.5 to 2.6): west and east pulled apart, the
  Garajau cape east of Funchal added, the west not blunt.
- The summits are one patch with the whole real PR1 ridge Arieiro - Ruivo (about 2.2 x 3.2 km,
  with Pico das Torres and the trail tunnels).
- The estimated coordinates in `data/locations.json` are replaced by OSM-checked points (done, see
  Coordinates).

## Result in short

| | v2 | v3 (this layout) |
|---|---|---|
| Land | 136.2 km², 19.6 x 12.5 km | **209.4 km²**, 34.1 x 12.7 km (28 % of Madeira) |
| Axis ratio (principal axes) | 1.6 | **2.30** (real Madeira 2.49, same metric) |
| 1:1 patches | 15 (summits split) | 15 (one summit patch, Garajau added), 78.7 km² cores, 57.7 km² land |
| Patch interiors | 0.0 m | 0.0 m on land in every core; 14 of 15 bit-identical to Terrarium |
| Seam walls (step over 45° beyond the natural step) | 535 m step (São Vicente), 4 walls | longest 50 m (2 cells), largest excess 48 m |
| Straight coast along a patch edge | 825 m (Porto Moniz) | longest 125 m (real coast at Penha) |
| Coast ring | 44.8 km, 47 min (2 invented loops) | 63.3 km, **66 min** at 16 m/s, no loops |
| Longest tunnel bore | 6.8 km | **2.9 km** |
| Open seam crossings (expressway) | 2 | 0 |
| PR1 | 3.6 km, seam in a trail tunnel | **5.32 km, whole and 1:1** |

**Size against the target.** 209 km² is 44 km² above the top of the agreed range. The ratio and
the range do not fit together with Madeira-like slopes:
- The middle is fixed: Funchal's 4.9 km of land north-south, a 1.5 km gap to the summit patch
  (32° mean slope already), the 3.25 km summit patch, about 2.3 km of north slope from 1600 m to the
  coast. That is 12.7 km of thickness; the strip x -6 to +4 km alone holds 110.6 km².
- An axis ratio above 2 needs about 30 km of length. The west arm carries the Paul da Serra plateau
  (1450 m, at least 2.2 km of slope to each coast) and is about 6 km thick (57.3 km² west of
  x -6 km); the east arm with Machico and São Lourenço is 41.5 km².
- Funchal's VR1 (295 m) must reach the airport (27 m) at 6 %: 4.5 km of road. The airport group
  sits 1.2 km further east than in an earlier v3 draft (198 km², ratio 2.24, with a Caniço loop).
  Removing the loops cost 11 km².

Filler slopes are now close to the real island (median 21.9° against 20.5°), so there is some room
to compress again, at the price of steeper seams. See Open questions 1.

## Coordinates (OSM-checked, 2026-11-21)

`data/locations.json`: places 1, 4 and 6 to 21 now carry OSM lat/lon and `verified`. Places 2, 3
(fictional) and 5 (OSM already) are unchanged. Shift old estimate to OSM point:

| Nr | Place | OSM element | Point | Shift |
|---|---|---|---|---|
| 1 | Airport | way/133790788 | aerodrome FNC, bbox centre | 130 m |
| 4 | Harbour and Marina | way/317661530 | Marina do Funchal | 112 m |
| 6 | Market Hall | relation/1756819 | Mercado dos Lavradores | 20 m |
| 7 | Cathedral | way/110317488 | Sé do Funchal | 27 m |
| 8 | Cable Car and Monte | way/110395735 | Igreja Nossa Senhora do Monte (cable-car top station way/110391764 is 225 m east) | 79 m |
| 9 | Lido | way/1470235860 | Complexo Balnear do Lido | 334 m |
| 10 | Câmara de Lobos | node/1832777805 | place=city | 176 m |
| 11 | Cabo Girão | way/985980180 | viewpoint / skywalk, ele 580 | 74 m |
| 12 | Levada (Rabaçal / 25 Fontes) | node/333732579 | 25 Fontes waterfall | 923 m |
| 13 | Pico do Arieiro | node/1832777816 | peak, ele 1818 | 16 m |
| 14 | Pico Ruivo | node/1832777814 | peak, ele 1862 | 26 m |
| 15 | Machico | node/25269573 | place=city | 542 m |
| 16 | Ponta de São Lourenço | node/3536891763 | place=locality | 1573 m |
| 17 | Santana | node/975761089 | place=city | 159 m |
| 18 | São Vicente | node/25269575 | place=town | 313 m |
| 19 | Paul da Serra | node/988586494 | viewpoint | 2539 m |
| 20 | Porto Moniz | relation/15951991 | Piscinas Naturais | 193 m |
| 21 | Ponta do Pargo | node/1413091427 | lighthouse | 10 m |
| - | Penha de Águia | node/3414867404 | peak, ele 590 (in the file note, no place number) | - |

Way and relation points are Overpass `out center` (bbox centre). Cached in `.cache/overpass`.

## Patches

Offsets are pure translations in the bay frame (x east, z south, origin lon -16.915 / lat 32.657),
snapped to 25 m. Game rect = real local rect + (dx, dz). Size is the 1:1 core; a 150 m rim around
it is transition (see Seams).

| Patch | Places | Real bbox W, S, E, N | Size km | Land km² | dx, dz m | Game core x / z m | Slope p50 ° |
|---|---|---|---|---|---|---|---|
| funchal_bay | 2-9 | -16.9401, 32.6299, -16.8899, 32.6841 | 4.70 x 6.00 | 22.55 | 0, 0 | -2350..2350 / -3000..3000 | 12.9 |
| camara_de_lobos | 10 | -16.9828, 32.6457, -16.9667, 32.6593 | 1.50 x 1.50 | 2.16 | +1900, -200 | -4450..-2950 / -450..1050 | 12.3 |
| cabo_girao | 11 | -17.0126, 32.6498, -16.9966, 32.6633 | 1.50 x 1.50 | 1.88 | +1400, -550 | -7750..-6250 / -1250..250 | 27.1 |
| garajau | - | -16.8595, 32.6353, -16.8435, 32.6489 | 1.50 x 1.50 | 1.83 | -2150, 0 | 3050..4550 / 900..2400 | 13.5 |
| airport | 1 | -16.7875, 32.6868, -16.7614, 32.7090 | 2.45 x 2.45 | 4.15 | -5375, +3225 | 6575..9025 / -2525..-75 | 12.2 |
| machico | 15 | -16.7752, 32.7158, -16.7592, 32.7293 | 1.50 x 1.50 | 2.24 | -5375, +3225 | 7725..9225 / -4775..-3275 | 11.8 |
| sao_lourenco | 16 | -16.6984, 32.7257, -16.6536, 32.7529 | 4.20 x 3.00 | 2.09 | -7100, +3225 | 13200..17400 / -7375..-4375 | 12.3 |
| penha_de_aguia | - | -16.8483, 32.7732, -16.8323, 32.7868 | 1.50 x 1.50 | 2.23 | -1700, +7300 | 4550..6050 / -7050..-5550 | 21.5 |
| santana | 17 | -16.8894, 32.8017, -16.8734, 32.8153 | 1.50 x 1.50 | 2.32 | -1750, +8150 | 650..2150 / -9350..-7850 | 8.3 |
| summit | 13, 14 | -16.9491, 32.7330, -16.9257, 32.7624 | 2.20 x 3.25 | 7.29 | 0, +3900 | -3200..-1000 / -7750..-4500 | 38.2 |
| sao_vicente | 18 | -17.0553, 32.7990, -17.0393, 32.8126 | 1.50 x 1.50 | 1.96 | +6700, +7350 | -6450..-4950 / -9850..-8350 | 27.3 |
| paul_da_serra | 19 | -17.1055, 32.7511, -17.0895, 32.7646 | 1.50 x 1.50 | 2.33 | +10100, +5550 | -7750..-6250 / -6350..-4850 | 2.1 |
| rabacal | 12 | -17.1375, 32.7533, -17.1215, 32.7669 | 1.50 x 1.50 | 2.33 | +10800, +5600 | -10050..-8550 / -6550..-5050 | 27.5 |
| porto_moniz | 20 | -17.1780, 32.8618, -17.1620, 32.8754 | 1.50 x 1.50 | 0.98 | +12200, +14500 | -12450..-10950 / -9650..-8150 | 22.3 |
| ponta_pargo | 21 | -17.2676, 32.8094, -17.2516, 32.8230 | 1.50 x 1.50 | 1.37 | +16100, +12300 | -16950..-15450 / -6050..-4550 | 16.6 |

Notes:
- **Summit**: one patch with the whole PR1 (OSM relation 2235102, 5.32 km, all 5 trail tunnels),
  Pico das Torres (1851 m) and both summits. Arieiro sits 280 m inside the south edge, where ER202
  enters. The Achada do Teixeira car park (road access to Ruivo from the north) is about 0.6 to
  0.7 km outside the patch (OSM locality node/1832777796: 558 m).
- **Rabaçal**: moved 1.0 km east and 0.2 km north (real). It now holds the Rabaçal house, the
  trailhead, 25 Fontes (137 m inside the north edge) and the Risco waterfall (139 m inside the east
  edge). Lagoa do Rabaçal is no longer inside.
- **Garajau** (new, extra): Cristo Rei, the Garajau cape and the real Garajau cable car (both
  stations inside), plus 1.4 km of real VR1.
- **Airport and Machico** share one offset, so the 750 m between them is real terrain and the VR1
  runs through unchanged.
- **Penha de Águia, Paul and Rabaçal**: Paul and Rabaçal are 800 m apart (real 1.5 km), so ER105
  crosses a short real-like gap.

Place positions in game metres: airport 7870/-1401, Câmara de Lobos -3746/734, Cabo Girão -6984/-493,
Arieiro -1279/-4788, Ruivo -2602/-7366, Machico 8598/-4059, São Lourenço 14612/-6493, Penha de Águia
5211/-6242, Santana 1408/-8205, São Vicente -5694/-8714, Paul da Serra -6987/-5587, 25 Fontes
-8894/-6413, Porto Moniz -11760/-8903, Pargo lighthouse -16522/-5052. All inside their core.

## Seams

Method (prototype `compose3.py`, 43 s for the island at 25 m):

1. **Core and rim.** Each patch is a 1:1 core (Dirichlet, unchanged) and a 150 m rim around it.
   The rim belongs to the transition: coast cap and sea rule act there, the interior stays 1:1.
2. **Land/sea mask first.** Near a patch the real coastline of that patch continues: signed
   distance to the real coast, blended over 150 to 900 m from the core into the signed distance to
   the designed coastline (polygon with noise, ±260 m at 900 m, ±110 m at 320 m, ±45 m at 130 m).
   No coastline follows a core edge itself. Exception (review 2026-11-21): 550 to 900 m south
   of the Câmara de Lobos core the coast runs 375 m exactly on the extended east edge line
   (x -2937.5), about 650 m nearly straight, with a 50 m cliff (assumption: kink of the rect
   distance on that line). Islets near cores stay, other islets go, enclosed sea becomes
   land.
3. **Guided Poisson** (red-black SOR, cascade 400 to 25 m) on land; cores fixed, sea pinned to 0.
   Donor weights: softmax over noise-warped distance to each core (tau 300 m). A donor guides an
   edge only where it is land at both ends or where its real coast meets mask sea; where the
   designed coast cuts donor land the guidance drops only by a sea cliff of 40 to 200 m (noise), the
   rest becomes a harmonic taper. Two fill donors (Seixal coast, São Jorge cliffs) guide the north
   coast gaps.
4. **Coast cap** at 50° on every non-core land cell, relaxed near cores: a real cliff cut by a core
   edge keeps its height excess and loses it at 0.7 m/m (35°) into the filler, so cliffs run out
   instead of ending in a wall. New land below 1 m + 8 % of the shore distance (up to 400 m) is
   raised to that floor (2050 cells, 1.3 km²).
5. **Two designed gorges** (new): Ribeira Brava from the south coast north-east to the Encumeada
   tunnel portal (floor 4 to 290 m), Ribeira de São Vicente from the real valley floor at the São
   Vicente core (57 m) up to the north portal (200 m). V profile (42° walls with noise), cut in full
   within 120 m of the axis and fading out at 1250 m; cuts up to 850 m. They carry the VE4 and
   give the Encumeada corridor its Madeira shape.
6. Seabed by the bake rule (0.5 m + 10 % of the distance to land, at most 60 m), inside cores too.

**Slopes** (degrees, 25 m raster):

| Zone | p50 | p90 | p99 | > 45° | > 60° |
|---|---|---|---|---|---|
| 1:1 cores | 14.6 | 39.8 | 54.6 | 5.9 % | 0.52 % |
| rims 0-150 m | 20.4 | 46.8 | 58.8 | 12.1 % | 0.77 % |
| seam band 150-600 m | 21.7 | 46.0 | 56.8 | 11.1 % | 0.27 % |
| filler beyond 600 m | 21.9 | 45.0 | 58.7 | 10.0 % | 0.33 % |
| all land | 19.7 | 44.2 | 57.7 | 9.2 % | 0.40 % |
| real Madeira | 20.5 | 41.0 | 54.8 | 6.0 % | 0.42 % |

The share above 45° outside cores comes mostly from the coast cap cliffs and the two gorges.

**Patch interiors**: every land cell of every core equals its source, max deviation 0.0 m.
All cores except the summit are bit-identical to the Terrarium raster on land; the summit differs
by the intended summit fix (smoothing 600 to 1200 m around each summit, bump to OSM `ele`: Ruivo
1861.3 m, Arieiro 1815.9 m). Rims deviate from the real terrain by a median of 2 to 29 m (p90 5 to
86 m), most at São Vicente, Paul and Rabaçal.

**Core edges** (step across the edge beyond the larger natural step on either side, over 25 m per
25 m cell = wall; coast run = coastline along the edge line):

| Patch | Worst side: wall / max excess | Longest coast run |
|---|---|---|
| funchal_bay | E: 50 m / 48 m | 50 m |
| camara_de_lobos | S: 0 / 10 m | 50 m |
| cabo_girao | W: 0 / 23 m (v2: 190 m) | 75 m |
| garajau | E: 0 / 9 m (rim W: 25 m / 52 m) | 50 m |
| airport | W: 0 / 4 m | 100 m (v2: 250 m) |
| machico | E: 0 / 6 m | 75 m |
| sao_lourenco | N: 0 / 3 m | 100 m |
| penha_de_aguia | E: 0 / 13 m (rim E: 25 m / 28 m) | 125 m (v2: 450 m) |
| santana | N: 25 m / 33 m | 25 m |
| summit | E: 0 / 14 m | 0 |
| sao_vicente | E: 25 m / 30 m (v2 W: 535 m) | 75 m |
| paul_da_serra | S: 0 / 19 m | 0 |
| rabacal | W: 0 / 8 m (v2: 152 m) | 0 |
| porto_moniz | S: 0 / 8 m | 75 m (v2: 825 m) |
| ponta_pargo | N: 25 m / 39 m (v2 S: 119 m) | 50 m |

All v2 defects are gone; no wall is longer than 50 m. The remaining 25 to 50 m runs are single or
double cells (Santana N, São Vicente E, Pargo N, Funchal E).

**Straight coast**: axis-parallel shore runs over 200 m outside cores: longest 475 m (a one-cell real
shore sliver, 0.2 to 0.4 m high, 50 m east of the airport core), 25.3 runs per 100 km of shore; real Madeira on the same raster:
19.5 per 100 km, longest 550 m.

**Gaps between facing cores** (mean edge heights): Funchal-summit 1500 m, 664 / 1602 m, **32.0°**;
Funchal-Câmara 600 m, 16.1°; Funchal-Garajau 700 m, 12.4°; Câmara-Cabo Girão 1800 m, 0.9°;
Paul-Rabaçal 800 m, 9.8°; airport-Machico 750 m, real.

## Expressway

Design rules (prototype `measure3.py`):
- Alignment: A* on 50 m cells (contour lines preferred, real main roads inside patches at half
  cost, new surface road through 1:1 terrain at 2.5x, shore at 1.5x), Chaikin-smoothed, 25 m
  samples. Real links inside a patch follow the OSM road and take its tunnels and bridges.
- Profile: at most 6 % (VR1 Quinta Grande 6.4 %, VR1 Santa Cruz - Caniço locally 8.3 %), ends at the
  real road height, a 28 m dive at every seam. Tunnel where the road is more than 10 m under the
  terrain, viaduct where more than 8 m above or over sea.
- **Tunnels at most 3 km per bore**: a longer bore is split at the point of least cover into a
  chain with 100 m galleries. **Open seam crossings get a 120 m cut-and-cover gallery.**
- The VE4 runs **east of Paul da Serra**: up the Ribeira Brava gorge, a 2.9 km Encumeada tunnel
  under the pass between Paul and the summit massif, down the Ribeira de São Vicente gorge.

Network: **coast ring 63.3 km** (26.9 km tunnel = 42 %, 14.4 km viaduct = 23 %, 0.6 km gallery,
17.5 km real road inside patches), 14.1 km of spurs, 26.2 km of mountain roads (line length). 27
designed bores, the longest 2.92 km; none above 3 km. Chain galleries: 3 (cover 14 m on VE4, 31 m
at Seixal, 60 m between the two Caniço bores; the last needs a side valley in Blender). Of the 23
seam crossings on expressways, 10 are in a tunnel, 3 on a viaduct, 8 under a gallery and 2 cross
real terrain (airport - Machico). **No open seam crossing** (v2: Machico west, São Lourenço spur).
A crossing counts as covered when a tunnel, viaduct or gallery lies within 200 m of it. At three
core edges the road itself is at grade (Machico west 86 m after the portal, airport west, São
Lourenço spur); the edge step there is at most 4 m. The 8 seam galleries have -0.9 to 2.7 m cover,
so they are roofed at-grade sections, not bored.
Mountain roads cross 8 seams in the open, by design.

Ring, clockwise from Funchal: VR1 Funchal (real) - Socorridos - Estreito - Cabo Girão (real) -
Quinta Grande - Ribeira Brava (junction on the west flank of the gorge, 260 m) - Ponta do Sol /
Calheta - Achadas da Cruz (along the west cliffs) - Porto Moniz - Seixal - São Vicente (real VE2/VE1)
- São Jorge - Santana (real VE1) - Faial - Porto da Cruz - Machico (real VR1) - airport (real VR1) -
Santa Cruz / Caniço - Garajau (real VR1) - Funchal. Spurs: VE1 Caniçal and ER214 to Ponta de São
Lourenço (the tip is a walk), VE1 Penha de Águia (real), VE4 Encumeada (cross-island). No loops:
Cabo Girão moved 1.8 km from Câmara and the airport group 1.2 km further east, so all ring grades
fit 6 % between real road heights.

**Mountain roads** (scooter): ER103 Funchal - Monte (real), ER103/ER202 Monte - Poiso - Arieiro;
ER104 up the Ribeira Brava gorge to the Encumeada pass (1054 m in the collage, real 1007 m) and
ER110 on to Paul da Serra; ER105 Paul - Rabaçal; Prazeres - Rabaçal from the south-west ring.
Driven length is at least rise / 12 % (hairpins in the bake).

## Fast travel

21 stations (blue): Funchal cable car (lower and Monte station, real); airport terminal; both
portals of the longest bore (over 500 m) on each named link: Estreito, Quinta Grande, Calheta,
Achadas da Cruz, Seixal, São Jorge, Porto da Cruz, Caniço, Encumeada. Candidates: Garajau cable
car (now inside a patch), Rocha do Navio (top station inside Santana), Rancho and Fajã dos Padres.

## Travel times

Scooter 16 m/s from the Funchal VR1 junction (centre), on the network; access from the nearest open
road point 1.4 x straight, at least rise / 12 %. 16 m/s everywhere (hairpins and towns included),
so the times are lower bounds.

| From Funchal to | Crow km | Route km | expressway / mountain / town / access km | Scooter 16 m/s |
|---|---|---|---|---|
| Câmara de Lobos | 4.0 | 6.0 | 4.6 / - / - / 1.4 | 6.3 min |
| Cabo Girão | 7.0 | 8.9 | 8.3 / - / - / 0.6 | 9.3 min |
| Airport | 7.9 | 12.7 | 12.3 / - / - / 0.3 | 13.2 min |
| Pico do Arieiro | 4.3 | 14.7 | - / 9.6 / 4.5 / 0.6 | 15.3 min |
| Machico | 9.3 | 16.1 | 15.0 / - / - / 1.1 | 16.7 min |
| Penha de Águia | 7.7 | 20.7 | 19.5 / - / - / 1.2 | 21.6 min |
| Ponta do Pargo | 17.1 | 21.4 | 18.7 / 0.1 / - / 2.6 | 22.3 min |
| São Vicente | 9.9 | 23.0 | 20.4 / 0.2 / 1.9 / 0.5 | 24.0 min |
| Porto Moniz | 14.3 | 24.7 | 23.9 / 0.1 / - / 0.6 | 25.7 min |
| Ponta de São Lourenço | 15.8 | 24.8 | 21.4 / - / 1.4 / 1.9 | 25.8 min |
| Santana | 7.7 | 24.9 | 24.1 / - / - / 0.8 | 25.9 min |
| Paul da Serra | 8.5 | 26.3 | 12.4 / 12.7 / - / 1.2 | 27.4 min |
| Rabaçal / 25 Fontes | 10.6 | 30.9 | 12.4 / 13.4 / 2.5 / 2.5 | 32.2 min |
| Pico Ruivo | 7.2 | - | Arieiro by road, then PR1 on foot | 15.3 + 22 min |

**Coast ring**: 63.3 km, 63.5 km driven, **66.1 min at 16 m/s**, 48.1 min at 22 m/s.

**PR1 on foot**: the whole real trail, 5.32 km (OSM way geometry; the relation's `distance` tag
says 6.1 km), 1:1 in one patch, summits 2.90 km apart (real).
22 min at 4 m/s game walking speed, 74 min at a real hiking pace of 1.2 m/s; terrain-optimal walk
(Tobler) 3.9 km, 31 min.

## Madeira character

Elongated west-east island, axis ratio 2.30 (real 2.49), major axis tilted 8° toward west-north-west
(real 13°).
Funchal amphitheatre with Arieiro 1.5 km behind its upper edge and the whole PR1 ridge to Ruivo
behind that; Garajau cape and Cristo Rei east of Funchal; airport terrace and Machico bay in the
south-east; the thin São Lourenço peninsula as an eastern finger (8 km from Machico to the tip); Penha de Águia on the
north-east coast; high north coast with Santana, São Vicente and Porto Moniz; Paul da Serra plateau
with Rabaçal at its western rim; the Encumeada pass between plateau and massif with the Ribeira Brava
and São Vicente gorges; Câmara de Lobos and Cabo Girão on the south coast; Ponta do Pargo as the
western point. North up, nothing rotated; the clockwise order of places matches reality.

Distortions: Santana 4.1 km from Ruivo (real 7.7 km); Pargo - Porto Moniz 6.1 km (real 10.6 km);
Paul sits north of Cabo Girão (real 8.7 km west and 11.2 km north); the west coast between Calheta and Ponta do Sol,
Curral das Freiras and Santo da Serra are filler; the two gorges are designed, not real; the Encumeada
pass point lies 47 m higher than real.

## Technology

**Data format** (world format version 1, revision 3, proposal):
- Each patch is a normal world bake (8 m, graded, OSM 1:1) with its own origin in the core centre
  and `placement: {frame: "bay", offset_m, scale_x}`, like `public/world-airport/` today. The bay
  world stays bit-identical. The rim (150 m) is part of the filler.
- `collage.json`: patches `{name, bbox, origin, offset_m, rect_m, rim_m, places, kind}`, fill
  donors, coastline polygon and noise, gorges, seam parameters. `collage.u16`: filler at 16 m,
  encoded like `backdrop.u16`. Objects carry `patch` (null in filler); designed roads
  `generated: true` with per-vertex `tunnel` / `viaduct` / `gallery` flags and road height.
  `locations.json` gets collage x/z plus `real: {lon, lat}`; lon/lat is valid only inside a patch.
- `fast_travel.json`: stations `{name, kind, x, z, pair}`.

**Bake steps** (new `tools/bake/collage.py`): read the layout; bake every patch at 8 m (re-bake the
airport world to its rect); fix summit heights; mask (real coast continued in rims, designed coast);
guided Poisson filler at 16 m against the graded patch edges; coast cap with core relaxation;
gorges; seabed rule; expressway and mountain roads as edited polylines with the prototype profile,
tunnel chains and seam galleries, then `grade.py` (hairpins for mountain roads); landcover in the
filler by the existing rules; write the files.

**Client changes:** one terrain interface (`heightAt`, `isWalkable`, shore) that dispatches over the
15 cores, else to the filler grid; piecewise `projection.ts`; one Rapier heightfield per patch plus
one for the filler; tunnels, galleries and viaducts as trimesh colliders; patch worlds load by
distance; fast travel as a teleport between station pairs.

**Budgets:** cores 78.7 km² at 8 m = 1.23 M nodes, 2.5 MB height raw. Filler at 16 m over about
36 x 15 km = 2.1 M nodes, 4.2 MB raw, about 2.4 MB gzip (assumption: v2 ratio).

## Implementation plan

1. Felix answers the open questions; freeze the layout as `data/collage-layout.json` (patches, rims,
   fill donors, coastline, gorges, junctions).
2. Port `compose3.py`, `terrain3.py` and `measure3.py` into `tools/bake/collage.py` with tests:
   land in cores unchanged, bay hash unchanged, no rim overlap, no wall over 50 m at a core edge,
   gap slope ≤ 33°, seabed rule, every place inside its core, no bore over 3 km, no open seam
   crossing on expressways.
3. Bake the patch worlds at 8 m (airport re-bake, summit fix), compose the filler at 16 m, measure
   again.
4. Client: terrain interface and piecewise projection; bay plus airport first, then all patches.
5. Expressway, mountain roads, tunnels, galleries and viaducts as edited polylines; grade;
   colliders, portals, fast travel stations.
6. Blender: gorge walls (Ribeira Brava, São Vicente), the Caniço chain gallery valley, remaining
   single-cell steps (Santana N, São Vicente E, Pargo N, Funchal E), cloud and laurel belt at 800
   to 1600 m; playtest ring, intro drive, PR1 walk.

## Risks

- Size: 209 km² is 27 % above the agreed maximum; the axis ratio drives it (see Result).
- Ring time: 66 min at 16 m/s against the 45 min of the first round.
- Structures: 42 % of the ring is tunnel (27 km in 27 bores), 23 % viaduct. Each bore needs portals,
  interior and lighting.
- Gorges and filler: above 45° on 10 % of the filler (real 6 %), from coast cliffs and gorge walls;
  gorge walls are smooth V profiles until Blender work.
- Heights: Terrarium flattens the summits; the fix is a smooth bump to OSM `ele`.
- Airport: the runway extension on pillars is a structure (`airport.py`), not terrain.
- Seabed is invented (no bathymetry) for boat and pirate ship.
- Coordinates: lon/lat has no meaning in the filler.

## Open questions for Felix

1. Size: keep 209 km² with axis ratio 2.3, go back to about 198 km² (ratio 2.24) with an invented
   Caniço loop, or cut toward 165 km² with a ratio below 2 and steeper seams?
2. Ring: 66 min at 16 m/s (48 min at 22 m/s). Accept, or more fast travel stations?
3. Are the two designed gorges (Ribeira Brava, Ribeira de São Vicente) acceptable as filler
   features?
4. Pico Ruivo by road: extend the summit patch about 0.7 km north-east to include the Achada do
   Teixeira car park (+1.5 km² of core), or Ruivo stays walk-only from Arieiro?
5. Place points: 12 at 25 Fontes (or the Rabaçal house), 8 at the Monte church (or the cable-car
   top station), 1 at the aerodrome centre (or the terminal)?
6. Mountain access: Paul 27 min, Rabaçal 32 min. Fast travel at the Arieiro car park and on Paul
   da Serra?
7. Real cable cars as extra stations: Garajau (inside), Rocha do Navio, Rancho or Fajã dos Padres?
8. Summit heights: Copernicus GLO-30 for the summit patch (licence to check) or the OSM-ele fix?

Prototype scripts live in the session scratch, not in the repo: `collage-v3/compose3.py` (layout,
rims, mask, Poisson, cap, gorges), `terrain3.py` (size, shape, slopes, edges, coast),
`measure3.py` (expressway, tunnels, galleries, travel, PR1, stations), `render3.py` (this preview),
`fetch_places.py` and `fetch_sl.py` (OSM place points), `update_locations.py` (coordinates). They
import `collage-v2/compose.py`, `collage-technik/collage.py` and `collage-geo/route.py`. OSM data is
cached in `.cache/overpass`.
