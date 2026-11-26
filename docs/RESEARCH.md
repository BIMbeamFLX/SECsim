# Research and sources

Retrieved on 2026-11-20. Re-check the licences yourself before publishing.

## Sovereign Engineering

- https://soveng.com/ (redirect from sovereignengineering.io): six weeks on Madeira, about 21 people, focus Bitcoin, Lightning, Nostr. Week arc: W1 Break the ice, W2–3 Go deep, W4 Break week, W5–6 Ship it. Friday Demo Day, running software without slides. The site gives no daily schedule.
- Cohorts announced for 2027 according to the site: "21 Days of FIPS" (Madeira, March), Summer Cohort (Madeira, July/August), Mountain Spring (South Tyrol, May), Mountain Autumn (Italy, September).

## Avatars

- https://sec1.citadel-resources.com/lore.html: "Street of SEC", avatar registration for the cohort. Sign-in via NIP-07, one-time registration, changes via signed kind 4600 requests to a lore agent. 2D face first, 3D later. The character list loads by script and was not readable.
- https://join.citadel-resources.com/llms.txt: "Book of the Street", 31 characters with portrait, full-body image, model sheets and one 3D avatar each, files on Blossom addressed by SHA-256. Index: `blossom-index.json` on join.600.wtf.

## Map data and licences

| Source | Content | Licence | Assessment |
| --- | --- | --- | --- |
| Google Photorealistic 3D Tiles | Photorealistic meshes | Map Tiles API Policies: no prefetching, storing, extracting, no offline use | Live streaming with an API key only. Not as a foundation. Decision: do not use |
| Overture Maps Buildings | Footprints from OSM, Esri, Microsoft, Google; heights where available; OSM roof shapes | ODbL | Best open base for buildings |
| GlobalBuildingAtlas (TU Munich) | LoD1 with estimated height, 2.68 billion buildings | CC BY-NC 4.0 | Testing only; height error per continent 1.5–8.9 m |
| OpenStreetMap | Coastline, moles, roads, footprints | ODbL | For harbour and roads |
| Modelo Digital do Terreno da Ilha da Madeira (dados.gov.pt) | Terrain model | CC BY 4.0 | Resolution not checked |
| SRTM via AWS Terrain Tiles | 1 arc second | Open data | Used in `data/madeira_height.png` |
| Natural Earth 50 m land (naturalearthdata.com) | 21 land rings selected for an Atlantic window around Madeira (whole rings kept, so the extent reaches lon -31.3 to 180, lat -34.8 to 77.7) | Public domain (Natural Earth terms; not CC0) | `data/ne_atlantic_land.geojson`, 178 kB, from felix-bot PR #2; version not recorded, for the stage 4 ocean map |
| Orthophotos 1:2000 RAM 2018/2019 (SNIG) | Aerial images | Only a view service found, terms unclear | Check |

Links:

- https://developers.google.com/maps/documentation/tile/policies
- https://docs.overturemaps.org/guides/buildings
- https://essd.copernicus.org/articles/17/6647/2025/ and https://github.com/zhu-xlab/GlobalBuildingAtlas
- https://dados.gov.pt/en/datasets/modelo-digital-do-terreno-mdt-da-ilha-da-madeira/
- https://snig.dgterritorio.gov.pt/rndg/srv/api/records/bca7e2e5-3ffd-4f80-a7ca-65c358d597c4

No finished open 3D city model of Funchal (CityGML, LoD2) was found.

## Vegetation and climate

Vegetation belts by altitude (source: madeirabirds.com, matches the vegetation series of Capelo et al. used by the IFCN):

| Belt | South | North |
| --- | --- | --- |
| Zambujal (Madeira wild olive) | 0–300 m | 0–100 m |
| Barbusano laurel forest | 300–800 m | 100–400 m |
| Til laurel forest | 800–1450 m | 400–1400 m |
| Tree heath | above | above |

- Cloud cover between 800 and 1600 m on more than 200 days a year (Prada et al., fog precipitation in Madeira's forests).
- Middle altitudes: plantations of maritime pine and eucalyptus; invasive acacias, kahili ginger, pittosporum (WWF ecoregion "Madeira evergreen forests").
- Geology: mostly basalt; pyroclastics with basalt dykes at Ponta de São Lourenço (Wikipedia, Geology of Madeira; Ponta de São Lourenço).
- Soils: leptosols, cambisols, andosols.

Links:

- https://www.madeirabirds.com/madeiras_flora_madeira_island
- http://ifcn.madeira.gov.pt/en/biodiversidade/biodiversidade-flora/serie-de-vegetacao.html (retrieval aborted, not evaluated)
- https://www.researchgate.net/publication/257018904
- https://ecoregions.worldwildlife.org/ecoregions/pa0425

## What does not come from sources

The split into exactly 21 zones, all colour values, the plant lists per zone, scatter values
and the building rules for city and village are proposals from general knowledge. They must be
checked against reference photos. The image search returned reference images for 16 of 21
zones; they stayed in the chat and were not saved.
