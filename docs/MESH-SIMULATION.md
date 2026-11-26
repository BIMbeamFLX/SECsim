# Mesh simulation: ray casting, and how to switch the optimism off

The mesh week needs one number: does this hop work? This document says how the game answers that,
and how a player — or a reviewer — can make the answer honest.

## 1. The method: trace a ray, the way a renderer traces a shadow

`apps/web/src/world/mesh/occlusion.ts` does what the renderer already does for light: a ray from
mast to mast, sampled along its length, and the deepest intrusion into the first Fresnel zone
decides the loss. Terrain is a height function (the same baked grid the world uses); buildings are
outlines with a roof height, indexed in square buckets so a ray does not test every building.

Why the first Fresnel zone and not just the line of sight: at 868 MHz a knife-edge ridge that clears
the geometric line by 2 m still costs 6 dB, and a ridge in the middle of the zone costs 20 dB or
more. Line-of-sight-only is the model that makes a game look right and behave wrong.

| what the ray hits | charged |
| --- | --- |
| nothing in the zone | 0 dB |
| terrain in the zone, under the line | up to 11 dB, scaled by intrusion |
| terrain cutting the line | 30 dB + up to 22 dB by depth |
| a building on the path above the line | as above, +6 dB (a roof is not a ridge) |

**What it is not.** A ray casting model with three loss classes is a *planning* model. It does not
solve diffraction, it does not know material, and it will not predict a link that a bench would
measure. `docs/KNOWLEDGE-BASE.md` already forbids claiming FIPS over a balloon link; the same
discipline applies here.

## 2. Optimism, in one place

A game that is merely pessimistic is not fun, and a game that is quietly optimistic is a lie. So the
generosity lives in exactly one module, `apps/web/src/world/mesh/realism.ts`, as seven named knobs,
each with an `honest` and a `friendly` value:

| knob | honest | friendly | what it buys |
| --- | --- | --- | --- |
| `linkMarginDb` | 0 | +6 dB | range nobody measured |
| `obstructionScale` | 1 | 0.8 | kinder ridges |
| `fresnelScale` | 1 | 0.85 | forgives a graze |
| `hopBudgetScale` | 1 | 1.1 | 10% more reach |
| `windKindness` | 0 | 0.35 | a helpful wind more often |
| `gasPurity` | 0.996 | 0.996 | none: industrial helium in both |
| `freeLiftG` | 6 | 6 | none: the measured window in both |

The HUD shows a badge whenever `isHonest()` is false, so a screenshot from the friendly mode can
never be mistaken for a measurement.

## 3. Cheat codes

Typed into the game's console (or the debug input):

| code | effect |
| --- | --- |
| `honest` | every knob to its honest value; the HUD badge appears and says why |
| `honest links` | link margins and shadow back to real, keeps the friendly wind — the useful middle |
| `friendly` | back to the shipped values |
| `cheat list` | prints every knob, its value, and whether it is honest or friendly |

`applyCheat()` returns `undefined` for anything unknown, so a typo does not silently change the
model. `tests/mesh-occlusion.test.ts` asserts that `honest` restores the bench verdict on a link the
friendly settings had made work: 8 km, a ridge and a roof in the zone — 59 dB of shadow and 109.3 dB
of free space give −0.8 dB honestly and +5.2 dB with six friendly decibels. Same link, opposite
answer.

## 4. What a player can learn from it

- A hop that works in the game and fails with `honest` is exactly the kind of hop a real deployment
  would be disappointed by. That is the useful lesson, and it is one keystroke away.
- The peaks matter for a reason the model shows rather than tells: height buys horizon, and horizon
  is the only term that grows without limit.
- The relay boats matter because they move the *worst point* of the ray out of the ridge, not because
  they are closer.

## 5. The terrain model

The game island's baked world (`apps/web/public/world/`) is gitignored: it is about 25 m cells over
the whole collage and too large for the repo. Without it, no ray can be cast on the real island, and
the mesh simulation can only be exercised on the synthetic grids in the tests.

The fix is a **committed coarse terrain model** — the same numbers, at a resolution that is good
enough for a line-of-sight query and small enough to ship:

- `data/island-height.u16` at 100 m cells over the collage (~174 km² → about 17 400 cells, ~35 kB
  in the world format's existing `height.u16` encoding)
- `data/island-height.meta.json` with the bbox, the origin, the encoding and the source licence
- a reader in `world/heightfield.ts` that accepts it wherever a `HeightGrid` is expected

Tracked as an issue in the repo; until it lands, the mesh tests use synthetic grids and the world
build remains the only source of real terrain. Nothing in this document claims a measured hop over
the game island.
