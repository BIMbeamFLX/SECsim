# SEC Simulator · Agent instructions

Follow [AGENTS.md](AGENTS.md) for the CDE preflight and agent review before a PR.
Read `README.md` then `docs/DEVELOPMENT.md` and `docs/W1-SCREENPLAY.md`. For a contribution follow `CONTRIBUTING.md`. The playable build establishes current behaviour. Treat ideas as proposals. Report a conflict with current human instructions before discarding work.

## Scope and workflow

- Build the first playable week in Funchal. Protect later story surprises. Keep the playtest private while brand clearance is open. Never post a beta, source recording or private archive.
- Work in a dedicated checkout and topic branch. Keep the main checkout and its virtual environment untouched. Preserve other people's files and edits. Never stash, push directly to main, enable auto-merge or merge a PR for the author.
- Keep changes small. Use English, a Conventional Commit and an accurate Co-Authored-By trailer for collaborators. Submit a separate draft PR with verification, screenshots for visible changes and remaining risks.
- Run the narrow test for the change first. Before handoff use the verification and asset commands in `docs/DEVELOPMENT.md`. Report missing assets and skipped checks. Do one focused review.
- For browser checks use headless Chrome with a fresh profile and `--disable-sync`. Set `?theme=local`, block op3.dev, wavlake.com and cloudfront.net including subdomains, and avoid ports 5231 and 8090. Use loopback only.

## Story and rights

Use Bitcoin, sats, Nostr and Timechain. The game is peaceful. The punchline belongs to the system, the situation or the clanker. Explain jargon in the action. Keep optional puzzles optional. Check both replies and the route after a reload. Use `docs/WRITING.md` and `docs/CDE.md`.

Use real participants only by opt-in and within the approved scope. No invented quotes, opinions, likenesses or cloned voices. Exclude hateful material. Preserve the opt-in cast records in `apps/web/src/cde/people.data.ts`. Changes to protected lines require renewed approval.

- Gigi opens Monday with his original Riga material. Keep the recording, deck and caption checks intact. Jokes go to the room.
- Pablo's release of 2026-12-10 covers only the exact list in `apps/web/tests/fixtures/pablo-release.txt`. Keep the fictional host model.
- Sandwich · The Napfather approved his name and his own script lines for the Week 1 teaser. The mask is an original design. Keep real voices out of the prototype.
- Keep source and licence metadata with the work. See `docs/WORLD.md` for asset budgets and music. Store generated assets outside Git. Avoid committing binaries in the web client.

## Decisions to preserve

The opening narration lasts 21 seconds, followed by a three-second invitation. Keep the first interactive challenge behind the loading check. Friday opens with the skippable escape room. Sandwich can solve it. A single courtyard match leads to the demo and the grill. The flatmates meet over poncha every night. The phone inbox is optional. Match the prescribed test route to 81,496 sats. Different purchases change that balance. The private beta ends at the Week 1 receipt.
