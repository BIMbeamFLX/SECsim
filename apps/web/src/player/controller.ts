/**
 * Kinematic character controller on Rapier.
 * Capsule proportions and the walk/sprint ratio follow the Ecctrl setup in PalaceOfCulture,
 * apps/web/src/scene/PalaceScene.tsx, commit c79d7ec (values only, no code taken over).
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../config';
import type { PhysicsWorld } from '../physics/world';
import { heightAt, type HeightGrid } from '../world/heightfield';
import { nearestWalkable, restrictToLand, type BlockedTest } from './shore';

/** Walkable structures over water: where they are and how high their surface lies. */
export interface WalkableStructures {
  contains(x: number, z: number): boolean;
  surfaceAt(x: number, z: number): number | null;
  /** The structure at (x, z): rubble (breakwater, groyne) can lie under the water. */
  planAt(x: number, z: number): { readonly kind: string } | null;
}

/** Desired movement for one frame, in world space. */
export interface MoveIntent {
  /** Direction on the ground plane; length 0 (stand) to 1. */
  x: number;
  z: number;
  sprint: boolean;
}

/** Observable state of the player. Position is the point under the feet. */
export interface PlayerState {
  x: number;
  y: number;
  z: number;
  /** Horizontal speed actually achieved, m/s. */
  speed: number;
  /** Heading of the last movement, radians; 0 looks towards +z, PI / 2 towards +x. */
  heading: number;
  onGround: boolean;
}

/** The walking player: owns its rigid body, collider and character controller. */
export interface PlayerController {
  readonly state: PlayerState;
  readonly collider: RAPIER.Collider;
  /** Move for dt seconds. Call before physics.step(). */
  update(dt: number, intent: MoveIntent): void;
  /**
   * Place the player on the ground at the walkable point nearest to (x, z): on the highest
   * deck there, or with yHint on the surface nearest below that height (physics.groundBelow).
   */
  /** Keep the feet on a moving lift cab. */
  carryTo(x: number, y: number, z: number): void;
  teleport(x: number, z: number, yHint?: number): boolean;
  dispose(): void;
}

const DEG = Math.PI / 180;

/** Create the player on the ground near (x, z); isBlocked excludes spots such as interiors. */
export function createPlayerController(
  physics: PhysicsWorld,
  grid: HeightGrid,
  x: number,
  z: number,
  isBlocked?: BlockedTest,
  piers?: WalkableStructures,
): PlayerController {
  const { rapier, world } = physics;
  const cfg = CONFIG.player;
  const halfHeight = cfg.heightM / 2 - cfg.radiusM;
  const centreOffset = cfg.heightM / 2 + cfg.skinM;

  const body = world.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased());
  const collider = world.createCollider(
    rapier.ColliderDesc.capsule(halfHeight, cfg.radiusM),
    body,
  );
  const character = world.createCharacterController(cfg.skinM);
  character.setUp({ x: 0, y: 1, z: 0 });
  character.setMaxSlopeClimbAngle(cfg.maxSlopeClimbDeg * DEG);
  character.setMinSlopeSlideAngle(cfg.minSlopeSlideDeg * DEG);
  character.enableAutostep(cfg.stepHeightM, cfg.stepMinWidthM, false);
  character.enableSnapToGround(cfg.snapToGroundM);
  character.setApplyImpulsesToDynamicBodies(false);

  const state: PlayerState = { x, y: 0, z, speed: 0, heading: 0, onGround: true };
  /**
   * Whether the pier structure at (px, pz) lies under the water. The outline of a rubble mound
   * is out in the sea and its slope dips below the surface on the way there (the strip along
   * the south-east side of the Funchal harbour quay), so that part is sea, like low ground
   * (CONFIG.shore.rubbleMinHeightM): the shore lock stops the figure before it wades in.
   * Only rubble: on the very outline of a pontoon or jetty the ray down misses the collider,
   * and that edge is still pier.
   */
  const awash = (px: number, pz: number, yHint?: number): boolean => {
    const kind = piers?.planAt(px, pz)?.kind;
    return (
      (kind === 'breakwater' || kind === 'groyne') &&
      physics.groundBelow(px, pz, yHint) < grid.seaLevel + CONFIG.shore.rubbleMinHeightM
    );
  };
  /** Piers, pontoons and bridge decks that carry the figure over water, seen from its feet. */
  const onPier = (px: number, pz: number): boolean =>
    !awash(px, pz, state.y) &&
    ((piers?.contains(px, pz) ?? false) || physics.onStructure(px, pz, state.y));
  /** The same for a teleport: the highest structure, or the one nearest below yHint. */
  const onPierAt =
    (yHint?: number) =>
    (px: number, pz: number): boolean =>
      !awash(px, pz, yHint) &&
      ((piers?.contains(px, pz) ?? false) || physics.onStructure(px, pz, yHint));
  let velocityX = 0;
  let velocityZ = 0;
  let velocityY = 0;

  function place(px: number, pz: number, yHint?: number): void {
    const ground = Math.max(
      physics.groundBelow(px, pz, yHint),
      piers?.surfaceAt(px, pz) ?? -Infinity,
    );
    carry(px, ground, pz);
  }

  function carry(px: number, ground: number, pz: number): void {
    body.setTranslation({ x: px, y: ground + centreOffset, z: pz }, true);
    body.setNextKinematicTranslation({ x: px, y: ground + centreOffset, z: pz });
    state.x = px;
    state.y = ground;
    state.z = pz;
    state.speed = 0;
    state.onGround = true;
    velocityX = 0;
    velocityZ = 0;
    velocityY = 0;
  }

  const controller: PlayerController = {
    state,
    collider,
    update(dt: number, intent: MoveIntent): void {
      if (dt <= 0) return;
      const length = Math.hypot(intent.x, intent.z);
      const targetSpeed = intent.sprint ? cfg.sprintSpeedMps : cfg.walkSpeedMps;
      const scale = length > 1e-6 ? (Math.min(length, 1) * targetSpeed) / length : 0;
      const blend = 1 - Math.exp(-cfg.accelerationRate * dt);
      velocityX += (intent.x * scale - velocityX) * blend;
      velocityZ += (intent.z * scale - velocityZ) * blend;
      velocityY = state.onGround
        ? -cfg.gravityMps2 * dt
        : Math.max(velocityY - cfg.gravityMps2 * dt, -cfg.terminalVelocityMps);

      const from = body.translation();
      const wanted = restrictToLand(grid, from.x, from.z, velocityX * dt, velocityZ * dt, onPier);
      character.computeColliderMovement(
        collider,
        { x: wanted.dx, y: velocityY * dt, z: wanted.dz },
        rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      );
      const moved = character.computedMovement();
      const idle = state.onGround && Math.hypot(wanted.dx, wanted.dz) < 1e-5;
      const allowed = idle
        ? { dx: 0, dz: 0 }
        : restrictToLand(grid, from.x, from.z, moved.x, moved.z, onPier);
      // A slide down a slope that is held back (standing still, or the shore lock at the
      // waterline of a rubble mound) must not go on straight down through the slope.
      const held =
        state.onGround &&
        moved.y < 0 &&
        Math.hypot(moved.x - allowed.dx, moved.z - allowed.dz) > 1e-5;
      let nextX = from.x + allowed.dx;
      let nextZ = from.z + allowed.dz;
      let nextY = from.y + (held ? 0 : moved.y);
      let grounded = character.computedGrounded();

      if (!Number.isFinite(nextX + nextY + nextZ)) {
        nextX = from.x;
        nextY = from.y;
        nextZ = from.z;
      }
      const floor = heightAt(grid, nextX, nextZ) + centreOffset;
      if (nextY < floor) {
        nextY = floor;
        grounded = true;
      }
      if (grounded) velocityY = 0;
      body.setNextKinematicTranslation({ x: nextX, y: nextY, z: nextZ });

      const travelled = Math.hypot(nextX - from.x, nextZ - from.z);
      state.speed = travelled / dt;
      if (travelled > 1e-4) state.heading = Math.atan2(nextX - from.x, nextZ - from.z);
      state.x = nextX;
      state.y = nextY - centreOffset;
      state.z = nextZ;
      state.onGround = grounded;
    },
    carryTo: carry,
    teleport(tx: number, tz: number, yHint?: number): boolean {
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return false;
      const target = nearestWalkable(grid, tx, tz, undefined, isBlocked, onPierAt(yHint));
      if (!target) return false;
      place(target.x, target.z, yHint);
      return true;
    },
    dispose(): void {
      world.removeCharacterController(character);
      world.removeRigidBody(body);
    },
  };

  const start = nearestWalkable(grid, x, z, undefined, isBlocked, onPierAt()) ?? { x, z };
  place(start.x, start.z);
  return controller;
}
