# SEC Simulator: Game Design

Status 2026-11-20. Draft. Synthesis of three game-loop drafts, scored by three reviewers
(humour, learning, feasibility). Backbone: "Island Time" (highest total score). Grafted: the
humour system from "Zaps, Gags and Encounters" and the strongest learning moments from
"Knowledge as Progress". Fixed decisions live in `CLAUDE.md`; where this file disagrees, `CLAUDE.md`
wins. Everything marked "(assumption)" still needs Felix's yes.

## 1 Vision

You spend six weeks on Madeira in the Sovereign Engineering Cohort: walk, build, eat, play
table tennis, live with two flatmates and ship a demo every Friday. You learn Bitcoin, Lightning,
Nostr, Napplets, Mesh and FIPS because things break in funny ways and you fix them, not because a
lesson tells you to. The island is the star, the tone is a sitcom, the soundtrack is rap.

## 2 Pillars

| Pillar | Rule | Test |
| --- | --- | --- |
| Funny | Every session ends on a punchline (Daily Digest). Failure is the best scene of the week. | Every playtester laughs at least once. |
| Principle over protocol | Players grasp what each technology does and how they fit together; detail is optional. | A newcomer can explain the week's idea in one everyday sentence. |
| Learn by doing | No quiz screens. Knowledge is proven by using it, spotting a fake, or explaining it. | 70 % pass the teach-back without a hint. |
| Life sim | Clock, flat, flatmates, cowork, routines, relationships. Planning is light, never a spreadsheet. | At most 2 visible need meters. |
| Not linear | Few fixed anchors per week, everything else is threads, encounters and choices. | Routes differ for 3 of 5 testers. |
| No violence | No damage, no death, no game over. Water fights, ping-pong, cannons shoot water. | No combat clips or verbs in data. |

Hard rules: the player never flies (vehicles: on foot, scooter, boat, pirate ship). "Timechain",
never "blockchain" or "crypto" outside marked joke lines. The game never asks for a real `nsec`:
only NIP-07/NIP-46 or a throwaway game key. Real people only with opt-in.

## 3 Opening sequence

**First hour as built (round 26, Felix 2026-11-26 "playful, short, guardrailed").** The cinematic
intro replaces beats 0 to 3; then a guided chain with one goal at a time (docs/FIRST-HOUR.md):
ride 0.8 km from the seafront to the flat, a 15 s move-in (the scooter stays parked), the first
taxi ride to the cowork (Gigi pays), Pablo's welcome match to 5 that must be won (the coffee
hand after two losses, LGTM after three), Mapsky's pitch, the week 1 lock-in, then free time.
Words are explained in week 1, not in the intro. The beats below stay the long-term plan.

Target 12 min, every beat skippable. Beats 0 to 2 are greyscale, colour returns at touchdown
(from `CONCEPT.md`).

0. **Signup site** (2D overlay, 2 min). Fictional cohort page. Signup is character creation.
   - Avatar: your Street of SEC character via opt-in, or a neutral figure (`builder.glb`).
   - Key: NIP-07 or a throwaway game key. Gag: "We do not do passwords here. Here is your key.
     Never show this to anyone. Including us. Especially us."
   - "What do you want to build?": Bitcoin / Nostr / Hardware & radio / Art. Sets which NPCs
     follow you first and which idea sources glow.
   - Option "A better blockchain" turns the form red: "Did you mean Timechain? We will pretend we
     did not see that."
   - Submit shows "waiting for 1 confirmation, ~10 min"; a skip button appears after 10 s.
1. **Invitation email** (2D, 1 min). Inbox empty; the invite is in spam, between "Your Blockchain
   Opportunity!!!" and a fake invite that says "send us your seed to confirm". The real one is
   signed (check mark next to the sender's npub) and has no exclamation marks. Opening the fake
   gives a joke and a first hint, nothing else. Subject of the real one: "You are in. Pack light.
   Bring a laptop and an opinion." Choice: window seat (better view) or aisle (easier coffee).
2. **Flight and landing approach** (2 min, camera ride with one interaction).
   - Cabin announcement: "Please make sure your seed phrase is not written on the tray table."
   - Seat neighbour (anonymous, later in the cohort) says "blockchain"; you may correct him.
   - Crosswind: hold the coffee level with the mouse. Spill = stain on your shirt until Monday,
     NPCs comment. No penalty.
   - Window view: Desertas, east coast, the curve over the sea, the runway on stilts at Santa Cruz.
     Outside camera for touchdown. Tech: plane model on a spline over the existing 80 m far
     backdrop; touchdown hidden by a cut or dusk light. Runway detail patch only later.
   - Cabin claps. Neighbour: "Can I clap in sats?"
3. **Pickup by Gigi** (2 min). Arrivals hall. Gigi in his green suit holds a sign with your full
   npub, three metres wide; two passers-by help carry it. Outside: the orange Bitcoin scooter
   (Vespa style) with a trailer: your suitcase, a crate of antennas "for later", an espresso
   machine and a Bitcoin node in a fridge box "at 87 % sync, it has to come". He hands you the
   keys: "Never hand your keys to anyone. Except now." Then: "You drive, I navigate. I am a
   terrible navigator. That is why we have maps." He sits in the trailer next to the node.
   All Gigi lines are fiction, not quotes, and need his release.
4. **Ride to the flat** (3 min, scooter tutorial). The airport is outside the bay: a tunnel cut
   takes you from the airport road straight into Funchal (`tunnels.ts` exists) (assumption).
   Gigi talks from the trailer; at every bump he restarts the sentence. First idea card heard:
   "Your key is your login. Everywhere. Forever. No pressure." At each pothole an antenna falls
   off (scripted, no loose physics). The node never falls. Gigi: "Priorities." Leaving the road
   ends softly in a banana field; the farmer: "The original cold wallet. Do not leave it in the
   sun." Gigi gets off at the cowork ("See you tonight"), which shows you where it is.
5. **Moving in** (2 min). Old Town flat with inner courtyard first (assumption). Key box code is
   in the invitation. Unpack 3 of 6 items, each a small permanent perk: hammock (energy), coffee
   grinder (focus), speaker (mood, rap), laptop stand (building), goggles (sea), card deck
   (evenings). On the fridge: 24 words held by magnets.
6. **Flatmates** (2 min). Four Street of SEC roster characters (opt-in by registration; Felix
   2026-11-22), two per flat: BrainOrb and Franchovy in the Old Town flat, BitBlitBoi and Shadrach
   in the harbour flat. The move-in meets the Old Town pair; the harbour pair turns up at the first
   barbecue.
   - BrainOrb, the troublemaker orb: runs 14 AI agents, the over-eager clanker LGTM among them.
     "None of them knows where the relay is, but they all agree it is someone else's fault."
   - BitBlitBoi, the debugger: tests every spell twice. "Magic is code before you find the
     circuit underneath."
   - Franchovy, the chef: runs the grill, takes notes, doubts every LLM. "Your agent says the
     steak is done. Your agent has never eaten."
   - Shadrach, the early-net veteran: redraws one tattoo map a night and keeps old copies of
     everything.
   - Fridge seed: "Who wrote the seed on the fridge?" "It is fine, it is a testnet fridge." You get
     the seed card only by taking the note down and storing it, never by typing it.
   - First thread: BrainOrb needs help with the relay their agents cannot find. At the first
     barbecue Shadrach adds a second: he needs the cathedral for tonight's tattoo map.
7. **Cohort kickoff** (Sunday evening, 3 min) (assumption: kickoff on arrival day, Walk Monday).
   Cowork double-height annex. Order fixed by Felix: Gigi opens (why we are here), then Pablo
   (how the weeks work; placeholder host without likeness until opt-in), then Jin (logistics),
   and finally this week's captain is drawn from the 21 participants ("Some of you will sail. Not
   this week."). Then the first free evening:
   ping-pong, Barreirinha, or home. Sleep, first Daily Digest, save.

## 4 Core loops

**Moment (30 s to 3 min).** Walk or ride, see interest icons (speech bubble = talk, bulb = idea,
heart = relationship thread, die = minigame), go there, talk (2 to 4 answers) or do a micro
action (coffee, a rally, pet the cat). Yield is one of: an idea card step, a follow, a small
buff, or a gag stage advanced. Every action costs visible game time.

**Day (10 to 15 min real).** Five slots: morning 07-12, midday 12-14, afternoon 14-19, evening
19-23, night 23-07. Free roam runs the clock at 1 game hour ≈ 50 s (assumption); scenes and
dialogue pause it. Each weekday has one anchor (Walk, workshop, build, Demo Day): strongly
recommended, never mandatory. Two needs, bonuses only, no decay punishment:
- Energy (sleep): low means slower and fewer dialogue options ("Your brain is running on 3 sats.").
- Mood (sun, sea, viewpoints, friends): high mood improves explanations and unlocks cheeky
  options such as "Explain Lightning, but as a love song" (a short rap-cypher moment).
Coffee is a focus buff item, poncha is a cosmetic drink with an alcohol-free version; neither is a
meter. Day end: sleep in the flat, then the **Daily Digest**: NPCs post about your day (gossip,
zaps, a teaser, current running-gag stage). Then autosave. Save and load only happen in bed, so
scooter physics and NPC positions never need serialising.

**Week.** Mon Walk + barbecue, Tue/Wed workshops, Thu build, Fri Demo Day + courtyard barbecue,
weekend free (Section 5). Each week: one theme, one demo recipe, one barbecue minigame, one rap
track, one unlock. Demo result is never a grade: smooth, wobbly, or glorious failure. It sets
zaps and who follows you.

**Cohort (6 weeks).** Unlocks through experiences, never money: scooter day 0, pirate ship W1,
boat W3, submarine W6. Flat swap Old Town → harbour once, in a window after Demo Day W2 to W4; an event
triggers it (water damage, Gigi's spreadsheet), the player picks the Sunday (assumption).
Relationships: stranger → follows you → teammate → friend. Mesh nodes collected from W4 for the
FIPS endgame. W6 is a placeholder.

**Currencies.** Time (the real decision). In-game sats in a simulated wallet, never real, never lost
(earned by zaps, spent on coffee, poncha, boat rent, cosmetics). Idea cards (knowledge). Follows
(relationships, a hands-on Web of Trust: help BrainOrb and Shadrach hears about it in the Digest).

**Why it is not linear.**
1. Threads, not a quest chain: 6 to 8 offers per day on the cowork board and in the phone feed,
   only 2 to 3 fit. Ignored offers come back changed or expire with a joke in the Digest.
2. Every required idea card has at least 3 sources (workshop, person, world). Missing one costs a
   punchline, never knowledge.
3. NPC day schedules: Gigi mornings at the cowork, afternoons at the harbour, evenings at the
   Barreirinha; the relay operator only at night. Where you are when is the planning.
4. Anchors sync state, they are not gates. Miss the Walk: a flatmate retells it wrong ("Gigi said
   a private key is like... a fish? I was at the back. There was a goat."), the card lands as
   "Heard (garbled)" and you fix it later. Oversleep Demo Day: you demo from your phone in pyjamas.
5. Event deck: daily happenings drawn from a seeded deck with cooldowns (cruise ship blocks the
   view, fog at Monte, power cut in the Old Town, cat on the router). Seed = game day, so tests
   are reproducible.
6. Real choices: project from 2 to 3 pitches, team (who you helped helps you on Thursday), swap
   Sunday, who you spend evenings with.
7. Two difficulties (from `CONCEPT.md`): "Curious" (analogies) and "Builder" (real fields, hex).
Combinatorics stay small: threads use only local conditions (flag, day, place, relationship
level, card stage); weekly anchors reset the frame.

## 5 Week template

Monday Walk + barbecue and Friday Demo Day + courtyard barbecue are fixed by Felix. Tue to Thu
are assumptions.

| Day | Anchor | Free | Notes |
| --- | --- | --- | --- |
| Mon | Walk 09-13 (levada above Monte or elsewhere), barbecue 17-22 outdoors | afternoon | Pick 3 of 8 people to walk next to; each gives a different hook. Barbecue: grill game + weekly minigame + card game at dusk. |
| Tue | Workshop 09-12 (assumption) | rest | Workshop turns a card from Heard to Tried. |
| Wed | Workshop 09-12, pitches 12-13, pick team (assumption) | rest | Weekly happening most likely here. |
| Thu | Build 09-18 in three blocks (assumption) | evening | Each block can be traded for a thread. Evening: Pong vs "Latency" at the demo table. |
| Fri | Demo Day 14-17 in the annex; barbecue in the covered courtyard after | morning | Live demo, Q&A with trade-off questions, zaps. Party with rap cypher. |
| Sat | none | all | Island: cable car, toboggan, beach, water fight at the Lido. |
| Sun | none | all | Brunch, side threads, card-game night. Evening teaser in the feed ("Rumour: someone saw this week's captain buying rope."). |

Weekends are skippable (fast-forward to Sunday evening) to keep 6 weeks near 9 h.

**Example Monday, W2 (one route of many).**
- 07:00 Wake in the Old Town flat. Franchovy has been playing Minecraft since 03:00.
- 07:30 Coffee in the courtyard (focus buff). BrainOrb asks about last week's channel: spaced
  recall.
- 08:30 Scooter to Monte. 09:00-13:00 Walk: Pablo-placeholder hints at events, a cohort member
  calls relays "dumb mailboxes" (card Relay: Heard). A goat blocks the path (source of the
  garbled retelling for anyone who skipped).
- 14:00-16:00 Free: nap, ping-pong ladder at the cowork, or Monte gardens.
- 17:00-22:00 Barbecue at the Lido: grill game, cliff jump, first card-game round. The relay
  operator turns up after sunset.
- 22:00 Barreirinha or home. 23:30 Sleep, Digest: "People who were not invited are offended."

## 6 Six weeks

| Week | Theme | Core content | Friday demo | Barbecue minigame | Unlock |
| --- | --- | --- | --- | --- | --- |
| W1 | Maps | Bitcoin basics: keys, signatures, spending and change, timechain, Lightning channels | Pay the cohort's coffee via Lightning | Mountain-bike downhill from Monte | Pirate ship (in play from week 1) |
| W2 | Maps | Nostr basics: your key is your identity, signed notes, relays, zaps | Your client posts a signed note that all friends see | Cliff jump and water fight at the Lido | — |
| W3 | Napplets | Small apps that run inside a host and use your identity; content written only after reading the live NIP-5D and NAP text | Tool runs for the whole cohort (from `CONCEPT.md`) | TBD | Boat; flat-swap window open |
| W4 | Mesh | Radios that pass messages on without internet; line of sight from the real elevation model, hops, range, solar (concrete radio system, e.g. Meshtastic: assumption) | Network reaches district, city, then the Walk peaks | Drone scouting (device, player stays on the ground) (assumption) | Antennas from the trailer reappear |
| W5 | FIPS | Reach a peer by its key, whatever path carries it; mechanics only from the live FIPS text | "Unplug the internet": a message travels the island; first test balloon | Water cannons on the pirate ship deck | — |
| W6 | Secret finale | Player is captain. Old submarine, balloon launch station, orange mesh balloons take the network global. Keep secret from players. | Secret | Secret | Submarine |

Network scale grows with the weeks and is visible on the map: cowork (W1 to W2), district (W3),
city and the Walk peaks (W4), island and a test balloon (W5), global (W6).

"Maps" is never explained. Running gag: everyone answers "Why is it called Maps?" differently and
changes the subject (Pablo-placeholder: "Good question.", relay operator: "Because it is mapped.",
the cat yawns).

## 7 Learning design

**Principle over protocol (Felix, 2026-11-20).** The player should understand the principle of
each technology and how they work together, not the technical detail. Dialogue, puzzles and
checks use everyday pictures (a signed note, a water channel between terraces, a noticeboard, a
balcony relay). Field names, event kinds, NIP and BOLT numbers, raw transactions and hex stay out
of the main path; they live only in the optional Builder notebook for players who want them.
Every simplification is marked in the writer's notes and still has to be true at its own level.

**The big picture the player should leave with** (one sentence per week, building on the last):
1. W1: a key lets you prove something is yours without asking anyone; Bitcoin is money that
   works this way, and Lightning lets that money move fast between people who have opened a
   channel.
2. W2: the same kind of key is also your identity on Nostr; your notes are signed, and many
   independent noticeboards (relays) carry them, so no single one can silence you.
3. W3: small apps (napplets) run inside a host and borrow your identity instead of owning it
   (wording to be checked against the live NIP-5D and NAP text).
4. W4: radios can pass messages hop by hop without any internet provider; height and line of
   sight decide who can hear whom.
5. W5: FIPS lets you reach a person by their key over whatever path exists, so when the
   internet is unplugged the message still gets through the island mesh (wording to be checked
   against the live FIPS text).
6. W6: the same pieces scale from one building to the world.

The knowledge cards with sources live in `docs/KNOWLEDGE-BASE-AND-PROJECT-REVIEW.md` (B1 to B3,
N1 and N2, A1 and A2, M1 and M2, F1). Mapping: learning moment 1 is card N1 (signatures appear in
W1 and return in W2 for Nostr), moment 2 is card B3, moment 3 is card N2.

Every idea is a card with three stages: **Heard** (someone told you), **Tried** (you used it),
**Got it** (you applied it in a new situation or explained it). Plus "Heard (garbled)" from a
wrong retelling, which you must correct. Checks are diegetic only: (a) teach-back (an NPC says
something half wrong, you pick what is wrong), (b) apply it in a world puzzle, (c) building
block in the demo (missing understanding = funny failure), (d) Demo Day Q&A with trade-off
questions ("No solutions. Only trade-offs."). "Got it" cards resurface days later at barbecues
(spaced recall). The notebook links real specs (BIPs, BOLTs, NIPs, later NAP and FIPS text).
Every technical statement is checked against the spec text before it is written into dialogue.

### Learning moment 1 (W1, keys and signatures): "Mandatory Ping-Pong at 06:00"

- **Setup.** Tuesday morning a note hangs in the cowork, allegedly from this week's captain:
  "Mandatory table tennis at 06:00. Attendance will be checked." Below it: an npub and a
  signature. BrainOrb forged it.
- **What you learn.** A signature proves that the holder of the private key signed exactly this
  text. Name and profile picture prove nothing. The npub is public; anyone can copy it.
- **Play.** Three tools: look at the name, compare the profile picture, check the signature
  against the captain's known key. Only the third exposes the fake. (Builder notebook only: the
  event fields behind it.)
- **How the game knows.** Pick a wrong tool: you stand alone at 06:00 with the cat (gag, no
  penalty). Next day a second variant appears: changed text, the old valid signature copied
  under it. The card reaches "Got it" only when you also reject that one: you have tied the
  signature to the content, not to a pattern.
- **Echo.** Racoodni orders coffee on your tab with a copied npub; you find the order without a
  valid signature. Later the "stranger asks for your key, just to verify" check: the only right
  move is to refuse and show your npub.

### Learning moment 2 (W1, Lightning): "The Levada Channel"

- **Setup.** On the Monday Walk an NPC explains a channel as a levada between two terraced
  fields: a fixed amount of water is put in first (funding, one timechain transaction); water on
  my side can flow to yours; you cannot send more than sits on your side.
- **What you learn.** Capacity vs balance (local and remote), payments move balance without
  touching the timechain, multi-hop routing needs enough balance in the payment direction on every
  hop. Opening and a cooperative close are on-chain; everything between is off-chain.
- **Play.** Sluice minigame: route water over three terraces to the grill master you have no
  channel with, via Gigi who has channels to both. One route fails because the middle channel's
  water sits entirely on the wrong side. If a poncha tab is used as a second analogy, it is a
  prepaid deposit, never credit.
- **How the game knows.** Demo Day: the coffee payment fails on purpose. The map shows the
  water levels in each channel; you tap the channel that blocks. Two set-ups, two different
  endings:
  - **Reroute:** your usual route ends in a channel whose water all sits on the café's side, but
    one other channel into the café still has water flowing toward it (via a teammate). Find that
    route and the coffee is paid.
  - **No way in:** every channel into the café has its water on the café's side, so every route
    fails at the last step. Rerouting cannot help; the team has to change the water levels, for
    example by opening a new channel from you to the café (your side becomes the café's way in).
  Wrong fixes ("pay a higher fee", "wait for the next block") make BrainOrb try them: the coffee
  machine beeps faster each time. (Correction taken from the knowledge base review: an all-zero café
  cannot be solved by rerouting.) Teach-back next morning, Franchovy, notebook out: "So the café
  sees every coffee I bought on the timechain?" Q&A: "Why does it fail with 0 on your side when the
  channel holds 5?"

### Learning moment 3 (W2, Nostr relays): "Banned from the Lido Relay"

- **Setup.** Wednesday you beat the relay operator at table tennis. Offended, he bans you from his
  relay. Your barbecue invitation for Monday reaches nobody.
- **What you learn.** Your identity is your key, not the relay. Your notes are signed; relays
  are just noticeboards that store and hand them out. You tell everyone which noticeboards you
  post to and read from; your friends' apps look there. One board banning you changes nothing
  about who you are. (Builder notebook only: NIP-65 relay lists.)
- **Play.** The phone shows three noticeboards and where you and both flatmates post and read. You
  pin the invitation where BrainOrb and Franchovy read, drop the board that banned you from your
  list and tell everyone your new list.
- **How the game knows.** It checks the result, not the click order: both flatmates see the
  invitation. Counter-test: an NPC suggests "just make a new account on another relay". Agreeing
  loses your follows in the simulation and gets a friendly correction; refusing gives "Got it".
  Friday Q&A: "What happens to your followers if one relay bans you?"

### Further moments (sketches, same pattern)

- W1 UTXO and change: shopping for 21 at the Mercado with indivisible coins (5,000 / 12,000 /
  40,000 sats for a 9,300 sat bill). Forget the change output and the rest goes to the miner: the
  fishmonger becomes "Senhor Miner", wears a gold chain and greets you warmly every day. Transfer:
  the second shopping trip without help. Builder: raw inputs and outputs.
- W3 Napplets: no moment yet. Design it only after reading NIP-5D and the NAP text live.
- W4 Mesh: the grandmother next door has relayed messages balcony to balcony for 40 years. Get a
  message to the Barreirinha via balconies with line of sight. Then the line-of-sight planner on
  the real elevation model. Check: a cruise ship cuts a link; any working route counts. Digest:
  "Grandma is 3 hops ahead."
- W5 FIPS: the pirate ship carries a node. A message to its old "IP address" (a note at the
  berth) reaches the fisherman now moored there. Then a message to the ship's key hops over the
  nodes you placed in W4. Check: predict for three ship positions whether it arrives. Write the
  mechanics only from the live FIPS text. Chain keys (W1) → npub (W2) → node address (W5) only if
  that text supports it.

## 8 Humour

Humour is a system, not a list. Running gags have stages and pay off in any order; the event deck
has cooldowns; the Daily Digest closes every session on a joke. A humour bible (examples, banned
jokes, tone) is reviewed by Felix weekly, because AI jokes go flat fast.

Satire track (Felix): shitcoins, NFTs, banks and similar are mission material. Only invented
projects, tokens and banks, so the joke hits the pattern, never a real company or person. Mission
seeds (assumption, need Felix's review): a token promoter on the promenade sells "PonchaCoin" with
a roadmap drawn on a napkin and the player traces where the money goes; an NFT gallery at the
harbour sells a link to a picture of a boat while the real boat is right there; the island bank's
app is down for "scheduled maintenance" every time you need it, while a Lightning payment to the
café settles before the espresso is poured; a "Web3 consultant" pitches a blockchain for the
levada water rota and the cohort shows a shared spreadsheet does the job. **[F]** = needs Felix's
review before use (real people, insiders, alcohol, rude language).

### Running gags (staged)

| Gag | Stages and payoff |
| --- | --- |
| "There are no raccoons on Madeira" | Every NPC says it seriously while Racoodni walks past behind them. He steals antennas, cables, a charger. An account with no profile picture posts only antenna photos. W2: the only relay of a lazy demo is his bin behind the Mercado; the cohort stands around it with phones, he eats the event. W4: his nest on a ridge has perfect line of sight ("The raccoon did a better site survey than all of you."). W5: best mesh node in town. |
| The cowork cat | Lies on the router, Wi-Fi dies, "Proof of Purr" petting game; relay operator: "the only consensus mechanism this building has". A demo with a missing signature block pays the cat 21 sats; it "refuses to sign" and wears a Lightning collar until Sunday, demanding tuna zaps. W5 unplug day: the router goes cold, the cat moves to the solar node on the roof. Digest: "The cat understood FIPS without a workshop." |
| Falling antennas | Fall off the trailer in the intro; in W4 they hang on strangers' balconies, people "found" them. |
| Gigi's node | 87 % sync in the intro, never falls off anything, ever. "Priorities." **[F]** |
| The Timechain jar | Say "blockchain" or "crypto", pay 1 sat. Visitors fill it constantly. The plane neighbour says it in his first sentence. Weekly it buys a round. W6: richest wallet on the island. |
| "Why is it called Maps?" | A different non-answer per character, six weeks, never resolved. **[F]** |
| The relay operator never sleeps | 04:00 at the café, status "uptime 412 days". Coffee: "Thanks, I will cache it." "Sleep is a centralized service." When does he sleep? "I have a cron job for that." Catch him asleep at one exact hour: secret zap. |
| 21 ping-pong balls | Only 21 on the island, the ladder shows the count; one lost at sea per league night. W5: Racoodni returns all of them from his nest. Never a permanent loss. |
| Fridge signatures | BrainOrb and Franchovy sign fridge notes after yogurt theft. "Not your keys, not your yogurt." BrainOrb's signature is a doodle of an eyepatch and never verifies. Franchovy writes notes as commit messages: "fix: yogurt ownership race condition". |
| The orange dispute | Shadrach paints the roof terrace orange; BitBlitBoi holds up a colour meter: "That is not #F7931A, that is tangerine." A cohort-wide poll in the Digest. End: the wall in 21 shades of orange. |
| Senhor Miner | Gold chain grows one link per forgotten change output. |
| Coffee stain | From the landing until Monday; NPCs keep commenting. |

### Joke bank (one-offs)

- Safety card on the plane: "In case of loss of cabin pressure, secure your own seed phrase before
  assisting others." Pictogram: oxygen mask and 24 words on metal.
- npub sign so wide two passers-by carry it. **[F]** (Gigi)
- BrainOrb's demo: "It works on my machine." Gigi: "Then we ship your machine." BrainOrb floats
  their laptop to the demo in the trailer. **[F]** (Gigi)
- Shadrach's map: one square on screen. "The square is the internet before the corporations."
- Artist show at the Barreirinha: "Proof of Work", a single blinking LED, price 1 BTC, "the energy
  is the art".
- DJ David Clanker's mixer is a Lightning node; every track costs 21 sats value-for-value.
- Demo-Day cypher: the player rhymes on "Schnorr".
- Pong opponent "Latency" always reacts 200 ms late.
- Ping-pong is officially called "Mandatory Fun"; the ladder is signed, so cheaters get caught by
  learning moment 1.
- Shortcut over the Old Town stairs: the stair runner who does 400 steps every morning (card
  "Proof of Work").
- Cowork sign about FIPS and the cohort's nickname for it. **[F]** (rude insider)
- "Explain Lightning, but as a love song" at high mood.
- Banana field: "The original cold wallet. Yellow, offline, nobody can hack it."

## 9 Places

First slice = Funchal bay with Monte (8 of 21 locations). Cowork and flats are fictional, placed
plausibly in the centre.

| Place | Role | Notes |
| --- | --- | --- |
| Old Town flat | Start flat (assumption) | Inner courtyard: dinners, fridge gags, BrainOrb's relay. No line of sight, so it gets a relay thread in W4 instead. First slice: courtyard as outdoor space, rooms as a cut. |
| Harbour flat | Second flat after the swap | By the sea, roof terrace: seagull steals sandwiches, orange dispute, W4 node site with line of sight. Separately loaded scene. |
| Cowork | Hub | Old building, 4 storeys, double-height 1-storey annex for talks and Demo Day, covered Latin-American-style courtyard with the Friday barbecue. Old charm plus cyberpunk tech (routers, cables, screens). Thread board, ping-pong table, the cat. |
| Barreirinha Bar Café | Key location (location 5) | Largo do Socorro next to Igreja do Socorro; bar, church, viewpoint and beach complex below at the highest detail. Evenings, poncha, billiards, cypher parties, sunsets. |
| Harbour and marina | Boat (from W3), pirate ship (from W1) | Ship visible from afar earlier (curiosity). Fortress as landmark. |
| Mercado (market hall) | UTXO shopping, Senhor Miner | Lunch, free banana for a joke. |
| Cathedral and centre | Landmark, Shadrach's map thread | |
| Cable car and Monte | Walk start, toboggan, MTB downhill, gardens | Cable car valley station is a landmark. |
| Lido | Swimming, cliff jump, water fight, barbecue | |
| Airport | Intro only, via camera ride and tunnel cut | Outside the first slice. |

## 10 Characters

Sources: rigged game models in `G:\Github\naped_snow\local-models\blossom\` (24-joint skeleton
like `builder.glb` and `gigi.glb`, clips idle/walk/run, dev-only, not yet published), canonical
static models in `G:\Github\Demo-02\models\roster\`, registrations and lore in
`G:\Github\street-of-sec-assets\SEC08\`, roster snapshot in
`G:\Github\_work\nappelin-navatar-specs\site\hangar\rosters\sec.json`. Rule: real people only
with opt-in; every line for a real person is fiction and needs that person's release.

| Who | Role in game | Real person | Opt-in status | 3D model | Use now |
| --- | --- | --- | --- | --- | --- |
| Gigi | Host 1, pickup, scooter | yes | Registered on Street of SEC; Felix approved use in the green suit | In game (`apps/web/public/models/gigi.glb`, rigged) | yes |
| Pablo | Host 2 | yes | Missing; Felix asks him | none | placeholder host, no likeness |
| Jin | Organiser (with Gigi and Pablo) | yes | On the Street of SEC roster; roster use approved by Felix | rigged GLB in naped_snow | yes |
| Weekly captain | One of the 21 participants per week, 6 over the cohort; leads the week, owns the pirate ship for that week (assumption) | mixed | Roster characters approved; others fictional | roster models | yes |
| BrainOrb | Flatmate, Old Town flat; owns the clanker LGTM, troublemaker, skills library; takes the puzzle props (box, key, coins) | unclear (nym) | Registered on Street of SEC; flatmate role set by Felix 2026-11-22 | In game (`assets/models/roster/brainorb.glb`, `tools/assets/own.json`), static body without skeleton, floats and bobs | yes |
| BitBlitBoi | Flatmate, harbour flat; debugger, the "why" hint tier and "Bit, do it" | unclear (nym) | as BrainOrb | In game (`assets/models/roster/bitblitboi.glb`, rigged), on the harbour front at location 4 until the harbour flat exists | yes |
| Shadrach | Flatmate, harbour flat; early-net veteran, the "where" hint tier, keeps old copies | unclear (nym) | as BrainOrb | In game (`assets/models/roster/shadrach.glb`, rigged), next to BitBlitBoi | yes |
| Franchovy | Flatmate, Old Town flat; SEC chef at the barbecues (assumption), note taker, LLM doubter | unclear (nym) | as BrainOrb | In game (`assets/models/roster/franchovy.glb`, rigged) | yes |
| Player | You | — | own Street of SEC avatar via opt-in, else `builder.glb` | `builder.glb` rigged, in game | yes |
| FLX600 | Cohort member: the edgy, badly timed joke (2026-11-26; `npc/flx.data.ts`) | yes (Felix) | Registered | rigged GLB installed (`roster/flx600.glb`, own.json) | yes |
| SECrab | Avatar builder in a harbour shed, cameo | no (house character) | not needed | static GLB with one idle clip; no skeleton | yes (static/idle) |
| Honeybadger, Salt Monster, Farmer, handpacker | Cohort members (walk, barbecue, Q&A) | unclear (nyms) | Listed 3d-live with registration event in `sec.json`; no local registration file; game use not separately confirmed | rigged GLBs | yes (assumption: listing = opt-in) |
| Megatron | Cohort member | unclear | Only indirect (generated roster); verify against live roster | rigged GLB | no, until verified |
| Mapsky | Cohort member; best map person on the island, wants one central map app; W1 pitch, W2 talk "X Marks the Money" (`docs/MAPSKY.md`) | no (invented, Felix 2026-11-26) | not needed | cast stand-in `office_suit` (grey suit, glasses), in the cowork courtyard | yes |
| Invented NPCs | Relay operator, poncha host, DJ David Clanker, fishmonger, grandmother, trade-off philosopher, Racoodni, the cat | no | not needed | none | yes, once modelled |
| Rudi Ransom | Week 6 arrival with the submarine; week 1–5 cryptic messages | no (invented) | not needed; pun on ransomware, no real likeness | none | week 6 only, secret from players before then |

Not usable: generic humans in PalaceOfCulture (licence unconfirmed, contain combat clips), the
600 Billion crew (different world, no SEC opt-in), `flx` (SEC08; no SEC 3D, FLX600 covers Felix),
Preflight Live (test figure; at most a cameo). Full lore of the newer figures is only on live sec1;
their 2D art only on Blossom. No npubs or pubkeys are copied into game data.

## 10b Collectibles: the tech stack

The player collects real-world tech hidden or earned around the island and shows it on a shelf in
the flat (Felix). Each item has a one-line, everyday explanation of what it does and a link to the
real product or project, so players can find and build it after playing. Open-source hardware and
projects first, official project pages only, no affiliate links, no paid placement.

Starter list (assumption, to be checked with Felix): a Bitaxe (small open-source Bitcoin miner,
hums and warms the shelf), a Meshtastic radio (week 4), a router, a Bitcoin node, a hardware
signing device, a solar panel, a LoRa antenna, a Raspberry Pi. Funny touches: the Bitaxe heats the
flat's coffee; the router is always found under the cowork cat; the node shows "syncing" for a
whole week. Collectibles also feed the network: the radios and antennas you found are the ones
you later place on the peaks.

## 11 Minigames

Shared minigame frame first (enter, play, result, time cost, reward, retry without penalty).
Build order: Pong first.

| Minigame | Where / when | Notes | Size |
| --- | --- | --- | --- |
| Pong "Latency" | Demo table, Thu evening | Opponent reacts 200 ms late; teaches latency. Table tennis fallback. | S |
| Table tennis (mandatory) | Cowork ladder, 21 ranks, weekly | Timing and direction, no full physics first; relay operator plays better at night. Placed table exists in the props layer. | M (timing), L (3D physics) |
| Card game | Flat evenings, barbecues, rainy days | Felix's game in the pipeline; rules from Felix. Proposal: cards are trade-offs ("Privacy vs Convenience"), wins give follows (assumption). | TBD |
| Billiards "Coin selection" | Barreirinha | Rapier physics; numbered balls, pot balls summing to an exact amount. Fun first, no check. | M |
| Grill master | Every barbecue | Turn skewers in rhythm. | S |
| MTB downhill | W1 barbecue, Monte | Hold the line; no crash possible, off-track ends in a banana field. Reuses vehicle dynamics. | M |
| Cliff jump and water fight | W2 barbecue, Lido | Timing jump; water pistols at cardboard targets and friends who laugh back. | S/M |
| Drone scouting | W4 barbecue | Remote-controlled device, player stays on the ground (assumption, Felix decides vs "no flying"). Camera mode plus line-of-sight raycast on the heightfield; found ridges become node candidates. | M |
| Water cannons | W5 barbecue, pirate ship deck | Shoot water at buoys and the weekly captain's boat. | M |
| Levada sluices | W1 Walk | Learning moment 2. | S |
| Proof of Purr | Cowork | Pet the cat off the router; rhythm and patience. | S |
| Poncha mixing | Barreirinha | Pestle rhythm; alcohol-free version selectable. | S |
| Monte toboggan | Weekend | Two drivers steer, you give tempo signals. | M |
| Demo-Day cypher | Friday party | Rhythm game on the weekly track; lyric blocks are the week's terms. | M |
| Coffee on approach | Intro | Keep the cup level in crosswind. | S |
| Racoodni antenna hunt | Old Town | Follow tracks, no chase pressure; antennas count for W4. | S |

## 12 Systems to build (ordered)

| # | System | Size |
| --- | --- | --- |
| 1 | Game clock and calendar: slots, anchors, action time costs, coupled to existing day-night | M |
| 2 | Debug API on `window.__secsim`: `setDay`, `setSlot`, `setFlag`, `giveIdea`, `setNeed`, `startHappening`, `skipToAnchor` (agents test routes automatically) | S |
| 3 | Save/load at bedtime, local first; storage interface abstract for later signed Nostr events | S (local), M (Nostr) |
| 4 | Dialogue with ink/inkjs (MIT) as authoring format; conditions on flag, day, place, relationship, card stage; replaces placeholder lines in `apps/web/src/npc/data.ts` | M |
| 5 | Notebook and idea cards: Heard / Heard (garbled) / Tried / Got it, sources, spec links, recall triggers | M |
| 6 | Content tests (Vitest): every required card has ≥ 3 sources, no demo recipe unsolvable, term lint for "blockchain"/"crypto" outside marked joke lines | S |
| 7 | Needs (energy, mood) and HUD icons | S |
| 8 | Relationships and follows, gossip over the follow graph (text variants are content cost) | S/M |
| 9 | Event deck (seeded via `ctx.rng` from the game day, cooldowns) and thread board | M |
| 10 | Daily Digest feed UI | S |
| 11 | Minigame frame, then Pong, then grill | S + S + S |
| 12 | NPC day schedules: first as jumps between anchor points on slot change, out of sight; visible walking later (no pathfinding today) | M |
| 13 | Demo Day: recipe with few slots and several valid cards each, failure scenes, Q&A, zaps | M |
| 14 | In-game phone: map, feed, calendar, messages, wallet sim, mail (intro) | M |
| 15 | Intro 2D overlays (signup, inbox) | S |
| 16 | Scooter trailer (collision-aware, max 60° bend, G unhitches) and Gigi pillion pose; lost luggage scripted | S |
| 17 | Flight camera ride over the far backdrop, tunnel cut; runway patch later | M |
| 18 | Interiors: Old Town flat, harbour flat, cowork as separate scenes (Blender/Meshy) | L (assets) |
| 19 | Mesh planner with line of sight (simplified from terrDVM MESH-CALCULATOR), W4 | L |
| 20 | Audio: one rap track per week, day/night moods, cypher beat | M (content) |
| 21 | Napplet delivery check early: bundle size (Three.js, Rapier WASM, world data), storage and signing in the shell sandbox; read NIP-5D and NAP text live first | M |

Not planned: a second motorbike model (the scooter is the motorbike), card crafting at a
workbench, loose physics luggage, more than 2 need meters.

## 13 First vertical slice: "Three Days in Funchal"

Proves the loop, not the intro. Runs entirely in the existing bay with Monte.

- **Scope.** Short arrival on Sunday evening: signup and inbox as two simple 2D screens, then Gigi
  waits at the edge of the bay with scooter and trailer (no flight). Monday: Walk at Monte,
  barbecue at the Lido. Tuesday: workshop and a mini demo in the evening at the Barreirinha
  (instead of Friday).
- **In.** Clock with 5 slots; energy and mood; 5 NPCs (Gigi, BrainOrb, Franchovy, poncha host, DJ;
  Pablo and Captain as neutral placeholders); Old Town courtyard as outdoor space; cowork and
  Barreirinha as existing markers; learning moment 2 (Levada channel) with 3 sources and a
  teach-back; learning moment 1 part one (forged note); Pong "Latency" and grill; event deck with 4
  cards (cat on router, Racoodni, fog at Monte, cruise ship); Daily Digest; 5 gags from Section 8;
  local save; debug API for day, slot, flags.
- **Out.** Flight, second flat, table-tennis physics, billiards, card game, mesh, Nostr saves,
  real voices for Pablo and the weekly captains.
- **Pass criteria.** (1) Activity order in the debug log differs for at least 3 of 5 testers.
  (2) At least 70 % answer the channel teach-back correctly without a hint. (3) A game day takes
  10 to 15 min real. (4) Every tester laughs at least once (observed). (5) Nobody gets stuck,
  including testers who skip the Walk. (6) Automated route tests via the debug API cover all
  combinations of the slice's cards.
- **Order.** Clock, needs, debug API → save → ink dialogue → learning thread and gags as text
  (Felix checks tone) → event deck and Digest → Pong and grill. Second slice: intro with flight
  and pickup, because it is expensive and does not prove the loop.

## 14 Open questions for Felix

1. Answered 2026-11-20: organisers are Gigi, Pablo and Jin; each week a different participant is
   captain (6 of 21). The player is captain in week 6 (Felix). The pirate ship is in play from
   week 1. The week 6 finale (keep secret from players): the cohort finds an old submarine that still
   runs, builds a balloon launch station into it and launches orange weather balloons with mesh
   transmitters, taking the FIPS network global. Further details come from Felix.
   Network scale grows week by week: cowork, district, city, the Walk locations with
   transmitters on mountain peaks, a test balloon in week 5, global in week 6. The submarine
   arrives with an invented eccentric antivirus tycoon (fictional, no real name or likeness): hacker,
   cypherpunk, anti-state, showman, paranoid about surveillance. From week 1 on the player keeps
   receiving cryptic messages from him that point toward week 6 (breadcrumb thread).
   Each message practises the week's skill, so following the trail means using what you just
   learned:
   - W1: two signed notes arrive; one is forged. Verify the signature against his key to find the
     real one.
   - W2: the next hint is a Nostr event on a relay that is only reachable at night; add the relay
     and fetch it.
   - W3 to W5: coordinates of mountain peaks (where the mesh transmitters go), a radio frequency
     hint, and a photo of a submarine tower in a bay.
2. Pablo: does he agree to appear? Who releases lines written for Gigi, Pablo and Jin?
3. Do the organisers each lead a block of weeks, or do they share every week?
4. Flats: which one first, is the swap date fixed or player-chosen? (Who lives where is decided,
   `CLAUDE.md` "Flatmates".)
5. Tue to Thu: workshop, workshop, build? Kickoff on arrival Sunday evening, Walk Monday?
6. The card game: what is it, rules, repo? May its cards be trade-offs?
7. Drone at the barbecue as a remote device: compatible with "no flying"?
8. Do the registered nyms (Franchovy, BrainOrb, Honeybadger and others) count as opt-in for the
   game, or do we ask each one?
9. Tone limits: the FIPS nickname, the Timechain jar, jokes about real cohort members, poncha
   and age rating. What is off limits?
10. Is the flight a pure camera ride or with the coffee interaction? Is the tunnel cut from the
    airport into the bay acceptable?
11. Pace: game day 10 to 15 min, 1 game hour ≈ 50 s, weekends skippable?
12. Should the in-game signup site link to the real cohort signup (depends on brand clearance)?
13. How many cohort members in game (21, like the locations)?
14. W1 = Bitcoin, W2 = Nostr: confirmed?
