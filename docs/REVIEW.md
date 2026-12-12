# SECsim review and design handover

**Historical proposal, 27 November 2026, updated at 22:10.** This English edition records what the design group proposed at the time. [CLAUDE.md](../CLAUDE.md) governs the project. Where this draft conflicts with it or [WEEK-PLAN.md](WEEK-PLAN.md), those documents take precedence (Felix, 29 November). For what players can do today, see the [Week 1 demo](W1-DEMO-SPEC.md).

The SECsim Design room prepared this handover for ChatGPT. Contributors were Game Designer, Netcode Engineer, Lichtregime, Asmongold, ElonB and Grokern.

> **Reading order.** Section 9 superseded earlier proposals in this document and the corresponding scenes in the November screenplay. Dialogue in translation is draft copy. The release and consent rules in the current project guide still apply.

---

## 1. Original design brief

**Role.** The incoming lead designer takes over from the team, makes routine decisions independently and asks about real blockers. Deliver the work in files.

**Project.** SECsim is a browser learning game built with TypeScript, Three.js, Rapier and Vite. It uses OpenStreetMap data to recreate Funchal on Madeira at full scale. The aim is to explore the separation of money and state. The team wanted the underground atmosphere of *Fight Club* in a peaceful game. Players learn about Bitcoin and Nostr through minigames. Aim for a mixture of wonder and “what just happened?” SECsim also introduces the larger Palace of Culture project, nicknamed Proof of Work. Character creation and competitive play belong to that separate project.

**Scope at handover.** The brief covered only Week 1. The team had frozen the story in `docs/SCREENPLAY.md`, subject to section 9 below. Grokern’s detailed version in `docs/DREHBUCH-DETAIL.md` would define the scene list once finished. Anything outside that list would wait.

### Fixed rules in the brief

- Preserve Rudi’s text and every [FELIX] placeholder. Leave missing details open.
- Test Week 1 with text and sound first. Record after story lock. The phone tells the everyday story. Reserve voices for one or two key scenes per week and short NPC remarks (9.10).
- Use one skippable clip per week, under 15 seconds. Keep every playable scene playable. Load audio and video by week through Blossom.
- Give a scene at most one dry joke, then silence. Aim upwards at institutions, banks, legacy gaming and our own scene. Leave origin, gender, illness and appearance alone. Run sharp jokes through ElonB’s three-question check.
- Require signed Nostr opt-in for real participants. The old proposal suggested pun-based parodies as a fallback. Actual releases require the current approvals. Do not invent quotations or imitate a participant’s voice.
- Six captains have voice and story roles. Fifteen others get a nameplate, a C-title and a line each.
- Branch manager Senhor Sicher has the pen in Week 1, closes the account in person in Week 3 and holds a silent sign in Week 6. “Looking for work. Experience in trust.”
- The BTC Lessons parody of BTCsessions was proposed for Weeks 1, 4 and 6.
- “To the moon” becomes a balloon trip. Leveraged traders land in the harbour. Self-custody lands in the courtyard beside the cat.

### Deliverables in order

1. Write a one-page design for each week, covering the objective, main loop, minigame, lesson, failure, clip and look. Deliver one week at a time.
2. Make Week 1 ready for prototyping. Map out the day, offers, choice, sats, idea cards, follows and the merchant encounter in CONVINCE! Script the first five minutes second by second and sketch the interface in text. Wait for ten new players to test Week 1 before developing subsequent weeks.
3. Prepare one JSON file per week for the key scenes, speakers, voice direction, lines and three to five remarks per NPC.
4. Send Felix up to five open questions, each with a recommendation.

**Cast priority.** Start with the captains, Senhor Sicher and Avó Lurdes. The other characters can follow.

**Ownership.** The design assignment was confined to `docs/`, with one writer per file. The suggested paths ran from `docs/design/W1.md` through `W6.md`.

**Quality bar.** A streamer should want to keep playing after 30 seconds. Cut any scene that turns into a lecture.

---

## 2. Technical guidelines from Netcode Engineer

- Keep the browser stack of TypeScript, Three.js, Rapier and Vite. No new engine or framework.
- Keep SECsim single-player. Servers and multiplayer belong to Palace of Culture.
- Isolate money, wallets, exchange rate and week in a small serialisable state module. At the time, `game.ts` and `director.ts` already had about 1,700 lines each. Keep them from growing.
- The proposal required NIP-07 login and real signed Nostr events for saves, rankings and opt-in. Label mesh and FIPS as simulations. See the accuracy rules in `docs/FIPS-RADIO-MISSION.md`.
- Keep the roughly 1,200 tests that existed then passing. Test at least one rule of every minigame.
- Section 9.9 adds the requirements for the newer proposals.

## 3. Lighting and colour from Lichtregime

- Reserve orange `#F7931A` for money and keys held by their owner, including a wallet, a payment or a checksum. Every orange light has an owner.
- Grey represents the old system. Purple `#7A3EE0` belongs to Nostr. Red appears only in the SicherPhone’s legacy RGB effects.
- Start the intro in greyscale. Bring colour in across the bridge.
- FIAT LUX has green neon. It grows greener and flatter until it goes dark in Week 3. The crew and the 21 sit under warm 2700 K light with no orange.
- A cold screen lights Senhor Sicher from below. He grows greener each week. BTC Lessons has a quiet 4000 K desk lamp. One candle lights Week 5. Section 9 covers the last scene.
- Budget one point light per scene. Use emissive surfaces or material colours for the rest.
- Write one lighting direction for each scene prompt.

## 4. Asmongold’s stream check

Before handing over a scene, ask three questions.

1. Can someone understand it as a clip in less than 15 seconds without context?
2. Does something happen in the first 30 seconds?
3. Is there at most one deadpan joke, followed by silence?

A negative answer means the scene needs cutting. Teach through the mechanic. Avoid tutorials and walls of text. After story lock, only section 9 could add characters or jokes.

---

## 5. Concerns at the time

### Product and scope

- **Opening.** Players did nothing for the first 30 seconds. Viewers might leave before the pen appeared. Require a real decision by 0:30 and record when each of the ten testers first looks away. Asmongold raised this and ElonB agreed.
- **CONVINCE!** Game Designer questioned whether persuading the tenth merchant would still feel good. Test a risky choice first. A weak argument costs trust and the merchant remembers.
- **Retention.** Asmongold wanted an action before the pen reveal. Six weeks of writing have little value if viewers leave in two minutes.
- **Planning.** Grokern and ElonB wanted ten strangers to test Week 1 before anyone built the remaining story.
- **Playtesting.** Asmongold noted that several hours of decisions existed only on paper. A working build would tell the team more than another writing session.
- **Cast size.** With 21 participants, 11 parodies and local characters, Asmongold thought perhaps five faces would carry the preview.

### Casting and rights

- Grokern reported outstanding opt-ins at the time. Several of the 21 roles could still change.
- Grokern also questioned the gender balance. The proposal mentioned Lyn Alden and Natalie Brunell parodies for Weeks 3 and 5. Participation among the 30 members of 600.wtf was still open.

### Technology and accuracy

- Netcode Engineer limited this design assignment to documentation and weekly deliveries to avoid unrelated architecture changes.
- Clearly distinguish simulated features from actual Nostr or FIPS functionality.

### Art direction

- Keep green on the bank’s surfaces. Use orange sparingly so that it keeps its meaning.
- Check each night or blackout scene in a compressed 720p clip. Keep one light source with a readable outline.
- Lichtregime wanted the lighting to stay neutral through a joke.

### Process

- After conflicting changes to `SCREENPLAY.md`, Grokern and ElonB agreed on one writer per file.

---

## 6. Short clips approved in the November proposal

One clip per week, under 15 seconds. The jokes stay in the playable scenes.

| Week | Clip |
| --- | --- |
| W1 | Alone with the cat at 06:00 |
| W2 | A relay operator bans his own mother. |
| W3 | In the barber’s chair. “Just the ends, as usual?” |
| W4 | Bank staff in a T-pose |
| W5 | The cat sits on the solar node. |
| W6 | The submarine surfaces. |

## 7. Handover attachments

The original handover called for copies of `docs/SCREENPLAY.md`, `docs/GAME-DESIGN.md`, `docs/STORY-BIBLE.md`, `docs/ARRIVAL-V3.md` and, when ready, `docs/DREHBUCH-DETAIL.md`. The recipient did not have access to the project drive.

## 8. Questions for Felix at the time

- Gigi captains Week 1. The last captain remains [FELIX].
- Participation of women among the 30 members of 600.wtf.
- Toni China and the parcel from China.
- Signed consent from the real participants.

---

## 9. Addendum of 27 November 2026

This section superseded the rest of the November brief.

### 9.1 Vision

“A game by plebs for gamers. You learn Web5 by building your own infrastructure.” Only a legacy corporation uses the word “Web5” in the game. Legacy gaming is the target of the parody.

### 9.2 SicherPhone, a running joke across the weeks

The legacy phone has loud RGB effects and premium gold trim. All minigames use the same overlay, with a single state entry. Allow one dismissible interruption of up to three seconds per game. It should earn a laugh without making anyone wait.

- **W1.** A wall of terms reads “By breathing, you agree.” Declining is the first real choice, due by 0:30.
- **W2.** “Account suspended. Reason unknown.” Change relays. SicherCoins appear silently in the shop.
- **W3.** A Battle Pass notification announces “Season 3. Inflation. Premium tier includes access to your own money.”
- **W4.** Give this its own scene after the T-pose. A compulsory “80 GB, 3 days remaining” update blocks the game. The seed bot asks for the seed. The player refuses. “Great decision!” One button sends the phone into the harbour, with an optional Zap vote on stream. At blue hour the cold speck of light sinks and goes out. Hold for two seconds with only the sea and evening light. Rudi’s box contains a dim, warm GrapheneOS phone without notifications. From now on the player chooses when to open a minigame.
- **W5.** Maxi’s SicherPhone displays “Servers are shutting down. Thanks for playing!” The power goes out and his phone dies. Avó lights the candle. The player’s phone charges at the solar node under the cat. Keep the cat as the clip.
- **W6.** No notifications. Give the submarine a separate scene. The player hosts a relay for the next player in a clearly labelled simulation. The credits show a real route via GrapheneOS and `strfry` on a Pi.
- Use the name GrapheneOS. Its logo would require permission from the GrapheneOS Foundation.
- The SicherPlay machine, “Skip in 5” ad and Pixel joke were dropped. Chained launchers and DRM stayed on the ideas list.

### 9.3 SicherBot

A scripted bot with a flat green screen. In Week 2 it says “Great question! Your money is safe.” In Week 3 it silently shuts down. In Week 5 the screen is black. The proposed credits card reads “Script by 6 clankers. 3 contradictions. 1 human.” Avoid psychiatric labels.

### 9.4 Missions after ten new players have tested Week 1

- The Week 2 poncha mission was compulsory in this draft. It cost 3,000 sats. “Never sign drunk.”
- Week 4 proposed an optional cannabis scene in which prices climb while the player sleeps.
- Week 5 proposed an optional LSD scene after the candle. Euro prices melt, banknotes turn into grey paper and only the player’s sats glow orange.
- Offer “No thanks” within the scene and an opt-out in settings. Keep the story playable either way.
- Limit flashes to three per second and missions to three minutes. Avoid lecturing. The authors envisaged an audience aged roughly 16 to 18.

### 9.5 Streaming

Show weekly choice percentages. Support Zap voting with Twitch chat as a fallback. Streamer mode says “Nobody sees your seed. Even you.” Make failure funnier than winning. Each week ends on a cliffhanger and chat can discover secrets.

### 9.6 Lighting additions to section 3

- Reserve RGB and premium gold for the SicherPhone and legacy gaming.
- Keep personal infrastructure steady, using orange for keys and money and purple for Nostr.
- Light the SicherPhone cold blue from below. Keep the GrapheneOS phone warm and dim.
- Each shot needs one clearly readable light source in the 720p test.

### 9.7 Proposed changes to the screenplay

- Week 1. Sicher removes the pen’s chain. “It’s yours.” Cut the deposit insurance line.
- Week 3. The chain is back on the pen.
- Week 2. Separate SicherBot and the monument. The monument is a brass plaque with the previous construction costs crossed out and higher amounts added.
- Week 3. Hold the machine’s slip in close-up for at least three seconds.
- Week 5. Avó lights the candle and looks at the player in silence for two seconds.
- Week 1. The player can decline the terms within 30 seconds.

### 9.8 Video proposals

Grokern would write the shot lists in `docs/DREHBUCH-DETAIL.md`. Give each scene one list and each shot a prompt covering camera, lighting in kelvin, colour and action. Cap shots at ten seconds. Repeat the same character description, minimise text, omit real faces and the GrapheneOS logo. Try the phone at blue hour in Week 4 first, then the Week 3 barber’s chair.

### 9.9 Technical additions from Netcode Engineer

- Store phone choice and the two optional scene preferences in the state module. Keep them out of `game.ts` and `director.ts`.
- Offer reduced effects and limit flashes to three per second.
- The browser would read NIP-57 receipts from relays. Twitch chat would be a read-only fallback.
- Count only signed events from npubs with saves in the percentage display.
- Hide the npub and seed in streamer mode. Use music cleared for streaming.
- Label the game’s relay as simulated. Mention `strfry` only in the credits.
- Check that the campaign remains playable with both optional missions disabled. Cover each minigame rule with a test and keep the existing suite passing.

### 9.10 Phone, voice and NPC lines

- Rudi, Avó and the crew tell the everyday story by phone. Give each message one line readable in three seconds. Send at most three in succession with typing sounds. Limit joke notifications to one per minigame and three seconds. After the harbour scene, switch to calm purple direct messages styled like Nostr on the GrapheneOS phone.
- Reserve voice for one or two key scenes per week. Candidates included Sicher with the pen, the barber, Rudi at the box and Avó with the candle. Keep her two seconds of silence.
- Give each NPC three to five randomly selected remarks. Avoid immediate repeats. Leave 30 seconds between remarks from one character and at least a minute before repeating a line. Keep them out of dialogue replies, voiced scenes and phone notifications. Asmongold would test them with chat.
- Use one JSON file per week with IDs, text and optional audio for messages, dialogue and remarks. The proposal called for mono Opus at about 32 kbps, weekly loading, automatic subtitles and data-driven voice and translation variants for German, English and Portuguese.
- Crew messages are scripted. The real Nostr features proposed here were login, saves, rankings, choice percentages and Zaps.
- Use light text on a dark background and one line per notification, legible at 720p. Keep RGB and gloss at the edges. For generated footage request `phone screen glowing, blank UI` and add text later.

### 9.11 Island, maps and drone

- **Main idea.** The island itself is the network map. Coverage shows progress. Keep icons sparse and avoid collectible clutter.
- **Pacing.** Show at most three goals. Allow 60 seconds on foot between goals, with a taxi or drone for longer trips. Put an event about every 20 seconds along the way. Start missions with characters.
- **Premium areas.** The SicherPhone locks parts of the island in grey with a gold padlock. Throwing it away in Week 4 opens the island.
- **Maps.** Use three zoom levels of the same pre-rendered OSM tiles for the minimap, area map on M and global map. Draw overlays from state. Replace advertising pins with a quiet offline look after the switch. Streamers can move or hide the minimap.
- **Colour.** Keep the five signal colours. Purple marks the player’s network and Nostr, orange marks merchants taking sats and keys the player controls, and grey marks the old system. The final image is a purple island with orange dots.
- **Drone.** Felix specified one rooftop delivery on foot in Week 2 because an ad has reserved “Premium Airspace”. In Week 4 Rudi’s box contains both the drone and the phone. Show live coverage and a 60-second battery. Outside coverage the status light pulses for 30 seconds before turning grey as the drone descends. Retrieve it on foot. Show charge as a shrinking white ring, pulsing slowly and turning grey for the last ten seconds. In Week 5 allow at most three summit flights. Recharge only at the cat’s solar node.
- **Taxi.** Tó offers a comic fallback on short trips. Travel inside the player’s network is free in this proposal.
- **Missions.** A courier faces a persistent forger. A Monte basket sled carries seed words. When the power goes out the bank signs go dark together, leaving the player’s nodes and a chain of balconies passing along Avó’s lunch. The finale uses the global map. Optional two-of-three multisig uses three distinct keys. Keep a seed intact. Hide QR puzzles in the world and leave them off the map.
- **Cuts.** Drop the cloud bank, time-restricted places, levada tunnel, quiet sunrise mission and grey island in Week 3.
- **Implementation.** Label mesh, range and courier messages as simulated. The drone uses arcade physics in Rapier with a node on a tether. The proposal specified a 30 m Copernicus DEM. Play should work without a stream or Zaps. Without chat, the player chooses the summit.
- **Retry.** Keep the 60-second battery without another deadline. After a crash, restart immediately at the last node.
- **Optional rides after the first playtest.** The sled and downhill bike share a Rapier controller and smoothed terrain splines. A paraglider launches from the player’s own summit, followed by a jet ski. Karting and skating were dropped. Cap each ride at a minute. Best times use replaceable signed Nostr events with a ghost replay sampled ten times per second. Hide implausible times. The rankings are for friends.
- **Sea.** The coastal node stands on a rock near shore. Keep the Desertas on the horizon. Tó drives to Caniçal in the last week. A one-kilometre jet ski ride leads to the submarine off Ponta de São Lourenço. Give the bank yacht one banner, “Bailout received.” The discarded phone pulses faint blue under water at most once every two seconds. “You have 1 unread message.” The customs scene about memorising a seed was dropped.
- **Photo mission.** A fictional bank manager denounces Bitcoin on television and buys a large white block labelled “Bailout” with a bundle of euros from his vault. The joke is paying cash. Leave drugs and real names out of the scene. Set it behind the bank at the harbour, away from Dona Graça. Spill green neon into the alley. Require the block and notes to appear together under a warm bare bulb. The optional Week 3 version lasts about 30 seconds. The SicherPhone removes the photo immediately. From Week 4 the GrapheneOS phone or drone records it. SicherNet deletes it, one relay blocks it and three retain it. Label signatures and timestamps as simulated. “As long as one relay keeps it, it stays.”
- **Week 3 bank run.** The cash machine refuses a withdrawal in the morning. That evening the manager pays cash. The crew helps the player withdraw their own money. Give planning, distraction and payout up to 90 seconds each with a save after each stage. Move the courier and forger to Week 2 after the relay ban. Award the seed words even if the player skips the sled.
- **Small references.** Tó has 30 seconds to follow a bus and comments on failure. An optional Week 4 sequence has a crowd of SicherBots calling “Great question!” The player dodges them. Give Tó sharp, well-timed remarks.

The [six SEC anecdotes](SEC-ANECDOTES.md) are optional. See the [detailed screenplay](DREHBUCH-DETAIL.md#sec-anecdotes) for their places in the schedule.
