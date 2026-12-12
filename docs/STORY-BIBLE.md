# SEC Simulator: Story and Lore Bible

Draft 2026-11-27, written for agents and artists who have never seen the project. Docs only.
Source repo: `G:\Github\SECsim`, branch `feat/walkable-bay` (HEAD `dfb1e27`), read-only.
`CLAUDE.md` wins over every other file, this one included. Updated 2026-11-27 to Felix's
answers to the design questions (`DA` below); §9 marks each answered question DECIDED.

## 0 How to read this file

Every statement carries one of three tags:

| Tag | Means | Who may change it |
| --- | --- | --- |
| **[DECIDED]** | Felix said it. Source: a `CLAUDE.md` line (`C:N`) or a dated Felix decision. | Felix only |
| **[BUILT]** | It is in the game today. Source: a file under `apps/web/src/`. | Change the file, and keep this bible in step |
| **[CANON]** | Street of SEC roster text (`canon-lore.json`, sec1). C:56 allows the characters; a canon sentence is not by itself a game rule. | The character's owner |
| **[DESIGN DOC]** | From a repo design doc (`GD`, `DD`, `MG`, `docs/CONCEPT.md`), not a Felix decision and not built. | Felix |
| **[PROPOSAL]** | New in this bible, or from an older doc Felix has not confirmed. | Felix says yes or no. Never present it as decided |

`[F]` marks a single line Felix must review. **INTERNAL** marks spoilers. Week 6 and the China
device are secret from players. Nothing marked INTERNAL may go into a client string, an asset
name or public material (`docs/MESH-GAMEPLAY.md` §14 has a test for this).

Paths: `C:` = `CLAUDE.md`. `src/` = `apps/web/src/`. `GD` = `docs/GAME-DESIGN.md`. `DD` =
`docs/DEMO-DAY.md`. `MG` = `docs/MESH-GAMEPLAY.md`. `FH` = the round 26 first-hour audit
(`scratchpad\r26\FIRST-HOUR.md`, not in the repo). `DA` = the bullet "Design answers (Felix,
2026-11-27)" in `CLAUDE.md`, cited by its topic (for example `DA` ship).

### 0.1 Hard rules (DECIDED unless a rule says otherwise)

1. **No violence** (C:13) [DECIDED]. Water fights, table tennis, minigames. No weapons, no raids
   on people. [DESIGN DOC, follows C:13]: no captivity words ("escape", "trapped", "prison";
   `DD` §1); the ship's cannons fire water (`docs/CONCEPT.md:42`, `GD:25`).
2. **No flying** for the player (C:18). Drones and balloons are devices. The player stays on the
   ground or on a vessel.
3. **Red thread: separation of money and state** (C:15). Every week, mission and talk ties back
   to it.
4. **Principle over protocol** (C:46). Everyday pictures in the game. Field names, NIP and BOLT
   numbers only in the optional Builder notebook.
5. **Learning is optional** (C:40). Every lesson can be skipped with a funny shortcut or a
   character who solves it for you.
6. **Playful, short, guardrailed** (C:45). There is always one clear next step. Terms such as
   npub and Timechain are explained in week 1, not in the intro.
7. **Real people only by opt-in** (C:56, C:61, Caution section). Registration on Street of SEC
   counts as opt-in. People from outside, public figures included, appear by name only through
   their own words or works taken over 1:1 with the source (Felix, 2026-12-09): nothing invented,
   no hate taken over, no likeness without opt-in. Invented types keep their pun names (Rudi
   Ransom, Olando Rinaldo; Felix, 2026-12-09).
8. **Satire hits invented targets** (C:48): fictional banks, tokens and projects only.
9. **English everywhere** (C:86). Say "Timechain", never "blockchain". Never call Bitcoin
   "crypto".
10. **Vibe** (C:51): San Andreas, rude, crude and self-ironic. **[DECIDED]** (`DA` tone,
    2026-11-27): never jokes about individuals; cliché jokes and puns are welcome; Gigi and
    Pablo lead the cohort and joke, but subtly. Claude's reading of the rest (not yet confirmed):
    punch at what people do and sell, not at who they are. No jokes on ethnicity, indigenous
    peoples, minorities, religion, disability, gender or sexuality. No slurs, no real private
    persons. Clichés about behaviour are fine, the way a group tells them about itself.
11. **House spellings** [DECIDED] (`DA` spellings, 2026-11-27): "web5" (one word) and "NGU".
    `apps/web/tests/canon.test.ts` keeps "web 5" and "number go up" out of `src/`.

---

## 1 The myth: cypherpunk pirates of Madeira

**[DECIDED]** Felix, 2026-11-27 (C:49): the lore is cypherpunk pirate lore because it fits Madeira
best. The cohort is a crew, the cowork is their port and the weeks are a voyage. The lore
carries the red thread.

**[CANON]** The Street of SEC canon already holds the pirate code. Every entry in
`canon-lore.json` (sec1, opt-in roster) uses one of these wordings:

- "Every SEC member is a nonmilitaristic cyber-pirate." (Franchovy, FLX600)
- "They raid locked systems for knowledge, not people; no captain owns the street." (BrainOrb)
- "They map and raid locked knowledge to free the next traveler, never to command them." (Gigi)
- "not a conqueror, but a breaker of locked assumptions who brings useful knowledge back to the
  commons" (Franchovy)

This is the spine. The cohort's pirates **copy, open and share**. They never take from people.

### 1.1 Real sea history (sourced)

Facts the myth stands on. Check the confidence column before writing a game line.

| # | What happened | Confidence | Source |
| --- | --- | --- | --- |
| H1 | In 1418 João Gonçalves Zarco and Tristão Vaz Teixeira, captains working for Prince Henry, were blown off course and named the island Porto Santo ("holy harbour") in thanks for surviving. The next year they reached the larger island and called it Madeira ("wood"). | high | [Wikipedia: Madeira](https://en.wikipedia.org/wiki/Madeira), History › European exploration |
| H2 | Settlement began around 1420 to 1425. The islands were split into three hereditary captaincies: Funchal, Machico and Porto Santo. Zarco founded Funchal's core. | high | [Wikipedia: Madeira](https://en.wikipedia.org/wiki/Madeira); [Wikipedia: Funchal](https://en.wikipedia.org/wiki/Funchal) |
| H3 | Sugar: by 1490 Madeira was the principal source of Europe's sugar. Enslaved workers were critical to the boom, perhaps 2,000 of 20,000 people at its peak around 1500. | high | [Wikipedia: Madeira](https://en.wikipedia.org/wiki/Madeira), "Sugar island", "Enslaved labour" |
| H4 | Columbus: in 1478 the Centurione merchants sent him to Madeira to buy sugar. He married Filipa Moniz Perestrelo (m. 1479), daughter of Bartolomeu Perestrelo, donatary captain of Porto Santo. | high | [Wikipedia: Christopher Columbus](https://en.wikipedia.org/wiki/Christopher_Columbus) |
| H5 | 1566: French corsairs under Bertrand de Montluc sailed from Bordeaux, first sacked Porto Santo, then sacked Funchal for fifteen days, "after which little remained". Montluc died of a wound received there. | high (dates, leader); low (fleet size, casualties) | [Wikipedia: Funchal](https://en.wikipedia.org/wiki/Funchal); [Elucidário Madeirense: Saque dos Franceses](https://elucidariomadeirense.pt/en/articles/3270); scholarly: Brehm and Trindade, "The Plundering of Funchal in 1566", Arquivo Histórico da Madeira |
| H6 | In 1567 the military architect Mateus Fernandes III was sent to rebuild Funchal's defences (map of 1573). The Fortaleza de São Tiago in the Old Town dates from about 1614, per an inscription on its original gate; rebuilt 1767 (Elucidário article 1439). It was built against corsair raids, was used by the military until 1990 and housed the contemporary art museum from 1992 to 2015. Sources disagree on who built it. | high (date, purpose); low (builder) | [Wikipedia: Funchal](https://en.wikipedia.org/wiki/Funchal); [Madeira culture directorate](https://cultura.madeira.gov.pt/en/são-tiago-fortress); [Visit Madeira](https://www.visitmadeira.com/en/what-to-do/culture-passionates/heritage/monuments-and-architecture/fortress-of-sao-tiago/) |
| H7 | 1617: Barbary raiders carried off more than 1,800 people. | high | [Wikipedia: Madeira](https://en.wikipedia.org/wiki/Madeira) |
| H8 | Wine: in the 18th century vineyards replaced sugar, and English merchants dominated the trade. Wine that crossed the tropics in a ship's hold came back better: *vinho da roda*, "wine of the round voyage". Until the late 19th century it was not thought good unless it had crossed the tropics twice. The origin, a forgotten cask that returned, is legend. Today's *estufagem* imitates the voyage. | high (trade, practice); legend (origin) | [Wikipedia: Madeira](https://en.wikipedia.org/wiki/Madeira); [Decanter guide](https://www.decanter.com/wine-travel/madeira-the-guide-94263/); [Wine Anorak](https://wineanorak.com/?p=30866) |
| H9 | Britain occupied the island in 1801 and again from 1807 to 1814. | high | [Wikipedia: Madeira](https://en.wikipedia.org/wiki/Madeira) |
| H10 | Telegraph: a submarine cable linked Madeira to the mainland on 26 September 1874. It was part of the line from Lisbon (Carcavelos) via Madeira and São Vicente (Cape Verde) to Pernambuco (Brazil), laid by the Brazilian Submarine Telegraph Company with the cable ship *Seine* (atlantic-cable.com). On the first laying the cable broke about 100 miles off Madeira. A second Lisbon to Madeira cable followed in 1882 to 1884. | medium (date and route agree across sources; the company name and second date vary) | [Elucidário: Submarine Cable](https://elucidariomadeirense.pt/en/articles/615) (the page returned 404 on 2026-11-27; the citation comes from the search index); [Elucidário 3461](https://elucidariomadeirense.pt/en/articles/3461); [Royal Museums Greenwich](https://www.rmg.co.uk/collections/objects/rmgc-object-1138162); [Revista Pesquisa FAPESP](https://revistapesquisa.fapesp.br/es/cuando-se-instalo-el-primer-cable-telegrafico-transatlantico-en-brasil/) |
| H11 | Funchal today is a major stopover for Atlantic cruises between Europe, the Caribbean and North Africa. | high | [Wikipedia: Madeira](https://en.wikipedia.org/wiki/Madeira), lead |

Not verified, so do not use yet: the building in Funchal that housed the cable station, the
1566 fleet size and death toll, and any "pirate treasure" legend.

**Overlap with Felix's own talk.** `docs/HISTORY-OF-MAPS-TALK.md` already uses H2 and H3
("rehearsal island", the captaincies, the sugar prototype). `docs/MAPSKY.md` §0 keeps this
material out of Mapsky's mouth. Rule **[PROPOSAL]**: the captaincies and sugar belong to Felix's
talk and the Builder notebook. Only Felix's talk tells them in full. Other scenes may point at
them in one line.

**Dark history [DECIDED]** (`DA` dark history, 2026-11-27): there were slaves on Madeira once
(H3). Felix's framing: today the time thieves keep that servitude out of sight through
inflation. **Claude's reading for the text [PROPOSAL, F, to be confirmed]:** real historical
slavery is stated plainly and seriously, in one sentence, never joked about and never equated
one-to-one with inflation. The bridge is the empire's method, not the victims' suffering: "The
empire learned to take without chains." H7 (the 1617 abductions) is handled the same way. H5
(the 1566 sack) is not re-enacted; the game uses it only as the counter-example of what this
crew is not. Where it appears: one plain notebook sentence and Felix's talk; the bridge line at
most once in the main path (proposal: Shadrach, W1).

### 1.2 From history to myth

**[PROPOSAL]** throughout, except where a row says otherwise. Each row gives the real fact, what
the cohort tells itself, and where the player meets it.

| Real (1.1) | The cohort's myth | In the game |
| --- | --- | --- |
| H1 Blown off course into a holy harbour | **The Zarco Drift.** Nobody plans to join the crew. You get blown off course, out of a grey office, and wash up in Funchal. Every crew member has a drift story. | Intro [BUILT]: the note pulls the player out of Branch 384 (`src/cinematic/script/lines.ts`). Barbecue question "What blew you here?" gets one answer per character [PROPOSAL]; only Qiao Lan's is written (§4.10), the rest are to be written per character. |
| H1 Madeira means wood | The cowork's 1890 timber beams "are the island's original name". | Lock-in room look (`DD` §1); one Shadrach line. |
| H2 Hereditary captains | **The Rotating Captain.** The old empire handed captaincies down to sons. The crew hands the captaincy on every week, and nobody keeps it. "No captain owns the street." (canon) | **[DECIDED]** a different captain each week, 6 of 21, the player in week 6 (C:55). The history is Felix's talk material: one line at most outside it. |
| H4 Columbus came for sugar and married into Porto Santo | **The old empire's errand boys stopped here.** Madeira was the waypoint where empires refuelled on their way to take things. The crew stops here on its way to give things back. Columbus is never a character. | Builder notebook only, plus one Shadrach tattoo line [F]. |
| H5 The 1566 sack | **Montluc's Mistake.** The last pirates who came by force took everything and left walls behind. The crew comes with copies and leaves code. The pirate code's first rule exists because of him: "Raid systems, never people." | One Shadrach line (the history keeper, §4.7) or the Builder notebook [F]. Not in Gigi's mouth: his lines stay light. No raid scene. |
| H6 The fort built against pirates | **The fort's irony.** The cohort mounts its antenna on a wall that was built to keep pirates out. The fortress cat lets them. | **[BUILT]** perch "Fortress wall", host "the fortress cat" (`src/mesh/lines.data.ts`). |
| H8 Wine that improves on a round voyage | **Vinho da roda, packet edition.** A message that travels hop to hop and comes back intact is "wine of the round voyage". Store-and-forward as a picture. | W4 barbecue toast; a Builder note on store-and-forward [PROPOSAL]. |
| H10 One cable, one company, 1874 | **The Cable.** In 1874 the island got its first fast line to the world, owned by one company and running through one wire that broke on its first try. The Time-Savings Bank still thinks that is how networks work. | W4 lock-in [BUILT as design]: "The bank cut the cable 'for efficiency'" (`DD` §8). W5: "Swap the carrier, keep the address" (`DD` §8). |
| H11 Cruise stopover | **The Cruise Herd.** Behaviour clichés [DECIDED as allowed, C:51]: "all of Madeira" in four hours. *MS Scheduled Maintenance* cuts a mesh link on a timetable. | **[BUILT as design]** `MG` §8 M7. |

### 1.3 The crew's symbols

| Symbol | Status | Description |
| --- | --- | --- |
| **The flag** | **[DECIDED]** (`DA` flag, 2026-11-27) · **[BUILT]** world flag | The cohort's logo, the Sovereign Engineering mark from soveng.com (a ship from the bow, two sails, a pennant, a bolt in the hull, a ring and two wave bars), in orange `#f7931a` on black cloth (`src/world/layers/harbour/flag.ts`, paths in `src/world/soveng-logo.ts`). The same mark hangs on the cowork signs. The Bitcoin B may still appear at locations. Open: the intro inset and the zine still show the older orange flag without a skull (`src/cinematic/art/insets.ts:32`, `src/cinematic/zine/pages.ts:82`). The brand is not public yet (C: Caution). Never bones or weapons. |
| **The ship** | **[DECIDED]** pirate ship in play from week 1, replaces the yacht (C:18, C:55); name **Zarco's Drift** (`DA` ship, 2026-11-27) · **[BUILT]** three-master at the marina mole (`src/world/layers/harbour/ship.ts`) | Plaque "ZARCO'S DRIFT · est. last Tuesday · now running web5.2" (`ship.ts`, `SHIP_PLAQUE`), hull name in `src/mesh/lines.data.ts`. The name ties to H1: the crew drifted here like Zarco. **[DECIDED]** it is repaired and pimped in the first weeks, and those repairs are missions (§3.3). |
| **Letter of marque** | **[DECIDED]** (`DA` pirate pictures, 2026-11-27) built on the decided seal stone | Historically a government licence to raid. The crew's version is **issued by yourself**: your seal. Nobody signs it for you. Line: "A letter of marque, signed by nobody but you. The old empire hated those." |
| **The seal stone** | **[DECIDED]** Felix, 2026-11-26 (C:43) | A stone engraved on the outside with "600 000 000 000" and "www.600.wtf". The stamp face on the other side carries the key pattern the player rolled with the die. "Never lend the stone." It is the player's letter of marque. |
| **The pirate code** | Lines 1-3 **[CANON]** wording (paraphrased from `canon-lore.json`); lines 4-5 and the list itself **[PROPOSAL]** | Painted on the courtyard wall, five lines: 1. Raid systems, never people. 2. Bring the cargo back to the commons. 3. No captain owns the street. 4. Your seal, your word: sign what you say. 5. Keep a copy. |
| **Codes** | **[PROPOSAL]** | The crew's slang. "gm" works at any hour [BUILT, intro `s11b`]. "Ours." [BUILT, `s15`] answers "Whose is that?". "Fair winds" ends a Demo Day [BUILT as design, `DD` §7]. "Arr" only on the result card [BUILT as design, `DD` §7.10]. Flag signal: an orange flag on a roof means "node here". |
| **The logbook** | **[PROPOSAL]** | Shadrach keeps copies and Qiao Lan keeps the ship's log (§4.10). Copies are the crew's treasure. |

### 1.4 The enemy is a habit: the old empire

**[DECIDED]** The grey gentlemen and the Time-Savings Bank come from Michael Ende's *Momo* and
were introduced in the intro (C:43). The zine's field guide says it outright [BUILT,
`lines.ts` `zine.back.foot`]: "Grey Gentlemen: not people. Habits." The four habits on that
page are "They 'save' your time.", "They print more money.", "They read your postcards." and
"They hold the off switch."

**[DECIDED]** (`DA` pirate pictures, 2026-11-27) The pirate reading: the bank is the treasury,
the grey gentlemen are its tax collectors, the seal stone is a self-issued letter of marque. The
details below stay [PROPOSAL].

- **The Time-Savings Bank is the old empire's treasury.** It does not conquer. It "saves" for
  you, prints for itself and keeps the only ledger. Its branch numbers come from the intro
  (Branch 384, `lines.ts`).
- **The grey gentlemen are its tax collectors.** They do not take your gold. They take your
  time, offer a convenient central service, and invoice the outage. In the open world they are
  never people you defeat: they get paler, turn into outlines, and leave a bowler hat behind
  ("Unclaimed.", intro `s20`). This bridges to Mapsky's W2 talk: "The oldest surveys were not for
  travellers. They were for tax collectors." [BUILT, `src/talks/mapsky.data.ts`]
- **Their navy is a timetable.** Scheduled maintenance, "three to five business days", the
  on-hold jingle.
- **Their weekly offer** is the same trick in new clothes. [BUILT as design: `DD` §8, `MG` §8]

| Week | The bank's central offer | Why it fails |
| --- | --- | --- |
| W1 | "Bank Rules: unlimited coins, ask us", the money printer, a master key, key recovery | Every node checks the rule book itself |
| W2 | *GreyBoard*: "One board for everyone. We decide what is shown." | Your key is your name. Post elsewhere |
| W3 | *Grey App Store*: "We hold your key for every app." | Napplets hold no keys. The shell signs |
| W4 | *EfficiencyNet*: one grey tower, "we hold the key for you" | One way out is no way out |
| W5 | *Central Address Registry*: "Three to five business days." | Peers find each other without a registry |

Agent names follow the pattern "Agent TSB/21/b" (`DD` §1; conflicts with INTRO rule 14, see
WG §12.2). Never use a real bank.

---

## 2 Premise and red thread

**Logline [PROPOSAL]:** a grey office worker gets a sealed note from nobody, drifts to Madeira,
and spends six weeks with a crew of cypherpunk pirates who build things nobody can switch off.
Under their rules nobody owns the money, the map or the network, and the player ends up as
captain.

**Premise [DECIDED / BUILT]:** a life simulator in the browser. You fly in, Gigi picks you up on
an orange scooter, you move into a flat and ship a demo every Friday. You walk on Monday, play
table tennis in between, and learn Bitcoin, Nostr, napplets, mesh and FIPS through play
(C:12-21, C:37-45; `README.md`).

**The red thread as a voyage [PROPOSAL]:**

| Leg | Who holds the power | What the crew does |
| --- | --- | --- |
| Port of departure (intro) | The treasury holds your time, your money and your off switch | You decline, pack your keys and drift |
| W1 Money | The treasury prints and keeps the only ledger | Your own key, a ledger everyone checks, coins nobody reprints |
| W2 Voices and maps | One board decides what is shown; one map server draws the land | Your key is your name; Mapsky's central map falls over and copies save it (C:15) |
| W3 Tools | One store holds your keys for every app | Small apps borrow your identity and never own it |
| W4 Network | One tower and one cable carry every message | Radios pass messages roof to roof, peak to peak |
| W5 Address | One registry hands out addresses | You reach a peer by who it is, not where it sits |
| W6 The world (INTERNAL) | Nobody | The same pieces go global |

The one-sentence takeaway [DECIDED in spirit, C:15]: *money, maps and networks work better when
no single power controls them.*

---

## 3 The world

### 3.1 The island

- **[DECIDED]** Real terrain, the city similar and beautiful, not identical. No scans (C:16, C:63).
- **[DECIDED]** Compact collage island (C:62). Funchal bay is kept at 1:1, every landmark keeps a
  1:1 patch, and the land between is cut out. Accepted layout v5: about 174 km², axis ratio 2.11.
  Seams are hidden by tunnels, ridges and the cloud belt (800 to 1600 m). Details:
  `docs/WORLD-COLLAGE.md`.
- **[BUILT]** The first section is Funchal bay with Monte, 4.7 × 6.0 km. 21 mission places are
  listed in `data/locations.json`: 1 Airport, 2 Cowork, 3 Flat, 4 Harbour and Marina, 5
  Barreirinha Bar Café, 6 Market Hall, 7 Cathedral, 8 Cable Car and Monte, 9 Lido, 10 Câmara de
  Lobos, 11 Cabo Girão, 12 Rabaçal / 25 Fontes, 13 Pico do Arieiro, 14 Pico Ruivo, 15 Machico, 16
  Ponta de São Lourenço, 17 Santana, 18 São Vicente, 19 Paul da Serra, 20 Porto Moniz, 21 Ponta do
  Pargo lighthouse. The list is still marked as a proposal in the file.
- **Pirate geography [PROPOSAL]:** Porto Santo is on the horizon and is the ship's dream voyage:
  Zarco's island and the crew's "holy harbour". It is not a playable patch today (open question).
  The Desertas lie east (`docs/CONCEPT.md` lists them for the pirate ship).

### 3.2 Places that carry the story

| Place | Status | Story role | Look and feel for artists |
| --- | --- | --- | --- |
| **Cowork, the crew's port** | **[DECIDED]** C:53, fictional, central (C:65); **[BUILT]** place 2 with courtyard, table tennis and NPCs | Home port. The cohort board, the cat on the router, the antenna crate, the lock-in. Every Friday barbecue in the covered courtyard. | 4-storey old building. Covered courtyard in Latin American style. Old-building charm with cyberpunk tech: terracotta floors, azulejo dado, timber beams, cables through the chandelier, orange LED strips (`DD` §1). |
| **The annex, the great cabin** | **[DECIDED]** C:53; **[BUILT]** 13 × 26 m, 8.8 m high (`src/world/layers/landmarks/sites.ts`) | Talks, Demo Day, the lock-in room. [PROPOSAL] called "the great cabin" in crew slang. | Double-height hall, stucco rosette with a disco ball, a wardrobe from 1890 as the node rack. |
| **Old Town flat** | **[DECIDED]** C:38, C:57: BrainOrb and Franchovy, inner courtyard | First home. Fridge seed gag, flat key "Self-custody starts at home." [BUILT, `src/objectives/data.ts`] | Courtyard with a lemon tree; no line of sight, so it gets a relay thread in W4 (`GD` §9). |
| **Harbour flat** | **[DECIDED]** C:38, C:57: BitBlitBoi and Shadrach, by the sea, roof terrace | Second home after the swap. Orange-paint dispute, roof node. | Not built yet. BitBlitBoi and Shadrach stand on the quay by the ship's berth for now [BUILT, `src/npc/data.ts` `HARBOUR_PAIR`]. |
| **Harbour, marina and fortress** | **[BUILT]** place 4, ship, boats | Where the ship lies; where the voyage starts and ends. The fortress (H6) is the landmark. | Mole with a walkway, the three-master at its berth. |
| **Barreirinha Bar Café** | **[DECIDED]** C:64, key location at the highest detail | The tavern. Poncha, billiards, cypher parties, sunsets, the Friday night side quests (`docs/FUNCHAL-AFTER-DARK.md`). | Next to Igreja do Socorro on Largo do Socorro, the viewpoint above the beach complex. |
| **Market Hall** | **[BUILT]** place 6, mesh perch | Shopping for 21; Senhor Miner (`GD` §7). | Fish hall roof that "smells of tuna" (`src/mesh/lines.data.ts`). |
| **Cathedral, Monte, Lido** | **[BUILT]** places 7, 8, 9 | Tattoo-map thread, cable car and toboggan, water fight and cliff jump. | — |
| **The peaks** | **[DECIDED]** PR1 ridge, Arieiro to Ruivo (C:62) | W4 and W5 transmitter sites; the view of the whole voyage. | Above the cloud belt. |

### 3.3 The pirate ship

- **[DECIDED]** In play from week 1 (C:55). Mobility is on foot, motorbike, boat and pirate ship;
  the pirate ship replaces the yacht (C:18).
- **[BUILT]** A three-master at the marina mole (`ship.ts`; CC0 "Dutch Ship Medium", `docs/ASSETS.md`).
  You cannot sail it yet (`README.md` status).
- **[BUILT as design]** The best mesh station in the fleet, with a 25 m mast and a generator
  (`docs/MESH-BALLOONS.md`). Stage 3 of the mesh puts its mast to work as a moving node (`MG` §6).
- **[DECIDED]** (`DA` ship, 2026-11-27) Name: **Zarco's Drift**. The ship must first be repaired
  and pimped in the first weeks, and those repairs are missions.
- **[PROPOSAL]** Running joke: once patched, the ship sails, but badly: it circles the bay,
  takes the wrong tack, and LGTM steers it into the same buoy twice ("We build web5 on a ship
  that only turns left."). The only crew member who can actually sail is Qiao Lan (§4.10); with
  her at the helm it goes straight. W5 (stage 3) is the first **long** voyage along the coast,
  not the first departure. Vinho da roda is the ship's motto: what comes back from the round
  voyage is better.
- **[PROPOSAL]** On deck: one water cannon per side (the W5 barbecue minigame, `GD` §11), a
  hammock row, a galley grill, a mast with the cohort's flag and an antenna.

**Repair and pimp missions [PROPOSAL, F].** Each is short (C:45), never blocks progress on a
lesson (C:40) and teaches its week by doing. The ship is a wreck at the mole when the player
arrives ("Is that a pirate ship?" "Ours." "It floats?" "Mostly.").

| # | Week | Mission | What the player does | Principle, everyday picture |
| --- | --- | --- | --- | --- |
| R1 | W1 | **Bilge Day** | Pump the hull dry with a hand pump (rhythm minigame, solves itself after a while); Honeybadger finds the old generator | none (warm-up, no lesson) |
| R2 | W1 | **Whose Boat?** | A grey "repossessed" tag of the Time-Savings Bank hangs on the gangway. The crew signs the new log with their seal stones; the tag gets "Unclaimed." | Your seal is your letter of marque; signing |
| R3 | W1-W2 | **New Canvas** | Buy sailcloth and rope at the chandlery and the Market Hall; pay in sats; a change mistake feeds Senhor Miner's chain | Money you hold yourself |
| R4 | W2 | **Hoist the Colours** | Paint the logo flag with Franchovy and hoist it; the harbour board refuses to list the name, so the crew posts the name as signed notes on many boards | Your key is your name; many relays |
| R5 | W3 | **Galley Upgrade** | Fit the grill at the stern with the barbecue chef (§4.18); the galley order list runs as a small napplet in the crew's host | A borrowed sail: an app that borrows your identity |
| R6 | W4 | **Masthead Node** | Haul an antenna up the 25 m mast; Qiao Lan ties it off with the netting knot | The ship becomes a mesh station (`MG` §6) |
| R7 | W4-W5 | **Pimp My Ship** | Optional dressing: water cannons (the W5 barbecue), hammocks, orange trim, the "est. last Tuesday" plaque, the log desk | none (fun, collectible-style) |

After R4 the ship sails the bay, badly; W5 is the first long voyage (§5.5). R5 wording follows
the live NIP-5D and NAP read (C global rules), like every W3 line.

---

## 4 Characters

Each entry gives: status, opt-in, role, want, flaw, running gag, relationships, voice in two
lines, and where they appear. Lines in "quotes" are [BUILT] when a file is named; otherwise they
are proposals. Gigi's lines need his release, always.

### 4.0 Opt-in register

| Character | Kind | Opt-in | Model |
| --- | --- | --- | --- |
| Gigi | real, organiser | registered on Street of SEC; Felix approved use in the green suit (C:54) | `public/models/gigi.glb`, rigged |
| Pablo | real, organiser | **missing**, Felix asks him (C:54) | placeholder `CAST.pablo`, no likeness (`src/npc/cast.ts`) |
| Jin | real nym, organiser | roster (C:55, C:56) | rigged GLB in naped_snow |
| BrainOrb, Franchovy, BitBlitBoi, Shadrach | roster nyms, flatmates | roster (C:57) | in game (`src/npc/data.ts`) |
| FLX600 | Felix's own figure | registered (C:56) | `roster/flx600.glb` |
| Honeybadger, Salt Monster, Farmer, handpacker, SECrab | roster nyms | roster (C:56) | rigged GLBs (SECrab static) |
| Megatron | roster nym | usable (C:56); `GD` §10's "verify against live roster" is older | canon model is a **static, unrigged** Meshy GLB |
| Mapsky | invented (C:58) | not needed | stand-in `office_suit` |
| **Qiao Lan** | invented, **[DECIDED]** accepted (`DA` Qiao Lan, 2026-11-27) | not needed | none yet |
| **The barbecue chef** | invented local (Madeiran); **[DECIDED]** that he exists (`DA` chef); sheet §4.18 [PROPOSAL] | not needed | none yet |
| Rudi Ransom | invented (C:55), INTERNAL | not needed | none |
| Avó Lurdes, Racoodni, the cat, locals | invented | not needed | partly cast figures |
| 600 avatars | Felix's art (C:61); many show real handles | **each real person needs opt-in** | concepts in the `create-600billion-characters` skill |

Canon violence stays out (C:57). Shadrach "stops being polite", Honeybadger carries a knife and
"kills" processes, Jin carries a katana and wakizashi, and Salt Monster tears gates from their
frames. In the game they open, fork and fix. Nobody carries a blade.

**Rule for real nyms (Gigi, Jin, Pablo, every roster figure):** an invented want, flaw or running
gag is fiction and needs the person's release before it ships. Never put swearing in a real
person's mouth without their release (from WG).

### 4.1 Gigi, the cartographer of the rabbit hole

- **Status:** organiser, host 1 (C:37, C:54). Opt-in: yes. Needs release for every line.
- **Role:** opens the week: the kick-off and the Monday Walk. No airport pickup since arrival
  v3 (CLAUDE.md, Felix 2026-11-27): the player arrives alone and meets him on Monday. Canon:
  "The scribe who fell down the rabbit hole and kept falling, taking notes on the way down"; he
  builds "maps of the territory", that is, essays and reading lists for the next traveller.
- **Want [PROPOSAL]:** every newcomer leaves able to explain one idea in one sentence.
- **Flaw [PROPOSAL]:** a terrible navigator ("You drive, I navigate. I am a terrible navigator.
  That is why we have maps.", `GD` §3). His node at 87 % sync matters more than his luggage.
- **Tone [DECIDED]** (`DA` tone): Gigi leads the cohort and jokes, but subtly.
- **Running gags:** "gm" at every hour [BUILT, `src/npc/data.ts`]. The node that never falls off
  anything: "Priorities." (`GD` §8). The npub sign three metres wide.
- **Relationships:** the player's first friend; Pablo's co-host; teases Mapsky gently ("Can I run
  Mapsky on my own phone, without you?", `mapsky.data.ts`).
- **Voice:** warm, short, quotable, self-deprecating, and fond of sayings (his essays open on
  them; sample read on dergigi.com/words, 2026-11-27).
  - "Don't trust, verify. I said that to my coffee machine. It agreed. Suspicious." [BUILT]
  - "Cypherpunks write code. We write it on a pirate ship. The ship was not consulted." [CUT
    2026-12-10: the motto is Eric Hughes's, *A Cypherpunk's Manifesto* (1993); it now appears
    only on the intro zine, verbatim and credited]
- **Appears:** kick-off, Walks, Mapsky Q&A, the barbecues. The intro pickup, handover and
  move-in went with arrival v3.

### 4.2 Pablo, placeholder host

- **Status:** organiser, host 2 (C:37, C:54). **No opt-in yet:** an invented figure without
  likeness stands in (`CAST.pablo`).
- **Role:** runs the weeks: "Hola! I run the weeks. Every week a new captain. This week: not
  you. Yet." [BUILT, `objectives/data.ts`]. Table tennis gatekeeper; the first match must be won
  (C:45, `FH` §4.3).
- **Want [PROPOSAL]:** a cohort that ships every Friday without him chasing anyone.
- **Flaw [PROPOSAL]:** calls himself the only central authority on the island, and means it
  about the table only.
- **Running gag:** "Table tennis is mandatory. It's the only thing here with a central
  authority. Me." [BUILT, `npc/data.ts`]
- **Voice:**
  - "Need a quick answer? Ask me. Need a 40-minute answer? Ask literally anyone else." [BUILT]
  - "web3 was a token. web4 was a waitlist. web5 is whatever works when the Wi-Fi dies." [BUILT]
- **Tone [DECIDED]** (`DA` tone): Pablo leads the cohort and jokes, but subtly.
- **Rule:** keep his lines generic until Felix confirms his opt-in. No real biography. Want and
  flaw apply to the placeholder only; replace them when Pablo opts in.

### 4.3 Jin, the climber

- **Status:** organiser (C:55). Opt-in: roster. Not yet a figure in the world (`FLX_ABSENT`,
  `src/npc/flx.data.ts`).
- **Role:** logistics in the kick-off (`GD` §3.7); mountain lead on the Walks to the peaks
  [PROPOSAL]. Canon: strong climber of the Dolomites; brings "repairable microgrids, local water
  systems, mesh communications"; "We are not a cult but culture."
- **Want [PROPOSAL]:** a transmitter on every peak, carried up by the people who use it.
- **Flaw [PROPOSAL]:** under-estimates every climb ("Twenty minutes." It is two hours).
- **Running gag [PROPOSAL]:** reads weak links like weather through his orange glasses. "That
  meeting could have been a twelve-byte packet." (`MG` §9, line 17)
- **Voice:**
  - "One fan. Write that down. That is the whole risk register." [BUILT, `mapsky.data.ts`]
  - "Nobody kneels on this summit. Everybody carries one battery." [PROPOSAL]
- **Rule:** canon katana and wakizashi stay out; his canon "field harmonizer" (copper coils, hand
  crank) is his prop. Want, flaw, gag and the [PROPOSAL] line are fiction and **need Jin's
  release**, as for Gigi.

### 4.4 BrainOrb and LGTM

- **Status:** flatmate, Old Town (C:57). Opt-in: roster. [BUILT] floating orb (`npc/data.ts`).
- **Role:** troublemaker; keeper of a skill library; runs 14 agents, among them the over-eager
  clanker **LGTM**. LGTM's free plugin lets the bank into the demo every week (`DD` §0).
- **Want [PROPOSAL]:** prove that agents can do anything. LGTM keeps proving otherwise.
- **Flaw:** hyperfocus; takes everything literally [BUILT: "Flat rule: say exactly what you mean.
  I will take it literally either way."].
- **Running gags:** the agents form a crew, then a mutiny, then a committee [BUILT]. LGTM signs
  off on things that do not work: "LGTM. Shipped. I would like to take credit." [BUILT,
  `mesh/lines.data.ts`]. After three lost matches LGTM "wins" the welcome match ugly [PROPOSAL,
  `FH` §4.3]. The forged 06:00 ping-pong note (`GD` §7).
- **Relationships:** BitBlitBoi "traces strange patterns with" BrainOrb (canon). Franchovy doubts
  every agent.
- **Voice:**
  - "My fourteen agents formed a crew. Then a mutiny. Then a committee. Still no relay." [BUILT]
  - "New flatmate! My 14 AI agents voted you in. 13 to 1. One is jealous." [BUILT, `objectives/data.ts`]
- **Look:** transparent orb, visible brain, one eye, black eyepatch, tricorn with orange trim
  (canon `visualAnchors`).

### 4.5 Franchovy, the flat's cook

- **Status:** flatmate, Old Town (C:57). Opt-in: roster. **[DECIDED]** (`DA` chef, 2026-11-27):
  he is **not** the barbecue chef; that is a new local character (§4.18). Franchovy cooks in the
  flat and helps at the grill.
- **Role:** cooks, takes notes by hand, doubts every LLM. Canon: half Japanese, half European;
  orange fox in a white T-shirt and tricorn; Minecraft addict.
- **Want [PROPOSAL]:** one barbecue where the headcount is right.
- **Flaw:** trusts only what he has tasted; distrusts the radio as much as the model.
- **Running gags:** fridge notes written as commit messages ("fix: yogurt ownership race
  condition", `GD` §8). Mapsky's map calls his kitchen a car park.
- **Voice:**
  - "Your agent says the steak is done. Your agent has never eaten." [BUILT]
  - "My source is a grill. Come Monday. Verify it." [BUILT, `mapsky.data.ts`]

### 4.6 BitBlitBoi, the debugger

- **Status:** flatmate, harbour (C:57). Opt-in: roster (canon publication note: 2D approved; "3D
  and additional views remain unapproved"). **[DECIDED]** (`DA`, 2026-11-27): BitBlitBoi has
  approved his 3D model (`assets/models/roster/bitblitboi.glb`, on the quay in `src/npc/data.ts`).
- **Role:** the "why" hint tier and "Bit, do it" (`DD` §5). Tests every spell twice.
- **Want [PROPOSAL]:** find the smallest change that makes it work.
- **Flaw:** two runs minimum, even for a sandwich.
- **Running gag:** "It is not the antenna. It is never the antenna. ... It was the antenna."
  [BUILT, `mesh/lines.data.ts`]. His mushrooms blink before the power goes.
- **Voice:**
  - "Magic is code before you find the circuit underneath." [BUILT]
  - "That is a hope, not an answer. I tested hope twice. It failed both runs." [BUILT, `mapsky.data.ts`]
- **INTERNAL:** BitBlitBoi is the default voice that decrypts and checks the China device
  firmware in W6 (with Shadrach). Not Qiao Lan.

### 4.7 Shadrach, the keeper of copies

- **Status:** flatmate, harbour (C:57). Opt-in: roster.
- **Role:** the "where" hint tier; early-net veteran with tattoo maps; keeps old copies of
  everything and serves Mapsky's talk peer to peer when the cloud dies.
- **Want [PROPOSAL]:** that no archive is ever locked again.
- **Flaw:** keeps everything, including your deck, your browser cache and three disks of maps.
- **Running gag:** one tattoo map a night [BUILT]; "Somebody always has a copy. Shadrach?"
  (Gigi, `mapsky.data.ts`).
- **Relationships:** breaks sealed routes with Salt Monster (canon); the orange dispute with
  BitBlitBoi (`GD` §8).
- **Voice:**
  - "Locked protocol? I kept an old copy. I keep an old copy of everything." [BUILT]
  - "You pitched a central server to a pirate cohort. Read the room, Mapsky." [BUILT]
- **Pirate role [PROPOSAL]:** the crew's archivist and keeper of the logbook copies. His history
  tattoos carry the island's sea history (H1, H5, H10) as drawings, told on request.

### 4.8 FLX600, the badly timed joke

- **Status:** cohort member, not the player (C:56). Felix's own figure. Lines live only in
  `src/npc/flx.data.ts`.
- **Role:** always makes the unhinged, edgy joke that is wrong for the moment: bad timing,
  self-irony about South Tyrol, tech satire. The edge is when and how, never who (file header).
- **Want [PROPOSAL]:** one laugh per room, even at a funeral for a relay.
- **Flaw:** cannot code, cannot read (canon), "says tomorrow twice".
- **Voice:**
  - "Welcome to SEC! Six weeks, no salary, one shower for nine nerds. You'll fucking love it." [BUILT]
  - "I run 40 AI agents. One does the work. The other 39 hold meetings about it and bill me." [BUILT]
- **Rule:** no week 6 material in his lines. His W5 sender quip is kept out of the client bundle
  (commit `31938da`).

### 4.9 Mapsky, the map that wants to be central

- **Status:** invented cohort member (C:58). Full sheet in `docs/MAPSKY.md`; strings in
  `src/talks/mapsky.data.ts`.
- **Role:** the best map person on the island, wrong about servers. W1 pitch "wepeace. One map.",
  W2 talk "X Marks the Money · Maps and Money". `mapsky-prod-1` goes down; the cohort's copies
  keep the map up and he ignores them. In W2 he is thrown out and Gigi roasts him.
- **Want:** one central map app. **Flaw:** the centralising reflex, six decimals, pitch-deck
  energy. Never his autism; the game never labels it.
- **Voice:**
  - "You are here. Not approximately. 32.648113, -16.908472." [BUILT]
  - "Understood. One central map, on every device. Still one map. Central in my heart." [BUILT]
- **Rules:** at most two Russian words per scene, only nu, davai and konechno. No accent
  spelling. Felix's History of Maps material stays out of his mouth.
- **Pirate role [PROPOSAL]:** he wants to be the crew's chart room and its only chart. Arc: by
  W5 he keeps a paper copy "for the ship". He never fully admits it.

### 4.10 Qiao Lan, sailing master

**[DECIDED]** that she exists: "among them is a Chinese woman" (Felix, 2026-11-27, C:50).
**[DECIDED]** (`DA` Qiao Lan, 2026-11-27): Qiao Lan, "Bowline", from Qingdao, sailing master,
keeper of the log, is accepted; she used to design the Time-Savings Bank's **wallet** (there is
no "bank app"); she is captain in week 4. The details below stay [PROPOSAL] unless a line says
otherwise.

- **Name:** Qiao Lan (family name Qiao, given name Lan). Cohort handle: **Bowline**.
- **From:** Qingdao, a sailing city on the Yellow Sea (it hosted the 2008 Olympic sailing
  events). She grew up racing dinghies.
- **Day job before the drift:** designer of the **wallet** of the **Time-Savings Bank** (there is
  no "bank app", `DA` Qiao Lan), the old empire's international treasury from the intro (C:43).
  Not Banco Lentíssimo, which is the slow island bank, and not a bank of any country. She
  designed the wallet's "Are you sure?" dialog and has regretted it since. Her drift story: "I
  made people ask permission to see their own money. 400 million times a day. Then I quit."
- **Role in the crew:**
  1. **Sailing master.** She is the only member of a "pirate" cohort who can actually sail. The
     ship is repaired in the first weeks (§3.3), then sails badly whenever she is not at the helm. She takes it on its first
     long voyage in W5 (stage 3) and teaches the player the helm.
  2. **Wallet and interface designer.** Her Demo Day projects make the week's principle usable by
     a grandmother.
  3. **Keeper of the ship's log.** Paper, one page a day, each page signed with her seal.
- **Skills:** sailing, knots, reading wind and weather, interface design, checklists.
- **Want:** take the whole crew to Porto Santo on the ship, Zarco's island and the "holy
  harbour", and build a wallet her grandmother could use without asking anyone. (In player text
  the grandmother has no city; Qingdao stays in her sailing backstory only.)
- **Flaw:** she will not let anyone else touch the helm. That is control by one person, in a
  crew whose whole point is that nobody holds control. When someone else steers, the ship sails
  in circles, which proves her point and makes it worse. Her arc: she learns to hand the wheel
  on. INTERNAL: in W6 she gives it to the player-captain.
- **Running gags:**
  - **Knot of the week.** Each Monday she gives one knot as a one-line toast at the barbecue
    and a Builder note: the week's principle as an everyday picture. No extra lesson (C:45, less
    is more; Monday already holds the Walk and a barbecue minigame). Only W4 (mesh = net) gets a
    short knot minigame. Every knot is real:
    - W1, figure-eight stopper: "The rope ends here. Nobody adds rope." (a fixed supply)
    - W2, a line clove-hitched to several posts: "One post falls. The line holds." (many relays)
    - W3, sheet bend: "Joins two ropes of different thickness." (one tool, two hosts)
    - W4, the netting knot: "A net is knots holding their neighbours. Cut one strand, the net
      holds." (mesh)
    - W5, the same bowline tied in hemp, nylon and a phone charger cable: "The knot is the knot.
      The rope just carries it." (address and transport)
  - **"Knots, not nodes."** She corrects people who say one when they mean the other, and in W4
    has to admit it is both.
  - **The log.** "Log, day 3. The crew owns a ship. The ship only turns left. Morale: web5."
    Her log entries can serve as the Daily Digest headline.
  - **LGTM knots.** Anything LGTM ties falls open. Her verdict: "LGTM knot. Looks good. Holds
    nothing."
- **Relationships:**
  - FLX600: maximum contrast. Her checklist against his "manana". They are friends. She is the
    only one who laughs at his timing, and she logs it.
  - Mapsky: both are navigators. She keeps her own paper charts, which irritates him. Her line:
    "One chart is a single point of failure. I carry three." By W5 she trades him a chart for a
    tile server's worth of pride.
  - Franchovy and the barbecue chef (§4.18): galley rivalry. They want to grill on deck, she
    forbids open fire near the sails, and they settle on the grill at the stern (mission R5).
  - Gigi: he is the terrible navigator, she navigates.
  - Avó Lurdes: two women who have run networks without asking anyone. Lurdes feeds her cake.
- **Voice:** dry, exact, short. Sailing words used plainly (helm, berth, windward). Deadpan.
  Fluent English with no accent spelling and no broken English, ever.
  - "Knots, not nodes. Fine. Both. Tie the knot first."
  - "You call it a pirate ship. I call it a boat nobody here can sail. Hand me the helm."
- **Where she appears:** Monday Walks (knot of the week), the W2 barbecue at the Lido, the ship at
  the marina as her base. Proposal: she lives aboard, which gives the ship a resident and a light
  in the cabin at night. W5 stage 3 as sailing master on the first long voyage. Captain of week 4
  [DECIDED, `DA` Qiao Lan] (§4.15). Demo Day projects: W1 "a coffee wallet with one button", W3
  "a napplet my grandmother can open".
- **Guardrails (binding for every writer, [PROPOSAL] until Felix confirms):**
  - **Never the butt of the China device storyline, and never its default explainer** (C:50). When
    the parcel arrives, BitBlitBoi, Shadrach and LGTM carry the lines. She gets at most one line,
    about her own job: "Does it float? Then it is not my department." Nobody looks at her when
    the parcel says China.
  - No clichés about who she is: no accent, no table-tennis prodigy (table tennis is the
    cohort's mandatory game, so be careful: she plays at an average level and is unremarkable at
    it), no maths genius, no strict-mother jokes, no food clichés, no dragon imagery. Jokes about
    her are about what she does: the helm, the log, the checklists, the knots. No Chinese words
    as decoration.
  - Her origin comes up only when she brings it up (sailing in Qingdao, her grandmother). She
    never speaks for a country or a state.
  - **Not the W1 captain.** The W1 lock-in uses a forged "Mandatory Ping-Pong at 06:00" note
    signed by the captain (`GD` §7). With her as captain that note would read as a table-tennis
    joke about a Chinese woman.

### 4.11 The rest of the roster crew

All are roster figures (opt-in by registration). Roles marked [PROPOSAL] come from their canon.

| Who | Canon in one line | Crew role [PROPOSAL] | Running gag [PROPOSAL] | Voice line [PROPOSAL] |
| --- | --- | --- | --- | --- |
| **Honeybadger** | DevOps, Linux, Bitcoin nodes; took the engine room; revived a relay with a config written on a rum label | Engine room: keeps the cowork's node and the ship's generator alive | Sleeps between racks with one eye open; "master of the universe" | "Ugly, redundant, alive. That's beauty." |
| **Salt Monster** | from the sea, omnipresent, enters through condensation | Weather and tide; appears in every puddle at once | Expensive electronics get moved away from the window when he arrives; crate "NOT FOR SOUP" | "The gate is open." (canon refrain) |
| **Farmer** | regenerative farmer on the terraces; tractor with open firmware | Terraces and the levada; hosts the Levada Channel lesson (`GD` §7) | His sentence on the sign-up form ends mid-way, because the tractor rolled off | "There are no slides. There are potatoes." |
| **handpacker** | handstanding backpacker, loves Nostr, carries relays | Relay courier; teaches "many coves" in W2 | Arrives in every scene upside down; record 43 minutes, disputed by the harbour clock | "One lighthouse can go dark. The sea stays." |
| **Megatron** | farmer-machine with Spanish lowrider craft, opsec | Repairs and seed exchange at the barbecue | Leaves no identifying surface, including on the group photo | "Repair the smallest part. The field breathes." |
| **SECrab** | builds avatars in a harbour shed, "not related to OpenClaw" | Cameo: the avatar smith | Walks sideways off every grid [BUILT as stage direction, `mapsky.data.ts`] | (says nothing; a wet claw print on the receipt) |

Megatron: usable (C:56); `GD` §10's "verify" is older. His canon model is a static, unrigged
Meshy GLB.

### 4.12 Avó Lurdes, the oldest mesh on the island

- **Status:** invented local [BUILT, `src/mesh/lines.data.ts`; a channel voice in
  `flx.data.ts`]. She is the grandmother next door, who has relayed messages balcony to balcony
  for 40 years (`GD` §7).
- **Want [PROPOSAL]:** that the lane eats together. **Flaw:** answers questions with cake.
- **Running gag:** she shouts the lunch menu across the lane and beats the group chat; "Grandma
  is 3 hops ahead." (Digest, `GD` §7)
- **Voice:**
  - "Forty years, no battery, no update. You call it a mesh. I call it Tuesday." [BUILT]
  - "Bring two. One is for listening to you." [BUILT, reaction in `flx.data.ts`]
- **Pirate role [PROPOSAL]:** the island's harbour pilot of gossip. The crew treats her balcony as
  a lighthouse.

### 4.13 Racoodni, the raccoon who does not exist

- **Status:** invented [BUILT as design: `GD` §8, `MG` §8; stage direction in `mapsky.data.ts`].
- **Role:** the mesh hint system. He steals badly mounted antennas and re-sites them better.
- **Running gag:** every NPC says "There are no raccoons on Madeira." while he walks past with an
  antenna (it is true: there are none). An account with no profile picture posts only antenna
  photos. W5: he returns all 21 ping-pong balls.
- **Pirate role [PROPOSAL]:** the island's only real pirate: he takes things, and gives them back
  in a better place. The crew calls him "the quartermaster".
- **Voice:** none. Only actions. "The raccoon did a better site survey than all of you." (the
  cohort about him, `DD` §8)

### 4.14 Invented locals and side cast

| Who | Status | One line |
| --- | --- | --- |
| The cowork cat | [BUILT as design] `GD` §8 | Lies on the router; "Proof of Purr"; "understood FIPS without a workshop" |
| The fortress cat | [BUILT] perch host, `mesh/lines.data.ts` | "Looks at you for a long time. You take that as a yes." |
| The relay operator | [BUILT as design] `GD` §8 | Never sleeps: "Sleep is a centralized service." |
| DJ David Clanker | [BUILT as design] `docs/CONCEPT.md` | His mixer is a Lightning node; 21 sats a track |
| Senhor Miner | [BUILT as design] `GD` §7 | The fishmonger who receives your forgotten change; his gold chain grows one link per mistake |
| Senhor Tó, taxi driver | [PROPOSAL] `FH` §4.5 | "No antennas. Last time the radio talked back." |
| Vasco, Celeste, Luz, Isa, Bea, Teo | [PROPOSAL] `docs/SIDE-QUESTS-AND-CHARACTERS.md` | Six daytime side quests |
| Mariela, Inés, Vera; Olando Rinaldo | [PROPOSAL] `docs/FUNCHAL-AFTER-DARK.md` | Friday night; Rinaldo is the invented football star (C: Caution) |
| Perch hosts (sacristan, bell ringer, baker, harbour master, cabin crew) | [BUILT] `mesh/lines.data.ts` | Each says yes in their own way |

### 4.15 The captains

- **[DECIDED]** (C:55) A different participant is captain each week, so 6 of 21 over the cohort.
  There is no single fixed Captain character. The player becomes captain in week 6.
- **[BUILT as design]** The captain does logistics, not ideas: "Demo Day Friday at two. Bring
  adapters." (`DD` §2). Gigi is the W1 captain with a known key pattern (`DD` §4.2).
- **[DECIDED]** (`DA` the 21, 2026-11-27): the captains and the rest of the 21 come from the 600
  avatars and the Street of SEC roster, each with opt-in.
- **[PROPOSAL]** Captain slate for Felix to fill or change:

| Week | Captain (proposal) | Why |
| --- | --- | --- |
| W1 | Gigi (confirmed by Felix) | His signed orders are the KEY puzzle. Not Qiao Lan (§4.10). |
| W2 | handpacker | Nostr roamer; relays |
| W3 | BitBlitBoi or Honeybadger | Tools and hosts |
| W4 | Qiao Lan **[DECIDED]** (`DA` Qiao Lan) | Mesh as a net of knots; "Let the signal out"; the peaks |
| W5 | Jin is an organiser, not a participant, so: Farmer or Salt Monster | Island, coast, water |
| W6 | **the player** [DECIDED] | INTERNAL finale |

- **Handover ritual [PROPOSAL]:** at each Friday barbecue the outgoing captain hands over a key
  ring and says "Fair winds." [the line is BUILT as design, `DD` §7.11]. In the W5 handover the
  player receives the captain's key ring (`DD` §8). Historical echo (H2): the old captaincies were
  inherited, while the crew's lasts a week.

### 4.16 The 600 avatars and the open-world extras

- **[DECIDED]** (C:61) Extras in the open world are random people. Every other character is an
  avatar in the style of www.600.wtf. Felix wrote those characters, and the
  `create-600billion-characters` skill holds 30 full-body concepts. Avatars of real people still
  need their opt-in.
- **[DECIDED]** (`DA` the 21, 2026-11-27): the rest of the 21 and the captains come from the 600
  avatars and the Street of SEC roster, each with opt-in. No further invented cohort members.
  Until each opt-in arrives, fill the courtyard with roster figures and unnamed silhouettes (Demo
  Day already uses "21 flat comic silhouettes", `DD` §7).
- **[BUILT]** Extras and locals come from `src/npc/cast.ts` (fisherman, market woman, elderly
  lady in black, tourist in a straw hat, waiter, jogger) and `src/npc/passersby.ts`.
- **Tourist behaviour clichés** are allowed and light (C:51): a towel on the sunbed at 6 am,
  sunburn on day one, the cruise herd, socks in sandals. They are about what tourists do, never
  about where they come from.
- **Diversity [DECIDED, C:50]:** the participants are diverse; among them is a Chinese woman.
  **[PROPOSAL]** diverse in origin, age, body and style. Canon already carries some of it
  [CANON]: Franchovy half Japanese, Megatron's Spanish lowrider craft, FLX600 from South Tyrol,
  Jin from the Dolomites, a crab, an orb, a salt monster. Mapsky's Russian background is invented
  (C:58), not canon. Rule [PROPOSAL]: a character's origin is something they own and joke about
  themselves. It is never the punchline from others.

### 4.17 Rudi Ransom (INTERNAL)

**Decided facts only** (C:55, Felix 2026-11-20 and 2026-11-26):

- Invented; no real name or likeness. An eccentric antivirus-tycoon type: hacker, cypherpunk,
  anti-state, eccentric showman, paranoid about surveillance. His name is a pun on ransomware.
- He arrives with the submarine in week 6.
- He sends the China device: a parcel after the W5 2.4 GHz sender fails its gate. The device works
  suspiciously well, but its firmware is encrypted. In W6 he hands over the key. The cohort
  decrypts and checks the firmware, and inside are the data for the meeting with the submarine.
- Throughout weeks 1 to 5 the player keeps receiving cryptic messages from him that hint toward
  week 6.
- **Further details come from Felix. This bible invents nothing about him** ([DECIDED], `DA`
  Rudi, 2026-11-27). His questions are in §9. The W5 submarine photo is dropped as a spoiler.

The joke is the gadget and the supply chain, never Chinese people: no accents, no caricature,
no fake broken English, no real brand (C:55).

### 4.18 Zé Espetada, the barbecue chef (NEW, PROPOSAL)

**[DECIDED]** (`DA` chef, 2026-11-27): the barbecue chef is a new character, a local Madeiran.
Everything below is **[PROPOSAL, F]**: Felix checks name, role and voice.

- **Name:** José Freitas, called **Zé Espetada** by the whole lane after the dish he is proud of
  (espetada: beef on bay-laurel skewers over a wood fire). The nickname is the pun; he chose it.
  Invented, no real person.
- **Role:** runs both barbecues: Monday after the Walk (outdoors, wherever the Walk ends) and
  Friday after Demo Day in the covered courtyard (C:39, C:53). Owns the grill, the fire and the
  headcount. Franchovy is his sous-chef and his favourite argument partner.
- **Food (real, named right):** espetada on laurel sticks, bolo do caco with garlic butter, milho
  frito, lapas (limpets) with lemon, passion-fruit poncha for those who earned it. Portuguese
  only for dish names and a greeting; never phonetic accent spelling.
- **Want:** 21 plates, nobody hungry, nobody late. **Flaw:** refuses every app; the order list is
  a row of notches on a laurel stick, and it is always right.
- **Running gags:** "Smoke on the hill means food": his grill smoke is the oldest broadcast on
  the island, and the cohort's mesh keeps losing to it. He takes "cash, sats or a story; no
  cards: the card machine takes a cut and a week" (the red thread, C:15). Every new gadget gets
  one look and one question: "Does it cook?"
- **Relationships:** Franchovy (two doubters, one of models and one of apps; they agree on salt);
  Avó Lurdes (she sends cake, he sends skewers: the lane's real network); Qiao Lan (the stern
  grill treaty, R5); FLX600 (Zé never laughs at his timing, which makes it worse).
- **Voice:** warm, dry, few words, the island's host. Jokes about the job (fire, smoke, laurel,
  the tally stick), never about being Madeiran.
  - "Laurel stick, salt, fire. Version one. Never needed an update."
  - "You want the recipe? Watch me. Then it is yours. Nobody can take it back."
  - "Smoke on the hill means food. Oldest network on the island."
- **Guardrails:** he is the expert and the host, never the comic local. No "lazy island", no
  "poor local", no tourist-trap jokes about him; the tourist clichés belong to tourists (C:51).
  His island knowledge is respected and right. Look: apron, rolled sleeves, a laurel sprig behind
  the ear; no orange (orange is money and keys). Model: none yet; a cast figure or a 600-style
  avatar later.
- **Appears:** every barbecue; the R5 galley mission; a skewer stand near the Market Hall in the
  open world.

---

## 5 The six weeks as a voyage

### 5.0 The weekly frame

- **[DECIDED]** Monday is the Walk, always followed by an outdoor barbecue with minigames
  (C:39). Friday is Demo Day in the annex, then a barbecue in the covered courtyard (C:53). Demo
  Day is an escape-room-style puzzle; the solved room is the demo (C:44).
- **[BUILT as design]** Tuesday talks, Wednesday workshop, Thursday the lock-in opens from 18:00
  (`DD` §2, from the real cohort LOOP source). The GD day plan, Mon kick-off and Tue Walk, is
  superseded by C:39.
- **[DECIDED]** Topics: W1 and W2 are "Maps" (never explained): Bitcoin with keys, then Nostr. W3
  Napplets, W4 Mesh, W5 FIPS, W6 secret (C:19, C:44).
- **[DECIDED]** Network scale: cowork, then district, then city, then the Walk peaks, then a
  test balloon in W5, then global in W6 (C:55).
- **[DECIDED]** Mesh delivery: scooter, then drones to the peaks, then boat, then submarine (W6)
  (C:73).
- **Cryptic messages [DECIDED that they exist; text from Felix].** Mechanics per week in `GD` §14
  are [PROPOSAL]: each message practises the week's skill. Below, the text is left as
  `«FELIX»`.
- **Voyage legs [PROPOSAL]:** each week is a leg with a sea-chart name on the week title card.

### 5.1 Week 1: "Maps" · Bitcoin and keys · leg "Out of the harbour"

| Element | Content | Status |
| --- | --- | --- |
| Principle, everyday picture | Your own key opens your box; a book everyone keeps a copy of; coins nobody can reprint ("Printing money bakes no pizza. It just cuts your slice thinner.", intro `s13`) | [BUILT as design] `DD` §4, intro |
| Pirate frame | Your seal is your letter of marque. Nobody issues it, so nobody can revoke it. | [PROPOSAL] |
| Monday Walk | Levada above Monte. The Levada Channel lesson: Lightning as water between terraces (Farmer hosts) | [BUILT as design] `GD` §7; host [PROPOSAL] |
| Barbecue | Mountain-bike downhill from Monte; Zé at the grill (§4.18); Franchovy names the demo idea ("What if the machine brewed only for honest coins?") | `GD` §6, `DD` §2 |
| Talks (Tue) | Mapsky's pitch "wepeace. One map." [BUILT, `talks/mapsky.data.ts`]; BrainOrb "Everyone's AI setup" with LGTM (`DD` §2); optional: Felix's "History of Maps" (`docs/HISTORY-OF-MAPS-TALK.md`) | built / design |
| Mesh stage | Cowork scale. The pocket radio is won at table tennis [BUILT, collectible `meshtastic`]. One lonely antenna on the roof: "It talks. Nobody answers. Relatable." First Light (four places on the Bay channel) [BUILT] | `MG` §7, §15 |
| Demo Day room | "Proof of Coffee": KEY, LEDGER, COINS, then Brew | [BUILT] `src/lockin/rooms/w1.ts`, `DD` §4 |
| Cryptic message | Two notes with an unknown pattern slide under the door after Brew, one of them forged; verify against his key. Text `«FELIX»` | `DD` §4.6, `GD` §14 |
| Emotional beat | Belonging: "My 14 AI agents voted you in." From stranger to crew member. The first green lamp is yours. | [PROPOSAL] |
| Open world | Scooter, the bay, Monte, the Barreirinha, a rematch with Pablo, collectibles (the Bitaxe at the Barreirinha) | [BUILT] partly |
| Knot | Figure-eight stopper | [PROPOSAL] §4.10 |

### 5.2 Week 2: "Maps" · Nostr · leg "Many coves"

| Element | Content | Status |
| --- | --- | --- |
| Principle | Your key is your name. Notes are signed, and many noticeboards (relays) carry them, so no single board can silence you. Maps: whoever draws the map owns the land; verify, don't trust (C:15). | `GD` §7, C:15 |
| Pirate frame | "One lighthouse can go dark. The sea stays." (handpacker, from canon) | [PROPOSAL] |
| Monday Walk | Coast or Lido path; the garbled-retelling goat (`GD` §5) | design |
| Barbecue | Cliff jump and water fight at the Lido | `GD` §6 |
| Talks | Mapsky "X Marks the Money": tax surveys, the 1502 pirate copy of the master chart, OSM share-alike, the Timechain as a map of money. His central server dies and Shadrach serves the talk | [BUILT] `mapsky.data.ts`. Gate it to W2 (`FH` §2.8) |
| Mesh stage | Still cowork scale. Avó Lurdes shouts the lunch menu across the lane and beats the group chat; Racoodni walks past with an antenna | `MG` §7 |
| Demo Day room | "The pneumatic post": BrainOrb and Shadrach in two flats open the same signed barbecue invitation; the Lido board bans you live | `DD` §8 |
| Cryptic message | A Nostr note on a relay reachable only at night; add the relay and fetch it. Text `«FELIX»` | `GD` §14 [PROPOSAL] |
| Emotional beat | Being silenced and not caring: the Lido relay bans you, your friends still read you. Mapsky is saved by the cohort's copies. | [PROPOSAL] |
| Open world | Lido, the night relay, the flat-swap window opens after Demo Day W2 (`GD` §4) | design |
| Knot | Clove hitch on several posts | [PROPOSAL] |

### 5.3 Week 3: Napplets · leg "Borrowed sails"

| Element | Content | Status |
| --- | --- | --- |
| Principle | Small apps run inside a host and borrow your identity instead of owning it. **Wording only after reading NIP-5D and the NAP text live** (C global rules; `DD` §8 gates). | `GD` §7 |
| Pirate frame | A borrowed sail: it catches your wind but does not own the ship. | [PROPOSAL, F after the spec read] |
| Napplets in the game | The game itself is not a napplet. Single minigames become napplets (Felix, 2026-11-27), so the week can point at real ones the player already played. Which minigames: open. | [DECIDED] / open |
| Monday Walk | `«open»` (proposal: Câmara de Lobos harbour, a fishing village where every boat uses the same harbour without owning it) | [PROPOSAL] |
| Barbecue | TBD (`GD` §6) | open |
| Talks | `«open»` | open |
| Mesh stage | District. The cohort's napplet is the survey card: "Network size: 1. Technically a network." | `MG` §7 |
| Demo Day room | "The guest rooms": the tool runs in two hosts; the promoter's stick with the same name and a PonchaCoin miner inside | `DD` §8 |
| Cryptic message | Coordinates of a peak, where a transmitter will go. Text `«FELIX»` | `GD` §14 |
| Emotional beat | Making something for others: the crew's tool, used by the whole cohort; Qiao Lan's "napplet my grandmother can open" | [PROPOSAL] |
| Open world | Boat unlock (`GD` §4); the flat swap | design |
| Knot | Sheet bend | [PROPOSAL] |

### 5.4 Week 4: Mesh · leg "Roof to roof, peak to peak"

| Element | Content | Status |
| --- | --- | --- |
| Principle | Radios pass messages hop by hop without any provider; height and line of sight decide who hears whom. | `GD` §7 |
| Pirate frame | "A net is knots." The old Cable (H10) ran through one wire; the crew's net has no single wire. Vinho da roda toast. | [PROPOSAL] |
| Monday Walk | To a ridge: the first survey of the bay from above (`MG` §7) | design |
| Barbecue | Drone scouting, a device; the player stays on the ground | `GD` §6, C:73 |
| Talks | `«open»` (proposal: Shadrach, "The Cable, 1874: one wire, one company, one break") | [PROPOSAL] |
| Mesh stage | Stage 1 scooter (M1 to M4), stage 2 drone (M5): "Grandma Is Three Hops Ahead", "Bridge of One" with the grey gentlemen's EfficiencyNet | `MG` §6, §8 |
| Demo Day room | "Let the signal out": the bank cut the cable; a reply from the cook on the peak. Short, because real cohorts take week four off | `DD` §8 |
| Cryptic message | A radio frequency hint. Text `«FELIX»` | `GD` §14 |
| Emotional beat | Scale and wonder: from the ridge you see your old strings. "The first string from a summit is the longest, lowest note in the game." | `MG` §7 |
| Open world | Peaks reachable by scooter, cable car; fallen antennas on strangers' balconies | design |
| Knot | Netting knot | [PROPOSAL] |

### 5.5 Week 5: FIPS · leg "Leaving port"

| Element | Content | Status |
| --- | --- | --- |
| Principle | You reach a peer by its key, whatever path carries it. The real FIPS works today over IP, Ethernet, BLE and Tor; its radio transport is only planned. **Never show FIPS over LoRa or the balloons** (C:73). | C:73, `DD` §8 |
| Pirate frame | The ship's first long voyage (it has sailed the bay since W1, badly). "A face, not a house number": a note to "Berth 7" reaches whoever is moored there now; a note to the ship's key reaches the ship. | [PROPOSAL] frame; puzzle `DD` §8 |
| Monday Walk | The PR1 ridge, Arieiro to Ruivo (M6 "Office Hours") | `MG` §8 |
| Barbecue | Water cannons on the pirate ship deck | `GD` §6 |
| Talks | `«open»` (proposal: Jin on "culture not cult" and many small lights) | [PROPOSAL] |
| Mesh stage | Stage 3: boat and pirate ship (M7 "The Seagull Has Root"), M8 "Reach the Ship, Not the Berth"; Friday: the internet plug is pulled, one orange **test balloon** lights every string and drifts off ("test balloon", one line, explains nothing) | `MG` §8, §14 |
| Demo Day room | "Unplug the internet" (the unplugging is an assumption, C Assumptions) | `DD` §8 |
| Cryptic message | Text `«FELIX»`. The submarine-tower photo is **dropped** as a spoiler | [DECIDED] `DA` Rudi, 2026-11-27 |
| INTERNAL | The 2.4 GHz sender fails its gate; the parcel from Rudi Ransom arrives; it works, and nobody can read it. The week ends on the question "Do we trust a box we cannot read?" | C:55 |
| Emotional beat | Trust and doubt. The first long voyage, Qiao Lan at the helm and the crew on deck; later, a separate scene, the parcel nobody can read. Staging per §4.10 guardrails: the parcel scene opens with the whole crew, and Qiao Lan is not the first speaker. | [PROPOSAL] |
| Open world | The ship sails the coast; Racoodni returns the 21 balls | design |
| Handover | The player gets the captain's key ring (`DD` §8) | design |
| Knot | The same bowline in three ropes | [PROPOSAL] |

### 5.6 Week 6: secret finale (INTERNAL)

See §7.

---

## 6 The first hour

**[DECIDED]** (C:45): short, one clear next step, no dead time; beating Pablo once is enough but
not too easy; avoid long rides; a taxi comes soon; every game explains itself first. **[DECIDED]**
fixed opening order: the cinematic, Gigi's pickup, the scooter ride, the flat, then the cohort
(C:37, C:42). The plan below follows `FH` §4. Times are targets. Lore hooks in the third column
are [PROPOSAL].

| Min | Step | Lore hook (one line each, no lessons) |
| --- | --- | --- |
| -7:00 to 0:00 | Intro: grey office (Branch 384 of the Time-Savings Bank), the note "yoyo, you are in, yo. come to madeira." [BUILT, `lines.ts`], packing, the zine "PEOPLE WHO DIDN'T ASK", seat 4A, the approach, "Is that a pirate ship?" "Ours." | The Zarco Drift is the intro itself: blown off course out of the office |
| 0:00 to 1:15 | Ride to the flat, at most 0.8 km on wide roads, Gigi in the trailer, two lines | Gigi: "Every crew member washed up here by accident. You're on time for yours." [F] |
| 1:15 to 1:30 | Move-in, about 12 s: key ("Self-custody starts at home." [BUILT]), BrainOrb, Gigi | "Drop anchor. Everybody ashore. That's mostly me." [BUILT, `objectives/data.ts`] |
| 1:30 to 2:30 | Walk to the cowork behind Gigi (scooter stays) | The pirate code on the courtyard wall, shown, not read out |
| 2:30 to 2:45 | Pablo, two lines, then he asks for a match | "Every week a new captain. This week: not you. Yet." [BUILT] |
| 2:45 to ~6:00 | Welcome match: played to 3 [DECIDED, `DA` match, 2026-11-27; the code still says first to 7 win by 2, `src/minigames/pingpong/logic.ts:51`, round 26 changes it], must be won; after the third loss LGTM "wins" it for you. The lobby card exists (`pingpong/view.ts:376`) | Commentary from FLX600 (bad timing) [BUILT pool] |
| ~6:00 | Reward: the pocket radio; taxi unlocked ("Winners take taxis." [PROPOSAL, `FH` §4]) | The radio is "the crew's first cannon. It fires gm." [PROPOSAL] |
| 6:30 to ~10:00 | Mapsky's pitch (W1) | — |
| ~10:00 to ~30:00 | Lock-in W1 "Proof of Coffee": words get explained here (`FH` §5) | The grey gentleman packs up: "We will be back. With a better offer." [BUILT as design] |
| 30:00 to 60:00 | Free time, the chip never empty: "Free time · Tab: ideas" (rematch, First Light antenna, Barreirinha by taxi, Monte) | The ship at the mole has a "Come aboard Monday" sign; Qiao Lan on deck, one line |

Open in `FH` §6 and still Felix's call: the lock-in in the first hour or day 0 only; trailer or
pillion; Nostr named in W1 or taught in W2.

Guardrails that carry lore [PROPOSAL]: leash lines come from the current companion ("Funchal is
the other way." [BUILT, `handover.ts`]); BrainOrb's phone note "My agents say you are lost. My
agents are usually lost too." (`FH` §4.4).

---

## 7 Week 6 finale (INTERNAL, secret from players)

**Decided** (C:55, C:73, Felix 2026-11-20 and 2026-11-26):

1. The player is captain.
2. The cohort finds an old submarine that still runs and builds a balloon launch station into it.
3. Orange weather balloons carrying mesh transmitters form a global network. The radio carrier
   is Meshtastic/LoRa, also in the finale. FIPS is never shown running over radio. The Builder
   notebook names the real state of both.
4. The submarine joins the vehicles for week 6. Balloons are devices; the player never flies.
5. Rudi Ransom arrives with the submarine and hands over the key to the China device firmware.
   The cohort decrypts and checks it, and inside are the data for the meeting with the submarine.
   This pays off W5's "do we trust a box we cannot read?": decrypt and verify, then trust.

**Built as design:** `docs/MESH-BALLOONS.md` (physics by felix-bot), `MG` §14 (stage 4: under
water "Water." is the only sign; every delivery is a surfacing; N balloons need N + 1 ground
ends, and boats and the submarine are the floating ones; the periscope gets an antenna when
Racoodni mounts one). `docs/KNOWLEDGE-BASE.md` W6: a captain's debrief that accepts "we have not
tested that" as a good answer. `DD` §8: no lock-in room in W6.

**Proposals (story glue, nothing about Rudi):**

- **Structure in three beats:** (1) the decrypted firmware, checked by BitBlitBoi and Shadrach;
  (2) the voyage, with the player at the helm, which Qiao Lan hands over: "Your turn. I'll log
  it."; (3) the launch: the island's peak and coast nodes from W4 and W5 become ground stations,
  and the survey card zooms out past the island for the first time.
- **The old empire's last offer:** the grey gentlemen offer "the cable", one central uplink at a
  discount. The crew declines with the zine's line: "One bridge can be closed. A thousand boats
  can't." (zine Z3 [BUILT]). The last bowler floats away on the water.
- **The myth closes:** H10 turned round. In 1874 one company ran one wire across the Atlantic via
  Funchal; in week 6 the crew sends many small orange lights across it, owned by nobody. Funchal
  is a waypoint again, and this time for a network.
- **Final Digest headline:** "The cat understood it first." The Timechain jar is the richest
  wallet on the island ([DESIGN DOC], `GD` §8; not in `src/`, the intro has the B-WORD JAR).
- **Where the player's demo ends:** on deck, at night, orange dots rising. The theme
  "WEBFIVEFOURTHREETWOONE" plays (C:12).

---

## 8 Style notes for writers and artists

- **Line length:** at most 90 characters (lock-in, `DD`) or 100 (talks, FLX600). Short
  declarative sentences.
- **Lines live in data files**, so Felix can rewrite them: `src/cinematic/script/lines.ts`,
  `src/npc/data.ts`, `src/npc/flx.data.ts`, `src/objectives/data.ts`, `src/talks/mapsky.data.ts`,
  `src/mesh/lines.data.ts`, `src/lockin/rooms/w1.ts`. Tests lint banned words
  (`apps/web/tests/objectives.test.ts`) and combat words.
- **Colour language:** orange `#f7931a` is your own time and money (`src/ui/hud.css`
  `--ui-orange`); roster figures keep their canon colours, orange included (tricorn trim,
  Franchovy the fox): canon colours win over palette rules [DECIDED, `DA` port dressing]. Grey is the old empire. Purple appears with Nostr (zine Z5). After the office,
  everything is real 3D in the game look; the comic treatment belongs to chapter 1 only (C:43).
- **Pirate look, non-military** (canon `visualAnchors`): tricorns with orange trim, eyepatches,
  sashes with circuit patterns, rope, lanterns, antennas instead of muskets, water cannons
  instead of guns, no swords, no skulls, no bones.
- **Icons:** Lucide and Phosphor only (`src/ui/icons.data.ts`, generated from
  `icons.manifest.json`). Collectible icons exist for `tech-meshtastic` and `tech-node`. Proposed
  new ones: `flag`, `anchor`, `sailboat`, `scroll` (the log).
- **Satire names in use:** Banco Lentíssimo, Time-Savings Bank, PonchaCoin, GreyBoard,
  EfficiencyNet, Grey App Store, Central Address Registry, *MS Scheduled Maintenance*. Run a
  collision check before release (`DD` §10.6).
- **History in lines:** one fact per line, attributed in the Builder notebook with its source from
  §1.1. Never more than one sentence of history in the main path.

---

## 9 Open story questions for Felix

The short list Felix answered is `docs/DESIGN-QUESTIONS.md`. His answers of 2026-11-27 are in
`CLAUDE.md` ("Design answers", `DA`). Answered questions are marked **DECIDED 2026-11-27**; the
rest stay open. DG §15 and WG §13 point here.

1. **The ship's name.** **DECIDED 2026-11-27:** *Zarco's Drift*; built in `ship.ts` and
   `mesh/lines.data.ts`. The ship is repaired and pimped in the first weeks as missions (§3.3).
2. **The flag.** **DECIDED 2026-11-27:** the cohort's logo from soveng.com; built on the world
   flag and the cowork signs. Open: the intro inset and the zine still show the older orange
   flag.
3. **The pirate code:** are the five lines in §1.3 right? Should the code be painted on the
   courtyard wall?
4. **History in the game** (partly answered by Q5): may the myth use the 1566 sack (as "Montluc's Mistake", one line, no
   scene), the fort's irony, the 1874 cable and *vinho da roda*? The captaincies and sugar stay in
   your History of Maps talk: yes?
5. **Enslaved labour (H3) and the 1617 abductions (H7).** **DECIDED 2026-11-27:** slavery on
   Madeira is named; Felix's framing links it to inflation as hidden servitude. Claude's careful
   wording in §1.1 ("the empire learned to take without chains") waits for Felix's confirmation.
6. **Porto Santo:** a playable patch or voyage target for the ship (Qiao Lan's want), or only a
   horizon silhouette?
7. **The Chinese crew member.** **DECIDED 2026-11-27:** Qiao Lan accepted; she designed the
   Time-Savings Bank's wallet (no bank app).
8. **Her captain week.** **DECIDED 2026-11-27:** W4. W1 is Gigi (Felix, 2026-11-28).
9. **Does she live aboard the ship?**
10. **Knot of the week:** a one-line barbecue toast plus a Builder note, with a minigame only in
    W4, as now proposed?
11. **Captain slate** for W2, W3 and W5 (§4.15). **DECIDED 2026-11-27** that they come from the
    600 avatars and the roster with opt-in; the names are open.
12. **The rest of the 21.** **DECIDED 2026-11-27:** 600 avatars and the Street of SEC roster, with
    opt-in. Which ones is open.
13. **Sender of the intro note:** the note is from "yo" (`lines.ts:280`, your decision of
    2026-11-26). Is "yo" Rudi Ransom, someone in the cohort, or nobody ever revealed?
14. **Rudi Ransom.** **DECIDED 2026-11-27:** nothing is written until Felix delivers details; the
    W5 submarine photo is dropped. Still open: what are the text and form of the cryptic messages W1 to W5? Do the per-week
    mechanics in `GD` §14 stand? What is his voice, look and backstory? How does he meet the
    crew? Why did he send the device? How is his arrival "with the submarine" ordered against the
    firmware that holds "the data for the meeting with the submarine": is the firmware first and
    Rudi second?
15. **The China device:** what does it look like, how does it arrive (post office, customs,
    Racoodni?), and who opens it?
16. **The 2.4 GHz gate in W5:** which mission or scene holds it?
17. **The barbecue chef.** **DECIDED 2026-11-27:** a new local Madeiran character, not
    Franchovy. Open: Felix checks the proposal Zé Espetada (§4.18).
18. **Pablo's opt-in:** any news? Until then his lines stay generic.
19. **Tone limits.** **DECIDED 2026-11-27:** never jokes about individuals; clichés and puns are
    welcome; Gigi and Pablo joke subtly. The rest of Claude's reading (§0.1, rule 10) is open.
20. **Monday Walk locations** for W2 and W3, and talks for W3 to W5 (proposals in §5).
21. **"Maps"** stays never explained: confirmed, including in the pirate lore?
22. **BitBlitBoi's 3D model.** **DECIDED 2026-11-27:** he approved it.
23. **The welcome match.** **DECIDED 2026-11-27:** played to 3 (code change in round 26).
24. **The ship before W5.** **DECIDED 2026-11-27:** first repaired and pimped in the first weeks
    as missions (§3.3 outlines R1 to R7 as a proposal); W5 stays the first long voyage.
