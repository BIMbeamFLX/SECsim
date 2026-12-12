# Mapsky

Felix's decision (2026-11-26): Mapsky is an invented cohort member, not based on a real person.
He wants world peace through one central map app, "wepeace". In week 2 he gives a business
pitch and then a funny talk, "X Marks the Money · Maps and Money". Weeks 1 and 2 are "Maps"
in the game; the name is never explained. Week 1 has no Mapsky talk: Gigi opens it with his
kick-off (Felix, 2026-12-09, CLAUDE.md "Week 1 demo and Gigi's kick-off"); the pitch waits in the
data and is refused while `weeksDone` is 0.

The game reads every string from `apps/web/src/talks/mapsky.data.ts`; this file is the readable
copy of the same text and the place to rewrite it. Change both together; `tests/talks.test.ts`
checks length (at most 100 characters per spoken line), banned words, the Russian-word limit and
that the talks run to the end.

## 0 Character sheet (rules for every string)

- Best map person on the island. Right about maps (datums, projections, licences, tiles), wrong
  about servers. A peer, never the antagonist: the grey gentlemen keep that job.
- Joke targets: his centralisation reflex, hyperfocus (six decimals, literal answers, projection
  asides), pitch-deck energy. Never his autism; the game never labels it (no "autis" in strings).
- Russian background known. At most two Russian words per scene, only `nu`, `davai`, `konechno`,
  used plainly. No accent spelling, no Russia or state caricature (no vodka, bears, KGB, comrade,
  Kremlin, Soviet, babushka).
- Running gag: `mapsky-prod-1` goes down again and again. In week 2 he is thrown out of the
  cohort and Gigi roasts him (Felix, 2026-11-29; this replaces "the cohort's copies save him").
  The roast hits his centralising and his pitch, never his autism. Canon of where it lives: W1 in his flat (shares a strip with the kettle), W2
  "the cloud" (one building, one city), from W3 the cowork broom cupboard (life arc, later).
- Product names (invented, collision check open): wepeace, OneTile, wepeace Pay, wepeace People,
  TrailPal, PinPop, RouteRoulette, NapNav. Cut: "WhereWolf", "Go-ish" (too close to real names).
- Felix's "History of Maps" stays out: no Nebra disc, no Pope's line or "undefined league", no
  Mercator-as-filter roast, no John Snow, no "map looks back at you", no Madeira sugar or
  captaincies, none of his closing lines.

## 1 Editor's cuts (why)

Pitch: aunt with nine apps (generic); routing joke (weak); "undefined league" (Felix's Pope's
line); "Greenland as big as Africa" and penguins (Felix's Mercator beat; South Pole gag lives in
the talk); LGTM and Franchovy Q&A moved or trimmed; "Kill one" became "Unplug one" (no violence
words); Data slide kept as setup for the W2 share-alike payoff, "page four" fixed to ODbL §4.4.
Nine slides became eight (Technology merged into Solution).

Talk: slide 0 cold open merged into slide 1, its coordinates gag dropped (pitch has it) and the
"solar noon 13:07" line cut (false in November: about 12:54 with the equation of time). Slide 3
"Madeira means wood" cut (Felix's sugar and Madeira material). Null Island slide cut (the pitch
crash owns it). "We deleted Antarctica" was false (Web Mercator cuts only beyond ±85.05°): now the
South Pole. "Rate limit" kept, "the tile server sees where you look" cut (Felix's "map looks back").
Jin's "soft fork" was wrong (a datum change is incompatible): rewritten. Salt Monster, Megatron
and Honeybadger lines cut (weak). "Every staircase" softened. Thirteen slides became ten.

Life: cut #2 Mercator monitor (Felix overlap), #6 fourteen apps (generic), #7 thread board (no
board in the world), #19 orange discs (long, flat), #27 card game (not built, no punch). Fixed #5
"zoom three, one pixel" (Madeira is about 3.5 px at zoom 3; at zoom 1 it is under one pixel) and
#22 "eleven churches" (unverified; now "dozens").

## 2 Pitch, W2 Tuesday before his talk: "wepeace. One map." (8 slides)

The opening slide offers the approved 30-second English business pitch via **R** or
**Play the 30s pitch**. The recording uses the synthetic Piper voice Denis for Mapsky and ends
on Mapsky's last line. Gigi's “Four hundred and one.” (Piper voice Alan) was cut out of it on
2026-12-09, because Gigi's lines outside his own talk stay text (`CLAUDE.md`, "Gigi's release");
it stays his text line on slide 2, marked as needing his release. While it plays, the subtitle
box shows its script as captions instead of the slide's written beats (see "Recorded pitch"
after the copies below). It stays silent and its button hidden under `?audio=0` or with the
sound effects off. The interactive slide talk follows at the player's pace.

`id: 'pitch'`, title card "MAPS · THE PITCH · THE ANNEX" (built for week 1, Monday after the
welcome match; moved to week 2, before his talk, on 2026-12-09; no quest ends on it yet). Each
slide: screen text, beats in order (speaker: line), Builder note (optional fold, fact and
confidence).

1. **wepeace. One map. For everyone. Forever.** *(Pre-seed. Deck v47.)*
   - Mapsky: "Good afternoon. I had 61 slides. I cut it to eight. It hurt."
   - Mapsky: "You are here. Not approximately. 32.648113, -16.908472."
   - Mapsky: "Six decimals is eleven centimetres. Five decimals is a guess with confidence."
   - BitBlitBoi: "He's going to give the toilet in six decimals too."
   - Builder: 0.000001° of latitude is about 0.11 m; of longitude at Funchal about 0.094 m. The
     annex coordinate is fictional. Confidence: high.
2. **THERE ARE 400 MAP APPS.** *(grid of invented icons: TrailPal, PinPop, RouteRoulette, NapNav)*
   - Mapsky: "Every map app shows a different café in the same place. A crime against coffee."
   - Mapsky: "World peace needs one map app. I made it. It is called wepeace."
   - Gigi: "Four hundred and one, after this talk."
3. **ONE SERVER.** *(one grey box, arrows from the whole planet into it)*
   - Mapsky: "One server. In one room. With one very good fan."
   - Mapsky: "At zoom zero the whole world is one tile. One tile, one server. You see the elegance."
   - Mapsky: "No sync conflicts. There is nobody else to conflict with. This is called peace."
   - Jin: "One fan. Write that down. That is the whole risk register."
   - Builder: web maps start at zoom 0 with the world in one 256 px tile. Confidence: high.
4. **TAM 510,072,000 / SAM 148,940,000 / SOM 76** (three lines) *(in km²: the planet, the dry part, Funchal)*
   - Mapsky: "Total addressable market: the planet. Including the sea. Boats also get lost."
   - Mapsky: "Serviceable market: the land. Obtainable market: Funchal. Today: this room."
   - Mapsky: "Next year: this room plus the courtyard. You see the curve. A hockey stick. Downhill."
   - Builder: Earth's surface about 510.1 million km², land about 148.9 million km², Funchal
     municipality about 76 km². Confidence: high.
5. **DATA: we import every open map, then we close it.** *(fine print: "improved")*
   - Mapsky: "Open data is wonderful. Thousands of volunteers. Very generous people. I will thank them."
   - Mapsky: "Then I add one café they missed. Now it is my map. This is how value is created."
   - Mapsky: "Licence? Konechno, I read it. Twice. I have notes. I disagree with section 4.4."
   - BitBlitBoi: "4.4 is share-alike. You disagree with the whole point."
   - Builder: OpenStreetMap data is under the ODbL; §4.4 is share-alike: a public derived database
     must be offered under the same licence. Confidence: high.
6. **REVENUE: 1. Pins. 2. Premium pins. 3. Removing other people's pins.**
   - Mapsky: "A café pays to exist on the map. A café that does not pay is a rumour."
   - Mapsky: "Premium feature: the shortest route. Free users get the scenic route. Always."
   - Franchovy: "Your map says my kitchen is a car park. Your map has never eaten here."
   - Mapsky: "It was a car park in 2019. I have a source."
   - Franchovy: "My source is a kitchen. Come eat. Verify it."
7. **wepeace Pay. "Where is your money? We know. You don't have to."** *(one pin: ALL OF IT)*
   - Mapsky: "This morning I learned the Timechain. Very nice ledger. But who holds the map of it?"
   - Mapsky: "Me. I hold the map. You hold the coins. I tell you where they are. Division of labour."
   - Mapsky: "You keep the keys. I keep the coordinates of the keys. Totally different thing."
   - Gigi: "Not your keys, not your coins. Write that on slide eight."
   - Builder: whoever holds the private key can spend the coins; knowing where keys are kept is
     custody risk by another name. Confidence: high.
8. **RAISING 21,000,000 €. "We are not a bank. We are a map of the bank."** *(funds: 50 % server,
   30 % backup server (same room), 20 % fan)*
   - Mapsky: "The backup server is in the same room. Visit one, you visit both. Efficient."
   - Mapsky: "Slide eight. Thank you. Questions. Please only questions with coordinates."

**Q&A** (screen stays on slide 8)
- BitBlitBoi: "What happens when the one server is down?"
- Mapsky: "It will not be down."
- BitBlitBoi: "That is a hope, not an answer. I tested hope twice. It failed both runs."
- Shadrach: "I keep a copy of every map I ever liked. On my arm, in a drawer and on three disks."
- Mapsky: "That is piracy."
- Shadrach: "You pitched a central server to a pirate cohort. Read the room, Mapsky."
- FLX600: "Which projection is OneTile?"
- Mapsky: "Web Mercator. EPSG 3857."
- FLX600: "So your one true map makes Madeira look bigger than it is."
- Mapsky: "Madeira deserves it. It is the only lie in the deck. I made it with love."
- Gigi: "Last question. Can I run Mapsky on my own phone, without you?"
- Mapsky: "Why would you want a map without me? I am the best part."
- Builder (FLX600 exchange): Web Mercator stretches by 1/cos(latitude): at 32.6° N about 1.19 in
  length, about 1.41 in area. Confidence: high.

**Crash** (screen: "MAPSKY-PROD-1 UNREACHABLE. PLEASE TRY AGAIN WHEN THE WORLD IS BACK.", one tile
at 0°, 0°)
- Mapsky: "One moment. The server is in my flat. The fan shares a power strip with the kettle."
- Mapsky: "Somebody made tea. Somebody has taken down the planet."
- Franchovy: "One kettle against your whole business. I would rethink the business, not the kettle."
- Mapsky: "We are now at zero, zero. Null Island. Population: my startup."
- Builder: "Null Island" is the cartographers' name for 0° N 0° E, where missing coordinates land;
  a PIRATA weather buoy (station 13010, "Soul") is moored there. Confidence: high.

**Copies** (choice card "Who has a copy?", any answer works; LGTM picks itself after 20 s)
- (1) Shadrach: "Old copy. Funchal, zoom 16, last summer. The bay has not moved since. I checked."
- (2) BitBlitBoi: "Tiles come from four laptops now. Unplug one. Still there. Unplug two. Still there."
- (3) LGTM: "LGTM. Served. Merged. The bay is upside down. The room votes it fine."
- then Mapsky: "A workaround. Not scalable. Who is the central server now?" (screen: "Served from the room")
- BrainOrb: "Nobody. That is the feature you just pitched against."
- Mapsky: "Understood. One central map, on every device. Still one map. Central in my heart."
- Gigi: "Verdict. Funding: zero euros. Coffee: unlimited. Servers: twenty-one."
- Mapsky: "Deck v48 tonight. One bigger server, further from the kettle. Still pre-seed."
- The copies keep the bay on screen; Mapsky ignores the lesson. Nobody saves him: in week 2 he
  is thrown out and Gigi roasts him.

### Recorded pitch: script and captions

`apps/web/src/talks/wepeace-pitch.ogg`, 28.3 s, Mapsky only: six takes, each one caption in the
subtitle box from the time given until the next (`PITCH_CAPTIONS` in `mapsky.data.ts`, the same
words in the same order; `tests/pitch-captions.test.ts` checks both against the file).

| From (s) | Mapsky says |
| --- | --- |
| 0.0 | There are 400 map apps. That's why we can't agree on anything. |
| 5.3 | With wepeace, there'll be one. |
| 7.4 | wepeace. One app to bring peace to all. |
| 10.7 | Our business model? Cafés pay for a pin. Boats pay to find the cafés. |
| 17.0 | Today, Funchal. Tomorrow, the courtyard. We are raising 21 million euros. |
| 22.4 | The backup server is in the same room. One kettle switch. Very efficient. |

Where it comes from (checked 2026-12-11): the takes were rendered on 2026-11-27 from these lines,
spelled in Cyrillic letters for the Russian voice, in the audition folder outside the repo
(`%LOCALAPPDATA%/SECsim/voice-audition/`, `wepeace-business-0.txt` to `-5.txt`). The committed
file equals that folder's `mapsky-wepeace-business-30s.wav` up to the cut before Gigi's line
(correlation 0.998 at zero lag). The caption times sit in the pauses ffmpeg's silencedetect
measured between the takes; a whisper transcript of each take agrees with the script. Voice and
its licence, Piper version and what is not recorded: docs/ASSETS.md and the Credits.

## 3 Talk, W2 Tuesday talks: "X MARKS THE MONEY" (10 slides)

`id: 'money'`, subtitle on slide 1 "Maps and Money", title card "MAPS · TUESDAY TALKS · THE
ANNEX". Offered after the pitch. Russian words: "Nu" (4), "Davai" (6).

1. **X MARKS THE MONEY · Maps and Money** *(a clay tablet with a field and a tax column)*
   - Gigi: "Five minutes, Mapsky."
   - Mapsky: "Five minutes is 0.0000095 of a year. I will be efficient."
   - Mapsky: "The oldest surveys were not for travellers. They were for tax collectors."
   - Mapsky: "You measure a field so you know how much grain to take from it."
   - Mapsky: "In 1086 the Domesday Book listed the land and the pigs of England. For the king's tax."
   - Mapsky: "Every map is a bill. Some just don't show the total yet."
   - Franchovy: "He counted pigs for the king. I count pigs for the barbecue. Same job."
   - Builder: land survey for tax is ancient (Egypt, Rome); the Domesday survey of 1086 recorded
     land and livestock across most of England for taxation. Confidence: high.
2. **THE MOST EXPENSIVE PDF OF 1502** *(the Cantino planisphere, Madeira circled in orange)*
   - Mapsky: "Lisbon kept its master chart of the world under lock. Copies were not for sale."
   - Mapsky: "An agent of the Duke of Ferrara got one anyway. Price: twelve gold ducats."
   - Mapsky: "He smuggled it to Italy. A pirate copy of a map database. Respect."
   - Mapsky: "A walled garden, a leak, and a pirate copy. 1502 invented my whole industry."
   - Shadrach: "He keeps old copies. I like this guy."
   - Mapsky: "Madeira is on it. Look. We are in the leak."
   - Builder: the Cantino planisphere (1502) was obtained in Lisbon for Alberto Cantino, agent of
     the Duke of Ferrara, reportedly for 12 gold ducats; Portugal kept a guarded master chart
     (Padrão Real). Confidence: high (price: "reportedly").
3. **COPYRIGHT TRAPS: FAKE TOWNS, REAL MONEY** *(a road map, one tiny dot: AGLOE)*
   - Mapsky: "Mapmakers put fake streets and fake towns in their maps. On purpose."
   - Mapsky: "If your fake town shows up on my competitor's map, he copied me. I sue."
   - Mapsky: "1930s, New York state: a fake town called Agloe. Then someone built a shop there."
   - Mapsky: "Named it Agloe General Store. Now the fake town was real. The map made the territory."
   - Mapsky: "Mapsky will have twelve fake streets. Each one is a lawyer."
   - BitBlitBoi: "So you put bugs in on purpose and call it a licence."
   - Mapsky: "Yes. This is called a business model."
   - Builder: trap streets and paper towns detect copying; Agloe, NY, was invented by the General
     Drafting company in the 1930s, then a store took the name. Confidence: high.
4. **COORDINATES ARE A GROUP CHAT** *(32.649218, -16.908751 with a ruler, six decimals in orange)*
   - Mapsky: "A coordinate means nothing without a datum. The datum is an agreement."
   - Mapsky: "Australia drifts seven centimetres a year. So they moved the whole country 1.8 m."
   - Mapsky: "On paper. Nobody moved. Everyone agreed to new numbers."
   - Mapsky: "Your address is not a place. It is a consensus. Nu, like every money."
   - Jin: "A whole country upgraded at once. Bitcoin devs are jealous."
   - (SECrab walks sideways off the coordinate grid. Mapsky does not react.)
   - Builder: coordinates depend on a datum (WGS 84, ETRS89, GDA2020); GDA2020 shifted
     Australia's official coordinates by about 1.8 m to follow plate motion of about 7 cm a year.
     Confidence: high.
5. **TILES: WE CUT THE PLANET INTO TOAST** *(one 256 px square, then four, then sixteen)*
   - Mapsky: "Web maps cut the world into squares. Zoom zero: the whole planet in one 256 px tile."
   - Mapsky: "Every zoom level, four times more tiles. Zoom 19 is 275 billion tiles."
   - Mapsky: "Beyond 85 degrees it does not fit in a square. So we cut it off."
   - Mapsky: "We deleted the South Pole for a nicer aspect ratio. Its residents were not our target group."
   - Mapsky: "Rate limit: 10,000 tiles per day. After that, you pay. X marks the money."
   - Builder: Web Mercator (EPSG:3857) uses 256 px tiles; zoom z has 4^z tiles (4^19 ≈ 2.7 × 10^11);
     it stops at about ±85.05°, so the poles are not on the map. Confidence: high.
6. **CENTRAL SERVERS ARE RELIABLE** *(loads to 40 %, then "502 BAD GATEWAY · mapsky-prod-1")*
   - Mapsky: "One moment. My central server is in the cloud now."
   - Mapsky: "The cloud is in one building. In one city. I picked it. It is very good."
   - (The projector goes grey. Racoodni is in the window, holding a cable.)
   - choice card "Who has the deck?", any answer works; Shadrach answers himself after 10 s:
     (1) Shadrach: "I have your deck. I keep old copies. Of everything."
     (2) BrainOrb: "LGTM cached it. Also your browser history. Sorry. Shadrach, take over."
     (3) Gigi: "Somebody here has a copy. Somebody always has a copy. Shadrach?"
   - (Shadrach serves the rest of the talk from his laptop, peer to peer, over the Wi-Fi.)
   - Mapsky: "Davai. Thank you. Temporary. Central is back tomorrow. Probably."
   - Mapsky: "As I was saying, centralised maps have no single point of failure."
   - Gigi: "He said it while Shadrach's laptop holds the projector. I love this week."
7. **THE MAP NOBODY OWNS** *(Funchal in OpenStreetMap, stairs and benches traced by hand)*
   - Mapsky: "In 2004 someone in London was annoyed: the national map cost money. So he drew his own."
   - Mapsky: "Now millions of people draw one free map. Open licence. You may copy. You must share."
   - Mapsky: "Funchal is in it. The Old Town stairs, drawn by people with sore legs."
   - Mapsky: "This is our game, by the way. The streets you walked here are their streets."
   - Mapsky: "Best map of the island, made for free by strangers. Terrible for my margins."
   - Mapsky: "I name it Mapsky. I fork it. Then it is central. This is the plan."
   - BitBlitBoi: "You can't take it closed. Section 4.4. Share-alike. Remember?"
   - Mapsky: "...I read it four times since. I hate that it is good."
   - Builder: OpenStreetMap began in 2004 in the UK, partly because official map data was not
     free; its data is under the ODbL (share-alike) since 2012. SECsim's bay is built from OSM.
     Confidence: high.
8. **THE TIMECHAIN IS A MAP OF MONEY** *(a strip of blocks, 0 at the left, an arrow to "now")*
   - Mapsky: "Bitcoin is a map. Not of land. Of which key can spend which coins, at which time."
   - Mapsky: "Block height is a coordinate of time. Block zero is the origin. Null Island of money."
   - Mapsky: "Every full node holds the whole map. Nobody serves tiles. Nobody can draw a trap street."
   - Mapsky: "Twenty thousand copies of the map, and nobody can add a fake town. Annoying."
   - Jin: "Your trap streets would get rejected by every node in the room."
   - Mapsky: "I know. I tried on testnet. They were very polite about it."
   - Builder: the timechain records coins and the keys that may spend them, in order; block
     height marks time (genesis 2009-01-03); each full node checks every entry, so invalid ones
     are rejected. "Twenty thousand" is a joke round number, not a node count. Confidence: high.
9. **NOSTR: A MAP OF PEOPLE** *(dots for people, lines for who follows whom, no centre)*
   - Mapsky: "I wanted all people on one map. wepeace People. Central, of course."
   - Mapsky: "Then BrainOrb showed me Nostr. Every person draws their own corner of the map."
   - Mapsky: "Your key is your name. Your follows are your roads. Relays are just places to post."
   - Mapsky: "If one relay bans you, you post elsewhere. The map is still yours."
   - Mapsky: "So: wepeace People signs every pin with my key. Then nobody can fake one."
   - BitBlitBoi: "Everyone signs their own. Anyone can check a pin without asking you."
   - Mapsky: "...That is a bug in my business model."
   - BrainOrb: "It's open. You can't invest. You can just use it."
   - Mapsky: "I have a TAM of the planet and nothing to sell. I need to lie down."
   - Franchovy: "Lie down in the courtyard. I kept leftovers from Monday."
   - Builder (principle only): an identity is a key; each person signs their own notes and
     publishes whom they follow; notes go to relays the person picks, readers fetch from the
     relays a person names; no relay is the centre. Confidence: high.
10. **SUMMARY** *(the Cantino chart next to the timechain strip and the follow graph, an orange X)*
   - Mapsky: "Summary. Maps were taxes. Then secrets. Then lawyers. Then tiles with a meter running."
   - Mapsky: "Then a free map. Then a map of money nobody can fake. Then a map of people nobody owns."
   - Mapsky: "Conclusion: Mapsky. One central app for all of it."
   - (Long pause. Shadrach's laptop fan is the only sound.)
   - Mapsky: "Questions?"
   - Gigi: "Who is hosting the answer?"
   - Mapsky: "...Shadrach."
   - Mapsky: "You can keep the copies. All pins still need my signature."
   - (Gigi removes Mapsky from the group. The map stays up on Shadrach’s laptop.)

## 4 Daily lines (25)

`trigger` ids are stable; `wired` says whether round 19 plays them ("talk pool" in this table is `talk` in the data file). Reactions are optional.

| id | trigger | line | reaction | wired |
|---|---|---|---|---|
| d01 | cowork-enter | "Welcome to the cowork. 32.648591, -16.908912. I rounded. Sorry." | BitBlitBoi: "He did not round." | talk pool |
| d03 | decentralised | "Decentralised is fine. Every user decides alone, freely, to use my server." | (Gigi writes it on the quotes board at number one.) | talk pool |
| d04 | toilet | "Toilet? Second floor, 4.2 m north of the stairs. Or 'ahead'. Ahead is less precise." | (He draws it on a napkin. To scale. With a north arrow.) | talk pool |
| d05 | wifi-drop | "Wi-Fi down. Fine. I cached the planet. Zoom level one. Madeira is one pixel." | (One orange pixel. He zooms in. It stays one pixel.) | later |
| d08 | tt-rollcall | "I do not play table tennis. I model it. The ball is a point. The table is a small country." | (He loses 11 to 0 and logs it as "survey complete".) | talk pool |
| d09 | tt-edge | "Edge ball. Technically a border dispute. I accept the ruling of whoever holds the ball." | Mapsky: "Historically accurate." | later |
| d10 | tt-win | "Rematch on a Mercator table. Your side will look much bigger there. You will feel great." | (Your half is redrawn in chalk, twice as wide.) | later |
| d11 | tt-lostball | "Ball last seen at 0.42, 1.17. Nobody move. Davai, three of you point. I triangulate." | (He walks to where the lines cross. The ball is there.) | later |
| d12 | scooter-turn | "Left in 300 m. Not that left. The left on my map. My map is newer than the street." | Mapsky: "The street is behind schedule." | later |
| d13 | scooter-offroute | "You are off route. Recalculating. Recalculating. I do not like you. Recalculating." | Mapsky (on return): "Thank you. Our relationship is restored." | later |
| d14 | scooter-tunnel | "Tunnel. No signal. I narrate from memory. Rock. Rock. Slightly wetter rock. Light." | — | later |
| d15 | scooter-steep | "Gradient 28 percent. My router calls this street a wall. My router is being polite." | (He tags the street "brave".) | later |
| d16 | mesh-first-node | "No server? Then where does the data live? 'Everywhere' is not an address." | (He notes the node to six decimals anyway.) | later |
| d17 | mesh-gm | "Someone said gm on my roof without asking my server. I feel robbed. Also: gm." | (He replies "gm", then checks whether anyone saw.) | later |
| d18 | mesh-lurdes | "Your network runs through a grandmother. Mine runs through one data centre. Hers has cake." | (Avó Lurdes gives him a second piece.) | later |
| d20 | mesh-fortress | "The cat is now infrastructure. Adding it as a point of interest. Category: landlord." | (The cat's icon is bigger than the fortress.) | later |
| d21 | outage-start | "Server down. No blue dot. I exist, but not in any format we support." | (The nearest node saw him last; the player finds him.) | later |
| d22 | outage-directions | "Near which church? Funchal has dozens. I need a node ID, not a feeling." | (Given a node ID, he walks off at once.) | later |
| d23 | outage-local | "A lady told me: uphill is Monte, downhill is the sea. A two-tile map. Nobody here gets lost." | — | talk pool |
| d24 | outage-end | "Server is back. 41 minutes downtime. In which I knew exactly where I was. Unrelated." | BitBlitBoi: "Very unrelated." Mapsky: "Do not trace it." | talk pool |
| d25 | bbq-grill | "Grill grid twelve by eight. Every sausage has a tile ID. Nobody move tile 7-3." | Franchovy turns 7-3. Mapsky: "Unauthorised write. I will re-render." | later |
| d26 | bbq-walk | "Today: 11.3 km, 640 m up. You will say 'nice walk'. I will say: GPX or it did not happen." | (A blurry photo: "low-resolution evidence".) | later (no Walk yet) |
| d28 | smalltalk | "How am I? Here. To six decimals. Otherwise good, thank you. And you, roughly where are you?" | Franchovy: "Emotionally? Near the grill." | talk pool |
| d29 | waterfight | "Range seven metres. I mapped every dry zone on this beach. There is one. Behind Franchovy." | (Franchovy steps aside.) | later |
| d30 | bbq-friday | "Demo Day question: 'What if your server dies?' Unfair. It only died four times. This week." | (Gigi raises a glass: "To uptime." Mapsky: "To the next four.") | talk pool |

T pools (the NPC system cycles them in order; round 19 swaps the pool by talk progress). A
reaction plays as the next T press, "Speaker: text"; stage directions and Mapsky's own stay bare:
- `before`: d01, d04, d03, d28.
- `afterPitch`: d24, d23, d08, d04.
- `afterMoney`: d30, d23, d03, d28.

d18 changed "Frankfurt" to "one data centre" (W2 canon, no real city as his host).

## 5 Built (round 19)

- **Where he stands:** cowork courtyard under the pergola, x 161.5, z 739.4, in the aisle east of
  the long tables, clear of the hanging lamps so his T bubble stays readable, facing the Demo Day screen (`MAPSKY_NPC`). Figure: `CAST.office_suit`, the
  only suit in the bay, no tint. He joins the NPC list in `game.ts`, not in `npc/data.ts`.
- **Talks:** E within 2.5 m offers the first talk not yet seen or skipped: pitch, then money;
  none after both. While a story beat plays nothing is offered. A slide overlay opens: 16:9 white
  card in a pitch-deck look with one orange accent (not comic: the comic look stays in the intro
  office), the game's subtitle box under it, choice buttons, a Builder note that starts closed.
- **Keys:** Space or Enter next line, ← → (A, D) slides, 1 to 3 choose, B Builder note, S skip
  (three best lines, then back), Esc leave (the slide is saved and resumed). Buttons for mouse and
  touch.
- **Choice cards** answer themselves: LGTM after 20 s in the pitch, Shadrach after 10 s in the
  talk (game time).
- **Daily lines:** T cycles his pool, which follows the talk progress: `before` → `afterPitch` →
  `afterMoney`. The lines marked `later` wait for their systems (table tennis, scooter, mesh,
  outage, barbecue).
- **Save:** `secsim.talks.v1` (seen, skipped, a resume slide per talk). Nothing else depends
  on a talk: learning stays optional.
- **QA** (dev build or `VITE_CHEATS=1` only; see `talks/gates.ts` and `src/debug.ts`):
  `?talk=pitch|money` opens a talk on the first free frame; `window.__secsim.talks` has
  `state()`, `start(id)`, `next()`, `slide(n)`, `choose(i)`, `skip()`, `builder(on?)`, `close()`,
  `reset()`. A build without cheats has neither.

## 6 Open for Felix

- Confirm the suit look (fallback: `office_cardigan`, also unused in the bay).
- Gigi's lines here need his release, as all his lines outside his kick-off (CLAUDE.md, "Gigi's
  release": only cuts of his Riga talk count as released). The money talk's last stage direction,
  his act in the group, has one source in the code (`GROUP_REMOVAL`, tagged once); the W2 phone
  game's group chat shows the same words without the brackets.
- Collision check for "Mapsky" and the invented app names.
- Keep d10 (Mercator table)? Mercator size is common knowledge, but his talk has a Mercator beat.
- Does Mapsky live in a flat or stay a cowork character; in which week the first world outage
  (d21 to d24) fires.
- Week 2 has no calendar yet: both talks open from week 2 at any hour (`talks/gates.ts`, once
  the quest log counts a week done). When week 2 gets its days, the plan puts the pitch on
  Tuesday morning and the talk on Tuesday afternoon (docs/WEEK-PLAN.md, 2.2); the pitch left
  week 1 on 2026-12-09.
- Where the pitch happens: WEEK-PLAN 2.2 and his place under the pergola say the courtyard, his
  card and the shared skip card say the annex (docs/DESIGN-QUESTIONS.md, 31).
