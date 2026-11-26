/**
 * Roof lookup for line of sight: which building stands at a point and how tall it is.
 * world/footprints.ts answers only inside or outside; this index keeps the heights.
 */
import type { Building, Vec2 } from '../world/format';

/** A building under a point. */
export interface Roof {
  /** Index of the building in the list the index was built from. */
  id: number;
  /** Roof height above the ground, metres. */
  heightM: number;
  name?: string;
}

/** Where a segment runs inside one building: from t0 to t1, as shares of the segment. */
export interface RoofSpan extends Roof {
  t0: number;
  t1: number;
}

/** Spatial lookup of roofs. */
export interface RoofIndex {
  /** The tallest building whose outline holds (x, z); null on open ground and in courtyards. */
  roofAt(x: number, z: number): Roof | null;
  /**
   * Every stretch of the segment (ax, az) to (bx, bz) that runs inside a building outline,
   * exact against the outline edges (courtyards excluded). Unordered; buildings may overlap.
   */
  roofsAlong(ax: number, az: number, bx: number, bz: number): RoofSpan[];
  readonly count: number;
}

interface Entry extends Roof {
  ring: readonly Vec2[];
  holes: readonly (readonly Vec2[])[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function inRing(ring: readonly Vec2[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Push the segment shares t in (0, 1) where it crosses an edge of the ring. */
function crossings(
  ring: readonly Vec2[],
  ax: number,
  az: number,
  dx: number,
  dz: number,
  out: number[],
): void {
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [ex, ez] = ring[j];
    const fx = ring[i][0] - ex;
    const fz = ring[i][1] - ez;
    const denom = dx * fz - dz * fx;
    if (Math.abs(denom) < 1e-12) continue; // parallel: the inside test of the pieces decides
    const qx = ex - ax;
    const qz = ez - az;
    const t = (qx * fz - qz * fx) / denom;
    const s = (qx * dz - qz * dx) / denom;
    if (t > 0 && t < 1 && s >= 0 && s <= 1) out.push(t);
  }
}

/** Stretches of the segment inside one building, merged where they touch. */
function spansOf(entry: Entry, ax: number, az: number, dx: number, dz: number): RoofSpan[] {
  const cuts = [0, 1];
  crossings(entry.ring, ax, az, dx, dz, cuts);
  for (const hole of entry.holes) crossings(hole, ax, az, dx, dz, cuts);
  cuts.sort((p, q) => p - q);
  const spans: RoofSpan[] = [];
  for (let i = 1; i < cuts.length; i += 1) {
    const t0 = cuts[i - 1];
    const t1 = cuts[i];
    if (t1 - t0 < 1e-9) continue;
    const x = ax + dx * ((t0 + t1) / 2);
    const z = az + dz * ((t0 + t1) / 2);
    if (!inRing(entry.ring, x, z) || entry.holes.some((hole) => inRing(hole, x, z))) continue;
    const last = spans.at(-1);
    if (last && t0 - last.t1 < 1e-9) last.t1 = t1;
    else spans.push({ id: entry.id, heightM: entry.heightM, name: entry.name, t0, t1 });
  }
  return spans;
}

/** Index buildings in square buckets of cellM metres. */
export function createRoofIndex(buildings: readonly Building[], cellM = 32): RoofIndex {
  const buckets = new Map<number, Entry[]>();
  const key = (cx: number, cz: number): number => cx * 100003 + cz;
  let count = 0;
  buildings.forEach((building, id) => {
    if (building.ring.length < 3 || !(building.height_m > 0)) return;
    const entry: Entry = {
      id,
      heightM: building.height_m,
      name: building.name,
      ring: building.ring,
      holes: building.holes ?? [],
      minX: Infinity,
      maxX: -Infinity,
      minZ: Infinity,
      maxZ: -Infinity,
    };
    for (const [x, z] of building.ring) {
      entry.minX = Math.min(entry.minX, x);
      entry.maxX = Math.max(entry.maxX, x);
      entry.minZ = Math.min(entry.minZ, z);
      entry.maxZ = Math.max(entry.maxZ, z);
    }
    count += 1;
    for (let cx = Math.floor(entry.minX / cellM); cx <= Math.floor(entry.maxX / cellM); cx += 1) {
      for (let cz = Math.floor(entry.minZ / cellM); cz <= Math.floor(entry.maxZ / cellM); cz += 1) {
        const bucket = buckets.get(key(cx, cz));
        if (bucket) bucket.push(entry);
        else buckets.set(key(cx, cz), [entry]);
      }
    }
  });

  return {
    count,
    roofAt(x: number, z: number): Roof | null {
      const bucket = buckets.get(key(Math.floor(x / cellM), Math.floor(z / cellM)));
      if (!bucket) return null;
      let best: Entry | null = null;
      for (const entry of bucket) {
        if (x < entry.minX || x > entry.maxX || z < entry.minZ || z > entry.maxZ) continue;
        if (best && entry.heightM <= best.heightM) continue;
        if (!inRing(entry.ring, x, z)) continue;
        if (entry.holes.some((hole) => inRing(hole, x, z))) continue;
        best = entry;
      }
      return best ? { id: best.id, heightM: best.heightM, name: best.name } : null;
    },
    roofsAlong(ax: number, az: number, bx: number, bz: number): RoofSpan[] {
      const dx = bx - ax;
      const dz = bz - az;
      const minX = Math.min(ax, bx);
      const maxX = Math.max(ax, bx);
      const minZ = Math.min(az, bz);
      const maxZ = Math.max(az, bz);
      const seen = new Set<Entry>();
      const out: RoofSpan[] = [];
      const visit = (cx: number, cz: number): void => {
        for (const entry of buckets.get(key(cx, cz)) ?? []) {
          if (seen.has(entry)) continue;
          seen.add(entry);
          if (entry.maxX < minX || entry.minX > maxX || entry.maxZ < minZ || entry.minZ > maxZ) continue;
          out.push(...spansOf(entry, ax, az, dx, dz));
        }
      };
      // Walk the bucket cells the segment passes (grid traversal), not its whole bounding box.
      let cx = Math.floor(ax / cellM);
      let cz = Math.floor(az / cellM);
      const stepX = Math.sign(dx);
      const stepZ = Math.sign(dz);
      const tDeltaX = dx !== 0 ? cellM / Math.abs(dx) : Infinity;
      const tDeltaZ = dz !== 0 ? cellM / Math.abs(dz) : Infinity;
      let tMaxX = dx > 0 ? ((cx + 1) * cellM - ax) / dx : dx < 0 ? (cx * cellM - ax) / dx : Infinity;
      let tMaxZ = dz > 0 ? ((cz + 1) * cellM - az) / dz : dz < 0 ? (cz * cellM - az) / dz : Infinity;
      visit(cx, cz);
      while (Math.min(tMaxX, tMaxZ) <= 1) {
        if (tMaxX < tMaxZ) {
          cx += stepX;
          tMaxX += tDeltaX;
        } else {
          cz += stepZ;
          tMaxZ += tDeltaZ;
        }
        visit(cx, cz);
      }
      return out;
    },
  };
}
