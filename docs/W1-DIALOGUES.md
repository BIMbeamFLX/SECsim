# Week 1 dialogue pass · Twenty-One Seconds Early

**Status: PROPOSAL.** This is a writer's pass over the Week 1 dialogue, scene by scene. It does not change a game string or `docs/W1-SCREENPLAY.md`. It does not add a scene, a character, a place or a plot turn either. Every scene, speaker and outcome below already exists in the playable Week 1, in `docs/W1-SCREENPLAY.md` or in the Week 1 data files. This pass sharpens what is there and fills the gaps around the existing beats: optional talk, reply tails, barks and captions.

**Contains puzzle answers**, like the playbook it follows.

## How to read this file

The ten scene headings match `docs/W1-SCREENPLAY.md` one to one, so a CDE board note or a playbook scene points at the same section here.

| Mark | Meaning |
| --- | --- |
| `[G]` | **In game today**, verbatim. The spine. Kept as it is. |
| `[L]` | **Locked or released wording.** Gigi's Riga excerpts, Pablo's 2026-12-10 release list, Sandwich's approved lines. Never edited here and never extended. |
| `[D]` | **Existing draft** from an older repo doc (`DREHBUCH-DETAIL.md` §D barks, `ARRIVAL-V3.md`, `W1-HEIST-ROUTE.md`). Reused, not invented. |
| `[+]` | **New line**, proposal, for an invented character (Scarf, LGTM, Zé, Senhor Tó, Dona Graça, Dona Lurdes, Fátima, the vendor, the bank, the room). |
| `[+R]` | **New line**, proposal, for a Street of SEC roster member (BrainOrb, Franchovy, BitBlitBoi, Shadrach). Check it against the member's opt-in scope before it ships (`CLAUDE.md`, "Story and rights"). |

Speaker in capitals, then the line. *Italics* are stage directions or captions, which nobody speaks.

## Rules this pass keeps

- **Fidelity.** No new character, place, scene or twist. Juros, the Grey Gentleman and the cat stay silent. The bedside sender stays unnamed. No later week leaks beyond what Week 1 already plants (the Atlantic branch's "one peer still answering").
- **Rights** (`CLAUDE.md`, `docs/WRITING.md`). Gigi gets **no new line**. His Monday is the original Riga material, and the room gets the jokes. Pablo speaks **only** lines on `apps/web/tests/fixtures/pablo-release.txt`. Sandwich speaks **only** his approved lines. FLX600 draws from his existing pool in `npc/flx.data.ts` and gets nothing new here.
- **Lengths.** Spoken world lines stay at 100 characters or fewer, and lock-in lines at 90 or fewer. New intro lines are written short enough for the 28 × 3 balloon. Check the wrap on a small screen.
- **Voice.** The punchline belongs to the system, the situation or the clanker. One thought per subtitle. Cut the explanation after the joke. English only, with Bitcoin, sats, Timechain and web5. No b-word and no "crypto".
- **Mystery hygiene.** The 21 seconds are the Week 1 whodunit. No new line explains the airport Wi-Fi clock before Scene 10 does. The new lines only let the player *notice* two clocks.

## Week 1 threads (all already in canon)

The new lines below are mostly callbacks. They tie existing objects together and do not create new ones.

| Thread | Planted | Paid off |
| --- | --- | --- |
| **The slice** | 01 pizza: "more slices for everyone" | 10 bedside: "They took a slice. Not a fee. A habit." |
| **Ten minutes** | 01 the meeting finished ten minutes early | 05 the photo, 08 the reassigned break, 10 "We've got ten minutes." |
| **21 seconds** | 01 the 21-tick clock, 02 airport Wi-Fi, 03 the kettle "21 seconds late" | 04 bakery, 06 tin, 10 mug tap, clock settings |
| **The mug and two taps** | 01 Scarf's desk, 04 the signal | 10 TAP TAP |
| **Spare copy** | 02 Shadrach in 4B | 07 the crate, 09 page 3 |
| **The printer** | 01 "Please wait faster", 03 the balcony printer | 10 "Even the printer." |
| **The lime** | 03 the poncha bot's first bug | every night to Friday's "Give them back." |
| **Thursday** | 05 Tó: card money comes Thursday | 08 Thursday at FIAT LUX |
| **The photo** | 05 the Grey Gentleman's flash | 08 "Monday's photo matches." |
| **The spare bolo** | 04 voucher 02 | 10 KEEP THE SPARE · D.L. |

---

## 01 · The empty slot

**Office · Branch 384.** Intro. Speech balloons 28 × 3. The bank never speaks: its paperwork does.

### Spine

*TICK.* *Your balance · Account 384.* `[G]`
*By waiting, you agreed.* `[G]`

**MANAGER** We finished ten minutes early! `[G]`
**COLLEAGUE** Great. Move the next meeting up ten minutes. `[G]`
**SCARF** What if we just… built the thing? `[G]`
*VOICE · CLICK · ACCOUNT SUSPENDED · Reason: reasons.* `[G]`
**MANAGER** Good news: more slices for everyone! `[G]`
**COLLEAGUE** Mine is see-through. `[G]`
*A seal? On a note? Who does that?* `[G]`
**MANAGER** Are you joining the 5 pm? `[G]`
*Auto reply set: Out of office. Possibly forever.* `[G]`

### Expanded pass

The scene already works as a machine. This pass gives Scarf three small beats, so the Friday call has someone at the other end that the player remembers.

After the ten minutes vanish:

**SCARF** *(low, to you)* Saved ten minutes. Watch where they go. `[+]`

*The meeting room door swings shut on the next meeting.*

After "Mine is see-through.":

**SCARF** Same pizza. More cuts. `[+]`

> Note: this is the week's first slice. It stays a pizza joke today. On Friday night the bedside message says "They took a slice." Nobody connects the two aloud.

When the orange invitation lands and the printer finally prints something useful:

**SCARF** Go. Your mug can take your meetings. `[+]`
**SCARF** It nods in all the right places. `[+]`

> Note: it sets up the mug that "still goes to meetings" (Monday chat), the window seat (Sunday inbox) and the two taps (Friday).

### DECLINE! invite pool (optional additions)

The cards stay in the bank's voice: polite, monotone, never rising. Add these to the existing pool in `cinematic/script/lines.ts` mg1. Keep each title short enough for the card.

- *Quick 5-min catch-up (60 min)* `[+]`
- *Sync on why the sync ran over* `[+]`
- *Mandatory fun (optional) (mandatory)* `[+]`
- *Reclaim your break · book via the bank* `[+]`
- *Re: Re: Re: per my last minute* `[+]`

The result line stays as it is: *{minutes} minutes kept. The bank sends a survey.* `[G]`

---

## 02 · Fourteen cables

**Flight · Funchal airport.** Intro, then the forecourt. Shadrach is the man in 4B.

### Spine

**PILOT** Weather at destination: annoyingly nice. `[G]`
**ATTENDANT** Reminder: your laptop is not a flotation device. `[G]`
**SHADRACH** gm! I'm Shadrach. `[G]`
**PLAYER** Same zine? `[G]`
**SHADRACH** I keep a spare copy. `[G]`
**SHADRACH** You can copy every page of my guide. `[G]`
**PLAYER** Even your seal? `[G]`
**SHADRACH** The print, sure. The stone stays with me. `[G]`
*STONE: keep it. Never lend it. · PRINT: show it to anyone.* `[G]`
**PILOT** Bit of wind. Please hold on to your coffee. `[G]`
**PLAYER** Do we clap? `[G]`
**SHADRACH** Can I clap in sats? `[G]`
**SHADRACH** My AI agents saved me six hours. `[G]`
**PLAYER** Where did they go? `[G]`
**SHADRACH** Six new meetings. See you on deck. `[G]`
*It came last. Of course. · Unclaimed.* `[G]`
**GUIDE** All of Madeira. Four hours. Go. `[G]`
*Airport Wi-Fi joined. Clock set. Welcome.* `[G]`

> Note: leave the Wi-Fi caption exactly as dull as it is. It is the murder weapon of the week. A joke here would make players look at it.

### Expanded pass: cabin

One added exchange after the seal stamp. Shadrach stays slow and low, the archivist and not the lecturer.

**PLAYER** What if someone copies the print? `[+]`
**SHADRACH** Then they own a very nice picture. `[+R]`

During the descent, one line for the cabin crew, who already have a comedy rhythm:

**ATTENDANT** Please stow your seed phrase. Then forget where. Kidding. Don't forget. `[+]`

> Note: it echoes the existing safety card ("secure your own seed phrase before assisting others") and never asks the player to type anything. Cut it if the cabin runs long.

### Expanded pass: the kiosk

Dona Graça is warm, unhurried and a little amused. The bank reads its receipt in its monotone. Her sign reads *SATS · STAMPS · SIM CARDS*.

**DONA GRAÇA** Card? The bank wants its cut first. Then you're free. `[G]`

*Receipt: Swap 100.00 € · Abroad fee (same currency) 2.75 € · Fee for the fee 0.21 € · Thank you for your time.* `[G]`

**YOU** Fee for the fee? `[+]`
**DONA GRAÇA** They charge you for being charged. Very thorough people. `[+]`

*Her phone points at yours. Orange square. Ping.* `[G]`

**DONA GRAÇA** Phone to phone. Nobody in between. Not even a stamp. `[+]`
**DONA GRAÇA** Euros, they print. These, nobody prints. Not even me. `[G]`

*+100,000 sats. That was the bank's last fee.* `[G]`

**Kiosk barks** (if the player lingers; 30 s apart):

- **DONA GRAÇA** Bica? Bica. `[D]`
- **DONA GRAÇA** Change? I have sats. `[D]`
- **DONA GRAÇA** SIM card, stamp or sats. Only one of them can't be printed. `[+]`

### The scooter

*Same seal. No name.* `[G]`
*Yours for six weeks. Orange, like everything good.* `[G]`
*Trailer is for antennas. Not for people. Mostly.* `[G]`
*Key in the ignition. Of course.* `[G]`

Nothing to add. The note is the joke and the scooter is the reply.

---

## 03 · The house has accepted your request

**Sunday · Old Town flat.** CATCH!, the clanker, dinner, the flat stops, the first night's poncha.

### Spine

**FRANCHOVY** New flatmate? Catch. `[G]`
**FRANCHOVY** Self-custody takes practice. `[G]` *(miss)*
**BRAINORB** Meet my AI assistant, LGTM. Looks Good To Me. `[G]`
**BRAINORB** LGTM, did you test the key? `[G]`
**LGTM** Yes. The photo opened first time. `[G]`
**FRANCHOVY** I cook. If your agent says dinner's ready, ask me first. `[G]`
**BRAINORB** Enjoy the quiet. Cruise ship Tuesday. Then the lane is a queue. `[G]`
**BRAINORB** Kick-off tomorrow at nine. Gigi, the annex. LGTM set four alarms. `[G]`

### Expanded pass: the photo of the key

The best joke of the evening lands, and then the scene stops. One optional tail on **T at BrainOrb** before dinner gives the player the reaction they want to have:

**YOU** You took a photo of my key? `[+]`
**LGTM** For safekeeping. It is in the cloud. Several clouds. `[+]`
**BRAINORB** We'll change the lock. And the clanker's settings. `[+R]`

> Note: this is a key lesson with no lesson in it. "Several clouds" does the explaining.

### Expanded pass: dinner

Franchovy wants everyone fed and out of the door. He checks an AI prediction against dinner. Optional **T at Franchovy** at the table:

- **FRANCHOVY** Garlic, fish, rice. Three ingredients. Zero agents. `[+R]`
- **FRANCHOVY** LGTM said twelve minutes. The fish said nine. The fish was right. `[+R]`
- **FRANCHOVY** Plates back in the kitchen. The clanker "tidies" by forwarding them. `[+R]`

Optional **T at BrainOrb**:

- **BRAINORB** I came to make tea. I'm now running the flat's group chat. `[+R]`
- **BRAINORB** Four alarms. One for you, three in case LGTM snoozes itself. `[+R]`

### The flat stops (Look around)

These stops exist in `flat/home.data.ts`. Each one gets one extra closer at most, so the tour stays under a minute.

**Courtyard**
**FRANCHOVY** I asked the clanker to put on a record. `[G]`
**BRAINORB** It published our address as a TXT record. `[G]`
**FRANCHOVY** Anyway, the neighbours brought wine. `[G]`

**Living room**
**YOU** Which laptop is playing the music? `[G]`
**BRAINORB** Unplug one. If the music stops, plug it back in. `[G]`
**LGTM** Balcony printer offline. Music unaffected. `[G]`
**YOU** Why was it printing the lyrics? `[G]`
**LGTM** You asked for karaoke. The neighbours are on verse two. `[G]`

**Your room**
**YOU** Someone left a towel and the Wi-Fi password on my pillow. `[G]`
**FRANCHOVY** The long one is the password. `[G]`
**YOU** The towel is longer. `[+]`
**FRANCHOVY** Then it's a very secure towel. `[+R]`

**Kitchen**
**FRANCHOVY** There were twelve pastéis. I left you two. `[G]`
**LGTM** I have accepted all cookies. `[G]`
**YOU** My phone says the kettle boiled. It's still quiet. `[G]`
**LGTM** The kettle is 21 seconds late. I've marked it absent. `[G]`

> Note: the kitchen already plants the 21 seconds, and the clanker blames the kettle. Add nothing here. It is the cleanest clue in the game.

### Night · the first poncha

**BRAINORB** We built a poncha bot. You get to name the first bug. `[G]`
**YOU** LGTM, squeeze gently. `[G]`
**FRANCHOVY** My glass just sneezed. `[G]`
**LGTM** What shall I call the bug? `[G]`
**YOU** Saúde. `[G]`

*The lime's first flight. It will fly every night this week.*

**Bed help:** **BRAINORB** Bed is behind the door. E at the door. LGTM set the alarms already. `[G]`

**Inbox (optional):** **SCARF** Made it? Your mug is still here. I gave it your window seat. → **YOU** How's the view? → **SCARF** It's looking down on the interns. `[G]`

---

## 04 · A walk with a rental agreement

**Monday · Sé Bakery message → cowork annex → kick-off → Gigi at the door → Lido → promenade → tunnel.**

### Spine

**DONA LURDES · SÉ BAKERY** One bolo do caco. Coffee machine says PAID. It never lies. The milk, sometimes. `[G]`
*Voucher 01: PAID 08:59:39 · Phone: EXPIRED 09:00:00*
**YOU** Cancel. Retry with voucher 02. `[G]` → **DONA LURDES** You cancelled. It paid anyway. Two bolos. One mouth. `[G]`
**YOU** Keep the slip. Trust the till. `[G]` → **DONA LURDES** One bolo. If your phone complains, show it the receipt. `[G]`
*PHONE · 09:00:00: ANNEX 08:59:39 · LOCKED* `[G]`
**JIN** Annex open! Kick-off! `[G]`

### Expanded pass: two clocks, no conclusion

Dona Lurdes is the first local who trusts a machine more than the player's phone, and she is right. Give her one more line on each branch. Neither line explains anything.

After **Retry**:
**DONA LURDES** The spare goes in a box with your initials. Bolos don't expire. Phones do. `[+]`

After **Trust the till**:
**DONA LURDES** The till was here before your phone. It will be here after. `[+]`

> Note: the first line plants the box with "D.L." on it that Sandwich sleeps on in Scene 10 (KEEP THE SPARE / RESERVED · D.L.). It names no clue.

At the locked annex door, one player thought, said before Jin's call:

**YOU** My phone says nine. The door says not yet. `[+]`

### The kick-off

Gigi's talk is the original Riga material with its captions and credits. **No new line goes into it.** Pablo's one reply in the room is released and stays:

**PABLO** The Time-Savings Bank encrypts too. It keeps the keys. `[L]` *(slide 7)*

"Jokes go to the room." These are the room's lines, in the clanker's mouth, whispered between slides at most twice. They mock the clanker, never the talk:

- **LGTM** *(whisper)* Taking notes. Notes taken. Notes summarised. Notes lost. `[+]`
- **LGTM** *(whisper)* I've rated this talk five stars. I haven't heard it yet. `[+]`

### Scarf's chat (existing choice, new tails)

**SCARF · OFFICE CHAT** Your phone says I'm late. Coffee Friday? Ten minutes. `[G]`

**Reply 1:** **YOU** Friday. Two taps on your mug. `[G]`
**SCARF** One tap back. Your mug still goes to meetings. `[G]`
**SCARF** I'll brief the mug. `[+]`

**Reply 2:** **YOU** LGTM, book us a call. `[G]`
**LGTM** Private call booked. Everyone's been notified. `[G]`
**SCARF** Why did the printer just accept a meeting? `[+]`

> Note: reply 2 now plants Friday's "Even the printer." The player can see it coming. LGTM can't.

**After the talk (released):**
**PABLO** You're in. Walk at 16:30 from the Lido. Gigi leads. `[L]`
**PABLO** Gigi waits by the cowork door. E at Gigi when you're ready. `[L]`

### Gigi at the door, the rabbit

*A white rabbit looks back. His tag reads "JUROS · IF FOUND, WALK ME."* `[G]`
**LGTM** Rabbit approved. All tests passed. Total tests run: zero. `[G]`
**PABLO** Gigi. Door. E. The rabbit hates waiting. `[L]`

> Note: "Juros" is Portuguese for interest, and the Walk's "compound walks" line pays it off. Nobody explains it. That is the joke for the people who get it.

### The rental and the ride west

**BITBLITBOI** 500 sats, one tap. The bank would still be printing a form. `[G]`
**BITBLITBOI** Press E on the promenade. No queue. No KYC. No walking on the Walk. `[G]`
**SHADRACH** West, through the rock. I keep a copy, in case. `[G]`

Ride banter, existing:

**BITBLITBOI** The rental settled before my foot left the ground. I traced it. `[G]`
**YOU** You traced a scooter rental? `[G]`
**BITBLITBOI** I trace everything. Ask my toaster. `[G]`

**BITBLITBOI** How many stops did Juros plan? `[G]`
**SHADRACH** Compound walks. Every stop adds a stop. `[G]`

**YOU** Next stop, the market? `[G]`
**SHADRACH** Tuesday. Sardine tin under the flowers. `[G]`

One new exchange for the stretch between the selfie herd and the tunnel, with the same two riders:

**BITBLITBOI** The rabbit picks a lane and holds it. Better than most protocols. `[+R]`
**SHADRACH** Nobody gave it a map. It made its own. `[D]` *(earlier `walk/walk.data.ts` banter)*

Tourists (existing, behaviour only):

**TOURIST** Group seven! All of Madeira by six, then the buffet! `[G]` → **SHADRACH** Four hours for the island. Bold. `[G]`
**TOURIST** Wait, wait, one more with the sea. And one with me. And the sea. `[G]` → **BITBLITBOI** Forty photos of one wave. Full backup. `[G]`
**TOURIST** It is cloudy, I do not need cream. `[G]` → **BITBLITBOI** Clouds let the UV through. I checked. Lobster by dinner. `[G]`

Leash lines stay as they are ("The rabbit went the other way. The rabbit is always right." `[G]`).

---

## 05 · The group photo

**Monday evening · Câmara de Lobos → taxi home → flat.**

### Spine

**FRANCHOVY** Follow the smoke to my table. No app needed. Smoke never hallucinates. `[G]`
**FRANCHOVY** Friday. Coffee with Scarf before the bank calls our number. Here's the list. `[G]`
*CLICK. My calendar. Friday. Ten minutes.* `[G]`
**FRANCHOVY** Grey Gentleman. His bank sells your free time to your boss. He just spotted ten minutes. `[G]`
**YOU** Why get a bank ticket? `[G]` → **FRANCHOVY** Take a ticket Thursday. Let's see what comes first on Friday. Coffee or your turn? `[G]`
**YOU** Did he get my good side? `[G]` → **FRANCHOVY** He cropped you out. All he wants is the gap in your calendar. `[G]`

### Expanded pass: the photograph

The Grey Gentleman stays silent. A flash, a cropped photo and the bank's caption do the talking. These are new captions for the side-by-side, the **YOUR PHOTO** and **BANK COPY** cards:

- *YOUR PHOTO · Câmara de Lobos · seven people, one grill, one rabbit* `[+]`
- *BANK COPY · Subject: 1 gap · Friday · 10 min · Faces: not required* `[+]`

Franchovy's list, read aloud as the player takes it (optional, one line per item, Franchovy's handwriting):

**FRANCHOVY** Coffee: Tuesday, market. Adapters: Wednesday, harbour. Ticket: Thursday, the grey place. `[+R]`

> Note: it is the week's route in one breath. The three items are canon (coffee, adapters, bank ticket). No step is new.

### Zé at the grill

Zé is warm and dry, with few words. He can explain a network without leaving the fire. His existing pool comes first:

**ZÉ** Hand-grilled. No agent touched it. You can taste the difference. `[G]`
**ZÉ** E pays in sats. 2 pays with a story. Bad stories welcome. `[G]`
**ZÉ** Poncha? Cash, sats or a story. `[G]`

**Reply E (sats):** *Paid 3,000 sats · fee 1 sat.*
**ZÉ** Sats. Good. They don't need a week to find me. `[+]`

**Reply 2 (a story).** The existing exchange stays the default:
**YOU** Once upon a time I had a desk job. The end. `[G]`
**ZÉ** That story was terrible. Drink anyway. `[G]`

Two more stories rotate in for replays and rematches:

**YOU** I once saved ten minutes. A bank kept them. `[+]`
**ZÉ** Short, sad and true. That's a full poncha. `[+]`

**YOU** My boss moved my lunch into a meeting. `[+]`
**ZÉ** Here, lunch moves into a skewer. Drink. `[+]`

**Grill barks** (existing and drafts first):

- **ZÉ** Smoke on the hill means food. Oldest network on the island. `[G]`
- **ZÉ** Laurel stick, salt, fire. Version one. Never needed an update. `[G]`
- **ZÉ** Short? Pay me Friday. I trusted people before the banks did. `[G]`
- **ZÉ** Skewer or skewer? `[D]`
- **ZÉ** More meat, less meeting. `[D]`
- **ZÉ** The card machine takes a cut and a week. I take a skewer and a minute. `[+]` *(from `ARRIVAL-V3.md` §4.4: "Zé refuses cards")*

Passing cruise group (existing): **TOURIST** Fishing village. Done. Next. `[G]`

FLX600 is at the long table. If he speaks, it is one quip from his existing pool, with the existing "FLX, no." reactions. Nothing new.

### CONVINCE! · Senhor Tó (P, the taxi home)

Tó is grumpy, then warm. His sentences restart like a braking taxi, and he wins the jokes. The talk is complete in `taxi/talk.data.ts` and stays as it is:

**TÓ** Card or cash. `[G]`
**YOU** Sats? Lightning? `[G]`
**TÓ** Lightning is for storms. My nephew says that word. My nephew also says he is a DJ. `[G]`

| Objection | Everyday answer → Tó | Other answers → Tó |
| --- | --- | --- |
| "Card takes a minute. Cash takes no minute. Why your thing?" `[G]` | "Card takes a cut. Sats arrive whole." → "My bank once charged me for the letter explaining the charge." `[G]` | "It's cash, but it fits through a phone." → "I've got a coin in the seat rail. Can it get that out?" · "A layer-two network of payment channels." → "Senhor, my meter understood that better." `[G]` |
| "And when do I see it? Card money comes Thursday." `[G]` | "Now. Before you close the boot." → "Then I can pay for Monday's petrol on Monday. Imagine that." `[G]` | "I'll show you the green tick on my phone." → "Your phone says you paid. Mine says whether I can buy petrol." · "In a few seconds. Give or take twenty-one." → "Fine. I'll start the meter twenty-one seconds early." `[G]` |
| "Euros I know. The bank tells me what they're worth." `[G]` | "And who prints more euros? Not you." → "My bread cost one euro. Now two. Same bread." `[G]` | "Which bought more bread, your first fare or your last?" → "First fare, six rolls. Today, four. Same hill. Same bakery." · "Half the Old Town takes it." → "Half the Old Town also takes poncha at ten in the morning." `[G]` |

**TÓ** The last letter is a gift. `[G]`
Shortcut: **YOU** Your rear window says "Lightning here". `[G]` → **TÓ** That sticker? My nephew. I thought it was a parking permit. `[G]`
**TÓ** Fine. Sats. Where to? `[G]` → **YOU** Where the pin says. I will point. `[G]` → **TÓ** Pointing is free. Waiting is not. Get in. `[G]`

**The ride.** Existing ride lines, then drafts, then two new ones for the tunnel back to Funchal:

- **TÓ** That's it? No 'card not read'? No Thursday? `[G]`
- **TÓ** Taxi: P. Sats only. Don't tell my cousin. `[G]`
- **TÓ** Madeira has two speeds: uphill and brakes. `[G]`
- **TÓ** My cousin sells tokens. We do not invite him to dinner. `[G]`
- **TÓ** Seatbelt. I brake for goats. `[D]`
- **TÓ** Card or cash. Or… fine. `[D]` *(the next time he picks the player up)*
- **TÓ** My bank pays me on Thursday. Tonight I got paid before the tunnel. Strange feeling. `[+]`
- **TÓ** My nephew will hear about this. No. He won't. He'll say he told me. `[+]`

> Note: the second new line is Tó in one breath: he starts, brakes, restarts. The nephew and Thursday are both canon.

### Night · the flat

**BRAINORB** I gave the clanker the bakery's payment code. Try it. `[G]`
**LGTM** Sending one lime. `[G]`
**LGTM** Delivery timed out. Retry? `[G]`
**YOU** BrainOrb, is that a lime in your glass? `[G]`
**BRAINORB** Yes. Last time I pressed retry we had to repaint. `[G]`

**Bed help:** **BRAINORB** LGTM set an alarm for Wednesday, six. I did not stop it. `[G]`

> Note: "timed out, retry?" mirrors the morning's bakery choice in the poncha. It costs a lime instead of a bolo. Leave it unexplained.

---

## 06 · The oldest network in Funchal

**Tuesday · Market Hall coffee stall → Fátima's flower stall → sardine tin relay.**

### Spine

**FRANCHOVY** Market Hall, the coffee stall. One kilo. Not the bag with flags. `[G]`
**VENDOR** For the cruise ship or the live demo? For a live demo you'll want the whole kilo. `[G]`
*1 / E: Show your fob   2: Just the coffee* `[G]`
**VENDOR** The orange key! Last year a clanker ordered the beans one at a time. `[G]` *(fob)*
**VENDOR** One kilo. It rides in the box, not in your arms. `[G]` *(scooter near)*
**VENDOR** My nephew will deliver. He knows who's still got his extension lead. `[G]` *(no scooter)*

### Expanded pass: the vendor

The fob "changes the conversation", but not the price (10,000 sats either way). Give the vendor the line that says so, and a tail for **Just the coffee**:

After **Just the coffee**:
**VENDOR** No key? Same kilo. Same price. Less gossip. `[+]`

After either, as the sats land:
**VENDOR** Ten thousand sats. Same for the fob and the face. I'm a market, not a bank. `[+]`

**Stall barks:**

- **VENDOR** Bag with flags is for the cruise ship. They like flags. `[+]`
- **VENDOR** Smell first. Then pay. Then argue. In that order. `[+]`

### Fátima and the sardine tin

Fátima runs the flower stall. Her sister, who "passes everything on", is only ever mentioned. This pass keeps it that way.

**FÁTIMA** Like my sister. Passes everything on. The tin tells you when. `[G]`
*Relay message* `[G]`
*Boxed: "Coffee on the way. Wake the clankers."* → *Clanker awake. It brewed the receipt. Keep the strip.* `[G]`
*Nephew: "One kilo for the flat. Can you pick it up?"* → *Nephew on foot. Proof of walk. Keep the strip.* `[G]`
*TUE · Same ping    Tin 08:32:00    Phone 08:32:21* `[G]`
**YOU** That tin's 21 seconds slow. Same as the bakery. They've never met. `[G]`

> Note: the player's line is a wrong conclusion. That is why it is good. Do not let anyone correct it this week.

**Optional T at Fátima**, before or after the relay:

- **FÁTIMA** The tin blinks. Someone hears. Someone passes it on. Older than phones. `[+]`
- **FÁTIMA** Gossip is free. Flowers are not. `[+]`
- **FÁTIMA** Two hops? My sister does it in one. Usually to the wrong person. `[+]`

**After the relay, if the player stares at the strip:**
**FÁTIMA** Keep it. Paper remembers. People argue. `[+]`

### Night · the flat

**FRANCHOVY** I asked it to put a little twist on top. `[G]`
**LGTM** Trying on the lime. `[G]`
**YOU** Is the whisk wearing a hat? `[G]`
**BRAINORB** It's asked me to take a picture. `[G]`
**LGTM** For my job application. The sardine tin needs a night shift. `[G]`

**Bed help:** **BRAINORB** E at the door. Come see what the whisk is wearing. Six comes early. `[G]`
**Inbox (optional):** **SCARF** The tin and the bakery both disagree with your phone? Put the slips together. `[G]`

---

## 07 · Verified by the author

**Wednesday · 06:00 at the annex → harbour mole.** This is the clip morning: the empty courtyard, the cat and one ball nobody hits. No music.

### Spine

**BRAINORB** Six sharp. Table tennis. Mandatory. The notice says so. It has a picture of Gigi. `[G]`
**BRAINORB** LGTM signed it as "send links now". That was the instruction. `[G]`
*New notice · Gigi · Replacement · Gigi* `[G]`
*Both match Gigi. At 06:00 the cat is your only opponent.* `[G]`
**BRAINORB** I faked it. I wanted one game before everyone got good. `[G]`
**LGTM** I had the notice independently reviewed. `[G]`
**YOU** By whom? `[G]` → **LGTM** Me. In a private tab. The cat abstained. `[G]`
**YOU** Can a signed receipt be wrong? `[G]` → **LGTM** I signed "I am a dolphin". Check the seal. Then check for fins. `[G]`
**LGTM** Checked the seals for you. BrainOrb. LGTM. `[G]` *(helper)*

> The shipping notice hangs under Gigi's name and seal. Every word on it needs Gigi's release (`week1/heist/lines.data.ts`). **This pass adds nothing to the notices.**

### Expanded pass: the dawn courtyard

The clip stays silent: ball, cat, yawn. Every new line below plays only **after** the player turns from the board, never over the clip.

**Optional T at BrainOrb**, before the confession:

- **BRAINORB** Nobody's good at 06:00. That's the whole strategy. `[+R]`
- **BRAINORB** I brought two paddles. One is for whoever believed the notice. `[+R]`

After the confession, one new tail. It is a reply the player can pick after the existing two:

**YOU** So who did the picture? `[+]`
**LGTM** Gigi's face. BrainOrb's key. My enthusiasm. `[+]`
**BRAINORB** Troublemaker's honour. I'll sign the apology properly. `[+R]`

> Note: "Troublemaker's honour" is BrainOrb's existing phrase from the lock-in room. Here it lands two days early, on purpose.

### The crate on the mole

**SHADRACH** Remember seat 4B? Always keep a spare copy. `[G]`
**SHADRACH** The crate is on the mole. Two digits. The board knows them. `[G]`
*Two digits. Keys 0-9, E to try. Stuck? Shadrach reads notices for a bica.* `[G]`
**SHADRACH** Two digits. It's on the board you keep ignoring. `[G]` *(unread)*
**SHADRACH** 06? That's BrainOrb's notice. Whose seal did you trust? `[G]` *(decoy)*
**SHADRACH** Seat 4B. Same lion, different paper. A bica for my spare copy? `[G]`
**SHADRACH** Twenty-one. I checked the seal twice. I'll check the coffee twice too. `[G]`
**LGTM** Tested all 100 codes. It's 21. My security audit recommends a third digit. `[G]`
*KLACK. Adapters. Every plug on the island fits now.* `[G]`

**Optional T at Shadrach on the mole:**

- **SHADRACH** Spare zine, spare seat, spare adapters. I travel light. In copies. `[+R]`
- **SHADRACH** The old net had guestbooks. This one has crates. Same idea, more salt. `[+R]`

**Wrong code, rotating with the existing "Not that. Two digits. The board.":**

- *Not that either. The board has the answer. The board is very patient.* `[+]`

### Night · the flat

**BRAINORB** Shadrach says we should try peer-to-peer. Your serve. `[G]`
**LGTM** Looking for a peer. `[G]`
**FRANCHOVY** Mine! … Oh. `[G]`
**BRAINORB** Direct delivery. No server required. `[G]`
**YOU** I just served. I'd quite like my lime back. `[G]`

**Inbox (optional):** **BRAINORB** Fine. I faked the notice. Can we still play on Friday? → **YOU** Only if you bring the ball. → **BRAINORB** I've just ordered one. Singular. I checked. `[G]`

---

## 08 · The fee

**Thursday · FIAT LUX.** The bank is the only voice: polite, monotone, never rising. The fee is the wait.

### Spine

**FRANCHOVY** FIAT LUX, the grey branch. E at the door. Take a number. `[G]`
*Ticket machine · Free tickets. No account needed. Just your time.* `[G]`
**BANK** Tickets are free. The fee is your time. `[G]`
**BANK** Monday's photo matches. Your Friday coffee break has been reassigned to a quick sync. `[G]` *(photo flag)*
*Ticket 9999 · Estimated wait: one halving. LGTM ran John McAfee's antivirus. It quarantined the bank.* `[G]`
*Now serving: 0001. Your number: 9999.* `[G]`
*Drawers 01–20 empty. LGTM has declared the entire cabinet empty.* `[G]`
*LGTM: "A letter!" You shake the empty envelope. "Air mail."* `[G]`
*Drawer 27 · Sé Bakery · Voucher 01 · Till stamp 08:59:39.* `[G]`
*Atlantic branch 06 · Depth 60 m. Bank offline. One peer still answering.* `[G]`
*Ticket 9999. The till stamped the order. My phone called time.* `[G]`
**BANK** Closed for lunch. To save you time, we've also closed tomorrow. `[G]`
*DING. A sign flips over: BACK IN 5 MIN. The sign is older than the web.* `[G]`

> Note: the Atlantic line is the only forward hook in the week. Leave it in caption grey and give it no reaction line.

### Expanded pass: the waiting-room announcements

The twenty-second wait is the scene. Fill it with the bank's own voice, one line every six seconds, in time with the display. Nobody answers.

- **BANK** For faster service, please wait more efficiently. `[+]`
- **BANK** Please do not photograph the staff. The staff will photograph you. `[+]`
- **BANK** This branch is now paperless. Please take a paper ticket. `[+]`
- **BANK** Your time is valuable to us. We keep it somewhere safe. `[+]`

> Note: the first line echoes the office printer in Scene 01 ("Waiting is idle time. Please wait faster."). The second echoes Monday's photo. Both callbacks pay off without anyone pointing at them.

### Expanded pass: LGTM in the drawers

*Enter the matrix · scan drawers* `[G]`

**LGTM** Entering the matrix. The matrix is a filing cabinet. `[+]`
**LGTM** Drawer 13 skipped. For luck. Also for speed. `[+]`
*Check the next ten* `[G]`
**LGTM** Ten more? That's a whole sprint. `[+]`

### The player's exit

Keep the ticket and leave whenever you like. One optional thought on the street, said only if the player kept the ticket:

**YOU** Twenty seconds, no service, one ticket. Still cheaper than a card. `[+]`

### Night · the flat

**FRANCHOVY** I got the clanker a job at FIAT LUX. `[G]`
**LGTM** Now serving ticket 9999. `[G]`
**BRAINORB** Hey! That was my lime. `[G]`
**LGTM** You accepted a variable rate. `[G]`
**FRANCHOVY** It varies. Sometimes I get his chair. `[G]`

**Bed help:** **BRAINORB** E at the door. We saved you a glass. Demo Day tomorrow. `[G]`
**Inbox (optional):** **FRANCHOVY** FIAT LUX? Take a number and a book. → **YOU** A long book? → **FRANCHOVY** Bring the author. You'll have time for questions. `[G]`

---

## 09 · Proof of Coffee

**Friday · 08:30 lock-in → 13:00 courtyard match → 14:00 demo.** The room speaks in captions (90 characters or fewer). The grey agent speaks as **AGENT TSB/21/b**.

### Spine (abridged; the full room is `lockin/rooms/w1.ts`)

**BRAINORB** My clanker LGTM installed a free plugin last night. It was grey. `[G]`
**FRANCHOVY** Free and grey. Noted. Told you clankers eat anything. `[G]`
**AGENT TSB/21/b** PROOF OF COFFEE v0.3. Payments now handled by the Time-Savings Bank. `[G]`
**AGENT TSB/21/b** A master key. Opens every lock. Trust us. `[G]`
*The boxes ignore the bank. There is no master key here.* `[G]`
**AGENT TSB/21/b** Lost your key? Tell us your 24 words. We keep them safe. `[G]`
*He pins them to the board. For safekeeping.* `[G]`
**SHADRACH** Then it's not your key any more. I watched the old net learn that. `[G]`
**SHADRACH** Page 3? I kept the old one. Here. `[G]`
**NODE** Rule 1: at most 3 new coins a page. PTOOEY. `[G]`
**BRAINORB** My bots diagnosed each other with AI psychosis. I hired a third for a second opinion. `[G]`
*The cat sleeps on the router. The router is warm. Nobody moves the cat.* `[G]`

**Sandwich's takeover.** He speaks only his approved lines (`lockin/sandwich.ts`), ending in "It's a agent." `[L]`. **No line is added to him.** The clanker does the over-explaining around him.

### Expanded pass: the room's idle captions

These are additions to the existing pool, for a player who stands still for more than 20 seconds. They stay in the room's dry voice and never give a hint:

- *The Verify-o-matic hums. It has opinions. They are green or red.* `[+]`
- *The money printer purrs at you. You do not purr back.* `[+]`
- *The bank's clock. It runs ten times too fast. It is their only product.* `[G]` *(existing `clockLook`; the anchor for the pool)*
- *The cat has not moved. The cat is load-bearing.* `[+]`

### The courtyard match (released lines only)

**PABLO** Welcome match. First to 3, win by 2. Beat me once. `[L]`
**PABLO** Again. First to 3. I go easy on nobody. Mostly. `[L]`
**PABLO** Coffee hand. Fair is fair. Still first to 3. `[L]`
*BOING! The first serve hits the orange tape. The ball kicks sideways.* `[G]`

Use the released commentary pool as it is ("Point to me. Banco Lentíssimo would take three working days for that." `[L]`, "Tied. This is now a governance discussion." `[L]`). LGTM takes the paddle after three losses. Its existing lines carry it.

**LGTM at the paddle (new):**
- **LGTM** Paddle acquired. Strategy: return every ball. Status: optimistic. `[+]`
- **LGTM** Point lost. Logged as a feature of the table. `[+]`

### The demo

The show is complete in `lockin/rooms/w1.ts` `SHOW`. It has the montage, "Demo 4 of 21: you.", the three pitches, the dare and the glitches. The only addition is two heckles from the room. **COHORT** is an existing speaker. Use at most one heckle per show, after "Row four is lost." `[G]`:

- **COHORT** Does it do decaf? `[+]`
- **COHORT** Can the bank have a coffee? `[+]` → *Coupon refused. Not in the book.* `[G]`

> Note: the second heckle sets up the existing coupon line, so the grey agent's best joke gets a feed.

---

## 10 · That slot is taken

**Friday evening · courtyard grill → Scarf's call → the evidence → the flat → the bedside.**

### Spine

**PABLO** The grill is in the courtyard. E at Zé. The first skewer is free. `[L]`
**PABLO** My console says six thirty. Your phone owes me 21 seconds. `[G]` *(see the rights note below)*
**SCARF · INCOMING CALL** TAP TAP. The bank booked a quick sync over our coffee. `[G]` *(two-taps route)*
**SCARF · INCOMING CALL** TAP TAP. LGTM invited the entire office. Even the printer. `[G]` *(LGTM route)*
**YOU** Tap back. / **YOU** TAP. My phone's in the coffee. / **YOU** Grill on speaker. `[G]`
**ZÉ** SSSSSS. The boss is trying to mute a sausage. `[G]`
**PABLO'S HANDHELD · REPLAY** One order. One bolo. Sandwich has been guarding it in his sleep. `[G]`
**PABLO'S HANDHELD · REPLAY** Both vouchers cleared. Sandwich has slept on my spare bolo since Monday. `[G]`
**YOU** Open clock settings. `[G]` → **CLOCK · AIRPORT_WELCOME_FREE_WIFI** Airport Wi-Fi set my clock 21 seconds fast. Scarf was on time. `[G]`
**YOU** Bill the bank 21 s. `[G]` → **CLOCK** Claim denied. Last clock sync was Airport Wi-Fi. Your phone ran fast. `[G]`
**SCARF** Am I late? `[G]`
**YOU** No. We've got ten minutes. `[G]`

### Expanded pass: the free skewer

**ZÉ** Free. Don't tell the bank. They'll invent a fee for it. `[+]`
**ZÉ** Then a fee for the fee. `[+]`

> Note: this is the receipt from Scene 02, spoken by the one man on the island who never charged for anything that week.

### Expanded pass: Scarf's call (existing three replies, new tails)

**After "Tap back."** (two-taps route):
**SCARF** There it is. Two taps, one back. Like the old desk. `[+]`

**After "My phone's in the coffee.":**
**SCARF** Your phone went quiet. Best meeting I've had all year. `[+]`

**After "Grill on speaker."** (Zé's sausage line plays first):
**SCARF** He's asking if the sausage can share its screen. `[+]`

> Note: none of the tails mention the clock. The handheld and the clock settings do that a beat later. The call is the punchline. The evidence is the proof.

### The clock, and the line that ends the week

After the clock settings line, **hold two seconds of grill sound**. Then:

**SCARF** Am I late? `[G]`
**YOU** No. We've got ten minutes. `[G]`

**Add nothing after it.** This is the line the whole week was built to earn. The next sound is the grill.

### Night · the last poncha

**BRAINORB** Last patch. I taught it to clear the table. `[G]`
**LGTM** Saving time. `[G]`
**FRANCHOVY** There goes my lime. `[G]`
**LGTM** I can save you ten minutes if you all go straight to bed. `[G]`
**YOU** Give them back. We were using those. `[G]`

> Note: LGTM offers exactly what the Grey Gentlemen sold all week, ten minutes saved, and the player refuses. The clanker has become the bank for one line and never notices.

### The bedside

*Message 1 · Message 2:* "They took a slice. Not a fee. A habit. Hold what you hold." `[G]`
*Inspect seal* → *Orange seal. It fits the key and these exact words. Whoever holds that key wrote this.* / *Grey seal. It does not fit the key. Someone copied the words.* `[G]`
*Sleep on it* `[G]`
**YOU** No name. Just a key. Someone wants to be known by it. `[G]`

**Nothing is added here.** The two messages stay word for word identical, the sender stays unnamed and the seal carries the clue (`docs/WRITING.md`). The slice from Scene 01's pizza is now on the nightstand, and nobody says so.

**The receipt** (end card, existing): *Time saved for the bank: 0 min. Time spent together: 10 min.* `[G]`

---

## Bark pools by speaker

Pools for **T** and ambient play, drawn from the scenes above. They follow the existing bark rules: 3 to 5 lines per speaker, 30 s apart, never over a voice beat or a phone push, and never as an answer in a dialogue.

| Speaker | Pool |
| --- | --- |
| **Dona Graça** (kiosk) | "Euros, they print. These, nobody prints. Not even me." `[G]` · "Bica? Bica." `[D]` · "Change? I have sats." `[D]` · "SIM card, stamp or sats. Only one of them can't be printed." `[+]` |
| **Dona Lurdes** (Sé Bakery, messages only) | "One bolo do caco. Coffee machine says PAID. It never lies. The milk, sometimes." `[G]` · "The till was here before your phone. It will be here after." `[+]` |
| **Senhor Tó** | "Madeira has two speeds: uphill and brakes." `[G]` · "My cousin sells tokens. We do not invite him to dinner." `[G]` · "Seatbelt. I brake for goats." `[D]` · "Card or cash. Or… fine." `[D]` · "My nephew will hear about this. No. He won't. He'll say he told me." `[+]` |
| **Zé** | "Smoke on the hill means food. Oldest network on the island." `[G]` · "Laurel stick, salt, fire. Version one. Never needed an update." `[G]` · "Skewer or skewer?" `[D]` · "More meat, less meeting." `[D]` · "The card machine takes a cut and a week. I take a skewer and a minute." `[+]` |
| **Vendor** (Market Hall) | "The orange key! Last year a clanker ordered the beans one at a time." `[G]` · "Bag with flags is for the cruise ship. They like flags." `[+]` · "Smell first. Then pay. Then argue. In that order." `[+]` |
| **Fátima** | "Like my sister. Passes everything on. The tin tells you when." `[G]` · "Gossip is free. Flowers are not." `[+]` · "Keep it. Paper remembers. People argue." `[+]` |
| **Bank** (FIAT LUX) | "Tickets are free. The fee is your time." `[G]` · "For faster service, please wait more efficiently." `[+]` · "This branch is now paperless. Please take a paper ticket." `[+]` · "Your time is valuable to us. We keep it somewhere safe." `[+]` |
| **LGTM** | "Wrong way. I checked. Twice. The arrow agrees with me." `[G]` · "The goal is the other way. P calls a taxi. I would, but no hands." `[G]` · "Entering the matrix. The matrix is a filing cabinet." `[+]` · "Paddle acquired. Strategy: return every ball. Status: optimistic." `[+]` |
| **Franchovy** | "Dinner is here. Not down there. The food does not travel." `[G]` · "Garlic, fish, rice. Three ingredients. Zero agents." `[+R]` · "LGTM said twelve minutes. The fish said nine. The fish was right." `[+R]` |
| **BrainOrb** | "My agents say you are lost. My agents are usually lost too." `[G]` · "I came to make tea. I'm now running the flat's group chat." `[+R]` · "Nobody's good at 06:00. That's the whole strategy." `[+R]` |
| **BitBlitBoi** | "I test every spell twice. The second run is to rule out luck." `[G]` · "I trace everything. Ask my toaster." `[G]` · "The rabbit picks a lane and holds it. Better than most protocols." `[+R]` |
| **Shadrach** | "Locked protocol? I kept an old copy. I keep an old copy of everything." `[G]` · "Spare zine, spare seat, spare adapters. I travel light. In copies." `[+R]` |
| **Gigi** | Original Riga excerpts only. **No barks.** |
| **Pablo** | Exactly the 2026-12-10 release list. **Nothing added.** |
| **Sandwich** | His approved teaser lines only. **Nothing added.** |
| **Jin** | "Annex open! Kick-off!" `[G]` · "One fan. Write that down. That is the whole risk register." `[G]` · Nothing added. |
| **FLX600** | Existing pool in `npc/flx.data.ts`. Nothing added. |
| **Grey Gentleman, Juros, the cat** | Silent. Flash, hop, yawn. |

---

## Where each new line would go

When a line is accepted, edit it through the CDE's **Game text** column or straight in its data file (`docs/CDE.md`, "Change a line").

| Scene | Lines | File under `apps/web/src/` |
| --- | --- | --- |
| 01 | Scarf's three office lines, the DECLINE! invites | `cinematic/script/lines.ts` (office, mg1) |
| 02 | Shadrach and attendant tails | `cinematic/script/lines.ts` (cabin) |
| 02 | Dona Graça's receipt exchange and barks | `wallet/lines.data.ts` `SWAP_LINES.kiosk` |
| 03 | Key-photo tail, dinner talk, room closers | `objectives/week1/sunday.data.ts`, `npc/data.ts`, `flat/home.data.ts` |
| 04 | Dona Lurdes tails, the locked-door thought, Scarf tails, LGTM whispers | `objectives/week1/monday-am.data.ts` |
| 04 | Ride banter | `walk/walk.data.ts` `WALK_BANTER` |
| 05 | Photo captions, Franchovy's list, Zé stories and barks | `objectives/week1/monday-bbq.data.ts`, `barbecue/barbecue.data.ts` |
| 05 | Tó's ride lines | `taxi/data.ts` |
| 06 | Vendor and Fátima | `week1/heist/lines.data.ts` `MARKET`, `week1/heist/market-relay.data.ts` |
| 07 | BrainOrb, LGTM tail, Shadrach, wrong code | `objectives/week1/heist.data.ts`, `week1/heist/lines.data.ts` `DAWN`, `CRATE` |
| 08 | Bank announcements, LGTM drawers, street thought | `week1/heist/lines.data.ts` `BANK`, `interiors/encounters.ts` |
| 09 | Idle captions, LGTM paddle, cohort heckles | `lockin/rooms/w1.ts`, `minigames/pingpong/` |
| 10 | Zé skewer, Scarf tails | `objectives/week1/friday.data.ts`, `week1/friday/lines.data.ts` |

After any edit, run the narrow suites (`pnpm test:quick` with the scene filter, for example `heist.test friday.test`). Then play both replies, skip the scene and reload.

## Open checks for Felix

1. **Pablo, Friday:** "My console says six thirty. Your phone owes me 21 seconds." is in the game (`objectives/week1/friday.data.ts`) but **not** on `tests/fixtures/pablo-release.txt`. Either add it to his next release round or move the line to Pablo's handheld as a caption.
2. **Roster lines `[+R]`:** BrainOrb, Franchovy, BitBlitBoi and Shadrach are opt-in by registration. The new lines stay inside their canon voices. Confirm that the scope covers new fiction lines before any of them ships.
3. **Senhor Sicher's pen** (old `SCREENPLAY.md` S1b) is not part of the ten-scene Week 1. It is not written here.
