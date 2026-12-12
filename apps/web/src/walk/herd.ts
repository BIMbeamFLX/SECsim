/**
 * The cruise herd (TECH-WALK section 6): twelve grey tourists stand across the Passeio at
 * HERD_AT_M and block the Walk until the player rings the bell, or HERD.timeoutS at most. Then
 * they step aside and stare or wave, and the rabbit weaves through. The selfie and sunburn gags
 * add a figure or two each and never block. Pure: slots, a state machine and the data of the
 * temporary collider. The game draws grey crowd figures (cinematic/extras.ts greyFigure, keyed
 * by the slot id) and installs the collider through ctx.physics.world.
 */
import type { CrowdHold } from '../world/layers/crowd';
import {
  HERD_AT_M,
  routeHeading,
  routePoint,
  routeSide,
  SELFIE_AT_M,
  SUNBURN_AT_M,
  WALK_ROUTE,
  type WalkRoute,
} from './route';
import { HERD_TIMEOUT_S, RABBIT_LEAD_M } from './walk';

/** Tunables of the herd. */
export const HERD = {
  /** Middle of the herd, metres along. */
  atM: HERD_AT_M,
  /** Depth of the herd along the route, metres. */
  depthM: 6,
  /** The block across the path at the herd's front: width, depth along the route, height. */
  block: { widthM: 6, depthM: 2, heightM: 2 },
  /** The herd stands from this progress of the player until past dropM, metres along. */
  spawnM: 370,
  dropM: 520,
  /** The bell rings, and the wait counts, within this distance of the front, metres. */
  ringM: 8,
  /** The herd opens by itself after this long at its front, seconds. */
  timeoutS: HERD_TIMEOUT_S,
  /** Stepping aside, then turning to the path, seconds. */
  partS: 0.8,
  turnS: 0.4,
  /** Only the front six animate; the others hold one idle frame. */
  animated: 6,
  /** The ambient crowd keeps out of this circle while the herd stands, metres. */
  holdRadiusM: 60,
  /** A gag's figures stand from this far before their spot until this far past it, metres. */
  gagBeforeM: 60,
  gagAfterM: 40,
} as const;

/** What a figure does while the herd blocks; the guide holds a paddle, a selfie a stick. */
export type HerdAct = 'guide' | 'selfie' | 'wave' | 'idle';

/** One figure's place in the herd, front rows first. */
export interface HerdSlot {
  /** Stable key: picks its grey and its figure. */
  readonly id: string;
  /** Along the route from the herd's middle, metres; negative is nearer the riders. */
  readonly dAlongM: number;
  /** Across the route, metres; positive is right of travel. */
  readonly sideM: number;
  readonly act: HerdAct;
  /** Sideways step when the herd parts, metres; the sign is the side. */
  readonly partM: number;
  /** After parting: stares at the riders or waves them through. */
  readonly after: 'stare' | 'wave';
}

/** The herd: four rows of three, 5 m deep across the 5 m Passeio, a little out of line. */
export const HERD_SLOTS: readonly HerdSlot[] = [
  { id: 'herd-0', dAlongM: -2.5, sideM: 0.1, act: 'guide', partM: 2.8, after: 'wave' },
  { id: 'herd-1', dAlongM: -2.2, sideM: -1.6, act: 'selfie', partM: -2.6, after: 'stare' },
  { id: 'herd-2', dAlongM: -2.3, sideM: 1.7, act: 'selfie', partM: 3, after: 'stare' },
  { id: 'herd-3', dAlongM: -0.8, sideM: -0.5, act: 'wave', partM: -3.3, after: 'wave' },
  { id: 'herd-4', dAlongM: -0.9, sideM: 0.6, act: 'selfie', partM: 3.4, after: 'stare' },
  { id: 'herd-5', dAlongM: -0.7, sideM: 1.9, act: 'idle', partM: 2.5, after: 'wave' },
  { id: 'herd-6', dAlongM: 0.8, sideM: -1.8, act: 'idle', partM: -2.5, after: 'stare' },
  { id: 'herd-7', dAlongM: 0.7, sideM: 0, act: 'idle', partM: -3.5, after: 'stare' },
  { id: 'herd-8', dAlongM: 0.9, sideM: 1.5, act: 'idle', partM: 2.9, after: 'wave' },
  { id: 'herd-9', dAlongM: 2.3, sideM: -1.2, act: 'idle', partM: -3.1, after: 'wave' },
  { id: 'herd-10', dAlongM: 2.5, sideM: 0.4, act: 'idle', partM: 3.2, after: 'stare' },
  { id: 'herd-11', dAlongM: 2.2, sideM: 1.9, act: 'idle', partM: 2.7, after: 'stare' },
];

/** One figure of a roadside gag; it faces the path and never moves. */
export interface GagSlot {
  readonly id: string;
  /** Its gag's spot, metres along, and its offset from there. */
  readonly atM: number;
  readonly dAlongM: number;
  /** Across the route, metres; positive is right of travel (inland on the Walk). */
  readonly sideM: number;
  readonly act: HerdAct;
}

/** The selfie pair poses with the sea behind them; the sunburn tourist stands inland. */
export const GAG_SLOTS: readonly GagSlot[] = [
  { id: 'selfie-0', atM: SELFIE_AT_M, dAlongM: 0, sideM: -1.9, act: 'selfie' },
  { id: 'selfie-1', atM: SELFIE_AT_M, dAlongM: 0.7, sideM: -1.8, act: 'wave' },
  { id: 'sunburn-0', atM: SUNBURN_AT_M, dAlongM: 0, sideM: 1.9, act: 'idle' },
];

/** A figure to draw this frame. */
export interface HerdFigure {
  readonly id: string;
  x: number;
  z: number;
  /** Heading, radians, 0 looks +z. */
  yaw: number;
  clip: 'idle' | 'walk' | 'wave';
  /** False: hold one idle frame, no skinning per frame. */
  animated: boolean;
  prop: 'paddle' | 'selfie-stick' | null;
}

/** away: not yet there; block, part, open: standing; gone: dropped behind the riders. */
export type HerdPhase = 'away' | 'block' | 'part' | 'open' | 'gone';

/** What changed in a frame. */
export type HerdEvent = 'spawn' | 'bell' | 'timeout' | 'open' | 'gone';

/** The herd's state; mutated by stepHerd. */
export interface HerdState {
  route: WalkRoute;
  phase: HerdPhase;
  /** Seconds the player has spent within HERD.ringM of the front. */
  heldS: number;
  /** Seconds since the herd began to part. */
  partS: number;
  /** What opened it; null while it is closed. */
  openedBy: 'bell' | 'timeout' | null;
}

/** What the herd needs each frame. */
export interface HerdInput {
  /** Forward progress this frame. At speed the bell clears a lane for the rabbit. */
  speedMps?: number;
  /** The player's progress along the route, metres. */
  playerM: number;
  /** The player's distance from the route line, metres; default 0. */
  offsetM?: number;
  /** True on the frame the player rings the bell. */
  bell?: boolean;
}

/** What the game does with the herd this frame. */
export interface HerdOutput {
  /** The herd while it stands, plus the gag figures near their spots. */
  figures: HerdFigure[];
  /** True while the temporary collider (herdBlock) must stand. */
  blocking: boolean;
  /** Progress cap: the herd's front while it blocks, else the route's end. */
  capM: number;
  /** True while the bell can ring: it blocks and the player is within HERD.ringM. */
  canRing: boolean;
  /** The herd's span while it stands open, metres along: the rabbit weaves through it. */
  span: { fromM: number; toM: number } | null;
  /** Keep the ambient crowd out while the herd stands (setCrowdHold); empty otherwise. */
  holds: CrowdHold[];
  events: HerdEvent[];
}

/** The temporary block as a box: centre, half sizes, turn about the vertical (local z along). */
export interface HerdSolid {
  centre: [number, number, number];
  half: [number, number, number];
  yaw: number;
}

/** The herd's front: where it stops the player, metres along. */
export const HERD_FRONT_M = HERD.atM - HERD.depthM / 2;
/** The herd's back, metres along. */
export const HERD_BACK_M = HERD.atM + HERD.depthM / 2;

/** A herd waiting further along the route. */
export function createHerd(route: WalkRoute = WALK_ROUTE): HerdState {
  return { route, phase: 'away', heldS: 0, partS: 0, openedBy: null };
}

/**
 * The block across the path at the herd's front, 6 x 2 x 2 m, on the ground under its middle.
 * Install it as a fixed cuboid through ctx.physics.world, out of the camera's ray groups.
 */
export function herdBlock(
  heightAt: (x: number, z: number) => number,
  route: WalkRoute = WALK_ROUTE,
): HerdSolid {
  const { widthM, depthM, heightM } = HERD.block;
  const alongM = HERD_FRONT_M + depthM / 2;
  const at = routePoint(alongM, route);
  return {
    centre: [at.x, heightAt(at.x, at.z) + heightM / 2, at.z],
    half: [widthM / 2, heightM / 2, depthM / 2],
    yaw: routeHeading(alongM, route),
  };
}

/** Ease in and out over 0 to 1. */
function smooth(t: number): number {
  const u = Math.min(Math.max(t, 0), 1);
  return u * u * (3 - 2 * u);
}

/** Angle from a towards b by the fraction t, the short way round. */
function turnBy(a: number, b: number, t: number): number {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
}

/** Turn an index into a small, steady twist so the herd does not stand in line, radians. */
function twist(i: number): number {
  return (((i * 7) % 5) - 2) * 0.12;
}

/** Where every herd figure stands and what it does in the current phase. */
function herdFigures(s: HerdState): HerdFigure[] {
  return HERD_SLOTS.map((slot, i) => {
    const alongM = HERD.atM + slot.dAlongM;
    const heading = routeHeading(alongM, s.route);
    const side = Math.sign(slot.partM);
    const animated = i < HERD.animated;
    const prop = slot.act === 'guide' ? 'paddle' : slot.act === 'selfie' ? 'selfie-stick' : null;
    // Blocking, the group faces the riders and the guide faces the group.
    const blockYaw = heading + (slot.act === 'guide' ? 0 : Math.PI) + twist(i);
    const walkYaw = heading - (side * Math.PI) / 2;
    const faceYaw = heading + (side * Math.PI) / 2;
    let stepM = 0;
    let yaw = blockYaw;
    let clip: HerdFigure['clip'] = slot.act === 'wave' ? 'wave' : 'idle';
    if (s.phase === 'part' || s.phase === 'open') {
      stepM = slot.partM * smooth(s.partS / HERD.partS);
      if (s.partS < HERD.partS) {
        yaw = turnBy(blockYaw, walkYaw, smooth((s.partS / HERD.partS) * 4));
        if (animated) clip = 'walk';
      } else {
        yaw = turnBy(walkYaw, faceYaw, smooth((s.partS - HERD.partS) / HERD.turnS));
        clip = slot.after === 'wave' ? 'wave' : 'idle';
      }
    }
    const at = routeSide(alongM, slot.sideM + stepM, s.route);
    return { id: slot.id, x: at.x, z: at.z, yaw, clip, animated, prop };
  });
}

/** The gag figures near the player's progress. */
function gagFigures(route: WalkRoute, playerM: number): HerdFigure[] {
  return GAG_SLOTS.filter(
    (slot) => playerM >= slot.atM - HERD.gagBeforeM && playerM <= slot.atM + HERD.gagAfterM,
  ).map((slot) => {
    const alongM = slot.atM + slot.dAlongM;
    const at = routeSide(alongM, slot.sideM, route);
    const yaw = routeHeading(alongM, route) + (Math.sign(slot.sideM) * Math.PI) / 2;
    const prop = slot.act === 'selfie' ? 'selfie-stick' : null;
    const clip = slot.act === 'wave' ? 'wave' : 'idle';
    return { id: slot.id, x: at.x, z: at.z, yaw, clip, animated: true, prop };
  });
}

/** Advance the herd by one frame. */
export function stepHerd(s: HerdState, dt: number, input: HerdInput): HerdOutput {
  const events: HerdEvent[] = [];
  const near = input.playerM >= HERD_FRONT_M - HERD.ringM && (input.offsetM ?? 0) <= HERD.ringM;
  if (s.phase !== 'gone' && input.playerM > HERD.dropM) {
    if (s.phase !== 'away') events.push('gone');
    s.phase = 'gone';
  }
  if (s.phase === 'away' && input.playerM >= HERD.spawnM) {
    s.phase = 'block';
    events.push('spawn');
  }
  if (s.phase === 'block') {
    if (near) s.heldS += dt;
    const rolling = (input.speedMps ?? 0) >= 4 && (input.offsetM ?? 0) <= HERD.ringM;
    const autoRing = rolling && input.playerM >= HERD_FRONT_M - RABBIT_LEAD_M - HERD.ringM;
    if ((input.bell && near) || autoRing) {
      s.phase = 'part';
      s.openedBy = 'bell';
      events.push('bell');
    } else if (s.heldS >= HERD.timeoutS || input.playerM > HERD_BACK_M) {
      // Never a hard block: it opens by itself, also for a player who got round it.
      s.phase = 'part';
      s.openedBy = 'timeout';
      events.push('timeout');
    }
  } else if (s.phase === 'part') {
    s.partS += dt;
    if (s.partS >= HERD.partS + HERD.turnS) {
      s.phase = 'open';
      events.push('open');
    }
  }

  const standing = s.phase === 'block' || s.phase === 'part' || s.phase === 'open';
  const blocking = s.phase === 'block';
  const middle = routePoint(HERD.atM, s.route);
  return {
    figures: [...(standing ? herdFigures(s) : []), ...gagFigures(s.route, input.playerM)],
    blocking,
    capM: blocking ? HERD_FRONT_M : s.route.length,
    canRing: blocking && near,
    span: standing && !blocking ? { fromM: HERD_FRONT_M, toM: HERD_BACK_M } : null,
    holds: standing ? [{ x: middle.x, z: middle.z, radiusM: HERD.holdRadiusM }] : [],
    events,
  };
}
