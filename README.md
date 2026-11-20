# SEC Simulator

Browser life simulator: six weeks of Sovereign Engineering on an open 3D Madeira.
Teaching instead of violence. Final mission: a FIPS mesh across the whole island.

**State 2026-11-20: first playable section. Funchal bay (4.7 x 6.0 km, with Monte) is walkable
on foot.** No missions, no vehicles, no Blender assets yet.
This repo is the handover from a Claude chat session to Claude Code.

## Running

Requirements: Python >= 3.12 with `uv`, Node >= 24 with `corepack`. Run all commands from the repo root.

```bash
uv sync                                               # Python dependencies
uv run python -m tools.bake --out apps/web/public/world   # bake the world (needs network, about 2 min)
uv run python -m tools.bake.backdrop --out apps/web/public/world   # backdrop: whole island, 80 m
uv run python -m tools.bake.airport --out apps/web/public/world-airport   # airport patch for the intro (after the bake)
corepack pnpm install                                 # JS dependencies
corepack pnpm dev                                     # dev server, http://localhost:5183
```

- The bake downloads height tiles (Terrarium, AWS) and OSM data (Overpass) and stores them in `.cache/`.
  The second run needs no network. The world is generated and not committed.
- Without a bake: `http://localhost:5183/?world=fixture` loads a small test world from the repo.
- Intro: the opening cinematic (2:45, `docs/INTRO.md`) plays on the first visit, then never
  again (`localStorage['secsim.intro.v1'] = 'seen'`). `?intro=1` forces it, `?intro=0` never
  plays it, `?introgate=0` starts without the "Press any key" screen, `?audio=0` starts muted.
  `Esc`, holding `Space` or "Skip intro" skips to the handover. The dev parameters `photo`,
  `layers`, `hud`, `world` and `time`, and browsers driven by WebDriver, skip it by default.
  Without `apps/web/public/world-airport/` the airport shots play as placeholders.
- Controls: WASD walk, Shift sprint, mouse drag turns the camera, mouse wheel zooms, L locks the pointer.
- Checks: `uv run ruff check . && uv run pytest` and `corepack pnpm typecheck && corepack pnpm test`.
- The backdrop bake runs after the main bake (reads the origin from `meta.json`), downloads 42 height tiles
  at zoom 11 and writes `backdrop.json` and `backdrop.u16`. Without these files the backdrop stays empty.
- URL parameters: `?quality=low|medium|high`, `?time=14.4` (solar time in hours), `?layers=sky,terrain,sea`
  (only these layers), `?photo=x,y,z,lookX,lookY,lookZ[,fov]` (free camera), `?hud=0`, `?post=0`
  (no post-processing), `?world=fixture`.
- Debug API in the browser console, `window.__secsim`: `getState()` (position, fps, triangles and draw calls,
  total and per layer), `teleport(nr)`, `teleportTo(x, z)`, `setTime(h)`, `setQuality(tier)`,
  `setView({ yaw, pitch, distance })`, `photo({ x, y, z, lookX, lookY, lookZ, fov })`, `photo(null)`,
  `hideHud(true)`. Example wide shot: `__secsim.photo({x:300,y:700,z:2600,lookX:0,lookY:60,lookZ:-600})`.
- Client structure: `apps/web/ARCHITECTURE.md`.
- World data format: `docs/WORLD-FORMAT.md`.

## What is here

| Path | Content | State |
| --- | --- | --- |
| `docs/CONCEPT.md` | Game concept (vision, week programme, missions, mobility, tech, roadmap) | Draft, iterated with Felix |
| `docs/PRIOR-WORK.md` | What already exists in `G:\Github\terrDVM` and `G:\Github\PalaceOfCulture` | Overview only, not read in depth |
| `docs/WORLD-PIPELINE.md` | Plan for terrain, city, harbour, assets; open decisions | Proposal |
| `docs/RESEARCH.md` | Sources and licences (Google, Overture, elevation data, vegetation) | Researched on 2026-11-20 |
| `data/madeira_height.png` + `.meta.json` | Island height raster, 1024×536, 16 bit in RG | Done, seabed invented |
| `data/zones.json` | 21 climate zones: palette, terrain material, vegetation, scatter | Starting values, not measured from photos |
| `data/city-guide.json` | Design guide for the city (6 zones) and villages (5 types), zoning rules | Proposal |
| `data/locations.json` | 21 mission places with coordinates | Coordinates estimated, not verified |
| `design/moodsheets/` | Design canvas sources (7 artboards, `.dc.html`) | Published, never checked rendered |
| `tools/dem.py` | Builds the height raster from SRTM | Ran in the cloud sandbox, adjust paths |
| `tools/bake/` | Bakes the bay world from height tiles and OSM (data contract V1) | Runs, 42 tests |
| `apps/web/` | Three.js client: terrain, backdrop, sea, harbour, buildings, roads, vegetation, sky, physics | Runs on desktop, no phone test |
| `tools/mood.py` | Builds the moodsheet artboards and is the source of the JSON data | Ran in the cloud sandbox |

## Artifacts outside the repo

- Concept document: https://claude.ai/artifact/X3gtdfQU9NX2foD3WYVvLf
- Moodsheets (design canvas): https://claude.ai/artifact/Rok39PGHkrMXVNg6rTYNuW

## What comes next

1. **Read the prior work properly.** terrDVM already has a terrain engine, OSM buildings and roads, a walkable player and a spec for a mesh calculator. PalaceOfCulture has a Three.js client, avatars, physics, multiplayer and a Blender→glTF pipeline. Decide what to take over first, then build. See `docs/PRIOR-WORK.md`.
2. **3D assets.** Felix wants real 3D assets, not only colour palettes. Blender is connected via MCP. A proposal for the first set is in `docs/WORLD-PIPELINE.md`. Style (low-poly or detailed) is not decided yet.
3. **Make the open world playable.** This is the critical path ("Fake it till you make it"). First section: Funchal bay with the harbour.
4. **Script the story.** Felix has the flow in his head and wants to go through it together later.

## Not done, although started

- Walkable bay: piers, bridges and viaducts are not yet separate parts, roofs are flat, terrain has about 30 m real resolution.
