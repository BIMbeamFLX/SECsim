# SEC Simulator

**A life simulator of the Sovereign Engineering Cohort in an open 3D Funchal on Madeira.
In your browser. No download.**

You leave a grey office, land on Madeira on a Sunday and find a scooter with your seal on a sign.
The goal: by playing you learn why money and state belong apart, through Bitcoin, Nostr, napplets,
mesh and FIPS. Today the game teaches the first steps of Bitcoin and mesh.
No violence. Learning is optional. Cypherpunk pirates building web5, laughing at themselves first.

![The orange scooter in Funchal marina, the pirate ship behind it](docs/img/readme/harbour.jpg)

> Private preview. Work in progress. Nothing here is public yet.

## What you can do today

One first session is built end to end: the intro, Sunday, Monday and the week 1 lock-in, with one
goal at a time in the crew logbook. Played in review up to the first table tennis match; the steps
after it are tested one by one, not yet in one run.

| | |
| --- | --- |
| ![Intro, chapter 1: the grey office](docs/img/readme/intro-office.jpg) | ![Intro in real 3D: the airport forecourt](docs/img/readme/intro-arrival.jpg) |
| **Start in a grey office.** An orange note prints your way out. Chapter 1 is a motion comic. | **Land on Madeira alone.** Nobody waits, only a scooter, a trailer and a sign with your seal. From chapter 2 on the intro is real 3D; the minigames, the zine pages and a few insets are still drawn. |
| ![Riding the seafront avenue with the goal chip](docs/img/readme/scooter-ride.jpg) | ![The cowork courtyard](docs/img/readme/cowork.jpg) |
| **Ride to your flat.** One goal at a time; the goal chip calls every turn along real streets. | **Meet the cohort.** The cowork courtyard, where table tennis is mandatory. |
| ![The week 1 Demo Day room](docs/img/readme/demo-day.jpg) | ![The finished mesh over Funchal](docs/img/readme/mesh.jpg) |
| **Solve "Proof of Coffee".** The week 1 Demo Day project is an escape room. | **Bring the bay on air.** "First Light": plant antennas until Monte talks to the bay. Shot with a free camera; the player never flies. |

- **Intro:** seven chapters, about 6 and a half minutes, skippable (`Esc`). Three minigames
  (DECLINE!, SEAL!, SWAP) that cannot fail. It doubles as the loading screen.
- **Sunday:** ride the orange scooter to the Old Town flat, CATCH! the key fob at the door, dinner
  with the flatmates, sleep. The day card shows what the bank kept.
- **Monday:** the goal says "Meet at the Lido · P: taxi", but the Walk is not built yet: nobody is
  there, and one line sends you on to the cowork. A taxi takes you, once you CONVINCE! the driver to take
  Lightning. Then beat the host at table tennis, to 3. Lose three times and an AI agent wins it
  for you.
- **After the match:** Mapsky's pitch for one central map, then the Demo Day room. "First Light"
  opens in week 4, Bench Day (a seven-step radio bench) in week 5.
- **Always:** WEB5 FM on the scooter, a phone menu with the crew logbook and a Cheats section,
  how-to cards for nine games, two collectibles
  that link to the real open projects, a pirate ship to board (not to sail), day and night.

## The six weeks

| Week | Topic block | Playable today |
| --- | --- | --- |
| 1 | Bitcoin and keys | Sunday and Monday in the world, Mapsky's pitch, "Proof of Coffee", one phone mission |
| 2 | Nostr | Mapsky's talk "X Marks the Money", one phone mission |
| 3 | Napplets | One phone mission |
| 4 | Mesh | "First Light", the first mesh stage (opens in week 4), one phone mission |
| 5 | FIPS | Bench Day, a LoRa radio bench (opens in week 5; it does not teach FIPS yet), one phone mission |
| 6 | A secret finale | One phone mission |

The cohort calls weeks 1 and 2 "Maps". Nobody explains why. Honest state: weeks 2 to 6 are one
quest each: a Demo Day ended by a short phone game. They do not teach their week's topic yet.
Story and weeks run on one quest log with one current goal; testers jump weeks from the Cheats
section of the menu. Every block still needs its learning games.

- **Red thread:** the separation of money and state. Money, maps and networks work better when no
  single power controls them.
- **Principle over protocol.** Everyday pictures in dialogue and puzzles, no field names.
- **Learning is optional.** OGs can just play. A skipped lesson offers a funny shortcut.
- **Funny first.** Banks, shitcoins, tourists and the cohort itself get satire, with invented names.
- **More (spoilers):** [intro](docs/INTRO.md), [Demo Day](docs/DEMO-DAY.md),
  [mesh](docs/MESH-GAMEPLAY.md).

## How it is built

![The yellow fortress in the Old Town at dusk](docs/img/readme/dusk.jpg)

- **Client:** TypeScript, Three.js, Rapier physics, Vite. Two runtime dependencies. 494 TypeScript
  files, about 140,500 lines ([system notes](apps/web/ARCHITECTURE.md)). A normal web app; single
  minigames become napplets later.
- **World:** Funchal bay with Monte, walkable at 1:1, 4.7 x 6.0 km. Baked by Python (about 39,000
  lines of tools) from OpenStreetMap (ODbL) and Terrarium height tiles. No scans, no drone, no
  Google 3D Tiles ([research](docs/RESEARCH.md)).
- **Island:** a [collage island](docs/WORLD-COLLAGE.md) of 174 km²: the bay plus 14 more real 1:1
  patches, moved together, not scaled, with designed land between them. Beyond the bay it is
  scenery without collision today.
- **Quality tiers:** Low, Medium, High and Auto. Budgets per tier: 871k triangles and 300 draw
  calls, 1,945k and 600, 4,278k and 1,200. Auto lowers the render scale first, the tier second.
  Triangles stay inside everywhere; draw calls still exceed the budget in the Old Town.
- **Frame rate** (own scooter rides, production build, 1920 x 1080): RTX 4080 Laptop on High, 99 to
  116 FPS. Intel UHD on Auto, 58 to 66 FPS at a render scale of 53 to 58 % per edge (about a third
  of the pixels). A review in headless Chrome on a shared GPU saw 15 to 41 FPS on the UHD, and a
  first load of about 48 MB.
- **Tests:** 209 Vitest files (2,486 tests), 362 pytest tests, `tsc`, ruff and the build. CI
  ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs them on every pull request and on
  main, on a fresh checkout without the gitignored assets.
- **Built by clankers.** Claude leads, Grok is the critic, ChatGPT does graphics. Over 300 commits
  a day. The tests keep them honest.
- **Theme:** "WEBFIVEFOURTHREETWOONE" by Zazawowow: intro score, pause menu and WEB5 FM. Streamed
  from Wavlake, so every play counts for the artist.

## Status

- **Playable:** the intro, Sunday, Monday, table tennis, Mapsky's talks, the week 1 Demo Day room,
  "First Light", Bench Day, taxi fast travel, the walkable bay on foot and by scooter.
- **In progress:** frame rate on integrated graphics.
- **Wanted:** learning games per topic block.
- **Not yet:** weeks 2 to 6 as real play, the Monday Walk and its barbecue (logic exists, not
  wired), Demo Day rooms for weeks 2 to 5, the later mesh stages, an ending, the island beyond the
  bay as walkable ground, 13 of the 21 mission places, boats you can sail, finished touch
  controls, multiplayer, an asset server, minigames as napplets.

## Run it

Requirements: Python >= 3.12 with `uv`, Node >= 24 with `corepack`.

```bash
uv sync
corepack pnpm install
corepack pnpm dev        # http://localhost:5183/?world=fixture
```

`?world=fixture` loads a small synthetic test world from the repo and starts in the game, without
the intro; add `&intro=1` to watch the intro (its airport and island scenes need the bake). If
port 5183 is busy, Vite takes the next free one.

This is a synthetic test patch, not Funchal: good for movement, UI and table tennis. The first
session and everything in the screenshots need the baked bay, which is generated or downloaded,
not committed (about 290 MB of downloads, seven Sketchfab models by hand, Blender 5.1). The bake
steps are in [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) (its status header is outdated).

## The intro video

A full render of the intro was made on 2026-11-29: 1920 x 1080, 30 fps, 6:28, with sound, plus a
720p copy of 46 MB. It is not in the repo, and nothing is public yet. Ask FLX600 for the file.

## Want in?

Start with the [contributor guide](CONTRIBUTING.md): a playable checkout, a map of the code and
art, one change followed through the game. Bring your clankers. Good first targets:

- **Learning games and explanations:** one per topic block, from cohort members who know it:
  Bitcoin and keys, Nostr, napplets, mesh, FIPS. Mesh shows the way: its numbers sit in one data
  file, [`rules.data.ts`](apps/web/src/mesh/rules.data.ts), that a radio person can correct.
- **Art:** 2D icons and item art (the game wants more of them), and 3D props: Bitaxe, Meshtastic
  radio, router, node. Stylised, CC0 or CC BY.
- **Playtests and performance:** play it, break it, report it.
- **Lore:** your Street of SEC character needs lines. Write them.

Open an issue or ping FLX600. Conventions are in [`CLAUDE.md`](CLAUDE.md) (spoilers): Conventional
Commits, English in the repo, and the chain is called "Timechain".

## Licence and credits

- **Code:** MIT, see [`LICENSE`](LICENSE).
- **Map data:** © OpenStreetMap contributors (ODbL 1.0). Terrain: Terrain Tiles (Terrarium) on AWS
  Open Data, U.S. Geological Survey and others.
- **Assets:** mostly CC0 1.0 (88 entries) and CC BY 4.0 (20). Fonts: Chakra Petch and Inter (SIL
  OFL 1.1). Full list: [`docs/ASSETS.md`](docs/ASSETS.md) and Menu > Credits & data sources.
- **Theme:** "WEBFIVEFOURTHREETWOONE" by Zazawowow, album WEBFIVE, on
  [Wavlake](https://wavlake.com/track/3504d80b-b4bf-4196-923b-7ed8b60caec9). Used with the artist's
  consent, not under a public licence.
- **Characters:** the Street of SEC roster (opt-in by registration), the 600.wtf avatars with their
  nyms, and invented characters.
- **Brand:** use of the Sovereign Engineering name is being cleared; until then this stays private.
