# SEC Simulator: Visual Design Guide

Draft, 2026-11-27; updated the same day to Felix's design answers (`CLAUDE.md`, "Design answers
(Felix, 2026-11-27)", cited as `DA`). For agents and artists new to the project. Read with `CLAUDE.md` (binding),
`docs/INTRO.md` section 6 (comic), `docs/ASSETS.md` (sources, licences) and
`apps/web/src/config.ts` (budgets).

Status tags used throughout:

- **DECIDED** – a fixed decision by Felix, with its source (`CLAUDE.md` line or date).
- **ESTABLISHED** – in the game today, with the file that does it.
- **PROPOSAL** – this guide's suggestion. Not decided until Felix says so.

Where an older doc conflicts with `CLAUDE.md`, `CLAUDE.md` wins. Week 6 content is marked
**INTERNAL**: never in player-facing material.

---

## 1 The look in one paragraph

A sunny, slightly toy-like Madeira at real 1:1 terrain: whitewashed houses with basalt corners
and red tile roofs stacked up green, steep slopes; a dark-blue Atlantic; a cloud belt that
swallows the mountains. Shapes are simple and readable, textures are plain (stylised, simple
textures, **DECIDED**, `CLAUDE.md` l.34). One accent rules everything: Bitcoin orange
`#F7931A`, the colour of money you hold yourself, on the scooter, the goal beam, the seal stone
and the HUD. The old world that wants your time and your money is grey: the grey office, the
grey gentlemen, the Time-Savings Bank. The cohort are cypherpunk pirates (**DECIDED**,
`CLAUDE.md` l.49): their port is an old cowork full of cables and screens, their ship *Zarco's Drift*
flies the cohort's logo, a ship mark with no skull (**DECIDED**, `DA` flag, §2.3). Funny, crude,
never violent.

### Three references by feel (no copying of assets, names, logos or layouts)

| Reference | Take the feeling of | Do not take |
| --- | --- | --- |
| *GTA: San Andreas* (2004) | Sunny parody world, radio while riding, irreverent signage and ads, readable silhouettes at distance (Vibe, `CLAUDE.md` l.51) | Weapons, violence, crime loop, its UI or fonts |
| *The Legend of Zelda: The Wind Waker* (2002) | Sea as the open world, bold sky, island seen from the water, friendly sailing | Cel-shaded cartoon look on the 3D world (our world is plain stylised 3D, not toon) |
| Michael Ende's *Momo* (book, 1973) | Grey gentlemen, the Time-Savings Bank, time cigars: grey vs. colour as the moral axis (`CLAUDE.md` l.43) | Illustrations of any edition |

---

## 2 Palette

### 2.1 UI tokens (ESTABLISHED, `apps/web/src/style.css` `:root`)

| Token | Value | Use |
| --- | --- | --- |
| `--ui-ink` | `#0d1017` | Key cap text and outline, darkest ink |
| `--ui-panel` | `rgb(13 16 23 / 80%)` | Every HUD panel, chip, toast, card |
| `--ui-panel-solid` | `#121722` | Panels that must not show the world through |
| `--ui-raised` | `rgb(244 236 219 / 8%)` | Hover and raised rows inside panels |
| `--ui-line` | `rgb(244 236 219 / 24%)` | 1.5 px panel border, dividers |
| `--ui-paper` | `#f4ecdb` | Key caps, paper elements |
| `--ui-text` | `#f6f2e8` | Body text |
| `--ui-dim` | `rgb(246 242 232 / 70%)` | Secondary text, notes |
| `--ui-orange` | `#f7931a` | The only accent: goal label, compass, primary button, selected tab |
| `--ui-orange-soft` | `rgb(247 147 26 / 16%)` | Fill behind orange outlines |
| `--ui-link` | `#9fc5ff` | External links (collectible pages, credits) |
| `--ui-warn` | `#ffd27a` | Warnings. Never orange for a warning |
| page background | `#0b1320` | `html, body` and `#overlay` |

### 2.2 The office comic (ESTABLISHED, `docs/INTRO.md` 6.2, `cinematic/engine/comic.ts`)

| Part | Value |
| --- | --- |
| Office paper | `#EFEBE3` |
| Ink | `#141414` |
| Grey wash | `#4A4844` (× 0.7) to the paper |
| The only colour | `#F7931A` (phone glow, hour flowers, seal) |
| Caption box | `#F7E9A8` |
| Zine paper / toner | `#F2EFE6` / `#1A1A1A` |
| Nostr page only | purple `#7A3EE0` |
| Title card `c00` | black paper `#141414`, orange sound word |

### 2.3 The world (mixed status)

| Colour | Hex | Status | Use |
| --- | --- | --- | --- |
| White render | `#f4f1ea` | PROPOSAL (`data/city-guide.json`, "from general knowledge, to be checked against reference photos") | Most facades |
| Ochre render | `#e2b85a` | same | Accent facades, some forts and churches |
| Pink render | `#d98a7a` | same | Rare accent facades |
| Basalt | `#3a3a3c` | same | Corners, door and window surrounds, plinths, setts |
| Green shutters | `#2f5d3a` | same | Old Town shutters and doors |
| Red shutters | `#7a2a24` | same | Rarer shutters |
| New / old tiles | `#b5512e` / `#8a4a34` | same | Roofs |
| Sea horizon fallback | `#b9cfe3` | ESTABLISHED (`world/layers/sea.ts`) | Horizon when no sky sample |
| Scooter rider legs | `#27364f` | ESTABLISHED (`vehicles/index.ts`) | Rider limb stand-in |
| Scooter rider arms / brand | `#f7931a` | ESTABLISHED (`vehicles/index.ts`, `vehicles/logo.ts`) | Orange |
| Lock-in room | ink `#1b1510`, paper `#fbf6e9`, ok `#2f9e4f`, fail `#c0392b` | ESTABLISHED (`lockin/lockin.css`) | Demo Day room UI only |
| Pirate flag, world | black cloth, the cohort's logo (Sovereign Engineering ship mark) in orange `#f7931a` | DECIDED (`DA` flag, 2026-11-27), ESTABLISHED (`world/layers/harbour/flag.ts`, paths in `world/soveng-logo.ts`) | The ship's flag; the same mark on the cowork signs (`world/layers/landmarks/signs.ts`). The Bitcoin B may still appear at locations |
| Pirate flag, intro and zine | orange, no skull | ESTABLISHED (`cinematic/art/insets.ts:32`, `cinematic/zine/pages.ts:82`, `docs/INTRO.md` s15, Z3) | Open: still the older flag; switch to the logo flag in an intro round |

### 2.4 Colour meaning (PROPOSAL, follows DECIDED red thread `CLAUDE.md` l.15)

- **Canon colours win** (DECIDED, `DA` port dressing, 2026-11-27): roster figures keep their
  canon colours, orange included, over every rule in this section.
- **Orange = money and keys you hold yourself.** Scooter, seal stone, goal beam, collectibles
  glow, the logo on the ship's flag, sats in a minigame. One orange thing per frame should be the thing the
  player acts on next.
- **Grey = the old empire.** Grey gentlemen's suits, bowler hats and cigars, Time-Savings Bank
  signage, fake shitcoin booths. Desaturated, never orange. A grey thing in the colourful world
  is always a joke target or an antagonist.
- **Purple `#7A3EE0` = Nostr.** Only where Nostr is the topic (W2 items, relay props). Never as a
  general second accent.
- **No red for "danger" in the world.** There is no damage. Red `#c0392b` only marks a wrong
  answer inside a puzzle UI.

---

## 3 Light by time of day (ESTABLISHED unless marked)

Source: `apps/web/src/world/layers/sky.ts`, `world/sun.ts`, `config.ts` (`time`, `weather`).

- Physical scattering sky, sun path for 28 May (declination 21.4°), start at solar 14.4 h
  (about 16:30 local). North-east trade wind 5 m/s, cloud cover 0.25, haze 0.3.
- Day exposure: noon factor 2.3 on `toneMappingExposure` 0.55, chosen so sunlit white walls stay
  below white. New white materials must not be brighter than the White Stucco base (albedo ≈ 0.8)
  or they clip.
- Fill light from tier-sized photographed HDRIs (`assets/hdri/`, 256 / 512 / 1024 px wide).
- Golden hour and dusk: warm, long shadows; a blue-hour term tints zenith and horizon.
- **Night (DECIDED, `CLAUDE.md` l.75): playable over realistic.** ESTABLISHED: moon key light
  with cool tint (0.66, 0.78, 1.0), small stars, a warm city glow low in the sky
  (`CITY_GLOW`), pavement bounce (`TOWN_BOUNCE` 0.35) lighting figures from the side, and a cool
  guide light 2.6 m above and 1.5 m behind the player (range 16 m) so figure and path stay
  readable away from lamps. Street lamps switch on by sun height (`lampsOn`).
- Rules for new content at night (PROPOSAL): emissive windows and signs instead of extra point
  lights (the light count is fixed, `SKY_POINT_LIGHTS = 1`); every interactive object needs a
  readable silhouette against the night sky or an emissive accent; never pure black albedo
  (minimum ≈ 0.04) or it vanishes.
- Cloud belt 800 to 1600 m hides the summit massif from the bay (DECIDED, `CLAUDE.md` l.62;
  ESTABLISHED round 7). Above it: clear sky and heath.

---

## 4 The two looks and the bridge (DECIDED, `CLAUDE.md` l.43, Felix 2026-11-26)

| | Office comic (intro chapter 1 only) | Everything else |
| --- | --- | --- |
| Where | Grey office, `c00` to `s09c`, start of `t10` | Bedroom from `s10`, cabin, flight, island, the whole game |
| Look | Thin 1 px ink at 70 %, smooth grey wash, tone steps at 25 %, halftone only faint in the deepest band (25 %), paper grain 40 %. Grey world, orange the only colour | Real 3D, stylised, simple textures. No ink, halftone, posterise or paper over the picture |
| Text | Balloons, captions, sound words, comic fonts | HUD styling: subtitle box `.hud-say`, key hints, toasts |
| File | `cinematic/engine/comic.ts` (`COMIC_STYLE`), `cinematic/engine/lettering.css` | `render/post.ts` per tier, `ui/hud.css` |

**The bridge `t10`** (ESTABLISHED, `docs/INTRO.md` 4 and 6.7): about 2.4 to 3.6 s in the
bedroom after the zine cover, skippable, no flash. Ink, grey and paper drain away, colour
spreads from the orange suitcase, the panel grows to full screen. The theme's hardest hit
(98 s) lands on the WHOOSH. After it nothing dissolves at the handover: the look is already the
game's.

**Allowed 2D after the office** (DECIDED as a stop-gap, open points in `docs/INTRO.md` 13.2):
minigames, the printed zine pages, a few drawn insets in a thin HUD-token frame.

---

## 5 World and architecture

### 5.1 Ground rules

- **DECIDED:** real terrain; the city similar and beautiful, not identical (`CLAUDE.md` l.16).
  Funchal bay 1:1. Compact collage island about 174 km², real terrain patches spliced, seams
  hidden by tunnels, ridges, valleys (l.62). No scans, no drone, no Google 3D Tiles (l.16, l.63,
  l.68). Landmarks from OSM footprints, details in Blender after freely licensed reference
  photos; photos are reference only, never textures (l.63).
- **DECIDED:** labels are depth-tested, hidden by walls (l.74).
- **ESTABLISHED:** world baked from OSM and Terrarium tiles (`tools/bake/`), layers in fixed order
  (`config.ts` `LAYER_NAMES`).

### 5.2 Madeira's building language (zones from `data/city-guide.json`, PROPOSAL until checked against photos)

| Zone | Storeys | Street | Roof | Facade | Details |
| --- | --- | --- | --- | --- | --- |
| A Old Town (Zona Velha) | 2–3, eaves 7–10 m | Lanes 3–5 m, basalt cobbles, no pavements | Hipped, old tiles, almost no overhang | White or ochre render, basalt surrounds, tall narrow windows | Painted doors (Old Town art doors), shutters, wall lanterns, bar tables, bougainvillea |
| B Centre | 3–4, eaves 11–15 m | 10–16 m, black and white calçada mosaic, squares | Hipped tile roof, cornice | White render, basalt plinth and corners, wrought-iron balconies | White churches with basalt edges, kiosks, fountains |

Recurring materials (sources in `docs/ASSETS.md`): White Stucco, Roof Tiles / Roofing Tiles 014A,
Volcanic Herringbone (basalt), Cobblestone 04 / Paving Stones 142 (setts). Calçada black-and-white
has no PBR set: generate the pattern ourselves (ASSETS.md gap list).

### 5.3 Key places

- **Barreirinha Bar Café** (location 5, OSM way 202171703) with Igreja do Socorro (way 167240961):
  highest detail of all places (DECIDED, l.64).
- **Fortaleza de São Tiago** and the **cable car valley station**: landmarks in the harbour and
  Old Town (DECIDED, l.36). History: gate inscription 1614, built to guard against pirates;
  military use until 1990; contemporary art museum 1992–2015
  ([Visit Madeira](https://www.visitmadeira.com/en/what-to-do/culture-passionates/heritage/monuments-and-architecture/fortress-of-sao-tiago/),
  [Wikipedia](https://en.wikipedia.org/wiki/Fort_of_S%C3%A3o_Tiago)). The seaward photo shows an ochre upper fortress above a grey basalt battery and a narrow bathing ledge. Use the [landmark style sheet](../design/world/madeira-landmarks/style-sheet.pdf) and [agent catalogue](../design/world/madeira-landmarks/landmarks.json) for the visual hierarchy.
- **Cowork** (DECIDED, l.53): beautiful old 4-storey building plus a 1-storey annex of double
  height (talks, Demo Day); covered inner courtyard in Latin American style; old-building charm
  with cyberpunk tech (routers, laptops, cables, screens). Fictional location (l.65).
- **Flats** (DECIDED, l.38): Old Town flat with inner courtyard; harbour flat by the sea with a
  roof terrace.

### 5.4 Pirate port dressing (DECIDED `DA` port dressing, 2026-11-27; details PROPOSAL)

Madeira was an Atlantic waypoint since the 15th century (found 1418/1419, settled from about
1420 to 1425 under Zarco, Teixeira and Perestrelo, see SB H1-H2; sugar then wine trade; Columbus bought sugar there in 1478 and married
Perestrelo's daughter, [World History Encyclopedia](https://www.worldhistory.org/article/1756/the-portuguese-colonization-of-madeira)),
was sacked by French corsairs under Bertrand de Montluc in October 1566
([Elucidário Madeirense](https://elucidariomadeirense.pt/en/articles/3270)), and was linked to
Lisbon by submarine telegraph on 26 September 1874 (Brazilian Submarine Telegraph Company,
[Elucidário Madeirense](https://elucidariomadeirense.pt/en/articles/615); page 404 on 2026-11-27,
see SB H10). Felix accepted the dressing in the cowork (2026-11-27). Visual translation:

- **The cowork as the port:** a hand-painted voyage chart on the courtyard wall (W1 to W5 as
  islands of a sea chart; W6 a torn-off corner, **INTERNAL**: the torn piece shows the
  submarine; it is never rendered or inspectable before W6, only the tear shows). Signal-flag bunting over the courtyard that spells short words in the
  International Code of Signals (a free, public system); orange-and-black colourway.
- **Cable-station joke:** a brass "Telegraph 1874" plaque next to the cowork router; cables
  run from it like ship's rigging. The old cable is the first network on the island; the mesh is
  the next one.
- **The cohort's logo:** the Sovereign Engineering ship mark from soveng.com on the ship's flag
  and the cowork signs (DECIDED, `DA` flag). Drawn from vector paths in code, in the game palette.
  Brand not public yet (`CLAUDE.md` Caution).
- **The Bitcoin B at locations** (DECIDED, `DA` flag): may appear as a painted mark, a sticker or
  a sign at places (for example the poncha board, the scooter), never instead of the logo flag.
- **Letters of marque you issue yourself** (DECIDED, `DA` pirate pictures): the seal stone (§8) stamps an orange wax seal on
  each Demo Day certificate; a framed wall of them grows in the annex.
- **The old empire's treasury** (DECIDED, `DA` pirate pictures): the Time-Savings Bank branch is grey, glass and granite, the
  only building in the Old Town with no colour and no plants; its tax collectors (grey
  gentlemen) carry ledgers, not weapons.
- **Never:** cannons that fire projectiles, swords, guns, skull-and-bones over people, a
  "raid" on people. Ship cannons are water cannons (follows DECIDED l.13, water fights and
  no violence; the water cannons themselves are design-doc text, `docs/CONCEPT.md:42` "The
  cannons shoot water", `GD:25`): show hoses, buckets and splash rings, not shot.

### 5.5 Vegetation (ESTABLISHED, `docs/DEVELOPMENT.md` rounds 9 and 11; zones in `data/zones.json`)

- By altitude: eucalyptus plantations low (slender pale trunks, open hanging crowns), maritime
  pine above, laurel forest (Laurisilva) in the cloud belt, tree heath towards the summits.
- In town: Canary palms on the promenade, jacaranda avenues, bougainvillea over lanes, banana
  belt on terraces, vine pergolas (latada).
- Only eucalyptus uses the foliage-cutting shader; new plants use opaque cards or meshes (cost on
  the Intel UHD: a dense eucalyptus stand costs up to about 4 ms).
- No tufts on paved ground; paving ends at an edge.

### 5.6 Water

- Three.js `Water`/`WaterMesh` technique (MIT), sea plane 80 km (`config.ts`). Deep dark-blue
  Atlantic, lighter turquoise over the harbour basin and the pebble beaches; foam at the
  breakwaters and the black-pebble shore (ASSETS.md: Foam 003, caustics from OpenGameArt CC0).
- PROPOSAL: water-fight splashes and the water cannons use one shared splash VFX; readable at
  30 m, under 2k triangles, no screen-covering spray.

---

## 6 Characters

### 6.1 Who may appear (DECIDED)

- **Real people only by opt-in** (registration on Street of SEC) as characters; their lines are
  fiction and need their release where `CLAUDE.md` says so (Gigi: his own talk only).
- **Outside people only 1:1** (Felix, 2026-12-09, `CLAUDE.md` Caution): a public figure may appear
  by name, only through their own words or works taken over verbatim with the source; nothing
  about them is invented, and no hate is taken over. A likeness still needs opt-in. The invented
  types keep their pun names (Olando Rinaldo, Rudi Ransom; Felix, 2026-12-09).
- **Avatars vs. extras** (l.61, Felix 2026-11-26): every named character is an avatar like those on
  https://www.600.wtf (skill `create-600billion-characters`, 30 fullbody concepts); open-world
  extras are random people. Avatars of real people still need opt-in. Note: `docs/GAME-DESIGN.md`
  §10 still says the 600 Billion crew is "not usable"; `CLAUDE.md` l.61 is newer and wins.
- **Roster** usable 1:1 (l.56): SECrab, Gigi, FLX600, Franchovy, BrainOrb, Honeybadger,
  Shadrach, Salt Monster, Farmer, handpacker, BitBlitBoi, Jin, Megatron (Megatron usable per l.56; GAME-DESIGN §10's
  "verify" is older; his canon model is a static, unrigged Meshy GLB). Gigi in his green suit
  (l.54).
- **BitBlitBoi 3D approval** (DECIDED, `DA`, 2026-11-27): he has approved his 3D model
  (`assets/models/roster/bitblitboi.glb`, on the quay in `npc/data.ts`). Pablo: no likeness until
  his opt-in (placeholder `cast/cohort-flat/pablo.glb`).
- **Diverse cohort** (l.50, Felix 2026-11-27), among them a Chinese woman: Qiao Lan, "Bowline",
  sailing master from Qingdao, invented, accepted (DECIDED, `DA` Qiao Lan); SB §4.10.
- **The rest of the 21 and the captains** (DECIDED, `DA` the 21): from the 600 avatars and the
  Street of SEC roster, each with opt-in.
- **The barbecue chef** (DECIDED, `DA` chef): a new local Madeiran character. PROPOSAL (SB §4.18):
  Zé Espetada, apron, rolled sleeves, a laurel sprig behind the ear, no orange; dressed as the
  island's host and grill master, never as a folklore costume.
- **Mapsky** (l.58): invented; today the stand-in `office_suit` (grey suit, glasses).
- **Rudi Ransom** (l.55): invented, no real likeness. Nothing is designed until Felix delivers
  details (DECIDED, `DA` Rudi, 2026-11-27).

### 6.2 Avatar style

- **ESTABLISHED:** rigged roster figures, 24-joint skeleton like `builder.glb` and `gigi.glb`,
  clips idle/walk/run, about 0.3 to 1.0 MB each, meshopt (`G:\Github\naped_snow\local-models\game-models.json`;
  CLAUDE.md says 0.7 to 1.5 MB). BrainOrb and SECrab are unrigged bodies (orb floats and bobs;
  crab static with one idle clip). Install via `tools/assets/own.json`
  (`uv run python -m tools.assets.own --check`).
- **ESTABLISHED, the builder figure:** `assets/models/roster/builder-wrap.glb`, the player
  figure: the hood fabric pulled over the face as a wrap, only the eyes glow through one slit
  (**DECIDED**, Felix, 2026-11-27, round 19b; built by `char_builder_wrap.py` on `builder.glb`, whose face
  `char_fix_builder.py` repaired, eye glow 12). Heaviest figure: 15.3k triangles. Open: a light
  version (`docs/INTRO.md` end).
- **ESTABLISHED, extras:** CC0 MakeHuman/Quaternius figures (`cast/workers-locals/*.glb`, crowd
  `tee_m`, `blouse_f`, … about 110 KB each, lod0 and lod1).
- **PROPOSAL, style rules for any new avatar:** slightly exaggerated proportions (head about
  1/6.5 of height), one strong silhouette idea per character (BrainOrb = orb, Gigi = green suit,
  Mapsky = glasses and pitch-deck clicker), one signature colour that is not orange (orange
  belongs to money and the player's goal), except where Street of SEC canon gives orange (roster
  figures keep their canon look: BrainOrb's tricorn trim, Franchovy the orange fox), flat-ish albedo with baked AO, no photo textures.
- **Faces (PROPOSAL):** readable at 5 m: big eyes, clear brows, mouth shapes for 3 visemes at
  most. No uncanny realism. Eye glow is the builder's signature only (inside the face wrap).

### 6.3 Diversity and cliché rules for the look (PROPOSAL, from DECIDED Vibe l.51 and l.50)

- The cohort shows a real range of skin tones, ages, body types, hair and styles. Extras too:
  the crowd set must not be one body in eight shirts.
- Clichés about **behaviour** are in (Vibe, l.51): the tourist with socks in sandals, sunburn
  on day one, the towel on the sunbed at 6 am, the cruise herd with lanyards; the coder hunched
  over three laptops; the shitcoiner in a token-logo hoodie.
- Clichés about **who people are** are out: no costume shorthand for ethnicity, religion,
  disability, gender or sexuality. For the Chinese cohort member: no qipao as default outfit,
  no conical hat, no red-lantern or dragon motifs as her "theme", no chopsticks in the hair, no
  accent text. Dress her like the rest of the cohort, from her own role and running gag.
- She is never placed next to the China device (W5) as its owner or explainer; the device's
  scenes are staged with the whole crew (DECIDED reading, l.50).

### 6.4 Character budgets (PROPOSAL, derived from ESTABLISHED `config.ts` crowd layer: low 6k, medium 25k, high 60k triangles in view)

| Tier | Hero / player | Named NPC near | Extra lod0 / lod1 | Texture | Bones |
| --- | --- | --- | --- | --- | --- |
| low | ≤ 8k | ≤ 5k | 1.5k / 0.6k | 256 px | 24 |
| medium | ≤ 14k | ≤ 10k | 3k / 1k | 512 px | 24 |
| high | ≤ 20k | ≤ 15k | 5k / 1.5k | 1024 px | 24 |

One material per figure where possible (one draw call). GLB with meshopt, KTX2 or 512 px JPG/PNG
for the low tier (step 5 of the asset pipeline writes 512 px copies).

---

## 7 Props and collectibles

- **DECIDED** (l.47): the player collects a tech stack (Bitaxe, Meshtastic radio, router,
  Bitcoin node, …); each links to the real product or project, open source first, official page,
  no affiliate links, no paid placement.
- **ESTABLISHED:** `collectibles/data.ts` (Meshtastic radio → meshtastic.org, Bitcoin node →
  bitcoincore.org), shelf UI `collectibles/shelf.ts`, icons `tech-meshtastic`, `tech-node`.
- **PROPOSAL, prop rules:** recognisable at 3 m from the silhouette alone (antenna, fan, LED
  strip); real proportions; no brand logos or lettering (the real product is named on the card,
  not printed on the mesh); one small orange emissive accent when collectable, removed after
  pick-up. Budget 300 to 2,000 triangles, one 256/512 px texture. Props layer total: low 15k,
  medium 50k, high 150k in view (ESTABLISHED, `config.ts`).
- **Seal stone** (DECIDED, l.43): a stone engraved "600 000 000 000" and "www.600.wtf" on the
  outside; the stamp face carries the key pattern the player rolled with the die. ESTABLISHED:
  `cinematic/art/stone.ts`.
- **Satire props** (DECIDED, l.48): invented banks, tokens, projects only. No real logos.
  Example: a grey "Time-Savings Bank" ATM that dispenses time cigars.

---

## 8 Vehicles

| Vehicle | Status | Look |
| --- | --- | --- |
| Orange Bitcoin scooter, Vespa style | DECIDED (l.70), ESTABLISHED `apps/web/public/models/scooter.glb`, `vehicles/` | Orange `#F7931A`, B logo from `vehicles/logo.ts`. Open: Meshy community model, page URL missing, regenerate without brand reference before a public release (DEVELOPMENT.md) |
| Trailer (Gigi rides in it) | ESTABLISHED `vehicles/trailer.ts`, `cinematic/assets/trailer.ts` | Small, open, carries antennas later |
| Skateboard, kick scooter, "gecko mode" climbing | DECIDED (l.41), not built | No trademarked hero names. Climbing is not flying |
| Taxi (fast travel) | DECIDED soon (l.45), not built | PROPOSAL: Madeira-style yellow taxi with a blue stripe (ASSETS.md need), invented company name, low-poly |
| Boats | ESTABLISHED in harbour (`world/layers/harbour/fleet.ts`, `boats.ts`) | Fishing boats, motorboat, dinghy from ASSETS.md; sailable boats later |
| Pirate ship *Zarco's Drift* (three-master, 36 m) | DECIDED, in play from week 1 (l.55), replaces the yacht (l.18); name DECIDED (`DA` ship, 2026-11-27); ESTABLISHED `harbour/ship.ts` (Poly Haven Dutch Ship Medium or built from code) | Flag: the cohort's logo in orange on black (`flag.ts`). DECIDED: repaired and pimped in the first weeks as missions (SB §3.3): it starts as a patched wreck and gains canvas, flag, stern grill, masthead antenna and dressing step by step. PROPOSAL: orange trim on the gunwale, water cannons as brass hoses, the plaque "ZARCO'S DRIFT · est. last Tuesday · now running web5.2" (`SHIP_PLAQUE`) |
| Submarine | DECIDED, **INTERNAL** week 6 (l.55) | Old, still runs, balloon launch station inside. Do not show before W6 |
| Drones, balloons | DECIDED as devices only, the player never flies (l.18, l.73) | Orange weather balloons (**INTERNAL** W6) |
| No flying vehicle for the player, ever | DECIDED | |

---

## 9 UI and HUD

### 9.1 Rules

- One panel look for everything (ESTABLISHED, round 9): `.hud-panel` in `ui/hud.css` (1.5 px
  `--ui-line` border, `--ui-radius` 10 px, `--ui-panel` fill, `--ui-shadow`, `--ui-blur`).
- Slots, no overlaps: `.hud-top-left` (goal chip), `.hud-top-right` (menu button, chips),
  `.hud-top` (toasts, 15 % from top), `.hud-bottom` (prompt, subtitles `.hud-say`, key hints),
  84 px above the bottom edge. Spacing `--ui-gap` 8 px, edge `--ui-edge` 14 px.
- **Guardrails (DECIDED, l.45):** always one clear next step. The goal chip (`.hud-goal`: orange
  compass, label, goal text, distance) and one orange depth-tested beam are the guidance; never
  two orange goals at once.
- Pause menu `ui/menu.css`: tabs Controls, Settings, Credits & data sources; `.ui-button`,
  `.is-primary` orange. Theme plays quietly under it.
- OSM attribution chip `.hud-attrib` "© OpenStreetMap contributors", always present.

### 9.2 Type scale (ESTABLISHED, `style.css`)

| Token | Size | Use |
| --- | --- | --- |
| `--ui-fs-xs` | 11 px | Attribution, footnotes |
| `--ui-fs-s` | 12.5 px | Key caps, labels, chip sub-lines |
| `--ui-fs-m` | 14 px | Body, subtitles |
| `--ui-fs-l` | 16 px | Panel titles, speaker names |
| `--ui-fs-xl` | 24 px | Menu title, card headline |

Type (ESTABLISHED, round 28; Felix 2026-11-27: "find a better font for menus etc."):

| Token | Value | Use |
| --- | --- | --- |
| `--ui-font` | Inter, then `system-ui` | Body, chips, key caps, subtitles, toasts, numbers |
| `--ui-font-display` | Chakra Petch Bold, then `Arial Black` | Menu title, card titles, minigame verbs, stamps |
| `--ui-display-weight` | 700 | Every display rule |
| `--ui-display-stretch` | 100 % | Every display rule, set after any `font` shorthand |
| `--ui-display-tracking` | 0.03 em | Every display rule (stamps keep their own wider spacing) |
| `--ui-display-scale` | 1.08 | Multiplies the display size where a rule sets one |
| `--ui-font-mono` | `ui-monospace`, Consolas | Terminals and wall clocks inside minigames only |

Both faces SIL OFL 1.1, Latin subset, self-hosted below the asset base through
`tools/assets/fonts.json` (`docs/ASSETS.md`, UI fonts), preloaded, `font-display: swap`.
Why: Inter stays clear at 11 to 16 px over bright walls and night scenes and has tabular
figures; Chakra Petch Bold (round 29, Felix 2026-11-27: variant A, replaces Archivo) has
squared, cut corners that read like a terminal or a ship's stencil, the cypherpunk side of the
pirates, without being a comic face. Canvas labels in the world (name tags, place
labels, mesh signs) use `UI_FONT_STACK` from `apps/web/src/fonts.ts`. Rejected in the contact
sheet: Chakra Petch, Oxanium (generic sci-fi), Space Grotesk, Rubik (too soft for titles),
Barlow Condensed (narrow at 12 px). Pirata One stays an option for a sparing pirate accent;
not shipped. `font-variant-numeric: tabular-nums` for numbers (on every `.hud-panel`). The
intro office keeps its comic lettering (Bangers, Comic Neue, Special Elite, Patrick Hand;
`docs/INTRO.md` 6.5, `apps/web/public/fonts/README.md`). No brand fonts.

### 9.3 Key hints and chips

- Key cap `.ui-key`: paper `#f4ecdb` on ink, 1.5 px ink outline, 2 px drop shadow. Write the
  key, then the verb: `[E] Ride`, `[T] Talk`, `[V] Radio`. `H` toggles hints.
- Chips are small `.hud-panel`s with a leading icon (`is-lead`).
- Touch later (DECIDED, l.29): targets at least `--ui-touch` 44 px already now.

### 9.4 Icons (ESTABLISHED, `ui/icons.manifest.json` → `scripts/build-icons.mjs` → `ui/icons.data.ts`)

- Lucide 1.81.0 (ISC) for UI glyphs; Phosphor duotone 2.1.1 (MIT) for tech collectibles. Licence
  texts in `public/licenses/icons.txt`. Never edit `icons.data.ts` by hand: add the name to the
  manifest and rebuild.
- Sizes `--ui-icon-s/m/l/xl` = 14 / 20 / 26 / 44 px. Icons take the current text colour.
- Registered names today: goal, menu, pause, resume, controls, settings, credits, on-foot,
  scooter, camera, everywhere, quality, sound-on, sound-off, readout, speed, warning, spark,
  stack, close, link, found, mouse, key-shift, left, right, up, down, tech-meshtastic, tech-node.

### 9.5 How-to-play cards (DECIDED, l.45: every game explains itself before the first play)

ESTABLISHED: one card exists, the table tennis lobby (`minigames/pingpong/view.ts:374-391`:
"Mandatory Fun: table tennis vs Pablo", rules, difficulty, "Space: start · Esc: back to the
island"). It has rules and keys but no guided first run. The template below extends it.

PROPOSAL layout (one `.hud-panel` card, `--ui-panel-solid`, max 420 px wide):

1. Verb in the display face (Chakra Petch Bold), orange, 24 px: **SERVE!**
2. One line goal: "First to 7, win by 2. Win once." (matches `pingpong/logic.ts:51`)
3. Up to three key rows with `.ui-key`: `[A][D] move`, `[Space] hit`.
4. One picture (icon-xl or a 3-frame strip) of the core move.
5. Buttons: `[Enter] Play` (primary), `[Esc] Skip` (secondary; a skip always offers a funny
   shortcut, l.40).

Then a guided first run (first rally slowed, ghost arrow). Minigames never fail hard and solve
themselves after a while (intro rule, l.43).

---

## 10 Motion and camera

- ESTABLISHED: third-person follow camera with occlusion (`player/camera.ts`, `occlusion.ts`);
  drag or L looks, wheel zooms. Walk 4 m/s, sprint 8 m/s (`config.ts`).
- Intro transitions (ESTABLISHED, `docs/INTRO.md` 6.3): real shots only cut or dissolve;
  printed pages turn. Reduced motion: every moving transition becomes a 0.4 s crossfade, sound
  words do not pop, grain is static.
- PROPOSAL: UI motion 120 to 200 ms ease-out; toasts slide 8 px; nothing bounces more than once.
  Camera shake only for comic beats (ship horn, cannon splash), at most 0.15 s, off under reduced
  motion. No cinema bars in gameplay.

---

## 11 Sound and music

- **Theme (DECIDED, l.12):** "WEBFIVEFOURTHREETWOONE" by Zazawowow, album WEBFIVE, on Wavlake
  (https://wavlake.com/track/3504d80b-b4bf-4196-923b-7ed8b60caec9, 4:09). It is the theme of
  the whole game: intro score, pause menu, scooter radio. Streamed from Wavlake through the OP3
  counter; local copy only as fallback, gitignored (`assets-incoming/wavlake/`). Credit:
  Zazawowow with the Wavlake link.
- ESTABLISHED: `audio/theme.data.ts` (stream, fallback, levels: menu 0.32, radio 0.7, speech duck
  0.55, sfx duck 0.7, scene duck 0.3), `audio/theme.ts`, intro cues `cinematic/score.ts`.
- **WEB5 FM** (ESTABLISHED, `audio/radio.ts`): San Andreas style station while riding, `V`
  toggles, `U` skips, fades when you dismount. On foot no music: the island has its own sound.
- **Soundtrack** (DECIDED, Felix 2026-12-09: all of Zaza's songs): the theme opens every ride and
  comes back after every fourth pick; in between a shuffle bag plays Zazawowow's catalogue on
  Wavlake (17 tracks on air; 11 held for Felix by the no-hate and no-violence rules or until he
  has listened, `docs/ASSETS.md`), the week's playlist by day and only its night tracks while the
  town's lamps burn (radio plan, `docs/SOUNDTRACK-LORE.md` §5), each track once before repeats
  while the playlist holds;
  between two tracks a DJ line from a roster character names the next one
  (`audio/radio.data.ts`). Each track streams through OP3.
- PROPOSAL: parody radio ads for invented banks and tokens between tracks (Vibe, l.51), voiced
  or as text in the station chip.
- **Sound words** (ESTABLISHED, office only, `cinematic/script/lines.ts`): TICK., BZZT,
  KA-DING, POP POP POP, CLICK, BRRRRR, FWIP, PLINK, KA-CHUNK. Outlined lettering, rotated −8°
  to 8°, pop 115 % → 100 % in 0.15 s. Not in the 3D world.

---

## 12 Asset rules

### 12.1 Sources and licences

- Allowed: CC0 and CC BY 4.0 (ASSETS.md), self-built (Blender, code), Felix's own models (avatars
  from `G:\Github\street-of-sec-assets`, `CLAUDE.md` l.72). Licence is the limit, not the origin
  (l.68). GlobalBuildingAtlas is non-commercial: no.
- **Meshy** for essential items (DECIDED, l.70, l.71: "Meshy for the best pieces later"); it
  costs credits, so ask Felix before every Meshy run. Until then the best free models.
- Search for finished models before generating new ones (l.70).
- No brand logos, no real product lettering, no real company names on meshes. Check CC BY
  textures for logos before use.
- Every asset ends in `apps/web/public/credits.json` through `tools/assets/credits.py`
  (generated, never hand-edited); the GLB carries its licence in `asset.copyright` (step 5).

### 12.2 Pipeline (ESTABLISHED, `docs/DEVELOPMENT.md` "Getting started")

1. Downloads by manifest: `uv run python -m tools.assets --verify` (`tools/assets/manifest.json`).
2. Sketchfab by hand (account needed), checked by `tools.assets.sketchfab` (size, sha256).
3. Blender 5.1 builds: `tools/blender/prop_build.py`, `veg_build.py` → `apps/web/public/assets/models/{props,veg}/`.
4. Post-process: `uv run python -m tools.assets --export-only` (licence into GLB, 512 px low-tier
   copies, tier HDRIs), then `tools.assets.credits --check`.
5. Assets are not in git (`apps/web/public/assets/`, `assets-incoming/` are ignored); the repo keeps
   manifests and scripts. Served from `VITE_ASSET_BASE` (DECIDED central hosting, l.71; server
   open).
6. Without assets the game must still run with generated textures and procedural models: every
   new asset needs a code fallback or a clean "absent" state.

### 12.3 Budgets for the Intel iGPU (ESTABLISHED, `config.ts` `quality`)

| Tier | Pixel ratio max | Textures | Frame triangles | Draw calls | LOD near / mid / far |
| --- | --- | --- | --- | --- | --- |
| low | 1.0 | 256 px | 871k | 300 | 120 / 400 / 1500 m |
| medium | 1.5 | 512 px | 1.945M | 600 | 200 / 700 / 3000 m |
| high | 2.0 | 1024 px | 4.278M | 1200 | 350 / 1200 / 6000 m |

Integrated GPUs start at render scale 0.75, capped at 1.4 M shaded pixels. The frame is
shading-bound on the iGPU (DEVELOPMENT.md round 11): fewer triangles help less than fewer
alpha-tested pixels, fewer materials and no extra lights.

Per-layer triangle shares (low / medium / high) for the layers an artist touches most: buildings
265k / 370k / 940k, landmarks 15k / 30k / 60k, props 15k / 50k / 150k, vegetation 130k / 470k /
1.1M, crowd 6k / 25k / 60k, harbour 45k / 100k / 150k.

### 12.4 LODs (PROPOSAL, matches ESTABLISHED `render/screenLod.ts`)

- Three levels: lod0 full, lod1 ≈ 40 %, lod2 ≈ 10 % or an impostor; small props drop beyond `farM`.
- Landmark (one of 21 places): lod0 ≤ 30k triangles, ≤ 4 materials, 1024 px atlas (512 px low).
- Same silhouette and tone across levels: no popping colour.

---

## 13 Do and don't

| Do | Don't |
| --- | --- |
| Orange only on the thing to act on: the scooter you should mount glows orange at its seat | An orange bin, an orange sign and an orange goal in one shot |
| The grey gentlemen in grey suits and bowlers in the colourful Old Town | Grey gentlemen in orange ties |
| Ship's cannons fire water arcs at buoys, splash ring, laughter | Cannonballs, explosions, holes in boats |
| Water fight at the Friday barbecue in the cowork courtyard | Any hit reaction that reads as pain |
| Invented "Time-Savings Bank" ATM dispensing time cigars | A real bank's logo or colours |
| Bitaxe collectible: real shape, no logo, card links to the official project page | Logo decal on the mesh, affiliate link |
| Tourist extra with socks in sandals and a sunburn | A nationality signalled by costume or accent |
| The Chinese cohort member dressed by her role, joking about her own running gag | Her standing next to the China device as its explainer |
| The barbecue chef as the expert host at his grill | The chef as a folklore costume or the butt of a local joke |
| The cohort's logo on the ship's flag and the cowork signs | Hotlinking the logo or showing it in public material before the brand is cleared |
| Real 3D bedroom after the office, subtitles in `.hud-say` | Comic balloons or halftone over the island |
| Igreja do Socorro from the OSM footprint, details after a CC photo, own textures | Photo of the church as a texture |
| Night: emissive windows, moon rim on the figure | A new point light per lamp |
| Labels hidden behind buildings | A label on top of a wall |
| A drone carries the antenna to the peak; the player watches from the ground | The player flying the drone in first person over the island |
| A how-to-play card before the first table tennis match | Dropping the player into a match without keys shown |

---

## 14 Checklist for any new asset

1. **Need:** which place, mission or system? Is it one of the 8 fixed places or open world?
2. **Search first:** existing model in the repo, roster, ASSETS.md, CC0 kits? (l.70)
3. **Licence:** CC0, CC BY 4.0 or self-built; source URL and author recorded in the manifest.
   Meshy only after Felix's yes.
4. **People:** real person? Opt-in on Street of SEC confirmed? Celebrity likeness? (never)
5. **Content:** no weapons, no violence, no real brand or logo (exception: the cohort's own
   logo, approved by Felix, `docs/ASSETS.md`), satire on invented targets only.
6. **Look:** stylised, simple textures; palette per §2; orange only if it is money, key or goal.
7. **Scale:** real-world metres; a 1.75 m figure next to it for the check.
8. **Budget:** triangles and texture size per tier (§6.4, §12.3); one material where possible.
9. **LODs:** lod0/lod1/lod2 with the same silhouette and tone.
10. **Night:** readable under moon and guide light; no pure black albedo.
11. **Fallback:** the game runs without the file (procedural stand-in or absent).
12. **Pipeline:** builds through `tools/assets` or `tools/blender`, licence in `asset.copyright`,
    entry in `credits.json` via `tools.assets.credits --check`; file not committed.
13. **Secrets:** nothing from week 6 in a player-visible asset before week 6.
14. **English** names in files, manifests and on any in-game text.

---

## 15 Open questions for Felix

Felix answered the merged short list in `docs/DESIGN-QUESTIONS.md` on 2026-11-27 (`DA`).
Answered questions are marked **DECIDED 2026-11-27**. Duplicates point to the master copy in SB
§9: Q7 (Rudi) = SB Q14, Q8 (Chinese member) = SB Q7, Q9 (600 avatars) = SB Q12.

1. Fortaleza de São Tiago: paint it yellow-ochre as in reality (to be checked on photos) or keep
   the town palette?
2. Pirate port dressing (§5.4). **DECIDED 2026-11-27:** in, all parts.
3. Colour meaning (§2.4). **DECIDED 2026-11-27:** canon colours of roster figures (orange
   included) win. Still open: does Mapsky's grey-suit stand-in clash with the grey gentlemen?
4. Character budgets per tier (§6.4) and the light builder figure: accept the numbers?
5. Taxi look: Madeira-style yellow with a blue stripe, invented company name?
6. Pirate ship trim and water cannons: orange gunwale trim and brass hoses, yes? (Name and flag
   **DECIDED 2026-11-27**: *Zarco's Drift*, the cohort's logo.)
7. Rudi Ransom's look. **DECIDED 2026-11-27:** nothing is designed until you deliver details.
8. The Chinese cohort member. **DECIDED 2026-11-27:** invented, Qiao Lan.
9. 600.wtf avatars. **DECIDED 2026-11-27:** they and the roster fill the 21, with opt-in. Which
   of the 30 concepts is still open.
10. Radio ads on WEB5 FM: voiced, text only, or both?
11. The barbecue chef's look and name (SB §4.18, proposal Zé Espetada).
12. The intro inset and the zine still show the old orange flag: switch them to the logo flag?
