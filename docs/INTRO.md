# Intro: from the grey office to the orange scooter

Status 2026-11-20. Draft script and shot list for the opening cinematic. Brief by Felix: a
cinematic intro picks the player up from a grey 9-to-5 job and carries them into the SEC world,
with a visible approach and landing at the airport; Gigi picks you up with the orange scooter and
trailer and lets you drive. `CLAUDE.md` wins where this file disagrees. "(assumption)" marks
anything that still needs Felix's yes. Replaces beats 0 to 4 of `GAME-DESIGN.md` §3.

## 1 Rules

- **Length:** 2:45 uncut (budget 2:30 to 3:00). Shot 8 waits for one click, at most 8 s.
- **Skippable at any time:** `Esc` or the "Skip intro" button (bottom right, always visible).
  Skip lands in exactly the state of the natural end (section 5). Nothing is lost by skipping.
- **Plays once:** after the end or a skip, `localStorage['secsim.intro.v1'] = 'seen'`. Every read
  and write in `try/catch`; if storage is unavailable the intro plays again (harmless).
  `?intro=1` forces it, `?intro=0` never plays it. A "Watch intro again" menu entry comes later.
- **No lessons, no quiz, no form.** Every learning unit in the game is optional (Felix): OGs just
  play, newbies get the lessons later. The intro teaches nothing and tests nothing. Signup,
  invitation details, keys and the key box code arrive later in the open world.
- **One interaction:** the "I'm in" button in shot 8. If nobody clicks, the story clicks it.
- **Humour hits the situation, never the player.** Nobody corrects the player's words, nobody
  laughs at a newcomer. Jokes work without any Bitcoin or SEC knowledge.
- **Subtitles, no voice recording.** Lines are short (target 42 characters, at least 1.5 s on
  screen), speaker in capitals. Subtitles are always on in the intro and readable with sound off.
- **Music:** placeholder cues only (`INTRO_GREY`, `INTRO_LIFT`, `INTRO_ISLAND`); the rap cue
  comes later. Sound effects carry the jokes (tube buzz, clock tick, coffee machine, applause).
- **No brands:** no real company, no airline, no logo. The plane has no name; its tail carries an
  invented mark (an orange circle with a white wave). The scooter is "the orange Bitcoin scooter",
  never a brand name. The Bitcoin sign is fine. Notes come "from an npub", no client app named.
- **Colour:** act 1 is greyscale (saturation 0). Only the phone screen in shots 7 and 8 is in
  colour (warm orange). Colour returns in steps during act 2 and is full at the first look at
  Madeira (shot 14).
- **Flying:** the player is a passenger in a cutscene. The player never flies a vehicle.
- **Gigi:** green suit, `gigi.glb`. All his lines are fiction, not quotes, and need his release.

## 2 Story in four acts

1. **Grey (0:00 to 0:53).** A grey open-plan office in the rain. The clock jumps to 09:00, the
   calendar is meetings about meetings. Late in the day a phone lights up orange: a note from an
   npub inviting you to six weeks on Madeira. One click. You set an auto reply and leave at 17:00.
2. **Lift (0:53 to 1:19).** One shot of packing, then the plane. Colour seeps back: grey rain at
   departure, sun above the clouds.
3. **Island (1:19 to 1:58).** Window view of the Atlantic and the island, the plane along the
   south coast past Funchal (first look at the playable bay, pirate ship in the harbour),
   crosswind, short final over the runway on columns, touchdown, the cabin claps.
4. **Gigi (1:58 to 2:45).** Your taped-up suitcase comes last. Outside, Gigi waits with the
   orange scooter and the trailer. Key toss, a short drive montage along the coast, out of a
   tunnel into the east edge of Funchal. Control hands over without a cut.

## 3 Shot list

Times are cumulative starts. S = saturation of the grading pass.

| Nr | Start, dur. | Place | Camera | What we see | Subtitles | Tech |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 0:00, 3 s | Office | Black, then static | A fluorescent tube flickers on, buzzing. S 0. | none | `office` set, emissive panel |
| 2 | 0:03, 6 s | Office | Slow dolly down the aisle, eye level | Rows of identical desks, about 20 grey colleagues, rain on the windows. Pillar sign "Floor 4 · Synergy Zone". | none | `office`, rain shader, colleague clones |
| 3 | 0:09, 4 s | Office | Close-up of the wall clock, then whip pan | 08:59 sticks, jumps to 09:00. Every head pops up over the partitions at once. | none | clock prop, colleague head pose |
| 4 | 0:13, 6 s | Desk | Over the player's shoulder | Monitor calendar: "09:00 Meeting about the meeting", "10:00 Pre-sync", "11:00 Sync", "12:00 Lunch (optional) (mandatory)". | on-screen text | monitor texture (canvas) |
| 5 | 0:19, 8 s | Meeting room | Static wide through the glass wall | Faceless manager at a whiteboard, the chart arrow goes sideways. | MANAGER: "Great energy. Let's circle back on circling back." / COLLEAGUE: "Can we make that recurring?" | `office`, whiteboard |
| 6 | 0:27, 5 s | Office | Locked-off time-lapse | Clock hands spin, the window plant wilts, the coffee machine sign reads "Out of order. Since forever." | none | animated clock, plant scale, sign |
| 7 | 0:32, 4 s | Desk | Top-down close-up | The phone lies face down and buzzes once. A warm orange glow leaks out under it: the only colour in the frame. | none | phone prop, emissive orange |
| 8 | 0:36, 10 s | Phone | Full-screen phone (overlay) | A note from an unknown npub: "Six weeks on Madeira. Build things nobody can switch off. Bring a laptop and an opinion." One button: "I'm in". After 8 s the coffee machine coughs back to life, the desk shakes and the buzz taps the button. A click cuts the shot short. | on-screen text | DOM overlay in full colour, button |
| 9 | 0:46, 7 s | Office | Wide, slow push | The chair spins on its own. Monitor: "Auto reply set: Out of office. Possibly forever." Clock 17:00. Lift doors close. | MANAGER: "Are you joining the 5 pm?" | `office`, lift door |
| 10 | 0:53, 8 s | Bedroom | Top-down, one shot with jump cuts | Open suitcase on a bed: a laptop, one shirt, a knot of 14 cables, an adapter tower, a second laptop "just in case". The lid will not close; the player sits on it. S 0 to 0.2. | none | `packing` set, suitcase, props |
| 11 | 1:01, 6 s | Cabin | Window seat, static | Rain on the window, grey apron, push-back. S 0.3. | PILOT: "Good afternoon. Weather at destination: annoyingly nice." | `cabin` set, rain shader, grey plate |
| 12 | 1:07, 7 s | Sky | Chase camera behind the wing | The plane climbs through the cloud deck into sunlight. Invented livery, no name. S 0.3 to 0.6. | none | `plane` model, cloud layer |
| 13 | 1:14, 5 s | Cabin | Across the aisle | The player sleeps against the window. The neighbour builds a tower of tiny biscuits on the tray table. S 0.7. | ATTENDANT: "Reminder: your laptop is not a flotation device." | `cabin`, neighbour clone |
| 14 | 1:19, 8 s | Cabin window | Point of view, slight drift | The shade slides up: deep blue Atlantic, the Desertas on the horizon, then the steep green island. S reaches 1.0 and stays. Music `INTRO_ISLAND` starts. | none | `cabin` on the flight spline, backdrop island |
| 15 | 1:27, 10 s | South coast | Long lens from sea level, slow pan | The plane, small against the cliffs, flies east along the coast. The Funchal amphitheatre and harbour pass behind it, the pirate ship at the quay. | NEIGHBOUR: "Is that a pirate ship?" / PASSENGER: "It's Madeira. Probably normal." | backdrop, bay world (LOD far), `harbour` ship |
| 16 | 1:37, 5 s | Cabin | Down the row, handheld bump | Crosswind in the base turn. Every cup leans at once. The biscuit tower survives. The island switches to the collage here (the world is not drawn). | PILOT: "Bit of wind. Please hold on to your coffee." | `cabin`, camera shake (off with reduced motion), `approach/island.ts` |
| 17 | 1:42, 7 s | Under the runway | Low angle from the coast road | A forest of tall columns carries the runway over the shore. The plane passes overhead on short final, sun behind. | none | `airport` patch: deck, columns |
| 18 | 1:49, 3 s | Runway | Close on the main gear | Touchdown, a puff of tyre smoke. | none | `plane` gear, smoke sprite |
| 19 | 1:52, 6 s | Cabin | Wide down the aisle | The whole cabin claps. The neighbour looks at the player. | NEIGHBOUR: "Do we clap?" / PILOT: "Thank you. I'm here all week." | `cabin`, clap loop |
| 20 | 1:58, 5 s | Baggage hall | Static at belt height | One lonely suitcase circles, held shut with tape. It is yours. It came last. | none | `forecourt` set (hall corner), suitcase |
| 21 | 2:03, 4 s | Terminal exit | Behind the player, doors open | Sliding doors part: warm light, palms, heat shimmer. | none | `forecourt` |
| 22 | 2:07, 7 s | Forecourt | Dolly reveal at eye level | Gigi in his green suit leans on the orange Bitcoin scooter. The trailer: a crate of antennas labelled "FOR LATER", an espresso machine under three straps, a gap for the suitcase. | GIGI: "There you are. Welcome to Madeira." | `gigi.glb`, `scooter.glb`, `trailer` |
| 23 | 2:14, 5 s | Forecourt | Medium two-shot | Gigi loads the suitcase and pats the espresso machine. | GIGI: "Essentials first. Antennas are for later." | trailer props |
| 24 | 2:19, 6 s | Forecourt | Slow motion, key follows its arc | Gigi tosses the key, the player catches it (always). Gigi climbs into the trailer next to the machine. | GIGI: "You drive. I navigate." / GIGI: "I'm a terrible navigator." | key prop on a spline, Gigi seated pose |
| 25 | 2:25, 10 s | Coast road | Three cuts: high crane, side track, behind | High road above the sea, a banana terrace, a tunnel mouth. At a bump one antenna falls off. | GIGI: "Left. No. The other left." / GIGI: "That one was for much later." | `coastroad` strip on the backdrop, `tunnels.ts` portal |
| 26 | 2:35, 6 s | Funchal east edge | Tunnel exit, then crane down to follow height | White flash, then the bay in golden light: Old Town, harbour, Barreirinha church above the sea. The camera settles behind the scooter. | none | bay world, `setTime(17.5)` |
| 27 | 2:41, 4 s | Avenida Santiago Menor | Gameplay follow camera | **Playable from the first frame of this shot.** Gigi in the trailer points down the hill; goal beacon over the flat; one key hint. | GIGI: "Your flat is down there. Mind the trailer." | player controller, scooter, marker |

End at 2:45. If the bay world is not loaded by shot 26, the tunnel holds dark with the scooter's
headlight and a thin progress line ("Long tunnel.") until it is.

## 4 Handover: forecourt or town edge

| | A: hand over on the airport forecourt | B: hand over at the Funchal town edge (recommended) |
| --- | --- | --- |
| Feel | You ride at once, but only round a car park; then a cut takes control away again, because no road leads into the bay world. | Control is given once and never taken back. The first playable frame shows the bay, the goal and Gigi. |
| Tech | Needs a collidable forecourt, height and physics outside the bay grid (`heightAt`, Rapier) and a second spawn. | Forecourt, coast road and airport are camera sets without collision. Gameplay uses the existing bay world and scooter. |
| Risk | Two playable spaces to test and keep in sync. | The ride montage is not interactive. Mitigation: it is short, shows the player riding, and control follows seamlessly. |

**Recommendation: B.** It feels better (no control taken back, the island reveal is the first
playable frame) and it costs less (no physics outside the bay). The key toss still delivers the
"Gigi lets you drive" moment.

## 5 First playable second (end state, also the skip target)

- Player on the scooter on Avenida Santiago Menor, about x 2200, z 938 (local metres), about
  140 m inside the east bay edge, ground about 86 m, facing west; the road falls to about 61 m
  at x 1900 and 34 m at x 1400 (height grid). Time 17:30, saturation 1. The view of the bay
  from this spot is not yet checked in a render.
- In frame: the orange scooter (centre), Gigi seated in the trailer, half turned, pointing to the
  goal (right third), and the goal beacon over the flat (marker 3, about 2.2 km west, roughly
  3 min by scooter at the configured 16 m/s top speed). Old Town and harbour behind it.
- HUD fades in with one hint line only ("W A S D to ride"). No menus, no tutorial panel.
- Behind the player the bay edge needs a soft blocker; Gigi: "Funchal is the other way."
- Check the frame with `__secsim.photo()` and the HUD hidden: a stranger must be able to point
  at the host, the scooter and the goal (review test).
- After the handover the story runs (`src/objectives`): Gigi talks three times from the trailer
  (after 300 m, 1.3 km and 330 m before the flat). Stopping at the flat plays "move-in": Gigi gets
  off and stays visible, hands over the key (item toast), the green door opens, the flatmates
  BrainOrb (floating) and Franchovy step out with one line each. Then "Go to the cowork" with a
  beacon; the place label and pillar of a goal location are hidden while its beacon names it. At the
  cowork Pablo takes over (Gigi got there first: "Shortcut. Do not ask.") and points at the table:
  "Play a match", which ends with the first finished match.
- HUD after the handover: one hint line, the goal line after 6 s, the rest after moving in or
  with H. N moves the clock on by one hour, G hitches or unhitches the trailer.

## 6 Scenes to build

All sets live in `src/intro/` (proposed), each with `init` and `dispose` like a layer, under one
root object. The director (`intro/director.ts`) runs the shot table as data (`intro/script.ts`),
moves cameras on `CatmullRomCurve3` tracks, shows subtitles, handles skip and storage. Intro sets
are disposed at handover. Randomness (rain, colleague variation) only through `src/util/random.ts`.

| Set | Contents | Size and approach |
| --- | --- | --- |
| `office` | Open-plan floor, about 20 × 12 m: desks, partitions, ceiling panels, windows with rain, meeting room behind glass, lift door, wall clock, coffee machine | Own small `Scene`, own lights. Must be the smallest download (first frame fast). |
| `packing` | Bed, open suitcase, six props | Tiny set, one camera. |
| `cabin` | About six seat rows, window, aisle, overhead bins | Parented to the plane on the flight spline, so the real backdrop island is outside the window. Own interior light. |
| `plane` | Generic twin-engine narrow-body, invented livery, gear | One model, also used for exterior shots 12, 15, 17, 18. |
| `airport` | Detailed patch at the real airport position: runway deck on columns, apron, terminal block | Placed on the 80 m backdrop at about x 12 840, z -4 100 (Santa Cruz, approx.). Runway about 2.8 km on about 180 columns (public figures, approx.). |
| `forecourt` | Terminal front with sliding doors, kerb, palms, a baggage belt corner | Camera set, no collision, about 60 × 40 m. Invented signage ("Arrivals"), no airport branding. |
| `coastroad` | About 150 m of road with wall and railing, banana terrace, tunnel portal | One reusable strip on the backdrop coast, filmed from three angles. Portal from `roads/tunnels.ts`. |
| bay world | Existing layers | Loads in the background during acts 1 to 3; the intro doubles as the loading screen. |

Colour: drive `uSaturation` of the grading pass in `render/post.ts`. The low tier renders without
post; there use a CSS `grayscale()` filter on the canvas. The phone in shot 8 is a DOM overlay,
so it stays in colour while the 3D frame is grey. Audio starts on the first click (browser
autoplay rule): a start screen "Press any key" precedes shot 1 and unlocks audio.

## 7 Assets and sources

| Asset | Source | Note |
| --- | --- | --- |
| Office chair, monitor, keyboard, laptop, plant, coffee cup, whiteboard, ceiling projector | `assets-incoming/meshy-community/cowork/` (CC0 per manifest) | Already downloaded. Files are 1 to 32 MB: decimate and compress (meshopt, 512 to 1024 px textures) before use. |
| Desks, partitions, ceiling panels, clock, coffee machine, lift door | Procedural (boxes) | Cheap, consistent grey. |
| Carpet, ceiling tile, fabric textures | ambientCG or Poly Haven (CC0) | Optional; procedural textures from `render/texgen.ts` are the fallback. |
| Colleagues, manager, neighbour, passengers | `builder.glb` recoloured grey, faceless | No likeness of real people. |
| Player figure | `builder.glb` | Avatar choice happens later in the game. |
| Gigi | `apps/web/public/models/gigi.glb` (rigged) | Needs a seated pose and a throw pose (joint overrides via `player/avatar/pose.ts`). |
| Orange Bitcoin scooter | `apps/web/public/models/scooter.glb` | Licence still unconfirmed (`CREDITS.md`); blocks public release, not the build. |
| Trailer with antenna crate, espresso machine, straps | Blender, procedural style | New. Antennas: `router-wifi-antennas.glb` or `radio-transceiver.glb` parts. |
| Suitcase, tape, key with fob | Blender or procedural | Small. |
| Plane (exterior, gear) | Blender, low poly | New. No real airline livery or type badge. |
| Cabin seats and bins | Blender, one seat module instanced | New. |
| Airport patch, columns, terminal block | Blender after the OSM footprint (reference only) | New. Columns instanced. |
| Palms on the forecourt | Existing vegetation assets | Avoid the CC-BY Sketchfab palm in `assets-incoming/sketchfab/` unless credited. |
| Rain on glass | Shader (scrolling drops, normal offset) | Shared by `office` and `cabin`. |
| Music, effects | Placeholders | Rap cue later. |

Budget (assumption): all intro assets at most 10 MB compressed; `office` at most 2 MB, so the
first frame appears within about 2 s on a warm cache.

## 8 Check against the review and CLAUDE.md

| Point | How this script answers it |
| --- | --- |
| Opening too long (17 min against 12) | Intro is 2:45 and skippable; signup, inbox and quiz beats are gone. |
| Newcomers must not be shown up | No vocabulary correction, no form, no test. Jokes target offices, meetings, luggage, wind. |
| First frame must show host and scooter | Shot 27 frames Gigi, scooter and goal; section 5 sets the HUD-free photo test. |
| Learning optional (Felix) | The intro contains no lesson; nothing in it is needed later. |
| Opening as a cinematic (Felix) | Grey job to airport arrival; content follows in the open world. |
| No violence, no flying, no brands | None; passenger only; invented livery and signage. |
| English, Timechain rule | All lines English; no line needs either term. |
| Real people only by opt-in | Only Gigi (opted in). Pablo and Jin do not appear. |

## 9 Open questions for Felix

1. Handover B at the town edge: yes? (assumption)
2. Goal after the handover: the flat (as in your opening) or first drop Gigi at the cowork?
3. Should the note in shot 8 name a sender (a fictional npub alias) or stay anonymous?
4. Gigi's lines: who clears them with Gigi?
5. Arrival at golden hour (17:30): fine?
