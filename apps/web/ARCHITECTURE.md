# Client architecture

Local frame: x east, y up, z south, metres. Origin and extent come from `meta.json`.

## Layers

`world/layers/index.ts`, fixed init and update order: sky, terrain, backdrop, sea, harbour,
buildings, roads, vegetation, props, markers.
A layer is `{ name, init(ctx), update?(dt, ctx), dispose() }` and keeps no state outside what it
creates. `init` adds objects to `ctx.scene`; `dispose` removes them and frees geometries and
materials. Put everything under one root object per layer: top-level scene children added during
`init` are what the debug statistics attribute to the layer.

`WorldContext` (`world/context.ts`) is the only way to reach shared state: `heightAt`, `grid`,
`data`, `physics`; `quality`, `settings` (tier budget from `CONFIG.quality`: `lod`,
`layerTriangles`, `maxTriangles`, `maxDrawCalls`, `textureSize`); `time`;
`env` (`sunDirection`, `daylight` written by the app each frame; `sunColor`, `horizonColor`,
`envMap` owned by the sky layer); `weather`; `rng(seedName)` (deterministic, never use
`Math.random`); `textures`; `focus` (centre of the shadow area).

## Light and post-processing

The sky layer owns all light: a cascaded `SunLight` (`render/shadows.ts`; the moon at night),
ambient light from `scene.environment` (PMREM of the sky, no HemisphereLight), haze through
globally patched fog chunks (`layers/sky/fog.ts`, must be installed before other layers compile
materials, hence sky first) and `renderer.toneMappingExposure`. `ctx.sun` is kept in sync but
invisible. Own ShaderMaterials with `fog: true` must include `fog_pars_vertex` and `fog_vertex`.
The frame loop renders through `render/post.ts` (`createPostPipeline`): medium and high use an
MSAA HDR scene pass, bloom and a grading pass; low renders directly; `?post=0` forces that.
From a shadow distance scale of 8 (overview shots) the shadow pass is skipped.

## Layer notes

- terrain: tiles of 64 cells, node stride 1/2/4/8 by measured height error, skirts; splat maps
  from `layers/terrain/maps.ts`; lighting normals from a relief texture, equal on all LODs.
- backdrop: whole island at 80 m from `backdrop.json` (second bake step), apron on the bay edge.
- buildings: `layers/buildings/`; chunk LOD near/mid/far, detail meshes built on demand; blocks
  of 4 x 4 chunks draw the far massing in one call. Walls match the collider (`mesh/buildings`).
- roads: `layers/roads/`; ribbons cut to the terrain triangles, three LOD steps, bridges, stairs,
  tunnel portals. `buildBridgeColliders` feeds the physics world.
- sea and harbour: `layers/sea/waves.ts` (`waveHeightAt`, `wavesGlsl`) is for everything that
  floats. Piers are planned in `world/mesh/piers.ts`; the same solids are rendered, collide
  (`physics.pierColliders`) and are walkable over water (`createPierIndex` in the controller).
- vegetation and props: per-plant LOD with pooled instances and impostors; budgets in
  `layers/vegetation/settings.ts`.

## Chunks

`world/chunks.ts`: the world is cut into square chunks (`CONFIG.world.chunkSizeM`, 256 m).
`groupByChunk(items, position)` buckets objects, `ChunkGroup` holds one object or a list of
detail levels per chunk with a bounding box. Call `group.update(camera.position, frustum?)` in
`Layer.update`; it shows the level for the distance (`setLodDistance`, `setLodScale`, hysteresis)
and can hide chunks outside the frustum (plus `cullMarginM`, for shadows). `dispose()` frees all.

## Textures

`render/textures.ts`: `ctx.textures.get(name)` or `getTextureSet(name, quality)` returns a shared
`{ map, normalMap, roughnessMap, aoMap, repeatMeters }`. Sets are generated on first use
(`render/texgen.ts`, seamless, size per tier), cached, and owned by the registry: do not dispose.
UVs are in tiles: metres / `repeatMeters`. For another repeat use `texture.clone()`.
Names: asphalt, cobble_basalt, calcada, concrete, plaster, roof_tile, basalt_rock, soil, grass,
forest_floor, sand_dark, pebbles, wood, water_normal. `plaster` is near white, tint it with
`material.color`. `roughnessMap` packs AO in R and roughness in G.

Downloaded PBR files replace a name without code changes via `public/assets/textures/manifest.json`:
`{ "textures": { "grass": { "map": "grass/color.jpg", "normalMap": "grass/normal.jpg",
"roughnessMap": "grass/roughness.jpg", "repeatMeters": 2 } } }` (`aoMap` optional).

Shader helpers: `render/noise.glsl.ts` (hash, noise, fbm, triplanar, detiling), `render/shader.ts`
(`extendMaterial`, `addWorldVaryings`, `insertAfter`); `render/texlab.ts` is a worked example.

## Debug API (`window.__secsim`)

- `getState()`: player, fps, renderer totals, `hours`, `quality`, `activeLayers`, `camera`, and
  `layers[name] = { triangles, drawCalls, objects }` (main pass, visible and inside the frustum).
- `teleport(nrOrName)`, `teleportTo(x, z)`, `setTime(hours)`, `setQuality(tier)`, `hideHud(bool)`.
- `setView({ yaw, pitch, distance })`: follow camera; radians, yaw 0 looks north, positive west.
- `photo({ x, y, z, lookX, lookY, lookZ, fov? })`: free camera, shadows centre on the view
  target (at most 3 x shadow range away). `photo(null)` returns to the player.
- `intro.play()`, `intro.skip()`, `intro.seek(seconds)`, `intro.state()`: the opening cinematic
  (phase, shot, subtitle, saturation, studio draw calls). Present only if the intro ran, and
  only once the game has loaded.

## URL parameters

- `?layers=sky,terrain`: load only these layers; no `sky` means no light. Opt-in: `texlab`,
  all texture sets at (0, 900, 0): `?layers=sky,texlab&hud=0&photo=0,926,24,0,900,-2`.
- `?time=15.5`, `?quality=low|medium|high`, `?world=fixture`, `?hud=0`, `?post=0`,
  `?photo=x,y,z,lookX,lookY,lookZ[,fov]` (start with the free camera).
- `?intro=1` forces the intro, `?intro=0` never plays it, `?introgate=0` skips its start screen,
  `?audio=0` starts it muted. `photo`, `layers`, `hud`, `world`, `time` and WebDriver skip it.

## Cinematic (`src/cinematic`)

The opening cinematic (`docs/INTRO.md`, 2:45, 27 shots) runs before and during the game load.
`main.ts` calls `startIntro()` before `loadWorld()` and `intro.attachWorld(game.cinematicHost())`
once the game runs; the intro is the loading screen.

- `shots.ts`: the shot list as data (duration, set, stage, camera track, saturation, fades,
  subtitles, the one story button, handover). Change the story here, not in the engine.
- `engine/`: playhead (`core.ts`, pure, tested), timeline maths, camera tracks, overlay (bars,
  subtitles, phone, skip), grade, procedural ambience, storage (`secsim.intro.v1`) and the
  director. Shot 1 waits until the world and every set are built and five world views
  (`INTRO_WARM_VIEWS`) have been rendered behind the black hold, so the load and a cold shader
  cache stall there and not in the middle of the film.
- Two stages. **Studio**: a set with its own `Scene` (office, packing, cabin), drawn by the
  intro's own renderer with a saturation grade; the game does not render. **World**: the game
  renders its scene with the camera the director copies in (`Game.cinematicHost()`,
  `setCinematic`); input and HUD are off, saturation runs through the post grade
  (`PostPipeline.setSaturation`) or a CSS filter on the direct tier.
- Sets in `scenes/<id>.ts` export `createScene(): CinematicScene` and are found by file name.
  `approach` loads the airport patch (`public/world-airport/`, `tools/bake/airport.py`) into the
  world and keeps it until the intro ends; `arrival` places the forecourt and the coast road on
  the backdrop and films the bay reveal.
- Handover (shot 27, or a skip): `scenes/arrival/plan.ts` snaps the spawn to Avenida Santiago
  Menor and faces the goal; `scenes/arrival/target.ts` (owned by the game) seats the player on
  a scooter (`Vehicles.placeRider`), hitches the trailer with Gigi (the Gigi NPC is hidden
  meanwhile), sets the goal beacon and hides the location labels until the player rides off.

