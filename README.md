# SEC Simulator

**A week in Madeira. A coffee machine to build. A mandatory table tennis match an hour before the demo.**

The Time-Savings Bank wants your spare minutes. An orange note offers a way out.
When you land in Madeira, the scooter waiting for you carries the same seal as the note.
By Wednesday, you'll be checking signatures to find out who booked table tennis for 6 a.m.

![An orange scooter on the marina pontoon in Funchal, with the black sails of the cohort's ship beyond the fishing boats](docs/img/readme/harbour.jpg)

**Week 1 · Private playtest** &nbsp; [Play the demo](#play-the-demo) · [The week in pictures](#the-week-in-pictures) · [Run from source](#run-from-source) · [Credits](#credits)

SEC Simulator is a browser game about living with the Sovereign Engineering Cohort in Funchal.
Explore the city by scooter, spend simulated sats and build a Bitcoin-powered coffee machine
with your flatmates. The grey gentlemen from the bank have followed you to the island.

## Play the demo

Extract the **Windows playtest ZIP**, install Node.js 24 or later,
then double-click **`Play-W1.cmd`**. Keep the window open and use the exact link it prints.
The launcher tries port 5378 first. If another server is already there, it picks a free port.

The browser stores your save locally. To continue later, use the same browser,
host and port. The first visit opens with a 21-second clock while the island loads. On a slow
machine the clock keeps ticking until the world is ready. Press **Esc** to skip the intro.

| Action | Controls |
| --- | --- |
| Walk or ride | **W A S D** or arrow keys · **Shift** to sprint on foot |
| Look around | Drag to turn · scroll to zoom |
| Enter, interact, get on or off | **E** when the prompt appears, including at the Lido rental stand |
| Talk to someone nearby | **T** |
| Reply during a conversation | **1** or **2**, or click an answer. Take as long as you like. |
| Advance a conversation | **E** when prompted for the next line · **Space** to skip the scene |
| Find your next stop | **Esc** for the phone and crew logbook · **M** for the map |
| Toggle hints or see credits | **H** for hints · **C** for credits |

## The week in pictures

| Sunday · The invitation | Sunday night · Old Town |
| --- | --- |
| ![A bright orange message appears beside the printer in a grey office](docs/img/readme/intro-office.jpg) | ![Cutaway of the shared flat with three bedrooms, two laptops and a table set in the tiled courtyard](docs/img/readme/housewarming.jpg) |
| The office printer issues a ticket to Madeira. For once, the printer is on your side. | Catch the key, find your room and join the housewarming. Two laptops, one playlist. Unplugging one counts as debugging. |

| Monday · Kick-off | Monday afternoon · The Walk |
| --- | --- |
| ![Opening slide of Gigi's Riga talk in the cowork annex](docs/img/readme/kickoff.jpg) | ![The scooter rental stop on the Lido promenade](docs/img/readme/lido.jpg) |
| Gigi opens with excerpts from *Cryptography is Not Enough*, in his own voice. BrainOrb’s laptop posts *gm* fourteen times. | Rent a kick scooter at the Lido, follow the white rabbit to Câmara de Lobos and find the barbecue. The ride home involves a taxi driver and a pitch for Lightning. |

**Tuesday to Thursday** bring a shopping list for *Proof of Coffee*. Pick up beans at the Market
Hall, check the seals on three suspicious notices, open a crate at the harbour and take a number
at the bank. The coffee is getting colder.

| Friday · 08:30 | Friday · 13:00 |
| --- | --- |
| ![The Proof of Coffee puzzle room in the cowork annex](docs/img/readme/proof-of-coffee.jpg) | ![The table tennis match against Pablo before Demo Day](docs/img/readme/match.jpg) |
| Build the machine, seal an order and see what happens when someone changes a page. | First to three, win by two. After two losses Pablo switches to his coffee hand. After three, BrainOrb's AI assistant LGTM (“Looks Good To Me”) takes the paddle. |

**14:00 · Demo Day.** Show the machine to the cohort. Finish the week at the courtyard barbecue,
then check the two notes waiting by your bed. The private beta ends with Friday's receipt.

## Run from source

Use a dedicated development checkout with **Node.js 24+**, **Corepack**, **Python 3.12+** and **uv**.

```sh
uv sync
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

A fresh clone includes a [small test world](http://127.0.0.1:5183/?world=fixture&theme=local&intro=0)
for movement and UI checks. If Vite prints a different port, use that one. The full island,
character models, licensed audio and artwork are prepared separately. Follow the
[world and asset setup](docs/DEVELOPMENT.md#getting-started) before opening
[Funchal](http://127.0.0.1:5183/?theme=local).

| Task | Command or reference |
| --- | --- |
| Build the Week 1 beta | `corepack pnpm build:beta` writes `apps/web/dist/` |
| Preview that build | `node apps/web/scripts/serve-private.mjs apps/web/dist 5378 127.0.0.1 --local-play` |
| Inspect story, dialogue, models and voice recordings | `corepack pnpm cde` starts the [development dashboard](docs/CDE.md) on port 5190. Local edits write to the checkout. |
| Check the release rules during development | `corepack pnpm test:quick` |
| Verify the whole route, including saves and reloads | [Week 1 browser checks](docs/W1-DEMO-SPEC.md#74-browser-passes) against the full development server |
| Prepare a pull request | [Contributor guide](CONTRIBUTING.md) · [Full CI checks](.github/workflows/ci.yml) |

## Inside the game

- **World.** A Python pipeline builds Funchal from OpenStreetMap and terrain tiles. The playable
  bay extends to Monte. [How the island fits together](docs/WORLD-COLLAGE.md)
- **Client.** TypeScript, Three.js, Rapier and Vite. [Client architecture](apps/web/ARCHITECTURE.md)
- **Writing.** The [playable route](docs/W1-DEMO-SPEC.md) lists 26 objectives across 11 quests.
  The [screenplay](docs/W1-SCREENPLAY.md) includes proposed scenes and puzzle answers.
- **Performance.** The first scooter ride can exceed the 20.8 ms frame budget.
  [Playtest notes and measurements](docs/W1-INTEGRATION-AUDIT.md)

## Credits

- **Code** is available under the [MIT licence](LICENSE). Artwork, recordings, map data and
  characters have separate terms. See the [asset register](docs/ASSETS.md) and the in-game credits.
- **Map and terrain** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
  (ODbL 1.0), Terrain Tiles (Terrarium) on AWS Open Data, U.S. Geological Survey and others.
- **Kick-off** adapts Gigi's [*Cryptography is Not Enough*](https://dergigi.com/2022/09/10/cryptography-is-not-enough/)
  (Baltic Honeybadger, Riga, 2022). His lines are excerpts from his own recording. The adapted
  deck text and audio excerpts are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- **Music** by Zazawowow, including [WEBFIVEFOURTHREETWOONE](https://wavlake.com/track/3504d80b-b4bf-4196-923b-7ed8b60caec9),
  used with the artist's permission. The recordings require separate permission for reuse.
- **Cast** includes the opt-in Street of SEC roster, 600.wtf avatars and fictional characters.
  Use of the Sovereign Engineering name is still being cleared. The playtest stays private.
