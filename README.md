# SEC Simulator

**You saved ten minutes at work. The next meeting started ten minutes early.**

SEC Simulator is a browser game set in Funchal, Madeira. Ride an orange scooter across town,
move in with a group of programmers and try to keep one promise to an old colleague. On Friday,
you and Scarf are going to have coffee for ten uninterrupted minutes.

There’s a problem. The Time-Savings Bank has a photograph of your calendar, and every clock
you check seems to be 21 seconds off.

![An orange scooter on the waterfront beside Funchal harbour](docs/img/readme/harbour.jpg)

## Give your agent a task

Describe the moment, the problem and what the player should experience. For example,

> On Tuesday I miss the message from the coffee seller. Let the phone buzz once when
> I leave the stall. Check both replies and show me where to try it.

For a CDE edit, choose **Queue scene → Agent review → Copy agent task**. Paste it into
your local agent. The editor downloads the queued changes and copies the matching request.
The default is review only. Tick the draft PR box to ask for a pull request after the
checks pass. The [agent guide](AGENTS.md) covers setup, review and tests.

## What’s included

| If you have… | Start here |
| --- | --- |
| A scene to write or review | [Open the Common Data Environment](#common-data-environment-cde) to compare the script with the game. |
| A fresh checkout | [Run the small test world](#run-the-test-world). It includes sample terrain, roads and buildings for development. |
| The approved island assets | [Run Funchal](#run-funchal) to play the story and check the full route. |
| Playtest | [Linux](#linux)<br>[Windows](#windows) |

The full island data and licensed media are distributed separately. The Week 1 playtest
remains private while clearance for the Sovereign Engineering name is pending.

## Run the test world

**Linux quick start** uses Git, Node.js 24 and Corepack or pnpm 9.12.0.
The first run installs the dependencies from the lockfile. Python is optional for playing.

```sh
git clone https://github.com/BIMbeamFLX/SECsim.git
cd SECsim
./dev.sh
```

Open the local address Vite prints, usually [127.0.0.1:5183](http://127.0.0.1:5183/).
A fresh checkout opens the bundled test world with local audio and skips the opening.
Walk with **WASD**, drag to look around and press **Esc** for the phone. Press **Ctrl+C**
in the terminal to stop. Run `./dev.sh cde` for the [story editor](#common-data-environment-cde).
Keep editor exports on your computer. GitHub issues are public. Share reviewed changes by PR.

On Windows or Linux you can also start Vite directly from the repository root.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @secsim/web dev
```

With the full island installed, [open the test world explicitly](http://127.0.0.1:5183/?world=fixture&theme=local&intro=0)
to check movement without starting the story. Week 1 locations need the full island.

Run two quick tests in a second terminal.

```sh
corepack pnpm --filter @secsim/web exec vitest run tests/hud-menu.test.ts tests/ship-boarding.test.ts
```

See [Contributing](CONTRIBUTING.md) for the full checks, including the Python tools.

## Run Funchal

If you have the asset pack, place its contents under `apps/web/public/`. Check that
`world/meta.json`, `world-airport/`, `assets/` and `models/` are present there.
The [24-second opening film](apps/web/public/films/c00.mp4) ships with the game.
Additional scene clips load from `films/` when the island pack includes them.

Use the same development command and open the printed address with `?theme=local&intro=1`.
For a separate asset server or a terrain bake, see [the full island](docs/DEVELOPMENT.md#the-full-island).
Generating terrain alone leaves out the separately licensed models, artwork and recordings.

## Play Week 1

Install Node.js 24 and extract the full playtest archive, including the `dist/` folder.
Keep the terminal open and use the address it prints. To resume a save, use the same
browser profile, host and port.

### Linux

Run `sh Play-W1.sh` from the extracted folder. For older builds without that script, run

```sh
node serve-private.mjs dist 5378 127.0.0.1 --local-play
```

### Windows

Double-click `Play-W1.cmd` in the extracted folder.

### Controls

During the opening, **N** advances a chapter and **Esc** skips to the ride. In town, follow
the current goal. The wallet and payments are simulated.

| Control | In town |
| --- | --- |
| **WASD** or **arrow keys** | Walk or ride. Hold **Shift** to sprint on foot. |
| **Drag** and **scroll** | Turn and zoom the camera. |
| **E** | Interact, get on or off a vehicle, or advance a line. |
| **T** | Talk to a nearby character. |
| **1** or **2** | Choose a reply. |
| **Esc** / **M** | Open the phone / map. |
| **J** or **Esc → Messages** | Read optional messages from Scarf and the flatmates. Replies stay in the game. |

A controller works too (standard layout). The left stick walks or rides, the right stick looks
and zooms while **LT** is held. **A** interacts, **B** or **Start** opens the phone or goes back,
**X** talks, **Y** is Space, **LB** / **RB** / **R3** pick reply 1 / 2 / 3, **RT** sprints and
**View** opens the map. In a menu the d-pad moves the focus and **A** presses. Click or press a
key once first so the browser lets the sound start.

Go home each evening. Your flatmates have made another adjustment to the poncha mixer.
Press **E** to stir, then advance through the conversation. **Look around** lets you explore
the flat. On Friday, join Sandwich for Proof of Coffee, win one table tennis match against
Pablo and take the stage. After the barbecue, head home for two bedside notes and the
Week 1 receipt. The beta ends there.

![A cutaway view of the shared flat in Funchal’s Old Town](docs/img/readme/housewarming.jpg)

## Common Data Environment (CDE)

The CDE opens on the story. Pick a scene and choose **Edit scene**. Switch to **Dialogue**
to change a spoken line in that scene, or choose **Characters** to add background notes.

After [installing the dependencies](#run-the-test-world), run this from the repository root
on your working branch.

```sh
corepack pnpm cde
```

Open [Scene 06 · Tuesday at the market](http://127.0.0.1:5190/cde.html?theme=local#/screenplay/06).
Compare the reply when the scooter carries the coffee with the one when the vendor sends
his nephew. Select the vendor’s name to open their character page. **Details** keeps the
map, models and project tools within reach.

**Backups** restores earlier drafts. **Agent review** prepares the handoff for a
[checked pull request](docs/CDE.md#submit-a-pull-request). Everyone submits changes
through a GitHub pull request against `main`.

## Explore the project

- [Contributing](CONTRIBUTING.md) covers setup, testing and pull requests.
- [Development](docs/DEVELOPMENT.md) explains the client, terrain tools and route checks.
- [World and assets](docs/WORLD.md) covers scenery, character models and media credits.
- [The Week 1 screenplay](docs/W1-SCREENPLAY.md) contains puzzle answers and ending spoilers.
- [Writing](docs/WRITING.md) and [the story editor](docs/CDE.md) cover dialogue and scene revisions.

## Credits

- **Code** is available under the [MIT licence](LICENSE). Artwork, recordings, map data and
  characters have separate terms. See the [asset register](docs/WORLD.md) and the in-game credits.
- **Map and terrain** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
  (ODbL 1.0), Terrain Tiles (Terrarium) on AWS Open Data, U.S. Geological Survey and others.
- **Kick-off** adapts Gigi's [*Cryptography is Not Enough*](https://dergigi.com/2022/09/10/cryptography-is-not-enough/)
  (Baltic Honeybadger, Riga, 2022). His lines are excerpts from his own recording. The adapted
  deck text and audio excerpts are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- **Music** by Zazawowow, including [WEBFIVEFOURTHREETWOONE](https://wavlake.com/track/3504d80b-b4bf-4196-923b-7ed8b60caec9),
  used with the artist's permission. The recordings require separate permission for reuse.
- **Cast** includes the opt-in Street of SEC roster, 600.wtf avatars and fictional characters.
  Participation is limited to each person’s approved role.
