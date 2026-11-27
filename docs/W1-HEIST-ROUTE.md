# W1 "Proof of Coffee": the heist route

Route proposal. For the playable campaign, [the locked screenplay detail](DREHBUCH-DETAIL.md) and [W1 design](design/W1.md) take precedence. The timed delivery rules are a standalone prototype.

A one-page spec for the part that is missing. `docs/DEMO-DAY.md` section 4 already describes the
room: four walls, the machine with three lamps, the three boxes, the press, the grey desk. That
room is good and stays exactly as written. What this page adds is **how the player gets to it and
why every metre of that trip is doing work**, because the complaint is not that the puzzle is bad
but that getting to the puzzle costs flow.

Three rules for everything below:

1. **No trip is only a trip.** Every leg has something to look at, overhear, pick up or dodge.
   The taxi is not a loading screen; it is the only place where two characters can talk while
   the player is not asked to press anything.
2. **The player is never lost.** One marker, one sentence, one next step. If a leg has a
   decision, it has two options and both are correct.
3. **Nothing here is a code change.** Places, times, dialogue keys, what lies where. The room of
   `DEMO-DAY.md` 4 is untouched.

## Cast of the route

Places from `data/locations.json`, so the spec sits on the map that exists.

**Arrival (Felix, 2026-11-27):** the player lands on Sunday, alone. A scooter with a note waits at
the airport instead of Gigi; the flatmates are met first and Gigi turns up on the Monday Walk (by
e-scooter, from the beach through the seaside tunnel to Câmara de Lobos, a white rabbit leading).
Nothing on this route depends on the old pickup, and Leg 1 is the first time the player meets
Franchovy, which is now also the first time they meet anyone from the cohort.

- **Coworking** — where the week starts and where every leg returns.
- **Barreirinha Bar Café** — Franchovy at the grill, Monday after the Walk.
- **Market Hall** — the coffee. The only reason a heist needs a market.
- **Cathedral and Centre** — the grey bank branch, and the taxi rank outside it.
- **Funchal Harbour and Marina** — the crate of adapters, and the pirate ship that is always
  there and never explained.
- **Cable Car and Monte** — the long way up, used once, deliberately, as a reward.

## The route, in order

### Leg 1 · Monday, after the barbecue · Coworking → Barreirinha (walk, 90 s)

Franchovy hands over a paper slip: *"Twenty of us drink coffee here. What if the machine brewed
only for honest coins? Bring me a bag Monday night, and prove it."* **The slip is an object.** It
goes into the inventory and it stays there until Friday: the player can look at it, and it is the
first thing the game lets them carry, which is what makes every later errand legible.

The walk down to the bar is short and downhill. **On the way:** the cohort is carrying tables back
inside, and one of them drops a stack of cups. Nobody is asked to help; if the player does, they get
a cup that turns up again on Friday in the room, on the machine, as a joke. That is the only
optional thing on the route and it costs 6 seconds.

**And on the way, the first time the game says someone is watching.** At the corner before the bar
a grey gentleman in a grey suit is handing out flyers for the Time-Savings Bank: *"Save time. We
keep it safe."* As the player passes, he does not offer a flyer. He takes a photograph. No dialogue
box, no sound cue beyond the shutter, no character turns to comment, and the player is not asked to
do anything about it. Three weeks later it means something. It is the cheapest thing in the whole
week and it is the one that stays.

### Leg 2 · Tuesday morning · Coworking → Market Hall (scooter, 2 min)

A marker on the market. **On the way:** the market run is the tutorial for the scooter's cargo
box, because the coffee is heavy and the player has never carried anything. Two turns, one
traffic light, one tourist stepping out. Nothing can kill the player; the coffee can spill, and
if it does, the vendor gives another bag and says something rude about tourists. Spilled coffee
costs 15 seconds, not a retry.

**At the market:** the vendor only sells to someone with a fob. The player shows it. *"Ah. One of
the ones with the keys."* The bag is 1 kg and goes in the cargo box.

**A parcel nobody ordered.** The scooter's cargo box already holds something when the week starts:
a small parcel, addressed to nobody, in handwriting the player will not recognise for five weeks.
The player cannot open it and the game does not comment. It is the week 5 device, and putting it in
the box on day two is cheaper than any cutscene in week 5. **Cut this first** if the finale should
stay quieter. **What lies here:** the
vendor's own coin slip is taped to the till, and it is the first place the player sees that other
people's money is a slip of paper with a stamp on it, not a number in an app.

### Leg 3 · Wednesday · Coworking → Harbour (scooter, 3 min)

The adapters are in a crate on the mole, next to the pirate ship. **On the way:** the harbour
road runs behind the marina and past the berth, and the ship is visible the whole way. This is
the leg that plants week 6 without saying a word about it. A crew member is painting something on
the hull and does not look up.

**At the harbour:** the crate is locked with a two-digit code. The code is on the captain's
shipping notice, which is pinned in the cowork and which the player has walked past four times.
If they have not read it, the crew member says *"Two digits. It's on the board you keep ignoring."*
No search, no puzzle, one walk back — or the alternative: the crew member opens it if the player
brings him a coffee, which they now can, because they have the coffee. **Both routes are correct.**

### Leg 4 · Thursday, 16:00 · Coworking → Cathedral and Centre (taxi, 4 min)

The taxi exists for this leg. The player flags it outside the cowork; the driver is an invented
character with opinions and is the only voice in the game that talks over a fade.

**How a ride is paid, decided by Felix: only sats.** On Madeira in this game there is no card and no
cash; the fare is in sats and every ride is a Lightning payment. That is why the driver is the only
character who argues about money on a route: he takes euros, he has always taken euros, his card
machine works, and the player's money does not fit in it. **The first ride is a conversation, not a
transaction:** the driver wants to know what a sat is, whether it is a coin, who prints it, and what
happens when his bank is shut. The player answers by paying, not by explaining: one tap, the fare is
settled, and the driver looks at his own phone for a full second longer than he needs to. **After
that first time he takes sats without a word**, which is the loudest thing the game says all week
about money that settles without a bank in the middle. If the player has nothing to pay with, the
ride still happens and the driver says *"You owe me one. Like everybody in this town."* — a debt, not
a lock-out, exactly as `DEMO-DAY.md` asks for lessons that never hard-block.

**On the way (this is the whole point of the leg):** the taxi passes the bank branch, and the
driver gives the week's thesis in four sentences, unprompted, because he has been driving the
cohort around all week and has thoughts. *"You know what I do not understand. My card says I have
money. The bank says I have money. When the bank's computers are down, do I have money?"* The
player is not asked to answer. He answers himself: *"I ask because it happened in March."*

**At the bank:** the player does not rob it. They take a **number** — the ticket machine, "Now
serving 0001, your number 9999" — and that ticket is an item that turns up in the room on Friday
as the grey desk's own prop. The bank leg exists to make the room's grey desk mean something.
Duration in the building: 40 seconds, one queue, one ticket, out.

### Leg 5 · Thursday night · Coworking → Cable Car and Monte (cable car, 8 min, optional)

The reward leg, unlocked only if the player did all four. It is the one long trip in the week and
it is allowed to be long **because it is the reward**, not because the game needs the player
somewhere. The cabin crosses the whole bay at dusk, the cohort is in it, and nobody says anything
about the mission. This is where the player gets to look at the island they are saving the
week's puzzle for.

**What lies here:** nothing needed. That is deliberate. A week without one place that asks
nothing is a week that feels like a checklist.

## Carrying: what the player is holding

Felix decided: **an object really travels.** The slip Monday, the coffee bag Tuesday, the adapters
Wednesday, the bank ticket Thursday. They sit in inventory slots and can be looked at; the door to
the room on Friday is the transition, and what the player is carrying walks in with them.

That one rule is what makes the legs feel like errands instead of fast travel. It also sets a hard
budget: **five slots at most**, which is what `DEMO-DAY.md` 4 already assumes. Nothing on this route
may add a sixth item, and no leg may need an item it does not hand you.

Two things the inventory must never do: lose an object on a spill (the coffee bag is replaced, the
slip is not), and gate the room on an object being present (`DEMO-DAY.md` 4 substitutes every leg,
see below).

## Friday: the room

The player arrives at the annex with the coffee, the adapters, the ticket and the cup. The door
is the transition; `DEMO-DAY.md` 4 runs unchanged. Five inventory slots are used at most, which
matches the room's stated budget.

**If a leg was skipped:** the room fills the gap in fiction, never with a lock-out. No adapters
means the machine refuses and Shadrach lends his, with a comment. No coffee means Franchovy
brewed it himself and is smug about it. The ticket is the only item with no substitute, and
without it the grey desk's drawer simply does not open — the bonus, not the puzzle.

## What the player learns on the way, without a lesson

- **Keys:** the fob opens the market vendor's till conversation and the crate. A lock asks
  whether the key fits, never who you are. Taught by doing it twice.
- **Ledgers:** the vendor's slip taped to the till, the bank's ticket, the captain's shipping
  notice on the board. Three sheets of paper that disagree, one of which the player wrote.
- **Coins:** the coffee costs money the player has and the code costs a coffee. Nothing is
  explained. Tuesday's market and Wednesday's crate are the same transaction twice.

## Timings, one line

Mon 90 s walk · Tue 2 min scooter · Wed 3 min scooter · Thu 4 min taxi + 40 s bank · Thu night
8 min cable car (optional) · **about 18 minutes of travel across the week, of which 8 are the
reward**. The room itself is 15 to 22 minutes per `DEMO-DAY.md`. Travel is not the cost of the
week; it is 40 % of it, and every leg pays for itself.

The first taxi ride is 30 seconds longer than later ones because of the sats argument. It is the
only place on the route where the game spends time on money instead of on movement, and it is
deliberate: the argument is the lesson, and it happens where the player cannot walk away.

## What this needs from the code, when someone builds it

- A **taxi** flag point and a ride: fade, four lines of driver dialogue, arrival. No route
  simulation. Fares are sats-only and the first ride carries the argument; after it, it is a tap.
- **An inventory** of at most five slots with objects that survive a leg and walk into the room.
  This is the one system the whole route hangs on, and it is what the W1 room already needs.
- **Cargo** on the scooter: one box, one item, spill is a timer not a fail.
- **Four items** with inventory slots: coffee bag, adapters, bank ticket, cup.
- **One optional leg** that gates on the other four and grants nothing but a view.
- Nothing else. The room already exists in spec, and the puzzle does not change.
