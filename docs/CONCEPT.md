# SEC Simulator – Game concept

State 2026-11-20. Markdown version of the concept document
(https://claude.ai/artifact/X3gtdfQU9NX2foD3WYVvLf). Where they differ, the document wins.

## Vision

Life simulator in the browser: you play through six weeks of Sovereign Engineering on an
open 3D Madeira. Every week ends with a Demo Day; in between you learn, build, hike and play
table tennis. At the end the player understands how Bitcoin, Lightning and Nostr work.

Design principles:

- Knowledge is the game currency. Progress only through understanding, not through grinding.
- No violence, no game over. A demo that goes wrong is funny.
- The island is the star. Exploring is rewarded.
- Short sessions: a game day takes 10 to 15 minutes.
- Trade-offs instead of right answers ("No solutions. Only trade-offs.").

## Intro

1. Grey everyday life in an open-plan office, everything in greyscale. A Nostr message: applications are open.
2. Application = character creation. "What do you want to build?" sets the starting focus.
3. Acceptance: colour comes back, first beat.
4. Approach to Funchal in a crosswind. You are a passenger and keep the coffee level.
5. Arrival, taxi along the coast, first dinner with the cohort.

## Game world

- Terrain: real elevation model of the whole island, own materials per climate zone (`data/zones.json`).
- City and villages: real footprints and roads from Overture/OSM, facades from a kit (`data/city-guide.json`).
- 21 mission places: handmade in Blender, exported as glTF (`data/locations.json`).
- Goal: similar and beautiful, not identical.

## Mobility

On foot (everywhere), motorbike (all roads), boat (coast), pirate ship (open sea, Desertas,
Porto Santo). No flying.

- No damage: whoever leaves the road lands in a banana field.
- Vehicles are unlocked by missions, not by money.
- The pirate ship lies in Funchal harbour and is "boarded" with a demo. The cannons shoot water.
- Vehicles count for the mesh: a motorbike with an antenna or the ship closes gaps.

## Week rhythm

| Day | Programme | In the game |
| --- | --- | --- |
| Monday | Kick-off talk | Pick the week's topic, project and team |
| Tuesday | Walk | Levada hike with conversations |
| Wednesday | Workshops | Learning puzzles, unlock building blocks |
| Thursday | Building | Put the building blocks together into the project |
| Friday | Demo Day | Main mission of the week |
| Weekend | Free | Side missions, explore the island |

The day plan is not confirmed.

## Programme

| Week | Topic | Content | Demo on Friday |
| --- | --- | --- | --- |
| W1 | Maps | Bitcoin basics: keys, signatures, timechain, Lightning | Pay for the cohort's coffee live via Lightning |
| W2 | Maps | Nostr basics: events, relays, identity, zaps | Own client posts a signed event |
| W3 | Napplets | Small self-hosted apps; mesh planner as a napplet | Planner runs for the whole cohort |
| W4 | Mesh | Place nodes: lines of sight, radio, range, solar | First regions connected |
| W5 | FIPS | Protocol: keys instead of IPs, routing, payment in sats | Ring closed around the island |
| W6 | Secret finale | Revealed only in the game | Secret |

"Maps" is an insider joke and is never explained in the game.

## Main mission: FIPS mesh

On the island map you place nodes on roofs, peaks and lighthouses. Two nodes connect only
with line of sight, computed from the real elevation model.

- W1/W2: keys and Nostr identity, later the address of the nodes.
- W3: build the tool.
- W4: Funchal, east coast, backbone over Pico do Arieiro and Pico Ruivo.
- W5: north and west, last node at the Ponta do Pargo Lighthouse. On Demo Day the internet plug in the cowork is pulled, and a message runs once around the island.
- W6: secret. Needs the finished network and the pirate ship.

## Demo Day

Running software, no slides. Three parts: live demo (missing building blocks cause glitches),
questions from the room about trade-offs, feedback as zaps and new collaborators.

## Side missions and minigames

Table tennis (mandatory, leaderboard), water fight, Levada walk, Monte toboggan (basket sledge),
jump into the Atlantic, mixing poncha, Demo Day cypher (rhythm game to the soundtrack),
shopping and cooking for 21, starry sky at Pico do Arieiro.

## Characters

- Player figure: sign-in with a Nostr key; the avatar registered on Street of SEC is the figure.
- Real participants appear only if they have registered.
- Existing pool: Book of the Street with 31 characters including a 3D avatar on Blossom.
- Invented figures: relay operator (never sleeps), trade-off philosopher, vibe coder, poncha bar owner, DJ David Clanker, Racoodni (steals antennas), cowork cat (lies on the router).

## Teaching

Every workshop gives a building block; without the block the demo does not run. Three forms:
workshop puzzles, conversations on the Walk, a notebook with links to real specifications.
Two difficulty levels: "Curious" and "Builder".

## Look and sound

World as real as possible, figures slightly exaggerated. Intro in greyscale, island in full colour.
The soundtrack is rap, one track per week, paid to the artists via value-for-value.

## Tech (proposal)

Three.js, MapLibre for the island map, Rapier for physics, glTF avatars from Blossom,
sign-in via NIP-07/NIP-46, save game as signed Nostr events. Single player first.
**Before any tech decision read `docs/PRIOR-WORK.md`: much of this already exists.**

## Open decisions

- Confirm the day plan.
- Consent from Sovereign Engineering for name and content.
- Confirm the list of the 21 mission places.
- World scale and asset style.
- Who delivers the soundtrack?
- Language: English first?
