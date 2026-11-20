/** Spatial index answering "is this point on a road?". Pure functions. */
import type { RoadPlan } from './network';

/** Whether (x, z) lies on an indexed road, widened by margin metres. */
export type OccupancyTest = (x: number, z: number, margin?: number) => boolean;

interface Segment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  half: number;
}

/** Index the centre lines of the plans that pass the filter. */
export function createOccupancy(
  plans: readonly RoadPlan[],
  filter: (plan: RoadPlan) => boolean,
  cellM = 32,
  maxMarginM = 6,
): OccupancyTest {
  const cells = new Map<string, Segment[]>();
  for (const plan of plans) {
    if (!filter(plan)) continue;
    const half = plan.style.widthM / 2 + plan.style.sidewalkM;
    const reach = half + maxMarginM;
    for (let i = 0; i < plan.line.length - 1; i += 1) {
      const [ax, az] = plan.line[i];
      const [bx, bz] = plan.line[i + 1];
      const segment: Segment = { ax, az, bx, bz, half };
      const c0 = Math.floor((Math.min(ax, bx) - reach) / cellM);
      const c1 = Math.floor((Math.max(ax, bx) + reach) / cellM);
      const r0 = Math.floor((Math.min(az, bz) - reach) / cellM);
      const r1 = Math.floor((Math.max(az, bz) + reach) / cellM);
      for (let r = r0; r <= r1; r += 1) {
        for (let c = c0; c <= c1; c += 1) {
          const key = `${c},${r}`;
          const list = cells.get(key);
          if (list) list.push(segment);
          else cells.set(key, [segment]);
        }
      }
    }
  }
  return (x, z, margin = 0) => {
    const list = cells.get(`${Math.floor(x / cellM)},${Math.floor(z / cellM)}`);
    if (!list) return false;
    const extra = Math.min(margin, maxMarginM);
    for (const s of list) {
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const len2 = dx * dx + dz * dz || 1;
      const t = Math.min(Math.max(((x - s.ax) * dx + (z - s.az) * dz) / len2, 0), 1);
      if (Math.hypot(s.ax + dx * t - x, s.az + dz * t - z) <= s.half + extra) return true;
    }
    return false;
  };
}
