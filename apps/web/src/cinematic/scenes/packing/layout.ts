/**
 * Layout of the bedroom (packing set): every measure the builders, the cameras of shots.ts and
 * the tests share. Frame: metres, y up, the bed centred at the origin with its head towards -x,
 * mattress top at 0.45 m. The window wall stands at z = -1.2 behind the bed, the head wall at
 * x = -1.2 behind the headboard, the wall with the door at x = 2.5; the fourth wall is behind
 * the cameras and is not built.
 */
import type { Quality } from '../../../config';

/** Mattress top, metres. */
export const BED_TOP_M = 0.45;

/** The bed: half sizes of the mattress, frame and headboard. */
export const BED = {
  halfX: 1.0,
  halfZ: 0.71,
  frameHalfX: 1.05,
  frameHalfZ: 0.75,
  headboardTopM: 0.98,
} as const;

/** Suitcase shell: length along x, depth along z, height. */
export const CASE = { x: 0.15, z: 0.12, length: 0.78, depth: 0.52, height: 0.24 } as const;

/** Where the thrown-back duvet starts (its edge towards the head), x in metres. */
export const DUVET_EDGE_X = 0.6;

/** Wall thickness of the suitcase shell. */
export const CASE_WALL_M = 0.015;

/** Height of the suitcase lid (a shallow tray). */
export const LID_HEIGHT_M = 0.07;

/** The room: its three built walls, metres. */
export const ROOM = {
  /** Window wall behind the bed. */
  backZ: -1.2,
  /** Head wall behind the headboard. */
  sideX: -1.2,
  /** Wall with the door, at the foot end. */
  rightX: 2.5,
  /** How far the floor runs towards the cameras. */
  frontZ: 3.2,
  heightM: 2.5,
  /** Window opening in the back wall: x range and y range. */
  window: { x0: -0.6, x1: 0.9, y0: 0.95, y1: 2.15 },
} as const;

/** Furniture footprints on the floor: min and max x and z, and the height, metres. */
export const FURNITURE = {
  /** Bedside table on the room side of the bed head. */
  bedside: { x0: -1.17, x1: -0.75, z0: 0.8, z1: 1.2, heightM: 0.52 },
  /** Wardrobe on the head wall, doors towards +x. */
  wardrobe: { x0: -1.2, x1: -0.62, z0: 1.62, z1: 2.62, heightM: 2.05 },
  /** Desk on the window wall, right of the window. */
  desk: { x0: 1.4, x1: 2.45, z0: -1.19, z1: -0.63, heightM: 0.74 },
  /** Desk chair, pulled out and turned towards the bed. */
  chair: { x0: 1.62, x1: 2.08, z0: -0.4, z1: 0.06, heightM: 0.9 },
  /** Rug on the room side of the bed. */
  rug: { x0: -0.7, x1: 0.95, z0: 0.84, z1: 1.94, heightM: 0.012 },
} as const;

/** The bedside lamp: where its shade (and its light) sits. */
export const LAMP = { x: -1.0, y: 0.86, z: 1.04 } as const;

/** Exposure the bedroom is lit for (the real look multiplies it by REAL_GAIN). */
export const PACKING_EXPOSURE = 0.6;

/** Budget of the set per frame, main pass plus shadow pass, the seated figure included. */
export const PACKING_BUDGET = {
  low: { triangles: 40000, calls: 24 },
  medium: { triangles: 60000, calls: 40 },
  high: { triangles: 60000, calls: 40 },
} as const satisfies Record<Quality, { triangles: number; calls: number }>;

/** Edge length of the set's one texture atlas per tier, texels. */
export const ATLAS_PX = { low: 512, medium: 1024, high: 1024 } as const satisfies Record<
  Quality,
  number
>;

/** Corners of the inside of the case floor (min x and z, max x and z), set frame. */
export function caseCorners(): { a: [number, number, number]; b: [number, number, number] } {
  const y = BED_TOP_M + CASE_WALL_M;
  return {
    a: [CASE.x - CASE.length / 2 + CASE_WALL_M, y, CASE.z - CASE.depth / 2 + CASE_WALL_M],
    b: [CASE.x + CASE.length / 2 - CASE_WALL_M, y, CASE.z + CASE.depth / 2 - CASE_WALL_M],
  };
}

/** Where the player lands on the closed case in s10: hips on its front edge, facing +z. */
export function sitSpot(): { x: number; z: number; yaw: number } {
  return { x: CASE.x + 0.04, z: CASE.z + CASE.depth / 2 - 0.02, yaw: 0.3 };
}

/** The things PACK! stuffs into the case, in the order they fly in. */
export const PACK_ITEMS = ['laptop', 'cables', 'laptop2', 'bat', 'antenna'] as const;
export type PackItem = (typeof PACK_ITEMS)[number];

/** Where a thing comes to rest: offset from the centre of the case floor, metres, and turns. */
interface Rest {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Resting places in the case (its inside is 0.75 x 0.49 m, the rim 0.225 m above the floor). */
export const PACK_REST: Readonly<Record<PackItem, Rest>> = {
  laptop: { x: -0.13, y: 0.011, z: -0.04, yaw: -0.06 },
  cables: { x: 0.2, y: 0.1, z: 0.03, yaw: 0.4 },
  laptop2: { x: -0.12, y: 0.034, z: 0.0, yaw: 0.14 },
  bat: { x: -0.1, y: 0.052, z: 0.06, yaw: 0.85 },
  // On top of everything, the one way it fits: corner to corner, just over the rim.
  antenna: { x: 0.0, y: 0.245, z: 0.0, yaw: -0.56 },
};

/**
 * PACK! as a short animation (Felix 2026-11-26: "just animate it through"), seconds into s10:
 * each thing is thrown in from the right, above the camera, and lands; the knot of cables
 * springs open; the antenna lands lengthways over both rims and swivels into the diagonal;
 * the lid slams on it and bounces back; the player drops onto the lid (KA-CHUNK!) and the tape
 * goes round (RRRIP).
 */
export const PACK_TIMES = {
  flights: {
    laptop: [0.5, 0.8],
    cables: [0.95, 1.2],
    laptop2: [1.4, 1.65],
    bat: [1.85, 2.1],
    antenna: [2.25, 2.5],
  },
  /** The knot springs from its bundle to its full size. */
  spring: [1.2, 1.45],
  /** The antenna swivels from lengthways into the diagonal. */
  swivel: [2.6, 2.8],
  /** The lid slams down onto the antenna ... */
  slam: [2.95, 3.12],
  /** ... and bounces back: nope. */
  bounce: [3.12, 3.3],
  /** The player falls onto the lid and presses it shut at the end. */
  drop: [3.4, 3.65],
  /** The tape goes round. */
  tape: 4.15,
  /** Length of s10. */
  end: 5.0,
} as const;

/** Lid angles, radians: open flat behind the case, where the slam stops, where it bounces to. */
const LID_OPEN = Math.PI * 0.97;
const LID_SLAM = 0.22;
const LID_NOPE = 0.62;
/** Height the player falls from, above the seat, metres. */
const DROP_M = 0.75;
/** Where a throw starts, relative to where the thing lands: right, above, towards the camera. */
const THROW: Readonly<Record<PackItem, [number, number, number, number]>> = {
  // x, y, z offset in metres and the spin (radians) the thing loses on the way.
  laptop: [0.55, 0.85, 0.7, 1.6],
  cables: [0.45, 0.95, 0.75, 3.2],
  laptop2: [0.6, 0.8, 0.65, -1.4],
  bat: [0.5, 0.9, 0.8, 4.4],
  antenna: [0.35, 0.8, 0.9, 0.7],
};

/** Where one thing is and how it turns, set frame. */
export interface ItemPose {
  shown: boolean;
  x: number;
  y: number;
  z: number;
  /** Euler angles, order YXZ, as `place` in batch.ts. */
  yaw: number;
  pitch: number;
  roll: number;
  /** Uniform scale and an extra factor on the height (the squash of a landing). */
  scale: number;
  squash: number;
}

/** How the set looks in a shot: lid angle, the things, the player. */
export interface PackingPose {
  /** Lid angle, radians: 0 closed, PI open flat behind the case. */
  lid: number;
  items: Readonly<Record<PackItem, ItemPose>>;
  /** The player is in the picture: falling onto the lid or sitting on it. */
  sitting: boolean;
  /** How far above the seat the player still is, metres (0 seated). */
  drop: number;
  /** Tape round the closed case, the cable end and the bat's handle sticking out. */
  taped: boolean;
}

/** 0..1 through [a, b] at t, clamped. */
function through([a, b]: readonly [number, number], t: number): number {
  return Math.min(Math.max((t - a) / (b - a), 0), 1);
}

function mix(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

/** Pose of one thing at t seconds into s10. */
function itemPose(id: PackItem, t: number, lid: number): ItemPose {
  const rest = PACK_REST[id];
  const flight = PACK_TIMES.flights[id];
  const [dx, dy, dz, spin] = THROW[id];
  const u = through(flight, t);
  const left = 1 - u;
  const floorY = BED_TOP_M + CASE_WALL_M;
  // Thrown: straight across, a parabola down; it loses its spin as it lands.
  const x = CASE.x + rest.x + dx * left;
  let y = floorY + rest.y + dy * left * left + 0.18 * 4 * u * left;
  const z = CASE.z + rest.z + dz * left;
  let yaw = rest.yaw + spin * left;
  let pitch = 0.7 * Math.sin(spin * left);
  // A squash right after the landing.
  const land = t - flight[1];
  const squash = land > 0 && land < 0.14 ? 1 - 0.22 * Math.sin((land / 0.14) * Math.PI) : 1;
  let scale = 1;
  if (id === 'cables') {
    // Lands as a tight bundle, then SPROING: overshoots and settles.
    const k = through(PACK_TIMES.spring, t);
    scale = k <= 0 ? 0.5 : mix(0.5, 1, k) + 0.22 * Math.sin(k * Math.PI);
  }
  if (id === 'antenna') {
    // Lands lengthways, too long, over both rims; swivels into the diagonal.
    const k = smoothstep(0, 1, through(PACK_TIMES.swivel, t));
    yaw = mix(0, rest.yaw, k) + spin * left;
    y += 0.01 * Math.sin(k * Math.PI);
    pitch = 0.25 * left;
  }
  if (u === 0 && t < flight[0]) return hidden();
  // Once the lid is shut the things are inside and need not be drawn.
  const shown = lid > 0.02;
  return { shown, x, y, z, yaw, pitch, roll: 0, scale, squash };
}

function hidden(): ItemPose {
  return { shown: false, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, scale: 1, squash: 1 };
}

/** Lid angle at t seconds into s10. */
function lidAt(t: number): number {
  const { slam, bounce, drop } = PACK_TIMES;
  if (t < slam[0]) return LID_OPEN;
  if (t < slam[1]) {
    const k = through(slam, t);
    return mix(LID_OPEN, LID_SLAM, k * k);
  }
  if (t < bounce[1]) {
    const k = through(bounce, t);
    return mix(LID_SLAM, LID_NOPE, 1 - (1 - k) * (1 - k));
  }
  // The player's fall: the lid goes down with the last third of it.
  const shut: [number, number] = [mix(drop[0], drop[1], 0.68), drop[1]];
  return mix(LID_NOPE, 0, through(shut, t));
}

/** The things of PACK! all at once: hidden (the empty case of the bridge) or by s10's clock. */
function items(t: number | null, lid: number): Record<PackItem, ItemPose> {
  return Object.fromEntries(
    PACK_ITEMS.map((id) => [id, t === null ? hidden() : itemPose(id, t, lid)]),
  ) as Record<PackItem, ItemPose>;
}

/** Pose of the set for a shot id at t seconds into it. */
export function packingPose(shotId: string, t: number): PackingPose {
  if (shotId === 't10') {
    return { lid: LID_OPEN, items: items(null, LID_OPEN), sitting: false, drop: 0, taped: false };
  }
  // s10, and the end state for any other shot of the set.
  const time = shotId === 's10' ? t : PACK_TIMES.end;
  const lid = lidAt(time);
  const [d0, d1] = PACK_TIMES.drop;
  const fall = through(PACK_TIMES.drop, time);
  const after = time - d1;
  const bounce = after > 0 && after < 0.2 ? 0.03 * Math.sin((after / 0.2) * Math.PI) : 0;
  return {
    lid,
    items: items(time, lid),
    sitting: time >= d0,
    drop: time < d1 ? DROP_M * (1 - fall * fall) : bounce,
    taped: time >= PACK_TIMES.tape,
  };
}

/** Smooth Hermite step, as in GLSL. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

/** Distance from (x, z) to a footprint; 0 inside. */
function distanceTo(
  rect: { x0: number; x1: number; z0: number; z1: number },
  x: number,
  z: number,
): number {
  const dx = Math.max(rect.x0 - x, 0, x - rect.x1);
  const dz = Math.max(rect.z0 - z, 0, z - rect.z1);
  return Math.hypot(dx, dz);
}

/** What stands on the floor and how dark it is underneath (1 is open floor). */
const FLOOR_OCCLUDERS = [
  { x0: -BED.frameHalfX, x1: BED.frameHalfX, z0: -BED.frameHalfZ, z1: BED.frameHalfZ, k: 0.3 },
  { ...FURNITURE.wardrobe, k: 0.45 },
  { ...FURNITURE.bedside, k: 0.5 },
  { ...FURNITURE.desk, k: 0.5 },
  { ...FURNITURE.chair, k: 0.72 },
] as const;

/**
 * Baked ambient occlusion of the floor at (x, z), 0..1: dark under and close round the
 * furniture and along the walls, so nothing floats where the window light does not reach.
 */
export function floorOcclusion(x: number, z: number): number {
  let light = 1;
  for (const item of FLOOR_OCCLUDERS) {
    const near = smoothstep(0, 0.32, distanceTo(item, x, z));
    light *= item.k + (1 - item.k) * near;
  }
  const wall = Math.min(x - ROOM.sideX, z - ROOM.backZ, ROOM.rightX - x);
  return light * (0.72 + 0.28 * smoothstep(0, 0.45, wall));
}

/**
 * Baked ambient occlusion of a wall at height y, with along the distance to the nearest room
 * corner along the wall, 0..1: darker towards floor, ceiling and corners.
 */
export function wallOcclusion(y: number, along: number): number {
  const floor = 0.8 + 0.2 * smoothstep(0, 0.5, y);
  const ceiling = 0.88 + 0.12 * smoothstep(0, 0.4, ROOM.heightM - y);
  const corner = 0.8 + 0.2 * smoothstep(0, 0.6, along);
  return floor * ceiling * corner;
}

/** Baked occlusion of the bed sheet at (x, z): under the case, the pillow and the duvet edge. */
export function sheetOcclusion(x: number, z: number): number {
  const shell = {
    x0: CASE.x - CASE.length / 2,
    x1: CASE.x + CASE.length / 2,
    z0: CASE.z - CASE.depth / 2,
    z1: CASE.z + CASE.depth / 2,
  };
  const lid = { ...shell, z0: shell.z0 - CASE.depth, z1: shell.z0 };
  const pillow = { x0: -0.97, x1: -0.59, z0: -0.31, z1: 0.35 };
  let light = 1;
  light *= 0.5 + 0.5 * smoothstep(0, 0.09, distanceTo(shell, x, z));
  light *= 0.72 + 0.28 * smoothstep(0, 0.07, distanceTo(lid, x, z));
  light *= 0.7 + 0.3 * smoothstep(0, 0.08, distanceTo(pillow, x, z));
  light *= 0.75 + 0.25 * smoothstep(0, 0.1, DUVET_EDGE_X - x);
  return light;
}
