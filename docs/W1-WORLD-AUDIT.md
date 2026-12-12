# Week 1 world audit

Inspected Funchal at street level and from above in headless Chrome, low quality, 1080 × 625, local theme, midday. Coordinates are world X/Z in metres.

| Location | What went wrong | Change |
| --- | --- | --- |
| Cowork south gate (159, 756) to Rua da Carreira (139, 907) | The gap between two facades narrowed below a metre. The mapped passage farther downhill was a solid building. | Paved a 3.2 m descent, graded the bend, set back three facades and opened the passage along the fourth building. Rendering, route finding and static collisions use the same layout. |
| Cowork grill (153, 729) | A timber post obscured the drum grill. The low-detail picnic tables lost legs and planks. | Moved the posts away from both grills. Rebuilt the simple table from closed boards with the original wood texture, 132 triangles per table. |
| Lido (−1810, 2278) | The stairs beside the chase dropped to the beach raster and climbed back up the cliff. A stray tread interrupted the landing. | Routed the neighbouring walk along the upper ledge, kept the stairs on the inland side and paved the landing flush. |
| Ponte do Mercado (999, 904) | The bank links ended square against a curved deck. Paving intruded into the lane and a narrow gap exposed water. | Matched the link edges to the deck, aligned the west pavement join and trimmed paving under the bridge. |

## Beco da Levada roof hop

Ride out through the south gate and turn west. Approach the striped ramp at
(143, 765.5) without a trailer, holding W and Shift. The launch clears the
tiled house and covers 42 m in 3.2 seconds, ending at the painted line at
(92, 765.5). Tap A or D in the first half of the flight to spin. The route
and landing are assisted. The normal road stays open alongside the ramp.

## Verification

Run `pnpm --filter @secsim/web exec vitest run w1-world.test cowork-tech.test realworld.test bridge-ground.test santa-luzia.test roads.test landmarks.test walk.test` with the Funchal bake installed. The downhill test computes foot and ride routes, then checks static Rapier clearance, grade and walkability at intervals of at most 40 cm on three parallel tracks. It does not simulate moving traffic.

A live scooter run held X at 159.25 from Z 742.2 through Z 847.02 with ground contact and an on-road position at the last sample. Separate keyboard runs covered the striped ramp, both spin directions and the bypass.

The market stalls, Anadia, Bettencourt, Ferreiros, the Lido rental stand and the west promenade were also inspected. Remaining details include the uneven bank edge downstream of Ferreiros and some steep-street windows partly below grade. A thin seam remains at the east end of Ponte do Mercado. These captures cover the Week 1 corridor on low quality only.
