import type { Building, Road, WorldLocation, WorldMeta } from './format';

/** Streets on the approach from the flat, including the game's cobbled courtyard access. */
export const COWORK_RIDE_WAYS = [
  'w138646212', 'w167229222', 'w433302305', 'w432996639', 'w432996640',
  'w167023051', 'w27354418', 'cowork-courtyard',
  'cowork-descent', 'w700560170', 'w700560171', 'w700560172',
];

/** Connect the playable cowork courtyard to Rua das Cruzes via the Beco da Levada and the south gate. */
export function addCoworkAccess(
  roads: Road[], locations: WorldLocation[], buildings: Building[], meta: WorldMeta, heights: Float32Array,
): void {
  const cowork = locations.find(place => place.nr === 2);
  const entrance = roads.find(road => road.id === 'w432996640')?.points[0];
  if (!entrance || !cowork || Math.hypot(cowork.x - 174.04, cowork.z - 728.02) > 1) return;
  roads.push({
    id: 'cowork-courtyard', kind: 'service', width_m: 2.7, surface: 'sett',
    bridge: false, tunnel: false,
    points: [entrance, [97, 717], [90, 725], [88.8, 735], [89, 741], [93, 746],
      [106, 746], [119, 759], [125, 760], [136.53, 758.1], [145, 759], [155, 759],
      [159.25, 756], [159.25, 742.1], [161, 740.6], [164.4, 740.3]],
  });

  const passage = roads.find(road => road.id === 'w700560171');
  const block = buildings.find(b => b.id === 'r14169170');
  const { cols, rows } = meta.grid;
  if (!passage || !block || cols !== 587 || rows !== 747) return;

  // The mapped covered passage was baked as one solid six-storey building.
  // Open the east side as a lane. Use the same outlines for walls, navigation and physics.
  block.ring = [[119.35, 877.34], [122.47, 901.16], [136.4, 902.56], [136.4, 878.0],
    [135.98, 878.01], [135.56, 876.66], [134.83, 873.13], [133.24, 866.09],
    [127.46, 867.24], [127.75, 876.42]];
  passage.tunnel = false;
  for (const building of buildings) {
    // Set back only the facades pinching the two lanes below the courtyard.
    if (building.id === 'w1108198298') {
      for (const p of building.ring) p[0] = Math.min(p[0], 137.3);
    } else if (building.id === 'w1108198326') {
      for (const p of building.ring) p[0] = Math.min(p[0], 156.9);
    } else if (building.id === 'w1108198149') {
      for (const p of building.ring) p[0] = Math.max(p[0], 161.6);
    }
  }
  roads.push({
    id: 'cowork-descent', kind: 'service', width_m: 3.2, surface: 'sett',
    bridge: false, tunnel: false,
    points: [[159.25, 756], [159.25, 848], [158.7, 855], [156, 862], [151, 867],
      [143, 872], passage.points[passage.points.length - 1]],
  });

  // The old tunnel grading left a ridge across the bend. Ease the two lanes
  // into the street, holding each pair of wheel tracks level across the slope.
  for (const col of [310, 312]) {
    const top = 471 * cols + col, bottom = 484 * cols + col;
    const start = (heights[top] + heights[top + 1]) / 2;
    const end = (heights[bottom] + heights[bottom + 1]) / 2;
    for (let i = 0; i <= 13; i++) {
      const t = i / 13;
      const y = start + (end - start) * t * (1.4 - 0.4 * t);
      heights[top + i * cols] = heights[top + i * cols + 1] = y;
    }
  }
}
