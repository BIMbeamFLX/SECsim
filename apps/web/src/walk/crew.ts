/**
 * The Walk's crew at the Lido gate (W1-DEMO-SPEC rule 5 and 6.1, "Order and release"): when the
 * rental starts, WALK_CREW stands at its spots by the row, turned to the gate; once a step the
 * Walk does not own starts, each figure goes back to where it stood before, as it was. Like
 * kickoff/stage.ts it releases only figures still shown at the spot it gave them: one another
 * part has moved or hidden since stays with that part. The riders (world/walk/riders.ts) leave
 * their spots on purpose: returnRiders puts them back. Pure: any NPC system of this shape.
 *
 * The kick-off's staging lets go of the cohort when `to-lido` starts, before the Walk's
 * steps, and the hub runs its listener first: so it never moves a figure the Walk has placed.
 */
import { WALK_START } from './route';
import { WALK_CREW, type WalkPoint } from './walk.data';

/** One NPC as the crew reads it; NpcSystem.list() gives these fields and more. */
export interface CrewNpc {
  id: string;
  x: number;
  z: number;
  visible: boolean;
  /** Rest facing, radians, 0 looks +z. */
  facing?: number;
  /** Id of the seat the figure takes, or null. */
  seat?: string | null;
}

/** The NPC control the crew needs; the game's NpcSystem fits it. */
export interface CrewNpcs {
  list(): readonly CrewNpc[];
  moveTo(id: string, x: number, z: number, facing?: number): boolean;
  setHidden(id: string, hidden: boolean): boolean;
}

/** A figure the crew placed: where it ended up, and its state before. */
export interface CrewHold {
  x: number;
  z: number;
  before: CrewNpc;
}

/** A placed figure counts as still held within this distance of its spot, metres. */
const HOLD_M = 0.05;

/** Facing from a point towards another, radians (0 looks +z). */
function towards(from: WalkPoint, to: WalkPoint): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/**
 * Stand the crew at their spots, turned to `face` (the gate), shown. Figures that do not exist
 * or cannot move are skipped. Returns the holds by id, for releaseCrew.
 */
export function stageCrew(
  npcs: CrewNpcs,
  crew: readonly { readonly id: string; readonly at: WalkPoint }[] = WALK_CREW,
  face: WalkPoint = WALK_START,
): Map<string, CrewHold> {
  const holds = new Map<string, CrewHold>();
  const now = new Map(npcs.list().map((npc) => [npc.id, npc]));
  for (const { id, at } of crew) {
    const npc = now.get(id);
    if (!npc || !npcs.moveTo(id, at.x, at.z, towards(at, face))) continue;
    if (!npc.visible) npcs.setHidden(id, false);
    const before = { id, x: npc.x, z: npc.z, visible: npc.visible, facing: npc.facing };
    holds.set(id, { x: at.x, z: at.z, before });
  }
  // Where they stand now: the NPC system may have shifted them to free ground.
  for (const npc of npcs.list()) {
    const hold = holds.get(npc.id);
    if (hold) holds.set(npc.id, { ...hold, x: npc.x, z: npc.z });
  }
  return holds;
}

/**
 * Hold figures as they are now, shown, for a ride that starts without the gate's staging (a jump
 * into the ride): returnRiders puts them back. Figures already held keep their hold.
 */
export function holdAsIs(
  npcs: CrewNpcs,
  ids: readonly string[],
  holds: Map<string, CrewHold>,
): void {
  for (const npc of npcs.list()) {
    if (!ids.includes(npc.id) || holds.has(npc.id)) continue;
    const before = { id: npc.id, x: npc.x, z: npc.z, visible: npc.visible, facing: npc.facing };
    if (!npc.visible) npcs.setHidden(npc.id, false);
    holds.set(npc.id, { x: npc.x, z: npc.z, before });
  }
}

/** True while the figure is shown, standing, at the spot the crew gave it. */
function stillHeld(npc: CrewNpc | undefined, hold: CrewHold): npc is CrewNpc {
  if (!npc || !npc.visible || (npc.seat ?? null) !== null) return false;
  return Math.hypot(npc.x - hold.x, npc.z - hold.z) <= HOLD_M;
}

/**
 * Put back the riders the Walk took off their kicks (world/walk/riders.ts stop): wherever they
 * rode to, each goes back as it was before the crew stood at the gate. Their holds go; returns
 * the ids put back. A rider another part took off first is not in `ids` and keeps its hold for
 * releaseCrew, which leaves a moved figure alone.
 */
export function returnRiders(
  npcs: CrewNpcs,
  holds: Map<string, CrewHold>,
  ids: readonly string[],
): string[] {
  const done: string[] = [];
  for (const id of ids) {
    const hold = holds.get(id);
    if (!hold) continue;
    const { before } = hold;
    npcs.moveTo(id, before.x, before.z, before.facing);
    if (!before.visible) npcs.setHidden(id, true);
    holds.delete(id);
    done.push(id);
  }
  return done;
}

/** Put every figure the crew still holds back as it was; empties holds, returns the ids. */
export function releaseCrew(npcs: CrewNpcs, holds: Map<string, CrewHold>): string[] {
  if (holds.size === 0) return [];
  const now = new Map(npcs.list().map((npc) => [npc.id, npc]));
  const done: string[] = [];
  for (const [id, hold] of holds) {
    if (!stillHeld(now.get(id), hold)) continue;
    const { before } = hold;
    npcs.moveTo(id, before.x, before.z, before.facing);
    if (!before.visible) npcs.setHidden(id, true);
    done.push(id);
  }
  holds.clear();
  return done;
}
