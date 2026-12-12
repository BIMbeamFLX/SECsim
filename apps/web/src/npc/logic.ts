import { wrapAngle } from '../player/avatar/locomotion';
import type { CharacterTint, DepthFix } from '../player/avatar/model';

/** One non-player character, as data. Angles in radians; 0 looks towards +z, PI / 2 to +x. */
export interface NpcDef {
  id: string;
  /** Display name on the name tag. */
  name: string;
  /**
   * Model file, a path below the asset base (e.g. `models/gigi.glb`); empty while the actor has
   * none: it then stands as its cutout (npc/castIllustration.ts) and nothing loads.
   */
  model: string;
  /** Recolouring of the model, e.g. for a stand-in that reuses another figure's file. */
  tint?: CharacterTint;
  /** Mesh corrections the model file needs, as for the player figure. */
  depthFixes?: readonly DepthFix[];
  /** Body height, metres; default CONFIG.player.heightM. */
  heightM?: number;
  /** A body without legs floats this high above the ground and bobs by NPC.bobM, metres. */
  hoverM?: number;
  /** Turn of the model about its own up axis, for a file whose front is not found by its feet. */
  modelYawRad?: number;
  /** Stand at the arrival point of this location number ... */
  placeNr?: number;
  /** ... or at local coordinates, metres. */
  x?: number;
  z?: number;
  /** Shift from that point, metres, e.g. to keep the player's arrival spot free. */
  offsetX?: number;
  offsetZ?: number;
  /** Direction the figure looks when nobody is near. */
  facing: number;
  /** Lines shown one after the other when talked to. */
  lines: readonly string[];
}

/** A point on the ground plane. */
export interface GroundPoint {
  x: number;
  z: number;
}

/** Distances that drive NPC behaviour, metres. */
export interface NpcRanges {
  /** The figure turns to the player inside this radius. */
  noticeM: number;
  /** Talking is possible inside this radius. */
  talkM: number;
  /** The name tag is fully visible inside nameNearM and gone beyond nameFarM. */
  nameNearM: number;
  nameFarM: number;
}

/**
 * Where an NPC stands: the arrival point of its location (the same one teleport uses) or its
 * own coordinates, shifted by the offset and moved to the nearest free ground. Null if the
 * location is unknown or no free ground exists.
 */
export function resolveNpcPosition(
  def: NpcDef,
  arrivalOf: (placeNr: number) => GroundPoint | null,
  nearestFree: (x: number, z: number) => GroundPoint | null,
): GroundPoint | null {
  let base: GroundPoint | null = null;
  if (def.placeNr !== undefined) base = arrivalOf(def.placeNr);
  else if (def.x !== undefined && def.z !== undefined) base = { x: def.x, z: def.z };
  if (!base || !Number.isFinite(base.x) || !Number.isFinite(base.z)) return null;
  return nearestFree(base.x + (def.offsetX ?? 0), base.z + (def.offsetZ ?? 0));
}

/** Yaw that looks from one ground point to another; 0 looks towards +z. */
export function yawTowards(from: GroundPoint, to: GroundPoint): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/** Yaw an NPC wants to look at: the player inside the notice radius, else its own facing. */
export function lookTarget(
  facing: number,
  npc: GroundPoint,
  player: GroundPoint,
  noticeM: number,
): number {
  const distance = Math.hypot(player.x - npc.x, player.z - npc.z);
  return distance < noticeM && distance > 1e-3 ? yawTowards(npc, player) : facing;
}

/** Head turn that covers what the body has not turned yet, limited to maxRad either way. */
export function headYawFor(bodyYaw: number, targetYaw: number, maxRad: number): number {
  return Math.min(Math.max(wrapAngle(targetYaw - bodyYaw), -maxRad), maxRad);
}

/** Opacity of the name tag for a distance: 1 near, fading to 0 at the far limit. */
export function nameOpacity(distance: number, nearM: number, farM: number): number {
  if (distance <= nearM) return 1;
  if (distance >= farM) return 0;
  return (farM - distance) / (farM - nearM);
}

/** Steps through the lines of an NPC. */
export interface Dialog {
  /** Next line; null after the last one closes the bubble, then it starts over. */
  next(): string | null;
  /** Forget the position, e.g. when the player walks away. */
  reset(): void;
  /** Line currently shown, or null. */
  readonly current: string | null;
}

/** Create a dialog over the given lines. */
export function createDialog(lines: readonly string[]): Dialog {
  let index = -1;
  return {
    next(): string | null {
      index = index + 1 >= lines.length ? -1 : index + 1;
      return index < 0 ? null : lines[index];
    },
    reset(): void {
      index = -1;
    },
    get current(): string | null {
      return index < 0 ? null : lines[index];
    },
  };
}
