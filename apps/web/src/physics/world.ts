import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../config';
import type { Building, Road } from '../world/format';
import { heightAt, type HeightGrid } from '../world/heightfield';
import { createFootprintIndex } from '../world/footprints';
import { POST_GROUP_BIT } from '../world/layers/props/posts';
import { buildBridgeColliders } from '../world/layers/roads/bridges';
import { buildStairRamps } from '../world/layers/roads/steps';
import { buildWallColliders, WALL_BUILDING_MARGIN_M } from '../world/layers/roads/walls';
import { buildWallTiles } from '../world/mesh/buildings';
import type { PierCollider } from '../world/mesh/piers';

/** Result of a ray query against the static world. */
export interface RayHit {
  /** Distance along the (normalised) ray direction, metres. */
  distance: number;
}

/** How far above the height hint a surface may lie and still count as ground, metres. */
export const GROUND_REACH_M = 1.5;
/** A surface this far above the terrain is a structure, not the ground itself, metres. */
const STRUCTURE_LIFT_M = 0.05;
/** Groups of the camera ray: it hits everything but thin lamp posts. */
const CAMERA_RAY_GROUPS = (0xffff << 16) | (0xffff & ~POST_GROUP_BIT);
/** Ray start above the terrain when groundBelow gets no height hint, metres. */
const GROUND_CEILING_M = 1000;

/** Options of PhysicsWorld.groundBelow. */
export interface GroundQuery {
  /** Highest a surface may lie above the hint, metres; default GROUND_REACH_M. */
  reachM?: number;
  /** Whether staircase ramps count as ground; default true. */
  stairs?: boolean;
}

/** Rapier world with the static terrain and building colliders. */
export interface PhysicsWorld {
  rapier: typeof RAPIER;
  world: RAPIER.World;
  terrainCollider: RAPIER.Collider;
  buildingColliders: RAPIER.Collider[];
  /** Decks, pontoons and rubble mounds; identical to the meshes of the harbour layer. */
  pierColliders: RAPIER.Collider[];
  /** Bridge decks, parapets and piers; identical to the meshes of the roads layer. */
  bridgeColliders: RAPIER.Collider[];
  /** One ramp per staircase through the tread centres of the drawn steps. */
  stairColliders: RAPIER.Collider[];
  /** Retaining walls and parapets along graded roads; identical to the roads layer. */
  wallColliders: RAPIER.Collider[];
  /** Install a streamed walkable surface and return its unload callback. */
  addWalkable(desc: RAPIER.ColliderDesc): () => void;
  /** Advance the simulation by dt seconds. */
  step(dt: number): void;
  /** Sweep a camera ray or ball (radius in metres); direction must be normalised. */
  castRay(
    origin: { x: number; y: number; z: number },
    direction: { x: number; y: number; z: number },
    maxDistance: number,
    exclude?: RAPIER.Collider,
    radius?: number,
  ): RayHit | null;
  /**
   * Whether the static world (terrain, buildings, decks, bridges, walls) blocks the straight
   * line between two points. Figures, vehicles and lamp posts never block. The line stops
   * marginM before its end, so the surface a label stands on does not count.
   */
  sightBlocked(
    from: { x: number; y: number; z: number },
    to: { x: number; y: number; z: number },
    marginM?: number,
  ): boolean;
  /**
   * Height of the walkable ground at (x, z): the terrain, or a bridge deck, pier, pontoon or
   * staircase above it. With yHint only surfaces up to yHint + reachM count, so a figure
   * under a bridge stays on the road below; without it the highest surface wins.
   */
  groundBelow(x: number, z: number, yHint?: number, query?: GroundQuery): number;
  /**
   * Whether groundBelow finds a deck, pier or staircase above the terrain at (x, z): such
   * spots can be stood on although the ground below is water.
   */
  onStructure(x: number, z: number, yHint?: number, query?: GroundQuery): boolean;
  /**
   * Whether something the scooter would hit overlaps a ball of radiusM at (x, y, z): props
   * (street furniture, parked vehicles, stalls), walls and buildings. The ground the scooter
   * rides on (terrain, decks, stairs), sensors and moving bodies never count. For the
   * navigation's check of the scooter's route.
   */
  blockedAt(x: number, y: number, z: number, radiusM: number): boolean;
  /** Release all WASM resources. */
  dispose(): void;
}

let rapierReady: Promise<void> | null = null;

/** Initialise the Rapier WASM module once. */
export function initRapier(): Promise<void> {
  rapierReady ??= RAPIER.init();
  return rapierReady;
}

/**
 * Reorder row-major node heights (row 0 = north) into the column-major matrix Rapier expects:
 * element [col * rows + row], rows running along +z and columns along +x.
 */
export function toRapierHeights(grid: HeightGrid): Float32Array {
  const out = new Float32Array(grid.cols * grid.rows);
  for (let col = 0; col < grid.cols; col += 1) {
    for (let row = 0; row < grid.rows; row += 1) {
      out[col * grid.rows + row] = grid.heights[row * grid.cols + col];
    }
  }
  return out;
}

/** Collider descriptor for the terrain; Rapier scales the unit heightfield by the full extent. */
export function terrainColliderDesc(grid: HeightGrid): RAPIER.ColliderDesc {
  return RAPIER.ColliderDesc.heightfield(grid.rows - 1, grid.cols - 1, toRapierHeights(grid), {
    x: grid.sizeX,
    y: 1,
    z: grid.sizeZ,
  });
}

/** Create the physics world. initRapier() must have resolved before. */
export function createPhysicsWorld(
  grid: HeightGrid,
  buildings: readonly Building[],
  piers: readonly PierCollider[] = [],
  roads: readonly Road[] = [],
  river?: { ground: HeightGrid; surfaces: { vertices: Float32Array; indices: Uint32Array }[] } | null,
  scenery: {vertices: Float32Array; indices: Uint32Array}[] = [],
): PhysicsWorld {
  const world = new RAPIER.World({ x: 0, y: -CONFIG.player.gravityMps2, z: 0 });
  const terrainCollider = world.createCollider(terrainColliderDesc(river?.ground ?? grid));

  const tiles = buildWallTiles(
    buildings,
    (x, z) => heightAt(grid, x, z),
    CONFIG.physics.foundationM,
    CONFIG.physics.buildingTileM,
  );
  const buildingColliders = tiles.map((tile) =>
    world.createCollider(RAPIER.ColliderDesc.trimesh(tile.vertices, tile.indices)),
  );
  const trimesh = (mesh: { vertices: Float32Array; indices: Uint32Array }): RAPIER.Collider =>
    world.createCollider(RAPIER.ColliderDesc.trimesh(mesh.vertices, mesh.indices));
  const pierColliders = piers.map(trimesh);
  const groundAt = (x: number, z: number): number => heightAt(grid, x, z);
  const bridgeColliders = buildBridgeColliders(roads, groundAt).map(trimesh);
  const stairColliders = buildStairRamps(roads, groundAt).map(trimesh);
  const footprints = createFootprintIndex(buildings);
  const inBuilding = (x: number, z: number): boolean =>
    footprints.blocks(x, z, WALL_BUILDING_MARGIN_M);
  const wallColliders = buildWallColliders(roads, groundAt, inBuilding).map(trimesh);
  const riverColliders = [...(river?.surfaces ?? []), ...scenery].map(trimesh);
  world.step();
  const decks = new Set<number>([...pierColliders, ...bridgeColliders, ...riverColliders].map((c) => c.handle));
  const steps = new Set<number>(stairColliders.map((c) => c.handle));
  const groundFlags =
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS |
    RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC |
    RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC;
  const anyGround = (c: RAPIER.Collider): boolean => decks.has(c.handle) || steps.has(c.handle);
  const solids = new Set<number>(
    [terrainCollider, ...buildingColliders, ...wallColliders].map((c) => c.handle),
  );
  for (const handle of decks) solids.add(handle);
  const solid = (c: RAPIER.Collider): boolean => solids.has(c.handle);
  const deckGround = (c: RAPIER.Collider): boolean => decks.has(c.handle);
  const rideable = new Set<number>([terrainCollider.handle, ...decks, ...steps]);
  const isBlocker = (c: RAPIER.Collider): boolean => !rideable.has(c.handle);
  const probeBalls = new Map<number, RAPIER.Ball>();
  const noTurn = { x: 0, y: 0, z: 0, w: 1 };
  const cameraBall = new RAPIER.Ball(1);

  const physics: PhysicsWorld = {
    rapier: RAPIER,
    world,
    terrainCollider,
    buildingColliders,
    pierColliders,
    bridgeColliders,
    stairColliders,
    wallColliders,
    addWalkable(desc) {
      const collider = world.createCollider(desc);
      const handle = collider.handle;
      decks.add(handle);
      solids.add(handle);
      rideable.add(handle);
      return () => {
        decks.delete(handle);
        solids.delete(handle);
        rideable.delete(handle);
        world.removeCollider(collider, false);
      };
    },
    step(dt: number): void {
      world.timestep = dt;
      if (world.softBodies.len() > 0) {
        world.step();
      } else {
        // World.step also reconciles every JS collider wrapper for pieces created by tears.
        // With rigid bodies alone the engine cannot generate pieces during the step.
        world.physicsPipeline.step(
          world.gravity, world.integrationParameters, world.islands, world.broadPhase,
          world.narrowPhase, world.bodies, world.colliders, world.softBodies,
          world.impulseJoints, world.multibodyJoints, world.ccdSolver,
        );
      }
    },
    castRay(origin, direction, maxDistance, exclude, radius = 0): RayHit | null {
      if (radius > 0) {
        cameraBall.radius = radius;
        const hit = world.castShape(origin, noTurn, direction, cameraBall, 0, maxDistance,
          true, groundFlags, CAMERA_RAY_GROUPS, exclude);
        return hit ? { distance: hit.time_of_impact } : null;
      }
      const ray = new RAPIER.Ray(origin, direction);
      const hit = world.castRay(ray, maxDistance, true, undefined, CAMERA_RAY_GROUPS, exclude);
      return hit ? { distance: hit.timeOfImpact } : null;
    },
    sightBlocked(from, to, marginM = 0): boolean {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dz = to.z - from.z;
      const length = Math.hypot(dx, dy, dz);
      const reach = length - marginM;
      if (!(reach > 0)) return false;
      const ray = new RAPIER.Ray(from, { x: dx / length, y: dy / length, z: dz / length });
      return (
        world.castRay(ray, reach, true, undefined, undefined, undefined, undefined, solid) !== null
      );
    },
    blockedAt(x: number, y: number, z: number, radiusM: number): boolean {
      let ball = probeBalls.get(radiusM);
      if (!ball) {
        ball = new RAPIER.Ball(radiusM);
        probeBalls.set(radiusM, ball);
      }
      return world.intersectionWithShape({ x, y, z }, noTurn, ball, groundFlags, undefined,
        undefined, undefined, isBlocker) !== null;
    },
    groundBelow(x: number, z: number, yHint?: number, query: GroundQuery = {}): number {
      const terrain = heightAt(river?.ground ?? grid, x, z);
      const top =
        yHint === undefined || !Number.isFinite(yHint)
          ? terrain + GROUND_CEILING_M
          : yHint + (query.reachM ?? GROUND_REACH_M);
      if (!(top > terrain)) return terrain;
      const hit = world.castRay(
        new RAPIER.Ray({ x, y: top, z }, { x: 0, y: -1, z: 0 }),
        top - terrain,
        true,
        groundFlags,
        undefined,
        undefined,
        undefined,
        query.stairs === false ? deckGround : anyGround,
      );
      return hit ? Math.max(terrain, top - hit.timeOfImpact) : terrain;
    },
    onStructure(x: number, z: number, yHint?: number, query?: GroundQuery): boolean {
      return physics.groundBelow(x, z, yHint, query) > heightAt(grid, x, z) + STRUCTURE_LIFT_M;
    },
    dispose(): void {
      world.free();
    },
  };
  return physics;
}
