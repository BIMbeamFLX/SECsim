# First hour: audit and cut plan

Round 26, 2026-11-26. Sections 1 to 6 are the audit of the old start (no code changed then);
build `feat/walkable-bay` at `076e2fb`. Section 7 is what round 26 built, measured the same way. Played in Chrome headless (`--headless=new`, throwaway profile,
`--disable-sync`) on Felix's Intel UHD iGPU (ANGLE D3D11, auto quality "low", 23 to 49 fps), own
vite on port 5297, stopped afterwards.

Method. The player was driven by a CDP script (`r26/audit/play.mjs`): intro started with
`?intro=1`, skipped to the handover (skip lands in the handover state), then the scooter was
steered along the shortest road route (`r26/audit/route.mjs`, OSM roads) with
`__secsim.scooter.drive`, on foot with W held and the camera turned to the next waypoint. The
match ran with the built-in perfect bot (`pingpong.autoplay`) for the lower bound; human players
were simulated against the real rally logic (`r26/audit/sim/run.ts`, 400 matches per cell).
Evidence: `r26/audit/out/*.jpg`, `r26/audit/out/results.json`, `r26/audit/out/run3-ride.log`,
`r26/audit/play2.log`.

Caveat. The autopilot is a worse driver than a person: it needed 11 route assists (a jump of a
few metres along the route when it circled at a corner) and 4 stuck recoveries. Times for a human
below are estimates from route length and scooter speed (16 m/s cap, 22 boost), marked "est.".

Side note. The user's request in this run ("the sender of the message at the beginning is yo:
yoyo you are in yo. come to madeira") is already in the build: `lines.ts:273` "New note from yo",
`lines.ts:280` "yoyo, you are in, yo. come to madeira.", `lines.ts:291` "Sender: yo. Seal:
genuine." (commit `bbf08cc`).

## 1 Timeline today (from the handover)

| # | Step | Start (est.) | Length | Distance | Attempts | What the player sees |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | Intro (for context) | -7:04 | 424 s timeline + minigame waits | — | 5 minigames, zine 37 to 44 s | Comic office, packing, gate, cabin, approach, pickup; 7 chapters |
| 1 | Handover | 0:00 | 5 s hint | — | — | On the scooter at Av. Santiago Menor (2200, 938), Gigi in the trailer. Gigi: "Your flat is down there. Mind the trailer." Hint "W A S D to ride" 5 s. Goal chip appears after ~3 s. Mesh chip "Bay channel: 0 of 4 on air … Next: an antenna from the crate in the cowork courtyard" is on screen from the first frame (`02-first-8s.jpg`). |
| 2 | Ride to your flat | 0:05 | autopilot 239 s; human est. 3.5 to 5 min | 2.43 km by road (2.20 km straight) | 4 stuck stops (trailer) | Beacon column 220 m over the flat, compass arrow in the chip, Gigi points from the trailer. Lines at 300 m ridden, 1300 m and 330 m to go; ~60 s of silence between the first two. Must stop below 1.2 m/s within 22 m. |
| 3 | Move-in beat | ~4:30 | 22.4 s (measured 23.8 s) | 0 | — | Guided camera: Gigi off, key toast, door, BrainOrb, Franchovy, Gigi "Stow your bag. The cowork is close." The player never leaves the scooter and never enters the flat. |
| 4 | Go to the cowork | ~5:00 | walk 96 s autopilot (human est. 75 s, 40 s sprint); ride never arrived | walk 288 m route (339 m walked); ride 435 m by road; 223 m straight | ride: arrival point is 47 m from the nearest rideable road | Chip says 223 m. The scooter with the empty trailer is the obvious choice and is the wrong one. |
| 5 | Pablo beat | ~6:30 | 18.7 s (measured 19.1 s) | 0 | — | Three Pablo lines. "E: play table tennis with Pablo" already shows during the beat. |
| 6 | Play a match | ~7:00 | perfect bot 58 s (7:0); humans 0.9 to 1.3 min per match | table 2 to 5 m from the arrival | see section 3 | Lobby: title, rules "First to 7, win by 2", three buttons Chill / Cohort / Demo Day, no recommendation. Space or a second E starts the remembered difficulty (Chill on a new game). |
| 7 | Chain ends | ~8:00 to ~10:00 | — | — | — | Story phase `done`. Goal chip falls back to "Nearby 2 · Coworking". No next goal. |
| 8 | Rest of the hour | ~10:00 to 60:00 | open | open | — | Only leads: the mesh chip (4 places: cathedral, market, Barreirinha, Monte at 586 m, 3 km up), "E · Mapsky's pitch" within 2.5 m of him, "E · Lock-in: your demo" within 3.5 m of the annex wall. Nothing points to Mapsky or the annex. |

Today the guided part of the first hour is 8 to 10 minutes long, of which about 5 to 6 minutes
are riding and walking (2.7 to 2.9 km). The remaining 50 minutes have no goal.

## 2 Problems, ranked

1. **Dead end after the match.** `OBJECTIVES` ends at `play-match`
   (`objectives/data.ts:81`); the director saves `done` and the chip shows only "Nearby". Lock-in,
   Mapsky and the mesh exist but nothing leads there. Biggest single cause of "tedious".
2. **Beating Pablo is not required, and not a test.** `onMatchEnd: () => story.complete('play-match')`
   (`game.ts:589`) ends the objective won or lost. A player who loses 0:7 moves on without the
   reward; a player who wins on Chill wins against a sleepy Pablo (see 3).
3. **Long ride first.** 2.43 km with a trailer through Old Town lanes before anything happens;
   4 stuck stops in the autopilot run at (1872, 935) slope off the road at the first junction,
   (373, 894) and (145, 909) Old Town lanes 130 m before the flat. At (1872, 935) reversing did not
   free the scooter for 25 s (run 1); the HUD offered "Stuck? S + steer: back out · G: unhitch
   trailer", and unhitching would leave Gigi in the trailer behind.
4. **Two goals on screen from the first frame.** The mesh chip ("Next: an antenna from the crate
   in the cowork courtyard") sits under "Ride to your flat" during the whole ride and in the
   move-in shot. The compact HUD quiet time (`STORY.handoverQuietS` 6 s) does not cover it.
5. **Cowork goal is off the road.** The cowork arrival point is 47 m from the nearest rideable
   road segment. A rider follows the chip, stops at the kerb 40 to 50 m short and does not reach
   the 18 m radius; the scooter autopilot circled there until stopped. The chip distance
   (straight line 223 m) also hides that the ride is 435 m.
6. **Lobby asks a question the newcomer cannot answer.** Three difficulties, "Demo Day" is
   unwinnable for 97 % of mouse players; no "recommended" mark; the rule line says first to 7.
7. **Move-in is a cutscene without a verb.** "Stow your bag" has no action; the player never gets
   off the scooter. 22 s passive.
8. **Week order leaks.** Mapsky's week 2 talk "X Marks the Money" is offered right after the week 1
   pitch (`talks/engine.ts:214`, no week gate). The lock-in (Friday's Demo Day room) opens on day 0
   and rolls the clock to Friday.
9. **Silence on the ride.** Ride lines are spaced by distance; the stretch from 300 m ridden to
   1300 m to go is about 60 s without a word or a hint.
10. **Resume gaps.** Only `go-to-cowork` and `play-match` resume after a reload
    (`STORY.resumable`); a reload during the ride lands at the cowork (the flat and flatmates are
    skipped for good). A reload after `done` has no goal at all.
11. **Pre-existing shader error** (not first-hour design, seen in every run): `buildings-appear`
    fragment shader fails to compile, "'normalMap' : undeclared identifier" at line 1791
    (`secMapN = texture2D(normalMap, puv)`), on Intel UHD D3D11.

### Moments without a clear next step

- First 3 s after the handover: no goal chip yet, but the mesh chip with a different goal.
- Move-in end: "Stow your bag" (nothing to stow), then the chip says 223 m to a place the scooter
  cannot reach.
- During the Pablo beat: the E prompt invites a match before Pablo has asked.
- The lobby: three difficulties, no default explained.
- After the result card: "Space · Rematch / E · Back to the island", then nothing.
- After any reload with `done` stored.

### Dead ends

- Story chain `done` after the match (permanent).
- Scooter wedged at (1872, 935) with the trailer (reverse did not free it in 25 s).
- Cowork arrival not reachable by scooter on the road.
- Losing the match: objective ends anyway, no reward, no hint that a win gives one.

### Where a player can wander off

- The whole bay: the world is 4.7 km × 6.0 km (28 km²), open in every direction except the shore.
- Only one soft block exists: Gigi's line "Funchal is the other way." once inside a 45 m circle
  90 m behind the start (`handover.ts:32`). It does not stop or turn the player.
- No leash, no route line, no respawn near the goal. Labels stay hidden until 60 m from the start.
- Monte (cable car station 586 m, 3 km up the hill) and the Lido (1.8 km west) are open from
  minute one; the mesh brief points to Monte as one of the four First Light places.

## 3 Table tennis against Pablo today

Rules (`minigames/pingpong/logic.ts`): first to 7, win by 2, two serves each, one each from deuce.
Paddle half width 0.2 m, player paddle 4.4 m/s on keys, ×1.6 with the mouse. Ball 3.0 m/s serve,
3.4 m/s base, +5 % per hit, cap 6.4 m/s. Pablo's profiles:

| Difficulty | Speed m/s | Reaction s | Error m | Aim spread | Out chance |
| --- | --- | --- | --- | --- | --- |
| Chill | 1.7 | 0.30 | 0.18 | 0.35 | 12 % |
| Cohort | 2.3 | 0.20 | 0.14 | 0.50 | 8 % |
| Demo Day | 3.0 | 0.12 | 0.09 | 0.75 | 5 % |

Win condition of the objective: any finished match (won or lost). Reward (Meshtastic radio): the
first win only.

Simulated humans (reaction, read error, aim jitter): novice on keys 0.35 s / 0.16 m, average on
keys 0.27 s / 0.11 m, average with mouse 0.25 s / 0.09 m, good with mouse 0.20 s / 0.06 m.

| First to 7 | novice keys | average keys | average mouse | good mouse | minutes per match |
| --- | --- | --- | --- | --- | --- |
| Chill | 45 % | 80 % | 95 % | 100 % | 0.9 to 1.0 |
| Cohort | 8 % | 32 % | 59 % | 99 % | 1.0 to 1.3 |
| Demo Day | 0 % | 0 % | 3 % | 43 % | 0.8 to 2.4 |

Today: an average player wins on Chill in 1.25 attempts (about 1.5 min with lobby and result
card), a novice in about 2.2 attempts (about 2.5 min). Chill is "totally easy" for anyone with a
mouse (95 %, typical score 7:3); Cohort is a wall for keyboard players (8 to 32 %). Nobody is
forced to win at all.

## 4 Cut plan

### 4.1 Target first hour

Guided from the handover to the first Bitcoin "aha" in the lock-in in about 20 minutes, with at
most about 1.2 km on the scooter and 0.3 km on foot before the taxi exists; then a chosen
next step every time something ends.

| Min (target) | Step | Own travel | Change |
| --- | --- | --- | --- |
| 0:00 to 1:15 | Ride to the flat | ≤ 0.8 km, wide roads only | Move the handover spawn west, about 0.7 to 0.8 km by road before the flat (spawn hint in `handover.ts:16`), routed around the three stuck spots. Gigi: two lines, not three. |
| 1:15 to 1:30 | Move-in | 0 | Beat cut to ~12 s: key line, BrainOrb, Gigi. Space skips. Franchovy's line moves to the cowork (he cooks there). |
| 1:30 to 2:30 | Walk to the cowork with Gigi | ≤ 0.3 km on foot | Gigi walks ahead as the guide ("Follow me. I know a shortcut. It's on a map you don't have."); the scooter stays at the flat, the trailer is unhitched there. |
| 2:30 to 2:45 | Pablo | 0 | Two lines, then Pablo asks; no E prompt before he asks. |
| 2:45 to ~6:00 | One fair match | 0 | See 4.3. Must be won. |
| ~6:00 to 6:30 | Reward + taxi | 0 | Radio toast; Pablo: "Winners take taxis." First ride unlocked. |
| 6:30 to ~10:00 | Mapsky's pitch (W1) | ~20 m | Next goal chip: "Hear Mapsky's pitch". Satire, 8 slides, skippable. |
| ~10:00 to ~30:00 | W1 lock-in "Proof of Coffee" | ~15 m | Next goal chip: "Lock in: your demo". The words get explained here (section 5). |
| ~30:00 to 60:00 | Free, with a suggestion list | taxi or scooter | Chip never empty: "Free time · Tab: ideas" (rematch Pablo, First Light antenna, Barreirinha by taxi, Monte). |

Today vs target, before the first match: about 7 min and 2.7 to 2.9 km, vs about 2:45 min and
1.1 km. Guided share of the hour: 8 to 10 min today, about 30 min target.

[F] Felix decides whether the lock-in (Friday's Demo Day room) belongs in the first hour, or
whether the first hour stays on day 0 with the pitch and a first antenna, and the lock-in waits
for "Thursday". The order flat, then cowork stays (fixed opening).

### 4.2 Merge or drop

- Merge "Go to the cowork" into a guided walk behind Gigi (no free 223 m goal, no scooter).
- Drop the third ride line ("Slow down …"); replace by an auto-brake hint "Space: brake" at 40 m.
- Drop the trailer from the ride if the three stuck spots cannot be fixed; Gigi then rides
  pillion (one less physics body in Old Town lanes). [F]
- Drop the difficulty choice from the story match (picker only after the first win).
- Hide the mesh chip until the radio is won (the radio is the mesh tool). Hook only: the mesh is
  round 14's package.
- Gate Mapsky's money talk to week 2.

### 4.3 Pablo: one won game, fair but not trivial

Story match ("Welcome match"), separate from Chill / Cohort / Demo Day:

- First to 3, win by 2 (Felix, 2026-11-27; round 26 built first to 5). Player serves first.
  Ball and paddle rules unchanged.
- Pablo profile `welcome`: speed 2.0 m/s, reaction 0.25 s, error 0.17 m, aim spread 0.45, out
  chance 11 % (round 26 to 5: error 0.16 m, out 10 %; to 3 with those numbers an average
  player on keys won only 59 %).
- Simulated to 3 (400 matches per cell): novice keys 38 %, average keys 67 %, average mouse
  82 % win; about 0.5 min per match. Coffee hand: novice 48 %, average keys 76 %.
- Only a win completes `play-match` (`game.ts:589` passes `won`).
- After a loss: Pablo rematch line, the next serve at once (no lobby).
- After the second loss: Pablo plays Chill numbers ("Coffee hand. Fair is fair."). Novice win
  chance rises to 47 %.
- After the third loss: BrainOrb's agent LGTM "takes over" and wins it ugly; the objective
  completes, the radio comes with the note "LGTM won it. LGTM says it is yours. LGTM is often
  wrong." This is the skip that the "learning is optional" rule asks for.
- Expected time to the win: average player 1.3 attempts, about 1.2 min; novice at most 3
  attempts, about 2.5 min.
- How-to card before the first serve (round 25 builds the cards; hook only).

### 4.4 Guardrails

1. **The next step is always in the chip.** The chain never ends in `done`; after the last story
   objective the chip shows "Free time · Tab: ideas". Every story beat ends with the next goal
   set in the same frame.
2. **One goal at a time.** Other chips (mesh, talks) hide while a story objective runs.
3. **Soft blocks with a funny line.** Each first-hour objective gets a leash: when the distance
   to the goal grows 250 m beyond the distance at the start of the objective, a line from the
   current companion and a gentle turn: Gigi "That's the airport. You just came from there.",
   "Funchal is the other way." (exists), a phone note from BrainOrb "My agents say you are lost.
   My agents are usually lost too." No wall, no stop.
4. **Auto-turn of the camera.** When the leash line plays and the player has not moved the mouse
   for 2 s, the follow camera eases its yaw towards the goal over 0.8 s. Never during look input.
5. **Respawn near the goal.** Beyond 600 m over the leash, or after the scooter is stuck for
   6 s (speed < 0.5 m/s with throttle), or in the water: "Lost? R: back on track" puts the player
   (and the scooter) on the road 60 m before the goal, facing it. Key R is taken by the mesh
   (`mesh/index.ts:807`); use Backspace or a free letter instead.
6. **Reach where the player stops.** Goals that a rider approaches sit on the road (cowork: move
   the arrival point to the street door, within 10 m of a rideable road), and the reach test
   accepts the scooter's stop at the kerb.
7. **No prompts before the story asks.** The E prompt at the table waits for Pablo's last line.
8. **Silence cap on rides.** A line or a hint at least every 30 s of riding (Gigi, radio, chip).
9. **Resume everywhere.** Every first-hour objective resumes after a reload at its own start
   point; `done` resumes into "Free time".

Round 21 builds navigation and the route arrow; these guardrails only hook into it.

### 4.5 Taxi

Purpose: cross the bay in seconds between places you know; the scooter stays the tool for
missions, cargo and short trips.

- **Look.** Stylised Funchal taxi: yellow body, one blue band along the sides (as Funchal's real
  taxis), white roof box "TAXI", no logo, no company name, plate with an invented text. Base:
  the CC0 Quaternius taxi already in the asset pipeline (`docs/ASSETS.md:265`,
  `vehicles_taxi`), repainted, or built in code. Driver: an invented local, working name
  "Senhor Tó", cap and sunglasses, no likeness.
- **Calling.** Three ways: key P ("phone a taxi"; P is free, checked against all `Key*` codes),
  the phone menu, or E at one of the 12 mapped taxi ranks (OSM taxi POIs, the traffic layer
  already parks 3 to 5 taxis at each). On P the taxi drives in from the nearest rank for 8 to 15
  s on the real road (pickup only on rideable roads; inside a lane: "Walk to the street. Taxis
  don't do stairs.").
- **Destination.** A short list: the current goal on top (highlighted), then places the player
  knows (visited or named by the story) from `locations.json`, then "Home" (the flat). Unknown
  places are not listed. Mission spots off the road are not destinations.
- **Ride.** 2 to 3 s chase shot leaving, a cut, 2 s arriving at the destination's road point;
  one driver line on the way; Space skips straight to the arrival. The game clock moves by the
  real driving time.
- **Arrival.** At the arrival point of the goal (the same point the objective tests), facing it.
- **First ride free and funny.** Pablo pays: "The cohort pays. In theory." Driver on the first
  ride: "First ride is free. The second one too, if you explain Bitcoin in one sentence. Nobody
  ever managed."
- **Balance.** Costs time: the wait (8 to 15 s) and 15 game minutes per ride. No cargo: the
  driver refuses antennas, crates and the trailer ("No antennas. Last time the radio talked
  back."). No taxi during timed or carry missions. Destinations only on the road network, so
  peaks, levadas and Monte's gardens stay scooter (and foot) country. For trips under about
  700 m the scooter is faster. After week 1, rides cost in-game sats (the simulated wallet).
- **Hooks.** One new module `src/taxi/` with data in `taxi/data.ts`; in `game.ts` only marked
  `// flow hook` lines (update, prompt, key). No change to round 21's navigation files.

## 5 Words in the intro that move to week 1

Rule (Felix, 2026-11-26): the intro may show and use the words as pictures and jokes; the
explanation comes in week 1. Each row says what the intro keeps and where week 1 explains it.

| Where (key, `cinematic/script/lines.ts`) | Text today | Term | Intro keeps | Explained in week 1 at |
| --- | --- | --- | --- | --- |
| `office.s08b.cap` (l.293) | "npub: a public key. A seal anyone can check." | npub, public key | Drop the caption; keep "Sender: yo. Seal: genuine." | Lock-in KEY wall ("Who ordered the coffee?") and learning moment 1 (forged note) |
| `office.s09c.cap` (l.350) | "No name. Just a seal. Who sent it?" | seal | Keep (question, not a definition) | — |
| `cabin.s11b.metoo` (l.451) | "Unknown npub? Me too." | npub | Keep as a joke without definition | — |
| `cabin.s11.safety` (l.433) | "… secure your own seed phrase …" | seed phrase | Keep as a joke | Lock-in drawer / fridge seed gag (GAME-DESIGN §3.6) |
| `zine.z4.text` / `zine.z4.answer` (l.511, 517) | "Halloween 2008: Bitcoin. Nine pages …" / "Don't trust the author. Verify the math." | Bitcoin, verify | Keep the story | — |
| `zine.z4.margin` (l.520) | "sats: bitcoin's small change" | sats | Drop the margin note; "Can I clap in sats?" stays a joke | First coffee payment (lock-in COINS / Brew "Paid") or the Barreirinha tab |
| `zine.z5.rule` (l.529) | "Your name is a key. Relays only pass notes on." | key as name, relay | Shorten to "2020: Nostr. Same trick, for voices." | W1 names it in one line; W2 teaches relays (GAME-DESIGN §6) [F] |
| `zine.z5.small` (l.535) | "Notes and Other Stuff Transmitted by Relays" | Nostr, relay | Drop | W2 relay moment ("Banned from the Lido Relay") |
| `zine.z5.colours` (l.532) | "orange = money · purple = voices" | — | Keep (a picture) | — |
| `cabin.s13.fixed` (l.574) | "Twenty-one million. Ever. Nobody can print more." | supply cap | Keep "21,000,000 · EVER" tin and the pizza line; drop the explaining sentence | Lock-in COINS wall ("Bank rules", money nobody can reprint) |
| `mg3.pre.habit` (l.589) | "Old habit. Timechain." | Timechain | Keep (the gag) | Lock-in LEDGER wall ("The corrected page") |
| `mg3.pre.ledger` (l.593) | "Each biscuit is a page of payments." | ledger, block | Drop | Lock-in LEDGER wall |
| `mg3.label` / `mg3.sfx.first` (l.600, 609) | "TIMECHAIN", "TICK. TOCK. NEXT BLOCK." | Timechain, block | Keep as labels | — |
| `mg3.result.say` (l.642) | "That's Bitcoin. Each block sits on the last, and everyone keeps a copy." | block, copies | Replace by a question ("Why did his tower fall?") | Lock-in LEDGER wall, learned line "change an old page and the next one stops matching" (`lockin/rooms/w1.ts:419`) |
| `cabin.s14a.ring` (l.653) | "RING = your secret key. Keep it." | secret key | Drop the label; keep the ring prop and "Not your keys, not your cookies." | Lock-in KEY wall; flat key toast "Self-custody starts at home." (`objectives/data.ts:199`) |
| `cabin.s14a.seal` (l.656) | "SEAL = your npub. Show it." | npub | Drop the label | Lock-in KEY wall |
| `mg4.route.relay` (l.692) | "RELAY" tags | relay | Keep the tag as a picture | W2 |
| `mg4.route.broken` (l.708) | "seal broken" | signature check | Keep (a picture) | Lock-in KEY wall |
| `mg4.result.say` (l.723) | "That's Nostr. Same kind of key as Bitcoin, for words." | Nostr, key | Replace by "Delivered anyway." (keeps `mg4.result.cap`) | W1 one line, W2 in full [F] |
| `cabin.s14.upright` (l.731) | "Please return your Timechain to the upright position." | — | Keep (joke) | — |
| `arrival.s22.node` (l.839) | "node · 87 % synced" | node | Keep (joke) | Lock-in reward "bitcoin-node" collectible text |
| `arrival.s26b.same` (l.934) | "Same seal. No name." | seal | Keep | — |

Count: 10 explaining texts move or go (`office.s08b.cap`, `zine.z4.margin`, `zine.z5.rule`
second sentence, `zine.z5.small`, `cabin.s13.fixed`, `mg3.pre.ledger`, `mg3.result.say`,
`cabin.s14a.ring`, `cabin.s14a.seal`, `mg4.result.say`); jokes and labels stay.

Conflict to settle [F]: Felix wants every word explained in week 1; GAME-DESIGN §6 puts Nostr,
relays and zaps in week 2. Proposal: week 1 names Nostr and relay in one everyday line each
(lock-in captain's line "bring your key. And a relay." already does, `w1.ts:427`), week 2 teaches.

## 6 Open points for Felix

1. [F] Lock-in in the first hour, or day 0 ends with the pitch and a first antenna?
2. [F] Trailer on the first ride, or Gigi pillion?
3. [F] Week 1 or week 2 for Nostr and relays.
4. [F] Taxi driver name and the price after week 1 (time only, or in-game sats).
5. [F] LGTM taking over after three lost matches: funny enough, or too easy?

## 7 Built in round 26 (2026-11-27, branch `r26/short-start`)

Felix's go-ahead (2026-11-27): build the whole plan. What changed, and the new first hour played
the same way as the audit (headless Chrome, own vite on 5298, autopilot on the shortest road
route; scripts in the round's scratch folder `r26/play/`).

| Step | Before (audit) | After (measured) | Change |
| --- | --- | --- | --- |
| Ride to the flat | 2.43 km road, 239 s autopilot, est. 3.5 to 5 min | 0.82 km road (0.65 km ridden by the autopilot), 100 s autopilot, est. 1:20 to 1:45 | Spawn on Avenida do Mar (612, 1118), seafront, no Old Town stuck spots |
| Move-in | 23.8 s, still on the scooter | 14.7 s, on foot, Space skips | Franchovy's line out; the scooter stays parked |
| To the cowork | 288 m walk or a ride that never arrives | 7.9 s taxi (P, goal on top, Space skips the cut); walking stays possible | First taxi ride, Gigi pays |
| Pablo | 19.1 s, table prompt before he asks | 9.0 s, no table prompt or E during the beat | Two lines, ends on the ask |
| Handover to the table | about 6:20 measured, 2.7 to 2.9 km | 2:12 measured, 0.65 km own travel (0.82 km route) | |
| Match | first to 7, any result counts, lobby with three levels | first to 3, win by 2 (Felix 2026-11-27; built first to 5), must be won, no lobby | Welcome profile, coffee hand after 2 losses, LGTM after 3 |
| After the match | chain ends, "Nearby" only | won beat 9 s, pitch, lock-in, free time; the chip never empties | Taxi unlocked toast |

Welcome match, simulated against the real rally logic (300 matches per cell):

| Pablo | novice keys | average keys | average mouse | good mouse | min per match |
| --- | --- | --- | --- | --- | --- |
| Welcome | 30 % | 67 % | 82 % | 99 % | 0.7 to 0.8 |
| Coffee hand (after 2 losses) | 49 % | 78 % | 91 % | 100 % | 0.6 to 0.7 |

Felix (2026-11-27): the welcome match is played to 3. Re-simulated to 3, win by 2, 400 matches
per cell, with Pablo's error raised to 0.17 m and his out chance to 11 %:

| Pablo (to 3) | novice keys | average keys | average mouse | min per match |
| --- | --- | --- | --- | --- |
| Welcome | 38 % | 67 % | 82 % | 0.5 |
| Coffee hand (after 2 losses) | 48 % | 76 % | 85 % | 0.45 |

A novice wins within three matches 75 % of the time; LGTM takes the fourth. Expected time at the
table: average player about 1.2 min, novice at most about 3 min.

Checked in the run: the mesh chip, feed and prompt stay hidden until the radio is won; the taxi
refuses before the flat ("locked") and on the scooter; the welcome match starts without the
lobby; three losses lead to LGTM, who wins 5:0; the pitch ends `hear-pitch`; the lock-in's walls
add five "Word ·" lines (npub, Nostr, Timechain, 21 million, sats); free time offers a taxi home.
Guard phase: 1.1 km off course Gigi says the airport line and the prompt offers "Lost? Backspace:
back on track"; Backspace puts the scooter 60 m before the flat.

Autopilot caveat as in section 1: 6 route assists and 2 stuck recoveries on the ride (the
start after the steering calibration with the trailer, and circling at the flat's kerb); a
person needs none of them on the seafront.

Open for Felix: the five questions of section 6 stand; answers built as proposals are marked
[F] in the code (lock-in in the first hour, driver name "Senhor Tó", LGTM after three losses).
