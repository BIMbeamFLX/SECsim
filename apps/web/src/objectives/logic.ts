/**
 * Pure parts of the objective system: the objective chain, timed story beats, ride lines,
 * the door spot on a facade and the spawn view. No three.js, no DOM; tested in node.
 */

/** A point on the ground plane, local metres. */
export interface GroundPoint {
  x: number;
  z: number;
}

/** Where an objective points: a location (its arrival point), an NPC or a named layer spot. */
export type ObjectiveTarget =
  | { kind: 'location'; nr: number }
  | { kind: 'npc'; id: string }
  | { kind: 'spot'; name: string };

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
}

/** One step of a beat: a line, an action, or both, at a time from the start of the beat. */
export interface BeatStep {
  atS: number;
  speaker?: string;
  text?: string;
  /** Name of an action the story runs, e.g. "door-open". */
  action?: string;
  /** Only played if this story flag is set, e.g. "gigi-dropped". */
  ifFlag?: string;
}

/** A short scripted moment, e.g. moving into the flat. */
export interface BeatDef {
  id: string;
  steps: readonly BeatStep[];
  /** Length of the beat, seconds; the chain continues after it. */
  endS: number;
}

/** When a ride line is due: after a travelled distance or inside a distance to the target. */
export type RideTrigger = { afterM: number } | { withinM: number };

/** A line said during an objective, e.g. by Gigi from the trailer. */
export interface RideLine {
  id: string;
  /** Objective during which the line can play. */
  during: string;
  speaker: string;
  text: string;
  trigger: RideTrigger;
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

/** Ride lines of an objective that are due and not played yet, in list order. */
export function dueRideLines(
  lines: readonly RideLine[],
  objectiveId: string,
  played: ReadonlySet<string>,
  progress: { travelledM: number; toTargetM: number },
): RideLine[] {
  return lines.filter((line) => {
    if (line.during !== objectiveId || played.has(line.id)) return false;
    const trigger = line.trigger;
    if ('afterM' in trigger) return progress.travelledM >= trigger.afterM;
    return progress.toTargetM <= trigger.withinM;
  });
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

/** Camera yaw whose forward direction points from `away` through `from` (see camera rig). */
export function viewYawAwayFrom(from: GroundPoint, away: GroundPoint): number {
  return Math.atan2(-(from.x - away.x), -(from.z - away.z));
}

/** Stored objective id if it is known, else null. */
export function parseStoredObjective(text: string | null, ids: readonly string[]): string | null {
  if (text === null) return null;
  const id = text.trim();
  return ids.includes(id) ? id : null;
}
