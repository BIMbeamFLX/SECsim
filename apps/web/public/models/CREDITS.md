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

| File | Figure | Source | License | Changes |
| --- | --- | --- | --- | --- |
| `builder.glb` | Player figure "Builder" | Street-of-SEC avatar pipeline | own asset of the project owner | none |
| `gigi.glb` | NPC "Gigi" | Street-of-SEC avatar pipeline | own asset of the project owner | none |
| `builder.glb` | NPC "Pablo" (stand-in) | same file as the player figure | own asset of the project owner | recoloured at runtime (`src/npc/data.ts`) |
| `brainorb.glb` | Flatmate "BrainOrb" | Street-of-SEC roster, game build (`naped_snow/local-models/blossom`, sha256 `9bf562a6…`) | own asset of the project owner | none; unrigged body, floats and bobs at runtime |
| `franchovy.glb` | Flatmate "Franchovy" | Street-of-SEC roster, game build (`naped_snow/local-models/blossom`, sha256 `93db9863…`) | own asset of the project owner | none |

All figures are the project owner's own assets from the Street-of-SEC avatar pipeline. Gigi,
BrainOrb and Franchovy are registered there (opt-in). The two flatmate files are copied byte for
byte from the roster game builds listed in `naped_snow/local-models/game-models.json`. The lines the
NPC speaks in the game are placeholders, not quotes.

Pablo, host of the cohort, has no opt-in yet. His figure is the faceless Builder file with a
sand jacket and pale blue eyes, with no likeness of the person. Replace it once he opts in.

## Intro

| File | Source | License | Changes |
| --- | --- | --- | --- |
| `cinematic/office-chair.glb` | Meshy community model "Office Chair" by "brute83302" (meshy.ai/de/posts/0197dc7a-02cf-75c8-bff7-76e784fe5561) | CC0 1.0 (shown on the page, Meshy terms of use section 3.3 (a)) | scaled to 1.0 m, decimated to 1781 triangles, 512 px JPEG texture (Blender 5.1) |

The licence was read from the download manifest (`assets-incoming/meshy-community/manifest.json`),
not checked again on the page.
