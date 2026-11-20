# World collage: compact Madeira from 1:1 patches

Status: proposal with a measured prototype (2026-11-20). Nothing in the bake or client is built yet.

![Collage preview](img/world-collage-preview.png)

## Goal

Felix's decision: the whole island is playable but as small as possible while keeping Madeira's
character. No scaling. Cut and splice ("zusammenstutzen"): Funchal bay stays exactly as today,
the airport and every mission place 10 to 21 keep a 1:1 patch of real terrain, the land in between
is cut out and the patches move closer. The highest mountains (Pico Ruivo 1862 m, Pico do Arieiro
1818 m) stand directly behind Funchal. Seams hide behind ridges, valleys and tunnels, as on
Madeira's real expressways.

## Basis

Three drafts were judged by three reviewers (character, playability, technology). The
geography-faithful layout and the technical draft tied at 20 points; the compact playability draft
scored 17. This synthesis uses the **geography-faithful layout as backbone** (strongest Madeira
picture, whole PR1 ridge, large Paul da Serra plateau) and grafts on:

guided-Poisson seams (technical draft) with meandering seams and ragged coast (geography draft);
the bake seabed rule and 50° filler cliffs instead of invented deep walls; summits at OSM `ele`
(all drafts ended at 1832 m); tighter gaps south and east (bay to airport 0.88 km, to Câmara de
Lobos 0.93 km); Pargo moved east and grown 300 m so the village is inside; Penha de Águia as an
**optional** extra patch (needs Felix's yes); two sea anchors that pull the filler coast in; each
patch as its own standard world with `placement.offset_m`, like `public/world-airport/`.

## Patches

All offsets are pure translations in the bay frame (x east, z south, origin lon -16.915 /
lat 32.657). Game rect = real local rect + (dx, dz), snapped to 25 m in the prototype.

| Patch | Places | Real bbox W, S, E, N | Size km | dx, dz m | Game rect x / z m |
|---|---|---|---|---|---|
| funchal_bay | 2-9 | -16.940, 32.630, -16.890, 32.684 | 4.70 x 6.00 | 0, 0 | -2350..2350 / -3000..3000 |
| camara_girao | 10, 11 | -17.013, 32.637, -16.966, 32.664 | 4.42 x 3.00 | +1500, 0 | -7700..-3275 / -775..2225 |
| peaks | 13, 14 | -16.952, 32.727, -16.918, 32.766 | 3.20 x 4.35 | 0, +2950 | -3475..-275 / -9125..-4775 |
| airport_machico | 1, 15 | -16.795, 32.680, -16.752, 32.724 | 4.08 x 4.90 | -8000, +3000 | 3225..7300 / -4425..475 |
| sao_lourenco | 16 | -16.712, 32.730, -16.660, 32.756 | 4.88 x 2.90 | -10900, +3000 | 8125..13000 / -7950..-5050 |
| penha_de_aguia (optional) | - | -16.848, 32.768, -16.824, 32.790 | 2.27 x 2.48 | -1800, +5000 | 4475..6750 / -9725..-7250 |
| santana | 17 | -16.898, 32.794, -16.866, 32.818 | 3.02 x 2.70 | -700, +5600 | 875..3900 / -12225..-9525 |
| sao_vicente | 18 | -17.066, 32.786, -17.032, 32.810 | 3.23 x 2.67 | +6000, +5690 | -8175..-4950 / -11235..-8560 |
| paul_rabacal | 12, 19 | -17.143, 32.731, -17.095, 32.768 | 4.53 x 4.10 | +12200, +5900 | -9175..-4650 / -6375..-2275 |
| porto_moniz | 20 | -17.183, 32.856, -17.156, 32.874 | 2.55 x 2.00 | +12900, +11500 | -12225..-9675 / -12500..-10500 |
| ponta_pargo | 21 | -17.273, 32.804, -17.247, 32.823 | 2.48 x 2.12 | +19900, +10250 | -13675..-11200 / -8125..-6000 |

Place positions in game metres (OSM-checked points where available): airport 4887/-1235,
Câmara de Lobos -4146/934, Cabo Girão -6916/-22, Arieiro -1279/-5738, Ruivo -2602/-8315,
Machico 5973/-4285, São Lourenço 10954/-6499, Santana 2458/-10755, São Vicente -6394/-10374,
Rabaçal -8797/-5333, Paul da Serra -4887/-5237, Porto Moniz -11060/-11903, Pargo -12722/-7102.

## Island size (measured, 25 m prototype grid)

Land 228.7 km², 27.4 x 16.0 km, 31 % of real Madeira in the same raster (747.7 km²): 102.4 km² inside
1:1 patches, 126.3 km² filler. Patch interiors change by 0.0 m. Highest point 1861 m: Terrarium z13
tops out near 1830 m at Ruivo; after smoothing its step bands (within 600 m) 1818 m at Ruivo and
1791 m at Arieiro, both lifted to OSM `ele` with a 140 m Gaussian (1861 m, 1816 m).

## Seams

Method (prototype, 33 s for the whole island at 25 m):

1. Each patch donates its real surroundings, moved with its offset; two sea anchors donate open sea.
2. Donor weights: softmax over distance to each rect (tau 300 m), distances stretched by smooth
   noise (±45 %, wavelengths 3 and 1.1 km) so seams meander.
3. Guided Poisson (red-black SOR, cascade 400 to 25 m): patch rects are fixed boundary values, the
   blended donor gradients are the guidance, so valleys and ridges continue across seams.
4. Filler is sea where the donor land share is below 0.25 (plus noise along seams for a ragged
   coast). Filler coast capped at 50° (2.0 km² lowered). Seabed by the bake rule everywhere.

| Slope in degrees | p50 | p90 | p99 | > 45° |
|---|---|---|---|---|
| 1:1 patches | 16.4 | 40.8 | 56.3 | 6.7 % |
| seam band 0-600 m | 25.1 | 43.4 | 56.7 | 8.2 % |
| all filler | 24.3 | 42.0 | 56.0 | 7.1 % |
| real Madeira | 20.5 | 41.0 | 54.7 | 6.0 % |

Over 60°: 0.5 % of land; cells with |Laplacian| > 100 m: 148. Mean slope across facing gaps:
Funchal-Câmara 8.7°, Funchal-airport 17.7°, Funchal-peaks 28.4° (1.78 km gap, 960 m height
difference), peaks-São Vicente 37.9° (steepest), peaks-Paul 11.2°, São Vicente-Paul 20.8°,
Paul-Pargo 17.3°. Layout rule: gap ≥ Δh / tan 30°, for a main road ≥ Δh / 0.08.
Still visible in the preview: a straight coast west of São Vicente, the straight east edge of the
Paul da Serra plateau, a slope kink at the airport patch's west edge. Hiding: ridges or ribeiras
along each seam (Blender, baked back as height delta), tunnel portals where roads cross, a cloud and
laurel belt at 800 to 1600 m over the mountain seams.

## Roads and tunnels

Real OSM roads (motorway to tertiary) are clipped to each patch and moved with it: 249.5 km.
Designed connections (A* on 50 m with grade penalty, straight tunnels through spurs, sketch only):
12 links, 72.5 km, 12.5 km tunnel. Ring: VR1 west (Socorridos), VR1 east (Caniço), VE3/ER101
south-west, ER101 west, Ribeira da Janela, north coast (São Jorge, Seixal), Faial, Porto da Cruz,
VE1 Caniçal. Spurs: Poiso to Arieiro, Encumeada to Paul (from São Vicente and Ribeira Brava).
Some A* sections still exceed 20 % (up to 59 %); they become tunnel, gallery or bridge by rule.
On real OSM roads plus these links the ring is 105.7 km, 110 min at 16 m/s: town roads inside the
patches are slow. The game needs a **designed VR1-style expressway** as the fast axis.

## Travel times

Expressway model: terrain-optimal scooter path on 50 m cells, 16 m/s up to 10 % grade, slower to
20 %, steeper only as tunnel or viaduct at 1.3x cost; walking 4 m/s with Tobler's slope factor.
Last column: real OSM roads plus sketched links.

| From Funchal (coworking) to | Crow km | Expressway km | Scooter 16 m/s | On foot | OSM roads |
|---|---|---|---|---|---|
| Airport | 5.1 | 5.5 | 5.9 min | 25 min | 7.1 min |
| Câmara de Lobos | 4.3 | 4.5 | 5.1 min | 24 min | 12.1 min |
| Cabo Girão | 7.1 | 7.4 | 8.7 min | 50 min | 12.5 min |
| Pico do Arieiro | 6.6 | 7.1 | 8.5 min | 77 min | 17.4 min |
| Pico Ruivo (Arieiro + PR1 on foot) | 9.5 | - | 8.5 + 31 min | 104 min | - |
| Paul da Serra | 7.8 | 8.1 | 9.5 min | 71 min | 23.8 min |
| Machico | 7.6 | 8.2 | 9.2 min | 43 min | 12.4 min |
| Rabaçal | 10.8 | 11.5 | 12.9 min | 80 min | 28.6 min |
| Santana | 11.7 | 12.4 | 14.4 min | 74 min | 25.7 min |
| São Vicente | 12.9 | 13.8 | 16.3 min | 114 min | 41.7 min |
| Ponta de São Lourenço | 13.0 | 14.8 | 17.0 min | 84 min | 19.5 min |
| Ponta do Pargo | 15.1 | 16.1 | 18.4 min | 96 min | 22.5 min |
| Porto Moniz | 16.9 | 17.3 | 20.4 min | 127 min | 33.3 min |

Airport-Machico 3.8 min, Paul-Rabaçal 4.5 min, Santana-Ruivo 7.1 min, PR1 Arieiro-Ruivo on foot
3.9 km / 31 min. Coast ring (Funchal, Câmara, Cabo Girão, Pargo, Moniz, São Vicente, Santana,
Machico, airport): 55.6 km, 64.8 min at 16 m/s, 47 min at 22 m/s, 15.3 km tunnel or viaduct.
Longest legs: Cabo Girão-Pargo 9.7 km / 11.3 min, São Vicente-Santana 9.2 km / 11.1 min.

## Madeira character

Funchal amphitheatre with the massif (whole PR1 ridge 1:1) right behind it; Paul da Serra as flat
plateau in the west with Rabaçal at its rim and an Encumeada-like valley to the massif; Câmara de
Lobos and Cabo Girão in one piece; airport terrace and Machico bay in the south-east, the thin
São Lourenço peninsula as eastern tip; north coast with São Vicente valley and Santana plateau;
Porto Moniz north-west corner, Pargo lighthouse western point. North up, nothing rotated, so sun,
aspect and wet north / dry south stay right; the clockwise order of places matches reality.
Distortions: rounder (1.7 : 1 instead of 2.6 : 1); Santana 5.6 km from Ruivo instead of 7.7 km;
Paul da Serra north-north-east of Cabo Girão instead of north-west, Pargo north-north-west instead
of west-north-west;
the west (Calheta, Ribeira Brava) and Curral das Freiras are cut out.

## Technology

**Data format** (world format version 1, revision 3, proposal):
- Each patch is a normal world bake (8 m, graded, OSM 1:1) with its own origin in the patch centre
  and `placement: {frame: "bay", offset_m, scale_x}`, like `public/world-airport/` today. Own origin
  per patch avoids projection error far from Funchal. The bay world stays bit-identical.
- `collage.json`: patches `{name, bbox, origin, offset_m, rect_m, places, kind}`, seam parameters,
  sea anchors. `collage.u16`: filler at 16 m over the island, encoded like `backdrop.u16`, replaces
  the backdrop. Objects carry `patch` (null in filler); new roads `generated: true`, `tunnel: true`.
  `locations.json` gets collage x/z plus `real: {lon, lat}`; lon/lat is valid only inside a patch.

**Bake steps** (new `tools/bake/collage.py`): read the layout; bake every patch with the existing
bake at 8 m (re-bake the airport world to north 32.724 so Machico is inside); set summit heights
(OSM `ele` constraint or Copernicus GLO-30); compose the filler with guided Poisson in float32, tile
by tile, against the **graded** patch edges (no step at edges); coast from OSM inside patches, 0 m
line plus 50° cap in the filler, seabed rule; expressway and connectors as edited polylines with
tunnel flags, then `grade.py`; landcover in the filler by the existing rules; write the files.

**Client changes:** one terrain interface (`heightAt`, `isWalkable`, shore) that dispatches over the
11 patch rects, else to the filler grid, replacing the single `HeightGrid` in physics, controller,
camera, shore, vehicles and layers; piecewise `projection.ts`; one Rapier heightfield per patch plus
one for the filler, all loaded at start (technical review measured 9 M nodes: 13 ms, 36 MB; 2 M
nodes: 3 ms, 8 MB); tunnels as trimesh colliders; patch worlds load by distance, LOD skirts hide
8 m / 16 m cracks; the far view is the 16 m collage mesh. Intro switches from the real island to the
collage in the banking turn (decided).

**Budgets:** patch rects 140.9 km² (135.2 without Penha) at 8 m = 2.2 M nodes, 4.4 MB height raw
plus 2.2 MB landcover and 2.2 MB roadmask. Filler at 16 m, about 30 x 19 km with margin: 2.3 M
nodes, 4.5 MB raw, about 2.6 MB gzip (ratio 0.58 measured on `height.u16`). Triangles: the bay at
stride 1 is 876 000 of the 880 000 "high" budget, so only the patch under the player is full
resolution, the others stride 2 to 8.

## Implementation plan

1. Felix answers the open questions; freeze the layout as `data/collage-layout.json`.
2. Port the prototype into `tools/bake/collage.py` with tests: patch interiors and bay hash
   unchanged, no overlap, gap rule, seabed rule.
3. Bake the patch worlds (airport with Machico), fix summit heights, compose the filler at 16 m;
   measure slopes and artefacts again.
4. Client: terrain interface and piecewise projection; bay plus airport first, then all patches.
5. Expressway and tunnels as edited polylines; grade; colliders and portals.
6. Seam ridges and valleys in Blender; cloud and laurel belt; playtest ring, intro drive, PR1 walk.

## Risks

- Size: ring 65 min at 16 m/s, longest leg 11 min. Smaller needs smaller patches or narrower gaps;
  both make seams steeper (peaks-São Vicente already 38°).
- Seams: median 25° in the seam band against 20.5° on the real island; without Blender work the
  straight coast and plateau edges stay visible.
- Heights: Terrarium flattens the summits by about 30 m and has step bands; the fix is a smooth
  bump, not real shape. The prototype's islet filter dropped 1.8 km² of detached land, possibly real
  islets such as Ilhéu do Farol; the bake must use the OSM coast inside patches.
- Roads: sketched links still have sections above 20 %; without the expressway travel doubles.
- Coordinates: the prototype uses OSM-checked points; `data/locations.json` still has estimates
  (up to about 500 m off, for example Machico). Lon/lat has no meaning in the filler; FIPS node
  positions and any map view need collage coordinates.
- Airport: the runway extension stands on pillars; it is a structure (`airport.py`), not terrain.
- Seabed is invented (no bathymetry) for boat and pirate ship.

## Open questions for Felix

1. Size versus character: keep this layout (229 km², ring 65 min, full PR1 and plateau) or go
   smaller with about 1.5 km patches (about 125 km², ring about 45 min, PR1 about 2 km)?
2. Penha de Águia as an extra patch on the north-east coast: yes or no?
3. A designed VR1-style expressway with tunnels as the fast ring, real roads as local roads?
4. Mountain access: Funchal-Arieiro takes about 8.5 min by scooter at 1:1 height. Fine, or an
   invented cable car Monte-Arieiro, a bus cutscene, or fast travel at tunnel portals?
5. Summit heights: Copernicus GLO-30 for the peaks patch (licence to check) or the OSM-ele fix?
6. Are the distortions acceptable (Santana close to the peaks, Paul and Pargo shifted, west cut)?
7. Replace the estimated coordinates in `data/locations.json` with OSM-checked points?

Prototype scripts live in the session scratch, not in the repo (`collage-synthese/compose.py`,
`measure.py`, `render.py`, importing the drafts' `collage-technik/collage.py` and
`collage-geo/route.py`).
