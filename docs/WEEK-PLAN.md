# Week plan

This plan merges the fixed topic blocks (W1 Bitcoin and keys, W2 Nostr, W3 Napplets, W4 Mesh, W5 FIPS, W6 finale) with the screenplay weeks of the other AIs, after Felix's answers of 2026-11-29 (`CLAUDE.md:77-88`). Where this plan, the screenplay or any other doc differs from `CLAUDE.md`, `CLAUDE.md` wins. The whole plan is a proposal until Felix accepts it. Week 6 is internal: nothing of it may reach a player before week 6 (`CLAUDE.md:20`).

**How to read it.** Every item carries a tag: **[F date]** = Felix decision in `CLAUDE.md` · **[B]** = built, with path · **[P]** = proposal. `C:n` = `CLAUDE.md` line n. `src/` = `apps/web/src/`. DD = `docs/DEMO-DAY.md`, MG = `docs/MESH-GAMEPLAY.md`, FR = `docs/FIPS-RADIO-MISSION.md`, SB = `docs/STORY-BIBLE.md`, HR = `docs/W1-HEIST-ROUTE.md`, KB = `docs/KNOWLEDGE-BASE.md`, AD = `docs/FUNCHAL-AFTER-DARK.md`, AN = `docs/SEC-ANECDOTES.md`, SP = `docs/SCREENPLAY.md`, RV = `docs/REVIEW.md`, WG = `docs/WRITING-GUIDE.md`. Only `CLAUDE.md` decides; every other doc cited is design material or a proposal, also where it calls itself final. `5D:n` = NIP-5D line n, read live on 2026-11-29 with `nap-spec.sh nip5d` at `dskvr/nips@f60550c` (nostr-protocol/nips PR 2303, status `draft`, 5D:7), and read live again for this revision at the same commit; line numbers count from the NIP's title line, without the script's two header lines. No NAP was read: this plan says nothing about what a NAP or the Hangar requires. Sample lines follow WG (at most 100 characters, one joke per line, WG:158, WG:276); lines for real people are fiction and need their release (WG:318-319).

## 0 Frame: how every week works

1. **One topic, one learning game, one sentence.** Each week has one learning game at the heart of its main chain. Each idea is *seen once* as a 60 s everyday scene (Mon to Wed), *done once* in the learning game and *said once* on Friday as one teach-back answer (DD:254). No quiz screens. [P]
2. **Five beats, the same every week.** Mon Walk and barbecue [F 11-20] (C:40) · Tue talk or first picture · Wed field quest · Thu the learning game or its room · Fri Demo Day, barbecue in the courtyard [F 11-20] (C:91). [P]: the key ring passes to the next captain every Friday (DD:286 has it only at the W5 handover), and a note from R. comes every Friday night (C:93 fixes cryptic messages "throughout weeks 1 to 5", no rhythm). The bed is offered as soon as the day's main step is done. Budget: about 40 min of main chain per week. [P]
3. **The week turns on Friday.** Week n is done when its Demo Day quest is finished or skipped, never mid-week. [P]
4. **Friday's barbecue is the boss.** The stake is always food for 21. [P]
5. **Every quest ends on one logbook line** in the player's voice [P]; everyday pictures are fixed [F 11-20] (C:47), the log line itself is this plan's. Played: stamp "Got it". Skipped: stamp "Heard" and the helper's line, "LGTM did it. Badly." A row that teaches nothing says so. [P]
6. **Never blocked** [F 11-20] (C:41): progress never hard-blocks on a lesson; a skipped lesson offers a funny shortcut or someone who solves it for you. [P]: every main row has a way past. Where a row names none, the default applies: after two failed tries or 60 s without progress the goal chip offers "Let <helper> do it"; the step then ends on the helper's line and the stamp "Heard". Default helpers: LGTM in W1, W3 and W6, Avó Lurdes in W2, Racoodni in W4, Shadrach in W5 (as on the beanbag, FR:102-104). Steps that wait for someone else (a reader, a reply, a queue) end by themselves after 20 s, as Senhor Tó does in row 1.3.
7. **Three rewards only:** sats, the tech stack (collectibles) [F 11-20] (C:48), parts for *Zarco's Drift*. The ship at the mole is the level bar. Its repairs are missions [F 11-27] (C:53) and form the one side line; the names R1 to R7 come from SB:268-274. C:53 says "in the first weeks": the repair proper ends with R4 in W2, after which the ship sails (SB:276); R5 to R7 in W3 to W5 are optional upgrades (question 1). [P] **Sats only** [F 11-27] (C:69): after the swap on arrival (C:72) every purchase is paid in sats. Reading [P]: euro figures in W2 to W5 are display gags (a second line on a price tag, other people's cards, the bank card as a prop); the player never pays in euros again (question 9).
8. **A room every week, W1 to W5** [F 11-22] (C:45). W1 is built in full; W4 is short by design (DD:280). For W2, W3 and W5 DD plans about 20 min each (DD:278-281). First pass [P]: a light room built from the existing interior, the full room after a playtest of W1 and W2. Reason: the lock-in engine is the W1 room itself (`src/lockin/engine.ts:2`, `:23`), so a second room is a refactor. Needs Felix's yes (question 2).
9. **Experts own the truth, we own the fun.** Each block gets its explanations from SEC participants, the way felix-bot did it for mesh [F 11-29] (C:82): through one data file he can correct (C:111; his fields are value, unit, source, basis, confidence and stage, `src/mesh/rules.data.ts:23-33`). [P]: the same contract for sentences, one claims file per topic block with the fields `say`, `term`, `source`, `revision`, `date`, `by`, `review`. Draft sentences wait there as `review: pending` and reach player text only after the expert's yes. The Builder notebook prints from the file (C:47). [P]
10. **Side offers.** At most three open at once. Party missions and cameos are never on the main chain and never gate a main step (for the poncha this departs from the screenplay: see W2 and question 8). No reward is locked behind a substance. [P]

| Week | Topic [F 11-29] (C:82) | Captain | Learning game | Friday room | Barbecue stake [P] | Ship [P] | Mesh scale (C:93; weeks [P]) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| W1 | Bitcoin and keys | Gigi [F 11-29] | "Proof of Coffee" [B] | the game itself [B] | coffee for 21 | R1 Bilge Day, R2 Whose Boat? | cowork: the gateway on the pergola |
| W2 | Nostr | open | "The Lido ban" [B phone] | "The pneumatic post" | the invitation | R3 New Canvas, R4 Hoist the Colours | first roof node |
| W3 | Napplets | open | "The guest rooms" (new) | the game itself | orders while every card is locked | R5 Galley Upgrade | the district, one survey |
| W4 | Mesh | Qiao Lan [F 11-27] | "First Light" [B] | "Let the signal out", short | the headcount for the cook on the peak | R6 Masthead Node | the city, then the ridge |
| W5 | FIPS | open | a new first act (input needed); "Bench Day" [B] held in part (question 4) | "Unplug the internet" | provisions for a ship that moved (picture: input needed) | R7 Pimp My Ship, first long voyage | peaks and coast, one test balloon |
| W6 | finale (internal) | the player [F 11-20] | "Check the box" [B phone] | none (DD:285) | the last round | the player at the helm | past the island |

**Cameo rules, stated once** [F 11-29] (C:85): Bitcoin public figures are in. They meme themselves; never mocking them directly is mandatory; reality is enough. Details [P]: (1) only their own public statements, talks and memes, each with a source link and a date; no line "in the style of" a person; (2) pun names as in the screenplay's table (SP:204-216); (3) one data file `src/npc/cameos.data.ts`: game name, line, source URL, date, week, status; (4) removed on request: the row goes, the spot stays; (5) at most one cameo per scene, never a quest giver, never on the main chain; (6) a "featured spot" is something the player does next to the figure; the figure itself does nothing we invented; (7) a cameo spot is optional and never gates a main step. Whether a figure may get an invented act is question 7.

## W1 · "Maps" · Bitcoin and keys

#### Topic block and the one principle
Bitcoin with keys [F 11-22, 11-29] (C:45, C:82); the words are explained this week, not in the intro [F 11-26] (C:46). Principle [P]: *who holds the key holds the money, and nobody can print more.* Everyday picture: the seal stone [F 11-26] (C:44) and a logbook with no eraser of which everyone keeps a copy [F 11-27] (C:75; Gigi's line "a logbook, a new page about every ten minutes, no eraser", WG:210).
#### Captain
Gigi [F 11-29] (C:83, C:93). The lock-in's key table still signs as "the captain" (`src/lockin/rooms/w1.ts:33`): change to Gigi [P]. Pablo's "I run the weeks" stays true for the organiser [B] (`src/objectives/data.ts:307`). The second half of that built line, "New captain every week. Not you. Yet.", is marked in code as waiting for Felix (`src/objectives/data.ts:306`) and hints at the week 6 captaincy (C:20, C:93): question 9.
#### Main quest chain
Sunday stays as built [B] (`src/objectives/data.ts:81-139`): ride alone, CATCH! the fob, dinner, sleep. Log line [P]: "The card took a fee and a fee for the fee. The sats arrived whole."

| # · day | Quest · giver · place | Verb: what the player does | Ends when | What you now understand | Tag |
| --- | --- | --- | --- | --- | --- |
| 1.1 Mon | **Follow the white rabbit** · Gigi ("GM.") · Lido, seaside tunnel, Câmara de Lobos | RIDE an e-scooter behind a real rabbit; RING the bell at the cruise herd | the tunnel opens on grill smoke; you pay the chef in sats | "A week has a captain and a job. This week: coffee." | [F 11-27] (C:72) · [B] logic only, `src/walk/walk.ts:1-7` |
| 1.2 Mon | **Welcome to the table** · Pablo (placeholder, C:92) · the barbecue | PLAY to 3, win by 2. Franchovy hands you the slip, an item, not a quest (HR:43-46); a grey gentleman photographs you and nobody comments (HR:53-58). Placement [P]: HR hands the slip over at the cowork after the barbecue (HR:41) and has the photograph at the corner before the Barreirinha (HR:53); here both happen at the grill, where DD:54 puts Franchovy's question | a win; his coffee hand after 2 losses, LGTM wins it for you after 3; reward: the pocket radio | "Table tennis is mandatory. So is paying the cook." | [F 11-27] (C:63, C:72, C:73) · [B] `src/minigames/pingpong/welcome.ts:1-6` |
| 1.3 Mon night | **Convince Senhor Tó** · the driver · taxi rank | CONVINCE: answer three objections in everyday words | always a yes, he answers himself after 20 s; the ride home is paid in sats; the taxi is fast travel from now | "Sats are paid before the door closes." | [F 11-27] (C:67, C:72) · [B] `src/taxi/talk.ts:1-7` |
| 1.4 Tue | **One map** · Mapsky · cowork courtyard | LISTEN to the pitch for "wepeace"; CHOOSE "Who has a copy?" | seen or skipped | "One server is one off switch. Copies in the room keep the map up." | [F 11-26] (C:96) · [B] `src/talks/mapsky.data.ts:96-292` |
| 1.5 Wed 06:00 | **Who called practice?** · a notice "signed Gigi" under the door (BrainOrb's forgery) · flat, cowork courtyard | CHECK three notices: name and picture, then the seal | both endings finish it: you checked and slept in, or you stand at the table at six with the cat | "A name and a picture can be copied. A seal fits only the words its owner sealed." | [B] as a phone room, `src/interiors/encounters.ts:34-39`, `src/interiors/courier.ts:4-17` · world quest [P] |
| 1.6 Tue to Thu | **Honest beans** (the heist) · Franchovy's slip · Market Hall by scooter (HR:60), the harbour (HR:79) with the delivery code (C:73), the bank by taxi, ticket 9999 (HR:92, HR:116) | FETCH one part of Friday's machine per day; the things are carried, five slots at most (HR:133-139) | three things lie on the annex table; a skipped stop never locks the room | "The bank needs a ticket and a queue to hand me my own parcel. The market needed a seal." | [F 11-27] (C:73) · to build |
| 1.7 Thu 18:00 | **Proof of Coffee** (learning game) · Gigi's signed orders, the flatmates · cowork annex | PRESS prints, SEAL an order, GLUE the pages, COUNT the coins, BREW | the machine brews; reward: the Bitcoin node | four sentences, one per wall, see below | [F 11-22] (C:45) · [B] `src/lockin/` |
| 1.8 Fri | **Demo Day** · Gigi · annex stage, courtyard barbecue | SHOW three beats, FIX one changed case, ANSWER one question | a stamp: smooth, wobbly or glorious failure (DD:20); key ring to the W2 captain; at night two identical notes from R., one seal holds | "I can say it to a stranger in one sentence. And the check works on strangers too." | [B] `src/lockin/show.ts:1-5`, `src/interiors/encounters.ts:40-47` |
#### Learning game(s)
Existing [B]: `src/lockin/`, four puzzles `boxes`, `key`, `ledger`, `coins` (`src/lockin/engine.ts:23`). After each solved wall its word is named once: npub, Timechain, 21 million, sats (`src/lockin/rooms/w1.words.ts:11-38`). Log sentences [P]: "Change one letter and the whole print changes." · "Only my stone makes my seal. Anyone can check it." · "Every page carries the print of the page before. Edit one and every copy disagrees." · "The rule says 21 million. No captain and no bank prints one more." Cannot fail hard [B design]: "?" hints in three tiers and "Bit, do it" (DD:192-198). Funny shortcut: "Clanker it", LGTM solves it with one visible side effect that returns on Friday (DD:198-199). Supporting games [B]: CONVINCE!, the three notices, CATCH! (`src/flat/catch.ts:1-6`).
#### Who explains it
In the game BitBlitBoi says why and Shadrach says where [F 11-22] (C:95); Gigi sets the frame [P]. Expert [P]: Gigi, the way felix-bot is for mesh. Still needed from him: release of his lines (marked `needs Gigi's release`, `src/talks/mapsky.data.ts:191`), a yes or a correction on the four wall sentences and on Friday's teach-back question, delivered as a claims file (rule 9).
#### Party mission and side quests
No party mission (C:86 names W2, W4, W5). Side [P]: **Water for coffee**, the built levada (`src/minigames/levada.ts:1-8`; a phone mission today, `src/missions/rules.ts:2`) as an optional extra stop of the heist at the cowork: "An empty terrace has nothing to send." Whoever played it fixes Friday's stuck payment in one move; otherwise Shadrach does. · Ship **R1 Bilge Day** and **R2 Whose Boat?** (SB:268-269): the crew seals the new log, everyone keeps a copy [F 11-27] (C:75), and the bank's "repossessed" tag gets "Unclaimed." · Tourists [F 11-27] (C:76): the cruise herd on the Walk; Celeste Fila's queue at the Mercado (`docs/SIDE-QUESTS-AND-CHARACTERS.md:12`). · Collectibles [B]: pocket radio after the match, Bitcoin node after the brew (`src/collectibles/data.ts:27`, `:39`). · BitBlitBoi's two mushrooms (AN:125).
#### Cameos
[P] One cameo per scene (rule 5): Saif-the-Dean stands at the Câmara grill on Monday, Adam Front at the courtyard table on Friday (names SP:207, SP:211). Each gets one line of his own with link and date; none is sourced yet, so both rows start as `status: source needed` and stay out until it is. Parked (question 7): the spot "A little work first", seven bounces on the paddle. It is an invented act; if it returns, it is an optional extra after the welcome match and never gates it (C:46, C:63).
#### Antagonist beat and the red-thread tie
The grey gentleman with the camera [F 11-27] (C:73). In the room the bank's desk: "Bank Rules: unlimited coins, ask us", a money printer, a master key, a key recovery desk (DD:86-93). Sunday's receipt with the fee for the fee [B] (`src/wallet/logic.ts:61`). Tie [F 11-26] (C:16): money that no office can print, freeze or correct.
#### Built today versus to build
| Piece | State | To do | Effort · files |
| --- | --- | --- | --- |
| Walk, barbecue, match at the barbecue | [B] logic, imported by nothing; the how-to card already names the Câmara barbecue (`src/ui/howto.data.ts:115`) | scene, rabbit, chef (the name "Zé Espetada" is a proposal, `src/barbecue/barbecue.data.ts:15-20`), tunnel cut into the Câmara scene (`src/world/expeditions/early.ts:70-73`) | L · `src/walk/`, `src/barbecue/` |
| Taxi | [B]; unlocked on Sunday (`src/game.ts:907`) while its own line says Monday (`src/taxi/data.ts:77`) | open it at the rank on Monday night | S |
| 06:00 notices, bedside notes | [B] phone rooms | world quest steps with both 06:00 endings | M |
| Heist | not built | three stops with carried items, the photograph beat; the scooter stop on `src/minigames/delivery.ts` | M |
| Pitch ending | [B], ends on "how the room saved Mapsky" (`src/talks/mapsky.data.ts:284`) | new last lines: the copies keep the map up, he learns nothing [F 11-29] (C:84) | S |
| Lock-in and show | [B] | captain's name; the show reads the levada outcome | S |
| Week gates | First Light opens after the lock-in (`src/game.ts:1559-1560`); Bench Day is created with no week check (`src/game.ts:833-837`) | hold First Light for W4 and Bench Day for W5 (question 1) | S |
#### Open questions
Lock-in on Thursday or in the first hour (flagged in `src/objectives/data.ts:193`). "Nostr" is already named on a W1 wall as a pointer to W2 (`src/lockin/rooms/w1.words.ts:19`): keep? The built bank is called "FIAT LUX" (`src/missions/rules.ts:4`), a name `CLAUDE.md` does not have.

## W2 · "Maps" · Nostr

#### Topic block and the one principle
Nostr [F 11-29] (C:82). Principle [P]: *your key is your name; a note you sealed is the same note on every board; no board owner can take your name.* Everyday picture: noticeboards (WG:214). The "Maps" pole [F 11-26] (C:16): who draws the map owns the land; verify, don't trust.
#### Captain
Open. [P] handpacker (SB:623), a roster figure and so opted in [F 11-20] (C:94). No real nym without opt-in (C:58, C:99).
#### Main quest chain
| # · day | Quest · giver · place | Verb: what the player does | Ends when | What you now understand | Tag |
| --- | --- | --- | --- | --- | --- |
| 2.1 Mon | **The invitation** · the captain · Walk to the Lido rocks, barbecue with a water fight | RIDE, SPLASH; WRITE Friday's barbecue invitation and PIN it on the Lido board with your seal | it hangs, sealed | "My seal is also my name. What I pin carries it." | [P]; Walk place open |
| 2.2 Tue | **X Marks the Money** · Mapsky · cowork annex | LISTEN; his server dies; CHOOSE whose copy goes on the wall | he demands that every pin carry his signature alone; Gigi roasts him; he is out of the cohort; the map stays up on Shadrach's laptop | "A map everyone can copy and check outlives its maker." | [F 11-29] (C:84) · [B] talk `src/talks/mapsky.data.ts:302-510` · roast unwritten |
| 2.3 Wed | **The Lido ban** (learning game) · the Lido operator · Lido board, then the boards at the Barreirinha and the cowork | PLAY one rally and win; he bans you and your note is gone from his board; PIN the same sealed note where your flatmates read; REFUSE "Fresh account? Free." | both flatmates have read it | "One board can throw me out. It cannot take my name, my friends or my note." | [B] phone game `src/missions/games.ts:67-142` · in the world [P] |
| 2.4 Thu | **Sneakernet** · Shadrach · Lido courier hatch to the harbour flat | CARRY the sealed invitation on foot; a forger offers "BBQ cancelled. Signed, you. Probably." (DD:278) | Shadrach, the built receiver, checks the seal at the harbour flat (`src/interiors/courier.ts:44`, `src/interiors/encounters.ts:60`) | "The reader checks the seal, not the messenger." | [B] `src/interiors/courier.ts:19-47` |
| 2.5 Fri | **Demo Day "The pneumatic post"** · the captain · annex tube post | SEND: BrainOrb and Shadrach, one in each flat, must open the same invitation | both open it; barbecue; key ring to the W3 captain; at night a note from R. on the one board that is open at night (place [P]) | Teach-back: "The Lido bans you. What did you lose?" "One board." | [F 11-22] (C:45) · [B] interior `tube-post` (`src/interiors/rooms.ts:38`) · room [P] |
#### Learning game(s)
Existing [B]: "The Lido ban" as a two-button phone game. In the world [P]: first pass, the same game opens as an overlay at the Lido board (S); later the real table tennis module and three physical boards (L). Cannot fail hard: a wrong board just stays unread; taking the fresh account gives "Who's this?" (built line, `src/interiors/encounters.ts:49-50`) and Shadrach hands your old fob back. Funny shortcut: Avó Lurdes shouts the invitation across the Old Town and beats every board.
#### Who explains it
In the game Shadrach, who keeps old copies [F 11-22] (C:95), and the captain. Expert: a Nostr reviewer from the cohort; nobody is named in the repo. Needed: a check of the five log sentences and of KB cards N1 to N3 (KB:32-36) against the live NIPs, with revision and date. **The roast is unwritten:** the exit is one stage direction and one chat line (`src/talks/mapsky.data.ts:510`, `src/missions/page.ts:155-156`). It hits his pitch and his centralising, never his autism [F 11-29] (C:84, C:96). Sample [P], calm, needs Gigi's release: GIGI: "One map. One server. One key. That is not a map. That is a toll booth." · GIGI: "Leave the copies. They are the only part that worked." · MAPSKY: "Nu. Deck v49 fixes this." FLX600 answers with "History of Maps" as an optional talk after the roast [P] (C:16). `docs/HISTORY-OF-MAPS-TALK.md:22-23` offers it as "an optional talk or a roast scene in W1"; the move to W2 is this plan's (question 9).
#### Party mission and side quests
**Poncha: "Never seal drunk"** [F 11-29] (C:86); the loop is [P]. **This departs from the screenplay**, where the poncha is a mandatory mission on Monday of W2 at the Barreirinha with the price gag (`docs/DREHBUCH-DETAIL.md:269`, SP:63, RV:150). C:86 fixes that it is built and fun; only Claude's reading there says it never hard-blocks. Here [P] it is a side offer; the alternative, on the main chain with a sober route that also completes it, is question 8. Friday night at the Barreirinha after the courtyard barbecue, about 3 min, offered by the bar. (1) MIX: a ring shrinks around the pestle, press E inside the glow, three rounds (the CATCH! ring, `src/flat/catch.ts:1-6`); every finished glass makes the next ring sway wider. (2) THE NAPKIN: a friendly stranger slides one across: "FREE ROUND. Seal here." E seals, Q reads the small print, walking away also works. What makes it funny: the small print swims, and it is the 06:00 notice trick all over again. Read it or refuse: you keep the pestle. Seal it: "I love GreyBoard" hangs under your name on every board, the flatmates read it aloud at breakfast, and the bank's newsletter greets you every morning until Friday. You can answer the note; you cannot unsay it. Sober shortcut: the alcohol-free citrus cooler plays the same loop (AD:21), and "No thanks" makes you the one who carries the trays (AD:19). Never blocks; no lesson stamp. Price gag: the poncha stays 3,000 sats (`src/wallet/prices.data.ts:54`) while the euro line on the price tag creeps (a display gag, rule 7; SP:63). Side [P]: ship **R3 New Canvas**, **R4 Hoist the Colours** (SB:270-271) · Farmer's locked controller and the seed (AN:106) · the first roof node (`src/world/expeditions/early.ts:181-184`).
#### Cameos
[P] Michael Sailor: "There is no second best" as the sign over second place at the Lido table (SP:206, SP:224). Andreas Anotherpoulos stands at the cowork with one sourced line of his own (SP:214); the sleeping waiter is cut, it mocks him (C:85). Held (question 7): Jack Doorsey at the cowork door (SP:209). C:130 keeps tech tycoons out and the exception covers "Bitcoin public figures who meme themselves"; he is in only by Claude's reading "names as in the screenplay's cameo table" (C:85). Parked with him: the spot "Hold the door" (hold the cowork door for five people and a stranger sends you sats), an invented act.
#### Antagonist beat and the red-thread tie
The bank's offer: "GreyBoard. One board for everyone. We decide what is shown." (DD:278). Mapsky is the friendly face of the same mistake. Tie (C:16): a name and a voice that no office hands out or takes away; who draws the map owns the land.
#### Built today versus to build
| Piece | State | To do | Effort · files |
| --- | --- | --- | --- |
| Talk | [B]; offered once the phone counter is 1 (`src/game.ts:828`) | gate on the quest; a roast of 5 to 7 lines after Gigi's release; retire his daily lines for later weeks (`src/talks/mapsky.data.ts:523`) | S |
| Lido ban | [B] phone | overlay at the boards, later the world version | S, later L |
| Courier pair | [B] | quest steps on `delivered` (`src/interiors/courier.ts:43`) | S |
| Room "The pneumatic post" | [B] interior with captions | light room first (rule 8) | M |
| Poncha mission | a price and one beat (`src/barbecue/barbecue.data.ts:23-26`) | the loop above | M · new `src/party/poncha.ts` |
| Phone map | [B] named "wepeace" in three places (`src/ui/menu.ts:41`, `src/ui/phone-map.ts:8`, `src/ui/controls.ts:93`) | no name, only UI [F 11-29] (C:78) | S |
#### Open questions
Walk place. Captain. Does Mapsky leave the island or stay as a figure outside the cohort? Is Blossom taught at all, and in which week (no teaching content for it was found)? Where "History of Maps" plays.

## W3 · Napplets

#### Topic block and the one principle
Napplets [F 11-29] (C:82). The game itself is not a napplet; single minigames become napplets [F 11-27] (C:105). What the live text says today (read 2026-11-29): a napplet is "a small, focused application that does one thing well" and "The shell composes napplets" (5D:13); napplets have no access to signing keys, and "All storage, signing, encryption, and relay access is proxied through the shell." (5D:43); the runtime computes a napplet's identity "from the napplet's own bytes" (5D:68); a napplet failing the signature or hash check "MUST be rejected" (5D:339); with a domain of its `R` set missing the shell "SHOULD reject the napplet or warn", and "Missing `O` domains MUST NOT by themselves prevent loading." (5D:240). Working principle [P], not final: *a small tool is a guest: it does one job, the house keeps the keys and checks the guest's label at the door.* "House" is a working word for what the spec calls the shell; this plan writes "shell", and "host" is out (5D:68: the runtime "MUST NOT accept it from a host"). The player word comes from the Napfather. Everyday picture (DD:279): guest boxes behind glass that speak only through a letter slot. **Principle, picture and every player sentence: input needed from the Napfather.** The spec is a draft and is read live again before any text is written (DD:283-284).
#### Captain
Open. [P] BitBlitBoi or Honeybadger (SB:624).
#### Main quest chain
Every sentence in the fifth column is a draft for the claims file, `review: pending` (rule 9); "house" in them is a placeholder for the Napfather's player word for the shell.

| # · day | Quest · giver · place | Verb: what the player does | Ends when | What you now understand (draft) | Tag |
| --- | --- | --- | --- | --- | --- |
| 3.1 Mon | **One job each** · the chef · Walk (place open) and barbecue | STAFF four grill stations with four people; LGTM offers a SuperApp grill that does all four | plates served; LGTM's grill burns all four | "A small tool does one thing well. The house puts them together." (5D:13) | [P] |
| 3.2 Tue | **Same label, other print** · a PonchaCoin promoter (invented token, C:49) against BitBlitBoi · Market Hall | PUT two sticks with the same name on the press from W1 | the prints differ; the promoter moves on to the tourists | "Same name, other print: another tool." (5D:68, 5D:339) | [P] |
| 3.3 Wed | **May I hold your key?** · a grey gentleman with the "Grey App Store" brochure · bank foyer; then ship **R5 Galley Upgrade** · the chef · *Zarco's Drift* (SB:272) | SAY NO; then FIT the grill, because the crew's order list must also run aboard | he leaves the brochure; the ship is ready as a second shell | "A guest tool never holds my key. It asks the house." (5D:43) | [P] |
| 3.4 Thu | **The guest rooms** (learning game) · the captain · the annex as shell A, the ship as shell B | CHECK the label's print, KEEP the key with the shell, FIND that the ship has no drawer for notes (DD:279, puzzle 3) | the order list runs in both shells | "'Runs in both houses' and 'my notes came along' are two promises." (DD:279, KB:42). Needs a NAP read and the Napfather: 5D:240 covers only the match of required and optional domains, and 5D:359 leaves storage to the NAP specs, none of which was read | [F 11-22] (C:45) · [P] |
| 3.5 Fri 08:00 | **Bail-in** · the ATM · bank branch | QUEUE at three desks, TAKE the barber chair | the receipt "Haircut receipt · 6.75%"; every card on the island is locked | "Money in the bank is the bank's promise, and they can trim it." | [B] phone game `src/missions/games.ts:193-264` · at the branch [P] |
| 3.6 Fri 14:00 | **Demo Day** · the captain · annex, courtyard | SHOW: the crew's order list takes the barbecue orders while every card is dead (whether such a tool may take a payment is not claimed here: input needed) | a stamp; barbecue; key ring to Qiao Lan | teach-back text from the Napfather | [P] |
#### Learning game(s)
New [P], the only fully new game of this plan: "The guest rooms", three puzzles from DD:279, in the built `guest-rooms` interior (`src/interiors/rooms.ts:47`). The tool the player carries is the galley order list (SB:272), so Friday's barbecue needs it. Cannot fail hard: the press hands a bad stick back; hint tiers as in W1. Funny shortcut: LGTM installs everything from the Grey App Store, eight clankers move in (DD:199) and a PonchaCoin miner hums in the galley until Friday. Engineering task of the week: one of our minigames ships as a real napplet [F 11-27] (C:105), spec chain first; which one is open.
#### Who explains it
In the game BitBlitBoi, who says why [F 11-22] (C:95). Expert: **the Napfather** (a role named in this plan's brief; no such name in the repo). He appears as a figure only with his opt-in (C:130), otherwise as a notebook credit like felix-bot (FR:76). Needed from him: the picture in his own words; yes or no on the four draft sentences, each with its spec line; which real napplets and shells the week may name; the player word for the shell; which of our minigames becomes the first napplet.
#### Party mission and side quests
No party mission (C:86). Side [P]: **The printing table**, the card game at the harbour bar where the bank prints a second deck (`src/missions/games.ts:144-191`; a card game is wanted, C:90): "More cards, same coffee, double price." · The missing rug in the flat (`bare-flat`, `src/interiors/rooms.ts:59`). · Salt Monster's eleven minutes (AN:85). · Mesh: the district as one survey quest. · The flat swap [F 11-20] (C:39), week [P].
#### Cameos
[P] Jimmy Sung at the harbour bar, hat on, between two card rounds (SP:213). He sings only if he is on record singing it.
#### Antagonist beat and the red-thread tie
The bail-in is the week's event, not its topic. The bank's offer: "Grey App Store. We hold your key for every app." (DD:279). Tie [F 11-26] (C:16): infrastructure without a centre. Draft [P], no spec line claimed, input needed from the Napfather: no single shop decides which tools you run or holds your key for them; what someone else holds for you, someone else can cut.
#### Built today versus to build
| Piece | State | To do | Effort · files |
| --- | --- | --- | --- |
| Napplet teaching | nothing built; the one mention is an FLX600 quip that also says "bank app" (`src/npc/flx.data.ts:346`; there is no bank app, C:54) | claims file with spec lines; have the quip checked | S · new `src/napplets/claims.data.ts` |
| "The guest rooms" | [B] interior with captions | three puzzles, only after the Napfather's yes and a fresh live read | M as a light room, L as a full room |
| Pictures 3.1 to 3.3, R5 | not built | three 60 s scenes, the galley fit | M |
| Bail-in, printing table | [B] phone games | start them at the branch and at the bar (`harbour-card-table`, `src/interiors/rooms.ts:56`) | S each |

Build this week last: it is the only block with nothing built and it waits for outside input.
#### Open questions
Captain. Walk place. Which minigame becomes the first real napplet. Where the dark-history sentence goes (C:56 is still a reading to be confirmed; this plan places it nowhere).

## W4 · Mesh

#### Topic block and the one principle
Mesh [F 11-29] (C:82); the carrier is Meshtastic/LoRa [F 11-26] (C:111). Principle [P]: *neighbours pass the note; there is no tower in the middle, so no single loss ends it.* Everyday picture: Avó Lurdes, who passes messages from balcony to balcony, and "friends passing a note" (WG:215). The rules in everyday words: MG:137-152.
#### Captain
Qiao Lan, "Bowline" [F 11-27] (C:54). She keeps the log, so the quest log is hers. She is never the butt or the default explainer of the parcel (C:51).
#### Main quest chain
| # · day | Quest · giver · place | Verb: what the player does | Ends when | What you now understand | Tag |
| --- | --- | --- | --- | --- | --- |
| 4.1 Mon | **The view** · Qiao Lan · Walk to the wind cliff above Funchal | HOLD the rope for handpacker, CALL three gusts | the first survey from above; barbecue with a training drone, a device (C:19) | "Height is might." (MG:141) | [B] scene `src/world/expeditions/outcomes.ts:7-56`; cut its line "The offshore balloon answers." (`:49`), the first balloon is W5 (C:93) |
| 4.2 Tue | **Grandma is three hops ahead** · Avó Lurdes · her balcony, Old Town | PASS the headcount lane by lane to the Barreirinha; she shouts it at the same moment and wins, always (MG:304) | the note arrives; one hop too many and "Barbecue at seven, bring 21" arrives as "Barbie has seven rings, 21" | "A note can hop. Each neighbour only needs to see the next one." | [B] interior `avo-balcony` (`src/interiors/rooms.ts:71`) · game [P] |
| 4.3 Tue to Thu | **First Light** (learning game) · Qiao Lan's log · the crate in the cowork courtyard, then the bay | DELIVER antennas by scooter, hold Q to preview, release to plant; bring four places onto the Bay channel | the channel is up; a sticker | "Radio does not go through hills or houses. Go higher." · "One way out is no way out." (MG:137-138, MG:149) | [B] `src/mesh/index.ts:1-9` |
| 4.4 Wed | **Masthead node** (ship R6) · Qiao Lan · *Zarco's Drift* | HAUL the antenna up the mast; TIE the netting knot (SB:273) | the ship is on the channel | "Anything high with power can pass the note. The ship too." | [B] scene `src/world/expeditions/late.ts:113-116` · knot [P] |
| 4.5 Thu late | **Monte or Bust** · Qiao Lan · a pilot spot inside your own coverage | FLY one node up to the ridge by drone (MG:307); the drone is a device and you stay on the ground (C:111) | the ridge answers | "One high node replaces half a city." | [F 11-26] drones to the peaks (C:111) · second pass, L; until then one scene |
| 4.6 Fri | **Demo Day "Let the signal out"** · Qiao Lan · annex gallery, then one minute outdoors | the bank cut the cable "for efficiency" (DD:280); AIM a line of sight, WAIT for the cook's reply from the peak | today's headcount arrives fresh; barbecue; key ring to the W5 captain | "Only an answer proves the path. 'Somebody heard it' proves one hop." | [B] interior `signal-gallery` (`src/interiors/rooms.ts:65`), scene `pico-ruivo` (`src/world/expeditions/late.ts:514-517`) · puzzle [P] |
#### Learning game(s)
Existing [B]: "First Light", one hole with a guided first run (`src/mesh/index.ts:1-9`, `src/mesh/puzzles.data.ts:64-70`). Only this one hole exists and a test pins its coordinates (`src/mesh/puzzles.data.ts:5-8`), so further holes each need a survey: second pass. The scooter delivery run exists unwired (`src/minigames/delivery.ts:1-8`). Cannot fail hard: a broken link leaves a sign of at most three words (WG:279). Funny shortcut: LGTM places 14 nodes in one room and reports success (MG:303); Racoodni moves your node to a better place overnight (MG:312-313).
#### Who explains it
In the game Qiao Lan (sight lines, knots), Avó Lurdes (hops), Racoodni as the hint system. Expert: **felix-bot**, only through `src/mesh/rules.data.ts` [F 11-26] (C:111); he is credited in the notebook and is not an NPC (FR:76). Still owed: the range classes with their conditions, the hop limits and his word on the three design bets (MG:154-158).
#### Party mission and side quests
**Weed: "Slow rally"** [F 11-29] (C:86); the loop is [P]. Thursday night on the harbour flat's roof terrace (C:39), offered in the scene by an invented crew figure; "No thanks" is a line in the scene, not a popup; about 2 min; nothing flickers above 3 Hz and the effects can be switched off (RV:153-154). (1) RALLY: the table tennis game at half speed with ghost balls, same keys as always. It cannot be lost and nobody keeps score. What makes it funny is the crew overthinking aloud: "What if the ball is a packet. What if we are." (2) SNACKS: order from the chef over the mesh by picking one of two chains with A or D. The long chain delivers "Barbie has seven rings, 21" (MG:304); the short one delivers food. It ends when the crew's note gets through: "Food." Next morning the day card says you napped three hours; the snack cost the same sats, and the euro line on the receipt is higher (a display gag, rule 7; RV:151). Keepsake [P]: a goat sticker "Beatriz", after MG:307's roaming node "Beatriz" on a goat. Sober shortcut: say "No thanks" and referee the same rally at normal speed; the sticker is yours for the worst line call. Never blocks; no lesson stamp. Side [P]: **Found It** with Racoodni (MG:305) · Honeybadger's rum label, which returns in W5 (AN:40) · handpacker's seventeen minutes (AN:64) · billiards at the harbour bar (`src/missions/games.ts:266-331`; C:90) · ship **R7 Pimp My Ship** begins (SB:274).
#### Cameos
[P] Matt Oddell stands in the Old Town with one sourced line of his own (SP:210 names "Stay humble, stack sats"; link and date needed). Parked (question 7): the screenplay's gag "only ever seen pixelated", an invented gag about the person. Featured spot, the player's own act: "Back lanes", deliver one antenna through the Old Town without ending up in the grey gentleman's camera. It pays off the W1 photograph.
#### Antagonist beat and the red-thread tie
*EfficiencyNet*: one grey tower, "we hold the key for you", all green until Thursday's scheduled maintenance (MG:306). The cut cable on Friday (DD:280). One outage only: the blackout belongs to W5. Tie (C:16): a network nobody can switch off because nobody owns the middle.
#### Built today versus to build
| Piece | State | To do | Effort · files |
| --- | --- | --- | --- |
| First Light | [B], opens in W1 today | week gate; Qiao Lan as giver; `done` ends 4.3 (`src/mesh/index.ts:504`); delivery wired to the crate | S to M |
| Wind cliff, masthead, Pico Ruivo | [B] one-press scenes that open by week (`src/world/expeditions/view.ts:83`) | open by site id; rope and hoist as real actions; the knot | M |
| Balcony game, gallery puzzle | [B] interiors with captions | hop game; aim and wait for the reply | M each |
| Drone stage | maths [B] unwired (`src/mesh/coverage.ts:1-4`) | "Monte or Bust" | L, second pass |
| Weed mission | nothing | slow rally plus snack order | M · new `src/party/rally.ts` |
#### Open questions
The built W4 phone chain throws the bank phone into the harbour and hands out a phone with a real product name (`src/missions/games.ts:322`); none of it is in `CLAUDE.md`, so it is parked (question 9). MG:306 uses a Pablo placeholder (opt-in open, C:92).

## W5 · FIPS

#### Topic block and the one principle
FIPS, "Free Internetworking Peering System" (C:21). Fixed [F 11-26] (C:111): week 5 teaches FIPS through what it really does today (encrypted self-organising peering over IP, Ethernet, BLE, Tor); the game never shows FIPS running over LoRa or the balloons; the island mesh and the balloons carry Meshtastic/LoRa. Working principle [P], not final: *you reach a friend by who they are, not by where they sit* (MG:310, which demands "wording only from the live FIPS text"). As fact this plan holds only C:111's wording. Candidate picture (DD:281): a note to "Berth 7" reaches whoever is moored there now; a note to the ship reaches the ship. **Principle, picture, the transport sentence and every player line: input needed** from the cohort's FIPS explainer; the project text is read live again before anything is written (DD:284-285, FR:386-388).
#### Captain
Open. [P] Farmer or Salt Monster (SB:626).
#### Main quest chain
| # · day | Quest · giver · place | Verb: what the player does | Ends when | What you now understand | Tag |
| --- | --- | --- | --- | --- | --- |
| 5.1 Mon | **All hands** · the captain · Walk to Berth 7, barbecue on deck | SPRAY the deck hose at three buoys, a water fight (C:14) | three hits | none: fun | [B] phone game `src/missions/games.ts:333-390`; moved on deck, renamed "Deck hose", never labelled FIPS [P] |
| 5.2 Tue | **Reach the ship, not the berth** · Qiao Lan at the helm · harbour | draft picture, held until the FIPS input (MG:310, DD:281): the ship has moved; SEND the provision list to "Berth 7", then to the ship itself; in the picture over cable and Bluetooth, never over the radio net (C:111) | draft: the fisherman at berth 7 delivers 40 kg of limpets; the ship gets its list | input needed from the FIPS explainer | [P], nothing of it is built before the input |
| 5.3 Wed | **Bench Day** (learning game) · BitBlitBoi · the long table in the cowork | the lesson: a new first act "Same faces, other road" over a cable, then Bluetooth [P, input needed]. Then the 2.4 GHz box fails its gate (C:93; FR:99; never shown running, FR:54); played or skipped, it fails. **Held, question 4:** the built steps 2 to 5 and the claim card (FR:95-98, FR:100) show FIPS running over radio between two boards (FR:19, FR:53), against C:111; until Felix rules they are an optional extra off the main chain | the first act is done or skipped and the gate has failed | first act: input needed · gate: "Fast is not proven." | [B] `src/bench/index.ts:1-6` · first act [P] |
| 5.4 Wed late | **The parcel** · a parcel from China, sent by Rudi Ransom (C:93); in W5 no sender is named to the player (FR:285-286) · cowork | UNBOX a device that passes the test at once; nobody can read its firmware; Shadrach keeps a copy | the box goes into a drawer; the claim card does not change (FR:284) | "Working is not the same as trustworthy. Do we trust a box we cannot read?" | [F 11-26] (C:93) · [B] interior `parcel-bench` (`src/interiors/rooms.ts:86`) |
| 5.5 Thu | **Unplug the internet** (room) · the captain · annex | puzzles only after the input; the first pass uses the built `registry` and `unplug` interiors (`src/interiors/rooms.ts:80`, `:83`) | room solved | input needed | [F 11-22] (C:45) · [P] |
| 5.6 Fri | **Demo Day** · the captain · annex stage | the cohort pulls its own plug (an assumption, C:119); SHOW the solved room; one test balloon goes up as one raw radio message, never called FIPS (FR:56). No claim card and no radio question on stage until Felix rules (question 4) | the candle evening at Avó's (`avo-kitchen`, `src/interiors/rooms.ts:74`); the captain's key ring is handed to you (DD:286) | teach-back: input needed | [P] · [B] scene `test-balloon` (`src/world/expeditions/late.ts:422-425`) |
#### Learning game(s)
The lesson [P]: the new first act "Same faces, other road", in which the same two boards greet over a cable, then over Bluetooth. That is the week's learning game, in C:111's terms; what it may show is input needed. Existing [B]: Bench Day, seven steps; no step blocks, and the beanbag skips to the claim card filled by Shadrach (FR:102-104). Its radio steps and its claim card are held (question 4): the built bench shows FIPS running on 868 MHz "only between two boards on one table" (FR:53), against C:111. Until Felix rules, only the failing gate of C:93 is on the main chain, the rest of the bench is an optional extra, and Friday's stage asks nothing about radio. Funny shortcut [P]: LGTM reports "all running" and BitBlitBoi takes the report down again. To fix in any case: two strings label a "FIPS link" on radio lanes (`src/bench/lines.data.ts:285`, `:322`).
#### Who explains it
In the game BitBlitBoi runs the bench. Experts: **the FIPS explainer** (a role; no name in the repo) for the principle, the picture and the transport sentence. The sources disagree: C:111 and `src/mesh/stage4/rules.data.ts:129-130` say IP, Ethernet, BLE and Tor with radio "planned"; the README read on 2026-11-26 lists "UDP, TCP, Ethernet, Tor, Nym, and Bluetooth (BLE L2CAP)" and names no planned transport (FR:390-394). **felix-bot** for the bench facts in `src/mesh/bench.data.ts`, all still pending because two of his reports disagree (`src/mesh/bench.data.ts:7-9`). Qiao Lan never explains the parcel (C:51).
#### Party mission and side quests
**LSD: "Paper is paper"** [F 11-29] (C:86); the loop is [P]. Friday night after the candle, offered in the scene by an invented figure; about 3 min; calm, no dialogue; a reduced-effects switch; nothing above 3 Hz (RV:153-154). One mechanic: WALK the dark lane from Avó's house to the flat with W and LOOK at things by holding E. A euro price tag you look at melts into grey paper, a banknote too (display gags, rule 7); whatever you hold yourself keeps an orange light (RV:152). The joke: the parcel on the table is the one thing that shows nothing at all, and nobody comments. It ends at sunrise on the roof, with the cat on the solar node. Keepsake: a "sats only" price view in the HUD. Sober shortcut: "No thanks" gets Avó's tea and the same walk without effects, the same sunrise and the same keepsake. Nothing in it points at W6. Never blocks; no lesson stamp. Side [P]: the mesh thread, both second pass: **Office hours**, two nodes on the PR1 ridge by drone (MG:308), and **The seagull has root**, relay boats under the cliffs (MG:309; delivery by boat [F 11-26], C:111; `src/mesh/relay.ts:1-4`, `src/mesh/boats.ts:1-4` unwired) · the first long voyage with Qiao Lan at the helm · the rum label against the unreadable box (AN:40) · BitBlitBoi's blinking mushrooms (AN:125).
#### Cameos
[P] Max Kaiser: a poster at the harbour with his own sourced meme (SP:212 names the laser-eyes campaign; link and date needed). Blocktrainer-Roman stands at the quay of the boat quest with one sourced line of his own (SP:216). Parked (question 7): the screenplay's running gags "his laser eyes are the harbour beacon" and "turns every life jacket into a tutorial". The first makes a prop of the person, the second puts invented lines in his mouth.
#### Antagonist beat and the red-thread tie
The bank's offer: "Central Address Registry. Three to five business days." (DD:281), built as the `registry` room. The poster "2.6 Mbps!" against the strict gate (FR:21-22). Tie (C:16), draft [P], input needed from the FIPS explainer: reaching each other without asking an office for an address (DD:281 quotes the project README second-hand; FR holds no such sentence). The week's open question: "do we trust a box we cannot read?" (C:93).
#### Built today versus to build
| Piece | State | To do | Effort · files |
| --- | --- | --- | --- |
| Bench Day | [B], open from W1 | week gate; the two "FIPS link" strings; first act after the input; radio steps and claim card off the main chain until question 4 is answered | S, then M |
| Parcel | [B] room, open from Monday of W5 (doors filter by week, `src/interiors/doors.ts:63`) | open it only after Wednesday's failed gate (C:93) | S |
| "Reach the ship", room | [B] `registry` and `unplug` interiors with captions | game and puzzles after the input | M each · new `src/fips/claims.data.ts` |
| Deck hose, candle, test balloon, handover | [B] phone game and one-press scenes | quest steps; the balloon shows one message, no network | S to M |
| LSD mission | nothing | the lane walk | M · new `src/party/lane.ts` |
| Relay boats, ridge drone | maths [B] unwired | two mesh stages | L each, second pass |
#### Open questions
Is the unplugging on Demo Day confirmed (C:119)? May the bench show FIPS between two boards on one table (question 4)? Is the one-balloon puzzle of FR part B in or cut (FR:229-231)? C:21 says "a FIPS mesh across the whole island" while C:111 forbids showing it: one wording is needed. How does the parcel's origin show on the box (question 5)?

## W6 · secret finale (internal)

#### Topic block and the one principle
The finale [F 11-20, 11-26] (C:82, C:93). Principle [F 11-26]: *decrypt and verify, then trust* (C:93). Everyday picture: two slips of paper that must match to the last character. The network goes global on Meshtastic/LoRa, never as FIPS over the balloons (C:111); the player never flies (C:19).
#### Captain
The player [F 11-20] (C:93). The RPG turn [P]: on the first W6 page of the log the player ASSIGNS five crew members to five jobs. A bad match is a funny scene, never a fail.
#### Main quest chain
| # | Quest · giver · place | Verb: what the player does | Ends when | What you now understand | Tag |
| --- | --- | --- | --- | --- | --- |
| 6.1 Mon | **Your Walk** · you · waterfront | SEAL the week's orders, ASSIGN the crew, LEAD the Walk | the crew follows your trail | "Now they check my seal. A captain carries the list, not the ideas." | [B] outing `src/missions/bayOutings.ts:134-138` · assign [P] |
| 6.2 | **The key** · Rudi Ransom (his lines as built stay [F 11-29], C:57) · place and manner from Felix | he hands over the parcel key (C:93) | from Felix; placeholder [P]: the crew holds the key | none | [F 11-26] · the scene is Felix's (question 5) |
| 6.3 | **Check the box** (learning game) · you with Shadrach and BitBlitBoi · Shadrach's workbench | DECRYPT with the key; COMPARE the whole print with the copy Shadrach kept in W5; each crew member brings the check of their week | the data for the meeting lie open (C:93) | "Trust comes after the check, never before." | [B] phone game `src/missions/games.ts:392-434`, interior `firmware-workbench` (`src/interiors/rooms.ts:89`) |
| 6.4 | **The meeting** · you at the helm · *Zarco's Drift* to the meeting point | SAIL; the submarine surfaces | the submarine joins the vehicles (C:93) | "The box was a letter. We could read it because we checked it." | [P]; replaces the built jet ski (`src/world/expeditions/late.ts:390`), which C:19 does not list |
| 6.5 | **Count them** · you · the submarine's launch station | RELEASE orange balloons; each release needs two ground ends that both see it (MG:588-592): your nodes from W4 and W5. You stay on the vessel | the survey card zooms out past the island (MG:595-597) | "Every balloon is one more neighbour. Still no tower." | [F 11-20] (C:93) · maths [B] unwired, `src/mesh/stage4/flight.ts:1-6` |
| 6.6 Fri | **The captain's card** · you · cowork courtyard | TELL five exhibits, one per week (KB:62-73), each as running, not yet or predicted | the card is signed; the last barbecue; the key ring goes on the hook; the log's last page | the five stamps, read back | [P] |
#### Learning game(s)
Existing [B]: "Check the box", the parcel key and Shadrach's independent checksum (`src/missions/rules.ts:7`). It moves from the phone to the workbench and widens to a crew check [P]. Cannot fail hard: a wrong file shows where the two prints differ. Funny shortcut: LGTM "verifies" the box by reading its label; assign LGTM to every job and it reports success fourteen times. The release game is new and lives inside `src/mesh/stage4/` only (MG:572-576).
#### Who explains it
Nobody new: the crew teaches back, each with the check of their week [P]. Whether the player explains anything to Rudi is Felix's to say. felix-bot owns the balloon numbers (`src/mesh/stage4/rules.data.ts:1-6`). Felix owns Rudi's scenes: "Further details come from Felix; do not invent them" (C:93).
#### Party mission and side quests
No party mission. Side [P]: the quiet night on Pico do Arieiro (AN:145).
#### Cameos
[P] Peter McCormick (SP:215), only with his own story as he tells it. BTC Lessons at the workbench, only with a phrase he really uses: the screenplay's lines for him are written in his style (SP:208) and stay out.
#### Antagonist beat and the red-thread tie
The grey gentlemen's last offer, "the cable": one central uplink at a discount (SB:878). The crew declines; the branch stays dark. Tie [F 11-26] (C:16): money, maps and networks that no single power controls, now past the island.
#### Built today versus to build
Built [B]: the check game, the walk outing, one-press scenes. To build [P]: crew check and ASSIGN (M) · the meeting by ship (M) · the balloon station without a basket to board (`src/world/expeditions/waterfrontGames.ts:214-215`; C:19) (M) · the release game (L) · a real ending (M) · W6 titles hidden until reached: today the phone lists all six week titles (`src/missions/page.ts:59-64`) (S).
#### Open questions
The order: C:93 says Rudi hands over the key when he appears and that the meeting data are inside the box; SB:953-955 asks which comes first. This plan keeps the order of C:93's own sentence (key, check, meeting) as a placeholder [P] and writes no scene for 6.2. The wording "global FIPS network" (C:93) against C:111. Endings that are built or proposed and not in `CLAUDE.md` are parked (question 9).

## Quest log model

Goal [F 11-29] (C:80): the story goals and the weekly missions become one progression that feels like an RPG: one quest log, one current goal. Today there are two: the story director with ten objectives that ends in W1 free time [B] (`src/objectives/data.ts:81-212`), and six phone games behind one counter [B] (`src/missions/progress.ts:4`, `:28-35`; `src/missions/games.ts:436`). Everything below is [P].

- **One engine, new files.** A module `src/quests/`: `quests.data.ts` (every quest as data), `log.ts` (pure state), `store.ts`. New files merge cleanly while others edit `src/game.ts`. The director stays the engine for the active step: target, beacon, leash, beat (`src/objectives/logic.ts:26-37`).
- **A quest** = `id`, `week`, `day`, `kind` (`main`, `side` or `party`; ship repairs are side quests with a ship tag), `giver`, `steps` (each step is an objective as today), `endsOn` (a declared signal), `opens` (a room, scene or game id), `shortcut` (who does it for you and the logged line), `reward` (sats, collectible or ship part), `understand` (the log sentence), `requires`.
- **Stored state.** A new key `secsim.quests.v1` with `{ v, finished: string[], week, day }`. The old keys stay untouched (`secsim.story.v1`, `src/objectives/data.ts:17`; `secsim.weekly-missions.v1`, `src/missions/progress.ts:4`). Migration on load: the stored story id marks everything before it as finished; a weekly counter of n marks the Demo Day quests of weeks 1 to n as finished. Add "New game".
- **The main cursor is derived from the finished set, never stored.** Today `passed()` is the position in the array (`src/objectives/director.ts:209-210`, `:493-496`) and every start saves the active id (`:259`), so a side quest would overwrite the main one.
- **A calendar.** Week, day and one sleep step per day; none exists today (`src/wallet/index.ts:35`). Day gates as the unwired barbecue data already assumes (`src/barbecue/barbecue.data.ts:68-72`).
- **Completion moves from code to data.** Today `syncStory` polls other saves to end objectives (`src/game.ts:1011-1024`). Signals that exist: collectible owned, talk seen or skipped, mesh `done` (`src/mesh/index.ts:504`), courier `delivered` (`src/interiors/courier.ts:43`), a phone game's `finish`. New: "station used" and "scene finished".
- **The week turns in one place.** The weekly counter becomes a getter: the number of finished Demo Day quests. Its readers keep working: `chapter()` (`src/game.ts:442`), the talk gate (`src/game.ts:828`), the door filter (`src/interiors/doors.ts:63`). Doors also gate by quest, so the parcel room stays shut until Wednesday of W5.
- **One current goal.** The chip shows the current main step and who solves it for you. The player may pin one side quest instead; at most three side offers are open. Quests start at people in the world, not at a phone list. Leash lines pause inside rooms, scenes and side quests.
- **The logbook.** The phone's "Weekly missions" list (`src/missions/page.ts:54-65`) becomes the crew's logbook, kept by Qiao Lan (C:54): this week's main chain, open offers, and one stamped line per finished quest ("Got it", "Heard", "LGTM did it. Badly."). Nothing is erased: the log is the Timechain picture, "no eraser" (WG:210). The W6 title stays hidden until W6 (C:20, C:93). [P] beyond that: every later week shows as "W3 · ???", although C:20 names the topics of W1 to W5 openly (question 9). Today all six titles are listed.
- **The phone click-through is a cheat** [F 11-29] (C:79). "Play mission" and its `finish` (`src/missions/page.ts:73`, `:146-147`) move to a "Cheats" section of the game menu: finish the current quest, jump to week N, play any phone game, visit any room or scene. A cheated week gets a small parrot in the log.
- **Three seams to open first.** The talk engine is Mapsky's (`src/talks/index.ts:1-6`): a guest talk needs speaker and offer as data. Scenes open by week (`src/world/expeditions/view.ts:83`): they need an entry by site id and a done signal. Rooms need the "station used" signal.

## Inputs needed from participants

The felix-bot contract, generalised (rule 9): one claims file per block; the expert is credited in the Builder notebook and appears as a figure only with opt-in (C:130). All rows are [P] requests.

| Person or role | Topic | What exactly | Format |
| --- | --- | --- | --- |
| Gigi | W1, W2 | release of his lines (Walk, signed orders, roast); yes or correction on the four wall sentences and the W1 teach-back; the roast in his words, or a yes to ours | yes or edits per line on one line list; rows in `src/bitcoin/claims.data.ts` |
| A Nostr reviewer (to be named by Felix) | W2 | check of the five W2 log sentences and of KB cards N1 to N3 against the live NIPs; a better picture wherever "noticeboard" is wrong | rows in `src/nostr/claims.data.ts` with NIP, revision, date |
| A Blossom person (to be named) | W2 or W3 | whether Blossom is taught at all, in which week, and one everyday picture (5D:74 fetches the artifact "from Blossom", so W3 is the likely home) | one paragraph with source |
| The Napfather | W3 | the picture in his words; verdict on the four draft sentences and the three puzzles of DD:279; real napplets and shells the week may name; the player word for the shell; whether the order list may take a payment; which minigame ships first; figure or credit | `src/napplets/claims.data.ts`, each row `source: NIP-5D:<line>@<sha>, <date>`; a 20 min call |
| felix-bot | W4, W5 bench, W6 | range classes with conditions, hop limits, his word on the three design bets (MG:154-158); which of his two bench reports holds; balloon numbers | the existing `src/mesh/rules.data.ts`, `bench.data.ts`, `stage4/rules.data.ts`, by PR |
| The FIPS explainer (to be named) | W5 | principle and picture; the correct transport sentence; what the bench's first act may show; a check of the DD:281 puzzles | `src/fips/claims.data.ts` with README line, revision, date |
| Felix as FLX600 | W2 | "History of Maps" cut to about 8 slides; who speaks | slide list |
| Felix | W1 to W6 | captains W2, W3, W5; Rudi's W6 scene and his remaining notes (C:93); who offers weed and LSD | the answers below |
| Pablo | all weeks | opt-in and likeness (C:92) | yes or no |
| Each cameo person, via Felix | cameos | their own public line with a link; a yes, or removal | one row in `src/npc/cameos.data.ts` |
| Grok, the critic (C:87) | all weeks | play each week as a newcomer and mark every log sentence "got it" or "lost me" | one table per week |

## 2D art wanted from the graphics AI

More 2D images are wanted [F 11-29] (C:87). Type: Chakra Petch and Inter [F 11-27] (C:74). The icon pipeline exists [B] (`src/ui/icons.data.ts`). The list is [P].

- **Quest markers:** main, side, party, ship; a "has a quest for you" badge over a head; done; "solved for you" (the clanker stamp); cheated (the parrot).
- **Logbook:** the page frame; stamps "Got it", "Heard", "LGTM did it. Badly."; result stamps smooth, wobbly, glorious failure (DD:20); six week crests (seal stone, noticeboard, guest-room door, antenna on a roof, two hands, the sixth hidden behind "???"); the captain's hat badge and the key ring.
- **Verb icons for the goal chip:** ride, play, convince, listen, check, fetch, press, pin, carry, send, say no, queue, plant, haul, fly a drone, spray, unbox, fill, assign, sail, release.
- **Item art:** Franchovy's slip, coffee bag, crate with the delivery code, ticket 9999, fob, seal stone, pocket radio, sealed invitation, forged cancellation, the napkin, the pestle, the promoter's stick, a guest-box label with its print, the haircut receipt, antenna, netting knot, drone, goat sticker "Beatriz", rum label, Farmer's seed, the claim card with its three stickers (running, not yet, predicted; held, question 4), the parcel (no real brand, C:93; how its origin shows is question 5), the parcel key, the checksum slip, 21 balls.
- **Ship parts as upgrade cards:** pump, log, sailcloth, flag, galley grill, masthead node, water cannon.
- **Bank ephemera:** Bank Rules, GreyBoard, Grey App Store, EfficiencyNet, Central Address Registry, the "Scheduled maintenance" screen, the newsletter header, the "repossessed" tag.
- **Boards:** the Lido, Barreirinha and cowork noticeboards; the night board.
- **Cards:** one how-to illustration per learning game (C:46); day cards; collectible cards with a "build a real one" corner (C:48); a toast for sats.
- **Cameos and tourists:** cut-outs or name plates in one drawn style (question 7); tourist gag signs: cruise herd, towel on the sunbed, selfie stick (C:76).
- **Party missions:** three title cards and the reduced-effects versions of their overlays.
- **UI:** the map frame without a name (C:78); a Cheats icon.

## Build order

Rounds of about a day each; all [P]. The order follows what unblocks the most and which expert has delivered, not the calendar. An honest count is 15 rounds plus the second pass, not 12.

| Round | Content | Result |
| --- | --- | --- |
| 0 | No code: send the input requests (Napfather, FIPS explainer, Nostr reviewer, Gigi's release, cameo sources) | the longest pole starts first |
| 1 | `src/quests/`: schema, finished set, derived cursor, calendar, counter as a getter, migration; tests first | one progression in data |
| 2 | Logbook page, Cheats section, the hidden W6 title, doors gated by quest; the cut list of the appendix; week gates for First Light and Bench Day | the answers C:78-80 are in the game |
| 3 | W1 Monday: Walk, rabbit, barbecue, match at the barbecue, taxi from the rank | the decided Monday plays |
| 4 | W1 Tuesday to Friday: notices in the world, heist stops, levada stop, key ring, two notes | W1 is the reference week; playtest it with strangers |
| 5 | W2: talk gate, Lido ban at the boards, courier as quest, light room; the roast once released | W2 complete |
| 6 | Poncha mission; cameo data file with the first three cameos | first party mission, first cameos |
| 7 | Room decision after playing W1 and W2: one generic room engine (L, once) or light rooms (question 2) | no W3 or W5 room starts before this |
| 8 | W4: Qiao Lan's chain, rope and hoist, balcony game, gallery puzzle | W4 complete without the drone |
| 9 | Weed mission; ship repairs R1 to R4, the ship as level bar | second party mission; rewards visible in the world |
| 10 | W5: the failing gate and the parcel gate, deck hose, test balloon, handover; the first act, "Reach the ship" and the room once the FIPS input is in; the rest of the bench after question 4 | W5 playable |
| 11 | LSD mission | third party mission |
| 12 | W6: assign, crew check, the meeting by ship, release game, the ending | the campaign ends |
| 13 | W3, as soon as the Napfather has answered: three pictures, galley, the room, bail-in at the branch | all six weeks |
| 14+ | Second pass, one L item per round: drone stage, relay boats, the Lido ban in the world, further mesh holes, full rooms | depth |
| last | Art drop-in, how-to cards, English pass, playtest and cut pass | first full run |

## Open questions for Felix

1. **Gates and ship.** "First Light" waits for W4 and "Bench Day" for W5; today both open in W1. Yes? C:53 has the ship repaired "in the first weeks": does the repair end with R4 in W2, with R5 to R7 as optional upgrades through W5, or must all of it be done by W3?
2. **Friday rooms.** For W2, W3 and W5: light rooms from the existing interiors first, the full 20 min rooms after the playtest of W1 and W2? Or full rooms from the start?
3. **Captains** for W2, W3, W5: handpacker; BitBlitBoi or Honeybadger; Farmer or Salt Monster?
4. **FIPS.** May "Bench Day" show FIPS running on 868 MHz between two boards on one table (FR:53)? Until you answer, only the failing 2.4 GHz gate (C:93) is on the main chain and the claim card stays off Friday's stage. Is "pull the plug" on Demo Day of W5 confirmed? Which wording replaces "FIPS mesh across the island" and "global FIPS network", now that the carrier is Meshtastic/LoRa?
5. **Rudi and the parcel.** C:93 says "When Rudi Ransom appears in week 6 he hands over the key" and "The submarine arrives with" him, while the data for the meeting lie inside the box. Which comes first, and what is the scene? This plan writes none. How does "from China" show on the parcel (C:93: no real brand, the supply chain is the joke)? And: the meeting by ship, nobody boards a balloon, no sender named to the player in W5. Yes?
6. **Experts.** Who are the Napfather, the FIPS explainer, the Nostr reviewer and the Blossom person, may we write to them, and do they appear as figures or as notebook credits?
7. **Cameos.** Ask each person first, or ship and remove on request? Is Jack Doorsey in (a tech tycoon, C:130)? May a figure get an invented act or gag (seven bounces, sats for holding the door, the pixelated figure, the laser-eye beacon, the life-jacket tutorial), or only signs and their own sourced lines? Faces or name plates?
8. **Party missions.** The screenplay makes the poncha a mandatory Monday mission of W2; this plan makes it a side offer on Friday night. Main chain with a sober route that also completes it, or a pure side offer? Are the three loops right (never seal drunk, slow rally, paper is paper)? Who offers weed and LSD: an invented crew figure? Is an age mark of 16+ fine?
9. **Small rulings, in or out:** euro figures after W1 as display gags only, every purchase in sats (C:69); later weeks as "???" in the log; the key ring and a note from R. every Friday; Pablo's built "Not you. Yet."; the phone thrown into the harbour and its replacement, the bank's name "FIAT LUX", the jet ski, the screenplay's extra endings, the place of the dark-history sentence, "History of Maps" after the roast in W2.
10. **The 600 avatars, asked plainly.** The phone's portrait picker offers 30 avatars from 600.wtf and six of them sit as figures in the cowork (`docs/CHAPTER-ASSETS.md:27`, `:35`). Are they all characters you invented, or does any of them stand for a real person? A real person would have to say yes first (C:99).

## Appendix: cut and parked

**Cut, because `CLAUDE.md` says otherwise** [B → change]: "wepeace" on the player's map in three places (C:78) · the six weeks finished from the phone (C:79) · "how the room saved Mapsky" (C:84) · the balloon basket the player boards (`src/world/expeditions/waterfrontGames.ts:214-215`; C:19) · "The offshore balloon answers." in W4 (`src/world/expeditions/outcomes.ts:49`; C:93) · "FIPS link" on radio lanes (`src/bench/lines.data.ts:285`, `:322`; C:111) · German player text, for example `src/missions/page.ts:82` and `src/world/expeditions/waterfrontGames.ts:227` (C:124) · the W6 title readable on day one (C:20, C:93).

**Parked until Felix decides** [P]: everything in question 9 · the bench's radio steps and the claim card on stage (question 4) · a fourth sticker "running, unread" (FR:284: the claim card does not change) · a second blackout in W4 · any cameo line written "in the style of" a person · the cameo acts and gags named in question 7 · Jack Doorsey · the wallet-words lesson as a main quest of the mesh week (at most a side quest, without a real product name).
