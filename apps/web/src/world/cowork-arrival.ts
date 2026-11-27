import type { Road, WorldLocation } from './format';

/** Streets on the approach from the flat, including the game's cobbled courtyard access. */
export const COWORK_RIDE_WAYS = [
  'w138646212', 'w167229222', 'w433302305', 'w432996639', 'w432996640',
  'w167023051', 'w27354418', 'cowork-courtyard',
];

/** Connect the playable cowork courtyard to Rua das Cruzes via the Beco da Levada and the south gate. */
export function addCoworkAccess(roads: Road[], locations: WorldLocation[]): void {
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
}
