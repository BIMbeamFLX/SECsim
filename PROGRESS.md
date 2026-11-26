# PROGRESS — mesh relay boats (PR to labsBIMbeam/SECsim)

- [x] read SECsim + balloon-fresh context (main b9aa0f8, clean, 0 PRs)
- [x] Node 24 toolchain in ~/opt; full suite baseline: 1146 passed, 1 pre-existing fail (lockin.test.ts, unrelated)
- [x] TDD RED: tests/mesh-relay-boats.test.ts (module missing -> 7 failing)
- [x] GREEN: src/world/mesh/relay-boats.ts (10 tests pass, tsc clean)
- [ ] bay scenario with real fixture heights + a boat that matters
- [ ] collectible entry for the relay boat (links to the real project)
- [ ] docs/MESH-RELAY-BOATS.md — numbers, assumptions, what is measured vs modelled
- [ ] full suite + typecheck + build, commit, push, PR
- [x] hop-budget module + tests (10 pass), tsc clean
- [x] docs/BALLOONS-IN-SECSIM.md + 2 figures (fig1 map+curves, fig2 wireframes), vision-checked for overlap
- [x] typecheck + build green (chunk-size warning pre-existing: index chunk is app code, not touched)
- [ ] full suite, commit, push, PR
