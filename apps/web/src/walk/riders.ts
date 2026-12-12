/**
 * The cohort riding along on the Walk (TECH-WALK section 4): Gigi, BitBlitBoi and Shadrach on
 * kicks, held in slots along the route relative to the player, beside the line and inside the
 * way, smoothed, leaning into the turns. They hold at the player's best progress while the
 * player strays and stay 2 m behind a blocking herd's front. At the Lido gate, where the slots
 * behind the player lie before the route, the flatmates wait on it in file until the player pulls
 * away. Logic only, no pathfinding: the game puts the figures there (the NPC system's ride, a
 * kick under each, heights from heightAt).
 */
import { RIDEABLES } from '../vehicles/config';
import { routeHeading, routeSide, WALK_ROUTE, walkWidth, type WalkRoute } from './route';

/** The riders, by their NPC ids. */
export type RiderId = 'gigi' | 'bitblitboi' | 'shadrach';

/** A rider's place relative to the player. */
export interface RiderSlot {
  readonly id: RiderId;
  /** Along the route from the player, metres (the rabbit runs at +12). */
  readonly slotM: number;
  /** Beside the line, metres; positive is right of travel. */
  readonly sideM: number;
}

/** Front to back: Gigi ahead of the player, the two flatmates who join at the Lido behind. */
export const RIDER_SLOTS: readonly RiderSlot[] = [
  { id: 'gigi', slotM: 6, sideM: -1.2 },
  { id: 'bitblitboi', slotM: -4, sideM: 1.2 },
  { id: 'shadrach', slotM: -8, sideM: -1.2 },
];

/** Tunables of the riders. */
export const RIDERS = {
  /** Time constant of closing on the slot and of the side offset, seconds. */
  followS: 0.4,
  /** Speed cap: the kick's top speed plus 2, m/s. */
  maxSpeedMps: RIDEABLES.kickScooter.maxSpeedMps + 2,
  /** They stay this far behind a blocking herd's front, metres. */
  herdGapM: 2,
  /** Least distance along the route between two riders, metres. */
  spacingM: 1.5,
  /** A rider keeps this far inside the edge of the way, metres. */
  edgeM: 0.35,
  /** A rider narrows in before a narrow way this far ahead, metres (1 s at top speed). */
  lookM: 10,
  /** Time constant of the heading and of the lean, seconds. */
  turnS: 0.15,
  /** Lean limit, radians (12 degrees). */
  leanMaxRad: (12 * Math.PI) / 180,
  /** Riding back faster than this, a rider faces back, m/s. */
  backMps: 0.5,
  /** Gravity for the lean into a turn, m/s². */
  gravity: 9.81,
} as const;

/** One rider's state and pose. */
export interface Rider {
  readonly id: RiderId;
  /** Distance along the route, metres. */
  alongM: number;
  /** Beside the line now, metres; positive is right of travel. */
  sideM: number;
  /** Speed along the route, m/s; negative rides back. */
  speed: number;
  /** Ground position, metres, and heading, radians (0 looks +z). */
  x: number;
  z: number;
  yaw: number;
  /** Lean, radians; positive leans to the right of travel. */
  lean: number;
}

/** The riders' state; mutated by stepRiders. */
export interface RidersState {
  route: WalkRoute;
  /** Width of the way at a distance along the route, metres. */
  widthAt: (alongM: number) => number;
  /** The player's best progress, metres. */
  bestM: number;
  /** The player's progress last frame, metres, and its smoothed rate, m/s. */
  playerM: number;
  playerMps: number;
  /** In RIDER_SLOTS order. */
  riders: Rider[];
}

/** What the riders need each frame. */
export interface RidersInput {
  /** The player's progress along the route, metres. */
  playerM: number;
  /** Progress is held here (a blocking herd's front); the route's end or none is open. */
  capM?: number;
  /** The player strays: the riders hold at the best progress. */
  astray?: boolean;
}

/** Options of createRiders. */
export interface RidersOptions {
  /** Default WALK_ROUTE. */
  route?: WalkRoute;
  /** Default walkWidth, the measured ways under the Walk. */
  widthAt?: (alongM: number) => number;
  /** The player's progress at the start, metres; default 0. */
  playerM?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Shortest signed turn from a to b, radians. */
function turnBetween(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/**
 * Where each slot wants its rider, front to back: on the route, behind a cap short of the end and
 * kept apart. The first pass pushes each rider back from the one ahead. Near the start the slots
 * behind the player lie before the route, so the second pass pushes riders forward from the one
 * behind; only a cap too close to the start for all three can still bunch them.
 */
function slotTargets(s: RidersState, anchorM: number, capM: number | undefined): number[] {
  // The riders' end: 2 m short of a blocking herd's front, or the route's end.
  const held = capM !== undefined && capM < s.route.length;
  const endM = held ? capM - RIDERS.herdGapM : s.route.length;
  const targets: number[] = [];
  let ahead = Infinity;
  for (const slot of RIDER_SLOTS) {
    ahead = Math.max(Math.min(anchorM + slot.slotM, ahead - RIDERS.spacingM, endM), 0);
    targets.push(ahead);
  }
  for (let i = targets.length - 2; i >= 0; i -= 1) {
    targets[i] = Math.max(targets[i], Math.min(targets[i + 1] + RIDERS.spacingM, endM));
  }
  return targets;
}

/** Beside the line within the way: the slot's side, narrowed where the way is or gets narrow. */
function sideWithin(s: RidersState, slot: RiderSlot, alongM: number): number {
  const width = Math.min(s.widthAt(alongM), s.widthAt(alongM + RIDERS.lookM));
  const room = Math.max(width / 2 - RIDERS.edgeM, 0);
  return Math.sign(slot.sideM) * Math.min(Math.abs(slot.sideM), room);
}

/** The riders in their slots around the player's start. */
export function createRiders(options: RidersOptions = {}): RidersState {
  const route = options.route ?? WALK_ROUTE;
  const playerM = clamp(options.playerM ?? 0, 0, route.length);
  const s: RidersState = {
    route,
    widthAt: options.widthAt ?? walkWidth,
    bestM: playerM,
    playerM,
    playerMps: 0,
    riders: [],
  };
  const targets = slotTargets(s, playerM, undefined);
  s.riders = RIDER_SLOTS.map((slot, i) => {
    const alongM = targets[i];
    const sideM = sideWithin(s, slot, alongM);
    const at = routeSide(alongM, sideM, route);
    const yaw = routeHeading(alongM, route);
    return { id: slot.id, alongM, sideM, speed: 0, x: at.x, z: at.z, yaw, lean: 0 };
  });
  return s;
}

/** Advance the riders by one frame; returns them in RIDER_SLOTS order. */
export function stepRiders(s: RidersState, dt: number, input: RidersInput): readonly Rider[] {
  const follow = 1 - Math.exp(-dt / RIDERS.followS);
  const turn = 1 - Math.exp(-dt / RIDERS.turnS);
  const reach = RIDERS.maxSpeedMps * dt;
  const rate = dt > 0 ? (input.playerM - s.playerM) / dt : 0;
  s.playerM = input.playerM;
  s.playerMps += (clamp(rate, -RIDERS.maxSpeedMps, RIDERS.maxSpeedMps) - s.playerMps) * follow;
  s.bestM = Math.max(s.bestM, Math.min(input.playerM, input.capM ?? s.route.length));
  // Leading the anchor by the follow lag keeps the slots at speed; a stray player gets none.
  const anchorM = input.astray ? s.bestM : input.playerM + s.playerMps * RIDERS.followS;
  const targets = slotTargets(s, anchorM, input.capM);
  RIDER_SLOTS.forEach((slot, i) => {
    const rider = s.riders[i];
    const step = clamp((targets[i] - rider.alongM) * follow, -reach, reach);
    rider.alongM += step;
    rider.speed = dt > 0 ? step / dt : 0;
    rider.sideM += (sideWithin(s, slot, rider.alongM) - rider.sideM) * follow;
    const at = routeSide(rider.alongM, rider.sideM, s.route);
    rider.x = at.x;
    rider.z = at.z;
    // Heading from the tangent, turned round while riding back; lean = atan(v * yaw rate / g).
    const back = rider.speed < -RIDERS.backMps ? Math.PI : 0;
    const dyaw = turnBetween(rider.yaw, routeHeading(rider.alongM, s.route) + back) * turn;
    rider.yaw += dyaw;
    const yawRate = dt > 0 ? dyaw / dt : 0;
    const lean = -Math.atan((Math.abs(rider.speed) * yawRate) / RIDERS.gravity);
    rider.lean += (clamp(lean, -RIDERS.leanMaxRad, RIDERS.leanMaxRad) - rider.lean) * turn;
  });
  return s.riders;
}
