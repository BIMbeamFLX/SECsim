# Arrival v3: alone on Sunday, the Walk on Monday

Design, 2026-11-27. Rewritten from the scratchpad draft `arrival3/ARRIVAL-V3.md` to Felix's
"Design answers (Felix, 2026-11-27)" in `CLAUDE.md` ("Arrival v3 answers"), which win over the
draft. Read at `feat/walkable-bay` `2712fea`. `src/` = `apps/web/src/`. `FH` =
`docs/FIRST-HOUR.md`.

Tags: **DECIDED** (Felix), **BUILT** (file in the build), **PROPOSAL** (this doc).
`[F]` = one line Felix must check. All character lines are fiction; Gigi's lines need his release.

## 0 What is fixed

| # | Decision | Source |
| --- | --- | --- |
| D1 | The player has money from the start: euros (fiat) from the grey office, on the Time-Savings Bank card. | DECIDED, Felix 2026-11-27 |
| D2 | Madeira has many places that accept bitcoin; in the game you pay only with sats. | DECIDED, Felix 2026-11-27 |
| D3 | The player meets the flatmates first, in the flat. Gigi appears only later, on the Monday Walk. Gigi no longer picks the player up. | DECIDED, Felix 2026-11-27 |
| D4 | Arrival on **Sunday**: the evening with the flatmates, Gigi on Monday at the Walk. | DECIDED, arrival v3 answers |
| D5 | The player arrives alone. **A scooter with a note waits at the airport.** No taxi from the airport; the taxi persuasion comes on a later ride. | DECIDED, arrival v3 answers |
| D6 | The player talks a taxi driver into Lightning; that persuasion is the taxi's first mission, short, always succeeds, with a funny shortcut. | DECIDED, Felix 2026-11-27 |
| D7 | The welcome match against Pablo, to 3, is at the **barbecue after the Walk**. | DECIDED, arrival v3 answers; BUILT `src/minigames/pingpong/welcome.ts` |
| D8 | The Monday Walk goes from the beach through the seaside tunnel to the fishing village **Câmara de Lobos**, on **e-scooters** instead of walking. | DECIDED, arrival v3 answers |
| D9 | A **real white rabbit** guides the Walk ("Follow the white rabbit"). | DECIDED, arrival v3 answers |
| D10 | Gigi: "GM." then "Follow the white rabbit. The rabbit hole is deep." | DECIDED 2026-11-26; BUILT as the Monday Walk beat `lido` in `objectives/week1/monday-walk.data.ts`, text only, each line marked for Gigi's release (the `arrival.s22` keys went with arrival v3; `walk/walk.data.ts` repeats the beat, not bundled) |
| D11 | The barbecue is run by a new local (Madeiran) chef. | DECIDED 2026-11-27; proposal Zé Espetada, `docs/STORY-BIBLE.md` §4.18 |
| D12 | Fiction numbers and names as placeholders in one data file: last salary 2,384 €, swap 100 € at 1,000 sats per €, taxi 35,000 sats, bay rides 5,000, driver "Senhor Tó", kiosk "Dona Graça". | DECIDED, arrival v3 answers |
| D13 | Tourists are a running satire vein: behaviour cliches only (cruise herd, towel on the sunbed, sunburn, socks in sandals, selfie sticks, blocked lanes, "all of Madeira in four hours"). | DECIDED, Felix 2026-11-27 |
| D14 | Playful, short, guardrailed; learning optional; principle over protocol; terms in week 1; red thread: separation of money and state. | DECIDED, `CLAUDE.md` |
| D15 | Old Town flat: BrainOrb (with LGTM) and Franchovy. Harbour flat: BitBlitBoi and Shadrach. | DECIDED, 2026-11-22 |

## 1 The angle

Nobody waits at the airport. A note with the invitation's seal says "find your own way". The
player swaps 100 € at Dona Graça's kiosk, the one and only card use, and the bank's receipt shows
its last fee. The orange scooter waits on the forecourt with a second note on the seat. The
player rides alone, the coast road is a short cut, and in the bay the BUILT route guide leads to
the Old Town flat. Sunday evening belongs to the flatmates: the fob, the move-in, dinner, sleep.

Monday afternoon the first taxi ride is the persuasion: Senhor Tó wants card or cash, the player
talks him into sats. At the Lido beach Gigi says "GM." and points at a white rabbit. The cohort
takes e-scooters along the seaside promenade, through the tunnel ("the rabbit hole"), to the
harbour of Câmara de Lobos. Zé Espetada grills, Pablo unfolds the table, the player beats him to
3. Taxi home. Day card.

Money in one line: euros from the job, one swap into sats on Sunday, then sats everywhere.

## 2 World check: can the bay reach Câmara de Lobos?

**No. The playable bay ends about 2.4 km of real promenade before Câmara de Lobos.**

| Fact | Value | Source |
| --- | --- | --- |
| Bay world bounds | lon -16.94 to -16.89, lat 32.63 to 32.684; x -2,343 to +2,343 m, origin lon -16.915 / lat 32.657 | `apps/web/public/world/meta.json` |
| Lido (place 9), the start | lon -16.9326, lat 32.6356; game x ≈ -1,650, z ≈ +2,370 | `data/locations.json` |
| Câmara de Lobos (place 10) | lon -16.9752, lat 32.6485; real x ≈ -5,630. Game position -3,746 / 734 | `data/locations.json`; `docs/WORLD-COLLAGE.md` |
| Câmara patch | real rect centre (-5,600, 500), 1.5 × 1.5 km, moved to (-3,700, 300), offset +1,900 / -200; east edge at game x -2,950 | `tools/bake/collage/layout.py` `PATCHES`; `src/world/frames.ts` |
| Seam bay to Câmara | 600 m of filler between x -2,350 and -2,950; the VR1 "Socorridos" link (1,904 m) covers it with a gallery and a viaduct | `layout.py` `LINKS`; `world-collage/roads.json` |
| Collage at runtime | backdrop only, no collision, no player | `src/world/layers/backdrop/collage.ts` |
| Other baked patch | the airport, its own world for the cinematic | `tools/bake/airport.py`, `public/world-airport/` |
| Real promenade | "Passeio Público Marítimo" runs from the Lido (lon -16.938) past Praia Formosa to the Câmara promenade (lon -16.975), about 3.5 km | OSM via Overpass, 2026-11-27 |
| Real seaside tunnel | "Túnel da Doca do Cavacas", footway tunnel, about 127 m, lon -16.9478 (real x ≈ -3,070, outside the bay) | OSM way 160690669 |
| Promenade in the bay | the cycleway and footways end at the west edge (x -2,250 to -2,098, z ≈ 2,180); no tunnel there | `public/world/roads.json` |

**Design that follows (PROPOSAL):**

1. **Ride in the bay:** Lido → promenade west → bay edge, about 700 m on the e-scooters (about
   100 s at 7 m/s, with banter and one tourist gag).
2. **The seaside tunnel is the seam.** A tunnel portal is built at the bay edge, after the real
   Túnel da Doca do Cavacas (arch, lamps, sea-side openings; reference only). Inside, a cut of
   about 5 s (Space skips) hides the switch to the Câmara world. The rabbit runs in first: Gigi's
   "The rabbit hole is deep." becomes literal.
3. **A new small playable patch** `public/world-camara/`, baked like the airport
   (`tools/bake/camara.py` from `airport.py`): real 1:1 terrain, OSM buildings, roads and the
   harbour, about 1.0 × 0.8 km around place 10, stored in collage game coordinates (offset +1,900
   / -200) so it lines up with the backdrop. The cut lands at the east end of the real Câmara
   promenade (lon ≈ -16.972), about 300 m from the harbour.
4. **Way back:** P taxi from a rank at the Câmara harbour, a cut back through the same tunnel to
   the flat door.

The VR1 expressway seam stays untouched; the promenade tunnel is a second, walkers-only seam.

## 3 Beat list

Clock: play time from the first frame of chapter 7 (Sunday) and from waking up (Monday).
Sunset in Funchal at the end of November is about 18:00 WET (computed from the sun's position,
cross-checked against Lisbon at about 17:15; not verified against an almanac). The BUILT handover
at hour 17.5 is therefore real golden light; Sunday evening at the flat plays at dusk (night stays
readable, `CLAUDE.md` "Night").

### 3.1 Sunday: airport to the flat (cinematic, then the first ride; about 2:30)

| # | Time | Len | Beat | Player does | Chip / status |
| --- | --- | --- | --- | --- | --- |
| A1 | 0:00 | 5 s | **Baggage hall**: the case comes last. "It came last. Of course." "Unclaimed." | watch | BUILT s20, reuse |
| A2 | 0:05 | 4 s | **Doors**: "Madeira, 17:30. Nobody asks about the 5 pm." plus a small "Sunday." caption. An empty forecourt. A tour bus swallows a cruise group: "All of Madeira. Four hours. Go." | watch | BUILT s21 caption; "Sunday." and the bus gag PROPOSAL |
| A3 | 0:09 | 6 s | **The note** (phone, `BZZZT`), from yo, same seal (3.5). The wallet strip appears: "€ 2,384.00 · 0 sats". | read, E | "Swap at the kiosk" · PROPOSAL |
| A4 | 0:15 | 12 s | **The swap** at Dona Graça's kiosk on the forecourt. The card is used once; the receipt shows the fees (4.2). Sats arrive. | E, one button | PROPOSAL |
| A5 | 0:27 | 8 s | **The scooter**: the orange Bitcoin scooter with the trailer and the "FOR LATER" crate, a note on the seat (3.5). | E: get on | "Ride to your flat" · BUILT scooter, trailer, crate prop |
| A6 | 0:35 | 20 s | **Coast road** set, the player alone on the scooter, no Gigi, no passenger. Ends at the tunnel portal. Space skips. | watch / skip | BUILT `coastroad.ts` s25a to c, reshot solo |
| A7 | 0:55 | 12 s | **Time is life**: crane down into the bay, the Momo quote, "Six weeks. Twenty-one builders. One pirate ship." | watch | BUILT s26, `arrival.s26b.cohort`; drop the s26b "gm" phone note (A3 has it) |
| A8 | 1:07 | ~60 s | **First ride**: handover on the scooter on Avenida do Mar, about 0.8 km by road to the flat. The BUILT chevron guide leads; the BUILT wrong-way line stays ("The flat is the other way. The arrow knows."). No Gigi lines. | ride, W A S D | "Your flat" · BUILT `handover.ts` minus passenger |

### 3.2 Sunday evening: the flat (on foot, about 1:30)

| # | Time | Len | Beat | Player does | Chip / status |
| --- | --- | --- | --- | --- | --- |
| B1 | ~2:10 | 5 s | **Park** at the Old Town flat door (place 3). Hint "E to get off". | E | "Meet your flatmates" |
| B2 | ~2:15 | 8 s | **CATCH!** Franchovy on the balcony: "Catch." He tosses the flat fob. Miss: "Self-custody takes practice." Toast (BUILT item): "Orange fob. Self-custody starts at home." First minigame. | one key, timed | re-home BUILT `cinematic/minigames/catch.ts`, `catch-view.ts` |
| B3 | ~2:23 | 20 s | **Move-in.** BrainOrb (BUILT): "New flatmate! My 14 AI agents voted you in. 13 to 1. One is jealous." BrainOrb, eyeing the case: "Fourteen cables? You'll fit right in." LGTM: "Never hand your keys to anyone. Except me. I'm basically anyone." Space skips. | listen | rewrite BUILT beat `move-in` |
| B4 | ~2:43 | 20 s | **Dinner** on the courtyard. Franchovy: "I cook. If your agent says dinner's ready, ask me first." BrainOrb: "Enjoy the quiet. Cruise ship Tuesday. Then the lane is a queue." | listen | PROPOSAL |
| B5 | ~3:03 | 6 s | **Tomorrow.** BrainOrb: "Walk tomorrow. Lido beach, half past four. Gigi says half four. Gigi means half four." | — | "Sleep · E at the bed" |
| B6 | ~3:10 | 10 s | **Sleep** and the Sunday day card (4.5). The clock jumps to Monday 15:45: "Monday. You slept till noon. Island time." | E | "Walk at the Lido · 16:30" |

Built (step 3, `src/flat/`, `objectives/data.ts`): B1 to B6 as objectives `catch-key`, `dinner`,
`sleep` with beats `at-door`, `move-in`, `dinner`, `sleep`. Differences from the table, until
the flat has an interior: Franchovy throws from the door, not the balcony; dinner is at a table
built in code in front of the door; the bed is E at the door. CATCH! shows a hint for 1.2 s
before the throw and never fails. While a beat plays the goal chip already shows the next step.
A reload on Sunday evening starts in front of the door. Until V3-5 the Monday chip
"Walk at the Lido · 16:30" sends the player on to the cowork (beat `lido-early`). Headless play:
door to Monday in about 50 s.

### 3.3 Monday: taxi, Lido, e-scooter Walk, barbecue (about 7 min guided)

| # | Time | Len | Beat | Player does | Chip / status |
| --- | --- | --- | --- | --- | --- |
| C1 | 0:00 | 10 s | **Wake** in the flat. The chip offers the taxi first ("Taxi to the Lido · rank at the door"), the scooter second. The taxi is locked until the talk. | walk 10 m | BUILT rank at place 3 |
| C2 | 0:10 | 30 to 60 s | **CONVINCE!** Senhor Tó at the rank: "Card or cash." How-to card, three objections, always yes (section 5). | 1 2 3 | "Talk him into sats" · PROPOSAL |
| C3 | ~1:00 | 15 s | **Ride and pay.** Cut across the bay. One tap: "Paid 5,000 sats · fee 1 sat". Tó: "That's it? No 'card not read'? No Thursday?" Then "Taxi: P. Sats only. Don't tell my cousin." Toast: "Unlocked: taxi (P)". | E | PROPOSAL; new rank at place 9 |
| C4 | ~1:15 | 15 s | **Lido beach** (place 9). The cohort on the promenade. Tourist gag: towels on every sunbed, nobody on them. BitBlitBoi and Shadrach join, one line each (6.3). | walk 20 m | "Find Gigi" |
| C5 | ~1:30 | 15 s | **Gigi's first appearance** (section 6): "GM." The rabbit. "Follow the white rabbit. The rabbit hole is deep." | watch, E | "Follow the white rabbit" |
| C6 | ~1:45 | 10 s | **E-scooters**: a row of rental kick e-scooters with the orange "Lightning here" sticker. Pablo hands out helmets: "Hola! I run the weeks. Helmets on. Table tennis later. Mandatory." Unlock: "Paid 500 sats · fee 1 sat". | E | "Hop on" · PROPOSAL, price [F] |
| C7 | ~1:55 | ~100 s | **The ride west** along the promenade, about 700 m. The rabbit runs ahead and waits at bends. A cruise herd with selfie sticks blocks the path: the bell (`TRING`) opens it, or the rabbit hops through. Two ride exchanges with Gigi (6.3). | ride, Shift boosts | "Follow the rabbit" · PROPOSAL |
| C8 | ~3:35 | 5 s | **The rabbit hole**: the seaside tunnel at the bay edge. The rabbit vanishes inside. Lamps, sea openings, a cut. Space skips. | ride in | "Into the tunnel" · PROPOSAL, seam (section 2) |
| C9 | ~3:40 | 40 s | **Câmara de Lobos**: out of the tunnel, about 300 m of promenade to the harbour. Fishing boats on the slipway. Smoke from the grill. The rabbit sits by the fire. | ride, E: park | "Follow the smoke" · new patch |
| C10 | ~4:20 | 15 s | **Barbecue.** Zé Espetada at the grill: "Smoke on the hill means food. Oldest network on the island." A poncha: "Paid 3,000 sats". The clock runs again. | E | "Grab a poncha" · DECIDED (D11), lines from `WRITING-GUIDE` §7 |
| C11 | ~4:35 | 5 s | **Pablo** with a folding table on the harbour: "Table tennis is mandatory. Even at a barbecue." | — | "Beat Pablo once" · rewrite BUILT beat `pablo` |
| C12 | ~4:40 | 1 to 3 min | **Welcome match** to 3, win by 2. Pablo plays the coffee hand after 2 losses; LGTM takes over after 3. Reward: the pocket radio (BUILT `meshtastic`). | play | BUILT `welcome.ts`, new table spot |
| C13 | ~6:40 | 10 s | **Won.** Pablo: "You're in. Friday is Demo Day. Ship something." (BUILT line, moved from s23). FLX600 gets one badly timed joke (BUILT `npc/flx.data.ts` pool). | — | "Free evening · P: taxi home" |
| C14 | open | — | **Free evening**: a rematch, Zé's skewers, the harbour at sunset. A cruise group passes: "Fishing village. Done. Next." The chip is never empty. | anything | BUILT `free-time`, new text |
| C15 | end | 10 s | **Home and sleep**: P taxi from the harbour rank, cut back through the tunnel to the flat door; E at the bed. Day card (4.5). Chip: "Tomorrow: antenna run with Gigi". | P, E | PROPOSAL |

Totals: first input at 0:15 (the swap), first own ride at about 1:07, first minigame (CATCH!) at
about 2:15, Sunday about 3:20. Monday: first game (CONVINCE!) at 0:10, Gigi at about 1:30, match
at about 4:40, guided Monday about 7 min to the free evening. On foot: about 30 m in total. Own
riding: about 0.8 km on Sunday, about 1 km on Monday, all of it guided.

Moved out of the first two days (PROPOSAL, kept from the draft): Mapsky's pitch goes to Tuesday's
talks and the lock-in to Thursday; this fixes `FH` problem 8, the week-order leak. The Barreirinha
(place 5) gets its own later Walk or evening; it has no day-1 role now.

### 3.4 Tourists, the running vein (PROPOSAL)

Behaviour cliches only (D13, `STORY-BIBLE` "Tourist behaviour clichés"); tourists are invented
extras from the random-people pool, never named, never a nationality.

| Where | Gag |
| --- | --- |
| A2 airport | The tour bus: "All of Madeira. Four hours. Go." |
| B4 flat | "Cruise ship Tuesday. Then the lane is a queue." (sets up the Old Town lanes later) |
| C4 Lido | Towels on every sunbed at 16:30, nobody on them. Shadrach: "Claimed at six. Defended by nobody." |
| C7 promenade | The selfie-stick herd blocks the path; the bell parts it. One wobbling tourist on a rental e-scooter, sunburnt on day one, socks in sandals. |
| C14 Câmara | "Fishing village. Done. Next." |
| later | The Old Town queue on cruise days; selfie sticks on the levada; the four-hour island run as a W2 side gag. |

### 3.5 Notes (PROPOSAL, each line ≤ 100 chars)

Airport note (A3), sender yo, the same seal as the BUILT invitation (`lines.ts`, "New note from
yo"):

> gm. Nobody picks you up. Pirates find their own way.
> Swap at the kiosk. Nobody here takes that card. Scooter's outside. Same seal.

Scooter note (A5), unsigned, with a green ink stain (a subtle Gigi plant, no name) [F]:

> Yours for six weeks. Orange, like everything good.
> Trailer is for antennas. Not for people. Mostly.

## 4 The sats model

### 4.1 Euros at the start (D1)

- The last salary sits on a grey Time-Savings Bank card: "€ 2,384.00 · last salary". 384 is the
  BUILT branch number (Branch 384, `lines.ts`).
- The card does exactly one thing in the whole game: the swap at A4. Everyone else takes sats
  (D2). The grey line stays in the wallet as the leftover.
- Later (PROPOSAL, W1 side errand): "Swap the rest" with BitBlitBoi, person to person. In W1 the
  Time-Savings Bank "freezes your card for your safety", a satire beat [F].

### 4.2 The swap (A4)

Dona Graça's kiosk on the airport forecourt. She is an invented local with no likeness. Her sign
reads "SATS · STAMPS · SIM CARDS".

1. E. One button: "Swap € 100". After 6 s idle it plays by itself.
2. GRAÇA: "Card? The bank wants its cut first. Then you're free."
3. Receipt (2D inset, allowed after the office): `Swap 100.00 € · Abroad fee (same currency)
   2.75 € · Fee for the fee 0.21 € · Thank you for your time.`
4. Her phone points at the player's phone, an orange square, a ping. Toast: "+100,000 sats.
   That was the bank's last fee."
5. GRAÇA: "Euros, they print. These, nobody prints. Not even me."

The picture: the bank takes a cut and says thank you for your time; then sats go from her phone
to yours with nobody in between. Only "sats" is a term here, and the line explains it. Keys and
the Timechain wait for week 1.

### 4.3 Prices in sats (fiction, one data file)

`src/wallet/prices.data.ts` holds every number with value, unit, source and confidence, like
`src/mesh/rules.data.ts`.

| Item | Sats | Note |
| --- | --- | --- |
| Game rate | 1,000 sats per € | DECIDED placeholder; fixed fiction, never a live price, no chart |
| Swap | 100 € → 100,000 sats | DECIDED placeholder; card fees 2.96 € |
| Taxi, airport fare | 35,000 | DECIDED placeholder; used later (fast travel to the airport), not on day 1 |
| Taxi, any ride in the bay (P) | 5,000 | DECIDED placeholder; Câmara de Lobos counts as a bay ride |
| E-scooter unlock | 500 | PROPOSAL [F] |
| Poncha | 3,000 | PROPOSAL |
| Bica (espresso) | 1,000 | PROPOSAL |
| Pastel de nata | 1,500 | PROPOSAL |
| B-word jar | 1 per slip | BUILT gag (`docs/GAME-DESIGN.md` §8) |
| Lightning fee | 1 | shown on every payment |

After Monday: 100,000 − 5,000 (taxi) − 500 (e-scooter) − 3,000 (poncha) − 5,000 (taxi home) −
4 (fees) = 86,496 sats. Euro line: 2,384.00 − 100 − 2.96 = 2,281.04 €.

**Never stuck** (PROPOSAL): if a price is above the balance, the seller lets it go ("Pay next
time. I trust the seal."). Sats come later from Demo Day zaps, errands and tips. The balance
never blocks progress.

### 4.4 Where bitcoin is accepted

- **In the game (D2):** every seller takes sats. Doors and the rental e-scooters carry an orange
  "Lightning here" sticker (invented, no real brand). Sellers who say no do not exist, except Tó
  before the talk. Zé Espetada refuses cards: "the card machine takes a cut and a week".
- **Real world (Builder notebook, optional):** one row on real Lightning acceptance on Madeira.
  Candidate: BTC Map (btcmap.org), an open map built on OpenStreetMap tags, a map nobody owns
  (the "Maps" thread). [verify the project page and licence before linking]

### 4.5 Day cards (PROPOSAL)

> Sunday · Paid by card: once · The bank's cut: € 2.96 · Paid in sats: nothing yet.
> Monday · Paid in sats: taxi ×2, one e-scooter, one poncha · Paid by card: never · The bank's
> cut: € 2.96.

Each later day adds a line. The bank's figure never grows. That is the joke and the lesson.

## 5 CONVINCE! The taxi persuasion (C2)

### 5.1 Rules (PROPOSAL)

- **How-to card** (template `WRITING-GUIDE` §9.1, HUD styling): TITLE `CONVINCE!` · GOAL "He
  takes card or cash. Talk him into sats." · KEYS "1 2 3: answer · Esc: skip" · HOW YOU WIN
  "Light up his TAXI sign." · NO LOSE "He says yes in the end. He's a softie." · Play · Skip.
- Three objections in a fixed order, three answers each. The roof sign lights letter by letter
  (T, A, X, I): an everyday answer lights 2, any other answer 1, no answer 0. Four letters mean
  yes; after the third objection he says yes anyway ("The last letter is a gift.").
- **Shortcut:** "Point at the sticker" is on screen from the first objection, and Esc does the
  same. His rear window carries a "Lightning here" sticker from his nephew: instant yes, and it
  shows that the island already takes sats.
- **Timeout:** 20 s without an answer picks the everyday one.
- No protocol words in the winning answers. Jargon is the joke on the player.

### 5.2 Script (PROPOSAL, driver invented, every line ≤ 100 chars)

Opening:

> TÓ: Card or cash.
> YOU: Sats? Lightning?
> TÓ: Lightning is for storms. My nephew says that word. My nephew also says he is a DJ.

**Objection 1:** "Card takes a minute. Cash takes no minute. Why your thing?"

| Answer | Letters | Tó |
| --- | --- | --- |
| "Card takes a cut. Sats arrive whole." | 2 | "Whole? The bank never sends me anything whole." |
| "It's cash, but it fits through a phone." | 1 | "Cash through a phone. Hm. My phone has seen worse." |
| "A layer-two network of payment channels." | 1 | "Senhor, my meter understood that better." |

**Objection 2:** "And when do I see it? Card money comes Thursday."

| Answer | Letters | Tó |
| --- | --- | --- |
| "Now. Before you close the boot." | 2 | "Before the boot. My bank needs till Thursday to find the boot." |
| "If it fails, it never left. Nothing to chase." | 1 | "Nothing to chase. Faster than my cousin with a loan." |
| "After enough confirmations, roughly…" | 1 | "Too many words. The meter is running." |

**Objection 3:** "Euros I know. The bank tells me what they're worth."

| Answer | Letters | Tó |
| --- | --- | --- |
| "And who prints more euros? Not you." | 2 | "My bread cost one euro. Now two. Same bread." |
| "Nobody can print more sats. Not even the government." | 2 | "Not even the government? I like it already." |
| "Half the Old Town takes it." | 1 | "Half the Old Town also takes poncha at ten in the morning." |

Shortcut (sticker):

> TÓ: That sticker? My nephew. I thought it was a parking permit.

Yes (the player swapped on Sunday, so no "you have zero"):

> TÓ: Fine. Sats. Where to?
> YOU: The Lido. Gigi says half four.
> TÓ: Then it is quarter to five. Get in.

Satire and tone check: banks, fees and "Thursday" are the target. The nephew, the cousin and the
poncha are everyday cliches. Tó is a local who wins the jokes. No written accent, no broken
English; "Senhor", "Dona" and "obrigado" are the only Portuguese words, as with the BUILT "Avó"
[F]. No b-word, no "crypto".

### 5.3 Why it works

- The first ride for money shows the red thread in one move: the state's money comes late, cut,
  and through someone who can say no; sats go person to person, now and whole.
- It teaches by doing: the player argues the principle in everyday pictures, then pays three
  more times without help (e-scooter, poncha, taxi home).
- It is Monday's first game, at 0:10.

## 6 Gigi and the Walk

### 6.1 The beat (C5, about 15 s)

Place: the Lido promenade above the Gorgulho pebble beach (place 9 area, OSM area "Gorgulho"
in `public/world/features.json`). Gigi in the green suit (DECIDED) with the node box under his arm
(BUILT prop text "node · 87 % synced", moved from s22).

1. GIGI turns: **"GM."** (BUILT `arrival.s22.welcome`, moved). It is half past four; his BUILT
   "gm at any hour" gag (`src/npc/data.ts`) carries it, and nobody comments: the subtle joke.
2. A white rabbit hops across the promenade and stops by the e-scooters, facing west. GIGI,
   pointing after it: **"Follow the white rabbit. The rabbit hole is deep."** (BUILT
   `arrival.s22.seal`, moved.)

No new lines in Gigi's mouth on day 1 beyond the two ride exchanges in 6.3, each marked for his
release.

### 6.2 The rabbit

A real white rabbit (D9), invented animal, no brand. In code it is a skin on the BUILT chevron
guide (`src/navigation/guide.ts`): it runs ahead at ride speed, waits at bends, darts into the
tunnel first and sits by Zé's grill at the end. Later Walks reuse it at levada tunnels as "the
rabbit hole". Its speed is a joke nobody explains.

### 6.3 The ride west (C7)

- Vehicle: rental **kick e-scooters** (stand-up, not the orange scooter). New tuning in
  `src/vehicles/config.ts` on the BUILT scooter dynamics: top speed about 7 m/s (25 km/h,
  assumption after common EU rental limits), small turning radius, no trailer. The group rides
  in a loose pack; the player cannot fall off.
- Route: the promenade from the Lido west to the bay edge, about 700 m, then the tunnel (C8).
- Two ride exchanges from the BUILT `BANTER` (`src/navigation/lines.data.ts`), stage 0, limited
  to exchanges without trailer or orange-scooter words (`jar`, `time`, `verify`, `poncha`,
  `grey`, `nyms`), pattern `WRITING-GUIDE` §9.3. One new exchange (PROPOSAL, Gigi's release):
  GIGI "Paid a taxi in sats today?" / YOU "He thinks it was his idea." / GIGI "Good. That's how it
  spreads."
- BitBlitBoi (the why), at C4: "Your taxi payment settled before he found reverse. I checked.
  Twice."
- Shadrach (the where), at C4, showing the coast on his tattoo map: "West, through the rock. I
  keep a copy, in case."
- Leash: if the player turns back, the rabbit waits and the BUILT wrong-way pattern plays with a
  Walk line: "The rabbit went the other way. The rabbit is always right."

### 6.4 New homes for Gigi's BUILT pickup lines

| BUILT line (file) | New home |
| --- | --- |
| "GM." / white rabbit (`lines.ts` s22) | Lido, C5 |
| "Fourteen cables? You'll fit right in." (s23) | BrainOrb at the door (B3) |
| "Essentials first. Antennas are for later." (s23) | Gigi, start of Tuesday's antenna run |
| "Friday is Demo Day. Ship something." (s23) | Pablo after the match (C13) |
| "You drive. I navigate." / "I'm a terrible navigator." (mg5, s24) | Tuesday's antenna run, Gigi climbing into the trailer |
| "Left. No. The other left." / "That is why we have maps." (s25a) | antenna run, first wrong turn |
| "That one was for much later." / "Priorities." (s25c) | antenna run, the antenna bounces off at a bump |
| "Last one in. The others are already arguing." (s25b) | BrainOrb at the door (B3), optional |
| "Self-custody takes practice." (mg5 miss) | Franchovy, CATCH! miss (B2) |
| "Your key. Never hand your keys to anyone. Except now." (`objectives/data.ts`) | becomes LGTM's "Except me" line (B3) |
| "Flat is up in the old town. Mind the trailer." / blocker (s27) | drop |
| "Cowork's up the hill. P: taxi. First ride's on me." (move-in) | drop |
| `TAXI_LINES.first` ("Gigi pays"), `TAXI_LINES.locked` ("Gigi has the number") | rewrite: Tó and the talk |
| `RIDE_LINES`, `GUARD_LINES.gigi`, `CALLS` / `MISSED` / `WRONG_WAY` / `ARRIVE` | deleted on 2026-12-10 (compliance F11, 1d41f53): invented in his voice. Tuesday's antenna run (DECIDED: antennas go first by scooter) starts without them; each line Gigi gets there needs his release |

### 6.5 Tuesday hook (outlook, not built here)

From the flat to the cowork with the antenna crate ("FOR LATER") and Gigi in the trailer, under
0.8 km (`FH` 4.1 limit). The BUILT navigation (route, chip, guide) comes back here, without
Gigi's banter kit, which F11 cut (6.4); at the cowork Gigi gives his kick-off talk, then Mapsky's
pitch. The intro gag becomes the first mesh delivery.

## 7 Built code: reuse, rewrite, drop, new

| Part | File (BUILT) | Verdict |
| --- | --- | --- |
| s20, s21 | `cinematic/scenes/arrival/ground.ts`, `props.ts`, `lines.ts` | **Reuse**; s21 gains "Sunday." and the tour bus |
| s22 to s24 forecourt, Gigi, mg5 | `arrival/forecourt.ts`, `extras.ts`, `gesture.ts`, `script.ts` | **Rewrite**: no Gigi; the note, Graça's kiosk and the swap as in-set HUD overlays; the scooter with the note on the seat |
| Coast road s25a to c | `arrival/coastroad.ts` | **Rewrite**: the player alone, no passenger; Gigi's lines move (6.4) |
| s26, s26b | `arrival/ingame.ts`, `lines.ts` | **Reuse** s26 and "Six weeks"; **drop** the s26b phone note |
| s27 handover | `arrival/handover.ts`, `plan.ts`, `target.ts`, `merge.ts` | **Keep** the scooter spawn on Avenida do Mar and the goal beacon; **drop** the passenger, Gigi's lines and the blocker |
| Act timing | `arrival/script.ts` `ARRIVAL_SHOTS`, `ARRIVAL_ACT` | **Rewrite** for A1 to A8 |
| CATCH! | `cinematic/minigames/catch.ts`, `catch-view.ts` | **Reuse**, re-homed to B2 (check that the view runs outside the cinematic) |
| Trailer and passenger | `arrival/ingame.ts`, `vehicles/trailer.ts` | **Keep** the trailer on Sunday (empty, crate only); the passenger is for Tuesday |
| `ride-to-flat`, `move-in` | `objectives/data.ts`, `director.ts` | **Rewrite**: solo ride; no `gigi-off`; CATCH!, LGTM, Franchovy, dinner, sleep |
| `go-to-cowork`, `pablo`, `play-match`, `won` | `objectives/data.ts`, `game.ts` | **Rewrite**: `sleep`, `taxi-talk`, `go-to-lido`, `walk`, `barbecue`, then `pablo`, `play-match` at Câmara, `won` |
| `hear-pitch`, `lock-in` | `objectives/data.ts` | **Move** behind a day gate (Tuesday, Thursday) |
| `free-time`, resume | `objectives/data.ts` `STORY.resumable` | **Rewrite** text; resume ids for the new chain (reload on Sunday after A8 starts at the flat door; on Monday at the bed) |
| Welcome match | `minigames/pingpong/welcome.ts` | **Reuse**; new table spot at the Câmara harbour; "At the cowork" commentary gets a barbecue variant |
| Taxi | `src/taxi/*` | **Reuse**; locked until the talk; fare in sats; `rankPlaces` + 9 (Lido) and a Câmara rank; ride across the seam is a cut |
| Navigation | `src/navigation/*` | **Reuse**: guide with a rabbit skin; a `walk` tag on `BANTER` |
| Vehicles | `src/vehicles/config.ts` | **New** kick e-scooter tuning and a simple model (built in code, CC0 placeholder) |
| World | `tools/bake/airport.py`, `public/world-airport/` | **New** `tools/bake/camara.py` and `public/world-camara/` on the same pattern; a tunnel portal set at the bay edge |
| Flatmates, fob | `src/npc/data.ts`, `ITEMS` | **Reuse**; BitBlitBoi and Shadrach get a Lido spot |
| Wallet | none | **New** `src/wallet/` (euro and sats balance, swap, pay, day tally) + `prices.data.ts` |
| Taxi talk | none | **New** `src/taxi/talk.ts` (pure state machine) + `talk.data.ts` (all lines, for Felix) |
| Tests | `tests/arrival.test.ts`, `objectives.test.ts`, `taxi.test.ts`, `cinematic-lines.test.ts` | **Rewrite / add**: talk always ends in yes, lines ≤ 100 chars, banned words, chain never empty, wallet arithmetic, patch offset matches `layout.py` |

## 8 Build steps

Each step runs in its own worktree and ends with `corepack pnpm -r typecheck` and `test` (plus
`uv run pytest` and `ruff` for the bake), a headless Chrome playthrough (screens and times), and
a merge only after review. Each step stands alone and leaves the game playable.

| Step | Scope | Done when |
| --- | --- | --- |
| **V3-1 Wallet and swap** | `src/wallet/` pure: balances, `swap(eur)`, `pay(sats)`, fee, day tally, never stuck; `prices.data.ts` (value, unit, source, confidence; D12 numbers); HUD wallet strip; the swap overlay (receipt, toast, idle auto-play) | unit tests for the arithmetic (2,281.04 € and 86,496 sats after Monday) and never stuck; strip and swap visible behind a dev hook |
| **V3-2 CONVINCE!** | `src/taxi/talk.ts` + `talk.data.ts` (objections, answers, letters, sticker shortcut, timeout); HUD view with the how-to card; taxi locked until the talk; fare in sats; `TAXI_LINES` rewrite; dev hook `?talk=1` | tests: yes after ≤ 3 objections, shortcut = instant yes, timeout works, every line ≤ 100 chars, banned words |
| **V3-3 Sunday** | chapter 7 reshoot without Gigi: s21 "Sunday." and bus, A3 note, A4 swap at the kiosk, A5 scooter and note, A6 solo coast road, A7, A8 handover on the scooter with the guide; then park, CATCH! (B2), move-in, dinner, sleep, Sunday day card, jump to Monday | intro plays end to end; airport to flat door ≤ 2:30; Sunday ≤ 3:30; Space skips every shot; reload resumes at the flat door |
| **V3-4 Câmara de Lobos patch** | `tools/bake/camara.py` from `airport.py` (about 1.0 × 0.8 km, 1:1, OSM ODbL + Terrarium, collage offset +1,900 / -200); `public/world-camara/` loader; tunnel portal at the bay edge; the cut in both directions; harbour rank and P taxi home | the backdrop and the patch line up (test against `layout.py`); walk and ride with collision from the tunnel mouth to the harbour; cut ≤ 5 s; P returns to the flat |
| **V3-5 Monday Walk** | Monday wake and chip; C2 to C3 (talk at the rank, ride, pay, Lido rank); Gigi at the Lido; rabbit guide skin; kick e-scooter tuning and rental row (unlock in sats); promenade route to the tunnel; tourist herd and bell; ride banter; BitBlitBoi and Shadrach | Lido to the Câmara harbour ≤ 2:30; no gap in the chip; leash line if the player turns back |
| **V3-6 Barbecue and match** | harbour barbecue set (Zé Espetada placeholder, grill, folding table); poncha payment; `pablo` / `play-match` / `won` at Câmara; FLX600 hook; `free-time` text; P home, sleep, Monday day card; `hear-pitch` and `lock-in` behind day gates | Monday guided ≤ 8 min to the free evening; no dead end after the match; chip never empty |

Outlook after V3-6: the Tuesday antenna run (6.5).

Asset needs (CC0 placeholders or built in code now, Meshy later only with a yes): Tó, Graça (600
avatars or the random-people pool), the kiosk, the tour bus, a white rabbit (rigged hop), kick
e-scooters, the tunnel portal, a folding table, a grill, Zé Espetada, tourist extras. All
invented. Gigi's model is BUILT.

## 9 Guardrails check

- **One next step:** the chip covers every beat from A3 to C15; from C14 on it never shows
  nothing.
- **Nothing can fail:** the swap plays by itself, CATCH! has the miss line, the talk always says
  yes, the rabbit waits, the match has LGTM, the balance never blocks.
- **Short:** about 30 m on foot in two days; own riding about 0.8 km (Sunday) and 1 km (Monday),
  all guided; the long stretches are cuts (coast road, tunnel, taxi).
- **Terms:** only "sats" and "Lightning" on these two days. Keys, the Timechain and the rest
  arrive in week 1.
- **Respect:** Gigi is the calm one with the clean lines; his only joke is "GM." in the
  afternoon, his own running gag. Zé is the expert host, never the punchline. Tourist jokes hit
  behaviour, never people's origins.

## 10 Open questions for Felix (6)

1. **Câmara de Lobos as a small playable patch?** A new baked world of about 1.0 × 0.8 km
   (airport pattern), entered through the seaside tunnel at the bay edge, or only a camera set
   where the barbecue spot is walkable?
   *Recommended: the playable patch.* Place 10 is a mission place anyway, and the bay alone
   cannot reach it (section 2).
2. **Walk time on Monday:** half past four, so the free evening at the harbour meets the sunset
   (about 18:00), or the morning?
   *Recommended: half past four.* Sunset light at the harbour, and Gigi's "GM." stays a joke.
3. **E-scooters:** a rental row with "Lightning here" stickers, 500 sats per unlock, or the
   cohort's own fleet for free?
   *Recommended: the rental row.* One more small sats payment, and the sticker shows that the
   island takes sats.
4. **The chef:** Zé Espetada (José Freitas, `STORY-BIBLE` §4.18) runs this first barbecue, with
   his proposed lines?
   *Recommended: yes, as a placeholder.* You change name and lines in one data file.
5. **The swap on Sunday at the airport:** Dona Graça's kiosk on the forecourt, before the
   scooter, or on Monday in the Old Town?
   *Recommended: the airport.* Swap early, then sats everywhere, and the first ride costs nothing.
6. **The Monday taxi as the persuasion ride:** the taxi to the Lido is the CONVINCE! ride (taxi
   locked until then, the scooter as the alternative), or does the talk wait for Tuesday?
   *Recommended: Monday.* It is the first ride that costs money, and Monday gets its first game
   at 0:10.
