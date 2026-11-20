import type { Building, Vec2 } from './format';

/** Spatial lookup answering whether a point lies inside any building outline. */
export interface FootprintIndex {
  /** True if (x, z) is inside a building's outer ring (courtyards count as inside). */
  contains(x: number, z: number): boolean;
  /** True if (x, z) or any point clearance metres around it is inside a building. */
  blocks(x: number, z: number, clearance: number): boolean;
}

/** Even-odd point in polygon test in the local frame. */
export function pointInRing(ring: readonly Vec2[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Index building outlines in square buckets of cellM metres. */
export function createFootprintIndex(buildings: readonly Building[], cellM = 32): FootprintIndex {
  const buckets = new Map<string, Vec2[][]>();
  for (const building of buildings) {
    if (building.ring.length < 3) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of building.ring) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    for (let cx = Math.floor(minX / cellM); cx <= Math.floor(maxX / cellM); cx += 1) {
      for (let cz = Math.floor(minZ / cellM); cz <= Math.floor(maxZ / cellM); cz += 1) {
        const key = `${cx}:${cz}`;
        const bucket = buckets.get(key);
        if (bucket) bucket.push(building.ring);
        else buckets.set(key, [building.ring]);
      }
    }
  }

  function contains(x: number, z: number): boolean {
    const bucket = buckets.get(`${Math.floor(x / cellM)}:${Math.floor(z / cellM)}`);
    return bucket ? bucket.some((ring) => pointInRing(ring, x, z)) : false;
  }

  return {
    contains,
    blocks(x: number, z: number, clearance: number): boolean {
      if (contains(x, z)) return true;
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2;
        if (contains(x + Math.cos(angle) * clearance, z + Math.sin(angle) * clearance)) return true;
      }
      return false;
    },
  };
}
