# FIPS over radio: "Slow and Proven" (W5 mission)

Status: design, round 17, 2026-11-26. Target path `docs/FIPS-RADIO-MISSION.md`. Merged from three
drafts (bench, Demo Day, field; scoring in section 13). Facts come from felix-bot, technical lead
of the mesh hardware programme balloon-fresh, as relayed by FLX on 2026-11-26. The bench
measurements are dated 2026-11-10. FLX's order: "build this into the game as a task".

Tags on every number: **[M]** measured by felix-bot on the bench, 2026-11-10. **[R]** EU radio rule
as stated by felix-bot. **[A]** arithmetic on [M] and [R]. **[P]** placeholder game tuning or an
unconfirmed reading, never physics.

Secrecy: this is week 5. It uses the one test balloon that `CLAUDE.md` allows in week 5. Nothing
player-visible names or hints at week 6. A test enforces a word ban (section 10.4).

## 1 Pitch

Wednesday of week 5. BitBlitBoi clears the long table in the cowork. Two radio boards, a laptop and
a crate from the hardware programme: "Handle like a toddler. Measured by felix-bot." The cohort runs
FIPS over radio, end to end, on a real bench. **It works.** It also crawls. A 1 MiB file takes
twenty minutes. The cohort waits, cooks, plays table tennis and argues with physics. Then the shiny
box: 2.4 GHz, a poster that says "2.6 Mbps!". It passes 20 packets of 20 and meets the strict
100-packet gate. The honest ending is a claim card the player fills by hand:

```
868 MHz FIPS   running   lab bench, 0.007 Mb/s, 2026-11-10
2.4 GHz FIPS   not yet   20 of 20 is not 100 of 100
test balloon   predicted hears 2.4, speaks 433, not tested end to end
```

The joke and the lesson are one sentence: **FIPS over radio works. Fast is not proven yet.**

## 2 What the player learns by doing

| # | Principle | Everyday picture | Where |
| --- | --- | --- | --- |
| 1 | It works, but slowly | A bread rises before the menu arrives | Steps 3 to 5 |
| 2 | Fast is not proven yet | 20 clean is a demo, 100 clean is a promise | Step 6 |
| 3 | Airtime is a budget the law sets | An hourglass of 36 s per hour; your own agents can drain it | Step 4 |
| 4 | A measurement holds where it was taken | "Not measured on this lane" | Step 4 |
| 5 | Both ends drift | Two arrows add up to one needle | Step 6 |
| 6 | Say only what was measured | Three stickers: running, not yet, predicted | Step 7 |
| 7 | One balloon, two bands, one breath a day | Ears on 2.4, mouth on 433, sun-powered | Part B |

Principle over protocol: the world shows hands, an hourglass, a needle and stickers. Profiles, dBm,
ppm and packet sizes live only in the Bench notebook (section 8).

## 3 Honesty rules as game rules

Every string, icon and notebook row obeys these. The slice tests them (section 10.4).

| Claim | In game |
| --- | --- |
| FIPS over 868 MHz FLRC, end to end | Shown running **only between two boards on one table**, always tagged "lab bench, 0.007 Mb/s". Never across the island, never over a node string |
| FIPS over 2.4 GHz | Never shown running. No session, no IPv6 address, no speed. Every gate run ends "2.4 GHz: not yet" for the hardware, whatever the player scores |
| 2.6 Mbps | Only as "raw air rate", never as speed, throughput or an ETA |
| Test balloon relay | A simulation of one raw radio message, never called FIPS. "Geometry proven, radio path asymmetric (2.4 GHz up, 433 MHz down), not tested end to end" |
| Island mesh | Meshtastic/LoRa on 869.4 to 869.65 MHz as in weeks 4 and 5 (`airtime.subBand` in `rules.data.ts`). It never carries FIPS in this mission |
| Week 6 | Nothing. One balloon, called "test balloon". No "global", "chain", "second balloon", "next week", no horizon or range figure. `balloon.data.ts` stays internal and unread |

## 4 Place, time, cast, systems reused

- **Place.** The cowork, 2nd floor, the long table by the window: "the bench". The table-tennis
  table is one room away (a ping-pong ball answers every ping). Franchovy's kitchen with the
  microwave is next door. The router sits on a shelf with the cowork cat on top.
- **Time.** W5 Wednesday (workshop day, a `CLAUDE.md` assumption): Part A. W5 Thursday: Part B
  set-up. W5 Friday: Part B payoff inside M8 "Reach the Ship, Not the Berth"
  (`docs/MESH-GAMEPLAY.md` section 7) and Part C on Demo Day. It needs no delivery stage.
- **Cast.**
  - BitBlitBoi leads the bench and explains the why.
  - Shadrach keeps old copies and offers the honest shortcut.
  - BrainOrb brings props; LGTM causes the trouble (14 agents, one confident code comment).
  - Franchovy cooks while the cohort waits and owns the microwave.
  - Gigi hosts and blesses slowness.
  - Avó Lurdes appears only in the mesh feed (her lunch channel is the island lane).
  - Racoodni appears only in captions. The cat is on the router.
  - felix-bot is credited in the notebook and on the crate's sticky note. He is not an NPC.
- **Systems reused.**
  - Minigames overlay pattern (`apps/web/src/minigames/index.ts`: E opens over the dimmed world,
    Esc leaves, `say(speaker, text)` writes to the story subtitle panel).
  - Mesh HUD (`mesh/hud.ts`): the chip and feed slot, the `NotebookRow` shape, `fill()` from
    `mesh/lines.data.ts`.
  - Airtime rules as merged in `r16/integrate` (`bd85f30`): `airtime.subBand` '869.4-869.65',
    `airtime.dutyCyclePct` 10, `airtime.busyBandPct` 1, `airtime.messageS` 1.5. The bench reads
    these keys. It adds no new key to `rules.data.ts` ("stages 1 to 3 only").
  - The existing table-tennis minigame as the thing to do while the file crawls.
  - Later: the lock-in engine and Friday show (`apps/web/src/lockin/`) for Part C.

## 5 Part A "Bench Day" (Wednesday, the first slice)

### 5.1 Steps

| # | Step | Player does | Player sees | Learns |
| --- | --- | --- | --- | --- |
| 1 | **Antenna first** | Plugs two antennas into boards L and R, then power | Power first: a puff of smoke, the board survives once ("Lucky."). One antenna is missing; the spare is in felix-bot's crate | Antenna before power (rule of thumb, notebook says so) |
| 2 | **Handshake** | `E` on L ("call"), then on R ("answer") | Two hands meet over the table and grip only after each checked the other's face. Chip: "Session: both sides checked" | One side calls, one answers, both prove who they are |
| 3 | **Ping Pong** | Starts the ping round | Dots fly: "50 out, 50 back, lost 0", then the other way. Next door a ping-pong ball answers: pong | Every call answered, both ways |
| 4 | **The Crawl** | Sends the menu (128 KiB), then the Demo Day deck (1 MiB). Free to walk the cowork while it runs | Progress chip "Deck 37 %, about 12 min". At 50 % the keys change: one beat pause, a second 50/50 ping round. Then the hourglass runs dry (5.3) | It works and it is slow. Keys renew, the session keeps going. Airtime is a budget |
| 5 | **exit 0** | Logs in to R by key and types `uptime` (auto-types after 8 s idle) | The answer: `up 3 days, load average: 14.00, 14.00, 14.00` (LGTM's agents). Then `exit`, and "exit 0" lands as a stamp | You can log in to a machine by its key over radio. On the bench it really runs |
| 6 | **The Hundred** | Tries the 2.4 GHz box: 100 packets, zero errors | Tuning minigame (5.4). Usually "63 of 100. Gate: not passed." | Fast is a separate claim. 20/20 is real, the gate is not passed |
| 7 | **The claim card** | Places three stickers on the whiteboard | Three rows, three stickers each; a wrong one says why and peels off | Running means measured. Predicted means the sums work |

Completion: the mission ends at step 7 whatever the gate result. Every step has a shortcut (5.5).
No step hard-blocks. Learning stays optional: the beanbag skips the whole bench and still lands on
the claim card, filled by Shadrach.

### 5.2 The Crawl (transfer)

| Item | Value | Tag |
| --- | --- | --- |
| End-to-end rate, bench | 0.007 Mb/s = 7000 bit/s = 875 B/s | [M], bytes [A] |
| Setup | EU-868, FLRC-650, 128-byte air packets, 14 dBm, at 868.1 MHz | [M] |
| 128 KiB menu | 131 072 B / 875 B/s = **149.8 s, about 2.5 min** | [A] |
| 1 MiB deck | 1 048 576 B / 875 B/s = **1198.4 s, about 20 min** | [A] |
| Exact length | 3 of 3 transfers arrive with exact length, HTTP 200 | [M] |
| Rekey | once during the deck, then a second 50/50 ping gate passes | [M] |
| SSH login | 4 KiB of handshake and session, about 5 s | [P], felix-bot to replace |
| Game clock | `feel.clockFactor`: real seconds per shown minute during the deck | [P] |

Display rule: the HUD always shows true minutes ("about 20 min"); only the world clock is
compressed for the deck, so the taught number is the real one. The menu (150 s) runs in real time:
long enough for one table-tennis rally with Pablo. Pausing the game pauses the transfer. The rate
is a wall-clock rate and treated as such; whether it is bound by the radio or by the 1 % rule is
open (section 12, felix-bot question 1).

### 5.3 The Hourglass (duty cycle and lane choice)

The hourglass is board R's airtime in the rolling last 3600 s on its current lane. It is counted
per transmitter, so everything board R sends drains it.

| Item | Value | Tag |
| --- | --- | --- |
| Bench lane 868.0 to 868.6 MHz (link at 868.1) | 1 % = **36 s per hour** (`airtime.busyBandPct`) | [R] |
| Island lane 869.4 to 869.65 MHz (Meshtastic, 869.525) | 10 % = **360 s per hour** (`airtime.dutyCyclePct`) | [R] |
| Raw rate for airtime cost | 650 kb/s, read from the profile name FLRC-650 | [P] |
| Overhead factor | 1.0 | [P] |
| Airtime of the 1 MiB deck | 8 388 608 bit / 650 000 bit/s = **12.9 s** | [A] on [P] |
| Airtime of the menu, pings, SSH | 1.6 s + 0.6 s (400 packets of 128 B) + 0.05 s | [A] on [P] |
| Link total | **15.2 s** of the 36 s | [A] on [P] |
| A chat message | 1.5 s (`airtime.messageS`) | [P] |

Note: 1 % of 650 kb/s is 6.5 kb/s, close to the measured 7 kb/s. Under either reading a continuous
transfer spends about one full hourglass per hour. The game asserts nothing about why; the
notebook asks it as an open question.

**The puzzle.** LGTM routed BrainOrb's 14 agents' standup through board R "because it was already
on". Each agent says hello and acks the others' hello: 2 messages, 28 messages, 42 s. That alone
exceeds 36 s. The hourglass runs dry, board R falls silent, the bar freezes: "Out of air. The law
says: wait. Back in 11 min." Three fixes:

1. **Move the chat to the island lane** (the right answer). The chat gets 360 s; the link stays on
   868.1, where felix-bot measured it. Avó Lurdes grumbles in the feed (flavour, not a failure).
2. **Mute agents.** Computed from the data: link 15.2 s + talking agents × 3 s ≤ 36 s. Today 6
   may talk, so mute at least 8. Mute 7 runs dry (36.2 s). LGTM pleads for each agent by name.
3. **Wait out the hour.** It works. Franchovy bakes a second loaf.

**Trap: move the FIPS link itself to the island lane.** More airtime, but not measured there. The
bench writes "FIPS on 869.5: not measured" and stops calling the link running. It does not run
slower; it just loses its claim. One move back fixes it. Lesson: "More speaking time is not more
proof." The trap is no fix: if the standup still overfills the bench lane, board R stays silent
wherever the link is, because the hourglass counts every lane of the transmitter (round 17b).

### 5.4 The Hundred (2.4 GHz gate)

The box: "2.4 GHz FLRC. 2.6 Mbps!" After the first run the poster gets a sticky note: "raw air
rate, not what arrives".

Rules as shown: "Send 100 packets. One error and the gate fails. Real bench today: 20 of 20, the
gate of 100 fails."

- 100 beats, one 511-byte packet [M] per beat. Beat `gate.beatS` 0.6 s [P]: a run is about 60 s.
- **Two arrows, one needle.** The arrow over board L is the sender's frequency error, the arrow
  over R the receiver's. The needle is their sum and must stay in the green window. `A`/`D` swings
  the sender arrow left or right, the way the key points; `←`/`→` the receiver. In the first run LGTM's code comment "RX tolerates" shows on
  screen and BitBlitBoi strikes it out (lines L11, L12).
- **Packets 1 to 20:** zero drift, no events. They always pass, even idle and even while the
  player fiddles: the trims and holds stay locked on the cold boards. This matches the measured
  20/20.
- **Packets 21 to 100:** both arrows drift as a seeded random walk with growing step (the boards
  warm up). Telegraphed events, each visible at least 1.0 s before it hits:
  - Franchovy's microwave (2.4 GHz noise, "ding" warning, 3 beats). Microwave ovens near 2.45 GHz
    is a rule of thumb.
  - The cat shifts on the router (Wi-Fi lights flicker, 2 beats).
  - The Bluetooth speaker plays the soundtrack (1 beat).
  - LGTM "optimises" the trim (the needle jumps, 1 beat).
- **Hold:** `Space` skips one beat without sending. Not an error. At most 5 holds per run. Space
  during a warning arms the hold for the event's first beat instead of spending it early. The
  microwave, the cat and the speaker together need 6 beats; the panel says so and points at `O`.
- A packet outside the window, or sent into an event, fails. The run stops and names the packet and
  cause: "Packet 37. Needle out by 12. Cause: receiver drift." / "Packet 58. Microwave. Nobody's
  fault. Franchovy's fault."
- The microwave can be asked off once. Events drop but do not vanish: "The neighbours have Wi-Fi."
- **Fairness target (vitest):** a bot with 250 ms reaction and perfect trim passes 1 to 20 always,
  reaches 50 in at least 50 % of 1000 seeds, passes 100 in 2 to 8 %. A pass is possible and rare.
  The seed is shown on the receipt. The gate steps on a fixed 60 Hz tick, so 60, 120 and 144 Hz
  screens play the same gate (tested); at 30 Hz it is harder but still reaches 50.
- **Pass ending:** "100 of 100. In a game. The real bench is still red." Sticker "Passed the game,
  not the hardware". The claim card still wants "not yet" for 2.4 GHz.
- **Fail ending:** "41 of 100. Same as the real bench: not yet."

### 5.5 Failures and shortcuts (never a hard block)

| Where | Failure | Funny result | Shortcut |
| --- | --- | --- | --- |
| 1 | Power before antenna | Smoke puff, "Lucky." | BitBlitBoi plugs them in |
| 1 | Spare antenna missing | Caption: Racoodni on the window ledge | The crate has another one |
| 2 | "Answer" before "call" | The hands wave and miss | Auto after 10 s |
| 4 | Leaving mid-crawl | Transfer keeps running; the feed gives the percent on return | Beanbag: "sleep on it" skips to done |
| 4 | Waiting is boring | — | **Sneakernet**: Franchovy takes a USB stick by scooter, 2 min. Notebook: "this file went by foot" |
| 4 | Hourglass dry | Bar freezes, sign gives minutes left | Wait, mute, or move the chat |
| 4 | Link on the island lane | "Not measured" | One move back |
| 5 | Idle at the prompt | — | `uptime` types itself after 8 s |
| 6 | Gate fails (expected) | Packet and cause named | Try again; Shadrach "ship what is proven" (to step 7); LGTM's certificate "20 × 5 = 100", stamped "not accepted" (L5, L6); LGTM's offer to set errors to zero in the log, deleted (L13) |
| 7 | Wrong sticker | It peels off with a reason | Shadrach fills the card after two wrong tries |

### 5.6 The claim card (whiteboard, step 7)

| Row | Right sticker (auto-note) | Wrong try, and what the board says |
| --- | --- | --- |
| 868 MHz FIPS | **running** ("lab bench, 0.007 Mb/s, 2026-11-10") | not yet: "It ran. Logged in. Rekeyed. Give it its sticker." |
| 2.4 GHz FIPS | **not yet** ("20 of 20; gate of 100 not passed") | running: "Who measured that? Nobody. The sticker peels off by itself." |
| test balloon | **predicted** ("the sums work; nobody tried the whole trip") | running: "Geometry, yes. Whole trip: not tested. Predicted." |

The right answers are read from the `claim` field of `mesh/bench.data.ts`, so the card cannot drift
from felix-bot's data. If the player moved the link to the island lane and left it there, row 1
shows "running (on 868.1 only)".

## 6 Part B "One Breath a Day" (Thursday set-up, Friday payoff; later round)

Pending FLX: `docs/MESH-GAMEPLAY.md:575` says the W5 balloon "explains nothing". This part gives
it one small puzzle about one balloon. If FLX keeps line 575, Part B is cut and the claim card's
third row stays as is.

The test balloon's card: "Ears: 2.4 GHz only. Mouth: 433 MHz only. One burst a day. Daylight only."

Thursday, on the bench (2D panel, no world model needed), four dials:

| Dial | Right answer | Wrong choice and its line |
| --- | --- | --- |
| Talk up with | 2.4 GHz board | 868 board: "It is not ignoring you. It has no ears for that band." |
| Listen down with | 433 MHz receiver | 2.4 board: "You are waiting for an answer in a language it never speaks." |
| Receiver | "Steady" TCXO receiver | "Bakery crystal": "Out of tune. The burst lands next to where you listen." / LGTM's "software-corrected, trust me": the needle shows "unknown", the burst is lost (L12) |
| Burst time | a daylight minute from the game sun (`world/layers/sky/astro.ts`) | night: "Solar, daylight only. The balloon has no night shift." |

- 24.1 J supercap [M], one burst per day [M], daylight only [M]. A wrong setup costs a day:
  "Burst used. Next: tomorrow." Sleeping at the flat skips to the next day. Gigi sets the dials
  after two lost days.
- Notebook only: 0.5 ppm at 433 MHz = 216.5 Hz [A]. felix-bot's "about 50 to 60 times frequency
  budget" [M] is quoted as written and not converted.
- **Friday payoff (inside M8).** M8 already has "one orange test balloon lights every string for
  half a minute". With a correct Thursday set-up the 433 receiver on the cowork roof catches one
  word in that half minute. The bench SSHes it across the last metre of table at 868 MHz:
  `cat postcard.txt` → `test`. The cohort cheers far too loudly. HUD tag: "simulated: one raw
  radio message, not FIPS, not tested end to end". Sticker "Proof of Patience".
- No range or altitude figure is shown. The world balloon stays the M8 one (one sphere, one line).

## 7 Part C Demo Day W5 hooks (later round, with the W5 lock-in)

`docs/DEMO-DAY.md` section 8 keeps its W5 room ("Unplug the internet", puzzles 1 to 5). This
mission feeds it:

- Lamp (5) "No path today. Not tested yet." reads the claim card's 2.4 GHz row.
- The claim card is the demo's title slide.
- The crawling SSH login is the live demo beat: 21 people hold their breath; "exit 0"; zaps.
- **Lesson glitch, always:** row one: "Show it on 2.4 GHz. Faster." Buttons: "Not yet: 20 of 20,
  gate of 100 not passed" (fix) · "Sure, one second" (the box beeps, the card goes red
  "unproven claim") · Ask Bit · Own it.
- Teach-back: "So is FIPS over radio real?" → "Yes, on 868, on a bench, slowly." / "Yes,
  everywhere, fast." / "No, it's all a game." Wrong answers cost nothing; the asker explains.
- Grey gentlemen's weekly offer: "GreyFibre. Ten gigabits. Your door, our cloud." The bank
  shortcut: "Bandwidth: ten gigabits. Doors you own: zero." (Name collision check open.)
- Digest: "Fastest demo of the week: no. Most honest: yes." / "Arr. Slow sails still reach port."
- The Demo Day draft "Bench Press" (whole W5 room on the bench, GreyFibre outage) is an
  alternative room for FLX to pick (section 12).

### 7.1 Epilogue "The parcel" (FLX idea, 2026-11-26; needs FLX's yes on the frame)

After the first failed Hundred, post arrives at the cowork. An anonymous box from a far-away
warehouse, no return address, an unreadable manual, one sticker. Inside: a mesh device that
"passes" the Hundred at once. Fiction, unbranded, no real maker, no national stereotype.

- The comedy: it works too well. The lesson: closed firmware. Nobody can read it.
- BitBlitBoi traces what it sends: packets to an address nobody on the island knows. Shadrach
  makes a copy of the firmware dump "for later". The cohort asks "do we trust a box we cannot
  read?" and leaves it in a drawer. The claim card does not change: 2.4 GHz stays "not yet".
- It is one of the cryptic messages `CLAUDE.md` allows in weeks 1 to 5. It must not name the
  sender, a submarine, balloons in plural, or anything global. The device never runs FIPS on
  screen. Notebook: "fictional device; the real 2.4 GHz gate is not passed".
- Not in the slice.

## 8 Dialogue

At most 90 characters each, no "crypto", "blockchain", NIP or BOLT numbers, no combat or captivity
words, no "hop". Lines go to the subtitle panel by speaker name; no NPC models needed. In code,
every number the data holds (50, 7, 20, 100, 36, 14, 20 min) is a `{key}` placeholder, so the
lines below show as numerals in the game and follow felix-bot's corrections (round 17b).

| Id | Speaker, trigger | Line |
| --- | --- | --- |
| L1 | BitBlitBoi, step 1 | "Antenna first, then power. A radio without one shouts into its own face." |
| L2 | LGTM, step 1 power first | "I powered both boards to save time. Time saved: zero. Antennas attached: zero." |
| L3 | BitBlitBoi, ping gate green | "Fifty out, fifty back, zero lost. It works. Don't ask how fast." |
| L4 | Franchovy, menu crawling | "At seven kilobits I can bake bread before the menu arrives. I will bake bread." |
| L5 | LGTM, Hundred shortcut | "Ran the Hundred. Twenty of twenty, five times. Rounding to a hundred. LGTM." |
| L6 | BitBlitBoi, answer to L5 | "Twenty five times is not a hundred. It is twenty with confidence." |
| L7 | BitBlitBoi, rekey | "It changed keys mid-file and did not drop a byte. I need to sit down." |
| L8 | LGTM, hourglass dry | "I lent my agents the bench radio. They spent the hour's airtime saying hello." |
| L9 | BitBlitBoi, chat moved | "Chat goes to the island lane. The link stays where felix-bot measured it." |
| L10 | Shadrach, hourglass dry | "Thirty-six seconds an hour. Back in my day we called that broadband." |
| L11 | LGTM, Hundred intro | "My code comment says the receiver tolerates drift. I wrote it with confidence." |
| L12 | BitBlitBoi, strikes the comment | "The receiver's error spends the same budget. It is not spared. It is half of it." |
| L13 | BitBlitBoi, LGTM's log offer | "You cannot LGTM physics. Delete that." |
| L14 | Shadrach, gate fails | "Twenty clean is a demo. A hundred clean is a promise. Not yet." |
| L15 | Franchovy, step 5 | "You typed uptime and it answered. People cry at weddings for less." |
| L16 | BrainOrb, `uptime` output | "Load average fourteen. Those are my agents. They are all very busy saying hello." |
| L17 | Gigi, at the bench | "If it works slowly on stage, it works. If it is fast on a slide, it is a slide." |
| L18 | Gigi, claim card | "Write 'not yet' on the card. 'Not yet' is a promise you can keep." |
| L19 | Avó Lurdes, feed, chat moved | "Fourteen robots said hello on my lunch channel. Nobody said hello to me." |
| L20 | Avó Lurdes, feed, deck crawling | "My letters to Venezuela took three weeks. You are crying about minutes?" |
| L21 | Shadrach, sneakernet | "A USB stick on a scooter. The oldest network. Never had a duty cycle." |
| L22 | BrainOrb, link on island lane | "More speaking time is not more proof. LGTM, write that on your forehead." |
| L23 | Shadrach, Part B wrong band | "It listens on one band and talks on another. Like me at standups." |
| L24 | Franchovy, Part B | "One burst a day, only in sunshine. The balloon and I share a work ethic." |
| L25 | BitBlitBoi, Part B payoff | "Up and down in one burst. The last metre of table took longer." |

Captions (room voice, not counted):
- "Racoodni sits on the window ledge with your spare antenna. There are no raccoons on Madeira."
- "The cat lies on the router. Packet 47 says hello to the cat."
- "Racoodni takes the 2.4 GHz box for a walk. Gate result: unchanged."

System lines: "Out of air. The law says: wait." · "131,072 bytes. Exact. 200." · "exit 0." ·
"FIPS on 869.5: not measured." · "Keys changed. Nobody noticed. That is the point." · "100 of 100.
In a game. The real bench is still red."

## 9 Bench notebook page (Builder notebook, opt-in)

> **FIPS over radio: what really ran**
>
> Measured by felix-bot, hardware programme balloon-fresh, on **2026-11-10**. Two boards on one
> lab bench, not across the island.
>
> **Running (868 MHz band, measured)**
>
> | Everyday | Real term | Value |
> | --- | --- | --- |
> | Both sides checked each other | Authenticated FIPS session, initiator and responder | yes |
> | Every call answered | IPv6 ping, each way | 50/50, 0 % loss |
> | Changed keys and kept going | Rekey, then a second 50/50 gate | passed |
> | The menu and the deck arrived whole | HTTP at 128 KiB and 1 MiB | 3/3 exact lengths, HTTP 200 |
> | Logged in by key | SSH over the FIPS IPv6 address, public-key auth | exit 0 |
> | How fast | End to end on the bench | about 0.007 Mb/s |
> | Setup | EU-868, FLRC-650 profile, 128-byte air packets, 14 dBm, 868.1 MHz | measured |
>
> **Not yet (2.4 GHz band)**
>
> | 511-byte packets | 20/20 both ways |
> | --- | --- |
> | Strict gate | 100 packets, zero errors: **fails** |
> | Therefore | no 2.4 GHz FIPS, IPv6 or top-speed claim |
> | 2.6 Mbps | raw FLRC air rate, **not** what an application gets |
>
> **Rules of the air (EU).** 868.0 to 868.6 MHz: 1 %, 36 s per hour. 869.4 to 869.65 MHz: 10 %,
> 360 s per hour. Counted per transmitter. The island mesh lives on the 10 % lane; the bench link
> was measured on the 1 % lane.
>
> **Test balloon.** Hears 2.4 GHz only. Its only transmitter is the 433 MHz downlink with a 0.5 ppm
> TCXO, about 50 to 60 times inside the frequency budget. One burst per day from a 24.1 J
> supercapacitor, daylight only. Geometry proven, radio path asymmetric (2.4 up, 433 down), not
> tested end to end. In this game the balloon message is a simulation.
>
> **Lesson from the bench.** A code comment said "RX tolerates". It was wrong. The receiver's
> frequency error uses the same budget as the sender's.
>
> **Open question.** Is the bench rate set by the radio or by the 1 % rule? felix-bot is checking.
>
> **In the game.** Times and percentages are arithmetic on the numbers above. Airtime per file,
> the gate's drift and the microwave are game tuning, marked placeholder.
>
> **Words.** FLRC: a fast radio modulation. Duty cycle: the share of time a radio may transmit.
> Rekey: changing session keys mid-session. TCXO: temperature-compensated crystal oscillator.
>
> **Real projects.** FIPS, Free Internetworking Peering System, MIT: fips.network ·
> github.com/jmcorgan/fips (in development, not yet stable; upstream ships UDP, TCP, Ethernet,
> Tor, Nym and Bluetooth; radio is not an upstream transport; this bench result is felix-bot's,
> not an upstream release). Meshtastic: meshtastic.org. balloon-fresh: link pending FLX's check.

Official project pages only; no affiliate links. Before shipping, read the FIPS README live and
re-check "not yet stable" and the transport list (`GAME-DESIGN.md`: "mechanics only from the live
FIPS text").

Checked live 2026-11-26 (round 17): the README says "The protocol and APIs are not yet stable"
(v0.6.0-dev, release v0.5.2, MIT) and lists "UDP, TCP, Ethernet, Tor, Nym, and Bluetooth (BLE
L2CAP)" as shipping. Bluetooth is a radio; what is missing is LoRa or any sub-GHz radio. It names
no serial or planned transport either. The earlier draft's "radio transports as
planned" was wrong and is corrected above and in `bench/lines.data.ts`.

Built in round 17 (branch `r17/bench`): Part A as section 11 says. Deviations: the bench stands
in the courtyard's hacker corner (167.6, 734.8), not on the 2nd floor, because upper floors are
not walkable; every measured fact carries `review: 'pending felix-bot confirmation'` because two
of his 2026-11-10 reports disagree. The precondition docs commit (felix-bot's three-part wording)
is not done: his wording is not in the repo yet.

## 10 Data and code

### 10.1 Which file holds what

| File | Holds | Never holds |
| --- | --- | --- |
| `apps/web/src/mesh/rules.data.ts` (existing, `r16/integrate`) | Read only by the bench: `airtime.subBand`, `airtime.dutyCyclePct` 10, `airtime.busyBandPct` 1, `airtime.messageS` 1.5 | No bench, FIPS or balloon key |
| `apps/web/src/mesh/bench.data.ts` (new) | Every [M] and [R] fact of sections 5, 6 and 9 as `Fact<T>`: `value, unit, source, basis, confidence ('measured' \| 'rule' \| 'placeholder'), measuredOn ('2026-11-10' \| null), by ('felix-bot' \| null), claim ('running' \| 'not-yet' \| 'predicted' \| null)` | Week 6 data (`balloon.data.ts` stays internal) |
| `apps/web/src/bench/feel.data.ts` (new) | [P] only: `clockFactor`, `gate.beatS` 0.6, window, drift curve, event schedule, holds 5, idle 8 s, SSH 4 KiB, `rawKbps` 650, `overhead` 1.0, standup 2 messages per agent, agents 14 | Physics |
| `apps/web/src/bench/lines.data.ts` (new) | Every visible string: L1 to L25, captions, signs, card texts, notebook words, with `{key}` placeholders filled from `bench.data.ts` | Literal numbers |

Keys of `mesh/bench.data.ts`:
`fips868.rateMbps 0.007`, `fips868.freqMHz 868.1`, `fips868.profile 'FLRC-650'`,
`fips868.airPacketB 128`, `fips868.txDbm 14`, `fips868.session 'initiator+responder'`,
`fips868.pingGate 50`, `fips868.lossPct 0`, `fips868.rekey true`,
`fips868.httpSizesB [131072, 1048576]`, `fips868.httpExact '3/3'`, `fips868.ssh 'exit 0'`,
`fips868.claim 'running'`, `fips24.variantB 511`, `fips24.passed 20`, `fips24.gatePackets 100`,
`fips24.gateErrors 0`, `fips24.gateStatus 'fails'`, `fips24.rawAirMbps 2.6` (`isThroughput:
false`), `fips24.claim 'not-yet'`, `testBalloon.rxBand '2.4 GHz'`, `testBalloon.txBand '433 MHz'`,
`testBalloon.tcxoPpm 0.5`, `testBalloon.budgetFactor '50-60x'`, `testBalloon.supercapJ 24.1`,
`testBalloon.burstsPerDay 1`, `testBalloon.daylightOnly true`, `testBalloon.claim 'predicted'`,
open flags `rateIsDutyBound null`, `fastLaneTested false`, `sshAirtimeS null`.

### 10.2 Module `apps/web/src/bench/`

| File | Content |
| --- | --- |
| `logic.ts` | Pure. Step machine (steps 1 to 7, shortcuts as edges). `transferS(bytes)`, `airtimeS(bytes)`, rolling `Hourglass` per lane (3600 s window), `minMutes()`, chat lane move, link lane move with `measuredHere()`, rekey at 50 %, claim card check against `claim` fields |
| `gate.ts` | Pure seeded `stepGate(state, input, dtS, rng)`: drift, events with warning time, holds, failure cause and packet |
| `view.ts` | 2D DOM/SVG overlay in the minigames style, HUD styling (subtitle box, key hints, no comic): boards, hands, ping dots, progress bar, hourglass, gate needle with two arrows, claim card |
| `hud.ts` | Progress chip through the mesh feed slot; notebook page rendered as `NotebookRow`-shaped rows |
| `store.ts` | `secsim.bench.v1`: step, shortcuts used, lane choices, best gate, claim card. Corrupt input falls back to a fresh state |
| `index.ts` | `createBench(ports)`, `update(dt, subject)`, `prompt()`, `dispose()`, `debug` |

## 11 First playable slice: "Bench Day" (one agent, one round)

**Precondition.** `r16/integrate` is merged into `feat/walkable-bay` (the airtime keys above come
from there). Then one docs-only commit replaces the stale "never claim FIPS over the radio" lines
with felix-bot's three-part rule: `docs/DEMO-DAY.md:284-285`, `docs/KNOWLEDGE-BASE.md` F2, the FIPS
paragraph of `docs/BALLOON-MESH.md` on his branch, and point 5 of the r16 follow-up. felix-bot
offered that edit; take his wording.

**In.**
1. `mesh/bench.data.ts`, `bench/feel.data.ts`, `bench/lines.data.ts` as in section 10.
2. `bench/logic.ts`, `bench/gate.ts`, `bench/view.ts`, `bench/hud.ts`, `bench/store.ts`,
   `bench/index.ts`.
3. Part A steps 1 to 7, every shortcut of 5.5, the notebook page of section 9.
4. Entry: prompt "E: sit at the bench" at a walkable point within 10 m of the cowork
   (`locations.json` cowork, about 174, 728; pick the exact point with a scratchpad survey of the
   cowork props layer, not a guess). On by default, `?bench=0` turns it off.
5. Hooks marked `// bench hook` in `game.ts` only: create, update, prompt chain, debug, dispose.
   The blocked flag is shared with the minigames and the lock-in. `say` is the story subtitle port
   already passed to the minigames.
6. Debug `game.debug.bench`: `start()`, `step(n)`, `skipCrawl()`, `lane('link' | 'chat', lane)`,
   `mute(n)`, `gate(seed, bot?)`, `claim(row, sticker)`, `state()`, `reset()`.

**Out.** Part B (cut first, pending FLX on `MESH-GAMEPLAY.md:575`), Part C (with the W5 lock-in),
the parcel, NPC models, 3D bench props, new audio, touch.

**Vitest (`apps/web/tests/bench.test.ts`).**
1. `transferS(1 MiB)` = 1198 s ± 1, `transferS(128 KiB)` = 150 s ± 1, computed from the data.
2. Hourglass: 36 s per hour on the bench lane, 360 s on the island lane; 24 and 240 messages fit.
3. Standup: 28 messages run dry on the bench lane; moving the chat fits; `minMutes()` mutes fit and
   one fewer runs dry (with today's data: 8 and 7).
4. Link on the island lane: `measuredHere()` false, the bench never shows "running" there.
5. Gate: packets 1 to 20 never fail over 1000 seeds with idle input; the 250 ms bot reaches 50 in
   at least 50 % and passes 100 in 2 to 8 %; every failure has a packet and a cause.
6. Honesty: no string pairs "2.4" with running, session, IPv6, Mb/s, speed or throughput, except
   inside "in a game"; "2.6" appears only with "raw air rate"; every `confidence: 'measured'` fact
   has `measuredOn: '2026-11-10'` and `by: 'felix-bot'`; claim card answers equal the `claim` fields.
7. Secrecy and house words: no bench string contains submarine, Rudi, Ransom, global, worldwide,
   balloons, hop, chain, week 6, W6, blockchain, crypto.
8. Every path, all shortcuts included, reaches the claim card (exhaust the step machine).
9. Every line at most 90 characters. Save round trip; garbage falls back.

**Acceptance.** `corepack pnpm -r typecheck` and `test` green. Headless Chrome (throwaway profile,
`--disable-sync`, own port, never 5231, never Edge): one playthrough with shortcuts off, one with
every shortcut; screenshots of the crawl, the dry hourglass, a failed gate and the claim card; no
console errors; idle cost one distance check per frame; draw calls unchanged.

**Effort** [P]: about 1,100 to 1,400 lines, about 300 of them tests.

## 12 Open questions

### For felix-bot (facts to confirm)

1. Is 0.007 Mb/s a wall-clock rate paced by the 1 % duty cycle, or the radio's own limit?
   (1 % of 650 kb/s is 6.5 kb/s, suspiciously close.)
2. Is "650" in FLRC-650 the raw rate in kb/s? What overhead factor turns file bytes into airtime?
3. Does the FLRC-650 profile fit inside the 250 kHz of 869.4 to 869.65 MHz at all? If not, the
   "not measured" trap becomes "does not fit", which is a stronger line.
4. Bytes and airtime of one SSH login with `uptime` over the bench link.
5. Is antenna-before-power a hard rule for these boards or a rule of thumb?
6. The decoy "bakery crystal" receiver: a plausible ppm for a plain crystal at 433 MHz.
7. How did the W5 test balloon get up? (Offscreen, no launch shown, is the current plan.)
8. May balloon-fresh be linked publicly, and may he appear as "felix-bot" in the credit?

### For FLX (taste decisions)

1. Part B: does the W5 test balloon get its one small puzzle, against `MESH-GAMEPLAY.md:575`
   ("explains nothing")?
2. The parcel epilogue (7.1): keep it, and is "anonymous box, closed firmware, left in a drawer"
   the right frame?
3. Demo Day W5: keep `DEMO-DAY.md` section 8's room and feed it (recommended), or switch to the
   whole-room "Bench Press" variant with the GreyFibre outage?
4. Names: "Slow and Proven", "The Hundred", "Proof of Patience", "GreyFibre" (collision check).
5. The `uptime` joke shows load average 14 for LGTM's agents. Fine, or too inside?
6. Gate difficulty: pass rate 2 to 8 % for a perfect bot. Rarer, or more often?

## 13 How the three drafts were merged

Scores 1 to 5: fun, teaching by doing, honesty, comedy, fit to existing systems, buildability.

| Draft | Fun | Teach | Honest | Comedy | Fit | Build | Kept |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bench Day (cowork) | 4 | 5 | 5 | 4 | 4 | 5 | Base: steps, hourglass and agents puzzle, two-arrow gate, shortcuts, slice shape |
| Bench Press (Demo Day) | 4 | 4 | 4 | 5 | 3 | 3 | Claim card with stickers, 2.6 Mbps poster, failure causes, Friday glitch, GreyFibre. Its airtime model (33 h for 1 MiB) reads 0.007 Mb/s as an on-air rate, which contradicts the wall-clock reading; dropped |
| Proof of Patience (field) | 5 | 4 | 4 | 4 | 3 | 2 | Honesty table, ears and mouth, three receivers, LGTM certificate, lane trap with Avó Lurdes, the "test" payoff. The world trip (kit carrier, sky port, balloon model) is too big for one round |

Corrections made while merging:
- The drafts assumed new keys `airtime.subBandMHz` and `airtime.dutyCyclePctFast`. `r16/integrate`
  already has `airtime.subBand` '869.4-869.65', `airtime.dutyCyclePct` 10 and
  `airtime.busyBandPct` 1. The bench reads those and adds no key to `rules.data.ts`.
- The island Meshtastic lane is the 10 % lane, so "move the chat there" is the natural fix and
  "move the link there" is the honest trap.
- Agent arithmetic recomputed with overhead 1.0 and the link's full airtime (15.2 s): mute 8 fits,
  mute 7 runs dry. Tests derive it from the data, so a new overhead from felix-bot cannot break it.
