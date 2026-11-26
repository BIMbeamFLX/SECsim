# World format, version 1 (revision 2)

Data contract between the bake tool (`tools/bake`) and the web client.
Output goes to `apps/web/public/world/`, generated, not in the repo.

## Generating

```bash
uv sync
uv run python -m tools.bake --out apps/web/public/world
```

Options: `--bbox WEST SOUTH EAST NORTH`, `--cell 8`, `--zoom 14`, `--smooth 0`,
`--cache .cache`, `--locations data/locations.json`, `--no-grade` (keep the original terrain),
`--no-pads` (no building pads).
A run from the cache needs no network and takes about 45 s at 8 m cells, about 60 s at 4 m.
Downloads (height tiles, Overpass responses) live in `.cache/` and are reused.
Fresh OSM data: delete `.cache/overpass/`.

## Section and coordinates

- Default bbox "Funchal bay with Monte": west -16.940, south 32.630, east -16.890,
  north 32.684. About 4.69 x 5.97 km.
- Scale 1:1, real height, no vertical exaggeration.
- Local system in metres: x = east, y = up, z = south (north is -z).
  Origin = bbox centre at sea level y = 0.
- Projection, local equirectangular:
  `x = (lon - lon0) * cos(lat0) * 111320`, `z = -(lat - lat0) * 110574`.

## Files

### meta.json

```
{version: 1, revision: 2, bbox: {west, south, east, north}, origin: {lon, lat}, size_m: {x, z},
 grid: {cols, rows, cell_x_m, cell_z_m},
 height: {file: "height.u16", scale_m: 0.1, offset_m: -100},
 landcover: {file: "landcover.u8", classes: {"0": "unknown", "1": "sea", "2": "urban",
   "3": "forest", "4": "farmland", "5": "grass", "6": "sand", "7": "rock", "8": "scrub"}},
 roadmask: {file: "roadmask.u8", scale: 1/255},
 sea_level_m: 0, generated_at, sources: [{name, license, attribution, url}]}
```

Additional, not part of the contract: `terrain` (zoom, smoothing, coast method, `grading` with
counts and cross slope before/after, `null` with `--no-grade`), `assumptions`
(list of assumptions), `stats` (counts of the run).
`terrain.grading.harbour` is `{harbour_nodes, nodes_changed, change_max_m}`: land next to
marina water is levelled to the quay top (2.2 m) with a bank of at most 35 % behind it
(`tools/bake/harbour.py`). Small, cut-off sea specks under 24 nodes become land.

`version` stays 1: revision 2 changes no existing field. New are `revision`, `roadmask`
and the graded heights. A client for revision 1 loads the world unchanged.

### height.u16

- uint16 little-endian, row by row. Row 0 = north edge, column 0 = west edge.
- Node-registered: `cols x rows` samples over the full extent.
  `x = -size_x/2 + col * cell_x_m`, `z = -size_z/2 + row * cell_z_m`.
- Height in m = `value * scale_m + offset_m`.
- Cell size about 8 m (default). Sea lies below 0, land at least +0.5 m.
- From revision 2 the terrain is graded along the roads and under buildings,
  see "Rules in the bake". Sea nodes and the coastline stay untouched.
- `--cell 4` is possible (1173 x 1494 nodes, height.u16 3.5 MB instead of 0.9 MB). The client loads
  it, but on 2026-11-20 it exceeded the draw-call budget of that time (terrain tiles count
  64 cells, so four times as many tiles). That is why 8 m stays the default. The frame limits
  are in `apps/web/src/config.ts` (`maxDrawCalls` low 300, medium 600, high 1200).

### landcover.u8

Same grid, one class ID per node. `0` does not occur in the output.

### roadmask.u8 (extra, from revision 2)

Same grid, one byte per node: weight of the road grading, `value / 255`.
255 = carriageway or shoulder (terrain lies on the road profile), 0 = original terrain, in between
embankment. Footpaths and steps reach at most 128. With `--no-grade` 0 everywhere.
Meant for the client: no grass and no scatter objects on roads, paved ground.
The landcover classes stay unchanged; there is no "paved" class.

### buildings.json

```
{buildings: [{id, ring: [[x, z], ...], holes?: [[[x, z], ...]], height_m, levels?,
  roof_shape?, colour?, roof_colour?, kind, name?, height_source}]}
```

- `ring`: counter-clockwise seen from above, first point not repeated.
  From above means map view. In (x, z) the shoelace area is therefore negative.
- `holes`: clockwise.
- `kind`: value of the OSM tag `building`, `"yes"` if untyped.
- `height_source` (extra field): `tag`, `levels` or `default`. `default` is an assumption.
- `id`: `w<OSM way>` or `r<OSM relation>`, with `_<n>` for several parts.

### roads.json

```
{roads: [{id, kind, name?, width_m, surface?, bridge, tunnel, points: [[x, z], ...],
  layer?}]}
```

`kind` = OSM `highway` value. Lines are clipped to the bbox. `layer` is an extra field.
`oneway` (extra, since 2026-11-26) is `1` when the way may only be driven along its points,
`-1` against them, absent both ways (OSM `oneway`, roundabouts and motorways count as one-way).
The navigation respects it on the scooter; worlds baked before it simply have none.

### features.json

```
{trees: [[x, z], ...],
 areas: [{kind, key, ring, holes?, name?}],
 piers: [{kind, ring?, holes?, line?, width_m?}],
 water: [{kind, ring, holes?}],
 pois: [{name, kind, key, x, z}],
 waterways: [{kind, width_m, points, tunnel, name?}]}
```

- `areas`: OSM areas from `landuse`, `natural`, `leisure`, plus pedestrian areas
  (`key: "highway"`). `kind` = tag value, `key` = tag key.
- `piers`: `man_made` = pier, breakwater, groyne. Area as `ring`, otherwise `line` with `width_m`.
- `water`: water areas, also swimming pools (`kind: "swimming_pool"`).
- `pois`: named objects with `tourism`, `historic` or `amenity`.
- `waterways` (extra): streams and ribeiras as lines.
- `key`, `holes`, `kind` on piers and water are extra fields.

### locations.json

```
{locations: [{nr, name, purpose, lat, lon, x, z, verified: false, ground_m}]}
```

Places from `data/locations.json` that lie inside the bbox. `ground_m` (extra) = terrain height.
Coordinates are unverified.

## Rules in the bake

- **Heights:** AWS Terrain Tiles, Terrarium, zoom 14. `h = R*256 + G + B/256 - 32768`.
  Bilinear onto the grid. Smoothing off by default (`--smooth` = sigma in cells).
  Real resolution of the source about 30 m; zoom 14 is interpolated.
- **Grading (`tools/bake/grade.py`):** all roads except bridges and tunnels are joined into a
  graph with samples every 2 m. The long profile is smoothed along the graph (sigma per class:
  motorway 28 m, main road 20 m, residential street 14 m, service road 9 m, footpath 4 m);
  junctions stay at one height. Joining roads keep the height of the through road over its
  width. Across the axis the terrain is level over carriageway plus shoulder (0 to 2 m per class)
  plus 0.75 cells, then follows an embankment of 1.2 m width per metre of height difference
  (at least 1 cell, at most 12 m). Order: footpaths, service roads, residential streets, main
  roads, motorways; the later class wins. Footpaths and steps act with half weight only. Cut or
  fill of more than 14 m is not applied.
- **Building pads:** under every footprint the terrain is pulled to the mean height,
  at most 2.5 m, in the ring around the footprint at 60 %, edges smoothed once. Roads take
  precedence. Cut and fill are invented, not surveyed.
- **Coast:** from `natural=coastline`, land lies to the left of the direction of travel.
  Fallback: height threshold 0.5 m, then recorded in `meta.terrain.coast_method`.
- **Seabed:** invented. Depth = 0.5 m + 0.10 * distance to land, at most 60 m.
- **Landcover:** OSM areas, order urban, farmland, scrub, forest, grass, rock, sand
  (later ones win). The rest is an assumption: slope > 40 degrees = rock, up to 20 m around a
  building = urban, below 300 m = scrub, above = forest. The slope rule uses the original
  terrain, so that grading embankments do not turn into rock.
- **Building height:** `height` tag, else `levels * 3.0 m + 1 m`, else a table by `kind`,
  else by footprint area. Tables in `tools/bake/rules.py`.
- **Road width:** `width` tag, else `lanes * 3.2 m`, else a table per `highway` class.
- **Discarded:** buildings under 4 m2 or with an invalid ring, buildings outside the bbox,
  `highway` = proposed, construction and similar. Counts in `meta.stats`.

## Sources

- OpenStreetMap, ODbL 1.0, "© OpenStreetMap contributors".
- Terrain Tiles (Mapzen/Tilezen on AWS). Source mix and attribution:
  https://github.com/tilezen/joerd/blob/master/docs/attribution.md

## Backdrop (second bake step)

`uv run python -m tools.bake.backdrop --out apps/web/public/world` (options `--bbox W S E N`,
`--cell 80`, `--zoom 11`, `--cache .cache`). Runs after the main bake, reads `origin` from `meta.json`.

- `backdrop.json`: `{version: 1, bbox, origin: {lon, lat}, grid: {cols, rows, cell_m, x0_m, z0_m},
  height: {file: "backdrop.u16", scale_m: 0.1, offset_m: -100}, sea_level_m, tile_zoom, generated_at,
  sources, assumptions, stats}`.
- `backdrop.u16`: uint16 little-endian, row by row, row 0 = north. Node `(col, row)` lies at
  `x = x0_m + col * cell_m`, `z = z0_m + row * cell_m`. Sea is exactly 0 m.

## Airport patch (intro only)

`uv run python -m tools.bake.airport --out apps/web/public/world-airport --bay
apps/web/public/world/meta.json` bakes a detailed patch around Madeira airport for the opening
cinematic. It runs after the main bake and is git-ignored like the world. Same contract as the
bay (`meta.json`, `height.u16`, `landcover.u8`, `roadmask.u8`, `buildings.json`, `roads.json`,
`features.json`, `locations.json`) with its own origin (-16.775, 32.696). The terrain under the
runway, taxiways and apron is levelled; under the deck it is lowered (the deck itself is not in
the height grid).

- Extra fields in `meta.json`: `airport` and `placement {frame, bay_origin, offset_m {x, z},
  scale_x}`, the map from patch metres to bay metres (`x_bay = scale_x * x + offset_m.x`,
  `z_bay = z + offset_m.z`).
- `airport.json` (version 1): `runway {ref, width_m, length_m, heading_deg, start, end,
  thresholds [{ref, x, z, station_m}], profile {step_m, heights_m}}`, `deck {ring, from_m, to_m,
  thickness_m, area_m2}`, `pillars {diameter_m, items [[x, z, bottom, top]]}`, `taxiways`,
  `aprons`, `terminals`, `assumptions`, `stats`. Pillar positions are a 50 x 20 m grid, not
  surveyed; deck heights come from smoothed SRTM with at most 1.2 % grade.

## Collage island (third bake step)

`uv run python -m tools.bake collage --out apps/web/public/world-collage` (options `--cache .cache`,
`--locations data/locations.json`, `--world apps/web/public/world` for the Funchal comparison,
`--preview PATH` for a PNG). Bakes the compact island v5 of `docs/WORLD-COLLAGE.md`: 15 real 1:1
patches moved together, designed filler between them, sea around. Git-ignored like the world.
From the cache (Terrarium z13, Overpass) about 95 s (compose with relief transfer about 80 s); the
first run fetches building centroids and landuse areas of the patches once (about 80 s more).
Total size (round 5): 5.54 MB raw, 1.28 MB with gzip -9, in 10 files; the client fetches all of
them except `locations.json`, `meta.json` first.

Frame: the bay frame of `world/meta.json` (x east, z south, origin lon -16.915 / lat 32.657).
The Funchal patch has offset 0/0, so bay coordinates are valid there unchanged. Elsewhere
`lon/lat` is valid only inside a core: `real = game - offset`.

- `meta.json`: `{version: 1, kind: "collage", layout: "v5", origin, grid: {cols, rows, cell_m: 25,
  x0_m, z0_m}, height: {file: "height.u16", scale_m: 0.1, offset_m: -100}, landcover: {file,
  classes}, town: {file, cols, rows, cell_m: 32, x0_m, z0_m}, maps: {ao, curvature, rock: {file,
  meaning}}, files: {patches, roads, locations}, sea_level_m: 0, generated_at, sources,
  assumptions, stats, timings_s}`. `stats` holds the shape (land km², axis ratio), core fidelity
  per patch, the Funchal gap window test, the match against the detail world, road figures,
  `road_checks` per link kind (steepest 25 m step of the line and of the drawn deck, also off
  the cores; bore vertices with too little cover; hairpin hints; switchback turns; open and
  viaduct vertices over 2 m under / open vertices over 6 m above the ground as [free, core]), landcover shares, `town_buildings_real_village`, `maps` percentiles and the compose report
  (with `relief`: bands, added heights, gap window after the transfer).
- `height.u16`: uint16 little-endian, row 0 = north. Node `(col, row)` lies at
  `x = x0_m + col * cell_m`, `z = z0_m + row * cell_m` (like `backdrop.u16`). Land is at least
  0.1 m (coast nodes just above 0 are raised one u16 step, `coast_floor_nodes` in meta); the
  sea follows the seabed rule (0.5 m + 10 % of the distance to land, at most 60 m). The raster
  covers the land plus at least 1 km of sea on every side (snapped to 400 m, 1.0 to 1.4 km;
  round 4 had 6 km). The client crops to the land plus 800 m anyway. Core land equals the real
  raster (Terrarium z13 at 25 m; summit core with the summit fix), apart from that coast floor;
  the filler carries the relief transfer (`docs/WORLD-COLLAGE.md`, Relief).
- `landcover.u8`: one class per height node: `1` sea, `2` urban, `3` forest, `5` grass or
  plateau, `6` sand, `7` rock, `9` laurel forest (Laurisilva). Codes match `landcover.u8` of the
  world where they overlap; `9` is new. Inside the cores and their 300 m pad OSM decides; it
  hands over to the rules in a noisy band 300 to 800 m wide, so no core ends at a straight edge
  (where OSM and the rules disagree over a whole core, as on Paul da Serra, it still shows).
- `ao.u8`, `curvature.u8`, `rock.u8` (round 5): shading maps, one byte per height node, same
  grid and order as `height.u16`. `ao`: sky share above the local tangent plane, 0 closed to
  255 open, horizons searched in 16 headings up to 1.6 km (valleys and gorges dark, ridges and
  planes 255). `curvature`: 128 flat, above 128 convex (ridges, spurs), below concave (valley
  floors); `128 + 127 tanh((h - Gauss50 m)/20 m + (h - Gauss150 m)/60 m)`. `rock`: bare rock share
  0 to 255 (slopes 34 to 52 deg, sharp convex edges, the summit belt above about 1650 m, OSM or
  rule rock); 0 at sea, 40 % in towns. Sea nodes: ao 255, curvature 128.
- `town.u8`: OSM building centroids of each core, moved with the patch, counted per 32 m cell,
  capped at 255 (same meaning as `backdrop-town.u8`). Cell `(col, row)` covers
  `x0_m + col * cell_m` to the next cell. Real buildings up to 300 m outside a core count too
  (ragged fade), and the filler gets designed villages (noise clusters near roads, below about
  700 m, slopes under about 30 deg, mostly south side). A cell with 2 or more buildings is
  `urban` in `landcover.u8`.
- `patches.json`: `{version, frame, layout, patches: [{name, kind, places: [{nr, name}],
  bbox {west, south, east, north} (real), real_rect_m, offset_m {dx, dz}, core_rect_m,
  rim_rect_m}], fill_donors}`. Rects are `[x0, z0, x1, z1]`.
- `roads.json`: `{version, frame, section_types {"0": road, "1": tunnel, "2": viaduct, "3":
  gallery}, links, tunnels, stations, junctions, local_roads, trails, cable_car}`.
  - `links[]`: `{id, label, kind (ring | spur | real | mountain), a, b, station, length_m,
    drive_m, tunnel_m, viaduct_m, gallery_m, max_grade, longest_enclosed_m, seams, points
    [[x, z, road_y], ...] every 25 m, section [type per vertex], sections [{type, from, to}]
    (vertex runs, `to` inclusive), galleries [{kind, at, from, to, open_side, side_margin_m,
    notch_cut_m?, cover_m}], hairpins [{from, to, rise_m, grade, drive_m}], turns [{at, x, z,
    turn_deg}]}`. The first 20 links form the coast ring, clockwise from Funchal. Gallery kinds:
    `seam`, `chain`, `daylight` (designed rules), `cut` (an OSM tunnel of a real link with less
    than 3 m cover), `cover` (a bore stretch with less than 3 m cover, or an open designed
    stretch still over 2 m under the ground after the earthworks, cut and cover) and `portal`
    (such a stretch next to a bore). `road_y` of a `tunnel` vertex lies
    at least 3 m under the terrain, always. Real links are graded to at most 10 % between the
    junction heights (OSM tunnels and bridges straight between their open ends). Mountain roads
    run on a switchback alignment and are graded to 12 %; inside a core (where the ground of
    the vertex comes mostly from core nodes) they lie on the terrain. `turns` lists their switchback
    turns (over 150 deg within 100 m). `hairpins` marks every stretch that still rises faster
    than 12 % over 100 m, with the driven length it would need at 12 % (`drive_m` of the link
    counts them); after round 7 they only remain where a mountain road lies on core terrain.
    A real link only gets hints when its end heights force more than 25 %. Open designed and
    mountain vertices more than 6 m over the ground after the earthworks are `viaduct`
    (bridges, one vertex wider for the abutments).
  - `tunnels[]`: `{link, label, kind, length_m, portal_a [x, z], portal_b, seam}`.
  - `stations[]` (21): `{name, kind (cable car | airport | tunnel portal), x, z, tunnel_m?, end?,
    pair?}`. Tunnel portals come in pairs (`pair`), the fast-travel jump between them.
  - `junctions`: `{name: [x, z, road_y]}`. `local_roads[]`: OSM main roads inside the cores,
    moved: `{patch, rank (0 motorway/trunk to 3 tertiary), ref, tunnel, bridge, points}`;
    points are whole metres `[x, z]`, simplified to 2 m (Douglas-Peucker).
    `trails[]`: the PR1 ways (whole, 1:1 in the summit core). `cable_car`: the Funchal gondola.
- `locations.json`: `{version, places: [{nr, name, patch, x, z, ground_m, inside_core,
  edge_dist_m, real {lon, lat}, verified}]}`. Places 1 to 21 plus Penha de Águia as `nr` 0.
  Places 2 to 9 keep their bay coordinates.
