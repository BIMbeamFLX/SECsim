# Simulating the mesh by ray projection, and how optimistic the game is allowed to be

## The idea, and why it is the right one

The mesh does not need a radio solver to be believable. It needs a **visibility** test, and the game
already knows how to do those: it is the same calculation as shadow in a rendered room. Build a field
of occluder heights, cast a ray from the mast to the target, and keep the maximum apparent elevation
angle per direction. Everything below the running maximum is in shadow.

Two differences from shading a room, and both are the physics:

- **The earth curves.** The drop is `d² / 2kR`, which is 589 m at 100 km and 21 km at 600 km. Past
  about 50 km this term dominates everything else, which is why a long link fails for geometric
  reasons and no antenna gain recovers it.
- **The atmosphere refracts.** Hence `k = 4/3` and the familiar `4.12 · √h` rule, the same constant
  the balloon programme uses independently.

The same field serves terrain and buildings. A building is one number per cell — its rooftop height
at the bake's own 25 m resolution — which is all a shadow ray needs. That is why this is cheap enough
to run while the player is standing on a summit waiting for an answer.

## Optimism is a parameter, not a fudge

The brief says the game should be fun and still feel realistic. Those two pull against each other
exactly here, so instead of resolving it silently the conflict is made explicit and adjustable.

`Optimism` has two fields, both dimensionally meaningful:

- **`viewerBonusM`** — extra height granted to the viewing end, in metres. Play: **30 m**. Honest:
  **0 m**. A stated margin, not a multiplier.
- **`fresnelForgiving`** — whether a ray that *grazes* an obstacle is treated as clear. Play: yes.
  Honest: no.

Every result carries the mode it was computed under, so a number on screen can always be traced to
the assumption behind it.

### The gap is measured, not asserted

On a fixture with a shallow valley and a second ridge grazing the sight line by 2 m:

- play mode: **48.7 %** coverage
- honest mode: **38.5 %** coverage
- difference: **10.2 percentage points**

That is what the optimism buys. It is not decoration — and if the two modes had returned the same
number, the feature would have been a lie, which is why there is a test asserting the gap is more
than 5 points.

### What optimism is allowed to do, and what it is not

**Allowed:** ignore a graze, let a one-cell ridge line have a gap, assume the tree line is lower than
the map says, forgive a marginal Fresnel zone. These are the "the map is not the terrain" errors that
a player will never notice and would be pedantic to model.

**Not allowed:** break the radio horizon. A target beyond `4.12·√h₁ + 4.12·√h₂` is invisible in
*every* mode, because that is the dominant physical limit and pretending otherwise would teach the
player something false. Optimism is a nudge, not a rule-breaker.

## The cheat codes, so the game is genuinely useful

A cheat code is more likely to be found and used than a settings toggle, and the point is that the
honest mode gets used — by a player who wants to know where to really put a mast, and by whoever
inherits this and wants to check a number.

- `straight-lines`
- `no-fudge`
- `show-me-the-truth`
- `cypherpunk-mode`

All four resolve to `OPTIMISM_HONEST`: strict geometric occlusion, no viewer bonus. They are aliases
rather than four behaviours, because four behaviours would mean four untested paths.

And one in the other direction, for testing the optimistic path deliberately: `dream-bigger`
(120 m bonus). It exists so the optimistic branch is exercised in play, not only in tests.

Each cheat maps to an `Optimism` object, so a cheat **cannot invent behaviour the engine does not
already have**. That is the rule that keeps a cheat code from becoming a second, untested engine.

## Why this answers the terrain problem in #6 without waiting for it

Issue #6 asks for the composed game-island heightfield, because the playable island is 65 % designed
filler that no external input contains. A ray-projection model does not remove that need — the
filler is still unknown — but it changes what the game can do while waiting:

- The occluder field is a plain height raster, so the day the bake's `height.u16` is committed it
  drops straight in.
- The same code runs on the real SRTM today, so the *physics* can be built and tested now, and only
  the terrain input is pending.
- And the optimism parameter is what makes a partial answer honest: a coverage figure computed on
  patched cores only is a lower bound, and the mode it was computed in says so.

## What this is not

- Not a Fresnel-zone diffraction model. A graze is forgiven or it is not; there is no partial
  obstruction loss.
- Not a building geometry renderer. Buildings are rooftop heights in the occluder field, which is
  enough for shadow and useless for anything visual.
- Not wired to the renderer yet. The HUD would call `coverage()` on a summit and show the number
  with its mode; that is the next PR.

## Sources

- `docs/BALLOON-MESH.md` — the balloon side, the 4.12 constant, the horizon figures
- `docs/BALLOON-FRAMES.md` — real frame against game frame, issue #6
- `tools/balloon-maps/viewshed.py` — the Python viewshed this mirrors, used for the maps
