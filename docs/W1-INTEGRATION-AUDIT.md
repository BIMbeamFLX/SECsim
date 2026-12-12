# Week 1 integration audit · 2026-12-11

## Scope

The inventory covered 1,503 tracked files at the rental merge, including 729 client source files, 277 browser test and fixture files, 131 tool files, 32 Python test files, 186 documentation files and 88 design files. This was a repository inventory, build and test audit with targeted inspection of the playable path. It was not a line-by-line review of every file. No byte-identical pair larger than 1 KiB appeared in tracked files.

## Decisions and evidence

- Keep full integration gates. The final web run covered 3,197 tests in 267 files in 104.10 s. Python passed 414 tests with one skip. TypeScript, Ruff, credits, 290 art files, 76 voice files and 18 music copies passed their checks.
- Use `pnpm test:quick` plus feature filters during development. Adding `anchors week1-lido hud-menu rental-stand` ran 186 tests in 4.57 s. Filters add to the seven fixed suites. Run an exact filename separately if unsure whether it matched.
- Do not make import analysis the only filter. 92 browser test files read the filesystem directly and 17 enumerate directories. Asset checks and text scans can fail without an import changing.
- Baked-world coverage costs the most. On a diagnostic run with four threads under concurrent load, frame-budget took 27.3 s, buildings 23.8 s, monte-mercado 15.3 s and distance-lod 14.8 s. They check different geometry and rendering invariants. Keep them in the full suite and run them for affected terrain or rendering work. The diagnostic run took 163 s overall. Concurrent loads differ, so this is not a controlled comparison of worker pools. No global isolation or timeout changes.
- Replace the obsolete assertion requiring a fabricated Gigi line with zero fillers and require a voice clip on every one of his lines. Keep the parser fixtures and the release scans. Resolve Rapier through the package loader so a hoisted installation tests the same WebAssembly as a nested installation.
- Real input matters. The previous walk-through called the unlock helper, bypassing distance, key dispatch and the on-screen prompt. The additional rental check waits for the visible key hint, checks its bounds, presses E and verifies the 501-sat debit. A paid reload must not charge again.
- The 21-second riddle covers loading. The timeline is 400.05 seconds before holds, interactive shortcuts or skips. Headless Chrome showed the office, island approach, landing, terminal, scooter, tunnel and street handover. No replacement image was needed. Frames were sampled by shot, not a continuous real-time screening.

## Delivery boundary

Use the beta build for testers. It forces the week-one end and disables cheats even with a development environment override. The later pitch audio is excluded. The local archive holds the game, the Node server and a Windows launcher. Run Play-W1.cmd with Node 24 available. Open the link printed after the server starts. The preview tries port 5378 first and moves to the next free port if needed. Browser saves are specific to the port. The server binds to loopback. No public deployment or history rewrite.

The build is about 477 MiB. Most of the payload is the shared asset library. Future work should track requests across all quality levels and optional paths before pruning it. Keep the full asset checks even if a later release ships a smaller manifest. Current W1 programming selects 11 songs. The catalogue contains ten ask-felix entries and one separate hold, so the nine previously mentioned are not the entire off-air list. No playlist assignments were invented for them.

## Playthrough and frame times

The full QA script reported 155 passes, zero failures and zero stubs across week, steps, reload, saves, guard, complete and jump. The week pass ends with an exact 81,496-sat check. This run used the integrated debug build before the last HUD and pickup changes. The new rent-kick entry check passed separately after those changes. A further Chrome run reloaded a paid ride at the counter and took a scooter again without another charge (99,499 sats both times). QA uses a disposable headless Chrome profile, local audio and blocked tracking and streaming hosts. Local files fulfilled the requests because the development port was isolated.

12-second requestAnimationFrame samples at 1920 x 1080, medium, RTX 4080 Laptop GPU. The walker held W from pickup for about 100 m. Percentiles are frame intervals, not GPU timers. Other machine activity could not be ruled out.

| Scenario | Frames | Median | p95 | Budget 20.8 ms |
| --- | ---: | ---: | ---: | --- |
| Câmara, follow-smoke | 1,710 | 6.9 ms | 7.1 ms | Pass |
| Walk, first segment | 908 | 13.9 ms | 20.8 ms | At limit |
| Walk, no other test browser | 742 | 13.9 ms | 34.8 ms | Miss |

The Walk budget is still open. Profile the first ride separately from steady state before reducing scene detail. The first observed route is not the whole ride.

## Offline fallback

The portable build packages a single Vite beta entry with local data scripts and embedded fonts. Extract the complete archive and open SECsim.html in Chrome. Keep data, assets, _app and licenses alongside it. It needs no localhost server. The file origin has a separate save from the web build. The full week was checked on the debug build. The offline build received an intro and ride smoke test only.
