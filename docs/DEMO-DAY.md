# Demo Day: the lock-in room

Status: **Design, not built.** 2026-11-22. Answers `CLAUDE.md:43` (escape room, the solved room is
the demo, one topic a week); replaces the card-table draft (§11). `CLAUDE.md` wins on conflict.
"(assumption)" needs Felix's yes; **[F]**: Felix checks first. Code paths are relative to
`apps/web/src/` (checked 2026-11-22); `game.ts` and `objectives/*` go by symbol. `LOOP:25` and
similar are real-cohort sources (§12). Game lines are drafts: English, at most 90 characters, no
word banned by `apps/web/tests/objectives.test.ts:132`, no combat words.

## 0 Summary

1. Wednesday night BrainOrb's clanker LGTM installs a free plugin. It was grey: the bank is in your
   demo.
2. "Your demo is locked in." The cart rolls to the stage once three lamps are green. Door's open.
3. Each week a new room, a new topic: W1 Bitcoin with keys, W2 Nostr, W3 Napplets, W4 Mesh, W5 FIPS.
4. W1 "Proof of Coffee": three boxes, then KEY, LEDGER and COINS in parallel, then Brew; ~15-22 min.
5. Help is instant and free: Shadrach says where, BitBlitBoi why, the cohort chat what; then Bit
   or a clanker.
6. Friday 14:00 the solved room is the demo: READY, timer, three beats, live zaps, one changed case.
7. The result is a stamp (smooth, wobbly, glorious failure), a zap total and one Digest line.
8. Build order: paper playtest, then a comic overlay without new triangles, then 3D annex stations.

## 1 Frame

**Place.** The annex, 13 × 26 m, 8.8 m high (`world/layers/landmarks/sites.ts:61, 83`), where talks
and Demo Day happen (`CLAUDE.md:49`). The room you solve on Thursday is Friday's stage.

**Cause and antagonist.** Our own clanker let them in (self-irony, `CLAUDE.md:47`). The grey
gentlemen of the Time-Savings Bank (`CLAUDE.md:42`) correct an old page of the cohort's book, swap
the coffee machine's rule card, pin forged orders and rope off the demo cart. Whoever lights the
lamps has found the bug. Each week they return with the convenient central offer against that
week's principle, and each trick fails at exactly one principle. They are bureaucrats ("Agent
TSB/21/b"), satire on a pattern, never a real bank (`CLAUDE.md:46`); Momo quotes come only
verified from the intro's quote file. **Nobody is trapped:** the courtyard door stays open, Esc
leaves at any moment and keeps the state, pizza comes at nine. Game text never says "escape",
"trapped" or "prison" (`CLAUDE.md:13`). **Out of scope:** time penalties, quiz screens
(`docs/GAME-DESIGN.md:22`), items used up or lost, typed codes or seed words
(`docs/GAME-DESIGN.md:83-84`), free walking inside, multiplayer, runtime AI, real money, a server.

**Look.** Old-building charm with cyberpunk tech (`CLAUDE.md:49`): terracotta floor, azulejo dado,
timber beams, a stucco rosette with a disco ball, a wardrobe from 1890 as the node rack, cables
through the chandelier, orange LED strips, a marble counter. Comic bridge to the intro
(`CLAUDE.md:42`): ink, halftone, bubbles, sound words (KRRRK, BRRRT, PSSSHT). The room starts grey,
orange marks what you can use, each green lamp gives a wall its colour back; icons are shapes with
ink outlines, so colour is never the only cue (the intro grade keeps orange,
`cinematic/engine/grade.ts:26-46`). The **deadline clock** costs nothing: "DEMO DAY IN 00:59:59"
runs ten times too fast; at zero, "Recalculating. Your new deadline: soon." On the way out: "It was
Thursday 21:14 all along. Their clocks run fast. It is their only product."

## 2 The week (W1)

| Day | Anchor | What it does for the room |
| --- | --- | --- |
| Mon | Walk, BBQ (`CLAUDE.md:38`) | Franchovy at the grill: "Twenty of us drink coffee here. What if the machine brewed only for honest coins?" You pick one of three silly names. The idea comes from island life, not the captain (F09:55), who does logistics (LOOP:32): "Demo Day Friday at two. Bring adapters." |
| Tue | Talks (LOOP:19) | "Everyone's AI setup" (F01:114): BrainOrb shows LGTM. Optional foretaste: the forged "Mandatory Ping-Pong at 06:00" (`docs/GAME-DESIGN.md:229-245`); the room remembers: "Déjà vu. Red again?" Mapsky's talks in the annex (`docs/MAPSKY.md`): W1 his pitch "wepeace. One map.", W2 "X Marks the Money". |
| Wed | Workshop (LOOP:21) | BitBlitBoi: "Every block leans on the one before. I checked. Twice." At night: "PROOF OF COFFEE v0.3. Payments now handled by the Time-Savings Bank." |
| Thu | Time off (LOOP:23) | The lock-in, open from 18:00. "Thursday: time off. The cowork is full at 23:00." Skipped: BitBlitBoi and Shadrach solve it overnight, Friday is a pyjama demo (`docs/GAME-DESIGN.md:136`). |
| Fri | 14:00 annex, courtyard BBQ | The show (§7), handover, BBQ (LOOP:27-28). |

Nothing the room needs comes from outside; finds in the world (the Bitaxe at the Barreirinha, the
Tuesday note) pay in warmth, jokes and a smoother Friday, never in access. Without a game clock
(system #1, `docs/GAME-DESIGN.md:451`) the room opens at any hour, and the cart rolling out sets
the sky to Friday 14:00 with `setTime` in `game.ts`.

## 3 Room grammar (every week)

1. The goal shows from minute one: one lamp per principle on the end lock. A forgery breaks
   exactly one principle. No gate without a visible reason. One cat per room, one per show.
2. One device, one rule, every week; each week adds a tool and needs old ones again
   (`docs/GAME-DESIGN.md:225-226`). Each machine says what it takes and what green means.
3. A green example before every trick. Codes follow from what is visible and are the lesson.
4. A wrong try is a scene: one sentence on why, pointing to the tool, never to the answer.
   Nothing is used up; all can be put back. Every fact has a second source; Space shows hotspots.

| Device | Looks like | Its rule |
| --- | --- | --- |
| Fob | the orange flat fob, "Self-custody starts at home." (`objectives/data.ts:186`) | Stamps a slip. Its back shows your pattern; showing it is safe. |
| Checker | the "Verify-o-matic", a brass cash register | Note and pattern in. Green: the key with this pattern stamped exactly this text. The receipt names the pattern used. |
| Press | a brass coffee grinder with a small screen | One page in, four icons out. One letter changed, all new icons. |
| Node | BitBlitBoi's Pi among his sensor mushrooms, Shadrach's old laptop | Checks a page against the rule book itself. |

## 4 W1 "Proof of Coffee": Bitcoin with keys

Felix's three principles, one lamp each on the coffee machine: **KEY** (your own key), **LEDGER** (a
ledger everyone checks), **COINS** (money nobody can reprint). Four walls, one camera each. *North:*
the machine with the lamps, a slip slot and a rule-card slot holding "Bank Rules: unlimited coins,
ask us"; the roped-off cart; the clock. *East (open door):* three orders and Monday's real note
"Table tennis 18:00. Mandatory." on the cork board; the running order with the captain's pattern;
the checker; the adapter drawer. *South:* the real rule book behind glass with a two-digit lock, two
nodes, the router under the cat, a key wall with the patterns of you, BrainOrb, Shadrach and the
captain. *West:* three boxes, the cohort's book (six pages), the press, and the grey desk with a
ticket machine ("Now serving: 0001. Your number: 9999."), the money printer, a master key ("Opens
every lock. Trust us."), a key recovery desk and the bank's business card.

```
Three boxes ──> KEY:    check orders → clip the green one to your coin slip → stamp → slot ─┐
                LEDGER: press and compare → Shadrach's copy → swap page 3 ──────────────────┼─> Brew
                COINS:  money printer → frame code 21 → real rule card → feed again ────────┘
```
Only KEY needs the boxes (your coin slip is in yours); LEDGER and COINS are open from the start.

**4.1 Tutorial "Three boxes"** (2 to 3 min; a lock only the matching key opens). Each box has a
brass plate "Locked to:" with four icons. Press the fob: "Your fob shows your pattern. Showing it is
safe. The secret stays inside." Your box opens: the coin slip "Your coins: page 2 and page 5. Locked
to your pattern." and BrainOrb's card "Three lamps. Light them, the coffee flows, the cart rolls."
BrainOrb's box: "BrainOrb's box listens only to BrainOrb's key." The master key: "The box ignores
the bank. There is no master key here." **Aha:** a lock does not ask who you are, only whether your
key fits. It also teaches look, take and use. "Guess BrainOrb's key? One guess a second. Done long
after the sun goes out."

**4.2 KEY "Who ordered the coffee?"** (5 to 6 min; a fake note, your own key). Calibration first:
Monday's note with Gigi's pattern, "Green. The captain stamped exactly this." Three orders, all
signed "Captain":
- **B** "Pay the Time-Savings Bank. Saves time." Gigi's photo and his real stamp, copied from
  Monday's note: "Red. His stamp fits a different text."
- **C** "Brew 6 coffees at 06:00. Pay the café." Validly stamped by BrainOrb's key, their pattern
  printed on it: "Green against the pattern printed on this note." Against hers: "Red. Not the
  captain's key." BrainOrb: "That one's mine. It was a joke. Mostly."
- **D** "Brew 21 coffees at 14:00. Pay the café. On my tab." Green against the captain's pattern.

Clip D to your coin slip, press your fob on it, slot it: "Your stamp. Your coins. The captain's
order. Green." The slot says why, never what: "Who ordered this? Ask the checker." · "Anyone can
print a pattern. Whose card do you trust?" · "The checker said red. I don't brew for red." · "No
stamp. Your coins wait for your key." So trying every order there teaches the check. Deflectors:
BrainOrb: "Signed your slip for you. With my key. Faster." → "BrainOrb's stamp. Your coins. No." The
recovery desk: "Lost your key? Tell us your 24 words. We keep them safe." One click: "He pins them
to the board. For safekeeping." Shadrach: "Then it's not your key any more." (24 words as on the
fridge, `docs/GAME-DESIGN.md:76`; nothing is typed.) **Aha:** a name or photo proves nothing; a
stamp fits only this exact text; a valid stamp proves only the key you checked it against, so check
against a card you trust (beyond the Tuesday note, `docs/KNOWLEDGE-BASE.md:32`); your coins obey
your fob. **Bonus drawer:** "Adapters. Code: how many coffees, and when." Only D gives 2114 (C gives
0606): "Wrong. Was that order really from the captain?" Opened, it buys a smooth READY on Friday.

**4.3 LEDGER "The corrected page"** (5 to 6 min; change an old page, the chain breaks). Each page
ends with "Page before:" and four icons. BitBlitBoi's card: "Hello → anchor star anchor parrot.
Hallo → fish parrot cup fish." Node: "Chain broken. Somewhere." The grey gentleman on the projector:
"We corrected an old page. You're welcome." No page number anywhere. Press a page and lay its print
beside the box on the next page; match or not shows at once. Page 3 prints parrot fish fish fish,
page 4 expects banana octopus star star, and page 3 now reads "New coins: 3 to the Time-Savings
Bank." BrainOrb: "Those were my coins! I found them." Only now Shadrach: "Page 3? I have that one."
(earlier: "Which page? I have all six. Press first.") Swap his page in, press: match, LEDGER green.
The bank's page keeps the rule book (3 new coins), so only the chain gives it away. **Aha:** one
letter, all new icons; an old page changed breaks the link to the next; everyone holds a copy, so it
shows. Shadrach: "One letter, a whole new face. Like my mane before coffee."

**4.4 COINS "Bank rules"** (4 to 5 min; money nobody can reprint). The printer: "BRRRT. Page 7:
1,000 new coins for you. Courtesy of the bank." BrainOrb: "We're rich!" Both nodes: "Rule 1: at most
3 new coins a page. PTOOEY." The machine: "Bank Rules: accepted. The coffee machine believes the
bank. Adorable." Behind glass: "At most 3 new coins a page. New coins only on pages 1 to 7." The
lock wants every coin the book will ever hold, 3 × 7 = 21 (wrong: "Not that. The glass says how
many, and for how long."). Real card in, printed page fed again: "Real rules. Printed page refused."
COINS turns green only on that refusal. **Aha:** nobody votes; every node checks the same rule book
itself; printed money fools only a machine that runs the bank's rules.

**4.5 Help per puzzle** (§5 explains the ladder):

| Puzzle | Shadrach: where | BitBlitBoi: why | Cohort: what | Bit, do it | LGTM, and what Friday shows |
| --- | --- | --- | --- | --- | --- |
| Boxes | "Each box says who it listens to." | "A box asks for one key, not a name. Which pattern is yours?" | "Press the fob. Open the box with the same four icons." | "I pointed, you pressed. Your box." | none |
| KEY | "Three orders, one captain. Gigi's card is on the running order." | "Don't trust the picture. Check against his card, not one printed on the note." | "Check all three against his card. Clip the green one to your slip. Stamp it." | "Checked all three. D rings green. Clipped it. Stamping is yours." | "Signature verified. (It did not verify.)" It picked B; on the beamer it is green, and the captain in row one: "I never wrote that." |
| LEDGER | "Every page ends with four icons. Where do they come from?" | "Each page carries the print of the page before. Change one, the next stops matching." | "Press each page. Lay the print next to the box on the next page." | "Broken after page 3. Shadrach had the old one. Swapped." | "Fixed the book. I re-pressed every page after 3. Looks perfect." Then: "Your book is tidy. It no longer matches anyone else's." Friday: "The café's node compares its copy. Page 3 differs. Refused." |
| COINS | "Bit's node said no. The machine said yes. Why?" | "Everyone checks the same rule book. The machine runs the bank's. Swap it." | "Code: every coin this book will ever hold. Swap the card, feed the page." | "Rules swapped. Printed page refused. It's always 21." | "Turned the machine's rule check off. Faster." Friday: the printer prints live, the machine accepts: "The lamp is green. The lamp is also taped." |

**4.6 Brew** (1 min). "Key. Ledger. Coins. All green. Brew?" → "PSSSHT. Paid. Waiting for the next
page. Coffee: lukewarm." (With the Bitaxe on the shelf: "warm", `docs/GAME-DESIGN.md:419-420`.)
"Lukewarm" teases Lightning, the Levada lesson of the Walk (`docs/GAME-DESIGN.md:247-272`). The
rope drops, the clock falls off the wall, the grey gentleman packs: "Most irregular. We will
be back. With a better offer." Colour returns; a Bitcoin node joins the shelf (bitcoincore.org
[F]). Two notes with an unknown pattern slide under the door, one forged, for the checker: the W1
breadcrumb (`docs/GAME-DESIGN.md:515-516`), its text from Felix.

**4.7 Numbers and proof.** Prints are real SHA-256, first 12 bits as 4 of 8 icons; a generator picks
key salts and page seals so any two prints visible at once differ in 3 or 4 positions and share no
run of three icons, even shifted (15 prints, 105 pairs). You: cup star cup star; BrainOrb: cup cup
star banana; captain: fish fish wave cup; page 3: banana octopus star star; the bank's page 3:
parrot fish fish fish. 18 coins after page 6; yours are 3. **Solvability:** a breadth-first search
over a non-monotonic model of the room (orders clip and unclip, pages and rule cards swap back).
Alone: 21,528 states, shortest path 14 actions; with Bit 7 (stamping stays yours); all ways 283,392
states, 2 actions via the bank. No reachable state leaves the player unable to finish alone; each
lamp lights only through its principle action (slip slotted, page swapped, printed page refused) or
a shortcut. **Duration** (estimate): alone 15 to 22 min, with Bit about 6. **Builder notebook** (off
the main path, `CLAUDE.md:44`). Fob = private key in a signer, pattern = public key, stamp =
signature over exactly this text; a coin is "a chain of digital signatures" (whitepaper §2); only
the 24 words restore the key. Print = toy hash: "Each timestamp includes the previous timestamp in
its hash" (§3); the seal is a toy nonce; changing a page means redoing the work of every later one
(§4); "Nodes accept the block only if all transactions in it are valid and not already spent" (§5).
Real issuance: 50 coins a block at first, halved every 210,000 blocks (Bitcoin Core
`GetBlockSubsidy`), total below 21 million; "lukewarm" is the 10-minute block target.

## 5 Hints and shortcuts

The **"?" button** is always on screen: no gate, no wait, no cost (`CLAUDE.md:39`); it helps with
the open puzzle whose hotspot you saw last, computed from the state and so testable. **Three
tiers:** Shadrach says where to look, BitBlitBoi the principle in one everyday sentence, the cohort
chat "#lock-in" the exact step (invented voices; roster lines need release [F]). After 3 min without
progress Shadrach posts tier 1 once, as a toast. **Bit, do it**, from second one: BitBlitBoi solves
it in front of you and names the cause; shared credit ("· with BitBlitBoi", zaps split), never a
cost. **Clanker it:** LGTM solves at once, with one side effect that breaks the principle in plain
sight and returns on Friday; clankers per week W1 1, W2 4, W3 8, W4 0, W5 14 (BrainOrb runs 14,
`npc/data.ts:82`). **The whole room:** the bank's card, "Let the bank finish your demo. Fast.
Efficient. Grey." All lamps turn green, the room stays grey; Digest: "Hours saved: 3. Hours
returned: 0." At most 4 buttons: Hint · Bit, do it · Clanker it · Back (`docs/GAME-DESIGN.md:96`).
**OG path:** hints only on request, no nudge, an optional speedrun clock; Builder mode labels the
devices with the real terms (hash, signature, consensus rules, block subsidy). The puzzles stay the
same.

## 6 Controls

E at the courtyard wall of the annex (x 147, `COWORK.hall`, `world/layers/landmarks/sites.ts:61`):
"E · Lock-in: your demo", then the title card "THURSDAY, 21:00. PROBABLY." One fixed camera per
wall plus close-ups, no free walking: the player controller hangs on physics and terrain, and
panels suit the comic and, later, touch. Turn: A/D, ←/→ or edge arrows. Examine: click an orange
hotspot, or Tab and E. Back: right click or Esc (close-up, wall, courtyard; state saved). Use: pick
an item (click or 1 to 6), then a target; a second item combines. Wheels: mouse wheel or ↑/↓, then
"Try". Hint: H or "?"; hold Space for all hotspots. Six inventory slots; W1 needs five at most.
The room swallows every key but modifier combinations in the capture phase; the table-tennis
overlay passes on whatever is not in its `HANDLED` set (`minigames/index.ts:147-160, 280`), so H,
N, T and C leak there today. Reduced motion drops the zooms; sound words carry subtitles; for
touch later, nothing needs a hold or a drag.

## 7 Friday: the solved room is the demo

**Save** `secsim.lockin.v1`: `{ v, week, solved: { boxes, key, ledger, coins: 'self' | 'bitblitboi'
| 'clanker' | 'bank' }, drawer, bitaxe, seed }`, parsed defensively like `parseSaved`
(`minigames/index.ts:131`). **Stage:** the same annex with chairs, 21 flat comic silhouettes, the
four flatmates in row two; in the slice a DOM overlay over the dimmed courtyard and the banner
"TALKS · DEMO DAY · FRIDAY BBQ" (`world/layers/landmarks/signs.ts:115`). Real time 3 to 5 min.

1. **Running order:** "Demo 4 of 21", after three montage lines of invented demos (LOOP:26).
2. **GO! and READY**, no clock yet (DDC-SPEC:701-736). Drawer opened: "Adapter? From the drawer.
   You opened it last night." Else "Can you zoom in?", unless a clanker glitch is pending.
3. **Timer:** "Timer's on. Six minutes. There is no pause button." The name is largest, "PROOF OF
   COFFEE" (DDC-SPEC:940); six minutes of demo, two of talk (LOOP:26).
4. **Pitch**, one of three: "A coffee machine that brews only for honest coins from the right
   key." · "Signed spends checked against shared rules on a chain of pages." → "Row two nods. Row
   four is lost." · "Proof of Coffee. The bank hates it." → "One laugh. Then: so what does it do?"
5. **Three beats**, one per lamp, each a comic panel of your room; "Show it" runs its key action
   live: "BrainOrb tries their key on my coins. Nope. Mine: yes." · "Someone edits an old page. The
   next one stops matching." · "The bank prints 1,000 coins. Every node says no." Alone: smooth.
   Bit: "· with BitBlitBoi", he waves. Clanker: its panel (§4.5). Bank: "Verified by the
   Time-Savings Bank. Please don't check." A zap ticker with comments runs live, as on every real
   participant's device (DDC-SPEC:26); only the total shows.
6. **Lesson glitch, always:** the principle in a case with one condition changed
   (`docs/KNOWLEDGE-BASE.md:7`), drawn from a lamp you lit yourself so you can shine, else from one
   BitBlitBoi lit, and he stands up with you. The audience may set it off, as real audiences join in
   (F03:44): "Grey gentlemen, your best shot. Now." Buttons: the fix · a plausible wrong fix · Ask
   Bit · Own it. KEY: "A slip with your stamp. 21 coffees became 2,100. For the bank." → "Red. Your
   stamp fits 21 coffees, not 2,100." LEDGER: "A small correction to page 2." → "Page 2 changed.
   Every copy still has the old one." COINS: "The printer prints 2,000 coins. Mind if we use your
   machine?" → "Rule 1. Refused. The room zaps." A wrong fix makes the machine beep faster; after
   two, BitBlitBoi steps in (wobbly, shared credit). "Own it" is a glorious failure. Nothing fails
   hard.
7. **At most one more glitch:** a pending clanker effect (§4.5), else the READY gag.
8. **Question:** one, as a teach-back (`docs/GAME-DESIGN.md:222-223`), three spoken answers and
   the escape "Good question." (`docs/GAME-DESIGN.md:188-190`): "If the bank owns most coins, can
   it change the rules?" → "No. Every node checks the rule book itself." · "Yes. Most coins, most
   votes." · "Only if the captain signs it." Also: "If I lose my fob, can the cohort reset my
   key?" → "No. Only my 24 words bring it back." After a clanker: "Did you check it yourself?" →
   "Not yet. Next Friday I will." A wrong answer costs nothing; the asker explains.
9. **Brew on stage.** The grey gentleman pays with a coupon: "Coupon refused. Not in the book."
10. **Result card:** **Smooth** (lit alone, glitch fixed with the principle), **Wobbly** (Bit, a
    clanker or a wrong try) or **Glorious failure** (the bank, "Own it"), never a grade
    (`docs/GAME-DESIGN.md:114`); the zap total; up to two notes (Liked, Learned, DDC-SPEC:946-988);
    "Arr. The coffee be paid. The book be honest. The bank be grey." "Space · Show it again" (a
    new seed: new icons, a new changed case, a quick transfer test) · "E · To the BBQ".
11. **Handover and BBQ** (LOOP:27-28): "Fair winds. Next Thursday: bring your key. And a relay." At
    the grill: "Your stamp trick plus my noticeboard? Next week, together?"

## 8 Rooms W2 to W5, W6 only hinted

Three threads. **Your fob:** your lock (W1), your name (W2), it stays with the host (W3), it is
not the key on the radio (W4), it is the address (W5) (`docs/GAME-DESIGN.md:201-214`). **The room
grows:** annex, house, district, peaks, island (`docs/GAME-DESIGN.md:185-186`). **The bank** brings
one new central offer a week. KB = `docs/KNOWLEDGE-BASE.md`, GD = `docs/GAME-DESIGN.md`.

| Week | Room and goal | Puzzles: the principle by doing | Bank's offer · shortcut · Friday |
| --- | --- | --- | --- |
| W2 Nostr | **"The pneumatic post"**, about 20 min, the house. The old tube post links the annex with boards on the four floors: Felix's messages passed from room to room. Goal: BrainOrb and Shadrach, one in each flat, open the same signed BBQ invitation. | (1) The fob is now your name; a new name or picture changes nothing. (2) "BBQ cancelled. Signed, you. Probably." fails at the flatmates' checkers: the check from the receiving side. (3) Post where they read; their reading lists hang on their doors. (4) The Lido board bans you: keep your key, post elsewhere, update your "I post here" card (GD:274-288, KB:32-34). Trap: the bank's free signer, "Fresh account? Free." → "Who's this?", follows gone. | "GreyBoard. One board for everyone. We decide what is shown." · BrainOrb's four clankers stuff every tube; Racoodni's bin overflows: "He ate the invitation." · The Lido bans you live. |
| W3 Napplets | **"The guest rooms"**, about 20 min, the district. The annex is the host; guest boxes behind glass speak only through a letter slot. Goal: the cohort's tool runs in two hosts. | (1) A label carries the print of the box's bytes; the promoter's stick has the same name, another print: "Same app, plus a PonchaCoin miner." The runtime computes identity from the napplet's own bytes (NIP-5D:68), checks them against the signed manifest (NIP-5D:74) and must reject a failure (NIP-5D:339); the press returns. (2) "May I hold your key?" No: napplets have no signing keys, the shell signs (NIP-5D:43). (3) Host B has no drawer for notes: a missing required domain, the shell SHOULD reject or warn; a missing optional one MUST NOT stop loading (NIP-5D:240); "runs in both" and "my notes came along" are two promises (KB:42). | "Grey App Store. We hold your key for every app." · eight clankers; the SuperApp box gag, napplets SHOULD be single-purpose (NIP-5D:13) · host B lacks the drawer. |
| W4 Mesh | **"Let the signal out"**, 10 to 15 min, the peaks. The bank cut the cable "for efficiency"; basalt walls block the radio. Goal: a fresh reply from the cook on the peak with today's headcount, via gallery, roof hatch and an Old Town diorama with a string for line of sight. | (1) A cruise ship cuts a link: go higher (GD:297-300). (2) Wrong channel words: height does not help (KB:52). (3) Fewer, higher hops. (4) "A repeater heard it" proves one leg; only the reply counts (KB:50). Items: the Meshtastic radio (`collectibles/data.ts:22-33`), the trailer's "FOR LATER" antennas. | Real cohorts take week four off (LOOP:3): a short room and a one-minute Friday outdoors. No clankers ("They can't climb."); Racoodni: "The raccoon did a better site survey than all of you." |
| W5 FIPS | **"Unplug the internet"**, about 20 min, the island (the unplugging is an assumption, `CLAUDE.md:72`). The door lock is a node with its own fictional key (KB:56). BitBlitBoi's team in the house talks to you only by key, as NPC messages (pair demos are real, F01:125). | (1) A face, not a house number: a note to "Berth 7" reaches whoever is moored there now; addressed to the ship's key it arrives anywhere (README:45, 58-59). (2) Swap the carrier, keep the address: cable cut, try Bluetooth; a node may run several transports at once (README:55-57). (3) The bank's registry desk is worthless: nodes reach each other "without a central address registry" (README:24). (4) An envelope in an envelope: the middle node carries but cannot read (README:60-62). (5) A true partition: "No path today. Not tested yet." is a lamp seen from the start and the honest answer (KB:58). | "Central Address Registry. Three to five business days." · fourteen clankers · the router goes cold, the message still crosses the island. |

**Gates.** W3: NIP-5D is a draft (NIP-5D:7); write W3 game text only after reading NIP-5D and the
NAPs live again (`napplet-spec-chain`). W5: FIPS is v0.6.0-dev and "not yet stable" (README:6,
12-13); never claim FIPS over the radio (KB:60). **W6:** no room. An orange test balloon drifts
past the window in W5; at the W5 handover the player gets the captain's key ring (`CLAUDE.md:51`).

## 9 Vertical slice "Lock-in W1"

**First** a 30-minute paper playtest with Felix and two others (printed boxes, orders, pages, rule
card, the icons of §4.7); note where people stall. **In:** E at the annex wall,
`__secsim.lockin.open()` in the fixture world; the W1 room as an SVG and CSS comic overlay over the
dimmed world (pattern `minigames/pingpong/view.ts`), 4 walls, no new triangles: boxes, KEY, LEDGER,
COINS, Brew, drawer; three hint tiers, Bit everywhere, one clanker (the LEDGER rewriter, the
strongest contrast), the bank card, the clock gag, Esc with save; the mini-show from `setTime` 14:00
to the result card and "Show it again", then `setTime` 18:30; the node collectible. **Out:** the 3D
set, the world hunt and Bitaxe, Momo quotes, the clock and calendar, phone and roster voices (tier 3
is a plain "COHORT" line), speedrun, the notebook UI, W2 to W5, the story chain.

**Files** in `apps/web/src/lockin/`: `engine.ts` (pure seeded reducer: items, hotspots,
combinations, locks, lamps, who solved what) · `rooms/w1.ts` (data, about 100 short lines) ·
`view.ts`, `lockin.css` · `show.ts` · `index.ts` (session, E, key capture, save, debug
`__secsim.lockin`: state, open, examine, use, combine, dial, hint, bit, clanker, bank, ship, show,
reset); tests in `apps/web/tests/lockin.test.ts`. **Wiring**, about 25 lines in `game.ts`: create
next to `createMinigames`, `busy` as OR inside the `!cinematic` guard, the prompt chain, award,
`setTime`, dispose, a debug field; `objectives/*` untouched. The shelf needs an icon per
collectible (only `RADIO_ICON` today, `collectibles/shelf.ts:24`).

**Tests** (Vitest): (1) breadth-first search on the real reducer in every help mode: the cart is
reachable, no state leaves the player unable to finish alone, lamps light only through their
principle action or a shortcut; (2) prints match `node:crypto` SHA-256 and the distance rule; (3)
three hints, a Bit line and a clanker line (or none) per puzzle; (4) lints: 90 characters, banned
words, no combat or captivity words; (5) at most 4 choice buttons a step; (6) the show is
deterministic from log and seed, with at most two glitches; (7) save: garbage falls back, a round
trip holds; (8) the capture swallows every key. **Browser check** (headless Chrome, throwaway
profile, `--disable-sync`, never Edge): E opens the room; N leaves `getState().hours` alone; a
round via `__secsim.lockin` ends without console errors; draw calls unchanged.

**Acceptance** (5 observed testers): median 15 to 25 min alone; nobody stuck over 3 min without
help on offer; everyone laughs once; 3 of 5 show an aha at order C; next day, with a new example,
70 % judge right (`docs/GAME-DESIGN.md:22`). **Effort** (assumption): 1,800 to 2,400 lines, about
450 of them tests (table tennis plus collectibles, `dd5ecd4`: 16 files, 2,665 lines). **Risks:**
content (about 100 lines and four comic walls per room; who draws is open); fun and duration show
only in playtests; an escape room is played once (replay: "Show it again", next week's room, later
a seeded remix); toy numbers may stick (each device card names the real ones); `game.ts` is hot
(small wiring, rebase); 3D props in `cowork-tech/` are gitignored (`.gitignore:18`), CC-BY credits.

## 10 Decisions for Felix

1. **Lock-in in the annex**, "Your demo is locked in", door open, LGTM's plugin as cause? *Yes.*
2. **The grey gentlemen** of the Time-Savings Bank as the weekly antagonist with a new central
   offer each week, and the fast fake clock? *Yes; tone [F].*
3. **W1 demo "Proof of Coffee"** (key, ledger, coins) instead of "Pay the cohort's coffee via
   Lightning" (`docs/GAME-DESIGN.md:178`); Lightning stays the Levada lesson on the Walk? *Yes.*
4. **Comic overlay first**, 3D annex stations after the playtest? *Yes.*
5. **Toy numbers:** 4 of 8 icons, 3 coins a page, 21 in all, real ones on the Builder card? *Yes.*
6. **Names** "Proof of Coffee", "PonchaCoin", "Time-Savings Bank": collision check first [F].
7. **People:** who captains W1; may roster members voice tier-3 hints (lines need release)?

After a yes, outside this file: `docs/GAME-DESIGN.md:178, 463, 473-474` (W1 demo, system #13
"recipe with few slots", the "card crafting" wording); W1 cards for key, chain and supply in
`docs/KNOWLEDGE-BASE.md` (today change, confirmation, liquidity, lines 22-26); "(in progress)" in
`CLAUDE.md:43`.

## 11 What the reviews changed

**Puzzle jury:** three boxes replace the cat tutorial; the node never names the broken page;
copies only after the find; the slot reads the checker's receipt; no time penalty; no quiz in the
finale; order C adds "valid stamp, wrong key"; prints 3 apart; no LEDGER gate on COINS; a
non-monotonic model. **Player mix:** annex, LGTM as cause, "Your demo is locked in", orange =
usable, one cat, 24 words, coins per page, a shorter W1, the lesson glitch from a lamp you lit.
**Casual:** help without gate or wait, 4 buttons, a lean result card, "Show it again". **OG:** the
captain does logistics; READY before the timer; live zaps, no breakdown; shared credit; at most two
glitches; a one-minute W4; the audience may set off the glitch.

## 12 Sources

| Label | Source |
| --- | --- |
| LOOP | <https://soveng.com/loop/>, plain-text copy of 2026-11-21 |
| F01 · F03 · F09 | SEC-08 report <https://soveng.com/blog/sec-08-the-yolo-report/> · SEC-06 report <https://soveng.com/blog/sec-06-report-identity--signers/> · <https://soveng.com/blog/engineering-dialogue/> |
| DDC-SPEC | <https://github.com/gsovereignty/demoday> `docs/reference/SPECIFICATION.md`; no licence, mechanics only |
| NIP-5D | `dskvr/nips@f60550c` (nostr-protocol/nips PR 2303), read live 2026-11-22; spec-text line numbers |
| README | FIPS README, `jmcorgan/fips@f18ff25`, read live 2026-11-22 |
| Whitepaper | <https://bitcoin.org/bitcoin.pdf>, §§2 to 5 |
| Bitcoin Core | `bitcoin/bitcoin@19128e8`: `src/consensus/amount.h:26`, `src/validation.cpp:1827-1835`, `src/kernel/chainparams.cpp:114, 128` |
