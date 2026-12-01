# Model credits

| File | Source | License | Changes |
| --- | --- | --- | --- |
| `scooter.glb` | Meshy (meshy.ai) community model by "Alex" | CC0 1.0 (Meshy terms of use, section 3.3 (a)) | see note |

Note on `scooter.glb`, state 2026-11-20:

- Source: a 3D model from the Meshy community, creator "Alex". Section 3.3 (a) of the Meshy
  terms of use licenses customer output posted to the community, 3D models included, under
  CC0 1.0 (checked on meshy.ai/terms-of-use, 2026-11-20).
- Open: the model page URL is to be added by Felix. The generation prompt named a known scooter
  design: regenerate the model without the brand reference before any public release.
- Local trail (not committed, `assets-incoming/meshy/`, all dated 2026-11-20):
  `scooter-community-mint.glb` (download), `scooter-orange.glb` (recoloured),
  `scooter-orange-remesh.glb` (remeshed), `scooter-roller.glb` (Blender glTF export, byte
  identical to `scooter.glb`). The steps are read off the file names, they were not logged.
- At runtime `src/vehicles/model.ts` removes the wheel triangles of the file and draws its own
  round wheels, and cuts out the stand and the steering parts.

The decals on the scooter (Bitcoin sign, number plate "21M") are drawn at runtime in
`src/vehicles/logo.ts` and are not part of the file.

## Characters

Paths are below the asset base. `models/` files are in git; `assets/models/` files are pipeline
output, pinned by sha256 in `tools/assets/own.json` and installed with
`uv run python -m tools.assets.own --from <staging folders>` (not committed).

| File | Figure | Source | License | Changes |
| --- | --- | --- | --- | --- |
| `assets/models/roster/builder-wrap.glb` | Player figure "Builder" | Street-of-SEC avatar pipeline | own asset of the project owner | fabric face wrap, see note |
| `assets/models/roster/builder.glb` | source of `builder-wrap.glb` (old void face) | Street-of-SEC avatar pipeline | own asset of the project owner | face repaired, see note |
| `models/gigi.glb` | NPC "Gigi" | Street-of-SEC avatar pipeline | own asset of the project owner | none |
| `assets/models/roster/gigi.glb` | Gigi in the intro close-ups | Street-of-SEC roster, game build (sha256 `4845f1f7…`) | own asset of the project owner | simplified to about 26k triangles, textures kept at 1024 px |
| `assets/models/roster/brainorb.glb` | Flatmate "BrainOrb", Old Town flat | Street-of-SEC roster, game build (`naped_snow/local-models/blossom`, sha256 `9bf562a6…`) | own asset of the project owner | none; unrigged body, floats and bobs at runtime |
| `assets/models/roster/franchovy.glb` | Flatmate "Franchovy", Old Town flat | Street-of-SEC roster, game build (sha256 `93db9863…`) | own asset of the project owner | none |
| `assets/models/roster/bitblitboi.glb` | Flatmate "BitBlitBoi", harbour flat | Street-of-SEC roster, game build (sha256 `f5b7c39d…`) | own asset of the project owner | none |
| `assets/models/roster/shadrach.glb` | Flatmate "Shadrach", harbour flat | Street-of-SEC roster, game build (sha256 `1122c9e8…`) | own asset of the project owner | none |
| `assets/models/story/{avo,bowline,graca,mapsky,maxi,rudi,senhor-to,sicher}.glb` | Invented story figures Avó, Bowline, Graça, Mapsky, Maxi, Rudi Ransom, Senhor Tó, Sicher | Meshy image-to-3D and auto-rig from ChatGPT concepts (2026-12-01) | own asset of the project owner | idle added, normals re-smoothed, 1024 px WebP, meshopt; see `docs/ASSETS.md` |
| `assets/models/story/racoodni.glb` | Invented raccoon "Racoodni" | Meshy image-to-3D from a ChatGPT concept (2026-12-01) | own asset of the project owner | static, scaled to 0.47 m; see `docs/ASSETS.md` |

The roster figures are the project owner's own assets from the Street-of-SEC avatar pipeline. Gigi,
BrainOrb, Franchovy, BitBlitBoi and Shadrach are registered there (opt-in). The four flatmate
files are copied byte for byte from the roster game builds listed in
`naped_snow/local-models/game-models.json`. The lines the NPCs speak in the game are
placeholders, not quotes. The story figures are invented characters with no likeness of a real
person.

Note on `builder.glb`, state 2026-11-21: `tools/blender/char_fix_builder.py` repaired the face
of the original file (sha256 `28a316a8…`, same bytes as
`PalaceOfCulture/apps/web/public/avatar/imported/builder.glb`). It deletes the shattered Meshy
face inside the hood and two slivers beside the cheeks, smooths the hood rim and the collar,
fills the collar with a fabric tube, replaces the flat face disc with a void that fills the
hood (`Builder_HoodVoid`), lays the eyes onto it (`Builder_Glow_L/R`) and raises their glow
from 8 to 12 (eye strength 12: Felix has not chosen between the variants yet). Skeleton, clips
and texture are unchanged.

Note on `builder-wrap.glb`, state 2026-11-27: the player figure's face, chosen by Felix (round
19b). `tools/blender/char_builder_wrap.py` reads `builder.glb` (above, unchanged) and pulls the
hood fabric over the face as a wrap: a lower part over nose, mouth and throat, a brow band, and
one slit where only the eyes glow. The wrap's texture is the mean hood colour, so a body tint
recolours it with the hood. The old fabric neck tube goes, the collar and hood rim are smoothed.
Skeleton, clips, eyes and the body texture are unchanged; meshopt by `asset_meshopt.mjs --file`.

Pablo, host of the cohort, has no opt-in yet. His figure is an invented cast figure
with no likeness of the person. The bundled `models/story/pablo.glb` dresses the CC0 cast source
with an original apron, scarf, paddle and service towel made by `tools/assets/pablo_host.py`.
The in-game portrait was rendered from this dressed model.

## Intro

| File | Source | License | Changes |
| --- | --- | --- | --- |
| `cinematic/office-chair.glb` | Meshy community model "Office Chair" by "brute83302" (meshy.ai/de/posts/0197dc7a-02cf-75c8-bff7-76e784fe5561) | CC0 1.0 (shown on the page, Meshy terms of use section 3.3 (a)) | scaled to 1.0 m, decimated to 1781 triangles, 512 px JPEG texture (Blender 5.1) |

The licence was read from the download manifest (`assets-incoming/meshy-community/manifest.json`),
not checked again on the page.

Since round 20 (2026-11-26) the office builds its chairs in code (`office/chair.ts`); this file is
no longer loaded by the intro.

## Cast (`assets/models/cast/`)

Rigged figures of the cast register `src/npc/cast.ts`: 24 game joints, clips idle, walk, run,
sit and talk, one texture atlas as WebP, meshopt. Every figure is invented. None is modelled on
a real person. Pablo uses the fictional host design described above.

| File | Figure | Used as |
| --- | --- | --- |
| `assets/models/cast/cohort-flat/pablo.glb` | Pablo, invented cowork host | Rigged source for the bundled cowork host |
| `assets/models/cast/workers-locals/office_suit.glb` | grey suit, glasses | intro meeting-room manager (s05) |
| `assets/models/cast/workers-locals/office_shirt.glb` | light blue shirt | intro desk worker, passer-by |
| `assets/models/cast/workers-locals/office_blouse.glb` | striped blouse | intro desk worker |
| `assets/models/cast/workers-locals/office_cardigan.glb` | knit-ribbed jacket | intro desk worker |
| `assets/models/cast/workers-locals/office_blazer.glb` | blazer suit | intro desk worker, passer-by |
| `assets/models/cast/workers-locals/office_knit.glb` | grey knit pullover | intro desk worker |
| `assets/models/cast/workers-locals/office_bun.glb` | grey knit pullover, hair in a bun | intro desk worker |
| `assets/models/cast/workers-locals/fisherman.glb` | fisherman, cap, grey beard | passer-by |
| `assets/models/cast/workers-locals/market_woman.glb` | Madeiran striped skirt | passer-by |
| `assets/models/cast/workers-locals/elder_black.glb` | elderly lady in black | passer-by |
| `assets/models/cast/workers-locals/tourist.glb` | tourist, straw hat | passer-by |
| `assets/models/cast/workers-locals/waiter.glb` | waiter, white jacket | passer-by |
| `assets/models/cast/workers-locals/jogger.glb` | jogger | passer-by |
| `assets/models/cast/workers-locals/office_scarf.glb` | grey shirt | intro scarf colleague (s05b), round 20 |
| `assets/models/cast/passengers/pax_neighbour.glb` | open orange jacket, glasses; invented alumnus | intro cabin neighbour, round 20 |
| `assets/models/cast/passengers/pax_traveller.glb` | yellow dress, bob | intro cabin passenger |
| `assets/models/cast/passengers/pax_dad.glb` | polo shirt | intro cabin passenger |
| `assets/models/cast/passengers/pax_student.glb` | purple T-shirt, red ponytail, glasses | intro cabin passenger |
| `assets/models/cast/passengers/pax_grandpa.glb` | older man, cream sweater, cap | intro cabin passenger |
| `assets/models/cast/lod/*.glb` (18) | light builds (about 2.4k to 3.9k triangles, 1024 px) of the passengers, six locals and seven office workers | cabin seats close to a camera, office desks, airport bystanders |
| `assets/models/cast/lod2/*.glb` (11) | lighter builds (about 1.2k to 2k triangles, 1024 px) of four passengers, six locals and `office_blouse` | cabin front rows a few metres from a camera, airport bystanders |

Licence: CC0 1.0 for every part. Sources, state 2026-11-22:

- Bodies (proxies `male1591`, `female1605`), skins, eyes, brows, lashes, hair, suits, shoes:
  MakeHuman system assets
  (static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html). The licence
  page (static.makehumancommunity.org/about/license.html) says "All core assets are shared
  under Creative Commons, CC0"; the pack manifest lists CC0 for each asset used.
- Community clothes, each listed as CC0 on its pack page
  (static.makehumancommunity.org/assets/assetpacks/<pack>.html) and in the pack manifest:
  shirts01 (`toigo_fisherman_sweater`, `toigo_basic_tucked_t-shirt`,
  `namuhekam_male_polo_shirt`), pants01 (`toigo_wool_pants`), skirts01
  (`toigo_long_full_skirt`), dress01 (`toigo_shift_dress`), suits01 (`toigo_female_suit`,
  `toigo_suit_with_dinner_jacket`), shoes01 (`toigo_ballet_flats`, `toigo_ankle_boots_male`),
  hats01 (`jujube_newsboy_cap`), hair01 (`rehmanpolanski_hair_bun_brown`), glasses01
  (`kwnet_at_optical_glasses`), bodyparts05 (`rehmanpolanski_beard_viking`), and the alternative
  textures `toigo_male_elegant_suit_gray`, `toigo_male_casual_suit_01_teal_shirt_with_black_jeans`
  (system_clothes_materials01).
- Note: the file headers of some of these assets (cap, glasses, hair bun, two alternative
  textures, the .obj of the beard) carry the MakeClothes default line "license AGPL3", while
  pack page and manifest say CC0. Read as tool boilerplate; open for the project owner.
- Clips: retargeted from the Quaternius Universal Animation Library, Standard
  (quaternius.com/packs/universalanimationlibrary.html, "CC0 License"; License.txt in the zip).
  quaternius.com/license.html shows a newer "Quaternius Asset License v1.0" that forbids
  redistributing the assets as assets; use in a game is allowed under both.
- Built with MPFB 2.0.18 (GPL-3.0-or-later, a tool only, not shipped) by
  `tools/blender/char_cohort_flat.py` and `tools/blender/char_workers_locals.py`; clips tuned
  by `tools/blender/char_clip_tune.py` (walk upright, a shorter jog with less flight, desk
  typing at keyboard height); packed by `tools/blender/char_pack.py`.
- Changes: skeleton reduced to the 24 game joints; garments recoloured, logos painted over,
  stripes (Madeiran skirt) and straw painted; body and garment faces under other garments
  removed; accessories modelled in Blender (hoodie hood, cords and pocket, headphones, paint
  splashes, lanyard with a blank badge); one atlas per figure.

## Visiting cruise liner

Innerscene released [Cruise ship](https://www.innerscene.com/tools/library/3d-parts/cruise-ship-d142a65c)
under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
The Funchal adaptation fits the scheduled harbour berth. Both detail levels share five tiled
textures for the hull and passenger decks. The original download hash is in the model manifest.
