# Balloon mesh: W5 test balloon, W6 global finale

How balloons work in the game, what the numbers are, and where they come from. This is the
teaching page behind the W5→W6 arc: a test balloon in week 5, a global FIPS mesh in week 6.

The game shows a **model** of the hardware, not a recording of it. Every figure below is
either measured in the balloon programme or published in an airspace document, and the code
that computes them lives in `apps/web/src/balloon/` with tests that fail if a number drifts.

## Why launch from a mountain

The brief's instinct is right, and the reason is worth stating plainly: **a summit launch is the
cheapest way to give the balloon altitude, and altitude is the thing the wind acts on.**

- A balloon released in a valley or among trees is in the surface boundary layer, where the wind
  is slow, turbulent and blocked. It drifts a few tens of metres, catches a branch or a fence, and
  the flight is over. The envelope is thin film on a 47 g frame; it does not survive a tree.
- Released from a ridge at 1400–1862 m, the balloon is already in the free airflow. The same wind
  that would have shredded it against a branch now carries it **horizontally** off the ridge and
  out over the sea, which is exactly what a hop needs.
- The mountain also does the climbing. At the nominal **5 m/s** ascent a 12 km float takes about
  **40 minutes**; starting at 1862 m removes the first six minutes and, more importantly, removes
  the part of the climb where the balloon is low enough to be a hazard to anything.
- And the summit is where the *station* wants to be anyway, so the launch site and the ground end
  are the same place. That is why Pico Ruivo appears twice in the chain — once as the mast that
  sees 37.9 % of the island, once as the place the cohort stands to let go.

The honest limitation: launching from a summit does not avoid the airspace problem, because the
island sits under a TMA from 300 m up (see below). It solves the *trees*, not the *paperwork*.

## The one honest sentence


`docs/KNOWLEDGE-BASE.md` F2 forbids the game from claiming that FIPS traffic ran over a radio
unless someone reproduced it end to end with a real adapter. Nobody has. So the W5 balloon and
the W6 mesh are **depicted as simulation**, the HUD says "predicted", and the Builder notebook
shows the measured state of the real hardware next to it. The cohort ships a promise and
labels it a promise — which is the most cypherpunk thing in the design.

## What a balloon is in this game

Not a vehicle. `CLAUDE.md` fixes "no flying, the player never flies", and a balloon you steer
would break that. A balloon is **a thing you engineer and then watch**: the player is on the
ground with a laptop, and the balloon is a dot on a map with a countdown.

That gives four loops, and each one teaches a real constraint:

1. **Site survey** — pick a summit, score it by what it can see over real terrain.
2. **The airspace problem** — get the balloon out of controlled airspace before release.
3. **The fill** — choose a payload, accept the float altitude it buys, watch the hop count change.
4. **The night** — the balloon goes dark at dusk, because it has 24 joules and one burst.

## Flight physics

The envelope is the Yokohama 32" film the programme flies: **46.84 g** measured, **270 L**
nominal, **2.2 g** of rigging.

A superpressure balloon carries a fixed mass of gas. It launches **partly filled**, the film
stretches as it climbs, and it goes taut at float. So the float altitude depends only on the
dry mass and the taut volume — *not* on how much gas went in. Free lift decides only whether
the envelope ever reaches full volume. A nominal flight leaves the ground about **a quarter to
a third full**, and that is correct, not under-filled.

| Payload | All-up | Float altitude (nominal) |
|---|---|---|
| 0 g | 49.0 g | 14.46 km |
| 10 g | 59.0 g | 13.29 km |
| 20 g | 69.0 g | 12.29 km |
| 30 g | 79.0 g | 11.44 km |
| 40 g | 89.0 g | 10.60 km |
| 50 g | 99.0 g | 9.75 km |
| 60 g | 109.0 g | 8.96 km |

`floatAltitudeM()` reproduces this table to the metre from ISA. The test asserts it, because a
drift here would teach the player a number the hardware does not produce.

### Checked against real flights

The model is not a wish. Three logged flights on this envelope agree within about **1.5 km**:

| Payload | Model | Community-reported | Δ |
|---|---|---|---|
| 7 g | 13.77 km | 13.5 km | +0.27 km |
| 28 g | 11.76 km | 10.3 km | +1.46 km |
| 40 g | 10.80 km | 10.0 km | +0.80 km |

The residual is expected and stated in the source: the community figures are rounded, and those
flights were not flown in a standard atmosphere. The point is that the model is not optimistic by
a factor, so the curves can be read straight off the HUD.

### Free lift is an absolute mass, not a percentage

The fill volume follows from the **free lift**, and the programme specifies that as 5–8 grams
absolute (Traquito 5–7, NIBBB 6–7, desertrats 6–8, Ruthroff "five or six"), with anything above
8 g rejected as a burst risk. Free lift is not a percentage of mass.

That has a consequence players will notice: a **heavier payload launches fuller**, because it
needs more gas to lift, while floating **lower**, because the envelope still only holds 270 L once
taut. The 0 g case leaves the ground about **19 %** full, the 40 g case about **33 %** — which is
where the often-quoted "a third full" comes from.

At 20 g payload with a nominal 6 g free lift the fill is **69.3 L of 270 L, about 26 %**.


The curve is the game's central trade: every gram of payload costs altitude, and altitude is
hop range. The cohort's own full carrier is 57 g and floats at **9.19 km** — lower than any row
above, and the honest reason the array needed mass reduction.

## Reach, and where 300 / 600 km come from

Radio horizon at 4/3 earth: `r = 4.12 · √h` km.

- a balloon at 12 km float: **452 km**
- Pico Ruivo at 1862 m: **178 km**
- a boat's cabin-roof antenna at 15 m: **16 km**
- sea level: 0

Three different numbers are in circulation and they are not the same quantity:

| Figure | What it actually is |
|---|---|
| **300 km** | the programme's conservative design point, a single link with margin |
| **629 km** | a **single link** from Ruivo to a 12 km balloon: 178 + 452 |
| **1080 km** | a **relay hop**, Ruivo → balloon → sea-level station: 178 + 2·452 + 0 |

The relay hop is longer than the single link because a balloon is a **bent pipe**: it receives
from one station and transmits to the other, so it must see *both at once*. That costs a second
balloon horizon. `relaySpanM()` returns this; `linkRangeM()` returns the single link, and the
tests keep them apart.

This is also why a summit mast is worth more than its own view. It adds its horizon to every
hop it touches — which is the whole argument for climbing.

### How many hops to go round the world

At the equator the earth is 40,075 km. At the 630 km single-link figure that is **≈ 64 hops**;
at a 1080 km relay hop it is **≈ 37**. Both are real answers to different questions, and the game
should not mix them:

- **64 hops** — the honest figure for a chain of balloons relaying to ground ends that are
  themselves 630 km apart, which is how a *mesh* would actually be laid out.
- **37 hops** — the optimistic figure if every hop were a full mast-to-sea relay and nothing had
  to be resupplied, repaired or replaced. It is the floor, not the plan.

The practical answer is worse than either, because a balloon that lands after a 7.4 hour descent
is gone and has to be replaced. That is why the W6 finale is a *programme*, not a launch.


## Boats are load-bearing

N balloons need **N+1 ground ends**. Where there is no island, the ground end floats.

| Chain | Distance | Ground ends | Closes? |
|---|---|---|---|
| Pico Ruivo → Lisbon | 967 km | Ruivo, Lisbon | yes, one balloon, 129 km spare |
| Pico Ruivo → Azores | 1235 km | Ruivo, Faial | **no** — 155 km short |
| Pico Ruivo → Azores | 1235 km | Ruivo, **boat at 618**, Faial | yes, two balloons |
| Pico Ruivo → Cape Verde | 1881 km | Ruivo, **two boats**, Sal | yes, three balloons |

A boat costs **162 km** of segment length against a 1862 m mast, and buys reach anywhere on the
water. That single trade is the whole multi-hop mechanic, and the tests state it as a number.

### What the boat is for in play

- **It solves the airspace problem and nothing else does.** The Madeira CTR is a 5 NM (9.26 km)
  circle around the aerodrome, surface to 2000 ft. Every summit is 2.4–7.7 km outside it, and
  the whole island sits inside the TMA from 300 m to FL245 — so a summit launch is inside
  class C airspace the moment it leaves the ground. A boat takes the balloon 10 km offshore in
  **36 minutes at 8 knots**, outside the zone and over water where nobody on the ground cares.
  A quadcopter is strictly worse: it must fly out *and* return, so it needs a battery the
  balloon does not have.
- **It is power-rich where the balloon is power-starved.** The balloon carries 2 × 3.3 F at
  5.4 V = **24.1 J**, sized for exactly one transmit burst, and firmware sends by day and
  deep-sleeps at night. A boat running 2 W of receiver draws 48 Wh/day, which a 100 W panel
  covers trivially. So the chain is alive by day and lit only at the boats by night.
- **Holding station is seamanship.** A boat must stay within about a kilometre of its spot for
  days, against the same wind that drives the balloon. Correct with engine and rudder, burn
  fuel, resupply from Funchal. The pirate ship is the best station in the fleet — taller mast,
  a generator, and available from week 1.
- **Sea hops need less antenna.** The 2.4 GHz dish existed for interference rejection in a
  crowded band, not for link closure: the EIRP cap makes ground gain above 8 dBi inert. Over
  open water a plain omni closes, which is why the boat is cheap.

## Sites

Ray-marched on `data/madeira_height.png` (SRTM 1 arc-second, 62.2 m/px) with 4/3-earth
curvature. Coverage is the share of the island's land surface visible over terrain.

**These coordinates are in the real frame, and that matters.** The playable island is a collage of
offset 1:1 patches, not the real island: the summit sits 3.6 km further north in the game than in
life, and the aerodrome 5.9 km further west. A mast placed at real lat/lon inside the game frame
lands off the ridge. `apps/web/src/balloon/frames.ts` carries the patch offsets and the conversion;
`docs/BALLOON-FRAMES.md` explains why the table below is real-frame and where it has to be
translated.


| Site | Height | CTR distance | Island coverage |
|---|---|---|---|
| Pico Ruivo | 1862 m | 16.9 km | 37.9 % |
| Paúl da Serra | 1500 m | 33.5 km | 27.4 % |
| Poiso | 1400 m | 11.7 km | 24.4 % |
| Pico do Arieiro | 1818 m | 14.8 km | 23.8 % |
| Bica da Cana | 1620 m | 27.0 km | **0.3 %** |

Bica da Cana is the trap: highest-looking site on the western ridge, and blind because it sits
in its own bowl. A player who picks it by height alone learns why coverage is not altitude.

The four real masts together see roughly half the island. None sees everything, which is the
in-fiction reason the mesh needs more than one summit — and the reason the W6 finale adds
balloons rather than a bigger tower.

## Night

`transmitsAt()` returns false outside 06:00–20:00 solar time. This is not a battery accident;
it is the design. 24 J is one burst, and storing a night's worth would cost mass the balloon
does not have. The player watches a track go quiet at dusk and has to decide whether that is a
bug. It is the feature.

## What the code is and is not

`apps/web/src/balloon/flight.ts` and `sites.ts` are **pure**: atmosphere, float altitude, fill
fraction, horizons, chain evaluation, storage energy, the site table, the airspace constants.
No three.js, no DOM, tested in node, like `objectives/logic.ts`.

They deliberately do **not** include rendering, the boat, the HUD or the launch cinematic. Those
are separate steps and should land separately, so this can be reviewed as arithmetic.

## Sources

- `MEASURED-MASSES.md`, `BALLOON-VOLUME-AND-ALTITUDE.md` — envelope mass, volume, float curve
- `docs/LINK-BUDGET-LICENCE-EXEMPT.md`, `docs/analysis/tier0-accessible-ground-station.md` — link budget
- AIP Portugal LPMA AD 2.17, ENR 2.1 — CTR and TMA geometry
- `docs/adr/006-supercapacitor-power.md`, ADR-036 — storage and the daylight-only policy
