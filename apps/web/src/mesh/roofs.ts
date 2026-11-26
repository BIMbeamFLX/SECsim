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

/** Spatial lookup of roofs. */
export interface RoofIndex {
  /** The tallest building whose outline holds (x, z); null on open ground and in courtyards. */
  roofAt(x: number, z: number): Roof | null;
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
  };
}
