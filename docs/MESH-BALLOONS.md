# Mesh stage 4: W5 test balloon, W6 global finale (INTERNAL)

**Secret from players until week 6.** Nothing in this file may reach a player before then; see
`docs/MESH-GAMEPLAY.md` §14. The W5 balloon is called "test balloon", is one balloon with one
line, and explains nothing.

How balloons work in the game, what the numbers are, and where they come from. Written by
felix-bot (PRs #1 to #5, labsBIMbeam/SECsim) and merged into the one mesh design in round 16,
with the corrections of that review applied. Code: `apps/web/src/mesh/stage4/flight.ts`; every
tunable in `apps/web/src/mesh/stage4/rules.data.ts` (unit, source, confidence, as in
`mesh/rules.data.ts`); reach on the one horizon of `mesh/sight.ts`. Tests:
`apps/web/tests/mesh-stage4-flight.test.ts`.

The game shows a **model** of the hardware, not a recording of it. Every figure below is either
measured in the balloon programme or published in an airspace document.

## Why launch from a mountain

**A summit launch is the cheapest way to give the balloon altitude, and altitude is the thing the
wind acts on.**

- A balloon released in a valley or among trees is in the surface boundary layer, where the wind
  is slow, turbulent and blocked. It catches a branch or a fence, and the flight is over. The
  envelope is thin film on a 47 g frame; it does not survive a tree.
- Released from a ridge at 1400 to 1862 m, the balloon is already in the free airflow, which
  carries it horizontally off the ridge and out over the sea.
- At the nominal **5 m/s** ascent a 12 km float takes about **40 minutes**; starting at 1862 m
  removes the first six minutes and the part of the climb where the balloon is a hazard.
- The summit is where the ground end wants to be anyway, so launch site and ground end coincide.

The limitation: a summit launch does not avoid the airspace problem (see Airspace). It solves the
*trees*, not the *paperwork*.

## The one honest sentence

felix-bot's programme (`docs/KNOWLEDGE-BASE.md` F2 there) forbids claiming that FIPS traffic ran
over a radio unless someone reproduced it end to end with a real adapter. Nobody has. So the W5
balloon and the W6 mesh are **depicted as simulation**, predicted values are labelled
"predicted", and the Builder notebook shows the measured state of the real hardware next to them.

The carrier is decided (Felix, CLAUDE.md, 2026-11-26): **Meshtastic on LoRa** carries the island
mesh and the balloons, also in week 6, because that hardware is measured. FIPS runs over IP,
Ethernet, BLE and Tor today and its radio transport is only planned upstream, so the game never
shows FIPS over LoRa or the balloons. Data: `carrier.radio` and `FIPS_STATE` in
`mesh/stage4/rules.data.ts`, both with their notebook lines.

## Optimism, and the honest mode

felix-bot's rule (PR #4): optimism is a **declared parameter**, never a hidden fudge. The whole
mesh has one knob, `realism.preset`, `play` or `honest` (`?realism=`; his cheat words
`no-fudge`, `straight-lines`, `show-me-the-truth`, `cypherpunk-mode` select honest). Play gives
the coverage overlay a 4 m viewer bonus and a 0.004 rad graze tolerance, his calibration on a
real viewshed: 4 m keeps the same ridges blocking the same valleys, while the 30 m first guess
sextupled the coverage on the Arieiro crop. Honest is strict geometry: no bonus, no graze, the
earth bulge on in every link test.

Two states are never mixed in one number: a **string** (`sight.ts`, 60 % of the first Fresnel
zone clear, then the dB budget of `link.ts`) and **seen** (`coverage.ts`, the geometric mask).
`coverage.ts` is checked against his independent Python viewshed (`tools/balloon-maps/
reference-viewshed.py`, `reference-rays.py`): 72 rays agree to a millidegree and on the cell
each ray sees, and the honest share agrees within 3 % (`tests/mesh-coverage-reference.test.ts`).
The Python rounds half up like JavaScript (`js_round`); with half-to-even a ray that lands
exactly on a cell boundary picks a different cell (his finding, 1.12e-1 rad on the 60° ray).

## What a balloon is in this game

Not a vehicle: the player never flies. A balloon is **a thing you engineer and then watch**: the
player is on the ground with a laptop, and the balloon is a dot on a map with a countdown.
Four loops, each teaching a real constraint:

1. **Site survey**: pick a perch, score it by what it can see over the game island
   (`mesh/coverage.ts`).
2. **Airspace**: the release is in controlled airspace near the island; it needs coordination.
3. **The fill**: choose a payload, accept the float altitude it buys, watch the reach change.
4. **The night**: the balloon goes dark at dusk, because the assumed cutoff leaves 13.95 J usable for one burst.

## Flight physics

The envelope is the Yokohama 32" film the programme flies: **46.84 g** measured, **270 L**
nominal, **2.2 g** of rigging (`envelope.*`).

A superpressure balloon carries a fixed mass of gas. It launches **partly filled**, the film
stretches as it climbs, and it goes taut at float. In the **zero-superpressure limit** (gas at
ambient, its own mass neglected) the float altitude depends only on the dry mass and the taut
volume. Free lift adds gas mass: 6 g of free lift is about 0.96 g of helium and lowers the float
by about 70 to 105 m. The atmosphere is ISA in **geopotential height** (23 to 33 m below
geometric at 12 to 14 km).

| Payload | All-up | Float altitude (nominal) |
|---|---|---|
| 0 g | 49.0 g | 14.46 km |
| 10 g | 59.0 g | 13.29 km |
| 20 g | 69.0 g | 12.29 km |
| 30 g | 79.0 g | 11.44 km |
| 40 g | 89.0 g | 10.60 km |
| 50 g | 99.0 g | 9.75 km |
| 60 g | 109.0 g | 8.96 km |

`floatAltitudeM()` reproduces this table within 10 m; the test asserts it.

### Checked against real flights

Three logged flights on this envelope, model with the 2.2 g rigging (corrected in round 16; the
first version left the rigging out):

| Payload | Model | Community-reported | Δ |
|---|---|---|---|
| 7 g | 13.62 km | 13.5 km | +0.12 km |
| 28 g | 11.60 km | 10.3 km | +1.30 km |
| 40 g | 10.60 km | 10.0 km | +0.60 km |

The community figures are rounded and were not flown in a standard atmosphere. The model is not
optimistic by a factor.

### Free lift is an absolute mass, not a percentage

The programme specifies free lift as 5 to 8 g absolute (Traquito 5 to 7, NIBBB 6 to 7,
desertrats 6 to 8, Ruthroff "five or six"), with anything above 8 g rejected as a burst risk
(`lift.*`). A **heavier payload launches fuller** (it needs more gas) while floating **lower**
(the envelope still holds 270 L once taut). 0 g leaves the ground about **19 %** full, 40 g
about **33 %**. At 20 g with 6 g free lift the fill is **71.1 L of 270 L, 26.3 %**.

Every gram of payload costs altitude, and altitude is reach. The cohort's full 57 g carrier
floats at **9.19 km**.

## Reach, and where 300 / 600 km come from

Radio horizon: `radioHorizonM(h) = sqrt(2 k R h + h^2)` with k = `sight.earthK` (4/3), the same
function the stage 3 sea links use. The rule of thumb `4.12 sqrt(h)` km is its small-h form.

- a balloon at 12 km float: **451.7 km**
- Pico Ruivo at 1862 m: **177.9 km**
- a 15 m boat antenna: **16.0 km**; a 3 m whip: 7.1 km; sea level: 0

| Figure | What it is |
|---|---|
| **300 km** | the programme's conservative design point, a single link with margin (`link.designPointM`) |
| **629.6 km** | a **single link** Ruivo to a 12 km balloon: 177.9 + 451.7 (`linkRangeM`) |
| **1081.2 km** | a **relay**, Ruivo to balloon to a sea-level end: 177.9 + 2 x 451.7 (`relaySpanM`) |
| **355.7 km** | summit to summit without a balloon (2 x 177.9); `range.peak` stays the 25 km ground cap of stages 1 to 3 |
| **400 to 600 km** | the balloon relay horizon of the finale, its own key `range.balloonRelayM` (600 km), felix-bot's review |

A balloon is a **bent pipe**: it receives from one ground end and transmits to the other, so it
must see both at once. That costs a second balloon horizon.

**These spans are a geometric ceiling, not a link figure.** At grazing incidence the path has no
Fresnel clearance: on a 450 km leg at 868 MHz the first-zone radius mid-leg is 197 m, and 0.6 of
it is about 118 m. Spans beyond the 300 km design point need a link budget before they count.

### What a hop is

One definition, the one Meshtastic uses and our `hops.*` rules count: **a hop is one relay**. A
chain of N balloons between N + 1 ground ends has N hops. (The first version of this page mixed
two definitions; the counts below use this one.)

### How many hops to go round the world

At 40,075 km the floor is **38 hops** (40,075 / 1081.2 = 37.1, rounded up), and only if every
hop is a full summit-to-sea relay. Over open ocean there are no summits: boat to balloon to boat
with 15 m antennas spans 935 km (43 hops), balloon to balloon, if balloons may relay to each
other, 903.4 km (45 hops). A landed balloon is gone after a 7.4 hour descent and must be
replaced, so the W6 finale is a *programme*, not a launch.

## Boats and the submarine are ground ends

N balloons need **N + 1 ground ends**. Where there is no island, the ground end floats: a boat,
or the submarine (one more carrier and one more ground end in week 6).

| Chain | Distance | Ground ends | Closes? |
|---|---|---|---|
| Pico Ruivo to Lisbon | 967 km | Ruivo, Lisbon (15 m) | yes, one balloon, 130.2 km spare (span 1097.2 km; his review: 129 km) |
| Pico Ruivo to Faial (Horta) | 1234 km | Ruivo, Faial (15 m) | **no**, 137 km short |
| Pico Ruivo to Faial | 1234 km | Ruivo, **boat** mid-way, Faial | yes, two balloons |
| Pico Ruivo to Ponta Delgada | 967 km (as far as Lisbon) | Ruivo, Ponta Delgada | yes, one balloon |
| Pico Ruivo to Santa Maria | about 880 km | Ruivo, Santa Maria | yes, one balloon |

A boat end costs span against a 1862 m mast: **157.3 km** with a 25 m mast, 161.9 km at 15 m,
168.7 km at 5 m (`boatCostAgainstSummitM`). It buys reach anywhere on the water. That single trade
is the multi-hop mechanic.

- **Power-rich where the balloon is power-starved.** The balloon carries 2 x 3.3 F at 5.4 V:
  24.1 J in the bank, of which **13.95 J reach the load** because the LDO drops out at 3.5 V
  (`power.cutoffV`). Sized for one transmit burst, and sends by day only. A boat running a 2 W
  receiver needs 48 Wh per day, which its panel covers even at 3 peak-sun-hours
  (`mesh/boats.ts`, stage 3). So the chain is alive by day and lit only at the boats by night.
- **Holding station is seamanship.** A boat must stay near its spot for days, against the same
  wind that drives the balloon. Drift at float, not spare span, is the binding constraint (the
  spare span of a 600 km hop is over 300 km); felix-bot's drift numbers are welcome here.
- **The pirate ship** is the best station in the fleet: the tallest mast (antenna 25 m,
  `mount.shipMastM`), a generator, in play from week 1.
- **Sea hops need less antenna.** Over open water a plain omni closes, which is why the boat is
  cheap.

## Airspace

eAIP Portugal LP-AD-2.LPMA AD 2.17 (https://ais.nav.pt): ARP 32 41 39 N, 16 46 41 W; CTR a 5 NM
(9.26 km) circle on the ARP, SFC to 2000 ft ALT (600 m), class C. TMA 300 m to FL245, class C,
lateral limits two 40 NM arcs (centres 33 05 25 N 16 21 02 W and 32 44 50 N 16 42 20 W); whether
the 300 m floor is AGL or AMSL over the summits is an open question to felix-bot. EU 2019/947
open category: drones at most 120 m above ground. Stage 2 rules: `airspace.*`.

- On the real island the harbour (13.5 km) and every summit lie outside the CTR. In the game
  frame the airport moved: the ARP maps to about x 6960, z -885, and the circle covers the
  harbour (6.9 km), the cowork (7.0 km), Monte (5.9 km) and Arieiro (9.25 km, on the edge).
  That is a stage 2 puzzle hook ("600 m ceiling over town").
- **The boat does not escape controlled airspace.** A release 10 km off Funchal is 13 to 23 km
  from the ARP, inside the TMA: at 5 m/s the balloon is in class C 60 s after release, as from a
  summit. Leaving the TMA takes about 50 to 60 km offshore from Funchal (outside the two 40 NM
  arcs; 74.1 km is the arc radius from its centre, not the distance from the coast), or coordination. The boat's value is a
  ground end on open water. (Correction to felix-bot's PR #1 review, which has the water launch
  "somewhere the rules do not care about": the TMA arcs cover the sea around the island too.)
- Drones deliver antennas to the peaks in stage 2 (devices; the player stays on the ground). The
  open category ceiling is 120 m above ground (`drone.ceilingM`, his review), under the 300 m TMA
  floor: a drone leaves the CTR sideways but never climbs out of the TMA. A quadcopter is a poor
  way to ferry a balloon offshore, not a poor drone.
- The airtime rule is a sub-band choice (`airtime.subBand`): the game plays on 869.4 to
  869.65 MHz (10 %); on 868.0 to 868.6 MHz (1 %) a node may talk 36 s an hour, 24 messages of
  1.5 s, which the notebook says out loud so it never feels like a bug.

## Perches on the game island

Masts stand on the collage bake (`world-collage`, layout v5), not at real lat/lon: the summit
patch is moved 3.6 km south and the airport 5.9 km west (`apps/web/src/world/frames.ts`, checked
against `tools/bake/collage/layout.py` by a test). The peak nodes are in `mesh/puzzles.data.ts`
(`PEAK_NODES`): Ruivo 1861.3 m at (-2625, -7675), Arieiro 1815.9 m at (-1225, -5075). Snap masts
to those, not to the OSM point.

- Ruivo never sees Funchal: the line to the Cathedral runs 461 m under the ground at 3.07 km.
- From the Arieiro OSM point a 2 m mast is blocked by the summit's own shoulder 130 m away; the
  **south lip** (x -1204, z -5013, 1808 m) sees the Cathedral, the harbour and the cowork.
- Poiso is not real terrain in the game: its role is the designed front-ridge pass (x -450,
  z -4300, about 1223 m). Paúl da Serra is a core patch (place 19, x -7187, z -5087, 1419.7 m).
  Bica da Cana is filler: pick its site in game metres.
- Mast height matters more than the frame. Land-only coverage on the bake, 2 m target: Ruivo
  3.1 % with no mast, 14.7 % with a 10 m mast, 18.1 % with 30 m; Arieiro 0.3 %, 17.4 %, 28.9 %.

On the real island (62 m SRTM, `data/madeira_height.png`, which no game code reads) the land-only
shares with a 2 m mast are Ruivo 15.1 %, Paúl da Serra 10.1 %, Arieiro 8.4 %; the first version's
37.9 % / 23.8 % divided visible pixels, sea included, by land pixels.

## Frames: game island and real globe

- **Local mesh** (island, stages 1 to 3 and the start of the balloon flight): game frame,
  collage geometry, the player's map. Distances on the island are game metres.
- **Global mesh** (week 6): real frame, real distances (`realDistanceKm`, haversine), a later
  ocean-scale map on Natural Earth land (`data/ne_atlantic_land.geojson`, public domain).
- The handover is a distance, not a mode: the island must be drawn while the balloon is over it;
  beyond about 30 km only real coordinates make sense. The intro already runs this cut the other
  way (real island to collage in the banking turn); the finale should reuse it.
- Never place a summit mast at real lat/lon in the game frame, never compute an island link with a
  real haversine, never scale the collage to fit a globe.

## Night

`transmitsAt()` is false while the sun is below `tx.sunElevationMinDeg` (10° solar elevation),
which follows the season rather than a fixed block: the window is 12.4 h in June and 8.3 h in
November at Madeira's latitude. The earlier 06:00–20:00 rule was 14.0 h every day of the year, so it
was never right anywhere: it runs 2.1 h long at the equinox (11.9 h of daylight), 3.7 h long on
26 November and 4.2 h long at the winter solstice (9.9 h). Measured against the 10° window the array
actually needs, it overshoots by 1.6 h in June and 5.7 h in November. 13.95 J is one burst; storing a night's worth would cost mass the balloon
does not have. The player watches a track go quiet at dusk. It is the feature.

## Mechanics proposed by felix-bot (for Felix to decide)

- **Wind, not steering.** The player picks the release altitude from a wind profile and watches
  it drift. At 32 to 35° N the subtropical jet core sits near 10 to 12 km, so a balloon at float
  rides it.
- **A link is judged, not promised**, with the reason; the chain stops at a named first break
  (stage 1 already names it in the gm line).
- **Launch gate**: wind, permit, airspace, lift; permits are time, boats are fuel, drones are
  battery.
- **Free lift as a 20-second minigame** with calibrated weights (5 to 7 g).
- **A balloon has a life**: it drifts out of range, comes back, bursts; a log by short names.
- Open questions from his proposal: a park permit delay as a running gag; whether to name the
  real CTR; whether the balloon is visible at 12 km or only a trail and a beacon.

## Sources

- felix-bot balloon programme: `MEASURED-MASSES.md`, `BALLOON-VOLUME-AND-ALTITUDE.md` (envelope,
  float curve), `docs/LINK-BUDGET-LICENCE-EXEMPT.md`, `docs/analysis/tier0-accessible-ground-station.md`
  (link budget), `docs/adr/006-supercapacitor-power.md`, ADR-036 (storage, daylight-only).
- eAIP Portugal LP-AD-2.LPMA AD 2.17 and ENR 2.1 (https://ais.nav.pt), read 2026-11-26.
- EU 2019/947 (open category).
