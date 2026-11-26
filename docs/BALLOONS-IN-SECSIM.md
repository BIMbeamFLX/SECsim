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

## 4. Why Madeira is the right place to launch from

Measured from the repo's own terrain (SRTM, 62 m per pixel, `data/madeira_height.png`):

- Pico Ruivo 1792 m, Pico do Arieiro 1800 m, Bica da Cana 1283 m: above the cloud belt
  (800–1600 m), clear line of sight in most directions, and *wind at the launch*, which is exactly
  what a free balloon needs — it leaves horizontally instead of snagging a tree.
- The bay is 62 m and 5 km from the airport: **inside the CTR**.

That last point is the best puzzle in the whole design, and it is real:

- the airport control zone is a **5 NM (~9.3 km) circle up to 2,500 ft**, per the published local
  rules and a live NOTAM (Class D, trial, until 2026-11-30)
- a drone may fly **120 m** above ground without a specific authorisation (EU 2019/947, open
  category — assumption for the game, verify with ANAC)
- the central massif and Fanal are Natural Park / Natura 2000: a flight there needs the forest
  authority's permit (fines up to €37,500 per the tourist guidance — treat as illustration)

So the game has three legitimate launch routes, each with a different cost, and none of them is
"just do it":

1. **Summit launch.** Walk or ride to Arieiro/Ruivo, file the park permit (a three-day form in the
   game's clock), release into the wind. High, clean, and the hop is long.
2. **Boat launch.** Carry the balloon out of the CTR by boat, release outside 9.3 km. No park
   permit, no drone ceiling, but the balloon starts at sea level: it must climb before it reaches.
3. **Quadcopter lift.** Fly the balloon up on a tethered quad to 120 m and release — that is the
   legal open-category ceiling, and it is *not* enough to clear the CTR wall, so it only works
   outside the zone. It is the cheap option for a local relay, and the wrong option for a long hop.

That is a real trade-off table, it comes from published rules, and it turns "where do we launch"
into the week's decision instead of a cutscene.

## 5. Six mechanics that make the limitations playable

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

## 6. Suggested integration, week by week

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

## 7. What is modelled, what is measured, what is invented

For the Builder notebook and for review:

- **measured** (balloon work): envelope mass and size, gas purity effect, free lift window,
  altitude band, failure modes.
- **geometry** (arithmetic here): the radio horizon, the hop table, the peak heights, the CTR radius
  on the map.
- **assumption** (game only, needs a reviewer's eye): the 120 m drone ceiling as the quad route, the
  park permit as a three-day delay, the loss numbers in `MESH_RADIO`, and the wind profile as a
  playable object.
- **explicitly not claimed**: that FIPS runs over a balloon link; that a pico balloon is steerable;
  that a 600 km hop is available from sea level.

## 8. Open questions for the owner

1. The three-day permit is a delay mechanic. Is that funny, or does it read as red tape? (I would
   make it a *running gag*: the park office is where the player meets the submarine tycoon's
   courier.)
2. May the game name the real peaks and the real CTR, or do we invent the airfield's zone? (Precedent
   in this repo: real places yes, real people only by opt-in. A published airspace figure is not a
   person, but it is a claim that can go stale — hence "as of 2026".)
3. Should the balloon be visible in the sky at 12 km, or only as a marker and a drift trail? (The
   world already hides labels behind walls; a balloon is a 90 cm object at 12 km, i.e. invisible.
   I would keep it invisible and honest, with a trail and a beacon, rather than a floating dot.)
