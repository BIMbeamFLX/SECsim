/**
 * Where the boats lie: stern-to along the long pontoons, alongside the fingers, at moorings in
 * the harbour basins, off the pebble beaches and at anchor in the bay. Pure and deterministic.
 */
import type { Rng } from '../../../util/random';
import { pointInRing } from '../../footprints';
import type { FeatureArea, Vec2 } from '../../format';
import { heightAt, isInside, type HeightGrid } from '../../heightfield';
import { lineLength, PIER, type PierIndex, type PierPlan } from '../../mesh/piers';
import { swellAtDepth } from '../sea/waves';
import { BOAT_SIZE, type BoatPlacement, type BoatType } from './boats';

/** Input of placeBoats. */
export interface BerthOptions {
  grid: HeightGrid;
  piers: PierIndex;
  areas: readonly FeatureArea[];
  rng: Rng;
  /** Upper bound of boats. */
  maxBoats: number;
  /** Unit vector the wind blows towards; anchored boats point into the wind. */
  windDirection: { x: number; z: number };
  /** Circles that must stay free, e.g. around the ship. */
  keepClear?: readonly { x: number; z: number; radius: number }[];
}

const FISHING_HULLS = ['#1f6fb5', '#d23a2e', '#f2c230', '#2f9a5a', '#f4f1e6', '#1b9aaa', '#e8762c'];
const FISHING_TRIMS = ['#f4f1e6', '#d23a2e', '#1f3f7a', '#f2c230', '#1c1c1c', '#2f9a5a'];
const YACHT_HULLS = ['#f5f4ef', '#f5f4ef', '#eeeae0', '#f5f4ef', '#1d2f4f', '#1f4a3a', '#8c2020'];
const YACHT_TRIMS = ['#1d2f4f', '#b0382e', '#c9a227', '#2a6f97', '#3a3a3a', '#1d2f4f'];
const MOTOR_HULLS = ['#f5f4ef', '#f2efe6', '#e4e6e8', '#f5f4ef', '#1d2f4f', '#c8ccd0'];
const MOTOR_TRIMS = ['#2a6f97', '#b0382e', '#1d2f4f', '#3a3a3a', '#e8762c'];

const MIN_DEPTH_M: Record<BoatType, number> = { fishing: 0.7, sail: 1.6, motor: 0.9 };

interface Disc {
  x: number;
  z: number;
  radius: number;
}

function paint(rng: Rng, type: BoatType): { hull: string; accent: string } {
  if (type === 'fishing') return { hull: rng.pick(FISHING_HULLS), accent: rng.pick(FISHING_TRIMS) };
  if (type === 'sail') return { hull: rng.pick(YACHT_HULLS), accent: rng.pick(YACHT_TRIMS) };
  return { hull: rng.pick(MOTOR_HULLS), accent: rng.pick(MOTOR_TRIMS) };
}

/** Random point inside a ring, or null if none was found. */
function pointInArea(rng: Rng, ring: readonly Vec2[]): Vec2 | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of ring) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const x = rng.range(minX, maxX);
    const z = rng.range(minZ, maxZ);
    if (pointInRing(ring, x, z)) return [x, z];
  }
  return null;
}

/** Choose berths for up to maxBoats boats. */
export function placeBoats(options: BerthOptions): BoatPlacement[] {
  const { grid, piers, rng } = options;
  const boats: BoatPlacement[] = [];
  const taken: Disc[] = [...(options.keepClear ?? [])];
  const intoWind = Math.atan2(-options.windDirection.x, -options.windDirection.z);

  function depthAt(x: number, z: number): number {
    return grid.seaLevel - heightAt(grid, x, z);
  }

  /** Try to put a boat at (x, z); margin is the free water kept around the hull. */
  function tryPlace(
    type: BoatType,
    x: number,
    z: number,
    yaw: number,
    scale: number,
    margin: number,
  ): boolean {
    if (boats.length >= options.maxBoats) return false;
    const length = BOAT_SIZE[type].length * scale;
    const beam = BOAT_SIZE[type].beam * scale;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const discs: Disc[] = [];
    for (const along of [-0.3, 0, 0.3]) {
      discs.push({ x: x + fx * length * along, z: z + fz * length * along, radius: beam / 2 });
    }
    let shallowest = Infinity;
    for (const along of [-0.5, -0.25, 0, 0.25, 0.5]) {
      for (const across of [-0.5, 0, 0.5]) {
        const px = x + fx * length * along + fz * beam * across;
        const pz = z + fz * length * along - fx * beam * across;
        if (!isInside(grid, px, pz, 8) || piers.contains(px, pz)) return false;
        shallowest = Math.min(shallowest, depthAt(px, pz));
      }
    }
    if (shallowest < MIN_DEPTH_M[type]) return false;
    for (const disc of discs) {
      for (const other of taken) {
        const gap = disc.radius + other.radius + margin;
        if (Math.hypot(disc.x - other.x, disc.z - other.z) < gap) return false;
      }
    }
    taken.push(...discs);
    boats.push({
      type,
      x,
      z,
      yaw,
      scale,
      ...paint(rng, type),
      swell: swellAtDepth(depthAt(x, z)) * 0.85,
    });
    return true;
  }

  function berthType(): BoatType {
    const roll = rng.next();
    if (roll < 0.5) return 'sail';
    return roll < 0.88 ? 'motor' : 'fishing';
  }

  const pontoons = piers.plans.filter(
    (plan): plan is PierPlan & { line: Vec2[]; widthM: number } =>
      plan.kind === 'pontoon' && plan.line !== undefined && plan.widthM !== undefined,
  );
  for (const pontoon of pontoons) {
    const length = lineLength(pontoon.line);
    const finger = length < PIER.fingerMaxLengthM;
    let walked = 0;
    for (let i = 1; i < pontoon.line.length; i += 1) {
      const [ax, az] = pontoon.line[i - 1];
      const [bx, bz] = pontoon.line[i];
      const segment = Math.hypot(bx - ax, bz - az);
      if (segment < 0.5) continue;
      const dx = (bx - ax) / segment;
      const dz = (bz - az) / segment;
      if (finger) {
        for (const side of [-1, 1]) {
          if (!rng.chance(0.8)) continue;
          const type = berthType();
          const fit = Math.min((length + 2.5) / BOAT_SIZE[type].length, 1.12);
          if (fit < 0.72) continue;
          const scale = rng.range(Math.max(0.78, fit - 0.25), fit);
          const off = pontoon.widthM / 2 + (BOAT_SIZE[type].beam * scale) / 2 + 0.3;
          const mid = segment / 2 + rng.range(-0.6, 0.6);
          const yaw = Math.atan2(dx, dz) + (rng.chance(0.5) ? Math.PI : 0);
          const x = ax + dx * mid - dz * off * side;
          const z = az + dz * mid + dx * off * side;
          tryPlace(type, x, z, yaw, scale, 0.25);
        }
        continue;
      }
      for (const side of [-1, 1]) {
        let s = rng.range(1.5, 4) - (walked % 1);
        while (s < segment - 1) {
          const type = berthType();
          const scale = rng.range(0.82, 1.16);
          const boatLength = BOAT_SIZE[type].length * scale;
          const slot = BOAT_SIZE[type].beam * scale + rng.range(0.7, 1.3);
          if (rng.chance(0.86)) {
            const off = pontoon.widthM / 2 + boatLength / 2 + 0.7;
            const yaw = Math.atan2(-dz * side, dx * side) + rng.range(-0.04, 0.04);
            const x = ax + dx * s - dz * off * side;
            const z = az + dz * s + dx * off * side;
            tryPlace(type, x, z, yaw, scale, 0.3);
          }
          s += slot;
        }
      }
      walked += segment;
    }
  }

  const basins = options.areas.filter((area) => area.kind === 'marina' || area.kind === 'harbour');
  for (const basin of basins) {
    for (let attempt = 0; attempt < 70; attempt += 1) {
      const point = pointInArea(rng, basin.ring);
      if (!point) continue;
      const type: BoatType = rng.chance(0.45) ? 'fishing' : berthType();
      const yaw = intoWind + rng.range(-0.35, 0.35);
      tryPlace(type, point[0], point[1], yaw, rng.range(0.85, 1.15), 5);
    }
  }

  const beaches = options.areas.filter((area) => area.kind === 'shingle' || area.kind === 'beach');
  for (const beach of beaches) {
    const start = pointInArea(rng, beach.ring) ?? beach.ring[0];
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const reach = rng.range(25, 150);
      const x = start[0] + Math.cos(angle) * reach;
      const z = start[1] + Math.sin(angle) * reach;
      const depth = depthAt(x, z);
      if (depth < 1 || depth > 6) continue;
      tryPlace('fishing', x, z, intoWind + rng.range(-0.5, 0.5), rng.range(0.8, 1.1), 6);
    }
  }

  for (const basin of basins) {
    const centre = basin.ring[0];
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const reach = rng.range(150, 650);
      const x = centre[0] + Math.cos(angle) * reach;
      const z = centre[1] + Math.sin(angle) * reach;
      const depth = depthAt(x, z);
      if (depth < 6 || depth > 22) continue;
      const type: BoatType = rng.chance(0.75) ? 'sail' : 'motor';
      tryPlace(type, x, z, intoWind + rng.range(-0.25, 0.25), rng.range(0.95, 1.25), 14);
    }
  }
  return boats;
}
