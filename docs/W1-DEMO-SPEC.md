# Week 1 demo

Reconstructed from the shipping game, save chain 3. This is a maintenance reference.
The [objective data](../apps/web/src/objectives/week1/) sets the route and the
[chain test](../apps/web/tests/week1-chain.test.ts) checks it against the quest log.
Paths below are relative to `apps/web/src/` unless noted.

## 0. Scene rules

- **0.5 (rule 5)** Stage only the people and props a scene needs. Release them as in 6.1.
- **0.6** The two bedside messages have identical text. Let the seals tell them apart.
  Keep the sender anonymous.

## 1. Play order

Read down the table. Row numbers preserve existing source references. Row 7 moved
to Friday between rows 22 and 23. Times are game clock values on entry by jump or
reload. They do not impose real-time deadlines.

| Row | Day | Time | Objective ID | Quest ID | Player action |
|---|---|---|---|---|---|
| 1 | Sunday | 19:10 | `ride-to-flat` | `sunday` | Stop at the flat. |
| 2 | Sunday | 19:20 | `catch-key` | `sunday` | Catch Franchovy's fob. A miss still gives the key. |
| 3 | Sunday | 19:30 | `dinner` | `sunday` | Join the flatmates for dinner. |
| 4 | Sunday | 22:00 | `sleep` | `sunday` | Go to bed. |
| 5 | Monday | 08:30 | `go-to-cowork` | `kickoff` | Walk to the cowork. |
| 6 | Monday | 09:00 | `hear-kickoff` | `kickoff` | Attend Gigi's kick-off at the annex. |
| 8 | Monday | 10:45 | `to-lido` | `walk` | Meet Gigi by the door. The rabbit leads into the Lido cut. |
| 9 | Monday | 16:30 | `rent-kick` | `walk` | Unlock a kick scooter at the Lido gate. |
| 10 | Monday | 16:35 | `follow-rabbit` | `walk` | Ride with the crew to the tunnel. |
| 11 | Monday | 17:30 | `follow-smoke` | `barbecue` | Find Franchovy at the Câmara de Lobos grill. |
| 12 | Monday | 17:40 | `pay-poncha` | `barbecue` | Pay Zé or tell a story. |
| 13 | Monday | 20:00 | `taxi-home` | `barbecue` | Take a taxi to the flat. |
| 14 | Monday | 20:30 | `sleep-mon` | `barbecue` | Go to bed. |
| 15 | Tuesday | 08:30 | `market-coffee` | `heist-coffee` | Get a kilo of coffee at the Market Hall. |
| 16 | Tuesday | 19:30 | `sleep-tue` | `heist-coffee` | Go to bed. |
| 17 | Wednesday | 06:00 | `notices-0600` | `heist-crate` | Check the notices at the annex. |
| 18 | Wednesday | 07:00 | `harbour-crate` | `heist-crate` | Open the crate on the mole for adapters. |
| 19 | Wednesday | 19:30 | `sleep-wed` | `heist-crate` | Go to bed. |
| 20 | Thursday | 08:30 | `bank-ticket` | `heist-ticket` | Take ticket 9999 at FIAT LUX. |
| 21 | Thursday | 19:30 | `sleep-thu` | `heist-ticket` | Go to bed. |
| 22 | Friday | 08:30 | `lock-in` | `lock-in` | Build Steal the Table at the annex wall or brew Proof of Coffee. |
| 7 | Friday | 13:00 | `play-match` | `welcome-match` | Beat Pablo once at the courtyard table. |
| 23 | Friday | 14:00 | `demo-w1` | `demo-w1` | Return to the annex wall and give the show. |
| 24 | Friday | 18:30 | `bbq-friday` | `friday-night` | Take a free skewer in the courtyard or buy a poncha with it. |
| 25 | Friday | 23:00 | `bedside-notes` | `friday-night` | Check the two seals or choose to sleep after 30 seconds. |
| 26 | Friday | 23:30 | `week-end` | `friday-night` | Read the week's receipt. |

### 1.1 Navigation

Use the current objective's target and verb in the logbook. The cowork is a short
walk. Offer the taxi shortcut for the Market Hall and the ride home from Câmara.

### Wallet

The QA route starts with Sunday's 100,000 sats. Subtract rental (500), poncha (3,000),
taxi (5,000), coffee (10,000) and four fees of 1 sat for **81,496 sats**.
This route uses the crate code and Friday's free skewer. Other choices change the
balance. Keep prices in `wallet/prices.data.ts` and avoid charging again on reload.

## 2. Calendar and saves

### 2.6 Availability

Gate rooms by story progress. Only `hear-kickoff` offers Gigi's recorded talk.
Use the original excerpts from *Cryptography is Not Enough* (Riga 2022, CC BY-SA 4.0)
credited in `talks/gigi.data.ts`. New lines require his approval. At `to-lido` the
same interaction starts the Walk. Mapsky's pitch waits until week 2.

### 2.7 Friday

The director owns the day. Both the annex and the court open on their active step.
At 08:30 Scarf asks for just the table. Pick an orange strip with 1–3 and serve once.
The first serve hits it automatically. E enables touch for the handoff and saves one
of the three table flags. Proof of Coffee is optional. Back returns to the workshop
until the first brew. A brewed save goes to the original coffee show.

At 13:00 the existing courtyard match tests the selected strip. A win releases the
show. At 14:00 one demonstration serve is enough. Declining the clanker's request
to post the score leads to the barbecue. The player can download a self-contained
HTML file or copy its URL. No public post, keys, login or external service is involved.
A jump directly to Demo Day uses a playable default strip. Replaying the table after
the show never changes the clock or grants a second reward.

### 2.8 Quest log

Keep the 11 quests in `quests/week1.data.ts` aligned with section 1. The kick-off
uses the talk signal, either prototype awards `bitcoin-node`, and the match awards
`meshtastic`. The first show completes `demo-w1`. Friday night still remains.

### 2.9 Save upgrade

1. Load the quest store, including any save without a log.
2. Migrate the Monday-only log in `quests/migrate.ts`. Before starting the director,
   `week1/upgrade.ts` clears stale story positions and writes chain 3 once.
   An unfinished Monday match resumes at the Walk. Preserve prior wins, seen talks
   and flags. A prior win takes Friday's brew directly to the show.

## 3. What carries over

### 3.1 Flags

`week1/flags.ts` stores `{ v: 1, chain, flags }` under `secsim.w1.v1`.
Use its typed flags to record choices and merge persisted progress across tabs.

### 3.2 Friday's bench

The table preview shows the haul. On first opening the optional room, `lockin/rooms/w1.heist.ts` names the coffee, adapters and ticket
or their substitutes. Missing items never block the brew. The adapters affect the show.

### 3.3 Market

With a scooter within 12 m the bag rides in the cargo box on the rack or trailer.
Otherwise the vendor's nephew delivers. Record the route for the bench and receipt.
After the vendor finishes, E or a click relays a message from the stall to the flat
or the nephew in two hops. It also starts after four seconds of inactivity.
This introduction has no cost and does not unlock the later mesh missions.

### 3.4 Notices and crate

Wednesday's mandatory table tennis notice is a forgery. The signed shipping
notice gives code 21. Shadrach can trade his copy for a bica. After two wrong
codes or one minute, LGTM can open the crate. Record how the player got the adapters.

### 3.5 Photograph

Franchovy's slip triggers the silent grey gentleman's flash and click. He leaves
through the alley. Track the photograph and whether the bank shows it on Thursday.

### 3.6 Bank

Ticket 9999 costs no sats. Keep it and leave immediately or wait 20 seconds for lunch.

## 4. Receipt

Show the wallet totals, haul, seal checks, photograph when applicable and demo result.
Open automatically once, then allow reopening at the flat door. Stay keeps Friday
night active. With `VITE_DEMO_END=w1` this is the only option. In a full build,
Continue records the completed week and moves to free time at 09:00.

## 5. Art

### 5.1 Scene assets

The Walk uses the rabbit and rental kicks. The Câmara set includes the deck,
grill, folding furniture, chalkboard and staged cast. The market stall and crate
use code-built props. The receipt currently uses a text heading. Its proposed
`ui-end-card-w1` header is absent from the view.

## 6. Integration

### 6.1 Order and release

`week1/index.ts` dispatches each beat action to every part in order, Monday
(Walk then barbecue), heist, Friday. Release only actors still at the positions
the part owns. Keep scene changes behind cuts.

### 6.2 Interfaces

Use `week1/types.ts` for the ports and `week1/events.ts` for room outcomes.
Room and debug paths should emit the same events. The receipt reads the wallet save.

### 6.3 QA owners

The runner labels checks P1 (calendar, quests and match), P2 (kick-off), P3b
(Walk), P3a (Câmara barbecue), P4 (heist) and P5 (Friday and receipt).
A `STUB` result identifies skipped gameplay.

## 7. Verification

### 7.4 Browser passes

Run `uv run tools/qa_week1.py http://127.0.0.1:5377 --steps all` from the
development worktree against a running local development server. The full route
checks Continue, which the week 1 beta disables. Pass order is `week`, `steps`,
`reload`, `saves`, `guard`, `complete`, `jump`. Pass 4 covers legacy saves.
See [upgrade tests](../apps/web/tests/week1-upgrade.test.ts) for the migration cases.
