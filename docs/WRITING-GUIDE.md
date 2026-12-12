# SEC Simulator: Writing Guide

Draft, 2026-11-27; updated the same day to Felix's design answers (`CLAUDE.md`, "Design answers
(Felix, 2026-11-27)", cited as `DA`). For any agent, writer or artist who puts words into the game: dialogue,
subtitles, feed lines, signs, cards, talks, radio, item notes. Read with `CLAUDE.md` (binding).
Where an older doc disagrees with `CLAUDE.md`, `CLAUDE.md` wins.

Status tags:

- **DECIDED**: a fixed decision by Felix, with its source (`CLAUDE.md` line or Felix's date).
- **IN GAME**: in the build today (branch `feat/walkable-bay`), with the file.
- **PROPOSAL**: this guide's suggestion. Not decided until Felix says yes.
- **INTERNAL**: week 6 material. Never in player-facing text before week 6, never in public material.

All paths are relative to `G:\Github\SECsim`. `src/` means `apps/web/src/`, `tests/` means
`apps/web/tests/`.

---

## 1 The voice in one paragraph

A sitcom about a crew of cypherpunk pirates who build "web5" on Madeira and laugh at
themselves first. Short sentences. A setup, a turn, out. Nerdy precision used as a punchline
("Six decimals is eleven centimetres. Five decimals is a guess with confidence."). Crude when
it is funny, never when it is just loud. Everything rude points at what people *do* or *sell*:
banks, states, surveillance, shitcoiners, tech bros, influencers, tourists' habits,
bureaucrats, and the cohort itself. Under every joke runs one idea: money, maps and networks
work better when no single power controls them.

- Funny first, nerd and artist jokes, a life sim that teaches (**DECIDED**, `CLAUDE.md` l.52).
- "We are cypherpunk pirates and fucking funny and autistic with ai psychosis building web 5."
  Self-ironic (**DECIDED**, Vibe, l.51, Felix 2026-11-21). Felix's quote keeps its spelling; the
  house spelling is "web5" (**DECIDED**, `DA` spellings, 2026-11-27).
- Gigi and Pablo lead the cohort and joke, but subtly. Never jokes about individuals; cliché
  jokes and puns are welcome (**DECIDED**, `DA` tone, 2026-11-27).
- "We are not politically correct ... see old GTA, we are San Andreas." Rude, crude, swearing,
  parody radio and ads, nothing sacred (**DECIDED**, l.51, Felix 2026-11-26).
- Playful, short, less is more; one clear next step (**DECIDED**, l.45, Felix 2026-11-26).
- Red thread: separation of money and state, in every week, mission and talk (**DECIDED**,
  l.15, Felix 2026-11-26).

---

## 2 The lore frame: cypherpunk pirates

**DECIDED** (`CLAUDE.md` l.49, Felix 2026-11-27): the lore is cypherpunk pirate lore because it
fits Madeira best. The cohort is a crew, the cowork their port, the weeks a voyage; the lore
carries the red thread. The full myth lives in the lore bible (sibling draft); this section is
what a writer needs to stay in voice.

### 2.1 What the canon already says (Street of SEC, opt-in roster)

The roster's canon (`https://sec1.citadel-resources.com/canon-lore.json`, read 2026-11-27)
already frames every member as a pirate, in almost the same words each time:

- "not a conqueror, but a breaker of locked assumptions who brings useful knowledge back to the
  commons" (Franchovy's entry; FLX600 and others repeat it).
- BrainOrb's entry: they "raid locked systems for knowledge—not people"; "No captain owns the
  street, and no pirate owns another pirate."
- Gigi's entry: "every map made to free the next traveler—not to command them."

Write inside that line. A pirate here **takes locks off things**, never things off people.

### 2.2 The mapping (PROPOSAL unless marked)

| Pirate picture | In the game | Status |
| --- | --- | --- |
| The crew | the 21 participants | DECIDED (l.49) |
| The port | the cowork (and its courtyard) | DECIDED (l.49) |
| The voyage | the six weeks | DECIDED (l.49) |
| The ship | the pirate ship *Zarco's Drift*, in play from W1 (`src/mesh/lines.data.ts` `hulls`, `ship.ts` `SHIP_PLAQUE`); repaired and pimped in the first weeks as missions (SB §3.3) | DECIDED (`DA` ship, 2026-11-27), IN GAME |
| The captain's hat | a different participant each week; the player in W6 | DECIDED (l.55) |
| The old empire's treasury | the Time-Savings Bank (from *Momo*) | DECIDED (`DA` pirate pictures, 2026-11-27) |
| Its tax collectors | the grey gentlemen | DECIDED (same) |
| A letter of marque you issue yourself | your key and seal (the seal stone, "600 000 000 000") | DECIDED (same); stone DECIDED (l.43) |
| Flags and codes | signatures, the flag (the cohort's logo from soveng.com on black, `harbour/flag.ts`; the Bitcoin B may appear at locations), hidden notes | flag DECIDED (`DA` flag); the rest PROPOSAL |
| Plunder | knowledge, copies, open data, returned to the commons | canon (2.1) |
| Cannons | water cannons only | DESIGN DOC (`docs/GAME-DESIGN.md:25` pillars, `docs/CONCEPT.md:42`: "cannons shoot water"); follows DECIDED l.13 |

### 2.3 Pirate words: allowed and banned

Allowed and encouraged (sea talk as comedy, not as threat): crew, port, deck, aboard, ashore,
drop anchor, weigh anchor, captain, logbook, chart, flag, code, letter of marque, mutiny (of AI
agents), treasure map (of 24 words), smuggle (a copy), pirate copy, bounty (a bug bounty),
shanty, rum (a label used as a config file), parrot, eyepatch, letter of marque, "Zarco's Drift"
(the ship).

In game today: "Drop anchor. Everybody ashore. That's mostly me." (Gigi, `src/objectives/data.ts`),
"See you on deck." (`src/cinematic/script/lines.ts`, s19b), "My fourteen agents formed a crew.
Then a mutiny. Then a committee." (BrainOrb, `src/npc/data.ts`), "You pitched a central server
to a pirate cohort. Read the room, Mapsky." (Shadrach, `src/talks/mapsky.data.ts`).

Banned in player text (**DECIDED** no violence, l.13; enforced partly by `tests/talks.test.ts`):
kill, shoot, gun, stab, punch, sword fight, cutlass in use, raid *on people*, hostage, loot
*from people*, walk the plank, boarding with force, blood, sinking a ship with people aboard.
Canon violence stays out: Shadrach "stops being polite" (`CLAUDE.md` l.57), Honeybadger's knife
and "kills" a process (canon-lore.json). Weapons may exist only as props that do something
harmless (a cannon that fires water, a cutlass used as a cable cutter offscreen).

### 2.4 Real sea history: use it, cite it, never glorify the harm

Madeira's history is the source of the myth. Every fact in a line needs a source in the line's
note. Verified for this guide:

| Fact | Source |
| --- | --- |
| In early October 1566 French corsairs under Bertrand (Peyrot) de Montluc landed at Funchal and sacked it; churches were damaged, many died. Accounts of ships and men differ. | Elucidário Madeirense, "Sack of the French" (https://elucidariomadeirense.pt/en/articles/3270); Brehm and Trindade 2020, *Arquivo Histórico da Madeira* (https://ahm-abm.madeira.gov.pt/index.php/ahm/article/download/37/42) |
| The Fortaleza de São Tiago was built against corsair raids; its original gate bears 1614; rebuilt 1767. | Elucidário Madeirense (https://elucidariomadeirense.pt/en/articles/1439); Visit Madeira (https://www.visitmadeira.com/en/what-to-do/culture-passionates/heritage/monuments-and-architecture/fortress-of-sao-tiago/) |
| In 1874 a submarine telegraph cable linked Carcavelos (near Lisbon) via Madeira and Cape Verde to Pernambuco, Brazil; laid by CS Seine. | Elucidário Madeirense, "Submarine Cable" (https://elucidariomadeirense.pt/en/articles/615; page 404 on 2026-11-27, see SB H10); atlantic-cable.com (https://www.atlantic-cable.com/CableCos/CandW/EATC/) |

Zarco, Porto Santo and Columbus, and the wine and sugar trade, are sourced in the lore bible
(STORY-BIBLE.md §1.1, H1-H4, H8); take facts from there, never from memory.

**Slavery on Madeira** (**DECIDED** that it is named, `DA` dark history, 2026-11-27): there were
slaves on Madeira once (sugar boom, SB H3). Felix's framing: today the time thieves keep that
servitude out of sight through inflation. Wording (Claude's reading, **to be confirmed** by
Felix): state the history plainly and seriously, in one sentence, with its source; never a joke,
never a pun, never equate it one-to-one with inflation. The bridge is the empire's method: "The
empire learned to take without chains." Not fine: "Inflation is slavery.", any line that makes
the enslaved the punchline, any line in a comic voice (FLX600, LGTM). The 1617 abductions (SB
H7) follow the same rule.

Rule (**PROPOSAL**): the 1566 raid was real violence against real people. The cohort is the
*opposite* of Montluc, never his heir. Fine: "Last time pirates came to Funchal they took the
silver. We brought a mesh." Not fine: any joke that makes the sack, its dead or the churches
the punchline. Also kept out: Mapsky must not use Madeira sugar or the captaincies (Felix's
"History of Maps" talk owns them, `docs/MAPSKY.md` §0).

---

## 3 Joke rules

1. **Hit the pattern, not the person.** Satire names are invented (l.48). Real companies,
   banks, tokens, airlines, logos: never (`docs/INTRO.md` rule 14).
2. **The cohort laughs at itself first.** Hyperfocus, too many AI agents, building the next web
   on a pirate ship (l.51).
3. **Humour hits the situation, never the player.** Nobody corrects the player's words; the OG
   corrects himself (the b-word jar) (`docs/INTRO.md` rule 6).
4. **Behaviour cliches are in, kept light, the way a country tells them about itself:** "true in
   general, wrong for the individual" (**DECIDED**, l.51, Felix 2026-11-26). Tourists (towel at
   6 am, sunburn day one, cruise herd, socks in sandals), coders, bitcoiners, shitcoiners,
   bureaucrats, tech bros, influencers, nomads, radio hams, ourselves.
5. **Never jokes about individuals** (**DECIDED**, `DA` tone, 2026-11-27); cliché jokes and puns
   are welcome. **Where else it stops** (Claude's reading in `CLAUDE.md` l.51, *still to be
   confirmed by Felix*):
   no jokes on ethnicity, indigenous peoples, minorities, religion, disability, gender or
   sexuality; no slurs; no real private persons; no violence; no sexual content
   (`src/npc/flx.data.ts` header). The behaviour shows, the label never: the words "autistic"
   and "psychosis" never appear in player text (`docs/INTRO.md` rule 6, `tests/cinematic-lines.test.ts`).
6. **Outside people only 1:1** (Felix, 2026-12-09, `CLAUDE.md` Caution): a public figure may
   appear by name, only with their own words or works, verbatim and sourced; never an invented
   line, deed or opinion, never "in the style of"; no hate taken over; no likeness without
   opt-in. Invented types keep a pun name ("Olando Rinaldo", "Rudi Ransom").
7. **Swearing is seasoning.** In game today almost all of it is FLX600's. Gigi and Pablo joke,
   but subtly (**DECIDED**, `DA` tone). PROPOSAL: never put
   swearing in a real person's mouth (Gigi, Pablo, Jin) without their release; at most one swear
   word per line.
8. **A wrong try is a scene, not a punishment**: one sentence on why, pointing at the tool,
   never at the answer (`docs/DEMO-DAY.md` §3.4).
9. **One joke per line.** If a line needs "and also", cut it in two or cut half.
10. **Running gags have stages** (`docs/GAME-DESIGN.md` §8): set up early, pay off later, never
    explain. "Why is it called Maps?" is never answered (l.19; `tests/talks.test.ts` bans
    `called Maps`).

### Good and bad, from the game

| Good (in game) | Why it works |
| --- | --- |
| "Point to me. Banco Lentíssimo would take three working days for that." (Pablo, `src/minigames/pingpong/commentary.ts`) | invented bank, a behaviour (slowness), tied to the moment |
| "Forty years, no battery, no update. You call it a mesh. I call it Tuesday." (Avó Lurdes, `src/mesh/lines.data.ts`) | the local wins; the cohort is the butt |
| "Radio is polite. It does not go through hills. Try higher." (`src/mesh/lines.data.ts`, why.hill) | joke and lesson are the same sentence |
| "Old habit. Timechain." (neighbour, `src/cinematic/script/lines.ts`, mg3) | the OG corrects himself, not the player |
| "Influencer on take 40 of the sunset. The sun should invoice that parasite." (FLX600, `src/npc/flx.data.ts`) | rude about a behaviour, not a person |

| Bad (cut or never written) | Why |
| --- | --- |
| "Kill one" (Mapsky pitch draft) | violence word; became "Unplug one" (`docs/MAPSKY.md` §1) |
| "We deleted Antarctica" | false (Web Mercator cuts only beyond ±85.05°); became the South Pole (`docs/MAPSKY.md` §1) |
| Any accent spelled out ("Zis is ze map") | nationality caricature; banned for Mapsky and the China device (l.55, l.58) |
| A joke where the China parcel "is" Chinese people | the joke is the gadget and the supply chain only (l.55) |
| "WhereWolf", "Go-ish" | too close to real product names (`docs/MAPSKY.md` §0) |

---

## 4 Principle over protocol

**DECIDED** (l.46, Felix 2026-11-20): the player understands the principle of each technology
and how they fit together, not the detail. Everyday pictures in dialogue and puzzles; field
names, NIP/BOLT numbers, hex and raw data only in the optional Builder notebook.

**DECIDED** (l.45, Felix 2026-11-26): terms (npub, Timechain and the rest) are explained in
**week 1**, not in the intro. Every lesson is optional; skipping offers a funny shortcut or
someone who solves it (l.40).

### 4.1 How to explain a term in one line

1. Pick an object the player can touch in the world (a fob, a logbook, a noticeboard, a
   balcony, a water channel).
2. Say what it *does*, in one sentence, with no jargon: "A key lets you prove something is yours
   without asking anyone."
3. Add the turn: the joke or the failure that shows why it matters.
4. Put the real term and its source into the Builder notebook row, never into the main line.
5. In the writer's note, mark what the picture simplifies; it must still be true at its own
   level (`docs/GAME-DESIGN.md` §7).

### 4.2 Pictures already in use (reuse them; do not invent a second picture for the same idea)

| Idea | Everyday picture | Where |
| --- | --- | --- |
| Private key, self-custody | the orange flat fob: "Self-custody starts at home. There is no 'forgot key' button." | `src/objectives/data.ts` ITEMS |
| Your seal from your own randomness | the seal stone, the pattern you roll with the die | `CLAUDE.md` l.43 |
| Timechain | "a logbook, a new page about every ten minutes, no eraser" (Gigi); "Each biscuit is a page of payments." | `src/npc/data.ts`, `src/cinematic/script/lines.ts` mg3 |
| Hash | the press: "One page in, four icons out. One letter changed, all new icons." | `docs/DEMO-DAY.md` §3 |
| Signature check | the Verify-o-matic cash register | `docs/DEMO-DAY.md` §3 |
| Lightning liquidity | water between two levada terraces | `docs/KNOWLEDGE-BASE.md` B3 |
| Nostr relay | noticeboards; "A relay is like my aunt in Innichen: stores everything you say, forwards it to everyone." | `docs/KNOWLEDGE-BASE.md` W2, `src/npc/flx.data.ts` |
| Mesh hop and hop limit | friends passing a note: "Three friends have passed this note along. The fourth refuses." | `src/mesh/lines.data.ts` |
| Fresnel zone | "elbow room" | `src/mesh/lines.data.ts` notebook |
| Duty cycle | "This radio may talk a tenth of the time. Unlike the cohort." | same |

### 4.3 The Builder notebook

Two columns per row, as in `src/mesh/lines.data.ts` `notebook`: `say` (the everyday sentence) and
`term` (the real term); values with unit, source and confidence live in the data file next to it
(`src/mesh/rules.data.ts`, owned by felix-bot for realism, l.73). Talks carry a `Builder` note per
slide with `confidence: 'high' | 'medium'` (`src/talks/mapsky.data.ts`). Real links go here
("Build a real one: meshtastic.org").

---

## 5 House words and banned words

### 5.1 House words

| Word | Rule | Source |
| --- | --- | --- |
| **Timechain** | always, capitalised, instead of blockchain | DECIDED, `CLAUDE.md` l.87 |
| Bitcoin | never "crypto" | DECIDED, l.87 |
| the b-word | "blockchain" appears only as the jar gag: the OG starts "It's basically a bl—", BEEEP, a biscuit in the B-WORD JAR, "Old habit. Timechain." The word itself is never written out. | IN GAME, `src/cinematic/script/lines.ts` mg3; `docs/GAME-DESIGN.md` §8 (jar: 1 sat per b-word or "crypto") |
| **web5** | one word, lowercase, the cohort's own joke, never a product; "WEB5 FM" is the radio's name; "web3", "web4" in the same pattern. Never "web 5" or "Web 5" (`tests/canon.test.ts`) | DECIDED, `DA` spellings, 2026-11-27 |
| **NGU** | the house spelling of "number go up" outside the intro ("{place} is on air. NGU.", `src/mesh/lines.data.ts`). The long form stays banned in the intro and is kept out of `src/` by `tests/canon.test.ts` | DECIDED, `DA` spellings, 2026-11-27 |
| Zarco's Drift | the ship's name; on the plaque in capitals | DECIDED, `DA` ship, 2026-11-27 |
| FIPS | "Free Internetworking Peering System"; in the cohort "Fuck IPs" (FLX: "Fuck IPs. Also fuck MAC addresses, DNS ..."). Real project, MIT, https://fips.network. Today it peers encrypted over IP, Ethernet, BLE, Tor. Its radio transport is only planned upstream: **never** show or say FIPS running over LoRa or the balloons. The mesh and the balloons carry Meshtastic/LoRa. | DECIDED, l.20, l.73 |
| gm | the first word of every node and of the cohort. Sincere, not ironic (Gigi canon: "I say GM like I mean it"). | IN GAME, `src/mesh/lines.data.ts` |
| Time-Savings Bank | full name always, never "TSB", no logo | IN GAME, `docs/INTRO.md` rule 14 |
| the grey gentlemen | habits and systems, not people; they never speak, their voice is a ledger, banner, waiting loop, brochure, napkin; never "the state" | IN GAME, `docs/INTRO.md` rule 13 |
| the orange Bitcoin scooter | never the real brand name of the Vespa style | `docs/INTRO.md` rule 14; intro test bans "vespa" |
| clanker | the cohort's word for an AI agent (LGTM is "the clanker") | IN GAME, `src/lockin/rooms/w1.ts` |
| sats | the unit for small sums in jokes (21 sats) | IN GAME |
| SI units, real numbers | metres, seconds; mark assumptions | DECIDED, l.88 |

### 5.2 Banned (with the test that enforces it)

| Banned | Where enforced |
| --- | --- |
| blockchain, crypto (as substring) | intro: `tests/cinematic-lines.test.ts`; NPCs: `tests/npc.test.ts`; objectives: `tests/objectives.test.ts`; lock-in: `tests/lockin.test.ts`; mesh: `tests/mesh-data.test.ts`; talks: `tests/talks.test.ts` |
| NIP or BOLT numbers, hex, `[`, "placeholder" in a line | npc, objectives, lock-in tests |
| intro only: drone, vespa, airline, autistic, psychosis, tsb, $hour, "the same key", ngmi, nocoiner, "to the moon", "number go up", "staying poor", "red pill" | `tests/cinematic-lines.test.ts` FORBIDDEN |
| talks: escape, trapped, prison; kill, shoot, gun, stab, punch; vodka, bear(s), KGB, comrade, Kremlin, Soviet, babushka; "autis"; "called Maps / why ... Maps" | `tests/talks.test.ts` |
| Week 6 words before week 6: submarine, balloon, periscope, "stage 4", "week 6", Rudi, finale. Exception: "test balloon" only in W5 (C:55 decides a test balloon in week 5), only from the module `docs/MESH-GAMEPLAY.md` §14 names; never in mesh or talk data files | `tests/mesh-data.test.ts:177`, `tests/talks.test.ts:154`; INTERNAL rule |
| A real person's name with words or deeds they never said or did (a name stands only with their own verbatim, sourced material); hate from any source | `CLAUDE.md` Caution (Felix, 2026-12-09) |
| German anywhere in the repo or game (except a name like "Knödel" or "Speck" as a joke word) | DECIDED l.86 |
| "escape room" in player text | the lock-in is called "lock-in" (`tests/talks.test.ts` bans "escape"; `docs/DEMO-DAY.md`) |

---

## 6 Lengths, reading times, formats

### 6.1 Limits that exist

| Text | Limit | Source |
| --- | --- | --- |
| Intro balloon, thought, PA, whisper, muffled, napkin | 28 chars × 3 lines | `src/cinematic/script/layout.ts` |
| Intro caption, quote | 36 × 3 | same |
| Intro label | 36 × 2; phone 32 × 6; zine 40 × 3; invitation card 34 × 2 | same |
| Sound word | 24 × 1; minigame verb ("STACK!") 12 × 1 | same |
| Game subtitle in the intro after the handover | 50 × 1 | same |
| Spoken line in the world (NPC talk, FLX quip and reaction, talks) | at most 100 chars | `tests/flx.test.ts`, `tests/talks.test.ts` |
| Lock-in line | at most 90 chars | `src/lockin/rooms/w1.ts` header |
| NPC talk pool | 1 to 6 lines per NPC | `tests/npc.test.ts` |
| Mesh sign at a break point | at most 3 words ("Hill.", "That roof.") | `tests/mesh-data.test.ts` |
| Mesh feed | 3 lines visible, each fades after 9 s | `src/mesh/feel.data.ts` (`feedLines`, `feedLineS`) |
| Russian words for Mapsky | at most 2 per scene, only nu, davai, konechno | `docs/MAPSKY.md` §0 |
| Momo and other quotes | at most two sentences, verified source, in `quotes.ts` | `docs/INTRO.md` rule 16 |

### 6.2 Reading time

A line stays at least `max(1.5 s, 0.4 s + characters / 15)`; chained lines get 0.25 s gaps, a
shot a 0.3 s tail (`src/cinematic/script/reading.ts`, `docs/INTRO.md` rule 10). So 15
characters per second: a 100-character line needs about 7.1 s. During a minigame at most one
short line is on screen; text takes at most 45 % of play time. PROPOSAL: use the same formula
for every world subtitle and keep world lines at 60 to 90 characters; anything over 100 is two
lines.

### 6.3 Formats

- **Subtitle box** (world and intro from chapter 2): bottom centre, the speaker in an orange
  uppercase name tag (`.hud-say-name`, `src/ui/hud.css`), the text below. Speaker strings are
  written in capitals in data (`speaker: 'GIGI'`); an empty name hides the tag (narrator).
- **Feed** (mesh channel, `src/mesh/lines.data.ts` `feed`): `{who}, via {hops}: “{text}”`
  relayed, `{who}: “{text}”` direct, plain `{text}` for the system. Curly quotes.
- **Prompt line** (keys): `Key: verb object`, separated by ` · `. Examples: "E: take an antenna
  ({left} left)", "Release Q: plant here · R: mast section {sections}/{max} · Esc: cancel".
  Table tennis: "A / D or mouse: move · Space or click: serve · Esc: leave".
- **Goal chip**: imperative, 2 to 5 words, no full stop: "Ride to your flat", "Go to the cowork",
  "Play a match". The next step under a chip starts "Next: ...".
- **Item toast**: title "New item: flat key", then one note line with the joke.
- **Stage direction**: in brackets, present tense, speaker null: "(He draws it on a napkin. To
  scale. With a north arrow.)"
- **Placeholders**: `{name}` filled by `fill()` (`src/mesh/lines.data.ts`); intro uses `sample`
  for the longest value so layout tests can check it.
- **Name tags over heads** (`src/npc/label.ts`): the character's display name as in data, e.g.
  "BitBlitBoi", "Avó Lurdes", "LGTM, BrainOrb's agent" in the feed. Keep roster spelling exactly
  (BrainOrb, BitBlitBoi, FLX600, SECrab, handpacker lowercase).

---

## 7 Character voices

Each voice: three lines that exist in the game, then do and don't. Lines for real people are
fiction and need that person's release (Gigi: `needs Gigi's release` in data).

### Gigi (real, opt-in; host 1)

Source voice: his essays at https://www.dergigi.com/words and his canon entry. Short, warm,
aphoristic; triads and parallel lines; gentle reframes ("you can't change Bitcoin, but it will
change you"; "money is time"); recurring images of rabbit holes, maps, notes, lanterns; sincere
gm. Titles like "Bitcoin Is Time", "The Words We Use In Bitcoin", "Brevity".

In game (`src/npc/data.ts`, his T lines, each under its own `// needs Gigi's release`):
- "The Timechain: a logbook, a new page about every ten minutes, no eraser. Unlike my diary."
- "Don't trust, verify. I said that to my coffee machine. It agreed. Suspicious."
- "Demo Day is Friday. Ship one thing. Not fourteen. Fine, fourteen. One must work."

Do: let him be the calm one with the clean one-liner; use his real images (notes, maps for the
next traveller, time); let him gently land other people's punchlines ("Correct diagnosis. Worst
possible delivery.").
Don't: parody him or quote him as fact (every line is fiction and needs his release); put
swearing or edgy jokes in his mouth; make him explain the "Maps" name (his "Shortcut. It's on a
map you don't have." is a wink, flagged [F]).

### FLX600 (real, opt-in; the badly timed joke)

Canon: "Italian sloppypasta al dente con peperoncino", bull horns, Tirolerhut, eyepatch, mixes
languages, "can-meme". Role **DECIDED** (l.56, Felix 2026-11-26): the unhinged, edgy joke that
is inappropriate *in that moment*. Angles: timing, South Tyrol self-irony, tech satire
(`src/npc/flx.data.ts`).

In game:
- "Welcome to SEC! Six weeks, no salary, one shower for nine nerds. You'll fucking love it."
- "560 metres and they call it Monte? At home that's the fucking cellar."
- "Our Speck has protected origin. Your coin has a protected founder wallet."

Do: the edge is WHEN and HOW, never WHO; always give a reaction from whoever stands near ("FLX,
no.", BitBlitBoi's stare, Franchovy taking the plate); keep his facts true (Innichen drains to
the Black Sea, 116 municipalities: listed for felix-bot to confirm).
Don't: jokes on ethnicity, religion, disability, gender, sexuality, slurs, real private persons;
anything about week 6 (spoiler lines are flagged `spoiler: true` and kept out of the bundle,
commit 31938da); more than 4 quips in 10 minutes (`timing.maxPer10Min`).

### Mapsky (invented; the central-map man)

**DECIDED** (l.58): autistic and Russian, not a real person; the most competent map person in
the room, wrong about servers. Full sheet: `docs/MAPSKY.md` §0; strings in
`src/talks/mapsky.data.ts`.

In game:
- "You are here. Not approximately. 32.648113, -16.908472."
- "Decentralised is fine. Every user decides alone, freely, to use my server."
- "Understood. One central map, on every device. Still one map. Central in my heart."

Do: precision as punchline (decimals, projections, licences); pitch-deck energy (TAM, deck v48);
he is a peer; when the cohort's copies keep his map up, he calls them a workaround.
Don't: label him (no "autis" in any string); accent spelling or Russia caricature (no vodka,
bears, KGB, comrade, Kremlin, Soviet, babushka); make him the antagonist (that job belongs to
the grey gentlemen).

### BitBlitBoi (roster; flatmate, harbour flat; the "why")

Canon: from "the land of keyboard keys", tests every spell twice, a living debugger, sensor
mushrooms. Hint tier: the principle in one everyday sentence; "Bit, do it" solves with shared
credit (`docs/DEMO-DAY.md` §5).

In game:
- "I test every spell twice. The second run is to rule out luck."
- "It is not the antenna. It is never the antenna. ... It was the antenna."
- "That is a hope, not an answer. I tested hope twice. It failed both runs."

Do: dry, exact, slightly pained; deadpan stage directions ("(stares. The stare has a stack
trace.)"); he names the cause.
Don't: let him lecture past one sentence; let him give the answer in the "why" tier (only the
principle); make him mean.

### LGTM (BrainOrb's agent, "the clanker")

**IN GAME**: speaks only where BrainOrb is (`src/npc/flx.ts`); a channel voice, not a figure
(`FLX_CHANNEL_VOICES`). "Clanker it" solves at once with one visible side effect that breaks the
principle and returns on Friday (`docs/DEMO-DAY.md` §5).

In game:
- "LGTM. Shipped. I would like to take credit."
- "Logged as feature request #4412: bank holiday mode."
- "LGTM. Served. Merged. The bay is upside down. The room votes it fine."

Do: cheerful, corporate, overconfident; log-and-ticket language; its help always costs the
principle, visibly.
Don't: let it be right about a principle; make it menacing (it is a joke on us and our agents,
not "AI doom"); give it a body (no model).

### Franchovy (roster; flatmate, Old Town flat; cook, note taker, LLM doubter)

Canon: "Chef that cooks stuff up sometimes", note taker, LLM doubter, Minecraft, "doesn't give a
crap if you make fun of his beliefs". He is **not** the barbecue chef (**DECIDED**, `DA` chef,
2026-11-27); he cooks in the flat and helps at the grill.

In game (`src/npc/data.ts`, `src/objectives/data.ts`):
- "Your agent says the steak is done. Your agent has never eaten."
- "I take notes by hand. My notebook has never hallucinated."
- "My source is a grill. Come Monday. Verify it." (`src/talks/mapsky.data.ts`)

Do: short, practical, food as verification; the plate as a reaction ("(takes FLX's plate
away.)").
Don't: make him anti-tech (he doubts LLMs, not computers); write his heritage (canon: half
Japanese, half European) into jokes; make him the cohort's servant (he cooks because he wants to).

### Shadrach (roster; flatmate, harbour flat; the "where")

Canon: early-net veteran, lion's mane, tattoo maps of vanished forums and forks, keeps old copies.
Canon violence ("stops being polite") stays out (l.57).

In game:
- "I remember the net before the walled gardens. Guestbooks, no landlords."
- "Locked protocol? I kept an old copy. I keep an old copy of everything."
- "You built a very long extension cord." (`src/mesh/lines.data.ts`)

Do: slow, low, a little mythic; points at places (his hint tier says *where*); the archivist who
saves the day with a copy.
Don't: nostalgia as sermon (canon: he "does not romanticize the old network"); threats; jokes
about his body (his tattoos are canon maps of vanished forums and forks, nothing more).
FLX600's tattoo quip in the lock-in (`l-tattoo`, `src/npc/flx.data.ts`) is on FLX600 himself and
LGTM answers it; Shadrach is not in it (compliance F19, 2026-12-10).

### Avó Lurdes (invented; the grandmother next door)

**IN GAME** as a feed voice and perch host (`src/mesh/lines.data.ts`): her balcony is a perch,
her shouting across the lane is the original mesh.

In game:
- "Forty years, no battery, no update. You call it a mesh. I call it Tuesday."
- "Huh."
- "Bring two. One is for listening to you." (reaction to FLX, `src/npc/flx.data.ts`)

Do: unimpressed, generous (cake), always one step ahead ("Grandma is 3 hops ahead"); the local
who wins.
Don't: make her the butt (old age, technology confusion); Portuguese words beyond "Avó"
(English everywhere, l.86) unless Felix allows a few; caricature Madeiran accent.

### Racoodni (invented; the raccoon)

**IN GAME** only as a stage direction ("(The projector goes grey. Racoodni is in the window,
holding a cable.)", `src/talks/mapsky.data.ts`); designed in `docs/GAME-DESIGN.md` §8 and
`docs/MESH-GAMEPLAY.md` §8/§9. He never speaks.

Existing lines about him (docs):
- Everyone, deadpan: "There are no raccoons on Madeira."
- "The raccoon did a better site survey than all of you."
- Feed: "Number go sideways." (when he steals a node)

Do: he is the hint system (steals badly mounted nodes and re-sites them better); deadpan denial
from every NPC; snacks as bribes.
Don't: give him dialogue; make him lose (he is always a little smarter than the cohort); let
him be cruel (he takes things, never hurts anyone).

### Rudi Ransom (invented; INTERNAL)

Only what `CLAUDE.md` l.55 says: an eccentric antivirus-tycoon type, fictional, no real name or
likeness; hacker, cypherpunk, anti-state, showman, paranoid about surveillance; arrives with the
submarine in week 6; sends the China device in week 5 and cryptic messages in weeks 1 to 5;
hands over the firmware key in week 6. **"Further details come from Felix; do not invent
them."** No lines exist; this guide gives no sample lines and no voice. His name never appears
in player text before week 6 (`tests/talks.test.ts` bans `\bRudi\b`). Open questions in §13.

### Qiao Lan, "Bowline" (invented; sailing master; DECIDED)

**DECIDED** (l.50, Felix 2026-11-27): the cohort is diverse; among the participants is a Chinese
woman, a full member with her own role, skills and jokes. **DECIDED** (`DA` Qiao Lan,
2026-11-27): she is Qiao Lan, "Bowline", from Qingdao, sailing master and keeper of the log; she
used to design the Time-Savings Bank's **wallet** (never "the bank app"); she is captain in week
4. Claude's reading in l.50: never the butt of the China device storyline, never its explainer by
default. Want, flaw and running gags: SB §4.10.

Voice rules for whoever writes her (PROPOSAL):
- Her jokes come from her role and her running gag, the same way as everyone else's.
- When the China parcel arrives (W5, INTERNAL), she reacts like any crew member to an
  unreadable box ("decrypt and verify, then trust"); nobody turns to her for an explanation.
- No accent spelling, no fake broken English, no Chinese words as decoration, no food or
  family-pressure cliche as her character, no "tiger" anything, no qipao by default.
- She can be the butt of a joke about her own behaviour (the helm she won't hand over, her
  checklists, the log), exactly as BrainOrb or FLX600 are.

### Zé Espetada, the barbecue chef (invented local; PROPOSAL, chef DECIDED)

**DECIDED** (`DA` chef, 2026-11-27): the barbecue chef is a new local Madeiran character. Name,
role and voice are a PROPOSAL in SB §4.18: José Freitas, called Zé Espetada after his laurel-stick
skewers. No lines exist in the game yet.

Proposed lines:
- "Laurel stick, salt, fire. Version one. Never needed an update."
- "You want the recipe? Watch me. Then it is yours. Nobody can take it back."
- "Smoke on the hill means food. Oldest network on the island."

Do: warm, dry, few words; the host and the expert; jokes about the job (fire, smoke, the tally
stick, "Does it cook?"); real dish names in Portuguese (espetada, bolo do caco, milho frito,
lapas); "cash, sats or a story" as his red-thread line.
Don't: phonetic accent, broken English, "lazy island" or "poor local" jokes, the local as the
punchline, folklore costume; jokes about being Madeiran come only from him, about himself.

### Pablo and Jin (short)

Pablo: placeholder host without likeness until his opt-in (l.54); fiction, never quotes; jokes,
but subtly (**DECIDED**, `DA` tone); brisk rules-and-table-tennis voice ("Table tennis is mandatory. It's the only thing here with a central
authority. Me."). Jin: roster organiser, not in the world yet (`FLX_ABSENT`); appears in the
Mapsky talk ("One fan. Write that down. That is the whole risk register.").

---

## 8 Satire targets and inventing names

Targets (**DECIDED**, l.48 and l.51): shitcoins, NFTs, banks, states, surveillance, tech bros,
influencers, tourists' behaviour, bureaucrats, ourselves.

Invented names already in use (reuse them before inventing more):

| Name | What | Where |
| --- | --- | --- |
| Time-Savings Bank (Branch 384; agent "TSB/21/b") | the grey bank from *Momo* | `src/cinematic/script/lines.ts`, `src/lockin/rooms/w1.ts` |
| Banco Lentíssimo | the slow island bank | `src/objectives/data.ts`, `src/minigames/pingpong/commentary.ts` |
| Time Futures | product of the bank, no ticker | `docs/INTRO.md` rule 14 |
| PonchaCoin | token from the promenade promoter | `docs/GAME-DESIGN.md` §8, `src/lockin/rooms/w1.ts` |
| EfficiencyNet | the grey gentlemen's one-tower mesh | `docs/MESH-GAMEPLAY.md` §8 |
| GreyBoard | one central noticeboard (W2 trap) | `docs/DEMO-DAY.md` §8 |
| wepeace, OneTile, wepeace Pay, TrailPal, PinPop, RouteRoulette, NapNav | Mapsky's products and rivals | `docs/MAPSKY.md` §0 |
| WEB5 FM | the radio | `src/audio/radio.data.ts` |
| Rudi Ransom, Olando Rinaldo | pun names for tycoon and footballer types | `CLAUDE.md` l.55, l.92 |
| Node McNodeface, Aunt Enna, Sir Pings-a-Lot, Works On My Hill | node names | `src/mesh/lines.data.ts` |

Rules for a new name:
1. **The pun names the pattern** (Lentíssimo = very slow; Ransom = ransomware; EfficiencyNet =
   efficiency as an excuse for central control).
2. **The tycoon pun rule** (PROPOSAL, from the two existing cases): first name ordinary and
   alliterative or near-real in rhythm, surname a pun on the vice or the trade; never one letter
   off a real celebrity's name; nobody alive would be identified by looks or biography.
3. **Collision check**: search the name; drop it if a real company, token, app or person uses
   it, or if it is one letter off one ("WhereWolf" and "Go-ish" were cut).
4. **No real logos, tickers, colours that read as a brand.** The bank has no logo.
5. **Banks never abbreviated to a real-looking acronym** in player text (see §13 on "TSB/21/b").

---

## 9 Templates

### 9.1 How-to-play card (PROPOSAL; DECIDED that every game has one, l.45)

One card exists: the table tennis lobby (`src/minigames/pingpong/view.ts:376`). It shows rules
and keys but no guided first run. The template extends it. Format:

```
TITLE        the game's verb or name, ≤ 12 chars        TABLE TENNIS
GOAL         one sentence, ≤ 60 chars                    First to 7, win by 2. Beat Pablo once.
KEYS         prompt format, ≤ 2 lines                    A / D or mouse: move · Space or click: serve
HOW YOU WIN  one sentence                                Get the ball past him. He gets tired.
NO LOSE      one sentence: why failing is fine           Lose and he wants a rematch. That is all.
BUTTONS      Play · Show me first · Skip
```

Rules: the first run is guided (the game shows one move before asking for it); the card never
teaches the lesson, only the controls; one joke at most, on the GOAL or NO LOSE line; "Skip"
always present (learning is optional, l.40). Values must match the code (`pointsToWin: 7` in
`src/minigames/pingpong/logic.ts`).

### 9.2 Mission brief (pattern IN GAME, `src/mesh/lines.data.ts` `hole`)

```
title:  First Light
brief:  Bring four places on the Bay channel. The cowork antenna already talks. Nobody answers.
intro:  First Light: bring four places on the Bay channel. The antenna crate stands in the cowork courtyard.
chip:   Next: an antenna from the crate in the cowork courtyard
```

Rules: title 1 to 3 words, a pun if it is free; brief = goal sentence + a situation with a turn;
the intro names *where to go first*; the chip always shows one next step. The why of the week
(red thread) goes into the payoff line, not the brief ("Every roof you asked now talks to every
other one.").

### 9.3 Gigi ride exchange (CUT)

Cut on 2026-12-10 (compliance F11): `RIDE_LINES` in `src/objectives/data.ts`, his guard lines
and his navigator set (turn calls and banter from the trailer) are deleted. Every one of those
lines was invented in his voice, and since arrival v3 no ride seats him; the goal chip and the
route guide show the way. One rule stays: if a ride ever seats Gigi again, every line he gets
carries `// needs Gigi's release` on its own row before it ships (CLAUDE.md, "Gigi's release").

### 9.4 Talk slide (pattern IN GAME, `src/talks/mapsky.data.ts`, readable copy `docs/MAPSKY.md`)

```
Screen: title (≤ 40 chars, caps allowed), optional sub, one art id
Beats:  2 to 4 lines, speaker: text, each ≤ 100 chars; one heckle from the room
Builder: one fact with confidence high|medium, the source in the note
```

Example (pitch slide 3): screen "ONE SERVER." · Mapsky: "One server. In one room. With one
very good fan." · Jin: "One fan. Write that down. That is the whole risk register." · Builder:
"web maps start at zoom 0 with the world in one 256 px tile. Confidence: high." Rules: the slide
title is the joke's setup, the room's heckle is the turn; every talk ends on the red thread (the
room, not one server, holds the map); the projector is the slickest thing on the island.

---

## 10 Where every text lives and how to change it

| Text | File | Notes |
| --- | --- | --- |
| Intro: balloons, captions, signs, phone, zine, minigame words | `src/cinematic/script/lines.ts` | change `text` only; keys are stable; durations follow from length |
| Intro quotes (Momo and others) | `src/cinematic/script/quotes.ts` | verified wording and source only |
| World NPC talk lines (Gigi, Pablo, flatmates) | `src/npc/data.ts` | ≤ 6 per NPC |
| FLX600 quips, reactions, mute texts, timing | `src/npc/flx.data.ts` | `moment`, `when`, `needsRelease`, `spoiler` per quip |
| Story beats, goal chips, guard lines, item toasts | `src/objectives/data.ts` | |
| Table tennis commentary | `src/minigames/pingpong/commentary.ts` | |
| Lock-in W1 room and Friday show | `src/lockin/rooms/w1.ts` | ≤ 90 chars |
| Mapsky talks and daily lines | `src/talks/mapsky.data.ts` + `docs/MAPSKY.md` | change both together |
| Mesh: briefs, perches, why-not lines, feed, notebook rows | `src/mesh/lines.data.ts` | realism numbers in `src/mesh/rules.data.ts` (felix-bot) |
| Radio DJ lines | `src/audio/radio.data.ts`, FLX600's in `src/npc/flx.data.ts` | ≤ 99 chars |
| Collectibles (names, real links, no affiliate links) | `src/collectibles/data.ts` | l.47 |
| Credits, music credits | `src/ui/credits.ts`; tracks from `tools/assets/music.json` | Zazawowow with the Wavlake link (l.12) |
| UI icons | `src/ui/icons.manifest.json` → `scripts/build-icons.mjs` → `src/ui/icons.data.ts` (generated, do not edit) | Lucide and Phosphor, licences in `public/licenses/icons.txt` |

How to change a line:
1. Edit the text in its data file (never in a system file such as `game.ts`).
2. Keep the key or id; add a note with context, speaker and source of any fact.
3. Run the checks from the repo root: `corepack pnpm typecheck && corepack pnpm test` (Vitest;
   `docs/DEVELOPMENT.md`). Length,
   banned words, keys and reading time are checked there.
4. Lines for a real person keep the `needs ... release` marker.

---

## 11 Checklist for any new line

- [ ] Is it funny or necessary? If neither, cut it.
- [ ] One joke, one idea, one next step.
- [ ] English only; Timechain; no "crypto", no b-word written out; no NIP/BOLT numbers, no hex.
- [ ] Within the length limit of its type (§6.1); reads at 15 chars/s in the time it gets.
- [ ] Punches at a behaviour or a product, not at who someone is; no slur; no real private person.
- [ ] No violence word; pirates take locks off things, not things off people.
- [ ] Real person speaking? Fiction, marked "needs release", no swearing without their yes.
- [ ] Invented names pass the collision check.
- [ ] Any fact is true and sourced in the note; any simplification is marked.
- [ ] Technical detail sits in the Builder notebook, not in the main line.
- [ ] Ties back, where it can, to the red thread: money and state, one map against many copies.
- [ ] No week 6 word, no Rudi Ransom, no submarine or balloon before week 6.
- [ ] FIPS never shown over LoRa or the balloons.
- [ ] Nobody laughs at the player; the player is never stuck because of a lesson.
- [ ] Tests pass.

---

## 12 Inconsistencies found while writing this (for Felix or the next pass)

1. **"Number go up"**: **DECIDED 2026-11-27** (`DA` spellings): the house spelling is "NGU"; the
   mesh feed says "{place} is on air. NGU."; the long form stays banned in the intro.
2. **"TSB"**: `docs/INTRO.md` rule 14 says never abbreviate the Time-Savings Bank; the lock-in
   speaker is "AGENT TSB/21/b" (`src/lockin/rooms/w1.ts`).
3. **"timechain" lowercase** in a DJ line: resolved 2026-12-09, the old lines went with the
   soundtrack (`src/audio/radio.data.ts`); the house word is "Timechain".
4. **"Web 5" vs "web 5"**: **DECIDED 2026-11-27** (`DA` spellings): "web5" everywhere; the radio
   stays "WEB5 FM". Fixed in `src/npc/data.ts`, `src/cinematic/script/lines.ts`, `ship.ts`.
5. **Intro rule 6 vs the Vibe decision**: `docs/INTRO.md` rule 6 still says "never at outsiders";
   `CLAUDE.md` l.51 (2026-11-26) widened it to invented outsiders and whole professions. CLAUDE.md
   wins; INTRO.md should be updated.
6. **Subtitle length**: the intro's game subtitle type is 50 × 1, while world lines may run to 100
   characters (two lines in the HUD box). One rule for both would help.

---

## 13 Open questions for Felix

Felix answered the merged short list in `docs/DESIGN-QUESTIONS.md` on 2026-11-27 (`DA`).
Answered questions are marked **DECIDED 2026-11-27**. Duplicates of SB §9 are dropped here: tone
limits (SB Q19), ship's name (SB Q1), the Chinese member (SB Q7), Rudi Ransom (SB Q14), the chef
(SB Q17). Writing-only questions:

1. Pirate frame mappings. **DECIDED 2026-11-27:** yes, all three (§2.2).
2. May lines mention the 1566 sack at all, and only as contrast ("they took silver, we brought a
   mesh")? (Slavery: **DECIDED 2026-11-27** that it is named; the wording in §2.4 waits for your
   confirmation.)
3. May real people (Gigi, Pablo, Jin) swear in fiction, with their release? (Tone: **DECIDED
   2026-11-27** that Gigi and Pablo joke subtly and nobody jokes about individuals.)
4. Avó Lurdes: a few Portuguese words allowed (obrigada, bolo), or strictly English?
5. Spelling. **DECIDED 2026-11-27:** "web5" and "NGU".
6. The six inconsistencies in §12: which side wins in each?
