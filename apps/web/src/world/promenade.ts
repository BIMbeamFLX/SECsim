import type { Road, Vec2, WorldMeta } from './format';

/** Fit the paved palace approach between the Avenida do Mar kerb and the inland grade. */
export function gradePalaceWalk(meta: WorldMeta, heights: Float32Array): void {
  const { cols, cell_x_m: dx, cell_z_m: dz } = meta.grid;
  const west = -meta.size_m.x / 2, north = -meta.size_m.z / 2;
  for (let col = Math.ceil((382 - west) / dx); west + col * dx < 581; col++) {
    const x = west + col * dx;
    // The surveyed avenue bends at Zarco. Anchor on the first grid row inside its north kerb.
    const avenueZ = 1121.23 + (520.94 - x) * (x < 520.94 ? 0.208 : 0.106);
    const kerb = Math.ceil((avenueZ - 3.2 - north) / dz);
    const inland = kerb - 5;
    const low = heights[kerb * cols + col], high = heights[inland * cols + col];
    const shoulder = Math.min(1, (x - 382) / 20, (581 - x) / 24);
    for (let row = inland + 1; row < kerb; row++) {
      const t = (kerb - row) / (kerb - inland);
      const grade = low + (high - low) * t;
      const i = row * cols + col;
      heights[i] += (grade - heights[i]) * shoulder;
    }
  }
}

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
