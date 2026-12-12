/**
 * The cohort on kicks in the world (TECH-WALK sections 4 and 7): each rider of walk/riders.ts
 * rides a rental kick through the NPC system's ride, on the ground under its slot, leaning into
 * the turns. Each kick is one draw (createKickRiderModel). Only the two riders nearest the
 * player cast a shadow, figure and kick. They mount where they stand: the slots pull them onto the route. stop takes every
 * rider off that still rides; one another part placed since (moveTo, sit) is that part's.
 */
import type { Mesh, Object3D } from 'three';
import type { RidePose } from '../../npc/system';
import { KICK } from '../../vehicles/config';
import { createKickRiderModel, KICK_RIDER_MESH } from '../../vehicles/kick';
import { createRiders, type Rider, type RidersState } from '../../walk/riders';
import { routeLocate, routePoint, routeSide, WALK_ROUTE, type WalkRoute } from '../../walk/route';

/** Riders that cast a shadow at most: the nearest to the player. */
export const RIDER_SHADOWS = 2;
/** A figure mounts where it stands within this distance of its slot; else on the slot, metres. */
export const MOUNT_NEAR_M = 12;

/** The NPC control the riders need; the game's NpcSystem fits it. */
export interface RiderNpcs {
  list(): readonly { id: string; x: number; z: number; visible: boolean }[];
  ride(id: string, vehicle: Object3D, pose: RidePose): boolean;
  dismount(id: string): boolean;
}

/** Ground height at a point, near a height hint (decks and stairs count), metres. */
export type GroundAt = (x: number, z: number, yHint?: number) => number;

/** The riders in the world. */
export interface RiderView {
  /** True while riders are out. */
  readonly active: boolean;
  /**
   * Mount the riders where they stand by the gate: their slots start at their place beside the
   * route, so the smoothing of walk/riders.ts glides them into file. A figure farther than
   * MOUNT_NEAR_M from its slot (a jump into the ride) starts on it. Returns the riders' state.
   */
  start(playerM: number): RidersState;
  /** Put the riders of this frame on their kicks; the player decides who casts a shadow. */
  show(riders: readonly Rider[], player: { x: number; z: number }): void;
  /** Take off every rider that still rides; returns their ids. */
  stop(): string[];
  dispose(): void;
}

/** A rider's kick: its object, its one mesh and its last ground height. */
interface Kick {
  object: Object3D;
  mesh: Mesh | null;
  y: number;
}

/** Signed distance of a point to the right of the route at alongM, metres. */
export function sideOf(
  x: number,
  z: number,
  alongM: number,
  route: WalkRoute = WALK_ROUTE,
): number {
  const at = routePoint(alongM, route);
  const right = routeSide(alongM, 1, route);
  return (x - at.x) * (right.x - at.x) + (z - at.z) * (right.z - at.z);
}

/** Ids of the riders that cast a shadow: the nearest RIDER_SHADOWS to the player. */
export function shadowCasters(
  riders: readonly Pick<Rider, 'id' | 'x' | 'z'>[],
  player: { x: number; z: number },
): Set<string> {
  const away = (rider: Pick<Rider, 'x' | 'z'>): number =>
    Math.hypot(rider.x - player.x, rider.z - player.z);
  const near = [...riders].sort((a, b) => away(a) - away(b));
  return new Set(near.slice(0, RIDER_SHADOWS).map((rider) => rider.id));
}

/** The riders of the Walk on kicks, through an NPC system. */
export function createRiderView(
  npcs: RiderNpcs,
  groundAt: GroundAt,
  route: WalkRoute = WALK_ROUTE,
): RiderView {
  const model = createKickRiderModel();
  /** The kick under each rider, made on the first mount, and its last ground height. */
  const kicks = new Map<string, Kick>();
  let riding = new Set<string>();

  function kickOf(id: string, x: number, z: number): Kick {
    let kick = kicks.get(id);
    if (!kick) {
      const object = model.instantiate();
      object.name = `walk:kick-${id}`;
      const mesh = (object.getObjectByName(KICK_RIDER_MESH) as Mesh | undefined) ?? null;
      kick = { object, mesh, y: groundAt(x, z) };
      kicks.set(id, kick);
    }
    return kick;
  }

  return {
    get active(): boolean {
      return riding.size > 0;
    },
    start(playerM: number): RidersState {
      const state = createRiders({ route, playerM });
      const now = new Map(npcs.list().map((npc) => [npc.id, npc]));
      for (const rider of state.riders) {
        const npc = now.get(rider.id);
        if (!npc?.visible || Math.hypot(npc.x - rider.x, npc.z - rider.z) > MOUNT_NEAR_M) continue;
        // Where it stands now, as a place along and beside the route.
        const fix = routeLocate(npc.x, npc.z, route, 0, Math.min(playerM + 40, route.length));
        rider.alongM = fix.alongM;
        rider.sideM = sideOf(npc.x, npc.z, fix.alongM, route);
        rider.x = npc.x;
        rider.z = npc.z;
        kickOf(rider.id, npc.x, npc.z).y = groundAt(npc.x, npc.z);
      }
      return state;
    },
    show(riders: readonly Rider[], player: { x: number; z: number }): void {
      const casting = shadowCasters(riders, player);
      const now = new Set<string>();
      for (const rider of riders) {
        const kick = kickOf(rider.id, rider.x, rider.z);
        kick.y = groundAt(rider.x, rider.z, kick.y);
        const pose: RidePose = {
          x: rider.x,
          y: kick.y,
          z: rider.z,
          yaw: rider.yaw,
          lean: rider.lean,
          bodyRad: KICK.stance.leanRad,
          shadow: casting.has(rider.id),
        };
        if (!npcs.ride(rider.id, kick.object, pose)) continue;
        now.add(rider.id);
        if (kick.mesh) kick.mesh.castShadow = pose.shadow === true;
      }
      riding = now;
    },
    stop(): string[] {
      const off = [...riding].filter((id) => npcs.dismount(id));
      riding = new Set();
      return off;
    },
    dispose(): void {
      for (const id of riding) npcs.dismount(id);
      riding = new Set();
      for (const kick of kicks.values()) kick.object.removeFromParent();
      kicks.clear();
      model.dispose();
    },
  };
}
