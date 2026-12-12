# Mesh gameplay

![The First Light radio network spanning the bay in the development build](img/readme/mesh.jpg)

Status: merged design, round 14, 2026-11-26. The first playable slice "First Light" is built in
`apps/web/src/mesh/` on branch `r14/mesh` (from `feat/walkable-bay` at `b690179`). Sections 1
to 14 are the design; section 15 says what was built and where it differs; section 16 is the
contract for felix-bot.

Spine: the **toy** design (one gesture, live preview, the answer stands in the world).
Grafted: structure from the **site survey** design (holes, par, solvability test, two data
files) and voice from the **landlord** design (hosts, channel feed, the grandmother, the grey
gentlemen).

**Every physical number in this file is a placeholder** chosen for play feel. None is measured.
felix-bot corrects them later in `docs/MESH-REALITY.md` (branch `feat/mesh-reality`) by editing
one data file. The game itself never disclaims anything.

Section 14 is internal: week 6 is secret from players. This file is a design document in a
private repository; nothing of section 14 appears in `apps/web/src/mesh/` (a test checks it).

---

## 1 Pitch

You are the cohort's antenna courier. You carry one orange antenna, hold a key, and strings
reach out from it to every radio that could hear it. Walk three metres to the roof edge and a
red string that died on a hill turns orange. Let go: thunk, a ring rolls over the roofs, every
string snaps in with a plucked note, and whoever owns that balcony says their first line on the
island channel.

Three rules of the design:

1. **The answer is in the world.** A failed string is drawn up to the thing in its way and ends
   in a small sign right there: "Hill." The player learns line of sight by looking at where the
   line broke.
2. **Preview is the game.** Finding the spot where red turns orange is puzzle and reward in one
   motion. Missions only add a reason to do it somewhere new.
3. **Failure leaves a thing, not a message.** A node in a courtyard becomes the courtyard's
   private net. A stolen node becomes the best node in town. Nothing is ever lost or reset.

On top sits a light structure: each district, ridge and coast stretch is a **hole** with a
gateway, a few places to bring on air, a crate and a par. Several solutions are valid. Over par
still completes. And every node has a **landlord**: the network is a group chat that grows one
weirdo at a time.

The antennas reach their places in four escalating ways (Felix, 2026-11-26): scooter and
trailer, then drones to the peaks, then boat and pirate ship, then stage 4 (section 14).

---

## 2 The 30-second loop

| Second | Player | Game |
| --- | --- | --- |
| 0 | `E` at the crate: take an antenna | Antenna on the back, wobbling. Crate count drops. Rattle |
| 3 | Walks to a spot, holds `Q` | Ghost antenna at the feet. Preview strings to the nearest nodes: solid orange, dashed yellow, or red and cut short at the obstacle with a sign. Static clears into a tone as the best string improves |
| 10 | Shuffles to the edge, taps `R` for a mast section | Red clears the ridge, turns orange, the tone rises |
| 15 | Releases `Q` | Thunk. Ping ring. Each string snaps in with a pluck (long = low). The network plays back as an arpeggio. Chip ticks: "Bay channel: 2 of 4 on air" |
| 18 | Reads one line | The host's first message in the feed: `Avó Lurdes, via 2: "Forty years, no battery, no update."` |
| 22 | Presses `B` | A "gm" dot runs along the strings, one tick per hop. "gm reached 5 of 6 nodes." |
| 30 | Sees the one dark node | Goes there. The goal was set by the player |

A node that links to nothing is not an error. It stays, glows grey and says "Alone. Listening
to the wall." `X` picks it up again.

---

## 3 Controls and feedback

### Keys (desktop; touch later, one radial button)

Checked against the code on 2026-11-26: taken are `E`/`F` (interact), `T` (talk), `G`
(trailer), `L`, `C`, `H`, `N`, `Esc`; `M` and `Tab` only inside minigames and the lock-in.
`Q`, `R`, `X`, `B` are free.

| Key | Action |
| --- | --- |
| `E` | Take an antenna at a crate; ask a host ("May I use your roof?") |
| `Q` hold | Aim. Ghost and preview strings. Release plants. `Esc` cancels. With empty hands: survey from where you stand (strings only, nothing planted) |
| `R` | While aiming: mast sections 0 to 3. At a planted node: turn it the right way up |
| `X` hold 1 s | Pick a node up. Always allowed |
| `B` | Broadcast "gm" from the nearest node |
| `Tab` | Survey card: the hole, par, targets, last why-not, Builder notebook |

All mesh keys are read inside `apps/web/src/mesh/`, only on foot, never while a minigame, the
lock-in or a cinematic is active. On the scooter `Q` does nothing: stop, hop off, plant.

### Sees

- **Strings.** Three states only: solid orange (good), dashed yellow that flickers (shaky),
  none. Depth-tested like place labels. No numbers unless the notebook toggle is on.
- **Why-not sign.** At the exact break point: one icon, at most three words. "Hill.", "That
  roof.", "Too far.", "Too low.", "Upside down.". One sentence follows in the feed.
- **Ping ring.** One ring scaled out over the terrain on every plant and every `B`.
- **Coverage glow.** A soft orange disc under each connected node. Visual only. A true
  viewshed tint comes later, time-sliced into one small texture.
- **Perches.** Small orange brackets: a balcony rail, a roof with a stair, a tower gallery, a
  viewpoint railing. A perch belongs to a host. Open ground works too, at stake height.
- **Nodes.** One instanced mesh from the existing `cowork-tech/lora_antenna` build. Blinks once
  per packet. Hangs when upside down.
- **Chip.** One HUD chip: "Bay channel: 2 of 4 on air · 5 nodes · par 6", with the next step
  under it. A click on the chip opens the survey card.
- **Channel feed.** Three fading lines in the notice slot. Sender and hop count on every line.
  This is where jokes land.

### Hears (WebAudio synth, same approach and mute key as `minigames/audio.ts`)

- Aim: static that clears into a tone.
- Plant: wooden thunk, short metallic ring.
- String: a pluck on a pentatonic scale, pitch by length. Any network sounds fine.
- Arpeggio: connected nodes in hop order, 60 ms apart, capped at 12 notes, shortened after the
  third plant in a minute.
- Fail: a rubber-band boing. Never a buzzer. Four variants.
- Packet: a tick per hop, a small bell on arrival.

### Reads: "why not" in everyday words

One sentence, naming the obstacle and the cheapest fix. Blocker names come from data where
present (building `name`, else the nearest place).

| Cause | Sign | Sentence |
| --- | --- | --- |
| `hill` | Hill. | "There is a hill in the way. Radio is polite. It does not go through hills. Try higher." |
| `roof` | That roof. | "It can see the neighbour's wall very clearly. Only the wall." |
| `far` | Too far. | "Too far for a balcony antenna. Put one friend in between." |
| `skim` | (shaky, no sign) | "It just about sees over the ridge. Like you at a concert." |
| `low` | Too low. | "It hears the bakery. Only the bakery." |
| `flipped` | Upside down. | "The antenna points at the floor. The floor has nothing to say." |
| `hops` | (packet puff) | "Three friends have passed this note along. The fourth refuses." |
| `power` (stage 2) | No power. | "Flat battery. It had a lot to say and no lunch." |
| `cloud` (stage 2, pilot view) | Cloud. | "The cloud is sitting on it today. The cloud does not care." |
| `ship` (stage 3) | Ship. | "A cruise ship parked in your link. It leaves at 18:00. Probably." |

---

## 4 Rule set in everyday words

1. **Radios must see each other.** A straight line from antenna tip to antenna tip. Hills and
   houses block it.
2. **The line needs elbow room.** A line that only just scrapes a ridge is shaky. (Notebook:
   Fresnel zone.)
3. **Height is might.** A node counts from where its antenna tip is. Roof beats balcony,
   balcony beats street, peak beats everything. A mast section buys height.
4. **Far is weak.** Every mount has a reach, and a link is as long as its weaker end allows.
5. **Messages hop, with a budget.** A node passes on what it hears, a fixed number of times.
   Fewer, higher hops beat many low ones.
6. **A node needs power.** A socket from a host, or a panel that wants sun. From stage 2.
7. **Do not all talk at once.** A node that relays for too many neighbours gets hoarse. From
   stage 3, lightly: it nudges from one mega-hub to a real mesh.
8. **One way out is no way out.** A network that dies when one node dies is not finished.
9. **A node is a peer wherever it is.** On a scooter, a goat or a ship it stays the same peer
   while its links change. The bridge from week 4 to week 5.
10. **Wet forest eats signal.** A line through laurel forest counts as longer. Off in stage 1.

Design bets that felix-bot must confirm, each one flag in the data file:

- The cloud belt blocks the pilot's view of the drone and the sun on solar nodes, not the radio.
- Over open sea a link carries further than through a town.
- Houses block fully; forest only weakens.

---

## 5 The one data file

`apps/web/src/mesh/rules.data.ts` is the only place a physical number or rule switch may live.

```ts
type Confidence = 'placeholder' | 'rule-of-thumb' | 'felix-bot' | 'measured';
interface Rule<T> {
  value: T; unit: string;
  source: string;   // for felix-bot and these docs; never shown
  basis: string;    // player words, the notebook's Source column ("game tuning", "Meshtastic default")
  confidence: Confidence;
  stage: 1 | 2 | 3; // the notebook shows a rule from this delivery stage on
  note?: string;
}
```

Code reads `value` only. A vitest asserts every entry has a non-empty `source` and `basis`, and
that no other file under `mesh/` holds a bare radio distance or height. The Builder notebook
prints value, unit, basis and confidence straight from this file, so it cannot drift; it lists
only the rules of the stages the player has reached (`STAGE_NOW`).

Level numbers (par, crate size, perches, targets) are **not** physics and live in
`puzzles.data.ts`. felix-bot never touches level design; level design never touches physics.
A solvability test recomputes every hole against the rules and fails by hole name.

| Key | Placeholder | Unit | Source, confidence |
| --- | --- | --- | --- |
| `band.label` | "868 MHz (EU)" | text | balloon-fresh brief; felix-bot to confirm |
| `band.frequencyMHz` | 868 | MHz | same; used only by the clearance formula |
| `preset.label` | "long and slow" | text | everyday name; real preset names only in the notebook |
| `range.street` | 500 | m | game feel, placeholder |
| `range.balcony` | 1200 | m | game feel, placeholder |
| `range.roof` | 4000 | m | game feel, placeholder |
| `range.peak` | 25000 | m | game cap of stages 1 to 3, kept by felix-bot (geometry allows 355.7 km summit to summit); the balloon relay horizon is the stage 4 key `range.balloonRelayM` |
| `range.sea` | 15000 | m | game feel, placeholder; stage 3 |
| `range.shakyFrom` | 0.8 | share of range | game feel, placeholder |
| `range.weakerEndRules` | true | flag | game rule: link reach = the smaller of both ends |
| `mount.handM` | 1.5 | m | game feel |
| `mount.stakeM` | 2 | m | game feel |
| `mount.mastSectionM` | 2 | m | game feel |
| `mount.maxSections` | 3 | count | game feel |
| `mount.scooterM` | 2.5 | m | game feel; stage 1b |
| `mount.shipMastM` | 25 | m | felix-bot PR #3 figure, below the ship model's truck; stage 3 |
| `sight.sampleStepM` | 8 | m | fact of our data: bay grid cell is 8.0 m (`meta.json`) |
| `sight.clearanceMode` | "fresnel" | "fresnel" or "constant" | design choice |
| `sight.fresnelShare` | 0.6 | share of first zone | radio rule of thumb, from memory; felix-bot to confirm |
| `sight.fresnelFormula` | r = 17.32 · sqrt(d1 · d2 / (f · D)) | m, with d in km, f in GHz | textbook form, from memory; felix-bot to confirm |
| `sight.clearanceConstM` | 6 | m | fallback for mode "constant", placeholder |
| `sight.earthBulge` | off | flag | simplification; felix-bot decides (sea stage) |
| `sight.earthK` | 4/3 | factor | standard atmosphere factor, confirmed by felix-bot |
| `loss.buildingsBlock` | true | flag | simplification |
| `loss.forestFactor` | 1 (off) | x path length in forest | placeholder; 1.5 proposed for stage 2 |
| `loss.cloudRadioPenalty` | 0 | share | design bet, placeholder |
| `hops.budget` | 3 | hops | Meshtastic default, from memory, to confirm |
| `hops.max` | 7 | hops | Meshtastic maximum, from memory, to confirm |
| `airtime.dutyCyclePct` | 10 | % | 869.4 to 869.65 MHz (`airtime.subBand`), felix-bot; 1 % for 868.0 to 868.6 MHz is `airtime.busyBandPct` |
| `airtime.hoarseAtLinks` | 8 | links | invented, placeholder |
| `airtime.messageS` | 1.5 | s | invented, placeholder |
| `power.batteryH` | 24 | h | invented, placeholder |
| `power.solarMinSunH` | 3 | h per day | felix-bot PR #3 winter figure |
| `cloud.baseM`, `cloud.topM` | 800, 1600 | m | our world (collage v5), not physics |
| `drone.payloadNodes` | 1 | count | game feel |
| `drone.flightS` | 180 | s | game feel |
| `drone.controlNeedsMesh` | true | flag | game rule, stage 2 |
| `sea.rollShakyDeg` | 12 | degrees | invented, placeholder |
| `failure.causes` | ids | list | game ids; felix-bot adds real causes |

Game feel that is not physics and sits in `feel.data.ts`: preview rate 5 Hz, preview
candidates 8, glow radius 120 m, ring time 1.2 s, node cap 64, string cap 256.

### Line of sight on the CPU

- `heightBilinearAt(grid, x, z)` from `world/heightfield.ts` is the terrain sampler. Bay: 587 x
  747 cells of 8 m. Collage: 25 m cells; lines across splice seams are not real Madeira, and
  the notebook must not claim real profiles there.
- `world/footprints.ts` answers only `contains` and `blocks`, **no heights**. The mesh builds
  its own bucketed roof index (`mesh/roofs.ts`) from `Building.ring` and `Building.height_m`.
  `world/` stays untouched.
- One test marches the segment at `sight.sampleStepM` for terrain (the sea surface counts as
  ground) and cuts it exactly against the house outlines it crosses (as built: section 15).
  At each test point: obstacle = terrain plus roof height if inside a footprint; ratio = (ray height − obstacle) / clearance radius there.
  Smallest ratio below 0: none, cause `hill` or `roof`, break point = first such sample. Below
  the share: shaky. Else good. Distance against the weaker end's reach gives `far`.
- Tests run **on events only**: plant, pick-up, flip, and the preview tick (5 Hz, only after
  the ghost moved 1 m, at most 8 candidates). Worst case in the bay is about 4000 samples per
  tick. Nothing runs per frame.
- Rendering: one `InstancedMesh` for nodes, one `LineSegments` buffer for strings, one for
  preview strings, one instanced set for perches and glow discs, one ring, one sign mesh (atlas).
  Six draw calls. No shadows, no post effect, no per-frame allocation.

---

## 6 The four delivery stages

Same gesture, same rules. Only how the antenna gets there changes. One `Carrier` interface
(section 12) is the seam.

| | Stage 1: scooter and trailer | Stage 2: drone | Stage 3: boat and pirate ship |
| --- | --- | --- | --- |
| When | W4 Tue to Thu | W4 Thu late, W5 Mon | W5 Tue to Fri |
| Scale | cowork, district, city | Monte ridge, Arieiro, Ruivo | coast, moles, sea stacks, island |
| Feel | Courier chaos in a town not built for trailers. Warm, chatty, slapstick | Nervous, quiet, far away | Wide, slow, proud |
| Puzzle | Where do I park, whose roof do I ask, in which order. The trailer takes six but no stairs; the last 50 m are on foot with one | Where does the pilot stand. The drone only obeys where the mesh reaches, so the network is its leash and grows peak by peak. In the cloud belt the view goes white: fly by the beeper | How far offshore to see over the cliff, where to anchor, and when. The ship's mast is a moving node. A cruise ship cuts links on a timetable |
| New rule | 1 to 5, 8 | 6 (power), control link, cloud | 7 (airtime), 9 (moving peer), sea reach |
| Joke engine | Hosts. Potholes: antennas bounce out and reappear on strangers' balconies as live, badly placed nodes. LGTM's installs | The drone lands on a goat (roaming node "Beatriz"). Return-to-home is the barbecue grill. 1 % battery walks home | A seagull has root. The fisherman adds fish prices. *MS Scheduled Maintenance* |

"No flying" holds in stage 2: the avatar stays on the ground and visible; the drone view is a
comic inset. Stage 4: section 14.

---

## 7 Progression

| When | Scale | Mesh content |
| --- | --- | --- |
| Intro | none | Crate "FOR LATER". One antenna falls off the trailer (exists) |
| W1 | cowork | Pocket radio won at table tennis (collectible `meshtastic`, exists). One lonely antenna on the cowork roof (exists as prop): "It talks. Nobody answers. Relatable." |
| W2 | cowork | Avó Lurdes shouts the lunch menu across the lane. It beats the group chat. Racoodni walks past with an antenna. Fallen antennas appear on balconies, one more per week |
| W3 | district | The cohort's napplet is the survey card: a map with one node. "Network size: 1. Technically a network." Until it ships, `Tab` says "Coming Friday" |
| W4 Mon | view | Walk to a ridge. First survey of the bay from above. Drone minigame at the barbecue is training in disguise |
| W4 Tue to Thu | cowork, district, city | Stage 1, M1 to M4 |
| W4 Thu late | first ridge | Stage 2, M5 |
| W4 Fri | — | Lock-in "Let the signal out" (`DEMO-DAY.md`); the demo is a reply from the cook on the peak |
| W5 Mon | peaks | Stage 2, M6 on the PR1 ridge |
| W5 Tue to Thu | coast, island | Stage 3, M7 |
| W5 Fri | island | M8, "Unplug the internet", one test balloon |
| W6 | internal | Section 14 |

Every finished hole stays planted and is the gateway of the next. From the next ridge you see
your old strings. That view is the reward. The first string from a summit is the longest,
lowest note in the game.

---

## 8 Eight missions

Each teaches one principle by doing. None blocks: every one has a character who does it for
you, funnier than solving it and never quite as good.

| # | Name | Stage | You do | Principle | Funny failure | Shortcut |
| --- | --- | --- | --- | --- | --- | --- |
| M1 | Hello, Courtyard | 1 | Link the cowork roof to the barbecue in the courtyard. Crate 2, par 1 | Radios must see each other | The obvious shelf is where the cat lies. "Cat on node. Signal purring. Network down." | BrainOrb's agent LGTM places 14 nodes in one room and reports success |
| M2 | Grandma Is Three Hops Ahead | 1 | Get Franchovy's headcount from the cowork to the Barreirinha over balconies. She starts shouting at the same moment and wins the first run, always | Messages hop, and the budget ends | A node in the alley: the headcount arrives as a bread order. Franchovy bakes for 40. One hop too many: "Barbecue at seven, bring 21" arrives as "Barbie has seven rings, 21" | Let her shout it. "Legacy network delivers. Uptime 40 years." |
| M3 | Found It | 1 | The fallen antennas hang on strangers' balconies. Two are excellent, two useless, one has LGTM's improvements (upside down, radio in the fridge). Keep, move, fix. Crate 6, par 4 | Height is might; a bad install beats any map | Street-level chain of five. Shadrach: "You built a very long extension cord." The fridge node's only peer is the yogurt | Racoodni has moved one of them overnight. To a better place than yours |
| M4 | Bridge of One | 1 | Cathedral, mole, Lido. Two grey gentlemen offer *EfficiencyNet*: one grey tower, "we hold the key for you". Then Pablo-placeholder plays "pull one" and Racoodni takes exactly the node every path runs through. The hole counts when the network survives the loss of any one node | One way out is no way out | Accept the tower: all green until Thursday's scheduled maintenance. The feed plays the on-hold jingle. Your own nodes quietly carry the message. The gentlemen invoice the outage | Buy Racoodni off with a sandwich; he guards the bridge node. Works until W5 |
| M5 | Monte or Bust | 2 | Find a pilot spot inside your own coverage that sees the ridge. Fly one node up. Par 1 | One high node replaces half a city; the control link is a link like any other | Fly out of reach: the drone returns home. Home is where it was unboxed: the grill. Franchovy turns it once. Or it lands on a goat: roaming node "Beatriz" | Put the node in a cable-car cabin. A great relay for four minutes at a time |
| M6 | Office Hours | 2 | Two nodes on the PR1 ridge, through the cloud belt by beeps. North face is closer and shaded | A node is only as good as its power | The shaded node is on air 11:00 to 15:00. The grey gentlemen send a card: finally a radio with a healthy attitude to working time | Racoodni's nest on the ridge already has perfect sight. Leave a node there with snacks |
| M7 | The Seagull Has Root | 3 | Villages under cliffs see no peak. From the water you see both: too close and the cliff hides the peak, too far and the village is out of reach. Stacks and mole heads are perches; the ship is a node. At 14:00 *MS Scheduled Maintenance* docks in one link | Water is open ground; a moving node counts while it is there | Miss the swell: the node sits at an angle, a seagull adopts it. "seagull_01 has joined. seagull_01 has root." Its only content is "AAAA" | The fisherman mounts it and names it after his boat. All its messages include the price of espada |
| M8 | Reach the Ship, Not the Berth | 1 to 3 | Send a message to the ship, not to where it was. Predict for three anchor spots whether it arrives. Friday: the cowork's internet plug is pulled on stage, links are broken on purpose, the message still arrives. One orange test balloon lights every string for half a minute and drifts off | You reach a peer by who it is, not where it sits. Wording only from the live FIPS text | A wrong guess sends it to the fisherman at the old berth. By the third time he has a loyalty scheme | The cat has sat on the solar node all week and "understood FIPS without a workshop" |

Racoodni is the hint system throughout: he steals badly mounted nodes and re-sites them better.
Taking one back makes half the city go dark. Putting it back is the solution.

---

## 9 Jokes, memes and one-liners

Self-irony only. Speakers are roster characters, invented figures or the nodes themselves.
Gigi's lines need his release [F]. Pablo stays a placeholder host. No real companies or people.

1. HUD, first lonely `B`: "gm. Nobody answers. A network of one. Very sovereign."
2. Every node's first packet, always: "gm."
3. Avó Lurdes: "Forty years, no battery, no update. You call it a mesh. I call it Tuesday."
4. Everyone, deadpan, while a striped tail carries a mast past: "There are no raccoons on
   Madeira."
5. BitBlitBoi: "It is not the antenna. It is never the antenna. ... It was the antenna."
6. BrainOrb: "LGTM mounted it. LGTM says it looks good. LGTM has no eyes."
7. Franchovy: "I do not trust the language model. I do not trust the radio. I trust the grill."
8. Shadrach, pointing at a tattoo: "Line of sight. It means lots of stairs."
9. Gigi: "Line of sight. Not line of hope." [F]
10. Gigi: "We don't fly. We deploy devices with ambitions." [F]
11. Node in a valley: "Works on my hill." The Digest hands out a "Works On My Hill" sticker.
12. Grey gentleman: "Why wait for three hops? EfficiencyNet delivers in one. Terms apply.
    Maintenance applies. We apply."
13. Relay operator: "This radio may talk one per cent of the time. Unlike the cohort."
14. Chip when it rises: "NGU." When Racoodni steals one: "Number go sideways."
15. The jar, mesh edition: anyone who asks "how many bars do you have?" pays 1 sat. "A mesh has
    no bars. It has friends."
16. Cowork whiteboard: "DAYS SINCE SOMEONE POWERED A RADIO WITHOUT ITS ANTENNA: 0". Next to it
    a jar: "magic smoke, do not release".
17. Jin: "This meeting could have been a twelve-byte packet."
18. Stickers: under par "Certified Hill Enjoyer", far over par "Antenna Farmer". Farmer nods.
19. The first test message is always "test". The second "test 2". The third "sorry".
20. Digest headlines: "Grandma is 3 hops ahead." / "Local goat achieves roaming." / "Seagull
    promoted to sysadmin." / "Fridge node reports: yogurt, still."

Running rules: a line fires once per trigger, then cools down; each has two weaker variants;
the feed never repeats a line in a session. Node names are puns (`Hop Along`, `Node
McNodeface`, `Aunt Enna`). All strings live in `mesh/lines.data.ts` for Felix to rewrite.

---

## 10 Optional for OGs

- Every sentence can be ignored. The toy works from the first antenna without reading.
- Place by eye and never hold `Q`.
- Par, stickers and records (longest string, fewest nodes for one channel) are bragging only.
- **Builder notebook** (in the survey card): the real words behind each rule, link budget,
  Fresnel zone, presets, hop limit, duty cycle, each with value, source and confidence from the
  data file, later with the source line in `docs/MESH-REALITY.md`. Never needed to progress.
- **Numbers toggle**: distance and clearance on each string.
- **Free build**: the crate at the cowork refills forever.
- Collectibles of each stage link to real open projects, official pages only, no affiliate
  links; each link needs Felix's check. Found radios add one antenna to every later crate.

---

## 11 Reuse

| Need | Existing piece | Use |
| --- | --- | --- |
| Terrain | `world/heightfield.ts` `heightBilinearAt`, `isWalkable`, `landcoverAt` | Read-only |
| Buildings | `Building.ring`, `Building.height_m` (`world/format.ts`) | Own roof index in `mesh/`; `footprints.ts` has no heights |
| Places | `public/world/locations.json` nr 2 to 9 | Targets and anchors |
| Node model | `cowork-tech/lora_antenna` (own build); the roof prop at x 167.26, z 729.76 | Instanced node; the prop is the seed gateway |
| Prompt | `joinHints(minigames.prompt() ?? lockin.prompt() ?? vehicleHud.prompt ?? story.prompt())` in `game.ts` | `?? mesh.prompt()` last, so it never steals the scooter key |
| HUD | `ui/slots.ts` `hudSlot('top' \| 'notice')` | Chip and feed |
| Sound | `minigames/audio.ts`, `SFX_MUTED_KEY` | Own synth, same mute |
| Save | `collectibles/store.ts` `readStored`, `writeStored` | Key `secsim.mesh.v1` |
| Crate | `cinematic/assets/trailer.ts` builds a crate with antennas; `vehicles/trailer.ts` has **none** | New small crate in `mesh/`, same look |
| Missions later | `objectives/data.ts`, `story.complete(id)` as table tennis does | One objective per hole, tested by graph predicates, never by coordinates |
| Checks | `debug.ts` pattern, round 9 CDP harnesses | `game.debug.mesh` |

---

## 12 First playable slice: "First Light"

One agent, one round. Stage 1 only. Playable in the bay today, no week logic.

### Entry

- Default on: an antenna crate stands at the cowork door and one sits on the scooter trailer.
  `?mesh=0` switches the whole module off. (Open for Felix: default on or `?mesh=1`.)
- Debug: `game.debug.mesh.start()`, `.plant(x, z, sections?)`, `.plantAt(perchId)`,
  `.pickUp(id)`, `.send()`, `.state()` (nodes, links, islands, targets, last why-not),
  `.reset()`.

### The hole

"First Light". Gateway: the antenna on the cowork roof, already on air. Bring four places on
air: **Cathedral, Market Hall, Barreirinha, Monte**. A place is on air when a node within 60 m
of it reaches the gateway inside the hop budget. Crate 6, refill at the cowork, par 6 (the
shortest route has five nodes, so a good player finishes one under par). The finished network
has at least five nodes and one high point.

Geometry from `locations.json` (x, z, ground): cowork 174, 728, 59 m; Cathedral 635, 971, 27 m;
Market Hall 1051, 918, 21 m; Barreirinha 1656, 1098, 17 m; Monte 1174, −2107, 586 m. Cowork to
Monte is about 3.0 km, Monte to Barreirinha about 3.2 km. So Monte needs roof-class partners,
and the Barreirinha terrace (balcony class) cannot hear Monte directly. That is the puzzle.

Monte is reached by scooter here. In the week structure the high points above it belong to the
drone (M5).

### Perches (`puzzles.data.ts`)

About 14, each `{ id, host, x, z, tipM, reachClass, reach: 'foot', foot: {x, z} }`. `foot` is
where the player stands and presses `E`/releases `Q`; the node appears at the tip. This solves
roof access before gecko mode exists.

Cowork roof (seed), flat balcony, Cathedral tower gallery, Market Hall roof, Avó Lurdes's
balcony in the lane, Socorro church gallery, Barreirinha terrace rail, fortress wall, mole head
lamp, cable-car valley station roof, Monte viewpoint rail, Monte church tower, and two traps:
the Old Town inner courtyard and the bakery alley. Open ground anywhere walkable is a stake of
street class with 0 to 3 mast sections.

**Coordinates are not guessed.** The agent first writes a survey script (scratchpad, not the
repo) that loads `public/world` height and buildings, proposes perch points near each anchor
(tallest roof within 80 m), prints the full link matrix under the placeholder rules, and only
then fixes perches, crate and par. If the par cannot be met, perches move, not the physics.

### Gameplay

1. Take (`E` at a crate), aim (`Q`), mast (`R`), plant (release), pick up (`X`), gm (`B`).
2. Preview strings at 5 Hz with three states; the why-not sign at the break point; one sentence
   in the feed.
3. On plant: links to all nodes in reach, strings, ring, plucks, arpeggio, glow disc, chip.
4. Hop-limited flood from the gateway decides which nodes and places are on air.
5. **Goal and payoff.** When the fourth place comes on air: the ring rolls across the whole
   bay, every string plays in hop order ending on the long low Monte note, the chip turns to
   "Bay channel: on air", a gm dot visits every node, and the survey card stamps a sticker:
   par or under "Certified Hill Enjoyer", over par "Antenna Farmer". Then free build.
6. Reload keeps everything (`secsim.mesh.v1`, corrupt input tolerated).

### Two funny failures (plus one)

- **Bakery Net.** A node on the courtyard or alley trap perch: sign "Too low.", feed "It hears
  the bakery. Only the bakery." The node stays live, renamed "Bakery Net", grey glow. A plain
  stake behind a house is told "That roof." instead, so the joke keeps its surprise.
- **Upside down.** Releasing `Q` while moving faster than a walk plants the antenna upside
  down. It droops, links to nothing, sign "Upside down.", feed "The antenna points at the
  floor. The floor has nothing to say." `R` at the node turns it over and the strings snap in.
- **Network of one.** `B` from a node that reaches nobody, however many nodes stand elsewhere:
  "gm. Nobody answers. A network of one. Very sovereign."

Neither blocks. Both are deterministic, so they are tests.

### Three NPC lines (feed, by name; no NPC models needed)

- Avó Lurdes, when her balcony joins: "Forty years, no battery, no update. You call it a mesh.
  I call it Tuesday." When the bay lights up and her balcony carried it: "Huh." Without her
  the punchline goes to BrainOrb's agent: "LGTM. Shipped. I would like to take credit."
- BitBlitBoi, on the first failed plant: "It is not the antenna. It is never the antenna. ...
  It was the antenna."
- Shadrach, on three street-level nodes in a row that each got a string: "You built a very
  long extension cord." Isolated stakes make no cord.

### Builder notebook page

In the survey card (`Tab`), collapsed by default. Generated from `rules.data.ts`: one row per
rule with everyday sentence, real term, value, unit, source and confidence, and one line on
top: "Numbers marked placeholder are game tuning, not measurements." Numbers toggle lives here.
One link: meshtastic.org, already used by the collectible.

### Files, all new, in `apps/web/src/mesh/`

| File | Content | Vitest |
| --- | --- | --- |
| `rules.data.ts` | Section 5 table, stage 1 to 3 keys only | every entry has source and confidence |
| `feel.data.ts` | Non-physics tuning | — |
| `puzzles.data.ts` | The hole: gateway, targets, crate, par, perches | solvable at par with the listed solution, not solvable with 3 nodes, traps fail; runs on the real `public/world` data when present, else skipped with a notice |
| `roofs.ts` | Bucketed roof index from `Building[]`: `roofAt(x, z)` | point inside, outside, courtyard |
| `sight.ts` | Pure `sightBetween(a, b, world, rules)` → `{ state: 'good' \| 'shaky' \| 'none', cause, blockAt, distanceM, clearance }`; arbitrary 3D ends | flat, hill between, grazing ridge, too far, roof between, weaker end |
| `graph.ts` | Pure: nodes, links, islands, hop distances, hop-limited flood, `survivesLossOfAny()`, `coverageAt(x, z, h)` | chain, budget cut, islands, bridge |
| `explain.ts` | Cause → sign and sentence ids | one per cause |
| `lines.data.ts` | Every player-visible string | no sentence literals elsewhere in `mesh/`; never "blockchain" or "crypto" |
| `store.ts` | Save and load | round trip, corrupt input |
| `carry.ts` | `Carrier`, the cowork crate, the trailer crate, the antenna on the back | stock and take |
| `view.ts` | Instanced nodes, strings, preview, perches, glow, ring, signs | — |
| `audio.ts` | Static, thunk, pluck, arpeggio, boing, tick, bell | pitch-by-length mapping |
| `hud.ts`, `mesh.css` | Chip, feed, survey card with notebook | feed formatting |
| `index.ts` | `createMesh(ports)` → `update(dt, subject)`, `prompt()`, `dispose()`, `debug` | — |

### Hooks (each marked `// mesh hook`, `game.ts` only)

1. Create after the minigames, with ports: grid, buildings, scene, HUD container, subject
   pose, riding flag, trailer pose (read-only), mute getter, and a `blocked()` flag (cinematic,
   minigame, lock-in, menu).
2. `mesh.update(dt, subject())` next to `minigames.update`.
3. `?? mesh.prompt()` as the last term of the prompt chain.
4. `mesh: mesh.debug` in the debug object.
5. `mesh.dispose()`.

No change to `player/input.ts`, `objectives/`, `collectibles/`, `npc/`, `world/` or
`vehicles/`. If no read-only trailer pose getter exists, add one, marked, and nothing else.

### Seam for the drone stage

- `plantNode(point, sections, carrierId)` is the only way a node enters the world.
- `Carrier { id; stock(): number; take(): boolean; pose(): Vec3; canRelease(): boolean }`.
  The slice ships `foot` and `trailer`. The drone is a third carrier with stock 1.
- Aim takes its origin from a `PlacementSource` (player feet now, drone hook later).
- Perches carry `reach: 'foot' | 'air' | 'sea'`; the slice ships only `foot`.
- `sight.ts` takes any two 3D points, so "does the pilot see the drone" is the same call;
  `graph.coverageAt` answers the control-link question.
- Nodes carry `mobile` and a position getter for the scooter, the goat and the ship.

### Out of scope

Missions and objectives, NPC models and world dialogue, Racoodni, bouncing antennas, the grey
gentlemen, true viewshed tint, map, power, airtime, forest rule, drone, boat, touch, any new
model or audio file, anything for stage 4.

### Budget (Felix's Intel iGPU)

No sight maths per frame. Preview at 5 Hz after 1 m of movement, at most 8 rays. Six added
draw calls. Caps: 64 nodes, 256 strings. Idle cost with the module on: one distance check per
frame.

### Acceptance

- `corepack pnpm -r typecheck` and `test` green before every commit.
- Chrome headless (round 9 CDP harness, own port, never 5231, server stopped after): planting
  the par solution through `debug.mesh.plantAt` brings four places on air with at least five
  nodes including Monte; `state()` shows one island.
- A node behind Monte's shoulder: state none, cause `hill`, `blockAt` on the ridge. A node in
  the courtyard trap: cause `roof` and the Bakery Net state. A node planted while sprinting is
  flipped until turned.
- Reload keeps the network. `?mesh=0` leaves no object, listener or DOM node.
- Frame time in the bay with 30 nodes unchanged within noise. Felix judges on the iGPU; the
  headless RTX number is not the proof.
- A stranger gets a string within 30 seconds without reading anything.

---

## 13 Risks

| Risk | Answer |
| --- | --- |
| Toy goes stale without goals | The chip is a standing goal from second 30; the slice ships one hole with a payoff |
| Perch coordinates are guesses | Survey script on the real data before any perch is fixed; solvability test in CI |
| Coarse 8 m cells and unreliable building heights make "That roof." feel random | Sign stands on the blocker; shaky is the buffer state; perch tips sit above their own roof; fallback flag: buildings block only links with both ends below a set height |
| felix-bot's numbers break pars | Missions test graph predicates; the solvability test fails by hole name; retune `puzzles.data.ts` only |
| Cloud belt bet | One flag; if wrong, M6 changes its obstacle |
| Free placement trivialises a hole | Fine and even the lesson; the best roofs cost a favour |
| Comedy wears out | Cooldowns, variants, one file, Felix's review |
| Hosts have no models | Name tags and the feed do the acting until they exist |
| Default-on crate changes the week 1 world | `?mesh=0`; Felix decides the default |
| Key clutter, touch | Four keys inside the module; one radial button later |
| Parallel rounds 10 to 12 | Five marked lines in `game.ts`, everything else in `mesh/` |
| Drone reads as flying | Avatar on the ground and visible; drone leashed to the mesh |
| Gigi and Pablo | Gigi's lines need his release; Pablo is a placeholder without likeness |
| Week 6 leak | Section 14 |

Open for Felix: par and stickers yes or no; crate on by default; drone start on W4 Thursday or
only in W5; the survey card as the W3 napplet deliverable.

---

## 14 INTERNAL, secret until week 6: stage 4

Nothing here may reach a player before week 6: no string, icon, id, parameter name, sticker,
perch, model or notebook row. In code it is `stage4`, in a lazily loaded chunk gated on week
6. `rules.data.ts` holds no stage 4 key; those live in `mesh/stage4/rules.data.ts` (same
`Rule` format, felix-bot's measured values), read only by `mesh/stage4/flight.ts`; a test fails
if anything outside `mesh/stage4/` imports it. The W5 balloon is called "test balloon", is one
balloon with one line, and explains nothing. Physics, numbers and corrections:
`docs/MESH-BALLOONS.md` (felix-bot, round 16).

Mechanics only; the character and the plot come from Felix and are not invented here.

- **Radio carrier (Felix, 2026-11-26).** Meshtastic on LoRa, also on the balloons and in the
  finale (`carrier.radio` in `mesh/stage4/rules.data.ts`); FIPS is never shown over radio, and
  the notebook names its real state (`FIPS_STATE`).
- **Carrier.** The submarine is a fourth `Carrier` and one more `PlacementSource`. The gesture
  is unchanged. It is also one more ground end: N balloons need N + 1 ground ends, and boats and
  the submarine are the floating ones.
- **Puzzle.** Under water there is no string at all; the sign reads "Water." Every delivery is
  a surfacing: pick a point the island mesh can see, surface, release, dive. Per felix-bot's
  programme a balloon is a bent pipe between two base stations, so each release needs **two**
  ground ends that both see it. Every peak and coast node from weeks 4 and 5 becomes a ground
  station.
- **Inversion.** On the island height was scarce. Now height is free and position over time is
  the puzzle. Drift, float height and relay behaviour come from felix-bot only.
- **Payoff of rule 3.** One node that high sees the island and beyond: the longest, lowest
  note, then a second, then many, and the survey card zooms out past the island for the first
  time.
- **Jokes.** "Ping" finally means ping. The periscope has the best sight on board and nobody
  mounts an antenna on it until Racoodni does.

---

## 15 As built: slice "First Light" (round 14)

Played start to finish in headless Chrome; shots and numbers are in the round report.

### What is in

- Module `apps/web/src/mesh/`: `rules.data.ts`, `feel.data.ts`, `puzzles.data.ts`,
  `lines.data.ts`, `roofs.ts`, `sight.ts`, `graph.ts`, `network.ts`, `explain.ts`, `store.ts`,
  `carry.ts`, `view.ts`, `audio.ts`, `hud.ts`, `mesh.css`, `index.ts`.
- Tests: `tests/mesh-sight.test.ts`, `mesh-graph.test.ts`, `mesh-data.test.ts`,
  `mesh-puzzles.test.ts` (the last one runs on `public/world` and is skipped without it).
- Keys: `E` take at a crate, `Q` hold to aim and release to plant, `Esc` cancel, `R` mast
  section or turn, `X` hold 1 s pick up, `B` gm, `Tab` survey card. On foot only.
- Debug (dev build or `VITE_CHEATS=1` only, `src/debug.ts`): `window.__secsim.mesh`: `start()`,
  `plant(x, z, sections?, flipped?)`, `plantAt(perchId)`, `pickUp(id)`, `turn(id)`,
  `send(from?)`, `why(x, z, sections?)`, `card(open?)`, `numbers(on?)`, `state()`, `reset()`.
- `?mesh=0`: `createMesh` returns a constant no-op object before it creates anything: no
  scene object, no listener, no DOM node.

### What the survey found (real `public/world`, placeholder rules)

The survey ran before any perch was fixed. It shaped the hole in three ways.

1. **The cowork antenna hears nobody.** It stands on the pergola in the courtyard (tip about
   5 m); the convent wall and the cowork house block every line. The first node therefore goes
   on the cowork roof, and the feed says so: "The cowork antenna has talked to itself for
   weeks. Now somebody answers." This matches the W1 joke of the design.
2. **Five is the minimum, par is 6.** Cowork roof, Cathedral tower, Market Hall roof, Socorro
   church gallery, Monte church tower. Four nodes cannot do it (four places plus the relay on
   the cowork roof). The five-node route earns "Hill Whisperer" (one under par), six earn
   "Certified Hill Enjoyer", more earn "Antenna Farmer".
3. **Several routes work.** The Barreirinha terrace hears only the fortress wall (six nodes,
   Antenna Farmer). The Market Hall roof hears the cowork roof only as a shaky string and
   Monte as a solid one. Avó Lurdes's balcony, the mole lamp, the cable car roof, the flat
   balcony and the Monte rail are optional relays.

Perch coordinates, feet and tips are in `puzzles.data.ts`. Feet are checked by the test
(walkable, not indoors); the mole lamp stands on a pier deck (`onDeck`), which the height grid
does not know, and was checked by standing on it in the headless run.

### Where the build differs from sections 3, 5 and 12

| Design | Built | Why |
| --- | --- | --- |
| Coverage glow: disc of 120 m under each node | A 3 m halo at the tip and a thin beacon 46 m tall | A horizontal disc at roof height tints the whole street from below. The beacon also lets the player find nodes from far away |
| Strings as `LineSegments` | `LineSegments2` (three addon), 4 px wide, shaky strings as dashes in the same buffer | 1 px lines are not readable across 3 km; still one draw call each for links and preview |
| Why-not sign with an icon | Sign sprite with a small drawn pictogram (hill, roof, arrows) | No icon font in a canvas texture |
| Five marked lines in `game.ts` | Seven marked places in `game.ts` (import, `Game.mesh`, create, update, prompt, debug field, dispose) and three in `debug.ts` (import, type, mapping) | The debug object is built in `debug.ts` from the `Game` interface |
| Trailer crate with its own model | The trailer crate is logic only | The arrival trailer already shows a crate with antennas (`cinematic/assets/trailer.ts`) |
| `E` at a crate | `E` at a crate unless a scooter is within its mount radius (2.5 m); then the scooter keeps the key. The trailer crate is reached from behind the trailer | One key, never two reactions; the press is swallowed in the capture phase |
| Bakery Net: every string dies on a roof within 40 m | Only the two trap perches. A plain stake walled in by houses is "That roof." | Fix round: the rule fired on almost every street stake in town and wore the joke out within a minute |
| Feed lines with two weaker variants, never repeated | Every why-not has two or three variants; once all are said, only the sign speaks | The feed never repeats a line in a session |
| Host is asked with `E` | The host answers in the feed the first time the player stands at a perch foot (one line per perch, `LINES.perches[id].ask`) | No extra key; every host says yes in their own way |
| Coverage glow disc | Plus, after every working plant, its new strings show through roofs and walls for 3.2 s (one extra line draw call while it shows), a dotted riser from the planter's feet up to a perch, and an "On air!" sign over the planter's head | From street level a roof antenna is out of sight; the link has to snap in where the player stands |
| Preview sentence in the feed | One sentence when the answer changes while aiming, not one per tick | 5 Hz of text is noise |
| Mesh keys never during a story beat | Blocked during cinematic, minigame, lock-in and menu; not during a story beat | A beat is a subtitle while the player walks; the keys do not collide with it |
| File list of section 12 | Plus `network.ts`: the pure model (nodes, links, status, places on air) between `graph.ts` and `index.ts` | Keeps `index.ts` to input and effects; the solvability test uses it |

Sight test (fix round 2): terrain is read at every `sight.sampleStepM` (8 m, the grid cell)
and at both tips. The sea surface counts as ground: the profile is clamped to sea level, so the
seabed never gives free clearance and a tip under water hears nothing. Houses are not sampled:
`RoofIndex.roofsAlong` cuts the segment exactly against every outline it crosses (index cells
along the line, bounding box prefilter, courtyards left out), and the ray is tested where it
enters and leaves each house and on the terrain grid in between. A roof corner a few
centimetres wide still blocks; the answer no longer depends on where samples happen to fall.
All 91 perch pairs of First Light match a 0.25 m brute-force march (`tests/mesh-puzzles`). The house
an antenna stands on does not block its own line (tip at or above that roof). Pairs further
apart than 1.5 reaches march only the part inside the reach: a hill or roof there is the answer
("the line dies at the first thing it meets"), otherwise "too far" (`feel.data.ts`
`farSkipFactor`). The why-not of a node is the line that breaks nearest to it.

Fix round after the playtest review: a stake goes 2.4 m ahead of the feet in the direction the
camera looks (never between camera and figure), has a smaller head (0.42 m) and halo; a stake
mast of more than one section is thicker, banded per section and stands on tripod feet. The
riser while aiming at a perch is a neutral dotted line, not a dashed yellow "shaky" string. The
First Light brief goes to the feed after the player's first steps; the cowork crate carries a
beacon until the first antenna stands; the key strip shows `Tab`, the Esc menu lists the
antenna keys, and the free prompt line says "Tab: survey card" until the card was opened once.
Two linked trap nodes (an island) say "It talks to its neighbour. Neither of them talks to the
cowork."

### Budget, measured headless (RTX, medium tier, 1600 x 900; Felix judges on the iGPU)

- Planting: 25 stakes in 34 ms (1.4 ms each) with 30 nodes in the bay; one preview with 31
  nodes around: 0.07 ms.
- Draw calls of objects outside the layers: 14 without the module, 16 idle (boxes, glow),
  19 with 30 nodes, 43 string segments and one sign.
- Frame time over 8 s, same camera over the town: 90.6 ms off, 75.4 ms idle, 87.1 ms with 30
  nodes. The differences are inside the noise of the headless run.

Fix round 2 (1280 x 720, medium, fixed photo camera over the bay, scene-graph count of objects
outside the layers): 2 without the module, 4 idle (+2: boxes, glow), 5 with 31 nodes settled
(+3: boxes, glow, strings), 8 right after the 30th plant (+6: boxes, glow, strings, ring,
flash, one sign mesh), and +5 while aiming with three broken strings and their signs. All
why-not signs are one mesh with a canvas atlas (one draw call, was one sprite each). The flash
and the preview never draw together: a flash clears a stale broken string, a new preview ends
the flash. Hence at most six added GL draws (the two flat transparent materials draw in one
pass). Box buffers upload only the slots that changed: idle
there is no mesh upload at all (70 `bufferSubData` calls per frame with the module off and
on); carrying an antenna adds one 128-byte upload per frame for its two swaying slots.

### Open after the slice

- Default on or `?mesh=1` (Felix). The chip shows from the first second after the intro.
- Packet "puff" for the hop limit, and joke list items 6, 7, 8, 15 to 17, 19 and 20, wait for
  their missions (section 8).
- Perch tips are heights above ground from the survey; roof shapes of the rendered houses can
  sit a little higher or lower than `height_m`.
- No sound was heard in the headless run (audio is muted there); the synth needs ears.
- Touch, the map, Racoodni, power, airtime and missions are out of the slice (section 12).

### Explained first (round 25)

Felix (2026-11-26): "I don't understand the antenna game. We must explain all games first."

- **How-to card** (`ui/howto.data.ts`, entry `mesh`): after the player's first few steps and a
  quiet story moment, one card: the goal, E / hold Q / release Q, and a looping picture of two
  antennas joined by an orange string and a red one stopped by a hill. K skips it for OGs.
- **Guided first run** (`mesh/tutorial.ts`, lines `MESH_GUIDE` in `ui/howto.data.ts`): starts
  on "Got it" and moves on only when the player does the step: walk to the crate (the goal
  chip points there, the crate beacon glows), E, stand under the cowork roof, hold Q 1.2 s,
  release ("On air!"), a deliberate failure in the street behind the cowork
  (`FIRST_LIGHT.probes.tourFail`, 24 m north of the crate: with the roof node up a stake there
  and 3 m around hears nothing), hold X to pick it up, then the goal. BitBlitBoi says one line
  per step in the coach panel (top centre); the guide was Gigi's until 2026-12-10, moved so no
  invented coaching sits in his mouth. K skips at any step; the step survives a
  reload (`secsim.mesh.tour.v1`); the menu's Games tab starts it again.
- **The chip's next line** (`nextStepText` in `mesh/hud.ts`) now says what to do at every
  moment: walk to the crate, press E, carry it under a roof and hold Q, orange / yellow / red
  while aiming (with what to do about it), R for a fallen antenna, places still dark.

---

## 16 How felix-bot plugs in

felix-bot delivers realism as `docs/MESH-REALITY.md` or as a pull request against
`feat/walkable-bay` (later `main`). The game side takes it in through **one data file per
secrecy level**: `apps/web/src/mesh/rules.data.ts` for stages 1 to 3, and
`apps/web/src/mesh/stage4/rules.data.ts` for the balloon (secret, section 14). No other file
holds a radio number (a test greps the code files for reach, band and hop numbers).

One mesh tree, `apps/web/src/mesh/`: one sight core (`sight.ts`, with `roofs.ts`), one dB link
budget (`link.ts`: free-space loss plus ITU-R P.526 knife-edge on the worst Fresnel clearance),
one horizon (`radioHorizonM` on `sight.earthK`), and on top of them `coverage.ts` (peak
viewshed), `relay.ts` (relay boats), `boats.ts` (hulls) and `stage4/flight.ts` (balloons).
Frames between the game island and the real globe: `apps/web/src/world/frames.ts`. Round 16
merged felix-bot's PRs #1 to #5 into this tree; no second sight engine or loss table remains.
Optimism is felix-bot's one declared knob with two presets, `play` and `honest` (`REALISM`,
`?realism=`); his cheat words (`no-fudge`, `straight-lines`, `show-me-the-truth`,
`cypherpunk-mode`) and `strict` resolve to `honest`, and the notebook shows a badge with the
preset in use. Honest turns the earth bulge on in the link test and sets the coverage
overlay's viewer bonus (4 m in play, his calibration) and graze tolerance to 0.

Two states, never mixed in one number (felix-bot's rule): a **string** (`SightState` of
`sight.ts`: 60 % of the first Fresnel zone clear, then the dB budget) and **seen** (the
geometric mask of `coverage.ts`, no Fresnel term). A string is never read off the mask.
`coverage.ts` is cross-checked ray by ray against his independent Python viewshed
(`tools/balloon-maps/reference-*.py`, fixtures in `apps/web/tests/fixtures/`).

### The file

Every entry of `RULES` has this shape:

```ts
'range.roof': { value: 4000, unit: 'm', source: 'game feel, not measured; awaiting felix-bot',
                basis: 'game tuning', confidence: 'placeholder', stage: 1 },
```

- `value`: what the code reads. Number, flag, text or list.
- `unit`: shown in the Builder notebook.
- `source`: one line for felix-bot and these docs; never shown to the player.
- `basis`: two or three player words for the notebook's Source column ("game tuning",
  "Meshtastic default", "EU radio rules"). No internal names, no to-dos.
- `stage`: the delivery stage the rule belongs to; the notebook hides later stages.
- `confidence`: `placeholder` (game tuning), `rule-of-thumb` (remembered, unverified),
  `felix-bot` (confirmed by felix-bot), `measured` (measured on the hardware, or a fact of our
  own data).
- `note`: optional.

To correct a value: change `value`, write the source line, set `confidence` to `felix-bot` or
`measured`. Keys are stable; do not rename them (code, the notebook and the texts in
`lines.data.ts` refer to them). The test `mesh-data.test.ts` lists which keys may be
`measured` or `felix-bot` today; extend that list in the same commit.

### Keys, by what they change

| Keys | Effect in the game |
| --- | --- |
| `range.street`, `range.balcony`, `range.roof`, `range.peak`, `range.sea` | Reach per mount class |
| `range.shakyFrom`, `range.weakerEndRules` | Where a string turns shaky; whether the weaker end limits a link |
| `mount.*` | Antenna heights: hand, stake, mast section, scooter, ship mast |
| `sight.clearanceMode`, `sight.fresnelShare`, `sight.clearanceConstM`, `band.frequencyMHz` | Elbow room: a share of the first Fresnel zone at the band frequency, or a constant |
| `sight.fresnelFormula` | Text only; the formula itself is `fresnelRadiusM` in `sight.ts` (one line) |
| `sight.sampleStepM` | Sampling; our data, not radio |
| `sight.earthBulge`, `sight.earthK` | Earth curvature (off in play, on in honest); k also sets `radioHorizonM` and `curvatureDropM` |
| `radio.*`, `link.*` | The dB link budget behind the range caps: transmit power, antenna gains, sensitivity, margin floors |
| `realism.*` | The optimism preset, and the coverage overlay's viewer bonus and graze tolerance in play |
| `airtime.subBand`, `airtime.dutyCyclePct`, `airtime.busyBandPct` | The game plays on 869.4 to 869.65 MHz (10 %); the 1 % sub-band is a notebook line, so a silent node never looks like a bug |
| `drone.ceilingM` | Stage 2: the 120 m open category ceiling above ground, under the 300 m TMA floor |
| `boat.*`, `mount.sloopMastM`, `radio.boatMastM`, `power.boatRxW` | Stage 3 hulls: speed, fuel, solar, antenna heights, receiver draw |
| `airspace.*` | Stage 2: the aerodrome's control zone and TMA floor (eAIP) |
| `loss.buildingsBlock` | Whether houses block |
| `loss.forestFactor`, `loss.cloudRadioPenalty` | Stage 2, not read yet |
| `hops.budget`, `hops.max` | Hop limit of the flood |
| `airtime.*`, `power.*`, `drone.*`, `sea.*`, `cloud.*` | Stage 2 and 3, not read yet; hidden in the notebook until that stage |
| `band.label`, `preset.label`, `failure.causes` | Notebook text; add real failure causes to the list |

### What `docs/MESH-REALITY.md` should look like

One table row per finding, so it can be copied into the file without interpretation:

| key | value | unit | confidence | source | note |
| --- | --- | --- | --- | --- | --- |
| `range.roof` | (number) | m | measured | which test, which radio, band, preset or SF and BW, power, antenna, heights, terrain | what it depends on |

Rules for the findings:

- Use an existing key where one fits. For something new, propose a key in the same naming
  (`group.nameUnit`) and say which rule of section 4 it belongs to.
- Give the conditions with every number: band, preset or spreading factor and bandwidth,
  transmit power, antenna, heights, terrain. A range without conditions stays `rule-of-thumb`.
- Say what is wrong, not only what is right: section 4 lists three design bets (cloud belt, sea
  reach, houses block fully), and the notebook sentences in `lines.data.ts` (`notebook`) are
  everyday pictures that must not be false.
- Real terms go to the `term` column of `LINES.notebook`, never into world dialogue.
- The `basis` words are printed in the notebook, the `source` line is not. Keep stage 4 and
  internal programme names out of both; see section 14.

### After a correction

Run `corepack pnpm -r test`. `mesh-puzzles.test.ts` recomputes every hole on the real world. If
it fails it names the hole: then level design moves perches, crate or par in `puzzles.data.ts`.
The physics is not bent back to save a par.
