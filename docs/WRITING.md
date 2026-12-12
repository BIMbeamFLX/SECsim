# Writing for SEC Simulator

The player wants ten minutes for coffee with a friend. The Time-Savings Bank has already booked them.

That is enough to carry a week in Madeira. Even a player who has never heard of Nostr knows what it feels like to watch a meeting appear in the last free square on a calendar. Give them a reason to care about that square before asking them to check a signature.

## Start with a playable joke

On Sunday, BrainOrb introduces LGTM. The name means “Looks Good To Me,” the quick approval a developer might leave on a code review. BrainOrb asks whether the assistant tested the flat key. LGTM reports that the photo opened on the first try.

By Wednesday, the player has a reason to doubt a notice announcing mandatory table tennis at six in the morning. LGTM claims an independent review. Choose **By whom?** to get the answer.

> Me. In a private tab.

The laugh works twice. A newcomer understands the excuse. A developer recognises the testing strategy. The player still has to decide which seal to trust.

For a new scene, catch someone in the middle of a task. Put the problem in sight, give the player one thing to do, then let the result answer a question. Leave one object or phrase that can come back later. Cut the explanation after the punchline.

## Who would say that?

| Voice | What they want | How to recognise them |
| --- | --- | --- |
| Scarf | A coffee with an old colleague | One ordinary detail from the office. Your mug keeps attending meetings in your absence. |
| BrainOrb | To get one game in before everyone gets good | Starts with an everyday errand, ends up building infrastructure. The kettle is still cold. |
| LGTM | A completed task and a green check | Calm, literal and delighted to help. Give the assistant something precise to get gloriously wrong. |
| Franchovy | To get everyone fed and out the door | Hands over a fob, a plate or a handwritten list. Checks an AI prediction against dinner. |
| Zé Espetada | To keep the grill running | Smoke, salt, a skewer, a price. Zé can explain a network without leaving the fire. |
| The Grey Gentlemen | The gap in your calendar | Silent. A flash, a cropped photograph or a queue number does the talking. |

Try removing the speaker tags. If three characters could deliver the same quip, give one of them a more specific problem. Keep the crew in on the joke. Aim the satire at habits, sales pitches, bureaucracy and our own misplaced confidence. Keep it nonviolent. Invent the brands you parody.

## Make a choice come back

Watch the Monday exchange after the kick-off. Scarf asks for ten minutes on Friday. Promise to make coffee or let LGTM book the call. The second reply sets `coffee-invite-bot`. At Friday’s barbecue, Scarf may have the entire office on the line.

Read both versions together. A player who took the other path still needs a complete scene. Keep the reply labels short enough to scan, and let each response change something the player can see or hear. A small change in who joins a call can do more than a new cutscene.

At the bedside, **keep the messages identical**. The seals supply the clue. Leave the sender anonymous and allow the player to sleep. A clever adjective that gives away the copy would break the puzzle.

## Names, words and permissions

- Write in English. Keep local names and accents, including Câmara de Lobos, Zé and poncha. Use **Bitcoin**, **sats**, **Timechain** and **web5**. A *clanker* is the crew’s nickname for an AI assistant.
- The crew calls copying a useful tool piracy. Friday’s prize is a table tennis game a friend can play without loading the island. Let the player see a ball bounce in both places before reaching for technical vocabulary.
- Use real participants only within their opt-in. Keep the approved wording, source, attribution and scope together. A name, a quotation, a likeness and a voice each need the relevant permission. Never invent a real person’s opinion or clone their voice.
- Gigi opens Monday with original recorded excerpts from *Cryptography is Not Enough* (Riga, 2022, CC BY-SA 4.0). Preserve the cuts, matching subtitles, attribution and edit credits. Leave the generated deck locked. Give a new joke to a fictional character.
- Pablo’s approval covers the exact released lines. His figure is fictional. **Sandwich · The Napfather** has approved his name and his own words for the Friday teaser. Keep his delivery dry. Let the clanker do the overexplaining.

## Change a line

1. Open **Screenplay** in the development dashboard and choose the scene. **Edit scene** changes the draft. To change what the player sees, edit the linked game line. Check the source path and speaker before saving. A linked source may also serve another scene.
2. Follow the line into the game. Under `apps/web/src/`, start with `objectives/week1/` for timed exchanges, `npc/data.ts` for optional conversations and `week1/heist/` for the market, notices and crate. The opening uses `cinematic/script/lines.ts`.
3. Read the line aloud while doing the action. Aim for one thought per subtitle. The intro allows three rows of 28 characters in speech balloons and three of 36 in captions. It budgets at least 1.5 seconds, or 0.4 seconds plus one second per 15 characters, whichever is longer. Check the actual wrap on a small screen.
4. From a development checkout, run `pnpm test:quick` with the relevant scene filters, such as `heist.test friday.test`. Check which suites ran. Play both replies, skip the scene and reload. Include the scene number, trigger and observed result in the pull request.

## Ideas for optional encounters

These are pitches. The playable route does not depend on them.

**The queue for nothing.** A baker, a customer and a man trying to leave are blocking one market door. Help Celeste sort the queue. Put her at the front and she finally buys herself flowers. Leave her in charge and she starts issuing exit tickets.

**Harbour sound check.** Give Bea a bottle, a coffee cup and a spoon. Match three sounds to a liner arriving, docking and lowering its gangway. Put the horn last and the ship sounds like it parked backwards. Let the player keep that take.
