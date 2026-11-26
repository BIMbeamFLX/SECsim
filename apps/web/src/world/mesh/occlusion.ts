/**
 * Radio shadowing by ray casting: terrain and buildings, the same way a renderer traces a shadow
 * ray for a light. One ray from mast to mast, sampled along its length; the deepest intrusion into
 * the first Fresnel zone decides the loss.
 *
 * This is a model, not a measurement. It is also the reason the game can be useful: with the
 * optimism knobs at zero (`realism.ts`, cheat code `honest`) the loss it reports is the loss a
 * link would have if the terrain and the buildings were all that mattered -- diffraction is
 * approximated, not solved, and the notebook says so.
 *
 * Reference for the zone: first Fresnel radius r1 = 17.32 * sqrt(d1*d2 / (f_GHz * d)), all km.
 */
import type { Vec2 } from '../format';
import { pointInRing } from '../footprints';

/** A building that casts a radio shadow: its outline and its height above the ground. */
export interface BuildingShape {
  id?: string | number;
  /** Outer ring, metres, not closed. */
  ring: readonly Vec2[];
  /** Height above sea level, metres. */
  heightM: number;
}

/** Terrain height at (x, z), metres above sea level. */
export type TerrainProfile = (x: number, z: number) => number;

/** What the ray has to consider. */
export interface Occluders {
  /** Terrain; absent means a flat sea at height 0. */
  terrain?: TerrainProfile;
  /** Buildings; absent means none. Cheap to omit: the bucket index is built once. */
  buildings?: readonly BuildingShape[];
}

/** Loss numbers of the shadowing model. Every one is an assumption of the game. */
export interface ShadowLoss {
  /** Charged when the line itself is cut, dB. */
  obstructionDb: number;
  /** Added on top, scaled by how far the terrain reaches past the line, dB. */
  deepCutDb: number;
  /** How deep a cut counts as fully deep, as a share of r1. */
  deepCutRatio: number;
  /** Charged when the zone is partly clear but not fully, dB. */
  fresnelDb: number;
  /** A zone clear by at least this share of r1 costs nothing. */
  clearRatio: number;
  /** A building inside the zone but under the line costs this, dB. */
  buildingGrazeDb: number;
}

/** Defaults: a knife-edge ridge plus a building on the path costs about 45 dB in total. */
export const SHADOW_LOSS: ShadowLoss = {
  obstructionDb: 30,
  deepCutDb: 22,
  deepCutRatio: 3,
  fresnelDb: 11,
  clearRatio: 0.6,
  buildingGrazeDb: 6,
};

/** One mast. */
export interface Mast {
  x: number;
  z: number;
  /** Antenna height above sea level, metres. */
  heightM: number;
}

/** What the ray found. */
export interface RayHit {
  /** Whether the first Fresnel zone is clear and the line is not cut. */
  clear: boolean;
  /** Loss to charge on top of free-space loss, dB. */
  lossDb: number;
  /** Smallest clearance along the ray, as a share of the first Fresnel radius; negative = cut. */
  fresnelRatio: number;
  /** Fraction along the ray (0..1) of the worst point, for drawing the shadow. */
  worstAt: number;
  /** What cut the line at the worst point, if anything. */
  blockedBy?: 'terrain' | 'building';
  /** Height of the blocking thing at the worst point, metres; for the notebook. */
  blockedHeightM?: number;
}

interface Bucket {
  cellM: number;
  map: Map<string, BuildingShape[]>;
}

/** Index building outlines in square buckets so a ray does not test every building. */
export function indexBuildings(buildings: readonly BuildingShape[], cellM = 48): Bucket {
  const map = new Map<string, BuildingShape[]>();
  for (const building of buildings) {
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of building.ring) {
      if (x < minX) minX = x;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (z > maxZ) maxZ = z;
    }
    for (let cx = Math.floor(minX / cellM); cx <= Math.floor(maxX / cellM); cx += 1) {
      for (let cz = Math.floor(minZ / cellM); cz <= Math.floor(maxZ / cellM); cz += 1) {
        const key = `${cx}:${cz}`;
        const list = map.get(key);
        if (list) list.push(building);
        else map.set(key, [building]);
      }
    }
  }
  return { cellM, map };
}

/** True when (x, z) lies inside a building that reaches above `y`. */
function buildingAbove(
  bucket: Bucket | undefined,
  x: number,
  z: number,
  y: number,
): BuildingShape | undefined {
  if (!bucket) return undefined;
  const key = `${Math.floor(x / bucket.cellM)}:${Math.floor(z / bucket.cellM)}`;
  const list = bucket.map.get(key);
  if (!list) return undefined;
  for (const building of list) {
    if (building.heightM > y && pointInRing(building.ring, x, z)) return building;
  }
  return undefined;
}

/**
 * Trace one ray and report what the terrain and the buildings do to its first Fresnel zone.
 *
 * `frequencyMhz` sets the zone's size. Sampling is capped, so a 600 km balloon hop is traced
 * coarsely: that is deliberate, because at that range the terrain is a horizon problem and not a
 * building problem, and `hop-budget.ts` owns it.
 */
export function castRay(
  from: Mast,
  to: Mast,
  occluders: Occluders,
  frequencyMhz = 868,
  loss: ShadowLoss = SHADOW_LOSS,
): RayHit {
  const distanceM = Math.hypot(to.x - from.x, to.z - from.z);
  if (distanceM < 1) return { clear: true, lossDb: 0, fresnelRatio: Infinity, worstAt: 0 };
  const bucket = occluders.buildings ? indexBuildings(occluders.buildings) : undefined;
  const freqGhz = frequencyMhz / 1000;
  const steps = Math.min(2048, Math.max(24, Math.ceil(distanceM / 4)));
  let worstRatio = Infinity;
  let worstAt = 0;
  let worstBlockedBy: 'terrain' | 'building' | undefined;
  let worstHeight = 0;
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const z = from.z + (to.z - from.z) * t;
    const lineY = from.heightM + (to.heightM - from.heightM) * t;
    const d1 = distanceM * t;
    const d2 = distanceM - d1;
    const r1 = 17.32 * Math.sqrt((d1 / 1000) * (d2 / 1000) / (freqGhz * (distanceM / 1000)));
    const ground = occluders.terrain ? occluders.terrain(x, z) : 0;
    let ratio = (lineY - ground) / Math.max(r1, 0.01);
    let blockedBy: 'terrain' | 'building' | undefined = ratio < 0 ? 'terrain' : undefined;
    let blockerHeight = ground;
    const roof = buildingAbove(bucket, x, z, lineY);
    if (roof) {
      const roofRatio = (lineY - roof.heightM) / Math.max(r1, 0.01);
      if (roofRatio < ratio) {
        ratio = roofRatio;
        blockedBy = 'building';
        blockerHeight = roof.heightM;
      }
    }
    if (ratio < worstRatio) {
      worstRatio = ratio;
      worstAt = t;
      worstBlockedBy = blockedBy;
      worstHeight = blockerHeight;
    }
  }
  if (!Number.isFinite(worstRatio)) {
    return { clear: true, lossDb: 0, fresnelRatio: Infinity, worstAt: 0 };
  }
  let lossDb = 0;
  if (worstRatio < 0) {
    const depth = -worstRatio;
    lossDb = loss.obstructionDb + loss.deepCutDb * Math.min(1, depth / loss.deepCutRatio);
    if (worstBlockedBy === 'building') lossDb += loss.buildingGrazeDb;
  } else if (worstRatio < loss.clearRatio) {
    lossDb = loss.fresnelDb * ((loss.clearRatio - worstRatio) / loss.clearRatio);
  }
  return {
    clear: lossDb === 0,
    lossDb,
    fresnelRatio: worstRatio,
    worstAt,
    ...(worstBlockedBy ? { blockedBy: worstBlockedBy } : {}),
    ...(worstBlockedBy ? { blockedHeightM: worstHeight } : {}),
  };
}

/** Points along a ray at which the zone is worst, for drawing the shadow on the map. */
export function shadowPath(from: Mast, to: Mast, hit: RayHit): Vec2 {
  const x = from.x + (to.x - from.x) * hit.worstAt;
  const z = from.z + (to.z - from.z) * hit.worstAt;
  return [x, z];
}
