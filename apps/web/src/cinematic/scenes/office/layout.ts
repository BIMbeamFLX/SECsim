/**
 * Office set, pure data: floor plan, desks, who sits where and what every animated prop does at
 * a given shot time. Frame: x east, y up, z south, metres; the floor is y = 0. No DOM, no GPU.
 */
import { createRng } from '../../../util/random';

/** Floor plan of the open-plan office. */
export const ROOM = {
  minX: -10,
  maxX: 10,
  minZ: -6,
  maxZ: 6,
  heightM: 2.9,
  /** Window band on the north and west walls, metres above the floor. */
  windowBottomM: 0.85,
  windowTopM: 2.55,
  /** Spacing of window mullions, metres. */
  mullionStepM: 1.5,
} as const;

/** Desk furniture sizes, metres. */
export const DESK = {
  widthM: 1.4,
  depthM: 0.8,
  heightM: 0.74,
  partitionHeightM: 1.25,
  /** Distance of a seated person from the partition. */
  seatOffsetM: 1.15,
} as const;

/** Centre lines (z) of the double desk rows; partitions stand on them. */
export const ROW_Z = [-3.8, 0, 3.4] as const;
/** Desk centres (x) west and east of the main aisle. */
export const DESK_X = [-6.8, -5.4, -4.0, -2.6, 1.6, 3.0, 4.4] as const;

/** Meeting room behind glass in the north-east corner. */
export const MEETING = { minX: 5.6, maxX: 10, minZ: -6, maxZ: -1.6 } as const;
/** Lift doors in the south wall; the clock hangs above them. */
export const LIFT = { x: -4.5, widthM: 1.1, heightM: 2.1 } as const;
/** Wall clock above the lift. */
export const CLOCK = { x: -4.5, y: 2.48, z: ROOM.maxZ - 0.04, radiusM: 0.17 } as const;
/** Pillars along the west edge of the aisle; the sign hangs on the first. */
export const PILLARS = [
  { x: -1.65, z: -1.9 },
  { x: 0.95, z: 1.75 },
  { x: 0.95, z: -1.9 },
] as const;
/** Kitchenette along the south wall, next to the lift. */
export const KITCHEN = { coffeeX: -5.85, coolerX: -8.4, counterMinX: -7.7, counterMaxX: -5.4 };
/** The plant that gave up, in its pot on the west window board. */
export const PLANT = { x: -9.84, y: ROOM.windowBottomM, z: 4.6 } as const;

/** One desk place. */
export interface DeskPlace {
  x: number;
  /** Centre of the desk top. */
  z: number;
  /** Partition line the desk stands against. */
  rowZ: number;
  /** +1: desk south of the partition, person faces north (-z); -1: the reverse. */
  side: 1 | -1;
}

/** Every desk, row by row, west to east. */
export function deskPlaces(): DeskPlace[] {
  const places: DeskPlace[] = [];
  for (const rowZ of ROW_Z) {
    for (const side of [1, -1] as const) {
      for (const x of DESK_X) places.push({ x, z: rowZ + side * DESK.depthM * 0.5, rowZ, side });
    }
  }
  return places;
}

/** Index of the player's desk in deskPlaces(): next to the aisle, facing the lift wall. */
export const PLAYER_DESK = (() => {
  const index = deskPlaces().findIndex((d) => d.x === -2.6 && d.rowZ === 3.4 && d.side === -1);
  if (index < 0) throw new Error('Player desk missing from the floor plan');
  return index;
})();

/** Seat position (floor point under the hips) and facing yaw of a desk place. */
export function seatOf(place: DeskPlace): { x: number; z: number; yaw: number } {
  const z = place.rowZ + place.side * DESK.seatOffsetM;
  // Yaw 0 looks towards +z; a person south of the partition (side +1) looks north.
  return { x: place.x, z, yaw: place.side === 1 ? Math.PI : 0 };
}

/** A grey colleague: desk index, tone, size and a phase for idle motion. */
export interface Colleague {
  desk: number;
  /** Grey value of the clothes, 0 to 1. */
  tone: number;
  /** Scale of the figure, about 1. */
  size: number;
  /** Seconds of delay of the head pop in shot 3. */
  popDelay: number;
  phase: number;
}

/** Number of colleagues on the floor. */
export const COLLEAGUE_COUNT = 20;

/** Deterministic choice of occupied desks; the player's desk is never taken. */
export function colleagues(): Colleague[] {
  const rng = createRng('intro:office:colleagues');
  const free = deskPlaces()
    .map((_, i) => i)
    .filter((i) => i !== PLAYER_DESK);
  const result: Colleague[] = [];
  while (result.length < COLLEAGUE_COUNT && free.length > 0) {
    const desk = free.splice(rng.int(free.length), 1)[0];
    result.push({
      desk,
      tone: rng.range(0.28, 0.62),
      size: rng.range(0.93, 1.07),
      popDelay: rng.range(0, 0.06),
      phase: rng.range(0, Math.PI * 2),
    });
  }
  return result.sort((a, b) => a.desk - b.desk);
}

/** Shots of `docs/INTRO.md` filmed in the office; 8 is the phone overlay over shot 7's frame. */
export const OFFICE_SHOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
/** Planned shot lengths, seconds (shot 8 waits at most 8 s plus the tap). */
export const OFFICE_SHOT_SECONDS: Record<number, number> = {
  1: 3,
  2: 6,
  3: 4,
  4: 6,
  5: 8,
  6: 5,
  7: 4,
  8: 10,
  9: 7,
};

/** Shot 3: seconds until the clock jumps from 08:59 to 09:00. */
export const CLOCK_JUMP_S = 1.6;
/** Shot 3: whip pan from the clock to the floor. */
export const WHIP_S = { start: 1.75, end: 2.05 } as const;
/** Shot 3: heads pop a beat after the pan lands. */
export const HEAD_POP_S = 2.35;
/** Shot 8: the coffee machine coughs and the desk shakes. */
export const SHAKE_S = 8;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Smooth 0 to 1 ramp between a and b. */
export function smooth(a: number, b: number, t: number): number {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
}

/** Clock time in minutes after midnight for a shot time. */
export function clockMinutes(shot: number, t: number): number {
  const nine = 9 * 60;
  if (shot <= 2) return nine - 1;
  if (shot === 3) return t < CLOCK_JUMP_S ? nine - 1 : nine;
  if (shot === 4) return nine + Math.floor(t / 3);
  if (shot === 5) return nine + 4 + Math.floor(t / 2);
  // Time lapse: half past nine to twenty to five in five seconds.
  if (shot === 6) return 9.5 * 60 + (16 * 60 + 40 - 9.5 * 60) * smooth(0, 5, t);
  if (shot === 7) return 16 * 60 + 41;
  if (shot === 8) return 16 * 60 + 42;
  return 17 * 60;
}

/** Angles of the clock hands in radians, clockwise from twelve. */
export function clockHands(minutes: number): { hour: number; minute: number } {
  const m = ((minutes % 720) + 720) % 720;
  return { hour: (m / 720) * Math.PI * 2, minute: ((m % 60) / 60) * Math.PI * 2 };
}

/**
 * Light level of the ceiling panels, 0 to 1. Shot 1 starts black and the tubes stutter on;
 * reduced motion replaces the stutter with a fade.
 */
export function lightLevel(shot: number, t: number, reducedMotion = false): number {
  if (shot !== 1) return 1;
  if (reducedMotion) return smooth(0.4, 2.2, t);
  const blinks: readonly [number, number, number][] = [
    [0.55, 0.62, 0.7],
    [0.8, 0.86, 0.35],
    [1.1, 1.3, 0.85],
    [1.42, 1.47, 0.2],
  ];
  for (const [from, to, level] of blinks) if (t >= from && t < to) return level;
  return t >= 1.6 ? 1 : 0;
}

/** Height the colleagues' heads rise over the partitions, metres. */
export function headLift(shot: number, t: number, delay = 0): number {
  if (shot !== 3) return 0;
  const start = HEAD_POP_S + delay;
  return 0.34 * smooth(start, start + 0.12, t);
}

/** How far the window plant has given up, 0 (sad) to 1 (gone). */
export function plantWilt(shot: number, t: number): number {
  if (shot < 6) return 0.25;
  if (shot === 6) return 0.25 + 0.75 * smooth(0.3, 4.6, t);
  return 1;
}

/** What the player's monitor shows. */
export type MonitorPage = 'calendar' | 'autoreply';

/** Monitor page for a shot. */
export function monitorPage(shot: number): MonitorPage {
  return shot >= 9 ? 'autoreply' : 'calendar';
}

/** Whether the player sits at the desk (gone in shot 9). */
export function playerSeated(shot: number): boolean {
  return shot < 9;
}

/** Yaw of the empty, spinning player chair in radians. */
export function chairSpin(shot: number, t: number): number {
  if (shot !== 9) return 0;
  // Spun off by the leaving player, slowing down with friction.
  return 7.5 * (1 - Math.exp(-t * 0.55));
}

/** Lift door opening, 1 open to 0 closed. */
export function liftOpen(shot: number, t: number): number {
  if (shot !== 9) return 0;
  return 1 - smooth(3.6, 5.6, t);
}

/** Orange glow under the phone, 0 to 1. */
export function phoneGlow(shot: number, t: number): number {
  if (shot === 7) return smooth(0.9, 1.1, t) * (0.85 + 0.15 * Math.sin(t * 9));
  if (shot === 8) return 1;
  return 0;
}

/** Phone buzz: sideways jitter of the phone, metres. */
export function phoneBuzz(shot: number, t: number): number {
  const buzz = (from: number): number =>
    t > from && t < from + 0.45 ? 0.004 * Math.sin((t - from) * 140) : 0;
  if (shot === 7) return buzz(1.0);
  if (shot === 8) return buzz(SHAKE_S + 0.25);
  return 0;
}

/** Desk shake when the coffee machine coughs back to life in shot 8, metres. */
export function deskShake(shot: number, t: number): number {
  if (shot !== 8 || t < SHAKE_S) return 0;
  const k = t - SHAKE_S;
  return 0.006 * Math.sin(k * 55) * Math.exp(-k * 3);
}

/** Whiteboard drawing progress in shot 5, 0 to 1; the arrow goes sideways. */
export function chartProgress(shot: number, t: number): number {
  if (shot < 5) return 0.35;
  if (shot === 5) return 0.35 + 0.65 * smooth(1, 6.5, t);
  return 1;
}

/** Camera pose: position, look-at target and vertical field of view in degrees. */
export interface CameraKey {
  pos: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
}

/** Camera move of one shot, from key `from` to key `to` between start and end seconds. */
export interface CameraMove {
  from: CameraKey;
  to: CameraKey;
  start: number;
  end: number;
  ease: 'linear' | 'inOut';
}

const AISLE_START: CameraKey = { pos: [-0.35, 1.62, 5.4], target: [-0.3, 1.38, -6], fov: 50 };
const CLOCK_CLOSE: CameraKey = { pos: [-4.32, 2.25, 4.75], target: [-4.5, 2.46, 6], fov: 24 };
const PHONE_TOP: CameraKey = { pos: [-3.04, 1.3, 2.97], target: [-3.05, 0.75, 3.05], fov: 34 };

/** Camera moves of all office shots. */
export const OFFICE_CAMERA: Record<number, CameraMove> = {
  1: { from: AISLE_START, to: AISLE_START, start: 0, end: 3, ease: 'linear' },
  2: {
    from: AISLE_START,
    to: { pos: [-0.35, 1.6, 1.05], target: [-0.25, 1.32, -6], fov: 50 },
    start: 0,
    end: 6,
    ease: 'linear',
  },
  3: {
    from: CLOCK_CLOSE,
    to: { pos: [-4.0, 1.78, 5.2], target: [-1.6, 1.05, -3.5], fov: 48 },
    start: WHIP_S.start,
    end: WHIP_S.end,
    ease: 'inOut',
  },
  4: {
    from: { pos: [-2.18, 1.44, 1.62], target: [-2.62, 1.02, 3.3], fov: 42 },
    to: { pos: [-2.26, 1.36, 1.88], target: [-2.62, 1.02, 3.3], fov: 38 },
    start: 0,
    end: 6,
    ease: 'inOut',
  },
  5: {
    from: { pos: [3.3, 1.55, -1.95], target: [9.0, 1.25, -3.75], fov: 44 },
    to: { pos: [3.3, 1.55, -1.95], target: [9.0, 1.25, -3.75], fov: 44 },
    start: 0,
    end: 8,
    ease: 'linear',
  },
  6: {
    from: { pos: [-3.0, 1.62, 2.0], target: [-6.7, 1.5, 6.0], fov: 42 },
    to: { pos: [-3.0, 1.62, 2.0], target: [-6.7, 1.5, 6.0], fov: 42 },
    start: 0,
    end: 5,
    ease: 'linear',
  },
  7: { from: PHONE_TOP, to: { ...PHONE_TOP, fov: 30 }, start: 0, end: 4, ease: 'inOut' },
  8: {
    from: { ...PHONE_TOP, fov: 30 },
    to: { ...PHONE_TOP, fov: 28 },
    start: 0,
    end: 10,
    ease: 'linear',
  },
  9: {
    from: { pos: [-0.75, 1.72, 1.2], target: [-3.2, 1.0, 3.9], fov: 52 },
    to: { pos: [-1.15, 1.6, 1.55], target: [-3.2, 1.0, 3.9], fov: 48 },
    start: 0,
    end: 7,
    ease: 'inOut',
  },
};

/** Interpolated camera key of a shot at time t; moves shorter than 0.5 s cut with reducedMotion. */
export function cameraAt(shot: number, t: number, reducedMotion = false): CameraKey {
  const move = OFFICE_CAMERA[shot] ?? OFFICE_CAMERA[1];
  let k: number;
  if (reducedMotion && move.end - move.start < 0.5) {
    k = t < (move.start + move.end) / 2 ? 0 : 1;
  } else {
    const x = clamp01((t - move.start) / Math.max(move.end - move.start, 1e-6));
    k = move.ease === 'inOut' ? x * x * (3 - 2 * x) : x;
  }
  const mix = (a: readonly number[], b: readonly number[]): [number, number, number] => [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
  return {
    pos: mix(move.from.pos, move.to.pos),
    target: mix(move.from.target, move.to.target),
    fov: move.from.fov + (move.to.fov - move.from.fov) * k,
  };
}

/** Calendar lines on the player's monitor. */
export const CALENDAR_LINES = [
  ['09:00', 'Meeting about the meeting'],
  ['10:00', 'Pre-sync'],
  ['11:00', 'Sync'],
  ['12:00', 'Lunch (optional) (mandatory)'],
  ['13:00', 'Post-sync debrief'],
  ['14:00', 'Align on alignment'],
  ['15:30', 'Q3 synergy deck: final_FINAL_v7'],
  ['17:00', 'Are you joining the 5 pm?'],
] as const;

/** Texts on signs and screens. */
export const OFFICE_TEXT = {
  pillar: ['Floor 4', 'Synergy Zone'],
  coffee: ['Out of order.', 'Since forever.'],
  autoReply: ['Auto reply set:', 'Out of office.', 'Possibly forever.'],
  deck: 'Q3 synergy deck',
} as const;
