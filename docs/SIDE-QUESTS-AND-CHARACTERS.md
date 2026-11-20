# Six people worth taking a detour for in Funchal

Side-quest pitches · 20 November 2026 · Proposed fictional cast

For the Friday-night cast, poncha rounds, wine cellar and church-square rave, see [The Ronaldo Wedding Guestbook](FUNCHAL-AFTER-DARK.md).

**Start with Vasco at the marina and Celeste at the market.** Vasco can make someone voluntarily ride the same thirty metres twice. Celeste can make someone care where three strangers stand. Both premises work on the first visit to Funchal, even for someone who skips every lesson.

| Character | Where to find them | What you actually do | Target playtime | Smallest playable version |
| --- | --- | --- | --- | --- |
| Vasco Split, precision scooter racer | Marina | Ride thirty metres in exactly 21 seconds | 1 min | One short lane, two marks, an elapsed time |
| Celeste Fila, self-appointed queue marshal | Mercado entrance | Arrange three customers, then decide where Celeste belongs | 1–2 min | Three name cards and a swap choice |
| Luz Frame, postcard photographer | Harbour promenade | Line up a ship with a person’s head using forced perspective | 1–2 min | One fixed subject, three nearby camera marks |
| Isa Fita, lost-property detective | Cowork courtyard | Ask one good question about a battered trophy | 2 min | One illustrated claim slip and three witness statements |
| Bea Foley, sound artist | Barreirinha Bar Café | Make the sound of an arriving ocean liner using café objects | 1–2 min | Three short recordings and three playback slots |
| Teo Rodapé, curator of very small museums | Marina bench | Put an exhibition label on an ordinary object and defend the choice | 1 min | Two objects and four labels |

The characters can appear from the first free-roam visit to their location. The six weeks offer opportunities to see them again. The interactions finish locally, and walking away leaves the main story available. A later appearance can reuse a single remembered choice. Timing and effort below are design estimates. [Cohort rhythm and optional learning](../CLAUDE.md) · [Existing locations, cast and minigames](GAME-DESIGN.md)

## Vasco Split and the Slow Prix

Vasco is a former race timekeeper who has finally organised an event he can win. He wears a stopwatch on each wrist. One measures the race. The other, he insists, is for lunch. He is an excellent driving coach and can tell from the sound of the motor when someone starts braking too late.

**The invitation.** Two chalk lines sit thirty metres apart on a quiet stretch of the marina. Vasco’s record is 21.4 seconds. “Fast is easy. Twenty-one on the nose and I’ll buy the chalk.” The player chooses when to start. The clock disappears until the front wheel crosses the finish. Stopping is legal. Counting aloud is legal. Vasco would like everyone to know he opposed both decisions.

**The payoff.** Closer than four tenths beats Vasco, on either side of 21. A tie makes him turn both watches over for inspection. On a quick run he hands over a result slip headed *Tomorrow’s winner, arriving early*. Show the time and the difference on every finish, with an immediate rematch. His record gives the player a reason to try again without offering a single point of campaign progress.

**Build the small version.** Use the rideable scooter, a wide straight and two crossing marks. One standing figure can start and judge the race. Tune the distance on a flat section so braking feels controllable. Save the session best if convenient. The event works with a single result slip. [Scooter controls and braking](../apps/web/src/vehicles/config.ts)

## Celeste Fila and the queue for nothing

Celeste sells flowers at the Mercado. Years of getting people to two neighbouring stalls without blocking the door have made her magnificently overqualified for this particular morning. Her tell is a numbered ticket tucked behind each ear. “You can leave whenever you like. Give me your place first.”

**The invitation.** Three people are standing outside a shuttered stall. A baker is holding a crate: “I’m delivering this before they open.” A visitor has ticket number one. A man at the back says, “I’m just trying to get through that door.” Celeste lends you her pencil. Move their three cards between *service hatch*, *first in line* and *clear doorway*. Each person responds to where you put them. The man is delighted if you let him leave.

**The payoff.** Once all three are settled, Celeste asks where **she** should stand. Give her the first customer ticket and she finally buys herself flowers. Put her at the door and she starts issuing tickets for the privilege of leaving. Both endings finish the quest. The flowers give the player a chance to do something kind after the puzzle has already been solved.

**Build the small version.** Put the three printed statements and a hand-drawn stall plan on Celeste’s clipboard. Selecting two cards swaps them. Feedback comes from the person who is currently misplaced. One NPC and a paper interface carry the entire encounter. Sketch the bouquet on the result card.

## Luz Frame and the captain’s hat

Luz makes postcards and objects to removing anything from a photograph afterwards. She will, however, ask an entire harbour to take two steps left. She carries a rectangle cut from cardboard. Her postcards pay because she knows precisely where to stand.

**The invitation.** A volunteer stands on the promenade with the pirate ship moored behind them. Luz wants a postcard in which the ship looks like a hat. Walk between three chalk crosses a few steps apart. From the first, the mast grows out of an ear. From the second, the hull sits on the volunteer’s head. From the third, it looks as if the volunteer is eating the ship. Pick the shot you want to print.

**The payoff.** Each composition gets its own caption. The requested shot becomes *Harbour Master*. The third becomes *Light Lunch*. Luz grudgingly orders twice as many of that one. On a later visit the café can display the chosen title. The fun is seeing the illusion click as you move.

**Build the small version.** Stage this beside one fixed moored ship and one stationary volunteer, with Luz speaking from a written commission. Each mark gives a framed preview. Tune the three views by eye on the actual quay. Three authored captions stand in for printing or saving photographs. If the hull cannot line up convincingly at player height, move the volunteer before commissioning any postcard art. [Harbour and pirate-ship direction](../CLAUDE.md)

## Isa Fita and the impossible trophy

Isa runs the cowork’s lost-property drawer. Her case files are exquisitely neat strips of masking tape stuck to her sleeve. She remembers who left every charger. Her greatest professional frustration is an object its owner lost on purpose.

**The invitation.** Someone left a bent cup engraved *Shortest Talk*. Three people claim it. A speaker remembers the engraving. The event photographer remembers the dent. A dishwasher says it rocks on the table unless you fold a piece of paper under it. Ask Isa to check one thing: the inscription, yesterday’s public group photo, or the underside of the cup. The first two clues were visible to everyone. Under the foot is a dry fold of yesterday’s menu, with a handwritten note from the dishwasher: *Please leave this here. It finally stands straight.*

**The payoff.** Ask the dishwasher, who admits winning with a one-word acceptance speech. You can book an encore or quietly return the cup to the drying rack. At the encore the entire speech reads: “Thanks.” Quiet return earns a strip of masking tape on the drawer: *Owner known. Wishes respected.* A weak clue gets one dry remark from Isa and another chance to inspect.

**Build the small version.** One trophy sketch can show front and underside. All claims fit on the drawer’s sign-out sheet. Isa can deliver the result in one speech bubble. The on-stage encore can stay on a printed programme until a stage scene exists.

## Bea Foley and the ship in an espresso cup

Bea records sound effects. At the Barreirinha she orders coffee according to the acoustic properties of the saucer. A ship horn interrupts her conversation and she waits politely for it to finish its sentence. She is the first person to notice a musician tapping out a beat under the table.

**The invitation.** A silent three-panel strip shows a liner approaching, docking and opening the gangway. Bea gives you a bottle blown across the rim, a saucer scraped over wood and a spoon rattled in a cup. Audition the three sounds, assign one to each panel and play the sequence. A scrape, a rattle and a triumphant horn make the liner sound as if it parked backwards. The player can keep that take.

**The payoff.** Bea credits the player as harbour sound director. Replay swaps one sound at a time, so a change is immediately audible. Captions such as *low hooo*, *long scrape* and *three little clinks* keep the edit readable. The chosen sequence can open a later café set.

**Build the small version.** Three original one-shot recordings, one still strip, three choices and a playback button. This is the one pitch I would hold until someone has recorded the sounds. Their contrast is the joke. If the samples already make people play with the order, the final mix can wait.

## Teo Rodapé and the Museum of One Bench

Teo is a museum registrar. His funding covered a stack of labels, so he opened his exhibition wherever there was somewhere to sit. He wears cotton gloves to handle the labels. He has a gift for making people notice an object they passed every day.

**The invitation.** On the marina, Teo has one spare exhibition label. The player may award it to a chair or a street lamp. Offer just two titles for each: the chair can be *Portrait of Someone Who Just Left* or *Reserved for the Atlantic*; the lamp can be *Day Shift, Sleeping* or *Lighthouse for Moths*. Pin the title and let a passer-by’s written comment answer it. For *Reserved for the Atlantic*, someone has pencilled in: “If it turns up, we should all move.”

**The payoff.** The chosen title stays beside that particular object for the visit. Return and Teo will read the visitor comment with the gravity of an auctioneer. The player leaves one small piece of Funchal visibly different.

**Build the small version.** Place a single label at one of two authored spots. One standing figure, four titles and four comments suffice. The chair and street lamp are already part of the prop vocabulary. [Prop list](../apps/web/src/world/layers/props/library.ts)

## What to try first

The client already supports nearby NPCs turning toward the player and stepping through short lines. Branching choices, timing a race and remembering an outcome are additional work. For the first pass, use a tinted stand-in or a printed commission for each new character. Give a character a bespoke model once testers recognise them by what they do. [Current dialogue behaviour](../apps/web/src/npc/logic.ts)

1. **Test Celeste with three paper slips.** Can someone infer what each customer wants? After the puzzle, do they pause to decide where Celeste belongs? If everyone treats her as another sorting exercise, rewrite her last question.
2. **Test Vasco on one stretch of quay.** Watch what happens after the first time slip. A voluntary second run is better evidence of fun than a completed objective. If riders spend most of the run parked at the finish, try a slightly longer lane or a moving finish window before adding rules.
3. **Choose the third encounter by what the bay lacks.** Luz gives the promenade a visual gag, Isa gives a quiet player a mystery, Bea gives the café a sound, and Teo lets someone leave a mark on the neighbourhood. Each can ship independently. The callback is a bonus; the first encounter should already earn the detour.
