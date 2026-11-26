# W1 "Proof of Coffee" — the heist version

One page. Places, timings, what lies where. No code.

Status: proposal by felix-bot, 2026-11-27, for Felix to accept or cut. This extends the W1 room in
`docs/DEMO-DAY.md` §4; it does not replace it. The room stays the centre; it stops being the whole
mission.

## The problem this fixes

The W1 room is four walls and one camera each. Everything can be solved standing still, and the
world outside is decoration. Felix's note on the last playtest: too much slop, too little flow, and
the taxi is on its way because nobody wants to walk.

The fix is not more puzzle. It is that **the room cannot contain its own answer.** One piece of the
solution is always somewhere else, and getting it is the interesting part. A lock-in with an errand
is flow; a lock-in without one is a menu.

## The route

Five stops inside the bay, all 1:1 real metres, so these times are true.

| from | to | km | taxi | scooter | walk |
| --- | --- | --- | --- | --- | --- |
| Cowork (annex) | Market Hall | 0.90 | 2.3 min | 1.9 min | 10.7 min |
| Market Hall | Barreirinha (Bar Café) | 0.63 | 1.6 min | 1.3 min | 7.5 min |
| Barreirinha | Harbour | 1.23 | 3.1 min | 2.6 min | 14.6 min |
| Harbour | Cowork | 0.60 | 1.6 min | 1.3 min | 7.2 min |

The four legs are the *loop*: the player leaves the cowork, works outward, and comes back. Total
3.36 km, **8.6 min by taxi**, 7.0 min by scooter, 40 min on foot. Every single leg is under four
minutes by taxi, which is the budget: no trip longer than the intro of one song. The taxi speed used
throughout is 6.5 m/s (23 km/h), which is honest for Funchal's old town, not an open road.

Design rule: **never two errands back to back.** Cowork → out → in → out → finale. If a leg has no
event, cut the leg.

## Act 1 — the boxes (in the room, 2–3 min)

Unchanged from `DEMO-DAY.md` §4.1. Three boxes, your fob, the coin slip. Kept because it works and
because it teaches look/take/use before anything moves.

One addition: the coin slip now reads **"Your coins: page 2, page 5 — and one coffee at the Market
Hall."** The errand is planted before the player knows it is an errand.

## Act 2 — the fake order (in the room, then out)

The three orders (B, C, D) stay. D — "Brew 21 coffees at 14:00, pay the café, on my tab" — is green
against the captain's pattern.

**The change:** the checker in the room is dead. Its card says *"Out of order since Monday. Café
Barreirinha has the spare."* The player must take the note to the bar to have it checked.

At the bar (3–4 min there and back): the bartender holds the note against the captain's pattern
taped to the till. Verdict green, and the bonus drawer code is **read off the stamp**, not off the
order — 2114, not 0606. Same numbers as today, one stop further away, and now the player has to
carry a piece of paper across town, which is the whole point.

## Act 3 — the ledger (out, then in)

The press in the room can print, not verify: the printer's ink is the printer's ink. The verifying
copy lives where copies live — **Shadrach keeps the old pages at the harbour**, in the berth
container by the marina.

At the harbour (2.5 min each way): swap in his page 3. He does not hand it over for free: he wants
to know which page. The player has to have pressed first (the room teaches that) and can then name
it. Two minutes, one line of dialogue, no gate.

**The point of the trip:** page 3 is right there in the container, and so are five other pages, and
the player can take the wrong one. Choosing is content.

## Act 4 — the coins (in the room)

Unchanged. Money printer, rule book behind glass, 3 × 7 = 21. This one stays put because it is the
quiet one: no travel, just arithmetic that bites.

## Act 5 — Brew (in the room, 1 min)

Three lamps, the machine, the cart. Same as today.

New: the machine accepts the coffee only if the Market Hall slip was paid. If the player skipped the
market, the machine says *"Not brewed by the cohort."* and the cart still rolls — they just get
nothing from it. **No hard fail.** The skipped errand costs flavour, not progress, per the
"learning is optional" decision.

## What lies where

| place | holds | why there |
| --- | --- | --- |
| Cowork annex | boxes, coin slip, orders, dead checker, printer, rule book, machine | the room is still the centre |
| Market Hall | the paid coffee slip; the stallholder remembers the captain | the errand that looks like shopping |
| Barreirinha | the working checker, the captain's pattern taped to the till | the bar is where the cohort actually hangs out |
| Harbour container | Shadrach's six pages, including the good page 3 | copies live with the person who keeps copies |
| Flat | nothing required; the fridge holds the 24 words from `GAME-DESIGN.md:76` | an optional look, no gate |

## Travelling is not waiting — one event per leg

Required by Felix: every trip has something happening. Each is 10–20 seconds, no cutscene, and each
pays off a later beat.

- **Cowork → Market:** the scooter's front basket holds a package addressed to nobody. It is the
  week-5 parcel, three weeks early, and Rudi Ransom's handwriting is already on it. No comment.
- **Market → Barreirinha:** a tourist asks for directions to the cable car while standing under the
  sign for the cable car. BitBlitBoi, on the radio: *"It is not the map. It is never the map."*
- **Barreirinha → Harbour:** the poncha glass from the night before is still on the harbour wall.
  Someone left a fob next to it. It is not yours; it opens nothing here.
- **Harbour → Cowork:** the grey gentlemen are handing out flyers for the Time-Savings Bank. One
  takes a photo of the player. This is the first time the game says someone is watching, and it is
  three weeks before it means anything.

Radio throughout: the theme track, with BitBlitBoi interrupting with one line per event. This is the
cheap GTA trick — the world talks while you drive.

## Timings

| act | in room | travelling | total |
| --- | --- | --- | --- |
| 1 boxes | 2.5 | 0 | 2.5 min |
| 2 orders → Market → Bar | 2 | 3.9 (2.3 + 1.6) | 7 min incl. the verdict at the till |
| 3 ledger → Harbour → Cowork | 2 | 4.7 (3.1 + 1.6) | 8 min incl. the container |
| 4 coins | 4.5 | 0 | 4.5 min |
| 5 brew | 1 | 0 | 1 min |
| **total** | **12** | **8.6** | **22–23 min** |

Current W1 is 15–22 min. The heist adds about one minute and removes the feeling of standing still,
because 8.6 of those minutes are now going somewhere instead of reading four walls.

## What this costs to build

- **No new 3D interiors.** Market Hall, Barreirinha and the harbour container are already places 6,
  5 and 4 in `data/locations.json`. They need a till, a taped pattern and a container door — all
  props, not buildings.
- **The taxi** is the only new system, and it is a spawn point, a route along existing streets, and
  a fare. It also pays for itself outside W1: Cowork → Monte is 3.02 km, which is 36 min on foot and
  2 min in a car, and the Monday Walk starts there.
- **One new rule:** an item can be carried between places. If that is expensive, the fallback is
  that the note does not travel — the player carries the *knowledge* and types nothing; the checker
  result is a flag. The errand survives; only the paper object does not.

## Where these numbers come from

Distances are great-circle between the coordinates in `data/locations.json` for places 2, 4, 5, 6
and 7, which are all inside the 1:1 bay frame — so they are real metres, not collage metres (see
`docs/WORLD-COLLAGE.md` and the frame rules in `apps/web/src/world/frames.ts`). Walk 1.4 m/s, scooter
8 m/s, taxi 6.5 m/s. Nothing in this page is a guess about terrain; road bends will make every
figure 5–20 % worse, which is why the budget has margin.

## Two things I would cut if the build hurts

1. **The harbour trip in Act 3** is the one leg where the errand is a fetch rather than a choice. If
   the container is too much work, put Shadrach in the cowork courtyard instead and keep the trip
   count at three.
2. **The parcel in the scooter basket** hints at week 6 and may say too much too early. It is the
   first thing to drop if Felix wants the finale quieter.

## Open, for Felix

- Does the note travel as an object, or as a flag? (I recommend the object; it is the only way the
  trip feels like carrying something.)
- Barreirinha or a nearer bar for the checker? A nearer bar halves Act 2's travel and loses the
  "walk to the coast" beat.
- Payment for the taxi: fare in coins, or free because the cohort owns it? Free is faster and one
  less thing to explain on day one.
