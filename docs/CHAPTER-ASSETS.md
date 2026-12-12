# SECsim chapter locations and cast

Start in Funchal, in a dev build or a build made with `VITE_CHEATS=1` (a beta build has no Cheats). Open the phone with **Esc**, choose **Settings** and unfold **Cheats** at the bottom. **Open rooms** opens the rooms of a week. **Open scenes** opens its outdoor route. Week 6 stays locked until five weeks are done. Each outdoor stop has its own walkable bounds. The offshore passage supports steering the jet ski. Use **Back to mission** to return to the logbook.

The cowork, FIAT LUX, bank alley, Lido, harbour bar and waterfront walk also use the main Funchal map. Seven street entrances open the rooms available at that address and point in the story. The doors lead back to the street where the player entered. Outlying mountain and coastal visits use separate scenes.

| Week | Places and objects to look for |
| --- | --- |
| 1 | At the cowork, Gigi captains a group of 21 including the player. Pablo works the hand press and Jin files the café copy. Inspect the courtyard notices, the flat and the two bedside messages. Outside, lift the Monte sluice and find the boats at Câmara de Lobos. Sicher offers the pen at the bank. |
| 2 | Return a ball at the Lido and watch what the relay operator does when his mother posts an invitation. Carry a signed packet from the hatch to the harbour flat. Visit the pneumatic post, mount the rooftop node and open Farmer's four irrigation panels. Plant his seed at home or take the optional cliff jump and water fight. Gigi removes Mapsky from the group when he insists on signing every pin. |
| 3 | FIAT LUX has an ATM slip, a chained pen and a barber chair. The bank run has three checkpoints including the payout. Photograph the parcel and cash in the alley. Visit the cellar, server room, guest rooms, bare flat and harbour card table. The wicker sled is in Monte. |
| 4 | The harbour bar has a billiards rematch and the handset replacement. The basin, ship mast, coastal node, cliff, night ridge and Pico Ruivo each have an outdoor stop. Indoors, find Honeybadger's repair bench, the signal gallery and Avó's balcony. Revisit the alley with the replacement phone. |
| 5 | Board at berth seven, operate the deck monitor, visit the solar installation and balloon station, and receive the keys and 21 balls. The kitchen, registry, router, sensor window and parcel bench carry the blackout indoors. |
| 6 | Lead the waterfront walk with the crew. Visit the night summit, submerged handset, Caniçal launch, offshore rendezvous, tether station and Palace threshold. The balloon lands in the harbour or beside the courtyard cat according to the ticket the crew chose. At the workbench and window desk, inspect the wallet and start the simulated relay. |

## Editing a location

| Authoritative file | Responsibility |
| --- | --- |
| `apps/web/src/interiors/rooms.ts` | Room IDs, weeks, finishes and interactive stations. |
| `apps/web/src/interiors/doors.ts` | Physical doorway and room assignments on the Funchal bake. |
| `apps/web/src/world/expeditions/view.ts` | Ordered weekly outdoor routes, controls and transitions. Site geometry and interactions live beside it. |
| `apps/web/src/world/layers/props/cityStory.ts` | Chapter-specific props, placement, facing and collision in Funchal. |
| `apps/web/src/missions/bayOutings.ts` | Cowork team choice, bank photo and crew walk on the shared map. |
| `tools/assets/story_meshy.py` | Build the rigged Meshy story figures (idle, walk, run) and static Racoodni into `assets/models/story/`; recipe and pins in `story_meshy.json`. |
| `apps/web/src/npc/storyFigures.ts` | Loads the story figures from the asset base: the humans stand in idle, Racoodni is static, a missing file shows the bundled illustration. |
| `tools/assets/own.json` | Optional roster assets, source locations and checksums. Availability depends on the local asset installation. |
| `apps/web/src/npc/participantPortraits.ts` | Maps participant IDs to their illustrated badges and exposes the 30 original 600.wtf avatars for the phone's player portrait picker. |

The small square portraits in `apps/web/src/npc/portraits/` are derived from the entries in
`design/assets/cast/characters.json`. FLX600 uses the 600 library's `flx` artwork. The Street
participants use their own registered illustrations. Mapsky and Bowline use their approved cast
sheets. Pablo's badge is a render of the game's fictional host. Selecting 600 artwork as a player
avatar changes the local player's profile and does not rename any cast member.

The Wednesday benches use the six original 600 full-body illustrations. A named world actor
uses their own foot-anchored illustration while its model loads, and keeps it if the model
request fails. The art is bundled in `apps/web/src/npc/cutouts/`. For a new speaking role,
register the identity, its body and its matching illustration together.
`tools/assets/concept_cutouts.py` cuts such an illustration from an approved A-pose concept on
white (`assets-incoming/2d`, batch 1c style): Zé Espetada, the barbecue chef, as `ze.webp`
from `b3-ze-apose-v2.png` (approved by Felix on 2026-12-01). His sheet is reference only.

Keep dialogue and approval markers in their original story files. Give fictional portrayals
their own recurring design when a real likeness is pending. The simulated photo receipts and
relay belong to the game.

## The field ledger

SECsim's screens are instruments carried through Funchal. Use dark basalt for the case,
warm paper for the information and copper for etched edges. In a phone icon, keep the
identifying object clear at 32 pixels. The map folds, the paddle strikes and the radio receives.
Use orange for the player's current choice and phosphor green for live network activity.
Keep Nostr violet with Nostr content.

Express the Austrian economics influence through choices the player can see. The bank receipt
shows the amount, each fee and the total in one aligned column. A stock of antennas can run
out. A working link changes which places receive traffic. Make those differences visible
using the simulated quantities. Keep character dialogue and authored prices in their source files.

Build motion around an event. A stroke follows contact, a receipt feeds out once, and the
mesh receiver clocks the prefix of the message it just received. Keep a readable resting
state, and respect reduced motion for interface transitions. Keep portrait crops specific to
the original face, mask or chassis. The crop recipe lives in tools/assets/participant_portraits.py.
