# Client architecture

Local frame: x east, y up, z south, metres. Origin and extent come from `meta.json`.

## Layers

`world/layers/index.ts`, fixed init and update order: sky, terrain, backdrop, sea, harbour,
buildings, landmarks, roads, vegetation, props, crowd, traffic, markers.
A layer is `{ name, prepare?(ctx), init(ctx), update?(dt, ctx), dispose() }` and keeps no
state outside what it creates. `init` adds objects to `ctx.scene`; `dispose` removes them and
frees geometries and materials. `prepare` (optional) does tier work ahead without touching
scene or renderer and may return stand-ins whose programs the app links. Put everything under
one root object per layer: top-level scene children added during `init` are what the debug
statistics attribute to the layer.

`WorldContext` (`world/context.ts`) is the only way to reach shared state: `heightAt`, `grid`,
`data`, `physics`; `quality`, `settings` (tier settings from `CONFIG.quality`: `lod`,
`layerTriangles`, `maxTriangles`, `maxDrawCalls`, `textureSize`; triangle budgets live only in
`CONFIG.quality[tier].layerTriangles`); `time`;
`env` (`sunDirection`, `daylight` written by the app each frame; `sunColor`, `horizonColor`,
`envMap` owned by the sky layer); `weather`; `rng(seedName)` (deterministic, never use
`Math.random`); `textures`; `focus` (centre of the shadow area); `assetBaseUrl` (the asset base,
ends with a slash: prefix every asset path with it; see Asset base); `labelsHidden` (set by
`hideHud`: world-space labels such as place names stay hidden).

Zones come from `world/zones.ts` (`worldZones(origin)`: `oldTown`, `centre`, `harbour`;
`isOldTown`, `oldTownWeight`), the one definition roads, buildings and terrain share.

## Light and post-processing

The sky layer owns all light: a cascaded `SunLight` (`render/shadows.ts`; the moon at night),
ambient light from `scene.environment` (PMREM of the sky), town light as a HemisphereLight
(from above, 35 % from below for the figure) that tops the sky fill up to a fixed, near-neutral
floor at night (`TOWN_LIGHT`), a guide light (PointLight over the player, only near the follow
camera, grows through the golden hour and adds a steady `GUIDE_SCREEN` at night; `guideLight`
in `layers/sky/lighting.ts`; it stays visible at intensity 0 by day, so the light count and the
shader programs never change), a fill from two
photographed skies (`layers/sky/hdri.ts`: sun cut out, turned towards the model sun, scaled to
its light level), haze through globally patched fog chunks (`layers/sky/fog.ts`, must be
installed before other layers compile materials, hence sky first; thin haze scatters bluer
and darker than the horizon, `FOG_THIN_TINT`, thick haze turns to the fog colour) and an
exposure that adapts
to the light level (`layers/sky/lighting.ts`, written to `renderer.toneMappingExposure`). The
exposure meters the shade (`REFERENCE_FILL`, `EXPOSURE_RESPONSE` 0.75, capped at 3); the moon
shifts light but does not brighten the frame; once high its light on level ground stays steady
(`moonKeyIntensity`), so the night never brightens from 20:00 to 22:00. Street lamps are 2 to 6 SpotLights of 30 cd
(historic lamps half), cone 1.15 rad, range 18 m.
`ctx.sun` is kept in sync but invisible. Own ShaderMaterials with `fog: true` must include
`fog_pars_vertex` and `fog_vertex`.
Tone mapping is AgX with a mild look, installed once by the sky layer
(`installSceneToneMapping` in `render/post.ts`); nothing maps twice.
The frame loop renders through `render/post.ts` (`createPostPipeline`): medium and high use an
MSAA HDR scene pass (4 samples, 8 on high; at most 2 on integrated GPUs), ambient occlusion, bloom and a final pass
(contrast adaptive sharpening, tone curve, colour grade, vignette, dithering); low runs the
sharpening and grade pass without bloom and occlusion; `?post=0` renders directly. Before the
warm-up, `render/anisotropy.ts` raises every mipmapped texture in the scene to the tier's
anisotropy (capped by the GPU), model textures and backdrop maps included.
Before the first frame, and after `setQuality`, `render/warmup.ts` links all shader programs
and uploads the textures while the loading screen shows progress (`ui/progress.ts`; over the bay
at dusk, `ui-loading` below the asset base, once it has loaded, plain navy until then). Programs
start linking in the background (KHR_parallel_shader_compile) right after each layer is built,
with dark stand-ins for the lights later layers add: street lamps (props) and the landmark
light (`compileScene`). Ground,
sea and sky are always awaited; a slower program of another layer (the building facades, about
10 s on ANGLE/D3D11) gets `LATE_PROGRAM_BUDGET_MS`, then its materials stay hidden until it is
linked (`hideUntilLinked`). Linked programs are kept across `setQuality` (`retainPrograms`), and
so are the shader stage numbers of ShaderMaterials (`keepShaderStages`: a never disposed twin
per source), without which sky and sea relinked at every switch. `prepareQuality(tier)` (game
and debug API) gets a tier ready while the current one keeps rendering: the layers' `prepare`
hooks (vegetation places its plants in slices, `render/slices.ts`; terrain hands over a
stand-in with its splat program) and `precompileForLights`, which compiles the scene's
materials under that tier's lamp count, one root per slice, then again under the current
lights. `setQuality` finishes a preparation under way first; the build then links little.
Without one it compiles the current scene under the new tier's lamp count before it disposes
anything, so the lit programs (all of them relink when the lamp count changes) link while the
layers build. Pier and quay plans are kept per world like the town and the road plans.
Nothing prepares on its own: it costs single frames of 200 to 350 ms on an iGPU, so a settings
menu calls it when it opens. Figures
and scooters hide beyond `AVATAR.cullDistanceM` / `SCOOTER.cullDistanceM`
(`render/distanceCull.ts`).
From a shadow distance scale of 4 (overview shots) the shadow map is static: it is redrawn only
when the camera or the light moves. At street level Low refreshes its cascades every second
frame, Medium every frame, and High at 45 Hz during smooth motion. A teleport, a sharp camera
turn, a sudden lens change or a switch of key light triggers an immediate High refresh. Between
updates the renderer uses the previous depth atlas and its matching cascade matrices.

### Automatic quality (`render/autoQuality.ts`, `render/gpu.ts`)

The frame is fill-rate bound on integrated GPUs (Intel UHD: about 7 ms fixed plus 18 ms per
megapixel on low), not draw-call or CPU bound. So the game steers pixels first and the tier
second, and it does so itself unless the player picks a tier.

- **Start tier**: `main.ts` reads the GPU name from a throwaway context (`detectGpu`,
  `classifyGpu`): integrated, mobile and software GPUs start on `low`, discrete and unknown
  ones on `CONFIG.defaultQuality`. The tier the automatic quality settled on is remembered per
  GPU class (`secsim.quality.auto.v1`, value `class:tier`), because the browser may move the
  page between the two GPUs of a laptop.
- **Render scale**: the scene pass and its passes render at 0.5 to 1.0 of the canvas edge
  (`PostPipeline.setRenderScale`), the final pass enlarges the image and sharpens it more the
  smaller it was (`sharpenForScale`). `stepAutoQuality` is fed every frame interval. Its load
  is the median frame time of the last 0.8 s / 16.7 ms: single slow frames (CPU spikes,
  garbage collection) do not count, since a smaller image does not fix them. It steps down as
  soon as the load passes 1.06 and up when the predicted load of the larger image stays below
  0.94 for 2 s, never sooner than 3 s after a step down. The headroom is read from the frame
  time where the display does not cap it (load below 0.9); behind a 60 Hz display it is
  unknown, so a step up is a try. A try that misses goes straight back. If the old scale then
  holds, that scale is the ceiling and is tried again after a hold that doubles with each miss
  (2 s to 64 s); if the old scale misses too, another program took the GPU and nothing is
  learnt. Behind vsync a median of k display slots (the shortest recent frame) only says the
  frame cost more than k - 1 slots, so such a miss is one step down, not a fall to the floor.
  Changes sit on a 0.05 grid (each reallocates the scene targets), hitches above 100 ms are
  ignored, and nothing moves in the first 2 s after a start or a tier switch.
- **Discrete GPUs** (`autoQualityFor`): the floor is 0.85, and every step down is checked: if
  the frames did not get at least half the predicted gain faster, they wait for the CPU
  (streaming after a teleport), so the step is undone and none is tried again while the load
  stays within 1.25 of that level (at most 15 s). Integrated GPUs skip the check: behind vsync
  a real gain (28 to 22 ms) can show as no change (33 ms both).
- **Tier step**: 6 s over budget at scale 0.5 asks for the next lower tier; 30 s at scale 1.0
  with a load below 0.4 for the next higher one. A tier that was left for being too slow is not
  tried again in the session (`nextAutoTier`), so two rebuilds never alternate.
- **By hand**: the menu (`Auto`, `Low`, `Medium`, `High`), `?quality=low|medium|high` and
  `__secsim.setQuality(tier)` fix the tier at scale 1 and switch the automatic quality off;
  `Auto`, `?quality=auto` and `setQuality('auto')` switch it on again. `?scale=0.75` sets the
  scale of a fixed tier (measurements). `getState().render` reports `tier`, `auto`,
  `renderScale`, `pixelRatio`, `gpu`, `gpuName` and the median `frameMs`.
- **Integrated GPUs** also get a pixel budget of 1.4 megapixels before the scale
  (`pixelRatioFor`, `CONFIG.render.integratedMaxPixels`) and at most MSAA 2
  (`postSettingsFor`): MSAA 4 costs the Intel UHD about 7 ms a frame, MSAA 8 about 16.

What the cheap paths are, all measured on the Intel UHD at 1334 x 1000:

- Low compiles the building material with `SEC_FACADE_LITE` (`buildings/material.ts`,
  `facade.glsl.ts`): one texture read per wall or roof pixel, flat weathering noise, no normal
  and ORM maps, no peeled plaster and fortress rock, a flat room colour behind the glass, the
  sky colour instead of the environment mirror. D3D runs every branch that reads a texture for
  every pixel, so these are compiled away, not skipped at run time. Windows, shutters,
  balconies, shop fronts and painted shadows stay. 2 to 6 ms.
- `installDarkLightSkip` patches three's light loop: a point or spot light whose colour is zero
  at a pixel (a lamp by day, a pixel outside the cone) skips its BRDF. No pixel changes; about
  1 ms on low. Hiding the dark lamps would save about 2 ms more but relinks every lit program
  at dusk; not done.
- The canvas is not multisampled while the post chain runs (it antialiases its own target and
  draws one triangle to the canvas), and on low the final pass reads the resolved scene
  directly instead of a copy (the copy only protects the bloom). 1 to 2 ms together.

Numbers (Intel UHD, headless Chrome with `--force_low_power_gpu`, CSS 1334 x 1000 at device
pixel ratio 1.3, day, GPU time per frame from the Windows GPU engine counter; courtyard /
waterfront / Old Town / Monte):

| Setting (on mains power) | Scene pixels | GPU ms | fps, vsync off |
|---|---|---|---|
| before: default (medium) | 1734 x 1299 | 45 / 51 / 65 / 53 | 12 / 9 / 14 / 17 |
| before: low | 1334 x 1000 | 22.0 / 20.1 / 27.7 / 21.9 | 38 / 43 / 32 / 39 |
| low, scale 1.0 | 1334 x 1000 | 15.1 / 18.0 / 17.0 / 16.6 | (under foreign load) |
| low, scale 0.6 | 800 x 600 | 8.2 / 9.6 / 11.2 / 9.0 | 67 / 68 / 53 / 64 |
| auto (low, settled scale) | 0.75 / 0.55 / 0.5 / 0.65 | 9.1 / 8.5 / 8.9 / 10.1 | 84 / 86 / 80 / 74 |
| auto, median load, walking | 0.7 / 0.7 / 0.75 / 0.85 | 12.5 / 10.9 / 10.0 / 12.5 | 66 / 76 / 79 / 68 |

The last row is the controller with the median load (20 s walking per place, others on the GPU
below 1 %, fps as median): it no longer sits at 0.5 when only CPU spikes are slow. With vsync
on, the frame time p95 stays at 17 to 21 ms in all four places, and the scale moves in single
0.05 steps that follow the scene, no back and forth. On the RTX 4080 a forced CPU stall after a
teleport (CPU throttled 6x for 10 s) took the old controller to 0.5 for about 16 s; now 0.85
for about 2 s, then 1.0 again.

On battery the laptop clocks the iGPU down by about half: the same build at scale 1.0 took
22.5 / 31.2 ms (courtyard / Old Town, before: 31.1 / 34.1), and the automatic quality ends at
the smallest scale with 43 / 38 / 42 / 55 fps. 60 fps on battery is not reached: at scale 0.5
the cost left is the fixed part (vertices of about 0.3 to 0.7 M triangles, the shadow cascades,
the final pass at canvas size, the browser), not pixels.

60 fps needs about 11.5 ms of GPU time. Low at full size does not reach it anywhere; the
automatic scale settles between 0.5 (Old Town) and 0.75 (courtyard). The remaining cost at
full size is the window code of the facades (about 4 ms in the Old Town and on Monte) and the
terrain splat shader (up to 4.5 ms where ground fills the view); neither is trimmed yet.

## Distance level of detail

Thresholds are sizes on screen, not metres alone (`render/screenLod.ts`): layers tune their
distances for the reference view (1080 px high, 50 degrees) and multiply them by `viewScale`
of the drawing buffer and the lens, held steady by `steadyViewScale` so the sprint lens does
not flip levels. Every switch has a hysteresis band.

- terrain: a level shows while its measured error stays below `LOD_ERROR_PX` pixels (3.5, 3,
  1.5). The simplified levels keep the nodes on quay edges and cliffs and drop even ground;
  levels by stride held whole tiles at full detail for one steep node. Measured 2026-11-26
  on medium: 110k to 157k triangles by stride, 39k to 46k simplified, at the same bound.
  Tiles out of view are hidden by their boxes (`ChunkGroup.update` with a frustum), plus the
  shadow range where the terrain casts shadows.
- terrain over roads and under buildings: roads and building bases stand on the true ground.
  Each level also measures how far it rises over a road node and sinks under a building's
  foundation (`terrainCare`, `tileSurfaceErrors`, one-sided), and those may reach only
  `LOD_COVER_PX` (2 px) where the surface error reaches its bound (`switchErrorM`). On the
  baked world that cuts road samples hidden beyond 2 px from 2.2 % to 0.1 %, for about 7k to
  13k more terrain triangles on medium.
- tile plan: about 1 s of meshoptimizer work per world and stride, in slices. While the layers
  are built (`setBuildingLayers`, no world frame is drawn) slices run 100 ms, otherwise 6 ms,
  and they yield by message task, not by the clamped nested timeout.
- terrain seams: neighbouring tiles simplify their shared edge on their own, so two levels
  can lie metres apart along it (14.9 m measured on the baked world). Each level hangs a
  skirt deeper than its own error plus the largest error of any level (`seamSkirtDepth`).
- vegetation: billboard chunks beyond `facingM` (450, 650, 1500 m) draw one camera-facing quad
  per plant instead of two crossed ones (`aFace`, widened and lit like the pair); chunks out
  of view are hidden. A plant hands over from its mesh to its billboard by its height
  (`handoverM`, 30 m per metre, `uSecStart` per model): a tree of 9 m keeps its mesh to
  `midM` as before, a shrub of 4 m becomes a billboard at 120 m.
- figures: a mesh above `AVATAR.simple.minTriangles` gets a level reduced to a quarter at load
  (`render/simplify.ts`, index only, skinning intact), shown below `belowPx` of height on
  screen (110, 90, 45 px by tier: on high the full figure within 50 m); the main view
  decides, shadow passes follow.
- buildings: four mesher levels. Beyond `FAR_MASSING_M` (1300 m in the reference view) a
  block of 4 x 4 chunks draws its far massing (level 3: outline straightened within 1.2 m,
  one roof plane at half the rise, lit like a slope; 10 triangles for a rectangle instead of
  14; buildings under 2.5 px left out). The two massing levels of a block cross-fade by
  dither over 0.6 s (`uFade`, complementary pixels, one program). Blocks, chunk massing and
  the simplified level (1) are indexed by wall direction (`buildings/sectors.ts`) and draw
  only the walls that can face the camera: no pixel changes, the block stays one draw call.
  Level 1 casts no shadow: it starts at `lod.nearM`, beyond the shadow range on every tier.
- roads: far ribbons drop the cross-sections of straight, evenly graded stretches
  (`keptCrossSections`: 0.35 m sideways, never more than 0.3 m under a dropped sample, less
  than the lift). Mid-range surfaces weld the pieces cut along the terrain triangles and
  simplify them within `MID_ERROR_M` (0.12 m).
- distant island: houses are grouped by ground cell (2 km) and draw a far house (walls and
  one roof plane) beyond `HOUSE_FAR_M`; its roads and the ocean disc are sorted by compass
  sector (`ringIndex`) and draw only the sectors in view, in one call; the ground clumps are
  laid out only inside the view wedge and again once the camera has turned 10 degrees.
- far blocks, far road tiles and billboard chunks are hidden by their boxes, not their
  spheres.

`__secsim.distanceStats()` gives triangles and draw calls per layer and distance band.

## Layer notes

- terrain: tiles of 32 cells (`BAY_TILE_CELLS`; the airport scene keeps 64 and strides).
  Level 0 is the regular grid, the further levels are that grid simplified at load
  (`adaptiveTileLevels`, meshoptimizer, corners locked, error measured against the grid),
  skirts on every open edge; see Distance level of detail. Splat maps
  from `layers/terrain/maps.ts`; lighting normals from a relief texture, equal on all LODs.
  A third splat map `splatC` holds the old town (R, calçada) and lawn-free urban ground (G).
  Paved layers: `PAVED` = concrete, `SETTS` = cobble_basalt, `CALCADA` only in the old town.
  The paved share snaps to all or nothing along a ragged line (`secPavedSnap`, widening with
  the pixel footprint), so paving ends at an edge instead of tinting the setts moss green where
  the 8 m raster blends town into lawn.
  In the last 260 m before the bay edge the terrain blends into the backdrop ground colour
  (`bdGround`, `BACKDROP_GROUND_GLSL` in `layers/backdrop/material.ts`).
  All tiles and levels are one BatchedMesh (one call), drawn at render order 0.5: after the
  other opaque layers, so the depth test rejects the ground under buildings, roads and plants
  before the costly splat shader runs (half the GPU time of the scene pass on an Intel iGPU),
  before sea and backdrop (1). The LOD distance scale is solved each frame before the tiles
  switch (`solveLodScale`, levels picked as `selectLevel` picks them, 93 % of the budget), so a
  turn never overshoots; it drops at once and rises only to what a view 0.7 rad wider on each
  side allows, and only by more than 15 % (`nextLodScale`), so turning back and forth does not
  switch the tiles each time. Loop bounds add the uniform `secNoUnroll` (0) so D3D does not
  unroll them (link 4.0 s to 1.8 s).
- backdrop: the compact collage island (`public/world-collage/`, `docs/WORLD-COLLAGE.md`),
  25 m, cropped to the land plus 800 m of sea (`layers/backdrop/collage.ts`); falls back to the
  real island at 80 m (`backdrop.json`) if the collage was not baked, `?island=real` forces it.
  One island per root (`layers/backdrop/island.ts`): terrain tiles merged into blocks of 3 x 3
  tiles (one draw call each), apron on the bay edge, suburb houses (town raster in the cores,
  lattice houses in the filler next to the bay), far roads (`backdrop/expressway.ts`: deck,
  viaduct piers, galleries, tunnel portals, core main roads by tier), night lights as points
  (`backdrop/lights.ts`: town raster and road lamps, one draw call) and the cloud belt at 800 to
  1600 m (Felix 2026-11-21; puffs breathe over about 20 min, thin at night, lit from below by
  the town; they thin out over 240 m above the ground below them, lean back to face a camera
  above them and dissolve at their base; from above the fold of a puff fades out and it is lit
  as one cumulus dome). Seen from above (camera over 950 m) one plane at 1440 m draws the sea
  of cloud (`backdrop/cloudsheet.ts`, one draw call, collage only, hidden below): each pixel
  marches its sight line down the slab to 1170 m (4, 6 or 8 samples by tier, start jittered
  by a smooth noise, self-shadowed towards the sun), so it shows no slices or seams; it is
  broken where the cover is thin, thinning out over 340 m above
  the ground and 600 to 1500 m from the bay, and towards every such edge only the thickest
  billows stay (`SHEET_EDGE_BREAK`), so a basin holds tufts instead of a plate with a rim and
  from the summits the town shows below the bank as it does from the bay. The material colours the collage by its landcover
  (`backdrop/cover.ts`, class 9 is the dark laurel canopy) from 120 to 650 m beyond the bay
  edge, so the seam keeps the terrain's edge colour. Over the same fade it adds what the 25 m
  raster lacks, per pixel: gullies and spurs along the fall line (`bdFlow`, 120 m and 42 m;
  they only tilt the light, so plants and rock follow the raster slope), bare rock from the
  baked rock map and on raster faces steeper than about 55 degrees (under forest only part of
  them) with soft basalt banks and greyed tuff beds, the baked openness on sky and
  bounce light, the curvature on the albedo, and ridge shadows traced towards the key light
  over a half-float height texture (`backdrop/shade.ts`). Steps per tier in
  `BACKDROP_TIERS[tier].detail` (low: no shadows, no fine gullies). The collage loads
  `ao.u8`, `curvature.u8` and `rock.u8` (meta.json `maps`, fetched ahead once:
  `prefetchCollage`); without them the material shades from the height field alone.
  Everything counts against `layerTriangles.backdrop`.
  `islandControl(scene)` (`backdrop/switch.ts`) shows, builds and frees the islands; the intro
  uses it to fly over the real island first (Cinematic below).
- buildings: `layers/buildings/`; chunk LOD near/mid/far, detail meshes built on demand; blocks
  of 4 x 4 chunks draw the far massing in one call. Named `service` buildings are stations
  (`isStation`: the cable car halls) and multi-storey car parks show their decks: both get the
  modern glazed facade instead of a blank box. Walls match the collider (`mesh/buildings`).
  Far blocks fill what the chunks leave of the layer budget, nearest first
  (`fitBlocksToBudget`).
- landmarks: hand-built places (cowork, Barreirinha) in `layers/landmarks/`;
  `applyLandmarkSites` (called in createGame before physics) swaps their OSM buildings for
  footprints of kind `landmark` (collide, skipped by buildings) and adds paved clearings
  (`pedestrian` areas, no plants). Near/far mesh per site, one pooled PointLight at night (kept
  in the scene at intensity 0 by day). Props place no cafe set at a POI inside a landmark.
  The coworking courtyard also shows the tech and barbecue models of
  `public/assets/models/cowork-tech` (`landmarks/coworkTech.ts`, built by
  `tools/blender/asset_devices_build.py`, `asset_cowork_build.py`): items stand on the paving
  (lowest corner of the footprint), on each other, on a long table, under a
  pergola beam or on its slats; each shows lod0 near and lod1 further out, nearest first within
  `TECH_BUDGET` (8k high, 6k medium, 3k low with lod1 only); one BatchedMesh per material, the
  devices share one atlas; tables, rack, grill and fire pit get box colliders. Missing files
  leave the courtyard as it was.
- roads: `layers/roads/`; ribbons cut to the terrain triangles, three LOD steps, bridges, stairs,
  tunnel portals, retaining walls. Surface looks in `roads/materials.ts` (`SURFACE_LOOK`: tint,
  contrast, `grey`): setts are dark grey basalt and footways grey concrete, both pulled off
  the brown and olive of their scans; setts lanes darken towards their sides. `buildBridgeColliders` feeds the physics world. Free deck
  ends reach along the continuing way to the top of a blurred bank (`landingPoints`); parapets
  give way where another deck joins at the same level (`RoadPlan.joined`). Stairs end at the
  edge of the way they join (`stairSpan`), with no paved ribbon below; valley-side parapets
  stand at kerb height. Stairs: full flights near, a shaded ramp per flight at mid range
  (`buildStairRamp`), a minor far ribbon beyond (`farClassOf`). The far ribbons and structures
  are one batch each.
- sea and harbour: `layers/sea/waves.ts` (`waveHeightAt`, `wavesGlsl`) is for everything that
  floats. Piers are planned in `world/mesh/piers.ts`; the same solids are rendered, collide
  (`physics.pierColliders`) and are walkable over water (`createPierIndex` in the controller).
  A rubble mound is sea where it lies under the water (below `CONFIG.shore.minLandHeightM`):
  the shore lock stops a figure and a scooter at its waterline, not at its outline out in the
  sea.
  Quays (`world/mesh/quay.ts`): a vertical face on the waterline and a flat cap over the
  terrain slope behind it, 2.2 m next to marinas (equal to `quay_top_m` in
  `tools/bake/harbour.py`) and 1.25 m along the town; where the cap would end above lower land,
  beside a natural shore or a lower quay it ramps down over its last terrain triangle to a
  0.15 m kerb (`QUAY.kerbM`). Rendered per chunk with a near level (coping, wet band) and a far
  level (one quad per face); one collider `quay` in `physics.pierColliders`. Piers have a far
  level beyond `lod.nearM`: rubble on a 6.5 m grid, no kerbs. Gangways are planned with the pontoons (`PierKind` `gangway`).
  `layers/sea/shelter.ts` marks calm marina water in the alpha channel of the depth texture.
  Breakwaters on a mole plateau have a paved crown: rubble over land at least `PIER.crownLandM`
  above the water is flat (`isCrown`), and `buildCrownPaving` lays grey concrete exactly on the
  terrain triangles of the plateau within `PIER.crownReachM` of a breakwater. Along every
  breakwater edge at the waterline with water outside, an armour apron (`mesh/apron.ts`) runs
  6.5 m down to 2.6 m below the water (render only); no quay wall stands within
  `PIER.rubbleQuayClearM` of such an edge (`apronFaces` in `mesh/piers.ts`, the one test both
  use), unless a deck is near; a berth beside a mole whose outline lies inland keeps its quay.
  The low tier draws no apron (its coarse terrain would cover it) and keeps those quay walls
  (`DETAIL[tier].aprons`, `quaySiteOf(plans, grid, false)`); the collider keeps the medium
  outline on every tier.
  Loose armour (`harbour/armour.ts`) lies only
  on rubble over water, off land, decks, jetties, pontoons and gangways: 60 % of the tetrapods
  and half the boulders on the aprons (units from the waterline up), the rest on the mounds.
  The pirate ship has a convex hull collider.
- street furniture (`layers/props/street.ts`): bins, containers, recycling bells, utility
  boxes, road signs, bus shelters, kiosks, planters, aircon units and wall lamps from
  `public/assets/models/street` (`tools/blender/asset_street_*.py`); placed by rules on roads,
  junctions, POIs, areas and old town facades, one Scatter with a material per model; low
  quality loads and places only the bins. Wall lamps glow and light like street lamps. The
  vegetation layer also reads `street/veg` for strelitzia, hydrangea, agave and aloe.
- vegetation and props: per-plant LOD with pooled instances and impostors; triangle budgets
  only in `CONFIG.quality[tier].layerTriangles`. Ground cover (tufts, blossoms) keeps off what
  the terrain shader paves, whatever a mapped park says (`isPavedGround` in
  `vegetation/grass.ts`: built-up town, road verges, quay and promenade level). Scattered and wall plants keep 14 m clear of
  every place point (`PLACE_CLEARING_M`, mapped trees stay), so story shots stay free. Street lamps have solid posts
  (`layers/props/posts.ts`, collision group bit `POST_GROUP_BIT`). Real models come from `public/assets/models/{veg,props}`
  (`tools/blender`); procedural stand-ins are drawn while they load or if they are missing.
- props, monte-mercado (`layers/props/montemercado.ts`, models in
  `public/assets/models/monte-mercado/`, meshopt, so the loader sets the MeshoptDecoder): the
  Funchal cable car along `cable_car` of `world-collage/roads.json` (`props/cablecar.ts`:
  pylons at the bends, spans of at most 260 m, rope 10 m over ground and roofs, pylon models
  stretched above 1 m to their height, one batch; the rope as lines; about 40 gondolas every 160 m
  at 4 m/s from 9 to 18 h, three levels), market stalls in the courtyard of the market hall,
  along its walls next to the place marker and at the `marketplace` POIs, three basket
  sledges at the Monte sledge start, a kick scooter and a skateboard at the cowork gate and the
  flat (`props/stalls.ts`). Stalls, sledges and pylons have post-group colliders.
- crowd: passers-by (`layers/crowd/`). `placement.ts` plans walkers on pedestrian streets,
  footways and the pavements of main and side roads (pedestrian 12 m, main road 25 m, side
  road 60 m per walker by day, x1.6 in the old town and on the promenade, x0.3 at night),
  guests on the cafe chairs (props publish them as `userData.seats`; the Barreirinha terrace
  chairs come from `crowd/seats.ts`) and groups at viewpoints and by the market. Walkers and
  groups keep `PLACE_CLEARING_M` (14 m) off the place points; `setCrowdHold(circles)` clears
  story routes. A walker's position is a function of time (back and forth along its stretch of
  at most 240 m). Figures from `public/assets/models/crowd` (`tools/blender/asset_crowd_*`):
  skinned near the camera (LOD0 1500 / LOD1 450 triangles, clips idle, walk, sit, wave),
  instanced impostors beyond (512 px atlases on every tier; 8 directions x 8 walk phases, idle,
  sit; albedo, tint mask, view normal). Tints per person (top, bottom, skin) through the
  `_REGION` vertex attribute. No colliders; the camera clips figures away like foliage.
  Budget `layerTriangles.crowd`.
- traffic: standing vehicles (`layers/traffic/`): parked cars on one kerb, taxi ranks, buses,
  scooters at cafes; placement pure and cached per world and tier; Scatter with three levels,
  paint per instance (`aPaint`), lamps at night for taxis and buses (`aGlow`); one cuboid per
  vehicle in the lamp post group, so the camera ray ignores them and the camera clips them
  away (`softOccluderRoots`). Models: `public/assets/models/vehicles`
  (`tools/blender/asset_vehicles_build.py`, `asset_meshopt.mjs`). No moving traffic yet.
- harbour and coast kit (`layers/harbour/kit.ts`, `coast.ts`, `coastKit.ts`): models from
  `public/assets/models/harbour` (`tools/blender/asset_harbour_build.py`, `_pack.py`),
  meshopt geometry and WebP textures, `lod0_<px>.glb` per `textureSize`. When loaded, four
  rocks and a tetrapod draw the planned armour pieces (stand-ins keep `count` 0), crates, drums
  and lifebuoys stand every 25 m on harbour quay caps (not on town sea walls or roads), red
  (breakwater) and green (jetty, groyne) light towers on lit pier heads flash at night, lateral
  marks, a light buoy and mooring buoys ride the swell, 12 to 36 gulls circle over the sea
  within 400 m and a few sit on the copings (none at night), and a third of the calm sailing
  berths hold motor cruisers through one more `BoatFleet`. Pools per set and level are refilled
  every frame, nearest first, within `KIT_DETAIL[tier]`.
- physics (`physics/world.ts`): Rapier world with the terrain heightfield and colliders that
  match what is drawn: buildings, piers (`physics.pierColliders`), bridge decks
  (`buildBridgeColliders`), one ramp per staircase (`buildStairRamps`), retaining walls and
  parapets (`buildWallColliders`). The props layer adds the table tennis table and lamp posts.
  `physics.groundBelow(x, z, yHint?, { reachM, stairs })` is the one ground height for scooter,
  placement, teleport and dismount: terrain plus bridge decks, piers and stairs, up to
  yHint + reachM (default 1.5 m) or the highest surface without a hint; `physics.onStructure`
  marks decks over water as standable. `physics.castRay` is the camera ray and ignores lamp
  posts.
- camera (`player/camera.ts`): colliders pull the camera in; foliage, the ship and props
  (`CONFIG.camera.softOccluderRoots`) are cut away through the near plane
  (`player/occlusion.ts`). Wall colliders end at the wall top, so roof volumes from the
  footprints (eaves, highest possible ridge, flat roofs only a parapet, courtyards open) pull
  it in too. A camera pushed against a wall slides further in while it would hang at awning
  height within 1.2 m of a facade, and its near plane moves to 1 m.
- guided shots: `rig.setGuide({ eye, look })` blends the view into a story shot (0.9 s),
  pans between close poses and cuts between far ones; `setGuide(null)` gives it back. Look,
  zoom or walking 1.2 m ends a shot at once until the next null. A shot whose subject hides
  behind foliage the near plane cannot cut, or that a wall would pull in, turns about the
  subject to the nearest clear view (`GUIDE.turnsRad`, up to 1.05 rad).
- markers: the light pillar fades out near its axis, a ground ring marks the spot; labels are
  depth-tested, so walls and buildings hide them (Felix 2026-11-21), lifted clear of the roofs
  at their axis (`labelLiftM`), sized by distance (`labelScale`) and decluttered in screen
  space. While a goal beacon names a place (`setSuppressedMarkerLabels`), its label and pillar
  are hidden. The label of a spot beacon (table tennis) is depth-tested too and fades out with
  its column and ring between 90 and 140 m (`SPOT_BEACON_RANGE`), so it never shows across the
  bay; a town waypoint (flat, cowork, `WAYPOINT_HEIGHT_M`) stays readable through walls.
  The axis stands at `placeMarker` (`layers/landmarks/places.ts`): hand-picked spots per place
  as offsets from the OSM point (`PLACE_ANCHORS`), else the OSM point when the ring is off
  every wall, else the nearest point 3.5 m clear of building boxes and mapped trees. `teleport`
  and `arrivalOf` use `placeArrival` (`player/shore.ts`) next to the marker; `teleport` faces
  the place. The HUD measures to the marker.

## Asset base (`src/assets.ts`)

Binary assets are hosted centrally (Felix, 2026-11-22); which server is still open. The client
reads every model, texture, sky and world file relative to one asset base: `ASSET_BASE`, from
`VITE_ASSET_BASE` at build time (an absolute URL such as `https://cdn.example.org/secsim/`, or a
path), else the app base (`import.meta.env.BASE_URL`), so a local checkout serves everything
from `public/` as before. `main.ts` passes it as `assetBaseUrl` to the intro and the game; the
world loader and the collage prefetch use it too, and so do the UI fonts (`assets/fonts/`,
`src/fonts.ts`). Code-shipped files stay with the app (`appBaseUrl`, `APP_BASE`): `credits.json`,
the favicon, `licenses/` and the `?world=fixture` data in `world-fixture/`. Every `models/` file
loads from the asset base, never from the app base (`tests/asset-bases.test.ts`).

In the browser both bases are resolved once against `document.baseURI`, so every URL built from
them is absolute. A relative base (`./` or a path) inside a CSS custom property
(`--art: url(...)`, see `cssUrl` in `src/art2d.ts`) would otherwise resolve against the
stylesheet in `_app/` and ask for `_app/assets/art2d/...` (404 in a build served from a
sub-path).

```bash
VITE_ASSET_BASE=https://cdn.example.org/secsim/ corepack pnpm build
```

Below the asset base: `assets/` (pipeline output: textures, sky, built models, the cast in
`assets/models/cast/`, the roster figures and the player figure in `assets/models/roster/`),
`models/` (15 files still in git, 12.9 MB: `gigi.glb`, the documented fallback; `scooter.glb`;
`story/pablo.glb`; and in `world/` the rivers, Santa Luzia, the Zona Velha coast, the forts, the
carrack and the liner, `basalt-masonry.jpg` and `waterfront-reflections.webp`) and `world/`,
`world-airport/`, `world-collage/`. Asset audit 2026-12-02 step P5 moves the `models/` files,
all but `gigi.glb`, into `tools/assets/own.json`. Hashed app chunks are written to `_app/`
(`build.assetsDir`), apart from the hosted `assets/` tree. The server must mirror that layout and send CORS headers
(`Access-Control-Allow-Origin`) when it is another origin than the app. The repo keeps only
manifests and build scripts: `tools/assets/manifest.json` (downloads), `tools/assets/own.json`
(own builds and roster files, see `docs/ASSETS.md`).

## Chunks

`world/chunks.ts`: the world is cut into square chunks (`CONFIG.world.chunkSizeM`, 256 m).
`groupByChunk(items, position)` buckets objects, `ChunkGroup` holds one object or a list of
detail levels per chunk with a bounding box. Call `group.update(camera.position, frustum?)` in
`Layer.update`; it shows the level for the distance (`setLodDistance`, `setLodScale`, hysteresis)
and can hide chunks outside the frustum (plus `cullMarginM`, for shadows). `dispose()` frees all.
`group.batch(accept?)` merges the static meshes of the levels into BatchedMeshes
(`render/batch.ts`), one draw call per pass and material; level switches then toggle instances.
A level that was a mesh itself becomes an empty placeholder; meshes added later stay ordinary
children. `hideChunk(chunk)` hides a chunk until the next update. Not for soft occluder roots
(`player/occlusion.ts` ignores wide batches) nor for materials shared with unbatched meshes (a
second program variant).

## Textures

`render/textures.ts`: `ctx.textures.get(name)` or `getTextureSet(name, quality)` returns a shared
`{ map, normalMap, roughnessMap, aoMap, metalnessMap, repeatMeters, meanColor }`. Owned by the
registry: do not dispose. UVs are in tiles: metres / `repeatMeters`. For another repeat use
`texture.clone()`. `roughnessMap`, `aoMap` and `metalnessMap` are one packed image: AO in R,
roughness in G, metalness in B.

Generated names (`render/texgen.ts`, seamless, size per tier): asphalt, cobble_basalt, calcada,
concrete, plaster, roof_tile, basalt_rock, soil, grass, forest_floor, sand_dark, pebbles, wood,
water_normal. `plaster` is near white, tint it with `material.color`.

Downloaded sets (`tools/assets`) replace or add names through
`public/assets/textures/manifest.json`; until their files are loaded a generated stand-in shows.
They add coast_rock, stone_wall, roof_tile_b, palm_bark, grass_sparse, grass_dry, soil_leaves,
grass_lawn and moss. One entry (shortened):

```json
{ "version": 1, "textures": { "calcada": {
  "asset": "PavingStones151", "source": "ambientcg", "license": "CC0-1.0",
  "repeatMeters": 5.4, "mean": [119, 110, 99],
  "sizes": {
    "2048": { "map": "calcada/diff.jpg", "normalMap": "calcada/nor.jpg", "arm": "calcada/arm.jpg" },
    "512": { "map": "calcada/diff_512.jpg", "normalMap": "calcada/nor_512.jpg",
             "arm": "calcada/arm_512.jpg" } } } } }
```

`render/texfiles.ts` validates it and picks the size per tier (`FILE_TEXTURE_SIZE`: low 512,
medium 1024, high 2048). The terrain reads at most 1024 px, except for sets other layers draw
at the same tier (`SHARED_TERRAIN_SETS` in `layers/terrain/material.ts`), so no set is loaded
at two sizes.

Plans that depend only on the world data survive `setQuality` (WeakMap per WorldData): town
plans and far massing (buildings), road network, blockers and structures (roads), splat maps
(terrain), plant placement per tier (vegetation, also placed ahead by `prepare`). Texture files
load as ImageBitmaps decoded off-thread with flipped rows (`texture.flipY = false`); built-in
sets larger than the stand-in are generated by a worker pool (`render/texgenPool.ts`). Stand-in
canvases use willReadFrequently: the terrain reads them back.

## Files per quality tier

Every large file has a copy per tier; only the tier's copy is loaded.

- Texture sets: `sizes` above.
- Bark photo of the plants: `diff_512.jpg` or `diff_1024.jpg` by atlas tile size
  (`layers/vegetation/bark.ts`).
- Sky HDRIs: `assets/hdri/<name>_<width>.hdr` with width 256, 512, 1024 for low, medium, high
  (`layers/sky/hdri.ts`), the 2048 px original as fallback.
- Props: `lod0_512.glb` (and `lod0_1024.glb` where the source is larger) next to `lod0.glb`,
  listed under `files` in the prop's `manifest.json`; `pickDetailFile` in
  `layers/props/library.ts`. The prop index `props/manifest.json` is fetched once.
- Character files (`assets/models/roster/`, `assets/models/cast/`, `models/gigi.glb`) are
  downloaded once and shared by the player, the NPCs and the intro (`fetchCharacterFile` in
  `player/avatar/model.ts`).
- Rapier's WebAssembly is a separate `.wasm` file in production builds
  (`scripts/rapier-wasm.ts`); dev and tests keep the inlined copy.

Raw downloads (Poly Haven model sources) live in `assets-incoming/`, outside `public/`, and are
never shipped.

Shader helpers: `render/noise.glsl.ts` (hash, noise, fbm, triplanar), `render/shader.ts`
(`extendMaterial`, `addWorldVaryings`, `insertAfter`); `render/texlab.ts` is a worked example.

## Debug API (`window.__secsim`)

Only in a dev build or one made with `VITE_CHEATS=1` (`installDebugApi` in `debug.ts` asks
`cheatsEnabled()`, `src/buildFlags.ts`; compliance F14): it jumps weeks, ends quests and opens
any talk, so a beta build has no `window.__secsim`.

- `getState()`: player, fps, renderer totals, `hours`, `quality`, `activeLayers`, `camera`,
  `render = { tier, auto, renderScale, pixelRatio, gpu, gpuName, frameMs }` (see Automatic
  quality), and `layers[name] = { triangles, drawCalls, objects }` (main pass, visible and
  inside the frustum). On low the shadow pass runs every second frame, so the totals alternate.
- `teleport(nrOrName)`, `teleportTo(x, z)`, `setTime(hours)`, `setQuality(tier | 'auto')`,
  `hideHud(bool)` (HUD, place labels and NPC name tags).
- `menu.open(tab?)` (`'controls'`, `'settings'`, `'credits'`; false while blocked),
  `menu.close()`, `menu.state()`.
- `layerInfo(name)`: objects of a layer with triangles and draw calls; `npcs()`, `avatar()`:
  state of the NPCs and of the player figure.
- `seats.sit(id, seatId?)`, `stand(id)`, `seated(id)`, `move(id, x, z, facing?)`,
  `kickoff(on?)`, `seats()`: sit and stand NPCs on the kick-off seats (see NPCs).
- `scooter.mount()`, `scooter.dismount()`, `scooter.getState()`,
  `scooter.teleportTo(x, z, heading?)`, `scooter.drive(input | null)`: drive the scooter from a
  script; `scooter.trailer()`, `scooter.toggleTrailer()`: trailer pose, hitch and unhitch.
- `story.state()`, `story.complete(id)`: objectives, e.g. `complete('play-match')`.
  `story.ride()` starts the Sunday ride; over a save that is past the ride it starts nothing:
  use a fresh profile or `quests.newGame()` (it reloads) first.
- `quests.state()` (finished, heard, cheated, cursor, week, weeksDone, seen), `finishQuest()`,
  `jumpToWeek(n)` (cheats; the director follows at the next sync), `newGame()`: the quest log.
  After `newGame()` the game starts on Sunday: with the intro on a plain address, at the flat
  door (goal: the fob) where the intro is suppressed (`?intro=0`, any dev parameter). A fresh
  profile on such an address starts on Monday at the cowork instead.
- `pingpong.state()`, `open()`, `start(difficulty?)`, `autoplay(on?)`, `finish(winner)`,
  `close()`: table tennis at the cowork.
- `lockin.state()`, `open()`, `close()`, `examine(id)`, `use(item, id)`, `combine(a, b)`,
  `dial(lock, code)`, `press(page)`, `hint()`, `bitblitboi()`, `clanker()`, `bank()`, `ship()`,
  `show(choice?)`, `reset()`: the W1 lock-in room and Friday's show (below).
- `mesh.start()`, `plant(x, z, sections?, flipped?)`, `plantAt(perchId)`, `pickUp(id)`,
  `turn(id)`, `send(from?)`, `why(x, z, sections?)`, `card(open?)`, `numbers(on?)`, `state()`,
  `reset()`: the mesh gameplay (below); with `?mesh=0` `state()` is `{ enabled: false }`.
- `setView({ yaw, pitch, distance })`: follow camera; radians, yaw 0 looks north, positive west.
- `photo({ x, y, z, lookX, lookY, lookZ, fov? })`: free camera, shadows centre on the view
  target (at most 3 x shadow range away). `photo(null)` returns to the player.
- `intro.play()`, `intro.skip()`, `intro.seek(seconds)`, `intro.state()`: the opening cinematic
  (phase, shot, subtitle, saturation, studio draw calls). Present only if the intro ran, and
  only once the game has loaded.

## URL parameters

- `?layers=sky,terrain`: load only these layers; no `sky` means no light. Opt-in: `texlab`,
  all texture sets at (0, 900, 0): `?layers=sky,texlab&hud=0&photo=0,926,24,0,900,-2`.
- `?island=real` shows the real island instead of the collage (comparison shots).
- `?time=15.5`, `?quality=low|medium|high|auto`, `?scale=0.5..1` (render scale of a fixed
  tier), `?world=fixture`, `?hud=0`, `?post=0`,
  `?photo=x,y,z,lookX,lookY,lookZ[,fov]` (start with the free camera), `?intro=0|1`.
- `?debug=1` shows FPS, altitude and speed in the HUD (also a switch in the menu).
- `?mesh=0` leaves the mesh gameplay out: no scene object, no key listener, no HUD part.
- `?intro=1` forces the intro, `?intro=0` never plays it, `?introgate=0` skips its start screen,
  `?audio=0` starts it muted (and the theme stays off). `photo`, `layers`, `hud`, `world`,
  `time` and WebDriver skip it.
- `?theme=local` plays the theme and the soundtrack from the local copies only, never the
  Wavlake stream (tests, video renders: no play is counted).

## HUD and menu (`src/ui`)

One look for everything on the play screen: the tokens in `style.css` (`--ui-*`: ink panels, a
paper line, orange as the only accent, one font scale, 44 px touch targets) and the shared
`.hud-panel` and `.ui-key` (key cap) classes in `ui/hud.css`. The shelf, the story's subtitle
and toast and the warnings use the same tokens.

- **Slots** (`ui/slots.ts`): the HUD builds flex containers (top left, top right, top centre,
  bottom centre); other modules put their panels in with `hudSlot(container, name)`, so the
  subtitle stacks above the prompt instead of sharing its pixels.
- **Goal chip** (top left): compass needle (`needleDeg`, relative to the camera), "Goal" or
  "Nearby", the distance; the speed while riding. FPS, altitude and speed only with `?debug=1`
  or the menu's "Performance readout".
- **Key hints** (top right, `ui/controls.ts`): at most five key caps for the way you move now;
  they fade after 14 s, come back for 8 s when you mount or get off, `H` pins or hides them.
  Prompt lines such as `E: ride scooter` are drawn with a key cap (`parseHints`).
- **Menu** (`ui/menu.ts`): `Esc` or the menu button; tabs Controls, Settings (quality tier,
  sound effects, performance readout) and Credits & data sources. `C` opens Credits directly.
  The island stands still while it is open (the frame loop only redraws). It stays shut while
  the intro, the table or the lock-in own `Esc` (`menuBlocked` in `game.ts`). The quality chosen
  there (a tier or `auto`) is remembered (`secsim.quality.v2`); `?quality=` wins over it. With
  nothing remembered the game decides itself (Automatic quality). Version 1 of the key dates
  from before that: a remembered `low` or `high` still counts, `medium` (the old default) hands
  over to Auto.
- **Icons** (`ui/icons.ts`): one registry, name -> inline SVG in the current text colour, sized
  by `--ui-icon-s|m|l|xl` (14, 20, 26, 44 px). `icon(name, { size, lead, trail })` returns the
  element, `iconSvg` the markup; an unknown name throws, nothing falls back in silence. Two
  families: Lucide (ISC) for the interface, Phosphor duotone (MIT) for the tech stack pictograms
  (`CollectibleDef.icon`). `ui/icons.manifest.json` names the libraries and the icons taken;
  `node scripts/build-icons.mjs --lucide <dir> --phosphor <dir>` (unpacked npm tarballs, versions
  and hashes in the manifest) writes `ui/icons.data.ts`, `public/favicon.svg` and
  `public/licenses/icons.txt`. The packages are not dependencies: no icon font, no CDN, about
  8 kB in the bundle. The comic drawings of the lock-in (`lockin/art.ts`, item glyphs in
  `lockin/view.ts`) are scene art and stay their own; its four annex characters are raster
  sprites (`lockin/sprites/*.webp`, imported by `art.ts`).
- **How-to cards** (`ui/howto.ts`, texts in `ui/howto.data.ts`, state in `ui/howto-state.ts`,
  pictures in `ui/howto-diagrams.ts`; Felix, 2026-11-26: "We must explain all games first."):
  before the first play of each game one card: goal sentence, three numbered steps with key
  caps, a tiny looping picture of the idea. Enter, Space, E or "Got it" plays on; K ("Skip,
  OG") turns every card off; Esc closes (counts as seen). The card's key listener registers
  when the module loads, so it runs before every game's and owns the keys while open; the
  world pauses like under the menu. Table tennis and the lock-in: E opens the card, the card
  replays that E to the game (`game.ts`). The antenna game: the card waits for a few steps
  and a quiet story beat, "Got it" starts the guided first run (`mesh/tutorial.ts`). The intro:
  at the start of a wired play shot (`cinematic/engine/howto-gate.ts`) the card freezes the
  film clock until it closes. Stored in `secsim.howto.v1`; `?howto=0` turns cards off for
  automation. Entries with `wired: false` (STACK!, SEAL!, Bench Day) are data until their
  rounds wire them. The menu's **Games** tab lists every game and reopens its card inline
  (never marks it seen), turns cards on or off, resets them, and restarts the guided run. The
  Controls tab builds each game's group from the same `controls` data.
- **Attribution**: the play screen keeps the small "© OpenStreetMap contributors" chip (ODbL
  asks for a visible notice wherever the map shows); a click opens Credits, which holds the
  full line of `meta.sources`, the link to openstreetmap.org/copyright and `credits.json`.

## Cinematic (`src/cinematic`)

The opening cinematic (`docs/INTRO.md`, version 2: seven chapters) runs before
and during the game load. `main.ts` calls `startIntro()` before `loadWorld()` and
`intro.attachWorld(game.cinematicHost())` once the game runs; the intro is the loading screen.
Two looks (2026-11-26): chapter 1, the grey office, is a light motion comic (pages of panels with
lettering); the bridge shot `t10` drains it away, and every shot after it is real 3D in the game
look (plain studio sets, the game's own frame in the world, words in the subtitle box). The five
minigames sit in their places; the handover is a cut inside the same look.

- `script/`: every intro text in `lines.ts` (stable key, type, speaker, context note; Felix
  edits the text and nothing else), quote slots with their sources in `quotes.ts`, the reading
  rule in `reading.ts` (at least 1.5 s and 15 characters a second, chains with gaps, a tail),
  wrap limits per type in `layout.ts`, and in `text.ts` the timing of a shot's texts: a shot
  whose text needs longer than planned grows (play shots keep their timeout).
- `shots.ts`: the shot list as data (chapter, kind, duration, set, stage, panels, palette,
  texts by key, sound one-shots, transitions, saturation, fades, phone screens, holds,
  handover). Change the story here, words in `script/lines.ts`, not in the engine.
- `engine/`: playhead (`core.ts`, pure, tested: chapters with `nextChapter()`, `complete()` for
  a shot that ends early), timeline maths with the resolved texts, camera tracks, the comic pass
  (`comic.ts`), pages and panels (`page.ts`), lettering (`lettering.ts`), seal glyphs
  (`glyph.ts`), overlay (bars, subtitles, phone screens, one control row in the bottom page
  margin with the key hint, "skip game ▸", "next chapter ▸", sound and skip, holds), the v1
  grade (`grade.ts`, used with `?comic=0`), procedural ambience and one-shot sounds
  (`audio.ts`), storage (`secsim.intro.v2`) and the director. Sets build one at a time in the
  order they first appear; the card `c00` needs no 3D and stands at once, the first office shot
  (`s01`) waits for the studio sets only, and a hold keeps the last studio page frozen with a
  small hold box instead of black. The world loads behind the studio shots. The first world
  shot (s12) waits for the world, its sets and five world views (`INTRO_WARM_VIEWS`), drawn a
  few frames a second behind the studio canvas or behind the hold, so a cold shader cache stalls
  there and not in the film (`engine/readiness.ts`). Sets link their programs for the target
  they are drawn into: the comic pass's target, or the game's frame through `WorldHost.compile`.
  A world set links the whole world scene that way (hidden objects included), because it adds
  things outside its root (the airport patch, the real island): a synchronous link in a warm-up
  view or the pre-warm of `s17` blocked the main thread for seconds before.
- Two stages. **Studio**: a set with its own `Scene` (card, office, packing, cabin), drawn by
  the intro's own renderer (it keeps its drawing buffer, so stills and leaving pages can be
  copied) into an HDR target with a depth texture. A comic shot (`isComicShot`: the office) goes
  through the comic pass: ink from depth (silhouettes, creases from normals rebuilt from depth)
  and luminance, a smooth grey wash with a hint of cel bands, faint halftone in the darkest band,
  paper grain (`COMIC_STYLE`, light on purpose); `keepOrange` keeps Bitcoin orange in colour.
  Low tier: no depth texture, luminance edges only. A real shot (everything after the office)
  goes through the plain pass of the same module: one texture read and tone mapping. A shot is
  a page of panels (`PanelSpec`: page units, round or square, live, still or DOM, appearing in
  turn): at most two live panels per frame (viewport and scissor), stills captured once per
  shot, one shadow pass per frame. A comic page lies on paper inside a margin; a real page
  (`layoutReal`) fills the screen with its one picture (a tray with its own rectangle bleeds to
  the screen edges, `PanelBox.bleed`) and carries insets and tiles in thin HUD frames; it is
  tone mapped with the game's scene curve. `ShotSpec.drain` carries the comic into the real look inside one
  shot (a radial mask from the set's anchors, the panel growing to the full screen). A set can
  pose a camera per panel (`panelCamera`), give anchors for balloon tails and faces (`anchor`,
  `faces`) and DOM content for a panel (`page`). **World**: the game renders its scene with the
  camera the director copies in (`Game.cinematicHost()`, `setCinematic`); input and HUD are
  off. The intro draws no pass and no layer over that frame, so `render/post.ts` stays
  untouched and the picture is the game's; a set may add DOM insets (`page`), shown as framed
  pictures that fade out before the cut. Texts: a comic shot letters them in its panels
  (`lettering.ts`); a real shot sends them to the subtitle box in the HUD tokens (`subtitleAt`)
  and letters only a minigame's verb and words printed on a page (`letteredOnReal`).
  A studio page that leaves into the world turns or fades over it; a match
  cut crossfades. `ShotSpec.prewarm` draws the opening view of a later world shot behind a
  studio shot (`z0` and `s16` before `s17`: the collage island links its programs behind the
  still zine cover, not in the crosswind). A panel can keep a copy of
  itself for a later shot (`keep`, shown by `from`; no shot uses it since 2026-11-26).
- Lettering (`engine/lettering.ts`): a balloon takes the first free slot by its anchor, keeps
  every face and the body under it free, never sits on an earlier tail and never sends its tail
  through another speaker's words; the earlier balloon of the same speaker it is stacked against
  gets a short connector instead (`chainTo`), and earlier balloons lie over later tails. Thought
  clouds count with their bumps. A balloon with `pos` in its cue is placed by hand (tight
  insets). Quote slots and lines whose slot is filled show their source below their words
  (`lineCredit` in `script/text.ts`), also on signs, holds and zine pages; a line with `yieldsTo`
  gives way once its slot is filled.
- Minigames (`minigames/`, INTRO.md section 5): DECLINE! (`mg1`), STACK! (`mg3`), SEAL!
  (`mg4`), CATCH! (`mg5`); PACK! is an animation of the packing set in `s10`, no game. Each
  a pure rules module (`<game>.ts`: `init`, `step` on capped frame time with plain inputs, `done`, `finish` along the automatic path, `result`,
  `defaultResult`, the byGame `lines`; tested in Node) and a DOM view (`<game>-view.ts`, ink as
  inline SVG, words from `lines.ts`). A play shot (`kind: 'play'`, `minigame.role`) runs its
  game in `session.ts` (pre-roll without input, play, done) and the frame (`frame.ts`) routes
  clicks and `Enter` to it (never `Space` or the arrows), plays the sounds of its events, draws
  the sand timer and, on the world stage, the orange frame; a solved game ends its shot through
  `core.complete()`, the result shot follows. A play shot waits for quiet loading (world, world
  sets, warm views: `readiness.ts`) on its own frozen page with a hold line, so a load stall
  never costs a card. The games' code loads after the first page (`import()` of
  `minigames/index.ts`, like the zine viewer); a minigame shot waits for it like a set. `N`, the
  "skip game ▸" tab and `Esc` leave the default result. Results live per
  play in memory (`CinematicContext.results()`: paler Grey Gentlemen and hour flowers in the
  office, the rebuilt tower in the cabin) and go once to `secsim.intro.results.v1`
  (`engine/results.ts`). Text cues marked `byGame` show while the game names them.
- Keys: `Esc` or the skip button skip everything, holding `Space` 0.8 s too (a lost window
  focus starts the hold over); `Enter` presses the phone, plays the running minigame or turns a
  zine page; on zine pages and the seat pocket (`advance: 'click'`) a click or the right arrow
  turns, the left arrow goes back (the only intro shots that take the arrows); `N` or the "next
  chapter ▸" tab jump to the next chapter. While the intro runs it stops its keys at the window
  (`introOwnsKey`), so the game underneath never sees them; a mouse press never leaves the focus
  on a button, so a later `Enter` cannot press it again (a button reached with Tab keeps its
  `Enter`). After the handover `N` is swallowed for 1 s (in the game it moves the clock).
  `?comic=0` shows the v1 look: lines shown together join into one subtitle with their speakers,
  and the DOM pages and insets (field guide, zine, seat pocket, the world shots' insets) show
  over the picture without cinema bars. `?introdebug=1` puts the debug API on
  `window.__secsimIntro` before the game has loaded (QA captures).
- Bundle: the entry holds the game and the intro's first pages (about 1.54 MB, 465 kB gzip);
  sets, minigames and the zine viewer are separate chunks. `vite.config.ts` raises the chunk
  warning to 1.6 MB on purpose.
- Sets in `scenes/<id>.ts` export `createScene(): CinematicScene` and are found by file name.
  `card` is the riddle page. `office` (chapter 1) poses everything by shot id
  (`scenes/office/layout.ts`; a camera per panel, no fallback camera), with the Grey Gentlemen
  as procedural silhouettes (`office/grey.ts`), the v2 props (`office/props.ts`) and the DOM
  pages of the field guide and the zine cover (`office/pages.ts`). `packing` poses by shot id
  (PACK! runs on the clock `PACK_TIMES` of `packing/layout.ts`) and gives the inner corners of
  the suitcase (`CASE_A`, `CASE_B`) for the drain of `t10`. `cabin`
  poses light, plates and crowd by storyboard number and films every v2 page by shot and panel
  (`CABIN_PANEL_CAMERA`): the gate with a paler Grey Gentleman in 2C (`office/grey.ts`, fading
  with the declined cards, an outline in the crosswind, then only his bowler on the seat), the
  alumnus in 4B with his paper hat and tin (seated and standing figures), the zine pages over
  the soft cabin, the round window, the crosswind tilt from the player's eyes. `approach` loads
  the airport patch (`public/world-airport/`, `tools/bake/airport.py`) into the world and keeps
  it until the intro ends, and gives the balloons points on the airliner (`PLANE_ANCHORS`);
  `arrival` places the forecourt and the coast road on the backdrop and films the bay reveal;
  its act time comes from one table of knots per timeline shot (`ARRIVAL_ACT` in
  `arrival/script.ts`), so the doors and the antenna fire at shot-local cues and a longer shot
  slows or holds the act. `arrival/extras.ts` dresses the v1 props: the orange suitcase with a
  cable tail and the bat, the bowler on the belt, Gigi's sign with the player's seal, the node
  box on the crate.
- The zine (`zine/`): seven pages drawn as ink SVG with every word live from `lines.ts`, set in
  the drawing's own coordinates (`pages.ts`), and a viewer for later (`viewer.ts`, opened by
  `__secsim.intro.zine()`). Insets (`art/insets.ts`): the ship in the magnifier, the brochure
  and the safety card, the socks, the sign and the seal stone, the phone, the doors that tear
  the page. Several are raster paintings now (`art/*.webp`: brochure, cabin tray, key ring, ink
  pad, office clock, hour flower, window speakers, carrack bow); the seal stone
  (`art/stone.ts`) draws the URL and the stamp face over a photographed stone, and the office
  pictures are greyed so orange stays the only colour there. Real-3D shots after the office
  carry no painted inset where the 3D frame already shows the scene (s11c).
- Grey extras (`extras.ts`, values in `extras.data.ts`; CLAUDE.md "Review answers", Felix
  2026-11-29): after the office every human figure that does not speak in its scene is drawn
  in one of three matte greys. `SPEAKER_FIGURES` maps each speaker of `script/lines.ts` to its
  cast figure; a figure keeps its colour only in scenes where its speaker has a line
  (`keepsColour`), and `KEEP_COLOUR` lists figures that keep it without a line (Dona Graça at
  her kiosk). Cut-out cards such as lashes go with the grey (`cutToAtlas`).
- Sound: one-shots per shot (`sfx`) and beds per set (`ambience`), procedural in
  `engine/audio.ts`, played into the theme's context. The score is the game's theme
  (`score.ts` cues, `engine/score.ts` logic, `docs/INTRO.md` 6.8); only without a playable
  theme the placeholder cue `INTRO_ISLAND` (the office tick as hi-hat) plays as before.
- Island switch (`scenes/approach/island.ts`, Felix 2026-11-20): up to shot 15 the backdrop shows
  the real island; from shot 16 (a cabin shot in the base turn, studio stage; the world draws
  only the prewarm of `s17` behind it, as on the zine cover `z0`) it shows the collage, and
  patch, plane and cameras move by the airport's collage offset
  (-5875 / +3225 m). The flight stays computed in the real frame. The forecourt and the coast
  road stand in the airport and Garajau patches (`arrivalIsland`).
- Handover (shot 27, or a skip): `scenes/arrival/plan.ts` snaps the spawn to Avenida Santiago
  Menor and faces the goal; `scenes/arrival/target.ts` (owned by the game) seats the player on
  a scooter (`Vehicles.placeRider`), hitches the trailer with Gigi (the Gigi NPC is hidden
  meanwhile; the story drops him off at the flat), sets the goal beacon and hides the location
  labels until the player rides off.

## Vehicles (`src/vehicles`)

The trailer belongs to `Vehicles`: a collision box against buildings, walls and posts, a bend
limit of 60 degrees, alignment when pushed back, and a limit that never lets the scooter put
it deeper into a wall, backing up or driving on: the scooter keeps its heading where turning
would, and stops where even that would (where no pose is free, the pose of least overlap wins;
the settle search tries a hair to the side before whole 5 degree steps; the jam hint names the
way out, W or S, only after a net 2 s hold). Held driving on for a net 1.2 s, the scooter drags
the box along for 2.5 m instead (`TRAILER.dragAfterS`, `dragM`), so no spot traps the rig. G
unhitches it below 2 m/s (also on foot at the hitch). Unhitched it stands as a solid body (lamp-post
group, the camera ignores it). G hitches it again when the scooter faces away from it within
80 degrees and its hitch is within 2.5 m of the tongue; the trailer is then pulled onto the
hitch at up to 2 m/s instead of jumping, and a scooter nosing up to it is told to back up; the
key is off while a
cinematic or a minigame runs (`setKeysEnabled`). The scooter slides along walls it grazes,
slips round posts and turns on the spot under reverse when its nose is held. A scooter nearer
than the table edge gets E before the table tennis table does, and one within mount reach
before a taxi rank's sign (P still calls the taxi there). `parkOwn` parks the player's own
scooter (the one towing the trailer, else the fleet scooter the player last got off, else the
one from the airport) with its trailer and cargo, clear of the others; week 1's mornings park
it at the flat door, so the scooters at the locations stay where they are.

## NPCs (`src/npc`)

`data.ts` holds the cast and the tunables (`NPC`); `system.ts` places each figure on free ground
with a collider, name tag, bubble and dialog, turns body and head to a player nearby, and moves,
hides or re-lines it for the story (`moveTo`, `home`, `setHidden`, `setLines`).

Seats (Felix, 2026-12-09: the kick-off audience sits). `sit.ts` is the pure math. A `Seat` is
data: its middle, its surface over the ground it is built on, front edge, body yaw (and the
seat's own front if the body sits turned on it), look target, stand spot, optional table.
`sitMode` picks how a figure takes it: a rig with legs sits, a body up to 0.7 m perches on the
surface (SECrab), a floating body hovers 8 cm above it (BrainOrb), any other figure stands at
the stand spot, also while its rig loads. `splitLook` gives the trunk 35 % of a look (at most
0.35 rad) and the head the rest (at most 0.9 rad). `solveSeat` puts the hip joints a quarter
thigh above the surface and each foot on the floor beneath it, slopes included: level thighs
where the seat fits, the knees up on a low seat, the thighs dropping and then the toes pointing
on a high one, the pelvis sliding to the front edge as the thighs drop; only beyond that do the
feet hang. `seatPose.ts` builds the pose on the figure's own skeleton from its idle (the
two-bone reach of `cinematic/scenes/cabin/sit.ts`): pelvis, lean, trunk turn, ankles, soles back
to their standing angle, hands on a table or on the thighs, and a slow breath. Where the thighs
would sink more than 4 cm into the seat (thick thighs, a seat the body sits turned on) the
pelvis rises. Many figure files skin the hand well beyond the wrist, so on a table the pose
places the hand's own vertices: levelled, their middle 12 cm in from the near edge, the lowest
of those over the board just above the top (fur or a sleeve skinned to the hand, like
FLX600's, may hang lower off the board). The animator holds the pose as stance `sit` with the
idle's trunk and head motion added on top (the arms keep the pose, so resting hands stay put);
`CharacterAvatar.sit(options | null)` builds it in the figure's frame. What a figure file skins
to a thigh behind the hips (`tails.data.ts`, by NPC id) would swing with the thigh through the
seat: the pose carries it with the pelvis instead. A tail (the fox) turns backwards and up about
its root by the least angle that clears seat and floor. Cloth (Shadrach's coat and tail,
FLX600's robe) drapes: right behind the thigh it still turns with it, and over 35 cm further
back it goes over to moving with the pelvis, where what would hang in or under the seat falls
straight back behind its back edge. Whatever then lies in or under the seat goes up onto its
top or onto a 45° slope off its edges, so the cloth stretches there instead of tearing apart
between thigh and pelvis; on the current figures it lies on the bench and over its front edge.
The avatar writes the new vertex positions into the geometry while the figure sits and puts the
old ones back when it stands up. Furniture behind the seat is not checked.

`NpcSystem.sit(id, seat)` puts the root on the floor under the seat at the seat's yaw, fits the
collider and the labels to the seated body and a second collider around the lower legs (floor to
the top of the figure, so the player can neither walk through the shins nor step onto them),
holds the body and eases the head to the look target; `stand(id)` stands it up at the stand
spot; `seated(id)` tells the mode, surface, floor, thigh slope and whether the feet reach the
floor. `moveTo` and `home` stand a seated figure up first. `list()` reports a seated NPC at its
seat with the seat's id, also while it stands at the stand spot. `seats.data.ts` holds
`KICKOFF_SEATS` by NPC id: the north benches' east halves of the courtyard's long tables, where
the floor is high enough for the feet (the courtyard falls about 15 % to the south, each bench
is level on its table's higher end); table A faces its board, table B sits turned round on its
bench towards the aisle and Gigi. `seatsDebug.ts` is the debug entry.

## Objectives (`src/objectives`)

Data in `data.ts` (objectives, beats, ride lines, items); pure chain, beat and door maths in
`logic.ts`; `director.ts` runs the flow through ports (NPCs, HUD, beacon, door, labels,
storage) and is tested in node; `index.ts` wires it into the game (`game.story`). Progress is
kept in `localStorage` `secsim.story.v1`. The chain (docs/FIRST-HOUR.md): ride to the flat,
move-in (the scooter stays parked), then the rest of week 1 (`objectives/week1/*.data.ts`,
docs/W1-DEMO-SPEC.md): walk to the cowork, Gigi's kick-off, the Walk, the barbecue and a
taxi home. The heist runs Tuesday to Thursday. Friday brings the lock-in, the 13:00 match,
Demo Day, the barbecue, two notes and the receipt. The beta ends here. In the full build, free
time has no next and no target, so the chip is never empty; an old `done` resumes there, and
every objective after the ride resumes. Another system ends an objective with
`game.story.complete(id)`: CATCH! ends `catch-key`, and the quest log's sync (see Quests) ends
`hear-kickoff`, `play-match`, `lock-in` and `demo-w1` from the talk save, the shelf and the
show, also after a reload. `jump(id)` starts a later objective from outside (the
quest log is ahead); it refuses unknown ids, before the start, in a beat and backwards. While
an outing runs the frame is `muted`: the leash line, its camera turn and "back on track"
stay silent and the beacon and route line hide, but reach and beats go on (an outing at the
cowork must not block the story there). Space skips the rest of a
beat (`skipBeat`: actions run, lines are dropped). Guardrails (`GUARD`, `stepGuard`): a
companion line once the goal is 250 m further than at the start of the objective, the camera
turns to the goal after 2 s without look input, and beyond 600 m or a scooter stuck 6 s
under throttle the prompt offers "Backspace: back on track" (60 m before the goal, facing it).
The intro handover calls `story.arrival` (beginRide, beginPlay, hint, say, standGigi).
Beat steps carry `look` (gigi, brainorb, franchovy, pablo, door, or free): the director keeps the
subject, `storyShot` in `logic.ts` turns it into a pose (figures in a three-quarter view from
the player's side, the flatmates and the door from the street) and the camera rig shows it.
A figure talking to the player within 7 m gets a two-shot: the look between them, the eye
backed off until both fit (`SHOT.pair*`). A look comes before a figure's first line and holds
until its last line is over; `tests/story-camera.test.ts` checks that every speaking figure,
and the player beside Gigi or Pablo, is in frame. While a beat plays the prompt line shows no
talk hint (`story.talkHint`) and the talk key does nothing (`canTalk` of the NPC system).

## Quests (`src/quests`)

One progression over the story steps and the six weeks (CLAUDE.md, "Review answers",
2026-11-29; design: docs/WEEK-PLAN.md, "Quest log model"). `quests.data.ts` lists every quest
in cursor order: week 1 is the objective chain cut into quests plus its Demo Day (the show of
the lock-in); weeks 2 to 6 have one quest each, the Demo Day, ended by the week's phone game.
`log.ts` is the pure log: lists that only grow (`finished`, `heard`, `cheated`, and
`shortcut` for a step a quest's shortcut did, stored once it has an entry); the current goal
(the cursor), the week and the weeks done are derived, never stored, and worked out once per
state object. `store.ts` keeps it under `secsim.quests.v1` with four rules against save loss
(merge before write, one instance, the old weekly counter mirrored upwards and read back at
load when an older build counted further, never overwrite what cannot be read);
`migrate.ts` turns an old save (story id plus weekly counter) into a log once and removes
nothing. `saves.data.ts` is the registry of every `secsim.*` key, split into progress and
settings; a test fails when a key is used but not listed.

The director stays the engine of the active step; `index.ts` keeps both in step on the
0.5 s beat of `syncStory` (`decide` is the pure part): a signal ends the director's active
objective (collectible owned, talk seen or skipped; a skipped talk only once its skip card has
closed, so the next beat never plays under the card), the log takes a step once the director
runs a later objective (never in a beat, so a reload inside a beat replays the step as
before; the director calls back when an objective starts, `onStart`, so the log takes the
step in the same tick as the story's own save), the show of the lock-in ends the Demo Day of
week 1, and a log that is ahead (a cheat, a migrated click-through save) jumps the director
forward; the jump sets what the skipped steps would have set (flatmates, trailer, day). A
step the director never ran in this session, a skipped pitch and a match LGTM won are logged
"heard"; only the last one records the shortcut, so only it shows the LGTM line. The director
resumes from the later of the log's step and its own `secsim.story.v1`
(`StoryOptions.resume`, `laterStored`), and the intro's ride starts nothing over a save that
is past it. `missions/progress.ts` is a getter over the log: `done` is the number of
finished Demo Days, so `chapter()`, the talk gate, the door filter and the replacement
phone read the same progress as the story. A phone game ends a week only if that week's
Demo Day is the current step; the levada game ends none.

The phone's Logbook app (tab id `missions`, `missions/page.ts`) is the crew logbook:
`logbook.ts` is the pure model (the open main quests of this week, now or later, the current
one with its step or, on a Demo Day, how to get there; the six weeks, the week 6 title
reading "???" until five weeks are done; one stamped line per finished quest in the order
they ended, "Got it" or "Heard", with the parrot on the Demo Day of a cheated week and the
week's lesson only where it was played), `logbook-view.ts` draws it in that order and
`logbook.data.ts` holds its texts. A quest is in one list only, and no row is a button.
Opened during a beat, the page draws the step that beat ends as done (`quests.shown()`
through `missionProgress.log`); the stored log takes it when the beat has ended. A week ends
in the world: E at the venue of the current Demo Day (`quests.venueWeek()`) opens that
week's phone game in the app, and after the story chain the taxi takes the venue point
itself as its goal (`quests.taxiGoal()`), so a venue off the road is a ride too. Week 1 ends
at the annex wall with the show. Closing the phone always returns the app to the logbook. In
a world without the venue's place the current row says so.

The goal chip shows one goal (`goalChip`, pure, behind `quests.chip`): the way to the street
after a refused taxi call first; the story's routed objective while the story chain runs;
after the chain the current Demo Day as "W2 · The Lido ban" with the straight distance to
its place (the lock-in point in week 1), or the line alone where the world has no such
place; with all six weeks done the story's free-time line. During an outing (muted) the
chip keeps its text and loses distance and needle. The antenna game's guided run still
comes before all of it. The Bay channel box under the chip names no second goal: no next
step while the antenna game is held, and while a quest is current only the hints of a move
in play (`MeshPorts.next`, `chipNextText`).

"New game" (bottom of the phone's Settings, `cheats-view.ts`) asks once, appends every
progress value to `secsim.backup.v1` (the newest three backups are kept; only an empty
storage or a lone empty log has nothing to move), removes the progress keys, writes an empty
log with a raised start-over number `n` and reloads; settings stay. From the call until the
reload the log is shut, so the game that still runs cannot write its story back. Another tab
on the same save sees the higher `n` (storage event, or at its next write), takes the stored
log, stops writing and reloads instead of merging its old game in. If the backup cannot be
written nothing changes. There is no restore button.

The Cheats section below it (a closed `<details>`; `cheats.ts` is the pure model,
`cheats-view.ts` the view) is where the phone's click-through went (CLAUDE.md, "Review
answers", 2026-11-29): finish the current quest or jump to a week (the open steps are logged
"heard", a Demo Day ended this way marks its week with the parrot), play any phone game (it
ends a Demo Day only if that is the current step, as cheated), open the rooms or the scenes
of a week, start an outing or the card table. The menu hosts them (`CheatsHost`): it shows
the Logbook app and runs the game or the visit there. Every week 6 item is locked and reads
"W6 · ???" until five weeks are done; "Jump to week" W6 is the only way in and names no
title. The map on the phone has no name ("Map"); "wepeace" is only the app of Mapsky's pitch.

## Navigation (`src/navigation`)

Felix, 2026-11-26: on the scooter in the Old Town the player got lost. The active objective
gets a route along the real streets, a guide in the world and the next turn in the goal chip.
Nobody calls the turns: Gigi's turn calls and banter from the trailer were cut on 2026-12-10
(compliance F11).

- `graph.ts`: every vertex of `roads.json` is a node (OSM ways meet in shared vertices, merged
  within 5 cm). Two modes with a cost factor per metre by highway kind (`KIND_COST`): `ride`
  (streets; pedestrian zones only at 2.2x, no footways, paths or steps; `oneway` respected) and
  `foot` (everything, the expressway at 3x). Tunnels are closed in both (the heightfield has no
  holes). Adjacency is built for both modes at load as compressed rows; a 32 m grid of segments
  snaps. `mainNetwork(mode)` marks the largest connected network, so snapping can skip small
  islands (a mapped courtyard). `penaliseRide` adds metres to the scooter cost of single streets.
- `route.ts`: A* from the player to the goal, both snapped to the nearest open road within 60
  m, the route ending with a straight leg to the goal itself. The goal tries up to six streets
  within 25 m more than the nearest (each extra metre costs 2 m of route), so a one-way leading
  away does not force a detour round the block. No route: try again snapped to the main network
  only, and on the scooter ignoring one-way marks (`ignoresOneway`) as the last try. On the
  scooter, leaving the snapped road backwards (also riding to the next junction and straight
  back) costs a U-turn of 70 m plus 7 m per m/s, so at speed a reroute goes on where it can.
  The search arrays are reused (generation stamps), no garbage per reroute. Manoeuvres are junctions (3 or more streets) where the route turns more than
  35 degrees, measured 12 m before and after (slight under 60, sharp from 135), merged within 14
  m, plus the arrival; each knows the street it turns into. Bay world, airport handover to the
  flat: 2.5 km, built in about 100 ms, searched in under 60 ms.
- `navigator.ts`: follows the player along the route (nearest stretch from the last progress,
  90 m ahead), reroutes after 1.2 s more than 16 m off on the scooter (10 m on foot) or at once
  beyond 45 m, at most every 2.5 s; a reroute within 40 m of a manoeuvre is a missed turn.
  Turn calls come 7 s ahead, within 60 to 120 m (two turns within 45 m together); riding
  against the route over 2.5 m/s for 2.2 s is the wrong way; the last 45 m are the arrival.
  A route that starts behind the scooter, or riding the wrong way, sets `turnAround` (event
  `turn-around`, chip "Turn around") until the scooter faces the route again; no turn calls
  meanwhile, and riding on is a recalc, not another missed turn. `version` counts the routes;
  `replan()` plans again quietly (`route` reason `better`).
- `guide.ts`: a chevron 10 m ahead along the route (5 m on foot; on the scooter up to 5 m more
  with speed), 1.7 m up, pointing at the route 7 m beyond itself, tilted towards the camera
  (`chevronPose`). It leans into the next turn from 30 m (or 2.6 s at speed) before the corner,
  so a turn reads at 60 km/h; it never floats within 5 m of the rider or behind him; when
  turning around it floats ahead of the scooter and points back, and the line is off; and a route line on the road from 3 to 60 m
  ahead (2 m samples, 1.2 m wide, lifted 0.22 m, fading at both ends) with a generated chevron
  texture. Unlit and not tone mapped, so it reads the same by day and night; depth-tested, no
  shadows, two draw calls; the line is rewritten at most 15 times a second (about 30
  `groundBelow` rays each). Both meshes stay in the scene with an empty draw range when off, so
  their programs link in the warm-up. The menu's Settings switch the line off
  (`secsim.nav.routeLine.v1`); the chevron stays.
- `voice.ts` and `lines.data.ts`: the chip's words (`CHIP_WORDS`, Felix edits there) and the
  subtitle queue the story's leash lines go through (`storyLine`: priority 1.6, dropped after
  6 s of waiting; a story beat that starts clears the queue). The navigator's turn, missed-turn,
  wrong-way and arrival events only feed `state().events`: nobody says them. Gigi's turn calls,
  event lines and ride banter, and the rides counter `secsim.nav.rides.v1`, were cut on
  2026-12-10 (compliance F11): every line was invented in his voice, and since arrival v3 no ride
  seats him. The queue keeps groups, urgent lines and refreshed text for an exchange a later
  ride may bring (WRITING-GUIDE 9.3); each line Gigi gets then needs his release, tagged on its
  own row (CLAUDE.md, "Gigi's release").
- Props on the route: every new scooter route has its streets probed for props on the centre
  line (`PhysicsWorld.blockedAt`, a 0.5 m ball 0.65 m over the terrain every 2.5 m, none within
  2 m of a junction; cafe sets, parked vehicles, bins, stalls, walls and buildings count, the
  ground the scooter rides on does not),
  120 queries a frame, each street once. A blocked street costs 400 m more on the scooter and the route
  is planned again round it where it can.
- `index.ts` wires it: the game passes the objective (`story.objective()` now carries `id` and
  `label`), the HUD chip gets the route length left, the next manoeuvre ("Left in 80 m") and a
  needle that points along the route (`aim`, 25 m ahead). Debug (dev build or `VITE_CHEATS=1`):
  `__secsim.nav.state()`, `nav.path(step)`, `nav.routeLine(on?)`.
### Week gates (`quests/gates.data.ts`, `quests/gates.ts`)

`GATE_WEEK` names the first quest-log week of each side game (CLAUDE.md, "Week gates", Felix
2026-11-29): "First Light" opens in week 4, Bench Day in week 5. `gameOpen(game, week,
progress)` is the one test the game and the phone's Games tab ask; a save that already started a
game keeps it. Testers jump weeks from the Cheats section of the menu (`quests/cheats.ts`).

## Talks (`src/talks`)

The slide talks: Gigi's week 1 kick-off and Mapsky's two talks (docs/MAPSKY.md). `types.ts`
holds the types; a `TalkDef` names its speaker (an NPC id), its E prompt, its footer and an
optional recording (`TalkAudio`, which names everyone heard in it). `talks.data.ts` lists every
talk in offer order (`kickoff`, `pitch`, `money`) and the overlay's words; each talk lives in its
speaker's file. `gigi.data.ts` holds the
kick-off: the locked Riga deck between `// deck:start` and `// deck:end` (ten slides, three
choice cards, Gigi's lines verbatim cuts of his talk *Cryptography is Not Enough*, Baltic
Honeybadger 2022, CC BY-SA 4.0, in his own recorded voice; the room's lines are new; the header, the title slide, the footer of every slide and the
credits name it, and the deck text stays CC BY-SA 4.0), and `KICKOFF_STAGE`, the spot in front
of the Demo Day screen, its E reach clear of the lock-in strip. `scripts/deck2ts.mjs` writes the
block from the content team's locked deck, committed as `docs/talks/kickoff/deck-final.json`
beside its signed-off filler list `fillers.json` (`node apps/web/scripts/deck2ts.mjs
docs/talks/kickoff/deck-final.json apps/web/src/talks/gigi.data.ts`; tests/deck2ts.test.ts
fails while the block differs from what that deck writes); it fails on a Gigi line that is neither
a cut with its clip nor a short filler (only a deck with no cut may hold his words outside the
talk, flagged `needsRelease`). Each Gigi line carries one tag in the comments above it
(CLAUDE.md "Gigi's release", `tests/gigi-lines.ts`): `// cut: <clip id>` for his own words, cut
from the Riga talk and voiced by that clip of his reading (`cut('<clip id>', '<text>')`);
`// filler: Gigi checks it in the beta` for connective lines (at most 12, 2 in a row; text only,
`fill('<text>')`); `// needs Gigi's release` stays for his words outside the talk and is no
longer allowed beside cut lines. `tests/gigi-release.test.ts` holds every talk data file
(`src/talks/*.data.ts`, a new one included) to these tags: each Gigi beat, and each stage
direction that names him, carries exactly one; cuts and fillers stand only in the kick-off's
block, every other Gigi beat carries his release tag and has no voice; no recording names him
among its speakers, and every clip of his voice comes from his own reading (voice.json pins its
URL and sha256). Outside the talks it reads every source file row by row: a row that names him
as speaker (`who`, `by`, `speaker`), `say('Gigi', ...)` or `feed('Gigi', ...)`, his NPC's
`lines` (one tag per line), and the words code says, signs or shows in his name (`SAID_AS_GIGI`:
the Walk's turn calls that `walk.ts` says, the lock-in's cork board notes, all signed "Captain",
forgeries too, and the captain's handover, the courtyard notices and their seal check, the
workshop prompt, the group chat line) carry the release tag above them (above their object or
their `text:` row). It reads a speaker only as his quoted name, so outside the talks no constant or
variable may hold his name (`GIGI_NAMED`). FLX600's "FLX, no." never goes to him or to Pablo, whose
released lines do not hold it (`FLX_NEAR_SKIP`). `tests/pablo-release.test.ts` holds Pablo's strings
the same way across every source file, the talks and the kick-off included: each string said by him
(a speaker, `by` or `who` field set to him or to a constant holding his name, `say('Pablo', ...)`, a
"Pablo: ..." label, his NPC's `lines`) or naming him is, as a whole, a quote of his list in
`docs/RELEASES.md` (its "..." stands for any text) or carries `// needs Pablo's release` above it;
his bare name as a label is no line. `tests/talks.test.ts` holds the kick-off to the content team's
caps on every path through its cards (240 s with each clip at its length, at most 4 Gigi lines in a
row, at most 12 fillers and 2 in a row, the room says the white rabbit last).
`mapsky.data.ts` holds his slides,
daily lines and pools. `engine.ts` is the pure state (slide, beat, choices, skip card, the save
`secsim.talks.v1`) and the offer: E offers the next talk of the nearest speaker within 2.5 m
whose talk the game allows; a speaker with nothing left offers nothing. `gates.ts` says when the
game allows a talk: the kick-off only while the story's objective is `hear-kickoff`, Mapsky's
pitch and his talk once the quest log counts a week done (week 1 has no Mapsky talk). game.ts
passes the objective and `weeksDone`, and blocks every offer during a story beat, with the menu
open, on a bay outing and where the bench or a taxi rank sign takes E first. `index.ts` runs E
near a visible speaker and the save, which the quest log reads (a quest that ends on
`{ kind: 'talk', id }` counts the talk seen or skipped); `view.ts` draws a 16:9 slide card in
the game's HUD style; `art.ts` draws each slide's SVG (pitch-deck style for Mapsky, notebook
sketches for the kick-off) and keys painted pictures per talk (`SLIDE_ART`).
`src/kickoff/stage.ts` stages the kick-off in the courtyard, by the annex wall:
`stageKickoff(npcs, on)` puts Gigi at `KICKOFF_STAGE` and Jin and Pablo at the west heads of the
long tables, standing and facing him (`KICKOFF_PLACES`, by `moveTo`), and seats the rest of the
workshop cohort (`missions/bayOutings.ts` `COHORT`) on `KICKOFF_SEATS` (`npc/seats.data.ts`, by
`NpcSystem.sit`; Felix, 2026-12-09: the cohort sits), every head turned to him; the aisle stays
free for the player. Off gives back only the figures it still holds (a standing one where it put
it, a seated one on its seat, shown): it stands each seated one up (`NpcSystem.stand`), then
moves every one back where it stood before, with its facing and visibility. The week 1 hub
(`src/week1/index.ts`) calls it from its first story listener, before the parts': on when
`hear-kickoff` starts, off on every other start.
`?talk=<id>` opens a talk on the first free frame, past `talks/gates.ts`, but only in a dev build
or one made with `VITE_CHEATS=1` (`urlTalk` in `debug.ts`, compliance F14); a beta build ignores
it. `?talk=1` stays the taxi's (`urlConvince`), under the same cheats gate.
On the pitch's opening slide **R** plays the recorded 30 s pitch (`wepeace-pitch.ogg`, Piper
voices, see docs/ASSETS.md); it hides the slide's written beats while it plays and stays silent,
button hidden, under `?audio=0` or with the sound effects off (`TalksOptions.muted`). It is not
a voice clip, so `?voice=0` leaves it on. It ends on Mapsky's last line: Gigi's "Four hundred
and one." in a synthetic voice was cut out of it on 2026-12-09 and stays a text line on slide 2
(docs/MAPSKY.md, docs/ASSETS.md), so every Gigi voice in the game is his own reading.

Voice (`voice.ts`, `voice.data.ts`): a `LineBeat` may name a clip (`voice`, an id of
`VOICE_CLIPS`), and the speaker's own recorded words play under the line, whose text is exactly
the clip's words. Only Gigi has voice clips: cuts of his own reading of *Cryptography is Not
Enough* (his release covers words of that talk only; no clone, no cloud service: docs/ASSETS.md,
Voice clips). The table mirrors `tools/assets/voice.json`, 38 clips for the kick-off, and is
written from it (`uv run python -m tools.assets.voice --pin`, or `--table` alone, between
`// voice:start` and `// voice:end`); `tests/talks-voice-data.test.ts` ties table, manifest and
talk lines together, and tests/test_assets_voice.py fails a table edited by hand.
`tests/gigi-voice.test.ts` ties the clips to the tags: a kick-off line tagged `// cut: <id>`
names the same id as its `voice`, every voiced Gigi line carries that tag, and once the deck
holds a cut line each Gigi line is a cut or a filler; no other talk gives him a voice.
`voice.ts` has no DOM: it picks the first of a clip's files the browser can play (below the asset
base), plays one clip at a time and loads one clip ahead. A file that fails before it sounds (an
error, a refused `play()`, or no sound within the clip's length plus `VOICE_GRACE_S`, 3 s: a held
download fires no error) hands over to the clip's next playable file, once; when that one fails
too, or a file fails after it sounded, the clip fails (`VoicePlayerOptions.onFailed`) and its
line stays text. `index.ts` keeps one voice per talk
system: a line's clip starts when its beat shows (choice answers included) and stops on the next
beat, a choice card, the skip card, Esc or Leave, the talk's end or a hidden page; it never plays
over the slide recording (starting either stops the other: `TalkView.stopAudio`,
`TalkViewHandlers.onRecording`). `engine.ts` `nextVoice` walks the auto path (Space, every card
by its auto pick) to the next voiced line, whose clip loads ahead and is let go when the talk
closes. The talk stays player-paced: a clip that ends never moves it on. The skip card speaks
too: it shows its lines at once, and its voiced lines play one after another, each once
(`bestVoiceAt`; a clip that plays to its end or fails hands on, `VoicePlayerOptions.onEnded`
and `onFailed`), the next one loaded ahead. Closing the card (Space, Enter, Esc, E or a click),
a hidden page or the sound going off stops it, and a stopped clip hands on to nothing; R plays
nothing there. Silent with
the sound off (`muted`; a clip that plays stops on the next frame), under `?voice=0`
(`voiceParam`), for a speaker whose `VOICE_ON` is false, and outside a browser (no `Audio`).
Never under the menu: the frame loop skips `talks.update` there, so game.ts keeps the menu shut
while a talk is open (`menuBlocked` has `talks.active`).
While a clip really plays (its `play()` resolved) the subtitle box shows the speaker's tag
(`VOICE_TAG`, "Gigi's own voice") opposite the name tab, on the skip card after the line that
speaks (`TalkViewModel.bestSpeaking`); the line always shows as text. On the skip card every
line whose clip may play carries its tag (`bestTags`), dimmed while it is silent, so the card
does not move as the voice passes from line to line. The skip card hides the slide counter.

## Taxi (`src/taxi`)

Fast travel between places the player knows (docs/FIRST-HOUR.md 4.5). `data.ts` holds the
tunables and lines, `logic.ts` the pure parts (destination list: the goal first, known places
nearest first, home last; the save; the ride as a state machine), `model.ts` the taxi built in
code (about 300 triangles, vertex colours, one geometry; the parked taxis at the two ranks are
one InstancedMesh, each tilted to the ground under its wheels), `view.ts` the picker and the black of the cut. P anywhere or E at a rank
sign (by the flat and the cowork; a scooter within mount reach keeps E) opens the picker;
the taxi pulls up on the nearest taxi road
within 40 m, the cut lasts 2.6 s (Space skips), the player steps out at the destination's
arrival point facing it, the clock moves 15 minutes. No ride on the scooter, none before the
flat. Places become known within 35 m of their arrival point (`secsim.taxi.v1`). Debug:
`__secsim.taxi`.

### Navigation and the short start together (integration round, 2026-11-27)

- One goal chip: the story objective with the route's distance left, next manoeuvre and
  street-following needle. The Bay channel chip and feed show once the radio is won; the
  antenna game's card, guided run and keys wait for free time (after the lock-in), then its
  guided step takes the chip.
- No route while the intro stages the scooter: the first one is planned from the pose the
  player gets at the handover, so the chip never opens with "Turn around".
- One subtitle queue: the guard's leash lines (`guardVoice`, priority 1.6, on foot too) go
  through the navigation's voice queue. Gigi's turn calls, his banter and the story's ride lines
  (`rideVoice`) that shared it were cut on 2026-12-10 (compliance F11).
- The guard's leash keeps the straight line (a replan that avoids a U-turn on the spot makes
  the route longer without the player going anywhere). "Back on track" lands on the route 60 m
  short of the goal (`navigation.pointBefore`), facing along it; after it and after a taxi drop
  `navigation.jumped()` plans afresh quietly, so the reroute does not call a missed turn.
- The taxi pulls up and drives off along the scooter streets (`findRoute`, `pathEnd` and
  `pathStart` in `src/taxi/logic.ts`); without a usable route it keeps the straight segment.
- How-to cards still gate the table (the welcome match too), never during a story beat.
- The welcome match is played to 3, win by 2 (Felix, 2026-11-27).

## Minigames and collectibles (`src/minigames`, `src/collectibles`)

Table tennis is a stylised canvas overlay over the dimmed world (`minigames/pingpong/view.ts`),
in front of a painted backdrop of the cowork courtyard (`minigames-pingpong-courtyard`, 2D art
below the asset base; a CSS wall and floor until it loads);
rules, ball and Pablo's play are pure and deterministic in `pingpong/logic.ts`. E within
`TABLE_REACH_M` of the table opens the lobby; while it is open the world input idles. The
table waits for the story (`allowed`, `story.passed('hear-kickoff')` in `game.ts`): before the
kick-off has ended it shows no prompt, no how-to card and no lobby, so a match played on the
way to the talk cannot hand out the radio and leave the welcome match nothing to win. The first
serve of a match waits for the player's first input (`MatchState.waiting`), so nobody is served
at while still reading; later serves come by themselves. The welcome match skips the lobby, so
the board's rule line states its rule and the tech stack promise (`lobbyRule(true)`,
`setWelcome` in the view) while it runs, and its intro lines play in turn (LGTM answers
BrainOrb); rally comments that come up meanwhile are skipped, not queued. Sounds are
procedural WebAudio (`minigames/audio.ts`). A first win adds the Meshtastic radio to the HUD
shelf (`collectibles/shelf.ts`). Storage: `secsim.collectibles.v1`, `secsim.pingpong.v1`,
`secsim.sfx.muted.v1`, every access guarded.

## Mesh (`src/mesh`)

The mesh gameplay, slice "First Light" (`docs/MESH-GAMEPLAY.md`, sections 12, 15 and 16): take
an antenna at a crate (E), hold Q to see what it would hear, release to plant, bring four
places of the bay on the channel. Pure and tested: `sight.ts` (line of sight between two 3D
points against the height grid and `roofs.ts`, a bucketed roof index with heights), `graph.ts`
(hops, islands, flood, `survivesLossOfAny`, `coverageAt`), `network.ts` (nodes, links, status,
places on air; `plantNode` is the only way a node enters), `explain.ts` (why-not, feed lines),
`store.ts` (`secsim.mesh.v1`). Data: `rules.data.ts` is the only file with radio numbers
(value, unit, source, player basis, confidence, stage; felix-bot corrects them there),
`puzzles.data.ts` the hole (gateway, targets, perches, par), `feel.data.ts` timings and caps,
`lines.data.ts` every text. `view.ts` draws in six draw calls, seven for 3 s after a plant
(instanced boxes, glow, strings, preview and the x-ray flash of new strings as `LineSegments2`,
ring, sign sprites; unlit, no shadows), `audio.ts` is a WebAudio synth on the game's mute
switch, `hud.ts` the chip, the feed and the survey card with the Builder notebook generated
from the rules. `index.ts` owns the keys (capture phase; E only when no scooter is in mount
reach) and runs sight tests on events and on the 5 Hz preview tick, never per frame. Hooks in
`game.ts` and `debug.ts` are marked `// mesh hook`.

## Lock-in (`src/lockin`)

The Demo Day vertical slice (`docs/DEMO-DAY.md` §9): W1 "Proof of Coffee" as an SVG and CSS
comic overlay over the dimmed world, no new triangles. `engine.ts` is a pure reducer (items,
hotspots, combinations, locks, lamps, who solved what; a green lamp locks its devices);
`rooms/w1.ts` holds every text, print and seal; `show.ts` is Friday's show as a second pure
reducer; `sha256.ts` makes the prints synchronous (`scripts/lockin-seals.mjs` picks salts and
seals). `index.ts` runs the session: E at the annex's courtyard wall (`nearAnnexWall`), a
capture-phase key listener that swallows every key but modifier combinations, the save
`secsim.lockin.v1` (the action log, replayed), the brew (node collectible, `setTime(14)`) and
the BBQ (`setTime(18.5)`). `tests/lockin.test.ts` searches every state breadth first and checks
that each can still finish alone.

Friday (docs/W1-DEMO-SPEC.md rows 22 to 26): on the first open the room drips its opening lines,
one per heist item (`rooms/w1.heist.ts`: the fetched coffee, the adapters and the ticket, or a
stand-in for each), the room's instruction pinned last from the first frame. An answer shows at
once; opening lines still waiting drip in after it, or after the welcome back of a later open.
The brew card offers "To the stage · 14:00" or "Stay a bit"; at `demo-w1` an
unbrewed room goes straight to the show (`LockinOptions.demoDue`), and the crate's adapters give
READY its own line. The show sets only the sky hour; the day is the story's. After a close E at
the wall waits `REOPEN_S`, and after "To the BBQ" until the player has left the wall. The rest
of Friday is the week 1 hub's part `src/week1/friday`: `bbq.ts` stages Zé, Pablo and Gigi at
`COURTYARD_GRILL` while `bbq-friday` runs and puts back what it still holds afterwards; a player
who starts it off its start (the show at the annex wall) is cut there, facing the grill, at
18:30. E at Zé takes the skewer, 2 adds the side poncha; the beat's `friday-cut` takes the night
to the flat door at 23:00. `notes.ts` opens the room `friday-bedroom` from the flat door and ends
`bedside-notes` on the week 1 events (`seal-checked`, `notes-done`) or on "2 · Sleep on it" after
30 s. The step takes LGTM's leash. The Old Town rank's E reaches the spot the cut lands at,
but `game.ts` gives the taxi no E while `week1.prompt()` offers one, so the door wins there;
`tests/friday.test.ts` and `tests/taxi.test.ts` cover it. `endcard/` is the end card of `week-end` (spec
section 4): it opens by itself when the step starts, once (flag `end-card`), in the sleep card's
look, and its rows read the wallet's save (`dayTally` summed Sunday to Friday) and the week 1
flags. While open it holds every key (capture phase). Continue (E or Enter) ends the step, so
week 1 counts in the quest log, then sets 09:00 and toasts "Week 2 begins."; Stay (Esc) closes
it, and E at the flat door opens it again while the step runs. `week-end` has no leash: after
Stay the night is the player's and the taxi runs. The card's door reaches `CARD_REACH_M` out, the
messages' reach, which takes in the spot Stay leaves the player at; the Old Town rank's E reaches
there too, and game.ts gives the taxi no E while the card's prompt shows. A build made with
`VITE_DEMO_END=w1` (`buildFlags.ts`; `pnpm build:beta` sets it) ends the beta there: no Continue,
Stay alone.
`tests/endcard.test.ts` runs it over the real director and quest log.

## Music (`src/audio`)

The game's music is Zazawowow's catalogue on Wavlake, with the artist's consent: the theme
"WEBFIVEFOURTHREETWOONE" (`theme.data.ts`: URLs, levels, fades, storage keys) and the
soundtrack (`soundtrack.data.ts`: every on-air track, the theme first, with the cohort weeks
and the night it plays in, written by `tools/assets/music.py` from `tools/assets/music.json`,
the one source of the radio plan; held tracks never get there).
`theme.ts` is one player for the whole game, created in `main.ts` and shared by the intro and
the game. It has two decks in one WebAudio context: the theme deck always holds the theme (the
intro, the pause menu, the radio's first opener), the station deck holds the radio's track (the
theme too when a later ride opens with it or it comes back). Each deck is an
`<audio crossorigin="anonymous">` element streamed from Wavlake through
the OP3 counter (the local copy below the asset base only when the stream fails or times out,
keeping the position), into stream trim (copy target minus source loudness), low-pass and
level; both share the duck, the music volume and a bus the intro's procedural sounds use.
Nothing loads before the first key or click. Places claim the music by priority: the intro
(`cinematic/score.ts`), the pause menu (quiet, the theme deck), the scooter radio (the deck of
its track); the other deck fades out and pauses after 2.5 s of silence, so a radio track waits
under the menu instead of reloading.

`radio.ts` is WEB5 FM: on while riding, `V` toggles it (remembered), `U` skips to the next track
(shown on the station chip and in the Controls tab; the hint bar is full), 20 s of quiet after
the intro hands over on the scooter, no music on foot. A skip dips the track on air out for 0.3
s (`MUSIC_FADES.skipDip`), then the next one loads and fades in; more skips inside the dip only
change the track that loads, so a track skipped over costs no stream play. Every ride opens with
the theme: the session's first ride on the theme deck where the intro left it, every later fresh
mount as a new play on the station deck; the theme on air, or just played, goes on instead (never
the theme twice in a row), and a track the DJ line already named goes back into the bag. Then
`rotation.ts` (rules in `radio.data.ts` `ROTATION`) plays a seeded shuffle bag over the other
on-air tracks, limited to the week's playlist: by day every track whose weeks hold the week, at
night only those marked for the night. The week is weeks done + 1 from the quest store (week 1
until Friday night's end card, at most 6); night is when at least half the town's lamps burn
(`lampsOn` of the daylight, the window of the street lights and the sky: solar 18:52 to 05:08).
The game passes both in the radio frame (`radioWeek`, `radioNight`). A track that may not play
now keeps its place in the bag for its hour, so no track plays twice in one bag, and while the
playlist holds, every track of it plays once before any repeats; never one twice in a row. A
change of week or of day and night keeps the bag: night tracks that already played by day wait
for the next bag. The theme comes back after every fourth pick (`themeAfter`);
a pair (`pairs`: Stacks or Shackles then 110) plays as one pick, its second track straight
after the first and never alone, only while both are in the playlist, and the theme waits for
it; a first that could not play goes back into the bag without its second, and a second that
already played in this bag does not follow again; with 110 held the pair sleeps. Bag and position in `secsim.radio.rotation.v1` (a setting: a
new game keeps it; a bag stored before the theme left it is shuffled anew). Each new track is a
new stream play for the artist. Between two tracks the station is off air for 7 s: a DJ
line from a roster character names the next track and its artist (`radio.data.ts`, general lines
in turn, a track's own line when it comes up; every line says "next" before the title and reads
within the 7 s). FLX600's lines live with his others in `npc/flx.data.ts`; while he is muted
(`FLX, no.`, `?flx=0`) the game tells the radio he is silent, and the turn and his track line
pass to the next speaker. The off air moment only counts down while the radio plays, so nothing
loads for a player on foot. A track that cannot play (no stream, no copy) is skipped at once,
without off air or DJ line, and goes back to the end of the bag, so a dead connection does not
use the bag up; after three in a row the chip says "No signal" until the next ride. The chip
shows only while riding: the title, Zazawowow and the track's Wavlake page; off air, while the
line names the next track, the link names the one that just played ("Support ... on Wavlake").
Speech (story subtitles, NPC bubbles, fresh mesh feed lines) ducks the music; mesh sounds dip it
(they ask the mute switch just before playing); table tennis and the lock-in hold it down.
Settings: Music on or off and its volume (`secsim.music.on.v1`, `secsim.music.volume.v1`),
separate from the sound effects switch. While the music is off (or at volume 0, or muted by
`?audio=0`) nothing loads: a deck keeps its track (status `waiting`) and loads it once the music
is on again, so OP3 counts no play nobody hears; the radio holds still (no start, no skip, no off
air) and its chip says the music is off. Switched in the menu, the chip says what changed once
the menu closes: the music is off, or the track on air. Debug: `window.__secsimTheme.debug()`
(with `station`), `__secsim.radio.state()` (with `played`, `week`, `night`, `playlist` and `picks`),
`__secsim.radio.skipToEnd(leftS?)`, `__secsim.radio.next()`, `__secsim.setTime(h)` (night),
`__secsim.intro.musicLog()`.
