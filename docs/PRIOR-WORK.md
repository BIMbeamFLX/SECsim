# Prior work in existing repos

State 2026-11-20. **Overview only.** Read were the directory structure, the README of both
repos, `CLAUDE.md` of PalaceOfCulture and the beginnings of three planning files in terrDVM.
No code was opened, nothing was run. Check everything here before taking it over.

## G:\Github\terrDVM (now calls itself terrCVM)

Local demo of a "Terrain Data Vending Machine": pick a bbox, generate terrain, add buildings,
roads and land use, 3D preview. According to the README a working demo; the payment tier is
deliberately left out.

Relevant for SEC Simulator:

| Part | What it is according to README/structure | Use |
| --- | --- | --- |
| `packages/terrain-engine` | Terrain generation: Mapzen Terrarium DEM, decoding, resampling to a 192² grid, mesh | Replaces `tools/dem.py`. According to the README tested over Madeira's central massif (439–1831 m) |
| Buildings and roads | OSM footprints, extruded onto the terrain | Exactly the city stage from the concept |
| `apps/player` | Presence, geo notes, globe, avatar placement, "the walkable world" | Possible starting point for the walkable world |
| `apps/terrain` | Pick a bbox, query data coverage, generate and export a 3D model (GLB fixture present) | Terrain tiles for mission places into Blender |
| `apps/corpus` | Renders tiles from relay events and blob hashes alone | Delivering the world via Nostr + Blossom |
| `.planning/MESH-CALCULATOR.md` | Spec of a point-to-point radio calculator on the terrain, with FIPS reference. Status: specified, not scheduled | Domain basis for the mesh mission. The game only needs a simplified line of sight |
| `.planning/VERTICAL-SLICE.md` | One Funchal tile (14/7422/6618) runs the whole public path | Funchal is already a test area there |
| `.planning/FIELD-PROTOCOL.md`, `apps/field-measurement` | Protocol for range tests on site | Real measured values possible for the game |
| `services/blossom-gis`, `services/terrain-mcp` | Python service for collection, storage, source checks; MCP service | Server side of the geodata |
| `packages/napplet-kit`, `packages/geo-protocol` | Shell adapter, verification, map view; geo protocol | Napplet scaffold |
| `scripts/verify-source-policy.mjs` and others | Checks for the licence policy of data sources and provenance | Licence discipline is already solved there |
| `art/blender/secrab_ring.blend`, `art/characters/secrab/` | Blender file and model sheets of the figure "secrab" | Existing character asset |

Orthophoto source according to `madeira-imagery-descriptor.json`: Esri World Imagery. Check its terms of use before images land in the game.

## G:\Github\PalaceOfCulture

"600 Billion — The Palace of Culture": web-first, stylised 3D social MMO. According to the README
a playable pre-alpha with three walkable worlds and multiplayer presence.

Relevant for SEC Simulator:

| Part | What it is according to README/structure | Use |
| --- | --- | --- |
| `apps/web` | Three.js + react-three-fiber, VRM avatars (`@pixiv/three-vrm`), `ecctrl` character controller, Rapier physics, GLTF/Draco/KTX2, instancing and LOD | Complete client stack. Probably the base for SEC Simulator |
| `apps/server` | Colyseus (authoritative movement), HTTP API, SQLite audit core | Multiplayer, if wanted |
| `packages/assets-pipeline` | Blender→glTF pipeline | Use directly for the 3D assets |
| `packages/identity`, `ownership`, `multiplayer`, `napplet-kit`, `napplet-framework` | Identity, signed ownership chain, netcode, napplet building blocks | Avatar login, save game |
| `napplets/map`, `feed`, `zap` | Finished napplets | Map and zaps in the game |
| `godot/` | Godot 4.7 client as a separate module | Alternative engine, rather not for the browser path |
| `tooling/blender`, `tooling/intro-cinematic`, `tooling/video` | Blender tools, intro film | Asset building and intro |
| `docs/STREET-HANDOFF.md`, `STREET-LEVEL-PLAN.md`, `AVATAR-PIPELINE.md`, `GAME-LOOP.md`, `REVIT-EXPORT.md` | Handovers and plans for street, avatars, game loop | Read first |
| `infra/NSITE-FIPS.md`, `HOSTING.md` | Hosting via nsite and FIPS | Delivery |
| `.claude/skills/` | Skills: `build-mobile-threejs-games`, `optimize-threejs-games`, `build-game-camera-controls`, `author-game-levels`, `build-game-map-editor`, `create-game-vfx`, `build-game-audio-feedback`, `test-playable-web-games`, `ship-web-games`, `fips`, `600b-design-laws` | Take over into the SECsim repo or link them |

Invariants from `CLAUDE.md` there that make sense here too: "Art is static, state is data"
and a hard budget of 30 FPS on mobile devices with `InstancedMesh`, LOD and clustering.

Last commit there: "feat: add walkable cypherpunk street architecture preview".

## Recommendation

Do not start from zero. Obvious split:

- **Terrain, buildings, roads:** from terrDVM (`terrain-engine`).
- **Client, avatars, controls, physics, asset pipeline:** from PalaceOfCulture (`apps/web`, `packages/*`).
- **New in SECsim:** Madeira-specific world (climate zones, facade kit, 21 mission places), vehicles, week flow, mesh mission.

First task for Claude Code: actually start `apps/web` and `apps/player` and check which of the
two leads faster to a walkable Funchal.

## Start test 2026-11-20

Both repos as independent clones under `G:\Github\_secsim-starttest\`, Node 24.15.0.
Originals unchanged.

| | PalaceOfCulture `apps/web` | terrDVM `apps/player` |
| --- | --- | --- |
| Commit | `c79d7ec` (`feature/palace-arrival-redesign`) | `66cbb7a` (`feat/corpus-napplet`) |
| Install | ok, pnpm 9.12.0 | ok, pnpm 10.8.0, only a warning about Node <25 |
| Start | first build `shared`, `multiplayer`, `napplet-zap...`, then `corepack pnpm dev:web` | `corepack pnpm --filter @terrcvm/napplet-player dev` |
| Seen in the browser | 3D street renders, third-person figure, NPCs, HUD | Intro, globe, vector map. "SOURCE UNAVAILABLE", no terrain |
| Errors | `/avatar/imported/builder.glb` missing in the clone, a stand-in figure is shown | no geodata without a napplet shell; the dev shim named in the README does not exist |
| Not checked | Walking by keyboard (a dialog was open), backend, multiplayer | 3D preview and walk mode, because no terrain loads |

Findings from the code (agents, backed with file:line in the clone, not re-read one by one by me):

- Palace: the ground is a flat box of 144 x 184 m (`StreetWorld.tsx:40-43`). No heightfield,
  no level format, no streaming. Worlds are hard-branched in `PalaceScene.tsx`.
- terrDVM: `buildTerrainMesh` and `extrudeFootprints` return plain typed arrays
  (`terrain/mesh.ts:16-22`, `buildings/extrude.ts:28-35`), directly usable in `THREE.BufferGeometry`.
  Data fetching depends on the shell (`resource-client.ts:42-46`) and must be solved anew in SECsim.
- terrDVM walk mode: 12/36 m/s, fixed 1.5x vertical exaggeration, no building collision
  (`preview3d.ts:498-500`, `663-735`). Placed avatars are 21 m tall (`app.ts:63`),
  the walking figure 1.75 m (`preview3d.ts:519`).

**Result:** neither of the two leads directly to a walkable Funchal. The hypothesis from the
interview holds: own Three.js client in SECsim, controller/camera/physics modelled on Palace,
terrain and building geometry from the pure functions of the `terrain-engine`, own data fetching.

## Other possibly relevant repos (not opened)

`G:\Github` also holds `street-of-sec-assets`, `joinAvatarPipeline`,
`citadel-resources`, `palace-napplets`, `napplet-kit`, `nappelin.com`, `naped_snow`,
`ludusnostri`, `blossom-server`, `Demo-01` to `Demo-05`.
