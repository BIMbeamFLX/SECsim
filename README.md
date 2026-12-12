# SEC Simulator

**Your bank just took 21 seconds of your life. You agreed by waiting.**

An orange note lands on your desk. Across the Atlantic a scooter carries the same seal. In Funchal you have one week to make something worth taking home. A colleague opens your game at work, finds himself back at work and asks if he can just have the ping-pong table.

![An orange scooter on the Funchal waterfront](docs/img/readme/harbour.jpg)

## Choose your route

| I want to… | Start here |
| --- | --- |
| Play the private Week 1 build | [Controls and first steps](#play-week-1) |
| Build a first change with my agent | [The contributor adventure](CONTRIBUTING.md) |
| Follow the story | [Ten scenes from the bank to Demo Day](docs/W1-SCREENPLAY.md) · contains spoilers |
| Write a character | [Dialogue and choices](docs/WRITING.md) |
| See where a line plays or edit it | [Development editor](docs/CDE.md) |
| Start the client or run tests | [Development](docs/DEVELOPMENT.md) |
| Build a street or animate a character | [World and assets](docs/WORLD.md) |
| Brief an agent | [Project rules](CLAUDE.md) |

## Play Week 1

With the Windows playtest ZIP, extract the folder and open `Play-W1.cmd` with Node.js 24 installed. Keep the terminal open. The launcher prints the working address and tries another port if 5378 is busy. Use the same browser, host and port to resume a save. Press **Esc** to skip the intro.

| Control | What it does |
| --- | --- |
| W A S D or arrows | Walk or ride. Hold Shift to sprint on foot. |
| Drag and scroll | Turn and zoom the camera. |
| E | Interact at a prompt, board a vehicle or advance a line. |
| T | Talk to the nearest character. |
| 1 / 2 | Pick a reply. The clock waits while you decide. |
| Esc / M | Open the phone or map. |

![The crew welcoming a new flatmate](docs/img/readme/housewarming.jpg)

## Build your own

A fresh checkout includes a small test world. Start with Node.js 24, Corepack, Python 3.12 and uv.

```sh
uv sync --frozen
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

Open the [test world](http://127.0.0.1:5183/?world=fixture&theme=local&intro=0) on the port Vite prints. The [full island](docs/DEVELOPMENT.md#the-full-island) also needs separately prepared world data and licensed assets.

![The portable table with its strip of tape](docs/img/readme/steal-the-table.jpg)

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
  Use of the Sovereign Engineering name is still being cleared. The playtest stays private.
