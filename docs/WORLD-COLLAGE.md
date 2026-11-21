# World collage: compact Madeira from 1:1 patches

Status: layout v4 with a measured prototype (2026-11-21). Nothing in the bake or client is built yet.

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
- The silhouette is elongated like Madeira: west and east pulled apart, the Garajau cape east of
  Funchal added, the west not blunt.
- The summits are one patch with the whole real PR1 ridge Arieiro - Ruivo (about 2.2 x 3.25 km,
  with Pico das Torres and the trail tunnels).
- The estimated coordinates in `data/locations.json` are replaced by OSM-checked points (done, see
  Coordinates).

Third round (2026-11-21):
- v3 came out at 209 km². Trim it to about 165 km² (tolerance 155 to 175 km²) and keep it
  elongated: axis ratio by principal axes at least 2.1 (real Madeira 2.49). Steeper fill slopes are
  accepted.
- Everything else from v3 stays: Funchal bit-identical, places 1 and 10 to 21 plus Penha in cores,
  the whole PR1, 25 Fontes and Risco inside the Rabaçal core, bores at most 3 km and geographically
  plausible, expressway, fast travel.
- v4 also fixes the findings of the v3 cross-check: slope breaks at straight core edges, the
  invented spit east of Porto Moniz, the straight coast at Câmara de Lobos, the Ribeira Brava gorge
  cut into the Paul da Serra plateau edge, and three at-grade core-edge crossings.

## Result in short

| | v3 | v4 (this layout) |
|---|---|---|
| Land | 209.4 km², 34.1 x 12.7 km | **169.2 km²**, 30.0 x 11.9 km (23 % of Madeira) |
| Axis ratio (principal axes) | 2.30 | **2.22** (real Madeira 2.49, same metric) |
| 1:1 patches | 15, 78.7 km² cores, 57.7 km² land | same 15 cores, unchanged |
| Patch interiors | 0.0 m on land, 14 of 15 bit-identical | 0.0 m on land, 14 of 15 bit-identical (summit: intended fix) |
| Slope breaks at core edges (crease rule) | 4700 m, longest run 550 m, 7 cores | **25 m, longest run 25 m** (São Vicente S, real does almost the same) |
| Seam walls (step over 45° beyond the natural step) | longest 50 m | longest 50 m (Funchal E, at the shore) |
| Straight coast outside cores | longest 475 m | longest 475 m (the same real one-cell sliver east of the airport) |
| Filler slope p50 (beyond 600 m) | 21.9° | **29.4°** (accepted: steeper fill) |
| Coast ring | 63.3 km, 66 min at 16 m/s | **60.1 km, 63 min** |
| Longest bore | 2.9 km | **2.8 km** |
| Open seam crossings (expressway) | 0, but 3 at grade within 200 m of a portal | **0, every crossing covered within 50 m** |
| PR1 | 5.32 km, whole and 1:1 | unchanged |

**Size against the target.** 169 km² is inside the tolerance and 4 km² above the target. The rest
would cost the axis ratio or the road rules:
- The middle stays fixed: Funchal's 5.5 km of land north to south, now a 1.1 km gap to the summit
  patch (40° mean, v3 32°), the 3.25 km summit patch and 1.75 to 1.9 km of north slope from 1600 m
  to the coast. That is 11.9 km of thickness.
- The airport group cannot move closer to Garajau: the VR1 climbs 230 m from the airport (27 m) to
  Garajau (257 m) and needs 3.8 km of road at 6 %. It now runs inland over a 4.4 km line.
- Pulling the west tip (Pargo) and the east finger (São Lourenço) further in costs axis ratio
  (each 0.4 km about 1.5 km² and 0.02 to 0.03 of ratio).

Where the 40 km² came from (moves against v3): the north coast patches came south (São Vicente
0.65 km, Porto Moniz 0.85 km and 0.5 km west, Santana 1.2 km, Penha 1.5 km and 1.15 km west), the
summit 0.4 km south (gap 1.5 to 1.1 km), Paul and Rabaçal 0.5 km south and 0.2 km west, Cabo Girão
0.9 km east and 0.65 km north toward Câmara, Garajau 0.2 km north, the airport group 0.5 km and São
Lourenço 1.1 km west, Ponta do Pargo 3.0 km east.
The designed coast was drawn tighter around all of them, so both arms got thinner.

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
it is transition (see Seams). Real rects are the same as in v3; only the offsets changed.

| Patch | Places | Real bbox W, S, E, N | Size km | Land km² | dx, dz m | Game core x / z m | Slope p50 ° |
|---|---|---|---|---|---|---|---|
| funchal_bay | 2-9 | -16.9401, 32.6299, -16.8899, 32.6841 | 4.70 x 6.00 | 22.55 | 0, 0 | -2350..2350 / -3000..3000 | 12.8 |
| camara_de_lobos | 10 | -16.9828, 32.6457, -16.9667, 32.6593 | 1.50 x 1.50 | 2.16 | +1900, -200 | -4450..-2950 / -450..1050 | 12.1 |
| cabo_girao | 11 | -17.0126, 32.6498, -16.9966, 32.6633 | 1.50 x 1.50 | 1.88 | +2300, -1200 | -6850..-5350 / -1900..-400 | 27.0 |
| garajau | - | -16.8595, 32.6353, -16.8435, 32.6489 | 1.50 x 1.50 | 1.83 | -2150, -200 | 3050..4550 / 700..2200 | 13.5 |
| airport | 1 | -16.7875, 32.6868, -16.7614, 32.7090 | 2.45 x 2.45 | 4.15 | -5875, +3225 | 6075..8525 / -2525..-75 | 12.2 |
| machico | 15 | -16.7752, 32.7158, -16.7592, 32.7293 | 1.50 x 1.50 | 2.24 | -5875, +3225 | 7225..8725 / -4775..-3275 | 11.9 |
| sao_lourenco | 16 | -16.6984, 32.7257, -16.6536, 32.7529 | 4.20 x 3.00 | 2.09 | -8200, +3225 | 12100..16300 / -7375..-4375 | 12.3 |
| penha_de_aguia | - | -16.8483, 32.7732, -16.8323, 32.7868 | 1.50 x 1.50 | 2.23 | -2850, +8800 | 3400..4900 / -5550..-4050 | 21.5 |
| santana | 17 | -16.8894, 32.8017, -16.8734, 32.8153 | 1.50 x 1.50 | 2.32 | -1650, +9350 | 750..2250 / -8150..-6650 | 8.2 |
| summit | 13, 14 | -16.9491, 32.7330, -16.9257, 32.7624 | 2.20 x 3.25 | 7.29 | 0, +4300 | -3200..-1000 / -7350..-4100 | 38.0 |
| sao_vicente | 18 | -17.0553, 32.7990, -17.0393, 32.8126 | 1.50 x 1.50 | 1.96 | +6850, +8000 | -6300..-4800 / -9200..-7700 | 26.7 |
| paul_da_serra | 19 | -17.1055, 32.7511, -17.0895, 32.7646 | 1.50 x 1.50 | 2.33 | +9900, +6050 | -7950..-6450 / -5850..-4350 | 2.0 |
| rabacal | 12 | -17.1375, 32.7533, -17.1215, 32.7669 | 1.50 x 1.50 | 2.33 | +10600, +6100 | -10250..-8750 / -6050..-4550 | 27.4 |
| porto_moniz | 20 | -17.1780, 32.8618, -17.1620, 32.8754 | 1.50 x 1.50 | 0.98 | +11700, +15350 | -12950..-11450 / -8800..-7300 | 22.3 |
| ponta_pargo | 21 | -17.2676, 32.8094, -17.2516, 32.8230 | 1.50 x 1.50 | 1.37 | +19100, +12250 | -13950..-12450 / -6100..-4600 | 15.9 |

Notes:
- **Summit**: one patch with the whole PR1 (OSM relation 2235102, 5.32 km, all 5 trail tunnels),
  Pico das Torres (1851 m) and both summits. Arieiro sits 280 m inside the south edge, where ER202
  enters. The Achada do Teixeira car park is about 0.6 to 0.7 km outside the patch.
- **Rabaçal** holds the Rabaçal house, the trailhead, 25 Fontes (137 m inside the north edge) and
  the Risco waterfall (139 m inside the east edge).
- **Airport and Machico** share one offset, so the 750 m between them is real terrain.
- **Porto Moniz** sits 1.7 km north-west of Rabaçal, corner to corner (v3 1.8 km); its real coast now continues
  south-east along the core corner, as on the real island.
- **Ponta do Pargo** is the western point, 1.2 km south of Porto Moniz and 2.2 km west of Rabaçal.

Place positions in game metres: airport 7370/-1401, Câmara de Lobos -3746/734, Cabo Girão
-6084/-1143, Arieiro -1279/-4388, Ruivo -2602/-6966, Machico 8098/-4059, São Lourenço 13512/-6493,
Penha de Águia 4061/-4742, Santana 1508/-7005, São Vicente -5544/-8064, Paul da Serra -7187/-5087,
25 Fontes -9094/-5913, Porto Moniz -12260/-8053, Pargo lighthouse -13522/-5102. All inside their
core (closest: 25 Fontes 137 m from the edge).

## Seams

Method (prototype `compose4.py`, about 100 s for the island at 25 m):

1. **Core and rim.** Each patch is a 1:1 core (Dirichlet, unchanged) and a 150 m rim around it.
2. **Land/sea mask first.** Near a patch the real coastline of that patch continues: signed
   distance to the real coast, blended over 150 to 900 m from the core into the signed distance to
   the designed coastline (polygon with noise, ±260 m at 900 m, ±110 m at 320 m, ±45 m at 130 m).
   New in v4: where the real coasts of two nearby patches disagree (weighted spread of their signed
   distances over 40 to 190 m), the designed coast decides from 75 m outside the cores. This
   removes the straight coast on the partition line between two cores (Câmara - Funchal,
   Funchal - Garajau). Islets near cores stay, other islets go, enclosed sea becomes land.
3. **Guided Poisson with stiff ramps** (new in v4, red-black SOR, cascade 400 to 25 m) on land;
   cores fixed, sea pinned to 0, gorge floors fixed (step 5). Every edge of the solve carries a
   weight w = 1 + 14 (1 - d / W)² within W of a core, with W = 0.3 x (distance to the next core or
   the sea), clipped to 100..450 m. The height correction then starts with almost no slope at the
   core edge and grows over W, so the real slope runs on across the edge instead of breaking.
   Donor weights: softmax over noise-warped distance to each core (tau 300 m). Fill donors (Seixal
   coast, São Jorge cliffs, the latter trimmed to 4 km so it no longer overlaps the São Vicente core)
   guide the north coast gaps.
4. **Coast cap** at 50° on every non-core land cell, relaxed near cores: core edge cells and (new)
   rim cells are sources of the relaxation, so a real cliff top next to a core is never cut into a
   cone; beyond, the excess fades at 35°. The cap uses a smoothed shore distance and a noisy slope
   (±15 %), so capped cliffs are no longer planar chamfer facets. New land below 1 m + 8 % of the
   shore distance is raised to that floor (932 cells, 0.6 km²).
5. **Two designed gorges as floor lines** (new in v4): Ribeira Brava from the south coast west of
   Cabo Girão (4 m) north-east to the Encumeada tunnel south portal (260 m), Ribeira de São Vicente
   from the real valley floor at the São Vicente core (57 m) to the north portal (170 m). The floor
   polylines (meander ±90 m) are Dirichlet cells of the solve, so the walls come from the guided
   solve with donor texture and meet every core through its stiff ramp. The v3 post-solve V carve
   is off; it cut planar walls and broke the Paul da Serra plateau edge. The Ribeira Brava axis
   keeps about 1.3 km from the Paul core and 1.2 km from the Cabo Girão core.
6. Seabed by the bake rule (0.5 m + 10 % of the distance to land, at most 60 m), inside cores too.

**Slopes** (degrees, 25 m raster):

| Zone | p50 | p90 | p99 | > 45° | > 60° |
|---|---|---|---|---|---|
| 1:1 cores | 14.5 | 39.7 | 54.5 | 5.9 % | 0.52 % |
| rims 0-150 m | 16.5 | 41.6 | 59.0 | 7.7 % | 0.87 % |
| seam band 150-600 m | 24.3 | 48.8 | 58.4 | 15.4 % | 0.53 % |
| filler beyond 600 m | 29.4 | 48.2 | 58.1 | 16.4 % | 0.57 % |
| all land | 21.0 | 46.5 | 57.6 | 11.9 % | 0.57 % |
| real Madeira | 20.5 | 41.0 | 54.8 | 6.0 % | 0.42 % |

The filler is clearly steeper than v3 (p50 21.9°) and than the real island: that is the price of
169 km². Rims are gentler than in v3 (p50 16.5° against 20.4°) because of the stiff ramps.

**Patch interiors**: every land cell of every core equals its source, max deviation 0.0 m. All
cores except the summit are bit-identical to the Terrarium raster on land; the summit differs by the
intended summit fix (Ruivo 1861.3 m, Arieiro 1815.9 m). Rims deviate from the real terrain by a
median of 0.6 to 5.8 m (p90 3.6 to 24.2 m).

**Slope breaks at core edges (crease rule, `gp_crease.py`)**: mean slope 0-75 m inside against
0-75 m outside along the edge normal; a cell counts when outside > 40° and outside - inside > 20°
while the real terrain outside does not do the same. Goal: no run over 100 m.

| Patch | v3: total / longest run | v4: total / longest run |
|---|---|---|
| funchal_bay | W 125 / 125 m, N 450 / 150 m | 0 |
| penha_de_aguia | E 200 / 150 m, S 25 / 25 m | 0 |
| summit | W 350 / 350, E 325 / 225, N 400 / 400, S 275 / 250 m | 0 |
| sao_vicente | E 125 / 125 m, S 825 / 550 m | S 25 / 25 m (real: 40° there) |
| paul_da_serra | E 125 / 75, N 75 / 75, S 25 / 25 m | 0 |
| rabacal | W 275 / 150, N 775 / 400, S 200 / 200 m | 0 |
| ponta_pargo | E 50 / 50, S 75 / 25 m | 0 |
| all other cores | 0 | 0 |
| **island** | **4700 m, longest 550 m** | **25 m, longest 25 m** |

Each core edge was also checked by eye in zoom images (core plus 1 km, game against real, see
`gp_zoom/`): the real valleys and ridges run on across the edges.

**Cross-check beyond the edge** (`xv4_moved.py`: the same rule at every offset 0 to 600 m outside
each edge, inland only, real terrain through the patch offset as reference): the stiff ramps move
part of the break outward to the end of the ramp. Inland runs over 100 m: summit S 400 m (275 m
out, the Funchal-summit gap), Cabo Girão N 225 m (375 m out, top of the Ribeira Brava gorge wall),
Ponta do Pargo S 175 m, Penha S 175 m. v3 had 13 such runs, longest 550 m.

**Core edges** (step across the edge beyond the larger natural step, over 25 m per 25 m cell =
wall; coast run = coastline along the edge line): no wall longer than 50 m. Remaining single or
double cells: Funchal E 50 m (55 m excess, z 1.2 km, where core sea meets 50 m high filler land at the shore), São Vicente E 25 m,
Pargo N 25 m. Longest coast run on an edge line 125 m (Penha N, real coast). On the rim line
(150 m out): Cabo Girão E 100 m (90 m excess) at the shore.

**Straight coast**: axis-parallel shore runs over 200 m outside cores: longest 475 m (the real
one-cell shore sliver 50 m east of the airport core, as in v3), then 425 m (north coast east of
Penha, 775 m from a core) and 375 m (north of Santana); 25.5 runs per 100 km of shore. Real Madeira
on the same raster: 19.5 per 100 km, longest 550 m. This rule misses diagonal lines and lines with
one-cell steps. Orientation-free cross-check (`xv4_check.py`: shore cells within 300 m lie on a line,
std under 8 m): about 1.0 km on the south-west coast east of Pargo (x -12.4, z -4.1 km), about
0.75 km north of Santana and on the south shore of the Pargo - Porto Moniz bay, about 0.65 km on
the Caniçal neck; 6.0 straight pieces per 100 km of shore against 2.1 on real Madeira (real longest
about 0.6 km).

**v3 findings, fixed:**
- Porto Moniz east: the invented spit with 1 km of straight coast is gone. Porto Moniz moved
  0.85 km south; its real coast continues south-east along the core corner into a small bay, and
  the designed north coast follows the real coast line (z -7.25 to -7.55 km) before it turns east.
- Câmara de Lobos: no coast on the extended east edge line; the coast between Câmara and Funchal is
  now a curved headland (longest straight piece 225 m, about 200 m off the edge line).
- Paul da Serra south-east: no gorge cut at the plateau edge (Paul crease 0 m on all sides).
- At-grade core-edge crossings Machico west, airport west and São Lourenço spur: each now has a
  seam gallery (see Expressway).

**Gaps between facing cores** (mean edge heights): Funchal-summit 1100 m, **40.4°** (v3 1500 m,
32°); Santana-summit 1750 m, 27.2°; Cabo Girão-Paul 2450 m, 20.5°; Rabaçal-Pargo 2200 m, 18.8°;
Funchal-Câmara 600 m, 16.1°; Porto Moniz-Pargo 1200 m, 14.5°; Funchal-Garajau 700 m, 11.2°;
Paul-Rabaçal 800 m, 9.8°; airport-Machico 750 m, real.

The Funchal-summit gap is not an even 40° slope. The stiff ramps leave flatter strips (7 to 27°) next
to both cores and put the drop into one south-facing wall above Funchal: about 1.9 x 0.55 km, 50°
mean (55 to 60° in the middle), about 850 m high (v3 gap: p50 36°, p90 45°). No 0.55 x 1.9 km window on real
Madeira is steeper than 46° mean. Walls (`gp_walls.py`, inland runs of > 45° steps over 80 m) in the
filler: 15.1 per km² (v3 9.1, real 7.6), highest 892 m (real 663 m).

## Expressway

Design rules (prototype `measure4.py`):
- Alignment: A* on 50 m cells (contour lines preferred, real main roads inside patches at half
  cost, new surface road through 1:1 terrain at 2.5x, shore at 1.5x), via points where a link must
  run along a coast or up a valley, Chaikin-smoothed, 25 m samples. Real links inside a patch
  follow the OSM road and take its tunnels and bridges.
- Profile: at most 6 % between real road heights, a 28 m dive at every seam. Measured: at most
  6.4 % over any 100 m on every expressway (single 25 m samples up to 8 % are resampling noise).
  Tunnel where the road is more than 10 m under the terrain, viaduct where more than 8 m above or
  over sea.
- **Tunnels at most 3 km per bore**: a longer bore is split at the point of least cover into a
  chain with 100 m galleries.
- **Seam cover** (stricter in v4): a seam crossing counts as covered only when a tunnel, viaduct or
  gallery spans it within 50 m (v3: anything within 200 m). Otherwise it gets a 120 m
  cut-and-cover gallery.
- The VE4 runs **east of Paul da Serra**: up the Ribeira Brava gorge, under the Encumeada pass
  between Paul and the summit massif, down the Ribeira de São Vicente gorge.

Network: **coast ring 60.1 km** (22.6 km tunnel = 38 %, 18.7 km viaduct = 31 %, 0.7 km gallery,
17.5 km real road inside patches), 12.6 km of spurs, 23.2 km of mountain roads (line length). 26
designed bores, the longest 2.77 km; none above 3 km. Chain galleries: 2 (cover 23 m on VR1
Santa Cruz - Caniço, 18 m on VE4). They stay under rock and do not daylight, so the enclosed
length is 3.25 km on VR1 Santa Cruz - Caniço (seam gallery, 2.77 km bore, chain gallery, 0.33 km
bore) and 3.05 km on VE4. Two bores have short open spots where the road runs above the terrain:
Achadas da Cruz 25 m at up to 38 m, Seixal 50 m at up to 18 m. Viaducts: 8.9 km stand more than
100 m above the ground, the highest on VE1 Faial (up to 300 m, 2.8 km over 100 m); 1 km of the
south-west expressway runs up to 200 m above the sea. Seam crossings on expressways: 8 in a tunnel, 4 on a viaduct,
13 under a gallery, 2 on real terrain (airport - Machico), **none open**. The 13 seam galleries
have -1 to 11 m cover, so they are roofed at-grade sections, not bores; among them Machico west
(VE1 Porto da Cruz - Machico), airport west (VR1 Santa Cruz - Caniço) and the São Lourenço spur
(ER214), the three v3 at-grade crossings. Mountain roads cross 8 seams in the open, by design.

Ring, clockwise from Funchal: VR1 Funchal (real) - Socorridos - Estreito (inland S-curve) - Cabo
Girão (real) - Quinta Grande - Ribeira Brava (junction on the west flank of the gorge mouth, 320 m)
- Ponta do Sol / Calheta (along the south-west cliffs) - Ponta do Pargo junction (130 m) - Achadas
da Cruz (bore east of Pargo, then the bay between Pargo and Porto Moniz) - Porto Moniz - Seixal
(along the north cliffs) - São Vicente (real VE2/VE1) - São Jorge (along the north cliffs) -
Santana (real VE1) - Faial - Porto da Cruz - Machico (real VR1) - airport (real VR1) - Santa Cruz /
Caniço (inland over the hillside) - Garajau (real VR1) - Funchal. Spurs: VE1 Caniçal and ER214 to
Ponta de São Lourenço (the tip is a walk), VE1 Penha de Águia (real), VE4 Encumeada (cross-island).

**Mountain roads** (scooter): ER103 Funchal - Monte (real), ER103/ER202 Monte - Poiso - Arieiro
(5.4 km); ER104 up the Ribeira Brava gorge to the Encumeada pass (6.2 km; pass point 686 m in the
collage, real 1007 m) and ER110 on to Paul da Serra (3.2 km); ER105 Paul - Rabaçal (2.1 km);
Prazeres - Rabaçal from the Pargo junction (6.2 km). Driven length is at least rise / 12 %
(hairpins in the bake).

## Fast travel

21 stations: Funchal cable car (lower and Monte station, real); airport terminal; both portals of
the longest bore (over 500 m) on each named link: Estreito, Calheta, Achadas da Cruz, Seixal, São
Jorge, Porto da Cruz, Caniço, Caniçal, Encumeada. Against v3: Quinta Grande dropped (its bore is now
under 500 m), Caniçal added. Candidates: Garajau cable car (inside a patch), Rocha do Navio (top
station inside Santana), Rancho and Fajã dos Padres.

## Travel times

Scooter 16 m/s from the Funchal VR1 junction (centre), on the network; access from the nearest open
road point 1.4 x straight, at least rise / 12 %. 16 m/s everywhere (hairpins and towns included),
so the times are lower bounds.

| From Funchal to | Crow km | Route km | expressway / mountain / town / access km | Scooter 16 m/s |
|---|---|---|---|---|
| Câmara de Lobos | 4.0 | 6.0 | 4.6 / - / - / 1.4 | 6.2 min |
| Cabo Girão | 6.1 | 8.9 | 8.3 / - / - / 0.6 | 9.2 min |
| Airport | 7.4 | 12.6 | 12.3 / - / - / 0.3 | 13.1 min |
| Pico do Arieiro | 4.0 | 14.5 | - / 9.4 / 4.5 / 0.6 | 15.1 min |
| Machico | 8.8 | 16.0 | 15.0 / - / - / 1.1 | 16.7 min |
| Ponta do Pargo | 14.2 | 19.9 | 17.0 / 1.7 / - / 1.2 | 20.7 min |
| Penha de Águia | 5.8 | 21.2 | 19.9 / - / - / 1.2 | 22.0 min |
| São Vicente | 9.2 | 21.5 | 19.2 / - / 1.9 / 0.5 | 22.4 min |
| Porto Moniz | 14.3 | 21.7 | 20.4 / - / - / 1.3 | 22.6 min |
| Ponta de São Lourenço | 14.8 | 23.9 | 20.6 / - / 1.4 / 1.9 | 24.9 min |
| Santana | 6.5 | 25.1 | 24.4 / - / - / 0.8 | 26.2 min |
| Paul da Serra | 8.4 | 26.8 | 10.7 / 14.9 / - / 1.2 | 27.9 min |
| Rabaçal / 25 Fontes | 10.5 | 31.5 | 10.7 / 15.7 / 2.5 / 2.5 | 32.8 min |
| Pico Ruivo | 6.8 | - | Arieiro by road, then PR1 on foot | 15.1 + 22 min |

**Coast ring**: 60.1 km, 60.2 km driven, **62.7 min at 16 m/s**, 45.6 min at 22 m/s.

**PR1 on foot**: unchanged, the whole real trail, 5.32 km, 1:1 in one patch, summits 2.90 km
apart (real). 22 min at 4 m/s game walking speed, 74 min at a real hiking pace of 1.2 m/s;
terrain-optimal walk (Tobler) 3.9 km, 31 min.

## Madeira character

Elongated west-east island, axis ratio 2.22 (real 2.49), major axis tilted 8.5° toward
west-north-west (real 13°). Funchal amphitheatre with Arieiro 1.4 km behind its upper edge and the
whole PR1 ridge to Ruivo behind that; Garajau cape and Cristo Rei east of Funchal; airport terrace
and Machico bay in the south-east; the thin São Lourenço peninsula as an eastern finger (8 km from
Machico to the tip); Penha de Águia on the north-east coast; high north coast with Santana, São
Vicente and Porto Moniz; Paul da Serra plateau with Rabaçal at its western rim; the Encumeada pass
between plateau and massif with the Ribeira Brava and São Vicente gorges; Câmara de Lobos and Cabo
Girão on the south coast; Ponta do Pargo as the western point. North up, nothing rotated; the
clockwise order of places matches reality.

Distortions: Santana 4.1 km from Ruivo (real 7.7 km); Pargo - Porto Moniz 3.2 km (real 10.6 km);
Paul sits 3.9 km north and 1.1 km west of Cabo Girão (real 8.7 km west and 11.2 km north); the south-west coast
between Ribeira Brava and Pargo, Curral das Freiras and Santo da Serra are filler; the two gorges
are designed, not real; the Encumeada pass point lies 320 m lower than real (686 m against
1007 m); the slopes between the cores are steeper than on the real island.

## Technology

**Data format** (world format version 1, revision 4, proposal):
- Each patch is a normal world bake (8 m, graded, OSM 1:1) with its own origin in the core centre
  and `placement: {frame: "bay", offset_m, scale_x}`, like `public/world-airport/` today. The bay
  world stays bit-identical. The rim (150 m) is part of the filler.
- `collage.json`: patches `{name, bbox, origin, offset_m, rect_m, rim_m, places, kind}`, fill
  donors, coastline polygon and noise, gorge floor lines, seam parameters (stiff ramp K, fraction,
  clip; conflict thresholds; cap noise). `collage.u16`: filler at 16 m, encoded like
  `backdrop.u16`. Objects carry `patch` (null in filler); designed roads `generated: true` with
  per-vertex `tunnel` / `viaduct` / `gallery` flags and road height. `locations.json` gets collage
  x/z plus `real: {lon, lat}`; lon/lat is valid only inside a patch.
- `fast_travel.json`: stations `{name, kind, x, z, pair}`.

**Bake steps** (new `tools/bake/collage.py`): read the layout; bake every patch at 8 m (re-bake the
airport world to its rect); fix summit heights; mask (real coast continued in rims, designed coast,
designed coast where real coasts conflict); guided Poisson with stiff ramps and gorge floor lines
at 16 m against the graded patch edges; coast cap with core and rim relaxation; seabed rule;
expressway and mountain roads as edited polylines with the prototype profile, tunnel chains and
seam galleries, then `grade.py` (hairpins for mountain roads); landcover in the filler by the
existing rules; write the files.

**Client changes:** one terrain interface (`heightAt`, `isWalkable`, shore) that dispatches over the
15 cores, else to the filler grid; piecewise `projection.ts`; one Rapier heightfield per patch plus
one for the filler; tunnels, galleries and viaducts as trimesh colliders; patch worlds load by
distance; fast travel as a teleport between station pairs.

**Budgets:** cores 78.7 km² at 8 m = 1.23 M nodes, 2.5 MB height raw. Filler at 16 m over about
32 x 14 km = 1.75 M nodes, 3.5 MB raw, about 2 MB gzip (assumption: v2 ratio).

## Implementation plan

1. Felix answers the open questions; freeze the layout as `data/collage-layout.json` (patches, rims,
   fill donors, coastline, gorge floor lines, junctions, via points).
2. Port `compose4.py`, `terrain4.py` and `measure4.py` into `tools/bake/collage.py` with tests:
   land in cores unchanged, bay hash unchanged, no rim overlap, no wall over 50 m at a core edge,
   no crease run over 100 m at a core edge, seabed rule, every place inside its core, no bore over
   3 km, every expressway seam crossing covered within 50 m, expressway grade at most 6.5 % over
   100 m.
3. Bake the patch worlds at 8 m (airport re-bake, summit fix), compose the filler at 16 m, measure
   again.
4. Client: terrain interface and piecewise projection; bay plus airport first, then all patches.
5. Expressway, mountain roads, tunnels, galleries and viaducts as edited polylines; grade;
   colliders, portals, fast travel stations.
6. Blender: texture for the smooth filler flanks (Encumeada, Caniçal neck), gorge detail, the two
   chain gallery spots, remaining single-cell steps (Funchal E, São Vicente E, Pargo N), cloud and
   laurel belt at 800 to 1600 m; playtest ring, intro drive, PR1 walk.

## Risks

- Steep filler: p50 29° beyond 600 m from a core (real 20.5°), 16 % above 45° (real 6 %), twice
  the wall density of real Madeira. The Funchal-summit gap is 40° on average but one 50 to 60°
  wall above Funchal. Creases now sit 150 to 400 m outside some edges (summit S, Cabo Girão N).
  Walkable with sprint and gecko mode, but less room for free walking than v3.
- Structures beyond the 3 km rule: the two chain galleries stay under rock (enclosed 3.25 and
  3.05 km); 8.9 km of viaduct stand over 100 m high (VE1 Faial up to 300 m).
- Ring time: 63 min at 16 m/s against the 45 min of the first round.
- Structures: 38 % of the ring is tunnel (22.6 km in 26 bores), 31 % viaduct (mostly cliff roads
  along the north and south-west coasts). Each bore needs portals, interior and lighting.
- Smooth filler: where no donor gives texture (Encumeada flanks east of Paul, Caniçal neck) the
  solve is smooth; the gorge floor lines leave a few single steep cells at their ends.
- Heights: Terrarium flattens the summits; the fix is a smooth bump to OSM `ele`.
- Airport: the runway extension on pillars is a structure (`airport.py`), not terrain.
- Seabed is invented (no bathymetry) for boat and pirate ship.
- Coordinates: lon/lat has no meaning in the filler.

## Open questions for Felix

1. Size: accept 169 km² (inside the tolerance, 4 km² above the target), or trim on toward 165 km²
   by pulling Pargo and São Lourenço in (axis ratio about 2.17)?
2. Steep middle: the 1.1 km gap between Funchal and the summit patch averages 40° but is one
   50 to 60° wall about 850 m high above Funchal (see Gaps). Accept, or give 0.2 km back (+about
   1.5 km²)?
3. Ring: 63 min at 16 m/s (46 min at 22 m/s). Accept, or more fast travel stations?
4. Are the two designed gorges (Ribeira Brava, Ribeira de São Vicente) and an Encumeada pass at
   686 m (real 1007 m) acceptable?
5. Pico Ruivo by road: extend the summit patch about 0.7 km north-east to include the Achada do
   Teixeira car park (+1.5 km² of core), or Ruivo stays walk-only from Arieiro?
6. Place points: 12 at 25 Fontes (or the Rabaçal house), 8 at the Monte church (or the cable-car
   top station), 1 at the aerodrome centre (or the terminal)?
7. Mountain access: Paul 28 min, Rabaçal 33 min. Fast travel at the Arieiro car park and on Paul
   da Serra?
8. Real cable cars as extra stations: Garajau (inside), Rocha do Navio, Rancho or Fajã dos Padres?
9. Summit heights: Copernicus GLO-30 for the summit patch (licence to check) or the OSM-ele fix?

Prototype scripts live in the session scratch, not in the repo: `collage-v4/layout4.py` (patches,
fill donors, coastline, gorges), `compose4.py` (mask, stiff-ramp Poisson, gorge floor lines, cap),
`terrain4.py` (size, shape, slopes, edges, creases, coast), `crease4.py` (crease rule per core
edge), `measure4.py` (expressway, tunnels, galleries, travel, PR1, stations), `render4.py` (this
preview), `gp_zoom.py` (zoom images per core), `run_all.sh` (whole pipeline). Cross-check:
`xv4_check.py` (shape, cores, places, PR1, creases, straight coast, bores, grade, seams),
`xv4_moved.py` (creases 0 to 600 m outside the edges), `xv4_zoom.py` (slope zooms, `xv_zoom/`). They import
`collage-v3/compose.py` helpers (copied), `collage-technik/collage.py` and `collage-geo/route.py`.
OSM data is cached in `.cache/overpass`.
