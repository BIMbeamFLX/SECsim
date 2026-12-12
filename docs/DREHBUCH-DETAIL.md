# SECsim – Detailed screenplay, shot by shot (DREHBUCH-DETAIL)

CLAUDE.md is the only authority. This document is a proposal by another AI; where it differs from CLAUDE.md or docs/WEEK-PLAN.md, those win (Felix, 2026-11-29).

**Draft, 27 November 2026.** Written by Grokern, the sole author of this file as confirmed by ElonB.
**Sources** include `docs/SCREENPLAY.md` (the frozen story), `STORY-BIBLE.md`, `GAME-DESIGN.md`, `DESIGN-GUIDE.md` and the change list from the “SECsim Design” room. Leave `SCREENPLAY.md` and `REVIEW.md` untouched. Where this file departs from the screenplay, follow this file.
**Purpose.** Felix renders the best scenes with Grok Imagine Video. Each shot includes a ready-to-paste English prompt.

**Tags** · **[FELIX]** Felix decides · **[OPEN ElonB]** pending product decision · **[Asmon]** chat or stream test by Asmongold · **[Proposal]** Grokern’s addition, awaiting approval · **[EN at lock]** joke approved in German, English wording to be finalised at lock · **[LIGHTING Lichtregime]** space for Lichtregime’s final lighting block.

### Changes that take precedence over `SCREENPLAY.md`
1. **W1, pen.** Senhor Sicher snips the chain and says “It’s yours.” Cut the deposit insurance line. In W3 the pen is back on its chain at the counter.
2. **W2.** Give SicherBot and the inflation monument separate scenes. The brass plaque reads “Construction cost €2 million”. Cross that out for €4 million, then €9 million on a fresh sticky note. No spoken lines.
3. **W3.** Hold a tight close-up of the machine slip for at least 3 s. It reads “Thank you for your donation to stability.”
4. **W5.** Avó lights the candle and looks at the player in silence for 2 s. Show the Maxi, then cut. Keep the cat and SicherBot’s black screen in the background without a separate beat.
5. **W1, hard rule.** The player’s first real choice, rejecting the wall of terms and conditions, comes by 0:30 at the latest.
6. **SicherPhone thread** (ElonB, final) · W1 wall of terms · W2 account ban (“Account suspended. Reason: ✨”) and relay switch. SicherCoins appear only as a silent shop gag. Cut the “Skip in 5” ad · W3 battle pass notification mid-minigame · W4 forced update, then a separate four-shot throw scene at blue hour after the T-pose scene · W5 server shutdown on the Maxi’s SicherPhone · W6 no notifications, a separate submarine scene and the relay finale. Allow at most one interruption per minigame, always dismissible, always a joke, never a wait longer than 3 s.
7. **Missions.** Build these only after the W1 test. Poncha in W2 is mandatory. Smoking weed in W4 and LSD after the candle in W5 are optional. Offer “No thanks” in the scene without a pop-up. Let players disable effects. Nothing flashes more than three times per second.
8. **Clip list unchanged** · W1 cat at 06:00 · W2 relay operator bans his mother · W3 barber’s chair · W4 bankers in T-pose · W5 cat on the solar node (the candle is a visual rhyme, no separate clip) · W6 submarine surfaces.
9. **Vision.** “A game by plebs for gamers. You understand Web5 by building your own infrastructure.” Legacy screams in RGB. Your own infrastructure glows quietly.
10. **Voice** (Felix’s correction). The phone narrates everyday events in text. Use recorded voices only in one or two key scenes each week (section C). Each NPC has three to five short barks (section D). Store the lines in JSON by week.
11. **Final decisions** (ElonB, 27 November 2026, 22:14) · The W4 T-pose stays in moonlight. Hard cut to the throw at blue hour the next evening · Only the SicherPhone gets Cold Blue until the throw. The GrapheneOS phone gets “dim warm screen, low brightness, no notifications” · The barber’s neon dies only in the last shot · Rudi at the box says “Hold what you hold.” · From W2, SicherBot is a silent greyed-out icon on the SicherPhone and sinks with it in W4 · The W2 relay operator gets text barks only · Avó is completely silent before and during her 2 s look · For the throw, hold a Zap vote first. The player presses the button. If chat votes to keep the phone, one last ad arrives and the phone goes overboard anyway. Without a stream, the player still throws it.

### Open questions
- **[Asmon]** The barks in section D remain drafts until Asmongold reviews them. They have been posted in chat.
- **[RESOLVED]** Only the Grey Gentleman gets “Thank you for your time.” (Asmongold)
- **[OPEN Lichtregime]** The SicherPhone has RGB strips. Switch them off for the throw so the screen is the only light source (“RGB strips dark” in the prompt).
- **[FELIX]** Rudi’s appearance and voice, the look of the box, the W6 captain, the timing of the pen and BTC Lessons scenes, and the location of the W4 weed mission.
- **[FELIX]** The cat and player have no established appearance. The proposals here keep them consistent across clips.

---

## A. Video style guide

### A1. Grok Imagine rules for every prompt
- **One action per shot, 6–10 s.** Grok Imagine Video 1.5 supports up to 15 s. Short shots are more stable and fit the “clip under 15 s” rule.
- **Every prompt block** includes Setting, Characters, Camera, Action, Light (Kelvin, permitted glow colours, one key light), Duration and Style. Copy the descriptions of characters, phones and locations **word for word** from table A2 to keep faces and props consistent between clips.
- **Use invented parody characters only.** No real faces, GrapheneOS logo, branding or AI-generated FIAT LUX lettering.
- **Use on-screen text only when the text is the joke. Add it in post.** AI video mangles lettering. Ask for a “blank screen”, “blank plaque” or “blank slip” and overlay the wording in the edit.
- **Lighting.** Use exactly one clearly readable light source per shot that survives compression at 720p. Reserve orange (`#F7931A`) for visible sats or keys held by their owner and violet (`#7A3EE0`) for Nostr. From W1 through W3 the bank lighting gets greener and flatter until it goes out. Nothing flashes more than three times per second.
- **Sound.** Grok generates sound too. Lay in audio for jokes and silence in post (see the featured scenes in B). Reserve spoken lines for the voice scenes in section C.
- **Workflow.** Make a still keyframe with Grok Imagine Image, then animate it with Image-to-Video. Give each recurring character a reference sheet and pass it as a Reference Image. Video 1.5 accepts up to 14 reference images plus the first and last frames.

### A2. Fixed descriptions to copy verbatim into every prompt
| Subject | Prompt text (English, verbatim) | Note |
|---|---|---|
| Player | the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible | Never show the face. Appearance [FELIX], proposal here |
| Player, first-person | first-person view of the player's own hands in plain grey hoodie sleeves |  |
| SicherPhone | a chunky gold-plated smartphone with rainbow RGB light strips along its edges | Legacy screams in RGB and gold |
| GrapheneOS phone | a plain matte black smartphone, no logo, no branding | Call it “GrapheneOS” in the game. Positive portrayal, no logo |
| Senhor Sicher | Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile | Branch manager, the face of the opposition |
| SicherBot | SicherBot, a flat green rectangular screen on the bank counter showing a simple smiling face icon | The only perfectly smooth voice |
| Avó Lurdes | Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes |  |
| Cat | a scruffy grey tabby cat with one torn ear | [Proposal], appearance undecided |
| Maxi | the Maxi, an invented young man in a black t-shirt with a cartoon moon print, cap backwards, over-eager grin | Also carries a SicherPhone in W5. No orange on his body |
| Relay operator | the relay operator, an invented pale night-owl man in his thirties, faded black hoodie, headphones around his neck, dark circles under his eyes |  |
| Relay operator’s mother | his mother, an invented cheerful elderly woman in a floral blouse and reading glasses |  |
| Rudi | Rudi, a figure in total silhouette, face never shown | Appearance [FELIX]. Silhouette until then |
| Dona Graça | Dona Graça, an invented warm middle-aged kiosk owner, dark curly hair, flowered apron |  |
| Grey Gentleman | a grey gentleman, an invented bank official in a grey suit and grey hat, expressionless |  |
| Harbour | the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water | Location of the throw |
| Bank | the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter | Blank sign. Add “FIAT LUX” in post |
| Cowork | the cowork courtyard in Funchal: whitewashed walls, a table tennis table, a cork notice board, potted banana plants |  |
| Lido | the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier |  |
| Rudi’s box | a small weathered wooden box with a rope handle | Appearance [FELIX], placeholder |

### A3. Locations
- **Câmara de Lobos harbour.** Fishing boats, stone quay and harbour basin. The SicherPhone goes into the water here in W4.
- **FIAT LUX.** Marble, neon tubes and a green sign. The light becomes greener and flatter from W1 to W3, goes out in W3 and stays dark in W6.
- **Lido.** Sea pools, pier and surf. Table tennis, ban and night board.
- **Cowork.** Courtyard with table tennis, board, router with cat and later the solar node.
- **Old Town / Avó’s balcony.** Narrow lane, laundry, balconies side by side.

### A4. Lighting and colour (Lichtregime’s principles)
| Subject | Colour / Kelvin | When it may glow |
|---|---|---|
| Your own money and keys | Orange `#F7931A` | Only when visible in frame |
| Bank, euros, SicherBot | Flat green, neon ~5000–6500 K, shadowless | W1–W3, then off |
| SicherPhone | Cold blue screen, RGB strips | Never alongside a second key light |
| GrapheneOS phone | Dim, warm, no notifications | |
| Crew, the 21 | Warm 2700 K, no orange | |
| Nostr | Violet `#7A3EE0` | Nostr elements only |
| BTC Lessons tutorial cameo | 4000 K desk lamp | |

### A5. Camera language
- **Player.** First-person for choices (hands, phone), over the shoulder for locations. Never show the face.
- **Bank.** Symmetrical, head-on, static, looking slightly up at Senhor Sicher.
- **Crew and personal infrastructure.** Handheld, close, with gentle breathing motion.
- **Jokes.** Static wide shot or insert, deadpan. Hold for 1–2 s after the punchline. Nobody on screen laughs.
- **Editing.** Hard cuts. Dissolve only on the transition from cold to warm.

---

## B. Weeks W1–W6, shot by shot

Each shot lists **number · duration · framing**, then action, lighting, sound and dialogue. The English prompt follows.
Scenes with no fixed content (**[FELIX]**) have only a placeholder shot.

### W1 · Maps: Keys and Lightning
Mood · Out of the grey and into the sun. Quiet and a little strange. Clip · Alone with the cat at 06:00. Voice scene · Senhor Sicher, “It’s yours.”

#### W1-S0 · Arrival, wall of terms and conditions (0:00–0:30, hard rule)
[LIGHTING Lichtregime] · Proposal · Pale midday light in the Atlantic haze, ~6000 K. Only the SicherPhone glows in frame.

**W1-S0-1 · 7 s · First-person close-up** – The SicherPhone boots up in the player’s hand with an RGB fanfare. The screen and RGB strips provide all the light. A loud startup jingle plays over the sound of suitcase wheels. No dialogue.
```
Setting: an airport forecourt in Madeira at midday, hazy Atlantic light.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges.
Camera: first-person, close, slight handheld.
Action: the phone boots up with a loud flashing rainbow animation, its RGB strips pulsing slowly.
Light: the phone's RGB glow is the only bright source; hazy flat daylight ~6000K in the background; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W1-S0-2 · 8 s · Screen insert** – An endless wall of terms scrolls past. Add “By breathing, you agree.” in post [EN at lock]. Two buttons appear, a huge gold Accept and a tiny Decline. Scrolling sounds and hold music. The player taps Decline, making the first choice by 0:30.
```
Setting: close-up of a smartphone screen.
Characters: a chunky gold-plated smartphone with rainbow RGB light strips along its edges, first-person view of the player's own hands in plain grey hoodie sleeves.
Camera: extreme close-up on the screen, static.
Action: an endless wall of tiny blank grey legal text scrolls up; a huge glossy gold button and a tiny grey button appear; a thumb presses the tiny grey button.
Light: the screen is the only bright source, cold and flat; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Blank text lines only, text is added in post.
```

#### W1-S1 · Dona Graça’s kiosk
[LIGHTING Lichtregime] · Proposal · Pale, hazy midday light, ~6000 K. Graça’s phone is the only orange.

**W1-S1-1 · 8 s · Medium shot** – Graça holds out a grey receipt. Add “Abroad fee 2.75 € · Fee for the fee 0.21 € · Thank you for your time.” in post. A dry beep from the card reader. GRAÇA’s text bark appears as a subtitle in the game. “Euros, they print. These, nobody prints. Not even me.”
```
Setting: a small airport kiosk in Madeira, hazy midday.
Characters: Dona Graça, an invented warm middle-aged kiosk owner, dark curly hair, flowered apron, the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible.
Camera: medium shot over the player's shoulder, static.
Action: Dona Graça hands over a long grey paper receipt with a faint amused smile.
Light: hazy flat daylight ~6000K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Receipt is blank, text added in post.
```
**W1-S1-2 · 6 s · Insert** – She points her phone at yours. Ping, +100,000 sats. Her screen glows orange as the sats appear.
```
Setting: kiosk counter, hazy midday.
Characters: Dona Graça's hand holding a simple phone, first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges.
Camera: close insert, the two phones meet.
Action: she taps her phone towards the player's phone; her screen glows a soft warm orange.
Light: the orange screen glow is the only bright source (sats in frame); flat daylight fill ~6000K.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W1-S1b · The pen at the bank counter (voice scene) · Timing [FELIX]
[LIGHTING Lichtregime] · Proposal · Flat green neon, ~6000 K. Look up at Senhor Sicher in the cold light of his headset.

**W1-S1b-1 · 7 s · Head-on, slight low angle** – Senhor Sicher stands behind the marble counter. A pen is chained to it. The sign behind him is a background joke with no separate beat. Add “Your money is safe with us. From you.” in post [EN at lock]. Neon hum.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile, behind the counter; a cheap ballpoint pen on a short metal chain fixed to the counter.
Camera: frontal, symmetrical, slightly low angle, static.
Action: Senhor Sicher smiles politely at camera and slides the chained pen forward.
Light: flat green neon ~6000K as the only source, shadowless; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W1-S1b-2 · 8 s · Close-up** – He snips the chain with small pliers and offers the pen. SICHER (voice) “It’s yours.” [EN at lock] Then silence.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile.
Camera: close-up on his hands and smile, static.
Action: he snips the pen's chain with small pliers and holds the pen out towards camera, then stays perfectly still.
Light: flat green neon ~6000K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W1-S2 · Taxi rank, Lido, white rabbit
[LIGHTING Lichtregime] · Proposal · First full sunlight, ~5500 K, hard short shadows. In the dark tunnel, the exit is the only light source.

**W1-S2-1 · 8 s · Medium wide** – At the end of CONVINCE! Senhor Tó nods beside the taxi. Wind rushes past. TÓ gets a text bark.
```
Setting: a taxi rank in Funchal, hard midday sun.
Characters: an invented grumpy older taxi driver with a grey moustache leaning on a yellow taxi, the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible.
Camera: medium wide, static, over the player's shoulder.
Action: the driver crosses his arms, hesitates, then gives one reluctant nod.
Light: hard sun ~5500K as the only source, short shadows; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W1-S2-2 · 8 s · Wide shot, tunnel** – A white rabbit hops into a tunnel. The cohort follows on e-scooters. The scooters hum. GIGI’s proposed bark “GM.” requires opt-in. Otherwise use an invented character.
```
Setting: a road tunnel entrance on a cliff coast road in Madeira.
Characters: a white rabbit; a group of invented young people on e-scooters.
Camera: wide, static, from the tunnel side.
Action: the white rabbit hops into the dark tunnel, the scooter group follows it in.
Light: the bright tunnel exit far ahead is the only light source, the tunnel is dark; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W1-S3 · Tuesday 06:00, alone with the cat (W1 CLIP)
[LIGHTING Lichtregime] · Proposal · Blue hour, ~8000 K. Only the note on the board gets warm light. No music.

**W1-S3-1 · 8 s · Static wide shot** – Empty courtyard, table tennis table. The player stands alone. The cat sits on the table. Add “Mandatory table tennis at 06:00” to the note in post. Silence except for a ball rolling to a stop.
```
Setting: the cowork courtyard in Funchal: whitewashed walls, a table tennis table, a cork notice board, potted banana plants, empty, at dawn.
Characters: the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, standing alone holding a table tennis paddle; a scruffy grey tabby cat with one torn ear, sitting on the table.
Camera: wide, static, symmetrical.
Action: a single table tennis ball rolls slowly across the table and drops; nobody moves.
Light: cold blue dawn ~8000K ambient; a small warm spot on a paper note on the notice board is the only bright source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W1-S3-2 · 6 s · Close-up** – The cat yawns. Cut.
```
Setting: the cowork courtyard in Funchal: whitewashed walls, a table tennis table, a cork notice board, potted banana plants, empty, at dawn.
Characters: a scruffy grey tabby cat with one torn ear, on the table tennis table.
Camera: close-up, static.
Action: the cat yawns slowly, then looks at camera.
Light: cold blue dawn ~8000K, one soft source from the sky; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W1-S4 · Friday, “Scheduled maintenance” scare and “Proof of Coffee” Demo Day
[LIGHTING Lichtregime] · Proposal · Flat, shadowless fluorescent green, ~6500 K. The coffee machine provides the only warm light (2700 K).

**W1-S4-1 · 8 s · Wide shot** – Every phone turns flat green. Add “Scheduled maintenance. Thank you for your time.” in post. Neon hum.
```
Setting: the cowork interior, desks and laptops.
Characters: several invented crew members holding phones.
Camera: wide, static.
Action: every phone screen in the room turns flat fluorescent green at the same moment; everyone freezes and looks down.
Light: flat fluorescent green ~6500K from all screens acting as one source, shadowless; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W1-S4-2 · 7 s · Close-up** – The coffee machine keeps gurgling, warm, accepting sats on its orange display. GREY GENTLEMAN (bark) “Coupon refused. Not in the book.”
```
Setting: a cowork coffee corner.
Characters: an espresso machine; first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark.
Camera: close-up, slow push-in.
Action: the espresso machine keeps brewing; a small payment glow on the phone pulses once in orange.
Light: the warm 2700K lamp above the machine is the only source; orange only on the phone screen (sats in frame).
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
Note · The player still carries the SicherPhone in W1 and pays in sats through the wallet app.

#### W1-S5 · Friday night, Daily Digest, Rudi
[LIGHTING Lichtregime] · Proposal · One warm 2700 K lamp, dark window, sea.

**W1-S5-1 · 8 s · First-person** – In bed, the player reads the Digest on the phone. Add “Your card: 2,281.04 €. From Monday it buys 5 % fewer sats.” in post. Two Rudi messages appear. One gets a glowing orange seal, the other stays grey. RUDI (text only in W1) “They took a slice. Not a fee. A habit. Hold what you hold.” Only the sound of surf.
```
Setting: a small rented bedroom at night, dark window with the sea outside.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark.
Camera: first-person, close, still.
Action: two identical blank message bubbles appear; one gets a soft warm orange seal glow, the other stays grey.
Light: one warm 2700K bedside lamp as the main source; orange only on the valid seal (key in frame).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Message text added in post.
```

#### W1 · Levada minigame (≤ 60 s), BTC Lessons cameo (timing [FELIX])
Play these in the game without video shots. At the Levada, green forest shade and water that glitters when it flows. BTC Lessons appears under a 4000 K desk lamp with just the line “…and never photograph it.” The W1 SicherPhone interruption is the wall of terms before the minigame.

---

**W1 Wednesday.** Gigi is captain. The whole cohort attends the pitch. Pablo handles the press. Jin sets out the copy of the crew book.

### W2 · Maps: Nostr
Mood · The grey seeps back in, but your name stays yours. Clip · The relay operator bans his mother. No voice scene. The relay operator has text barks only.

#### W2-S1 · Barreirinha, poncha (required mission)
[LIGHTING Lichtregime] · Proposal · Morning sun on red roofs, ~5000 K. A hint of green on the euro line, orange on the sats line.

**W2-S1-1 · 8 s · Medium shot** – The waiter refills the poncha. Nobody speaks. Add the Digest in post. “Poncha: 3,000 sats, same as last week. On your card: €3.16 instead of €3.00.” Glasses clink.
```
Setting: a small bar terrace in Funchal's Barreirinha, red tile roofs, morning.
Characters: an invented waiter in a white shirt; the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible at a table.
Camera: medium, static.
Action: the waiter silently refills a small glass of amber poncha and walks away.
Light: morning sun ~5000K as the only source; no orange except a faint glow on the player's phone screen if sats are shown.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W2-S1b · SicherBot at the counter (separate scene)
[LIGHTING Lichtregime] · Proposal · SicherBot green is flatter than in W1, ~6500 K, the only source.

**W2-S1b-1 · 8 s · Head-on** – The player asks three times using a text choice, for instance where to find the toilet. SicherBot gives the same answer every time. SICHERBOT (perfectly smooth) “Great question! Your money is safe.” Then silence. From here on, SicherBot is a silent greyed-out icon on the SicherPhone, with no separate beat. It sinks with the phone in W4.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, greener and flatter than before.
Characters: SicherBot, a flat green rectangular screen on the bank counter showing a simple smiling face icon.
Camera: frontal, symmetrical, static, screen centred.
Action: the smiling face icon blinks once in exactly the same way three times in a row.
Light: the flat green screen ~6500K is the only source, shadowless; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W2-S1c · The inflation monument (separate scene, no spoken lines)
[LIGHTING Lichtregime] · Proposal · Grey midday light, ~6000 K. No shine on the brass.

**W2-S1c-1 · 8 s · Medium wide** – A Grey Gentleman silently pulls the cloth off a small monument. One person applauds politely. Wind.
```
Setting: a small paved square in Funchal, overcast midday.
Characters: a grey gentleman, an invented bank official in a grey suit and grey hat, expressionless.
Camera: medium wide, static, frontal.
Action: the grey gentleman pulls a grey cloth off a small stone monument with a brass plaque, then stands still.
Light: flat overcast daylight ~6000K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W2-S1c-2 · 8 s · Insert, brass plaque** – In post, add “Construction cost €2 million”, cross it out for €4 million, then put €9 million on a fresh sticky note. No words spoken. [EN at lock]
```
Setting: close-up of a brass plaque on a stone monument.
Characters: none.
Camera: extreme close-up, very slow push-in.
Action: a fresh yellow sticky note is slapped onto the plaque by a gloved hand, covering older crossed-out lines.
Light: flat overcast daylight ~6000K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Plaque and note are blank, numbers added in post.
```

#### W2-S2 · Cowork, Mapsky’s talk, the cloud dies
[LIGHTING Lichtregime] · Proposal · Projector beam in half-light, then a lone standby LED, then warm laptop screens at 2700 K.

**W2-S2-1 · 8 s · Wide shot** – The projector goes out. One standby LED remains (“the cloud”). Laptop screens light up one by one with a warm glow. MAPSKY (bark) “Nu. Who has a copy? Davai.” [Proposal]
```
Setting: the cowork interior, dim, an audience on chairs.
Characters: invented crew members with laptops.
Camera: wide, static, from the back of the room.
Action: the projector beam dies, leaving one tiny standby LED; then laptops open one by one with a warm glow.
Light: first the single standby LED, then warm 2700K laptop screens; one source at a time; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

After the talk, Mapsky insists on signing every pin himself. Gigi removes him from the group. The map stays open on Shadrach’s laptop.

#### W2-S3 · Lido, table tennis, the ban (W2 CLIP)
See featured scene #3 in section E for all four shots.

#### W2-S4 · Thursday night, Lido board
[LIGHTING Lichtregime] · Proposal · One pier lamp at 2700 K, moonlight. Rudi’s message is the only warm screen.

**W2-S4-1 · 8 s · Medium shot** – The player enters a relay (violet accent for Nostr). RUDI (text) “THEY printed again. The coffee costs more and they will call it weather. A package is already on the water.” The faint rattle of a printer.
```
Setting: the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier, at night, the pier with one lamp.
Characters: the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark.
Camera: medium over the shoulder, static.
Action: the player types; a small violet dot appears on the phone screen and stays.
Light: one warm 2700K pier lamp as the main source, moonlight on the Atlantic; violet only on the screen dot (Nostr).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W2-S5 · Friday, “Pneumatic Post” Demo Day
[LIGHTING Lichtregime] · Proposal · Bank green on the projector indoors. Outside, glowing embers on the grill and the last evening light.

**W2-S5-1 · 7 s · Insert** – Racoodni’s bin overflows. BRAINORB (bark) “He ate the invitation.”
```
Setting: a backyard behind the cowork at dusk.
Characters: a raccoon half inside an overflowing trash bin.
Camera: close, static.
Action: the raccoon pulls a small paper capsule out of the bin and chews on it.
Light: warm grill embers 2700K as the only source; no orange glow beyond the embers.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W2 · Lido ban minigame and SicherPhone
The SicherPhone interruption lasts up to 3 s and can be dismissed. The grey SicherBot icon sits silently on the home screen. Halfway through the water fight, “Account suspended. Reason: ✨” [EN at lock] appears. Enter another relay and keep playing. **SicherCoins** appear as a silent visual gag in the Grey Shop. Each week the same shelf offers fewer coins for €10. No notification or dialogue.

---

### W3 · Bail-in
Mood · The floor drops out from under you. Clip · The barber’s chair. Voice scene · Senhor Sicher, “Just a trim, as usual?”

#### W3-S1 · Tavern, card game, rug pull
[LIGHTING Lichtregime] · Proposal · Tavern lamp at 2700 K over the table. Reprinted cards flicker green. Your hand stays warm.

**W3-S1-1 · 8 s · Overhead** – The bank deals more cards. They flicker green. Add the sign in post. “Inflation is just prices expressing themselves.”
```
Setting: a small tavern table at night.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a hand of cards; a grey-suited dealer's hands.
Camera: top-down, static.
Action: the dealer's hands keep sliding freshly printed cards onto the pile; the new cards shimmer faintly green.
Light: one warm 2700K lamp above the table as the only source; faint green only on the new cards; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W3-S1-2 · 6 s · Wide shot** – Monday, the apartment floor. The rug is gone. FRANCHOVY (bark) “fix: carpet ownership race condition.”
```
Setting: a small apartment living room, bare tiled floor with a clean rectangle where a rug used to be.
Characters: none.
Camera: wide, static.
Action: dust floats in the empty rectangle; nothing else moves.
Light: hard morning sun ~5500K through one window as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W3-S2 · Grey App Store, PonchaCoin miner, battle pass notification
[LIGHTING Lichtregime] · Proposal · Cold, even store lighting, ~6500 K, shadowless.

**W3-S2-1 · 6 s · First-person** – A dismissible notification interrupts the card minigame for up to 3 s. Add “Season 3: Inflation. Premium tier: access to your own money.” in post [EN at lock]. A thumb swipes it away.
```
Setting: close-up of a smartphone screen.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges.
Camera: first-person, close.
Action: a glossy gold banner slides down from the top with fireworks; the thumb swipes it away instantly.
Light: the phone screen is the only bright source, cold; RGB strips flash twice, never more than 3 times per second; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Banner is blank, text added in post.
```

#### W3-S3a · Queue, machine slip (separate scene)
[LIGHTING Lichtregime] · Proposal · FIAT LUX at peak green above the queue, ~6500 K.

**W3-S3a-1 · 6 s · Medium shot** – SicherBot goes dark first, silently. A fan hums.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, a long queue of invented customers, maximum flat green.
Characters: SicherBot, a flat green rectangular screen on the bank counter showing a simple smiling face icon.
Camera: medium, frontal, static.
Action: SicherBot's screen switches off silently to black; the queue does not react.
Light: flat green neon ~6500K as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W3-S3a-2 · 8 s · Extreme close-up, hold still for at least 3 s** – The machine spits out a slip. In post, add “Thank you for your donation to stability.” in large lettering and hold for at least 3 s. [EN at lock]
```
Setting: a queue ticket machine in a bank.
Characters: none.
Camera: extreme close-up on the slot, static; hold the final frame.
Action: the machine prints a small white paper slip and it slides out and stops.
Light: flat green neon ~6500K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Slip is blank, text added in post.
```

#### W3-S3b · Bail-in counter, barber’s chair (W3 CLIP, voice scene)
See featured scene #2 in section E for the full sequence with Lichtregime’s lighting block.

#### W3-S4 · “The Guest Rooms” Demo Day · Content [FELIX]
**W3-S4-1 · 6 s · Placeholder** – A guest room in half-light. [LIGHTING Lichtregime]
```
Setting: a small guest room in half darkness.
Characters: invented crew members sitting on a bed with laptops.
Camera: wide, static.
Action: they look at one laptop together in silence.
Light: one warm 2700K desk lamp as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W3-S5 · Night, cowork cellar, Rudi
[LIGHTING Lichtregime] · Proposal · One warm cellar lamp at 2700 K. Only islands of orange outside. For “I am going dark” use 1 s of black and 1 s of silence.

**W3-S5-1 · 8 s · Wide shot** – Everyone whispers under a single lamp. The click of table tennis. RUDI (text) “THEY locked the door from the inside and called it a rescue. Pay with what still moves. I am going dark.” Then 1 s of black.
```
Setting: a cowork basement with a table tennis table.
Characters: invented crew members huddled together.
Camera: wide, static, low.
Action: they lean in and whisper; a ball rolls slowly off the table; cut to black.
Light: one warm 2700K bulb above the table as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

---

### W4 · Mesh — The Empty Island
Mood — Pride, then silence, then you find your people again. Clip — Bank staff in a T-pose. Voice scene — Rudi at the box (phone toss, shot 4). “Hold what you hold.”
**Sequence (ElonB, final)** — Thursday night, S3a T-pose in moonlight → hard cut → S3c billiards, S4 ridge, S5 Demo Day → **S6 Friday evening, blue hour, the phone toss** (a separate scene the following evening). This keeps the toss clear of the T-pose clip.

#### W4-S1 · Old Town, Avó’s balcony
[LIGHTING Lichtregime] · Proposal — Afternoon light ~4500 K in a narrow lane, laundry backlit. Each hop gives one brief orange flash on the next balcony.

**W4-S1-1 · 8 s · Medium wide, low angle** – Avó passes a message in a basket to the neighbouring balcony. Digest (text) — “Grandma is 3 hops ahead.”
```
Setting: a narrow old-town lane in Funchal, balconies facing each other, laundry lines.
Characters: Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes, on her balcony.
Camera: medium wide, low angle from the lane, static.
Action: Avó lowers a small basket on a string across to the neighbouring balcony.
Light: afternoon sun ~4500K backlighting the laundry as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W4-S1-2 · 8 s · Two-shot** – The Maxi talks at Avó until she cuts him off with a look. AVÓ (bark/text) — “And what do you do when the power goes out?” [EN at lock]
```
Setting: Avó Lurdes's small balcony, old town Funchal, afternoon.
Characters: Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes; the Maxi, an invented young man in a black t-shirt with a cartoon moon print, cap backwards, over-eager grin, gesturing excitedly.
Camera: two-shot, static, eye level.
Action: the Maxi talks with big gestures; Avó raises one hand and he stops mid-gesture.
Light: soft afternoon sun ~4500K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S2 · The ship, Masthead Node
[LIGHTING Lichtregime] · Proposal — High winds, side light ~5500 K, mast in silhouette. The antenna at the top is the only orange dot (own node). Keep BTC Lessons below 4000 K.

**W4-S2-1 · 8 s · Wide, low angle** – Qiao Lan ties the antenna to the masthead. QIAO LAN (bark) — “A net is just knots that trust each other.” [Proposal]
```
Setting: a wooden sailing ship moored in Funchal harbour, a tall 25-metre mast, windy.
Characters: an invented calm woman sailor in a dark jacket at the top of the mast.
Camera: low angle from deck, wide, slight wind shake.
Action: she ties a small antenna to the masthead with a firm knot.
Light: hard side light ~5500K as the only source; one small orange dot on the antenna (own node).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S3a · Thursday night, moonlight — The bank staff freeze (CLIP W4)
[LIGHTING Lichtregime] · Proposal — Screens at full green, then off. Flat green light on the frozen bank staff, moonlight on the crew. Hard cut.

**W4-S3a-1 · 8 s · Wide, static** – Every screen turns green. One tone. The bank staff freeze mid-step in a T-pose. The crew keeps walking straight through them.
```
Setting: a seaside promenade in Funchal at night, a bank branch with green screens in the background.
Characters: three of a grey gentleman, an invented bank official in a grey suit and grey hat, expressionless, walking; invented crew members walking past.
Camera: wide, static, side-on.
Action: the grey gentlemen freeze mid-step in a perfect T-pose, arms straight out; the crew keeps walking past them without looking.
Light: moonlight ~4100K as the only source on the crew; the frozen men lit flat green from the screens; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S3c · Thursday night — Billiards bank shots (minigame)
[LIGHTING Lichtregime] · Proposal — A single 2700 K lamp over the billiard table. Each bounce off a cushion leaves a brief orange glow (your own message).

**W4-S3c-1 · 8 s · Overhead** – One shot off three cushions. Network map (bark) — “Single point of failure: one raccoon.”
```
Setting: a billiard table in a dark bar at night.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves with a cue.
Camera: top-down, static.
Action: the cue ball banks off three cushions; each cushion contact leaves a brief soft orange trace.
Light: one warm 2700K lamp above the table as the only source; orange only on the traces (the player's own message).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S4 · Night on the ridge
[LIGHTING Lichtregime] · Proposal — Stars above the cloud layer. Only the display with Rudi’s message lights up (still on the SicherPhone, RGB strips off). Each new connection draws an orange line.

**W4-S4-1 · 8 s · Wide** – An orange line appears with a beep. The crew’s names come back. RUDI (text) — “They cut the lines. Good. Lines were never yours. A crate is coming. Do NOT bless it. Get your nodes UP. HIGH. Higher than their towers.”
```
Setting: a mountain ridge in Madeira at night above a sea of clouds, stars.
Characters: the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark, only the screen glows.
Camera: wide, static, from behind.
Action: a thin orange line traces across the phone screen; the player lifts the phone slightly.
Light: starlight ambient; the cold phone screen is the only bright source; orange only on the line.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S5 · Friday, Demo Day “Let the signal out”
**W4-S5-1 · 8 s · Wide** – Out of the box for a minute of daylight. SHADRACH (bark) — “The raccoon did a better site survey than all of you.” [LIGHTING Lichtregime] · Proposal — Full daylight ~5500 K.
```
Setting: a cramped demo room door opening onto a bright Madeira hillside.
Characters: invented crew members.
Camera: wide, static, from inside.
Action: the door swings open and the crew walks out into full daylight.
Light: full daylight ~5500K through the door as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S6 · Friday evening, blue hour — The phone toss (separate scene, exactly 4 shots)
See top scene #1 (section E) for the full sequence with Lichtregime’s lighting notes.

#### W4 · Cannabis mission (optional) · Location [FELIX]
Short scene, no video shots. A crew member makes the offer in the scene. Answer “No thanks” right there without a pop-up. Effects can be disabled. Nothing flashes more than three times per second. The entire campaign is playable without this mission.

---

### W5 · Unplug
Mood — Silence, and it still runs. Clip — Cat on the solar node. No voice scene. Avó stays completely silent before and during her look.
**W5 lighting sequence** — Exactly one source at a time. Daylight comes from the sun. In the evening, the Maxi’s SicherPhone (cold) → off → your sats/keys (orange, small) → Avó’s candle (2700 K).

#### W5-S1 · Berth 7 · Content [FELIX]
**W5-S1-1 · 6 s · Placeholder** – [LIGHTING Lichtregime] · Proposal — Overcast ~6000 K. Sound — Wind, mooring lines, creaking ship.
```
Setting: berth 7 in Funchal harbour, an old wooden ship tied up, overcast.
Characters: none.
Camera: wide, static.
Action: mooring lines creak and tighten as the ship moves gently.
Light: overcast daylight ~6000K as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W5-S2 · Registry office counter
**W5-S2-1 · 7 s · Medium close** – A queue number that never gets called. Bark — “Three to five business days.” [LIGHTING Lichtregime] · Proposal — Government office neon ~6500 K.
```
Setting: a bleak government registry office counter.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a paper queue ticket.
Camera: medium close, static.
Action: the number display above the counter flickers once and stays on the same number.
Light: flat office neon ~6500K as the only source; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Display and ticket blank, numbers in post.
```

#### W5-S3a · Friday, Unplug — The cat moves to the solar node (CLIP W5)
[LIGHTING Lichtregime] · Proposal — Screens go black, leaving only daylight ~5500 K. The cat lies in the sun.

**W5-S3a-1 · 7 s · Wide** – All the screens in the cowork go black at once. Sound — A short, sharp burst of radio static, then silence.
```
Setting: the cowork interior, many monitors and a router on a shelf.
Characters: a scruffy grey tabby cat with one torn ear, lying on the router.
Camera: wide, static.
Action: every screen goes black at the same instant; the cat lifts its head.
Light: daylight ~5500K through the windows as the only source after the screens die; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W5-S3a-2 · 9 s · Medium close** – The cat gets up, walks outside and settles on the warm solar node. Your GrapheneOS phone charges beside it (your own infrastructure, the only device with power). Digest (text) — “The cat understood FIPS without a workshop.”
```
Setting: the cowork courtyard in Funchal: whitewashed walls, a table tennis table, a cork notice board, potted banana plants, a small solar panel with a box-shaped node on the courtyard wall.
Characters: a scruffy grey tabby cat with one torn ear; a plain matte black smartphone, no logo, no branding, plugged in next to the node.
Camera: medium, static.
Action: the cat walks over and curls up on top of the sun-warmed solar node next to the charging phone.
Light: full sun ~5500K as the only source; the phone screen dim and warm; no orange.
Duration: 9 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W5-S3b · Water cannon minigame on the ship
No video shots. Backlight the spray. No SicherPhone interruption (your SicherPhone is at the bottom of the harbour).

#### W5-S3c · Evening — Blackout, Avó’s candle (voice scene)
[LIGHTING Lichtregime] · Proposal — See the lighting sequence above. The cat and the dark SicherBot screen stay in the background without a beat of their own.

**W5-S3c-1 · 7 s · Insert** – On the Maxi’s SicherPhone (text in post) — “Servers are shutting down. Thanks for playing!”
```
Setting: Avó Lurdes's small kitchen at dusk, a dark tablet-like screen on the shelf in the background.
Characters: the Maxi, an invented young man in a black t-shirt with a cartoon moon print, cap backwards, over-eager grin, holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges.
Camera: close insert over the Maxi's shoulder.
Action: a glossy farewell banner with confetti appears on the phone screen.
Light: the phone screen is the only bright source, cold blue; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Banner blank, text in post.
```
**W5-S3c-2 · 6 s · Medium close** – Blackout. The Maxi’s phone turns off. Everything goes dark except for a faint orange glow from your sats and keys on your phone.
```
Setting: Avó Lurdes's small kitchen, sudden blackout.
Characters: the Maxi, an invented young man in a black t-shirt with a cartoon moon print, cap backwards, over-eager grin, holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges; first-person view of the player's own hands in plain grey hoodie sleeves holding a plain matte black smartphone, no logo, no branding at the edge of frame.
Camera: medium, static.
Action: the Maxi's phone screen dies; the room goes dark; a small soft orange glow remains on the player's phone.
Light: after the blackout the small orange phone glow is the only source (sats and keys in frame).
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W5-S3c-3 · 8 s · Close-up, no dialogue** – Avó lights a candle. No words. Sound — The match and the flame.
```
Setting: Avó Lurdes's small dark kitchen, a black screen and a sleeping grey tabby cat barely visible in the background.
Characters: Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes.
Camera: close-up, static.
Action: Avó strikes a match and lights a single candle on the table.
Light: the candle flame 2700K becomes the only source, clear warm contour on her face; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W5-S3c-4 · 6 s · Frontal close-up, no dialogue** – Avó looks at the player in silence for 2 s. The flame is the only sound.
```
Setting: Avó Lurdes's small dark kitchen.
Characters: Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes, a small pile of old gold coins in front of her.
Camera: frontal close-up, eye level, static, looking into the lens.
Action: Avó looks silently into the camera for two seconds, perfectly still, the gold glinting.
Light: one candle 2700K as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W5-S3c-5 · 6 s · Two-shot** – The Maxi feels around in the dark for the paper with his seed phrase. They look at each other. Cut.
```
Setting: Avó Lurdes's small dark kitchen.
Characters: the Maxi, an invented young man in a black t-shirt with a cartoon moon print, cap backwards, over-eager grin, patting his pockets in panic; Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes, counting gold coins.
Camera: two-shot, static.
Action: the Maxi stops searching and looks at Avó; she looks back; hard cut.
Light: one candle 2700K as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W5 · LSD mission (optional, after the candle)
Short scene, no video shots. Both the offer and the “No thanks” happen in the scene without a pop-up. Effects can be reduced or disabled. Nothing flashes more than three times per second.

#### W5-S4 · Test balloon and Rudi
[LIGHTING Lichtregime] · Proposal — Daylight ~5500 K. The orange test balloon traces each link (your own network).

**W5-S4-1 · 8 s · Wide** – The orange test balloon rises over the bay. RUDI (text, uppercase, radio static) — “THE BOX WORKS TOO WELL. DO NOT TRUST WHAT YOU CANNOT READ. Balloons. Up. Now. …”
```
Setting: the bay of Funchal seen from a hill, afternoon.
Characters: invented crew members holding a tether line.
Camera: wide, slow tilt up.
Action: a small orange test balloon rises on its tether over the bay.
Light: afternoon sun ~5500K as the only source; orange only on the balloon (own network).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W5-S5 · Handing over the key ring and 21 balls
**W5-S5-1 · 7 s · Close-up** – Racoodni brings back all 21 table tennis balls. [LIGHTING Lichtregime] · Proposal — Golden hour ~3500 K.
```
Setting: the cowork courtyard in Funchal: whitewashed walls, a table tennis table, a cork notice board, potted banana plants, golden hour.
Characters: a raccoon carrying a cloth bag.
Camera: close, low, static.
Action: the raccoon drops a bag on the table and white table tennis balls roll out.
Light: golden-hour sun ~3500K as the only source; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

---

### W6 · You’re the Captain
Mood — Resolution, the warmest light in the game. No more push notifications. Clip — The submarine surfaces. Voice scene — Rudi at the submarine (calm and clear).

#### W6-S1 · Your own Walk
**W6-S1-1 · 8 s · Over the shoulder** – The player leads the cohort. [LIGHTING Lichtregime] · Proposal — Clear morning light ~5000 K.
```
Setting: a coastal path in Madeira, clear morning.
Characters: the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, walking ahead; invented crew members following.
Camera: over the shoulder, slow handheld follow.
Action: the player walks ahead and points down the path; the group follows.
Light: clear morning sun ~5000K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W6-S2 · Firmware check with Shadrach (without the Seed-Bot)
The Seed-Bot has moved to W4. Here the team just checks the firmware. BTC LESSONS — “Verify the download. Always.” (No extra sentence.)
**W6-S2-1 · 8 s · Close-up** – The checksum matches and briefly glows orange. [LIGHTING Lichtregime] · Proposal — Workshop lamp 4000 K.
```
Setting: a small workshop bench with a hardware wallet and a laptop.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves; an invented older bearded storyteller beside them.
Camera: close, static.
Action: a line of characters on the laptop matches and briefly glows orange, then the screen dims.
Light: one 4000K workshop lamp as the only source; brief orange only on the verified checksum (keys in frame).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Screen characters blank, text in post.
```

#### W6-S3 · The submarine surfaces (CLIP W6, separate scene) · Off Ponta de São Lourenço
[LIGHTING Lichtregime] · Proposal — Moonlight on the water, then sonar pulses from below (slow, fewer than three times per second).

**W6-S3-1 · 8 s · Wide** – Calm water off the headland. After the ride from Caniçal, your jet ski drifts with the engine off. Sound — “Listen to the water”, sonar from the depths.
```
Setting: open water off Ponta de São Lourenço, Madeira, the dark headland in silhouette, at night under moonlight.
Characters: the rider seated on the stationary jet ski, back to camera.
Camera: wide, static, from behind the rider.
Action: the water ahead of the jet ski starts to ripple in slow pulses.
Light: moonlight ~4100K as the only source, a soft pulse of light from below the water; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W6-S3-2 · 10 s · Wide, slightly low angle** – A small, old submarine surfaces, water streaming off the hull.
```
Setting: open water off Ponta de São Lourenço, Madeira, the dark headland in silhouette, at night under moonlight.
Characters: a small weathered vintage submarine.
Camera: wide, low angle at water level, static.
Action: the submarine slowly surfaces ahead of the jet ski, water pouring off its hull.
Light: moonlight ~4100K as the only source, wet highlights on the hull; no orange.
Duration: 10 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W6-S3-3 · 8 s · Medium wide** – The hatch opens. Rudi appears in silhouette. Voice — RUDI “Is the mesh up? Then listen to the water. I'm surfacing. Bring the box.” (Appearance and voice [FELIX])
```
Setting: open water off Ponta de São Lourenço, Madeira, the dark headland in silhouette, a small submarine on the surface.
Characters: Rudi, a figure in total silhouette, face never shown, climbing out of the hatch.
Camera: medium wide, static.
Action: the hatch opens and Rudi climbs out and stands still on the deck.
Light: moonlight ~4100K from behind as the only source, Rudi in pure silhouette; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W6-S4 · Balloon station “To the moon”
[LIGHTING Lichtregime] · Proposal — Night, moonlight. When someone says “to the moon”, the moon briefly brightens.

**W6-S4-1 · 8 s · Wide** – The leveraged trader makes a hard landing in the harbour basin. Bark — “Technically, a higher low.” [EN at lock]
```
Setting: the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water, at night.
Characters: an invented man in a soaked business shirt clinging to a deflated balloon basket.
Camera: wide, static.
Action: a small balloon basket drops into the harbour basin with a splash; the man surfaces and stays deadpan.
Light: moonlight ~4100K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W6-S5 · Finale — Relay for the next player, FIAT LUX stays dark, Palace door
[LIGHTING Lichtregime] · Proposal — FIAT LUX is dark. The bay fills with orange lights from the player’s network (key visual). A sliver of new light shines through the door.

**W6-S5-1 · 8 s · First-person view** – The player starts a relay for the next player. In-game label — “simulated relay”. Violet accent (Nostr).
```
Setting: a small desk by a window over the night bay.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves; a tiny single-board computer with one small status LED.
Camera: first-person, close.
Action: the player plugs in the tiny computer; its LED turns on and stays steady violet.
Light: the steady violet LED is the only bright source (Nostr); the bay outside glows with many small orange lights out of focus.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W6-S5-2 · 8 s · Wide** – Senhor Sicher stands alone under the dark sign, holding a piece of cardboard (text in post) — “Looking for work. Experience: Trust.” [EN at lock]. No words.
```
Setting: the outside of a bank at night, its large sign dark.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile, standing alone holding a blank cardboard sign.
Camera: wide, frontal, static.
Action: he stands perfectly still; nothing moves.
Light: a distant street lamp ~2700K as the only source; the bay behind full of small orange lights out of focus.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Cardboard sign blank, text in post.
```
**W6-S5-3 · 7 s · Close-up** – The Palace door opens a crack, revealing a sliver of light. Cut. (Teaser, no clip.)
```
Setting: an old heavy wooden door in a dark stone wall.
Characters: none.
Camera: close, static.
Action: the door opens a crack and a thin blade of unusual pale light spills out; hard cut to black.
Light: the light from the door crack is the only source, a colour not used before (pale silver); no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**Credits (text, no video prompt)** — The real setup uses GrapheneOS on your own phone and `strfry` on a Raspberry Pi. Note that the relay in the game was simulated. Card — “Script: 6 clankers. Contradictions: 3. Humans: 1.”

---

## C. Voice direction for key scenes

Phone messages tell the everyday story. Reserve recorded voices for one or two key scenes per week. Limit each spoken line to 100 characters and let silence follow. Record only after script lock. Test W1 with text and sound effects first.

| Week | Scene | Character | Line | Direction |
|---|---|---|---|---|
| W1 | S1b Ballpoint pen | Senhor Sicher | “That one is yours.” [EN at lock] | Friendly, knows your name. Give him a customer service voice with a slight echo. Hold his silent smile for 1 s after the line. |
| W3 | S3b Barber chair | Senhor Sicher | “Just a trim, as usual?” [EN at lock] | As attentive as your regular barber. After that, only the snip of scissors. |
| W4 | S6 Box | Rudi | “Hold what you hold.” (ElonB, final) | Off-screen, rough radio sound with light static, louder than in W1. Appearance and voice [FELIX] |
| W6 | S3 Submarine | Rudi | “Is the mesh up? Then listen to the water. I'm surfacing. Bring the box.” | Calm and clear for the first time, no static. |

W2 and W5 have no voiced scenes. The relay operator has only barks. Avó stays silent by the candle. SicherBot alone has a perfectly smooth voice (“Great question! Your money is safe.”, W2). The Grey Gentlemen sound as monotonous as a recorded message on hold. Cloning a real person or making them recognisable requires their signed opt-in.

---

## D. Barks (reviewed by Asmongold)

**Status** — Asmongold cut this on 27 November. Avó’s “Forty years, no battery, no update. You call it a mesh. I call it Tuesday.” is now a fixed scene line. It never repeats at random. Candidates for clips include “We value your trust. We keep it, too.”, “Seatbelt. I brake for goats.”, “Uptime 412 days.” and “Where did I put my seed…”.
**Rules** — Choose randomly from 3–5 short barks per NPC. Leave at least 30 s between barks from the same NPC and at least 1 min before repeating a line. Never interrupt a voiced scene or a SicherPhone notification, and never use a bark to answer dialogue. All game text is in English. **[BUILT]** marks lines already in the repository or docs. Other lines are marked [Proposal].

| NPC | Barks |
|---|---|
| Senhor Sicher | “Take a number. Take two.” [Proposal] · “We value your trust. We keep it, too.” [Proposal] · “Have a stable day.” [Proposal] |
| SicherBot | “Great question! Your money is safe.” [BUILT, Screenplay] · “I'm sorry, I didn't catch that. Your money is safe.” [Proposal] |
| Grey Gentleman | “Thank you for your time.” [BUILT] · “Coupon refused. Not in the book.” [BUILT] · “Three to five business days.” [BUILT] |
| Dona Graça | “Euros, they print. These, nobody prints. Not even me.” [BUILT] · “Bica? Bica.” [Proposal] · “Change? I have sats.” [Proposal] |
| Senhor Tó | “Card or cash. Or… fine.” [Proposal] · “Seatbelt. I brake for goats.” [Proposal] |
| Avó Lurdes | “Bring two. One is for listening to you.” [BUILT] · “Lunch is ready. Tell the next balcony.” [Proposal] · “Eat first. Explain later.” [Proposal] |
| Relay operator | “My board. My rules.” [BUILT, Screenplay] · “Sleep is a centralized service.” [BUILT] · “I have a cron job for that.” [BUILT] · “Uptime 412 days.” [BUILT] |
| Maxi | “Have you heard of Bitcoin?” [Proposal] · “Few understand.” [Idea list] · “Where did I put my seed…” [Proposal, W5 onwards] |
| Zé Espetada | “Skewer or skewer?” [Proposal] · “More meat, less meeting.” [Proposal] |
| Cat, Racoodni, goat | No speech. Only yawning, purring, crunching and bleating. |

### Weekly dialogue JSON format
Use one file per week, such as `lines/w1.json`, for all lines, including voice, barks, notifications and the digest. Optional audio uses mono Opus at about 32 kbps.
```json
{
  "week": 1,
  "lines": [
    { "id": "w1.sicher.kuli", "speaker": "senhor_sicher", "kind": "voice", "text": "That one is yours.", "lock_en": true, "audio": "audio/w1/sicher_kuli.opus" },
    { "id": "w1.phone.tos", "speaker": "sicherphone", "kind": "push", "text": "By breathing, you agree.", "lock_en": true },
    { "id": "w1.graca.bark1", "speaker": "dona_graca", "kind": "bark", "text": "Euros, they print. These, nobody prints. Not even me." }
  ]
}
```
`kind` can be `voice`, `bark`, `push` or `digest`. The bark scheduler reads only `bark`.

---

## E. Top scenes for video

**Ranking** — #1 W4 Phone toss · #2 W3 Barber chair · #3 W2 Relay operator bans his mother · Reserve W6 Submarine (pending Rudi’s appearance [FELIX]).

### Workflow from stills to animation
1. **Reference sheets.** Use Grok Imagine Image once per character or prop. Cover Senhor Sicher, the SicherPhone, the GrapheneOS phone, the harbour at blue hour, the bank counter with the barber chair, the relay operator and his mother. Use a neutral background and include “no text, no logo” in the prompt. Keep the best image of each.
2. **One still keyframe per shot.** Use the shot prompt and reference sheets. Check that exactly one light source is clearly readable even at 720p.
3. **Animate** with Grok Imagine Video 1.5 in image-to-video mode. Use the keyframe as the first frame, repeat the prompt and follow the shot duration. Supply a final frame as well when the action needs precise start and end positions, as with the toss and the sinking dot.
4. **Make 3–4 versions per shot** and choose the best one. Check the faces, phone and harbour against the reference sheets.
5. **Post-production.** Add the overlays for all screen, note and sign text. Lay in the sound and silence by hand. Use Grok audio only for ambience. Keep each clip under 15 s. Let players skip after 1 s.

### #1 · W4-S6 · The phone toss (standalone scene, the evening after the T-pose, exactly 4 shots)
Câmara de Lobos harbour on Friday evening, at blue hour just after sunset. No other joke in this scene. Reserve Cold Blue for the SicherPhone until it hits the water.
**Toss controls (ElonB, final)** — The player presses the throw button. On a stream, a Zap vote runs first. If chat votes “keep”, show one last advertising notification (≤ 3 s), then throw the phone anyway. Without a stream the player makes the same throw.
**[LIGHTING Lichtregime] (as supplied, verbatim in shots 1–3)** `Lighting: blue hour just after sunset, soft cool ambient sky ~7000K, warm 2700K harbor lamps far in background, out of focus. Phone screen is the only bright source: cold blue glow, lights the hand and face from below. No sun, no lens flare.`
In shot 3 add `the phone's blue glow sinks into dark water, fades to black.` and `still water, dusk, no light source moving.` · In shot 4 use the lighting block **without** Cold Blue or light on the face. For the phone use only `dim warm screen, low brightness, no notifications.`

**W4-S6-1 · 7 s · First-person close-up** – The pool rematch freezes just as the player lines up the deciding shot. The SicherPhone shows a mandatory update stuck at 0%. In post add “Update: 80 GB. 3 days remaining.” Over the harbour water and a distant gull, play the update beep once.
```
Setting: the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water, at blue hour.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark, only the screen glows.
Camera: first-person, close on the phone, static, the harbour soft in the background.
Action: an empty progress bar on the screen stays stuck at zero; the thumb taps it once, nothing happens.
Lighting: blue hour just after sunset, soft cool ambient sky ~7000K, warm 2700K harbor lamps far in background, out of focus. Phone screen is the only bright source: cold blue glow, lights the hand and face from below. No sun, no lens flare.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Screen shows only a blank progress bar, text added in post.
```
**W4-S6-2 · 8 s · Screen insert** – The seed bot asks for the seed. The player presses No. The reply reads “Great decision! 🙂”. On streams, add the “throw / keep” Zap poll as an overlay in post. Leave it out of the prompt. If “keep” wins, overlay one last advertising notification and proceed to shot 3 anyway. Convey the bot’s smooth voice through text alone. Play a single button click.
```
Setting: the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water, at blue hour.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark, only the screen glows.
Camera: extreme close-up on the screen, static.
Action: a chat bubble pops up with two buttons; the thumb presses the left button firmly; a small smiley bubble appears.
Lighting: blue hour just after sunset, soft cool ambient sky ~7000K, warm 2700K harbor lamps far in background, out of focus. Phone screen is the only bright source: cold blue glow, lights the hand and face from below. No sun, no lens flare.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Bubbles and buttons blank, text added in post.
```
**W4-S6-3 · 10 s · Over the shoulder, then a static shot of the water** – The player presses the button and throws the SicherPhone into the harbour basin. The grey SicherBot icon sinks with it. The blue dot sinks and goes dark. Hold 2 s of silence. Play the throw and a small splash, then mute all audio for 2 s in post.
```
Setting: the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water, at blue hour.
Characters: the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, throwing a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark, only the screen glows.
Camera: over the shoulder, static, framing the calm basin.
Action: the player throws the phone in a high arc into the harbour basin; it splashes and sinks as a small blue dot that slowly fades out; then nothing moves.
Lighting: blue hour just after sunset, soft cool ambient sky ~7000K, warm 2700K harbor lamps far in background, out of focus. Phone screen is the only bright source: cold blue glow, lights the hand and face from below. No sun, no lens flare. the phone's blue glow sinks into dark water, fades to black. still water, dusk, no light source moving.
Duration: 10 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W4-S6-4 · 8 s · Overhead close-up** – Rudi’s box sits on the quay. The player opens it. Inside is the GrapheneOS phone with a warm, dim screen and no notifications. Off-screen, RUDI says “Hold what you hold.”
```
Setting: the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water, at blue hour, the stone quay.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves; a small weathered wooden box with a rope handle; inside it a plain matte black smartphone, no logo, no branding.
Camera: close, top-down, static.
Action: the hands open the box lid; the phone inside lights up softly and stays calm.
Lighting: blue hour just after sunset, soft cool ambient sky ~7000K, warm 2700K harbor lamps far in background, out of focus. The phone: dim warm screen, low brightness, no notifications. No sun, no lens flare.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**Post-production.** Overlay the update, the seed bot’s message and “Great decision! 🙂”. For streams, overlay the “throw / keep” Zap vote. If “keep” wins, add an advertising notification before the throw. Once the dot fades, hold 2 s of complete silence without music or ambience. Then gently bring back the harbour sounds.

### #2 · W3-S3b · The barber chair (CLIP W3, voiced scene)
At the FIAT LUX counter during the bail-in. The pen is back on its chain at the counter (W1 callback). The neon goes out only in the last shot, as in `SCREENPLAY.md`.
**Lighting (ElonB, final, replacing the neon line in the supplied lighting block)** — Shots 1–3 `flat cold-green bank neon as dim ambient fill, single warm 2700K lamp above the barber chair as key light.` · Shot 4 `the green neon flickers once and dies, only the warm lamp remains.` The neon flickers exactly once, never more than 3 times per second.

**W3-S3b-1 · 8 s · Wide shot, head-on** – Senhor Sicher stands behind the barber chair at the counter, the pen on its chain beside him. He gestures for the player to sit down. We hear the neon hum and a fan.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, a barber chair placed in front of the counter, a cheap ballpoint pen on a short metal chain on the counter.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile, standing behind the barber chair with scissors and comb.
Camera: wide, frontal, symmetrical, static.
Action: Senhor Sicher gestures politely towards the empty barber chair and keeps smiling.
Lighting: flat cold-green bank neon as dim ambient fill, single warm 2700K lamp above the barber chair as key light. No orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W3-S3b-2 · 8 s · Medium close-up** – The player sits in the chair, seen from behind. Senhor Sicher raises the scissors and starts cutting. SICHER says “Just a trim, as usual?” [EN at lock] Three dry snips follow.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, a barber chair in front of the counter.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile; the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, sitting in the barber chair under a barber cape.
Camera: medium, slightly low angle on Senhor Sicher, static.
Action: Senhor Sicher leans in with a caring smile and snips the scissors three times, slowly.
Lighting: flat cold-green bank neon as dim ambient fill, single warm 2700K lamp above the barber chair as key light. No orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W3-S3b-3 · 7 s · Insert** – He hands over the receipt. In post add “Haircut 6.75 % · Barber: Sicher”.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, a barber chair in front of the counter.
Characters: the hand of Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile, holding a small white receipt.
Camera: close insert, static; hold the final frame.
Action: he holds out the small receipt towards camera and stops.
Lighting: flat cold-green bank neon as dim ambient fill, single warm 2700K lamp above the barber chair as key light. No orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Receipt is blank, text added in post.
```
**W3-S3b-4 · 8 s · Wide shot, head-on** – The green neon flickers once and dies. Only the warm lamp above the chair stays on. Senhor Sicher dims his smile just a little. FIAT LUX is dark. The neon hum cuts out. Complete silence.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, a barber chair in front of the counter.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile, standing behind the barber chair; the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, sitting in the chair.
Camera: wide, frontal, symmetrical, static.
Action: the green neon flickers once and dies; Senhor Sicher stays still, his smile fading only slightly.
Lighting: the green neon flickers once and dies, only the warm lamp remains. No orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**Post-production.** Overlay the receipt text. The sound sequence runs from the neon hum to the voice, three snips, the receipt, the neon cutting out and silence. No laughter or music.

### #3 · W2-S3 · The relay operator bans his mother (CLIP W2)
At the Lido during golden hour. **[LIGHTING Lichtregime]** (open) · [Proposal] Use golden-hour backlight at ~3500 K over the surf as the only light source. His board turns grey when he issues the ban. Use purple only for Nostr elements. No orange.

**W2-S3-1 · 8 s · Medium wide shot** – The player wins the last point in the table tennis match. We hear the ball click and the waves break.
```
Setting: the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier, a table tennis table on the terrace, golden hour.
Characters: the relay operator, an invented pale night-owl man in his thirties, faded black hoodie, headphones around his neck, dark circles under his eyes, at the far end; the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, at the near end.
Camera: medium wide, behind the player, static.
Action: a short rally ends when the relay operator misses the ball; he freezes, offended.
Light: low golden-hour sun ~3500K backlighting over the surf as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W2-S3-2 · 7 s · Close-up** – Sulking, he taps his tablet and bans you. No voice. Optional text bark from the RELAY OPERATOR, “My board. My rules.”
```
Setting: the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier, golden hour.
Characters: the relay operator, an invented pale night-owl man in his thirties, faded black hoodie, headphones around his neck, dark circles under his eyes, holding a tablet.
Camera: close-up, static.
Action: he taps the tablet once with exaggerated dignity, without looking up.
Light: low golden-hour sun ~3500K as the only source; the tablet screen dim; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W2-S3-3 · 7 s · Medium close-up** – On the bench, his mother cheerfully taps a heart on her phone. She’s just liked you. Play a soft like chime.
```
Setting: the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier, a bench by the table tennis table, golden hour.
Characters: his mother, an invented cheerful elderly woman in a floral blouse and reading glasses, holding a simple phone.
Camera: medium, static.
Action: she smiles and taps her phone screen happily.
Light: low golden-hour sun ~3500K as the only source; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W2-S3-4 · 8 s · Static two-shot** – He taps again. Her phone turns grey. She looks up from her phone at him. He doesn’t flinch. Hold the deadpan look for 2 s.
```
Setting: the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier, golden hour.
Characters: the relay operator, an invented pale night-owl man in his thirties, faded black hoodie, headphones around his neck, dark circles under his eyes, holding a tablet; his mother, an invented cheerful elderly woman in a floral blouse and reading glasses, on the bench with her phone.
Camera: two-shot, static, wide enough for both.
Action: he taps the tablet once more; her phone screen turns grey; she slowly looks up at him; he does not react.
Light: low golden-hour sun ~3500K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**Post-production.** Leave “BANNED” and similar text out of the clip. His mother’s look carries the joke. We hear the surf, one tap, then silence.

---

## F. Questions for the room

**Resolved (ElonB, 27 November 2026, 22:14)**
- ~~Does the Zap vote or chat trigger the throw?~~ The player presses the button after the Zap vote. If “keep” wins, an advertising notification appears and the throw still goes ahead. The throw works the same way without a stream.
- ~~Does Avó say “Tuesday.” by the candle?~~ No. Avó stays completely silent before and during the look.
- ~~Does the relay operator have a voice in W2?~~ No, only barks.
- ~~Does the neon go out at the start or the end of the barber chair scene?~~ At the end, in the last shot (as in `SCREENPLAY.md`).
- ~~What does Rudi say at the box in W4?~~ “Hold what you hold.”
- ~~Is the SicherBot icon on the SicherPhone?~~ Yes. It’s silent and greyed out from W2 on and sinks with the phone in W4.
- ~~T-pose at sunset?~~ No, in moonlight. The throw takes place at blue hour the following evening.
- ~~Lighting for W4 shot 4?~~ Only “dim warm screen, low brightness, no notifications”. No Cold Blue or light on the face.

**Open questions for Asmongold**
1. Which barks in section D should we cut? What’s missing, especially for Maxi and Senhor Sicher? (Posted in chat.)
2. [RESOLVED] “Thank you for your time.” stays with the Grey Gentleman.

**Open questions for ElonB / Felix**
1. Should we wait until Rudi’s appearance is final [FELIX] before rendering the W6 submarine scene in reserve?
2. [RESOLVED] In shot 1 of the throw scene, the update blocks the pool rematch at the harbour bar just as the player lines up the deciding shot (Asmongold).

---

## G. Technical constraints (Netcode, new)
- **State module.** Store the phone state (SicherPhone / GrapheneOS) and the opt-outs for cannabis and LSD in the serialisable state module. Keep them out of `game.ts` and `director.ts`.
- **Effects.** Provide a global effects switch and a “reduced effects” option. Allow at most 3 flashes per second.
- **Zap vote.** Read NIP-57 Zap receipts from relays directly in the browser without a dedicated server. Use read-only Twitch chat as a fallback.
- **Percentage screen.** Count only signed events from npubs with a saved game.
- **Streamer mode.** Hide the npub and seed. Play only DMCA-safe music.
- **Relay.** Label the in-game relay as simulated. Explain the real setup (`strfry` on the Pi, GrapheneOS) in the credits.
- **Campaign.** The campaign must be playable from start to finish with both optional missions disabled. Include at least one test for each minigame rule.

---

## Appendix · Island, maps and drone (Open World, agreed 27 November 2026)
`docs/REVIEW.md` §9.11 is binding. This section covers what it means for scenes and shots.

- **Premium zones until W4.** The SicherPhone greys out parts of the island, adds a gold padlock icon and advertising pins, and shows “Premium Airspace, subscription required”. Use `phone screen glowing, blank UI` in prompts. Add the text and map in post.
- **W2, first node.** Carry it to the roof next door on foot. This is the only node the player carries.
- **W4, Rudi’s box.** It contains the GrapheneOS phone and a small drone. After the throw, the map switches from the SicherPhone look to a quiet offline map and the premium zones disappear. This is the week’s big map moment.
- **Drone flight.** The battery lasts at most 60 s. Live coverage appears as a soft purple glow with a thin outline. When the drone leaves coverage, a 30 s grace period begins and its status light pulses. Then the light turns grey and the drone drops. Retrieve it on foot. Use a white ring for the battery. No red.
- **Clip moments.** The node falls into the sea, a goat stands on the landing pad and the player lands on Zé’s grill with 2% battery left.
- **W5, blackout.** All the bank neon lights go out at once. The whole map goes dark and only the purple nodes glow. Allow at most 3 drone flights to peaks. The only charging point is the solar node by the cat. Avó’s lunch passes from balcony to balcony.
- **W6, final image.** The world map shows a purple island with orange dots for merchants with sats.
- **Taxi.** Senhor Tó is now comic relief and a last resort for short trips. He drives for free within the player’s network.

### Addendum, 27 November 2026 · Missions, rides, sea and photo (see REVIEW §9.11)

- **W2.** The sneakernet courier mission with the forger follows the relay ban.
- **W3.** The Bank Run is the only main mission. The ATM refuses to give you your money (“Sorry, no cash available”), so you withdraw your own money in a reverse bank heist. Planning, distraction and payout each take up to 90 s, with a checkpoint after each stage. There’s also an optional photo opportunity lasting about 30 s. The Monte toboggan ride is optional.
- **Photo subject.** The bank director says “Bitcoin is for criminals” on TV. That evening in the alley behind the bank at the harbour, he buys a large white block labelled “Bailout” and pays cash with a bundle of euros from his own vault. Green neon spill from the bank and a bare warm bulb over the handover light the scene. The photo counts only when the block and the bundle of euros are together under the bulb. No drug is named and nobody takes anything. The scene never takes place at Dona Graça’s. The character is fictional (16+).
- **W3, photo on the SicherPhone.** The phone immediately deletes it. “Content removed. Reason: ✨”
- **W4 onwards, rematch.** Use the GrapheneOS phone or the drone. SicherNet deletes the photo, one relay blocks it and three others keep it up. The game labels the signature and timestamp as simulated. Display “As long as one relay keeps it, it stays.”
- **Drone.** The battery lasts 60 s. No additional time pressure. After a crash, restart immediately at the last node.
- **W4, “Grass Roots” (optional).** An army of SicherBots shouts “Great question!” in a hallucination. The player can only dodge. No shooting.
- **Optional rides.** Toboggan and downhill bike, then a paraglider from the peak with the player’s own node, then a jet ski. Each ride lasts at most 60 s. Share best times with ghost replays over Nostr. Karting and skating have been cut.
- **Sea.** The sea node sits on a rock near the coast. In W6 Tó takes you to Caniçal. From there, ride a jet ski 1 km to the submarine off Ponta de São Lourenço. Underwater at the W4 throw site, “You have 1 unread message.” pulses faintly in cold blue, at most once every 2 s.
- **Tó.** The follow-the-bus gag lasts 30 s. His lines have to live up to Lamar’s roasts.

### SEC anecdotes

The [six anecdotes](SEC-ANECDOTES.md) are optional encounters. In W1 BitBlitBoi’s mushrooms sit by the window. In W2 Farmer opens the controller. In W3 players can play Salt Monster’s eleven minutes on the pier independently of the three Bank Run stages. W4 has two separate encounters, Honeybadger’s rum label and handpacker’s antenna on the cliff. Save the deciding shot of the pool rematch for the 80 GB update.

In W6 the night on Pico do Arieiro ends with the mast upright and a view to the south. The submarine first becomes visible off Ponta de São Lourenço in W6-S3. The character lines written for the anecdotes are dialogue proposals. The opt-in rules apply to appearances by real people.
