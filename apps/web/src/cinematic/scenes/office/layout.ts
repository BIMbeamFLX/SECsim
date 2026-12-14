/**
 * Office set, pure data: floor plan, desks, who sits where, the camera of every panel and what
 * every animated prop does at a time of a shot. Shots are named by id (INTRO.md chapter 1);
 * a camera key is the shot id, or `shot.panel` for pages of several panels. There is no
 * fallback camera: an unknown key is an error the tests catch. Frame: x east, y up, z south,
 * metres; the floor is y = 0. No DOM, no GPU.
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
/** Pillars along the main aisle; the sign hangs on the first, plaque and poster on the second. */
export const PILLARS = [
  { x: -1.65, z: -1.9 },
  { x: 0.95, z: 1.75 },
  { x: 0.95, z: -1.9 },
] as const;
/** Kitchenette along the south wall, next to the lift. */
export const KITCHEN = { coffeeX: -5.85, counterMinX: -7.7, counterMaxX: -5.4 };
/**
 * Water cooler in the main aisle by the third pillar, front to the aisle camera (s01, s02):
 * the classic meeting point, where nobody is allowed to meet.
 */
export const COOLER = { x: 0.5, z: -1.45 } as const;
/** The counter top height, metres. */
export const COUNTER_Y = 0.9;
/** The plant that gave up, in its pot on the west window board. */
export const PLANT = { x: -9.84, y: ROOM.windowBottomM, z: 4.6 } as const;
/** The pizza on the kitchen counter (s05c). */
export const PIZZA = { x: -6.75, y: COUNTER_Y + 0.012, z: 5.6, radiusM: 0.2, slices: 64 } as const;
/** The office printer on a cabinet by the south wall (s08b, s09). */
export const PRINTER = { x: -0.9, z: 5.45, cabinetY: 0.75 } as const;
/** The wall switch "VOICE" on the east wall (s05b). */
export const SWITCH = { x: ROOM.maxX - 0.02, y: 1.3, z: 1.0 } as const;
/** Badge reader next to the lift (s09). */
export const BADGE = { x: LIFT.x + LIFT.widthM / 2 + 0.55, y: 1.15, z: ROOM.maxZ - 0.03 } as const;
/** The lift car behind the doors: inside depth from the door plane, metres. */
export const LIFT_CAR = { minZ: ROOM.maxZ + 0.2, maxZ: ROOM.maxZ + 1.4 } as const;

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

function deskIndex(x: number, rowZ: number, side: 1 | -1): number {
  const index = deskPlaces().findIndex((d) => d.x === x && d.rowZ === rowZ && d.side === side);
  if (index < 0) throw new Error(`Desk ${x}/${rowZ}/${side} missing from the floor plan`);
  return index;
}

/** Index of the player's desk in deskPlaces(): next to the aisle, facing the lift wall. */
export const PLAYER_DESK = deskIndex(-2.6, 3.4, -1);
/** Desk of the colleague with the scarf (s05b): east of the main aisle, facing north. */
export const SCARF_DESK = deskIndex(1.6, 0, 1);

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
  /** Seconds of delay of the head pop in s03. */
  popDelay: number;
  phase: number;
}

/** Number of colleagues on the floor. */
export const COLLEAGUE_COUNT = 20;

/** Deterministic choice of occupied desks; the player's and the scarf colleague's stay free. */
export function colleagues(): Colleague[] {
  const rng = createRng('intro:office:colleagues');
  const free = deskPlaces()
    .map((_, i) => i)
    .filter((i) => i !== PLAYER_DESK && i !== SCARF_DESK);
  const result: Colleague[] = [];
  while (result.length < COLLEAGUE_COUNT && free.length > 0) {
    const desk = free.splice(rng.int(free.length), 1)[0];
    result.push({
      desk,
      tone: rng.range(0.28, 0.62),
      size: rng.range(0.93, 1.07),
      popDelay: rng.range(0, 0.38),
      phase: rng.range(0, Math.PI * 2),
    });
  }
  return result.sort((a, b) => a.desk - b.desk);
}

/** Two attendees of the meeting, seated at the table facing the whiteboard (s05). */
export const MEETING_SEATS = [
  { x: 6.95, z: -3.05, yaw: Math.PI / 2 - 0.25 },
  { x: 6.95, z: -4.55, yaw: Math.PI / 2 + 0.2 },
] as const;

/** Office shots of chapter 1 (c00 is the card set, not the office). */
export const OFFICE_SHOTS = [
  's01',
  's02',
  's03',
  's05',
  's05b',
  's05c',
  'mg1',
  'mg1r',
  's07',
  's08',
  's08b',
  's09',
  's09b',
  's09c',
] as const;

/** Id of an office shot. */
export type OfficeShot = (typeof OFFICE_SHOTS)[number];

/** Planned lengths of the office shots, seconds (shots.ts is the source; used by tests). */
export const OFFICE_SHOT_SECONDS: Readonly<Record<OfficeShot, number>> = {
  s01: 3,
  s02: 5,
  s03: 5,
  s05: 7,
  s05b: 6.5,
  s05c: 5.5,
  mg1: 12,
  mg1r: 6.5,
  s07: 4,
  s08: 10,
  s08b: 10,
  s09: 5,
  s09b: 11,
  s09c: 3.5,
};

/** s03: seconds until the clock jumps from 08:59 to 09:00 (TICK). */
export const CLOCK_JUMP_S = 1.0;
/** s03: heads pop over the partitions. */
export const HEAD_POP_S = 2.35;
/** s05b: the grey sleeve clicks the switch; the balloon goes grey and empty. */
export const SWITCH_CLICK_S = 3.2;
/** s08: the coffee machine coughs and the desk shakes, just before the story presses. */
export const SHAKE_S = 8.55;
/** s09: the lift doors close over this many seconds, ending this long before the shot ends. */
export const LIFT_CLOSE = { seconds: 1.4, beforeEndS: 0.25 } as const;
/** mg1 placeholder: one invitation card every this many seconds, eight cards. */
export const CARD_STEP_S = 1.4;
/** Number of invitation cards in mg1. */
export const CARD_COUNT = 8;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Smooth 0 to 1 ramp between a and b. */
export function smooth(a: number, b: number, t: number): number {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
}

/** Clock time in minutes after midnight for a shot time. */
export function clockMinutes(shot: string, t: number): number {
  const nine = 9 * 60;
  switch (shot) {
    case 's01':
    case 's02':
      return nine - 1;
    case 's03':
      return t < CLOCK_JUMP_S ? nine - 1 : nine;
    case 's05':
      return nine + 4 + Math.floor(t / 2);
    case 's05b':
      return 11 * 60 + 20;
    case 's05c':
      return 12 * 60 + 10;
    case 'mg1':
      return 12 * 60 + 30 + Math.min(Math.floor(t / CARD_STEP_S), CARD_COUNT) * 31.25;
    case 'mg1r':
      return 16 * 60 + 40;
    case 's07':
      return 16 * 60 + 41;
    case 's08':
    case 's08b':
      return 16 * 60 + 42;
    default:
      return 17 * 60;
  }
}

/** Angles of the clock hands in radians, clockwise from twelve. */
export function clockHands(minutes: number): { hour: number; minute: number } {
  const m = ((minutes % 720) + 720) % 720;
  return { hour: (m / 720) * Math.PI * 2, minute: ((m % 60) / 60) * Math.PI * 2 };
}

/**
 * Seconds on the wall clock: the hand jumps once a second (the loud tick). In s03 it reaches
 * twelve exactly when the minute hand jumps to 09:00; s01 and s02 count up towards it.
 */
export function clockSeconds(shot: string, t: number): number {
  const s = Math.floor(Math.max(t, 0));
  if (shot === 's01') return 50 + Math.min(s, 2);
  if (shot === 's02') return 53 + Math.min(s, 5);
  if (shot === 's03') return (59 + s) % 60;
  return s % 60;
}

/**
 * Set dressing (office/dressing.ts) placed by hand where a camera sees it, x/z on the floor
 * plan. Kept clear of the phone, the flowers and the zine's path (tests check it).
 */
export const DRESSING = {
  /** Tall four-drawer filing cabinets east of the printer (s08b, s09.insert). */
  tallCabinets: [{ x: -0.15, z: 5.69 }, { x: 0.37, z: 5.69 }],
  /** Low lateral cabinets under the north window band (end of the aisle in s01, s02). */
  lowCabinets: { z: -5.77, spans: [[-9.6, -2.4], [0.4, 5.4]] as const },
  /**
   * Hat shelf with the Grey Gentlemen's bowler hats on the south wall, framed in s09 between
   * the poster and the gentleman by the player's desk (not behind a head).
   */
  hatRail: { x0: -2.38, x1: -1.78, y: 1.92 },
  /** Coat stand with one bowler hat in the meeting room (s05). */
  coatStand: { x: 8.6, z: -1.85 },
  /** Ash trays with cold cigar stubs (never lit): meeting table, cabinet tops. */
  ashTrays: [
    { x: 7.25, y: 0.76, z: -3.55 },
    { x: 8.55, y: 0.76, z: -4.15 },
    { x: 0.37, y: 1.32, z: 5.62 },
    { x: -3.4, y: 0.75, z: -5.75 },
  ],
  /** Dying plants: end of the aisle by the north window, north-west corner, kitchen corner. */
  plants: [
    { x: -0.75, z: -5.25, scale: 1.25 },
    { x: -9.35, z: -5.3, scale: 1.0 },
    { x: -9.2, z: 5.55, scale: 0.9 },
  ],
  /**
   * The bank's banner over the main aisle, hung from the ceiling north of the pillars: the
   * one slogan large enough to read from the aisle camera (s01, s02).
   */
  banner: { x: -0.45, y: 2.08, z: -2.45, w: 2.3, h: 0.5 },
  /** Desks with a small plant (giving up too) on the back corner, by desk index. */
  deskPlants: [3, 9, 16, 30, 37],
  /** Posters of the bank: wall over the printer, third pillar, meeting room east wall. */
  posters: {
    banked: { x: -1.5, y: 1.47, z: ROOM.maxZ - 0.012, yaw: Math.PI },
    count: { x: 0.95, y: 1.55, z: -1.9 + 0.226, yaw: 0 },
    idle: { x: ROOM.maxX - 0.012, y: 1.6, z: -2.4, yaw: -Math.PI / 2 },
  },
} as const;

/**
 * Tube blinks of s01: [from, to, level]. Three rising edges in 1.25 s, never more than two in
 * any second (WCAG 2.3.1); the last one stays on. v1 had four flashes in 0.9 s.
 */
export const TUBE_BLINKS: readonly (readonly [number, number, number])[] = [
  [0.2, 0.34, 0.7],
  [0.85, 0.97, 0.45],
];
/** s01: from here the tubes stay on. */
export const TUBES_ON_S = 1.45;

/**
 * Light level of the ceiling panels, 0 to 1. s01 starts dark and the tubes stutter on;
 * reduced motion replaces the stutter with a fade.
 */
export function lightLevel(shot: string, t: number, reducedMotion = false): number {
  if (shot !== 's01') return 1;
  if (reducedMotion) return smooth(0.3, 1.8, t);
  for (const [from, to, level] of TUBE_BLINKS) if (t >= from && t < to) return level;
  return t >= TUBES_ON_S ? 1 : 0;
}

/** Most rising edges (dark to bright across 0.5) in any one second of a sampled level. */
export function maxFlashesPerSecond(
  level: (t: number) => number,
  durationS: number,
  hz = 60,
): number {
  const rises: number[] = [];
  let before = level(0);
  for (let i = 1; i <= Math.ceil(durationS * hz); i += 1) {
    const t = i / hz;
    const value = level(t);
    if (before < 0.5 && value >= 0.5) rises.push(t);
    before = value;
  }
  let most = 0;
  for (let i = 0; i < rises.length; i += 1) {
    let n = 0;
    for (let j = i; j < rises.length && rises[j] - rises[i] < 1; j += 1) n += 1;
    most = Math.max(most, n);
  }
  return most;
}

/** Height the colleagues' heads rise over the partitions, metres. */
export function headLift(shot: string, t: number, delay = 0): number {
  if (shot !== 's03') return 0;
  const start = HEAD_POP_S + delay;
  // People notice the lift in a ripple, then settle back against the partition.
  return 0.36 * smooth(start, start + 0.43, t) - 0.04 * smooth(start + 0.43, start + 0.7, t);
}

/** Density of the cold grey haze under the ceiling, 0 to 1: it thickens shot by shot. */
export function hazeDensity(shot: string): number {
  const order: readonly string[] = OFFICE_SHOTS;
  const index = order.indexOf(shot);
  if (index <= 0) return 0.05;
  return Math.min(0.12 + index * 0.035, 0.5);
}

/** What the player's monitor shows. */
export type MonitorPage = 'calendar' | 'itnotice' | 'autoreply';

/** Monitor page for a shot. */
export function monitorPage(shot: string): MonitorPage {
  if (shot === 's09' || shot === 's09b' || shot === 's09c') return 'autoreply';
  if (shot === 's07' || shot === 's08' || shot === 's08b') return 'itnotice';
  return 'calendar';
}

/** Whether the player sits at the desk (gone in s09). */
export function playerSeated(shot: string): boolean {
  return shot !== 's09';
}

/** Head turn of the seated player: in s03 only the player looks towards the lift. */
export function playerHeadTurn(shot: string, t: number): number {
  if (shot !== 's03') return 0;
  return -0.55 * smooth(HEAD_POP_S - 0.2, HEAD_POP_S + 0.25, t);
}

/** Yaw of the empty, spinning player chair in radians. */
export function chairSpin(shot: string, t: number): number {
  if (shot !== 's09') return 0;
  // Spun off by the leaving player, slowing down with friction.
  return 7.5 * (1 - Math.exp(-t * 0.55));
}

/** Lift door opening, 1 open to 0 closed; s09 closes on a cue relative to the shot end. */
export function liftOpen(shot: string, t: number, durationS = OFFICE_SHOT_SECONDS.s09): number {
  if (shot === 's03') return smooth(0.95, 1.35, t);
  if (shot !== 's09') return 0;
  const end = durationS - LIFT_CLOSE.beforeEndS;
  return 1 - smooth(end - LIFT_CLOSE.seconds, end, t);
}

/** Orange glow under the phone, 0 to 1: brighter than v1 (run 2 found it faint). */
export function phoneGlow(shot: string, t: number): number {
  if (shot === 's07') return smooth(0.85, 1.05, t) * (0.9 + 0.1 * Math.sin(t * 9));
  // The phone close-up of s08: the glow stays a rim around the phone, not the whole panel.
  if (shot === 's08' || shot === 's08b') return 0.32;
  return 0;
}

/** Phone buzz: sideways jitter of the phone, metres. */
export function phoneBuzz(shot: string, t: number): number {
  const buzz = (from: number): number =>
    t > from && t < from + 0.45 ? 0.004 * Math.sin((t - from) * 140) : 0;
  if (shot === 's07') return buzz(1.0);
  if (shot === 's08') return buzz(SHAKE_S + 0.3);
  return 0;
}

/** Desk shake when the coffee machine coughs back to life in s08, metres. */
export function deskShake(shot: string, t: number): number {
  if (shot !== 's08' || t < SHAKE_S) return 0;
  const k = t - SHAKE_S;
  return 0.006 * Math.sin(k * 55) * Math.exp(-k * 3);
}

/** Whiteboard drawing progress in s05, 0 to 1; the arrow goes sideways. */
export function chartProgress(shot: string, t: number): number {
  if (shot === 's05') return 0.35 + 0.65 * smooth(0.8, 5.5, t);
  return shot === 's01' || shot === 's02' || shot === 's03' ? 0.35 : 1;
}

/** Arm raise of the colleague with the scarf (s05b), 0 down to 1 up. */
export function scarfHand(shot: string, t: number): number {
  if (shot !== 's05b') return 0;
  return smooth(0.1, 0.6, t) * (1 - 0.35 * smooth(SWITCH_CLICK_S, SWITCH_CLICK_S + 0.4, t));
}

/** Reach of the grey sleeve to the switch (s05b), 0 away to 1 pressing. */
export function sleeveReach(shot: string, t: number): number {
  if (shot !== 's05b') return 0;
  return smooth(1.2, SWITCH_CLICK_S - 0.15, t) - 0.25 * smooth(SWITCH_CLICK_S + 0.3, 5, t);
}

/** The switch has been clicked off. */
export function switchOff(shot: string, t: number): boolean {
  return shot === 's05b' ? t >= SWITCH_CLICK_S : false;
}

/** Position of the roller press across the pizza (s05c), 0 to 1, and how many cuts it made. */
export function pizzaCut(shot: string, t: number): { roller: number; slices: number } {
  if (shot !== 's05c') return { roller: 0, slices: 1 };
  const pass = smooth(0.3, 2.6, t);
  return { roller: pass, slices: Math.max(1, Math.round(PIZZA.slices * smooth(0.3, 2.4, t))) };
}

/** How far the zine has come out of the printer, 0 to 1 (s08b), and lifted by the hand (s09). */
export function zineOut(shot: string, t: number): { out: number; lift: number } {
  // After the npub caption had its own beat (s08b runs 10 s): printer at 7.6, KA-CHUNK at 8.4.
  if (shot === 's08b') return { out: smooth(7.6, 8.4, t), lift: 0 };
  if (shot === 's09') return { out: 1, lift: smooth(0.9, 2.2, t) };
  return { out: 0, lift: 0 };
}

/** Badge reader display: 'idle', 'red' after the beep (s09). */
export function badgeState(shot: string, t: number): 'idle' | 'red' {
  return shot === 's09' && t >= 2.6 ? 'red' : 'idle';
}

/** Shots after DECLINE! in which the kept hours stand on the desk as orange flowers. */
const FLOWER_SHOTS: ReadonlySet<string> = new Set(['s07', 's08', 's08b', 's09']);

/** Orange hour flowers by the phone: one per declined card, none before DECLINE! ends. */
export function deskFlowers(shot: string, declined: number): number {
  return FLOWER_SHOTS.has(shot) ? Math.min(Math.max(Math.round(declined), 0), 8) : 0;
}

/**
 * Where the eight hour flowers stand on the player's desk: a loose arc left of the phone,
 * each leaning towards it (lean: radians about the axis across the desk).
 */
export function flowerSpots(): { x: number; z: number; yaw: number; lean: number }[] {
  const d = deskPlaces()[PLAYER_DESK];
  const phone = { x: d.x - 0.45, z: d.z + 0.05 };
  return Array.from({ length: 8 }, (_, i) => {
    const a = Math.PI * (0.62 + (i / 7) * 0.76);
    const r = 0.17 + (i % 2) * 0.05;
    const x = phone.x + Math.cos(a) * r;
    const z = phone.z + Math.sin(a) * r;
    return { x, z, yaw: Math.atan2(phone.x - x, phone.z - z), lean: 0.35 + (i % 3) * 0.08 };
  });
}

/** How faded the Grey Gentlemen are, 0 solid to 1 gone; they fade with every declined card. */
export function greyFade(shot: string, declined = 0): number {
  const base = shot === 's09' ? 0.15 : 0;
  return Math.min(base + declined * 0.07, 0.8);
}

/** Where the Grey Gentlemen stand (x, z, yaw) in a shot; null where none is in the picture. */
export function greyGentlemen(shot: string, panel: string): readonly [number, number, number][] {
  if (shot === 's03' && panel === 'lift') {
    return [
      [LIFT.x - 0.42, ROOM.maxZ + 0.9, Math.PI],
      [LIFT.x, ROOM.maxZ + 1.0, Math.PI],
      [LIFT.x + 0.42, ROOM.maxZ + 0.9, Math.PI],
    ];
  }
  if (shot === 's03') {
    return [
      [-5.0, 1.72, Math.PI - 0.5],
      [-3.35, 1.7, Math.PI + 0.3],
      [-1.2, 0.95, Math.PI + 0.7],
    ];
  }
  if (shot === 's09') {
    return [
      [-6.0, 5.15, 0.4],
      [-3.15, 5.0, -0.3],
      [-2.5, 5.35, 0.2],
    ];
  }
  return [];
}

/** The Grey Gentleman who sits in the meeting room corner with his ledger (s05). */
export const GREY_SEATED = { x: 9.35, z: -5.35, yaw: -Math.PI * 0.8 } as const;

/** Camera pose: position, look-at target and vertical field of view in degrees. */
export interface CameraKey {
  pos: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
  /** Up vector; default +y. Top-down shots look along -y with north at the top. */
  up?: readonly [number, number, number];
}

/** Camera move of one panel, from key `from` to key `to` between start and end seconds. */
export interface CameraMove {
  from: CameraKey;
  to: CameraKey;
  start: number;
  end: number;
  ease: 'linear' | 'inOut';
}

const still = (key: CameraKey, end = 1): CameraMove => ({
  from: key,
  to: key,
  start: 0,
  end,
  ease: 'linear',
});

const AISLE_START: CameraKey = { pos: [-0.35, 1.62, 5.4], target: [-0.3, 1.38, -6], fov: 38 };
const OVER_SHOULDER: CameraKey = {
  pos: [-2.2, 1.46, 1.64],
  target: [-2.6, 1.0, 3.3],
  fov: 40,
};
const PHONE_TOP: CameraKey = { pos: [-3.04, 1.3, 2.97], target: [-3.05, 0.75, 3.05], fov: 30 };
const NORTH_UP = [0, 0, -1] as const;

/** Camera of every office panel, keyed by shot id or `shot.panel`. */
export const OFFICE_CAMERA: Readonly<Record<string, CameraMove>> = {
  s01: {
    from: { ...AISLE_START, pos: [-0.35, 1.67, 5.78], fov: 42 },
    to: AISLE_START,
    start: 0,
    end: 3,
    ease: 'inOut',
  },
  s02: {
    from: AISLE_START,
    to: { pos: [-0.35, 1.6, 2.2], target: [-0.25, 1.35, -6], fov: 38 },
    start: 0,
    end: 5,
    ease: 'linear',
  },
  's03.clock': still({ pos: [-4.32, 2.25, 4.75], target: [-4.5, 2.46, 6], fov: 22 }),
  's03.lift': still({ pos: [-4.5, 1.05, 3.7], target: [-4.5, 1.15, 7], fov: 52 }),
  's03.floor': still({ pos: [-5.45, 2.05, 5.35], target: [-1.6, 1.0, -0.8], fov: 30 }),
  s05: still({ pos: [3.3, 1.55, -1.95], target: [9.0, 1.25, -3.75], fov: 34 }, 7),
  's05b.left': {
    from: { pos: [2.45, 1.72, 2.5], target: [1.55, 1.2, 0.5], fov: 50 },
    to: { pos: [2.4, 1.7, 2.4], target: [1.55, 1.22, 0.5], fov: 48 },
    start: 0,
    end: 6.5,
    ease: 'inOut',
  },
  's05b.right': still({ pos: [9.3, 1.4, 1.32], target: [9.98, 1.27, 0.98], fov: 34 }),
  's05c.main': still({
    pos: [-6.75, 1.44, 5.58],
    target: [-6.75, 0.9, 5.585],
    fov: 50,
    up: NORTH_UP,
  }),
  's05c.insert': still({ pos: [-6.0, 1.3, 3.95], target: [-6.0, 2.25, 4.75], fov: 42 }),
  'mg1.main': still(OVER_SHOULDER),
  'mg1r.main': still(OVER_SHOULDER),
  s07: still({ pos: [-2.8, 1.62, 2.42], target: [-2.82, 0.78, 3.06], fov: 42 }, 4),
  s08: { from: PHONE_TOP, to: { ...PHONE_TOP, fov: 27 }, start: 0, end: 10, ease: 'linear' },
  s08b: still({ pos: [-1.55, 1.5, 3.85], target: [-0.75, 0.92, 5.4], fov: 40 }, 10),
  's09.main': {
    from: { pos: [-0.75, 1.72, 1.2], target: [-3.4, 1.25, 4.2], fov: 36 },
    to: { pos: [-1.1, 1.62, 1.5], target: [-3.4, 1.25, 4.2], fov: 34 },
    start: 0,
    end: 5,
    ease: 'inOut',
  },
  's09.insert': still({ pos: [-0.9, 1.42, 4.7], target: [-0.9, 1.0, 5.25], fov: 46 }),
};

/** Camera key of a panel of a shot: the shot id for a lone 'main' panel, else `shot.panel`. */
export function cameraKey(shot: string, panel: string): string {
  if (panel === 'main' && OFFICE_CAMERA[shot]) return shot;
  return `${shot}.${panel}`;
}

/**
 * Interpolated camera key of a panel at time t; moves shorter than 0.5 s cut under reduced
 * motion. Throws on an unknown key: a panel without a camera is a script error.
 */
export function cameraAt(key: string, t: number, reducedMotion = false): CameraKey {
  const move = OFFICE_CAMERA[key];
  if (!move) throw new Error(`Office: no camera for ${key}`);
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
    up: move.from.up,
  };
}

/** Times of the calendar on the player's monitor, one per invitation card. */
export const CALENDAR_TIMES = [
  '09:00',
  '10:00',
  '11:00',
  '12:30',
  '13:00',
  '14:00',
  '15:30',
  '17:00',
] as const;
