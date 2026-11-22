# World collage: compact Madeira from 1:1 patches

Status: layout v5 accepted by Felix (2026-11-21) and baked from the repo: `tools/bake/collage`
writes `apps/web/public/world-collage/` (format in `docs/WORLD-FORMAT.md`, Collage island).
The client shows it as the island around the bay (`apps/web/src/world/layers/backdrop`); the
intro flies over the real island and switches in the base turn (`ARCHITECTURE.md`, Cinematic).
Round 5 (2026-11-21) made the data more realistic without touching the layout or the cores: real
relief transferred into the filler and the gap, shading maps for the client, landcover that hands
over at the core edges instead of stopping there (the summit, Paul da Serra and Rabaçal cores
still show faintly), villages, graded real roads and a smaller download (see Round 5).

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

## v5 goals (cross-check of v4, 2026-11-21)

The cross-check of v4 found one south wall above Funchal between the bay and the summit patch:
about 1.9 x 0.55 km, 50° mean (55 to 60° in the middle), about 850 m high, visible from the whole
bay. It breaks the most important view of the game. v5 targets:
- **Funchal - summit gap:** the view from the bay to the north looks like Madeira: a stepped climb
  with ridges and valleys (Ribeiras running from the summits down to the bay). No 0.5 x 1.5 km
  window over 46° mean. The gap may widen (1.5 to 2.0 km) and the land may grow (tolerance up to
  180 km²).
- **Creases 0 to 600 m outside every core edge** (inland): no run over 100 m.
- **Tunnels:** no continuously enclosed chain over 3 km; a daylight window or a gallery with an
  open side splits the bores.
- **Straight coast, any orientation:** no piece over 600 m, at most 3 pieces per 100 km of shore.
- Everything else from v4 stays (Funchal bit-identical, places, PR1, expressway, fast travel, axis
  ratio at least 2.1).

## Result in short

| | v4 | v5 (this layout) |
|---|---|---|
| Land | 169.2 km², 30.0 x 11.9 km | **174.2 km²**, 30.0 x 12.9 km (23 % of Madeira) |
| Axis ratio (principal axes) | 2.22 | **2.11** (real Madeira 2.49, same metric) |
| 1:1 patches | 15, 78.7 km² cores, 57.7 km² land | same 15 cores, unchanged |
| Patch interiors | 0.0 m on land, 14 of 15 bit-identical | 0.0 m on land, 14 of 15 bit-identical (summit: intended fix) |
| Funchal - summit gap | 1.1 km, 40.4° mean, one 50 to 60° wall | **1.8 km, 27.5° mean**, stepped, with Ribeiras |
| Steepest 0.5 x 1.5 km window in that gap | 55.2° | **41.7°** (real Madeira anywhere: 49.4°) |
| Gap slopes p50 / p90 / p99, share over 45° | 34.0 / 54.4 / 59.9°, 29.8 % | **27.8 / 39.6 / 47.9°, 2.2 %** |
| Slope breaks at core edges (crease rule) | 25 m, longest run 25 m | 25 m, longest run 25 m (São Vicente S) |
| Creases 0 to 600 m outside the edges (inland) | 4 runs over 100 m, longest 400 m | **none over 100 m** (longest 100 m) |
| Straight coast, any orientation | 9 pieces, 6.0 per 100 km, longest about 1.07 km | **none** (real Madeira 2.1 per 100 km, longest 0.6 km) |
| Filler slope p50 (beyond 600 m), share over 45° | 29.4°, 16.4 % | 29.9°, 17.6 % |
| Coast ring | 60.1 km, 63 min at 16 m/s | **61.5 km, 64 min** |
| Longest bore / longest enclosed run | 2.8 km / 3.25 km | **2.9 km / 2.9 km** |
| Open seam crossings (expressway) | 0 | 0 |
| PR1 | 5.32 km, whole and 1:1 | unchanged |

**What moved against v4:** the summit patch 0.7 km north (gap 1.1 to 1.8 km); the designed north
coast between x -4 and +0.6 km 0.35 to 1.2 km north, with the north-coast fill donor; the designed
coast 0.25 to 0.3 km further out west of Cabo Girão, 0.2 to 0.45 km south of Ponta do Pargo and
0.1 to 0.25 km west of São Vicente; the Ribeira Brava gorge mouth 0.25 km west, its lower floor point
0.1 km north. All other patches keep their v4 offsets.

**Size.** 174 km² is inside the v5 tolerance (180 km²). The 5 km² over v4 come from the north coast
that had to follow the summit (with the coast left in place the north face of the massif became a
1000 m sea cliff in a test run) and from the coast moved out at Cabo Girão and Pargo. The axis ratio
fell from 2.22 to 2.11, just above the 2.1 floor; a further 0.2 km on the gap would cost about
1 km² and push the ratio below 2.1 (estimate).

## View from the bay

![View from the bay to the north: real Madeira, v4, v5](img/world-collage-view-from-bay.png)

Perspective ray cast of the 25 m height field from x 0, z 2500 m, 50 m above the sea, looking
north (72° field of view, no vertical exaggeration; `render_view.py`). Top: the real island from the
same spot (Funchal is 1:1 at offset 0). Middle: v4, a smooth rock face over the whole width of the
gap. Bottom: v5, the Funchal ribs run on up the lower half of the slope, the climb has two
steeper flights and a bench, and no face in the gap is steeper than the steepest faces of the real
island. The upper half of the climb (about 1250 to 1550 m) is smooth with fine N-S streaks from
the z smoothing; the ribs fade out there (see Seams, step 4).

Honest limit: the summit massif still looms larger than on the real island. Pico do Arieiro stands
12.9° above the horizon (v4 14.1°, real 8.9°): it is 7.7 km from the camera instead of 11.3 km,
and from the bay no intermediate ridge hides it as the Poiso ridge does on the real island. A gap
wide enough for that is out of the size budget; the planned cloud and laurel belt at 800 to
1600 m is the cheap fix.

## Round 5: relief, shading maps, landcover, roads, size

Why the massif looked like a smooth cone from the bay (diagnosis before any change):
- The guided solve averages the gradients of several donors (softmax weights) and the stiff ramps
  push its corrections out into the filler as smooth ramps. The filler came out smoother than the
  real island: local relief (std after a 600 m box trend, isotropic) p50 26 m in the filler.
- In the Funchal - summit gap the donor smooths the compressed real strip along z (200 m) and
  damps it to 0.8: cross relief (E-W std after a 600 m box trend, x -2.3 to -1.0 km) 24 m in the
  middle and 8 to 12 m between 1270 and 1550 m, real at the same heights 21 to 40 m.
- The top of the dome in the view is the real summit core, 7.3 km from the camera: a 1:1 core,
  so it stays as it is. Its outline is a matter of distance (layout v5) and of the cloud belt;
  the client look (LOD, haze, shading) is the client's part.

**Relief transfer** (`tools/bake/collage/relief.py`, after the coast cap): in two bands (fine
below about 200 m, spurs and Ribeiras 200 to 700 m, Gaussian differences) the local relief of the
composed field is compared with the 75th percentile of the real island at the same height (per
100 m band); the missing part (sqrt(target² - have²), at most 60 / 140 m std) is added from real
terrain. In the gap: the real terrain continued 1:1 from both cores (the Ribeiras north of Funchal
at the same x, the valley heads below Arieiro), weights cos / sin across the gap. Elsewhere: two
real donor slopes (the incised south side from Ribeira Brava to Funchal, real x -14 to +3 km,
z -9.5 to -3 km; the north side from São Vicente to Santana, x -16 to +4 km, z -17 to -12.5 km),
turned in 8 headings so that their valleys run downhill on the composed slope, mirror-tiled. The
relief fades in from 50 to 450 m outside every core, over 220 m from the shore and 60 to 260 m
from the gorge floor lines; land stays above the coast floor. The gap window rule is held by
scaling the relief down smoothly inside every window steeper than 41.8 deg (4 steps, 10 647 nodes
scaled). Where a designed expressway would need a daylight notch deeper than 15 m, the relief
yields along that link (400 m corridor, aligned once on the field without relief) and the roads
are rebuilt; in the final bake no notch was needed at all (v5: Caniço, 13 m).

| Funchal gap, x -2.3 to -1.0 km | v5 before | after | real, same heights north of Funchal |
|---|---|---|---|
| Cross relief at 700 to 1200 m (z -3.2 to -3.9 km) | 22 to 36 m | **38 to 47 m** | 40 to 54 m |
| Cross relief at 1270 to 1550 m (z -4.1 to -4.5 km) | 8 to 12 m | **21 to 26 m** | 21 to 40 m |
| Steepest 0.5 x 1.5 km window (rule: at most 42 deg) | 41.7 deg | **41.8 deg** (x -0.4 / z -4.8 km) | - |
| Gap slopes p50 / p90 / p99, share over 45 deg | 27.8 / 39.6 / 47.9, 2.2 % | 32.1 / 44.4 / 51.9, 8.8 % | - |

| Whole filler | v5 before | after | real Madeira |
|---|---|---|---|
| Local relief p50 (600 m box) | 26.3 m | 36.4 m | - |
| Added height abs p50 / p90 / p99 | - | 15 / 84 / 175 m | - |
| Slope p50 / p90, over 45 deg: seam band 150 to 600 m | 23.1 / 44.5, 9.4 % | 28.4 / 46.1, 11.8 % | 20.5 / 41.0, 6.0 % (all land) |
| Slope p50 / p90, over 45 deg: filler beyond 600 m | 29.9 / 48.7, 17.6 % | 34.6 / 49.9, 22.4 % | |

![View from the bay: real island, v5 before, after, after with the shading maps](img/world-collage-view-relief.png)

Same camera as View from the bay (`uv run python -m tools.bake.collage.view`). The lower slopes
and both shoulders now carry spurs and Ribeiras; the upper gap below the summit core has ribs. The
top of the dome is the 1:1 summit core and keeps its outline. The fourth panel shades with the
baked maps (openness and curvature darken valleys, lift ridges; rock grey); the client does the
same per pixel since round 5 (`apps/web/ARCHITECTURE.md`, backdrop).

**Shading maps** (`maps.py`, `ao.u8`, `curvature.u8`, `rock.u8`, format in `WORLD-FORMAT.md`):
openness above the local tangent plane (16 headings, horizons to 1.6 km), signed curvature at
50 m and 150 m, and a bare rock share (steep faces, sharp edges, summit belt, OSM rock). Same 25 m
grid as the heights; the client already has per-node normals, so no normal map is baked. Land
p10 / p50 / p90: ao 167 / 208 / 242, curvature 42 / 133 / 222, rock 0 / 0 / 217.

**Landcover and settlement** (`cover.py`): OSM areas are read in the core and its 300 m pad and
hand over to the rules in a band 300 to 800 m wide (noise at 1.5 km) that reaches half its width
into the core; where the OSM class suits the height and slope rules there it holds farther. The
rules are a mosaic (ragged forest line, clearings, tree patches among the terraces, heath with
rock outcrops from 1350 m, all rock above about 1650 m); OSM bare rock on slopes under 28 deg
becomes heath with outcrops, so the summit core is no longer a grey rectangle. Settlement: real
buildings up to 300 m outside a core continue the town with a ragged fade (no straight town edge
east of Funchal), and the filler gets scattered villages: noise clusters below about 700 m,
slopes under about 30 deg, denser near open roads, 60 % fewer on north faces, none in cores or on
the spill band. 32 347 real buildings (28 788 in the cores before) plus 6 659 in villages. Shares
of the land: forest 31 %, grass 26 %, laurel 22 %, urban 12 %, rock 8 %, sand 1 %. Still visible:
the Paul da Serra plateau (OSM grass on the real plateau, forest on the designed slopes around)
and, more faintly, the lighter heath of the summit core against the laurel belt.

![Landcover before and after](img/world-collage-cover.png)

**Roads** (`roads.py`): real links (OSM roads inside cores) were the terrain under a 9-sample
mean, up to 67 % steep (VR1 Cabo Girão), and 74 bore vertices of real and designed links lay
above the terrain. Now real links are graded to 10 % between the junction heights (OSM tunnels
and bridges straight between their open ends, then classified against the terrain): steepest
25 m step 10.3 %. No bore vertex lies less than 3 m under the terrain: thinner stretches become a
cut-and-cover gallery (`cover`, `cut`) or open road. Mountain roads keep following the terrain
and carry 18 hairpin hints (stretches over 12 % on 100 m with the driven length they need).
Ring 61.1 km (24.9 km tunnel, 20.4 km viaduct, 1.1 km gallery), 64.1 min at 16 m/s; longest
bore 2956 m, longest enclosed run 2955 m.

**Size**: the raster now covers the land plus 1 to 1.4 km of sea (was 6 km; the client crops to
800 m anyway), local roads are simplified to 2 m and stored in whole metres. 10 files, 5.54 MB raw
(round 4: 6.1 MB in 7 files), 1.28 MB with gzip -9: height 1.56 MB, landcover, ao, curvature and
rock 0.78 MB each, town 0.42 MB, roads 0.42 MB.

## Round 6: front ridge (Poiso ridge)

Felix (2026-11-21): a designed ridge like the real Poiso ridge goes into the filler between
Funchal and the summit, so the view from the bay is layered and only the top of the massif shows;
cores and island size stay. Built in `tools/bake/collage/ridge.py` (after the relief transfer),
values in `layout.py` (`RIDGE_*`).

![View from the bay: round 5 against the front ridge](img/world-collage-front-ridge.png)

- Design eye: x 0, z 2500 m, 50 m above the sea (the bay camera of the view panels). Each crest
  point carries a view angle above that eye's horizon: 6.8 deg in the west (x -4.4 km), 10.3 deg
  under Pico do Arieiro (x -1.0 km), 7.3 deg in the east (x 2.6 km). The crest runs at z -3.85
  to -4.38 km (420 m in front of the summit core at its closest), meanders 110 m, and drops up to
  60 m below its angle in knolls and notches, so the skyline is not a ruler line.
- Behind the crest the ground is held below the sightline over the crest (40 m margin, a 40 m
  trough 240 m behind it), so from the bay the crest is the skyline. No cut face is steeper than
  40 deg (slope limit from the untouched land around the zone); where the summit core rises
  steeply (under Arieiro) the massif's foot therefore still shows above the crest.
- Poiso pass: a 45 m saddle at x -450, z -4300 (crest about 1190 m there). The mountain road
  ER103/ER202 Monte - Poiso - Arieiro now has it as a via point and crosses the ridge there
  (6.29 km, 9 hairpin hints, steepest 25 m step 0.46). It climbs the ridge's front face above
  Monte (x 1.0 to 1.5 km) in hairpins; the road cuts (below) keep it on its graded line there.
  No other road crosses the ridge.
- The ridge reshapes the field smoothed at 100 m and adds the difference, so the relief
  texture stays. It fades out 40 to 240 m from every core, 500 m from the shore, 60 to 360 m
  from the gorge floor lines and along x outside -4.45 .. 2.9 km. The west end starts east of
  ER104 Serra de Agua - Encumeada (x up to -4.54 km): with the fade from -4.7 km that link was
  realigned (6.10 to 5.64 km), now it is unchanged. Only ER103/ER202 changes.

| | round 5 | round 6 |
|---|---|---|
| Crest height | none | 891 to 1268 m |
| Raised / lowered at most | | 363 / 275 m, 8.1 km² changed |
| Massif above the skyline from the bay (max) | 1.79 deg (over the gap face) | 1.76 deg (over the crest) |
| Filler 150 m to 1.5 km behind the crest seen from the bay | 10.5 % | 7.0 % |
| Gap window (0.5 x 1.5 km, rule 42 deg) | 41.8 deg | 41.3 deg |
| Gap slope p50 / p90 / p99 | 32.1 / 44.4 / 51.9 deg | 31.2 / 44.2 / 52.3 deg |
| Land, axis ratio, core deviation | 174.2 km², 2.11, 0.0 m | unchanged |

Earthworks (`bake.earthworks`, never in a core). The client lays the deck on max(road, ground)
and builds no earthworks, so a road under the ground follows the terrain instead of its grade
and one over a dip floats.

- Cut: where an open section lies under the ground (less than the 10 m tunnel cover, so no bore)
  the ground is lowered to 0.3 m under the deck, faces 1:1, at most 25 m per node. A cut never
  leaves the ground more than 2 m under another open road vertex (stacked hairpin legs share the
  25 m grid nodes) or less than 3 m over a bore.
- Fill: designed and real links over a dip get an embankment up to 0.5 m under the deck, side
  slope 1:1.5, at most 15 m. Mountain roads get none: their line follows the terrain, and a fill
  under one hairpin leg buried the leg below it.

Open vertices off the ground (bilinear on the baked grid; buried more than 2 m / floating more
than 6 m):

| | round 5 | round 6 fill only | round 6 cut and fill |
|---|---|---|---|
| ring | 70 / 21 | 83 / 5 | 10 / 7 |
| spur | 54 / 4 | 58 / 0 | 6 / 0 |
| mountain | 76 / 5 | 291 / 4 | 15 / 11 |
| real (in cores, untouched) | 96 / 10 | 96 / 10 | 94 / 10 |

ER103/ER202 over the pass: 6 vertices buried more than 2 m (round 5: 20; deepest 3.1 m outside
the Arieiro core, 5.5 m at the junction inside it), 1 floating. The drawn deck (max(road,
ground)) has its steepest 25 m step at 0.56 (round 5: 0.51, the road's own line 0.46); 6 steps
are steeper than 0.45 (round 5: 4), all on hairpin stacks where legs share grid nodes.

Honest limits: the ridge works for the bay. From Monte it is the skyline and hides the massif;
from the sea further out (z 4.5 km) the crest and the massif overlap more. The client's cloud
belt (900 to 1400 m) now also sits on the crest and covers most of the ridge from the air; the
hard curved rim of the cloud deck seen from above the pass shows in the round 5 shot at the same
spot, so it is a cloud rendering limit, not the ridge. From the sea off Funchal (x 1.5, z 1.5 km)
the ridge changes about 1 % of the pixels: a thin front ridge, the massif still dominates.
Whether that layering is enough is Felix's call.

## Round 7: switchbacks, bridges, galleries

The mountain roads only carried hairpin hints: ER103/ER202 Monte - Poiso - Arieiro drew 25 m
steps up to 0.56 and 9 stretches needed hairpins that were not built; 5 open ring vertices
floated more than 6 m over the ground where the gap was deeper than the 15 m embankment cap.

- **Switchback alignment** (`switchback.py`, values `SWITCHBACK_*` in `layout.py`): A* on the
  25 m grid with the heading in the state (16 directions, turns of up to 67 deg per move). A
  move costs its length, more above 9 % terrain grade and much more above 13 %; height lost
  against the climb costs again (a dip needs a bridge); sharp turns cost more on steep ground,
  so the road turns on benches. Via points count as passed within 150 m, the heading carries
  over. Inside a core the real road is preferred, the rest costs three times.
- **Profile**: graded to 12 % per segment (chord lengths, not the sample step); vertices whose
  grid nodes touch a core lie on the terrain there (no earthworks allowed) and the graded line
  meets them.
- **Earthworks**: mountain roads get fills too. Each fill or cut is bounded by the open vertices
  of the other legs on its nodes (another link, or the same link more than 60 m along it), so a
  road climbing through its own cut is no longer held by itself; nodes needing more than 25 m
  are cut by 25 m. A cut that would leave a bore vertex under 3 m of rock is taken back.
- **Bridges and galleries** (`bake.settle_decks`): an open designed or mountain vertex still
  more than 6 m over the ground becomes a viaduct, one vertex wider for the abutments; an open
  designed vertex still more than 2 m under the ground, and a viaduct vertex under the ground
  (a short bore run merged into a viaduct), becomes a cut-and-cover gallery.
- **Client** (`expressway.ts`): mountain roads 7 m wide; open designed and mountain roads more
  than 0.8 m over the ground get a stone retaining wall down into it (changed by the fixes
  below: per side, from 1.2 m); straight ribbon runs
  collapse to their ends (1.5 m / 0.4 m tolerance), so the low tier stays in its road budget
  (15.5k of 16k triangles).

| Mountain road | round 6 length / drive / max line grade / hints | round 7 length / max line grade / hints / turns / bridges |
|---|---|---|
| ER103/ER202 Monte - Poiso - Arieiro | 6.29 / 9.34 km / 0.46 / 9 | 11.49 km / 0.12 off the cores / 2 / 2 / 1.9 km |
| ER104 Serra de Agua - Encumeada | 6.10 / 8.29 km / 0.52 / 3 | 7.84 km / 0.12 / 0 / 0 / 1.8 km |
| ER110 Encumeada - Paul da Serra | 3.35 / 6.85 km / 0.74 / 1 | 7.73 km / 0.12 / 0 / 1 / 1.4 km |
| ER105 Paul da Serra - Rabacal | 2.28 / 2.33 km / 0.24 / 1 | 2.24 km / 0.12 / 0 / 0 / 0 |
| Prazeres - Rabacal road | 6.46 / 8.77 km / 0.41 / 7 | 11.29 km / 0.25 (wrong: also 0.22 outside the cores, see the fixes) / 5 / 1 / 1.1 km |

Checks against the baked heights (bilinear, `road_checks`; free = no grid node in a core):

| | round 6 | round 7 |
|---|---|---|
| ER103/ER202 drawn deck, steepest 25 m step off the cores | 0.56 | 0.131 (0 steps over 0.15) |
| ER103/ER202 drawn deck, steepest step incl. the core ends | 0.56 | 0.25 (Monte junction, in the bay) |
| Ring open vertices over 6 m above / over 2 m under the ground | 7 / 10 | 0 / 0 |
| Spur | 0 / 6 | 0 / 0 |
| Mountain, free land | 11 / 15 | 0 / 4 (ER104 and ER110 at the VE4 portals near Encumeada) |
| Real links (in the cores, untouched) | 10 / 94 | 10 / 100 (viaduct vertices now counted too) |
| Bore vertices with less than 3 m cover | 0 | 0 |
| Network: mountain km, ring viaduct km, ring gallery km | 24.5, 20.4, 1.1 | 40.6, 20.6, 1.5 |
| Land, axis ratio, core deviation | 174.2 km², 2.11, 0.0 m | unchanged |

Honest limits: the switchbacks are wide loops, not tight stacked hairpins (the 25 m grid
cannot hold legs closer than about 50 m); on uniform faces steeper than about 0.55 the 16
headings cannot run a leg under 13 %, so the line lags the terrain and the cut takes it up.
ER103/ER202 crosses the trough behind the front ridge on a 1.35 km viaduct up to 52 m high,
and ER104 now climbs a side ridge instead of the gorge head (7.8 km). The mountain roads lie
in the cloud belt, so from the air they show through mist; outside the bay they are far
meshes only (the scooter stays in the bay), so a rider-eye view there shows the coarse terrain.

### Round 7 fixes (review)

The review found road breaks in the far mesh, a viaduct of 1.35 km up to 52 m high running along
an open slope on ER103/ER202, 4 mountain vertices over 2 m under the ground at the VE4 portals
near Encumeada, and a wrong claim above: the Prazeres - Rabacal road had 25 m steps over 0.15
outside every core too (vertex 0 at the Ponta do Pargo end 0.22, vertices 21 and 327), and 2 of
its 5 hints lay outside the core; `road_checks.mountain` reported 4 free steps over 0.15, 7 hints
and a free deck maximum of 0.398 for the class.

- **Viaducts along a slope came from the earthworks**, not only the alignment: a cut lowered
  all four grid nodes of a vertex to the road, so on a 1:1 cross slope the downhill node stayed
  25 m low, the bilinear ground under the road dropped by half of that and `settle_decks` turned
  the road into a bridge over its own trench. A cut now lowers only the nodes over the road, by
  one common amount, until the bilinear ground meets the road (`bake.node_levels`); a fill
  raises only the nodes under it. A node a road needs keeps that level against the cut face or
  embankment slope of another road (before, the cut face of a lower leg could undercut the leg
  above it).
- **Alignment** (`switchback.py`): 32 headings (every step of up to 3 cells, within 9.3 deg of
  any contour, so a leg holds 12 % on faces up to about 0.75), and the grade of a move is the
  steeper of the smoothed field and the raw nodes (the smoothing hid a rise of 45 m over 75 m
  at the old hairpin at vertex 408). The summit block behind the front ridge is 0.6 to 1.0 steep on every
  side; with 16 headings the line climbed it 40 to 50 m over the ground.
- **Benches** (`roads.bench_offsets`): a mountain vertex still more than 2 m off the ground
  moves sideways (up to 80 m, never within 32 m of another leg, the offset changing by at most
  0.6 per metre along the road) onto the slope at its road height; four passes of shift,
  smooth, resample and grade.
- **Core pins**: a mountain vertex lies on the terrain where the bilinear ground comes mostly
  (half or more) from core nodes; a vertex that only grazes a core corner is graded like the
  rest (ER110 had a pinned 0.18 step there).
- **Client** (`expressway.ts`, `tiles.ts`): roads are built after the tile plan and sit on the
  terrain as it is rendered (the planned strides and the cell diagonal, `renderedHeight`), never
  under the raster; an open road lies on the higher of its line and the ground under both deck
  edges, both ends of a segment are lifted where the ground at its middle would rise through the
  ribbon, and a retaining wall stands only on the side whose ground lies more than 1.2 m under
  the road. Piers grow by 6 % of their height (a 50 m pier is about 6 m thick). Real links get
  walls too. The low tier stays in its road budget: 15.8k of 16k triangles.

| Mountain road | before the fixes: length / viaduct / max height | after: length / viaduct / max height / turns |
|---|---|---|
| ER103/ER202 Monte - Poiso - Arieiro | 11.49 km / 1.95 km / 52 m | 16.14 km / 0 / - / 2 |
| ER104 Serra de Agua - Encumeada | 7.84 km / 1.78 km / 34 m | 11.54 km / 0 / - / 0 |
| ER110 Encumeada - Paul da Serra | 7.73 km / 1.40 km / 26 m | 9.49 km / 0 / - / 1 |
| ER105 Paul da Serra - Rabacal | 2.24 km / 0 / - | 2.11 km / 0 / - / 0 |
| Prazeres - Rabacal road | 11.29 km / 1.05 km / 25 m | 14.52 km / 0.25 km / 7 m / 3 |

| `road_checks.mountain` | before the fixes | after |
|---|---|---|
| free deck steps over 0.15 | 4 | 0 |
| free deck maximum | 0.398 | 0.136 |
| hairpin hints | 7 | 4 (all ER103/ER202 in the summit core, on real terrain) |
| open vertices over 2 m under / over 6 m above the ground [free, core] | [4, 0] / [0, 0] | [0, 0] / [0, 0] |
| ring, spur, real | unchanged | unchanged |
| network: mountain km | 40.6 | 53.8 |

Honest limits: the mountain roads are longer (53.8 km instead of 40.6; ER103/ER202 16.1 km,
about 16 min by scooter at 60 km/h), the price of 12 % on a compact island with steep faces;
whether that is too long is Felix's call. The legs are still wide loops on the 25 m grid, not
tight stacked hairpins. The scooter stays clamped to the detailed bay, so there is no on-scooter
shot on a mountain road: the roads outside the bay are far meshes on the 25 m terrain, and a
rider-eye photo there shows that coarse, misty terrain. Riding them needs a playable world
outside the bay, which is not part of this round.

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
it is transition (see Seams). Real rects are the same as in v3; in v5 only the summit offset changed.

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
| summit | 13, 14 | -16.9491, 32.7330, -16.9257, 32.7624 | 2.20 x 3.25 | 7.29 | 0, **+3600** | -3200..-1000 / **-8050..-4800** | 38.0 |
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
- **Porto Moniz** sits 1.7 km north-west of Rabaçal, corner to corner; its real coast continues
  south-east along the core corner, as on the real island.
- **Ponta do Pargo** is the western point, 1.2 km south of Porto Moniz and 2.2 km west of Rabaçal.

Place positions in game metres: airport 7370/-1401, Câmara de Lobos -3746/734, Cabo Girão
-6084/-1143, Arieiro -1279/-5088, Ruivo -2602/-7666, Machico 8098/-4059, São Lourenço 13512/-6493,
Penha de Águia 4061/-4742, Santana 1508/-7005, São Vicente -5544/-8064, Paul da Serra -7187/-5087,
25 Fontes -9094/-5913, Porto Moniz -12260/-8053, Pargo lighthouse -13522/-5102. All inside their
core (closest: 25 Fontes 137 m from the edge).

## Seams

Method (prototype `compose5.py`, about 100 s for the island at 25 m):

1. **Core and rim.** Each patch is a 1:1 core (Dirichlet, unchanged) and a 150 m rim around it.
2. **Land/sea mask first.** Near a patch the real coastline of that patch continues: signed
   distance to the real coast, blended over 150 to 900 m from the core into the signed distance to
   the designed coastline (polygon with noise, ±260 m at 900 m, ±110 m at 320 m, ±45 m at 130 m).
   Where the real coasts of two nearby patches disagree, the designed coast decides from 75 m
   outside the cores (v4). New in v5: the distance that fades the real coast carries noise (220 m at
   300 m, 90 m at 120 m, from 150 m outside the core), and the signed distance gets a finer noise
   term (90 m at 260 m, 40 m at 110 m, from 175 m outside the core). Where a real signed distance is
   clipped (far from the real coast), the v4 coast followed a line parallel to the core edge; that
   was the source of most straight coast pieces. Islets near cores stay, other islets go, enclosed
   sea becomes land.
3. **Guided Poisson with stiff ramps** (red-black SOR, cascade 400 to 25 m) on land; cores fixed,
   sea pinned to 0, gorge floors fixed. Every edge of the solve carries a weight w within W of a
   core. New in v5: the correction gradient 1/w grows as a smoothstep of d / W from 1/15 at the core
   edge to 1 at W, with W = 0.5 x (distance to the next core or the sea), clipped to 100..800 m
   (v4: w = 1 + 14 (1 - d / W)², W = 0.3 x gap, 100..450 m, whose correction grew fastest at the end
   of W and left creases 150 to 400 m outside some edges). Donor weights: softmax over noise-warped
   distance to each core (tau 300 m). Fill donors (Seixal coast, São Jorge cliffs) guide the north
   coast gaps.
4. **Funchal - summit gap donor** (new in v5, `gapdonor.py`): one more donor guides the gap between
   the Funchal north edge (z -3000) and the summit south edge (z -4800), x -3200 to -600 m. Its
   heights are a stepped trend plus real relief:
   - Trend per column between the two smoothed edge profiles (Gauss 600 m across the slope). The
     slope factor is gentle at both edges (0.45 of the mean, ramped over 22 % of the gap) and
     follows 1 - 0.3 cos(4 pi t): two steeper flights at a quarter and three quarters of the gap,
     a bench in the middle.
   - Relief from the whole real strip between the two edges (real z -3000 to -8400, 5.4 km),
     compressed along z into the 1.8 km of the gap (compression 1 at both edges, about 4 in the
     middle). It is split across the slope: the Ribeira band (between Gauss 60 m and 600 m across
     the slope) is smoothed along z over 200 m, so the real valleys that leave Funchal run on north
     while compressed E-W steps are dropped; fine texture below 60 m comes uncompressed from the
     real terrain just north of Funchal. The relief share is 1 at both edges and 0.8 in the
     middle.
   - Cross-check: the valleys fade out in the upper half. Cross-slope relief (E-W std after a
     600 m trend, x -2.3 to -1.0 km) is 38 m at the Funchal edge, 17 to 23 m at z -3.5 to -3.9 km
     and 8 to 13 m at z -4.1 to -4.5 km (1270 to 1550 m), with no valley deeper than 20 m there.
     Real terrain at the same heights north of Funchal: 17 to 34 m, two valleys.
   - At both edges the donor equals the real terrain, so the solve needs almost no correction and
     the stiff ramps have nothing to pile into a wall. Outside the gap the donor is the real
     terrain continued 1:1.
5. **Coast cap** at 50° on every non-core land cell, relaxed near cores (core edge and rim cells
   are sources; beyond, the excess fades at 35°), with a smoothed shore distance and a noisy slope
   (±15 %). New land below 1 m + 8 % of the shore distance is raised to that floor (0.6 km²).
6. **Two designed gorges as floor lines** (v4): Ribeira Brava from the south coast west of Cabo
   Girão (4 m, mouth at x -7.9 / z -2.2 km in v5) north-east to the Encumeada tunnel south portal
   (260 m), Ribeira de São Vicente from the real valley floor at the São Vicente core (57 m) to the
   north portal (170 m). The floor polylines (meander ±90 m) are Dirichlet cells of the solve.
7. Seabed by the bake rule (0.5 m + 10 % of the distance to land, at most 60 m), inside cores too.

**Slopes** (degrees, 25 m raster):

| Zone | p50 | p90 | p99 | > 45° | > 60° |
|---|---|---|---|---|---|
| 1:1 cores | 14.5 | 39.7 | 54.6 | 5.9 % | 0.52 % |
| rims 0-150 m | 16.6 | 40.8 | 56.8 | 6.9 % | 0.56 % |
| seam band 150-600 m | 23.1 | 44.5 | 55.3 | 9.4 % | 0.44 % |
| filler beyond 600 m | 29.9 | 48.7 | 58.2 | 17.6 % | 0.61 % |
| all land | 21.4 | 45.8 | 56.7 | 11.0 % | 0.53 % |
| real Madeira | 20.5 | 41.0 | 54.8 | 6.0 % | 0.42 % |

The seam band is gentler than in v4 (p50 23.1° against 24.3°, 9.4 % over 45° against 15.4 %),
because the wider ramps spread the correction. The price is a slightly steeper filler beyond
600 m (29.9° against 29.4°, 17.6 % over 45° against 16.4 %).

**Patch interiors**: every land cell of every core equals its source, max deviation 0.0 m. All
cores except the summit are bit-identical to the Terrarium raster on land; the summit differs by the
intended summit fix (Ruivo 1861.3 m, Arieiro 1815.9 m). Rims deviate from the real terrain by a
median of 0.5 to 6.3 m (p90 4.0 to 21.7 m; summit rim p90 38.7 m, where the gap donor and the
north face meet it).

**Funchal - summit gap** (`gapwin5.py`): 1.8 km, mean edge heights 664 m (Funchal) and 1602 m
(summit), mean grade 27.5° (v4 40.4°). Slopes p50 27.8°, p90 39.6°, p99 47.9°, 2.2 % over 45°
(v4 34.0 / 54.4 / 59.9°, 29.8 %). Window test: mean of the cell slopes over every 0.5 x 1.5 km
window, both orientations, at least 90 % land, window mostly inside the gap. Steepest window
41.7° (at x -0.4 / z -4.8 km, east of the summit south-east corner); v4 55.2° (x -1.6 / z -3.5 km, the
wall). Real Madeira with the same metric: 49.4° anywhere (Curral das Freiras walls), 0.55 x 1.9 km
windows 46.6°; v5 gap 41.0°, v4 53.3°. Everything north of Funchal that the bay sees (x -4.5 to
+3.5 km, outside cores): steepest window 48.7° at the head of the Ribeira Brava gorge below
Encumeada (x -4.5 / z -4.85 km), not in the gap. The test region spans x -3.2 to +2.35 km, so the
41.7° window lies east of the summit core, not between Funchal and the summit. Cross-check
(`gp5_gap.py`, `gp5_view.py`: Horn slope, windows rotated in 15° steps): strictly between the two
cores (x -3.2 to -1.0 km) 38.7°; on filler the bay camera actually sees, 48.3° at the same
gorge head (31° left of north, inside the 72° view); real Madeira 50.0° anywhere, 49.4° north of
Funchal.

**Slope breaks at core edges (crease rule, `gp_crease.py`)**: mean slope 0-75 m inside against
0-75 m outside along the edge normal; a cell counts when outside > 40° and outside - inside > 20°
while the real terrain outside does not do the same. v5: 25 m in total, longest run 25 m (São
Vicente S, real 40° there), as in v4 (v3: 4700 m, longest 550 m).

**Creases beyond the edge** (`xv4_moved.py`: the same rule at every offset 0 to 600 m outside each
edge, inland only, real terrain through the patch offset as reference): no run over 100 m. Longest
100 m (Santana E, 325 m out), then 75 m (summit E, Santana W). v4: summit S 400 m, Cabo Girão N
225 m, Ponta do Pargo S 175 m, Penha S 175 m. With coastal cells included (`xv5_check.py`) the
longest runs are sea cliffs: Santana N 375 m at 350 m out (v4 550 m), Câmara de Lobos W 325 m.

**Core edges** (step across the edge beyond the larger natural step, over 25 m per 25 m cell =
wall): no wall longer than 50 m. Remaining: Funchal E 50 m (60 m excess, at the shore), São
Vicente E 25 m, Pargo N 25 m. On the rim line (150 m out): Funchal E and Cabo Girão E 50 m each, at
the shore.

**Straight coast**: orientation-free test (`straight5.py`, same rule as the v4 cross-check: shore
cells within 300 m on a line, std under 8 m; pieces = hits within 200 m, length = span + 600 m):
**no piece** (v4: 9 pieces, 6.0 per 100 km, longest about 1.07 km east of Pargo; real Madeira 2.1
per 100 km, longest 0.6 km). Axis-parallel runs over 200 m outside cores: longest 475 m (the real
one-cell shore sliver 50 m east of the airport core, as in v4), then 325 m; 20.9 runs per 100 km
(v4 25.5, real 19.5).

**Gaps between facing cores** (mean edge heights): Funchal-summit 1800 m, **27.5°** (v4 1100 m,
40.4°); Santana-summit 1750 m, 27.7°; Cabo Girão-Paul 2450 m, 20.5°; Rabaçal-Pargo 2200 m, 18.8°;
Funchal-Câmara 600 m, 16.1°; Porto Moniz-Pargo 1200 m, 14.5°; Funchal-Garajau 700 m, 11.2°;
Paul-Rabaçal 800 m, 9.8°; airport-Machico 750 m, real. New neighbour pair: summit-São Vicente,
1600 m apart west-east with 350 m of overlap in z (the Ribeira de São Vicente gorge between).

**Walls** (`gp_walls.py`, inland runs of > 45° steps over 80 m): filler 18.1 per km² (v4 15.1,
real 7.6), highest 911 m at the Encumeada flank above the São Vicente gorge (v4 892 m there). No
wall in the Funchal gap reaches the top list (v4: 862 m there). Highest sea cliff 641 m (real
644 m).

## Expressway

Design rules (prototype `measure5.py`):
- Alignment: A* on 50 m cells (contour lines preferred, real main roads inside patches at half
  cost, new surface road through 1:1 terrain at 2.5x, shore at 1.5x), via points where a link must
  run along a coast or up a valley, Chaikin-smoothed, 25 m samples. Real links inside a patch
  follow the OSM road and take its tunnels and bridges.
- Profile: at most 6 % between real road heights, a 28 m dive at every seam. Measured: at most
  6.3 % over any 100 m on every expressway. Tunnel where the road is more than 10 m under the
  terrain, viaduct where more than 8 m above or over sea.
- **Tunnels at most 3 km per bore.** A longer bore is split into a chain at the point with the
  most daylight (new in v5; v4: least cover).
- **Enclosed runs at most 3 km** (new in v5): bores plus closed galleries count as one enclosed
  run. A gallery is open when the terrain on one side (highest point 30 to 60 m off the axis) is at
  most 3 m above the road. A longer run gets a daylight gallery (100 m) at the spot with the lowest
  side terrain; where even that side is higher, a side notch is cut into the slope so the gallery
  opens.
- **Seam cover**: a seam crossing counts as covered only when a tunnel, viaduct or gallery spans
  it within 50 m. Otherwise it gets a 120 m cut-and-cover gallery; where the road runs more than
  8 m above the ground all along that gallery, it is a viaduct instead (new in v5).
- The VE4 runs **east of Paul da Serra**: up the Ribeira Brava gorge, under the Encumeada pass
  between Paul and the summit massif, down the Ribeira de São Vicente gorge.

Network: **coast ring 61.5 km** (24.2 km tunnel = 39 %, 17.9 km viaduct = 29 %, 0.75 km gallery,
17.5 km real road inside patches), 12.5 km of spurs, 23.0 km of mountain roads (line length). 29
designed bores, the longest 2.92 km (VE4 Encumeada); none above 3 km. **Longest enclosed run
2.92 km** (VE4, one bore), then 2.85 km (VR1 Santa Cruz - Caniço) and 2.47 km (VE1 Caniçal); v4 had
3.25 and 3.05 km. One daylight gallery: on VR1 Santa Cruz - Caniço (x 4.81 / z -0.59 km) the chain
gallery between the 2.77 km bore and the short bore has no natural daylight (the lower side stands
16 m above the road), so it gets a side notch about 13 m deep over 100 m. Without the notch this
run is 3.25 km, as in v4: the 3 km rule holds here only through the designed cut.
Seam galleries: 14, 13 of them open on one side; the closed one (airport west, 5 m side margin) is
part of the 2.85 km enclosed run. Two bores have short open spots where the road runs
above the terrain (Achadas da Cruz, Seixal), as in v4. Viaducts: 8.3 km stand more than 100 m above
the ground, the highest on VE1 Faial (up to 300 m). Seam crossings on expressways: 8 in a tunnel, 3
on a viaduct, 14 under a gallery, 2 on real terrain (airport - Machico), **none open**. Mountain
roads cross 8 seams in the open, by design.

Ring, clockwise from Funchal: VR1 Funchal (real) - Socorridos - Estreito (inland S-curve) - Cabo
Girão (real) - Quinta Grande - Ribeira Brava (junction on the west flank of the gorge mouth, 320 m)
- Ponta do Sol / Calheta (along the south-west cliffs) - Ponta do Pargo junction - Achadas da Cruz
(bore east of Pargo, then the bay between Pargo and Porto Moniz) - Porto Moniz - Seixal (along the
north cliffs) - São Vicente (real VE2/VE1) - São Jorge (along the north cliffs, now around the
summit's north coast) - Santana (real VE1) - Faial - Porto da Cruz - Machico (real VR1) - airport
(real VR1) - Santa Cruz / Caniço (inland over the hillside) - Garajau (real VR1) - Funchal. Spurs:
VE1 Caniçal and ER214 to Ponta de São Lourenço (the tip is a walk), VE1 Penha de Águia (real), VE4
Encumeada (cross-island).

**Mountain roads** (scooter): ER103 Funchal - Monte (real), ER103/ER202 Monte - Poiso - Arieiro
(5.1 km, now up the stepped gap); ER104 up the Ribeira Brava gorge to the Encumeada pass (5.4 km)
and ER110 on to Paul da Serra (3.4 km); ER105 Paul - Rabaçal (2.1 km); Prazeres - Rabaçal from the
Pargo junction (6.9 km). Driven length is at least rise / 12 % (hairpins in the bake).

## Fast travel

21 stations, as in v4: Funchal cable car (lower and Monte station, real); airport terminal; both
portals of the longest bore (over 500 m) on each named link: Estreito, Calheta, Achadas da Cruz,
Seixal, São Jorge, Porto da Cruz, Caniço, Caniçal, Encumeada. Candidates: Garajau cable car (inside
a patch), Rocha do Navio (top station inside Santana), Rancho and Fajã dos Padres.

## Travel times

Scooter 16 m/s from the Funchal VR1 junction (centre), on the network; access from the nearest open
road point 1.4 x straight, at least rise / 12 %. 16 m/s everywhere (hairpins and towns included),
so the times are lower bounds.

| From Funchal to | Crow km | Route km | expressway / mountain / town / access km | Scooter 16 m/s |
|---|---|---|---|---|
| Câmara de Lobos | 4.0 | 6.0 | 4.6 / - / - / 1.4 | 6.2 min |
| Cabo Girão | 6.1 | 8.9 | 8.3 / - / - / 0.6 | 9.2 min |
| Airport | 7.4 | 12.6 | 12.3 / - / - / 0.3 | 13.1 min |
| Pico do Arieiro | 4.6 | 13.8 | - / 8.7 / 4.5 / 0.6 | 14.3 min |
| Machico | 8.8 | 16.0 | 15.0 / - / - / 1.1 | 16.7 min |
| Ponta do Pargo | 14.2 | 18.9 | 17.0 / 0.8 / - / 1.2 | 19.7 min |
| Penha de Águia | 5.8 | 21.2 | 19.9 / - / - / 1.2 | 22.0 min |
| São Vicente | 9.2 | 21.6 | 19.2 / - / 1.9 / 0.5 | 22.5 min |
| Porto Moniz | 14.3 | 21.9 | 20.6 / - / - / 1.3 | 22.8 min |
| Ponta de São Lourenço | 14.8 | 23.9 | 20.6 / - / 1.4 / 1.9 | 24.9 min |
| Santana | 6.5 | 25.2 | 24.4 / - / - / 0.8 | 26.2 min |
| Rabaçal / 25 Fontes | 10.5 | 26.2 | 17.0 / 7.5 / - / 1.8 | 27.3 min (now via Pargo and Prazeres) |
| Paul da Serra | 8.4 | 26.8 | 10.7 / 14.9 / - / 1.2 | 27.9 min |
| Pico Ruivo | 7.5 | - | Arieiro by road, then PR1 on foot | 14.3 + 22 min |

**Coast ring**: 61.5 km, 61.6 km driven, **64.2 min at 16 m/s**, 46.7 min at 22 m/s.

**PR1 on foot**: unchanged, the whole real trail, 5.32 km, 1:1 in one patch, summits 2.90 km
apart (real). 22 min at 4 m/s game walking speed, 74 min at a real hiking pace of 1.2 m/s;
terrain-optimal walk (Tobler) 3.9 km, 31 min.

## Madeira character

Elongated west-east island, axis ratio 2.11 (real 2.49), major axis tilted 9° toward
west-north-west (real 13°). Funchal amphitheatre with its Ribeiras running on north into a stepped
1.8 km climb to Arieiro, 2.1 km behind Funchal's upper edge, and the whole PR1 ridge to Ruivo
behind that; Garajau cape and Cristo Rei east of Funchal; airport terrace and Machico bay in the
south-east; the thin São Lourenço peninsula as an eastern finger (8 km from Machico to the tip);
Penha de Águia on the north-east coast; high north coast with Santana, São Vicente and Porto Moniz;
Paul da Serra plateau with Rabaçal at its western rim; the Encumeada pass between plateau and
massif with the Ribeira Brava and São Vicente gorges; Câmara de Lobos and Cabo Girão on the south
coast; Ponta do Pargo as the western point. North up, nothing rotated; the clockwise order of
places matches reality.

Distortions: Santana 4.2 km from Ruivo (real 7.7 km); Pargo - Porto Moniz 3.2 km (real 10.6 km);
Paul sits 3.9 km north and 1.1 km west of Cabo Girão (real 8.7 km west and 11.2 km north); the
south-west coast between Ribeira Brava and Pargo, Curral das Freiras and Santo da Serra are filler;
the two gorges are designed, not real; the Encumeada pass point lies about 320 m lower than real;
the slopes between the cores are steeper than on the real island; the north coast bulges about
1 km north around the summit massif; from the bay the summits look closer than on the real island
(see View from the bay).

## Bake (tools/bake/collage)

`uv run python -m tools.bake collage` ports the v5 prototype into the repo (package
`tools/bake/collage`: `layout.py` frozen layout and road links, `real.py` raster and summit fix,
`compose.py` mask and guided Poisson, `gap.py` Funchal gap donor, `roads.py` expressway, tunnels,
galleries and stations, `cover.py` landcover and settlement, `stats.py` measurements,
`preview.py`, `bake.py` files; round 5: `relief.py` relief transfer, `maps.py` shading maps,
`view.py` view from the bay). Inputs come from `.cache/terrarium` (z13) and `.cache/overpass`;
the run is deterministic (two runs give byte-identical files apart from the time stamps in
`meta.json`, checked again in round 5) and takes about 95 s from the cache (compose about 80 s).

Checked against the prototype (2026-11-21): the real raster and the composed 25 m height field
before the relief step (round 5) equal `synth.npz` exactly (max difference 0.0 m, same land
mask). Figures of the bake (round 5 where it changed):

![Collage island v5 as baked by tools/bake/collage](img/world-collage-bake.png)

| | Bake | Criterion |
|---|---|---|
| Land, axis ratio | 174.2 km², 2.11 | 174 ± 3 km², at least 2.1 |
| Core land against the source | max 0.0 m, 0 differing uint16 codes; 14 cores bit-identical to Terrarium, summit with the fix; 1556 coast nodes raised to the 0.1 m land floor | 0.0 m |
| Funchal gap, steepest 0.5 x 1.5 km window | 41.8° (x -0.4 / z -4.8 km; v5 without relief 41.7°) | at most 42° |
| Longest tunnel / enclosed run | 2956 m / 2955 m (round 4: 2924 / 2922 m) | at most 3 km |
| Coast ring | 61.1 km, 24.9 km tunnel, 20.4 km viaduct, 64 min at 16 m/s (round 4: 61.5, 24.2, 17.9 km) | as prototype |
| Fast-travel stations | 21 | 21 |
| Files | 5.54 MB in 10 files (round 5; round 4: 6.1 MB) | under 6 MB |

The output raster is 1281 x 609 nodes at 25 m (x -14.8 to +17.2 km, z -11.2 to +4.0 km): the sea
reaches 1.0 to 1.4 km beyond the land (round 4: 1697 x 1009 nodes, 6 km).
**Funchal against the detail world** (`public/world`, z14
at 8 m, graded): on 34 711 shared land nodes the world lies 0.05 m higher on average, absolute
difference median 0.46 m, p90 1.6 m, p99 4.1 m, max 35 m; 0.6 % of the nodes differ by more than
5 m, all at the shore where the world follows the OSM coastline. 777 collage land nodes are sea in
the world, 42 the other way. The client shows the detail world inside the bay anyway.

**Landcover** (25 m, coarse): OSM landuse/natural inside each core, grown up to 400 m outward for
the natural classes with a ragged noise fade, so the cover does not end at the core rectangle;
urban only from OSM and the building density inside the cores. Rules elsewhere: rock above 52°
or about 1650 m, grass or heath above 1400 m and on plateaus above 1300 m, laurel forest where
the height band 600 to 1400 m (from 400 m on north-facing slopes) and the aspect agree (more in
the north, patchy on the south slopes), exotic forest from 200 to 300 m up, terraces and grass
below. Shares of the land: forest 32 %, grass 26 %, laurel 22 %, urban 10 %, rock 9 %, sand 1 %;
laurel heights p10 / p50 / p90 573 / 842 / 1184 m; 28 788 buildings in the settlement
raster. Round 5 replaced this cover (see Round 5): hand-over band instead of core edges, a rule
mosaic, town spill and villages.

Not ported (cross-checks of the prototype that the criteria do not need): crease and wall
statistics, the straight-coast test, travel-time routing (the view from the bay is `view.py`
since round 5). Not built yet: 8 m patch worlds, hairpins and grading of the mountain roads
(round 5 marks where they are needed). The client loads the 25 m raster
as distant scenery only (no collision outside the bay).

## Technology

**Data format** (world format version 1, revision 5, proposal):
- Each patch is a normal world bake (8 m, graded, OSM 1:1) with its own origin in the core centre
  and `placement: {frame: "bay", offset_m, scale_x}`, like `public/world-airport/` today. The bay
  world stays bit-identical. The rim (150 m) is part of the filler.
- `collage.json`: patches `{name, bbox, origin, offset_m, rect_m, rim_m, places, kind}`, fill
  donors, the gap donor (edge lines, real strip, compression and trend parameters, relief bands),
  coastline polygon and noise (including the v5 coast roughness), gorge floor lines, seam
  parameters (stiff ramp profile, fraction, clip; conflict thresholds; cap noise). `collage.u16`:
  filler at 16 m, encoded like `backdrop.u16`. Objects carry `patch` (null in filler); designed
  roads `generated: true` with per-vertex `tunnel` / `viaduct` / `gallery` / `open_side` flags and
  road height; daylight notches as terrain edits. `locations.json` gets collage x/z plus
  `real: {lon, lat}`; lon/lat is valid only inside a patch.
- `fast_travel.json`: stations `{name, kind, x, z, pair}`.

**Bake steps** (new `tools/bake/collage.py`): read the layout; bake every patch at 8 m (re-bake the
airport world to its rect); fix summit heights; mask (real coast continued in rims, designed coast,
designed coast where real coasts conflict, coast roughness); guided Poisson with stiff ramps, the
gap donor and gorge floor lines at 16 m against the graded patch edges; coast cap with core and rim
relaxation; seabed rule; expressway and mountain roads as edited polylines with the prototype
profile, tunnel chains, daylight and seam galleries, then `grade.py` (hairpins for mountain roads, built in round 7 by `switchback.py`);
landcover in the filler by the existing rules; write the files.

**Client changes:** one terrain interface (`heightAt`, `isWalkable`, shore) that dispatches over the
15 cores, else to the filler grid; piecewise `projection.ts`; one Rapier heightfield per patch plus
one for the filler; tunnels, galleries and viaducts as trimesh colliders; patch worlds load by
distance; fast travel as a teleport between station pairs.

**Budgets:** cores 78.7 km² at 8 m = 1.23 M nodes, 2.5 MB height raw. Filler at 16 m over about
32 x 15 km = 1.9 M nodes, 3.8 MB raw, about 2 MB gzip (assumption: v2 ratio).

## Implementation plan

1. Felix answers the open questions; freeze the layout as `data/collage-layout.json` (patches, rims,
   fill donors, gap donor, coastline, gorge floor lines, junctions, via points).
2. Port `compose5.py`, `gapdonor.py`, `terrain4.py` and `measure5.py` into `tools/bake/collage.py`
   with tests: land in cores unchanged, bay hash unchanged, no rim overlap, no wall over 50 m at a
   core edge, no crease run over 100 m at a core edge or 0 to 600 m outside it (inland), no 0.5 x
   1.5 km window over 46° in the Funchal gap, no straight coast piece over 600 m and at most 3 per
   100 km, seabed rule, every place inside its core, no bore over 3 km, no enclosed run over 3 km,
   every expressway seam crossing covered within 50 m, expressway grade at most 6.5 % over 100 m.
3. Bake the patch worlds at 8 m (airport re-bake, summit fix), compose the filler at 16 m, measure
   again.
4. Client: terrain interface and piecewise projection; bay plus airport first, then all patches.
5. Expressway, mountain roads, tunnels, galleries (open side, daylight notch) and viaducts as
   edited polylines; grade; colliders, portals, fast travel stations.
6. Blender: texture for the smooth filler flanks (Encumeada, Caniçal neck), gorge detail, the
   Caniço daylight notch, remaining single-cell steps (Funchal E, São Vicente E, Pargo N), cloud and
   laurel belt at 800 to 1600 m (also hides part of the summit massif from the bay); playtest ring,
   intro drive, PR1 walk, view from the bay.

## Risks

- Steep filler: p50 30° beyond 600 m from a core (real 20.5°), 18 % above 45° (real 6 %), wall
  density 18 per km² (real 7.6). The crease fix (wider ramps) made the filler slightly steeper than
  in v4. Walkable with sprint and gecko mode.
- View from the bay: the summit massif stands 12.9° above the horizon (real 8.9°). Round 6 puts a
  front ridge in front of it (crest 10.3° under Arieiro), so only the top shows; the cloud belt
  covers part of the rest.
- Axis ratio 2.11, just above the 2.1 floor; any further growth of the middle costs elongation.
- Structures: one designed side notch (Caniço, about 13 m); 8.3 km of viaduct stand over 100 m high
  (VE1 Faial up to 300 m); 39 % of the ring is tunnel (24.2 km in 29 bores), 29 % viaduct. Each bore
  needs portals, interior and lighting.
- Smooth filler: fixed in round 5 by the relief transfer. The price: the filler is steeper
  (p50 34.6 deg beyond 600 m from a core, 22 % over 45 deg; real 20.5 deg and 6 %). The gorge
  floor lines leave a few single steep cells at their ends.
- Villages and the hand-over of the cover are designed (noise and rules), not surveyed. Where OSM
  and the rules disagree over a whole core the core still shows: Paul da Serra (OSM grass on the
  plateau against forest on the designed slopes), Rabaçal (darker) and the summit (lighter heath).
- Steeper filler, floating roads: after the relief transfer 21 open ring vertices lay more than
  6 m above the terrain (v5: 12); round 6 adds road cuts and embankments (7 left; buried open ring
  vertices 70 to 10). The client still lays the deck on max(road, ground).
- The summit core's south edge (z -4.8 km) has a kink in the heights (d2z about 10 m, as in v5);
  the curvature and openness maps show it as a straight east-west line about 5 km long.
- Gap donor: the real relief is compressed up to about 3.9 times along the slope; round 5 adds
  the uncompressed real relief on top (upper half 21 to 26 m cross relief, real 21 to 40 m). The
  gap window is at the limit (41.8 deg of 42): more relief in the east part of the gap would need
  a gentler trend. The summit core seen from the bay stays a smooth dome (real data at 25 m).
- Heights: Terrarium flattens the summits; the fix is a smooth bump to OSM `ele`.
- Airport: the runway extension on pillars is a structure (`airport.py`), not terrain.
- Seabed is invented (no bathymetry) for boat and pirate ship.
- Coordinates: lon/lat has no meaning in the filler.

## Open questions for Felix

1. Size and shape: accept 174 km² (v5 tolerance 180 km²) with axis ratio 2.11?
2. Funchal gap: accept the 1.8 km stepped climb (27.5° mean, steepest window 41.7°)? The summits
   still look closer from the bay than on the real island (12.9° against 8.9° above the horizon):
   accept with cloud, or widen the gap to 2.0 km (about +1 km², axis ratio below 2.1)?
3. Ring: 64 min at 16 m/s (47 min at 22 m/s). Accept, or more fast travel stations?
4. Are the two designed gorges (Ribeira Brava, Ribeira de São Vicente) and an Encumeada pass about
   320 m below the real one acceptable?
5. Pico Ruivo by road: extend the summit patch about 0.7 km north-east to include the Achada do
   Teixeira car park (+1.5 km² of core), or Ruivo stays walk-only from Arieiro?
6. Place points: 12 at 25 Fontes (or the Rabaçal house), 8 at the Monte church (or the cable-car
   top station), 1 at the aerodrome centre (or the terminal)?
7. Mountain access: Paul 28 min, Rabaçal 27 min. Fast travel at the Arieiro car park and on Paul
   da Serra?
8. Real cable cars as extra stations: Garajau (inside), Rocha do Navio, Rancho or Fajã dos Padres?
9. Summit heights: Copernicus GLO-30 for the summit patch (licence to check) or the OSM-ele fix?

The prototype scripts (now ported, see Bake) lived in the session scratch: `collage-v5/layout5.py` (patches,
fill donors, coastline, gorges), `gapdonor.py` (Funchal - summit gap donor), `compose5.py` (mask,
coast roughness, stiff-ramp Poisson, gap donor, gorge floor lines, cap), `terrain4.py` (size, shape,
slopes, edges, creases, coast), `gapwin5.py` and `winstat.py` (window test), `xv4_moved.py`
(creases 0 to 600 m outside the edges), `straight5.py` (orientation-free straight coast),
`measure5.py` (expressway, tunnels, enclosed runs, galleries, travel, PR1, stations), `xv5_check.py`
(cross-check), `render5.py` (this preview), `render_view.py` (view from the bay), `gp_zoom.py`
(zoom images per core), `run_all.sh` (whole pipeline, about 2.5 min). They import
`collage-v3/compose.py` helpers (copied), `collage-technik/collage.py` and `collage-geo/route.py`.
OSM data is cached in `.cache/overpass`.
