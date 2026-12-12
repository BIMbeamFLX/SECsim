# SEC Simulator development

Week 1 takes the player from a grey office to Friday night in Funchal. Start with
the [playable route](W1-DEMO-SPEC.md), the [quick start](../README.md#run-from-source)
or the [story and asset dashboard](CDE.md). The full game uses a 4.7 by 6.0 km
playable bay and a separate airport scene for the intro.

## Pull requests

Submit every change through a GitHub pull request from a working branch.
Use the existing open PR for related changes and a new PR for separate work.
Include the checks you ran and any known limitations. Keep direct pushes to
`main` and automatic merges disabled. Felix handles merges.

## Getting started

Requirements: Python >= 3.12 with `uv`, Node >= 24 with `corepack`, Blender 5.1 (for the
models), network for the first run. Run all commands from the repo root.

The world, the textures and the models are generated or downloaded, not committed
(`apps/web/public/world/`, `apps/web/public/assets/` and `assets-incoming/` are in `.gitignore`).
A fresh clone reproduces them in this order:

```bash
uv sync                                                    # Python dependencies
corepack pnpm install                                      # JS dependencies

# 1. World: terrain, OSM buildings and roads, places (about 2 min, cached in .cache/)
uv run python -m tools.bake --out apps/web/public/world
uv run python -m tools.bake.backdrop --out apps/web/public/world --town
#    Airport patch for the intro (runway on columns, apron, terminal; after the main bake)
uv run python -m tools.bake.airport --out apps/web/public/world-airport \
  --bay apps/web/public/world/meta.json
#    The game island heightfield is committed (data/collage_height.png, issue #6); after a
#    collage bake refresh it and its meta file:
uv run python -m tools.bake.collage.export

# 2. CC0 assets (Poly Haven, ambientCG) by tools/assets/manifest.json, about 290 MB
uv run python -m tools.assets --verify

# 3. Sketchfab models (CC BY 4.0), by hand: see below, then check them
uv run python -m tools.assets.sketchfab

# 4. Blender builds: props and plants (BLENDER = path to blender.exe, see below)
"$BLENDER" --background --factory-startup --python tools/blender/prop_build.py --
"$BLENDER" --background --factory-startup --python tools/blender/veg_build.py --

# 5. Post-process the built models (licence note, lighter copies) and check the credits
uv run python -m tools.assets --export-only
uv run python -m tools.assets.credits --check

# 6. 2D art: WebP from the accepted PNG masters in assets-incoming/2d (docs/ASSETS.md)
uv run python -m tools.assets.art2d

# 7. Music: the soundtrack's fallback copies from the Wavlake sources in
#    assets-incoming/wavlake/ (ffmpeg on PATH, a few minutes; the game streams, see below)
uv run python -m tools.assets.music
uv run python -m tools.assets.music --check

# 8. Gigi's voice: his reading, saved by hand (see below), cut into clips by tools/assets/voice.json
uv run python -m tools.assets.voice                        # build the clips, equal to their pins
uv run python -m tools.assets.voice --pin                  # after a change to the clips: pin
uv run python -m tools.assets.voice --check                # verify the installed clips
node apps/web/scripts/deck2ts.mjs docs/talks/kickoff/deck-final.json \
  apps/web/src/talks/gigi.data.ts                          # the kick-off from its deck

corepack pnpm dev                                          # http://localhost:5183
```

- **Sketchfab step.** Sketchfab downloads need a free account, so they are not scripted. For
  each model in `tools/assets/sketchfab.json` open its `source` page, download the format
  "glb" and save it as `assets-incoming/sketchfab/<name>/model.glb` (seven models).
  `tools.assets.sketchfab` checks size and sha256 against the record, warns if Sketchfab
  converted the file differently, and writes `assets-incoming/sketchfab/credits.json`, which
  the Blender builds read.
- **Blender.** `blender` is usually not on `PATH`. On Windows set
  `BLENDER="C:/Program Files/Blender Foundation/Blender 5.1/blender.exe"`. The builds read
  the Poly Haven sources from `assets-incoming/polyhaven/models/` and the Sketchfab files,
  and write `apps/web/public/assets/models/{props,veg}/`. `prop_build.py --only name,name` builds a subset;
  `veg_build.py --only name` builds one plant group.
- **Step 5** writes the licence into every built GLB (`asset.copyright`), a copy of each prop
  with 512 px textures for the low tier, and the per-tier copies of the sky HDRIs.
  Run it again after every Blender build.
- **Step 8, Gigi's voice.** Save his reading of "Cryptography is Not Enough" (CC BY-SA 4.0)
  from his page https://dergigi.com/cryptography (the file
  https://dergigi.com/assets/audio/cryptography-is-not-enough.ogg) as
  `assets-incoming/gigi-riga/cryptography-is-not-enough.ogg`. `tools.assets.voice` checks its size
  and sha256 against `tools/assets/voice.json`, cuts each clip at its pinned times with ffmpeg on
  this machine and writes Opus and MP3 copies below `apps/web/public/assets/audio/voice/`; a
  build must equal the pins. `--pin` writes gains, sizes and sums after a change to the clips,
  and the game's table of them (`VOICE_CLIPS` in `apps/web/src/talks/voice.data.ts`; `--table`
  writes only that), `--check` verifies the installed files (with no clips it has nothing to
  check and needs no source). In a worktree without the inbox, add `--root <main checkout>`.
  His recording goes to no cloud service and is never cloned: docs/ASSETS.md, Voice clips.
- **A new kick-off deck.** The content team's deck JSON replaces the committed
  `docs/talks/kickoff/deck-final.json` and goes in with `node apps/web/scripts/deck2ts.mjs
  docs/talks/kickoff/deck-final.json apps/web/src/talks/gigi.data.ts`: it rewrites only the block
  between `// deck:start` and `// deck:end`, tags each of Gigi's lines (a cut with its clip, or a
  filler) and exits 1 on a line that breaks his release. `tests/deck2ts.test.ts` fails while the
  block differs from what the committed deck writes. A changed clip goes in
  first (voice.json, then `--pin`), then the deck, then `pnpm -r typecheck` and `pnpm test`.
  Before both, `node apps/web/scripts/deck2ts.mjs <deck.json> --voice <their voice.json>` prints
  the block and warns about every cut its clip words differently. The whole build, the release
  rules, Gigi's beta check and how to withdraw his voice: docs/talks/kickoff.md.
- The bake downloads height tiles (Terrarium, AWS) and OSM data (Overpass) into `.cache/`.
  The second run needs no network. The backdrop bake runs after the main bake (it reads the
  origin from `meta.json`); `--town` adds the settlement raster `backdrop-town.u8`.
- Without a bake: `http://localhost:5183/?world=fixture` loads a small test world from the repo.
  Without assets the game falls back to generated textures and procedural models.
- **Music.** The sources are the artist's files from Zazawowow's album feeds on Wavlake, kept in
  `assets-incoming/wavlake/<release>/` (never shipped, never committed); the manifest
  `tools/assets/music.json` pins their size and sha256. Step 7 builds only the copies that are
  missing or differ from their pins (the theme stays byte-identical) and checks the rest. After
  adding or changing a track run `--pin`: it builds, measures the loudness, writes the pins and
  the game's `apps/web/src/audio/soundtrack.data.ts`; `--data` only rewrites that file. A
  track with `"on_air": false` is held: no copy, not in the game, not in the credits. The copy
  folders are hosted as they are, so step 7 and `--check` fail on any file there that no on-air
  track names (a held track's old copy); `--prune` removes those files, and `--pin` does too.
  A production build carries the same folders (Vite copies `public/` into `apps/web/dist/`), so
  both fail on such a file in the build too; `--check --dist <build>` checks any other build the
  same way. In a build they vet only those music folders, nothing else in it. The tool never
  changes a build: build the app again (Vite empties `dist/` first) or delete it.
  Without copies the game still plays every track from the stream; `?theme=local` plays only
  copies.
- Production build: `corepack pnpm build` writes `apps/web/dist/`. Rapier's WebAssembly ships
  as its own `.wasm` file (`apps/web/scripts/rapier-wasm.ts`).

## Fast feedback

Run `pnpm test:quick` for the release scans, recorded lines, deck, kick-off and ending.
Append Vitest file filters for the feature in progress, for example
`pnpm test:quick rental-stand anchors week1-lido`. Check the reported files: unmatched filters
do not fail if another filter matches. For one exact suite, use
`pnpm --filter @secsim/web exec vitest run tests/rental-stand.test.ts`.
For pipeline edits, run the matching Python module, e.g. `uv run pytest tests/test_assets_music.py`.
Keep full checks for integration and release. Import-based selection alone misses tests that
read content from disk, generated data and outside assets.

## Playing and checking

- Controls: WASD or arrows walk, Shift sprints, mouse drag or L looks, wheel zooms, E rides or
  leaves the scooter, T talks to an NPC, Esc opens the menu, C opens the credits.
- Checks: `uv run ruff check . && uv run ruff format --check . && uv run pytest` and
  `corepack pnpm typecheck && corepack pnpm test && corepack pnpm build`. CI runs the same on
  every pull request (`.github/workflows/ci.yml`).
- URL parameters: `?quality=low|medium|high`, `?time=14.4` (solar time in hours),
  `?layers=sky,terrain,sea` (only these layers), `?photo=x,y,z,lookX,lookY,lookZ[,fov]`
  (free camera), `?hud=0`, `?post=0` (no post-processing), `?world=fixture`,
  `?intro=0|1` (skip or force the intro), `?debug=1` (FPS and altitude in the HUD),
  `?voice=0` (silences the voice clips under the talks' lines; Mapsky's recorded pitch, R on its
  first slide, is not a voice clip and still plays: docs/DESIGN-QUESTIONS.md, question 16).
- In the game: `Esc` opens the menu (Controls, Settings, Credits & data sources) and pauses,
  `C` opens the credits, `H` shows or hides the key hints.
- Intro: the opening cinematic (6:40, `docs/INTRO.md`) plays on the first visit, then never
  again (`localStorage['secsim.intro.v1'] = 'seen'`). `?intro=1` forces it, `?intro=0` never
  plays it, `?introgate=0` starts without the "Press any key" screen, `?audio=0` starts muted.
  `Esc`, holding `Space` or "Skip intro" skips to the handover. The dev parameters `photo`,
  `layers`, `hud`, `world` and `time`, and browsers driven by WebDriver, skip it by default.
  Without `apps/web/public/world-airport/` the airport shots play as placeholders.
- Debug API in the browser console, `window.__secsim`, only in a dev build or one made with
  `VITE_CHEATS=1` (a beta build has none; `?talk=<id>` needs the same): `getState()` (position,
  fps, triangles and draw calls, total and per layer), `teleport(nr)`, `teleportTo(x, z)`,
  `setTime(h)`, `setQuality(tier)`, `setView({ yaw, pitch, distance })`,
  `photo({ x, y, z, lookX, lookY, lookZ, fov })`, `photo(null)`, `hideHud(true)`,
  `menu.{open, close, state}`,
  `layerInfo(name)`, `npcs()`, `avatar()` and `scooter.{mount, dismount, getState, teleportTo,
  drive}`. Example wide shot: `__secsim.photo({x:300,y:700,z:2600,lookX:0,lookY:60,lookZ:-600})`.
- Client structure: `apps/web/ARCHITECTURE.md`. World data format: `docs/WORLD-FORMAT.md`.
  Assets and licences: `docs/ASSETS.md`; the credits in the game (key C) come from
  `apps/web/public/credits.json`.
- The pipeline assets (`apps/web/public/assets/`, the baked worlds) are not in git. Still in git
  until asset audit 2026-12-02 steps P5 and P4: 15 files in `apps/web/public/models/` (12.9 MB)
  and 84 art and audio files in `apps/web/src/` (1.9 MB). `uv run python -m tools.assets` fetches
  the downloads, `uv run python -m tools.assets.own --from <folders>` installs the cast and roster
  figures (`tools/assets/own.json`). `VITE_ASSET_BASE=<url>` builds a client that loads them from an
  asset server instead of `public/` (`apps/web/ARCHITECTURE.md`, Asset base).

## Preview link

The playtest build is self-hosted (Felix, 2026-11-26: on our own box, tried locally first, no
login). `apps/web/scripts/serve-private.mjs` serves a built `dist/` with the right types for
`.wasm` and `.glb`, gzip for text, long caching for the hashed app chunks in `_app/` and `noindex`.
`build:beta` is `vite build --mode beta`, which sets `VITE_DEMO_END=w1` (`vite.config.ts`): the
end card offers no week 2, which is not cleared for the beta (compliance F08, F18). A plain
`build` keeps Continue.

```bash
corepack pnpm --filter @secsim/web build:beta      # writes apps/web/dist (about 470 MB)
uv run python -m tools.assets.music --check        # no held track's copy in its music folders
node apps/web/scripts/serve-private.mjs apps/web/dist 5377
```

For a Windows playtest, put `apps/web/scripts/Play-W1.cmd` and `serve-private.mjs`
beside the built `dist` folder. Run the launcher and open the printed local URL.
It starts on port 5378 and retries through 5388 if needed. A different port has
its own browser saves. The explicit server command above keeps its requested port.

The server binds to 127.0.0.1 by default and serves without a login. Setting `SECSIM_USER` and
`SECSIM_PASS` (at least 12 characters) turns on a login; Basic Auth sends it in clear, so put TLS
in front then, for example `tailscale serve` on the box.

Build only from a tip with the cut pitch: `git ls-tree HEAD apps/web/src/talks/wepeace-pitch.ogg`
must show blob 4975976 (cut in 94fff8c), never e9a2bc2, which 15 branch tips still carry on
2026-12-11, `main`, `feature/ci` and the main checkout's `feature/campaign-cast-and-levada` among
them (`docs/DESIGN-QUESTIONS.md`, question 20). Run the music check on every build before serving
or uploading it, wherever it sits: `--dist <build>` (in a worktree `--root <main checkout> --dist
apps/web/dist`). The check reads only the build's music folders, so it never sees the pitch. A
build that fails is built again or deleted, never served.

## What is here

| Path | Content | State |
| --- | --- | --- |
| `docs/CONCEPT.md` | Game concept (vision, week programme, missions, mobility, tech, roadmap) | Draft, iterated with Felix |
| `docs/PRIOR-WORK.md` | What already exists in `G:\Github\terrDVM` and `G:\Github\PalaceOfCulture` | Overview only, not read in depth |
| `docs/WORLD-PIPELINE.md` | Plan for terrain, city, harbour, assets; open decisions | Proposal |
| `docs/RESEARCH.md` | Sources and licences (Google, Overture, elevation data, vegetation) | Researched on 2026-11-20 |
| `docs/ASSETS.md` | Asset candidates, what was downloaded, source comparison | Kept up to date with `tools/assets` |
| `data/madeira_height.png` + `.meta.json` | Island height raster, 1024×536, 16 bit in RG | Done, seabed invented |
| `data/zones.json` | 21 climate zones: palette, terrain material, vegetation, scatter | Starting values, not measured from photos |
| `data/city-guide.json` | Design guide for the city (6 zones) and villages (5 types), zoning rules | Proposal |
| `data/locations.json` | 21 mission places with coordinates | Coordinates estimated, not verified |
| `design/moodsheets/` | Design canvas sources (7 artboards, `.dc.html`) | Published, never checked rendered |
| `tools/dem.py` | Builds the height raster from SRTM | Ran in the cloud sandbox, adjust paths |
| `tools/bake/` | Bakes the bay world from height tiles and OSM (data contract V1) | Runs, tested |
| `tools/assets/` | Fetches CC0 assets, derives tier sizes, post-processes GLBs, writes the credits | Runs, tested |
| `tools/blender/` | Builds props and plants from the downloaded sources (Blender 5.1) | Runs |
| `apps/web/` | Three.js client: terrain, backdrop, sea, harbour, buildings, roads, vegetation, props, sky, physics, scooter, NPCs | Runs on desktop, no phone test |
| `apps/web/public/models/` | Scooter and character files (committed), see `CREDITS.md` there | Scooter licence: page URL still missing |
| `tools/mood.py` | Builds the moodsheet artboards and is the source of the JSON data | Ran in the cloud sandbox |

## Build status

Branch `feat/walkable-bay`. The playable snapshot runs on http://localhost:5231
(`G:\Github\_secsim-snapshot`, `vite preview`).

Round 21 (2026-11-26) brought navigation on rides (`apps/web/ARCHITECTURE.md`, Navigation):
a route along the real streets (A*, scooter or foot, one-way streets from the next bake on), a
floating chevron and a route line (switch in Settings) and "Left in 80 m" in the goal chip;
the chip's words are in `apps/web/src/navigation/lines.data.ts`. Gigi's turn calls and ride
banter from that round were cut on 2026-12-10 (compliance F11): nobody calls the turns now.

Round 11 (2026-11-26) brought:

- **Labels:** place and goal labels are depth-tested and fade out whole when a building or the
  terrain covers them (one sight ray per label, hysteresis). Guidance in narrow streets is the
  HUD goal chip and the beam.
- **Eucalyptus:** slender pale trunks with strips of old bark, open hanging crowns in two
  variants; near and far clumps keep the same shape and tone. Only eucalyptus uses the shader
  that cuts foliage. Open: a dense stand costs up to about 4 ms more GPU time on the Intel UHD.
- **Distance LOD:** levels by size on screen for terrain tiles, buildings, roads, houses,
  plants and figures. Medium, 1334 x 1000 at 1.3x: bay 1675k to 977k frame triangles, Old Town
  1206k to 777k, Monte 1079k to 580k; draw calls 453 to 439, 289 to 278, 389 to 372. Low: bay
  1044k to 571k, Old Town 623k to 382k, Monte 576k to 345k. GPU time on the iGPU barely moves:
  the frame is shading-bound.

Checks at the merge: 102 vitest files (1428 tests), 300 pytest tests, typecheck, ruff and
production build clean; headless Chrome playthrough on medium without console errors; a slow
approach to the Old Town shows the same frame-to-frame profile as round 9 (no popping).

Round 9 (2026-11-26) brought:

- **HUD and menu:** one dark panel look for goal, speed, key hints, subtitles and toasts. `Esc`
  opens a pause menu with Controls, Settings (quality, sound effects, performance readout)
  and Credits & data sources. The map data notice is an info button next to the phone
  that opens the Credits page, which holds the full attribution line and all licences.
  FPS and altitude show only with `?debug=1` or the performance readout.
- **Far terrain trees:** the clumps near the camera are trees with trunks and follow the
  altitude: eucalyptus plantations low, maritime pine above, laurel forest in its cover, tree
  heath towards the summits (medium and high, procedural, no new assets).
- **Mountain roads and clouds:** steel guard rails on the mountain roads, a low whitewashed
  parapet on the expressway; the cloud deck has no stipple and no saucer puffs from above.
  The tile plan gives up far tiles one by one instead of collapsing; a ride no longer stalls
  when programs are first drawn.
- **Street level:** glazed cable car stations and car park decks, grey basalt setts and grey
  concrete footways, no tufts on paved ground, paving that ends at an edge.

Round 8 brought the per-pixel cloud deck slab, worn asphalt with guard walls and rock cuts on
the mountain roads, and one orange depth-tested beam for places and the goal.
Round 7 brought the orographic cloud belt (800 to 1600 m) that hides the summit massif from the
bay, switchback mountain roads (`tools/bake/collage/switchback.py`) and basalt rock colours.
Round 6 brought the cypherpunk pirate tone, asset round 1 in the bay (figures via
`VITE_ASSET_BASE`, see `docs/ASSETS.md`), sharpening and MSAA, and the front ridge with the
Poiso pass (`docs/WORLD-COLLAGE.md`).

Checks at the merge: 91 vitest files (1226 tests), 297 pytest tests, typecheck, ruff and
production build clean; headless Chrome playthrough on high without console errors. At medium:
bay 446, Old Town 296, Monte 447 draw calls (round 8: 451, 296, 448). Frame time could not be
compared: another process held the GPU during the runs and both builds swung between 31 and
90 ms. Re-measure on an idle machine.

## Artifacts outside the repo

- Concept document: https://claude.ai/artifact/X3gtdfQU9NX2foD3WYVvLf
- Moodsheets (design canvas): https://claude.ai/artifact/Rok39PGHkrMXVNg6rTYNuW

## What comes next

1. **Read the prior work properly.** terrDVM already has a terrain engine, OSM buildings and roads, a walkable player and a spec for a mesh calculator. PalaceOfCulture has a Three.js client, avatars, physics, multiplayer and a Blender→glTF pipeline. Decide what to take over first, then build. See `docs/PRIOR-WORK.md`.
2. **More 3D assets.** The 21 mission places are still to be built one by one in Blender.
3. **Make the open world playable.** This is the critical path ("Fake it till you make it").
4. **Script the story.** Felix has the flow in his head and wants to go through it together later.

## Open before a public release

- Scooter (`apps/web/public/models/scooter.glb`): Meshy community model, CC0 per the Meshy
  terms of use (section 3.3). The page URL is to be added by Felix; regenerate it without the
  brand reference in its prompt.
- Name and content use the Sovereign Engineering brand: consent pending.

## Story and asset dashboard

Run `pnpm cde` in the demo checkout. See [CDE](CDE.md) for private preview and editing.
