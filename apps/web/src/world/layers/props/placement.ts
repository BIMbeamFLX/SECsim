/**
 * Deterministic placement of street furniture: lamps along roads, bollards and benches on the
 * promenade, benches at viewpoints and in parks, tables with parasol and chairs at cafes and
 * the table tennis table at the coworking space. Pure, no three.
 */
import { hash2i, hashInt } from '../../../util/random';
import { pointInRing } from '../../footprints';
import type { FeatureArea, FeaturePoi, Road, WorldLocation } from '../../format';
import { heightAt, isInside, isSea, normalAt, type HeightGrid } from '../../heightfield';
import { Occ, Zone, type Occupancy } from '../vegetation/occupancy';
import type { ScatterItems } from '../vegetation/scatter';
import { LAMP_HEAD, Prop, TABLE_TENNIS } from './models';

/** Light source of one street lamp. */
export interface LampHead {
  x: number;
  y: number;
  z: number;
  historic: boolean;
}

/** Where the table tennis table stands; its long side runs along the local x axis. */
export interface TablePlace {
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical axis, radians. */
  rot: number;
}

/** Result of placeProps. */
export interface PropPlacement {
  items: ScatterItems;
  lamps: LampHead[];
  /** Number of props per model slot. */
  counts: number[];
  /** The table tennis table, or null if no free ground was found. */
  tableTennis: TablePlace | null;
}

/** Light source of a lamp type relative to its foot: height and reach towards the road. */
export type LampHeads = Record<'modern' | 'historic', { up: number; out: number }>;

/** Input of placeProps. */
export interface PropInput {
  grid: HeightGrid;
  roads: readonly Road[];
  pois: readonly FeaturePoi[];
  areas: readonly FeatureArea[];
  locations: readonly WorldLocation[];
  occupancy: Occupancy;
  /** Lamps on residential streets too, not only on main roads. */
  residentialLamps: boolean;
  /** Factor on lamp spacing (1 = medium). */
  spacingScale: number;
  seed: number;
  /** Lamp heads of the models in use; defaults to the procedural lamps. */
  lampHeads?: LampHeads;
  /** True where a cafe brings its own furniture (landmark sites): no table set there. */
  ownFurniture?: (x: number, z: number) => boolean;
  reserved?: (x: number, z: number, radius: number) => boolean;
}

/** Radius around the city centre in which lamps are of the historic type, metres. */
export const HISTORIC_RADIUS_M = 700;

/** Location number of the cathedral, the centre of the old town. */
const CENTRE_LOCATION_NR = 7;

/** Location number of the coworking space, where the table tennis table stands. */
export const TABLE_TENNIS_LOCATION_NR = 2;

/** Distance of a cafe chair from the centre of its table, metres. */
const CHAIR_RADIUS_M = 0.84;

/** Colours of the plastic chairs, one per cafe: mostly white, some green or wine red. */
const CHAIR_TINTS: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [1, 1, 1],
  [1, 1, 1],
  [0.22, 0.42, 0.28],
  [0.5, 0.13, 0.12],
];

const MAIN_ROADS = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const SIDE_ROADS = new Set(['residential', 'living_street', 'unclassified']);
const CAFE_KINDS = new Set(['cafe', 'restaurant', 'bar', 'pub', 'ice_cream', 'fast_food']);

interface Draft {
  x: number;
  z: number;
  model: number;
  rot: number;
  scale: number;
  tint?: readonly [number, number, number];
}

/** Visit points every spacing metres along a polyline, with the unit tangent there. */
export function walkLine(
  points: readonly (readonly [number, number])[],
  spacing: number,
  offset: number,
  visit: (x: number, z: number, tx: number, tz: number, k: number) => void,
): void {
  let next = offset;
  let travelled = 0;
  let k = 0;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [x0, z0] = points[i];
    const [x1, z1] = points[i + 1];
    const length = Math.hypot(x1 - x0, z1 - z0);
    if (length < 1e-6) continue;
    while (next <= travelled + length) {
      const t = (next - travelled) / length;
      visit(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, (x1 - x0) / length, (z1 - z0) / length, k);
      k += 1;
      next += spacing;
    }
    travelled += length;
  }
}

/** Up to count lamps within range of (x, z), nearest first. */
export function nearestLamps(
  lamps: readonly LampHead[],
  x: number,
  z: number,
  count: number,
  range: number,
): LampHead[] {
  const found: { lamp: LampHead; d: number }[] = [];
  for (const lamp of lamps) {
    const d = (lamp.x - x) ** 2 + (lamp.z - z) ** 2;
    if (d < range * range) found.push({ lamp, d });
  }
  found.sort((a, b) => a.d - b.d);
  return found.slice(0, count).map((entry) => entry.lamp);
}

/** Place all props of a world. Same input, same output. */
export function placeProps(input: PropInput): PropPlacement {
  const { grid, occupancy: occ, seed } = input;
  const drafts: Draft[] = [];
  const lamps: LampHead[] = [];
  const heads = input.lampHeads ?? LAMP_HEAD;
  let tableTennis: TablePlace | null = null;
  const centre = input.locations.find((l) => l.nr === CENTRE_LOCATION_NR) ?? null;
  const taken = new Map<number, number>();
  const cellKey = (x: number, z: number, cell: number): number =>
    Math.floor(x / cell + 4096) * 8192 + Math.floor(z / cell + 4096);

  /** True if a prop of this group already stands within about one cell. */
  function crowded(x: number, z: number, cell: number, group: number): boolean {
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        if (taken.get(cellKey(x + dx * cell, z + dz * cell, cell) * 8 + group)) return true;
      }
    }
    return false;
  }
  const claim = (x: number, z: number, cell: number, group: number): void => {
    taken.set(cellKey(x, z, cell) * 8 + group, 1);
  };
  const free = (x: number, z: number, mask: number, radius: number): boolean =>
    isInside(grid, x, z, 3) && !isSea(grid, x, z) && !occ.blocked(x, z, mask, radius)
    && !input.reserved?.(x,z,radius);
  const unit = (n: number): number => hashInt(n ^ seed) / 4294967296;

  /** True if open water lies within range of (x, z). */
  function seaWithin(x: number, z: number, range: number): boolean {
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      for (const d of [range * 0.35, range * 0.7, range]) {
        if (isSea(grid, x + Math.cos(a) * d, z + Math.sin(a) * d)) return true;
      }
    }
    return false;
  }

  /** Side of a path that faces the sea or the lower ground: 1 = left, -1 = right, 0 = none. */
  function seaSide(x: number, z: number, tx: number, tz: number): number {
    for (const d of [6, 15, 30, 60]) {
      const left = isSea(grid, x - tz * d, z + tx * d);
      const right = isSea(grid, x + tz * d, z - tx * d);
      if (left !== right) return left ? 1 : -1;
    }
    const left = heightAt(grid, x - tz * 7, z + tx * 7);
    const right = heightAt(grid, x + tz * 7, z - tx * 7);
    if (Math.abs(left - right) < 0.3) return 0;
    return left < right ? 1 : -1;
  }

  input.roads.forEach((road, index) => {
    if (road.tunnel || road.bridge) return;
    const main = MAIN_ROADS.has(road.kind);
    const side = SIDE_ROADS.has(road.kind);
    const pedestrian = road.kind === 'pedestrian';
    if (!main && !pedestrian && !(side && input.residentialLamps)) return;
    const spacing = (main ? 34 : pedestrian ? 24 : 48) * input.spacingScale;
    const flip = unit(index * 7 + 1) < 0.5 ? 1 : -1;
    walkLine(road.points, spacing, unit(index * 7 + 2) * spacing, (x, z, tx, tz, k) => {
      const first = main ? (k % 2 === 0 ? 1 : -1) : flip;
      for (const sign of [first, -first]) {
        const nx = -tz * sign;
        const nz = tx * sign;
        const reach = Math.max(road.width_m, 2) / 2 + 1.1;
        const px = x + nx * reach;
        const pz = z + nz * reach;
        if (!free(px, pz, Occ.Building, 0.4)) continue;
        if (occ.at(px + nx * 3, pz + nz * 3) & Occ.Road) continue;
        if (crowded(px, pz, 9, 0)) return;
        const historic =
          pedestrian ||
          (centre !== null && Math.hypot(px - centre.x, pz - centre.z) < HISTORIC_RADIUS_M);
        const head = historic ? heads.historic : heads.modern;
        const scale = historic || main ? 1 : 0.82;
        drafts.push({
          x: px,
          z: pz,
          model: historic ? Prop.LampHistoric : Prop.LampModern,
          rot: Math.atan2(-nx, -nz),
          scale,
        });
        lamps.push({
          x: px - nx * head.out * scale,
          y: heightAt(grid, px, pz) + head.up * scale,
          z: pz - nz * head.out * scale,
          historic,
        });
        claim(px, pz, 9, 0);
        return;
      }
    });
  });

  input.roads.forEach((road, index) => {
    if (road.tunnel || road.bridge) return;
    if (road.kind === 'pedestrian') {
      const [mx, mz] = road.points[Math.floor(road.points.length / 2)];
      if (!seaWithin(mx, mz, 90)) return;
      const flip = unit(index * 11 + 1) < 0.5 ? 1 : -1;
      walkLine(road.points, 4.5, 1, (x, z, tx, tz, k) => {
        const reach = Math.max(road.width_m, 2) / 2 + 0.25;
        const sign = seaSide(x, z, tx, tz);
        const bx = x - tz * sign * reach;
        const bz = z + tx * sign * reach;
        if (sign !== 0 && free(bx, bz, Occ.Building | Occ.Road, 0.3) && !crowded(bx, bz, 2.5, 1)) {
          drafts.push({ x: bx, z: bz, model: Prop.Bollard, rot: 0, scale: 1 });
          claim(bx, bz, 2.5, 1);
        }
        if (k % 8 !== 3) return;
        const land = sign === 0 ? flip : -sign;
        const sx = x - tz * land * (reach + 0.5);
        const sz = z + tx * land * (reach + 0.5);
        if (!free(sx, sz, Occ.Building | Occ.Road, 1) || crowded(sx, sz, 6, 2)) return;
        const facing = Math.atan2(tz * land, -tx * land);
        drafts.push({ x: sx, z: sz, model: Prop.Bench, rot: facing, scale: 1 });
        claim(sx, sz, 6, 2);
      });
      return;
    }
    if (road.kind !== 'footway' && road.kind !== 'path') return;
    const flip = unit(index * 11 + 3) < 0.5 ? 1 : -1;
    walkLine(road.points, 20, unit(index * 11 + 4) * 20, (x, z, tx, tz) => {
      if (occ.zoneAt(x, z) !== Zone.Park) return;
      const reach = Math.max(road.width_m, 1.5) / 2 + 0.7;
      const bx = x - tz * flip * reach;
      const bz = z + tx * flip * reach;
      if (!free(bx, bz, Occ.Building | Occ.Road | Occ.Path, 0.6) || crowded(bx, bz, 6, 2)) return;
      const facing = Math.atan2(tz * flip, -tx * flip);
      drafts.push({ x: bx, z: bz, model: Prop.Bench, rot: facing, scale: 1 });
      claim(bx, bz, 6, 2);
    });
  });

  /** Two to four chairs around a table, all in the colour of the cafe. */
  function seat(x: number, z: number, key: number, tintKey: number): void {
    const count = 2 + Math.floor(unit(key) * 3);
    const start = unit(key + 1) * Math.PI * 2;
    const tint = CHAIR_TINTS[Math.floor(unit(tintKey) * CHAIR_TINTS.length)];
    for (let i = 0; i < count; i += 1) {
      const a = start + (i / count) * Math.PI * 2 + (unit(key + 2 + i) - 0.5) * 0.5;
      const radius = CHAIR_RADIUS_M + unit(key + 7 + i) * 0.22;
      const cx = x + Math.cos(a) * radius;
      const cz = z + Math.sin(a) * radius;
      const turn = (unit(key + 12 + i) - 0.5) * 0.5;
      drafts.push({
        x: cx,
        z: cz,
        model: Prop.Chair,
        rot: Math.atan2(-Math.cos(a), -Math.sin(a)) + turn,
        scale: 1,
        tint,
      });
    }
  }

  const coworking = input.locations.find((l) => l.nr === TABLE_TENNIS_LOCATION_NR);
  if (coworking) {
    const half = TABLE_TENNIS.lengthM / 2 + 0.6;
    // Level ground close by is preferred over a gentle slope further out.
    search: for (const [minUp, maxRadius] of [
      [0.996, 45],
      [0.985, 90],
    ]) {
      for (let radius = 3; radius <= maxRadius; radius += 1.5) {
      const steps = Math.max(8, Math.round(radius * 2));
      for (let i = 0; i < steps; i += 1) {
        const a = (i / steps) * Math.PI * 2 + unit(Math.round(radius * 31) + 3) * 6.28;
        const px = coworking.x + Math.cos(a) * radius;
        const pz = coworking.z + Math.sin(a) * radius;
        if (!free(px, pz, Occ.Building | Occ.Road | Occ.Path, half + 0.4)) continue;
        const normal = normalAt(grid, px, pz);
        if (normal.y < minUp) continue;
        const flat = Math.hypot(normal.x, normal.z);
        // The long side follows the contour line, so the table top stays close to the ground.
        const rot = flat > 1e-4 ? Math.atan2(normal.x, normal.z) : 0;
        const ax = Math.cos(rot);
        const az = -Math.sin(rot);
        const ground = heightAt(grid, px, pz);
        const drop = Math.max(
          Math.abs(heightAt(grid, px + ax * half, pz + az * half) - ground),
          Math.abs(heightAt(grid, px - ax * half, pz - az * half) - ground),
        );
        if (drop > 0.12) continue;
        tableTennis = { x: px, y: ground, z: pz, rot };
        drafts.push({ x: px, z: pz, model: Prop.TableTennis, rot, scale: 1 });
        claim(px, pz, 3, 3);
        break search;
      }
      }
    }
  }

  input.pois.forEach((poi, index) => {
    if (poi.kind === 'viewpoint') {
      const normal = normalAt(grid, poi.x, poi.z);
      const flat = Math.hypot(normal.x, normal.z);
      const dx = flat > 0.03 ? normal.x / flat : 0;
      const dz = flat > 0.03 ? normal.z / flat : 1;
      for (const sign of [-1, 1]) {
        const bx = poi.x - dz * sign * 1.5 - dx * 1.2;
        const bz = poi.z + dx * sign * 1.5 - dz * 1.2;
        if (!free(bx, bz, Occ.Building | Occ.Road, 1) || crowded(bx, bz, 2, 2)) continue;
        drafts.push({ x: bx, z: bz, model: Prop.Bench, rot: Math.atan2(dx, dz), scale: 1 });
        claim(bx, bz, 2, 2);
      }
      return;
    }
    if (!CAFE_KINDS.has(poi.kind) || unit(index * 13 + 5) > 0.8) return;
    if (input.ownFurniture?.(poi.x, poi.z)) return;
    const start = unit(index * 13 + 6) * Math.PI * 2;
    const model = Prop.ParasolCream + Math.floor(unit(index * 13 + 7) * 3);
    for (let radius = 2; radius <= 16; radius += 2) {
      for (let i = 0; i < 12; i += 1) {
        const a = start + (i / 12) * Math.PI * 2;
        const px = poi.x + Math.cos(a) * radius;
        const pz = poi.z + Math.sin(a) * radius;
        if (!free(px, pz, Occ.Building | Occ.Road, 1.7)) continue;
        if (normalAt(grid, px, pz).y < 0.94) continue;
        const count = 1 + Math.floor(unit(index * 13 + 8) * 3);
        for (let n = 0; n < count; n += 1) {
          const qx = px - Math.sin(a) * 3.3 * n;
          const qz = pz + Math.cos(a) * 3.3 * n;
          if (!free(qx, qz, Occ.Building | Occ.Road, 1.7) || crowded(qx, qz, 3, 3)) continue;
          drafts.push({ x: qx, z: qz, model, rot: unit(index * 13 + 9 + n) * 6.28, scale: 1 });
          seat(qx, qz, index * 131 + n * 17 + 40, index * 13 + 12);
          claim(qx, qz, 3, 3);
        }
        return;
      }
    }
  });

  input.areas.forEach((area, index) => {
    if (area.kind !== 'outdoor_seating' || area.ring.length < 3) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of area.ring) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const model = Prop.ParasolCream + Math.floor(unit(index * 17 + 10) * 3);
    for (let x = minX + 1.8; x < maxX; x += 3.6) {
      for (let z = minZ + 1.8; z < maxZ; z += 3.6) {
        if (!pointInRing(area.ring, x, z)) continue;
        if (!free(x, z, Occ.Building | Occ.Road, 1.2) || crowded(x, z, 3, 3)) continue;
        const rot = (hash2i(Math.round(x), Math.round(z), seed) / 4294967296) * 6.28;
        drafts.push({ x, z, model, rot, scale: 1 });
        seat(x, z, hash2i(Math.round(x), Math.round(z), seed + 5) % 100000, index * 17 + 11);
        claim(x, z, 3, 3);
      }
    }
  });

  const count = drafts.length;
  const items: ScatterItems = {
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    z: new Float32Array(count),
    model: new Uint16Array(count),
    scale: new Float32Array(count),
    scaleY: new Float32Array(count),
    rot: new Float32Array(count),
    tint: new Float32Array(count * 3).fill(1),
  };
  const counts: number[] = [];
  drafts.forEach((d, n) => {
    items.x[n] = d.x;
    items.y[n] = heightAt(grid, d.x, d.z);
    items.z[n] = d.z;
    items.model[n] = d.model;
    items.scale[n] = d.scale;
    items.scaleY[n] = d.scale;
    items.rot[n] = d.rot;
    if (d.tint) items.tint.set(d.tint, n * 3);
    counts[d.model] = (counts[d.model] ?? 0) + 1;
  });
  return { items, lamps, counts, tableTennis };
}

/** Where a cafe chair stands and which way it faces (rotation about y, 0 = +z). */
export interface ChairSeat {
  x: number;
  z: number;
  yaw: number;
}

/** The chairs among placed props, for the crowd layer's cafe guests. */
export function chairSeats(items: ScatterItems): ChairSeat[] {
  const seats: ChairSeat[] = [];
  for (let i = 0; i < items.count; i += 1) {
    if (items.model[i] === Prop.Chair) seats.push({ x: items.x[i], z: items.z[i], yaw: items.rot[i] });
  }
  return seats;
}
