# Contributing to SEC Simulator

Start with a small change that you can show another SEC fren in the browser. The client and its tests are TypeScript. The world bake, asset tools and their tests use Python. The game uses metres, with east along +X, up along +Y and south along +Z.

## Get a playable checkout

From the repository root, use Node 24+, Corepack, Python 3.12+ and uv.

```sh
uv sync
corepack pnpm install
corepack pnpm dev
```

Open [the fixture world](http://localhost:5183/?world=fixture&intro=0). It ships in Git and is a quick check for movement, UI and rendering. For the actual Funchal coastline, follow the terrain and asset steps in [Development](docs/DEVELOPMENT.md) and open [Funchal](http://localhost:5183/?intro=0). A Blender installation is useful for editing models. The browser loads their exported GLBs.

## Find the right place

| What you want to change | Start here | Check your change |
| --- | --- | --- |
| Terrain, coastlines, roads, places or map inputs | [Input data](data), [bake tools](tools/bake), [world format](docs/WORLD-FORMAT.md) | Python tests in [tests](tests), then walk the affected route in the real bake. |
| The shape or look of a building, harbour or green space | [World layers](apps/web/src/world/layers), [authored models](apps/web/public/models), [Blender tools](tools/blender) | Compare an eye-level view and a distant silhouette. Check both tiers of the asset. |
| Walkable geometry, camera or vehicles | [Physics](apps/web/src/physics), [player](apps/web/src/player), [vehicles](apps/web/src/vehicles), [navigation](apps/web/src/navigation) | Traverse in both directions. A screenshot alone cannot verify collision. |
| Characters, lessons, activities or missions | [NPCs](apps/web/src/npc), [talks](apps/web/src/talks), [minigames](apps/web/src/minigames), [objectives](apps/web/src/objectives) | Run the relevant client tests, then enter, play and leave the activity. |
| UI, sound, intro or performance | [UI](apps/web/src/ui), [audio](apps/web/src/audio), [cinematic](apps/web/src/cinematic), [render](apps/web/src/render) | Check the normal entry point and the low quality tier. [Client architecture](apps/web/ARCHITECTURE.md) explains system boundaries and debug views. |
| Visual direction, research or story | [Design guide](docs/DESIGN-GUIDE.md), [landmark style sheet](design/world/madeira-landmarks/style-sheet.pdf), [story bible](docs/STORY-BIBLE.md), [writing guide](docs/WRITING-GUIDE.md) | Check existing decisions before adding a second description. Agents can read the [landmark catalogue](design/world/madeira-landmarks/landmarks.json). |

## Follow one change through the game

For the pirate ship, the [art files](apps/web/public/models/world/funchal-carrack) contain the two visible models. The [harbour layer](apps/web/src/world/layers/harbour.ts) selects a berth. The [boarding module](apps/web/src/world/layers/harbour/boarding.ts) attaches the gangway and registers its physical deck. The [walking test](apps/web/tests/ship-boarding.test.ts) loads the committed model and takes a player from quay to stern and back.

```sh
corepack pnpm --filter @secsim/web exec vitest run ship-boarding
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
uv run ruff check .
uv run ruff format --check .
uv run pytest
```

CI runs the same commands on every pull request ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). `uv run pre-commit install` once per clone runs ruff on every commit.

## Share it

Keep raw map inputs and downloaded art intact. Record the source, licence and rationale for derived art. Use a branch, a focused Conventional Commit and a reviewed pull request. Include the affected location or fixture, what you tested and a screenshot for visual changes. Use English for repository content. The [asset guide](docs/ASSETS.md) and [project decisions](CLAUDE.md) cover attribution and publishing.
