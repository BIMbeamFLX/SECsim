/**
 * STACK! v2 in 3D, pure (INTRO.md, mg3 and mg3r): where every biscuit of the player's tower,
 * the hovering one, the gold fake and the cabin's copies are at a shot time, and their colours.
 * Each biscuit is three layers: jam on the bottom in the colour of the icing below, dough, and
 * its own icing on top, so every joint is one thick colour band. The icings run in a fixed
 * colour order (teal, blue, purple, pink, orange, again), so the tower reads as a ramp in which
 * every piece fits the one below; the all-gold fake breaks it at the bottom, against teal.
 * Positions are offsets in metres from the tower base on the neighbour's tray. No Three.js,
 * so the tests check every time of the shot plan.
 */
import {
  STACK_BASE,
  STACK_FALL_S,
  STACK_OK_DX,
  STACK_SWAP_S,
  type StackState,
} from '../../minigames/stack';
import { smooth } from '../office/layout';

/**
 * Seconds of the mg3 pre-roll (the reading chain of its pre lines, script/text.ts preRollS);
 * a test keeps the two equal. The camera and the cabin's arms are timed from it.
 */
export const STACK_PRE_S = 4.48;
/** Local seconds of the mg3r beats (shot plan). */
export const STACK_RESULT = {
  /** The joint over the gold one flashes red. */
  redS: 0.3,
  /** The cascade has ended. */
  cascadeEndS: 2.1,
  /** The cabin lifts its towers. */
  liftS: 2.6,
  liftEndS: 4.6,
  /** A passenger passes her lid forward. */
  passS: 4.6,
  passEndS: 5.6,
  /** The cabin lowers its lids. */
  lowerS: 6.2,
  lowerEndS: 7.2,
} as const;

/**
 * One biscuit, 2.2 times real size (a cartoon scale): jam, dough and icing, metres. Jam and
 * icing are thick so a joint (icing below plus jam above) is a 10 mm band that reads at 720p.
 */
export const BISCUIT = { widthM: 0.11, jamM: 0.005, doughM: 0.01, icingM: 0.005 } as const;
/** Height of one biscuit. */
export const BISCUIT_H = BISCUIT.jamM + BISCUIT.doughM + BISCUIT.icingM;
/** Thickness of a tin lid under a tower. */
export const LID_M = 0.008;
/**
 * Icing colours in their order on the tower, bottom up: teal, blue, purple, pink, orange.
 * No yellow: it would read as the gold fake. Bitcoin orange tops the five of s13.
 */
export const ICING = [0x1fb5a8, 0x3f7cf2, 0x8a5cf0, 0xf06aa8, 0xf7931a] as const;
/** The fake: gold all through (icing, dough and jam), reserved for it. */
export const GOLD = 0xffcc33;
export const GOLD_DOUGH = 0xd9a520;
export const DOUGH = 0xc8975a;
export const RED = 0xe0322b;
const WHITE = 0xffffff;
/** Size of a passenger's copy against the player's tower (the lid and its biscuits). */
export const COPY_SCALE = 0.7;
/**
 * How far the cabin raises its hands with the copies while STACK plays (people.ts applause, 0 lap
 * to 1 raised, in front of the chest). The lids ride on the hands (copyHold): lower than fully
 * raised they stayed behind the seat backs in front once round 20 sat the people lower.
 */
export const COPY_ARMS = 1;
/** Rows of the cabin that hold copies. */
export const COPY_ROWS = [4, 5, 6, 7, 8] as const;
/** Delay of a copy per row after a landing, seconds (rows 5 to 8 match STACK_ECHO_S). */
export const COPY_DELAY_S = [0.05, 0.12, 0.19, 0.26, 0.33] as const;
/**
 * The b-word jar on the neighbour's tray, as an offset from the tower base (glass, metres): on
 * the aisle side and at the back edge of the tray, towards the camera of mg3. At the window side
 * and the front edge, the seat back of 3C hid it from the two-shot (only its label showed).
 */
export const JAR = { x: 0.16, z: 0.05, radiusM: 0.062, heightM: 0.13, dropM: 0.3 } as const;
/** Local seconds of mg3 in which the biscuit drops into the jar (with the BEEEP). */
export const JAR_DROP_S = [2.05, 2.45] as const;
/** Biscuits in the rebuilt tower and in every copy at the end. */
export const STACK_FULL = 10;

/** Ten joint colours (indices into ICING): the fixed order, round and round, bottom up. */
export function stackColours(): number[] {
  return Array.from({ length: STACK_FULL }, (_, i) => i % ICING.length);
}

const COLOURS = stackColours();

/** Icing colour of biscuit i of the true tower. */
export function icingOf(i: number): number {
  return ICING[COLOURS[i % STACK_FULL]];
}

/** Mix two colours (0xRRGGBB) by k in 0..1. */
export function mixHex(a: number, b: number, k: number): number {
  const t = Math.min(Math.max(k, 0), 1);
  const ch = (shift: number): number => {
    const x = (a >> shift) & 255;
    const y = (b >> shift) & 255;
    return Math.round(x + (y - x) * t) << shift;
  };
  return ch(16) | ch(8) | ch(0);
}

/** Brighten a colour by k (0 none, 1 about +60 %). */
function bright(c: number, k: number): number {
  return mixHex(c, WHITE, 0.6 * Math.min(Math.max(k, 0), 1));
}

/** One biscuit: offset from the tower base (bottom centre), turn, and its two joint colours. */
export interface BiscuitPose {
  x: number;
  y: number;
  z: number;
  roll: number;
  yaw: number;
  /** Colour of the jam layer (dough on a bottom biscuit). */
  jam: number;
  icing: number;
  /** Colour of the dough layer, if not plain dough (the gold fake). */
  dough?: number;
}

/** The cabin's copies of one row. */
export interface CopyRow {
  row: number;
  /** Biscuits on each lid of the row. */
  count: number;
  /** Lift of the lids above the hold, metres. */
  lift: number;
  /** Hop of the newest biscuit, 0..1. */
  hop: number;
}

/** Everything of STACK in 3D at one moment. */
export interface StackPose {
  /** The player's tower and, after the cheat, its heap on the tray. */
  player: BiscuitPose[];
  /** Loose biscuits: the hovering one, the gold one, the one flying into the coffee. */
  extra: BiscuitPose[];
  /** The hovering biscuit's centre, for the beat ring (null while none hovers). */
  held: { x: number; y: number; z: number } | null;
  /** The gold biscuit beside the tower (anchor of its tag), or null. */
  gold: { x: number; y: number; z: number } | null;
  /** Top of the player's tower. */
  top: { x: number; y: number; z: number };
  /** The rebuilt tower stands on a tin lid. */
  onLid: boolean;
  copies: CopyRow[];
  /** Raised hands of the cabin (setApplause), or null for the shot's own pose. */
  arms: number | null;
  /** The lid passed forward from row 5 along its arc, 0..1, or null. */
  lidPass: number | null;
}

/** Options of a pose. */
export interface PoseOptions {
  reduced?: boolean;
  /** Crosswind lean of s16 (radians): at the steepest every joint flashes its own colour. */
  lean?: number;
  /** The coffee cup, as an offset from the tower base (the cascade's last biscuit lands in it). */
  cup?: { x: number; y: number; z: number };
}

const DEFAULT_CUP = { x: -0.36, y: 0.074, z: 0.06 };


/** A point on an arc from a to b at k, raised by `height` in the middle. */
export function arcPoint(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  k: number,
  height: number,
): { x: number; y: number; z: number } {
  const t = Math.min(Math.max(k, 0), 1);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t + height * Math.sin(Math.PI * t),
    z: a.z + (b.z - a.z) * t,
  };
}

/** The true tower of n biscuits, straight, with plain joints. */
function trueTower(n: number, lift = 0): BiscuitPose[] {
  return Array.from({ length: n }, (_, i) => ({
    x: 0,
    y: lift + i * BISCUIT_H,
    z: 0,
    roll: 0,
    yaw: 0,
    jam: i === 0 ? DOUGH : icingOf(i - 1),
    icing: icingOf(i),
  }));
}

/** The gold fake as a biscuit at a point: gold all through. */
function goldBiscuit(at: { x: number; y: number; z: number }, roll: number, yaw: number): BiscuitPose {
  return { ...at, roll, yaw, jam: GOLD_DOUGH, dough: GOLD_DOUGH, icing: GOLD };
}

/** Flash a joint (the jam of biscuit i and the icing of biscuit i - 1) towards a colour. */
function tintJoint(tower: BiscuitPose[], i: number, colour: number, k: number): void {
  if (k <= 0) return;
  const upper = tower[i];
  const lower = tower[i - 1];
  if (upper) upper.jam = mixHex(upper.jam, colour, k);
  if (lower) lower.icing = mixHex(lower.icing, colour, k);
}

/** Flash strength of a landing by its grade. */
function flashOf(grade: string): number {
  if (grade === 'perfect') return 1;
  if (grade === 'good') return 0.6;
  if (grade === 'auto') return 0.45;
  return 0.3;
}

/** Copies of the five rows: base five plus every landing that has reached the row. */
function copiesAt(
  landed: readonly { at: number }[],
  p: number,
  reduced: boolean,
  lift: (row: number) => number = () => 0,
): CopyRow[] {
  return COPY_ROWS.map((row, r) => {
    const delay = reduced ? 0 : COPY_DELAY_S[r];
    let count = STACK_BASE;
    let hop = 0;
    for (const item of landed) {
      if (p >= item.at + delay) {
        count += 1;
        if (!reduced) hop = Math.max(hop, 1 - (p - item.at - delay) / 0.15);
      }
    }
    return { row, count, lift: lift(row), hop: Math.max(hop, 0) };
  });
}

/** Seconds between the starts of the cascade's slides (domino feel: 0.25 s down to 0.12 s). */
export function cascadeStarts(reduced: boolean): number[] {
  const starts: number[] = [];
  let t = STACK_RESULT.redS;
  for (let i = 1; i < STACK_FULL; i += 1) {
    starts.push(reduced ? STACK_RESULT.redS : t);
    t += 0.25 - ((0.25 - 0.12) * (i - 1)) / (STACK_FULL - 3);
  }
  return starts;
}
/** Seconds one biscuit takes to slide off (reduced motion: all flat in 0.8 s). */
export function slideS(reduced: boolean): number {
  return reduced ? 0.8 : 0.3;
}

/**
 * Where slid biscuit i comes to rest: two heaps away from the aisle cameras (towards the seat
 * back and towards the window), so the gold one at the bottom stays in view; the last one lands
 * in the cup.
 */
function heapSpot(i: number, cup: { x: number; y: number; z: number }): BiscuitPose {
  if (i === STACK_FULL - 1) {
    return { x: cup.x, y: cup.y, z: cup.z, roll: 0.5, yaw: 0.3, jam: 0, icing: 0 };
  }
  const front = i % 2 === 1;
  const level = Math.floor((i - 1) / 2);
  const out = 0.08 + 0.012 * level;
  const jitter = (((i * 37) % 5) - 2) * 0.008;
  return {
    x: front ? jitter : -out,
    y: level * BISCUIT_H * 0.7,
    z: front ? -out : jitter,
    roll: (front ? 1 : -1) * (0.22 + 0.04 * level),
    // A quarter turn tips the front heap towards the seat back instead of sideways.
    yaw: (front ? Math.PI / 2 : 0) + 0.12 * i,
    jam: 0,
    icing: 0,
  };
}

/** The player's tower in the result shot: gold at the bottom, the cascade, then the copy. */
function resultTower(localS: number, reduced: boolean, cup: PoseOptions['cup']): {
  player: BiscuitPose[];
  rebuilt: boolean;
} {
  const R = STACK_RESULT;
  if (localS >= R.passEndS) {
    const tower = trueTower(STACK_FULL, LID_M);
    // Its ten joints light orange bottom up: it fits.
    for (let i = 1; i < STACK_FULL; i += 1) {
      const at = R.passEndS + 0.04 * i;
      const k = reduced ? (localS >= at ? 0.6 : 0) : 0.8 * smooth(at, at + 0.12, localS) *
        (1 - smooth(at + 0.3, at + 0.6, localS));
      tintJoint(tower, i, bright(ICING[0], 1), k);
    }
    return { player: tower, rebuilt: true };
  }
  const tower = trueTower(STACK_FULL);
  tower[0] = goldBiscuit({ x: 0, y: 0, z: 0 }, 0, 0);
  const starts = cascadeStarts(reduced);
  const slide = slideS(reduced);
  const spot = cup ?? DEFAULT_CUP;
  // The jam over the gold one flashes red first (the gold stays gold: the fake is the one the
  // player swapped in, so it must keep its colour); then each joint goes red before it slides.
  const firstRed = smooth(0, 0.15, localS);
  tower[1].jam = mixHex(tower[1].jam, RED, firstRed);
  let gone = 0;
  for (let i = 1; i < STACK_FULL; i += 1) {
    const start = starts[i - 1];
    // Red while it breaks, then the slid biscuit shows its own colours again on the heap.
    if (i > 1) {
      const red = smooth(start - 0.1, start, localS) * (1 - smooth(start + 0.3, start + 0.6, localS));
      tintJoint(tower, i, RED, red);
    }
    const k = Math.min(Math.max((localS - start) / slide, 0), 1);
    const b = tower[i];
    const restY = (i - gone) * BISCUIT_H;
    if (k <= 0) {
      b.y = restY;
      b.roll = reduced ? 0 : 0.015 * Math.min(i, 4) * smooth(0, 0.3, localS);
      continue;
    }
    const end = heapSpot(i, spot);
    const at = arcPoint({ x: 0, y: restY, z: 0 }, end, k, reduced ? 0 : i === 9 ? 0.06 : 0.01);
    b.x = at.x;
    b.y = at.y;
    b.z = at.z;
    b.roll = end.roll * k;
    b.yaw += end.yaw * k;
    gone += smooth(0, 1, k);
  }
  return { player: tower, rebuilt: false };
}

/**
 * The pose of STACK at a shot time. `count` is the standing tower outside the STACK shots
 * (storyBiscuits: 3 to 5 in s13, the rebuilt height after); `state` the game (null before it
 * runs, or after a skip: the default path).
 */
export function stackPose(
  shotId: string,
  localS: number,
  state: Readonly<StackState> | null,
  count: number,
  options: PoseOptions = {},
): StackPose {
  const reduced = options.reduced ?? false;
  const cup = options.cup ?? DEFAULT_CUP;
  if (shotId === 'mg3') return playPose(localS, state, reduced, cup);
  // The result is the same for both endings (who cheated only changes the words).
  if (shotId === 'mg3r') return resultPose(localS, reduced, cup);
  // Every other shot: the tower standing straight (after STACK on its lid).
  const after = shotId === 's14a' || shotId === 'mg4' || shotId === 'mg4r' || shotId === 's16';
  const player = trueTower(Math.max(0, Math.min(count, 12)), after ? LID_M : 0);
  const lean = options.lean ?? 0;
  if (shotId === 's16' && lean > 0.28) {
    // The steepest lean: every joint flashes its own colour. It holds because every piece fits.
    const k = smooth(0.28, 0.32, lean);
    for (let i = 1; i < player.length; i += 1) tintJoint(player, i, bright(player[i - 1].icing, 1), k);
  }
  const top = { x: 0, y: (after ? LID_M : 0) + player.length * BISCUIT_H, z: 0 };
  return {
    player,
    extra: [],
    held: null,
    gold: null,
    top,
    onLid: after,
    copies: [],
    arms: null,
    lidPass: null,
  };
}

/** Sideways tilt of a landed biscuit by how far off the beat it was. */
function tiltOf(item: { grade: string; dx: number }): number {
  if (item.dx === 0) return 0;
  return Math.sign(item.dx) * (Math.abs(item.dx) >= STACK_OK_DX ? 0.07 : 0.025);
}

function playPose(
  localS: number,
  game: Readonly<StackState> | null,
  reduced: boolean,
  cup: { x: number; y: number; z: number },
): StackPose {
  // In the pre-roll the game has not started: a state handed in is a finished earlier run.
  const state = localS < STACK_PRE_S - 0.05 ? null : game;
  const p = state ? state.t : Math.max(0, localS - STACK_PRE_S);
  const playing = localS >= STACK_PRE_S;
  const landed = state?.tower ?? [];
  const n = STACK_BASE + landed.length;
  const player = trueTower(n);
  // Landed ones: a flash of the joint by grade. Off-beat ones sit off the one below and tilt,
  // and the offsets add up: a sloppy run leans, a run on the beat stands straight.
  let lean = 0;
  landed.forEach((item, j) => {
    const i = STACK_BASE + j;
    lean += item.dx;
    player[i].x = lean;
    player[i].roll = tiltOf(item);
    const since = p - item.at;
    if (since >= 0 && since < 0.3) tintJoint(player, i, WHITE, flashOf(item.grade) * (1 - since / 0.3));
    // An off-beat landing wobbles for a moment.
    if (item.grade === 'ok' && !reduced && since >= 0 && since < 0.5) {
      player[i].roll += 0.06 * Math.sin(since * 30) * (1 - since / 0.5);
    }
  });
  const extra: BiscuitPose[] = [];
  let held: StackPose['held'] = null;
  let gold: StackPose['gold'] = null;
  const phase = state?.phase ?? 'stack';
  const topY = n * BISCUIT_H;
  if (playing && phase === 'stack') {
    const fall = state?.falling ?? null;
    const hover = 0.06;
    let y = topY + hover + (reduced ? 0 : 0.004 * Math.sin(p * 5));
    if (fall) {
      const k = Math.min(Math.max((p - fall.at) / STACK_FALL_S, 0), 1);
      y = topY + hover * (1 - k * k);
    }
    const x = lean + (fall?.dx ?? 0);
    extra.push({ x, y, z: 0, roll: 0, yaw: 0, jam: icingOf(n - 1), icing: icingOf(n) });
    held = { x, y: y + BISCUIT_H / 2, z: 0 };
  }
  // Pre-roll gag: "It's basically a bl-", BEEEP, a biscuit into the b-word jar (and it stays).
  if (localS >= JAR_DROP_S[0]) {
    const k = Math.min((localS - JAR_DROP_S[0]) / (JAR_DROP_S[1] - JAR_DROP_S[0]), 1);
    const y = JAR.dropM + (0.012 - JAR.dropM) * k * k;
    extra.push({ x: JAR.x, y, z: JAR.z, roll: 0.5 * k, yaw: 0.4, jam: DOUGH, icing: icingOf(3) });
  }
  const dareAt = state?.dareAt ?? null;
  const swapAt = state?.swapAt ?? null;
  // The neighbour holds the gold one out beside the tower, towards the seat back: in the aisle
  // camera it hangs to the right of the tower, not in front of the bottom one that wiggles.
  const beside = { x: 0.03, y: 0.09, z: -0.15 };
  if (phase === 'dare' && dareAt !== null) {
    // The gold one hovers beside the tower and sparkles; the bottom one wiggles.
    const bob = reduced ? 0 : 0.005 * Math.sin(p * 6);
    extra.push(goldBiscuit({ ...beside, y: beside.y + bob }, 0.1, 0.2));
    gold = { x: beside.x, y: beside.y + bob + BISCUIT_H / 2, z: beside.z };
    if (!reduced) player[0].yaw = 0.08 * Math.sin((p - dareAt) * 18);
  }
  if (phase === 'swapped' && swapAt !== null) {
    const k = Math.min(Math.max((p - swapAt) / STACK_SWAP_S, 0), 1);
    // The old bottom one flies into the coffee, the gold one slides in under the tower.
    const out = Math.min(k / 0.6, 1);
    const inK = smooth(0.25, 1, k);
    const old = player[0];
    if (out < 1) {
      const at = arcPoint({ x: 0, y: 0, z: 0 }, cup, out, 0.12);
      extra.push({ ...old, ...at, roll: out * 2.5, yaw: out * 3 });
    }
    const at = arcPoint(beside, { x: 0, y: 0, z: 0 }, inK, 0.005);
    player[0] = goldBiscuit(at, 0, 0);
    gold = { x: at.x, y: at.y + BISCUIT_H / 2, z: at.z };
    // The tower stands on it, crooked.
    for (let i = 1; i < player.length; i += 1) player[i].x += 0.003 * i * inK;
  }
  // The cabin raises its lids with the copies while the camera swings into the aisle.
  const arms = reduced ? (localS >= 3.4 ? COPY_ARMS : 0) : COPY_ARMS * smooth(2.6, 4.0, localS);
  return {
    player,
    extra,
    held,
    gold,
    top: { x: player[n - 1]?.x ?? 0, y: topY, z: 0 },
    onLid: false,
    copies: copiesAt(landed, p, reduced),
    arms,
    lidPass: null,
  };
}

function resultPose(
  localS: number,
  reduced: boolean,
  cup: { x: number; y: number; z: number },
): StackPose {
  const R = STACK_RESULT;
  const { player, rebuilt } = resultTower(localS, reduced, cup);
  const lift = (row: number): number => {
    const r = row - COPY_ROWS[0];
    const start = R.liftS + (reduced ? 0 : 0.12 * r);
    const up = reduced ? (localS >= R.liftS ? 1 : 0) : smooth(start, start + 0.5, localS);
    // A push of the hands, row after row: 12 cm lifted the lids off the palms and over the
    // heads once round 20 sat the people lower.
    return 0.03 * up * (1 - smooth(R.lowerS, R.lowerEndS, localS));
  };
  const all = Array.from({ length: STACK_FULL - STACK_BASE }, () => ({ at: -1 }));
  // The hands stay raised from mg3 (COPY_ARMS) until the cabin lowers its lids.
  const arms = COPY_ARMS * (1 - smooth(R.lowerS, R.lowerEndS, localS));
  const pass =
    localS >= R.passS && localS < R.passEndS
      ? reduced
        ? 1
        : (localS - R.passS) / (R.passEndS - R.passS)
      : null;
  // The fake keeps its tag while the tower breaks over it (the one the player swapped in).
  const fake = !rebuilt && localS < R.cascadeEndS ? player[0] : null;
  return {
    player,
    extra: [],
    held: null,
    gold: fake ? { x: fake.x, y: fake.y + BISCUIT_H / 2, z: fake.z } : null,
    top: { x: 0, y: (rebuilt ? LID_M : 0) + STACK_FULL * BISCUIT_H, z: 0 },
    onLid: rebuilt,
    copies: copiesAt(all, 0, true, lift),
    arms,
    lidPass: pass,
  };
}
