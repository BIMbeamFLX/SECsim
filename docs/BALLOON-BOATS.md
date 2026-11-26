# Boats as mesh stations

The boat already exists in this game. `CLAUDE.md` fixes the mobility set as on foot, motorbike,
boat and pirate ship, `world/layers/harbour/boats.ts` builds three hull types, and
`world/layers/harbour/ship.ts` berths the three-master in the harbour. Nothing here replaces
that. What this adds is the boat's **second job**, and why the balloon arc cannot work without
it.

## The problem a boat solves

A balloon is a **bent pipe**. It receives from one ground station and transmits to another, so
it must see both at once. N balloons therefore need **N+1 ground ends**, and where there is no
island, the ground end has to float.

That is not a flourish. It is the arithmetic:

- Ruivo → balloon → Lisbon, 967 km, against a 1080 km hop limit: closes, 129 km spare
- Ruivo → balloon → Faial, 1235 km, against 1080 km: **short by 155 km**
- Ruivo → balloon → **boat at 618 km** → balloon → Faial: closes

Without the boat the Azores are unreachable and the global mesh stops at Lisbon. With it, the
chain continues.

## The trade, as a number

A hull's antenna sits 5–25 m up. A summit mast sits 1862 m up. That costs the boat **162 km** of
segment length against Pico Ruivo — and buys reach anywhere on the water.

That single trade is the whole multi-hop mechanic. The game should show it as a number, because
a player who does not feel the cost will not understand why the cohort bothers climbing.

## What each hull is for

| Hull | Mast | Cruise | Burn | Why you take it |
|---|---|---|---|---|
| The Jolly Router | 25 m | 4 kn | 4 l/h | Tallest mast, a generator, and already yours from week 1. The first relay. |
| Charter sloop | 14 m | 6 kn | 2 l/h | Good mast for its size, and the least willing to sit still. |
| Motor cruiser | 7 m | 14 kn | 18 l/h | Clears the zone soonest, and is thirsty enough that it cannot stay out long. |
| Fishing boat | 5 m | 8 kn | 6 l/h | Cheapest station, shortest reach. Good enough for a sea hop. |

The pirate ship winning on mast height is not a joke — it is why the finale's first relay is a
ship the player already has rather than a purchase they have to save for.

## The airspace job

The Madeira CTR is a 5 NM (9.26 km) circle around the aerodrome, surface to 2000 ft. Every
summit is 2.4–7.7 km outside it, but the island sits inside a TMA from 300 m to FL245, so a
summit launch is in class C airspace the moment it leaves the ground.

A boat takes the balloon **10 km offshore in 35–50 minutes** depending on the hull. Outside the
zone, over water, and clear.

A quadcopter is the obvious alternative and it is strictly worse: it must fly out **and**
return, so it needs a battery budget the balloon does not have. `steamMinutes()` and
`canAffordRun()` make that comparison a decision the player can actually get wrong.

**Why not just launch from the summit?** Because the summit is inside the TMA. Every Madeira
peak is 1400–1862 m, and the island sits in class C airspace from **300 m to FL245**, so a
summit release is in controlled airspace from the moment it leaves the hand. The mountain solves
the trees, not the paperwork — which is precisely why the boat is needed and not merely nice.

## The night job

The balloon carries 2 × 3.3 F at 5.4 V = **24.1 J**, sized for one transmit burst, and the
firmware sends by day and deep-sleeps at night.

A boat running 2 W of receiver draws **48 Wh/day**, which a 120–400 Wp panel covers several
times over even at a conservative 3 peak-sun-hours. `solarCoversListening()` states it.

So the mesh is **alive by day and lit only at the boats by night**. The player watches a track
go quiet at dusk and learns that the constraint is real, not a bug. That visual costs nothing to
build because it falls out of the hardware.

## Holding station

`stationKeepingBudgetM()` returns the spare span a hull has on a given hop. A ship on a 600 km
hop has room to drift; on a 1000 km hop it has almost none.

The mechanic: keep the hull within budget against the same wind field that drives the balloon,
correcting with engine and rudder, burning fuel, resupplying from Funchal. It reuses the wind the
world layer already computes, so it is cheap to build and teaches something true — a relay is a
*seamanship* problem, not a radio problem.

## What this PR is not

This is the arithmetic and the design, not the driving. It does not add:

- hull controls or physics for a boat under the player's hand
- a station-keeping minigame
- the mesh map that draws boats as nodes
- the day/night HUD

Each of those is a real piece of work and should be its own PR. Deliberately no rendering code
here, so the numbers can be reviewed as numbers.

## Sources

- `world/layers/harbour/boats.ts`, `harbour/ship.ts` — the hulls that already exist
- `CLAUDE.md` — mobility set, the pirate ship replacing the yacht, no flying
- AIP Portugal LPMA AD 2.17, ENR 2.1 — CTR 5 NM surface to 2000 ft, TMA 300 m to FL245
- `docs/BALLOON-MESH.md` — the balloon side of the same arithmetic
