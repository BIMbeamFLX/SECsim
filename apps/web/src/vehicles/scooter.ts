/** One scooter in the world: collision body, driving state and the animated object. */
import type RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, type Group, type Object3D } from 'three';
import type { PhysicsWorld } from '../physics/world';
import { restrictToLand } from '../player/shore';
import type { HeightGrid } from '../world/heightfield';
import { SCOOTER } from './config';
import {
  createScooterState,
  maxSteerAngle,
  pivotYawRate,
  stepScooter,
  wheelHeights,
  type ScooterEnv,
  type ScooterInput,
  type ScooterState,
} from './dynamics';
import { SCOOTER_NODES, type ScooterModel } from './model';

/** A scooter instance. */
export interface Scooter {
  /** Root object; origin on the ground between the wheels, +z forward. */
  readonly object: Group;
  /** Where a rider is attached. */
  readonly seat: Object3D;
  readonly collider: RAPIER.Collider;
  /** Current driving state; replaced on every step. */
  state: ScooterState;
  /** True while somebody rides it; a scooter without rider rests on its stand. */
  mounted: boolean;
  /** Drive for dt seconds. Call before physics.step(). */
  drive(dt: number, input: ScooterInput): void;
  /** Put the scooter at rest at (x, z). */
  place(x: number, z: number, heading?: number): void;
  /** Whether the straight line to (x, z) is free of obstacles at seat height. */
  hasClearLine(x: number, z: number): boolean;
  /** Update the object from the state. */
  animate(dt: number): void;
  dispose(): void;
}

/** What createScooter needs from the game. */
export interface ScooterContext {
  physics: PhysicsWorld;
  grid: HeightGrid;
  env: ScooterEnv;
  model: ScooterModel;
  /** Colliders the scooter passes through, e.g. the figure that rides it. */
  ignore: readonly RAPIER.Collider[];
}

/** Create a parked scooter at (x, z). */
export function createScooter(
  context: ScooterContext,
  x: number,
  z: number,
  heading: number,
): Scooter {
  const { physics, grid, env, model } = context;
  const { rapier, world } = physics;
  const cfg = SCOOTER.collision;
  const drive = SCOOTER.drive;
  const centreOffset = cfg.radiusM + cfg.skinM;

  const object = model.instantiate();
  object.rotation.order = 'YXZ';
  const seat = object.getObjectByName(SCOOTER_NODES.seat) ?? object;
  const steerNode = object.getObjectByName(SCOOTER_NODES.steer);
  const frontWheel = object.getObjectByName(SCOOTER_NODES.frontWheel);
  const rearWheel = object.getObjectByName(SCOOTER_NODES.rearWheel);
  const stand = object.getObjectByName(SCOOTER_NODES.stand);
  const steerRotation = new Quaternion();

  const body = world.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased());
  const collider = world.createCollider(rapier.ColliderDesc.ball(cfg.radiusM), body);
  const character = world.createCharacterController(cfg.skinM);
  character.setUp({ x: 0, y: 1, z: 0 });
  character.setApplyImpulsesToDynamicBodies(false);

  const ignored = new Set<number>([
    physics.terrainCollider.handle,
    ...context.ignore.map((other) => other.handle),
  ]);
  const isObstacle = (other: RAPIER.Collider): boolean => !ignored.has(other.handle);

  /** Free distance from (ox, oz) along the unit direction (ux, uz), at most reach. */
  function freeDistance(ox: number, oz: number, ux: number, uz: number, reach: number): number {
    const ray = new rapier.Ray(
      { x: ox, y: scooter.state.y + cfg.probeHeightM, z: oz },
      { x: ux, y: 0, z: uz },
    );
    const hit = world.castRay(
      ray,
      reach,
      true,
      rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      collider,
      undefined,
      isObstacle,
    );
    return hit ? hit.timeOfImpact : reach;
  }

  function syncBody(teleport: boolean): void {
    const { x: px, y: py, z: pz } = scooter.state;
    const translation = { x: px, y: py + centreOffset, z: pz };
    if (teleport) body.setTranslation(translation, true);
    body.setNextKinematicTranslation(translation);
  }

  let frontSpin = 0;
  let rearSpin = 0;
  let shownLean: number = SCOOTER.park.leanRad;
  let shownSteer: number = SCOOTER.park.steerRad;

  const scooter: Scooter = {
    object,
    seat,
    collider,
    state: createScooterState(env, x, z, heading),
    mounted: false,
    drive(dt: number, input: ScooterInput): void {
      if (!(dt > 0)) return;
      const from = scooter.state;
      const next = stepScooter(from, input, dt, env);
      const dx = next.x - from.x;
      const dz = next.z - from.z;
      const wanted = Math.hypot(dx, dz);
      if (wanted > 1e-6) {
        const ux = dx / wanted;
        const uz = dz / wanted;
        let free = wanted;
        for (const side of [-cfg.probeSideM, 0, cfg.probeSideM]) {
          const reach = cfg.noseM + wanted;
          const distance = freeDistance(from.x + uz * side, from.z - ux * side, ux, uz, reach);
          free = Math.min(free, Math.max(distance - cfg.noseM, 0));
        }
        character.computeColliderMovement(
          collider,
          { x: ux * free, y: 0, z: uz * free },
          rapier.QueryFilterFlags.EXCLUDE_SENSORS,
          undefined,
          isObstacle,
        );
        const moved = character.computedMovement();
        const onDeck = (px: number, pz: number): boolean => env.isWalkable(px, pz, from.y);
        const allowed = restrictToLand(grid, from.x, from.z, moved.x, moved.z, onDeck);
        const progress = Math.max(allowed.dx * ux + allowed.dz * uz, 0);
        next.x = from.x + allowed.dx;
        next.z = from.z + allowed.dz;
        if (progress < wanted * cfg.impactRatio) {
          next.speed = Math.sign(next.speed) * Math.min(Math.abs(next.speed), progress / dt);
          if (input.throttle > 0 && next.speed >= 0) {
            next.heading = from.heading - pivotYawRate(next.steer) * Math.min(dt, drive.maxDtS);
          }
        }
        const heights = wheelHeights(env, next.x, next.z, next.heading, from.y);
        next.y = (heights.front + heights.rear) / 2;
      }
      if ([next.x, next.y, next.z].every((value) => Number.isFinite(value))) scooter.state = next;
      else scooter.state = { ...from, speed: 0 };
      syncBody(false);
    },
    place(px: number, pz: number, newHeading?: number): void {
      scooter.state = createScooterState(env, px, pz, newHeading ?? scooter.state.heading);
      const heights = wheelHeights(env, px, pz, scooter.state.heading);
      scooter.state.y = (heights.front + heights.rear) / 2;
      scooter.state.pitch = Math.atan((heights.front - heights.rear) / SCOOTER.wheelbaseM);
      syncBody(true);
    },
    hasClearLine(tx: number, tz: number): boolean {
      const dx = tx - scooter.state.x;
      const dz = tz - scooter.state.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 1e-6) return true;
      const ux = dx / distance;
      const uz = dz / distance;
      return freeDistance(scooter.state.x, scooter.state.z, ux, uz, distance + 0.3) >= distance;
    },
    animate(dt: number): void {
      const state = scooter.state;
      const blend = 1 - Math.exp(-6 * Math.max(dt, 0));
      const turn = state.steer / maxSteerAngle(state.speed);
      const steerTarget = scooter.mounted ? state.steer + turn * 0.12 : SCOOTER.park.steerRad;
      const leanTarget = scooter.mounted ? state.lean : SCOOTER.park.leanRad;
      shownSteer += (steerTarget - shownSteer) * blend;
      shownLean += (leanTarget - shownLean) * blend;
      frontSpin = (frontSpin + (state.speed * dt) / model.frontRadiusM) % (Math.PI * 2);
      rearSpin = (rearSpin + (state.speed * dt) / model.rearRadiusM) % (Math.PI * 2);

      object.position.set(state.x, state.y + SCOOTER.groundClearanceM, state.z);
      object.rotation.set(-state.pitch, state.heading, shownLean);
      steerNode?.quaternion.copy(steerRotation.setFromAxisAngle(model.steerAxis, -shownSteer));
      if (frontWheel) frontWheel.rotation.x = frontSpin;
      if (rearWheel) rearWheel.rotation.x = rearSpin;
      if (stand) stand.visible = !scooter.mounted;
    },
    dispose(): void {
      object.removeFromParent();
      world.removeCharacterController(character);
      world.removeRigidBody(body);
    },
  };
  scooter.place(x, z, heading);
  scooter.animate(0);
  return scooter;
}
