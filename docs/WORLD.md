# Building Madeira

A rider leaving the cowork should be able to find the market by looking down the street. Start with that view. On the way back uphill, the same corner has to make sense from the other side. This guide covers what to draw, how to put it in the game and how to check that the route still works.

[Development setup](DEVELOPMENT.md) · [Inspect the asset catalogue](CDE.md)

## Choose the right place to edit

| If you want to change… | Start here, relative to the repository root |
| --- | --- |
| A road, quay or building footprint in the source data | `tools/bake/` and `data/locations.json` |
| How the street meets the terrain | `apps/web/src/world/heightfield.ts` and `apps/web/src/world/layers/roads/` |
| The cowork courtyard or its furniture | `apps/web/src/world/layers/landmarks/cowork.ts` and `coworkTech.ts` |
| Repeated steps, troughs and bollards | `apps/web/src/world/madeira-street-details.json` and `apps/web/src/world/layers/madeiraDetails.ts` |
| The separate Câmara de Lobos barbecue set | `apps/web/src/world/stage/` |
| A character or a prop | `apps/web/src/npc/data.ts`, `apps/web/src/assets.ts` and `tools/blender/` |
| An illustrated panel or portrait | `tools/assets/art2d.json` and `apps/web/src/art2d.ts` |

Placement data, collision and interaction must agree. Generated files under `apps/web/public/world/` and `apps/web/public/assets/` can be replaced by the next build. Make changes upstream.

## Give each turn a landmark

![The Lido rental stop seen from the player’s route](img/readme/lido.jpg)

Use the real island for proportions, materials and light. Simplify detail until the silhouette reads from a moving scooter. Keep the office greys for the bank and its visitors. Madeira gets lime plaster, dark volcanic stone, red tile, green shutters and deep blue water. Reserve strong Bitcoin orange (`#F7931A`) for the thing the player can act on. A decorative orange ring competes with an objective.

- **Cowork to Rua da Carreira.** Look downhill through the south gate near X 159, Z 756. Keep the 3.2 m descent open through the bend. Check both ends of every wall against the slope. The striped ramp is an optional detour. A rider with a trailer still needs a clear road.
- **Market.** Study the [stone portal and windows](https://www.visitmadeira.com/en/what-to-do/culture-passionates/heritage/monuments-and-architecture/mercado-dos-lavradores/). Green awnings lead to the coffee stall. A closed gate should look closed. Leave the playable side clear for the vendor, the brief message relay and its prompt.
- **Lido.** Use the [bathing complex](https://visitmadeira.com/en/what-to-do/experiencing-the-city-of-funchal/enjoying-the-sea/lido-bathing-complex/) to place the ticket window and pool furniture. Walk up to the rental stand, press **E**, rent the scooter and ride away. Check the rabbit’s route along the upper ledge from the rider’s camera.
- **Câmara de Lobos.** Painted boats and the slipway establish the [bay](https://visitmadeira.com/en/where-to-go/madeira/south-coast/camara-de-lobos/camara-de-lobos-bay/). Leave a clear sightline from the table aisle to the grill. Unlike the streets in Funchal, this deck lies 1.4 km west of the main grid. The stage supplies its own ground and blocked areas through the heightfield overlay.

Photographs guide the shapes and colours. Create original surfaces. When adding repeated street props, reuse an existing material and instance group. Turn the camera away and back to check that objects near a district boundary retain their colour and visibility.

## Rebuild the ground

The playable bay measures about 4.7 × 6.0 km at real scale. Local coordinates are metres from the centre of the bay’s bounding box, with X east, Y up and Z south. Sea level is Y 0. Point pairs in map data are usually **[X, Z]**. A point 30 metres north of you has a Z value 30 smaller.

Run these commands from the repository root in a development checkout. The first run fetches terrain tiles and OpenStreetMap data. Subsequent runs reuse `.cache/`.

```sh
uv run python -m tools.bake --out apps/web/public/world
uv run python -m tools.bake.backdrop --out apps/web/public/world --town
uv run python -m tools.bake.airport --out apps/web/public/world-airport --bay apps/web/public/world/meta.json
```

The bay supplies the origin for the other passes. For work on the compact island around it, run `uv run python -m tools.bake collage --out apps/web/public/world-collage`. Keep local bay coordinates intact when adjusting the distant scenery. A quick check with `?theme=local&world=fixture` uses a small test map. Verify street changes on the actual bay.

Read `meta.json` alongside `apps/web/src/world/format.ts`. The default grid spacing is about 8 m. Row zero is north. Decode each little-endian unsigned sample in `height.u16` as `sample * scale_m + offset_m`. Road grading and building pads affect the ground beneath the visible meshes. Near the player, keep the rendered ground aligned with the full grid on every quality setting.

**Example — a scooter catches on Ponte do Mercado.** Inspect the join near X 999, Z 904 from both banks. Compare the road profile, deck and Rapier collision geometry in `world/layers/roads/network.ts` and `bridges.ts`. Check the deck centre and both edges. Keep the railings solid and the approaches flush. Ride across in both directions, then walk the same line.

## Deliver an asset

Check the [cast register](../design/assets/cast/characters.json) before changing a character. Paths resolve from the register. A null reference means the design still needs art. Look approval and personal consent are separate. Keep Bowline’s mask separate from her amber glasses and keep Mapsky’s plum jacket and map pin. Use the [Funchal cast sheet](../design/assets/cast/funchal-week-one.png) for the local trio.

Keep source files under the ignored `assets-incoming/` folder. Commit the recipe, manifest, client wiring and appropriate credits. The local app serves assets from `apps/web/public/`. A hosted build can set `VITE_ASSET_BASE` to the parent of `assets/`, `models/` and the world folders.

1. **Find a source.** Check the catalogue first. Record creator, URL, licence and changes. Prefer original or CC0 work. For CC BY material, preserve attribution. Public downloads use `uv run python -m tools.assets --verify`. For the manually supplied GLBs listed in `tools/assets/sketchfab.json`, use `uv run python -m tools.assets.sketchfab`.
2. **Build only what changed.** In Blender 5.1, the prop and vegetation entry points are `tools/blender/prop_build.py` and `veg_build.py`. For example, run `blender --background --factory-startup --python tools/blender/prop_build.py --` followed by `uv run python -m tools.assets --export-only` to generate the lightweight copies and embed credits. Models listed in `own.json` need the supplied asset pack. Check them with `uv run python -m tools.assets.own --check`.
3. **Fit the game.** For props, put the glTF origin at the foot or waterline, Y up, front towards +Z. For figures, check feet at ground level, shadow, head turn and hand placement. Match the approved character sheet. Keep a readable fallback while the model loads. For 2D work, register the accepted PNG master, output size, transparency and hashes in `art2d.json`. Match its asset ID in `art2d.ts` and run `uv run python -m tools.assets.art2d` to produce WebP.
4. **Verify attribution.** Update the source records, run `uv run python -m tools.assets.credits` and review the generated `apps/web/public/credits.json`. Press **C** in the game. Keep © OpenStreetMap contributors (ODbL 1.0) and the [terrain source credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) available.

## Keep recordings and permissions together

Use real participants only with their consent and within the agreed scope. Record the source and permission alongside the asset before adding a real name, likeness or voice.

Monday opens with excerpts from Gigi’s [Riga talk and reading](https://dergigi.com/2022/09/10/cryptography-is-not-enough/) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Credit Gigi, identify cuts and arrangement, and keep the adapted clips under that licence. Use his own recorded words verbatim. Other characters deliver the jokes. Never clone his voice.

`tools/assets/voice.json` pins the source recording, clip times and hashes. With the original recording in its listed inbox path and ffmpeg installed, `uv run python -m tools.assets.voice` builds the clips. Edit the approved deck in `docs/talks/kickoff/deck-final.json`, then regenerate its client block.

```sh
uv run python -m tools.assets.voice --check
node apps/web/scripts/deck2ts.mjs docs/talks/kickoff/deck-final.json apps/web/src/talks/gigi.data.ts
```

Play the talk with `?theme=local&intro=0&talk=kickoff`. Listen to each cut against its subtitle. An empty clip folder can pass verification. For a withdrawal, disable `VOICE_ON.gigi` in `apps/web/src/talks/voice.data.ts`, update its switch test, deploy and remove the hosted clips.

WEB5 FM uses Zazawowow’s music with the artist’s permission for this game. Keep the [theme credit](https://wavlake.com/track/3504d80b-b4bf-4196-923b-7ed8b60caec9), respect `on_air` in `tools/assets/music.json` and keep held tracks out of builds. Build local fallback copies with `uv run python -m tools.assets.music` from approved files under `assets-incoming/wavlake/`. Use `?theme=local` for testing.

The original *History of Maps* deck and illustrations are by Felix. If the Madeira image on slide 12 uses Sentinel data, retain “contains modified Copernicus Sentinel data”.

## Rebuild the Grey Men

For the office and cabin, run the following from the repository root with Blender 5.1. Choose a separate output folder for the Blender scene and previews.

```sh
blender -b -t 4 --factory-startup -P tools/blender/grey_clerks.py -- --out ../grey-clerks
```

Copy only `grey-standing.glb` and `grey-seated.glb` into `apps/web/public/assets/models/props/` before building the demo. Keep the generated files in the private asset pack. Without them, the intro uses the procedural poses. The photographer on Monday uses a separate articulated rig.

## Check the cost from the saddle

`apps/web/src/config.ts` defines whole-frame limits. Low allows 300 draw calls and 871,000 triangles, Medium 600 and 1,945,000, High 1,200 and 4,278,000. Budget for everything visible together. Check the silhouette on Low before adding fine detail on High.

```sh
pnpm --filter @secsim/web exec vitest run w1-world.test cowork-tech.test realworld.test bridge-ground.test santa-luzia.test roads.test landmarks.test walk.test
uv run python -m tools.assets.credits --check
uv run python -m tools.assets.art2d --check
uv run python -m tools.assets.music --check
```

For a performance comparison, hold the camera and settings constant, warm up for 30 frames, then sample at least 180 frame intervals. Aim for **p95 ≤ 20.8 ms** on the Week 1 route. Report GPU, resolution, preset and render scale. Measure the moving Walk separately from a fixed view of the bay.
