# Funchal in motion

The [game capture](promenade-ride.webm) follows a scooter under the jacarandas, then cuts to São Tiago and the black sails of the carrack. The ship is also shown in a [still from the water](carrack.jpg).

## Art direction

Keep the silhouette readable from the opposite quay. The black sails and orange Bitcoin mark identify the crew. Yellow stone and dark basalt identify São Tiago. The violet in the street comes from flowering trees. Give these cues time on screen. Wind moves along the crowns, and ripples break up the silhouettes reflected in the harbour.

On the broad avenues, a 36 cm basalt wave follows the limestone pavement. It follows the road around bends and catches less glare than the surrounding pale stones. [Avenida do Mar from the same camera, before and after](avenida-calcada.jpg).

## Ride measurements

Chrome on Windows, production build, HUD enabled, 1920 × 1080 viewport. Each route has four seconds to settle, followed by twelve seconds of scooter input. FPS is measured from animation frame intervals. The 95th percentile includes slow frames during travel. The separate video capture is encoded at up to 30 FPS.

| GPU and setting | Route | Travel (m) | Average FPS | p95 (ms) | End scene scale | Attempts |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| RTX 4080 Laptop · High | promenade | 142 | 98.9 | 16.6 | 100% | 1 |
| RTX 4080 Laptop · High | centre | 62 | 115.9 | 12.5 | 100% | 1 |
| RTX 4080 Laptop · High | evening | 126 | 112.6 | 12.5 | 100% | 1 |
| Intel UHD · Auto | promenade | 142 | 58.0 | 20.9 | 58% | 1 |
| Intel UHD · Auto | centre | 86 | 66.2 | 20.8 | 53% | 1 |
| Intel UHD · Auto | evening | 147 | 60.0 | 20.9 | 58% | 1 |

Scene scale is the final linear resolution relative to the viewport. Auto can change it during a ride. For a repeat measurement, serve the production build locally and run:

```sh
uv run tools/measure_rides.py http://127.0.0.1:4173 --prefer-discrete --quality high
uv run tools/measure_rides.py http://127.0.0.1:4173 --quality auto
```

## Integrated GPU follow-up

Auto now tracks the 80th percentile of recent frame times on integrated graphics. On a repeat run with the paving enabled, the promenade averaged 60.3 FPS, the centre 61.2 and the evening route 62.3. Their p95 frame times were 20.8, 20.8 and 16.9 ms respectively. All three completed on the first attempt. The city still has frames outside the 16.7 ms budget.

A ten-second camera pan from the carrack's stern across the waterfront also exercised the harbour lights. At 20:00 and 23:15 the RTX 4080 Laptop averaged 104.5 and 107.3 FPS on High at native 1080p (p95 of 12.6 and 12.5 ms). Intel UHD in Auto averaged 62.2 and 61.4 FPS (p95 of 20.8 and 16.9 ms). The camera began at world position (480.83, 10.74, 1333.81) and turned through 1.5 radians with a 70° field of view.

## After dark

From the water, amber skyglow marks the cathedral quarter and falls away toward the Atlantic. On Medium and High, nearby quay lamps cast broken trails on the waves. The carrack's reflected hull masks lamps behind it. [Waterfront before and after, from two viewpoints](quay-lights.jpg).

With the revised lighting, the same 20:00 and 23:15 pans averaged 100.2 and 103.0 FPS on the RTX (p95 12.6 ms for both). Intel UHD in Auto used Low, with skyglow and distant hillside lights, and averaged 62.8 and 63.0 FPS (p95 16.9 and 16.8 ms). A separate same-camera check verified that hiding the HUD removes the coworking objective beam and restoring it brings the beam and label back.

## Intro ship reveal

The camera cuts from the passenger's spyglass to a slow move alongside the carrack. Both orange sail marks read against the sky, with Funchal behind the hull. [Compare the quay-side and water-side shots](intro-carrack.jpg).

A Chrome playthrough at 1920 × 1080 on Intel UHD (Auto) traversed 52 shots with the minigames, handed control to the player and covered 14.8 metres by scooter. No placeholders or page errors were reported. The live ship averaged 66.8 FPS (p95 16.8 ms) and the following cabin shot averaged 142.7 FPS (p95 12.5 ms). The preceding spyglass view averaged 47.2 FPS (p95 33.5 ms). These timings include screenshot capture.

## Coast pass framing

The boat now watches the approach from one kilometre offshore of the flight path. The camera pans with the aircraft, leaving the ridge and the circular ship inset below it. [Compare the same line of dialogue](coast-pass.jpg).

In fresh Chrome sessions at 1080p, starting two seconds before the shot, the earlier Intel UHD Auto view averaged 57.1 FPS (p95 29.3 ms). The revised pass averaged 66.8 and 65.7 FPS (p95 20.8 and 20.9 ms). The following ship shot averaged 58.7 and 57.4 FPS, compared with 65.0 before. RTX 4080 Laptop on High averaged 134.9 FPS for the pass and 93.4 for the ship. Cold cut spikes remain on both GPUs. These targeted runs cover the cut and the return to the cabin.

## Harbour draw costs

The ship angle submitted about 198,000 building triangles. The facade selector now finds the continuous arc of visible wall directions at each corner of a city block. Against the previous selector, 32,768 camera positions around a test block produced identical masks. Twelve sweeps took 34–37 ms instead of 428–434 ms in Node on this machine.

The distant scooter body in the same view submitted 2,379 triangles in place of 12,038. A runtime check moved the detail selector back to close range and verified the full index and shared UVs. The wheels, steering and rider have separate geometry.

Two repeat Chrome runs at 1080p on Intel UHD Auto averaged 57.3 and 57.8 FPS on the ship (p95 20.9 ms in both). The preceding pass averaged 70.1 and 65.1 FPS. The reduced geometry and CPU cost are measurable; the ship frame time still exceeds the 16.7 ms budget.

## Pirate berth at water level

On Low, the coarser terrain grid cut across the quay behind the carrack. At five sample pixels the first ray hit was the bank, ahead of the stone face. Building shore tiles from the full height samples put masonry or pier rock first at all five points. The quay uses laid basalt with a darker tidal band. [Ship reveal before and after](quay-contour.jpg) and [water-level view in free play](quay-waterline.jpg).

One Intel UHD Auto run at 1080p averaged 60.1 FPS on the revised ship reveal (p95 20.9 ms). The earlier geometry-only trial averaged 57.9 FPS with the same p95. Both figures describe a short shot with variable frame times.

## Rua de Santa Maria

The sardine door already marked the street. The green boards over the neighbouring shop windows used to show random bars. Traditional shop frontages now carry one enamel sign with a Portuguese trade label. The four designs share the facade material and the lettering fades when its strokes become too small to resolve. [Pedestrian-height game capture beside the sardine door](rua-santa-maria.jpg).

A six-second, 12-metre camera move along the street started at (1140, 20.05, 983.5) at 15:00 with a 62° lens. At 1920 × 1080 in Chrome, Intel UHD Auto averaged 66.5 FPS (p95 16.8 ms) and RTX 4080 Laptop High averaged 144.4 FPS (p95 8.4 ms). Both runs completed without page or shader errors.

## Cafe parking on pedestrian streets

At the sardine door the crowd lane crossed a row of front-in scooters. Scooters on pedestrian ways now park lengthwise on the cafe side, outside the mapped walking width. The existing footprint and grade checks still reject unsuitable spaces. The same placement supplies the rendered scooters and their colliders. [Same pedestrian-height view before and after](cafe-parking.jpg).

Three captures 1.8 seconds apart followed a walker coming past the red scooter. A repeat of the 12-metre camera move averaged 64.7 FPS on Intel UHD Auto at 1080p (p95 16.8 ms). A placement regression test checks both the heading and the inner edge of the scooter footprint on a five-metre pedestrian street.

## Phone and instruction overlays

Chrome at 1080p on Intel UHD Auto submitted 236 Three.js render calls during a two-second pause behind the phone. The first intro minigame instruction card submitted 156 during the same interval. After retaining the paused canvas, both intervals registered zero render calls. This counts calls to WebGLRenderer.render, including post-processing passes. It does not measure active-play FPS or power consumption.

Escape opened and closed the phone. During the instruction card the film clock stayed fixed while the diagram advanced. Resizing the viewport with either overlay open redrew the background. Enter dismissed the card, the film clock advanced and the renderer resumed.

## Harbour shadows at the carrack

At 15:00 in freeplay, the camera stood at (481, 6, 1392) facing (468, 11, 1339) with a 46° lens. Chrome on Intel UHD used a 1920 × 1080 viewport, Low quality and a fixed 0.6 render scale. The runtime probe alternated three-second samples with normal shadow updates and with the current sun shadow map held. The ship, water and people continued animating.

| Sun shadow updates | First sample FPS / p95 | Second sample FPS / p95 |
| --- | --- | --- |
| Normal | 56.8 / 20.9 ms | 59.1 / 20.8 ms |
| Held | 59.5 / 20.8 ms | 60.9 / 16.9 ms |

Holding the map leaves moving casters with stale shadows and still missed the frame budget in one sample. The game keeps the moving shadows. A separate layer isolation at the same camera reached 68.1 FPS (p95 16.8 ms) with terrain hidden. A draw trace also identified the terrain batch as the largest camera geometry submission by nominal geometry count. That count precedes per-object batch culling and does not measure GPU time. The next comparison should vary terrain LOD while keeping the coastline and ship in frame.

## Terrain budget from the harbour

With the same camera, viewport and fixed render scale as the shadow test, a browser-only override set the Low terrain triangle budget before world loading. Each row contains three successive three-second samples from one load.

| Budget | Average FPS per sample | p95 frame time (ms) |
| --- | --- | --- |
| 230,000 (shipped) | 57.8 / 58.8 / 59.3 | 20.9 / 20.9 / 20.8 |
| 90,000 | 58.1 / 60.5 / 60.9 | 20.9 / 16.8 / 16.9 |
| 18,000 | 57.2 / 60.0 / 60.4 | 20.9 / 20.7 / 16.8 |

In samples with 338 draw calls, frame totals were about 588,192 triangles at both higher budgets and 571,187 at the lowest. The gross hillside outline and harbour landmarks look similar in the [paired crops, shipped above and 18,000 below](harbour-lod.jpg). Lowering the global budget did not consistently bring frame time within 16.7 ms here. The shipped terrain setting stays in place.

## Black sailcloth

The carrack's two painted square sails now pick up broad folds across the dark panels. The material uses ship-local vertex positions on both model levels. Orange lettering follows the same pattern at lower contrast. The change uses the existing mesh and material pass. [Fixed-camera comparison at the harbour, earlier cloth on the left](carrack-cloth.jpg).

In Chrome at 1920 × 1080 on Intel UHD Auto, the intro played through the spyglass, the live ship reveal and the following shot without page or shader errors. The live ship segment averaged 58.0 FPS across 238 frames, with p95 at 20.9 ms.

## Reusing settled terrain visibility

A fixed camera used to choose terrain levels and cull all tiles again on every update. The layer now reuses the previous result once both the selected levels and the distance scale converge. A changed camera pose, projection or drawing height makes the next update solve again.

At the fixed harbour camera on Intel UHD, timing the terrain layer's update method in Chrome gave 124.2 ms total across 433 updates before the change and 1.4 ms across 438 afterwards. This measures CPU time in that method. Whole-frame p95 remained 20.8–20.9 ms. A follow-up moved the camera into the street and changed the viewport from 1920 × 1080 to 720 × 800. The solver ran again at both transitions and the visible terrain counts changed from 33,037 to 34,213 to 26,860 triangles. The browser reported no page or shader errors.

## Harbour post-processing and depth resolve

Low renders the scene with two MSAA samples. Its final colour grade and sharpening pass reads colour only. The scene target now resolves depth only for a following ambient occlusion pass. Depth testing and colour multisampling remain enabled.

At the fixed 1080p harbour camera and 0.6 scene scale on Intel UHD, two three-second samples averaged 57.6 and 59.0 FPS before the change (p95 20.9 and 20.8 ms). Afterwards both averaged 62.7 FPS (p95 16.9 and 16.8 ms). A WebGL probe counted 435 blits carrying depth before the change. Afterwards all 469 blits carried colour only. The mean absolute pixel difference in a 1500 × 570 crop of the sails, rigging and skyline was under 0.04 of 255 per colour channel across the two captures.

On RTX High at the same scale, the probe counted 1,029 blits carrying depth, as required by the ambient occlusion pass. Both tiers ran without page or shader errors. A separate Intel trial disabling MSAA altogether reached 65.7–65.9 FPS at 0.6, but the diagonal ropes broke into steps. The game retains edge smoothing.

The moving intro check on Intel UHD Auto played from the spyglass through the ship and into the next shot. The live ship portion still averaged 58.0 FPS across 238 frames (p95 20.9 ms).

## Distant cast in the ship reveal

A draw trace of the moving harbour cut showed BitBlitBoi and Shadrach each drawing more than ten thousand triangles, including in the shadow pass. Avatars now have another index-only level for figures under about 20 pixels tall, with hysteresis. It shares the original vertex attributes, rig, texture coordinates and material.

In Chrome the close, middle and distant triangle counts were 30,705 / 12,082 / 2,996 for BitBlitBoi and 30,665 / 10,257 / 2,548 for Shadrach. Both recovered their full counts when selected for close-up. Together the distant models save 16,795 triangles per pass over the middle models. The 1080p Intel UHD Auto intro test crossed from the spyglass through the live ship shot and into the cabin. The ship segment averaged 59.2 FPS with p95 at 20.9 ms, compared with 58.6 FPS and the same p95 in the preceding baseline run.

## Stern-quarter reveal

The approach stays at the scripted 17:30. The live cut now tracks from the seaward stern quarter, where the orange paint on the square sails faces the camera. The reflection falls across the foreground water and the lower viewpoint separates the canvas from the roofs. The timing of the spyglass, dialogue and return to the cabin is unchanged. [Frame from the moving intro shot](stern-reveal.jpg).

In the 1080p Intel UHD Auto run, the spyglass averaged 71.0 FPS and the live ship averaged 59.6 FPS over 245 frames (p95 20.8 ms). The next cabin shot played without page or shader errors.

A second run sampled the scene target on each draw. Auto entered the ship cut at 0.80 scale for 5 frames, spent 35 frames at 0.75, then drew 214 frames at 0.70. The last group averaged 63.1 FPS (p95 16.8 ms). The higher scale carried over from the preceding sky shot.

## Render scale on the sky-to-harbour cut

The auto controller now starts a fresh timing window on kilometre-scale jumps between rendered cinematic camera positions on integrated graphics. The new view starts at the lower of its current scale and 0.70. Ordinary pans keep their history. The controller can lower or raise the scale again as soon as it has measured the new view.

Two 1080p Intel UHD Auto runs crossed the spyglass, the stern-quarter reveal and the return to the cabin without page or shader errors. Both entered the live ship cut at 0.70. The first shot averaged about 61.3 FPS over 251 frames and later stepped up to 0.75. The second averaged about 63.0 FPS over 258 frames and stepped down to 0.65. Its first 23 frames at 0.70 averaged 54.1 FPS. The longest frames in the two ship shots were 50.0 and 54.1 ms. The cut now meets 60 FPS on average in these runs, with visible frame-time spikes still possible.

## Barreirinha bathing steps

The 43 treads now read as paired cut-basalt slabs. Their staggered joints and narrow bevels define the downhill edges, and the rougher stone faces show on the climb back. The changing gallery has a pale upper wall over a turquoise door band. The loungers have visible supports and their backrests meet the seats. [Pedestrian-height comparison, earlier on the left](barreirinha-baths.jpg).

The avatar started on Beco do Socorro by the fort at (1572.3, 1121.7), walked via Rua de Santa Maria and Largo do Socorro past the bar, turned seaward and descended to the platform at (1677.0, 1147.8). The browser test used normal forward input and steering after the initial spawn. The avatar reached all ten waypoints on foot and finished grounded at 2.21 m. No page or shader errors were reported.

A separate ten-second descent under normal movement at 1080p on Intel UHD Auto averaged 77.3 FPS, with p95 at 16.7 ms.

## Barreirinha Bar Café entrance

The previous poncha board showed bare wood from the Largo. Its lettering lay inside the board and faced inward. A folding board now has separate outward-facing chalk surfaces on the east and west. The café awning has a cream and ochre striped underside and a matching valance. Both changes reuse the existing material batches. [Street-level comparison, earlier on the left](barreirinha-cafe.jpg).

The board was checked from both approaches at 16:00. A separate 6.5-second walk using forward input along the frontage covered 25.7 m in the 1080p Intel UHD Auto run and averaged 67.9 FPS (p95 16.8 ms). The avatar finished grounded and the browser reported no shader or page errors.

## Socorro at dusk

Three mapped streets and paths at Largo do Socorro now use the pedestrian crown-clearance rule during vegetation placement. Upper branches can still shade the walk. At 18:48 the avatar walked all ten route waypoints from the fort approach to the bathing platform and finished grounded at 2.19 m. [Actual follow-camera view at the turn onto the Largo](socorro-dusk.jpg).

A separate 6.5-second walk beside the square at 1080p on Intel UHD Auto averaged 76.8 FPS, p95 16.7 ms. The camera can still pass behind a trunk when steering off the mapped route towards the corner facade. The frame-time sample covers the square only.

## Shop windows in the old town

The display sits 32 cm behind the glass in the existing facade shader. Merchandise follows the painted sign. Cafés and bars have bottle silhouettes, bakeries have loaves, and art shops have a framed work. The display uses no extra meshes or texture reads. [Same café and camera at 18:48, before on the left](cafe-display.jpg).

The café rendered without page or shader errors on Auto and High. A separate 6.5-second walk by the square at 1080p on Intel UHD Auto averaged 77.7 FPS, p95 16.7 ms.

## First animated pedestrian on the fort walk

At 18:48, 450 ms after spawning by the fort, hold forward and follow the ten waypoints through Largo do Socorro to the baths. Frame intervals were recorded continuously in Chrome at 1080p, Intel UHD Auto. The capture ended with the player grounded on the bathing platform. No screenshots were taken during timing.

| Full walk | Frames | Mean FPS | p95 | p99 | Longest frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before crowd warm-up | 2,691 | 65.3 | 20.6 ms | 20.9 ms | 195.8 ms |
| With one pooled pedestrian prepared during loading | 2,766 | 67.1 | 16.8 ms | 20.9 ms | 95.9 ms |

Both captures had two frames over 33.4 ms, all on the first leg. Separate WebGL traces of that leg found 112 ms waiting on the crowd-person program and 54 ms on a skinned shadow program before the change. With the pooled figure prepared, only the shadow program exceeded the 5 ms trace threshold (20 ms). A facade shader experiment did not improve the first-leg hitch and was discarded. These measurements cover the tested route and GPU.

### First pedestrian shadow

A pooled pedestrian now supplies the skinned depth material during loading. The warm-up uses the shadow pass's render target format and lights, with fog and environment omitted. Two independent first-leg WebGL captures saw no program-info read over 5 ms after movement began. The preceding capture had shown a 20 ms read for the skinned depth program.

The full dusk walk reached all ten waypoints, reporting 2,781 frames at 67.4 FPS, p95 16.8 ms and p99 20.9 ms. The longest frame was 66.6 ms (95.9 ms in the previous full walk). Two frames exceeded 33.4 ms, both in the first 125 ms. The approach to the bathing steps averaged 58.7 FPS in this run. No page or shader errors were reported.

## Street-detail culling at the bathing approach

At the east end of the café frontage (1676.4, 1106.1), four city-wide instance batches were still submitting 9,432 triangles of basalt props in the view towards the stairs. District bounds now exclude offscreen instances, and visible districts still share one draw per material/shape batch. At the same camera position the four draws disappeared. From the harbour, turning the camera from town to open sea reduced the six instance counts from [223, 45, 42, 17, 133, 133] to zero. Turning back restored all six counts.

The full 1080p Intel UHD Auto dusk walk reached the bathing platform, averaging 66.0 FPS with a 16.8 ms p95 and a 75 ms maximum. The approach segment averaged 60.8 FPS (58.7 in the preceding full walk). Separate short approach runs varied between 60.6 and 62.6 FPS before and after, so these runs establish a submission reduction rather than a consistent frame-rate gain. No page or shader errors were reported.

## Barreirinha carriageway

On the low tier the waterfront terrain kept its original 8 m height samples, while the road followed a 16 m grid. The paved ground cut through the carriageway in triangular patches. Road tiles at the waterline and beaches now use the same sampling as their terrain. A local fine grid is allocated when building the road tile. Bridge deck ownership still uses the original tile index. [Fixed-camera daytime comparison, earlier on the left](barreirinha-carriageway.jpg).

The dusk walk from the fort reached all ten waypoints and finished on the bathing platform. A separate 5.2-second walk along the repaired frontage on the final build covered 20.6 m, averaging 62.5 FPS at 1080p on Intel UHD Auto (p95 20.7 ms). No page or shader errors were reported.

## Basalt faces from the water

From sea level east of the baths, the steep bank beside the stair now shows broken, slanting seams and changes of tone from charcoal to weathered basalt. The terrain shader restricts these to steep, exposed coastal rock and fades the joints as the screen footprint grows. Distant pebble beaches now use their existing mean colour directly once individual stones are fully filtered out. Neither change adds triangles or texture reads. [Matched crops from the water, earlier above](barreirinha-lava.jpg).

A ten-second moving-camera pass at 16:00 on 1080p Intel UHD Auto averaged 63.8 FPS with a 16.8 ms p95. Auto finished at render scale 0.65. This measurement covers the offshore view only.

## São Tiago from the water

The central sea battery now uses the same ochre limewash as the upper terraces. A narrow basalt belt defines the parapet and the projecting ends retain their stone finish. The finish follows the contrast visible in the [Arquipélagos waterfront photograph](https://www.arquipelagos.pt/imagem/fortaleza-de-sao-tiago-jeronimo-jorge-1611-a-1614-e-outros-santa-maria-maior-funchal-ilha-da-madeira/). [Matched game-camera crops, earlier above](tiago-sea-battery.jpg).

The change reassigns 62 existing triangles, adding one material group on the curtain. A High-tier playtest registered the original 5,208 indices across the two groups and the lift descended from the upper terrace after an E press. A separate ten-second offshore camera pass at 1080p on Intel UHD Auto averaged 60.9 FPS with a 20.8 ms p95, ending at render scale 0.60. Neither run reported a page or shader error.

## Scooter handover to the apartment door

On the production build at b0b82e0, Chrome on Intel UHD completed the 822 m navigation route from the intro handover to the apartment. The intro was skipped at world-ready. The automatic driver used throttle and steering through the scooter controller, with the regular follow camera. The objective reached `at-door` after 109.9 s. The viewport was 1920 × 1080 and automatic quality finished on Low at render scale 0.70.

| Section | Mean FPS | p95 frame interval | p99 | Maximum |
| --- | ---: | ---: | ---: | ---: |
| Full route, 6,893 frames | 62.7 | 20.8 ms | 20.9 ms | 175 ms |
| First 100 m, 793 frames | 59.4 | 20.9 ms | 50.0 ms | 175 ms |

Fourteen of the twenty frame intervals above 25.01 ms fell in the first 100 m. In a separate instrumented departure, first-use WebGL program-log reads took 40–48 ms each in six shadow draws. The materials were MeshDepthMaterial variants for instanced harbour lights, buoys, harbour chunks, the parked taxi and a further mesh named Mesh_0. The existing precompileScene shadow warm-up explicitly selects skinned meshes with custom depth materials. The trace identifies six recurring stalls. The cause of the single 175 ms interval remains unverified. [Regular gameplay camera at the first 100 m](harbour-departure.jpg).

### Shadow programs at departure

The loading pass now compiles representative opaque shadow casters, including colour-instanced buoys and the parked taxi. In the instrumented repeat of the first 100 m, no WebGL program-log read exceeded 2 ms during the ride. The same probe previously found six shadow draws with 40–48 ms reads.

On the full 822 m ride with automatic quality, the first 100 m p99 dropped from 50 to 25 ms. The count of frames above 25.01 ms fell from 14 to 7 at departure and from 20 to 11 over the entire ride. The scooter reached the door in 110.8 seconds, averaging 62.1 FPS with a 20.8 ms p95. The largest interval was still 170.8 ms at the start (previously 175 ms). These are single runs per build and the ending render scales were 0.65 and 0.70 respectively.

## Apartment taxi silhouette

The parked rank and moving taxi share a tapered sedan body, rear lamps and a continuous blue waist stripe. The cabin has sloped front and rear glass and a divided side window. Each vehicle has 380 triangles (previously 280), within the existing 400-triangle budget. The two parked taxis still share one instanced mesh. [Apartment rank comparison, earlier on the left](taxi-silhouette.jpg).

An eight-second moving-camera pass around the apartment taxi at 16:00 averaged 62.4 FPS with a 20.8 ms p95 on Intel UHD Auto at a 1920 × 1080 viewport. The render scale ended at 0.70. No browser or shader errors were reported.

## Finding the apartment door

At the Old Town flat the location ring was centred 0.44 m from the parked taxi, while the physical entrance was nearly 9 m away. Place arrival now faces the physical door, the label follows that door and the separate ground circle is omitted when the entrance exists. The facade reserves its ground-floor bay for the door. The enamel plaque is over the lintel and the lamp is beside the jamb. [Matched street-level crops, earlier on the left](apartment-entrance.jpg).

From the usual apartment arrival point on the production build, holding W for 1.3 seconds covered 4.9 m and brought up “E enter Old Town flat” alongside the nearby NPC talk prompt. The player finished grounded. No browser or shader errors were reported.

## Franchovy’s table

Both visits now show the three place settings named in the station text. The first apartment includes the phone by the lamp and a shallow view of terracotta roofs through the sash. The daylight cutaways use a single 512 px directional shadow map when the view redraws. The furnishings stay within four instanced geometry batches. [Apartment overview, earlier on the left](apartment-cutaway.jpg).

The production playtest walked to the flat, entered with E, selected the room, inspected both stations and left the interior. Six consecutive walks between the stations recorded 609 intervals between room render calls over 4.90 seconds. The individual walks had p95 intervals between 12.5 and 14.5 ms. These measure movement in the cutaway, which renders on demand while the open world is paused.

## Skipping the airport set at the scooter handover

A 158.3 ms departure frame coincided with a 154.7 ms promise callback in the world loader after the intro had been skipped. The airport set was still fetching its separate bake and could build the patch before noticing disposal. Skipping now aborts those fetches, checks cancellation before mesh construction, and prevents a disposed set from starting a shader warm-up or fallback.

In the subsequent full 822 m handover-to-door drive the largest interval was 50 ms (previous full ride 170.8 ms). The route took 109.8 seconds and averaged 62.8 FPS, with a 20.7 ms p95 and 20.9 ms p99. The automatic Intel UHD tier ended at render scale 0.65 in both full rides. There were still 17 intervals above 25.01 ms, versus 11 previously. The result isolates the large handover stall; this pair of runs does not establish a reduction in the smaller hitches.

## Airport touchdown close-up

Shot s18 now exposes the piston and collar of each strut. The six wheels of each gear-equipped LOD share a 128 px face texture with recessed vents and a rim lip, projected onto the existing dished wheel geometry. The same wheel rotation drives the paint and the hub. [Runway camera comparison, earlier on the left](touchdown-wheels.jpg).

On Intel UHD Auto at a 1920 × 1080 viewport, a 2.21 s sample while s18 was playing recorded 228 animation-frame intervals (103.3 FPS mean, 12.6 ms p95, ending render scale 0.75). The airport set was present and the browser reported no shader or page errors.

## Apartment to cowork

The SEC ping-pong print on the inside of the gate cues the courtyard match from the scooter. It uses spare space in the existing landmark sign atlas and two triangles. [Pablo greeting the rider in the courtyard](cowork-pablo-arrival.jpg).

The 454 m ride reached Pablo in 64.2 s. On Intel UHD with automatic quality at a 1920 × 1080 viewport, the revised ride averaged 65.9 FPS (20.8 ms p95, 62.5 ms worst). The last section averaged 58.9 FPS. The baseline averaged 65.9 FPS (20.7 ms p95).

## Table tennis against Pablo

[The match lobby](pablo-match-lobby.jpg) carries the gate poster's print colours into the game. The two score cards mark the server and flip the scoring player's digit. In Chrome the score advanced during autoplay, and a second point with reduced motion updated without another flip. At 390 × 700 the difficulty card fit with 16 px margins. A 240-frame desktop rally sample at 1920 × 1080 averaged 63.9 FPS (20.8 ms p95).

## Approaching the carrack from the cowork

In free time, the scooter covered the 966 m route in 109.3 s. The two orange sails were visible across the marina at the parking spot. The rider dismounted and crossed the gangway on foot, reaching the deck at 3.55 m. Before the sail change the ride averaged 64.0 FPS on Intel UHD Auto, with 16.9 ms p95 and a 62.7 ms worst frame.

The two painted square sails now fill and ease on the harbour wind clock. Movement falls off toward the yard and side edges. [Five seconds from a fixed harbour camera](carrack-wind.webp). After the change, a separate three-second 1920 × 1080 harbour sample averaged 60.9 FPS with 20.8 ms p95 at automatic render scale 0.55. Chrome reported no page or shader errors.

## Daylight at the pirate berth

From the stern the concrete directly below the rail previously read as a single flat colour. The paving material now breaks it into 4.2 × 2.8 m pours with restrained tonal variation and filtered joints. It uses the existing pier, quay-cap and mole-crown surfaces. [From the quay looking back at the gangway](carrack-quay-paving.jpg).

In the ten-second daylight pan from the stern on Intel UHD Auto at 1920 × 1080, the earlier build averaged 63.3 FPS (16.8 ms p95) and the revised build 60.8 FPS (20.7 ms p95). Both ended at render scale 0.60. Chrome reported no shader or page errors.

## Moored boats during the stern pan

Across the same ten-second daylight pan on Intel UHD Auto, matrix-buffer version increments across the four boat fleets dropped from 2,356 to 39. Both runs began with 59 visible boats and ended with three. Each slot now retains its boat's transform, hull colour and swell inputs until another boat takes it. The shared wave clock still advances each frame. [Marina from the stern at the start of the pan](stern-marina-fleet.jpg).

The baseline averaged 62.6 FPS (16.8 ms p95, ending render scale 0.65). After slot reuse the run averaged 63.4 FPS (20.7 ms p95, ending scale 0.55). The buffer counts establish a reduction in redundant updates. The timings do not establish smoother frame delivery.

## Daylight stern pan at a fixed resolution

Chrome on Intel UHD, 1920 × 1080 viewport, Low, fixed scale 0.60, in-game hour 16. The camera at (480.83, 10.74, 1333.81) swept from −0.30 to +1.20 radians over six seconds with a 70° lens. The probe hid one scene group per sweep and restored it before the next. Group updates continued. These are whole-frame results and include changes in occlusion.

| Group hidden | Mean FPS | p95 ms |
| --- | ---: | ---: |
| None, first pass | 58.9 | 20.9 |
| Sea | 61.7 | 17.0 |
| Vegetation | 59.7 | 20.8 |
| Harbour | 69.2 | 16.8 |
| Terrain | 70.6 | 16.8 |
| None, last pass | 60.8 | 20.7 |

A terrain shader trial bypassed land-cover shading for seabed deeper than six metres when viewed from above. With all groups visible, its three sweeps averaged 58.9, 60.1 and 58.7 FPS. The control in the same build with the branch disabled averaged 61.6, 61.3 and 60.6 FPS. The trial was removed. The largest harbour mesh submissions at the start of the pan were concrete piers (7,202 triangles), motorboats (6,760) and the carrack (5,994).

## Geometry of the pier kerbs

In the daylight stern pan at fixed scale 0.60, trial pier grouping at 96 or 64 metres split the wooden structures into more draw calls and saved few concrete triangles. The original grouping stays in use. Joining consecutive straight, level kerb segments in the render mesh reduced the two visible concrete pier draws from 7,202 to 5,410 triangles. The walkable solids keep their terrain subdivisions. A regression test covers both the continuous rim of a level deck and an opening where its edge meets higher ground. [Same camera crop, earlier on the left](pier-kerbs.jpg).

Two six-second sweeps on Intel UHD Low averaged 60.4 and 60.6 FPS (p95 20.8 and 16.9 ms). The baseline with original geometry averaged 60.0 and 61.1 FPS. The reduction is in geometry cost; the frame-time results overlap.

## Passenger traffic at the harbour entrance

The water shader now draws a bow wave and broken propeller wash scaled to the moving visitor’s beam, length and speed. The effect fades as the visitor slows into its berth. The side windows are single exposed panes, bringing the ferry to 804 triangles and the liner to 1,392. [Inbound ferry with the carrack on the waterfront behind it](ferry-wake.jpg).

For the browser capture, both schedules were advanced to the approach by changing their offsets in the test response. A 4.5-second shot following the ferry on Intel UHD at 1920 × 1080, Low and fixed render scale 0.60, averaged 56.3 FPS with 20.9 ms p95. Chrome reported no page or shader errors. The schedule test exercises the wake for each visitor on approach, slowdown, stop and departure.

## Continuous harbour camera route

Chrome with ANGLE D3D11 on the RTX 4080 Laptop GPU, High, 1920 × 1080, device pixel ratio 1.
Each lap interpolated between five positions at 6.5 seconds per leg with a 48° lens.
The camera started at the harbour fort, passed the cruise berth, then turned towards São Tiago.
The in-game hour started at 15 and the test shifted the ship schedules to their berth intervals.

| Camera x, y, z | Look at x, y, z |
| --- | --- |
| −11, 7, 1672 | −30, 8, 1755 |
| 115, 12, 1570 | 220, 8, 1650 |
| 460, 16, 1470 | 455, 11, 1600 |
| 780, 11, 1485 | 790, 12, 1220 |
| 1350, 9, 1300 | 1520, 10, 1148 |

The sampler counted at most one completed world render per browser animation interval.
Each row contains three consecutive laps in one browser session. The last column covers
the range of p95 frame intervals across the four legs of all three laps.

| Configuration | Lap 1 FPS | Lap 2 FPS | Lap 3 FPS | Leg p95 range |
| --- | ---: | ---: | ---: | ---: |
| Original AO buffer, native | 51.9 | 55.0 | 55.0 | 29.3–49.9 ms |
| Original AO buffer, 75% render scale | 55.8 | 43.1 | 33.3 | 33.1–145.8 ms |
| Two-channel AO buffer, native, GPU timing enabled | 103.0 | 49.1 | 38.2 | 8.4–87.7 ms |

The half-resolution target stores occlusion and depth as two half floats. At 960 × 540 this
saves 2,073,600 bytes of colour attachment storage. The scene shader and depth-aware blend
retain their sampling patterns. Sampled GPU p95 for the main scene draw was 7.9, 8.8 and
9.7 ms in the three instrumented laps. That scope excludes post-processing and presentation.
Frame delivery varied considerably between laps, including at the lower resolution.
These measurements establish the storage saving; they do not isolate a frame-rate gain.

A separate allocation check observed a 960 × 540 RG16F texture and returned WebGL error
code zero. [Final view towards São Tiago](harbour-route-east.jpg).

## Rigid-body physics on the harbour route

A Chrome CPU profile of the 26-second route attributed 4.32 seconds of sampled main-thread
time to Rapier's soft-body topology reconciliation, including its children. Funchal had no
soft bodies. The physics wrapper now runs the same public simulation pipeline directly in
that case. A world containing a soft body uses Rapier's full step, which registers pieces
created by tearing. The regression test adds and removes a rope around two rigid-only steps.

At the harbour fort, both code paths ran in the same High-tier browser session with 14,996
colliders. The test alternated old/new/new/old, discarded the first 50 timings for each,
and timed only the physics step.

| Physics step | Samples | Mean | p95 |
| --- | ---: | ---: | ---: |
| Rapier world step | 701 | 1.86 ms | 2.20 ms |
| Rigid-only pipeline | 700 | 0.06 ms | 0.10 ms |

The matching camera route profile contained zero samples in topology reconciliation after
the change. The four segments averaged 136, 143, 113 and 101 FPS, respectively, with p95
frame intervals of 13.7, 7.1, 14.0 and 14.0 ms. Eight intervals exceeded 33 ms. Chrome used
the RTX 4080 Laptop GPU at native 1920 × 1080. The alternating physics measurement isolates
the CPU saving more reliably than the two separate camera runs.

The production-build scooter test drove 102 m on the promenade, 89 m through the centre and
141 m at dusk. The twelve-second rides averaged 47.6, 53.6 and 47.2 FPS with p95 browser
frame intervals of 27.8, 27.7 and 27.8 ms. At the ends of the rides the renderer reported
699–776 draw calls and 1.65–1.82 million triangles. [Evening ride](rigid-evening-ride.jpg).

## Delivery truck on the promenade

The nearest traffic detail level now carries a grille, windscreen wipers, fitted lights,
side rails, rear-door hardware and matching registration plates on the Kenney box truck.
The fittings share its indexed geometry and existing paint material. The two distant
levels keep their original geometry. Across the parked fleet the window swatch now picks
up a cool tint according to the angle of the reflected sky direction.

[Same parked truck before (left) and after (right), from both ends](promenade-delivery-truck.jpg).
Both captures used the High production build at 1920 × 1080 and game hour 15, with the truck
at (555.57, 14.54, 1119.17). The web test also checks that the front plate clears the outer
corners of the original bumper block.

On the RTX 4080 Laptop GPU the three twelve-second scooter runs at native 1080p High
averaged 79.6 FPS on the promenade, 95.9 through the centre and 60.7 at dusk. Their
p95 frame intervals were 20.8, 14.0 and 21.0 ms. The rides cover different distances
and include other traffic and scenery, so they do not isolate the cost of the truck.

## Fender line at the Forte do Ilhéu berth

Eight suspended rubber fenders follow 112 m of the working quay. The rendered sea faces
supply both the mounting height and the water-facing normal. In the first placement
the baked quay hid the rings because its waterline extends beyond the surveyed pier.
The fittings now share the floodlight mesh and material. The harbour-world test checks
the hardware against the quay faces built from the Funchal terrain.

A Chrome production-build camera pass moved 86 m west and 16 m south alongside the berth
over 12 seconds at game hour 15. After the first 1.5 seconds, 1,498 browser frame intervals
averaged 142.7 FPS with p95 of 7.1 ms (High, 1920 × 1080, RTX 4080 Laptop GPU).
The fixed water and overview poses averaged 140 and 144 FPS respectively.

[View along the berth](molhe-berth.jpg) · [January 2025 harbour photograph by Andrew Bone](https://commons.wikimedia.org/wiki/File:Forte_de_Nossa_Senhora_da_Concei%C3%A7%C3%A3o_visto_da_ba%C3%ADa_do_Funchal_(54288896586).jpg).

## High-tier shadow refresh during a scooter ride

The time-19 ride starts at (485.67, 1138.24). In the initial capture, 969 of
971 main-scene frames had a changed field of view as the rider accelerated.
An exact comparison of projection matrices requested an atlas refresh on almost every frame.
High now accepts small cumulative projection changes between scheduled redraws.
The two 4096-pixel cascades still refresh immediately on large camera or light changes.

Four 12-second runs alternated a forced refresh every frame with the production policy
in the same Chrome session, at 1920 × 1080 High on an RTX 4080 Laptop GPU.
The draw and triangle columns count shadow work per main-scene pass, including skipped updates.

| Run | Distance | Atlas updates/s | Shadow draws | Shadow triangles | FPS | Frame interval p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Every frame | 138 m | 81.4 | 273 | 899,014 | 81.1 | 20.9 ms |
| Paced | 102 m | 45.1 | 119 | 403,994 | 100.5 | 14.0 ms |
| Paced | 132 m | 44.8 | 141 | 480,284 | 85.0 | 20.9 ms |
| Every frame | 149 m | 80.8 | 266 | 889,479 | 80.6 | 20.9 ms |

Between redraws moving casters hold their last shadow pose. Other world geometry and the
camera continue rendering at display cadence. Traffic, distance travelled and frame delivery
varied between laps. One paced run exceeded 16.7 ms at p95.

[Evening scooter ride](scooter-shadow-cadence.jpg).

## Regional terrain survey at Avenida do Mar

Both carriageways of Avenida do Mar and the connecting Rua Conselheiro José Silvestre Ribeiro
use the two-metre terrain model from Madeira's regional spatial planning authority. The
original survey is [available from DROTe](https://dados.gov.pt/en/datasets/modelo-digital-do-terreno-mdt-do-arquipelago-da-madeira-5-m)
as the 2 m GeoTIFF download, EPSG:5016. Archive SHA-256
`6c8bc1fbc67bf4d792a4782d8931b8d5a60ee9103966a3d6439a11721d74ab47`.
The catalogue API records unrestricted access and use in its harvested legal constraints.

The regional surface replaces the previous heights in the neighbouring blocks, blending
into the rest of the map and the shoreline. The marina access uses the surveyed longitudinal
profile across both wheel tracks. The offline bake produces 4,004 weighted nodes for the
same eight-metre grid that terrain, streets and Rapier already use. Local reads of the
survey and the game grid at (368, 1151) gave 4.50 m and 4.54 m respectively, versus 16.06 m
in the preceding build. Vertical retaining faces still require explicit geometry.

The sample follows 956 m of avenue carriageway and 246 m of connecting streets, counting
parallel lanes separately. At stations two metres apart, longitudinal grade spans six metres
and crossfall spans four. Values below are the 95th percentiles of absolute grades.

| Street | Along, before | Along, after | Across, before | Across, after |
| --- | ---: | ---: | ---: | ---: |
| Avenida do Mar | 17.0% | 3.8% | 20.5% | 4.5% |
| Rua Conselheiro José Silvestre Ribeiro | 31.3% | 15.3% | 23.1% | 7.8% |

Two 12-second scooter runs at 1920 × 1080 High on an RTX 4080 Laptop GPU travelled 144 m by
day and 135 m at dusk. They averaged 100.1 and 113.4 FPS with frame intervals of 14.0 and
13.9 ms at p95. [Street-level comparison, before on the left](avenida-survey-comparison.jpg).

## Central street grades and scooter parking

The regional two-metre terrain survey now covers the 660 m mapped Avenida Arriaga and
767 m Rua da Carreira. The road centreline sets the cross-section through adjoining ground.
The São Paulo bridge retains both authored deck landings above the bare-earth river bed.

| Street | Along, p95 before → after | Across, p95 before → after |
| --- | --- | --- |
| Avenida Arriaga | 23.3% → 18.5% | 20.5% → 3.3% |
| Rua da Carreira | 13.6% → 12.5% | 16.5% → 3.7% |

Twelve-second rides at 1080p High reached 108 m on Carreira and 81 m on Arriaga.
On the RTX 4080 Laptop GPU the runs averaged 104.5 and 46.1 FPS, respectively
(14.1 and 41.6 ms p95). Arriaga still misses the 60 FPS target in this run.

Cafe scooters park parallel beyond the kerb. The placement pass checks adjacent streets
as well as the host street. The three rideable scooters spawned outside the mapped road
edges in the production build. The orange scooter in the comparison is player-controlled.
[Rua da Carreira from the same rider position, before on the left](carreira-survey-comparison.jpg).

## Arriaga crowd profiling

The production ride benchmark now includes Avenida Arriaga at 17:00. On the RTX 4080
Laptop GPU, the final unprofiled 12-second rides at native 1920 × 1080 High covered
80.5 m each. The first averaged 57.4 FPS (27.8 ms p95), the repeat averaged 72.1 FPS
(20.9 ms p95). This avenue still exceeds the 16.7 ms frame budget on both passes.

Profiling identified repeated path lookups in the crowd update. Straight, walkable
runs now keep their endpoints and bends, after checking every pavement sample.
A seeded comparison on the baked city matched all 6,356 paths and 12,204 walkers.
It reduced path vertices from 268,381 to 55,983. Sampling each path at one-metre
intervals found a maximum positional difference below 0.28 mm. In an isolated motion
loop over all walkers for 24 ticks, the median of three warmed passes fell from
142.8 to 87.4 ms. Those timings cover position and heading calculation only.

## Arriaga water draw calls

A 12-frame draw trace at the end of the 80 m scooter ride on Avenida Arriaga found
the river currents and their highlights issuing separate front- and back-face draws.
Rendering both sides of these open sheets in one pass reduced the river models'
camera submissions from 61 to 49. A separate trial batched the opaque pool coping
and banks. Despite fewer draws, the combined change was slower in the matched rides,
so the stone batching was discarded.

At the river mouth, two renders of the same frozen camera and animation state matched
pixel for pixel with the original two-pass and new single-pass materials at 1920 × 1080.
Hiding the river surfaces changed 80,865 pixels in the control capture.
[In-game view of the mouth](river-mouth-render.jpg).

With only the river change enabled, the same warmed Chrome world alternated the sheet
materials over four 12-second rides (single, double, double, single). At 1080p High
on the RTX 4080 Laptop GPU, the single-pass runs averaged 37.8 and 37.4 FPS, both
34.8 ms p95. The double-pass runs averaged 37.9 and 39.3 FPS with 34.7 and 28.0 ms
p95. The trace proves fewer submissions, while these rides show no frame-rate gain.

## Praça da Autonomia pedestrian crossings

The three mapped pedestrian spans at the river mouth have open painted guards above
a 16 cm concrete kerb. The handrail follows the deck grade above two lower rails.
This is a visual interpretation of the metal guarding shown in the regional project
photographs. The roadside deck and the guard collision envelopes retain their original
dimensions. Rails are part of the existing structure mesh and use its material.

[Regional project photographs](https://poseur.portugal2020.pt/media/39936/22apresenta%C3%A7%C3%A3o-maria-jo%C3%A3o-neves.pdf).
[Game comparison from overhead and pedestrian height, before on the left](mouth-footbridges.jpg).

A keyboard walkthrough crossed 26.4 m to the east landing on the central pedestrian
span. Walking sideways from its centre stopped 2.51 m away at the guard.
The completed crossing at native 1080p High averaged 39.9 FPS (28.0 ms p95);
an earlier cold 12-second attempt covered 18.9 m and averaged 9.7 FPS.

## Vegetation inside the river cut

A camera over Praça da Autonomia showed two clusters of foliage suspended above the
bed. Hiding the vegetation layer removed them. Tree, shrub and ground-cover placement
now tests the root position against the same paired banks used to cut the terrain.
A relocation also checks the polygon on bends, allowing dry land beside diagonal
channel sections. A fresh production build cleared the foliage in the same camera.
[Riverbed detail, before on the left](riverbed-vegetation.jpg).

## Light on the river surface

The current now changes the surface normals along the mapped banks. Afternoon light
catches the crests, while the gravel remains visible through the shallows. Ripples
fade as they become too small to resolve. The comparison uses the same camera and
game time in each pair. [Channel and river mouth, before on the left](river-surface.jpg).

Two warmed, fixed-camera samples in Chrome on an RTX 4080 Laptop GPU at native
1920 × 1080 High each averaged 37.1 FPS over 12 seconds. The 95th-percentile frame
interval was 35.1 ms in the channel and 76.1 ms at the mouth. These measurements
cover the whole scene. They do not isolate the shader's cost.

## Harbour masonry submissions at the river mouth

Pier and quay sections with a shared material now use the harbour chunk group's
batching path. Geometry selection still follows the individual section's distance
and visibility. At the fixed mouth camera, the harbour chunks submitted 21 camera
draws and 56 shadow draws in the sampled frame, compared with 26 and 59 before.
Chrome on the RTX 4080 Laptop GPU averaged 53.4 FPS (27.7 ms p95) over a subsequent
12-second sample at native 1080p High. The draw traces cover one frame per build.
The timing is a single run and does not isolate the effect of batching.

## Exposed gravel steps at the Santa Luzia confluence

Two bright strips were visible through the shallow water. Rays through the longer
strip missed the gravel between shelves with matching plan edges 30 cm apart in
height. At the shorter strip the two rivers meet. The loader now fills exposed
vertical steps down to the adjoining shelf using the existing gravel material.
Two regression rays from the production camera now hit gravel above sea level.

[Matched detail crops, before on the left](riverbed-steps.jpg). The long bright strip
disappeared. A thin bright edge remains at the confluence. Of 447 originally bright
pixels near the short strip, 79 remained above 155 in all three colour channels.
The same native 1080p High view measured only 4.3 FPS over 12 seconds (451 ms p95)
in this run. This was not a paired timing test.

## Santa Luzia and João Gomes confluence

A clipped edge from one stream ends inside a triangle of the other stream. Looking
up the height at shared vertices alone left a bright opening below the bridge. During
loading, overlapping gravel meshes now sample the adjoining bed at each shelf vertex.
The added faces end at the lower gravel surface. Four camera rays exercise both seams.
In the same crop, the 79 remaining bright pixels along the short seam fell to zero.
[Confluence detail, previous repair on the left](river-confluence.jpg).

To check the earlier 4.3 FPS reading, the previous build alternated the index ranges
of the seven gravel meshes in one warmed Chrome session. The original gravel stayed
visible throughout. Four 12-second samples (sides on, off, off, on) averaged 89.9,
86.2, 78.7 and 37.3 FPS. The earlier low result did not recur. Frame delivery varied
even with the same geometry.

The completed confluence at 1920 × 1080 High on the RTX 4080 Laptop GPU averaged
68 FPS over 12 seconds, with a 21 ms p95 interval. A separate short run interleaved
both index ranges in four-frame blocks. GPU timer queries covered each visible gravel
draw in the perspective camera. The median draw took 0.0205 ms without sides
(57 samples) and 0.0215 ms with sides (54 samples). The three visible bed meshes were
the same in both modes. Both modes had a 14 ms p95 browser frame interval in this
short run. The GPU timings exclude other materials, post-processing and presentation.

## Volcanic gravel in the Funchal river network

The seven network bed sections use the same CC0 pebble scan as the coast, with
a charcoal tint and a 1.5 m texture repeat. Light picks out individual stones on the
dry shelves beside the green current. The existing gravel meshes carry the colour,
normal and roughness maps. Switching the running game from High to Low replaced all
three 2048-pixel maps with their 512-pixel versions. The shared texture registry
owns those maps. [Channel and bridge views, before on the left](river-basalt-bed.jpg).

At native 1920 × 1080 High on the RTX 4080 Laptop GPU, the ten-second fixed channel
view averaged 75.0 FPS before and 59.5 FPS after, with p95 intervals of 20.8 and
20.9 ms respectively. These are separate browser runs. The difference in averages
requires a paired material comparison to attribute it to the texture change.

The two gravel materials were subsequently alternated in five-frame blocks in one
warmed Chrome session at native 1080p High. The original embedded texture was
restored to its one-metre repeat. In the close channel camera, the combined mean
GPU time of the three visible bed draws was 0.104 ms with the original material
and 0.126 ms with the pebble maps. At the mouth it was 0.029 and 0.038 ms.
Each draw had 40–41 valid timer samples per material in each view. Across the 120
browser intervals per material, p95 was 14 ms for both materials in both views.

## Scooter ground-contact checks in central Funchal

Navigation, interactions, shadows and the HUD can read a rider's current position,
heading and speed without asking physics for a ground contact. The avatar and game
state inspection still request the full state. On a 12-second city-centre ride,
a counter on the mounted full-state read recorded 10,951 calls in 727 animation
intervals before, and 643 calls in 639 intervals after (15.1 versus 1.0 per frame).
The scooter covered 89.5 and 87.8 m. Those two instrumented runs averaged 60.4
and 53.2 FPS with p95 intervals of 20.9 and 27.8 ms. They establish fewer contact
checks; whole-frame performance varied across runs.

The standard four uninstrumented rides then ran on both builds at 1920 × 1080
High on the RTX 4080 Laptop GPU. Each row is a single 12-second run per build.
Traffic and travel distance varied. These results describe the routes and do not
isolate an FPS gain from the contact change.

| Ride | Previous FPS / p95 ms | Updated FPS / p95 ms | Updated travel |
| --- | --- | --- | --- |
| Promenade, 17:00 | 58.7 / 21.0 | 79.3 / 20.9 | 141 m |
| City centre, 13:00 | 46.5 / 34.8 | 88.3 / 20.9 | 87 m |
| Avenida Arriaga, 17:00 | 48.7 / 27.8 | 87.7 / 14.0 | 104 m |
| Promenade, 19:00 | 56.1 / 27.8 | 106.7 / 13.9 | 139 m |

[End of each ride on the updated build](scooter-rides.jpg).

## Santa Luzia bank and city-centre ride

The original centre ride ended among café tables. The revised route follows Rua
5 de Outubro. It checks the scooter centre against the mapped carriageway at
both endpoints and throughout the ride. The 120 m run stayed at least 1.87 m
inside the mapped road edge at the sampled positions.

[Compare the ride endpoints](centre-ride-route.jpg).

On the original river model, a pale bank strip crossed the street's painted
edge. Both banks already have paving from the road renderer. The game now
omits the duplicate strip. The same-camera comparison shows the asphalt edge,
masonry cap and channel after the change.

[Compare the bank from the production game](santa-luzia-bank-road.jpg).

Before the visual fix, a native 1920 × 1080 High run on the RTX 4080 Laptop
averaged 86.5 FPS in the centre (p95 frame interval 20.8 ms) and 49.8 FPS on
the afternoon promenade (34.8 ms). These route measurements do not establish
a performance change from hiding the strip.

## Promenade grass at riding distance

Grass beyond 12 m uses seven triangular blades per tuft. Wider roots compensate
for the tapered silhouette. Close grass retains its curved blades. At the same
promenade position the production renderer drew 1,049 distant tufts on both
builds, using 7,343 triangles after the change and 22,029 before it.

One 125 m afternoon ride on the revised build averaged 140.5 FPS, with a 7.1 ms
p95 frame interval at native 1920 × 1080 High on the RTX 4080 Laptop. The
fixed-view triangle counts isolate the grass change. The single ride does not
establish a repeatable frame-rate gain. The garden screenshot shows a separate
placement issue where some tufts extend into the paving near the lawn edge.

[Ground cover by the promenade in the production build](promenade-grass.jpg).

## Promenade planting bed

Hiding the road layer left the stray grass over visible calçada. Hiding the
terrain removed that paving. Two samples disagreed at the verge. The terrain
interpolated paving coverage between nodes, while the grass interpolated raw
grading weights before converting them to coverage. The terrain shader also
displaced its cover-map lookup by several metres at quay level.

The grass now interpolates verge coverage in the same order as the terrain.
The shader anchors the cover boundary below 8 m above sea level, blending back
to the full displacement by 18 m. The fixed afternoon camera shows the formerly
paved strip around the yellow flowers as lawn, with the crossing footpath clear.
The far grass pool around the same player position fell from 1,049 to 969 tufts.
This records the local visual result; it does not measure a frame-time improvement.

[Before and after at the same promenade bed](promenade-bed-edge.jpg).

## Cowork courtyard scooter

The free-roam scooter previously spawned beside the table-tennis table. Its new
bay sits beside the south-gate access lane, parallel to the house. The nearer
axle centre is 1.63 m beyond the end of the mapped carriageway, including the
road half-width. The normal building and road clearance checks still apply.

In a fresh production game the scooter was on the ground, unmounted, and off
the road. From a standing position 1.6 m beside it, the regular E interaction
mounted it. The marina and cathedral fleet positions were also inspected.

[Parked scooter facing the cowork gate](cowork-scooter-bay.jpg).

## Ground-cover transfers during movement

Every three metres of player movement the grass field rebuilds its instance
buffers. High quality reserves slots for dense meadows even when a promenade
bed only fills a small part of them. The renderer now uploads the occupied
matrix and colour ranges of each active pool.

WebGL bufferSubData calls were measured in the production game at four
successive positions along the promenade (z = 1153 m), after initial upload.
Each position used eight transfers on both builds.

| World x (m) | Far grass tufts on both builds | Previous bytes | Updated bytes |
| --- | ---: | ---: | ---: |
| 359 | 906 | 3,839,900 | 76,760 |
| 353 | 808 | 3,839,900 | 68,552 |
| 347 | 666 | 3,839,900 | 55,708 |
| 341 | 464 | 3,839,900 | 38,380 |

The ride tool's optional `--return-pass` repeats the same four rides in reverse
order in one browser session. Each result includes the percentage of animation
frame intervals over 16.7 ms. The 12-second rides use live traffic and can cover
different distances between runs.

Native 1920 × 1080 High, RTX 4080 Laptop GPU. Four routes in each order, before and after the upload change.

| Ride | Previous FPS / p95 ms | Updated FPS / p95 ms | Updated intervals >16.7 ms | Updated travel |
| --- | ---: | ---: | ---: | ---: |
| promenade | 121.1 / 14 | 68.6 / 21 | 27.9% | 140 m |
| centre | 128.0 / 13.9 | 90.7 / 20.8 | 6.8% | 120 m |
| arriaga | 122.3 / 13.9 | 65.8 / 20.9 | 32.5% | 81 m |
| evening | 84.2 / 20.9 | 68.0 / 20.9 | 30.6% | 142 m |
| evening-repeat | 121.0 / 13.9 | 127.0 / 13.9 | 1.0% | 130 m |
| arriaga-repeat | 113.0 / 14 | 54.3 / 27.9 | 50.0% | 81 m |
| centre-repeat | 116.4 / 14 | 83.5 / 20.9 | 18.0% | 120 m |
| promenade-repeat | 115.2 / 14 | 129.4 / 13.9 | 0.6% | 125 m |

The WebGL measurements isolate the transfer reduction. The live rides measure the entire frame.

A same-session Arriaga control used the updated build throughout and changed
only the WebGL grass uploads between full arrays and occupied ranges. In order,
full / range / range / full averaged 114.0 / 97.4 / 61.8 / 52.9 FPS. Their p95
intervals were 14.0 / 14.1 / 21.0 / 27.8 ms. Each ride covered 80.5 m. Both
upload modes slowed in the later runs. The cause of this drift remains open.

## Avenida Arriaga route and GPU telemetry

The previous benchmark repeatedly reached the same parked car after 80.5 m
and ended at zero speed. In a production comparison the upstream start covered
153.3 m in 12 seconds, finished at 11.4 m/s, and retained 1.22 m of clearance
inside the mapped carriageway at the sampled positions. The benchmark now
checks the entire sampled trace against way w54753782 and requires at least
1 m/s at the endpoint on this route. Distances and FPS from the two starts
describe different journeys.

[Previous and revised ride endpoints](arriaga-ride-path.jpg).

Four repeats on the previous alignment averaged 77.1, 74.6, 83.9 and 84.5 FPS.
For the first three, GPU telemetry sampled every 500 ms reported median graphics
clocks of 1,815, 1,830 and 1,965 MHz, median utilization of 36–37%, and a
maximum temperature of 64 °C. None of the 71 complete samples reported thermal
slowdown or a software power cap. The telemetry logger retained only one complete
sample from the fourth ride. The earlier progressive slowdown did not recur in
this session. Its cause remains undetermined.

In the eight-ride production benchmark at native 1080p High on the RTX 4080 Laptop, the two revised Arriaga runs measured as follows.

| Pass | FPS | p95 ms | Over 16.7 ms | Travel | Minimum road clearance | End speed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| arriaga | 124.4 | 13.9 | 0.2% | 153.5 m | 1.22 m | 11.7 m/s |
| arriaga-repeat | 134.3 | 13.8 | 0.1% | 157.3 m | 1.22 m | 16.0 m/s |

## Reusing planted grass rows on the evening promenade

The ground-cover field refreshes after three metres of movement. It now keeps
the planted tufts in short lattice rows and reuses overlapping rows on the next
refresh. Rows outside the current neighbourhood drop out of the cache. The
radius, near/far selection, scanning order and instance limits still apply
when filling the draw pools.

In a production browser probe, 38 fixed positions spaced roughly 3.5 m apart
along the promenade at 19:00 yielded 37 moving refreshes. The active instance
matrix and colour buffer checksums matched the previous build at all 38
positions. Timing the ground-cover refresh alone gave the following CPU times.

| Build | Median | p95 | Maximum |
| --- | ---: | ---: | ---: |
| Replant the field | 2.0 ms | 3.6 ms | 4.7 ms |
| Reuse overlapping rows | 0.5 ms | 1.3 ms | 1.3 ms |

The vegetation regression test also compares the active buffers after returning
from outside the map with those obtained by moving directly to the same spot.

Two uninstrumented 12-second evening rides at native 1080p High on the RTX
4080 Laptop covered 121.1 and 122.2 m. They averaged 125.4 and 125.3 FPS,
both with a 13.9 ms p95 interval. Respectively 1.5% and 1.7% of intervals
exceeded 16.7 ms. The fixed-position timings isolate the grass change; the
rides include traffic and the rest of the renderer.

## Sports car on Avenida Arriaga

The near sports car has a front registration matching the rear plate, an intake
crossbar, divided headlamp lenses with amber reflectors and two windscreen
wipers. The nose fittings follow the swept bumper and the wipers sit at the
base of the inclined glass. The meshes are merged into the existing instanced
body. A camera beside the same parked car at 15:00 verified the front details
in the production game.

The near body rose from 1,802 to 1,892 triangles. The production renderer
reported one geometry with no material groups at each level, with 300 and 20
triangles at the two longer distances.

[Same parked car before and after](arriaga-sports-car.jpg).

Two 153.4 m rides through the street with the revised car at native 1080p High
on the RTX 4080 Laptop averaged 130.6 and 139.4 FPS. Their p95 frame intervals
were 13.9 and 7.1 ms; 1.5% and 0.4% of intervals exceeded 16.7 ms.

## Sports car wheels at scooter height

Measured the front and rear axle centres and their different track widths on the
near sports car. Five dark openings with bevel highlights leave the alloy spokes
and lip visible on each wheel. The doors now have flush handles with a narrow
metallic top edge. All four wheels and both handles add 88 triangles to the
near body, taking it to 1,980. They share the existing instanced material. The
two more distant meshes remain at 300 and 20 triangles.

[Before and after from the same Arriaga curb](arriaga-sport-wheels.jpg).

Two 12-second Arriaga rides at native 1080p High on the RTX 4080 Laptop
covered 153.9 and 154.7 m. They averaged 110.2 and 63.9 FPS with p95 frame
intervals of 14.0 and 27.7 ms. Frames over 16.7 ms accounted for 3.3% and
37.8%. These whole-route measurements do not isolate the wheel geometry.

## Parked traffic at the edge of the camera

The traffic layer now groups parked vehicles into 24 m spatial cells. Previously
a 64 m cell could submit a whole line of cars after only its corner entered
the camera view. The grid is used to select instances; it does not create
a draw call per cell.

Compared at eight fixed 1080p High camera poses on Arriaga and the promenade,
the vehicle IDs and LODs intersecting the camera frustum matched across both
cell sizes, as did the close shadow casters tested within 60 m. Summed across
those poses, the instanced traffic meshes submitted 184,073 triangles with
64 m cells and 169,200 with 24 m cells (8.1% fewer). Individual views submitted
one to 28 fewer cars and zero to three fewer nonempty draw batches.

The smaller cells cost some CPU time. In a fixed-view microbenchmark of 120
successive selection calls per pose, median per-call time across the eight poses
rose from 0.010 to 0.020 ms. These timings cover only traffic selection.

After rebuilding, two 12-second Arriaga rides ran at native 1080p High on the
RTX 4080 Laptop. They covered 154.5 and 153.2 m, averaged 88.0 and 84.9 FPS,
and both had a 20.9 ms p95 interval. 12.2% and 15.0% of intervals exceeded
16.7 ms. Two more rides on the same GPU with Auto ended at Medium and render
scale 1. They averaged 120.0 and 121.8 FPS with 14.0 and 13.9 ms p95 intervals.

## Fixed photo views and static instance selection

At eight camera positions on Avenida Arriaga and the promenade, the instance
matrix and color hashes and triangle counts matched the previous build for all
nine vegetation, prop and traffic groups. Across the groups, repeating an
identical selection took 0.082–0.181 ms per view before caching and at most
0.002 ms afterwards (80 repetitions per position, browser timer precision).

In the production build with counters, each group reused its selection in all
398 fixed photo frames. None reused it during 424 idle on-foot frames or 1,638
scooter frames. The saving applies to the fixed camera in this sample.

Two uninstrumented 12-second Avenida Arriaga rides at native 1080p High on the
RTX 4080 Laptop covered 155.2 and 154.9 m. They averaged 93.1 and 82.5 FPS,
with p95 frame intervals of 20.8 and 20.9 ms. Respectively 7.6% and 17.2% of
intervals exceeded 16.7 ms. These rides still miss the 60 FPS frame budget.

## GPU cost along Avenida Arriaga

On the 12-second, native 1080p High scooter route, WebGL timer queries sampled
one frame in 21 on the RTX 4080 Laptop. Queries surrounded individual
`renderer.render` calls. The scene query includes its sun shadow draws and MSAA
resolve. Orthographic draw submissions distinguish atlas refreshes from reuse.
These are GPU elapsed times inside the measured calls. CPU simulation, browser
presentation and work outside the calls are excluded.

| Ride | Distance | Shadow atlas | Samples | Scene GPU median | Scene GPU p95 |
| --- | ---: | --- | ---: | ---: | ---: |
| 1 | 155 m | refreshed | 34 | 5.10 ms | 11.45 ms |
| 1 | 155 m | reused | 33 | 4.16 ms | 6.13 ms |
| 2 | 157 m | refreshed | 25 | 9.54 ms | 14.18 ms |
| 2 | 157 m | reused | 15 | 6.71 ms | 9.58 ms |

The half-resolution AO draw took 0.10–0.12 ms at the median, the final grading
and sharpening draw 0.06–0.08 ms. Each measured bloom intermediate took at most
0.02 ms at the median. These figures put the main scene ahead of the individual
post-processing draws as a target for further profiling. The two scene groups
sample different frames, so their difference also includes changes in the view.

In a separate same-session comparison without GPU queries, the game refreshed
the same two cascades at two different resolutions. The allocated atlas measured
8192 × 4096 or 6144 × 3072 pixels as expected.

| Run | Cascade edge | Travel | Average FPS | Frame interval p95 | Intervals over 16.7 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 4096 | 154 m | 129.7 | 13.9 ms | 0.7% |
| 2 | 3072 | 156 m | 132.3 | 13.9 ms | 0.4% |
| 3 | 3072 | 157 m | 111.6 | 20.8 ms | 5.8% |
| 4 | 4096 | 157 m | 118.8 | 14.0 ms | 2.9% |

The lower resolution gave no consistent improvement across the two passes.
High retains its 4096-pixel cascades.

## Scooter frame times on mapped carriageways

The afternoon and evening promenade runs now start on the northern carriageway of Avenida do Mar. The earlier straight-line approach could end on the patterned pavement. All four scenarios sample the scooter centre against the mapped carriageway every 200 ms and at the finish. A negative sampled clearance rejects the run.

Chrome, RTX 4080 Laptop, High, 1920 × 1080 at render scale 1. The second pass revisits the scenarios in reverse order. Each ride has four seconds to settle and twelve seconds of throttle. Traffic can stop a rider before the interval ends.

| Scenario | Pass | Travel (m) | Average FPS | p95 (ms) | p99 (ms) | Over 16.7 ms | Minimum road clearance (m) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| promenade | 1 | 129.6 | 129.8 | 13.9 | 14.1 | 0.9% | 1.76 |
| centre | 1 | 119.8 | 136.8 | 7.7 | 14.0 | 0.2% | 1.85 |
| arriaga | 1 | 157.3 | 134.1 | 13.9 | 14.0 | 0.4% | 1.22 |
| evening | 1 | 129.1 | 135.9 | 13.8 | 14.0 | 0.2% | 1.76 |
| evening | 2 | 128.8 | 135.2 | 13.8 | 14.0 | 0.2% | 1.76 |
| arriaga | 2 | 157.3 | 130.7 | 13.9 | 14.2 | 1.0% | 1.22 |
| centre | 2 | 119.8 | 126.1 | 13.9 | 14.1 | 0.7% | 1.85 |
| promenade | 2 | 129.0 | 132.2 | 13.9 | 14.0 | 0.6% | 1.76 |

## Frame pacing after the Santa Luzia bank updates

Production build at `b6a59fe`, Chrome, 1920 × 1080, RTX 4080 Laptop. Each row covers twelve seconds of riding. High ran the four routes in both orders at native resolution. Auto ran in a fresh browser session. Its tier and render scale in the table are the values at the finish. All twelve accepted rides passed the carriageway check. The evening Auto run used the second attempt.

| Route | Quality at finish | Distance (m) | Mean FPS | p95 (ms) | Frames over 16.7 ms | Median GPU clock (MHz) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Promenade | High | 160 | 47.9 | 27.9 | 77.8% | 2085 |
| Centre | High | 152 | 65.2 | 20.9 | 20.8% | 2670 |
| Arriaga | High | 158 | 59.1 | 21.0 | 41.0% | 2670 |
| Evening promenade | High | 152 | 56.4 | 27.7 | 46.1% | 1470 |
| Evening promenade, return pass | High | 153 | 59.4 | 21.0 | 42.8% | 2670 |
| Arriaga, return pass | High | 154 | 62.1 | 20.9 | 32.2% | 1860 |
| Centre, return pass | High | 156 | 70.0 | 20.9 | 12.1% | 1665 |
| Promenade, return pass | High | 145 | 54.5 | 21.1 | 58.3% | 2670 |
| Promenade | Auto, Medium at 95% | 145 | 65.2 | 20.9 | 22.2% | 2430 |
| Centre | Auto, Medium at 100% | 153 | 72.2 | 20.8 | 6.2% | 2145 |
| Arriaga | Auto, Medium at 85% | 158 | 50.0 | 27.8 | 73.4% | 1688 |
| Evening promenade | Auto, Low at 100% | 133 | 96.2 | 14.0 | 0.7% | 2670 |

Only the evening Auto ride met the 16.7 ms budget at p95. Median GPU utilization was 28–43% across the measured windows. At the same median clock of 2670 MHz, the High rides still varied from 54.5 to 65.2 FPS. Clock speed alone does not explain the route differences. The runs include traffic and streaming and do not isolate the basalt batching change.

The JSON ride report exposes `startEpochMs` and `endEpochMs` for the first and last measured animation frames. Matching the 500 ms GPU samples to these timestamps excludes loading, warm-up and screenshot capture. Each accepted ride contained 23 or 24 GPU samples.

## Arriaga render costs after the rider update

Chrome ran build `652bcf8` at 1920 × 1080, native High, on the RTX 4080 Laptop GPU. A twelve-second drive covered 157.5 m. WebGL elapsed-time queries sampled every ninth frame for fifteen seconds, including three seconds at the end of the ride. The world pass took 11.37 ms median and 23.64 ms p95 on the GPU across 95 samples. Its renderer call took 12.2 ms median and 13.8 ms p95 on the CPU. CPU and GPU times overlap. The final grading pass took 0.06 ms median on the GPU and each bloom pass took at most 0.02 ms median.

A separate drive counted main-camera submissions across 53 sampled frames. Vegetation averaged 79 draws and 388,358 triangles per frame, followed by buildings at 177,715 triangles and the hillside backdrop at 126,579. A third drive split vegetation by model. The adult Canary palm averaged 141,772 triangles across its three levels, including 40,352 at its coarsest mesh level. The young palm added 54,885 across its two nearest levels alone.

These counts identify the Canary palm as a candidate for a controlled geometry or visibility comparison. They measure submitted triangles. Per-species GPU cost and the impact on palm silhouettes and shadows require a separate comparison.

## Direct shadow timing on Arriaga

On build `17b4b48`, a 157.6 m ride at native 1080p High on the RTX 4080 Laptop sampled every fifth sun-atlas refresh until 48 samples completed. WebGL elapsed-time queries enclosed `renderer.shadowMap.render`, with CPU wall time and renderer counters captured for the same call. Both cascades are included. The median refresh took 4.87 ms GPU and 3.40 ms CPU, with 254 draws and 967,963 submitted triangles. At p95 it took 9.08 ms GPU and 4.20 ms CPU. The CPU and GPU work overlap. Cached frames are excluded.

At the stationary Arriaga start, 36 paired renders averaged 381,514 vegetation triangles, 249,955 building triangles and 76,466 scooter triangles per shadow refresh. Alternating the order of two full-scene renders gave median GPU differences of 4.79 ms for refresh-first pairs and 0.04 ms for reuse-first pairs. Use the direct shadow query above when attributing GPU time.

An experiment enabled frustum culling for the visible instanced vegetation, traffic and prop caster pools, using freshly computed instance bounds expanded by 14 m for wind. The promenade, centre and Arriaga starts respectively submitted 70, 34 and 60 caster draws for these pools with either setting. All three same-pose framebuffer captures matched exactly. Rebuilding these bounds provided no draw reduction at the tested locations.

## Arriaga multisampling comparison

Build `a1e9a64` ran four twelve-second scooter rides in one Chrome session on the RTX 4080 Laptop GPU at native 1920 × 1080, High, 17:00 game time. Between rides the probe reset the scooter, heading and orbit, changed the multisample count on the scene render target and allowed 1.8 seconds to settle. The driver reported support for 8, 4, 2 and 1 samples on RGBA16F.

| Run | MSAA | Travel (m) | Mean FPS | Frame interval p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| 1 | 8× | 157.2 | 44.28 | 27.9 |
| 2 | 2× | 157.5 | 47.56 | 27.8 |
| 3 | 2× | 157.6 | 46.78 | 27.8 |
| 4 | 8× | 153.5 | 46.47 | 27.8 |

The 2× captures show more stair-stepping on the long diagonal cornice of the white building. Reducing MSAA did little for the slowest frames on this route. High retains 8×. Traffic and pedestrians continued to move during the four runs.

## Sun atlas at 30 and 45 Hz on Arriaga

Build `4925a6d`, native High, 1920 × 1080, RTX 4080 Laptop. Four twelve-second rides used the same start, heading, throttle and local hour in one Chrome session. The probe changed only the target shadow update period. Camera cuts and lighting changes could still force an immediate refresh. A main-scene pre-render hook counted requested atlas refreshes.

| Shadow target | Refreshes/s | Travel (m) | Mean FPS | Frame interval p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| 45 Hz | 43.3 | 157.3 | 48.8 | 27.8 |
| 30 Hz | 30.1 | 155.1 | 49.3 | 27.8 |
| 30 Hz | 29.9 | 157.3 | 47.1 | 27.8 |
| 45 Hz | 42.3 | 157.6 | 44.9 | 27.8 |

During a steering input at 30 Hz, the probe rendered the same scene and camera twice, once with the cached atlas and once with an immediate refresh. Mean absolute differences in the raw RGB channels were 0.27, 0.26 and 0.08 on a 0–255 scale. Palm shadows differed locally. A single image pair measures spatial differences only. The 30 Hz setting saved about 13 atlas refreshes per second, but both 30 Hz ride averages overlapped the variation between the controls or were within 0.5 FPS of a control. High keeps its 45 Hz cadence.

## Native High scooter rides after the foliage raycast changes

Build `1c25d22`, Chrome on the RTX 4080 Laptop GPU, D3D11, 1920 × 1080. Four twelve-second rides ran in one warmed session with automatic quality disabled, render scale 1 and pixel ratio 1. Each passed the mapped road check on its first attempt. Times below are browser animation callback intervals.

| Ride | Displacement (m) | Mean FPS | p95 (ms) | p99 (ms) | Frames over 16.7 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Promenade, 17:00 | 135.2 | 94.6 | 14.0 | 20.8 | 1.6% |
| Rua 5 de Outubro, 13:00 | 148.1 | 112.6 | 13.9 | 14.0 | 0.1% |
| Arriaga, 17:00 | 154.6 | 95.1 | 14.0 | 14.1 | 0.9% |
| Promenade, 19:00 | 125.0 | 100.3 | 14.0 | 14.0 | 0.5% |

An independent 157.3 m Arriaga ride counted 1,288 main-world draws into the 1920 × 1080 HDR scene target over 1,288 animation callbacks. The draw count checks that the benchmark was sampling a world that rendered every frame. It does not measure physical display presentation. These runs establish current throughput on one laptop. The earlier shadow and MSAA experiments used other builds and sessions, so the difference between those numbers and this table cannot be attributed to the raycast changes alone.

## Scooter rides at the reported clipping screenshot dimensions

Build `fa144d4`, Chrome on the RTX 4080 Laptop GPU (D3D11), 3787 × 1921 viewport, pixel ratio 1. Each column shows mean FPS and the percentage of animation intervals above 16.7 ms. Each configuration ran the same four twelve-second routes in a fresh browser session. Auto started on Medium and reported Medium at scale 1 at all four endpoints.

| Route | High 100% | High 85% | High 75% | Auto |
| --- | ---: | ---: | ---: | ---: |
| Promenade, 17:00 | 69.4 / 14.8% | 77.9 / 6.8% | 81.5 / 5.7% | 86.5 / 2.7% |
| Rua 5 de Outubro | 83.2 / 3.2% | 93.3 / 0.9% | 102.7 / 0.5% | 97.8 / 0.5% |
| Arriaga | 70.9 / 10.8% | 80.1 / 2.6% | 85.8 / 1.8% | 86.8 / 1.4% |
| Promenade, 19:00 | 71.7 / 11.7% | 80.2 / 7.5% | 88.9 / 1.2% | 90.4 / 1.2% |

All sixteen rides stayed on their mapped carriageways. The daytime promenade exceeded the frame budget on more than 5% of intervals even at High 75%. Both scene scale and tier merit consideration at this resolution. Runs include live simulation and end at slightly different positions. To repeat a fixed-scale column against a running production build, use `uv run tools/measure_rides.py <url> --width 3787 --height 1921 --prefer-discrete --quality high --scale 0.75`.

## Bloom target storage at 3787 × 1921

On the RTX 4080 Laptop, ten bloom intermediates on native High now use R11F_G11F_B10F when the renderer supports float colour attachments. Their live target dimensions account for 19,406,488 fewer bytes of colour storage. The composite target still carries its original alpha. This estimate concerns texture payload, excluding driver overhead.

Two comparisons rendered an unchanged promenade scene through each format in the same browser task. At 17:00 the mean absolute channel differences were 0.022, 0.022 and 0.042 on a 0–255 scale. At 19:30 they were 0.256, 0.199 and 0.204. The largest channel difference in either comparison was 5. Rendering the packed frame twice produced identical pixels both times.

A four-ride comparison ran the original, packed, packed and original formats in that order at native High. The mean rates were 41.4, 43.4, 42.7 and 43.6 FPS. Each ride covered 144–155 m rounded, with at least 1.76 m sampled road clearance. The p95 intervals were 27.9–28.0 ms for both formats. This session ran slower than the earlier wide-viewport benchmark. The repeatable benefit here is the reduction in bloom storage.

## Promenade performance with a shared GPU

Build `8626c66`, native High, 1920 × 1080, Chrome on the RTX 4080 Laptop. NVIDIA telemetry sampled the entire adapter at 500 ms intervals, including eight seconds before launching the benchmark browser and eight seconds after closing it. Chrome DevTools supplied the renderer main-thread task duration for each twelve-second ride. Background applications continued running throughout.

| Phase | Samples | Median GPU utilization | Median power | Mean FPS | p95 interval | Main-thread task time per frame |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Before launch | 16 | 42.5% | 93.5 W | — | — | — |
| Ride 1, 148.1 m | 23 | 58% | 108.1 W | 39.8 | 27.9 ms | 25.3 ms |
| Ride 2, 148.7 m | 24 | 59.5% | 109.7 W | 41.8 | 27.9 ms | 24.0 ms |
| Ride 3, 148.2 m | 23 | 57% | 108.8 W | 40.5 | 27.9 ms | 24.8 ms |
| After exit | 15 | 43% | 94.1 W | — | — | — |

All windows reported a median graphics clock of 2655 MHz. No sample flagged hardware thermal slowdown or software power capping. Adapter utilization before and after the benchmark rules out attributing the full ride utilization to this game. Other sessions lack these matching baseline windows, so their FPS differences cannot be assigned to a particular background workload.

A separate CPU profile on the same route captured 321 ms of self time in Three.js draw submission, 259 ms in its program and uniform setup under that call, and 170 ms in the game's crowd update. Profiling adds overhead. These samples identify the draw submission paths and crowd update for further isolation. Main-thread task duration includes time in browser and graphics calls.

## Inland water visibility from the scooter and an elevated camera

Build `356d273`, native High, 1920 × 1080 on the RTX 4080 Laptop. In Chrome, a WebGL2 `ANY_SAMPLES_PASSED` query enclosed each transparent inland water mesh draw in the main perspective pass on a sampled frame. Results were collected asynchronously. All queries returned. The ocean, basin rims and separately modelled rivers were outside the probe.

| View | Sampled frames | Water draws queried | Draws passing at least one sample | Passing draws per frame |
| --- | ---: | ---: | ---: | ---: |
| Promenade scooter, 148.2 m westbound | 27 | 1695 | 35 (2.1%) | 0–2 |
| Elevated view inland from (520, 260, 1270) | 27 | 2565 | 1728 (67.4%) | 64 |

The ride kept at least 1.76 m sampled carriageway clearance. Only two of the 65 distinct water meshes submitted along it passed a sample at any of the sampled poses. Six frames had no passing water draw. The fixed elevated view submitted 95 meshes each frame, 64 of which passed. These counts establish scope for view-dependent rejection at street level. Passing a sample measures neither its screen coverage nor a perceptible colour difference. Skipping draws on a later camera pose using these results alone can hide newly exposed water.

## Testing the São Lourenço facade as a water occluder

Build `cb27f4e`, native 1920 × 1080 High on the RTX 4080 Laptop. The coast GLB has a continuous seaward palace wall between (420.23, 1106.92) and (482.62, 1103.12). A browser probe projected each water bounding box onto a smaller rectangle inside the wall (x 421–482 m, world elevation 6–21 m). It tested all eight corners from the current camera, on the seaward side. Exact GPU visibility queries still ran on every tested draw.

On a 154.1 m westbound ride the test identified 132 of 1695 sampled submissions as hidden. None of the 132 passed a GPU sample. The peak saving was 16 draws on one frame. On the last 14 of the 27 sampled frames this wall rejected nothing.

Four moving trials with the late draw skip disabled, enabled, enabled and disabled averaged 64.1, 137.3, 86.2 and 62.3 FPS respectively. Distances varied between 126.2 and 154.7 m. A fixed scooter at (488, 1125) isolated the view in six four-second windows. The skip consistently removed 14 submissions per frame. Enabled rates of 72.4–73.6 FPS overlapped controls of 70.9–73.9 FPS, with p95 intervals of 20.7–20.8 ms in both cases. The moving trials alone overstate the evidence for an FPS improvement. A palace-specific draw hook remains experimental.

## Scooter camera clearance on the promenade

The orbit now sweeps the perspective camera's near-plane footprint against fixed colliders. A Rapier regression places a parallel wall beside the orbit, moves the rider, switches to walking distance, and checks the unprojected lower-right corner. The previous centre ray let that corner enter the wall. Another regression places a narrow frond diagonally beside the lens, between the original five foliage rays.

A 155.6 m westbound ride with the orbit set to 30 m averaged 64.2 FPS at native 1920 × 1080 High. The 95th-percentile frame interval was 21 ms. A second 147.8 m ride queried the five-ray and nine-ray foliage probes at the same poses. The diagonal rays reported a closer obstacle in 13 of 111 queries, with no new hit on an otherwise clear query. The two probes averaged 1.64 and 2.32 ms per query respectively in that diagnostic run. The probe runs at most ten times per second. After dismounting, overhanging fronds could still fill the top of a wide shot while the rider and road remained visible. The original screenshot location is unconfirmed.

## Camera query cost beneath palm crowns

Detailed static plant geometry now divides each of its eight height bands into four horizontal quadrants. Each triangle belongs to one bucket whose bounds enclose all three vertices. On a 38 m camera orbit, the browser ran both implementations against the same nine rays and the same scene at every query. It alternated which implementation ran first. Both returned exactly the same nearest distance or miss in all 222 comparisons.

| Route | Distance | Hits / queries | Median before → after | p95 before → after | Total before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Promenade | 148.4 m | 65 / 111 | 3.1 → 1.3 ms | 8.14 → 4.42 ms | 357.4 → 177.7 ms |
| Avenida Arriaga | 157.3 m | 0 / 111 | 0.4 → 0.4 ms | 4.36 → 1.00 ms | 103.8 → 49.8 ms |

The Arriaga queries that missed still had to rule out nearby crowns. These timings cover the camera query only.

A separate production run used the standard 7 m orbit, native 1920 × 1080 High on the RTX 4080 Laptop, and no paired probes. Average FPS / p95 frame time was 68.7 / 20.9 ms on the daytime promenade, 85.9 / 14.7 ms in the centre, 69.7 / 20.8 ms on Arriaga, and 45.9 / 41.7 ms on the evening promenade. All four travelled 141–158 m inside their mapped carriageways on the first attempt. Evening rendering remains below the 60 FPS target in this run.

## Evening promenade lighting and GPU timings

On build `64db88d`, four 12-second rides from the same westbound Avenida do Mar start alternated the local hour in evening/day/day/evening order. Chrome used native 1920 × 1080 High on the RTX 4080 Laptop. At 19:00 the rides covered 144.6 and 153.7 m at 70.6 and 72.3 FPS. At 17:00 they covered 139.9 and 152.3 m at 72.2 and 70.3 FPS. The p95 frame interval was 20.7–20.8 ms in all four. This session did not reproduce the earlier 45.9 FPS evening average.

At a fixed 19:00 view near (488, 1125), alternating frames used either the usual six street spotlights or zero intensity for those spots. Peak observed lamp intensity was 11.49 cd. GPU elapsed time for the world render had medians of 8.08 and 7.92 ms respectively (120 and 119 samples), and p95 values of 10.33 and 10.59 ms. This samples one camera pose and isolates only the illumination from these spots; bulb sprites, quay reflections and all other lights remained active.

A separate 153.5 m evening ride sampled 170 frames with GPU timers around individual renderer calls. The world pass, including its shadow work, took 8.62 ms median and 11.07 ms p95. Ambient occlusion took 0.21 ms median, its blend took 0.08 ms, and the final grade took 0.12 ms. Each bloom draw took under 0.05 ms median. The measurements favour profiling world submissions and CPU frame spikes before reducing light or post-processing quality. They do not isolate browser presentation, CPU work or GPU operations outside those calls. Both sessions finished without reported shader or page errors.

## Scooter body silhouette in the sun shadow

Gameplay scooters cast their body shadow from the existing simplified body index buffer. The wheels, steering and stand keep their own casters. The arrival scene uses the regular model on its normal lighting layers.

At the Avenida Arriaga start in native 1920 × 1080 High on the RTX 4080 Laptop, 96 sampled shadow refreshes alternated between the regular body and the simplified caster in four-sample blocks (A/B/B/A). The median whole-shadow submission fell from 820,206 to 800,888 triangles. Median GPU time was 2.98 ms and 3.01 ms respectively; the change establishes a geometry reduction, with no measured speedup there. The stationary world images matched pixel for pixel at this shaded location.

A separate orthographic render isolated the body outlines in a 256 × 256 viewport. Across five light directions including grazing side, oblique and overhead views, foreground-mask intersection over union ranged from 97.2% to 98.3%. An uninstrumented 155.4 m Arriaga ride averaged 67.0 FPS with a 20.9 ms p95 frame interval.

## Glazing on the Avenida Arriaga taxi rank

The traffic taxis use a cool upper pane and a dark dashboard edge across all three detail levels. Existing packed vertex colours carry the tint. Two quads in the nearest level suggest the inside mirror and stem through the windscreen. They share the body draw. The glass treatment matched 183, 30 and 24 vertices respectively in the shipped detail levels.

[Matched rank views, earlier on the left and revised on the right](rank-taxi-glass.jpg). Both views used the same vehicle near (310.58, 1071.65), the same camera and 15:00 lighting. A separate 155.4 m scooter run on Avenida Arriaga averaged 66.0 FPS at native 1920 × 1080 High, with a 20.9 ms p95 frame interval and no reported page or shader errors.

## Traffic glazing at three viewing distances

Nine packed vehicle models carry the dedicated glass swatch across their near, middle and far geometry. The coupe, hatchback, sedan, sports car, SUV, taxi, bus, box truck and van now use the detailed cabin's glass heights as a shared reference across the three levels. The tint is baked into the existing runtime colour buffer at load time. The parked scooter has no matching glass. Paint, wheels, geometry counts and material groups are unaffected.

[Same parked coupe and camera before (left) and after (right)](traffic-coupe-glass.jpg). At the coupe near (421.86, 1017.68), three camera positions selected levels 0, 1 and 2 on the actual parked instance. Its levels contained 1,788, 300 and 20 triangles in both builds. A separate 154.6 m Arriaga scooter ride averaged 63.1 FPS on native 1920 × 1080 High, with 20.9 ms p95 and no reported shader or page errors.

## Passer animation and scooter camera verification

A loaded fisherman advanced 0.87 m while the camera was 600 m away. His bone pose changed on four of 60 sampled frames. After the camera moved to 5 m, it changed on all 30 sampled frames. A separate 155.4 m Arriaga ride at native 1920 × 1080 High averaged 67.1 FPS with a 20.9 ms p95 interval. The browser reported no page or shader errors.

At 3787 × 1921 High, a 144.6 m promenade ride with a 30 m orbit included braking and dismounting. The main camera near distance remained 0.3 m in all 1,331 sampled renders. The final frame showed the rider, scooter, road and pavement, with palm fronds across the upper right. The exact location of the reported cut remains unknown.

## Flat entrance draw calls

In the same frontal view at the Old Town flat, the main camera submitted 12 door meshes before batching and seven after. Both renders contained all 144 door triangles. The paired screenshots showed the stone surround, lamp, green leaf, recessed panels and brass handle in their original positions. The stone pieces share one mesh in the frame and the two panels share one mesh on the moving hinge.

A 127.2 m High 1080p promenade run with the change averaged 142.7 FPS with a 7.1 ms p95 frame interval and no page or shader errors. This standalone run measures the route on this machine. The controlled comparison establishes the draw-call saving only.

## Cut basalt at the Old Town flat

In the close-up used for the entrance benchmark, six cut stones on each jamb now expose narrow recessed joints. A projecting cap casts a fine shadow below the lintel. A brass lever sits on the moving leaf. The front camera submitted seven meshes and 312 triangles, compared with seven and 144 on the previous build. Chrome reported no page or shader errors. [Matched close-ups, earlier on the left](flat-basalt-entrance.jpg).

The 129.3 m promenade ride averaged 142.0 FPS at 1920 × 1080 High, with a 7.1 ms p95 frame interval.

## Hatchback front detail and native wide-screen scooter runs

The front-on view of the hatch on Avenida do Mar showed an empty band between its headlamps. Its closest vehicle mesh now has a folded grille and two slim louvres following the packed bumper surface. Ray samples across the grille measured 2.3–3.8 mm of clearance to the source body. The three levels went from 1854 / 300 / 20 triangles to 1878 / 300 / 20, in the original traffic batch. [Matched views of the parked hatch, earlier on the left](hatch-front.jpg).

Chrome, RTX 4080 Laptop GPU (D3D11), native 3787 × 1921, High, pixel ratio and scene scale 1. Each session ran four twelve-second routes. The first and second values below are the baseline and revised builds. Traffic and travel distance vary between sessions. Frame intervals include browser scheduling.

| Route | Mean FPS, before / after | p95 ms, before / after | Final p99 ms | Final travel, m | Minimum sampled carriageway clearance, m |
| --- | ---: | ---: | ---: | ---: | ---: |
| promenade | 120.1 / 127.3 | 13.9 / 13.9 | 14.0 | 131.6 | 1.76 |
| centre | 133.6 / 140.3 | 13.9 / 7.1 | 13.9 | 145.2 | 1.85 |
| arriaga | 119.3 / 132.7 | 13.9 / 13.9 | 14.0 | 157.3 | 1.22 |
| evening | 139.0 / 119.8 | 7.1 / 13.9 | 14.0 | 142.0 | 1.76 |

## Canary palm bark across mesh detail levels

On the promenade the medium-detail adult trunk stretched a narrow strip of its bark photo vertically. The plant builder now maps the full tile between each pair of trunk rings and mirrors alternate courses. This changes UVs on the adult and young Canary palms. The meshes still contain 7394 / 2736 / 832 and 7322 / 2720 / 820 triangles respectively. All six rebuilt GLBs include the existing copyright credit. The regression checks the vertical UV span of every trunk triangle at each level.

[Same promenade palm before and after, medium mesh held at close range](canary-palm-bark.jpg). The camera was 3.6 m horizontally from the trunk at (510.44, 1126.72). A separate ride using normal detail selection covered 128.3 m at 1920 × 1080 High, averaging 143.8 FPS with a 7.0 ms p95 browser frame interval.

## Laurel canopy from the promenade

From pavement height beside the laurel at (500.68, 1117.86), its opaque inner mesh exposed a dark, flat underside around the fork. All three laurel variants now distribute textured leaf clusters into that space and lower around the branches. The close mesh uses eight fewer triangles per tree, and the simplified mesh uses fourteen fewer. Both still use the shared plant atlas and instanced material. [Same tree at 16:00 before and after](laurel-canopy.jpg).

A subsequent 128.4 m promenade ride at native 1920 × 1080 High averaged 142.6 FPS with a 7.1 ms p95 interval. Chrome reported no page or shader errors. The 41 vegetation tests, web typecheck and production build passed.

## São Lourenço limewash from the promenade

At the east corner of the palace the painted wall above the basalt base filled much of the pedestrian view with a uniform colour. The existing palace material now shades the upright limewashed faces with mineral colour variation, elongated weathering and fine plaster grain. The grain fades with its screen footprint. Sampling in the mesh's three-dimensional coordinates carries the finish around the curved bastion. This uses the existing mesh and draw submission.

[Same palace corner at 15:00, before and after](palace-limewash.jpg). The game also rendered the westward wall view with no shader or page errors. A separate 128.4 m promenade ride on native 1920 × 1080 High averaged 143.7 FPS with a 7.1 ms p95 browser frame interval.

## Pico do Arieiro field mast

Entered through the W6 mission menu, walked from the ridge entrance and raised the mast with E. Both guys follow the rotating mast collar and end at steel stakes seated on the sampled scree. Reduced motion deploys the mast on the next update. The quiet interval begins on interaction in both modes.

At High on a 1920 × 1080 desktop with the expedition canvas at 1032 × 626, the walk and deployment averaged 143 FPS across 733 frame intervals, with p95 at 7.1 ms. The deployed view submitted 19 draws and 84,504 triangles. Before the change the same walk averaged 143 FPS, with p95 at 7.1 ms and 17 draws at the stop. These measurements cover the embedded expedition. [In-game view after deployment](arieiro-field-mast.png)

## Loose basalt on the summit trails

Arieiro, Ruivo and the ridge use the ground material on loose basalt. The chips have a sloping toe and a steeper fracture face. The UVs are in metres so one stone can show several grains while a pebble shows a fraction of one. The terrain and scree share the texture, shader and material lifetime.

Played the W6 ridge approach and deployed the field mast in Chrome on High. The 1032 × 626 expedition averaged 143 FPS across 926 frame intervals, p95 7.1 ms. The deployed scene still submitted 19 draws and 84,504 triangles. [Detail crops from the same group of rocks, original on the left](arieiro-basalt-comparison.jpg).

## Grass along the alpine approach

The three summit sites now fan twelve blades from each root crown. Outer leaves lean farther towards the ground and each blade shades from a dark base to a straw-coloured tip. Both faces are visible from the winding path. Seeded clump positions and triangle counts match the previous build.

[Matched detail from beside the W6 mast, original on the left](arieiro-trail-grass.jpg). Walking the approach and raising the mast in Chrome on High averaged 143.2 FPS at 1032 × 626 over 925 frame intervals, with p95 at 7.1 ms. The deployed view submitted 19 draws and 84,504 triangles. No shader or page errors were reported.

## Distant houses on simplified slopes

In the High collage island, an independent browser probe compared actual instance matrices to the indexed triangles of the drawn terrain blocks. It sampled the centre of each unique house more than 4,000 m along either world axis. Of 3,086 tested houses, 201 had their foundation bottom more than 25 cm above the ground and 111 had their wall top below ground. The largest air gap was 18.98 m at (4957.53, -342.60).

The island builder now anchors houses beyond the bay apron to the selected terrain triangles after planning their detail level. Both reported counts fell to zero in the same sample. This checks the centre of the footprint. [Same view with the worst house at its original and corrected heights](hillside-house-grounding.jpg). [View towards Funchal from the water](funchal-from-water.jpg).

A separate 128.3 m promenade ride at native 1920 × 1080 High averaged 141.9 FPS with a 7.1 ms p95 frame interval. The browser reported no shader or page errors.

## Hillside glazing by day and night

Backdrop houses now derive window columns from facade width and storeys from wall height. Both mesh detail levels share the pane mask for reflected daylight and occupied rooms at night. The pattern fades as a bay narrows from about 4.5 to 1.25 pixels across. This uses the existing instanced material and geometry.

[Same facade before, at 14:00 and at 22:00](hillside-windows.jpg). Also viewed the slopes from the water. A subsequent 125.2 m promenade ride at 1920 × 1080 High averaged 138.6 FPS with a 7.1 ms p95 frame interval. Chrome reported no shader or page errors.

## Roof junctions on the hillside

A bright strip followed the wall behind the pitched eaves. The full mesh now seats all four eave corners directly on the wall corners and the distant single-plane roof meets the wall tops. The 14- and 10-triangle levels preserve the medium terrain budget. Regression checks cover the roof corners and far plane elevation.

[Matched daytime detail, previous roof on the left](hillside-eaves.jpg). The game also rendered the night view and the approach from the water. A 122.5 m promenade ride at native 1920 × 1080 High averaged 140.3 FPS, p95 7.1 ms, without shader or page errors.

## Seaward bank of the mole

At the harbour entrance, ray samples hit a quay surface draped onto a face rising roughly 43 degrees near (303, 1724). Its slab joints extended down the embankment. The quay material now blends into the installed basalt texture on steep banks, with darker stone near the waterline. The slope mask excludes level paving and upright fittings. Two projections of the same texture interrupt the repeating rock pattern.

[Matched in-game detail from the water, before and after](mole-seaward-bank.jpg). On native 1920 × 1080 High, the fixed view from 86 m offshore averaged 144.0 FPS across 359 browser frame intervals, p95 7.1 ms. Both the near and offshore views rendered without page or shader errors.

## Moving coastal view from the mole to São Tiago

A camera 8 m above the water followed a 1,378 m route at 16:00. Four ten-second legs run from the mole past the harbour and the waterfront to the yellow fort. This accelerated camera pass exercises scene streaming and distant detail while the shore moves through the frame. It uses the production photo camera. [Start, midpoint and finish](offshore-route.jpg).

Native 3787 × 1921 High, Chrome on the discrete laptop GPU. Two consecutive runs in one session. Frame intervals include browser scheduling.

| Leg | Mean FPS, first / repeat | p95 ms, first / repeat | Intervals above 16.7 ms, first / repeat |
| --- | ---: | ---: | ---: |
| 1 | 133.2 / 133.8 | 13.8 / 13.9 | 14 / 0 |
| 2 | 116.5 / 126.7 | 13.9 / 13.9 | 9 / 0 |
| 3 | 116.2 / 115.0 | 14.0 / 14.0 | 10 / 5 |
| 4 | 121.1 / 120.5 | 13.9 / 14.0 | 10 / 2 |

The longest interval on the first pass was 55.7 ms near (406, 1747). Leg 3 had its longest interval at (1162, 1369) on both runs, 27.9 ms each time. These timings locate a repeatable stall but do not distinguish CPU work from GPU work or presentation delay. No page or shader errors were reported.

To run the coastal pass after the existing four scooter rides, serve the production build locally and run `uv run tools/measure_rides.py http://localhost:4173 --quality high --scale 1 --include-coast --prefer-discrete`. Add `--width 3787 --height 1921` for the wide viewport. The coast report records the worst interval and its endpoint coordinates for each leg.

The native 1920 × 1080 High CLI run completed all four scooter rides at 143.2–143.9 FPS. The subsequent coast legs averaged 142.9–144.0 FPS, each with p95 of 7.1 ms. Two of 5,747 offshore frame intervals exceeded 16.7 ms, both on the last leg, with a maximum of 34.7 ms.

## First close gull shadow on the offshore route

Shortened the native 3787 × 1921 High camera pass to x=1060–1190 on leg 3. On a fresh session the game callback took 33.6 ms when the first nearby gull entered the shadow pass. Of 57 CPU samples inside that callback, 39 landed in getProgramInfoLog through Three.js shadow rendering. Timing the draw directly identified harbour-gulls-lod0 at x=1157.5: 24.6 ms in the depth draw. Before the change, six passes produced a median GPU query of 8.52 ms and p95 of 9.23 ms. Lowering render scale to 0.75 reduced the median to 6.71 ms but left a 20.7 ms first-pass interval at the same location.

The loading pass now distinguishes opaque casters by their morph target layout and instanced morph texture. The gull shadow still renders. In a fresh build session its first depth draw took 0.5 ms, also the maximum across 404 submissions. All 63 frame intervals at x=1155–1165 on two passes were at most 14.0 ms. The overall passes still peaked at 27.8 and 20.9 ms elsewhere. A separate CPU profile showed on-demand road surface tessellation and road mesh simplification near x=1089; that is a separate source of first-pass work. Timing probes were confined to the diagnostic browser sessions.

## Medium-distance road mesh construction

On the same twelve road tiles in the production browser build, the median time to simplify the batch fell from 71.8 ms to 29.2 ms across nine runs per build. Buffer fingerprints matched for positions, normals, road attributes and triangle indices on all twelve tiles. A regression test covers rounded position cells and signed attribute seams.

On the offshore route at native 3787 × 1921, High, the longest frame interval was 27.8 ms on the first pass and 28.0 ms on the repeat. The first-pass maximum matched the previous build. The batch benchmark measures CPU work and does not establish an improvement in the worst rendered frame. The browser reported no errors.

## Offshore frame pacing by render scale

Repeated the 130 m leg at 3787 × 1921 on High, four passes in one fresh production browser session per scale. The camera followed the same time-based path at 34.5 m/s. These runs sampled animation-frame timestamps without the CPU profiler, per-draw hooks or GPU queries.

| Scene scale | Frame intervals | Over 16.7 ms | Longest interval |
| --- | ---: | ---: | ---: |
| 1.00 | 1,812 | 9 | 30.5 ms |
| 0.90 | 1,953 | 0 | 16.1 ms |
| 0.75 | 1,955 | 0 | 9.6 ms |

At native scale the worst interval returned near x=1091 on two passes. A separate instrumented run reached 29.6 ms near that point on both passes. The game callbacks immediately before those gaps took 5.0 and 6.2 ms; their GPU queries returned 8.67 and 8.35 ms. Neither measurement captures compositor presentation. Reducing the scene pixel count changed frame pacing on this route with the same High settings. These are detached-camera results on one machine. They do not establish a universal scale for driving or prove the cause of the native gaps.

## Ultrawide scooter rides at 90 percent scene scale

On the RTX 4080 Laptop GPU, Chrome D3D11, High, 3787 × 1921 viewport, fixed scene scale 0.90, four twelve-second mounted rides completed on the first attempt. All 6,225 sampled animation-frame intervals were under 16.7 ms. The tightest sampled clearance to the mapped road edge was 1.20 m on Arriaga. Each ride had four seconds to settle at its start before sampling.

| Ride | Travel (m) | Frames | Mean FPS | p95 (ms) | Maximum (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Promenade at 17:00 | 123.6 | 1,557 | 129.7 | 8.3 | 8.9 |
| Rua 5 de Outubro | 152.9 | 1,559 | 129.9 | 8.2 | 15.3 |
| Avenida Arriaga | 153.8 | 1,560 | 129.9 | 8.2 | 15.2 |
| Promenade at 19:00 | 122.5 | 1,549 | 129.0 | 8.3 | 9.1 |

[Endpoint screenshots in table order](ultrawide-scooter-90.jpg). The evening ride ended almost stationary. The benchmark now reports the number of intervals above budget and the scooter coordinates observed at the end of the longest interval. Endpoint screenshots and frame timing cannot rule out a transient visual cut earlier in a ride.

## Wide-orbit promenade braking and dismount sequence

On the production build, a mounted scooter accelerated west on the promenade for 6.1 seconds. The test set a 30 m orbit before departure and pressed E while moving. The game braked and switched to walking. The camera retained its normal controls throughout the handover. The viewport was 3787 × 1921 on High at 90 percent scene scale.

The browser screencast delivered 127 images. The [twelve selected views](promenade-dismount-sequence.jpg) are labelled in seconds relative to the first walking frame. The carriageway stays visible in the strip. The main camera's near plane measured 0.30 m across 504 sampled renders. Its largest displacement between consecutive samples was 0.129 m. The dismount occurred near camera coordinates (470, 9.65, 1132). No shader or page error was reported. This covers one approach and heading; the exact street and orbit from the original report are still unknown. Capture overhead makes this sequence unsuitable for measuring frame rate.

## Glazing on distant hillside houses

Previously, a wall turned entirely to plaster colour when its window bays became too small to resolve. The daylight material now blends each axis toward the mean glass coverage of a bay (38 percent horizontally and 44 percent vertically). A grazing view can still resolve the storeys after the windows have become too narrow to distinguish. This uses the existing instanced house meshes and material.

Compared the same hillside at 14:00 in both production builds at three camera distances. The [matched distant crops](hillside-window-coverage.jpg) show the subtle change on the pale walls. A 124 m promenade scooter ride on the revised build averaged 126.2 FPS at native 1920 × 1080 High with a p95 interval of 8.2 ms. The browser reported no shader or page errors.

## Painted settlements on slopes viewed at a grazing angle

At a fixed hillside camera the dashed rows remained visible with the instanced houses hidden. Removing the terrain shader's painted houses removed those rows. The previous pattern put a white facade on two opposite edges of every roof. The material now paints one facade, staggers adjacent rows, and blends the pattern into the mean occupied area as its projected width collapses. Terrain sampling and house meshes use the existing draw submissions.

[Matched hillside view at 14:00, before and after](hillside-grazing-angle.jpg). Roof marks remain visible on the facing hillside, while the thin rows on the foreground crest fade into the terrain. The revised production build completed a 122.7 m promenade ride at native 1920 × 1080 High, averaging 125.8 FPS with a p95 interval of 8.4 ms. No shader or page errors were reported.

## Parked vehicles follow the road grade

The kerb placement sampled road height at four points, but the parked body and its solid box only turned about the vertical. On a sloped street one axle could float while the other sank into the asphalt. Parked vehicles now take their pitch and roll from both axes of their footprint. Their three mesh levels, shadows and physics boxes share the rigid pose. It is calculated when placing the vehicles.

[Same parked sedan and camera before and after](parked-car-grade.jpg). The car near (475, 1003) sits on a longitudinal grade of about 4.8 percent. Tests project the four base corners onto a sloped plane in opposite parking directions and check the physics box against the rendered pose. A 144.2 m promenade ride on native 1920 × 1080 High averaged 127.6 FPS with a p95 frame interval of 8.5 ms. No shader or page errors were reported.

## Parked vehicles at marked pedestrian crossings

The green sedan near (475, 1003) had its rear axle over a zebra crossing. Parking now reuses the rendered road plans to reserve the painted segments and their sidewalk approaches in the vehicle footprint index. This also checks vehicles whose centres fall outside the markings but whose ends overlap them.

[Same crossing and camera before and after](parking-crossing.jpg). The production build left the crossing open. A 122.5 m promenade scooter ride at native 1920 × 1080 High averaged 128.6 FPS, with a p95 interval of 8.5 ms. The browser reported no page or shader errors.

## Sedan hubcaps from scooter height

Measured both axle centres and the four outer hub faces on the packed sedan. Six dark stamped openings and a slim metal edge now break up each solid silver disc. The new faces add 96 triangles to the near mesh and use its existing instanced material. The two distant detail levels retain their previous geometry.

[Same wheel with the new faces hidden and visible](sedan-hubcaps.jpg). A 154 m Arriaga scooter ride on the production build at native 1920 × 1080 High averaged 128.4 FPS with a p95 frame interval of 8.5 ms. The browser reported no shader or page errors.

## Flush pavement at the Arriaga crossing

The ordinary calçada kerb and basalt wave ran across the pedestrian entrance. Sidewalk segments at painted zebra crossings now carry the same crossing flag as the carriageway. The pavement material shows a flush threshold and a 60 cm ochre warning strip. The studs blend into the strip colour at distance. This uses the existing road mesh and physics.

[Matched views at the previously blocked crossing](crossing-landings.jpg). On native 1920 × 1080 High the player walked from (477.15, 999.25) across the marked road to (481.09, 1017.75). Over that 4.8-second walk the browser averaged 129.6 FPS, p95 8.3 ms, maximum interval 15.1 ms. No page or shader errors were reported.

## Combined street and camera regression run

The complete web suite passed 2,039 tests in 152 files in the current working tree at cbb501e. After the suite exited, Chrome ran four twelve-second mounted routes in the production build with a 3787 × 1921 viewport, High at fixed 90 percent scene scale on the discrete RTX 4080 Laptop GPU. All four rides stayed on the sampled carriageway and completed at the first attempt.

| Ride | Frames | Mean FPS | p95 (ms) | Maximum (ms) |
| --- | ---: | ---: | ---: | ---: |
| Promenade, afternoon | 1,552 | 129.3 | 8.5 | 16.2 |
| Rua 5 de Outubro | 1,550 | 129.1 | 8.4 | 15.4 |
| Avenida Arriaga | 1,546 | 128.8 | 8.5 | 15.9 |
| Promenade, evening | 1,552 | 129.3 | 8.4 | 9.1 |

All 6,200 animation-frame intervals stayed below 16.67 ms. The runs sampled about 550 m in total. The [four endpoint views](street-regression-rides.jpg) show the rider, scooter and road. This is a regression check on one machine and three streets, including a second lighting condition on the promenade.
## Avenida do Mar foreground clipping

The reported view faces east on Avenida do Mar e das Comunidades Madeirenses, towards the zebra crossing near world coordinates (1104.5, 1104.0). The curved building across the junction and the red-roofed hut on the seaward side identify the crossing.

On build e25ffa0, start mounted at (1074.0, 1103.65), face east, set the camera distance to 30 m and pitch to 0.24 radians, then ride towards the crossing and dismount with E. During this pass the camera near plane stayed at 0.30 m across 704 render samples, including the transition to walking. In the [view after dismounting](avenida-do-mar-dismount.jpg), the road and pavement extend to the bottom of the frame. This pass did not reproduce the reported cut.

The orange bar across the rear wheel was a separate issue. Hiding the navigation chevron alone exposed the number plate. Lowering the walking chevron and laying it flat separated it from the scooter in a repeat of the same ride and dismount. The [before and after crops](dismount-route-arrow.jpg) show the result.

A controlled replay reproduced the missing foreground while mounted. Two production builds used the same world and changed only the camera and occlusion modules to compare revision d499eed with the current rig. On the eastbound approach, the legacy near plane reached 24.95 m at x=1094.27. At x=1094.35 the current rig kept it at 0.30 m. The [paired gameplay captures](avenida-camera-comparison.jpg) show the abrupt cut across terrain, buildings and trees with the legacy camera on the left and the continuous street with the current camera on the right.

Frame pacing through the same mounted approach and dismount was measured in Chrome on an RTX 4080 Laptop GPU with a 3787 × 1921 viewport, High, pixel ratio 1. Each pass began after a 1.5-second settling period at the start position and included one second on foot. Values below measure browser animation-frame intervals.

| Scene scale | Passes | Intervals | Mean FPS per pass | Slowest p95 | Maximum | Intervals over 16.67 ms |
| --- | ---: | ---: | --- | ---: | ---: | ---: |
| 90% | 3 | 2,181 | 128.9–129.6 | 8.2 ms | 8.8 ms | 0 |
| 100% | 3 | 2,176 | 128.4–129.0 | 8.5 ms | 9.1 ms | 0 |

## Crossing paint in the wheel paths

The [paired street detail](zebra-paint-wear.jpg) shows the Avenida do Mar crossing from a fixed camera before and after tyre wear was applied to the paint. The asphalt grain shows through in the wheel paths. Three mounted approaches through dismount at native 3787 × 1921 on High (RTX 4080 Laptop GPU) recorded 2,175 animation-frame intervals, with a maximum of 9.1 ms.

## Waterfront pedestrian turnarounds

From a fixed camera overlooking the east Avenida do Mar crossing, track the same skinned walker through both ends of its path. Its horizontal position jumped 0.421 m in a single frame at both reversals. The signed walking direction also reversed the lateral lane offset. Using the path tangent for placement and the travel direction for facing reduced the two frame-to-frame movements to 0.0012 m and 0.0051 m in a repeat of the 2,800-frame observation.

A second replay tracked the same walker after rounding the turn. Each reversal covered 180 degrees over 0.83 seconds (109 and 110 measured angular steps). The largest change between consecutive frames was 2.79 degrees. A regression test checks both path ends at 60 Hz, including the slowdown and return to walking speed.

## Café window at night

At 21:30 near Barreirinha, the [matched eye-level crops](cafe-window-night.jpg) show the bottle labels and highlights, timber door casing and framed coastal print at two depths behind the mullion. These details use the existing façade material. The five-second close view at native 3787 × 1921, High, on the RTX 4080 Laptop GPU averaged 128.5 FPS, with a maximum animation-frame interval of 9.1 ms. Three repeat rides at the Avenida do Mar crossing stayed below 9.1 ms.

## Quay reflections from the stern

A night sweep from the three-master sampled 24 headings at 15-degree intervals. Previously, nearby bulbs beside the camera could take all six reflection slots ahead of lamps across the marina. Ranking the projected reflection centres restored six on-screen centres in the north-facing view (previously one) and six at 15 degrees (previously three). The [matched marina crops](quay-reflections-from-deck.jpg) show the added broken light on the water at 15 degrees. Ten-second deck pans at native 1920 × 1080 High on the RTX 4080 Laptop GPU averaged 128.2 FPS at blue hour and 128.7 FPS at night, with p95 intervals of 8.5 and 8.2 ms.

## Propeller wash on the harbour turn

The ferry and liner now leave propeller foam along their stern track. The ocean material uses the stern positions from half and one hull length earlier on the route, with the existing speed fade towards the berth. A regression test independently sampled the ferry's stern during the approach. The [matched aerial views](ferry-turning-wake.jpg) use the same timetable instant, 173 seconds into the ferry cycle. A ten-second browser replay of the turn averaged 129.1 FPS at native 1080p on High (RTX 4080 Laptop GPU), with an 8.9 ms maximum frame interval.

## Ferry upper deck and bow

The [matched approach and berth views](ferry-upper-deck.jpg) show the glazed wheelhouse, radar, six life-raft canisters and the rail following the rising bow. The aft passenger deck has four benches and the foredeck has two mooring bollards. The ferry renders as one mesh with 2,320 triangles. A ten-second replay of its harbour turn at native 1080p on High averaged 129.7 FPS, with an 8.8 ms maximum frame interval on the RTX 4080 Laptop GPU.

## Passenger ferry after dusk

From quay height at 22:00, [the same berthed ferry before and after](ferry-cabins-at-night.jpg) shows warm groups of passenger windows and a dimmer wheelhouse. The daylight cycle controls the window emission. The complete boat remains one mesh with 2,326 triangles. A ten-second nighttime replay of the harbour turn at native 1080p High on an RTX 4080 Laptop GPU averaged 128.8 FPS with a maximum 9.0 ms browser frame interval.

## Visiting cruise liner after dusk

The [22:00 quayside comparison](liner-cabins-at-night.jpg) shows the liner's lit passenger decks against Funchal. The existing albedo maps distinguish the blue glazing from the white hull. The bridge, portholes, promenade and cabin rows use different light levels driven by the daylight cycle. A second browser check beyond 290 m on Low confirmed that LOD1 was active and shared the five window materials with LOD0. A ten-second night approach replay at native 1080p High on the RTX 4080 Laptop GPU averaged 129.3 FPS, with a maximum frame interval of 8.8 ms.

## Western berth retaining bank

At (60, 6, 1529) the foreground ray hit the draped harbour paving over the terrain. Its steep faces now carry staggered basalt courses with slight tone differences between stones. Interpolated surface normals soften the transition into paving. The [matched water-side crops](west-berth-basalt.jpg) show the material change on the same geometry. A ten-second tracking shot along the bank at native 1080p High averaged 128.8 FPS with a 9.0 ms maximum frame interval on the RTX 4080 Laptop GPU.

## Integrated graphics on the Avenida do Mar scooter crossing

Chrome's active WebGL renderer identified the Intel UHD Graphics (0xA788), using D3D11. At a 1920 × 1080 viewport on Auto, four sessions ran in A/B/B/A order, three rides per session. Each ride started at (1074, 1103.65) at 14:00 with a 30 m camera orbit, crossed 25 m under throttle, and ended with a dismount. The comparison changed only the frame-time percentile used for automatic resolution. The figures below aggregate the recorded animation frame intervals for each setting.

| Frame-time percentile driving Auto | Sampled intervals | Average FPS | p95 frame interval | Intervals over 20 ms | Mean scene scale |
| --- | ---: | ---: | ---: | ---: | ---: |
| 80th | 2188 | 64.8 | 22.5 ms | 6.95% | 0.82 |
| 90th | 2275 | 67.4 | 16.6 ms | 3.12% | 0.79 |

The integrated GPU uses the 90th percentile. The mean scene scale is relative to the pixel-budgeted render size, which was 0.822 times the viewport dimensions. This comparison measures a short daytime crossing. It does not establish sustained 60 FPS across Funchal. To repeat the longer ride benchmark on hybrid Windows systems, pass the adapter LUID from the current machine's Chrome GPU page and `--expect-gpu integrated` to `tools/measure_rides.py`.

With the change in the production build, the four 12-second rides all finished inside the mapped roads on their first attempt. Average FPS / p95 interval was 71.6 / 20.6 ms on the daytime promenade, 74.0 / 14.1 ms in the centre, 70.8 / 14.2 ms on Arriaga, and 75.3 / 14.1 ms on the evening promenade. The hardware check rejected a separate run that requested discrete graphics while Chrome was using the Intel UHD.

## Daytime promenade GPU breakdown on Intel UHD

Four 12-second rides at Auto in a 1920 × 1080 viewport covered 150–154 m each. Across successive 25 m sections, 3.3%, 4.8%, 4.0%, 4.5%, 3.4% and 5.0% of intervals exceeded 20 ms. All six sections saw slower frames. Position and render scale were sampled every 200 ms.

Separate timer-query runs measured median GPU time of 8.44 ms for the perspective scene and 1.51 ms for the final screen pass. These timings exclude presentation. In a separate draw-level sample, roads averaged 1.82 ms, buildings 1.72 ms and vegetation 1.42 ms per sampled frame. Asphalt accounted for about 0.86 ms in a follow-up road-material profile. Per-draw queries can affect scheduling, so those figures are for prioritizing work.

Asphalt now evaluates the two paint-weathering noise functions only where a marking covers the pixel. The tyre falloff explicitly squares its signed offset. A paired shader replay at fixed Low, 0.65 scene scale, kept the asphalt geometry, draw order and camera pose identical. Median GPU time for the asphalt draws went from 0.712 to 0.672 ms on the avenue and from 0.727 to 0.662 ms at the [waterfront crossing](avenida-crossing-asphalt.jpg). The direct scene RGB captures with and without the paint branch were pixel-identical at both poses. The two shaders both used explicit squaring for that comparison.

In the production build all four Auto rides completed at the first attempt. Average FPS / p95 frame interval was 71.8 / 20.7 ms on the daytime promenade, 78.5 / 14.0 ms in the centre, 71.8 / 14.1 ms on Arriaga and 73.7 / 14.0 ms on the evening promenade. The material improvement is measurable in isolation; the full daytime run still exhibits missed frames.

## Milky Way from the carrack

At 00:30 the [view from the stern looking out to sea](milky-way-from-stern.jpg) shows a dark dust lane winding along the brighter stellar band. Both use the existing three-dimensional noise field in star coordinates. The shader tapers the light at the edges of the band and skips the four-octave dust calculation beyond them.

In the same south-facing shot on Intel UHD Graphics at a 1920 × 1080 viewport, Low, fixed 0.75 scene scale, alternating the previous and current shaders gave median sky draw times of 2.686 and 2.441 ms. At 13:00 the corresponding times were 1.732 and 1.732 ms and the two direct scene RGB captures matched exactly. A separate ten-second Auto pan from the stern averaged 87.3 FPS with a 14.0 ms p95 frame interval.

## Visiting cruise liner exhaust

The [matched shots at the berth](liner-funnel.jpg) show the original funnel on the left and the new model on the right. Four recessed exhaust mouths stand at two heights above a charcoal plinth. Both sides of the casing have intake vanes. The geometry shares the existing hull paint draw, with 610 additional triangles nearby and 422 at distance. A harbour check at 290 m confirmed the distant model was active and all six materials were shared between levels.

During a ten-second daylight approach at native 1920 × 1080 High, the RTX 4080 Laptop GPU averaged 140.7 FPS with an 83.3 ms longest interval. In a separate run at the same viewport on Intel UHD Auto, the approach averaged 66.0 FPS with a 20.9 ms p95 interval. This route still misses some 60 FPS presentation deadlines.

## Cruise liner bow wave

The [matched waterline crops](liner-bow-foam.jpg) show the previous approach on the left and the new bow wave on the right, 135 seconds into the visit. Intersections of the packed hull triangles with the sea plane put the stem about 61 m forward of the origin and the full waterline half-beam near 9.6 m. A narrow foam edge now follows that curve, with an intermittent second crest spreading away from the bow. Both fade with the ship's speed. At the berth the browser showed the wake switching to the departing ferry's own profile.

A ten-second daylight approach at native 1920 × 1080 High averaged 141.8 FPS on the RTX 4080 Laptop GPU with a longest frame interval of 69.5 ms. At the same viewport on Intel UHD Auto the approach averaged 68.4 FPS with a 20.8 ms p95 interval and a 34.7 ms maximum.

## Passenger wake GPU bounds

The ocean skips the four stern-segment distance calculations outside the padded bounds of the stern track. Water outside both that area and the bow-wave envelope skips the foam calculation. The stern bound includes the control point of the quadratic through the three stern positions and enough padding for the largest ripple displacement.

On Intel UHD at a 1920 × 1080 viewport, fixed Low, scene scale 0.75, alternating bounded and unconditional shaders gave the following median ocean draw times. The camera looked down over the moving stern at the same timetable instant for each shader. Direct scene RGB captures matched pixel for pixel in all four comparisons.

| Vessel and elapsed visit time | Unconditional | Bounded |
| --- | ---: | ---: |
| Liner, 135 s | 1.482 ms | 1.203 ms |
| Liner, 173 s | 1.441 ms | 1.345 ms |
| Ferry, 135 s | 1.176 ms | 0.949 ms |
| Ferry, 173 s | 1.468 ms | 1.311 ms |

The ten-second liner approach on Intel UHD Auto averaged 69.2 FPS with a 20.8 ms p95 frame interval and a 41.6 ms maximum.

## Hillside roofs from the waterfront

The [matched waterfront crops](hillside-roofs-from-quay.jpg) show the former backdrop on the left and the revised hillside on the right. Four triangles form the roof of each far house. Their peak uses the same instance height as its more detailed roof, and the eaves still meet the walls. The exposed footing below the ground floor takes a darker basalt colour on steep slopes. Each far house uses 12 triangles, up from 10. Near houses use 14 and the house cells retain their original draw count.

A ten-second sweep from the quay across the hillside at 16:00 averaged 73.9 FPS on Intel UHD Auto at a 1920 × 1080 viewport, with a 14.1 ms p95 frame interval. The comparison crop is enlarged to make the change in the distant skyline visible.

## Hillside roof transitions

As the camera moves away, detailed ridge ends now converge on the distant roof peak. The blend finishes by the distance at which a returning cell can switch back to its detailed geometry. Both meshes keep the same eaves and wall faces.

A production browser traversal crossed both distance thresholds of a 1,404-house cell with a 1,428 m view-adjusted reference distance. The cell switched to the distant mesh at 1.10 times that distance and back at 0.90. In separate fixed-camera RGB comparisons, rendering the previous detailed ridges instead of the distant mesh in the far cells changed 632 pixels from the quay and 28 from the waterfront. With the ridge blend both comparisons were pixel-identical. A ten-second hillside pan on Intel UHD Auto at a 1920 × 1080 viewport averaged 71.8 FPS with a 14.1 ms p95 frame interval.

## Hillside windows after dark

The [matched 22:00 views from the quay](hillside-windows-at-night.jpg) compare the previous hillside on the left with the filtered window emission on the right. As the projected window spacing falls below one pixel, each wall retains the mean light from its glazed area and occupied rooms. Roofs and exposed foundations receive no window emission. At zero occupancy the shader also turns off the small set of houses whose random seed evaluates to exactly zero.

The two direct scene captures at 1920 × 1080 differed in 5,516 pixels at 22:00 and eight at 14:00. A ten-second night pan on Intel UHD Auto at the same viewport averaged 77.6 FPS with a 14.0 ms p95 interval.

## Street-level shop windows on Low

The [matched crops from Barreirinha](low-shop-depth.jpg) show the previous window on the left and the projected back wall and doorway on the right. The counter and bottles occlude the room behind them. Chrome rendered the cafe and street views on Intel UHD at 1920 × 1080, Low, fixed scale 1, at 19:48 game time without shader or page errors. These still captures verify appearance only.

### Frame pacing with the projected rooms

On build fca0c48, Chrome used Intel UHD Graphics (0xA788) with D3D11 and a 1920 × 1080 viewport on Auto. Each row is one 12-second mounted ride after four seconds at its start point. All four passed the road clearance check on the first attempt.

| Ride | Distance | Mean FPS | p95 interval | Frames over 16.7 ms |
| --- | ---: | ---: | ---: | ---: |
| Promenade | 160 m | 71.6 | 14.1 ms | 3.7% |
| Rua 5 de Outubro | 156 m | 81.7 | 14.0 ms | 2.0% |
| Arriaga | 154 m | 71.4 | 14.1 ms | 3.6% |
| Evening promenade | 137 m | 71.4 | 14.1 ms | 3.5% |

At fixed Low scale 1, GPU timer queries compared the previous flat room with the projected room at the same two camera positions used for the visual check. Both variants used the current opaque counter. The median summed building draw time increased from 8.78 to 8.94 ms at the cafe and from 11.78 to 12.01 ms on the street. Each pose supplied 127 complete flat-room samples and 130 projected-room samples, alternating in five-frame blocks. These timings cover the main building material, while the ride intervals above include the whole scene and adaptive resolution.

### Window shading on opaque stucco

The residential facade shader uses its filtered opening coverage to skip the interior when the opening occupies none of the pixel. Recessed shutter slats and individual panes now perturb the lighting normal in proportion to their visible coverage.

On Intel UHD, alternating the original and revised materials at fixed Low scale 1 reduced median main-building GPU draw time from 9.01 to 8.45 ms at the cafe and from 12.02 to 11.43 ms on the street (127 original and 130 revised frames per view). Direct scene comparisons at 1577 × 887 showed zero pixels with a rounded luminance difference on Low. On High, 11,870 pixels at the cafe and 17,165 on the street changed, all by less than eight luminance levels out of 255. Both tiers rendered without a shader or page error.

### Repeated rides and offshore approach

On build 60c3c39, Chrome on Intel UHD Auto at 1920 × 1080 rode the four routes twice in a single session, repeating the routes in reverse order. Each ride covered 144–155 m. The promenade averaged 71.0 and 70.5 FPS, the centre 77.1 and 74.2, Arriaga 73.0 and 72.8, and the evening promenade 71.4 and 72.6. Seven rides had p95 intervals of 14.0–14.1 ms. The second daytime promenade ride had a 20.7 ms p95.

The same session then followed the coast from deck height towards São Tiago. The four ten-second legs averaged 71.8, 66.7, 69.7 and 73.3 FPS. On the second leg from (535, 1665) to (845, 1470), 105 of 667 intervals exceeded 16.7 ms. That leg is the clearest remaining pacing issue in this run.

### Shopfront roller shades after dark

The [paired street crops at 21:00](shopfront-evening-shade.jpg) show the same windows with the previous and revised interior emission. The fabric now takes diffuse light across the covered part of the glass. In a simultaneous-state Low shader comparison the street view changed in 7,498 pixels of rounded luminance. The control view of the Barreirinha cafe was identical in RGB. Both views rendered without a shader or page error.

### GPU cost looking inland from the second offshore leg

At one-quarter and three-quarters of the second leg, the camera faced inland from deck height at 16:00. Chrome used Intel UHD, Low, fixed scene scale 0.65, and a 1920 × 1080 viewport. Disjoint timer queries sampled 16 frames per stationary pose. The table reports median summed draw time per material in milliseconds.

| Material | First pose | Second pose |
| --- | ---: | ---: |
| Terrain | 4.89 | 4.32 |
| Buildings | 4.51 | 4.40 |
| Backdrop collage | 1.36 | 1.33 |
| Final post-processing | 1.33 | 1.34 |
| Sky | 0.63 | 0.62 |
| Ocean | 0.39 | 0.38 |

Two terrain variants were compared against the original shader in alternating five-frame blocks (126 control and 130 variant samples per pose). Restricting the flat-material loop to sand and pebbles at full sea coverage increased terrain draw time by about 0.04 ms at both poses. A constant-bound arithmetic blend for distant layers using mean colours increased it by 0.17 ms at both. Both trials were removed. The fixed-view profiles identify expensive draws, but do not assign individual missed frames on a moving route to those draws.

### Tiled roof terraces at distance

The 30 cm roof tiles used to retain independent colour tints even when multiple tiles projected into one pixel. Their colour variation now fades to its mean using the same pixel footprint as their joints. The [matched rooftop crops](terrace-tile-filter.png) show the original on the left and the filtered material on the right at twice the captured size.

A production Chrome comparison at 16:00 on Intel UHD, Low, fixed scale 1 captured both shaders at the same instant. In the elevated city view, 67,827 of 1,398,799 pixels changed in rounded luminance, all by less than eight levels out of 255. The second offshore leg at its three-quarter point was identical in RGB. The shader produced no page or compilation errors. These fixed views check the visual effect, not the frame rate of a moving ship.

### Pixel load during the second offshore leg

On build b7f7c17, Chrome on Intel UHD traversed the same ten-second leg at deck height from (535, 1665) to (845, 1470), at 16:00. Each fixed scale ran in two separate page loads, with two traversals per load, in A/B/B/A order. The viewport was 1920 × 1080 and the base pixel ratio was 0.822. Both scales used Low. Scene dimensions were approximately 1025 × 577 at 0.65 and 867 × 488 at 0.55.

| Fixed scene scale | Frame intervals | Mean FPS | p95 interval | Over 16.7 ms |
| --- | ---: | ---: | ---: | ---: |
| 0.65 | 2236 | 55.8 | 23.6 ms | 33.6% |
| 0.55 | 2561 | 64.0 | 22.3 ms | 7.1% |

A second A/B/B/A run repeated the route on Auto and changed only the integrated controller's load percentile. At the current 90th percentile, four passes averaged 65.8 FPS with 140 of 2633 intervals over 16.7 ms and a mean sampled scale of 0.529. At the trial 92.5th percentile they averaged 65.9 FPS with 132 of 2636 over budget and a mean scale of 0.528. Variation between repeated passes exceeded the difference between controllers. The existing percentile was retained. No shader or page errors occurred. These are animation-frame intervals on one GPU and route.

### Sharpening the enlarged scene

The final pass filters five HDR samples. Operating on the complement of compressed radiance saves one multiplication per channel per tap, while preserving the normalized filter and its contrast bounds. In Chrome on Intel UHD at fixed Low scale 0.65, GPU timer queries alternated the two shaders in five-frame blocks, with 100 samples per variant and pose.

| View | Previous final pass | Revised final pass | Changed output channel values | Largest difference (8-bit) |
| --- | ---: | ---: | ---: | ---: |
| Harbour at 16:00 | 1.335 ms | 1.239 ms | 366 | 1 |
| City street at 22:00 | 1.336 ms | 1.240 ms | 269 | 1 |

Each pixel comparison graded the same scene texture with both programs. Two ten-second traversals of the second offshore leg in the rebuilt client averaged 64.2 and 64.5 FPS on Intel UHD at fixed Low scale 0.55. Their p95 intervals were 22.3 and 21.6 ms. No shader or page errors were reported. Separate trials interpolating sample coordinates or packing the scene into a 32-bit HDR target did not reduce median GPU time on this adapter.

### Shore foam viewed along the basalt shelf

The moving foam lip samples bubble coverage at four positions across each shoreline pixel. The positions follow the projected footprint on the water, including its long axis at grazing angles. The [enlarged crops from Barreirinha](barreirinha-shore-foam.png) show the previous single sample, the new filter and a 64-sample reference, from left to right.

On Intel UHD, five camera positions and wave phases per approach were rendered at fixed Low scale 0.65. The reference integrated only bubble coverage over an 8 × 8 grid in each pixel. Summed absolute RGB error against it fell by 77.6% from deck height near São Tiago, 79.9% off the beach and 92.4% off the baths. Median GPU time for the ocean draw changed from 0.395 to 0.396 ms at deck height and from 0.269 to 0.309 ms at the baths. A separate ten-second moving view of the baths on Auto at 1920 × 1080 averaged 65.5 FPS with a 16.5 ms p95 interval. No shader or page errors occurred in these checks.

### Foam sampling outside the wash

The filtered foam now runs only at depths between −0.12 and 0.73 metres. Its wash reaches at most 0.72 m and the lip fades completely by 0.56 × reach + 0.16 m. Below the lower bound its coverage is already zero.

In Chrome on Intel UHD at fixed Low scale 0.65, all 15 paired RGB captures matched exactly across the deck, beach and baths approaches at five successive wave phases. Alternating the original and bounded shaders in five-frame blocks yielded 126 original and 130 revised ocean draw samples per pose. Median time fell from 0.311 to 0.257 ms at the baths and from 0.381 to 0.378 ms off São Tiago. These timings cover the ocean draw alone.

### Moonlight on the Atlantic

The ocean and inland water now use the sky's lunar direction. The lit fraction, horizon fade and daylight determine the strength of their moon glint. Previously the water placed its own moon opposite the sun at a fixed elevation of about 37 degrees.

A production Chrome check sampled the sky and ocean uniforms at every whole hour of the game day. All 24 direction pairs matched, and the ocean's moonlight was zero at every sample with the moon below −0.02 in vertical direction. The [02:00 view from the water](moon-over-water.jpg) shows the reflection aligned with the low moon. The check reported no page or shader errors.

Before the lunar change, two full 40-second deck-height passes on build cb15d62 covered the harbour approach through São Tiago on Intel UHD Auto at a 1920 × 1080 viewport. Across the eight ten-second legs the mean ranged from 65.5 to 70.8 FPS. The second leg recorded the most intervals above 16.7 ms on both passes (33 of 655 and 28 of 707). The longest individual interval was 59.4 ms on the first leg of the repeat.

### Marina lamp reflections on Low

Up to three nearby quay lamps cast broken reflections on Low, selected from the same bulb positions and colours as the higher tiers. The projected trail stays finite when the eye passes directly above a bulb. The [matched 23:15 stern crops](low-marina-lamps.jpg) show the previous water on the left and the revised reflections on the right.

In Chrome on Intel UHD at fixed Low scale 0.65, the median ocean draw at night took 0.157 ms with the old shader and 0.161 ms with three lights. By day the selected count fell to zero. On the final build, two ten-second camera pans from the stern at a 1920 × 1080 viewport on Auto averaged 71.5 FPS at blue hour and 70.0 FPS at night. Both had a 16.3 ms p95 interval. Neither pan reported a page or shader error.

## Waterfront landmarks on integrated graphics

Low now loads the existing 24,324-byte waterfront reflection atlas. In the [matched daylight views of São Tiago](low-fort-reflection.jpg), the ochre silhouette appears below the battery on the right. At fixed 0.65 scene scale on Intel UHD, median ocean draw time at the fort rose from 0.382 to 0.440 ms by day and to 0.439 ms at night. Offshore it rose from 0.381 to 0.422 ms with zero landmark weight.

Two 40-second night runs along the coast on Auto at a 1920 × 1080 viewport averaged 64.8–73.2 FPS across the individual ten-second legs, compared with 64.5–69.9 before. The slowest frame took 31.3 ms and the slowest leg's p95 was 22 ms. Both updated runs completed without page or shader errors.

## Night reflection below São Tiago

The sea battery now supplies its painted wall material to the eight-angle daylight bake. An emission-only exposure in the spare atlas row captures the four uplights behind the same occluding geometry. At runtime the water follows the daylight control used by the wall. The atlas grew by 1,524 bytes. The [matched night views](fort-night-water.jpg) compare the same water and camera with reflected emission disabled and enabled.

On Intel UHD, at fixed Low scale 0.65, alternating GPU queries at the fort measured median ocean draw time of 0.443 ms without the emission branch and 0.465 ms with it at night. A separate 40-second production camera traversal along the coast at 23:15 on Auto, 1920 × 1080 viewport, averaged 66.2–73.8 FPS per ten-second leg. The approaching-fort leg had a 14.1 ms p95 frame interval. The slowest frame on the full route took 34.7 ms. No shader or page errors were reported.
