# Balloons in SEC Simulator

Design proposal, 2026-11-26. English, because everything in this repo is English.
Numbers marked **measured** come from the balloon work in `balloon-fresh`; numbers marked
**geometry** are arithmetic on the terrain and the radio horizon; numbers marked **assumption**
are the game's own simplification and are the ones a technical reviewer should challenge.

![Launch sites, the airport zone and the boat lane](img/balloons/fig1-launch-and-hop-budget.png)

*Left: the launch sites on the real terrain, the airport control zone and the boat lane.
Right: where the 300 km and 600 km hops come from.*

## 1. The claim this design has to keep honest

`docs/KNOWLEDGE-BASE.md` already fixes the line: a Meshtastic radio reply proves a radio exchange,
and describing real FIPS traffic over a Meshtastic link needs a specific interoperable adapter and a
reproduced end-to-end result. The game may **show** the network; it may not **assert** the protocol.

So the balloon in the game does exactly one thing per screen: it carries a packet one hop, and the
game says whether that hop worked. It never says "this is how FIPS works over LoRa". The Builder
notebook keeps the caveat, the spectacle stays in the world.

## 2. What a pico balloon actually is (measured)

From the flight records in `balloon-fresh/docs/balloon-flight-lessons.md` and
`docs/balloon-options-analysis.md`:

- envelope: ~90 cm latex party balloon, ~47 g (Yokohama), nylon/polyethylene, not foil
- gas: industrial He 4.6 (99.996%); party-store helium is 49–86% of the lift and 0/9
  circumnavigations in Ruthroff's data — this is a *game-mechanical* fact worth teaching
- payload: 12–30 g, free lift 5–7 g optimal, 8 g risks a burst
- altitude: 2–15 km, most often 10–12 km; above the weather, below the jet
- lifetime: days to 500+ days; failure is balloon leak or burst, not the electronics
- it is not controllable: it drifts. That is the single most important limitation for a game about
  it, and it is where the design has to be clever instead of hand-wavy.

## 3. The hop arithmetic (geometry)

Radio horizon: `d = 4.12 · (√h₁ + √h₂)`, heights in metres, d in km. This is geometry, not a link
budget — the loss model with Fresnel intrusion is `apps/web/src/world/mesh/relay-boats.ts`.

| Balloon | Ground side | Reach |
| --- | --- | --- |
| 2 km | 3 m boat mast | 191 km |
| 5 km | 3 m boat mast | **298 km** — this is the "300 km" |
| 12 km | 3 m boat mast | 458 km |
| 12 km | mast on Pico Ruivo (1792 m) | **627 km** — this is the "600 km" |
| 15 km | mast on Pico Ruivo | 680 km |

Read the table as the design brief it is: **the 300 km figure is what a balloon does over the sea,
and the 600 km figure is what it does over a summit.** Both are true, neither is a spec of the radio.
The code that carries these numbers and their launch/airspace sheet is
`apps/web/src/world/mesh/hop-budget.ts`, with `tests/hop-budget.test.ts` as the specification.

Consequence for the globe: at 600 km a hop, a circumnavigation at the equator is ~67 hops; at
300 km it is ~134. A balloon mesh is therefore a *chain of drifting nodes and fixed high ground*,
not a constellation. The peaks are not scenery in this design, they are the backhaul.

## 4. Two frames: the island is compressed, the globe is not

This is the constraint that shapes everything, and getting it wrong would make every number in §3
a lie about a distance.

- **The bay is 1:1 and does not move.** It is the bay frame of `public/world/meta.json`
  (origin lon −16.915, lat 32.657). A local mesh hop in the bay may be measured there.
- **The rest of the playable island is a collage.** Each landmark is a real 1:1 cut *moved by a pure
  translation* (layout v5, ~174 km²), so distances between patches are shorter than real:

  | pair | real | on the game island | ratio |
  | --- | --- | --- | --- |
  | Funchal → summit | 10.2 km | 6.8 km | ×0.66 |
  | Funchal → airport | 13.9 km | 7.4 km | ×0.53 |
  | Funchal → Machico | 15.6 km | 8.9 km | ×0.57 |

  That is by design (`CLAUDE.md`: "do not scale geometry; cut and splice"). It is also why a local
  relay boat is still a *local* object: 8 game-km is 15 real-km, and both are one short hop.
- **Balloon hops are real distances on the real globe.** A 300 km hop drawn in game metres would come
  out 160–200 km long, i.e. wrong by a factor of two. So: compute in real km (`realDistanceKm`), draw
  on a real GIS globe — the same real terrain model the intro's approach already uses.

`apps/web/src/world/frames.ts` carries the mapping: `realToGame` / `gameToReal` per patch,
`realDistanceKm`, and `REAL_KM_PER_GAME_KM` for the notebook. `tests/frames.test.ts` guards it,
including the compression above, so nobody can quietly measure a hop through the wrong frame.

**What that means for the game's two networks:**

| network | scale | frame | drawn on |
| --- | --- | --- | --- |
| local mesh (W4, boats, peaks, walk) | 1–40 km | game island, per patch | the game island |
| balloon mesh (W5 test, W6 global) | 300–600 km per hop | real geography | the real globe |

The handover is a single scene: the camera pulls out of the playable island, the collage dissolves
into the real archipelagic map, and the first balloon hop is drawn at true scale over the Atlantic.
That is a strong beat *because* it is the moment the two frames meet.

## 5. Why Madeira is the right place to launch from

Measured from the repo's own terrain (SRTM, 62 m per pixel, `data/madeira_height.png`):

- Pico Ruivo 1792 m, Pico do Arieiro 1800 m, Bica da Cana 1283 m: above the cloud belt
  (800–1600 m), clear line of sight in most directions, and *wind at the launch*, which is exactly
  what a free balloon needs — it leaves horizontally instead of snagging a tree.
- The bay is 62 m. Whether it is inside the airport zone decides the launch puzzle, so it is
  measured, not assumed — see the table below.

The first draft of this section said the bay sits inside the control zone. **It does not.** The
cowork is 14.0 km from the airfield and the harbour 14.0 km, against a 5 NM radius of 9.26 km.
Measured with `realDistanceKm` against `data/locations.json`:

| Place | km to FNC | in the CTR (9.26 km)? |
| --- | --- | --- |
| Airport (place 1) | 0.1 | yes |
| Machico (place 15) | 2.9 | yes |
| Ponta de São Lourenço (16) | 10.0 | no, just outside |
| Cowork (2) / harbour (4) | 14.0 | no |
| Pico do Arieiro (13) | 15.0 | no |
| Pico Ruivo (14) | 17.1 | no |

The puzzle is therefore sharper than "the bay is illegal": **the only ground inside the zone is the
one place a balloon may never be released, and the nearest legal launch is a mountain walk or a short
boat ride.** The rules the design reads:

- the airport control zone is a **5 NM (~9.3 km) circle up to 2,500 ft**, per the published local
  rules and a live NOTAM (Class D, trial, until 2026-11-30)
- a drone may fly **120 m** above ground without a specific authorisation (EU 2019/947, open
  category — assumption for the game, verify with ANAC)
- the central massif and Fanal are Natural Park / Natura 2000: a flight there needs the forest
  authority's permit (fines up to €37,500 per the tourist guidance — treat as illustration)

Three legitimate launch routes, each with a different cost, and none of them is "just do it":

1. **Summit launch.** Walk or ride to Arieiro/Ruivo, file the park permit (a three-day form in the
   game's clock), release into the wind. High, clean, and the hop is long.
2. **Boat launch.** Steam a few kilometres out of the zone — from the marina the edge is about 5 km
   to the south-west — and release. No park permit, no drone ceiling, but the balloon starts at sea
   level and must climb before it reaches.
3. **Quadcopter lift.** Fly the balloon up on a tethered quad to 120 m and release: the legal
   open-category ceiling. It gets a balloon over a garden wall, not over a mountain — the cheap
   option for a local relay, the wrong option for a long hop.

That is a real trade-off table, it comes from published rules, and it turns "where do we launch"
into the week's decision instead of a cutscene.

## 6. Six mechanics that make the limitations playable

The point is that the *limits* are the fun. Each mechanic below exists because the hardware has
that limit.

**M1 · Wind, not steering.** The balloon cannot be steered. The player chooses the *release altitude*
from a wind profile (the classic pico-balloon method: pick the level whose wind goes your way) and
then watches it drift. The skill is reading the profile, not flying. Failure is gentle: a balloon
that drifts the wrong way is still a node, just one that will not help today.

**M2 · A hop is judged, not promised.** Every arc on the map is computed before it is drawn:
`works` / `marginal` / `lost`, with the reason ("ridge in the first Fresnel zone"). This is the
`relay-boats.ts` model, already tested. The player learns that height and terrain decide, and that
distance is the least interesting variable.

**M3 · The chain, and the first break.** A message is not delivered or lost; it stops at a named
hop. The HUD says "4 of 5 nodes reached — first break at boat B", and offers two repairs: move a
boat, or wait for a better lift. This mirrors how the real bench work reasons, and it never shows a
dead end.

**M4 · The launch gate.** The four-gate checklist in panel A of the wireframe: wind, permit,
airspace, lift. Blocked states always offer a path. Permits are *time*, boats are *fuel*, quadcopters
are *battery* — three currencies, one decision.

**M5 · Free lift as a minigame.** 5–7 g of free lift, weighed with a bag of calibrated weights, is a
real ritual in the hobby and a perfect 20-second minigame: too little and the balloon snags, too
much and it bursts. The numbers are measured (Ruthroff's hover test), so the minigame teaches a true
thing.

**M6 · The balloon has a life.** It is not a tower. It drifts out of range, comes back on the next
pass, and dies when the envelope bursts. The world keeps a log of balloons by their short names, and
the player can see which one stopped reporting and why. Losing a balloon should feel like losing a
node, not a life.

## 7. Suggested integration, week by week

Panel D of the wireframe is the same ladder as `CLAUDE.md`, with the balloon placed where it belongs:

- **W4 Mesh.** A relay boat in the bay: one hop, judged. Then the Monday walk: a handheld at the
  barbecue, a mast on the ridge. No balloons yet — the player has to want a higher node first.
- **W5 FIPS.** The first test balloon, launched from the boat lane at 5 km: 298 km to Porto Santo,
  the first hop that leaves the island. The lesson is the hop table from §3.
- **W6 Finale.** The submarine's launch station and the summit as a base station: a 12 km balloon
  over a Ruivo mast, 627 km, the island as a hub. The network goes global without the player ever
  flying. This preserves Felix's fixed rule: *balloons are devices, the player never flies.*

Collectible (per the fixed decisions, official project page, no affiliate link): the balloon itself,
linking to the pico-balloon community's own documentation, plus the quadcopter and the park permit
as items that explain themselves.

## 8. What is modelled, what is measured, what is invented

For the Builder notebook and for review:

- **measured** (balloon work): envelope mass and size, gas purity effect, free lift window,
  altitude band, failure modes.
- **geography** (arithmetic here): the radio horizon, the hop table, the peak heights, the CTR
  radius against the real place list, and the compression of the collage (×0.53 to ×0.66 between the
  bay and the landmarks).
- **assumption** (game only, needs a reviewer's eye): the 120 m drone ceiling as the quad route, the
  park permit as a three-day delay, the loss numbers in `MESH_RADIO`, and the wind profile as a
  playable object.
- **explicitly not claimed**: that FIPS runs over a balloon link; that a pico balloon is steerable;
  that a 600 km hop is available from sea level.

## 9. Open questions for the owner

1. The three-day permit is a delay mechanic. Is that funny, or does it read as red tape? (I would
   make it a *running gag*: the park office is where the player meets the submarine tycoon's
   courier.)
2. May the game name the real peaks and the real CTR, or do we invent the airfield's zone? (Precedent
   in this repo: real places yes, real people only by opt-in. A published airspace figure is not a
   person, but it is a claim that can go stale — hence "as of 2026".)
3. Should the balloon be visible in the sky at 12 km, or only as a marker and a drift trail? (The
   world already hides labels behind walls; a balloon is a 90 cm object at 12 km, i.e. invisible.
   I would keep it invisible and honest, with a trail and a beacon, rather than a floating dot.)
