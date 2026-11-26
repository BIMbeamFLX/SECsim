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

/** Where the player sits on the closed case in mg2r: hips on its front edge, facing +z. */
export function sitSpot(): { x: number; z: number; yaw: number } {
  return { x: CASE.x + 0.04, z: CASE.z + CASE.depth / 2 - 0.02, yaw: 0.3 };
}

/** How the set looks in a shot: lid angle, what is shown. */
export interface PackingPose {
  /** Lid angle, radians: 0 closed, PI open flat behind the case. */
  lid: number;
  /** v1 jump cut whose items are in the case, or -1 for an empty case. */
  items: number;
  sitting: boolean;
  /** Tape round the closed case and the cable end sticking out (mg2r). */
  taped: boolean;
}

/** Lid angle per cut, radians: 0 closed, PI open flat behind the case. */
const LID_BY_CUT = [Math.PI * 0.97, Math.PI * 0.97, Math.PI * 0.42, Math.PI * 0.07] as const;
/** Seconds into the shot at which each jump cut starts. */
const CUTS_S = [0, 2, 4, 6] as const;

/** Index of the jump cut at t seconds into the shot. */
export function packingCut(t: number): number {
  let cut = 0;
  for (const [i, start] of CUTS_S.entries()) if (t >= start) cut = i;
  return cut;
}

/** Pose of the set for a shot id at t seconds into it. */
export function packingPose(shotId: string, t: number): PackingPose {
  if (shotId === 't10' || shotId === 's10' || shotId === 'mg2') {
    return { lid: LID_BY_CUT[0], items: -1, sitting: false, taped: false };
  }
  if (shotId === 'mg2r') {
    // KA-CHUNK! at 0.2 s: the player drops onto the lid and presses it shut; the tape goes
    // round at 1.2 s.
    const closed = t >= 0.2 ? 0 : LID_BY_CUT[2];
    return { lid: closed, items: -1, sitting: t >= 0.2, taped: t >= 1.2 };
  }
  const cut = packingCut(t);
  return { lid: LID_BY_CUT[cut] ?? 0, items: cut, sitting: cut === 3, taped: false };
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

/** Half extents of the top view of PACK! at a height, metres (camera of shots.ts). */
export function topViewHalf(y: number, aspect = 16 / 9): { x: number; z: number } {
  const z = (TOP_VIEW.y - y) * Math.tan(((TOP_VIEW.fovDeg / 2) * Math.PI) / 180);
  return { x: z * aspect, z };
}

/** The top view PACK! is played in: camera position over the bed and its vertical field of view. */
export const TOP_VIEW = { x: 0.15, y: 2.75, z: -0.07, fovDeg: 42 } as const;
