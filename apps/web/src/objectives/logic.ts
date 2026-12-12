/**
 * Pure parts of the objective system: the objective chain, timed story beats, the door spot
 * on a facade and the spawn view. No three.js, no DOM; tested in node.
 */

import type { Day } from '../calendar/days';
import type { W1Flag } from '../week1/flags';
import type { GoalVerb } from '../ui/iconSlots';

/** A point on the ground plane, local metres. */
export interface GroundPoint {
  x: number;
  z: number;
}

/**
 * Where an objective points: a location (its arrival point), an NPC, a named layer spot, a
 * fixed point, or nothing (free time).
 */
export type ObjectiveTarget =
  | { kind: 'location'; nr: number }
  | { kind: 'npc'; id: string }
  | { kind: 'spot'; name: string }
  | { kind: 'point'; x: number; z: number }
  /** In front of the flat's door: frontM out along its normal, sideM along the wall. */
  | { kind: 'door'; frontM: number; sideM?: number }
  | { kind: 'none' };

/** One objective, as data. */
export interface ObjectiveDef {
  id: string;
  /** HUD line, imperative: "Go to the cowork". */
  text: string;
  /** Name plate of the beacon over the target. */
  label: string;
  target: ObjectiveTarget;
  /** Reached inside this radius, metres; without it only complete() ends the objective. */
  reachM?: number;
  /** Counts as reached only below this speed, m/s, so a rider has to stop. */
  stopBelowMps?: number;
  /** Beat played once reached; the next objective starts when it ends. */
  beat?: string;
  next?: string;
  /** Ring radius of the beacon, metres. */
  ringM: number;
  /** Column height of the beacon, metres. */
  beaconM: number;
  /** Companion whose lines keep the player on track (GUARD_LINES); none: no leash. */
  leash?: string;
  /**
   * Ended by E within useM of the target (e.g. the bed), not by walking in; usePrompt is the
   * hint line there ("E: go to bed").
   */
  useM?: number;
  usePrompt?: string;
  /** What the player does, shown as the icon before the goal line (ui/iconSlots.ts). */
  verb?: GoalVerb;
  /** Story day of the objective ("sunday", "monday"): the wallet's day card counts by it. */
  day?: Day;
  /** After a reload or a jump the player starts in front of the flat's door, facing it. */
  resumeAtDoor?: boolean;
  /** After a reload or a jump the player starts here, the camera at this yaw. */
  startAt?: { x: number; z: number; yaw: number };
  /**
   * The sky hour of the step. A reload, a jump and ?step= set it; in normal play the beats and
   * the cuts own the clock.
   */
  hours?: number;
  /** 'beacon': no route line and no chevron, only the beacon (someone leads the way). */
  guide?: 'beacon';
  /** Shown once as a toast after afterS seconds on the step (default 60): the next step, said. */
  help?: { by: string; line: string; afterS?: number };
  /**
   * A goal the taxi takes the player to: on foot and further than beyondM from it, metres, no
   * way on foot is drawn (the text names the call key, the same on foot, on the scooter and in
   * the beat before). Nearer, or on the scooter, the goal guides as usual.
   */
  taxi?: { beyondM: number };
}

/** A short exchange borrows the beat clock. Only an explicit answer can leave a memory. */
export interface Reply {
  label: string;
  speaker: string;
  text: string;
  remember?: W1Flag;
}

export interface Exchange {
  evidence?: 'bakery' | 'clocks' | 'mugs' | 'calendar' | 'guide' | 'cat';
  speaker: string;
  text: string;
  recall?: { flag: W1Flag; text: string };
  replies: readonly [Reply, Reply];
}

/** One step of a beat: a line, an action, or both, at a time from the start of the beat. */
export interface BeatStep {
  atS: number;
  exchange?: Exchange;
  speaker?: string;
  text?: string;
  /** Name of an action the story runs, e.g. "door-open". */
  action?: string;
  /** Only played if this story flag is set, e.g. "gigi-dropped". */
  ifFlag?: string;
  /** From here on the camera frames this subject; "free" hands the camera back. */
  look?: ShotSubject | 'free';
}

/** A short scripted moment, e.g. moving into the flat. */
export interface BeatDef {
  id: string;
  steps: readonly BeatStep[];
  /** Length of the beat, seconds; the chain continues after it. */
  endS: number;
  /**
   * Until this second the goal chip keeps the step that played the beat, not the next one:
   * for a beat whose cut moves the scene to where the next step starts (the evening at Zé's).
   */
  chipHoldS?: number;
}

/** Phase of the chain. */
export type ChainPhase = 'idle' | 'active' | 'beat' | 'done';

/** What happened in one call to the chain. */
export type ChainEvent =
  | { type: 'start'; id: string }
  | { type: 'reach'; id: string }
  | { type: 'beat'; id: string }
  | { type: 'done' };

/** Player state the chain checks against the target. */
export interface ChainPlayer extends GroundPoint {
  /** Ground speed, m/s. */
  speed: number;
}

/** The objective chain: one active objective, a beat between objectives, then the next. */
export interface ObjectiveChain {
  readonly phase: ChainPhase;
  readonly active: ObjectiveDef | null;
  /** Id of the beat being played, or null. */
  readonly beat: string | null;
  /** Objective that follows the playing beat, or null. */
  readonly next: string | null;
  /** Start at an objective id (also restarts a running chain); empty for an unknown id. */
  start(id: string): ChainEvent[];
  /** Test the player against the target point of the active objective. */
  update(player: ChainPlayer, target: GroundPoint | null): ChainEvent[];
  /** End the active objective from outside (e.g. a minigame); empty if id is not active. */
  complete(id: string): ChainEvent[];
  /** The beat has ended: continue with the next objective. */
  beatDone(): ChainEvent[];
}

/** Create a chain over the given objectives; it stays idle until start(). */
export function createObjectiveChain(defs: readonly ObjectiveDef[]): ObjectiveChain {
  const byId = new Map(defs.map((def) => [def.id, def]));
  let phase: ChainPhase = 'idle';
  let active: ObjectiveDef | null = null;
  let beat: string | null = null;
  let pendingNext: string | undefined;

  function start(id: string): ChainEvent[] {
    const def = byId.get(id);
    if (!def) return [];
    phase = 'active';
    active = def;
    beat = null;
    return [{ type: 'start', id }];
  }

  function advance(next: string | undefined): ChainEvent[] {
    if (next !== undefined && byId.has(next)) return start(next);
    phase = 'done';
    active = null;
    beat = null;
    return [{ type: 'done' }];
  }

  function reach(def: ObjectiveDef): ChainEvent[] {
    const events: ChainEvent[] = [{ type: 'reach', id: def.id }];
    if (def.beat !== undefined) {
      phase = 'beat';
      active = null;
      beat = def.beat;
      pendingNext = def.next;
      events.push({ type: 'beat', id: def.beat });
      return events;
    }
    return [...events, ...advance(def.next)];
  }

  return {
    get phase(): ChainPhase {
      return phase;
    },
    get active(): ObjectiveDef | null {
      return active;
    },
    get beat(): string | null {
      return beat;
    },
    get next(): string | null {
      return phase === 'beat' && pendingNext !== undefined ? pendingNext : null;
    },
    start,
    update(player: ChainPlayer, target: GroundPoint | null): ChainEvent[] {
      if (phase !== 'active' || !active || active.reachM === undefined || !target) return [];
      if (Math.hypot(player.x - target.x, player.z - target.z) > active.reachM) return [];
      if (active.stopBelowMps !== undefined && Math.abs(player.speed) >= active.stopBelowMps) {
        return [];
      }
      return reach(active);
    },
    complete(id: string): ChainEvent[] {
      if (phase !== 'active' || active?.id !== id) return [];
      return reach(active);
    },
    beatDone(): ChainEvent[] {
      if (phase !== 'beat') return [];
      return advance(pendingNext);
    },
  };
}

/** Steps of a beat whose time lies in [fromS, toS); flags filter conditional steps. */
export function stepsBetween(
  beat: BeatDef,
  fromS: number,
  toS: number,
  flags: ReadonlySet<string>,
): BeatStep[] {
  return beat.steps.filter(
    (step) =>
      step.atS >= fromS &&
      step.atS < toS &&
      (step.ifFlag === undefined || flags.has(step.ifFlag)),
  );
}

/** Seconds a subtitle stays: longer lines stay longer, within 2.6 to 6 s. */
export function lineSeconds(text: string): number {
  return Math.min(Math.max(1.4 + text.length * 0.055, 2.6), 6);
}

/** A spot on a facade: the door centre on the wall and the yaw its front faces (0 is +z). */
export interface WallSpot extends GroundPoint {
  yaw: number;
  /** Horizontal distance from the query point to the spot, metres. */
  distance: number;
}

/** True if the point lies inside the polygon (even-odd rule). */
export function insideRing(ring: readonly (readonly [number, number])[], x: number, z: number):
  boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Nearest wall to a free point that can take a door: on an edge at least minEdgeM long, at
 * least cornerM from its ends, within maxM. The front faces away from the building.
 */
export function nearestWallSpot(
  rings: readonly (readonly (readonly [number, number])[])[],
  x: number,
  z: number,
  maxM: number,
  minEdgeM = 1.8,
  cornerM = 0.8,
): WallSpot | null {
  let best: WallSpot | null = null;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 1) {
      const [ax, az] = ring[i];
      const [bx, bz] = ring[(i + 1) % ring.length];
      const length = Math.hypot(bx - ax, bz - az);
      if (length < Math.max(minEdgeM, cornerM * 2)) continue;
      const ux = (bx - ax) / length;
      const uz = (bz - az) / length;
      const along = Math.min(Math.max((x - ax) * ux + (z - az) * uz, cornerM), length - cornerM);
      const px = ax + ux * along;
      const pz = az + uz * along;
      const distance = Math.hypot(x - px, z - pz);
      if (distance > maxM || (best && distance >= best.distance)) continue;
      // Of the two normals, take the one whose probe point lies outside the footprint.
      let nx = -uz;
      let nz = ux;
      if (insideRing(ring, px + nx * 0.05, pz + nz * 0.05)) {
        nx = -nx;
        nz = -nz;
      }
      best = { x: px, z: pz, yaw: Math.atan2(nx, nz), distance };
    }
  }
  return best;
}

/** A point frontM out from the door along its normal and sideM along the wall. */
export function doorOffset(door: WallSpot, frontM: number, sideM = 0): GroundPoint {
  const fx = Math.sin(door.yaw);
  const fz = Math.cos(door.yaw);
  return { x: door.x + fx * frontM - fz * sideM, z: door.z + fz * frontM + fx * sideM };
}

/** Camera yaw whose forward direction points from `away` through `from` (see camera rig). */
export function viewYawAwayFrom(from: GroundPoint, away: GroundPoint): number {
  return Math.atan2(-(from.x - away.x), -(from.z - away.z));
}

/**
 * True while the step keeps the player at the flat (leash 'flat': Sunday evening, dinner and
 * bed). The taxi stays out of it, so the flat has one next step.
 */
export function holdsAtFlat(defs: readonly ObjectiveDef[], id: string | null | undefined): boolean {
  return id != null && defs.some((def) => def.id === id && def.leash === 'flat');
}

/** Stored objective id if it is known, else null. */
export function parseStoredObjective(text: string | null, ids: readonly string[]): string | null {
  if (text === null) return null;
  const id = text.trim();
  return ids.includes(id) ? id : null;
}

/** What older builds stored once the chain had ended; it resumes at the last objective. */
export const STORED_DONE = 'done';

/**
 * The later of two stored objective ids in the order of `ids` (STORED_DONE is last); unknown
 * ids and null are ignored, null if neither is known. The director resumes from it, so it
 * never starts before its own last save.
 */
export function laterStored(
  a: string | null,
  b: string | null,
  ids: readonly string[],
): string | null {
  const rank = (text: string | null): number => {
    const id = text?.trim();
    return id === STORED_DONE ? ids.length : id === undefined ? -1 : ids.indexOf(id);
  };
  if (rank(a) < 0 && rank(b) < 0) return null;
  return rank(a) >= rank(b) ? (a?.trim() ?? null) : (b?.trim() ?? null);
}

/** What a guided story shot frames: a figure, or the flat's door with both flatmates. */
export type ShotSubject = 'gigi' | 'brainorb' | 'franchovy' | 'pablo' | 'door' | 'photographer' | 'ze' | 'sandwich';

/** A point in the local frame, metres; y up. */
export interface Point3 extends GroundPoint {
  y: number;
}

/** A camera pose of a story shot: where the eye is and what it looks at. */
export interface ShotPose {
  eye: Point3;
  look: Point3;
}

/** Framing of the story shots. */
export interface ShotFraming {
  /** Eye distance from the framed figure's head, metres. */
  figureM: number;
  /** Eye distance from the door group, metres. */
  doorM: number;
  /** Height of the look-at point above a figure's feet, metres. */
  headM: number;
  /** Height of the look-at point in front of the door, metres. */
  doorLookM: number;
  /** Eye height above the look-at point, metres. */
  liftM: number;
  /** The eye swings this far off the door's normal, radians, for a three-quarter view. */
  sideRad: number;
  /** The same for a figure talking to the player: wide enough to keep the player's head clear. */
  talkSideRad: number;
  /**
   * Two-shot of a figure talking to the player within pairMaxM (and beyond pairMinM): both
   * stay within pairHalfRad of the view centre, body half-width pairBodyM included; the eye
   * backs off up to pairEyeMaxM for that.
   */
  pairMinM: number;
  pairMaxM: number;
  pairHalfRad: number;
  pairBodyM: number;
  pairEyeMaxM: number;
}

/** Where the figures and the door of a story moment stand. */
export interface ShotStage {
  /** Feet of a visible figure, or null if it is hidden or unknown. */
  figure(id: string): Point3 | null;
  /** The flat's door on its wall, with the ground height in front of it; null without one. */
  door: (WallSpot & { y: number }) | null;
  /** The player, whom figures turn to; the camera sits on the player's side of them. */
  player: GroundPoint;
}

function towards(from: GroundPoint, to: GroundPoint, fallbackYaw: number): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  return Math.hypot(dx, dz) > 0.2 ? Math.atan2(dx, dz) : fallbackYaw;
}

/** The eye at distance m from look along yaw (0 is +z), lifted by liftM. */
function eyeFrom(look: Point3, yaw: number, m: number, liftM: number): Point3 {
  return { x: look.x + Math.sin(yaw) * m, y: look.y + liftM, z: look.z + Math.cos(yaw) * m };
}

/** Out of the door: the side of the door normal the player is on gets the eye. */
function sideTowards(door: WallSpot, player: GroundPoint): number {
  const dx = player.x - door.x;
  const dz = player.z - door.z;
  return Math.cos(door.yaw) * dx - Math.sin(door.yaw) * dz < 0 ? -1 : 1;
}

/** Flatmates this close to the flat's door, metres, stand in front of it: the street films them. */
export const DOOR_SHOT_M = 12;

/**
 * Pose of a story shot: a figure from the player's side in a three-quarter view, or the door
 * with the flatmates from the street. Null if the subject cannot be seen right now.
 */
export function storyShot(
  subject: ShotSubject,
  stage: ShotStage,
  framing: ShotFraming,
): ShotPose | null {
  const door = stage.door;
  if (subject === 'door') {
    if (!door) return null;
    const front = 0.9;
    const look = {
      x: door.x + Math.sin(door.yaw) * front,
      y: door.y + framing.doorLookM,
      z: door.z + Math.cos(door.yaw) * front,
    };
    const yaw = door.yaw + sideTowards(door, stage.player) * framing.sideRad;
    return { eye: eyeFrom(look, yaw, framing.doorM, framing.liftM), look };
  }
  const feet = stage.figure(subject);
  if (!feet) return null;
  const look = { x: feet.x, y: feet.y + framing.headM, z: feet.z };
  if (subject === 'sandwich') {
    look.y = feet.y + 1.48;
    return { eye: eyeFrom(look, towards(feet, stage.player, 0), 1.85, 0.08), look };
  }
  if (subject === 'photographer') {
    // Cut in on the camera at chest height. Keep the grill out of the foreground.
    look.y = feet.y + 1.36;
    return { eye: eyeFrom(look, towards(feet, stage.player, 0), 1.95, 0.2), look };
  }
  let yaw: number;
  const flatmate = subject === 'brainorb' || subject === 'franchovy';
  if (flatmate && door && Math.hypot(feet.x - door.x, feet.z - door.z) <= DOOR_SHOT_M) {
    // Flatmates stand in front of the door and face the street: film them from there.
    yaw = door.yaw + sideTowards(door, stage.player) * framing.sideRad;
  } else {
    // Anyone else, and a flatmate away from the door (Franchovy at the Câmara barbecue), is
    // filmed from the player's side.
    // BrainOrb floats at 0.7 m and is only 0.8 m tall. Keep the face above the
    // reply buttons in the close shot outside the annex.
    if (subject === 'brainorb') look.y = feet.y + 1.04;
    yaw = towards(feet, stage.player, 0) + framing.talkSideRad;
    const pair = pairShot(feet, stage.player, yaw, look.y, framing);
    if (pair) return pair;
  }
  return { eye: eyeFrom(look, yaw, framing.figureM, framing.liftM), look };
}

/** Largest angle of a body at point off the view from eye to look, its half-width included. */
function offCentre(eye: Point3, look: Point3, point: GroundPoint, bodyM: number): number {
  const range = Math.hypot(point.x - eye.x, point.z - eye.z);
  const turn = Math.atan2(point.x - eye.x, point.z - eye.z) - Math.atan2(look.x - eye.x,
    look.z - eye.z);
  const wrapped = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
  return wrapped + Math.atan2(bodyM, Math.max(range, 1e-3));
}

/**
 * Two-shot over the player's side: the look sits between figure and player, the eye backs off
 * until both fit pairHalfRad. Null when the player is too near or too far for one frame.
 */
function pairShot(
  feet: Point3,
  player: GroundPoint,
  yaw: number,
  lookY: number,
  framing: ShotFraming,
): ShotPose | null {
  const apart = Math.hypot(player.x - feet.x, player.z - feet.z);
  if (apart < framing.pairMinM || apart > framing.pairMaxM) return null;
  const look = { x: (feet.x + player.x) / 2, y: lookY, z: (feet.z + player.z) / 2 };
  let eye = eyeFrom(look, yaw, framing.figureM, framing.liftM);
  for (let m = framing.figureM; m <= framing.pairEyeMaxM; m += 0.25) {
    eye = eyeFrom(look, yaw, m, framing.liftM);
    const worst = Math.max(
      offCentre(eye, look, feet, framing.pairBodyM),
      offCentre(eye, look, player, framing.pairBodyM),
    );
    if (worst <= framing.pairHalfRad) break;
  }
  return { eye, look };
}

/** Guardrail state of one objective (docs/FIRST-HOUR.md 4.4). */
export interface GuardState {
  /** Distance to the goal when the objective started, metres; NaN until known. */
  startM: number;
  /** Seconds until the next leash line may play. */
  gapS: number;
  /** Seconds the scooter has sat still under throttle. */
  stuckS: number;
  /** Leash lines played in this objective. */
  lines: number;
}

/** Tunables the guard reads (GUARD in data.ts). */
export interface GuardRules {
  leashM: number;
  lostM: number;
  stuckS: number;
  stuckMps: number;
  lineGapS: number;
}

/** What the guard decides for one frame. */
export interface GuardStep {
  /** Play the next leash line (and turn the camera to the goal). */
  line: boolean;
  /** Offer "back on track". */
  lost: boolean;
}

/** A fresh guard for a new objective. */
export function createGuardState(): GuardState {
  return { startM: Number.NaN, gapS: 0, stuckS: 0, lines: 0 };
}

/**
 * One frame of the guard: a line when the goal is leashM further away than at the start, "back
 * on track" beyond lostM or after stuckS stuck under throttle. Mutates state.
 */
export function stepGuard(
  state: GuardState,
  rules: GuardRules,
  dt: number,
  frame: { distanceM: number; speed: number; throttle: number; riding: boolean },
): GuardStep {
  if (!Number.isFinite(frame.distanceM)) return { line: false, lost: false };
  if (!Number.isFinite(state.startM)) state.startM = frame.distanceM;
  // Getting closer than the start moves the leash along: wandering is measured from the best.
  state.startM = Math.min(state.startM, Math.max(frame.distanceM, 0));
  state.gapS = Math.max(state.gapS - dt, 0);
  const pushing = Math.abs(frame.throttle) > 0.1;
  const stuck = frame.riding && pushing && Math.abs(frame.speed) < rules.stuckMps;
  state.stuckS = stuck ? state.stuckS + dt : 0;
  const over = frame.distanceM - state.startM;
  let line = false;
  if (over > rules.leashM && state.gapS <= 0) {
    line = true;
    state.gapS = rules.lineGapS;
    state.lines += 1;
  }
  return { line, lost: over > rules.lostM || state.stuckS >= rules.stuckS };
}

/** Where "back on track" puts the player: beforeM short of the goal, on the way from here. */
export function respawnPoint(
  goal: GroundPoint,
  from: GroundPoint,
  beforeM: number,
): GroundPoint & { yaw: number } {
  const dx = from.x - goal.x;
  const dz = from.z - goal.z;
  const length = Math.hypot(dx, dz);
  const ux = length > 1e-6 ? dx / length : 0;
  const uz = length > 1e-6 ? dz / length : 1;
  const m = Math.min(beforeM, length);
  const x = goal.x + ux * m;
  const z = goal.z + uz * m;
  // Camera yaw whose forward points from the spot to the goal (see viewYawAwayFrom).
  return { x, z, yaw: Math.atan2(ux, uz) };
}

/** Camera yaw from yaw towards target yaw by share t (0..1), the short way round. */
export function easeYaw(yaw: number, target: number, t: number): number {
  const turn = Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw));
  return yaw + turn * Math.min(Math.max(t, 0), 1);
}

/**
 * Heading (atan2 of the forward x, z) of a figure or scooter that looks where a camera yaw
 * looks: forward is (-sin yaw, -cos yaw). "Back on track" turns the scooter this way.
 */
export function headingAlongView(yaw: number): number {
  return Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
}
