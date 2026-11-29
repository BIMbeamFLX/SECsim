# SEC Simulator

**A life simulator of the Sovereign Engineering Cohort on an open 3D Madeira.
In your browser. No download.**

You leave a grey office, land in Funchal on a Sunday and find a scooter with your seal on a sign.
By playing you learn why money and state belong apart: Bitcoin, Nostr, napplets, mesh and FIPS.
No violence. Learning is optional. Cypherpunk pirates building web5, laughing at themselves first.

![The orange scooter in Funchal marina, below the cohort's pirate ship](docs/img/readme/harbour.jpg)

> Private preview. Work in progress. Nothing here is public yet.

## What you can do today

One first session is playable end to end: the intro, Sunday, Monday, then free time.

| | |
| --- | --- |
| ![Intro, chapter 1: the grey office](docs/img/readme/intro-office.jpg) | ![Intro in real 3D: the airport forecourt](docs/img/readme/intro-arrival.jpg) |
| **Start in a grey office.** An orange note prints your way out. Chapter 1 is a motion comic. | **Land on Madeira alone.** Nobody waits, only a scooter, a trailer and a sign with your seal. From chapter 2 on the intro is real 3D. |
| ![Riding the seafront avenue with the goal chip](docs/img/readme/scooter-ride.jpg) | ![The cowork courtyard](docs/img/readme/cowork.jpg) |
| **Ride to your flat.** One goal at a time; the goal chip calls every turn along real streets. | **Meet the cohort.** The cowork courtyard, where table tennis is mandatory. |
| ![The week 1 Demo Day room](docs/img/readme/demo-day.jpg) | ![The finished mesh over Funchal](docs/img/readme/mesh.jpg) |
| **Solve "Proof of Coffee".** The week 1 Demo Day project is an escape room. | **Bring the bay on air.** "First Light": plant antennas until Monte talks to the bay. Shot with a free camera; the player never flies. |

- **Intro:** seven chapters, about 6 minutes, skippable (`Esc`). Three minigames (DECLINE!, SEAL!,
  SWAP) that cannot fail. It doubles as the loading screen.
- **Sunday:** ride the orange scooter to the Old Town flat, CATCH! the key fob at the door, dinner
  with the flatmates, sleep. The day card shows what the bank kept.
- **Monday:** a taxi, and CONVINCE! the driver to take Lightning. Then beat Pablo at table tennis,
  to 3. Lose three times and an AI agent wins it for you.
- **After the match:** Mapsky's pitch for one central map, the Demo Day room, "First Light",
  Bench Day (a seven-step radio bench), free time.
- **Always:** WEB5 FM on the scooter, a phone menu, how-to cards for nine games, two collectibles
  that link to the real open projects, a pirate ship to board (not to sail), day and night.

## The six weeks

| Week | Topic block | Playable today |
| --- | --- | --- |
| 1 | Bitcoin and keys | Sunday and Monday in the world, Mapsky's pitch, "Proof of Coffee", one phone mission |
| 2 | Nostr | Mapsky's talk "X Marks the Money", one phone mission |
| 3 | Napplets | One phone mission |
| 4 | Mesh | "First Light", stage 1 of 4 (opens after the week 1 room), one phone mission |
| 5 | FIPS | Bench Day, the radio bench (already open), one phone mission |
| 6 | A secret finale | One phone mission |

The cohort calls weeks 1 and 2 "Maps". Nobody explains why. Honest state: the six phone missions
are short games with a few vignettes around them. All six click through in two to three minutes,
and they do not teach their week's topic yet. Story goals and weekly missions are two separate
progressions; they are being reworked into one quest line that should feel like an RPG. Every
block still needs its learning games.

- **Red thread:** the separation of money and state. Money, maps and networks work better when no
  single power controls them.
- **Principle over protocol.** Everyday pictures in dialogue and puzzles, no field names.
- **Learning is optional.** OGs can just play. A skipped lesson offers a funny shortcut.
- **Funny first.** Banks, shitcoins, tourists and the cohort itself get satire, with invented names.
- **More:** [intro](docs/INTRO.md), [Demo Day](docs/DEMO-DAY.md), [mesh](docs/MESH-GAMEPLAY.md).

## How it is built

![The yellow fortress in the Old Town at dusk](docs/img/readme/dusk.jpg)

- **Client:** TypeScript, Three.js, Rapier physics, Vite. Two runtime dependencies. 474 TypeScript
  files, about 135,000 lines ([system notes](apps/web/ARCHITECTURE.md)). A normal web app; single
  minigames become napplets later.
- **World:** Funchal bay with Monte, walkable at 1:1, 4.7 x 6.0 km. Baked by Python (about 39,000
  lines of tools) from OpenStreetMap (ODbL) and Terrarium height tiles. No scans, no drone, no
  Google 3D Tiles ([research](docs/RESEARCH.md)).
- **Island:** around the bay, a [collage island](docs/WORLD-COLLAGE.md) of 174 km²: 15 real 1:1
  patches moved together, not scaled. Today it is scenery without collision.
- **Quality tiers:** Low, Medium, High and Auto. Budgets per tier: 871k triangles and 300 draw
  calls, 1,945k and 600, 4,278k and 1,200. Auto lowers the render scale first, the tier second.
- **Frame rate** (own scooter rides, production build, 1920 x 1080): RTX 4080 Laptop on High, 99 to
  116 FPS. Intel UHD on Auto, 58 to 66 FPS at 53 to 58 % of the resolution. A review in headless
  Chrome on a shared GPU saw 15 to 41 FPS on the UHD, and a first load of about 48 MB.
- **Tests:** 151 Vitest files, 29 pytest files. Last recorded full run (commit `482f546`): 1,993
  and 336 passed, `tsc` and `ruff` clean. No CI yet.
- **Built by clankers.** Claude leads, Grok is the critic, ChatGPT does graphics. Up to 154 commits
  a day. The tests keep them honest.
- **Theme:** "WEBFIVEFOURTHREETWOONE" by Zazawowow: intro score, pause menu and WEB5 FM. Streamed
  from Wavlake, so every play counts for the artist.

## Status

- **Playable:** the intro, Sunday, Monday, table tennis, Mapsky's talks, the week 1 Demo Day room,
  "First Light", Bench Day, taxi fast travel, the walkable bay on foot and by scooter.
- **In progress:** one quest line instead of two progressions, learning games per topic block,
  frame rate on integrated graphics.
- **Not yet:** weeks 2 to 6 as real play, the Monday Walk and its barbecue (logic exists, not
  wired), Demo Day rooms for weeks 2 to 5, mesh stages 2 to 4, an ending, the island beyond the bay
  as walkable ground, 13 of the 21 mission places, boats you can sail, finished touch controls,
  multiplayer, CI, an asset server, minigames as napplets. A few mission strings are still German.

## Run it

Requirements: Python >= 3.12 with `uv`, Node >= 24 with `corepack`.

```bash
uv sync
corepack pnpm install
corepack pnpm dev        # http://localhost:5183/?world=fixture
```

`?world=fixture` loads a small test world from the repo; add `&intro=0` to skip the intro. If port
5183 is busy, Vite takes the next free one. The real bay, textures and models are generated or
downloaded, not committed: the bake is in [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) and needs
Blender 5.1 for the models.

## The intro video

A full render of the intro exists (2026-11-29): 1920 x 1080, 30 fps, 6:28, with sound, plus a
720p copy of 46 MB. It is not in the repo, and nothing is public yet. Ask FLX for the file.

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

Open an issue or ping FLX. Conventions are in [`CLAUDE.md`](CLAUDE.md) (spoilers): Conventional
Commits, English in the repo, "Timechain" not "blockchain".

## Licence and credits

- **Code:** MIT, see [`LICENSE`](LICENSE).
- **Map data:** © OpenStreetMap contributors (ODbL 1.0). Terrain: Terrain Tiles (Terrarium) on AWS
  Open Data, U.S. Geological Survey and others.
- **Assets:** mostly CC0 1.0 (88 entries) and CC BY 4.0 (20). Fonts: Chakra Petch and Inter (SIL
  OFL 1.1). Full list: [`docs/ASSETS.md`](docs/ASSETS.md) and Menu > Credits & data sources.
- **Theme:** "WEBFIVEFOURTHREETWOONE" by Zazawowow, album WEBFIVE, on
  [Wavlake](https://wavlake.com/track/3504d80b-b4bf-4196-923b-7ed8b60caec9). Used with the artist's
  consent, not under a public licence.
- **Characters:** the Street of SEC roster, opt-in by registration.
- **Brand:** use of the Sovereign Engineering name is being cleared; until then this stays private.
