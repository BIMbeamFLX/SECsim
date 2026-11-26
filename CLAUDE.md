# CLAUDE.md — SEC Simulator

Read `README.md` and `docs/DEVELOPMENT.md` first, then `docs/CONCEPT.md` and `docs/PRIOR-WORK.md`.

## What this is

Browser game, a life simulator about the Sovereign Engineering Cohort (SEC) on Madeira.
Delivered as a napplet (Nappelin). In dictation Felix called it "Sack Simulator"; he means SEC.

## Fixed decisions by Felix

- Browser game, no download. The soundtrack is rap.
- **No violence.** Only fun: water fights, table tennis (mandatory), minigames.
- Teaching knowledge is the core.
- World: **real terrain, the city similar and beautiful, not identical.** No scans, no drone. Data from anywhere the licence allows (see interview).
- **21 mission places** are built one by one in Blender; the rest is open world.
- Mobility: **on foot, motorbike, boat, pirate ship.** No flying. The pirate ship replaces the yacht.
- Week programme: W1 and W2 are called "Maps" (insider joke, never explained in the game); content is Bitcoin and Nostr basics. W3 Napplets, W4 Mesh, W5 FIPS, W6 secret finale.
- Final mission: a FIPS mesh across the whole island. FIPS = "Free Internetworking Peering System", in the cohort "Fuck IPs".
- Order: **make the open world playable first**; that is the critical path. The story is scripted later.
- Felix wants **3D assets**, not only moodsheets.

## Decisions from the interview 2026-11-20

- **Scale:** 1:1, real height, for the first section. Island scale stays open.
- **First section:** Funchal bay with Monte. 8 of the 21 places. The rest of the island as a distant backdrop.
- **"Playable" means:** walking and sprinting with collision, shore blocked, mission places as markers. Vehicles later.
- **Target device:** desktop, budgets fit for mobile. Touch later.
- **Tech base (hypothesis until the start test):** own Three.js client in SECsim modelled on PalaceOfCulture; terrDVM `terrain-engine` supplies terrain and building meshes.
- **Start test:** start `apps/web` and `apps/player` only in copies or worktrees, never touch the originals. Try Node 24 first. Installing Node 25 needs its own yes.
- **Taking over code:** copy a snapshot, record the source commit.
- **Repo:** private GitHub remote. Push only after a yes from Felix.
- **Asset style:** stylised, simple textures. "World as real as possible" from `docs/CONCEPT.md` no longer applies.
- **Asset building:** every route is allowed: Claude in Blender, AI generation, CC0 kits as placeholders, Felix models himself.
- **Mission places:** only the 8 in the section are fixed now; check coordinates against OSM. The fortress and the cable car valley station are landmarks in the harbour and the Old Town.
- **Game opening (Felix, 2026-11-20):** sign up on a website, receive an invitation email to Madeira, fly in with a visible approach and landing at the airport, Gigi picks you up with a scooter (with a trailer) and lets you ride it, you drive to your flat, move in, meet two flatmates (to be anonymised), then the cohort starts. Hosts in order: Gigi, then Pablo, then a Captain (name still to come from Felix).
- **Flats:** two, swapped once during the cohort. Old Town flat with an inner courtyard; harbour-area flat by the sea with a roof terrace. Plus the cowork.
- **Week rhythm correction:** Monday is the Walk, always followed by a barbecue outdoors with minigames (e.g. drone flying, mountain-bike downhill). Replaces the earlier assumption of a Tuesday walk.
- **Learning is optional (Felix, 2026-11-20):** every learning unit is optional, so OGs who already know the tech can just play, while newbies get the lessons. Lessons must be fun in their own right. Progress never hard-blocks on a lesson; a skipped lesson offers a funny shortcut or someone who solves it for you.
- **Fast movement (Felix, 2026-11-20):** besides the scooter, faster ways to cross the old town: a skateboard or kick scooter (good when moving as a group), sprinting, and silly gimmicks such as a wall-climbing mode (working name "gecko mode"; no trademarked hero names). Climbing is not flying.
- **Opening as a cinematic (Felix, 2026-11-20):** a cinematic intro picks the player up from a grey 9-to-5 job and carries them into the SEC world, ending with the arrival at the airport. Signup, invitation and other teaching content move into the open-world play later, as in a good open-world game.
- **Intro v2 (Felix, 2026-11-21):** the grey office quotes Michael Ende's *Momo* and its grey gentlemen (the time thieves), and before the flight the intro tells the cypherpunk story; the player should understand Bitcoin and Nostr through the culture. Quotes from *Momo* and open references (the grey gentlemen, the Time-Savings Bank, the time cigars) are welcome; Felix: copyright is no concern ("kein stress mit urheberrecht"). Quotes stay short (at most two sentences each), attributed and verified, in one data file. Bridges (Felix, 2026-11-21): strong bridges carry the intro from the start through departure to arrival; every act is fun and ends on a question that makes the player curious. Comic (Felix, 2026-11-21): the intro is styled as a motion comic (ink lines, halftone, panels, speech bubbles, captions, sound words; the grey office in black and white with orange as the only colour, Madeira in full colour); it dissolves into the normal game look at the handover. Length and play (Felix, 2026-11-21): the intro may run longer if it is good; small minigames make it interactive (each teaches a principle by doing, never fails hard, solves itself after a while, skippable per chapter). Felix refines the texts himself later, so all intro texts live in one editable file.
- **Demo Day as gameplay (Felix, 2026-11-21):** building a project for Demo Day must become part of the game itself, not only a story beat. Escape room (Felix, 2026-11-22): the Demo Day game is a puzzle in escape-room style; the solved room is the demo shown on Friday. One knowledge topic per week (Felix, 2026-11-22): W1 Bitcoin with keys, W2 Nostr, then W3 Napplets, W4 Mesh, W5 FIPS; each week's room teaches its topic. Design in `docs/DEMO-DAY.md`; Felix accepted all its recommendations (2026-11-22): lock-in in the annex, the grey gentlemen as weekly antagonist, W1 "Proof of Coffee", comic overlay first and 3D stations after a playtest, game numbers as proposed. 3D models for it in high quality.
- **Principle over protocol (Felix, 2026-11-20):** the player should understand the principle of each technology and how they work together, not the technical detail. Everyday pictures in dialogue and puzzles; field names, NIP/BOLT numbers and raw data only in an optional Builder notebook.
- **Collectibles (Felix, 2026-11-20):** the player collects a tech stack in the world (e.g. a Bitaxe, a Meshtastic radio, a router, a Bitcoin node). Each collectible links to the real product or project on the internet, so players can find and build it themselves. Prefer open-source hardware and projects, link to the official project page, no affiliate links, no paid placement.
- **Satire (Felix, 2026-11-20):** missions treat shitcoins, NFTs, banks and similar satirically. Use fictional projects, tokens and banks (invented names), not real companies or people, so the satire hits the pattern, not a named target.
- **Vibe (Felix, 2026-11-21):** "we are cypherpunk pirates and fucking funny and autistic with ai psychosis building web 5". Self-ironic: the cohort laughs at itself (hyperfocus, too many AI agents, building the next web on a pirate ship), never at outsiders or real conditions of real people. "Web 5" is the cohort's own joke, not a real product.
- **Tone and goal:** funny first, nerd and artist jokes, a life simulator that teaches Bitcoin, Nostr and what the cohort does. Not linear. Minigames wanted: a card game (in the pipeline), billiards, table tennis (fallback: a Pong-style game).
- **Cowork building (Felix, 2026-11-20):** a beautiful old building, 4 storeys, plus a 1-storey annex of double height where presentations, talks and Demo Day happen. A covered inner courtyard in Latin American style; every Friday a barbecue there after Demo Day (in addition to the Monday barbecue after the Walk). Interiors: old-building charm with cyberpunk tech (routers, laptops, cables, screens).
- **Gigi and Pablo (Felix, 2026-11-20):** Gigi is fine to use, in his green suit (registered on Street of SEC; Felix expects him to promote the game if it is good). Pablo has no avatar yet and his opt-in is still open: Felix checks with him. Until then Pablo is a placeholder host without likeness.
- **Organisers and captains (Felix, 2026-11-20):** the SEC organisers are Gigi, Pablo and Jin (Jin is on the Street of SEC roster). The cohort has 21 participants; every week a different participant is captain, so 6 of the 21 serve as captain over the six weeks. There is no single fixed "Captain" character. The player becomes captain in week 6 (the secret finale). The pirate ship is in play from week 1 (not unlocked later). Week 6 finale (Felix, 2026-11-20, secret from players): the FIPS network goes global. The cohort finds an old submarine that still runs, builds a balloon launch station into it, and launches orange weather balloons carrying mesh transmitters, which form a global FIPS network. The submarine joins the vehicles for week 6; balloons are devices, the player still never flies. Network scale grows step by step (Felix): cowork, then the district, then the city, then the weekly Walk locations with transmitters on mountain peaks, then a test balloon in week 5, then global in week 6. The submarine arrives with an invented character, an eccentric antivirus tycoon type (decided by Felix 2026-11-20: fictional, no real name or likeness). Traits: hacker, cypherpunk, anti-state, eccentric showman, paranoid about surveillance. Throughout weeks 1 to 5 the player keeps receiving cryptic messages (from him) that hint toward week 6. Further details come from Felix; do not invent them.
- **Street of SEC roster (Felix, 2026-11-20):** the characters on https://sec1.citadel-resources.com/lore.html may be used 1:1 as game characters (registration counts as opt-in): SECrab, Gigi, FLX600, Franchovy, BrainOrb, Honeybadger, Shadrach, Salt Monster, Farmer, handpacker, BitBlitBoi, Jin, Megatron. Rigged game versions (24 joints, idle/walk/run, about 0.7 to 1.5 MB, meshopt) of 11 of them exist under `G:\Github\naped_snow\local-models\blossom`; the id-to-file map is `G:\Github\naped_snow\local-models\game-models.json`. BrainOrb and SECrab are unrigged bodies (orb, crab). The Blossom originals (about 10 to 14 MB, unrigged) are only reference.
- **Flatmates (Felix, 2026-11-22):** the flatmates are the roster characters BrainOrb, Franchovy, BitBlitBoi and Shadrach; they replace the invented Kai and Mira. Roles from their canon lore (canon-lore.json on sec1): BrainOrb owns the over-eager AI agent "LGTM" (keeper of a skill library, troublemaker), BitBlitBoi explains the why (debugger, traces it to the wire), Shadrach shows where (early-net veteran, tattoo maps, keeps old copies), Franchovy is the chef and LLM doubter. Flats (Felix, 2026-11-22): Old Town flat BrainOrb and Franchovy, harbour flat BitBlitBoi and Shadrach. Canon violence (Shadrach "stops being polite") stays out of the game.
- **Barbecues are run by the SEC chef** (Felix, 2026-11-20). Who that is: open (assumption until confirmed: Franchovy, whose roster tagline is a chef).
- **Characters:** reuse the Street of SEC characters; locate their files before modelling anything new.
- **Compact collage island (Felix, 2026-11-20):** the whole island is playable but as small as possible while keeping Madeira's character. Do not scale geometry; cut and splice (Felix: "zusammenstutzen", "trim it down"): Funchal bay stays 1:1, each landmark keeps its real 1:1 terrain patch, and the land between them is cut out so distances shrink. Include the airport (playable, not only in the intro), all mission places 10 to 21, and the highest mountains right behind Funchal (Pico Ruivo, the highest, and Pico do Arieiro). Seams are hidden by tunnels, ridges and valleys, as Madeira's real roads do. The intro approach flies over the real 1:1 island; during the banking turn on final approach the view switches to the compact collage island (Felix, 2026-11-20). Collage decisions (Felix, 2026-11-20): target about 125 km² (patches around 1.5 km, coastal ring about 45 min by scooter), a designed VR1-style expressway with tunnels and viaducts as the fast axis (real roads stay as local roads), the scooter is enough to reach the peaks plus fast travel at cable-car and tunnel stations, and Penha de Águia is included as an extra patch. Second round (Felix, 2026-11-20): the island may grow a little (about 150 to 165 km²) to get an elongated Madeira silhouette instead of a round one, and the peaks are one patch with the full real PR1 ridge trail (Arieiro to Ruivo, about 5.3 km). Third round (Felix, 2026-11-21): v3 came out at 209 km²; trim it to about 165 km² while keeping the elongated silhouette, accepting steeper fill slopes. Accepted layout (Felix, 2026-11-21): collage v5, about 174 km², axis ratio 2.11; the summit massif seen from the bay is hidden by the cloud belt (800 to 1600 m) and laurel forest rather than by moving it further away. Front ridge (Felix, 2026-11-21): a designed ridge like the real Poiso ridge goes into the filler between Funchal and the summit, so the view from the bay is layered and only the top of the massif shows; cores and island size stay as they are.
- **Landmarks (2026-11-20):** no scans, not even for landmarks. Build each from OSM footprint and parts, details in Blender after freely licensed reference photos (photos are reference only, never textures).
- **Location 5 is the Barreirinha Bar Café** (OSM way 202171703) next to Igreja do Socorro (way 167240961), Largo do Socorro. Key location: model bar, church, viewpoint and the beach complex below at the highest detail of all places.
- **Cowork and flat:** fictional, at a plausible spot in the centre.
- **Deadline:** own goal, walkable bay by about 2026-12-04.
- **Napplet:** a normal web app first, the napplet shell once the bay is walkable.
- **Data sources:** as much data as allowed, including Overture with its Google share. The limit is the licence, not the origin. Google 3D Tiles stay disallowed per `docs/RESEARCH.md`.
- **Name and brand:** Felix says the name may be used. Clarification with Gigi is open (Claude's reading: Felix clarifies it himself).
- **Vehicle (2026-11-20):** the motorbike is an orange Bitcoin scooter in Vespa style. Search for finished models before generating new ones. Essential items and assets are made with Meshy.
- **Asset hosting (Felix, 2026-11-22):** assets are hosted centrally on our own CDN or server; the repo keeps only manifests and build scripts, and the client loads from a configurable asset base URL. Which server: open. Asset quality order: Meshy for the best pieces later, step by step; until then the best free models (CC0/CC BY).
- **Avatars:** are by Felix, source `G:\Github\street-of-sec-assets`.
- **Mesh gameplay (Felix, 2026-11-26):** the whole game is fiction; the mesh must be fun to play first. A second agent ("felix-bot", from the hardware programme of Felix the Balloon Master) supplies realism and technical correctness; numbers live in one data file he can correct. Jokes and memes are part of it. Delivery progression: antennas are delivered first by scooter, then by drones to the mountain peaks (devices, the player stays on the ground), then by boat, and last by submarine (week 6, secret). Built as the slice "First Light" in `apps/web/src/mesh/` (round 14): fun first, the game is fiction; felix-bot (hardware programme balloon-fresh) supplies realism only through the one data file `apps/web/src/mesh/rules.data.ts` (value, unit, source, confidence per number; placeholders until he confirms). Design and the felix-bot contract: `docs/MESH-GAMEPLAY.md`.
- **Place labels (Felix, 2026-11-21):** labels are hidden by walls and buildings (depth-tested), not drawn on top of everything.
- **Night (Felix, 2026-11-21):** playable over realistic: enough moon and city light that the figure and paths stay readable away from street lamps.

## Assumptions by Claude, not yet confirmed

- Day plan Mon kick-off, Tue Walk, Wed workshops, Thu building, Fri Demo Day.
- The 13 mission places outside the first section, and all coordinates.
- Closing the ring with "pull the internet plug" on Demo Day of W5.

## Language and terms

- Talk to Felix in German, short and direct. Technical terms from Bitcoin/Nostr in English.
- **Everything in the repo and in the game is English** (decision 2026-11-20): docs, README, code, comments, commit messages, UI texts, place names, dialogue. No German. Only the conversation with Felix stays German.
- "Timechain" instead of "blockchain". Never call Bitcoin "crypto".
- SI units, mark assumptions.

## Caution

- Real people as game characters only by opt-in (registration on Street of SEC). Celebrities and public figures (footballers, tech tycoons) never appear by name or likeness; use invented characters with pun names instead (decided by Felix 2026-11-20 for the submarine tycoon and for the footballer, now "Olando Rinaldo").
- Name and content use the Sovereign Engineering brand: allowed according to Felix, clarification with Gigi open. Nothing public until then.
- Felix's own concepts (BauBlock, Pilot Gemeinwert, own workflows) do not belong in public material.
- Licences of the data sources are in `docs/RESEARCH.md`. GlobalBuildingAtlas is non-commercial.
