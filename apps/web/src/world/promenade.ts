import type { Road, Vec2 } from './format';

/** Align the upper beach walk and carry intersecting streets' shared nodes with it. */
export function straightenPromenade(roads: Road[]): void {
  const walk = roads.find(road => road.id === 'w453711416');
  if (!walk) return;
  const [east, west] = [walk.points[0], walk.points[walk.points.length - 1]];
  const aligned = new Map<string, Vec2>();
  for (const point of walk.points.slice(1, -1)) {
    const x = point[0];
    const fraction = (x - west[0]) / (east[0] - west[0]);
    const setback = 1.6 * Math.max(0, Math.min(1, (x - west[0]) / 10, (east[0] - x) / 10));
    // Ease past the projecting seafront building while retaining the junctions at both ends.
    const frontage = 2.0 * Math.max(0, Math.min(1, (x - 1205) / 48, (1310 - x) / 26));
    aligned.set(point.join(','), [x, west[1] + fraction * (east[1] - west[1]) - setback + frontage]);
  }
  for (const road of roads) {
    for (let i = 0; i < road.points.length; i++) {
      const replacement = aligned.get(road.points[i].join(','));
      if (replacement) road.points[i] = replacement;
    }
  }
}
