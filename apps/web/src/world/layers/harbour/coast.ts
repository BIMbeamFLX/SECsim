/**
 * Where the harbour and coast kit goes: armour looks, crates and lifebuoys on the quays, light
 * towers on the pier heads, lateral marks and mooring buoys, flying and perched gulls, and the
 * sailing berths that hold motor cruisers. Pure: coastKit.ts renders it, the tests check it.
 */
import { hashInt, type Rng } from '../../../util/random';
import { pointInRing } from '../../footprints';
import type { Road, Vec2 } from '../../format';
import { PIER, type PierPlan } from '../../mesh/piers';
import { QUAY, type QuayFace } from '../../mesh/quay';
import type { ArmourPiece } from './armour';
import type { BoatPlacement } from './boats';

/** Axis-aligned box, metres. */
export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** Uniform hash in [0, 1) of an integer key and a salt. */
function hash01(key: number, salt: number): number {
  return hashInt(Math.imul(key, 31) + salt) / 4294967296;
}

// --- armour ---------------------------------------------------------------------------------

/** Rock sets of the kit in the order the armour variants pick them. */
export const ARMOUR_ROCKS = ['rock_a', 'rock_b', 'rock_c', 'rock_d'] as const;
/** Uniform scale of kit armour pieces (the rocks are 2.2 m long, the tetrapod 2.24 m across). */
export const ARMOUR_SCALE = { min: 0.8, max: 1.3 } as const;
/** Size range armour.ts gives boulders (scale[2]), mapped onto ARMOUR_SCALE. */
const BOULDER_SIZE = { min: 0.55, max: 1.5 } as const;

/** Rock variant and uniform scale of a planned piece; position and turn stay as planned. */
export function armourLook(
  piece: ArmourPiece,
  isUnit: boolean,
): { variant: number; scale: number } {
  const size = piece.scale[2];
  if (isUnit) return { variant: 0, scale: clamp(size, ARMOUR_SCALE.min, ARMOUR_SCALE.max) };
  const share = clamp((size - BOULDER_SIZE.min) / (BOULDER_SIZE.max - BOULDER_SIZE.min), 0, 1);
  const key = hashInt(Math.round(piece.x * 100) ^ hashInt(Math.round(piece.z * 100)));
  return {
    variant: key % ARMOUR_ROCKS.length,
    scale: ARMOUR_SCALE.min + share * (ARMOUR_SCALE.max - ARMOUR_SCALE.min),
  };
}

// --- levels of detail -----------------------------------------------------------------------

/** How far and how many items each level of a pool draws, finest first. */
export interface LevelLimits {
  maxM: readonly number[];
  maxCount: readonly number[];
}

/**
 * Level of each item by distance into levels (-1: not drawn). The nearest items take the
 * finest level until it is full or out of reach, then the next. Items culled by the caller
 * carry an infinite distance. order is scratch space of the same length. Returns the count
 * per level.
 */
export function assignLevels(
  distances: Float32Array,
  limits: LevelLimits,
  levels: Int8Array,
  order: Uint32Array,
): number[] {
  const reach = Math.max(...limits.maxM);
  let count = 0;
  for (let i = 0; i < distances.length; i += 1) {
    const distance = distances[i];
    if (Number.isFinite(distance) && distance <= reach) order[count++] = i;
  }
  if (count > 1) order.subarray(0, count).sort((a, b) => distances[a] - distances[b]);
  const used = limits.maxM.map(() => 0);
  levels.fill(-1);
  let level = 0;
  for (let n = 0; n < count; n += 1) {
    const i = order[n];
    const distance = distances[i];
    while (
      level < limits.maxM.length &&
      (distance > limits.maxM[level] || used[level] >= limits.maxCount[level])
    ) {
      level += 1;
    }
    if (level >= limits.maxM.length) break;
    levels[i] = level;
    used[level] += 1;
  }
  return used;
}

// --- quay props -----------------------------------------------------------------------------

/** Sets that stand on the quays. */
export const QUAY_PROP_KINDS = [
  'crate_wood_a',
  'crate_wood_b',
  'crate_fish',
  'barrel_plastic',
  'barrel_steel',
  'lifebuoy_stand',
] as const;
/** Kind of quay prop. */
export type QuayPropKind = (typeof QUAY_PROP_KINDS)[number];

/** One quay prop: foot position and heading (the model's front, +z, turned to yaw). */
export interface QuayProp {
  kind: QuayPropKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Layout of the quay props. */
export const QUAY_PROPS = {
  /** Spacing of the groups along the sea faces of harbour quays, metres. */
  spacingM: 25,
  /** Distance of a group from the quay edge, on the cap, metres. */
  setbackM: 1.6,
  /** Every n-th group is a lifebuoy on its post. */
  lifebuoyEvery: 2,
  /** Caps lower than this above the sea are town sea walls (promenades): no props, metres. */
  minTopM: QUAY.harbourTopM - 0.3,
  /** Gap between the items of a group, metres. */
  gapM: 0.9,
} as const;

/** Height of the props that stack (crates), metres. */
const STACK_M: Partial<Record<QuayPropKind, number>> = { crate_fish: 0.254 };
// crate_wood_a stays out: its lod1 fell apart in the decimation and lod0 reads as a chest.
const GROUP_KINDS = [
  'crate_wood_b',
  'crate_fish',
  'barrel_plastic',
  'barrel_steel',
] as const;

/**
 * Crates, drums and lifebuoys along the harbour quays: a group every spacingM of sea face, set
 * back from the edge on the cap and turned along it; every second group is a lifebuoy facing
 * the water. Town sea walls get none; spots blocked(x, z) rejects (roads, footways) are
 * skipped.
 */
export function planQuayProps(
  faces: readonly QuayFace[],
  seaY: number,
  rng: Rng,
  blocked: (x: number, z: number) => boolean,
): QuayProp[] {
  const props: QuayProp[] = [];
  let travelled = 0;
  let next = QUAY_PROPS.spacingM / 2;
  let group = 0;
  for (const face of faces) {
    if (!face.sea || face.topY - seaY < QUAY_PROPS.minTopM) continue;
    const length = Math.hypot(face.bx - face.ax, face.bz - face.az);
    if (length < 1e-3) continue;
    const dx = (face.bx - face.ax) / length;
    const dz = (face.bz - face.az) / length;
    const along = Math.atan2(dx, dz);
    while (next <= travelled + length) {
      const t = (next - travelled) / length;
      next += QUAY_PROPS.spacingM;
      group += 1;
      const x0 = face.ax + (face.bx - face.ax) * t - face.nx * QUAY_PROPS.setbackM;
      const z0 = face.az + (face.bz - face.az) * t - face.nz * QUAY_PROPS.setbackM;
      const y = face.topA + (face.topB - face.topA) * t;
      if (blocked(x0, z0)) continue;
      if (group % QUAY_PROPS.lifebuoyEvery === 0) {
        props.push({ kind: 'lifebuoy_stand', x: x0, y, z: z0, yaw: Math.atan2(face.nx, face.nz) });
        continue;
      }
      const kind = rng.pick(GROUP_KINDS);
      const count = 1 + rng.int(3);
      for (let k = 0; k < count; k += 1) {
        const shift = (k - (count - 1) / 2) * QUAY_PROPS.gapM;
        const x = x0 + dx * shift;
        const z = z0 + dz * shift;
        if (blocked(x, z)) continue;
        const yaw = along + (rng.next() - 0.5) * 0.3;
        const step = STACK_M[kind] ?? 0;
        const layers = step > 0 ? 1 + rng.int(3) : 1;
        for (let layer = 0; layer < layers; layer += 1) {
          props.push({ kind, x, y: y + layer * step, z, yaw: yaw + layer * 0.06 });
        }
      }
    }
    travelled += length;
  }
  return props;
}

/** True where (x, z) lies on a road or footway: its half width plus margin from its line. */
export function roadBlocker(
  roads: readonly Road[],
  bounds: Bounds,
  marginM: number,
): (x: number, z: number) => boolean {
  const cellM = 16;
  const cells = new Map<string, { ax: number; az: number; bx: number; bz: number; r: number }[]>();
  for (const road of roads) {
    if (road.tunnel) continue;
    const r = road.width_m / 2 + marginM;
    for (let i = 1; i < road.points.length; i += 1) {
      const [ax, az] = road.points[i - 1];
      const [bx, bz] = road.points[i];
      const minX = Math.min(ax, bx) - r;
      const maxX = Math.max(ax, bx) + r;
      const minZ = Math.min(az, bz) - r;
      const maxZ = Math.max(az, bz) + r;
      if (maxX < bounds.minX || minX > bounds.maxX || maxZ < bounds.minZ || minZ > bounds.maxZ) {
        continue;
      }
      const segment = { ax, az, bx, bz, r };
      for (let cx = Math.floor(minX / cellM); cx <= Math.floor(maxX / cellM); cx += 1) {
        for (let cz = Math.floor(minZ / cellM); cz <= Math.floor(maxZ / cellM); cz += 1) {
          const key = `${cx}:${cz}`;
          const list = cells.get(key);
          if (list) list.push(segment);
          else cells.set(key, [segment]);
        }
      }
    }
  }
  return (x, z) => {
    const list = cells.get(`${Math.floor(x / cellM)}:${Math.floor(z / cellM)}`);
    if (!list) return false;
    for (const s of list) {
      const ex = s.bx - s.ax;
      const ez = s.bz - s.az;
      const lengthSq = ex * ex + ez * ez;
      const t = lengthSq > 0 ? clamp(((x - s.ax) * ex + (z - s.az) * ez) / lengthSq, 0, 1) : 0;
      if (Math.hypot(x - (s.ax + ex * t), z - (s.az + ez * t)) <= s.r) return true;
    }
    return false;
  };
}

// --- pier-head lights and buoys -------------------------------------------------------------

/** Colour of a pier-head light tower. */
export type LightKind = 'harbour_light_red' | 'harbour_light_green';

/** A light tower on a pier head, with the direction from the structure out along it to sea. */
export interface HarbourLight {
  kind: LightKind;
  planId: number;
  x: number;
  y: number;
  z: number;
  outX: number;
  outZ: number;
}

/** Shortest structure that gets a light, and the inset of a tower from the outline, metres. */
export const LIGHTS = {
  minLengthM: 40,
  /** Heads closer than this to a lit one share its light (mounds mapped in pieces), metres. */
  minSpacingM: 20,
  rubbleInsetM: PIER.rubbleSlopeM + 1.5,
  deckInsetM: 1.5,
} as const;

function centreOf(ring: readonly Vec2[]): { x: number; z: number } {
  let x = 0;
  let z = 0;
  for (const point of ring) {
    x += point[0];
    z += point[1];
  }
  return { x: x / ring.length, z: z / ring.length };
}

/**
 * Light towers on pier heads, IALA region A as seen from sea: red (port hand) on breakwaters,
 * green (starboard hand) on groynes and jetties. The head is the end of the structure in the
 * deepest water; the tower stands on the crest, inset from the outline towards the middle.
 */
export function planHarbourLights(
  plans: readonly PierPlan[],
  groundAt: (x: number, z: number) => number,
): HarbourLight[] {
  const lights: HarbourLight[] = [];
  for (const plan of plans) {
    const rubble = plan.kind === 'breakwater' || plan.kind === 'groyne';
    if (!rubble && plan.kind !== 'jetty') continue;
    if (Math.max(plan.maxX - plan.minX, plan.maxZ - plan.minZ) < LIGHTS.minLengthM) continue;
    const ends: readonly Vec2[] =
      plan.line && plan.line.length >= 2
        ? [plan.line[0], plan.line[plan.line.length - 1]]
        : plan.ring;
    let head = ends[0];
    let deepest = Infinity;
    for (const point of ends) {
      const ground = groundAt(point[0], point[1]);
      if (ground < deepest) {
        deepest = ground;
        head = point;
      }
    }
    if (deepest > plan.seaY - 1) continue;
    const centre = centreOf(plan.ring);
    const reach = Math.hypot(head[0] - centre.x, head[1] - centre.z);
    if (reach < 1) continue;
    const outX = (head[0] - centre.x) / reach;
    const outZ = (head[1] - centre.z) / reach;
    let inset = rubble ? LIGHTS.rubbleInsetM : LIGHTS.deckInsetM;
    while (
      inset < reach &&
      !pointInRing(plan.ring, head[0] - outX * inset, head[1] - outZ * inset)
    ) {
      inset += 1;
    }
    const x = head[0] - outX * inset;
    const z = head[1] - outZ * inset;
    if (!pointInRing(plan.ring, x, z)) continue;
    const kind: LightKind =
      plan.kind === 'breakwater' ? 'harbour_light_red' : 'harbour_light_green';
    if (lights.some((lit) => Math.hypot(lit.x - x, lit.z - z) < LIGHTS.minSpacingM)) continue;
    lights.push({ kind, planId: plan.id, x, y: plan.topY, z, outX, outZ });
  }
  return lights;
}

/** Floating sets. */
export type BuoyKind = 'marker_port' | 'marker_starboard' | 'buoy_light' | 'mooring_buoy';

/** A buoy on the water: position and heading. */
export interface Buoy {
  kind: BuoyKind;
  x: number;
  z: number;
  yaw: number;
}

/** Layout of the buoys, metres. */
export const BUOYS = {
  /** Lateral marks lie this far out from a lit head along the structure. */
  markOffM: 30,
  /** The light buoy lies this far out from the first lit breakwater head. */
  lightBuoyOffM: 140,
  mooringStepM: 14,
  /** Free water around a mooring buoy (boats swing). */
  mooringClearM: 7,
  /** Least shelter (layers/sea/shelter.ts) of mooring water, 0..1. */
  minCalm: 0.6,
  /** Mooring water reaches this far beyond the bounds of pontoons and jetties. */
  marinaMarginM: 40,
} as const;

/**
 * Lateral marks off each lit head, out along the structure and in the colour of its light,
 * and one light buoy farther out off the first breakwater head. water(x, z, r) accepts free
 * water deep enough for a buoy within r.
 */
export function planMarks(
  lights: readonly HarbourLight[],
  water: (x: number, z: number, radiusM: number) => boolean,
): Buoy[] {
  const marks: Buoy[] = [];
  let lit = false;
  for (const light of lights) {
    const yaw = Math.atan2(light.outX, light.outZ);
    const x = light.x + light.outX * BUOYS.markOffM;
    const z = light.z + light.outZ * BUOYS.markOffM;
    if (water(x, z, 4)) {
      const kind = light.kind === 'harbour_light_red' ? 'marker_port' : 'marker_starboard';
      marks.push({ kind, x, z, yaw });
    }
    if (lit || light.kind !== 'harbour_light_red') continue;
    const fx = light.x + light.outX * BUOYS.lightBuoyOffM;
    const fz = light.z + light.outZ * BUOYS.lightBuoyOffM;
    if (water(fx, fz, 6)) {
      marks.push({ kind: 'buoy_light', x: fx, z: fz, yaw });
      lit = true;
    }
  }
  return marks;
}

/**
 * Mooring buoys on calm marina water: a jittered grid over the bounds of pontoons and jetties
 * (plus a margin), spots with calm(x, z) >= minCalm that water() keeps clear; at most
 * maxCount, the ones nearest the middle of the marina first.
 */
export function planMoorings(
  plans: readonly PierPlan[],
  calm: (x: number, z: number) => number,
  water: (x: number, z: number, radiusM: number) => boolean,
  rng: Rng,
  maxCount: number,
): Buoy[] {
  const marina = plans.filter((plan) => plan.kind === 'pontoon' || plan.kind === 'jetty');
  if (marina.length === 0 || maxCount <= 0) return [];
  const m = BUOYS.marinaMarginM;
  const bounds = {
    minX: Math.min(...marina.map((plan) => plan.minX)) - m,
    maxX: Math.max(...marina.map((plan) => plan.maxX)) + m,
    minZ: Math.min(...marina.map((plan) => plan.minZ)) - m,
    maxZ: Math.max(...marina.map((plan) => plan.maxZ)) + m,
  };
  const midX = (bounds.minX + bounds.maxX) / 2;
  const midZ = (bounds.minZ + bounds.maxZ) / 2;
  const spots: Buoy[] = [];
  const step = BUOYS.mooringStepM;
  for (let x = bounds.minX + step / 2; x < bounds.maxX; x += step) {
    for (let z = bounds.minZ + step / 2; z < bounds.maxZ; z += step) {
      const px = x + rng.range(-0.3, 0.3) * step;
      const pz = z + rng.range(-0.3, 0.3) * step;
      const yaw = rng.range(0, Math.PI * 2);
      if (calm(px, pz) < BUOYS.minCalm || !water(px, pz, BUOYS.mooringClearM)) continue;
      spots.push({ kind: 'mooring_buoy', x: px, z: pz, yaw });
    }
  }
  spots.sort((a, b) => Math.hypot(a.x - midX, a.z - midZ) - Math.hypot(b.x - midX, b.z - midZ));
  return spots.slice(0, maxCount);
}

// --- gulls ----------------------------------------------------------------------------------

/** Flock around the camera: radius, cell size, most gulls per cell, wingbeat, bank, metres. */
export const GULLS = {
  radiusM: 400,
  cellM: 160,
  perCell: 3,
  flapHz: 2.6,
  bankRad: 0.35,
  /** Gulls roost at night: none fly or perch below this daylight. */
  minDaylight: 0.2,
} as const;

/** A gull cell that holds gulls: its centre and the seed of its first gull. */
export interface GullCell {
  cx: number;
  cz: number;
  keys: number[];
}

/** Cells of the flock within radiusM of (x, z) whose centre lies over the sea. */
export function gullCells(
  x: number,
  z: number,
  isSea: (x: number, z: number) => boolean,
): GullCell[] {
  const out: GullCell[] = [];
  const size = GULLS.cellM;
  const r = GULLS.radiusM;
  for (let i = Math.floor((x - r) / size); i <= Math.floor((x + r) / size); i += 1) {
    for (let j = Math.floor((z - r) / size); j <= Math.floor((z + r) / size); j += 1) {
      const cx = (i + 0.5) * size;
      const cz = (j + 0.5) * size;
      if (Math.hypot(cx - x, cz - z) > r) continue;
      const key = hashInt(Math.imul(i, 73856093) ^ Math.imul(j, 19349663));
      const count = key % (GULLS.perCell + 1);
      if (count === 0 || !isSea(cx, cz)) continue;
      const keys: number[] = [];
      for (let k = 0; k < count; k += 1) keys.push(hashInt(key + k * 977));
      out.push({ cx, cz, keys });
    }
  }
  return out;
}

/** Pose of a flying gull: position, heading (model front +z), roll and morph weights. */
export interface GullPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  roll: number;
  /** Weights of the morph targets flap_up and flap_down, 0..1. */
  up: number;
  down: number;
}

/**
 * Pose at time t of the flying gull seeded by key over cell (cx, cz): it circles a point of the
 * cell 7 to 29 m above the sea and flaps in bursts of whole wingbeats between glides.
 */
export function gullPose(
  key: number,
  cx: number,
  cz: number,
  seaY: number,
  t: number,
  out: GullPose,
): GullPose {
  const radius = 14 + hash01(key, 1) * 40;
  const speed = 7 + hash01(key, 2) * 3;
  const turn = hash01(key, 3) < 0.5 ? -1 : 1;
  const angle = hash01(key, 4) * Math.PI * 2 + (turn * speed * t) / radius;
  const ox = (hash01(key, 5) - 0.5) * GULLS.cellM * 0.8;
  const oz = (hash01(key, 6) - 0.5) * GULLS.cellM * 0.8;
  out.x = cx + ox + Math.cos(angle) * radius;
  out.z = cz + oz + Math.sin(angle) * radius;
  out.y = seaY + 7 + hash01(key, 7) * 22 + Math.sin(t * 0.3 + hash01(key, 8) * 6) * 2;
  out.yaw = Math.atan2(-Math.sin(angle) * turn, Math.cos(angle) * turn);
  out.roll = GULLS.bankRad * turn;
  const cycle = 6 + hash01(key, 9) * 5;
  const beats = Math.max(1, Math.round(cycle * 0.4 * GULLS.flapHz));
  const flapS = beats / GULLS.flapHz;
  const phase = (t + hash01(key, 10) * cycle) % cycle;
  const wing = phase < flapS ? Math.sin(phase * GULLS.flapHz * Math.PI * 2) : 0;
  out.up = Math.max(0, wing);
  out.down = Math.max(0, -wing);
  return out;
}

/** A spot a gull may sit on: the coping of a harbour quay, facing the water. */
export interface Perch {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Perches every spacingM along the sea faces of harbour quays, 0.25 m in from the edge. */
export function planPerches(faces: readonly QuayFace[], seaY: number, spacingM = 9): Perch[] {
  const perches: Perch[] = [];
  for (const face of faces) {
    if (!face.sea || face.topY - seaY < QUAY_PROPS.minTopM) continue;
    const length = Math.hypot(face.bx - face.ax, face.bz - face.az);
    for (let s = spacingM / 2; s < length; s += spacingM) {
      const t = s / length;
      perches.push({
        x: face.ax + (face.bx - face.ax) * t - face.nx * 0.25,
        y: face.topA + (face.topB - face.topA) * t,
        z: face.az + (face.bz - face.az) * t - face.nz * 0.25,
        yaw: Math.atan2(face.nx, face.nz),
      });
    }
  }
  return perches;
}

/** Whether perch i holds a gull: about a third of them, the same ones every frame. */
export function perchTaken(index: number): boolean {
  return hashInt(index * 2654435761) % 3 === 0;
}

// --- yachts ---------------------------------------------------------------------------------

/** Share of the sailing berths in calm water that hold a motor cruiser instead. */
export const YACHT_SHARE = 0.35;
/** Sailing boats with less swell than this lie at marina berths. */
const MARINA_SWELL = 0.45;

/**
 * Split the boats: a share of the sailing boats at calm marina berths become motor cruisers
 * (same berth, heading and hull colour); one draw per boat keeps the choice stable.
 */
export function pickYachts(
  boats: readonly BoatPlacement[],
  share: number,
  rng: Rng,
): { yachts: BoatPlacement[]; others: BoatPlacement[] } {
  const yachts: BoatPlacement[] = [];
  const others: BoatPlacement[] = [];
  for (const boat of boats) {
    const draw = rng.next();
    if (boat.type === 'sail' && boat.swell < MARINA_SWELL && draw < share) yachts.push(boat);
    else others.push(boat);
  }
  return { yachts, others };
}
