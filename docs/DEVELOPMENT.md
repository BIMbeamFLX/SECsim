# Developing SEC Simulator

For movement, UI or a first pull request, start with the small world included in Git. For a route, story or performance change, use the full island. The [editor guide](CDE.md) covers dialogue and screenplay changes.

## Getting started

On Linux, run `./dev.sh` for the game or `./dev.sh cde` for the editor. The launcher
installs the locked JavaScript packages on first use and accepts Vite flags, for example
`./dev.sh --port 5185`. Use a regular project directory outside `.cache/` or
`private-archive/`. Both servers restrict access to these directories. For WSL, clone
in your Linux home directory so Linux owns the dependencies and file watching works.

Use a dedicated checkout and branch. Keep Windows and Linux virtual environments in separate checkouts. Install Node.js 24+, Corepack, Python 3.12+ and uv. Corepack reads the pinned pnpm version from `package.json`. If your Node installation omits Corepack, install it first. Run commands from the repository root unless stated otherwise.

```sh
uv sync --frozen
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

The game and the editor's **Game** link use the bundled world if the local island is missing
and no `VITE_ASSET_BASE` is configured. Restart Vite after adding or removing the island.
To test that world even when you have the full pack, open [the fixture](http://127.0.0.1:5183/?world=fixture&theme=local&intro=0). If Vite picks another port, keep the query string and change the port. Walk with **WASD**, drag to look around and use **E** at a prompt. The fixture is small enough to check a camera fix before downloading any terrain. Browser saves belong to the exact origin, including host and port.

## The full island

The optional Week 1 media pack adds 13 WebP illustrations in `apps/web/src/week1/art/` and 29 additional H.264 films in `apps/web/public/films/`. Install these before starting Vite or building. The illustrations supply the receipts, Scarf portrait and closing image. Without the pack, HTML clues and live camera shots keep the route playable. Add `&film=0` to use the live camera with the pack installed. Keep these optional files outside Git. The opening film is already included.

For an approved local asset pack, check that `apps/web/public/` contains `world/meta.json`, `world-airport/`, `assets/` and `models/`. A new Git worktree leaves out generated files. To use a separate asset server, set `VITE_ASSET_BASE` to the URL containing those directories before starting Vite or building. The fixture and `credits.json` always load from the app.

To generate the terrain yourself, run these in order. The first bake downloads elevation and OpenStreetMap data and caches inputs under `.cache/`.

```sh
uv run python -m tools.bake --out apps/web/public/world
uv run python -m tools.bake.backdrop --out apps/web/public/world --town
uv run python -m tools.bake.airport --out apps/web/public/world-airport --bay apps/web/public/world/meta.json
```

See [World and assets](WORLD.md) for models, textures, art, music and licences. The terrain bake gives you geography. It cannot reproduce separately supplied cast models, approved artwork or recordings. Keep source material in `assets-incoming/` and generated output out of Git.

Open [Funchal](http://127.0.0.1:5183/?theme=local&intro=0) or [force the opening](http://127.0.0.1:5183/?theme=local&intro=1). If the fixture works and Funchal stalls, inspect the request for `world/meta.json` and verify the asset base. Missing flight scenery points to `world-airport/`. With `theme=local`, missing music copies can mean silence.

## Client architecture

Start in `apps/web/src/`. The client uses TypeScript, Three.js and Rapier. Three files explain how the pieces fit.

| Entry | Responsibility |
| --- | --- |
| `main.ts` | Reads URL options, starts the intro, loads the world and hands control to the game. |
| `game.ts` | Connects rendering, simulation, input, quests and UI. Follow the relevant subsystem from here. |
| `world/layers/index.ts` | Creates the requested layers in a fixed order. Shared services come from `WorldContext` in `world/context.ts`. |

Coordinates are metres, with east along +X, up along +Y and south along +Z. Use `ctx.heightAt` to place a prop and `ctx.rng(seedName)` for repeatable variation. Group a layer's objects under one root for render statistics. Dispose of owned geometry, materials and listeners when the layer closes. The sky layer owns shared lighting. Quality budgets live in `config.ts`.

For example, a gangway needs both a visible ramp and a walkable surface. Start with `world/layers/harbour.ts`, follow its boarding code, then run the ship boarding test. Walk both ways on the island. Use `&quality=low&debug=1` to check the cheaper tier. In development, `window.__secsim.getState()` reports position and rendering costs.

## Verification

During development, use the smallest check that exercises your change. `test:quick` covers release scans, the kick-off, recorded lines, the deck and the ending. Run an exact feature test separately so a typo in its filter is visible.

```sh
corepack pnpm test:quick
corepack pnpm --filter @secsim/web exec vitest run tests/ship-boarding.test.ts
```

Before a pull request, reproduce the [CI checks](../.github/workflows/ci.yml).

```sh
corepack pnpm -r typecheck
corepack pnpm test
corepack pnpm build
uv run ruff check .
uv run ruff format --check .
uv run pytest
```

For route changes, leave the full development server running and use a second terminal. The harness uses installed Chrome in headless mode with fresh contexts, local audio and external music hosts blocked. It needs the development API. Pass the server origin without a query string.

```sh
uv run tools/qa_week1.py http://127.0.0.1:5183 --steps all
```

Check the report for failures and any `STUB` entries. A stub means the harness bypassed a step. For timing changes, report the route, GPU, tier, viewport and p95 frame time against the 20.8 ms target.

## Opening playback

The shipped `films/c00.mp4` runs for 24 seconds. The opening uses original generated
illustrations, a procedural clock, the SECsim score and English Piper narration.
The optional local film pack contains the fixed office, flight, airport and ride shots.
Place it under `apps/web/public/films/` before building. Keep the bundled opening when
installing older packs. Each clip uses its shot ID as the filename, for example `s26b.mp4`.

On the normal cut the player buffers up to four clips and starts loading the island at
the title screen. Choices, games, their results and the first ride stay interactive.
Missing clips fall back to the live set. Add `&film=0` for the live short cut or
`&introcut=full` for the longer original cut. For timing checks add `&introdebug` and
inspect `window.__secsimIntro.state()` for the current shot, world readiness and holds.

## Private playtest

Build the Week 1 beta from a checkout with the approved assets. This mode stops at the receipt and disables cheats. A normal build replaces the same output directory. Check the actual build before serving it.

```sh
corepack pnpm build:beta
uv run python -m tools.assets.credits --check
uv run python -m tools.assets.art2d --check
uv run python -m tools.assets.music --check --dist apps/web/dist
node apps/web/scripts/serve-private.mjs apps/web/dist 5378 127.0.0.1 --local-play
```

The launcher retries busy ports through 5388. Use the printed URL. For a portable ZIP, place `dist/` at the archive root alongside `Play-W1.sh`, `Play-W1.cmd` and `serve-private.mjs` from `apps/web/scripts/`. Test `sh Play-W1.sh` from the extracted folder on Linux. The launcher also prints a test-world link for a build that only contains the fixture. Keep the editor, source inbox and private archives outside the package. Follow [Contributing](../CONTRIBUTING.md) to submit the change with test results and limitations.
