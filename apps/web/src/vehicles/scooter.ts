/** One scooter in the world: collision body, driving state and the animated object. */
import type RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, type Group, type Object3D } from 'three';
import type { PhysicsWorld } from '../physics/world';
import { restrictToLand } from '../player/shore';
import { SUN_CASTER_LAYER } from '../render/shadows';
import type { HeightGrid } from '../world/heightfield';
import { SCOOTER, type VehicleTuning } from './config';
import { wrapAngle } from './trailer';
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
  /** The visible handlebar angle, including the lag between steering and the model. */
  readonly barAngle: number;
  readonly collider: RAPIER.Collider;
  /** Current driving state; replaced on every step. */
  state: ScooterState;
  /** True while somebody rides it; a scooter without rider rests on its stand. */
  mounted: boolean;
  /** Seconds the scooter has been held by an obstacle while driven; 0 when it moves freely. */
  readonly blockedS: number;
  /** Seconds the throttle has been open without the scooter moving (a slope too steep). */
  readonly stalledS: number;
  /** Drive for dt seconds. Call before physics.step(). */
  drive(dt: number, input: ScooterInput): void;
  /** Put the scooter at rest at (x, z). */
  place(x: number, z: number, heading?: number): void;
  /** Take over a state reached in this or the previous step, e.g. when a trailer cannot follow. */
  restore(state: ScooterState): void;
  /** Whether the straight line to (x, z) is free of obstacles at seat height. */
  hasClearLine(x: number, z: number): boolean;
  /** Update the object from the state. */
  animate(dt: number): void;
  dispose(): void;
}

/** Free travel along a direction and the ground-plane normal of what stops it (0, 0 if none). */
interface Contact {
  free: number;
  nx: number;
  nz: number;
  /** Free distance ahead of the left and the right probe, up to CONTACT_LOOK_M. */
  left: number;
  right: number;
}

/** One probe ray: free distance and the ground-plane wall normal. */
type ProbeHit = Pick<Contact, 'free' | 'nx' | 'nz'>;

/** How far the side probes look ahead to tell a thin obstacle from a wall, metres. */
const CONTACT_LOOK_M = 1;

/** What createScooter needs from the game. */
export interface ScooterContext {
  physics: PhysicsWorld;
  grid: HeightGrid;
  env: ScooterEnv;
  model: ScooterModel;
  /** Colliders the scooter passes through, e.g. the figure that rides it. */
  ignore: readonly RAPIER.Collider[];
  /** The kind's numbers; default SCOOTER (KICK for the rental kick). */
  tuning?: VehicleTuning;
}

/** Create a parked scooter at (x, z). */
export function createScooter(
  context: ScooterContext,
  x: number,
  z: number,
  heading: number,
): Scooter {
  const { physics, grid, env, model } = context;
  const tuning = context.tuning ?? SCOOTER;
  const { rapier, world } = physics;
  const cfg = tuning.collision;
  const drive = tuning.drive;
  const centreOffset = cfg.radiusM + cfg.skinM;

  const object = model.instantiate(SUN_CASTER_LAYER);
  object.rotation.order = 'YXZ';
  const seat = object.getObjectByName(SCOOTER_NODES.seat) ?? object;
  const steerNode = object.getObjectByName(SCOOTER_NODES.steer);
  const frontWheel = object.getObjectByName(SCOOTER_NODES.frontWheel);
  const rearWheel = object.getObjectByName(SCOOTER_NODES.rearWheel);
  const stand = object.getObjectByName(SCOOTER_NODES.stand);
  const steerRotation = new Quaternion();
  // Fixed offsets still inherit world motion from the scooter and steering pivots.
  object.traverse(node => {
    if (node === object || node === steerNode || node === frontWheel || node === rearWheel) return;
    node.updateMatrix();
    node.matrixAutoUpdate = false;
  });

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

  /** Free distance from (ox, oz) along (ux, uz), at most reach, plus the wall normal. */
  function probe(ox: number, oz: number, ux: number, uz: number, reach: number): ProbeHit {
    const ray = new rapier.Ray(
      { x: ox, y: scooter.state.y + cfg.probeHeightM, z: oz },
      { x: ux, y: 0, z: uz },
    );
    const hit = world.castRayAndGetNormal(
      ray,
      reach,
      true,
      rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      collider,
      undefined,
      isObstacle,
    );
    if (!hit) return { free: reach, nx: 0, nz: 0 };
    let nx = hit.normal.x;
    let nz = hit.normal.z;
    const length = Math.hypot(nx, nz);
    if (length < 1e-6) return { free: hit.timeOfImpact, nx: 0, nz: 0 };
    nx /= length;
    nz /= length;
    if (nx * ux + nz * uz > 0) {
      nx = -nx;
      nz = -nz;
    }
    return { free: hit.timeOfImpact, nx, nz };
  }

  /**
   * Free travel of the nose (or the tail) from `from` along (ux, uz), at most wanted: the
   * nearest of three parallel probes, with the normal of the wall it meets.
   */
  function sweep(from: ScooterState, ux: number, uz: number, wanted: number): Contact {
    const best: Contact = { free: wanted, nx: 0, nz: 0, left: 0, right: 0 };
    const reach = cfg.noseM + Math.max(wanted, CONTACT_LOOK_M);
    for (const side of [-cfg.probeSideM, 0, cfg.probeSideM]) {
      const hit = probe(from.x + uz * side, from.z - ux * side, ux, uz, reach);
      const ahead = Math.max(hit.free - cfg.noseM, 0);
      if (side > 0) best.left = Math.min(ahead, CONTACT_LOOK_M);
      if (side < 0) best.right = Math.min(ahead, CONTACT_LOOK_M);
      if (Math.min(ahead, wanted) < best.free) {
        best.free = Math.min(ahead, wanted);
        best.nx = hit.nx;
        best.nz = hit.nz;
      }
    }
    return best;
  }

  /** Turn the heading (the tail when reversing) towards the direction (dx, dz), rate-limited. */
  /**
   * Whether a wheel drops further from one step to the next than a kerb plus the grade of
   * the ground under it allows (up to 45 deg): off the edge of a quay cap or a deck.
   */
  function dropsOffEdge(from: ScooterState, next: ScooterState): boolean {
    const before = wheelHeights(env, from.x, from.z, from.heading, from.y, tuning);
    const after = wheelHeights(env, next.x, next.z, next.heading, from.y, tuning);
    const turn = Math.abs(wrapAngle(next.heading - from.heading)) * (tuning.wheelbaseM / 2);
    const allowed = cfg.stepDownM + Math.hypot(next.x - from.x, next.z - from.z) + turn;
    return before.front - after.front > allowed || before.rear - after.rear > allowed;
  }

  function turnTowards(state: ScooterState, dx: number, dz: number, h: number): void {
    const sign = state.speed < 0 ? -1 : 1;
    const turn = wrapAngle(Math.atan2(sign * dx, sign * dz) - state.heading);
    const limit = cfg.glanceTurnRate * h;
    state.heading = wrapAngle(state.heading + Math.min(Math.max(turn, -limit), limit));
  }

  function syncBody(teleport: boolean): void {
    const { x: px, y: py, z: pz } = scooter.state;
    const translation = { x: px, y: py + centreOffset, z: pz };
    if (teleport) body.setTranslation(translation, true);
    body.setNextKinematicTranslation(translation);
  }

  let blockedS = 0;
  let stalledS = 0;
  let frontSpin = 0;
  let rearSpin = 0;
  let shownLean: number = tuning.park.leanRad;
  let shownSteer: number = tuning.park.steerRad;

  const scooter: Scooter = {
    object,
    seat,
    get barAngle() { return shownSteer; },
    collider,
    state: createScooterState(env, x, z, heading),
    mounted: false,
    get blockedS(): number {
      return blockedS;
    },
    get stalledS(): number {
      return stalledS;
    },
    drive(dt: number, input: ScooterInput): void {
      if (!(dt > 0)) return;
      const from = scooter.state;
      const next = stepScooter(from, input, dt, env, tuning);
      const h = Math.min(dt, drive.maxDtS);
      const dx = next.x - from.x;
      const dz = next.z - from.z;
      const wanted = Math.hypot(dx, dz);
      let held = false;
      if (wanted > 1e-6) {
        const ux = dx / wanted;
        const uz = dz / wanted;
        const contact = sweep(from, ux, uz, wanted);
        let mx = ux;
        let mz = uz;
        let travel = contact.free;
        let glancing = false;
        const into = -(ux * contact.nx + uz * contact.nz);
        if (contact.free < wanted * cfg.impactRatio && into > 0 && into < cfg.glanceCos) {
          // Glancing blow: slide along the wall and turn parallel to it instead of sticking.
          const tx = ux + into * contact.nx;
          const tz = uz + into * contact.nz;
          const length = Math.hypot(tx, tz);
          const along = sweep(from, tx / length, tz / length, wanted * length);
          if (along.free > contact.free) {
            mx = tx / length;
            mz = tz / length;
            travel = along.free;
            glancing = true;
          }
          turnTowards(next, tx, tz, h);
        } else if (contact.free < wanted * cfg.impactRatio) {
          // A post or a corner on one side: slip round it, to the side the rider steers to if
          // that side is open, otherwise to the freer side.
          const bias = contact.left - contact.right;
          const steered = input.steer < -0.1 ? 1 : input.steer > 0.1 ? -1 : 0;
          const open = steered > 0 ? contact.left : contact.right;
          const useSteer = steered !== 0 && open > contact.free + cfg.slipMinM;
          const side = useSteer ? steered : Math.sign(bias);
          if (side !== 0 && (steered === side || Math.abs(bias) > cfg.slipMinM)) {
            const sin = Math.sin(cfg.slipAngleRad) * side;
            const cos = Math.cos(cfg.slipAngleRad);
            const sx = ux * cos + uz * sin;
            const sz = uz * cos - ux * sin;
            const around = sweep(from, sx, sz, wanted);
            if (around.free > contact.free) {
              mx = sx;
              mz = sz;
              travel = around.free;
              glancing = true;
            }
            turnTowards(next, sx, sz, h);
          }
        }
        character.computeColliderMovement(
          collider,
          { x: mx * travel, y: 0, z: mz * travel },
          rapier.QueryFilterFlags.EXCLUDE_SENSORS,
          undefined,
          isObstacle,
        );
        const moved = character.computedMovement();
        const onDeck = (px: number, pz: number): boolean => env.isWalkable(px, pz, from.y);
        const allowed = restrictToLand(grid, from.x, from.z, moved.x, moved.z, onDeck);
        const progress = Math.max(allowed.dx * ux + allowed.dz * uz, 0);
        const slid = Math.max(allowed.dx * mx + allowed.dz * mz, 0);
        next.x = from.x + allowed.dx;
        next.z = from.z + allowed.dz;
        if (dropsOffEdge(from, next)) {
          // A wheel would fall off a quay or deck edge: stop at the edge, as at a wall.
          next.x = from.x;
          next.z = from.z;
          allowed.dx = 0;
          allowed.dz = 0;
        }
        if (glancing && slid >= travel * cfg.impactRatio && slid > 1e-4) {
          next.speed = Math.sign(next.speed) * Math.min(Math.abs(next.speed), slid / dt);
        } else if (progress < wanted * cfg.impactRatio) {
          held = true;
          next.speed = Math.sign(next.speed) * Math.min(Math.abs(next.speed), progress / dt);
          // A held scooter pivots on the spot under throttle, forwards or backwards, so
          // steering always turns it out of a corner.
          const pivot = pivotYawRate(next.steer, tuning) * h;
          if (input.throttle > 0 && next.speed >= 0) next.heading = from.heading - pivot;
          else if (input.throttle < 0 && next.speed <= 0) next.heading = from.heading + pivot;
        }
        const heights = wheelHeights(env, next.x, next.z, next.heading, from.y, tuning);
        next.y = (heights.front + heights.rear) / 2;
      }
      if ([next.x, next.y, next.z].every((value) => Number.isFinite(value))) scooter.state = next;
      else scooter.state = { ...from, speed: 0 };
      blockedS = held ? blockedS + dt : 0;
      const stalled = !held && input.throttle !== 0 && Math.abs(scooter.state.speed) < 0.05;
      stalledS = stalled ? stalledS + dt : 0;
      syncBody(false);
    },
    place(px: number, pz: number, newHeading?: number): void {
      blockedS = 0;
      stalledS = 0;
      scooter.state = createScooterState(env, px, pz, newHeading ?? scooter.state.heading);
      const heights = wheelHeights(env, px, pz, scooter.state.heading, undefined, tuning);
      scooter.state.y = (heights.front + heights.rear) / 2;
      scooter.state.pitch = Math.atan((heights.front - heights.rear) / tuning.wheelbaseM);
      syncBody(true);
    },
    restore(state: ScooterState): void {
      scooter.state = { ...state };
      syncBody(false);
    },
    hasClearLine(tx: number, tz: number): boolean {
      const dx = tx - scooter.state.x;
      const dz = tz - scooter.state.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 1e-6) return true;
      const ux = dx / distance;
      const uz = dz / distance;
      return probe(scooter.state.x, scooter.state.z, ux, uz, distance + 0.3).free >= distance;
    },
    animate(dt: number): void {
      const state = scooter.state;
      const blend = 1 - Math.exp(-6 * Math.max(dt, 0));
      const turn = state.steer / maxSteerAngle(state.speed, tuning);
      const steerTarget = scooter.mounted ? state.steer + turn * 0.12 : tuning.park.steerRad;
      const leanTarget = scooter.mounted ? state.lean : tuning.park.leanRad;
      shownSteer += (steerTarget - shownSteer) * blend;
      shownLean += (leanTarget - shownLean) * blend;
      frontSpin = (frontSpin + (state.speed * dt) / model.frontRadiusM) % (Math.PI * 2);
      rearSpin = (rearSpin + (state.speed * dt) / model.rearRadiusM) % (Math.PI * 2);

      object.position.set(state.x, state.y + tuning.groundClearanceM, state.z);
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
