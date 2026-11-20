# World pipeline: terrain, city, harbour, assets

State 2026-11-20. Proposal from the chat session, not implemented.

## Target picture

Real terrain plus a procedural city in Funchal style plus 21 handbuilt mission places.
"Similar and good, not the same."

## Layers

| Layer | Area | Origin | Effort |
| --- | --- | --- | --- |
| Terrain | Whole island | Elevation model, materials per climate zone | Automatic |
| City and villages | Funchal and all towns | Footprints and roads from Overture/OSM, facade kit | Kit once, then automatic |
| Mission places | 21 places | Blender, exported as glTF | One by one |

## Terrain

- Available: `data/madeira_height.png`, about 62 m grid. Enough for distant views and lines of sight, not for quay walls.
- Better: use the terrDVM `terrain-engine` and fetch finer tiles for Funchal.
- Open official model: "Modelo Digital do Terreno da Ilha da Madeira" on dados.gov.pt, CC BY 4.0. Resolution not checked.
- Seabed: no usable open bathymetry found; it is shaped from the distance to the coast.
- Zone choice per point from altitude, aspect, slope, distance to the coast, east-west position and valley lines. Rules in `data/zones.json` (`altitude_bands`) and in the moodsheet "Overview".

## City

- Footprints: Overture Maps Buildings (ODbL). Height coverage for Funchal not checked.
- Missing heights: GlobalBuildingAtlas for testing only (CC BY-NC); for publishing, our own estimate.
- Facade kit: 30 to 40 parts. Rules per zone in `data/city-guide.json`.
- Fixed random seed per building for colour, storeys, details.

## Coast and harbour of Funchal

Feasible if the coastline comes from OSM instead of the elevation model.

- From data: coastline, moles, piers, quays, marina basins (as concrete bodies 3 to 5 m above the water), roads, promenade, footprints.
- Handmade: harbour mole with cruise pier, marina with jetties, the yellow fortress in the Old Town, cable car station, promenade, pirate ship berth.
- Props as a kit: bollards, boats, cranes, lanterns.
- Stay fake: seabed, facades, small beaches.

**Open:** the Overpass query failed in the cloud sandbox. Bbox for the harbour:
`32.630,-16.940,32.656,-16.890` (south, west, north, east). To query: `natural=coastline`,
`man_made~pier|breakwater|groyne|quay`, `leisure=marina`, `building`, `highway`, `natural=beach`.

## 3D assets: proposal for the first set

Felix wants 3D assets, not only palettes. Blender is connected via MCP; nothing was touched
there during the session.

1. Funchal facade kit: wall module, window with shutters, balcony, door, basalt plinth, hip roof.
2. Vegetation, two to three variants each: banana plant, palm, jacaranda, laurel, tree heath, eucalyptus, fern.
3. Vehicles: motorbike, boat, pirate ship.
4. Harbour props: bollard, lantern, jetty, quay wall segment.

Open questions for Felix: low-poly or detailed with textures? Where do `.blend` and glTF go?
Check the existing Blender→glTF pipeline in PalaceOfCulture (`packages/assets-pipeline`).

## Planned prototype (not built)

The idea was a single HTML page with Three.js:

- Island mesh from the height raster, colour texture from altitude, slope and dryness.
- Scale proposal 1:4 horizontal, height slightly exaggerated. Reason: at 1:1 crossing the island takes too long and a 62 m grid looks blurry up close. **Not agreed with Felix.**
- Modes: on foot, motorbike, boat, pirate ship with water cannon. Land/water switch is automatic.
- Houses and trees as instances, collision via a grid.
- 21 places as light pillars to discover, minimap.
- Mesh core: place nodes, connect only with line of sight over the height raster.
- Touch controls with a virtual joystick.

With the prior work in terrDVM and PalaceOfCulture this single-page approach is probably
outdated.
