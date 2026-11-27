# SEC Simulator

**Six weeks of Sovereign Engineering on an open 3D Madeira. In your browser. No download.**

A life simulator about the cohort: you land in Funchal on Sunday, find a scooter and a note,
and move into a flat in the Old Town. From there you ship on Friday, walk on Monday and play table
tennis in between. Along the way you pick up how Bitcoin, Nostr, napplets and mesh networks
work. No violence. Cypherpunk pirates building web5. A rap soundtrack is planned.

![Funchal marina on the orange scooter](docs/img/readme/harbour.jpg)

> Private preview. Work in progress. Nothing here is public yet.

## What you can do today

| | |
| --- | --- |
| ![Old Town with Gigi in the trailer](docs/img/readme/old-town.jpg) | ![The cowork courtyard at night](docs/img/readme/cowork-night.jpg) |
| **Ride the Old Town.** Funchal bay at 1:1 from OpenStreetMap and real terrain, on foot or on the orange Bitcoin scooter, with Gigi in the trailer. | **Table tennis is mandatory.** The cowork courtyard, day and night, with the cohort as NPCs. |
| ![The summit above the cloud belt](docs/img/readme/summit-clouds.jpg) | ![Demo Day escape room](docs/img/readme/demo-day.jpg) |
| **The whole island, trimmed.** A collage island of about 174 km²: the bay and every landmark keep their real terrain, the land in between is cut out. Switchback roads climb through the cloud belt. | **Demo Day is a puzzle.** Each week's project is an escape room. Week 1: "Proof of Coffee", against the grey gentlemen of the Time-Savings Bank. |

Also in: a motion-comic intro that pulls you out of a grey 9-to-5, a harbour with boats and a
pirate ship, day and night, a tech stack to collect (each piece links to the real open
hardware project), and a pause menu with three quality tiers.

## The plan

| Week | Topic | |
| --- | --- | --- |
| 1 | Maps: Bitcoin and keys | Timechain basics, your own keys |
| 2 | Maps: Nostr | Identity, relays, events |
| 3 | Napplets | Small apps inside Nostr clients |
| 4 | Mesh | Radios on rooftops, then on mountain peaks |
| 5 | FIPS | A mesh across the whole island |
| 6 | ??? | Secret. You become captain. |

- **Principle over protocol.** Everyday pictures in dialogue and puzzles. Field names and
  NIP numbers live in an optional Builder notebook.
- **Learning is optional.** OGs can just play. A skipped lesson offers a funny shortcut.
- **Funny first.** The cohort laughs at itself: hyperfocus, too many AI agents, building the
  next web on a pirate ship. Shitcoins, NFTs and banks get satire, with invented names.
- **Not linear.** Walks, barbecues, minigames, side quests, 21 mission places.

More: [`docs/CONCEPT.md`](docs/CONCEPT.md), [`docs/GAME-DESIGN.md`](docs/GAME-DESIGN.md),
[`docs/DEMO-DAY.md`](docs/DEMO-DAY.md), [`docs/INTRO.md`](docs/INTRO.md).

## How it is built

- **Client:** TypeScript, Three.js, Rapier physics, Vite. No engine, no download. Ships as a
  normal web app first, then as a napplet.
- **World:** baked by Python from open data: OpenStreetMap buildings and roads (ODbL),
  Terrarium height tiles, CC0 textures and models. No scans, no Google 3D Tiles.
  See [`docs/WORLD-COLLAGE.md`](docs/WORLD-COLLAGE.md) and [`docs/RESEARCH.md`](docs/RESEARCH.md).
- **Characters:** the Street of SEC roster (opt-in by registration), rigged for the game.
- **Built with AI agents.** Almost all code comes from Claude agents working in rounds:
  build, independent review, fix, integrate. About 1200 TypeScript tests and 300 Python tests
  keep them honest.
- **FOSS first.** MIT. Every asset and data source is listed in the game under
  Menu > Credits & data sources.

![Pause menu with quality settings](docs/img/readme/menu.jpg)

## Status

- Playable: Funchal bay with Monte, scooter, NPCs, table tennis, intro, week 1 Demo Day room.
- Round 11: labels hide behind buildings, open eucalyptus crowns, distance LOD (about half the
  triangles beyond 150 m). Build notes: [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md#build-status).
- In progress: 60 fps on integrated graphics, intro in real 3D after the office.
- Not yet: weeks 2 to 6, boats you can sail, touch controls, multiplayer, the napplet shell.

## Run it

Requirements: Python >= 3.12 with `uv`, Node >= 24 with `corepack`.

```bash
uv sync
corepack pnpm install
corepack pnpm dev        # http://localhost:5183/?world=fixture
```

`?world=fixture` loads a small test world from the repo. The real island, textures and models
are generated or downloaded, not committed; the full bake is described in
[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md). An asset server is planned so a clone can play
without baking.

## Want in?

Start with the [SEC frens contributor guide](CONTRIBUTING.md) for a playable checkout, a map of the code and art, and an example change with its test.

Bring your clankers. Good first targets:

- **Mesh and radio reality check:** hardware, range, what goes wrong on a mountain.
- **3D props:** Bitaxe, Meshtastic radio, router, node. Stylised, low-poly, CC0 or CC BY.
- **Minigames and lessons:** one self-contained piece each. A card game and billiards are open.
- **Playtests and performance:** play the demo, break it, report it.
- **Lore:** your Street of SEC character needs lines. Write them.

Open an issue or ping FLX. Conventions are in [`CLAUDE.md`](CLAUDE.md): Conventional Commits,
English in the repo, "timechain" not "blockchain".

## Licence and credits

Code: MIT, see [`LICENSE`](LICENSE). Map data © OpenStreetMap contributors (ODbL). Asset
licences: [`docs/ASSETS.md`](docs/ASSETS.md) and the in-game Credits page.
Use of the Sovereign Engineering name is being cleared; until then this stays private.
