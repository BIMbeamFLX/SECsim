# Contributing to SEC Simulator

A useful change starts with a route someone else can repeat. For example, “Board the ship
from the quay, turn around and walk back” gives a reviewer both a starting point and a way
to check the fix.

Work on a topic branch in a dedicated checkout. Keep each pull request focused on one
change. Write code comments, documentation and player-facing text in English.

## Set up a fresh checkout

The browser client uses TypeScript, Three.js and Rapier. Install Node.js 24 with Corepack.
Corepack reads the pnpm version pinned in [package.json](package.json). Run all commands
from the repository root.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @secsim/web dev
```

Append `?world=fixture&theme=local&intro=0` to the URL printed by Vite. The small world
in Git works for checking movement, camera controls and the phone. You can run the web
tests without the island asset pack.

## Find the right file

| Change | Start here | Check |
| --- | --- | --- |
| Phone or controls | [Menu](apps/web/src/ui/menu.ts) and [key hints](apps/web/src/ui/controls.ts) | Open the phone, choose an app, return home and reopen it. Try a narrow viewport. |
| Dialogue or a choice | [Week 1 objectives](apps/web/src/objectives/week1/) and [writing guide](docs/WRITING.md) | Play both replies, reload and check the later conversation. |
| Scene draft | [Screenplay](docs/W1-SCREENPLAY.md) and [editor guide](docs/CDE.md) | Check the draft against the live dialogue. Editing the draft alone leaves the game unchanged. |
| World geometry | [World layers](apps/web/src/world/layers/) and [asset guide](docs/WORLD.md) | Approach from both directions. Check the visible surface and the collision surface. |

When changing a route, preserve saved objective IDs and existing decisions unless the change
includes a tested migration. Keep original source assets intact. Leave generated terrain,
local media packs and build output out of Git.

## Contribute a CDE draft

The [story editor](docs/CDE.md#submit-a-pull-request) queues proposals in your browser.
Export the queue and apply it offline on your topic branch. Check `git diff` and commit
only the intended file changes. The export can contain entire documents. Keep it private
unless you intend to share everything in it.

## Verify the change

Run the smallest relevant test first. For example, these two suites exercise the phone menu
and the gangway between the quay and the ship.

```sh
corepack pnpm --filter @secsim/web exec vitest run tests/hud-menu.test.ts tests/ship-boarding.test.ts
```

The [continuous integration workflow](.github/workflows/ci.yml) checks the web client
on a fresh checkout. These commands reproduce its type check, tests and build.

```sh
corepack pnpm -r typecheck
corepack pnpm --filter @secsim/web test
corepack pnpm --filter @secsim/web build
```

For the Python checks, use Python 3.12 or newer and uv. Use a separate virtual environment
for each checkout.

```sh
uv sync --frozen
uv run --frozen ruff check .
uv run --frozen ruff format --check .
uv run --frozen pytest -q
```

### Check the full island

For a route, story or performance change, follow [the full island setup](docs/DEVELOPMENT.md#the-full-island).
Use the approved assets, run the development server and open the printed URL with
`?theme=local&intro=0`. Change `intro=0` to `intro=1` to test the opening.

The [Week 1 route check](tools/qa_week1.py) uses installed Chrome in headless mode.
In a second terminal, pass the development server’s origin without the query string.
Replace the host and port below if yours differ.

```sh
uv run tools/qa_week1.py http://127.0.0.1:5183 --steps all
```

Review failures and any `STUB` entries. A stub bypasses a step. Play the affected sequence
yourself and check a reload. If you only have the fixture, state which island checks you
could not run.

## Respect credits and permissions

The [MIT licence](LICENSE) covers the code. Check the [asset guide](docs/WORLD.md) for
media terms. Record each asset’s creator, source, licence and modifications. Keep attribution
with the work and use real participants only within their approved scope. Changes to
protected lines need renewed approval. Keep the playtest and source recordings private.

## Submit a pull request

For CDE changes, have your agent [review the exported proposal](AGENTS.md) first.
Include the preflight result and the tests you ran in the PR.

Use a Conventional Commit such as
`fix: keep the gangway walkable from the quay`. Credit collaborators with accurate
`Co-Authored-By` trailers.

Everyone, including the owner and agents, opens a [draft pull request](https://github.com/BIMbeamFLX/SECsim/compare)
against `main` in `BIMbeamFLX/SECsim`.
Link the relevant issue if there is one. Give the reviewer enough detail to repeat your checks.

- what the player experienced and why the change helps,
- how to reproduce it, with the starting location, input and expected result,
- which commands and routes you checked, including missing assets or skipped checks,
- a screenshot for a visible change, using only material cleared for the review.

Request review and leave the merge to a maintainer.
