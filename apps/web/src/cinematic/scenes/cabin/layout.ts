/**
 * Cabin set, pure data: seat map, the hero window, the view frame for the approach scene and
 * what every animated prop does at a shot time. Plane frame: x starboard (right wing), y up,
 * z aft; the nose points to -z; the cabin floor is y = 0. No DOM, no GPU.
 */
import { createRng, simplex2 } from '../../../util/random';
import type { CameraKey, CameraMove } from '../office/layout';
import { smooth } from '../office/layout';
import { STACK_PRE_S } from './stack-pose';

/** Fuselage cross-section: circle of this radius around (0, centreY). */
export const FUSELAGE = { radiusM: 1.9, centreY: 0.85, frontZ: -4.6, backZ: 4.6 } as const;
/** Seat columns A to F, x in metres; the aisle runs along x = 0. */
export const SEAT_X = [-1.39, -0.93, -0.47, 0.47, 0.93, 1.39] as const;
/** Row centre lines (z of the seat pan centre), front to back. */
export const ROW_Z = Array.from({ length: 9 }, (_, i) => -3.4 + i * 0.81);
/** Row of the player (window seat A) and the neighbour (B). */
export const PLAYER_ROW = 4;
/** Seat pan and tray heights, metres. */
export const SEAT = { panY: 0.45, trayY: 0.71, trayAheadM: 0.38, backZ: 0.24 } as const;
/** Window size and height of its centre, metres; one window per row on each side. */
export const WINDOW = { widthM: 0.25, heightM: 0.35, centreY: 1.12, aheadM: 0.16 } as const;

/** x of the cabin wall at height y (inner surface of the fuselage circle). */
export function wallX(y: number): number {
  const dy = y - FUSELAGE.centreY;
  return Math.sqrt(Math.max(FUSELAGE.radiusM ** 2 - dy * dy, 0));
}

/**
 * The lining the passengers see: a circle a little inside the fuselage, flattened to a straight
 * band where the windows sit (beltY0 to beltY1); the glass lies revealM outside that band.
 */
export const LINER = { radiusM: 1.82, beltY0: 0.86, beltY1: 1.4, revealM: 0.05 } as const;

function linerCircleX(y: number): number {
  const dy = y - FUSELAGE.centreY;
  return Math.sqrt(Math.max(LINER.radiusM ** 2 - dy * dy, 0));
}

/** x of the lining at height y (positive side): the circle, straight across the window band. */
export function linerX(y: number): number {
  if (y <= LINER.beltY0 || y >= LINER.beltY1) return linerCircleX(y);
  const k = (y - LINER.beltY0) / (LINER.beltY1 - LINER.beltY0);
  return linerCircleX(LINER.beltY0) * (1 - k) + linerCircleX(LINER.beltY1) * k;
}

/**
 * Frame of a window in the lining of a side (-1 port, +1 starboard): its centre on the lining,
 * u along the cabin, v up along the band, w into the cabin; u, v, w are right-handed.
 */
export function windowFrame(
  row: number,
  side: -1 | 1,
): { centre: [number, number, number]; u: [number, number, number]; v: [number, number, number];
  w: [number, number, number] } {
  const dx = linerCircleX(LINER.beltY1) - linerCircleX(LINER.beltY0);
  const dy = LINER.beltY1 - LINER.beltY0;
  const l = Math.hypot(dx, dy);
  // Up the band the lining leans into the cabin.
  const v: [number, number, number] = [(side * dx) / l, dy / l, 0];
  const w: [number, number, number] = [(-side * dy) / l, dx / l, 0];
  return {
    centre: [side * linerX(WINDOW.centreY), WINDOW.centreY, ROW_Z[row] - WINDOW.aheadM],
    u: [0, 0, side],
    v,
    w,
  };
}

/** Centre of the window glass of a row on a side (-1 port, +1 starboard). */
export function windowCentre(row: number, side: -1 | 1): [number, number, number] {
  const f = windowFrame(row, side);
  return [
    f.centre[0] - f.w[0] * LINER.revealM,
    f.centre[1] - f.w[1] * LINER.revealM,
    f.centre[2],
  ];
}

const heroWindow = windowCentre(PLAYER_ROW, -1);

/**
 * What the hero window shows, for the approach scene: eye and viewing direction in plane space,
 * vertical field of view and aspect of the render target. Render the outside from there.
 */
export const WINDOW_VIEW = {
  eye: [-1.36, 1.19, ROW_Z[PLAYER_ROW] + 0.06] as const,
  /** Unit vector from the eye through the window centre. */
  forward: (() => {
    const e = [-1.36, 1.19, ROW_Z[PLAYER_ROW] + 0.06];
    const d = [heroWindow[0] - e[0], heroWindow[1] - e[1], heroWindow[2] - e[2]];
    const l = Math.hypot(d[0], d[1], d[2]);
    return [d[0] / l, d[1] / l, d[2] / l] as const;
  })(),
  fovDeg: 40,
  aspect: 0.75,
  /** Suggested render target size in pixels. */
  width: 576,
  height: 768,
} as const;

/** A seated passenger. */
export interface Passenger {
  row: number;
  /** Column index into SEAT_X. */
  col: number;
  tone: number;
  size: number;
  phase: number;
  /** Has a cup on a lowered tray. */
  cup: boolean;
  /** Which crowd figure sits here (an index the set wraps to the figures it loaded). */
  figure: number;
  /** Close to a camera: gets the full figure, the others the light one. */
  near: boolean;
}

/** Seats close to a camera of a cabin shot, as 'row:col'. */
const NEAR_SEATS: ReadonlySet<string> = new Set([
  // Under the gate camera (s11) and the clap camera (s19).
  '1:1', '1:2', '1:3', '0:2', '0:3',
  // Beside and behind the two-shot (s11b, s13) and across the aisle (s19b).
  '4:5', '5:0', '5:1', '5:2', '5:3',
]);

/** Seat of the grey passenger at the gate (2C), and the two seats in front of the player. */
export const GREY_SEAT = { row: 2, col: 2 } as const;

/**
 * Seats kept empty: player (A) and neighbour (B) are figures; C to E keep the view clear; 2C
 * is the Grey Gentleman's; 2A and 2B keep the view from the front to the player; 3A to 3E stay
 * free because the two-shot cameras look past them from just behind.
 */
function reserved(row: number, col: number): boolean {
  if (row === GREY_SEAT.row && col <= GREY_SEAT.col) return true;
  return (row === PLAYER_ROW - 1 || row === PLAYER_ROW) && col <= 4;
}

/** Deterministic passenger list. */
export function passengers(): Passenger[] {
  const rng = createRng('intro:cabin:passengers');
  const list: Passenger[] = [];
  ROW_Z.forEach((_, row) => {
    SEAT_X.forEach((__, col) => {
      if (reserved(row, col) || !rng.chance(0.82)) return;
      list.push({
        row,
        col,
        tone: rng.range(0.15, 0.8),
        size: rng.range(0.92, 1.08),
        phase: rng.range(0, Math.PI * 2),
        cup: row >= 1 && row <= 6 && rng.chance(0.4),
        figure: rng.int(64),
        near: NEAR_SEATS.has(`${row}:${col}`),
      });
    });
  });
  return list;
}

/** Shots of `docs/INTRO.md` filmed in the cabin. */
export const CABIN_SHOTS = [11, 13, 14, 16, 19] as const;
/** Planned shot lengths, seconds. */
export const CABIN_SHOT_SECONDS: Record<number, number> = { 11: 6, 13: 5, 14: 8, 16: 5, 19: 6 };

const rz = ROW_Z[PLAYER_ROW];
const pov: CameraKey = {
  pos: [WINDOW_VIEW.eye[0], WINDOW_VIEW.eye[1], WINDOW_VIEW.eye[2]],
  target: [
    WINDOW_VIEW.eye[0] + WINDOW_VIEW.forward[0],
    WINDOW_VIEW.eye[1] + WINDOW_VIEW.forward[1],
    WINDOW_VIEW.eye[2] + WINDOW_VIEW.forward[2],
  ],
  fov: 60,
};

/** Camera moves of the cabin shots. */
export const CABIN_CAMERA: Record<number, CameraMove> = {
  11: {
    from: { pos: [-0.12, 1.3, rz - 0.33], target: [-1.85, 1.1, rz - 0.14], fov: 42 },
    to: { pos: [-0.22, 1.29, rz - 0.32], target: [-1.85, 1.1, rz - 0.14], fov: 40 },
    start: 0,
    end: 6,
    ease: 'linear',
  },
  13: {
    from: { pos: [0.5, 1.42, rz - 0.27], target: [-1.4, 0.98, rz - 0.18], fov: 50 },
    to: { pos: [0.46, 1.4, rz - 0.27], target: [-1.4, 0.96, rz - 0.18], fov: 46 },
    start: 0,
    end: 5,
    ease: 'linear',
  },
  14: {
    from: pov,
    to: { ...pov, fov: 56, target: [pov.target[0], pov.target[1] + 0.02, pov.target[2] + 0.05] },
    start: 0,
    end: 8,
    ease: 'inOut',
  },
  16: {
    from: { pos: [0.28, 1.62, rz - 0.1], target: [-1.15, 0.74, rz - 0.42], fov: 48 },
    to: { pos: [0.26, 1.6, rz - 0.12], target: [-1.15, 0.74, rz - 0.42], fov: 48 },
    start: 0,
    end: 5,
    ease: 'linear',
  },
  19: {
    from: { pos: [0.1, 1.74, -4.3], target: [-0.1, 0.95, 4.0], fov: 54 },
    to: { pos: [0.1, 1.72, -3.95], target: [-0.1, 0.95, 4.0], fov: 54 },
    start: 0,
    end: 6,
    ease: 'inOut',
  },
};

const trayZ = rz - SEAT.trayAheadM;
/** The player's own view down onto the tray (STACK, SEAL); the player figure is hidden. */
const TRAY_CLOSE: CameraKey = {
  pos: [-1.3, 1.22, rz + 0.06],
  target: [-1.22, SEAT.trayY, trayZ - 0.04],
  fov: 58,
};

/**
 * v2 shots filmed from the player's eyes: the player figure is not drawn. STACK (mg3, mg3r)
 * is filmed from the aisle and across the tray, so 4A is in the picture there.
 */
export const POV_SHOTS: ReadonlySet<string> = new Set([
  's14a',
  'mg4',
  's14',
  's16',
  's19b',
]);
/** Two-shot over the aisle at the player and the neighbour, closer than v1's shot 13. */
const TWO_SHOT: CameraKey = {
  pos: [0.28, 1.38, rz - 0.6],
  target: [-1.18, 1.0, rz - 0.04],
  fov: 44,
};
/** s11b: seat 4B is taken when the player looks up from the seat pocket. */
const GATE_TWO_SHOT: CameraKey = {
  pos: [0.3, 1.36, rz - 0.62],
  target: [-1.16, 1.0, rz - 0.02],
  fov: 46,
};

/**
 * Cameras of the intro v2 cabin panels by 'shot.panel' (studio pages of chapter 4). The v1
 * shots keep CABIN_CAMERA by storyboard number.
 */
export const CABIN_PANEL_CAMERA: Readonly<Record<string, CameraKey>> = {
  // Chapter 3 at the gate: high over row 1, down past 2C to the player at the window.
  's11.main': { pos: [-0.75, 1.78, -2.42], target: [-0.95, 0.98, -0.62], fov: 58 },
  's11b.main': GATE_TWO_SHOT,
  's11c.main': { pos: [0.12, 1.3, rz - 0.5], target: [-1.15, 1.02, rz - 0.02], fov: 40 },
  ...Object.fromEntries(
    ['z0', 'z1', 'z2', 'z3', 'z4', 'z5', 'z6'].map((id) => [`${id}.bg`, TWO_SHOT]),
  ),
  's13.main': TWO_SHOT,
  // STACK moves its camera over the shot (CABIN_PANEL_MOVES); these are its first keys.
  'mg3.main': TWO_SHOT,
  'mg3r.main': TWO_SHOT,
  's14a.main': TRAY_CLOSE,
  'mg4.main': TRAY_CLOSE,
  'mg4r.cabin': TWO_SHOT,
  // Chapter 5: the window as a round panel.
  's14.window': { ...pov, fov: 46 },
  // Chapter 6 from the player's eyes: the own cup and the neighbour's tower in one picture; the
  // clap; 2C empty.
  's16.main': { pos: [-1.3, 1.2, rz + 0.06], target: [-1.24, 0.74, -0.52], fov: 60 },
  's19.main': { pos: [0.1, 1.72, -3.95], target: [-0.1, 0.95, 4.0], fov: 54 },
  's19.seat': { pos: [-0.18, 1.15, -2.22], target: [-0.5, 0.5, -1.74], fov: 34 },
  's19b.top': { pos: [-1.3, 1.18, rz + 0.04], target: [-0.15, 1.5, rz - 0.05], fov: 50 },
};

/** One key of a moving panel camera: reached at `at` seconds into the shot. */
export interface PanelMove {
  at: number;
  key: CameraKey;
  /** How the camera gets here from the key before: eased (default), linear, or a cut. */
  ease?: 'inOut' | 'linear' | 'cut';
}

/** A key moved along its view direction by metres (a push in, or back with a negative). */
function dolly(key: CameraKey, metres: number): CameraKey {
  const d = [0, 1, 2].map((i) => key.target[i] - key.pos[i]);
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  const pos = [0, 1, 2].map((i) => key.pos[i] + (d[i] / l) * metres) as [number, number, number];
  return { ...key, pos };
}

/**
 * STACK from the aisle between rows 3 and 4 (3C to 3E stay free), looking aft-left: the tower
 * on 4B's tray, the neighbour behind it, and the cabin of rows 5 to 8 facing the camera with
 * its copies on the seat backs. A camera in front of row 3 never saw the tray: it sits right
 * behind 3B's seat back (QA round 22). The pre-roll shows the cabin with it; the play moves in.
 */
const AISLE_BACK: CameraKey = {
  pos: [0.27, 1.38, trayZ - 0.08],
  target: [-1.35, 0.92, ROW_Z[5] + 0.2],
  fov: 72,
};
/**
 * STACK while the player stacks: closer, from the aisle edge of 4C. The player's tower is the
 * biggest thing in the frame (about a quarter of its height at ten biscuits, QA round 22 fix),
 * the copies of rows 5 to 8 stay in view above the neighbour's shoulder.
 */
const AISLE_PLAY: CameraKey = {
  pos: [-0.1, 1.38, trayZ - 0.08],
  target: [-0.95, 0.86, trayZ + 0.69],
  fov: 62,
};
/**
 * STACK close on the tower from above 4C (empty), in front of the neighbour's hands: the right
 * hand rests below the tower in the picture, the left one behind it, so no sleeve crosses the
 * joints (QA round 22: from beside the tray his right sleeve cut through the tower).
 */
const TOWER_CLOSE: CameraKey = {
  pos: [-0.48, 1.25, trayZ - 0.02],
  target: [SEAT_X[1] - 0.04, SEAT.trayY + 0.11, trayZ + 0.02],
  fov: 42,
};

/** Moving panel cameras by 'shot.panel' (STACK); other panels keep CABIN_PANEL_CAMERA. */
export const CABIN_PANEL_MOVES: Readonly<Record<string, readonly PanelMove[]>> = {
  'mg3.main': [
    { at: 0, key: TWO_SHOT },
    { at: 2.6, key: TWO_SHOT },
    // "Old habit. Timechain.": the camera swings into the aisle, the cabin holds its copies.
    { at: 3.6, key: AISLE_BACK },
    { at: STACK_PRE_S - 0.2, key: AISLE_BACK },
    // In onto the player's tower before the first beat.
    { at: STACK_PRE_S + 0.7, key: AISLE_PLAY },
    { at: STACK_PRE_S + 10, key: dolly(AISLE_PLAY, 0.12), ease: 'linear' },
  ],
  'mg3r.main': [
    { at: 0, key: TOWER_CLOSE },
    { at: 2.1, key: AISLE_BACK, ease: 'cut' },
    { at: 2.6, key: AISLE_BACK },
    { at: 4.6, key: dolly(AISLE_BACK, -0.4) },
    // Back in over the rebuilt tower while the neighbour names it (a TWO-SHOT hid the tray).
    { at: 5.6, key: dolly(AISLE_BACK, -0.4) },
    { at: 7.6, key: AISLE_PLAY },
  ],
};

/** The key of a moving camera at a time (reduced motion: cuts instead of eases and pushes). */
export function panelMoveAt(
  moves: readonly PanelMove[],
  t: number,
  reducedMotion = false,
): CameraKey {
  let i = 0;
  while (i + 1 < moves.length && moves[i + 1].at <= t) i += 1;
  const from = moves[i];
  const to = moves[i + 1];
  if (!to || to.ease === 'cut' || t <= from.at) return from.key;
  if (reducedMotion) return t >= (from.at + to.at) / 2 ? to.key : from.key;
  const x = Math.min(Math.max((t - from.at) / Math.max(to.at - from.at, 1e-6), 0), 1);
  const k = to.ease === 'linear' ? x : x * x * (3 - 2 * x);
  const mix = (a: readonly number[], b: readonly number[]): [number, number, number] => [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
  return {
    pos: mix(from.key.pos, to.key.pos),
    target: mix(from.key.target, to.key.target),
    fov: from.key.fov + (to.key.fov - from.key.fov) * k,
  };
}

/**
 * Where a passenger of rows 4 to 8 holds the tin lid with the copy: on the palms, from the lap
 * (arms 0) up in front of the chest (arms 1), the hands of the applause pose the cabin blends in
 * with the same amount (people.ts setApplause). The seated people's own hands are measured per
 * seat (PassengerMesh.hands); COPY_HOLD is the stand-in where a seat has none. A fixed height on
 * top of the seat back in front no longer fit after round 20 sat the people lower: the lids met
 * the faces and, lifted in mg3r, floated over the heads like hats. The figures face -z.
 */
export const COPY_HOLD = {
  lapY: 0.62,
  lapAheadM: 0.2,
  raisedY: 0.98,
  raisedAheadM: 0.22,
  /** From the middle of the palms to the underside of the lid. */
  palmM: 0.02,
} as const;

/** Lid centre (its underside) of a holder at an arm pose, on `hands` when they are known. */
export function copyHold(
  p: Pick<Passenger, 'row' | 'col' | 'size'>,
  arms: number,
  lift = 0,
  hands?: {
    lap: { x: number; y: number; z: number };
    raised: { x: number; y: number; z: number };
  },
): [number, number, number] {
  const k = Math.min(Math.max(arms, 0), 1);
  const lap = hands?.lap ?? {
    x: SEAT_X[p.col],
    y: COPY_HOLD.lapY,
    z: ROW_Z[p.row] - COPY_HOLD.lapAheadM,
  };
  const up = hands?.raised ?? {
    x: SEAT_X[p.col],
    y: COPY_HOLD.raisedY,
    z: ROW_Z[p.row] - COPY_HOLD.raisedAheadM,
  };
  return [
    lap.x + (up.x - lap.x) * k,
    lap.y + (up.y - lap.y) * k + COPY_HOLD.palmM + lift,
    lap.z + (up.z - lap.z) * k,
  ];
}

/** Passengers who hold a copy: rows 4 to 8 (the low tier seats fewer rows), at most 24. */
export function copyHolders(seated: readonly Passenger[]): Passenger[] {
  return seated
    .filter((p) => p.row >= 4 && p.row <= 8)
    .sort((a, b) => a.row - b.row || a.col - b.col)
    .slice(0, 24);
}

/** The holder in row 5 nearest the aisle: she passes her lid forward in mg3r. */
export function lidPasser(holders: readonly Passenger[]): Passenger | null {
  const row5 = holders.filter((p) => p.row === 5);
  row5.sort((a, b) => Math.abs(SEAT_X[a.col]) - Math.abs(SEAT_X[b.col]));
  return row5[0] ?? null;
}

/** Roll of a panel camera, radians: the crosswind tilts s16 (none if reduced). */
export function panelRoll(shotId: string, _panelId: string, reducedMotion: boolean): number {
  return reducedMotion || shotId !== 's16' ? 0 : -0.105;
}

/**
 * Fade of the Grey Gentleman in 2C (0 solid to 0.95 almost gone), or null where his seat is
 * empty: already paler than in the office at the gate, paler with every declined card, only an
 * outline in the crosswind, gone after the landing (his bowler stays on the seat).
 */
export function greyPassenger(shotId: string, declined: number): number | null {
  if (shotId === 's19' || shotId === 's19b') return null;
  const gate = Math.min(0.25 + declined * 0.07, 0.85);
  if (shotId === 's16') return Math.min(Math.max(gate + 0.1, 0.72), 0.92);
  return gate;
}

/** The bowler and the unlit cigar left on the empty seat 2C. */
export function bowlerOnSeat(shotId: string): boolean {
  return shotId === 's19' || shotId === 's19b';
}

/**
 * Whether the neighbour sits in 4B in a v2 shot: still boarding in s11, seated from s11b on
 * (the seat pocket of s11p is the time he needed), standing in the aisle in s19b.
 */
export function neighbourSeated(shotId: string, _t = 0): boolean {
  if (shotId === 's11') return false;
  return shotId !== 's19b';
}

/** The zine from the office printer on the player's lap, at the gate. */
export function zineOnLap(shotId: string): boolean {
  return shotId === 's11' || shotId === 's11b' || shotId === 's11c' || /^z\d$/.test(shotId);
}

/** Hero shade in a v2 shot: s14 keeps it shut over the first announcement, then opens it. */
export function storyShade(shotId: string, t: number): number | null {
  if (shotId === 's14') return smooth(4.3, 5.5, t);
  return null;
}

/** Where the ceiling speaker of row 4 sits: tails of the pilot's announcements point there. */
export const SPEAKER_GRILLE: readonly [number, number, number] = [-0.72, 2.02, rz - 0.42];

/**
 * Biscuits standing on the neighbour's tray in a shot: the tower grows to five in s13, STACK
 * takes over those five (its game state poses the rest, cabin/stack-pose.ts) and the rebuilt
 * tower stands at its height from then on.
 */
export function storyBiscuits(shotId: string, t: number, towerHeight: number): number | null {
  if (shotId === 's13') return 3 + Math.floor(2 * smooth(0, 9, t));
  if (shotId === 'mg3') return 5;
  if (shotId === 'mg3r') return 10;
  if (shotId === 's14a' || shotId === 'mg4' || shotId === 'mg4r') return towerHeight;
  return null;
}

/** Hero window shade: 1 open, 0 closed. Shot 14 slides it up. */
export function shadeOpen(shot: number, t: number): number {
  if (shot === 13) return 0.35;
  if (shot === 14) return smooth(0.4, 2.2, t);
  return 1;
}

/** Fallback window picture when the approach scene supplies none. */
export type Plate = 'apron' | 'clouds' | 'atlantic' | 'runway';

/** Plate and its uv transform (scale x, scale y, offset x, offset y) for a shot time. */
export function plateAt(
  shot: number,
  t: number,
): { plate: Plate; xform: [number, number, number, number] } {
  if (shot === 11) return { plate: 'apron', xform: [0.5, 1, 0.1 + 0.12 * smooth(1.5, 6, t), 0] };
  if (shot === 14) return { plate: 'atlantic', xform: [0.28, 1, 0.7 * smooth(1.5, 7.5, t), 0] };
  if (shot === 19) return { plate: 'runway', xform: [0.5, 1, 0.25 + 0.02 * t, 0] };
  return { plate: 'clouds', xform: [0.5, 1, 0.1 + 0.015 * t, 0] };
}

/** Rain on the windows (shot 11, still on the ground). */
export function rainAt(shot: number): number {
  return shot === 11 ? 1 : 0;
}

/** Cabin light per shot: sun through the windows, ambient and warmth (0 cold, 1 warm). */
export function moodAt(shot: number): { sun: number; ambient: number; warm: number } {
  if (shot === 11) return { sun: 0.15, ambient: 0.75, warm: 0 };
  if (shot === 19) return { sun: 2.2, ambient: 1.0, warm: 0.8 };
  return { sun: 1.8, ambient: 0.95, warm: 0.5 };
}

/** Biscuits in the neighbour's tower. */
export function biscuitCount(shot: number, t: number): number {
  if (shot < 13) return 0;
  if (shot === 13) return 3 + Math.floor(7 * smooth(0, 4.6, t));
  return 10;
}

/** Crosswind bank in shot 16: lean of cups and tower (radians) and camera shake (metres). */
export function crosswind(shot: number, t: number, reducedMotion = false): {
  lean: number;
  shakeX: number;
  shakeY: number;
} {
  if (shot !== 16) return { lean: 0, shakeX: 0, shakeY: 0 };
  const gust = smooth(0.6, 1.1, t) * (1 - smooth(3.4, 4.6, t));
  const lean = 0.32 * gust + 0.05 * gust * Math.sin(t * 7);
  if (reducedMotion) return { lean, shakeX: 0, shakeY: 0 };
  const amp = 0.02 * gust;
  return { lean, shakeX: amp * simplex2(t * 6, 1.3), shakeY: amp * simplex2(t * 6, 7.9) };
}

/** Clapping in shot 19: 0 hands apart, 1 hands together; zero outside the applause. */
export function clapAt(shot: number, t: number, phase: number): number {
  if (shot !== 19) return 0;
  const on = smooth(0.4, 0.8, t) * (1 - smooth(4.2, 4.8, t));
  return on * (0.5 + 0.5 * Math.sin(t * 22 + phase));
}

/** How hard the cabin claps in shot 19, 0 to 1 (the beat itself runs in the shader). */
export function clapEnvelope(shot: number, t: number): number {
  if (shot !== 19) return 0;
  return smooth(0.4, 0.8, t) * (1 - smooth(4.2, 4.8, t));
}

/** Hands raised for the applause, 0 resting to 1 at the chest. */
export function handsUp(shot: number, t: number): number {
  if (shot !== 19) return 0;
  return smooth(0.2, 0.6, t) * (1 - smooth(4.4, 5.0, t));
}

/** Player head pose: roll towards the window while asleep (13), radians. */
export function playerHead(shot: number): { yaw: number; roll: number; pitch: number } {
  if (shot === 13) return { yaw: 0.2, roll: -0.3, pitch: 0.08 };
  if (shot === 16) return { yaw: 0.35, roll: 0, pitch: 0.1 };
  return { yaw: 0, roll: 0, pitch: 0 };
}

/** Neighbour head pose: down at the biscuits, then turning to the player in 19. */
export function neighbourHead(
  shot: number,
  t: number,
): { yaw: number; roll: number; pitch: number } {
  if (shot === 13 || shot === 16) return { yaw: 0, roll: 0, pitch: 0.28 };
  if (shot === 19) return { yaw: 1.0 * smooth(3.0, 3.6, t), roll: 0, pitch: 0 };
  return { yaw: 0, roll: 0, pitch: 0 };
}

/** Whether the neighbour sits in seat B (still boarding in shot 11). */
export function neighbourVisible(shot: number): boolean {
  return shot !== 11;
}

/** Whether the player figure is shown (hidden in the point-of-view shot 14). */
export function playerVisible(shot: number): boolean {
  return shot !== 14;
}
