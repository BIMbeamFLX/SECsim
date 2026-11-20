import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../config';
import type { Building, Road } from '../world/format';
import { heightAt, type HeightGrid } from '../world/heightfield';
import { createFootprintIndex } from '../world/footprints';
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
  /** Advance the simulation by dt seconds. */
  step(dt: number): void;
  /** Cast a ray; direction must be normalised. */
  castRay(
    origin: { x: number; y: number; z: number },
    direction: { x: number; y: number; z: number },
    maxDistance: number,
    exclude?: RAPIER.Collider,
  ): RayHit | null;
  /** Height of the first collider surface below (x, z), or null. */
  groundBelow(x: number, z: number, fromY?: number): number | null;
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
): PhysicsWorld {
  const world = new RAPIER.World({ x: 0, y: -CONFIG.player.gravityMps2, z: 0 });
  const terrainCollider = world.createCollider(terrainColliderDesc(grid));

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
  world.step();

  const physics: PhysicsWorld = {
    rapier: RAPIER,
    world,
    terrainCollider,
    buildingColliders,
    pierColliders,
    bridgeColliders,
    stairColliders,
    wallColliders,
    step(dt: number): void {
      world.timestep = dt;
      world.step();
    },
    castRay(origin, direction, maxDistance, exclude): RayHit | null {
      const ray = new RAPIER.Ray(origin, direction);
      const hit = world.castRay(ray, maxDistance, true, undefined, undefined, exclude);
      return hit ? { distance: hit.timeOfImpact } : null;
    },
    groundBelow(x: number, z: number, fromY = 5000): number | null {
      const hit = physics.castRay({ x, y: fromY, z }, { x: 0, y: -1, z: 0 }, fromY + 1000);
      return hit ? fromY - hit.distance : null;
    },
    dispose(): void {
      world.free();
    },
  };
  return physics;
}
