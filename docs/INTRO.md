# Intro: from the grey office to the orange scooter

**Looks, 2026-11-26 (Felix: "the comic filter is too much we need to transition to real 3d after
the office").** Only chapter 1, the grey office, is a motion comic, and a clearly lighter one
(section 6.1). The bridge shot `t10` drains the comic away where the player leaves the office,
and every shot after it is real 3D in the game look: no ink, halftone or posterise pass, full
colour, the words in the game's subtitle box. This replaces "comic until the handover" of version
2. Sections 6, 7 and 13.2 describe the look as built. The shot entries of chapters 2 to 7 in
section 4 keep their script (words, timing, sound, bridges, minigames); where they name panels,
balloons, sound words, paper or the comic pass, section 13.2 says what is on screen instead.

Status 2026-11-22. Script and shot list of the opening cinematic, version 2 (v1: 2:45, 27 shots,
no lessons; see the git history of this file). All three sections of the build are done: the
comic toolkit and the office act (A), the minigames (B; PACK! an animation since 2026-11-26), the gate, the zine, the flight, the
touchdown, the pickup and the dissolve into the game (C), and the fixes of the two juries
(section 13.1); section 13 lists what was built and where it differs from this script. Briefs by Felix in `CLAUDE.md` ("Opening as a
cinematic", "Intro v2", "Learning is optional", "Principle over protocol", "Satire", "Vibe")
and his words of 2026-11-21: quote Momo and the Grey Gentlemen, tell the cypherpunk story before
take-off, let the player understand Bitcoin and Nostr through the culture, build strong bridges
from start to departure to arrival, style it as a comic, add small minigames, longer is fine.
`CLAUDE.md` wins where this file disagrees. "(assumption)" marks what still needs Felix's yes,
**[F]** marks a line that needs his review, "needs Gigi's release" marks Gigi's lines.

How this version was made: three competing scripts, scored by three juries (newcomer, OG culture,
feasibility). Skeleton from script 3 "Seat 4A" (short office, the story at the gate before
take-off, the principles in flight by doing). Pages, jokes and the 2D minigame technique from
script 2 "People who didn't ask". The Grey Gentlemen arc, the switched-off balloon and the
napkin relay from script 1 "The Grey Gentlemen". Every must-keep and must-fix point of the
juries is applied; section 11 lists them. Evidence from the measured run of v1 (run 2: Chrome
headless, ANGLE d3d11, 1280×720, preview build 9a62678 on :5231) is cited as frame numbers
(`f027` etc.); I looked at each cited frame on the contact sheets.

## 1 Rules

1. **Length.** Maximal timeline 7:00 as built (every minigame runs to its timeout, the zine and
   the seat pocket turn their own pages after every printed word; handover at 6:56), typical
   about 6:20 (games played, pages clicked on), OG fast path about 4:10 (chapters 3 and 4
   skipped). Felix allows 4 to 7 minutes if every minute carries (2026-11-21). The first
   minigame starts at 0:46. Section 13.1 lists what grew after the juries; section 12 question 9
   offers cuts.
2. **Skip and chapters.** `Esc` or the "Skip intro" button skips everything and lands in the end
   state (section 7), as today; holding `Space` for 0.8 s does the same. `N` or the small tab
   "next ▸" in the comic frame jumps to the start of the next chapter; a running minigame then
   ends with its default result. `N` works only before the handover and is swallowed for 1 s
   after it (in the game `N` moves the clock). The arrow keys are never used (they walk), except
   on the zine pages, where → turns and ← goes back while the game has no control.
3. **Plays once.** New storage key `secsim.intro.v2` (`'seen'` after the end or a skip), so
   everyone who saw v1 sees v2 once. Minigame results go to their own key
   `secsim.intro.results.v1`, never into the story store `secsim.story.v1`. Every read and write
   in `try/catch`; without storage the intro plays again (harmless) and results use defaults.
   `?intro=1|0`, `?introgate=0`, `?audio=0` stay; new `?comic=0` switches the comic pass off.
4. **Learning is optional.** Every lesson can be skipped per chapter. Every minigame solves itself
   after its timeout and never fails hard. Nothing the game needs later exists only in the intro:
   the zine stays readable after the intro (section 7), the player's seal is a throwaway glyph
   the game makes anyway, the Demo Day rule also comes from Pablo (`objectives/data.ts:143`).
5. **Interaction.** One prompt (the phone's "I'm in") and four minigames (PACK! is animated). Mouse and `Enter`
   only; `Space` is never taken by a minigame (it is the skip hold). Touch comes later.
6. **Humour hits the situation, never the player.** Nobody corrects the player's words, nobody
   laughs at a newcomer. The OG neighbour corrects himself (the b-word jar). The cohort laughs
   at itself (cables, laptops, AI agents, web5), never at outsiders or real conditions of real
   people; the words "autistic" and "psychosis" never appear, the behaviour shows instead.
7. **A comic in the office, the game's subtitle box after it.** Chapter 1: speech balloons
   anchored at the speakers, thought balloons, jagged PA balloons for announcements, caption
   boxes, sound words as lettering (section 6). From the bridge `t10` on (2026-11-26): every
   spoken line and caption runs in the subtitle box in the HUD tokens, the speaker in the orange
   name tag; sound words are heard, not lettered; only a minigame's verb and a balloon printed in
   the zine stay lettering. The handover changes nothing about it.
8. **One text file.** Every intro text (balloons, captions, sound words, signs, phone, zine,
   minigame words, holds, quotes) lives in `apps/web/src/cinematic/script/lines.ts` under a
   stable key, with type, speaker and a context note; quotes in `script/quotes.ts` with their
   source. Durations follow from the text (rule 10), so Felix changes text and nothing else.
9. **Layout limits** (characters per line × lines, checked in Node by a greedy word wrap):

   | Type | Limit | Type | Limit |
   | --- | --- | --- | --- |
   | balloon, thought, PA, whisper, muffled, napkin | 28 × 3 | caption, quote | 36 × 3 |
   | label | 36 × 2 | phone | 32 × 6 |
   | zine text | 40 × 3 | invitation card | 34 × 2 |
   | sound word | 24 × 1 | minigame verb | 12 × 1 |
   | game subtitle (after the handover) | 50 × 1 | sign on a prop ("glance") | no limit, no reading time |

10. **Reading time.** A line stays at least `max(1.5 s, 0.4 s + characters / 15)`. Lines that
    appear one after another chain with 0.25 s gaps; lines shown together count as one text
    plus 0.25 s per extra line; a shot needs its chain plus a 0.3 s tail. So no text runs faster
    than 15 characters per second. "Glance" items (signs on props, sound words, tags) carry no
    lesson alone and need no reading time. During a minigame at most one short line is on
    screen; text takes at most 45 % of the play time (measured per minigame in section 5).
11. **Words.** "Timechain", never "blockchain"; Bitcoin is never "crypto", and no intro text
    contains the letters "crypto" at all (the test checks substrings). No NIP or BOLT numbers,
    no field names, no hex. "npub" and "Timechain" are translated where they first appear
    (`s08b`, `mg3`). Everything in the game and in this file is English.
12. **Real people.** Only Gigi appears (opt-in on Street of SEC); all his lines are fiction and
    need his release. Pablo and Jin do not appear. No real person as a figure or likeness: no
    Satoshi, no cypherpunk founder, no author of Nostr. The zine names documents and years
    instead ("1993: a manifesto", "nine pages from a pseudonym").
13. **The Grey Gentlemen** (Michael Ende, *Momo*, 1973) are habits and systems, not people. They
    never speak; their voice is a ledger, an IT banner, a waiting loop, a brochure or a napkin on
    bank letterhead. They never touch money or a press; a bowler, a cigar, the bank and money
    never share one picture. Faceless, no origin features, no "secret elite" imagery (no strings,
    globes, puppeteers), never "the state". Cigars are rolled calendar pages and never lit. They
    fade with every "no" the player says. Design from the book's description only, in our own
    style; nothing from the 2025 film.
14. **Satire and brands.** Invented names only: the Time-Savings Bank (never abbreviated "TSB",
    no logo), "Time Futures" without a ticker. No real company, bank, token, airline or logo. The
    plane keeps its invented tail mark; the scooter is "the orange Bitcoin scooter". "web5" is
    the cohort's joke, lowercase, never a product.
15. **No violence, no flying, nothing from week 6.** The player is a passenger in a cutscene and
    never flies. No submarine, no balloons (not even orange party balloons), no tycoon. The
    antennas stay "for later" (week 4 mesh).
16. **Momo and other quotes.** Felix released Momo quotes (2026-11-21). Wording only from a
    verified source, at most two sentences per quote, marked "own translation", all in
    `quotes.ts`. Until a slot is filled it shows our own fallback line without a source. The
    reading "printed money is a grey habit" is ours, never Ende's opinion; credit line
    "after Michael Ende, Momo (1973)". Short manifesto quotes only with their source.
17. **Accessibility.** Reduced motion: no shake, no tilted panels, no page curl (crossfades),
    slower pendulum, bigger catch ring, sound words without the pop. At most two flashes in any
    second, full screen (WCAG 2.3.1; v1 has four in 0.9 s in shot 1). Paper grain and halftone
    stand still under reduced motion. Every balloon and caption is mirrored into an `aria-live`
    region. With sound off every punchline is still lettering.
18. **Load order and budget.** The card page `c00` needs no 3D and stands the moment a key is
    pressed; the office stays the first and smallest set. All intro assets at most 10 MB
    compressed; zine art at most 1.5 MB, loaded after the office and not part of `waitAll`;
    fonts about 150 KB (assumption). No minigame starts while the world loads (section 5).

## 2 Story in three acts and seven chapters

| Act | Chapters | Starts (max timeline) | Ends on the question |
| --- | --- | --- | --- |
| 1 Grey | 1 FLOOR 4 | 0:00 | "No name. Just a seal. Who sent it?" (`s09c`) |
| 2 Departure | 2 PACKING, 3 THE GATE, 4 SEAT 4A, 5 APPROACH | 1:48 (2), 1:56 (3), 3:30 (4), 4:47 (5) | "Is that a pirate ship?" / "Ours." (`s15`) |
| 3 Arrival | 6 TOUCHDOWN, 7 PICKUP | 5:06 (6), 5:34 (7) | Into the game: the antennas, Friday's Demo Day, the ship, the sender (`s25c` to `s27`) |

1. **Grey.** A riddle on black paper: something everyone has, nobody can make more of, and someone
   is stealing. Floor 4 is Branch 384 of the Time-Savings Bank. At 09:00 three Grey Gentlemen
   step out of the lift; only the player notices. A meeting "saves" time by wasting it, a voice
   is switched off at the wall, the bonus pizza is cut into 64 see-through slices. In the
   afternoon the player declines the bank's invitations (DECLINE). At 16:41 an orange glow: a
   note from an unknown npub, sealed but nameless. "I'm in." The printer pushes out a zine with
   the same seal. The badge is switched off, the lift doors close, and the zine's back cover is
   a field guide: the Grey Gentlemen are habits, not people.
2. **Departure.** Packing (PACK!, a few seconds of animation): one laptop, fourteen cables, a
   second laptop, a bat marked MANDATORY, an antenna FOR LATER; the player sits on the lid. At the gate the plane waits "for permission to
   leave". A returning alumnus drops into seat 4B ("gm!"), got the same note, and reads the
   zine with the player: "PEOPLE WHO DIDN'T ASK" (1992, 1993, closed middlemen, Halloween 2008,
   2020). Permission comes; "Cute." Above the clouds colour returns. Biscuits teach the
   Timechain (STACK), a die and a seal stone teach Nostr (SEAL); a napkin "gm" reaches the
   cockpit although one route refuses it and one forges it. The shade opens on the Atlantic and
   Madeira in full colour. A pirate ship in the harbour? "Ours."
3. **Arrival.** Crosswind; the tower holds; the last Grey Gentleman is an outline. Touchdown,
   applause, a bowler on an empty seat. "See you on deck." The orange suitcase comes last, a
   bowler circles the belt, unclaimed. The doors open into warm light. Gigi holds a sign with
   the player's seal: he got the gm from the plane. Key toss (CATCH), the coast road, an
   antenna falls off, the tunnel, the bay: "For time is life. And life dwells in the heart."
   The phone buzzes with the same seal. The last panel opens into the playable world.

## 3 Bridges and hooks

### 3.1 Motifs that carry across the acts

| Motif | Act 1 Grey | Act 2 Departure | Act 3 Arrival |
| --- | --- | --- | --- |
| Time and the clock | Riddle (`c00`); 08:59 → 09:00 TICK (`s03`); invitations eat half-hours (`mg1`); 17:00 (`s09`) | A clock ticks in the flat (`s10`); every biscuit lands on the beat with the office TICK pitched up, "TICK. TOCK. NEXT BLOCK." (`mg3`); "Local time: yours." and the tick as hi-hat (`s14`) | "Madeira, 17:30. Nobody asks about the 5 pm." (`s21`); key fob is a watch without hands (`mg5r`); Q1 answers the riddle (`s26`) |
| Orange as your own time | Only colour: phone glow, hour flowers, the seal (`s07`, `s08`) | Orange suitcase (`s10`), tail mark (`s12`), tin "21,000,000 · EVER" (`s13`) | Orange suitcase on the belt (`s20`), orange scooter (`s22`), the seal on the phone (`s26b`) |
| The unknown seal (npub) | Note "unknown npub", "Sender: unknown. Seal: genuine." (`s08`, `s08b`); same seal on the zine (`s09c`) | "Unknown npub? Me too." (`s11b`); zine cover seal; the player rolls a seal of their own (`mg4`) | Gigi's sign shows the player's seal (`s22`); "Same seal. No name." (`s26b`) |
| Keys | "BADGE 384 · DEACTIVATED" (`s09`) | "Not your keys, not your cookies." (`s14a`); "Nobody issued it." (`mg4`) | The scooter key caught by yourself (`mg5`) |
| The Grey Gentlemen fade | Haze (`s02`), three in the lift (`s03`), ledger (`s05`), paler with every decline (`mg1`, `s09`) | Paler in seat 2C (`s11`); their bank napkin flicked away (`mg4`) | An outline (`s16`); bowler and cigar on the seat (`s19`); a bowler on the belt: "Unclaimed." (`s20`) |
| Pizza (printed money) | 64 see-through slices (`s05c`) | "Printing money bakes no pizza. It just cuts your slice thinner." (`s13`) | — |
| Permission | — | "We're waiting for permission to leave." → "Permission? Ha. Story time." (`s11c`) → "PEOPLE WHO DIDN'T ASK" → "Good news: we have permission." "Cute." (`s12`) | — |
| Boats and the ship | — | "One bridge can be closed. A thousand boats can't." (Z3); "Is that a pirate ship?" "Ours." (`s15`) | "See you on deck." (`s19b`); "One pirate ship." (`s26b`) |
| Antenna | — | "FOR LATER" goes in last, corner to corner (`s10`) | Gigi's crate "FOR LATER" (`s22`); "Antennas are for later." (`s23`); "That one was for much later." (`s25c`) |
| Cables and laptops | "Bring a laptop and an opinion." (`s08`) | One laptop, then 14 cables and a second laptop (`s10`) | Cable tail on the suitcase (`s20`); "Fourteen cables? You'll fit right in." and "Friday is Demo Day. Ship something." (`s23`) |
| gm | — | Learnt: "gm!" "It's 4 pm." "gm is a state of mind." (`s11b`); sealed and sent (`mg4`); "Cockpit says gm, row four." (`mg4r`) | Received by Gigi (`s22`); "gm" from the same seal (`s26b`) |
| Arguing | — | "1992: a mailing list. Codes, privacy, arguing." (Z1) | "Last one in. The others are already arguing." (`s25b`) |
| Cold to warm | Scarf, cold draught, grey haze (`s03`, `s05b`) | Rain at the gate, sun above the clouds (`s11`, `s12`) | Heat shimmer and palms at the doors (`s21`) |
| Doors | Lift doors close into black (`s09`) | — | Terminal doors tear the panel open into light (`s21`) |
| Round shapes | The clock (`s03`) | The cabin window as a round panel (`s14`) | The round bay (`s26`) |
| Sound chain | TICK; printer KA-CHUNK (`s08b`); BZZZT (`s07`) | Lid KA-CHUNK (`s10`); seal KA-THUNK (`mg4`); TOK per biscuit, a semitone up per perfect hit (`mg3`); ten clicks of the rebuilt tower (`mg3r`, again under the shade in `s14`) | Key SNAP (`mg5`); BZZZT again (`s26b`); engine VRRRM (`s25a`) |

### 3.2 Setup and payoff

| Setup | Payoff |
| --- | --- |
| Riddle "Everyone has some. Nobody can make more." (`c00`) | Q1 over the bay (`s26`); second reading "Twenty-one million. Ever." (`s13`) |
| Pizza in 64 slices (`s05c`) | Thought balloon and "Printing money bakes no pizza." (`s13`) |
| Voice switched off at the wall (`s05b`) | "Build things nobody can switch off." (`s08`); the napkin arrives anyway (`mg4r`) |
| "BADGE 384 · DEACTIVATED" (`s09`) | "Nobody issued it." (`mg4`) |
| Private ledger of the bank (`s05`), "They read your postcards." (`s09b`) | "Private isn't secret." (Z2); the whole cabin keeps a copy of the stack and holds it up: NOPE. (`mg3r`) |
| Seal on note and zine (`s08`, `s09c`) | Gigi's sign, "Same seal. No name." (`s22`, `s26b`) |
| "waiting for permission" (`s11c`) | "Good news: we have permission." "Cute." (`s12`) |
| Bank brochure in seat 2C (`s11`) | Bank napkin "Lend us your stone?" flicked away (`mg4`) |
| Biscuit tower (`mg3`) | Holds in the crosswind (`s16`) |
| Grey Gentlemen in the lift (`s03`) | A lone bowler on the belt: "Unclaimed." (`s20`) |
| Antenna "FOR LATER" (`s10`) | Falls off "for much later" (`s25c`); week 4 in the game |
| Bat "MANDATORY" (`s10`) | Pablo: "table tennis is mandatory" and the first goal "Play a match" (`objectives/data.ts:77-78, 143`) |
| "gm" learnt (`s11b`) | Gigi got it; the sender says it back (`s22`, `s26b`) |
| The office printer KA-CHUNK (`s08b`) | Suitcase lid, seal stamp, key SNAP (sound chain) |

### 3.3 Sentences the next act answers

| Asked | Answered |
| --- | --- |
| "Who sent it?" (act 1) | Not who, but how to know it is the same sender: "Same seal. No name." (act 3). The person stays open. |
| "Build things nobody can switch off." (act 1) | "Refused once. Faked once. Delivered anyway." (act 2) |
| "Are you joining the 5 pm?" (act 1) | "Nobody asks about the 5 pm." (act 3) |
| "Floor 4. Monday. Again." (act 1) | "Madeira, 17:30." (act 3) |
| "Is that a pirate ship?" (act 2) | "Ours." (act 2), "See you on deck." and "One pirate ship." (act 3) |
| "Unknown npub? Me too." (act 2) | "Last one in. The others are already arguing." (act 3) |

### 3.4 Open question at the end of each act

- **Act 1:** who sent the note and the zine, and why only a seal? (`s09c`)
- **Act 2:** is that a pirate ship, and what does "Ours." mean? How many got the same note? (`s15`, `s11b`)
- **Act 3 and the game:** what are the antennas for ("much later")? What will I ship on Friday?
  Which deck? Same seal again: who is it? The first playable frame shows Gigi, the scooter, the
  goal and the bay; nothing points at week 6.

## 4 Shot list

How to read it. Times are starts on the maximal timeline (every minigame runs to its timeout).
"Typical" assumes a player who plays the minigames and turns the zine pages a little faster
than the auto-turn. **Text** lists every line verbatim with its key in `lines.ts`, its type and
speaker; "(glance)" marks signs, tags and sound words that need no reading time, "(pre-roll)"
lines before the input starts, "(during play)" the one line allowed while the player acts,
"(variant …)" result-dependent lines (at most two variants per follow-up). **Timing** is the
reading chain of rule 1.10 against the shot length. **Out** is the transition into the next
shot. **Build** names the files and the data change. **Accept** is the acceptance check for
that shot. Ids keep the v1 numbers where a set depends on them; new shots get suffixes
(`s05b`, `mg1`, `mg1r` …) so nothing is renumbered.

The table and the entries below are generated from checked shot data (reading chains, wrap
limits, forbidden words, minigame reading share). The build ports that data into `lines.ts` and
repeats the checks in Vitest (section 13).

| Ch | Chapter | Act | Starts (max) | Max (as built) | Typical (planned) |
| --- | --- | --- | --- | --- | --- |
| 1 | FLOOR 4 | 1 | 0:00 | 107.7 s | about 100 s |
| 2 | PACKING | 2 | 1:48 | 8.6 s | 8.6 s |
| 3 | THE GATE | 2 | 1:56 | 93.4 s | about 75 s |
| 4 | SEAT 4A | 2 | 3:30 | 77.8 s | about 70 s |
| 5 | APPROACH | 2 | 4:47 | 18.5 s | 18.5 s |
| 6 | TOUCHDOWN | 3 | 5:06 | 28.5 s | 28.5 s |
| 7 | PICKUP | 3 | 5:34 | 76.0 s | about 74 s |
| | **Total** | | | **6:50** (410.4 s) | **about 6:14** |

The table is the built timeline (`buildTimeline(INTRO_SHOTS)`): a shot whose words need longer than
planned grows (rule 10), so a few shots run a little longer than their entries below say (section
13). First playable moment (mg1) starts at 0:46 on the maximal timeline. OG fast path (chapters 3
and 4 skipped with N, other minigames played quickly): about 4:13 before PACK! became an
animation, a few seconds less now. Handover at 6:46 (max). The table is the timeline of
2026-11-27 (the bridge `t10` adds 3.6 s to chapter 2, PACK! as a 5 s animation in `s10` replaces
the 18.7 s of `s10`, `mg2` and `mg2r`); the start times in the entries below are those of
2026-11-22 up to chapter 2 and not updated after it. The entries are the
script; section 13.1 lists the shots the juries changed, section 13.2 the look after the
office.

### Chapter 1 · FLOOR 4 (act 1)

#### `c00` The riddle · 0:00 · 7 s · card (DOM page, no 3D)

- **Picture:** SPLASH page of black paper with grain. Three caption boxes appear one after another, a small TICK at the bottom right, a tiny source line. No 3D: the page stands the moment the key is pressed and stays frozen, not black, if the world load stalls the main thread (run 2: 7.9 s right after the start).
- **Text** (key, kind, speaker: verbatim):
  - `card.c00.riddle.1` CAPTION: "Everyone has some."
  - `card.c00.riddle.2` CAPTION: "Nobody can make more."
  - `card.c00.riddle.3` CAPTION: "And someone is stealing it."
  - `card.c00.credit` SOURCE (glance): "after Michael Ende, Momo (1973)"
  - `card.c00.sfx` SFX (glance): "TICK."
- **Timing:** text needs 6.6 s of 7 s.
- **Sound:** A single clock tick per second in the dark.
- **Teaches:** Opens the question the intro answers in s26 (time). Second reading for later: 'Nobody can make more.' returns as 'Twenty-one million. Ever.' (s13).
- **Bridge:** Riddle → Q1 over the bay (s26).
- **Out:** BZZT: the black page switches on as the tubes of s01 flicker (reduced motion: 0.4 s crossfade).
- **Build:** scenes/card.ts: a studio set without 3D that shows a DOM page. No waitAll here; s01 keeps it. Slot quote.momo.q2 replaces the three riddle lines and the credit once its wording is filled in (source line then 'Michael Ende, Momo (1973) · own translation').
- **Accept:** Page visible <= 0.3 s after the key; frozen, not black, during a stall; every caption on screen for at least its reading time.

#### `s01` Floor 4. Monday. · 0:07 · 3 s · office (studio)

- **Picture:** WIDE panel: the 2.39:1 frame sits inside the page margin. Black, then the ceiling tubes stutter on: at most two flashes in any second (today four in 0.9 s, office/layout.ts:182-193). Noir: ink lines, three greys, grey halftone in the shadows, paper grain. Caption top left, SFX at the tubes.
- **Text** (key, kind, speaker: verbatim):
  - `office.s01.sfx.1` SFX (glance): "BZZT"
  - `office.s01.sfx.2` SFX (glance): "BZZZT"
  - `office.s01.cap` CAPTION: "Floor 4. Monday. Again."
  - `hold.clockin` HOLD (glance): "Clocking in ..." — Shown only while s01 holds for the studio sets, over the frozen c00 page.
  - `hold.clockin.sub` HOLD (glance): "The Time-Savings Bank thanks you for your patience." — Hold sub-line (D3). Slot quote.momo.q4 may replace it only where the hold is long enough for its reading time; never as a timed line.
- **Timing:** text needs 2.9 s of 3 s.
- **Sound:** Office hum bed (existing 'office').
- **Teaches:** Place and tone: grey routine.
- **Bridge:** 'Floor 4. Monday. Again.' ↔ 'Madeira, 17:30. Nobody asks about the 5 pm.' (s21).
- **Out:** GUTTER SLIDE: the same wide panel carries on into the dolly.
- **Build:** lightLevel() limited to two flashes per second, tested by sampling at 60 Hz. waitAll stays on s01; its hold shows 'Clocking in ...' over the frozen c00 page instead of black (director.ts:465). Comic preset 'noir'.
- **Accept:** Flash test passes; caption fully readable; first frame in the noir palette, orange only where keyed.

#### `s02` Everybody is saving it · 0:10 · 5 s · office (studio)

- **Picture:** WIDE dolly down the aisle (existing move, OFFICE_CAMERA[2]): about 20 grey colleagues, rain as ink hatching on the windows. New on the second pillar: a brass plaque, and a framed motivational poster. A thin grey haze under the ceiling that thickens in every later office shot (cold cigar smoke; nobody ever lights a cigar).
- **Text** (key, kind, speaker: verbatim):
  - `office.s02.cap` CAPTION: "Nobody here has time. Everybody is saving it."
  - `office.s02.sign.plaque` SIGN (glance): "TIME-SAVINGS BANK · BRANCH 384"
  - `office.s02.poster` SIGN (glance): "SAVED TIME EARNS INTEREST.*" — Slot quote.momo.q3 (Fusi's shop sign) replaces this line once filled in.
  - `office.s02.poster.fine` SIGN (glance): "*Paid in time you will never see."
  - `office.s02.sign.pillar` SIGN (glance): "Floor 4 · Synergy Zone"
  - `office.s02.sfx` SFX (glance): "tik tik tik"
- **Timing:** text needs 4.3 s of 5 s.
- **Sound:** Rain on glass under the hum.
- **Teaches:** The Time-Savings Bank sells saved time like a savings product (gag, Momo tribute).
- **Bridge:** Ceiling haze (s02 to s09) → cloud deck (s12). Branch 384 → badge 384 (s09).
- **Out:** CUT on shape: the round clock face.
- **Build:** Plaque and poster via sign() like pillarSign (office/build.ts:512-529), texts from lines.ts. Haze: two transparent planes under the ceiling with a density per shot.
- **Accept:** Plaque and poster each in frame >= 2.5 s; caption readable; no Grey Gentleman in the panel that shows the plaque.

#### `s03` Nine o'clock · 0:15 · 5 s · office (studio)

- **Picture:** STRIP of three panels. (1) Round panel: the clock above the lift, 08:59 → 09:00 at 1.0 s. (2) Narrow panel: the lift doors open; three identical Grey Gentlemen stand inside: faceless, bowler hat, briefcase, an unlit grey cigar rolled from a calendar page, hat bands 384/a, 384/b, 384/c. They never walk: the next panel simply shows them among the desks (panel ellipsis). (3) Wide panel: every head pops up over the partitions, three bowlers among them; only the player's dark hood turns towards the lift. A colleague pulls his scarf tighter.
- **Text** (key, kind, speaker: verbatim):
  - `office.s03.sfx.tick` SFX (glance): "TICK."
  - `office.s03.sfx.lift` SFX (glance): "KA-DING"
  - `office.s03.sfx.pop` SFX (glance): "POP POP POP"
  - `office.s03.cap` CAPTION: "The Grey Gentlemen. Nobody ever notices them."
- **Timing:** text needs 5.0 s of 5 s.
- **Sound:** TICK on the jump, lift chime, a cold draught.
- **Teaches:** Introduces the Grey Gentlemen (Momo): punctual as the clock, unseen by everyone but the player (LZ1). Cold as a Momo motif.
- **Bridge:** Scarf and cold → heat shimmer at the terminal doors (s21). Their arc starts here and ends with a lone bowler on the baggage belt (s20).
- **Out:** CUT through the glass wall of the meeting room.
- **Build:** Panels 1 and 3 live (viewport and scissor), panel 2 a still captured at shot start: never more than two live renders. Grey Gentleman = builder.glb tinted grey, procedural bowler, briefcase and cigar, a fade parameter for halftone density and opacity, idle pose only. The clock hangs above the lift (office/layout.ts:39-41); fix the wrong comment in index.ts:12. The whip pan (WHIP_S) goes: the gutter is the cut, so reduced motion looks the same.
- **Accept:** Three bowlers readable in panel 3 at 1280×720; caption on screen >= 3.4 s; <= 2 live renders per frame; studio draw calls <= 2 × s02.

#### `s05` Circle back · 0:20 · 7 s · office (studio)

- **Picture:** WIDE through the glass wall (existing): the faceless manager at the whiteboard, the chart arrow runs sideways off the board. A Grey Gentleman sits in the corner and writes in a small ledger. Muffled balloons (dashed outline: behind glass), tails to the speakers, faces free.
- **Text** (key, kind, speaker: verbatim):
  - `office.s05.board` SIGN (glance): "TIME SAVED THIS QUARTER"
  - `office.s05.manager` MUFFLED MANAGER: "Great energy. Let's circle back on circling back."
  - `office.s05.colleague` MUFFLED COLLEAGUE: "Can we make that recurring?"
- **Timing:** text needs 6.7 s of 7 s.
- **Teaches:** Meetings eat time and call it saved (Momo, LZ1).
- **Out:** The panel splits vertically into two.
- **Build:** OFFICE_CAMERA keyed by shot id; whiteboard title on the existing canvas (office/screens.ts:198); anchors for both heads; seated Grey Gentleman with ledger.
- **Accept:** Tails point at the right speakers; no balloon over a head; both lines readable.

#### `s05b` The switch · 0:27 · 6.5 s · office (studio)

- **Picture:** SPLIT into two panels. Left: a colleague with a scarf raises his hand, his balloon above. Right: close-up of a grey sleeve at a wall switch with a brass label: CLICK. At the click the left balloon turns grey and empty; behind him his monitor flips to a suspended account. One caption across the bottom of both panels.
- **Text** (key, kind, speaker: verbatim):
  - `office.s05b.scarf` BALLOON SCARF: "What if we just… built the thing?"
  - *beat, 0.55 s: CLICK: the balloon above turns grey and empty (state 'off')*
  - `office.s05b.switch` SIGN (glance): "VOICE"
  - `office.s05b.sfx` SFX (glance): "CLICK"
  - `office.s05b.monitor` SIGN (glance): "ACCOUNT SUSPENDED · Reason: reasons."
  - `office.s05b.cap` CAPTION: "Your voice. Their light switch."
- **Timing:** text needs 6.5 s of 6.5 s.
- **Teaches:** Voice: whoever holds the switch can turn you off (LZ1, platforms). Setup for 'Build things nobody can switch off' (s08) and for mg4.
- **Bridge:** CLICK (switched off) → NOPE (mg4, refusing the bank) → SNAP (mg5, your own key).
- **Out:** CUT to the kitchen counter, top-down.
- **Build:** Switch prop; lettering state 'off' (the same balloon greys out and loses its text); monitor page 'suspended'; both panels live.
- **Accept:** The balloon visibly switches off on the click; caption readable; the monitor gag readable as a side gag (>= 18 px at 720p).

#### `s05c` Pizza Monday · 0:34 · 5.5 s · office (studio, kitchen)

- **Picture:** SPLASH, top-down on the kitchen counter: the manager rolls one pizza with a roller cutter shaped like a little printing press into 64 hair-thin slices. Insert: a colleague holds his slice up to the light; the light shines through it. No Grey Gentleman in frame. No caption: the picture is a setup, the explanation comes in s13.
- **Text** (key, kind, speaker: verbatim):
  - `office.s05c.box` SIGN (glance): "Q3 BONUS POOL"
  - `office.s05c.manager` BALLOON MANAGER: "Good news: more slices for everyone!"
  - `office.s05c.sfx` SFX (glance): "BRRRRR" — Unexplained nod for OGs (money printer meme). Never explained.
  - `office.s05c.colleague` BALLOON COLLEAGUE: "Mine is see-through."
- **Timing:** text needs 5.4 s of 5.5 s.
- **Teaches:** Setup only: printing more slices makes every slice thinner (LZ1 money, paid off in s13).
- **Bridge:** Pizza → thought balloon in the plane (s13).
- **Out:** The frame of the next panel glows orange: the calendar becomes playable.
- **Build:** Pizza disc with 64 wedges in one draw call, roller-cutter prop. Capture this panel as still 'pizza' for s13; close the bitmap after s13.
- **Accept:** Slices clearly thin and see-through at 720p; no figure with a bowler in frame.

#### `mg1` DECLINE! (play) · 0:39 · max 12 s, typical 9.5 s · office (frozen panel) + 2D

- **Picture:** INTERACTIVE PAGE: the frame glows orange, the verb top left, a small 'skip ▸' bottom right. Big panel: the monitor calendar, drawn in 2D over a frozen over-the-shoulder panel. Round inset top right: the wall clock, 12:30 → 16:40. Bottom strip: the desk, where kept hours land as small orange flowers. An invitation card slides in about every 1.6 s (8 cards): a big grey ACCEPT and a small orange ✕. Click the ✕, or press Enter to decline the top card: FWIP, the card bursts into an orange hour flower that drops onto the desk. A card nobody touches for 2.2 s accepts itself: KA-CHUNK, the clock jumps, the ceiling haze thickens. The lunch card's ✕ dodges the cursor once, then gives up (reduced motion: no dodge, a 'mandatory' stamp). Every card is a half-hour block. Ends after 8 cards or 12 s.
- **Text** (key, kind, speaker: verbatim):
  - `mg1.verb` VERB (glance): "DECLINE!"
  - `mg1.sender` LABEL (glance): "from: Time-Savings Bank"
  - `mg1.card.1` CARD (glance): "Late lunch (optional) (mandatory)"
  - `mg1.card.2` CARD (glance): "Pre-sync for the sync"
  - `mg1.card.3` CARD (glance): "Align on alignment"
  - `mg1.card.4` CARD (glance): "Time audit: you"
  - `mg1.card.5` CARD (glance): "Deposit your idle minutes · 4% interest*"
  - `mg1.card.5.fine` CARD (glance): "*paid in time you will never see"
  - `mg1.card.6` CARD (glance): "Post-sync debrief"
  - `mg1.card.7` CARD (glance): "Q3 synergy deck: final_FINAL_v7"
  - `mg1.card.8` CARD (glance): "Are you joining the 5 pm?"
  - `mg1.sfx.decline` SFX (glance): "FWIP"
  - `mg1.sfx.flower` SFX (glance): "PLINK"
  - `mg1.sfx.accept` SFX (glance): "KA-CHUNK"
  - `mg1.sfx.tick` SFX (glance): "TICK"
- **Timing:** pre-roll 0.0 s, reading share during play 0% (target <= 45 %).
- **Sound:** Each accepted card: KA-CHUNK and a clock tick; each declined card: a soft pluck.
- **Teaches:** Your time is yours. It is taken in small pieces that are called saved; saying no keeps it (LZ1, Momo).
- **Bridge:** Hour flowers on the desk → the only colour next to the phone (s07). The paler the Grey Gentlemen, the more you declined (s09).
- **Build:** minigames/decline.ts: pure logic, canvas view, ctx.rng. Readiness gate: runs only when the world is attached, world sets are built and warm views are done; otherwise the frozen calendar holds with 'Your minutes are being processed ...'. World-set builds and warm views pause while it runs. Result n (declined, 0..8) into secsim.intro.results.v1, default 0. The game clock runs on the capped frame time, so a stall freezes the game instead of costing the player cards.
- **Accept:** No input accepted during a hold; feedback <= 100 ms after a click; the auto path resolves all 8 cards within 12 s; Space never handled.

#### `mg1r` DECLINE! (result) · 0:51 · 4 s · office (frozen panel) + 2D

- **Picture:** The calendar panel with a result box; the clock at 16:40; n orange flowers on the desk.
- **Text** (key, kind, speaker: verbatim):
  - `mg1.result.none` CAPTION (variant none): "Accepted. Accepted. Accepted."
  - `mg1.result.some` CAPTION (variant some): "240 minutes kept. The bank sends a survey." — Template '{minutes} minutes kept. The bank sends a survey.', minutes = 30 × n, n = 1..8; checked with the longest value (240).
- **Timing:** text needs 3.8 s of 4 s.
- **Teaches:** Payoff of the game in one dry line.
- **Out:** CUT to the desk from above.
- **Build:** Two variants only (n = 0, n >= 1), each tested for reading time.
- **Accept:** Both variants readable in 4 s; the value matches the store; default after a skip.

#### `s07` Unusual colour · 0:55 · 4 s · office (studio)

- **Picture:** FULL, top-down on the desk: the face-down phone buzzes; warm orange light leaks out from under it. Besides the hour flowers from mg1 it is the only colour, and the flowers lean towards the phone. On the monitor a grey IT banner.
- **Text** (key, kind, speaker: verbatim):
  - `office.s07.sfx` SFX (glance): "BZZZT" — Orange lettering.
  - `office.s07.it` LABEL: "IT notice: unusual colour detected on Floor 4."
- **Timing:** text needs 4.0 s of 4 s.
- **Sound:** Phone buzz (one-shot), the only sound besides the hum.
- **Teaches:** Orange is your own time. The grey system notices first (gag).
- **Out:** BREAK: the orange light cracks the panel frame and the phone panel breaks out of the grey page in colour.
- **Build:** phoneGlow stronger than today (run 2, frames f027 and f028: faint); monitor page 'itnotice'; flowers from the mg1 result.
- **Accept:** Glow clearly orange while everything else is grey; banner readable.

#### `s08` The note · 0:59 · max 10 s, typical 6 s · office + DOM phone

- **Picture:** PHONE panel in colour over the grey page (DOM, comic frame). Under the sender line a small orange seal with '…c0ffee'. One button. Click or Enter ends the shot; otherwise the story presses at 9 s: the coffee machine coughs back to life, the desk shakes and the buzz taps the button.
- **Text** (key, kind, speaker: verbatim):
  - `phone.s08.from` PHONE: "New note from an unknown npub"
  - `phone.s08.seal` SIGN (glance): "…c0ffee" — Seal glyph from a fixed throwaway seed; name open (question 1).
  - `phone.s08.text` PHONE: "Six weeks on Madeira. Build things nobody can switch off. Bring a laptop and an opinion."
  - `phone.s08.button` SIGN (glance): "I'm in"
  - `office.s08.sfx` SFX (glance): "KHHK-KHHK"
- **Timing:** text needs 9.4 s of 10 s.
- **Teaches:** The sender is a key, not a name (setup for LZ3).
- **Out:** Same panel: the phone shows its second screen.
- **Build:** Existing prompt (shots.ts:35-43), autoAfterS 9. Seal glyph = identicon from a fixed throwaway seed, never a key.
- **Accept:** Both texts fully readable before the story presses; Enter presses; Space never presses.

#### `s08b` Seal: genuine · 1:09 · 7 s · office + DOM phone

- **Picture:** The same phone panel, second screen, no button: the sender's seal grows and gets a check mark; two attachment chips. A narrator box next to the phone. In the grey background the office printer pushes out a stapled zine with an orange cover.
- **Text** (key, kind, speaker: verbatim):
  - `phone.s08b.seal` PHONE: "Sender: unknown. Seal: genuine."
  - `office.s08b.cap` CAPTION: "npub: a public key. A seal anyone can check."
  - `phone.s08b.ticket` PHONE (glance): "ticket · Madeira"
  - `phone.s08b.zine` PHONE (glance): "zine #0 · printing on Floor 4"
  - `office.s08b.sfx` SFX (glance): "KA-CHUNK"
- **Timing:** text needs 6.7 s of 7 s.
- **Sound:** Printer KA-CHUNK (one-shot).
- **Teaches:** Nostr in one picture: sender unknown, seal genuine; the signature proves the key, not the person (LZ3). 'npub' is translated where it first appears.
- **Bridge:** Printer KA-CHUNK → suitcase lid (s10) → seal stamp KA-THUNK (mg4) → key SNAP (mg5).
- **Out:** CUT to the wide shot of the floor.
- **Build:** Second phone screen without a button (overlay, a few lines); the test 'one prompt' becomes 'prompt screens'. Printer prop with the zine object (orange cover).
- **Accept:** Caption readable; no button on this screen; chips readable.

#### `s09` Out of office · 1:16 · 5 s · office (studio)

- **Picture:** WIDE (existing): the empty chair spins out; the monitor shows the auto reply; the clock says 17:00. Hand insert: the player takes the warm zine from the printer tray. At the lift the badge reader beeps and its display turns red. The Grey Gentlemen (paler the more the player declined) write something down. The lift doors close.
- **Text** (key, kind, speaker: verbatim):
  - `office.s09.sfx.chair` SFX (glance): "WHIRRR"
  - `office.s09.screen` SIGN (glance): "Auto reply set: Out of office. Possibly forever."
  - `office.s09.manager` BALLOON MANAGER: "Are you joining the 5 pm?" — Tail leaves the panel towards the meeting room.
  - `office.s09.badge` LABEL: "BADGE 384 · DEACTIVATED"
  - `office.s09.sfx.beep` SFX (glance): "BEEP"
  - `office.s09.sfx.doors` SFX (glance): "KLONK"
- **Timing:** text needs 4.8 s of 5 s.
- **Teaches:** An identity someone else issues can be switched off (setup for 'Nobody issued it.' in mg4).
- **Bridge:** Lift doors close here; terminal doors open in s21.
- **Out:** The closing doors become the gutter: a vertical seam into the lift.
- **Build:** Badge reader prop at the lift; the lift closes on a cue relative to the shot end, not at fixed seconds (office/layout.ts:230-233 today); Grey Gentleman fade from the mg1 result.
- **Accept:** Badge display readable; the balloon never covers a head.

#### `s09b` Field guide · 1:21 · 11 s · zine page (DOM, drawn lift strip)

- **Picture:** PAGE: a thin top strip shows the player in the lift turning the zine over (drawn). Big panel: the back cover with four small drawn panels, objects only, no figures: a calendar eating a clock; a pizza cut thinner and thinner by a little press; a postcard with a stamp shaped like an eye; a light switch labelled VOICE. A footer stamp.
- **Text** (key, kind, speaker: verbatim):
  - `zine.back.title` ZINE (glance): "FIELD GUIDE"
  - `zine.back.1` ZINE: "They 'save' your time."
  - `zine.back.2` ZINE (with the line before): "They print more money."
  - `zine.back.3` ZINE (with the line before): "They read your postcards."
  - `zine.back.4` ZINE (with the line before): "They hold the off switch."
  - `zine.back.foot` ZINE (with the line before): "Grey Gentlemen: not people. Habits."
- **Timing:** text needs 10.6 s of 11 s.
- **Teaches:** LZ1 in four lines: time, money, privacy, voice. 'Not people. Habits.' blocks the reading of a secret elite. Reachable without the zine chapter.
- **Out:** CUT to the front cover, close.
- **Build:** DOM page; raster art from the zine pipeline (§9.3); text live from lines.ts.
- **Accept:** No figure, no bowler and no bank logo on this page; all five lines readable.

#### `s09c` Who sent it? · 1:32 · 3.5 s · zine page (DOM)

- **Picture:** Close-up of the zine's front cover: the same orange seal as on the phone. The lift arrives.
- **Text** (key, kind, speaker: verbatim):
  - `zine.cover.seal` SIGN (glance): "…c0ffee"
  - `office.s09c.cap` CAPTION: "No name. Just a seal. Who sent it?"
  - `office.s09c.sfx` SFX (glance): "DING"
- **Timing:** text needs 3.3 s of 3.5 s.
- **Teaches:** Hook of act 1.
- **Out:** PAGE TURN, end of act 1 (reduced motion: crossfade).
- **Build:** Seal on the cover = the phone glyph (same seed).
- **Accept:** Glyph identical to s08; caption readable.

#### Office set dressing (round 23, 2026-11-26)

Felix (2026-11-26): "the office can use a bit of asset design too." Code
`apps/web/src/cinematic/scenes/office/dressing.ts`; placements in `DRESSING` and the second hand
in `clockSeconds` (`office/layout.ts`); texts `office.dress.*` in `script/lines.ts`. Procedural,
no asset file, no Meshy credits. People, figures, faces, poses and minigames are untouched (rounds
20 and 22).

- **What each camera sees.** `s01`/`s02` (aisle): partition posts and kick strips, pedestals,
  quarter-turned carpet tiles, troffer louvres, air diffusers; the bank's banner "EVERY MINUTE
  COUNTS. / WE COUNT THEM." hung from the ceiling over the aisle (2.3 x 0.5 m, its own 1024 px
  texture, readable from the aisle camera); "LUNCH IS A LOAN." in large type on the third pillar;
  the water cooler in the aisle by that pillar (taps, drip tray, cup tube, a bin of crumpled cups,
  the note "WATER BREAK · 90 seconds. The bank is counting."); a dying plant at the end of the
  aisle and low lateral cabinets under the north windows. `s03`: the clock's second hand jumps
  once a second and hits twelve with the 09:00 jump (TICK); upright binders and small dying
  plants on the desks read in the wide panel. `s05`: cold ash trays on the meeting table, a coat
  stand with a bowler hat, "IDLE HANDS EARN NO INTEREST." next to the whiteboard. `s05b`: the
  scarf colleague's desk is the hero desk (binders, a tray stack with loose paper, three sticky
  notes). Every desk has a cable loop on the floor and a cable drooping under the top; desks
  carry a phone, a tray stack or binders, pen cups, memos, sticky notes, mice. `s07`/`s08`/`mg1`:
  the player's desk gets a paper stack with a clip by the monitor, a pen, two coffee rings and two
  sticky notes on the monitor's edge, all east of the phone (the flowers grow west of it).
  `s08b`/`s09` insert: the printer as hero prop (scanner lid, control panel, paper drawers, vents,
  paper boxes, two crumpled jams), the note "PRINTER · Waiting is idle time. Please wait
  faster.", two tall filing cabinets with an ash tray, "TIME SAVED IS TIME BANKED." over it.
  `s09`: the Grey Gentlemen's hat rack between that poster and the nearest Grey Gentleman: a
  shelf on two triangular brackets that reach its front edge, a bowler on it, and two bowlers
  sitting on the hooks of the board below; kitchen fronts, microwave, the coffee machine with its
  carafe and "Out of order. Since forever." `s05c`: the note "PIZZA MONDAY · One slice per head.
  Heads are counted." also lies flat on the counter right of the box, inside the top shot.
- **Dying plants.** Stems rise a little, arch over and hang below their own peak; leaves hang limp
  off them and from every tip, one stem is snapped, fallen leaves lie round the pot.
- **Chairs.** On medium and low the 45 colleague chairs are a task chair built in code (five-star
  base, gas lift, seat, tilted back, armrests; 236 triangles, clean edges for the ink) instead of
  the 1 781-triangle model; high keeps the model, and the player's own chair (s09 spin) always
  does. Colleague chairs and small unnamed set pieces (kitchen, lift, frames, rails) cast no
  shadow.
- **Comic look.** Flat grey values, clean boxes, lathes and tubes for the depth ink; posters and
  notes are ink on paper. No orange: the phone, the hour flowers and the zine keep it alone.
- **Cost** (Chrome headless, ANGLE d3d11, 1600x900, colour and shadow pass, per panel). The set
  (everything but the people) went from about 195 000 to 48 000 to 53 000 triangles on medium
  (`s05` 65 → 47 calls, 194 851 → 47 879 triangles; `s08b` 69 → 51, 195 025 → 50 893) and
  from about 100 000 to 31 000 to 36 000 on low (32 to 45 calls). The colour pass of the set draws 34
  to 38 calls. The whole frame stays above 60 000 / 40 because of the people: the cast figures,
  busts and Grey Gentlemen draw about 282 000 triangles in 41 calls per panel on medium (96 000
  in 17 on low); they belong to round 20 and were not touched. During `s01` the frame also
  renders the Madeira world once in the background (about 340 calls, 480 000 triangles, world
  code, before and after this round). Measured with `office.mjs`/`breakdown.mjs` of round 23.
- **Kept.** Cameras, timing, texts, the phone, the flowers, `PRINTER` and the zine path, the switch
  and the badge are unchanged; tests in `tests/cinematic-office.test.ts` keep the dressing out of
  the phone's and the zine's space, the cooler out of the desks and the s03 Grey Gentlemen, and
  check that the counter note, the banner and the cooler are inside their cameras.

### Chapter 2 · PACKING (act 2)

#### The bedroom set (round 15, 2026-11-26)

The player's small grey flat at twenty to six on the day of the flight: lived in, a bit sad.
Code `apps/web/src/cinematic/scenes/packing/` (`layout.ts` measures, `build.ts` geometry,
`atlas.ts` the one texture, `batch.ts` the batching, `sit.ts` the seated pose); procedural, no
asset file but the player figure at the end of `s10`.

- **What the cameras see.** `t10` and `s10` start at the door (`BEDROOM_NEAR`): window wall,
  head wall, bed, bedside table, desk and chair. `s10` closes in on the open case from the foot
  of the bed (`PACK_CLOSE`) while the things fly in, then backs off to the foot end
  (`PACK_SIT`): the player on the case, window and head wall behind. The fourth wall and the
  ceiling are never seen and not built; the door wall is seen edge-on.
- **Room.** Woodchip walls with baked occlusion towards floor, corners and furniture; boards with
  grain; skirting; window with reveal, frame, sill, radiator, curtains on a rod and the blocks
  across the street under a dawn sky (a few windows lit); door with frame and handle; wall
  socket with the phone charger cable.
- **Furniture and props.** Bed (frame, headboard, mattress, creased sheet, pillow with a dent,
  the duvet thrown to the foot), storage box under it; bedside table with drawer, lamp, phone on
  the charger, alarm clock at 5:40, a book; shelf with books and a tired plant; two invented
  posters (a sea chart of an island that does not exist, a moon over ridges); wardrobe with one
  door ajar and the flight shirt on a hanger, boxes on top; desk with the laptop still showing a
  spreadsheet, yesterday's mug, papers, pen cup, desk lamp, calendar with crossed-out days, pin
  board with postcards; chair with the folded clothes for the trip and a hoodie; rug, slippers,
  backpack. The orange case is the only saturated colour (ribs, corner guards, zip, wheels,
  handle; netting divider in the lid).
- **Light.** The game's tone curve and exposure convention (`PACKING_EXPOSURE`). One light with
  a shadow map: the cool window light (1024 px on medium, 2048 on high, none on low). The bedside
  lamp is a warm point light without shadows; a hemisphere fill and a weak cool fill from the
  window. Contact shade is baked into vertex colours (floor under and round furniture, sheet
  under the case and pillow, walls near floor and corners), so nothing floats on the low tier.
- **Cost** (Chrome headless, ANGLE d3d11, 1600x900; studio stats of the director, shadow pass
  and plain pass included):

  | Tier | Set alone | End of `s10` with the figure | Triangles built (all layers) |
  | --- | --- | --- | --- |
  | low | 5 calls, 4 201 triangles | 10 calls, 18 270 | 5 220 (no shadow map) |
  | medium | 8 calls, 25 045 | 18 calls, 53 183 | 15 004 |
  | high | 8 calls, 25 045 | 18 calls, 53 183 | 15 004 (2048 shadow map) |

  Budget per set (`PACKING_BUDGET`): 60 000 triangles and 40 calls on medium and high, 40 000 and
  24 on low; `tests/cinematic-bedroom.test.ts` checks it. Everything static is merged into seven
  meshes (`matte`, `satin`, `glow` and the moving `lid`, `tape`), plus one mesh per thing of
  PACK! (`laptop`, `cables`, `laptop2`, `bat`, `antenna`), all on one atlas. The cost rows above
  are of round 15 and not measured again; the budget test covers all layers.
- **Kept.** `CASE`, `caseCorners` (anchors `CASE_A`, `CASE_B` of the drain), `sitSpot` and
  `BEDROOM_NEAR`, so the bridge lines up as before; `packingPose` now also poses the five things,
  the fall onto the lid and its bounce.

#### `t10` The grey drains away · 1:48 · 3.6 s · packing (studio, the bridge)

- **Picture:** The zine cover swings away like a page (0.9 s) and the bedroom is there, still a
  grey comic panel in the page margin, seen from the door: bed, window, the open orange suitcase
  on the bed its only colour (the look of the office, palette noir, keepOrange). The camera
  pushes in the whole time, so the room has depth. After one second a thin, slightly uneven edge
  runs outwards from the suitcase and crosses the picture in 2.3 s: behind it the ink lines, the
  grey wash, the dots and the paper grain are gone and the room stands in real 3D, lit by the
  cool light before sunrise through the window and the warm bedside lamp; the edge carries a faint warm rim, no flash. In the second
  half the panel grows out of its paper margin to the full screen. The last frame is the first
  frame of `s10`, where PACK! starts.
- **Text:** none.
- **Timing:** 1 s turn and look, 2.3 s drain (smooth), 0.3 s tail. `N` and `Esc` skip it like
  any shot. Reduced motion: the whole picture cross-fades instead of the moving edge.
- **Sound:** WHOOSH at 1 s; the score's drop (track 98 s) lands on it and the low-pass of the office opens (6.8).
- **Bridge:** orange as your own time: the only colour of the grey world is where the colour of
  the real one starts. The orange zine cover turns onto the orange suitcase.
- **Out:** CUT into `s10`, same camera, same picture.
- **Build:** `ShotSpec.drain { atS, forS, from }` (shots.ts `BRIDGE`); the comic pass takes the
  drain as a radial mask from the projected anchors `CASE_A`/`CASE_B` (`drainMask`), the page
  grows with `bleedAt`. Reduced motion: no moving front, the whole picture fades at once. No
  fade to black or white, the rim adds at most 12 % light: nothing flashes.
- **Accept:** First frame grey with an orange suitcase; last frame identical to `s10`; no frame
  brighter than the real picture plus the rim.

#### `s10` PACK! · 1:51 · 5 s · packing (studio)

Felix (2026-11-26, after "less is more"): PACK! is no longer played, it is animated through: no
verb card, no input, no how-to-play, and the line "Come to Madeira, it said. One laptop." is gone
(no replacement). This shot replaces `s10` (4.2 s), `mg2` (11.5 s) and `mg2r` (3 s).

- **Picture:** Real 3D in the game look, before sunrise. From the door (`BEDROOM_NEAR`, the last
  frame of `t10`) the camera closes in on the open orange case by 1.1 s and drifts. The things
  are thrown in from the right, one after another, each with a small squash where it lands: one
  laptop (0.5 s), the knot of cables tagged "14" that springs open in the case (1.2 s, SPROING),
  a second laptop with a sticky note, the bat tagged MANDATORY, and last the antenna tagged FOR
  LATER, too long, landing over both rims and swivelling into the diagonal. The lid slams on it
  and bounces back (3.1 s). The camera backs off to the foot end; the player drops onto the lid
  and presses it shut (3.65 s, KA-CHUNK!), the tape goes round (4.15 s, RRRIP), a cable end
  sticks out like a tail and the bat's handle out of the seam.
- **Text** (key, kind: verbatim):
  - `pack.tag.cables` SIGN on the prop: "14"
  - `pack.tag.bat` SIGN on the prop: "MANDATORY"
  - `pack.tag.antenna` SIGN on the prop: "FOR LATER"
  - `pack.sfx.knot` SFX at 1.2 s: "SPROING"
  - `pack.sfx.sit` SFX at 3.65 s: "KA-CHUNK!"
  - `pack.sfx.tape` SFX at 4.15 s: "RRRIP"
  The sound words are heard, not lettered (real 3D after the bridge, principle 7); the tags
  are painted on the things and read in the picture.
- **Timing:** 5 s, no caption. The clock is `PACK_TIMES` (`scenes/packing/layout.ts`): flights
  0.5 to 2.5 s, swivel 2.6 to 2.8 s, slam 2.95 s, bounce 3.12 s, drop 3.4 to 3.65 s, tape 4.15 s.
- **Sound:** TOK, SPROING, TOK, PLINK, CLICK of the lid, BOING of the bounce, CHUNK, RIP (`sfx`
  of the shot, on the same clock). Bed 'none'.
- **Teaches:** Gag and self-irony of the cohort (two laptops, 14 cables). Setups: antenna FOR
  LATER, bat MANDATORY.
- **Bridge:** Antenna → Gigi's crate (s22) → 'for much later' (s25c). Bat → 'table tennis is
  mandatory' (Pablo, objectives/data.ts:143) and the first goal 'Play a match'. Cables → s20 and
  'Fourteen cables?' (s23). Tape and cable tail → the belt (s20).
- **Out:** CROSSFADE into `s11` (the shot's `out: 'slide'`, which a real shot runs as a
  dissolve, as `mg2r` did).
- **Build:** `packingPose('s10', t)` poses the lid, the five things (one mesh each,
  `packing/build.ts`), the player's fall and the tape; the tags are painted on the atlas
  (`TAG_CABLES`, `TAG_BAT`, `TAG_ANTENNA`), their words from `lines.ts`. Without the figure file
  the lid shuts alone. `tests/cinematic-bedroom.test.ts` checks the clock, the order, that every
  thing lands inside the case and that the sound words sit on their moments.
- **Accept:** 4 to 6 s; no input and no caption; first frame equal to the last of `t10`; every
  thing readable as it lands; lid shut by the player; tape, cable tail and bat handle visible at
  the cut.

### Chapter 3 · THE GATE (act 2)

#### `s11` Annoyingly nice · 1:52 · 7.5 s · cabin (studio, at the gate)

- **Picture:** WIDE at the window seat: rain hatching, grey apron, a cool blue-grey duotone (S 0.2). PA balloons are jagged with a tail to the speaker grille in the ceiling. Two rows ahead, in seat 2C, a Grey Gentleman, already paler than in the office, reads a brochure; only its cover shows ('TIME-SAVINGS BANK · Save time while you fly.'). Insert, a separate panel without him: the player's seat pocket with the same brochure opened at its product page, and the safety card (side gags). Bowler and money never share a panel (rule 1.13).
- **Text** (key, kind, speaker: verbatim):
  - `cabin.s11.pilot.1` PA PILOT: "Weather at destination: annoyingly nice."
  - `cabin.s11.attendant` PA ATTENDANT: "Reminder: your laptop is not a flotation device."
  - `cabin.s11.brochure.1` SIGN (glance): "TIME-SAVINGS BANK · Save time while you fly." — Slot quote.momo.q4 (the agent asks for complete trust) can take this place; the shot then grows by its reading time.
  - `cabin.s11.brochure.2` SIGN (glance): "NEW: Time Futures. 2× yield!*" — Invented product, no ticker. Check the name against real tokens before release.
  - `cabin.s11.brochure.fine` SIGN (glance): "*Rug pull at 17:00."
  - `cabin.s11.safety` SIGN (glance): "In case of loss of cabin pressure, secure your own seed phrase before assisting others." — From GAME-DESIGN.md §8.
  - `cabin.s11.seed` SIGN (glance): "this · is · not · a · seed · never · type · yours · into · a · game · ok" — Twelve joke words: visibly not a seed.
- **Timing:** text needs 7.4 s of 7.5 s.
- **Sound:** Cabin bed (existing), rain on the window.
- **Teaches:** Gags: the bank sells time even in the air; your own secret first (safety card).
- **Out:** SPLIT for the ellipsis of seat 4B.
- **Build:** CABIN_CAMERA keyed by shot id; a speaker-grille anchor in cabin/build.ts; seated grey passenger (fade 0.6); brochure and safety card as a drawn insert panel.
- **Accept:** PA tails point at the grille; no real token, bank or airline name; the seed is visibly fake.

#### `s11b` gm · 2:00 · 6.5 s · cabin (studio, at the gate)

- **Picture:** SPLIT for the ellipsis: left, seat 4B is empty; right, the same view, the neighbour suddenly sits there (no walking). A returning alumnus of an earlier cohort, invented, no likeness: orange hoodie with a small purple ostrich patch (own drawing), a paper pirate hat folded from an old zine, a biscuit tin, a laptop full of stickers; under the open hoodie a T-shirt print. When he sees the zine in the player's hands he taps the seal on its cover.
- **Text** (key, kind, speaker: verbatim):
  - `cabin.s11b.gm` BALLOON NEIGHBOUR: "gm!"
  - `cabin.s11b.think` THOUGHT PLAYER (with the line before): "It's 4 pm."
  - `cabin.s11b.state` BALLOON NEIGHBOUR: "gm is a state of mind."
  - `cabin.s11b.metoo` BALLOON NEIGHBOUR: "Unknown npub? Me too."
  - `cabin.s11b.shirt` SIGN (glance): "This T-shirt is export-restricted" — Nod to the 1990s export fights over encryption, without naming them; side gag.
- **Timing:** text needs 6.3 s of 6.5 s.
- **Teaches:** Culture: gm at any hour (beat 1 of 3). Cohort hook: someone else got the same note.
- **Out:** CUT to the two-shot.
- **Build:** Neighbour v2: since round 20 his own MakeHuman cast figure with a face (`cast/passengers/pax_neighbour.glb`, open orange jacket, glasses), with props (paper hat, tin); neighbourVisible keyed by shot id (cabin/layout.ts:233-235); the seated pose exists.
- **Accept:** The ellipsis reads as 'he sat down' without walking; the neighbour resembles no real person.

#### `s11c` Permission · 2:06 · 7 s · cabin (studio, at the gate)

- **Picture:** TWO-SHOT across the armrest. A jagged PA balloon from the ceiling; the neighbour grins and flips the zine open.
- **Text** (key, kind, speaker: verbatim):
  - `cabin.s11c.delay` PA PILOT: "Small delay. We're waiting for permission to leave."
  - `cabin.s11c.story` BALLOON NEIGHBOUR: "Permission? Ha. Story time."
- **Timing:** text needs 6.8 s of 7 s.
- **Teaches:** Bridge into the cypherpunk story: people who did not ask for permission.
- **Bridge:** 'waiting for permission' → 'PEOPLE WHO DIDN'T ASK'.
- **Out:** GROW: the zine in the player's hands grows to a full page; the cabin stays as a soft frame around it.
- **Build:** Two-shot camera keyed by id.
- **Accept:** Both lines readable; the zine cover with the seal visible.

#### `zine` PEOPLE WHO DIDN'T ASK · 2:13 · max 44.3 s, typical 37.3 s · zine (DOM pages over the cabin)

- **Picture:** ZINE: full pages of a photocopied zine over the cabin, which stays soft at the edges: black on off-white, toner grain, a staple, orange highlighter; purple appears as a second ink only on the Nostr page. The neighbour's thumb holds the page edge; his margin notes in marker. Pages turn by themselves after their reading time; click or → turns, ← goes back. The back cover (field guide) was already read in the lift (s09b) and is not shown again.
- **Pages** (reading time from rule 1.10; text verbatim):
  - **Z0 Cover** (2.5 s). Stencil title, a staple, the orange seal '…c0ffee' as a sticker.
    - `zine.z0.title` ZINE: "PEOPLE WHO DIDN'T ASK"
    - `zine.z0.sub` ZINE (glance): "zine #0 · copy freely"
  - **Z1 1992** (5.8 s). People with paper bags on their heads (no faces) at clunky computers; a big orange rubber stamp; a margin note in the neighbour's hand.
    - `zine.z1.text` ZINE: "1992: a mailing list. Codes, privacy, arguing."
    - `zine.z1.stamp` ZINE: "THEY DON'T ASK. THEY WRITE CODE." — Slot quote.manifesto.motto can replace the stamp once its wording is filled in.
    - `zine.z1.margin` SIGN (glance): "still true"
  - **Z2 1993** (6.6 s). A typed sheet on a cork board; a closed bathroom door with a little heart.
    - `zine.z2.text` ZINE: "1993: a manifesto. Private isn't secret." — Slot quote.manifesto.opening can replace the second sentence (source line 'A Cypherpunk's Manifesto, 1993').
    - `zine.z2.door` ZINE: "You close the bathroom door. Not to hide a crime."
  - **Z3 Middlemen** (6.8 s). Three shop doors with CLOSED signs and only years: 1998, 2001, 2009. Below: an island with one bridge, barrier down, and a sea of small boats; one flies an orange flag without a skull.
    - `zine.z3.text` ZINE: "Old digital cash: one company in the middle."
    - `zine.z3.boats` ZINE: "One bridge can be closed. A thousand boats can't."
    - `zine.z3.doors` SIGN (glance): "CLOSED 1998 · CLOSED 2001 · CLOSED 2009" — Years only: DigiCash bankrupt 1998, Flooz closed 2001, e-gold transfers stopped 2009. No company names.
  - **Z4 2008** (8.9 s). A grinning pumpkin; nine stapled sheets on a doormat, signed with a question mark.
    - `zine.z4.text` ZINE: "Halloween 2008: Bitcoin. Nine pages from a pseudonym."
    - `zine.z4.pumpkin` BALLOON PUMPKIN: "Who wrote it?"
    - `zine.z4.answer` ZINE: "Nobody knows. Don't trust the author. Verify the math."
  - **Z5 2020** (6.1 s). The same sealed note pinned to the noticeboards of many cafés; purple ink as a second colour, for the first time; a small purple ostrich in the margin (own drawing).
    - `zine.z5.text` ZINE: "2020: Nostr. Same trick, for voices."
    - `zine.z5.rule` ZINE: "Your name is a key. Relays only pass notes on." — Keeps LZ3 for players who skip chapter 4 with N.
    - `zine.z5.small` ZINE (glance): "Notes and Other Stuff Transmitted by Relays" — The expansion of the name, small print (from the protocol README).
  - **Z6 Your turn** (5.4 s). A flag made of a key and a pencil; a sticker collage; a 1990s 'under construction' stripe; a margin note.
    - `zine.z6.text` ZINE: "Side effects: hyperfocus, too many AI agents, building web5."
    - `zine.z6.stamp` ZINE: "YOUR TURN."
    - `zine.z6.margin` SIGN (glance): "(we don't talk about web 4)"
- **Sound:** Page turns (FLIP), the cabin bed muffled.
- **Teaches:** LZ4 and the history before the principles: people who write code instead of asking (1992), private is not secret (1993), middlemen can be closed, nine pages from a pseudonym and 'verify the math' (2008), the same trick for voices (2020), self-irony. Documents and years, no names, no faces.
- **Bridge:** Cover seal = note seal. Boats → pirate ship (s15). 'arguing' → 'The others are already arguing.' (s25b). Last grey page → cloud deck (s12).
- **Out:** MATCH across the gutter: the grey of the last photocopy becomes the cloud deck.
- **Build:** scenes/zine.ts as a DOM page set over the cabin scene (blurred); one ShotSpec per page (ids z0 to z6) with advance 'click': a click, → or Enter ends the page early (like press(), core.ts:180-188), ← seeks to the previous page. Raster art for 8 pages (7 here plus the back cover in s09b) in one style, <= 1.5 MB WebP, loaded after the office, not part of waitAll. Text live from lines.ts over the art. Page time from its lines (rule 1.10) + 0.35 s per turn. Reduced motion: crossfade.
- **Accept:** Auto-turn total <= 45 s; every page readable at its own pace; no real face; purple only from Z5 on.

### Chapter 4 · SEAT 4A (act 2)

#### `s12` Above the grey · 2:57 · 6 s · approach (world)

- **Picture:** WIDE: out of the grey of the last zine page comes the cloud deck; the plane climbs through it and breaks into sunlight. S 0.3 → 0.6, first warm surfaces; the orange tail mark glows. One giant warm SFX across the sky. A jagged PA balloon trails from the fuselage; a small balloon answers from one window.
- **Text** (key, kind, speaker: verbatim):
  - `sky.s12.sfx` SFX (glance): "VRRRMMM"
  - `sky.s12.permission` PA PILOT: "Good news: we have permission."
  - `sky.s12.cute` BALLOON NEIGHBOUR: "Cute."
- **Timing:** text needs 5.0 s of 6 s.
- **Sound:** Engine swells; the office hum is gone.
- **Teaches:** Picture bridge: out of the grey haze into colour. Payoff of the permission bridge: the people in the zine never waited for it.
- **Bridge:** Office haze → cloud deck → sun. 'waiting for permission' (s11c) → 'Cute.'
- **Out:** CUT into the cabin; a biscuit crumb falls into the frame.
- **Build:** First world shot: waits for world, world sets and warm views (existing). World stage shows comic-lite (DOM paper, halftone, frame) until the post hook exists (§6.6). Balloon anchors on the world stage: a fixed point on the airliner, projected each frame.
- **Accept:** No hold in a warm run; the overlay costs < 1 ms per frame; both balloons stay on the plane while it climbs.

#### `s13` Thinner slices · 3:03 · 11 s · cabin (studio)

- **Picture:** TWO-SHOT over the aisle, closer than today (run 2, f050: tower small and half behind the subtitle): the neighbour stacks biscuits on his tray; his orange tin carries a label. Above the player a thought balloon shows the grey office pizza (the still from s05c). The neighbour taps the thought balloon (in a comic he can).
- **Text** (key, kind, speaker: verbatim):
  - `cabin.s13.tin` SIGN (glance): "21,000,000 · EVER"
  - `cabin.s13.pizza` BALLOON NEIGHBOUR: "Printing money bakes no pizza. It just cuts your slice thinner."
  - `cabin.s13.ask` BALLOON PLAYER: "And Bitcoin?"
  - `cabin.s13.fixed` BALLOON NEIGHBOUR: "Twenty-one million. Ever. Nobody can print more." — Writer's note: the cap is a rule every node checks; the supply ends just below 21 million.
- **Timing:** text needs 10.8 s of 11 s.
- **Teaches:** LZ1 money (printing thins every slice) and LZ2 fixed supply; Bitcoin is named.
- **Bridge:** Pizza (s05c) paid off; riddle 'Nobody can make more.' (c00) answered a second way.
- **Out:** GROW: the tray becomes the playable panel.
- **Build:** CABIN_CAMERA entry for this id; thought balloon with the stored still; head anchor.
- **Accept:** Thought balloon shows the pizza still; tower and faces free; three lines readable.

#### `mg3` STACK! (play) · 3:14 · 14.5 s (4.5 s pre-roll, play max 10 s, typical 8.5 s) · cabin (real 3D, one live panel)

STACK! v2 (round 22, Felix 2026-11-26: "the worst part of the whole intro", "I don't get it"). One button, a beat, and a cabin that copies every biscuit. The 2D tray, the pendulum and the five copy panels are gone. Build spec: scratchpad `r22/STACK-V2.md`. Review fixes (round 22b): the pre-roll is cut to the jar gag (4.5 s, the ledger line became a tag), the play camera moves in on the player's tower, the icings run in a fixed colour order, the fake is gold all through, off-beat drops make the tower lean.

- **Picture:** Real 3D, one live panel over the whole screen. Pre-roll (input off), TWO-SHOT: the neighbour starts a sentence and gets beeped; a biscuit drops into the glass b-word jar on his tray. On "Old habit." the camera swings into the aisle between rows 3 and 4 (AISLE_BACK): the tower of five on 4B's tray, and behind it rows 4 to 8 facing the camera, every passenger with a tin lid and a smaller copy of the same tower of five (70 %) resting on the seat back in front. Before the first beat the camera moves in (AISLE_PLAY, from the aisle edge of 4C): the player's tower is the biggest thing in the frame, about a quarter of its height at ten biscuits, with the copies above the neighbour's shoulder. Play: a biscuit hovers over the top of the tower and an orange ring closes on it on the beat (0.6 s; reduced motion 0.85 s and a fading dot). A click or tap anywhere, or Enter, drops it; it lands, its joint flashes white, and the cabin copies it row by row, front to back (a small hop per row, 0.07 s apart). After five landings the neighbour holds out a gold biscuit beside the tower, towards the seat back, and whispers the dare; the bottom biscuit wiggles. A press swaps the gold one in at the bottom (the player cheats); the old one flies into the coffee. Without a press the neighbour swaps it himself after 3 s.
- **The fit:** every biscuit is jam (5 mm), dough (10 mm) and icing (5 mm). Its jam has the colour of the icing below, so every joint is one solid 10 mm colour band, and the icings run in a fixed order bottom up (teal, blue, purple, pink, orange, again; `stackColours()`): a ramp in which each piece fits the one below. No yellow in the order, so nothing reads as gold. The fake is gold all through (icing, dough and jam): at the bottom the joint above it is gold against teal. That is the fingerprint, visible without reading.
- **Text** (key, kind, speaker: verbatim):
  - `mg3.pre.b` SUBTITLE NEIGHBOUR (pre-roll): "It's basically a bl—"
  - *beat, 0.4 s: BEEEP, a biscuit into the jar*
  - `mg3.pre.beep` SFX (glance, HUD pill by the neighbour): "BEEEP"
  - `mg3.pre.jar` TAG (glance, on the jar): "B-WORD JAR" — the only place the b-word appears.
  - `mg3.pre.habit` SUBTITLE NEIGHBOUR (pre-roll): "Old habit. Timechain." — The OG corrects himself, never the player (INTRO rule; GAME-DESIGN.md:331).
  - `mg3.hint.keys` + `mg3.hint.stack` KEY HINT: "Click / tap / Enter" "Stack" — until the first landing (and for 3 s).
  - `mg3.label` TAG (glance, under the tower): "TIMECHAIN"
  - `mg3.ledger` TAG (glance, on the hovering biscuit until the first landing): "A PAGE OF PAYMENTS" — the jury's ledger line (2026-11-22) as a tag, not a pre-roll caption (Felix 2026-11-26: the start was too slow).
  - `mg3.grade.perfect` / `mg3.grade.good` / `mg3.grade.ok` SFX (glance, by the top for 0.7 s after each player landing): "PERFECT" (with "×n" in a streak) / "GOOD" / "WONKY"
  - `mg3.entry` TAG (glance, on the first landed biscuit for 1.5 s): "4A → 4B: 2 peanuts"
  - `mg3.sfx.first` SFX (glance, first landing only): "TICK. TOCK. NEXT BLOCK."
  - `mg3.dare` WHISPER NEIGHBOUR (during play): "Psst. Pay yourself." — Open for Felix: or "Now cheat. Swap the bottom one."
  - `mg3.hint.swap` KEY HINT: "Swap"
  - `mg3.entry.gold` TAG (glance, on the gold biscuit): "4B → 4A: 999 peanuts"
- **Rules:** perfect within 0.09 s of a beat, good within 0.2 s, else ok; every press lands (no miss state). A perfect drop sits straight on the one below; a good one 7 mm off, an ok one 18 mm off and tilted, on the side of the miss (late one way, early the other), and it wobbles. The offsets add up: a sloppy run builds a leaning tower, a run on the beat a straight one. A press while one falls, or before the first beat, is ignored. Each perfect hit in a row raises the landing TOK by a semitone (up to 7) and shows "PERFECT ×n": the reason to play it twice.
- **Timing:** pre-roll 4.48 s (its reading chain; two lines and the BEEEP beat), play window 10 s. Idle: the neighbour drops on every beat from 2 s of play; five land by about 4.7 s, the dare at about 5.2 s, his swap 3 s later, done by about 8.8 s. Reduced motion ends inside the window too (his swap is clamped to 8.9 s of play at the latest). Reading share during play 15 % (target ≤ 45 %).
- **Sound:** `tick` on every beat; each landing a `tok` (the office TICK pitched up) a semitone higher per perfect hit; the first landing a soft `ding`; the copies four quiet `tok` echoes a fourth lower; the dare `pop`; the swap `whoosh`. Semitones and gain are options of the procedural sounds (engine/audio.ts), no samples.
- **Teaches:** LZ2 by doing: each block fits the one before (joint colours); everyone keeps a copy (the cabin copies every landing). The consequence of the cheat plays in the result.
- **Bridge:** In from `s13` ("Nobody can print more." → the gold biscuit prints 999 peanuts). Office TICK → TOK on the beat → hi-hat in `s14`.
- **Build:** `minigames/stack.ts` (pure rules), `minigames/stack-view.ts` (thin DOM: hit target, ring, tags, key-hint chip), `scenes/cabin/stack-pose.ts` (pure 3D pose of the tower, the copies and the gold one from the game state), the cabin draws it: three instances per biscuit in the one biscuit mesh, 25 tin lids in one more draw. Engine seam: `MinigameHost.state(id)` → `CinematicContext.game(id)` → the cabin's `setStory`. The panel camera moves with the shot time (`CABIN_PANEL_MOVES`); `mg3` and `mg3r` are no longer point-of-view shots.
- **Accept:** A first-time viewer without sound or text says "I tap, it stacks, everyone copies it"; the tower ≥ 15 % of the frame height; idle, skip and reduced motion all end with a rebuilt tower of 10; draw calls +1 over round 21.

#### `mg3r` STACK! (result) · 3:28 · 10.75 s · cabin (real 3D, one live panel)

- **Picture:** TOWER_CLOSE, from above the empty 4C in front of the neighbour's hands (his right hand rests below the tower in the picture, his left one behind it: no sleeve crosses the joints): the jam over the gold biscuit flashes red. The gold one keeps its colour and its "999 peanuts" tag while the tower breaks over it. Then the biscuits above slide off one by one, bottom up: each joint turns red, its biscuit hops 1 cm and slides off onto two heaps (towards the seat back and the window, so the gold one stays in view), faster and faster (0.25 s down to 0.12 s, a domino), the last one into the coffee; the cascade ends by 2.1 s (reduced motion: all flat in 0.8 s). CUT to AISLE_BACK: silence; then the whole cabin lifts its towers in a wave, row by row, every tower whole with plain joints: NOPE. A passenger in row 5 by the aisle passes her lid forward on an arc; it covers the heap and the gold one; its ten joints light orange bottom up: it fits. The camera moves back in over the rebuilt tower; the cabin lowers its lids.
- **Text** (key, kind, speaker: verbatim), timed by the game (`STACK_RESULT_LINES`):
  - `mg3.b.reply` SUBTITLE NEIGHBOUR, 0.8 to 2.3 s, only when the neighbour swapped (idle, skip, timeout): "Worth a try."
  - `mg3.cabin.nope` HUD TITLE, 2.3 to 4.5 s: "NOPE."
  - `mg3.gag.0` to `mg3.gag.5` SUBTITLE PASSENGER, one by seed, 2.55 to 4.75 s: "Mine says two peanuts." / "Row eight also says two." / "Let me compare. ... Nope." / "I ate one. Still says two." / "Wha? Nope." / "Can't see. Assuming nope."
  - `mg3.result.verify` HUD TITLE, 5.0 to 8.4 s: "DON'T TRUST. VERIFY." — The only time the phrase is shown big in the intro.
  - `mg3.result.say` SUBTITLE NEIGHBOUR, from 5.0 s: "That's Bitcoin. Each block fits the one before, and everyone keeps a copy." — Biscuit becomes 'block' here on purpose. Writer's note: in reality nodes reject the fake block; nothing collapses, and the true chain simply carries on. Strictly only the first joint breaks; everything above is invalid because it builds on it. The rebuild from a copy shows exactly that.
- **Timing:** the say line ends at 10.4 s; 10.75 s. Both endings carry the same lesson, and the player is never shamed.
- **Sound:** `buzz` at the red joint; nine `click`s a semitone up each with the cascade; `plink` into the coffee; `nope` at 2.35 s; ten fast `click`s as the copy's joints light; `chime`.
- **Teaches:** Change an old block and everything after it breaks; a fake is caught by comparing copies (LZ4: don't trust, verify).
- **Out:** CUT to the player's tray.
- **Accept:** The red joint shows at 0.25 s; the cascade reads for ≥ 1.8 s; NOPE. while every copy is lifted; "That's Bitcoin" while the rebuilt tower is in frame.
#### `s14a` Roll your own · 3:39 · 9 s · cabin (studio)

- **Picture:** Close-up of the player's tray: the keyring from packing; the neighbour slides over a die, a seal stone engraved "600 000 000 000" and "www.600.wtf" (Felix, 2026-11-26) with a blank polished stamp face, and an ink pad. Two ink labels appear on the stone and on a sample print.
- **Text** (key, kind, speaker: verbatim):
  - `cabin.s14a.roll` BALLOON NEIGHBOUR: "Not your keys, not your cookies. Roll your own." — The only form of the 'not your keys' motto in the intro (biscuit variant).
  - `cabin.s14a.stone` LABEL: "STONE = your secret key. Keep it."
  - `cabin.s14a.seal` LABEL (with the line before): "SEAL = your npub. Show it."
- **Timing:** text needs 8.9 s of 9 s.
- **Teaches:** LZ3: the key pair, labelled before the action.
- **Bridge:** The badge someone else issued (s09) → now a key you make yourself.
- **Out:** The frame glows orange.
- **Build:** Two labels as lettering items anchored to props; text from lines.ts.
- **Accept:** Both labels readable before input starts.

#### `mg4` SEAL! (play) · 3:48 · max 11.5 s, typical 9.5 s · cabin (frozen panel) + 2D

- **Picture:** INTERACTIVE PAGE: top, the tray (frozen panel, 2D props); bottom, a STRIP of three routes drawn in 2D: the aisle with the trolley, the middle seats, the window seats, each with hands. First verb: click the die; the stamp face of the stone gets a unique purple pattern (from a throwaway seed); the engravings stay readable; the neighbour politely looks away. A napkin on bank letterhead slides over from seat 2C with an OK box; the neighbour flicks it away (clicking OK: his hand slaps it away, same gag). Second verb: click the napkin 'gm': a purple seal. It splits into three copies that travel the three routes: the trolley stops one; in the middle a hand writes on one and it comes back as 'gn' with a cracked seal; at the window hands pass it forward to the cockpit door, check mark. The attendant at the trolley wears a name tag.
- **Text** (key, kind, speaker: verbatim):
  - `mg4.verb.roll` VERB (glance): "ROLL!"
  - `mg4.sfx.dice` SFX (glance): "KLAKKLAKKLAK"
  - `mg4.issued` CAPTION (during play): "Nobody issued it."
  - `mg4.bank` NAPKIN (during play): "Lend us your stone? Just to verify." (at most 38 characters, so the napkin keeps its 2.95 s reading time)
  - `mg4.bank.from` SIGN (glance): "— Time-Savings Bank"
  - `mg4.sfx.nope` SFX (glance): "NOPE."
  - `mg4.verb.seal` VERB (glance): "SEAL!"
  - `mg4.napkin` NAPKIN (glance): "gm"
  - `mg4.sfx.stamp` SFX (glance): "KA-THUNK"
  - `mg4.route.trolley` SIGN (glance): "NO NOTES."
  - `mg4.route.fake` NAPKIN (glance): "gn"
  - `mg4.sfx.crack` SFX (glance): "KRRK"
  - `mg4.route.broken` LABEL (glance): "seal broken"
  - `mg4.tag` SIGN (glance): "M. HORA" — Momo easter egg on the attendant's name tag; never explained.
- **Timing:** pre-roll 0.0 s, reading share during play 39% (target <= 45 %).
- **Sound:** Dice rattle, a heavy stamp, paper whoosh along three paths.
- **Teaches:** LZ3 by doing: your name is a key pair you make yourself; you seal your note; hands (relays) only pass it on; one can refuse, a change breaks the seal; never lend the stone.
- **Bridge:** BADGE 384 DEACTIVATED (s09) → 'Nobody issued it.' The VOICE switch (s05b) → the note arrives anyway.
- **Build:** minigames/seal.ts: 2D only, deterministic routes; the window route always delivers. Glyph from a throwaway seed stored as secsim.intro.results.v1.glyph (default glyph after a skip). No real key is generated, no secret is typed. Auto: after 3 s idle the neighbour's hand rolls and stamps.
- **Accept:** Reading share of the play part <= 45 %; one verb per beat; clicking OK on the napkin gives the same gag as ignoring it.

#### `mg4r` SEAL! (result) · 4:00 · 10.5 s · cabin (studio)

- **Picture:** The PA grille; the purple seal with a check mark; then the neighbour.
- **Text** (key, kind, speaker: verbatim):
  - `mg4.result.pa` PA PILOT: "Cockpit says gm, row four."
  - `mg4.result.cap` CAPTION: "Refused once. Faked once. Delivered anyway."
  - `mg4.result.say` BALLOON NEIGHBOUR: "That's Nostr. Same kind of key as Bitcoin, for words." — 'Same kind of key', never 'the same key' (key reuse would be an anti-pattern).
- **Timing:** text needs 10.4 s of 10.5 s.
- **Teaches:** Names Nostr while the result is on screen; links it to Bitcoin.
- **Out:** IRIS: a round panel opens, the cabin window.
- **Build:** Fixed duration.
- **Accept:** All three lines readable; the check mark visible.

### Chapter 5 · APPROACH (act 2)

#### `s14` Local time · 4:10 · 8.5 s · cabin (studio, point of view)

- **Picture:** IRIS: a round panel whose frame is the cabin window (shape rhyme with the clock in s03). The shade slides up: deep blue Atlantic, the Desertas, then the green island with the white town (painted plate, now in comic style). S 0.7 → 1: the palette tips into full warm colour; halftone stays only in the shadows. The office TICK returns as a small coloured beat.
- **Text** (key, kind, speaker: verbatim):
  - `cabin.s14.upright` PA ATTENDANT: "Please return your Timechain to the upright position." — Spoken over the closed shade, before it opens; the neighbour straightens his tower. At the end of the line ten quiet clicks (the cabin straightens its copies off screen) run straight into the tk · tk · tss.
  - `cabin.s14.sfx.shade` SFX (glance): "SHHK"
  - `cabin.s14.pa` PA PILOT: "We begin our descent. Local time: yours."
  - `cabin.s14.sfx.beat` SFX (glance): "tk · tk · tss"
- **Timing:** text needs 7.8 s of 8.5 s.
- **Sound:** The score returns (track 209.5 s, 6.8); without the theme INTRO_ISLAND starts, its hi-hat the office tick.
- **Teaches:** Momo bridge: here your time is yours.
- **Bridge:** Clock (s03) → window → bay (s26).
- **Out:** GROW: the round window opens into a wide panel over the sea.
- **Build:** Existing shade and plate (cabin/plates.ts); round mask in page.ts; music cue player (section 13, part C).
- **Accept:** Saturation reaches 1 by the end; both PA lines readable; the shade opens between them, so the view is free of balloons for its last 2 s.

#### `s15` A pirate ship? · 4:19 · 8.5 s · approach (world)

- **Picture:** WIDE telephoto from the sea: the plane small against the Funchal slope (existing). At 2 s a round magnifier inset (drawn) at the bottom right: the three-master at the quay with an orange flag, no skull. Balloons at the top with tails into the plane; the bottom edge stays free (run 2: no ship visible, f055 to f059).
- **Text** (key, kind, speaker: verbatim):
  - `sky.s15.ask` BALLOON PASSENGER: "Is that a pirate ship?"
  - `sky.s15.normal` BALLOON NEIGHBOUR: "It's Madeira. Probably normal."
  - `sky.s15.ours` WHISPER NEIGHBOUR: "Ours."
- **Timing:** text needs 8.5 s of 8.5 s.
- **Sound:** Bed 'island', gulls.
- **Teaches:** Hook of act 2.
- **Bridge:** Zine boats (Z3) → the ship → 'See you on deck.' (s19b) → 'One pirate ship.' (s26b).
- **Out:** PAGE TURN: end of act 2 (reduced motion: crossfade).
- **Build:** Magnifier inset as drawn art (no second live render; an optional capture hook later). Speakers swapped against today (question 6).
- **Accept:** Ship recognisable in the inset at 720p; balloons do not cover the plane.

### Chapter 6 · TOUCHDOWN (act 3)

#### `s16` Crosswind · 4:27 · 5 s · cabin (studio)

- **Picture:** SPLIT, both panels tilted 6° (reduced motion: straight): left, the cups lean; right, the rebuilt biscuit tower sways and holds. In seat 2C only an outline of the Grey Gentleman is left, holding on to his bowler. The island switch to the collage stays hidden here; behind the studio canvas the world draws the view of s17 (pre-warm).
- **Text** (key, kind, speaker: verbatim):
  - `cabin.s16.sfx` SFX (glance): "WHOOOSH"
  - `cabin.s16.pa` PA PILOT: "Bit of wind. Please hold on to your coffee."
- **Timing:** text needs 4.4 s of 5 s.
- **Teaches:** Payoff: a chain stacked right holds. At the steepest lean (`crosswind().lean > 0.3`) every joint of the tower flashes its own colour bright: it holds because every piece fits (STACK v2, no text).
- **Out:** MATCH: the leaning cups become the leaning runway columns.
- **Build:** crosswind() exists (cabin/layout.ts:189-200); tilt via CSS; select the collage at the start of s16 and warm the s17 view (approach.ts:334-335 selects it only in update today).
- **Accept:** Stall at the cut s16 → s17 <= 0.5 s (run 2: 6.7 s).

#### `s17` Short final · 4:32 · 5 s · approach (world)

- **Picture:** TALL panel from the rocks below the runway: the column forest, the plane against the sun, speed lines. The SFX runs across the gutter.
- **Text** (key, kind, speaker: verbatim):
  - `sky.s17.sfx` SFX (glance): "VRRRAAAM"
- **Timing:** text needs 0.6 s of 5 s.
- **Teaches:** Spectacle.
- **Out:** CUT to a narrow panel on the gear.
- **Build:** Existing (approach.ts:157-169).
- **Accept:** No visible hitch at the cut.

#### `s18` Touchdown · 4:37 · 3 s · approach (world)

- **Picture:** Narrow panel on the main gear: touchdown, tyre smoke as ink puffs; the SFX breaks out of the panel.
- **Text** (key, kind, speaker: verbatim):
  - `sky.s18.sfx` SFX (glance): "SKREEE!"
- **Timing:** text needs 0.6 s of 3 s.
- **Teaches:** Spectacle.
- **Out:** CUT: the screech becomes applause.
- **Build:** Existing (approach.ts:170-183, 214-243); smoke sprites in comic style.
- **Accept:** Smoke reads as drawn puffs.

#### `s19` The clap · 4:40 · 7 s · cabin (studio)

- **Picture:** WIDE down the aisle: the whole cabin claps. Insert: seat 2C is empty; only a bowler and an unlit grey cigar lie on the seat.
- **Text** (key, kind, speaker: verbatim):
  - `cabin.s19.sfx` SFX (glance): "CLAP CLAP CLAP"
  - `cabin.s19.ask` BALLOON PLAYER: "Do we clap?" — Today the neighbour asks; the newcomer asking fits better (question 6).
  - `cabin.s19.sats` BALLOON NEIGHBOUR: "Can I clap in sats?" — From GAME-DESIGN.md §3.
  - `cabin.s19.pilot` PA PILOT: "Thank you. I'm here all week."
- **Timing:** text needs 6.8 s of 7 s.
- **Teaches:** Payoff: the Grey Gentleman has dissolved. They live off your yes.
- **Out:** CUT, same cabin, the neighbour stands up.
- **Build:** clapAt and handsUp exist; bowler and cigar on the seat as an insert still.
- **Accept:** Insert readable; three lines readable.

#### `s19b` See you on deck · 4:47 · 8.5 s · cabin (studio)

- **Picture:** Two panels stacked: top, the neighbour stands with his tin and paper hat; bottom, his orange socks walk down the aisle; the player's thought balloon.
- **Text** (key, kind, speaker: verbatim):
  - `cabin.s19b.agents` BALLOON NEIGHBOUR: "My AI agents saved me six hours."
  - `cabin.s19b.where` BALLOON PLAYER: "Where did they go?"
  - `cabin.s19b.deck` BALLOON NEIGHBOUR: "Good question. See you on deck."
  - `cabin.s19b.think` THOUGHT PLAYER (with the line before): "Deck?"
- **Timing:** text needs 8.3 s of 8.5 s.
- **Teaches:** Self-irony (Momo: saved time vanishes). Hook: which deck?
- **Out:** PAGE TURN to the arrivals hall.
- **Build:** Standing pose by joint overrides (as for Gigi); camera keyed by id.
- **Accept:** Four lines readable; socks orange.

### Chapter 7 · PICKUP (act 3)

#### `s20` Unclaimed · 4:56 · 5 s · arrival (world, baggage hall)

- **Picture:** FULL at belt height: the orange suitcase, taped up, a cable end wagging like a tail, comes last. Behind it a lone bowler circles on the belt; a caption arrow points at it.
- **Text** (key, kind, speaker: verbatim):
  - `arrival.s20.sfx` SFX (glance): "CLONK… CLONK…"
  - `arrival.s20.last` CAPTION: "It came last. Of course."
  - `arrival.s20.hat` CAPTION: "Unclaimed."
- **Timing:** text needs 4.8 s of 5 s.
- **Teaches:** Payoff of the Grey Gentlemen arc.
- **Bridge:** Suitcase orange from packing to here (today blue-grey, arrival/props.ts:37).
- **Out:** CUT behind the player towards the doors.
- **Build:** Suitcase 0x4f6f8f → 0xd8742a with tape and cable tail (props.ts is changed by round 5 in the main checkout: change only after their commit); bowler prop on the belt path.
- **Accept:** Suitcase orange; bowler readable; both captions readable.

#### `s21` Doors · 5:01 · 4.5 s · arrival (world, terminal exit)

- **Picture:** BREAK: the panel edge lies on the door seam; the sliding doors open and tear the panel in two: warm backlight, palms, heat shimmer (the office cold dissolves); outside, small: Gigi in green and the orange scooter.
- **Text** (key, kind, speaker: verbatim):
  - `arrival.s21.sfx` SFX (glance): "FSSSH"
  - `arrival.s21.cap` CAPTION: "Madeira, 17:30. Nobody asks about the 5 pm."
- **Timing:** text needs 4.2 s of 4.5 s.
- **Teaches:** Time bridge closed: the 5 pm has no power here.
- **Bridge:** Lift doors close (s09) ↔ terminal doors open.
- **Out:** GROW into the light.
- **Build:** DOM frame animation driven by shot-local time (not act time).
- **Accept:** Frame break in sync with the doors (±0.1 s).

#### `s22` The sign · 5:05 · 8.5 s · arrival (world, forecourt)

- **Picture:** WIDE dolly reveal: Gigi in his green suit leans on the orange scooter and holds a cardboard sign with the player's purple seal, no name. On the trailer: the crate of antennas, the espresso sign, and a fridge box under three straps whose display shows a node at 87 %. Then a SPLIT: left the seal on the sign, right the same pattern on the stamp face of the player's seal stone, its engravings "600 000 000 000" and "www.600.wtf" readable.
- **Text** (key, kind, speaker: verbatim):
  - `arrival.s22.crate` SIGN (glance): "FOR LATER"
  - `arrival.s22.espresso` SIGN (glance): "ESPRESSO ON BOARD"
  - `arrival.s22.node` SIGN (glance): "node · 87 % synced" — GAME-DESIGN.md gag marked [F]: needs Felix's review.
  - `arrival.s22.welcome` BALLOON GIGI: "There you are. Welcome to Madeira."
  - `arrival.s22.seal` BALLOON GIGI: "Got your gm. Never seen your face. Knew your seal." — Variant after a skip of chapter 4 is not needed: the default result of mg4 also delivers 'gm'.
  - `arrival.s22.sfx` SFX (glance): "KLING"
- **Timing:** text needs 8.2 s of 8.5 s.
- **Teaches:** LZ3 payoff: the note travelled from the plane over relays; you are known by your key, not your face.
- **Bridge:** Napkin 'gm' (mg4) → Gigi got it. The player's seal (mg4) → his sign.
- **Out:** CUT to the two-shot at the trailer.
- **Build:** Sign prop with the glyph from the results store (default glyph after a skip); Gigi hold pose by joint overrides; node box prop.
- **Accept:** Sign glyph equals the stone glyph; both Gigi lines readable.

#### `s23` Essentials · 5:14 · 10 s · arrival (world, forecourt)

- **Picture:** TWO-SHOT: Gigi lifts the suitcase (the cable tail swings, the bat handle sticks out), loads it in an arc and pats the espresso machine; then he taps the laptop-shaped bulge in the tape.
- **Text** (key, kind, speaker: verbatim):
  - `arrival.s23.cables` BALLOON GIGI: "Fourteen cables? You'll fit right in."
  - `arrival.s23.essentials` BALLOON GIGI: "Essentials first. Antennas are for later."
  - `arrival.s23.ship` BALLOON GIGI: "Friday is Demo Day. Ship something."
- **Timing:** text needs 9.8 s of 10 s.
- **Teaches:** Hook into the game: Demo Day on Friday. Self-irony.
- **Bridge:** Two laptops (s10) → 'Ship something.' Antenna (s10) → 'for later'. Cables (s10) → 'Fourteen cables?'
- **Out:** The picture freezes into tall slow-motion panels.
- **Build:** Existing loading arc (arrival.ts:570-594) on shot-local time; cable tail and bat handle as small props on the suitcase.
- **Accept:** Three lines readable; cable tail and bat handle visible.

#### `mg5` CATCH! (play) · 5:24 · max 8 s, typical 6.5 s · arrival (world) + DOM ring

- **Picture:** Two tall panels; pre-roll with Gigi's line, then the key flies in slow motion (0.45×) across the gutter; the frame glows orange; an orange ring shrinks around the player's hand (reduced motion: bigger and slower). Click or Enter while the key is inside the ring: SNAP. Too early or too late: the key drops into Gigi's espresso cup. No input: the player catches anyway at the end of the window, as today.
- **Text** (key, kind, speaker: verbatim):
  - `mg5.pre` BALLOON GIGI (pre-roll): "You drive. I navigate." — Existing line. 'Never hand your keys to anyone. Except now.' stays at the flat key in the game (objectives/data.ts, move-in), so it is not used twice.
  - `mg5.verb` VERB (glance): "CATCH!"
  - `mg5.sfx.hit` SFX (glance): "SNAP!"
  - `mg5.sfx.miss` SFX (glance): "PLINK"
  - `mg5.miss` BALLOON GIGI (during play): "Self-custody takes practice." — Only after a miss, while the key is fished out of the cup; the window closes >= 2.6 s before the shot ends.
- **Timing:** pre-roll 2.2 s, reading share during play 39% (target <= 45 %).
- **Teaches:** Your own key, caught by yourself (light).
- **Build:** The 3D throw stays (arrival.ts:596-646, always lands); mg5 adds only the DOM ring, the click window and the result. Needs the act 4 time rebuild first (section 13, part C).
- **Accept:** Hit window >= 400 ms (>= 700 ms with reduced motion); the 3D key never misses.

#### `mg5r` CATCH! (result) · 5:32 · 5 s · arrival (world) + insert

- **Picture:** INSERT of the key in the hand: the fob is a pocket watch without hands (the starting idea of Momo, unexplained). Then Gigi climbs into the trailer.
- **Text** (key, kind, speaker: verbatim):
  - `mg5.result.fob` CAPTION: "No hands. Island time."
  - `arrival.s24.navigator` BALLOON GIGI: "I'm a terrible navigator."
- **Timing:** text needs 4.8 s of 5 s.
- **Teaches:** Momo bridge: no hands on the clock, nobody counts your minutes.
- **Out:** PAGE TURN to a page of three wide panels (the coast road).
- **Build:** One result for hit and miss (the miss line plays inside mg5); fixed duration.
- **Accept:** Fob readable as a watch without hands; both lines readable.

#### `s25a` The other left · 5:37 · 5.5 s · arrival (coast road)

- **Picture:** Top panel of a three-panel page: a high crane over the coast road and the banana terrace, scooter and trailer small; an orange SFX.
- **Text** (key, kind, speaker: verbatim):
  - `arrival.s25a.sfx` SFX (glance): "VRRRM"
  - `arrival.s25a.left` BALLOON GIGI: "Left. No. The other left."
  - `arrival.s25a.maps` BALLOON GIGI: "That is why we have maps." — Unexplained nod to the 'Maps' weeks (GAME-DESIGN.md §3); [F].
- **Timing:** text needs 5.1 s of 5.5 s.
- **Teaches:** Humour.
- **Out:** Gutter to the middle panel.
- **Build:** Existing (arrival.ts:241-250, 650-688), shot-local.
- **Accept:** Both lines readable.

#### `s25b` Arguing · 5:42 · 4 s · arrival (coast road)

- **Picture:** Middle panel: side track next to scooter and trailer; Gigi talks from the trailer.
- **Text** (key, kind, speaker: verbatim):
  - `arrival.s25b.arguing` BALLOON GIGI: "Last one in. The others are already arguing."
- **Timing:** text needs 3.9 s of 4 s.
- **Teaches:** Hook: the cohort is already there.
- **Bridge:** Zine 1992 'Codes, privacy, arguing.' → here.
- **Out:** Gutter to the bottom panel.
- **Build:** Existing (arrival.ts:251-253).
- **Accept:** Line readable.

#### `s25c` Much later · 5:46 · 5 s · arrival (tunnel mouth)

- **Picture:** Bottom panel: behind the scooter towards the tunnel mouth: at a bump an antenna jumps out of the crate and stays on the road (an insert makes it readable; run 2, f092: not visible). Gigi hugs the node box.
- **Text** (key, kind, speaker: verbatim):
  - `arrival.s25c.sfx` SFX (glance): "BONK — CLATTER"
  - `arrival.s25c.later` BALLOON GIGI: "That one was for much later."
  - `arrival.s25c.priorities` BALLOON GIGI: "Priorities." — GAME-DESIGN.md node gag [F].
- **Timing:** text needs 4.8 s of 5 s.
- **Teaches:** Hook: what are the antennas for? (week 4; nothing about week 6.)
- **Out:** The panel goes black (tunnel), then a white flash.
- **Build:** Existing drop (arrival.ts:690-718); antenna insert; node box never falls.
- **Accept:** Antenna fall readable; both lines readable.

#### `s26` Time is life · 5:51 · 8 s · arrival (world, bay)

- **Picture:** SPLASH after a white flash out of the tunnel: the bay in golden light, Old Town, harbour, the church above the sea, purple jacaranda. A big caption with the quote, the source small below. The crane sinks behind the scooter.
- **Text** (key, kind, speaker: verbatim):
  - `arrival.s26.sfx` SFX (glance): "FWOOSH"
  - `quote.momo.q1` QUOTE: "For time is life. And life dwells in the heart." — German original: Momo, Zweiter Teil 'Die grauen Herren', Sechstes Kapitel; K. Thienemann Verlag, Stuttgart 1973, p. 57, ISBN 3-522-11940-1, as cited on de.wikiquote (checked 2026-11-22). Own translation. Recheck against a printed copy.
  - `quote.momo.q1.src` SOURCE (with the line before): "Michael Ende, Momo (1973) · own translation"
- **Timing:** text needs 8.0 s of 8 s.
- **Teaches:** Answers the riddle of c00.
- **Out:** Two insets slide in over the splash.
- **Build:** stageRider unchanged; the hold 'Long tunnel.' unchanged.
- **Accept:** Quote and source readable; no hold in a warm run.

#### `s26b` Same seal · 5:59 · 8.5 s · arrival (world, bay)

- **Picture:** Two insets over the bay: left, the phone in the scooter's holder buzzes: a note with the orange seal; right, a round magnifier on the three-master in the harbour (drawn). Captions. From 6.5 s the comic dissolves: the frames slide out over the screen edges; ink, halftone and paper fade to zero in 2 s; the letterbox goes.
- **Text** (key, kind, speaker: verbatim):
  - `arrival.s26b.sfx` SFX (glance): "BZZZT"
  - `arrival.s26b.note` PHONE: "gm"
  - `arrival.s26b.same` CAPTION: "Same seal. No name."
  - `arrival.s26b.cohort` CAPTION: "Six weeks. Twenty-one builders. One pirate ship."
- **Timing:** text needs 8.4 s of 8.5 s.
- **Teaches:** LZ3: same key, same sender, person unknown. gm at any hour (beat 3 of 3).
- **Bridge:** Note seal (s08) → zine cover (s09c) → here. 'Ours.' (s15) → 'One pirate ship.'
- **Out:** OPEN: the last panel opens into the world, no cut.
- **Build:** Phone inset as DOM; magnifier as drawn art; uComic 1 → 0 over 2 s (comic-lite opacity until the post hook exists).
- **Accept:** Dissolve ends exactly at the handover frame; all three texts readable before it.

#### `s27` Handover · 6:08 · 4 s · gameplay (handover)

- **Picture:** Playable from the first frame in the normal game look: follow camera behind the orange scooter, Gigi in the trailer points down the hill, the beacon 'Your flat', one hint line. Gigi's line runs as an ordinary game subtitle, because the game stays out of comic.
- **Text** (key, kind, speaker: verbatim):
  - `arrival.s27.flat` SUBTITLE GIGI: "Your flat is down there. Mind the trailer."
  - `arrival.s27.hint` HINT (glance): "W A S D to ride"
- **Timing:** text needs 3.8 s of 4 s.
- **Teaches:** Wanting to ride off at once.
- **Out:** None: control passes without a cut; HUD goal after the shot as today.
- **Build:** Unchanged (arrival/handover.ts, plan.ts); the line comes from lines.ts.
- **Accept:** Input works from the first frame; N is swallowed for 1 s after the handover.

## 5 Minigames

### 5.1 The shared frame

- **The panel becomes playable.** Its frame glows orange (`#F7931A`, 4 px plus a soft glow),
  the verb sits top left in sound-word lettering, a small "skip ▸" tab bottom right, a sand
  timer empties towards the timeout. No tutorial text: one picture, one verb per beat.
- **Two shots per minigame.** The play shot is as long as its timeout; `complete()` jumps to its
  end as soon as the game is solved, exactly like `press()` does for the phone
  (`core.ts:180-188`). The result shot has a fixed length from its text. The timeline stays
  static, so seek, skip and chapter jumps keep working.
- **Never in the load window.** A play shot runs only when the world is attached, all world sets
  are built and the warm-up views are done (readiness `quiet`). Run 2 reached that at about
  45 s wall clock (`f018`: back at about 95 fps). `mg1` starts at 0:39 film time; with the key
  at 9.2 s and the 12.3 s of freezes of run 2 that is roughly 60 s wall clock (estimate, not
  measured). If the gate is not met, the frozen panel holds with its hold line and takes no
  input. While a play shot runs, world-set builds and warm-up views
  pause. The game clock runs on the capped frame time (0.1 s): a stall freezes the game and
  never costs the player a card or a catch.
- **Input.** Mouse and `Enter`. Never `Space` (skip hold), never the arrow keys.
- **No hard failure.** A miss is a joke and the game goes on; idle players get an automatic
  solution; at the timeout the game resolves itself; a skip or chapter jump sets the default
  result.
- **Results** go to `secsim.intro.results.v1`; defaults when storage is missing.
- **Technique.** 2D canvas and DOM over a frozen panel (a still captured right after a render);
  no extra 3D render; deterministic through `ctx.rng`; the rules are pure functions testable in
  Node. Reduced motion has its own variant per game.

### 5.2 The four minigames

PACK! (`mg2`, `mg2r`) was the fifth until Felix cut it to an animation on 2026-11-26 ("just
animate it through", after "less is more"): no verb, no input, no how-to-play; see `s10`.

| | DECLINE (`mg1`) | STACK (`mg3`) | SEAL (`mg4`) | CATCH (`mg5`) |
| --- | --- | --- | --- | --- |
| Where | Office, afternoon | Cabin, after take-off | Cabin, cruise | Forecourt |
| Verb | DECLINE! | Stack, then Swap (HUD key hint) | ROLL!, then SEAL! | CATCH! |
| Controls | Click the small orange ✕ of a card, or `Enter` (declines the top card) | One input: a click or tap anywhere, or `Enter`, drops the hovering biscuit on the beat; in the dare the same input swaps the gold one in | Click the die (or `Enter`), then click the napkin (or `Enter`) | Click or `Enter` while the key is inside the shrinking ring |
| Principle | Your time is yours; it is taken in small pieces called "saved"; saying no keeps it (Momo) | Each block fits the one before (one colour band per joint); change an old one and everything after it breaks; everyone keeps a copy, so a fake is caught by comparing (don't trust, verify) | Your name is a key pair you make yourself (stone = secret key, seal = npub); you seal your own note; hands (relays) only pass it on; one can refuse, a change breaks the seal, another delivers; never lend the stone | You hold your own key |
| Funny failure | Accept everything: the clock jumps, the haze thickens, "Accepted. Accepted. Accepted."; the lunch card's ✕ dodges the cursor once | No miss state: an off-beat drop lands crooked; the swap makes the tower slide apart, the whole cabin holds up its copies ("NOPE."), and the neighbour shrugs "Worth a try." if he cheated himself | Clicking "OK" on the bank's napkin gives the same gag as ignoring it (the neighbour's hand slaps it away); the trolley refuses, a forger's "gn" cracks a seal | Too early or too late: PLINK into Gigi's espresso, "Self-custody takes practice." |
| Auto-solution | An untouched card accepts itself after 2.2 s; all 8 cards resolve within 12 s | After 2 s idle the neighbour drops on every beat; 3 s after the dare he swaps himself | After 3 s idle the neighbour's hand rolls and stamps; the window route always delivers | The player catches at the end of the window, as in v1 |
| Length (play + result) | max 12 s (typical 9.5) + 4 s | 4.5 s pre-roll + max 10 s (typical 8.5) + 10.75 s | max 11.5 s (typical 9.5) + 10.5 s, set up by `s14a` (9 s) | 2.2 s pre-roll inside max 8 s (typical 6.5) + 5 s |
| Text share during play | 0 % | 15 % | 39 % | 39 % |
| Result (default) | Declined cards n = 0..8, kept minutes = 30 × n (default 0) | Tower height (always 10, rebuilt); perfect hits and who cheated stay in the final state | Seal glyph from a throwaway seed (default glyph), "gm" delivered | Hit or miss (default hit) |
| Comes back | Grey Gentlemen paler in `s09` and `s11`; n orange hour flowers on the flat's windowsill (assumption) | The ten clicks under the shade (`s14`); the tower survives the crosswind, its joints flash at the steepest lean (`s16`); the raised hands return as the clap (`s19`); a barbecue callback (assumption) | Gigi's sign (`s22`); later the player's seal on fridge notes (GAME-DESIGN §8) | After a miss a coffee stain until Monday, the running gag of GAME-DESIGN §8 (assumption) |
| Reduced motion | The ✕ never dodges; a "mandatory" stamp instead | Slower beat (0.85 s), a fading dot instead of the ring, no hop, cuts instead of camera moves, the cascade flat in 0.8 s | No tilt; routes as crossfading panels | Bigger, slower ring, hit window ≥ 700 ms (else ≥ 400 ms) |

## 6 Comic style

### 6.1 Look

Two looks since 2026-11-26. The comic is the look of the grey office only (chapter 1 and the
start of the bridge `t10`); everything after is the real look.

**Comic (the office), deliberately light.** Strengths in `COMIC_STYLE` (`engine/comic.ts`), each
as a share of the heavy look of 2026-11-22:

- **Ink.** Edges from linearised depth, from normals rebuilt from depth inside the shader, and
  from luminance; 1 px lines, printed at 70 % (`ink`), thicker on silhouettes than on creases.
- **Wash instead of cel.** The light maps to a smooth grey wash from the palette's dark tone to
  its paper; the three tone steps (four on high) show through at 25 % only (`cel`), so faces and
  props keep their shading and nothing breaks into posterised bands.
- **Halftone.** A faint accent in the darkest band only, printed at 25 % (`dots`); never a screen
  over the frame. Dots never move with the camera.
- **Paper.** Grain at 40 % (`grain`); static under reduced motion.
- **Palette.** Grey with `keepOrange`: orange is the only colour.
- **Cost.** One scene render per live panel into an HDR target and one filter pass over that
  panel (6 colour and 5 depth reads per pixel; low tier: 6 colour reads, no depth).

**Real (after the office).** Plain 3D, no filter. Studio sets (bedroom, cabin) render into the
same HDR target and one plain pass resolves it to the screen: one texture read and the tone
mapping, nothing else (`renderPlain`). World shots (flight, touchdown, pickup) are the game's own
frame: the intro adds no pass and no layer over the picture, so they look exactly like the game
(renderer, lighting, sky, materials, post tier of `render/post.ts`). Saturation is 1 everywhere;
no cinema bars.

**Switches.** `?comic=0`: the office falls back to the v1 grade (grey, orange kept, cinema
bars), the bridge is a grey-to-colour ramp, everything after is the same real look.

### 6.2 Palette

| Part | Paper | Ink and tones | Colour |
| --- | --- | --- | --- |
| The card (`c00`) | `#141414` | black paper | Orange sound word |
| Office (`s01` to `s09`, `mg1`) | `#EFEBE3` | ink `#141414`, wash from `#4A4844` (× 0.7) to the paper | Only Bitcoin orange `#F7931A` (phone glow, hour flowers, seal) |
| Field guide and zine cover (`s09b`, `s09c`) | `#F2EFE6` | toner `#1A1A1A` | The orange cover |
| Bridge (`t10`) | `#EFEBE3` → none | the office look, draining | The orange suitcase, then everything |
| After the office (`s10` to `s27`) | none | none | The real colours of the sets and of the game world |

The zine pages keep their own printed colours (orange highlighter; purple `#7A3EE0` only on the
Nostr page). Purple is the community colour of Nostr; the hex value is ours. Orange `#F7931A` is
the Bitcoin colour; the logo is public domain, but the intro uses the colour, not the logo.

### 6.3 Panel grammar

Panels are the grammar of the comic office. After the office a shot is one picture over the
whole screen (`layoutReal`: 'full', 'wide', 'splash' and round main panels all fill it); a shot
that needs two pictures at once is a split screen on black, and an inset (the bowler on the
seat, the ship in the spyglass, Gigi's sign, the phone) sits over the picture in a thin frame of
the HUD tokens. Real shots only cut or dissolve (`leavingTransition`); printed pages still turn.

- **Page.** The 2.39:1 letterbox of v1 becomes the page margin. Panels have a 3 px ink frame
  (1080p) and 12 px paper gutters.
- **Layouts.** FULL, WIDE (2.39:1), TALL, SPLIT (two side by side or stacked), STRIP (three or
  more small panels in a row), INSET (round magnifier or small square), SPLASH (borderless,
  full page), PAGE (two to four panels), ZINE (a paper page over the softened set),
  INTERACTIVE (orange glowing frame, section 5).
- **Live and frozen.** The studio stage draws at most two live panels per frame (viewport and
  scissor); every other panel is a still captured right after a render. The world stage draws
  one live panel; insets there are captures or drawn art. Bitmaps are closed when their shot
  ends (about 3.7 MB each at 1280×720).
- **Transitions.** CUT; GUTTER SLIDE (the camera moves on inside the next panel); GROW (a panel
  grows to full page); BREAK (an event cracks the frame: the phone glow, the terminal doors);
  MATCH (a shape carries over the gutter: haze → cloud deck, clock → window → bay); TURN (page
  turn at a chapter end); IRIS (round panel opens: the cabin window); OPEN (the frames slide off
  the screen into the game). Reduced motion: every moving transition becomes a 0.4 s crossfade.

### 6.4 Lettering

Comic lettering is for the office. After it the words go through the subtitle box (rule 1.7);
`letteredOnReal` keeps only a minigame's verb and a balloon printed on a zine page.

- **Balloon:** white, 2 px ink outline, tail to the speaker's head anchor. **Thought:** cloud with
  bubble tail. **PA:** jagged outline, tail to the ceiling grille (cabin) or the fuselage
  (world). **Muffled:** dashed outline (behind glass). **Whisper:** small, dashed. **Caption:**
  pale yellow `#F7E9A8` box, ink outline, top left or bottom. **Quote:** larger white box, source
  line small below. **Sound word:** outlined lettering, colour of the act, rotated −8° to 8°,
  pops from 115 % to 100 % in 0.15 s (no pop under reduced motion). **Label:** handwriting with
  a pointer line. **Sign:** text on a prop; signs that carry a lesson are drawn as crisp DOM
  signs, never as small textures.
- **Placement.** Every set exposes `anchor(id)` for heads and props. Each head projects a
  no-go circle; a balloon takes the first free slot (above left, above right, left, right,
  below) in reading order (left to right, top to bottom), at most three balloons per panel at
  once. Balloons grow with their text inside the limits of rule 1.9. Tails never cross a face.
- **Accessibility.** One `aria-live="polite"` mirror reads balloons and captions in order,
  speaker first.

### 6.5 Fonts and licences

| Use | Font | Licence | Note |
| --- | --- | --- | --- |
| Sound words, titles, minigame verbs | Bangers | SIL Open Font License 1.1 | Google Fonts, folder `ofl/bangers` |
| Balloons, captions, phone | Comic Neue (Regular, Bold) | SIL Open Font License 1.1 | `ofl/comicneue` |
| Zine typewriter | Special Elite | Apache License 2.0 | `apache/specialelite` |
| Handwriting: napkins, labels, margin notes, sticky notes | Patrick Hand | SIL Open Font License 1.1 | `ofl/patrickhand` |

Self-hosted under `apps/web/public/fonts/` as Latin-subset `woff2` (about 150 KB together,
assumption), each with its licence file (`OFL.txt` or `LICENSE`) and a `README.md` with source
URL, version and date. The licence is copied from the google/fonts folder at download time and
checked again then. Credits go through `tools/assets/credits.py` (`credits.json` is generated,
never edited by hand). No brand fonts.

### 6.6 The world stage

The world shots (`s12`, `s15`, `s17`, `s18`, `s20` to `s26b`, `mg5`, `mg5r`) are the game's own
picture. The director copies its camera into the game (`setCinematic`) and draws nothing over
the frame: no world pass, no paper layer, no screen, no grain (the world pass and the comic-lite
layer of 2026-11-22, `engine/worldpass.ts` and `engine/worldcomic.ts`, are removed).
`render/post.ts` stays untouched; the game's own quality tier decides the passes. Over the
picture: the subtitle box, a minigame's frame and verb (CATCH!), and the drawn insets of a few
shots as framed pictures that fade in and fade out 0.3 s before the cut (`drawWorldInsets`).

### 6.7 The bridge and the handover

The comic ends once, at the bridge `t10` (section 4, chapter 2), not at the handover. From `s10`
on the look is the game's, so `s26b` cuts into `s27` with nothing to dissolve: no comic amount
to ramp, no frames to slide off, no fade, no filter that could pop. The insets of `s26b` (phone,
spyglass) fade out before the cut. The game renders exactly as with `?intro=0` before and after
the handover; HUD and menu appear as in round 9 (`Esc` skips during the intro and opens the menu
only after the handover).

### 6.8 Score: the theme (2026-11-26)

The score is the game's theme, "WEBFIVEFOURTHREETWOONE" by Zazawowow (album WEBFIVE, Wavlake),
in the game with the artist's consent (SEC alumni). It streams directly from Wavlake through
the OP3 play counter, so every play counts for the artist; the local copy (`docs/ASSETS.md`,
Music) plays only when the stream fails, and never counts as a stream. Player:
`apps/web/src/audio/theme.ts` (one `<audio crossorigin="anonymous">` element into WebAudio:
stream trim, low-pass, level, duck, music volume). Cues: `apps/web/src/cinematic/score.ts`,
logic `engine/score.ts`, applied by the director.

The track is 4:09, the intro about 7 minutes, so the track plays in two parts, never as a loop.
Track times come from its energy curve (half-second RMS of the source): bass breaks at 21 to
22 s, the hardest hit at 98 s, a breakdown 119 to 126 s, bass back at 212 s, the final section
from 238 s, a hard end at 248.5 s.

| Cue | Shot | Track | Level | Why |
| --- | --- | --- | --- | --- |
| 1 | `s02` + 0.7 s | 0 s | 0.5, low-pass 650 Hz | The grey office hears the theme through the wall |
| 2 | `s09c` (sync) | 93.5 s | 0.62, low-pass 1100 Hz | The wall gets thinner; waits at the phone and the zine page let the track run ahead (5.7 s in the headless run), the sync hides under the page turn and the muffle |
| 3 | `t10` (sync) | 97 s | 0.95, open | The hit at 98 s lands on the WHOOSH of the bridge into 3D |
| 4 | `s11` | runs on | 0.6 | Boarding; the breakdown meets the gate |
| 5 | `z0` | | 0 over 4 s | The zine is read in quiet; the cabin games keep their own sounds |
| 6 | `s14` (sync) | 209.5 s | 0.8 | Local time: bass returns as the island shows |
| 7 | `s15` | runs on | 0.95 | A pirate ship? |
| 8 | `s16` (sync) | 228 s | 0.95 | Crosswind: a hold over the island let the track run ahead (13 s in the headless run, it ended before the touchdown); the cut into the cabin hides the sync |
| 9 | `s18` (sync) | 238 s | 1 | Touchdown on the final section |
| 10 | `s19` + 3.5 s | | 0 over 3.5 s | Out before the hard end; arrival and handover are quiet |

Without holds every sync cue finds the track where it already is (cue 1 reaches 93.5 s at `s09c` and 97 s at `t10`), so nothing jumps. Between cues the track runs on its own
clock, so a hold (loading, a slow reader) delays the story, not the music; a sync cue seeks the
track back onto the story when it drifted more than 1.2 s (a 0.18 s dip hides the jump).
Moving forward (play, a solved game, a turned page, `N`) crosses the cues in order, so a chapter
skip into chapter 2 lands on the drop and one into chapter 5 on the window cue; a move back
places the track where the timeline says. `Esc` and the skip button fade it out over 1.6 s.

The music ducks to 0.55 while a subtitle or comic text is on screen and to 0.7 for 0.45 s after
each sound word or minigame sound. The intro's sound switch and `?audio=0` silence it; the
menu's Music switch and volume apply too. Nothing loads before the "Press any key" gate. With
no playable source (no stream, no copy) the intro plays as before, with its placeholder cues
(`INTRO_ISLAND`, the office tick as hi-hat). `?theme=local` plays only the copy (offline QA,
video renders).

## 7 Handover and first playable second

Handover B of v1 stays (control passes at the Funchal town edge, never taken back;
`scenes/arrival/plan.ts`). The end state is the v1 end state, also the target of every skip:

- Player on the scooter on the seafront, Avenida do Mar, about x 612, z 1118 (local metres),
  facing west, time 17:30, saturation 1, the normal game look. In frame: the orange scooter,
  Gigi in the trailer pointing at the goal, the beacon over the flat (about 0.8 km by road, 0.65
  km straight; round 26 moved the start from Avenida Santiago Menor, 2.4 km, to shorten the
  first ride, docs/FIRST-HOUR.md). One hint line ("W A S D to ride"); the goal line after 6 s.
- Gigi's line "Flat is up in the old town. Mind the trailer." runs as a normal game subtitle.
- Words (Felix 2026-11-26): the intro shows the seal stone, the biscuit tower and the
  21,000,000 tin as pictures and jokes; it explains no term. npub, Timechain, block, 21 million,
  sats and Nostr are named in week 1 (`lockin/rooms/w1.words.ts`, after each lock-in wall).
- New in v2: the look is the game's long before this frame (since `s10`); `N` is swallowed for 1 s;
  the minigame results exist (played or default); the zine can be opened again later (the viewer
  `zine/viewer.ts`; until the game has a phone or notebook it opens through
  `__secsim.intro.zine()`, which exists when the intro ran; wiring into the HUD after round 5).
- After the handover the story runs unchanged (`src/objectives`): Gigi's three ride lines, the
  move-in with the flatmates BrainOrb and Franchovy and the flat key ("Never hand your keys to
  anyone. Except now." stays there, so the intro does not use it), Pablo at the cowork, "Play a
  match".
- Review test as in v1: `__secsim.photo()` with the HUD hidden; a stranger points at host,
  scooter and goal.

## 8 Scenes to build

| Set | Stage | v2 change |
| --- | --- | --- |
| `card` (new) | studio, DOM only | The riddle page `c00`; stays visible, frozen, under any later hold. No 3D, no `waitAll`. |
| `office` | studio | Comic pass; three Grey Gentlemen (fade parameter); plaque, poster, ceiling haze; ledger; wall switch "VOICE" and the balloon's off state; monitor pages suspended, IT notice, calendar, auto reply; pizza and roller cutter (still for `s13`); printer and zine; badge reader; scarf colleague; lift interior; split and strip panels; camera table keyed by shot id; flash limit in shot 1; lift cue relative to the shot end. |
| `packing` | studio | `keepOrange`; PACK! animated in 3D (`s10`, no input): the things fly in, the lid says nope, the player drops onto it; tape, cable tail and bat handle. |
| `cabin` | studio | Neighbour v2 and his ellipsis in `s11b`; grey passenger in 2C with fade; bowler and cigar insert; speaker-grille anchor; tray close-up camera; brochure and safety-card insert; STACK in 3D from the game state (`cabin/stack-pose.ts`: jam/dough/icing biscuits, 25 tin lids with the copies, the b-word jar), 3D tower of 10 after; standing pose (`s19b`); camera table keyed by shot id; route fallbacks for new cabin ids. Round 15: a real single-aisle interior and seated crowd figures (13.3). |
| `zine` (new) | studio, DOM pages over the blurred cabin | Pages `z0` to `z6` as shots with click-advance; back cover reused in `s09b`; viewer exported for later. |
| `approach` | world | Balloon anchors on the airliner; the collage chosen at the start of `s16`, the `s17` view pre-warmed; magnifier art for `s15`. |
| `arrival` | world | Act time from the timeline, beats on shot-local time; orange suitcase with tape, cable tail and bat handle; bowler on the belt; DOM frame break at the doors; Gigi's sign with the player's glyph; node box [F]; antenna insert; watch fob insert; `mg5` ring; quote and dissolve in `s26`/`s26b`. |

Engine work (status in section 13): text system (`script/lines.ts`, `quotes.ts`,
reading and layout rules), comic pass on the studio grade target, pages and panels with live and
frozen panels, lettering with anchors and face exclusion, chapters and the `N` key, minigame
frame with the `quiet` gate and the results store, one-shot sound effects and a placeholder cue
player, holds that keep the last page instead of black (`director.ts:465`), the act 4 time
rebuild (`ARRIVAL_START_S`, `arrival/script.ts:7`).

## 9 Assets and sources

### 9.1 New assets

| Asset | Route | Budget | Note |
| --- | --- | --- | --- |
| Grey Gentleman | `builder.glb` variant, grey and faceless; bowler, briefcase and a cigar rolled from a calendar page made procedurally; fade parameter | no new model file | Book description only, our style |
| Neighbour v2 | Cast figure `pax_neighbour` (round 20; before: `builder.glb` tinted): orange jacket, small purple ostrich patch (own drawing), paper pirate hat folded from an old zine, biscuit tin, sticker laptop ("14 agents running", "web 5"), T-shirt print | textures < 100 KB | Resembles no real person; not the week 6 tycoon |
| Office props | Boxes and canvas textures (plaque, poster, haze planes, switch, monitor pages, pizza in one draw call, roller cutter, printer, zine object, badge reader, scarf); round 23 set dressing in `office/dressing.ts` (7 merged meshes plus one 1024 px poster atlas) | ≤ 200 KB | The office stays the first set; `builder.glb` (2.12 MB) already exceeds the v1 office budget of 2 MB |
| Minigame and insert art | 2D canvas drawings in ink style (cards, hour flowers, clock inset, biscuits with notches and five copy trays, die, seal stone, napkins, three route strips, hands, key ring) | in code, ≤ 300 KB if raster | Deterministic, no physics |
| Zine pages | 8 raster pages, one style (9.3) | ≤ 1.5 MB WebP | Text overlaid live from `lines.ts` |
| Magnifier insets | Drawn ship for `s15` and `s26b` | ≤ 150 KB | No second live render |
| Arrival props | Suitcase `0x4f6f8f` → `0xd8742a` with tape, cable tail, bat handle; bowler on the belt; cardboard sign (canvas glyph); node box [F]; antenna insert; watch fob | small | `arrival/props.ts` only after round 5 has committed |
| Paper texture | Procedural; optional CC0 texture (ambientCG, Poly Haven) | ≤ 200 KB | |
| Fonts | 6.5 | about 150 KB | |
| Sound | Procedural one-shots after `gull()` (`audio.ts:150-165`); the score is the theme (6.8), the placeholder cues play only without it | code, stream | Mute and `?audio=0` stay |
| Optional | A tortoise whose shell shows "START" (nod to the last word "Ende" on Kassiopeia's shell), roadside in `s27` | ≤ 300 KB | Question 11 |

### 9.2 Quote slots

Q1, Q3 and Q4 are filled (wording checked on de.wikiquote, "Michael Ende", 2026-11-22; recheck
against a printed copy). Every other slot names where its wording must be copied from; it shows
its fallback (our own words, no source line) until then. A filled slot brings its source line
wherever its line shows (lettering, signs, holds, zine pages); lines with `yieldsTo` give way. A filled slot needs `en`, `de` (Momo),
`ownTranslation`, `author`, `work`, `year`, `part`, `chapter`, `edition`, `page`, `sourceUrl`,
`checkedOn`; tests enforce the fields and the two-sentence limit, and the shot grows by the new
reading time.

| Slot | Where | Copy the wording from | Status | Fallback |
| --- | --- | --- | --- | --- |
| `quote.momo.q1` | `s26` caption | Part II "Die grauen Herren", ch. 6, Thienemann 1973, p. 57, as cited on de.wikiquote "Michael Ende" (checked 2026-11-22) | filled, own translation | — |
| `quote.momo.q2` | `c00`, replaces the riddle and its credit | Part II, ch. 6, first paragraph (the everyday mystery, answered: time); Thienemann teaching material PDF p. 15 (worksheet A6), de.wikiquote | slot (Felix: riddle or quote?) | the riddle |
| `quote.momo.q3` | `s02` poster | Fusi's shop sign, part II, first edition p. 69 (de.wikiquote): "Gesparte Zeit ist doppelt Zeit!" | filled: "Saved time is double time!" (own translation; source in the poster's fine print) | "SAVED TIME EARNS INTEREST.*" |
| `quote.momo.q4` | `s05`, a quote box pointing at the Grey Gentleman's ledger | The agent's speech, part II, ch. 6, first edition p. 68 (de.wikiquote), sentences 3 and 4: "Uns genügt ihre Zusage. Sie ist unwiderruflich." | filled: "Your yes is enough for us. It cannot be taken back." (own translation) | none |
| `quote.momo.q5` | optional, under the `mg1r` result | End of ch. 6 (saving more, having less); Thienemann 2005 p. 78, cited by Seinsche (mythos-magazin.de); check in print | optional slot | none |
| `quote.momo.q13` | alternative to Q1 in `s26` | Last sentence before the epilogue, ch. 21; school edition 2013 p. 298; Thienemann teaching material PDF p. 6 | alternative | Q1 |
| `quote.manifesto.motto` | Z1 stamp | The three-word motto in "A Cypherpunk's Manifesto", 9 March 1993, activism.net/cypherpunk/manifesto.html | slot | "THEY DON'T ASK. THEY WRITE CODE." |
| `quote.manifesto.opening` | Z2, replaces "Private isn't secret." | First sentence of the same manifesto | slot | "Private isn't secret." |

Not used: Q14 of the research (no location in the book found), Q9 (the IT-notice gag is
stronger), the Genesis-block headline (names a real newspaper; rule 1.14).

### 9.3 Zine art pipeline

- One style for all 8 pages: a photocopied ink drawing, toner grain, a staple, orange
  highlighter, purple as a second ink only on Z5. 1280 px wide WebP, at most about 180 KB a page.
- Route (assumption): AI-generated raster in one fixed style, curated by Felix, or Blender line
  art renders, or Felix draws; one route for all pages so the style holds.
- Rules: no real faces (people wear paper bags; no Guy Fawkes masks, no matrix code), no real
  logos or company names (the shop doors show years only), our own ostrich, no text baked into
  the image (the live text comes from `lines.ts`).
- Loading: after the office, never part of `waitAll`. A missing page shows paper and its text,
  so the zine stays readable.

### 9.4 Facts used and their sources

| Fact | Used in | Source |
| --- | --- | --- |
| The cypherpunk mailing list starts in 1992 | Z1 | en.wikipedia.org/wiki/Cypherpunk; Cyphernomicon ch. 3 |
| "A Cypherpunk's Manifesto", 9 March 1993 | Z2 | activism.net/cypherpunk/manifesto.html |
| Early digital cash closed: DigiCash bankrupt 1998, Flooz shut 2001, e-gold transfers stopped 2009 (shown as years only) | Z3 | Wikipedia articles DigiCash, Flooz.com, E-gold |
| The Bitcoin paper, 31 October 2008: nine pages, signed with a pseudonym | Z4 | bitcoin.org/bitcoin.pdf; metzdowd.com cryptography list archive, October 2008 |
| The supply cap: a rule every node checks, ending just below 21 million | `s13` (simplified to "Twenty-one million. Ever.") | en.bitcoin.it/wiki/Controlled_supply |
| "timechain" in the code comments of the November 2008 pre-release | the b-word jar (`mg3`) | bitcointalk.org topic 382374; satoshi.nakamotoinstitute.org/code |
| Nostr, 2020; "Notes and Other Stuff Transmitted by Relays" | Z5 | github.com/nostr-protocol/nostr (README) |
| Bitcoin orange `#F7931A`, logos public domain | palette | bitcoin.design; en.bitcoin.it/wiki/Promotional_graphics |
| Real cohorts: weekly captains, Demo Days, about half alumni, the SEC-08 finale on a pirate ship, a ship as logo | neighbour as alumnus, hooks | `docs/SOVENG-SOURCES.md` |
| Momo: the Grey Gentlemen, the Time-Savings Bank, hour flowers, Master Hora, a watch without hands as Ende's starting idea | office, `mg1`, name tag "M. HORA", key fob | research report with sources (Thienemann press kit 2023, de.wikipedia, Seinsche) |

Simplifications, each marked in its writer's note and true at its own level: the 21 million
"Ever"; the biscuit tower that falls (real nodes reject a fake block, nothing collapses); stone and
seal for secret key and npub; hands for relays; the pizza for printing money.

## 10 Tests, measuring points and acceptance

### 10.1 Automated (Vitest, Node)

- **Lines:** every key unique; every line has type, speaker (or none) and fits its layout limit
  (rule 1.9); every reading chain fits its shot (rule 1.10); no forbidden substring (`blockchain`,
  `crypto`, `drone`, `vespa`, `airline`, `autistic`, `psychosis`, `tsb`, `$hour`, `the same key`,
  `ngmi`, `nocoiner`, `to the moon`, `number go up`, `staying poor`, `red pill`); English only;
  filled quotes carry all source fields and at most two sentences.
- **Timeline:** chapters in order; shot durations at least their text chains; maximal length
  guard (fail above 6:30); exactly one handover, last; first minigame not before 0:35; one prompt
  screen with a button (`s08`) and one without (`s08b`).
- **Minigames:** pure rules per game: the auto path resolves before the timeout; a skip or chapter
  jump sets the default; `Space` and arrow keys are ignored; same seed, same run; text share
  ≤ 45 %.
- **Comic:** CPU mirrors of the shader maths (tone steps, halftone threshold, orange key
  unchanged); `lightLevel()` sampled at 60 Hz has at most two flashes in any second.
- **Looks** (`tests/cinematic-looks.test.ts`): seven chapters, the bridge opening chapter 2;
  comic amount 1 in chapter 1 and 0 on every shot after the bridge; full colour, no bars and
  subtitle text there; the bridge lasts 1.5 to 3 s, drains monotonically from 1 to 0, spreads
  from the centre (`drainMask`), grows the panel to the full screen and can be skipped; the
  lighter style against the heavy one (no posterised jump at a band edge, dots an accent);
  `layoutReal`; cuts and dissolves between real shots; what is lettered after the office.
- **Integration:** the act 4 time comes from the timeline; a skip at any time lands in the end
  state with defaults; `N` is ignored for 1 s after the handover; storage failures are harmless.

### 10.2 Measured in Chrome headless (CDP, the run-2 capture scripts adapted)

Per shot: film time against wall clock, frame gaps above 0.5 s (hitch list), fps on medium and
low at 1280×720, studio draw calls, heap; time from key press to the first pixel of `c00`;
start of `mg1` against the moment the `quiet` gate opens; comic pass cost per frame
(`?comic=1` against `?comic=0`); input latency in each minigame; the stall at the cut
`s16` → `s17` (run 2: 6.7 s, `f062` → `f063`). One run with reduced motion, one with sound off.
Screenshots of every acceptance item of section 4.

### 10.3 Teach-back

Three to five newcomers and two OGs, right after the intro, in their own words: who are the Grey
Gentlemen; what is Bitcoin in principle; what is Nostr in principle; who are the cypherpunks; and
what do Bitcoin and Nostr have in common. Pass: at least 70 % without help (GAME-DESIGN §2). A
second round skips chapters 3 and 4 with `N`, to see what the field guide and the zine viewer
still carry. Also noted: laughs, skips, the minigames played, perceived length.

### 10.4 Global acceptance

- The whole intro plays from the key to the handover; every shot meets its **Accept** line in
  section 4.
- Act 1 is black and white with orange as the only colour; Madeira is in full colour from the end
  of `s14`; after `s26b` the game looks exactly as with `?intro=0`.
- No minigame takes input before the `quiet` gate; no line is shown shorter than its reading
  time; no balloon covers a face.
- `Esc`, the skip button, holding `Space` and `N` work in every phase.
- Medium tier keeps at least 50 fps in the studio shots at 1280×720 (assumption, measured
  against v1's run 2); the low tier stays playable.

## 11 Check against CLAUDE.md and the juries

| Point | How v2 answers it |
| --- | --- |
| Opening as a cinematic (grey job → airport → Gigi → own scooter → flat) | Kept beat for beat; handover B unchanged. |
| Intro v2: Momo, cypherpunk story before take-off, bridges, comic, minigames, one text file | Grey Gentlemen and Q1 plus four Momo slots; the zine at the gate before take-off; section 3; section 6; section 5; `lines.ts`. |
| Learning is optional | Chapter skip, auto-solving minigames, defaults; the field guide (`s09b`) carries LZ1 even when chapter 3 is skipped; zine viewer later. |
| Principle over protocol | Everyday pictures (pizza, biscuits, stone and seal, napkins); no NIP or BOLT numbers, no field names. |
| Satire with invented names | Time-Savings Bank, Time Futures, no tickers, no real banks or tokens. |
| Vibe (self-irony, never mocking others) | 14 cables, two laptops, AI agents, web5, hyperfocus at the biscuit tower; no labels for real conditions. |
| Timechain, never "crypto"; English | Rule 1.11; the jar gag teaches the word without correcting the player. |
| No violence, no flying, mobility | Passenger only; the forger is a hand with a pen; no fights. |
| Real people only by opt-in | Only Gigi; documents instead of names; neighbour and Grey Gentlemen invented. |
| Week 6 stays secret | No submarine, balloons or tycoon; antennas "for later" (week 4). |
| Pirate ship in play from week 1 | Shown and claimed ("Ours.", "One pirate ship."). |
| Demo Day as gameplay | Hook "Friday is Demo Day. Ship something." and the two laptops; the game part is `docs/DEMO-DAY.md` (in progress). |
| Collectibles link to real projects | Not in the intro; the bat and the antenna are bridges to in-game items. |
| J1 newcomer: structure, mentor, names during the action, reading vs playing, npub translated, truth survives the swap, Grey Gentlemen "not people" | Skeleton of script 3; returning alumnus as mentor; "And Bitcoin?" (`s13`), "That's Bitcoin." (`mg3r`), "That's Nostr." (`mg4r`); text share ≤ 45 %; `s08b`; copies rebuild the tower; `s09b`. |
| J1 newcomer: zine ≤ 45 s, two thoughts a page, no trivia, no "Read this first" | Zine 44.3 s on auto-turn; no Genesis or mail-header page; the zine comes from the printer and is read at the gate. |
| J2 OG: sender thread, permission bridge, zine tone and facts, shut-off pictures, copies, napkin relay, self-irony lines, pizza, Grey Gentlemen arc, satire, pirate hook, own key, Momo frame | All kept, see section 3.1 and the shots named there. |
| J2 OG: Grey Gentlemen never speak or touch money; jar slip by the OG; no ticker; copies; Nostr game ≤ 30 s with two labels; office short; GAME-DESIGN gags; table tennis; gm dosed; tick-tock bridge; "M. Hora" tag; Gigi line rewritten; no stock hacker clichés | Rule 1.13; `mg3` pre-roll; rule 1.14; `mg3r`; `s14a` plus `mg4` (22 s of play and result); "Can I clap in sats?", safety card, node 87 % [F], "That is why we have maps." [F]; bat "MANDATORY"; one gm arc; "TICK. TOCK. NEXT BLOCK."; `mg4`; `s22`; paper bags. The key-toss line of GAME-DESIGN stays at the flat key in the game. |
| J3 feasibility: one text file, studio-only comic pass, 2D minigames over frozen panels, two shots per game, standing first page, ≤ 2 live panels, DOM catch ring, chapter tab, skip-proof learning, orange suitcase, builder variants, reduced motion, satire hygiene | Sections 1, 5, 6, 8 and 13. |
| J3 feasibility: no minigame in the load window, hold not black, realistic world comic, two WebGL contexts, no 3D-heavy games, simpler Nostr game, no walking (panel ellipses), act 4 first, `s16` → `s17` hitch, own results key, keys, flashes, zine art route, quotes, names, critical path, docs and tests replaced | Sections 5.1, 6.6, 9, 10 and 13 (C1 before `mg5`); rule 1.2, 1.3, 1.17; question 9. |

## 12 Open questions for Felix

1. **The sender.** Who is the unknown npub "…c0ffee"? Proposal: the cohort's own key, revealed in
   the game at the kickoff ("Keys don't need faces."), never the week 6 tycoon. Keep the suffix
   (it hints at the espresso on Gigi's trailer; no line links them) or pick a neutral one?
2. **The neighbour.** An unnamed returning alumnus ("See you on deck."), or the later flatmate
   BrainOrb (the orb with 14 AI agents, the clanker LGTM among them, `docs/GAME-DESIGN.md`)?
   BrainOrb also starts the Demo Day trouble (`docs/DEMO-DAY.md` §0), so meeting them in the plane
   would set them up; it changes their greeting at the move-in (`objectives/data.ts`) and needs an
   orb in seat 4B instead of the hooded figure.
3. **Gigi's lines.** New or changed: "Got your gm. Never seen your face. Knew your seal.",
   "Fourteen cables? You'll fit right in.", "Friday is Demo Day. Ship something.",
   "Self-custody takes practice.", "That is why we have maps." [F], "Priorities." [F], plus the
   v1 lines. Who clears them with Gigi? (The tour guide in *Momo* is also called Gigi; we only use
   the positive reversal: our Gigi waits and has time.)
4. **[F] gags.** The node "87 % synced" that never falls, "Priorities.", "That is why we have
   maps.": in or out?
5. **Momo wording.** Who copies the wording of Q2, Q3, Q4 (and Q5, Q13) from the named sources and
   checks it against a printed copy? On the opening page: our riddle (double reading: time, and
   "nobody can make more") or Q2?
6. **Speakers.** In `s15` a passenger asks "Is that a pirate ship?" and the neighbour answers (v1
   had it the other way round), because the alumnus knows the ship ("Ours."). In `s19` the player
   asks "Do we clap?". Fine?
7. **Names to check before release.** "Time-Savings Bank" (never "TSB"), "Time Futures", "web5"
   (Web5 was the name of a 2022 project by a large company; we keep it lowercase as the cohort
   joke).
8. **Zine art.** AI raster in one style curated by you, Blender line art, or your own drawings?
9. **Length.** Maximal 6:14 as built, typical about 5:50, OG path 3:40. If shorter is wanted, these
   cuts save about 35 s together, in order of least loss: drop the two [F] lines (about 3.5 s);
   shorten the timeouts of `mg1` to 10 s and `mg3` to 10 s (6 s, fewer cards and biscuits); drop
   `s19b` and give "See you on deck." to the neighbour in `s19` (about 6 s, loses the AI-agents
   joke); merge the 1993 page into the 1992 page with "Private isn't secret." as its stamp (about
   5 s); fold the labels of `s14a` into `mg4` (about 5 s, text share of `mg4` rises to about 45 %);
   drop the pizza pair `s05c` and its payoff balloon in `s13` (about 10 s, loses the money picture
   of act 1).
10. **The b-word jar.** The OG slips himself ("It's basically a bl—", BEEEP, "Old habit.
    Timechain."). Tone fine (GAME-DESIGN §14 question 9)?
11. **Easter egg.** A tortoise by the road whose shell shows "START" at the handover: yes?
12. **Real history.** The zine shows only documents and years (1992, 1993, the closed shops of
    1998, 2001, 2009, Halloween 2008, 2020) and no names; the credits name Michael Ende and the
    manifesto. Enough, or should the credits name the manifesto's author too?
13. **The office as a bank branch.** Floor 4 is "Branch 384" of the Time-Savings Bank, and its
    manager cuts the pizza. Keep, or make the office a neutral company that merely uses the bank?

## 13 Build status

Built in three sections, each one ending in an intro that plays from the key to the handover:
**A** comic toolkit, text file, chapters and the office act; **B** the interactive panel frame
and the five minigames; **C** the gate story, the flight, the arrival, the dissolve into the game
look and the polish of the transitions. All three are in (branch `feat/intro-v2`).

| Part | Status (2026-11-22) |
| --- | --- |
| Text file `script/lines.ts`, quote slots `script/quotes.ts`, reading rule `script/reading.ts`, wrap limits `script/layout.ts`, timing `script/text.ts` | Built (A1). Every intro word is in `lines.ts`: the lines of sections 4 and 5, the overlay and viewer words, the signs of the sets (office, packing, forecourt, trailer, the goal and Gigi's blocker line after the handover). A test scans every intro source for sentence literals. A shot whose text grows grows with it. |
| Looks (2026-11-26) | Changed: the comic is the office only and lighter, the bridge `t10` drains it, everything after is real 3D; see 13.2. The rows below describe the state of 2026-11-22 where they speak of the comic after the office, the world stage or the dissolve. |
| Office set dressing `scenes/office/dressing.ts` (2026-11-26) | Built (round 23, fixed the same round): see "Office set dressing" before chapter 2. The set is under 60 000 triangles per panel on medium and low. Open: the whole frame stays above budget because of the people (round 20, about 282 000 triangles on medium); the world's background render during `s01` is world code. |
| Comic pass `engine/comic.ts` | Built (A2): ink from depth (silhouettes, creases from depth-rebuilt normals) and luminance, 3 tone steps (4 on high), halftone in the darker steps, paper grain, palettes per act, `keepOrange`, `uComic`. Low tier: no depth texture, luminance edges only. `?comic=0` keeps the v1 grade. |
| Pages and panels `engine/page.ts` | Built (A3, C): page margin, ink frames, gutters, WIDE, FULL, SPLASH, round panels (squared for every rect), strips, panels that appear in turn, stills captured once per shot, DOM panels, panel looks `soft` (the blurred cabin behind the zine) and `thought` (a thought cloud), kept panels (`keep`/`from`: the s05c pizza in s13's thought balloon; a drawn fallback after a jump), leaving-page transitions (cut, slide, grow, break, turn; a match crossfades; reduced motion: crossfade), also from a studio page into a world shot. At most two live panels per frame. |
| Lettering `engine/lettering.ts` | Built (A4): balloon, thought, PA, muffled, whisper, napkin, caption (with a pointer line when it has an anchor, "Unclaimed."), quote with source, sound words, labels, DOM signs; anchors projected per panel (on the world stage through the viewport), DOM anchors of pages (the zine's pumpkin), faces kept free, balloons keep off framed insets over their panel; one polite live region. |
| World stage `engine/worldcomic.ts` (C5) | Built as comic-lite: paper margin and ink frame round the live panel, printed halftone screen and paper grain over the game canvas, DOM insets of the set, balloons; no cinema bars on comic world shots. The `uComic` term in `render/post.ts` is not built (round 5 owns the file; it needs coordination). |
| Dissolve | Built: `dissolveS: 2` on `s26b`; the comic amount reaches 0 on the handover frame; frames and insets slide off, screen, grain and lettering fade; `s27` is the plain game look. |
| Fonts | Prepared, not downloaded (A5): the lettering asks for Bangers, Comic Neue, Special Elite and Patrick Hand first and falls back to the generic families. The four files need Felix's yes to be fetched (`apps/web/public/fonts/README.md`). The trailer labels and runway numbers no longer name brand fonts. |
| Chapters, keys, holds, the card, sound | Built (A6 to A8, C): `N` and "next ▸", `Esc`, holding `Space`, the skip button; zine pages turn on a click, the right arrow or `Enter`, the left arrow goes back; holds keep the last studio page; procedural one-shots (C adds engine, screech, applause, doors, kling, clatter) and the placeholder cue `INTRO_ISLAND` from the window of `s14` on (the office tick as the hi-hat of a slow beat); `INTRO_GREY` and `INTRO_LIFT` stay bed switches. |
| Office act `c00` to `s09c` (A9) | Built, simplifications as listed in section A: procedural Grey Gentlemen without hat bands, the field guide and the cover as SVG ink. `s05c` now keeps its pizza panel for `s13`. |
| Minigames (B1 to B7) | Built: the frame and DECLINE!, STACK!, SEAL!, CATCH! as written in section B (PACK! was built too and became a 3D animation in `s10` on 2026-11-26); results into the sets (hour flowers, paler Grey Gentlemen in the office and in 2C, the rebuilt tower, the player's seal on Gigi's sign). |
| Chapter 3 · THE GATE (C2) | Built: `s11` high over row 1 past the Grey Gentleman in 2C (paler with every declined card) reading the bank's brochure (its cover a DOM sign), the seat pocket's product page and safety card as drawn insets, PA tails to the grille; `s11b` the ellipsis (the left panel is captured before he sits there) with "gm!", the thought "It's 4 pm." and the T-shirt print; `s11c` the two-shot. Zine `z0` to `z6` as click-advance pages over the soft cabin: ink SVG drawings (paper bags instead of faces, closed shop doors with years only, an island with one bridge and many boats, the pumpkin, the noticeboards with the sealed note, the flag of a key and a pencil), words live from `lines.ts` in the drawing's coordinates, the neighbour's thumb on the edge, purple only from Z5; 44.98 s on auto-turn. The viewer (`zine/viewer.ts`) shows the pages and the field guide again. |
| Chapters 4 and 5 · SEAT 4A, APPROACH (C3) | Built: `s12` comic-lite with the PA balloon from the cockpit and "Cute." from a window (`PLANE_ANCHORS`); `s13` the thought cloud with the pizza; `s14` the window as a round panel, the shade shut over the first announcement and open for the last 2 s without balloons, the island beat; `s15` a wide panel and a magnifier with the three-master (orange flag, no skull). |
| Chapter 6 · TOUCHDOWN (C3) | Built: `s16` two panels from the player's eyes, tilted ±6° (none under reduced motion), the cups lean, the tower sways, the Grey Gentleman an outline; behind the studio canvas the world draws the opening view of `s17` (the collage is chosen at the start of `s16`); `s17` a tall panel, `s18` a narrow one; `s19` the clap with the bowler and cigar on 2C as an insert; `s19b` the neighbour standing in the aisle (a second, standing figure) and his orange socks walking off (drawn). |
| Chapter 7 · PICKUP (C1, C4) | Built: the act time comes from one table of knots per shot (`ARRIVAL_ACT`); the orange suitcase with tape, a cable tail and the bat's handle (`arrival/extras.ts` dresses the v1 suitcase; `props.ts` unchanged), a lone bowler on the belt with the "Unclaimed." pointer; `s21` the doors tear the page (paper slabs part with the doors, `doorsOpenAt`) with a warm burst; `s22` Gigi holds a cardboard sign with the player's seal (from SEAL!, the default after a skip), then the sign and the seal stone side by side; the node box on the crate [F]; `s23` the three lines over the loading; `mg5`, `mg5r` as in B; `s25a` to `s25c`; `s26` Momo's quote over the bay; `s26b` the phone with the sender's seal and "gm", the magnifier, the captions, the dissolve. |

Deviations from section 4, on purpose:

- **Lengths.** A few shots grow with their words: `s11` 7.52 s, `s11b` 6.98 s; `s14` runs 10 s (8.5
  planned) so its view is free of balloons for the last 2 s; the zine pages start their words
  0.2 s after the turn (0.35 planned) and `z0` is 2.3 s, so the auto-turn stays under 45 s.
  Maximal timeline 6:14, handover at 6:10.
- **The coast road** is three wide panels one after another, not one page of three: the world
  stage draws one live panel and the game canvas cannot be copied for stills. The antenna jumps
  out at the bump in `s25b` (where the bump lies, "BONK — CLATTER"); `s25c` shows it lying on the
  road in its insert.
- **The bowler** circles the belt in front of the suitcase, so the camera sees it.
- **World to studio** transitions are cuts (`s15` → `s16`, `s18` → `s19`): the game canvas is not
  kept, so it cannot turn as a page.
- **The neighbour v2** is the hooded figure tinted orange with a paper hat and his tin; the
  ostrich patch, the sticker laptop and the T-shirt print as a texture are not built (the print
  is a DOM sign).
- **Zine art** is drawn SVG in code, one style for all pages; the raster pipeline of 9.3 is open.

Measured on 2026-11-22 in Chrome headless (section 10.2: ANGLE d3d11, 1280×720, dev server
without HMR). Other programs kept the GPU busy, so frame rates compare only within one run.

- **Full run** from the key to the handover, every minigame on its automatic path, a frame every
  second: film 6:14 (374.2 s); the first `s27` frame 394 s after the key (the stalls below add
  the 20 s), the overlay gone after 398 s; no frame in a holding phase; console: only the shader
  compiler's warning X3577; heap at most 1.25 GB.
- **Stalls** over 0.5 s: while the world loads behind `c00` and `s01` (up to 4.8 s; the card and
  the office page stay on screen), and 5.8 s on the still zine cover `z0`, where the collage
  island compiles behind it. None in the crosswind `s16` or at the cut to `s17` (4.3 s in `s16`
  before the prewarm moved to `z0`).
- **First image:** the gate 1.45 s after navigation, spread 1.41 to 1.51 s (the section B build:
  1.36 s, spread 1.14 to 1.52 s; five alternating loads each, cache off); the riddle card 95 ms
  after the key (B: 94 ms). In 3 of the 10 loads, B and C alike, a long task of the world load
  holds the card back by about 3 s.
- **Skips** at five places (`Esc` on the card, the button in DECLINE!, holding `Space` on `z3`,
  `Esc` in `s16`, the button inside the dissolve of `s26b`): each lands handed over on the
  scooter, no intro overlay left, the default results stored, `secsim.intro.v2` = `'seen'`, no
  console errors. The skip on the card waits for the world (15.5 s); the others take 0.4 to 1.4 s.
- **Comic-lite cost** on `s12` and `s22`, layer on against layer off in one session: means of
  -0.9 to +1.8 ms a frame, inside the noise of the machine.

Open: the `uComic` hook in `render/post.ts` (after round 5, coordinated); the fonts (Felix's
yes); the teach-back (10.3, needs people); the raster zine art (9.3); the quote slots Q2 to Q5,
Q13 and the manifesto (9.2); the questions of section 12.

### 13.1 After the juries (2026-11-22)

Two juries played the built intro: a newcomer with the learning goals and a technical review.
Every high and medium finding is fixed; low ones where cheap. Commits on `feat/intro-v2`.

| Finding | Fix |
| --- | --- |
| `N` while the world loads threw in the HUD; `Enter` after a click on "next ▸" jumped a second chapter; `Space` held through a lost focus | The intro stops its own keys at the window (`introOwnsKey`), a mouse press leaves no focus on a button (Tab keeps its `Enter`), the hold starts over on blur. |
| SEAL! stamped 0.6 s after its verb for a player who ignored the bank | The hand waits 2.8 s into the SEAL! beat; `mg4` runs 13.5 s. |
| PACK!'s hand took every thing a newcomer reached for after 2 s; the antenna held by its middle bounced back | First help after 4 s, then 2.5 s; the hand never takes the hovered or dragged thing; any part over the case counts (the antenna gets its note); `mg2` runs 11.5 s. Superseded 2026-11-26: PACK! is an animation in `s10`. |
| DECLINE! accepted the first cards of a player who looked first | The first two cards wait 3.5 s, the lunch card 1.8 s after its cross hopped. `mg1r` keeps the day readable (declined cards struck through) for 2.5 s before its line, 6.5 s. |
| `s11`: 339 characters in 7.7 s | The seat pocket is a page of its own (`s11p`, click to turn, 10.4 s for its words). |
| `s08b`: the npub definition shared its seconds | It stands alone 4.5 s; the chips and the printer follow (`s08b` 10 s). |
| Zine pages turned before their small print; no hint how to turn | A page holds for every word printed on it (`printedPageS`; auto-turn 60 s); a hint at its foot. |
| Four balloons in `s11b`; tails through words (`s23`, `s11b`); balloons on Gigi's chin and chest | Rule 6.4 holds (a test samples every shot); balloons chain to their speaker's earlier balloon, keep off earlier tails, other speakers' words, the body under a face and thought clouds. |
| Who speaks in `s12` and `s15` | A window inset with the passenger and the neighbour; the balloons speak from their faces. |
| Two identical hoods in the cabin | The neighbour wears a light orange hoodie with purple eyes and keeps his orange at the grey gate. |
| Madeira looked like the game with a paper rim; `s15` grey | The world pass (6.6). |
| `?comic=0` lost lessons | Lines shown together join into one subtitle; DOM pages and insets show without cinema bars. |
| Filled quote slots lost their source; Q2 replaced one riddle line | `lineCredit`, `yieldsTo`; tested with a test-filled slot. |
| Only one Momo quote, after 6 minutes | Q3 on the bank's poster (`s02`) and Q4 on the Grey Gentleman's ledger (`s05`) join Q1. |
| LZ2 "shared ledger", LZ3 "relays", LZ4 colours and sats | "Each biscuit is a page of payments." in the STACK! pre-roll with two readable entries; RELAY tags on the routes; margin notes "sats: bitcoin's small change" (Z4) and "orange = money · purple = voices" (Z5). |
| Master Hora on the trolley that refuses the note | His tag moves to the cockpit door (the route that delivers); the trolley is the bank's ("Time-Savings Bank catering"). |
| CATCH! cleared its lettering every frame; a miss looked like a catch | Panels without frames keep their lettering; the result after a miss shows wet keys. |
| Stalls: 4.3 s in `s01`, 5.2 s on `z0`; card frozen 20 s | World sets link the whole world scene in parallel before ready (measured on the dev server: `s01` worst frame 0.27 s, `z0` 0.18 s); the card has a clock that ticks on the compositor. The game's own load still blocks up to about 1 s at a time behind the card. |
| Entry chunk over 1.5 MB | Minigames and the zine viewer load lazily; the entry is 1.54 MB (465 kB gzip) and the warning limit moves to 1.6 MB on purpose. |
| Start screen plain; brand fonts in stacks; key hint unreadable; controls over the field guide | A comic splash; generic families only; one control row in the bottom page margin. |

Fix round of the same day (after the look review):

- **Bridge:** page turn 0.9 s (`TURN_S`), push-in from the door instead of a flat top view, the
  front a thin wobbling edge (`DRAIN_EDGE` 0.018, `DRAIN_WOBBLE` 0.03) instead of a soft blob;
  behind it the pixel is exactly what the plain pass draws, so `t10` to `s10` has no pop.
- **Bedroom:** a room (plank floor, two walls, window with sun and curtains, bedside lamp,
  shelf, picture). The player sits on the front edge of the closed case, legs in front of it.
- **Minigames after the office:** no dot screens, no paper veil, no glowing frame, softer
  outlines and shadows; the verb is a HUD chip, feedback words and tags use the HUD tokens.
  DECLINE! in the office keeps its comic look.
- **One picture per shot:** `s11b` (seat 4B is taken when the player looks up from the seat
  pocket), `s16` (cup and tower in one view), `mg4r` (cabin with the napkin as a tile).
- **Insets:** the pizza thought (`s13`) and the antenna (`s25c`) are gone; the others keep thin
  HUD frames and soft line work.
- **Subtitles:** two speakers at once get a row and a name tag each (`Subtitle.parts`).
- **Tunnel:** `s26` comes up from black over 1.4 s; no white fade is left in the film.
- **Handover:** the key hints of the HUD start faded while a cinematic hides the HUD
  (`ui/hud.ts` `setCompact`), so they fade in after the quiet instead of popping at `s27`.

Open after this round:

- Minigames keep their drawn 2D pieces (cards, grid, biscuits, napkins, the seal stone) over the 3D
  picture: game pieces in the HUD, not 3D objects. Turning them into 3D needs models and new
  input code per game.
- Drawn insets that stay 2D pictures in thin frames: the brochure and safety card (`s11p`), the
  ship in the spyglass (`s15`, `s26b`), Gigi's sign and the seal stone (`s22`), the watch fob
  (`mg5r`), the phone (`s26b`). The ship needs a second render of the harbour's real three-master
  (a long-lens still), which the world host does not offer yet.
- The zine pages (`z0` to `z6`) and the seat pocket stay printed pages over the blurred cabin.
  They are paper in the story; a 3D zine in the player's hands would need a model and a page
  shader.
- Bedroom and cabin became built rooms in round 15 (see "The bedroom set" in chapter 2 and
  section 13.3, with seated passengers). Both are still drawn by the intro's own renderer: same
  tone curve, sun, shadows and simple textures as the world, but not the game's sky, fog or
  post chain.
- The speakers have no balloons any more: who speaks is the name tag in the subtitle box. Lip or
  head motion on the speaking figure would help in the cabin, where both hoods look alike.
- `s26b` to `s27` is a camera cut inside the same look (film camera to follow camera); a
  blended camera move would make it one take.
- The shot entries of chapters 2 to 7 in section 4 still describe the comic staging of
  2026-11-22 in their Picture and Build lines.
- Frame time on the Intel UHD iGPU and the sound of the bridge are not measured.

### 13.3 Cabin interior (round 15, 2026-11-26)

Felix: better interiors for bedroom and cabin. The cabin part (`scenes/cabin/`); it replaces the
old "simple busts" point.

| Part | Built |
| --- | --- |
| Shell (`shell.ts`) | Floor with seat-bay carpet and aisle runner, kick panels, curved lining with a straight window band, one window per row and side (bezel, reveal, glass, shade at a random drop), bins with doors and a lip, a service unit per row (vents, reading lights, call button, lit seat-belt sign), ceiling with light coves, floor path lights, front and rear bulkheads with door posts, galley curtain on a rail and lit EXIT and WC signs. |
| Seats (`seats.ts`) | Economy triples: cushioned pan, reclined back with headrest cover, plastic rear shell with stowed tray, seat pocket with safety card and magazine, armrests, frame and legs, lap belts on empty seats, lowered trays where a cup stands. Full seats on the rows a camera looks at, a lighter seat elsewhere. |
| Atlas (`atlas.ts`) | One 1024 px canvas atlas (512 on low): wall grain, carpet, seat cloth, bin doors, curtain, signs, safety card (invented motifs). Painted occlusion in vertex colours, so nothing floats without a shadow map. |
| Passengers (`people.ts`) | Eight CC0 crowd figures from the world (`assets/models/crowd`) in their own sit clip, tinted per seat, baked into six meshes (three rows on one side of the aisle each, culled on their own, one material): idle sway and breathing, raised hands and the clap of `s19` in the vertex shader. Applause: wrists a hand apart in front of the chest, elbows down, the wrist bend of the sit clip straightened, so the hands meet instead of crossing. They take the sun's shadow and throw none. All eight figures on every tier. Without the files: mannequins built in code, with the same two applause poses. |
| Player and neighbour (`sit.ts`) | `builder.glb` in a seat pose built on its rig (thighs on the cushion, back on the reclined seat, hands on the lap or the tray) with a slow breath, culled by the bounds of the posed figure. The neighbour keeps the orange hoodie, purple eyes (glow held at 0.9 so the purple survives the tone curve) and paper hat, and sits with his knees close together so none shows on the player's side of the armrest. |
| Light | The game's tone curve; the sun reaches the cabin only through the port windows (one shadow-casting light, 1024 px map, redrawn only when a figure appears or leaves or the hero shade moves; none on low), hemisphere fill, room environment at a third. |
| Props | Every cup stands in the recess of its tray picture (`CUP_RECESS`, `cupRecess()`). The `s19` inset of the bowler on seat 2C is a still drawn once at 2.2 s, not a second live view of the cabin. |

Kept: every camera, beat, text and timing; the tray, seat pocket and tin positions the minigames
and insets use (tests check the tray props against the lowered tray). Seats 3A to 3E are now
empty: the two-shot cameras of `s11b`, `s11c`, `s13` and `mg4r` look past them.

Budgets (scene only, triangles): room 9.6k (low 8.9k, high 10.1k) in 2 draw calls, glass, shade,
cups and biscuits 5 more; passengers 16.3k on medium in up to 6 draw calls (light crowd mesh;
high 25.6k with the full mesh near the cameras; low about 12k, rows 0 to 6 only); each builder
figure 13.7k in 4 draw calls.

Measured in Chrome headless, 1600×900, `renderer.info` of one studio frame (all panels and any
shadow pass included). Steady frames after the review fixes (round 15 fix):

| Shot | Medium calls | Medium triangles | Low calls | Low triangles |
| --- | --- | --- | --- | --- |
| `s11` | 19 | 42.3k | 19 | 37.2k |
| `s11p` | 14 | 30.7k | 14 | 27.7k |
| `s11b`, `s11c` | 21 | 46.4k | 21 | 43.5k |
| `s13`, `mg4r` | 22 | 46.7k | 22 | 43.7k |
| `s14` | 11 | 26.0k | 11 | 25.2k |
| `s16` | 13 | 34.0k | 13 | 33.2k |
| `s19` (main and still inset) | 25 | 55.2k | 25 | 50.0k |
| `s19b` | 15 | 34.8k | 16 | 33.2k |

Without the asset files (mannequins, no builder): 10 to 16 calls, 17k to 25k triangles.

Single frames above that: a shadow redraw adds about 40k on medium (room and the two builder
figures; it now happens only when a figure appears or leaves or the hero shade moves, no longer
every 0.5 s and at every cut), and the first frame of `s19` also draws its still inset once.
Worst single frame seen per shot while jumping between shots: 135.6k / 48 calls on medium at the
start of `s19` (shadow redraw and still capture together), 85.7k elsewhere; low 92.5k at the
start of `s19` (still capture), 43.7k elsewhere.

Open: the builder figure is the heaviest piece (13.7k each, two or three on screen); a light
version of it would give the medium tier room for the full crowd mesh near the cameras, and the
low tier a real saving (low is lighter mainly by having no shadow map, half-size textures and
fewer rows of people). The window view of chapters 3 and 4 is still the painted plate when the
approach set does not draw it. Crowd faces near the camera in `s19` are the light crowd mesh on
medium: coarse but in the style.
