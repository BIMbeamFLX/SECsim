# World collage: compact Madeira from 1:1 patches

Status: layout v2 with a measured prototype (2026-11-21). Nothing in the bake or client is built yet.

![Collage preview](img/world-collage-preview.png)

## Decided by Felix (2026-11-20)

- The whole island is playable but as small as possible while keeping Madeira's character. No
  scaling: cut and splice ("zusammenstutzen").
- Target about 125 km², patches around 1.5 km, coastal ring about 45 min by scooter.
- Funchal bay stays 1:1 and bit-identical. Places 1 and 10 to 21 plus Pico Ruivo and Pico do Arieiro
  are 1:1 patches. Penha de Águia is an extra patch.
- Seams hide behind tunnels, ridges, valleys and cloud.
- A designed VR1-style expressway with tunnels and viaducts is the fast axis. Real roads stay as
  local roads.
- The scooter is enough for the peaks. Fast travel at cable-car and tunnel stations.
- The PR1 ridge walk Arieiro - Ruivo stays, even if shorter.
- The intro flies over the real island and switches to the collage in the banking turn.

## Result in short

| | v1 (2026-11-20) | v2 (this layout) |
|---|---|---|
| Land | 228.7 km², 27.4 x 16.0 km | **136.2 km²**, 19.6 x 12.5 km (18 % of Madeira) |
| 1:1 patches | 11, 140.9 km² rects | 15, 73.5 km² rects, 52.9 km² land |
| Coast ring | 55.6 km, 65 min at 16 m/s (ideal path) | **44.8 km, 47 min** at 16 m/s on the designed expressway |
| PR1 | whole ridge, 3.9 km walk | 3.6 km trail (real 5.3 km), seam in a trail tunnel |
| Patch interiors | 0.0 m | 0.0 m on land in every patch |

136 km² is inside the tolerance (110 to 140) but 9 % above the target. The floor is set by what is
fixed: Funchal's 4.9 km of land north-south, a 1.65 km gap so the slope up to Arieiro stays near
30°, the two summit patches and about 2 km of north slope down to the coast. That makes the island
about 12 km thick in the middle, so it is rounder than the real one (1.6 : 1 instead of 2.6 : 1).

## Patches

Offsets are pure translations in the bay frame (x east, z south, origin lon -16.915 / lat 32.657),
snapped to 25 m. Game rect = real local rect + (dx, dz). Slopes: median inside / median in the
0-600 m seam band around the patch (share of the band above 45°).

| Patch | Places | Real bbox W, S, E, N | Size km | Land km² | dx, dz m | Game rect x / z m | Slope ° |
|---|---|---|---|---|---|---|---|
| funchal_bay | 2-9 | -16.9401, 32.6299, -16.8899, 32.6841 | 4.70 x 6.00 | 22.55 | 0, 0 | -2350..2350 / -3000..3000 | 12.8 / 24.1 (3 %) |
| camara_de_lobos | 10 | -16.9828, 32.6457, -16.9667, 32.6593 | 1.50 x 1.50 | 2.16 | +2100, 0 | -4250..-2750 / -250..1250 | 12.4 / 19.2 (0 %) |
| cabo_girao | 11 | -17.0126, 32.6498, -16.9966, 32.6633 | 1.50 x 1.50 | 1.88 | +3000, 0 | -6150..-4650 / -700..800 | 27.3 / 25.1 (19 %) |
| airport | 1 | -16.7875, 32.6868, -16.7614, 32.7090 | 2.45 x 2.45 | 4.15 | -9200, +4350 | 2750..5200 / -1400..1050 | 12.2 / 18.6 (0 %) |
| machico | 15 | -16.7752, 32.7158, -16.7592, 32.7293 | 1.50 x 1.50 | 2.24 | -9200, +4700 | 3900..5400 / -3300..-1800 | 12.2 / 24.8 (6 %) |
| sao_lourenco | 16 | -16.6984, 32.7257, -16.6536, 32.7529 | 4.20 x 3.00 | 2.09 | -14400, +4200 | 5900..10100 / -6400..-3400 | 12.2 / 17.9 (1 %) |
| penha_de_aguia | - | -16.8483, 32.7732, -16.8323, 32.7868 | 1.50 x 1.50 | 2.23 | -2400, +7500 | 3850..5350 / -6850..-5350 | 21.6 / 18.6 (2 %) |
| santana | 17 | -16.8894, 32.8017, -16.8734, 32.8153 | 1.50 x 1.50 | 2.32 | -1950, +8150 | 450..1950 / -9350..-7850 | 8.3 / 18.6 (11 %) |
| arieiro | 13 | -16.9427, 32.7289, -16.9257, 32.7407 | 1.60 x 1.30 | 2.15 | 0, +3300 | -2600..-1000 / -5950..-4650 | 31.5 / 32.9 (12 %) |
| ruivo | 14 | -16.9502, 32.7515, -16.9331, 32.7633 | 1.60 x 1.30 | 2.15 | 0, +4100 | -3300..-1700 / -7650..-6350 | 35.4 / 39.8 (30 %) |
| sao_vicente | 18 | -17.0553, 32.7990, -17.0393, 32.8126 | 1.50 x 1.50 | 1.96 | +6900, +7550 | -6250..-4750 / -9650..-8150 | 26.8 / 35.7 (20 %) |
| paul_da_serra | 19 | -17.1055, 32.7511, -17.0895, 32.7646 | 1.50 x 1.50 | 2.33 | +12750, +6300 | -5100..-3600 / -5600..-4100 | 2.1 / 19.8 (3 %) |
| rabacal | 12 | -17.1481, 32.7515, -17.1321, 32.7651 | 1.50 x 1.50 | 2.33 | +14850, +6350 | -7000..-5500 / -5600..-4100 | 26.5 / 35.4 (17 %) |
| porto_moniz | 20 | -17.1780, 32.8618, -17.1620, 32.8754 | 1.50 x 1.50 | 0.98 | +16150, +14800 | -8500..-7000 / -9350..-7850 | 21.7 / 21.2 (21 %) |
| ponta_pargo | 21 | -17.2676, 32.8094, -17.2516, 32.8230 | 1.50 x 1.50 | 1.37 | +23300, +13200 | -9750..-8250 / -5150..-3650 | 17.1 / 32.2 (32 %) |

Notes on sizes:
- **Airport**: runway 05/23 (2774 m, from `apps/web/public/world-airport/airport.json`) plus the
  terminal, 250 m margin on every side. The whole runway is inside.
- **São Lourenço**: 4.2 x 3.0 km because the peninsula runs east-south-east; the rect holds the
  peninsula from the neck east of Caniçal to the tip, with the islets. Only 2.1 km² of it is land.
- **Summits**: two patches with the same dx, so the PR1 ridge (x -2.1 to -2.3 km) lines up across
  the seam. Ruivo moves 800 m closer to Arieiro; the cut removes Pico das Torres and four of
  the five PR1 tunnels. Both summits and the start and end of the trail stay 1:1.
- **Santana**: centred on the town; the real cliff coast is about 2.1 km north of the town centre
  (0.9 km beyond the patch; it touches the patch only at the north-east corner), so the coast north
  of the patch is filler.
- **Rabaçal**: the patch holds the Rabaçal house, the trailhead and Lagoa do Rabaçal, but not
  25 Fontes (about 650 m east of the patch) or the Risco waterfall (about 850 m east). Place 12 is
  "Levada (Rabaçal / 25 Fontes)"; a 1.5 km rect about 1.0 km further east holds all three.
- **Penha de Águia**: the 590 m rock and its flanks; Faial and Porto da Cruz lie just outside.

Place positions in game metres (OSM-checked points): airport 3687/115, Câmara de Lobos -3546/934,
Cabo Girão -5416/-22, Arieiro -1279/-5388, Ruivo -2602/-7165, Machico 4773/-2585, São Lourenço
7454/-5299, Penha de Águia 4511/-6042, Santana 1208/-8205, São Vicente -5494/-8514, Paul da Serra
-4337/-4837, Rabaçal -6147/-4883, Porto Moniz -7810/-8603, Pargo -9322/-4152. All inside their patch.

## Seams

Method (prototype, 32 to 45 s for the island at 25 m):

1. Each patch donates its real surroundings, moved with its offset. Two **fill donors** (not 1:1,
   guidance only) bring real coast into gaps: the Seixal coast between Porto Moniz and São Vicente,
   and the São Jorge / Boaventura cliff coast between São Vicente and Santana.
2. Donor weights: softmax over distance to each rect (tau 300 m), distances stretched by smooth
   noise so seams meander.
3. Guided Poisson (red-black SOR, cascade 400 to 25 m): patch rects are fixed, blended donor
   gradients are the guidance.
4. **Designed coastline** (new in v2): a hand-drawn polygon in game coordinates, wiggled by noise
   (±230 m at 900 m, ±90 m at 320 m). More than 250 m from a patch, land outside it is pinned to
   sea; near a patch the patch's real coast rules. Sea anchors from v1 are dropped: they could not
   hold a straight north coast.
5. Filler coast capped at 50°. Seabed by the bake rule (`tools/bake/coast.py`: 0.5 m + 10 % of the
   distance to land, at most 60 m), as in every world bake. Land touching a patch is never removed
   (real islets and rocks stay).

| Slope in degrees | p50 | p90 | p99 | > 45° |
|---|---|---|---|---|
| 1:1 patches | 14.0 | 36.4 | 55.6 | 4.4 % |
| seam band 0-600 m | 26.3 | 46.7 | 56.9 | 11.8 % |
| all filler | 24.7 | 43.3 | 55.1 | 8.3 % |
| real Madeira | 20.5 | 41.0 | 54.8 | 6.0 % |

Over 60°: 0.44 % of land. Mean slope across facing gaps (gap, mean edge heights): Funchal-Arieiro
1650 m, 664 / 1682 m, **31.7°**; Paul-Rabaçal 400 m, 32.7°; São Vicente-Porto Moniz 750 m, 29.6°;
Rabaçal-Pargo 1250 m, 28.9°; Funchal-Câmara 21.7°; Funchal-Machico 19.6°; Câmara-Cabo Girão
13.6°; Funchal-airport 10.4°; Arieiro-Paul 4.9°; Arieiro-Ruivo (ridge) 4.6°; airport-Machico 0.2°.
The seam band is steeper than v1 (p50 25.1°, > 45° 8.2 %) because the gaps are tighter. Steepest
seam bands: Ruivo (30 % above 45°), Pargo (32 %), São Vicente (20 %). These need Blender work
(ridges, gullies, cloud) more than the others.

**Patch interiors** (25 m prototype raster): every land cell in every patch equals the source, max
deviation 0.0 m. All patches except the summits are bit-identical to the Terrarium raster on land;
Arieiro and Ruivo differ only by the intended summit fix, which smooths the Terrarium steps within
600 to 1200 m of each summit and adds a bump to OSM `ele`: 69 % (Arieiro) and 82 % (Ruivo) of
their land cells change by more than 1 m, at most 24 m and 31 m. Sea cells inside patches follow
the bake seabed rule. Highest point 1861 m (Ruivo).

**Seam defects found in review** (25 m prototype, step across the rect edge beyond the natural
step): coast cap and sea pinning act on the filler only, so real cliffs at a patch edge end in a
wall. São Vicente west edge: 535 m step over 500 m, with a filled 0.5 m pit outside; Cabo Girão
west 190 m over 900 m; Rabaçal west 152 m; Ponta do Pargo south 119 m over 575 m. Straight coast
along a rect edge where filler land meets patch sea or the reverse: Porto Moniz east 825 m, Penha
de Águia north 450 m, airport east 250 m. Fix in the composer before the bake.

## Expressway

Design rules (prototype, `measure2.py`):
- Alignment: A* on 50 m cells. Cost prefers contour lines, halves on real OSM expressways inside
  patches, rises by 1.6x for new surface road through 1:1 terrain and by 1.5x near the shore.
  Smoothed (Chaikin), resampled at 25 m.
- Profile: at most 6 % grade (relaxed where real end heights force it: Estreito loop 6.7 %, Penha
  spur 7.7 %), ends at the real road height (for a real road in tunnel, the height of
  the nearest open section). A 28 m dive at every seam crossing, so a seam lies in a tunnel under a
  ridge or on a viaduct over a valley.
- Tunnel where the road is more than 10 m under the terrain, viaduct where it is more than 8 m above
  or over the sea; runs under 60 m merge into their neighbours.
- Inside patches the expressway is the real VR1 / VE1 / VE2 / VE4. No new expressway surface road
  crosses a 1:1 patch except 126 m at the São Lourenço spur end and 50 m in the airport patch; the
  bake replaces both by a tunnel or the real road. The designed mountain roads add 25 to 45 m each
  at their patch entries and cross 6 seams in the open (no tunnels by design).

Network: **coast ring 44.8 km** (22.3 km tunnel, 11.8 km viaduct), 14.7 km of expressway spurs,
19.5 km of mountain roads (line length; driven length with hairpins larger). 30 tunnels, the longest
6.8 km (VE4 Encumeada). Of the 25 seam crossings on expressways, 19 are in a tunnel, 4 on a viaduct,
2 are open (VE1 Porto da Cruz - Machico at Machico's west edge, end of the São Lourenço spur):
both need a ridge in Blender or a short gallery.

Ring, clockwise from Funchal: VR1 Funchal (real) - Socorridos - **Estreito loop** - Cabo Girão
tunnel (real) - Quinta Grande - Ribeira Brava junction - Calheta - Achadas da Cruz tunnels - Porto
Moniz - Seixal - São Vicente (real VE2/VE1) - São Jorge - Santana (real VE1) - Faial - Porto da
Cruz - Machico (real VR1) - **Caniço loop** - Funchal. Spurs: VR1 to the airport terminal (real),
VE1 Caniçal - Ponta de São Lourenço (ends at the peninsula, the tip is a walk), VE1 Penha de Águia
(real), VE4 Ribeira Brava - Encumeada tunnel - São Vicente (cross-island axis).

Two loops exist because real road heights at fixed ends do not fit 6 % over a short gap: VR1 east
drops 227 m from Funchal (294 m) to the airport, VR1 west climbs 140 m from Câmara to Cabo Girão.
The loops add about 3.6 km, mostly tunnel. Even on the straight line between the junctions the
grade would be 8.7 % (east) and 13.8 % (west).

**Mountain roads** (scooter reaches the peaks): ER103 Funchal - Monte (real), then ER103/ER202
Monte - Poiso - Arieiro (designed, 915 m rise); ER228 Ribeira Brava - Encumeada pass (1360 m in the
collage, real pass 1007 m) and ER110 on to Paul da Serra; ER105 Paul da Serra - Rabaçal (real
inside both patches); ER209 Prazeres - Rabaçal from the west ring. Driven length is at least rise /
12 % (hairpins in the bake; assumption: Madeira's mountain roads are steep).

## Fast travel

Stations (blue on the map): Funchal cable car, lower station and Monte station (real Teleférico do
Funchal, inside the bay); airport terminal; both portals of the longest tunnel on each named link:
Cabo Girão, Achadas da Cruz, Seixal, São Jorge, Porto da Cruz, Caniço, Caniçal, Encumeada. 19
stations. Real cable cars outside the patches (Rocha do Navio at Santana, Rancho and Fajã dos
Padres near Cabo Girão, Achadas da Cruz, Garajau) are candidates. Rocha do Navio's top station is
inside the Santana patch (70 m from its north edge); the bottom station at the shore lies about
340 m east of the patch.

## Travel times

Scooter 16 m/s on the network from the Funchal VR1 junction (centre). Access from the nearest open
road point: 1.4 x straight, at least rise / 12 %. 16 m/s is the scooter's top speed
(`apps/web/src/vehicles/config.ts`) held everywhere, hairpins and town streets included, so the
times are lower bounds, most of all on mountain roads.

| From Funchal to | Crow km | Route km | of it expressway / mountain / access | Scooter 16 m/s |
|---|---|---|---|---|
| Câmara de Lobos | 3.9 | 5.7 | 4.3 / - / 1.4 | 6.0 min |
| Machico | 5.2 | 8.6 | 7.6 / - / 1.0 | 9.0 min |
| Airport | 3.8 | 9.3 | 8.7 / - / 0.6 | 9.6 min |
| Cabo Girão | 5.4 | 9.9 | 8.5 / - / 1.4 | 10.3 min |
| Penha de Águia | 7.1 | 13.3 | 12.0 / - / 1.2 | 13.8 min |
| Pico do Arieiro | 4.9 | 14.1 | 4.5 town + 8.5 mountain / 1.1 | 14.7 min |
| Ponta de São Lourenço | 8.8 | 15.6 | 11.3 / - / 4.3 (walk) | 16.3 min |
| Ponta do Pargo | 9.9 | 16.3 | 12.7 / 1.9 / 1.6 | 16.9 min |
| Santana | 7.7 | 17.1 | 16.4 / - / 0.8 | 17.9 min |
| Porto Moniz | 11.1 | 18.7 | 17.6 / - / 1.1 | 19.4 min |
| São Vicente | 9.6 | 21.0 | 18.7 + 1.8 town / - / 0.5 | 21.9 min |
| Rabaçal | 7.4 | 21.4 | 12.7 / 7.0 / 1.7 | 22.3 min |
| Paul da Serra | 6.0 | 23.6 | 10.7 / 11.8 / 1.1 | 24.5 min |

**Coast ring**: 44.8 km, 45.0 km driven (the Estreito loop is 7 % for 2.3 km), **46.9 min at 16 m/s**,
34.1 min at 22 m/s.

**PR1 on foot**: trail 3.62 km in the game (1:1 pieces in both patches plus a 0.4 km seam link,
real 5.32 km), summits 2.22 km apart (real 2.91 km). 15 min at 4 m/s game walking speed, 50 min at
a real hiking pace of 1.2 m/s; terrain-optimal walk (Tobler) 3.0 km, 24 min.

## Madeira character

Funchal amphitheatre with Arieiro 1.65 km behind its upper edge and Ruivo behind that; Paul da Serra
plateau with Rabaçal at its western rim, Encumeada between plateau and massif; Câmara de Lobos and
Cabo Girão on the south coast; airport terrace and Machico bay in the south-east; the thin São
Lourenço peninsula as the eastern finger; Penha de Águia on the north-east coast between Faial and
Porto da Cruz; straight high north coast with São Vicente and Santana; Porto Moniz in the north-west
corner and Pargo at the western point. North up, nothing rotated, so sun, aspect and wet north / dry
south stay right; the clockwise order of places matches reality.

Distortions: rounder (1.6 : 1 instead of 2.6 : 1); Santana 4.0 km from Ruivo instead of 7.7 km;
Pargo and Porto Moniz 4.7 km apart instead of 10.5 km; the west coast (Calheta, Ribeira Brava, Ponta do Sol),
Curral das Freiras, Pico das Torres and Caniço / Santa Cruz are cut out; Encumeada lies 350 m higher
than real.

## Technology

**Data format** (world format version 1, revision 3, proposal):
- Each patch is a normal world bake (8 m, graded, OSM 1:1) with its own origin in the patch centre
  and `placement: {frame: "bay", offset_m, scale_x}`, like `public/world-airport/` today. The bay
  world stays bit-identical.
- `collage.json`: patches `{name, bbox, origin, offset_m, rect_m, places, kind}`, fill donors, the
  coastline polygon, seam parameters. `collage.u16`: filler at 16 m, encoded like `backdrop.u16`.
  Objects carry `patch` (null in filler); designed roads `generated: true` with per-vertex
  `tunnel` / `viaduct` flags and road height. `locations.json` gets collage x/z plus
  `real: {lon, lat}`; lon/lat is valid only inside a patch.
- `fast_travel.json`: stations `{name, kind, x, z, pair}`.

**Bake steps** (new `tools/bake/collage.py`): read the layout; bake every patch at 8 m (re-bake the
airport world to the new rect); fix summit heights; compose the filler with guided Poisson against
the graded patch edges; designed coastline; seabed rule; expressway and mountain roads as edited
polylines with the profile from the prototype, then `grade.py` (hairpins for mountain roads);
landcover in the filler by the existing rules; write the files.

**Client changes:** one terrain interface (`heightAt`, `isWalkable`, shore) that dispatches over the
15 patch rects, else to the filler grid; piecewise `projection.ts`; one Rapier heightfield per patch
plus one for the filler; tunnels and viaducts as trimesh colliders; patch worlds load by distance;
fast travel as a teleport between station pairs.

**Budgets:** patch rects 73.5 km² at 8 m = 1.15 M nodes, 2.3 MB height raw (half of v1). Filler at
16 m over 21.6 x 14.5 km = 1.22 M nodes, 2.4 MB raw, about 1.4 MB gzip.

## Implementation plan

1. Felix answers the open questions; freeze the layout as `data/collage-layout.json` (patches, fill
   donors, coastline, junctions).
2. Port `compose.py` and `measure2.py` into `tools/bake/collage.py` with tests: land in patches
   unchanged, bay hash unchanged, no overlap, gap slope rule (≤ 33°), seabed rule, every place
   inside its patch, ring time within 45 ± 5 min.
3. Bake the patch worlds at 8 m (airport re-bake, summit fix), compose the filler at 16 m, measure
   again.
4. Client: terrain interface and piecewise projection; bay plus airport first, then all patches.
5. Expressway, mountain roads, tunnels and viaducts as edited polylines; grade; colliders, portals,
   fast travel stations.
6. Blender: seam ridges and gullies (Ruivo, Pargo, São Vicente, the two open seams first), cloud and
   laurel belt at 800 to 1600 m; playtest ring, intro drive, PR1 walk.

## Risks

- Size: 136 km² is above the 125 km² target; going lower makes the Funchal-Arieiro and north seams
  steeper than 30°.
- Seams: seam band median 26.3° against 20.5° on the real island, 11.8 % above 45°. The prototype
  still has walls at four patch edges and straight coast at three (see Seams).
- Place 12: the Rabaçal patch misses 25 Fontes and Risco.
- Structures: half of the ring is tunnel (22 km), a quarter viaduct (12 km). Tunnels are cheap to
  hide seams but each needs portals, interior and lighting.
- Loops: the Estreito and Caniço loops are invented; the Encumeada pass is 350 m too high.
- Heights: Terrarium flattens the summits; the fix is a smooth bump to OSM `ele`.
- Coordinates: `data/locations.json` still has estimates; lon/lat has no meaning in the filler.
- Airport: the runway extension on pillars is a structure (`airport.py`), not terrain.
- Seabed is invented (no bathymetry) for boat and pirate ship.

## Open questions for Felix

1. Size: keep 136 km² (seams near 30°) or cut further toward 125 km² with steeper seams?
2. Summits as two patches with the PR1 seam in a trail tunnel (PR1 3.6 km), or one 2.2 x 3.2 km
   patch with the whole 5.3 km PR1 (+0.4 km north-south, about +3 km² land)?
3. Mountain access: Arieiro 15 min, Paul da Serra 25 min, Rabaçal 22 min by scooter. Fine, or add
   fast travel stations at the Arieiro car park and on Paul da Serra?
4. Real cable cars as extra stations: Rocha do Navio (Santana: top station inside, the bottom station
   needs the patch about 350 m wider), Rancho
   or Fajã dos Padres (Cabo Girão)?
5. Are the invented Estreito and Caniço loops acceptable, or should the airport sit higher / further
   from Funchal (larger island)?
6. Summit heights: Copernicus GLO-30 for the summit patches (licence to check) or the OSM-ele fix?
7. Replace the estimated coordinates in `data/locations.json` with the OSM-checked points?

Prototype scripts live in the session scratch, not in the repo: `collage-v2/compose.py` (layout,
coastline, Poisson), `measure2.py` (measurements, expressway, travel), `render2.py` (this preview),
`fetch_ref.py` and `fetch_pr1.py` (OSM runway, peaks, PR1, cable cars; cached in `.cache/overpass`).
They import `collage-technik/collage.py` and `collage-geo/route.py` from the v1 drafts.
