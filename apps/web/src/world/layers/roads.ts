import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  Sphere,
  Vector3,
} from 'three';
import { CONFIG, type Quality } from '../../config';
import { batchMeshes, type MeshBatches } from '../../render/batch';
import { simplifierReady, simplifyToError } from '../../render/simplify';
import { ChunkGroup, type Chunk } from '../chunks';
import type { Layer, WorldContext } from '../context';
import { createFootprintIndex } from '../footprints';
import { worldZones } from '../zones';
import { geometryFromArrays } from '../mesh/geometry';
import type { TileRect } from '../mesh/terrain';
import { MeshBuilder } from './roads/builder';
import { createDrapeGrid, type DrapeGrid } from './roads/drape';
import {
  buildFarRibbons,
  buildLandmarks,
  type FarOptions,
  type FarTile,
} from './roads/far';
import { createRoadMaterials, type RoadMaterials } from './roads/materials';
import { planRoads, type RoadPlan } from './roads/network';
import type { OccupancyTest } from './roads/occupancy';
import { buildStairRamp, buildSteps, createStairBlocker } from './roads/steps';
import { SURFACES, type SurfaceId } from './roads/style';
import { buildTileSurfaces, type SurfaceArrays, type TileSurfaces } from './roads/surface';
import { indexTiles, type RoadTile } from './roads/tiles';
import { BAY_TILE_CELLS } from './terrain/lod';
import { beachTileKeys, terrainTileStride } from './terrain/sampling';
import {
  buildWalls,
  createWallBlocker,
  hasWalls,
  WALL_BUILDING_MARGIN_M,
  type WallBlockers,
} from './roads/walls';

/** Tuning of the roads layer per quality tier. */
const TIERS: Record<Quality, { buildMs: number; maxTiles: number; minorFarM: number }> = {
  low: { buildMs: 5, maxTiles: 70, minorFarM: 900 },
  medium: { buildMs: 7, maxTiles: 180, minorFarM: 1800 },
  high: { buildMs: 9, maxTiles: 600, minorFarM: 3200 },
};

/**
 * A far ribbon drops the cross-sections of a straight, evenly graded stretch: sideways the
 * chord stays within a quarter of a lane, and it never sinks more than 0.3 m under a dropped
 * sample, less than the lift, so the ribbon stays above the ground it was sampled on.
 */
const STRAIGHTEN = { planM: 0.35, overM: 0.6, underM: 0.3, maxRun: 12 } as const;

/** Sampling of the distant ribbons; they float liftM above the ground. */
export const FAR_RIBBONS: Record<Quality, FarOptions> = {
  low: { sampleSpacingM: 16, stripWidthM: 8, liftM: 0.6, straighten: STRAIGHTEN },
  medium: { sampleSpacingM: 10, stripWidthM: 6.5, liftM: 0.5, straighten: STRAIGHTEN },
  high: { sampleSpacingM: 6, stripWidthM: 4, liftM: 0.45, straighten: STRAIGHTEN },
};

/**
 * A mid-range road surface may leave the surface cut along the terrain by this much, metres:
 * a twentieth of a pixel at the 200 m where the mid range starts on medium, and far less than
 * the depth offset that holds the roads above the ground.
 */
export const MID_ERROR_M = 0.12;

interface TileState {
  tile: RoadTile;
  shoreRect?: TileRect;
  chunk: Chunk;
  near: Group;
  mid: Group;
  built: boolean;
  lastSeen: number;
}

interface TileGeometries {
  near: Partial<Record<SurfaceId, BufferGeometry>>;
  /** Base roads of all surfaces in one index buffer, or null if the tile has none. */
  mid: BufferGeometry | null;
}

/**
 * Geometries of one tile. All surfaces share one set of vertex buffers; each surface has its
 * own index buffer for the textured close range, and one more holds the base roads of all
 * surfaces for the single mid-range draw call.
 */
function tileGeometries(surfaces: TileSurfaces): TileGeometries {
  const present = SURFACES.filter((surface) => surfaces[surface]);
  let vertexCount = 0;
  let baseCount = 0;
  for (const surface of present) {
    vertexCount += (surfaces[surface] as SurfaceArrays).positions.length / 3;
    baseCount += (surfaces[surface] as SurfaceArrays).baseIndexCount;
  }
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Int16Array(vertexCount * 3);
  const road = new Int16Array(vertexCount * 4);
  const midIndices = new Uint32Array(baseCount);
  const indexOf: Partial<Record<SurfaceId, Uint32Array>> = {};
  let vertex = 0;
  let midCursor = 0;
  for (const surface of present) {
    const arrays = surfaces[surface] as SurfaceArrays;
    positions.set(arrays.positions, vertex * 3);
    normals.set(arrays.normals, vertex * 3);
    road.set(arrays.road, vertex * 4);
    const indices = new Uint32Array(arrays.indices.length);
    for (let i = 0; i < indices.length; i += 1) indices[i] = arrays.indices[i] + vertex;
    indexOf[surface] = indices;
    midIndices.set(indices.subarray(0, arrays.baseIndexCount), midCursor);
    midCursor += arrays.baseIndexCount;
    vertex += arrays.positions.length / 3;
  }
  const attributes = {
    position: new BufferAttribute(positions, 3),
    normal: new BufferAttribute(normals, 3, true),
    aRoad: new BufferAttribute(road, 4),
  };
  const tileBounds = new Box3();
  const near: Partial<Record<SurfaceId, BufferGeometry>> = {};
  for (const surface of present) {
    const arrays = surfaces[surface] as SurfaceArrays;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', attributes.position);
    geometry.setAttribute('normal', attributes.normal);
    geometry.setAttribute('aRoad', attributes.aRoad);
    geometry.setIndex(new BufferAttribute(indexOf[surface] as Uint32Array, 1));
    // The shared position buffer also contains streets drawn with the other materials.
    geometry.boundingBox = new Box3().setFromArray(arrays.positions);
    geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new Sphere());
    tileBounds.union(geometry.boundingBox);
    near[surface] = geometry;
  }
  // The mid range draws the base roads with a plain tint: pieces cut along the terrain
  // triangles merge again where they stay within MID_ERROR_M of the cut surface.
  const mid = baseCount > 0
    ? midGeometry(positions, normals, road, midIndices, tileBounds.getBoundingSphere(new Sphere()))
    : null;
  return { near, mid };
}

/**
 * Geometry of the mid range: the base roads with their own, welded vertices (pieces cut along
 * the terrain share no vertex otherwise, so nothing could merge) and simplified within
 * MID_ERROR_M. Vertices weld only where position and road data are equal, so two roads that
 * meet keep their seam.
 */
export function midGeometry(
  positions: Float32Array,
  normals: Int16Array,
  road: Int16Array,
  indices: Uint32Array,
  sphere: Sphere,
): BufferGeometry {
  // The table stores one-based welded indices; zero denotes an unused slot. Keep it
  // at most half full even when every referenced vertex has different road data.
  const maxVertices = Math.min(positions.length / 3, indices.length);
  const table = new Uint32Array(2 ** Math.ceil(Math.log2(Math.max(1, 2 * maxVertices))));
  const mask = table.length - 1;
  const welded = new Uint32Array(indices.length);
  const from: number[] = [];
  for (let i = 0; i < indices.length; i += 1) {
    const v = indices[i];
    const p = v * 3, r = v * 4;
    const x = Math.round(positions[p] * 500);
    const y = Math.round(positions[p + 1] * 500);
    const z = Math.round(positions[p + 2] * 500);
    let hash = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
    hash ^= Math.imul((road[r] << 16) | (road[r + 1] & 0xffff), 16777619);
    hash ^= (road[r + 2] << 16) | (road[r + 3] & 0xffff);
    let slot = (hash ^ (hash >>> 16)) & mask;
    while (table[slot]) {
      const other = from[table[slot] - 1];
      const q = other * 3, s = other * 4;
      if (other === v || (Math.round(positions[q] * 500) === x &&
          Math.round(positions[q + 1] * 500) === y && Math.round(positions[q + 2] * 500) === z &&
          road[s] === road[r] && road[s + 1] === road[r + 1] &&
          road[s + 2] === road[r + 2] && road[s + 3] === road[r + 3])) break;
      slot = (slot + 1) & mask;
    }
    if (!table[slot]) {
      from.push(v);
      table[slot] = from.length;
    }
    welded[i] = table[slot] - 1;
  }
  const ownPositions = new Float32Array(from.length * 3);
  const ownNormals = new Int16Array(from.length * 3);
  const ownRoad = new Int16Array(from.length * 4);
  from.forEach((v, id) => {
    for (let axis = 0; axis < 3; axis++) {
      ownPositions[id * 3 + axis] = positions[v * 3 + axis];
      ownNormals[id * 3 + axis] = normals[v * 3 + axis];
    }
    for (let k = 0; k < 4; k++) ownRoad[id * 4 + k] = road[v * 4 + k];
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(ownPositions, 3));
  geometry.setAttribute('normal', new BufferAttribute(ownNormals, 3, true));
  geometry.setAttribute('aRoad', new BufferAttribute(ownRoad, 4));
  geometry.setIndex(new BufferAttribute(simplifyToError(welded, ownPositions, MID_ERROR_M), 1));
  geometry.boundingSphere = sphere;
  return geometry;
}

function disposeGroup(group: Group): void {
  const seen = new Set<BufferGeometry>();
  group.traverse((node) => {
    const geometry = (node as Mesh).geometry as BufferGeometry | undefined;
    if (geometry) seen.add(geometry);
  });
  for (const geometry of seen) geometry.dispose();
  group.clear();
}

/** Road plans and what is derived from them: world data only, so it survives setQuality. */
interface PlannedNetwork {
  plans: RoadPlan[];
  blockers: WallBlockers;
  stairBlocker: OccupancyTest;
  landmarks: FarTile[];
}

const NETWORKS = new WeakMap<object, PlannedNetwork>();

/** Plan the road network once per world; later calls reuse it. */
export function plannedNetwork(ctx: WorldContext): PlannedNetwork {
  const cached = NETWORKS.get(ctx.data);
  if (cached) return cached;
  const { oldTown } = worldZones(ctx.data.meta.origin);
  const plans = planRoads(ctx.data.roads, ctx.heightAt, { oldTown });
  const footprints = createFootprintIndex(ctx.data.buildings);
  const network: PlannedNetwork = {
    plans,
    blockers: {
      onRoad: createWallBlocker(plans),
      inBuilding: (x, z) => footprints.blocks(x, z, WALL_BUILDING_MARGIN_M),
    },
    stairBlocker: createStairBlocker(plans),
    landmarks: buildLandmarks(plans, ctx.heightAt),
  };
  NETWORKS.set(ctx.data, network);
  return network;
}

/**
 * Roads, paths, stairs, bridges and tunnel portals.
 * Close to the camera every surface is cut along the terrain triangles and textured; tiles are
 * built on demand. In the distance simple ribbons of the larger roads remain.
 */
export function createRoadsLayer(): Layer {
  let root: Group | null = null;
  let chunks: ChunkGroup | null = null;
  let materials: RoadMaterials | null = null;
  let drape: DrapeGrid | null = null;
  let plans: RoadPlan[] = [];
  let blockers: WallBlockers = {};
  let stairBlocker: OccupancyTest | undefined;
  let states: TileState[] = [];
  /**
   * Far tiles of all kinds. A tile is a kilometre wide, so it is hidden by its box (grown
   * by marginM for what casts shadows into the view) and not by the sphere around it;
   * farM ends the minor ribbons.
   */
  let farTiles: { mesh: Mesh; box: Box3; shown: boolean; farM: number; marginM: number }[] = [];
  const cullBox = new Box3();
  /** The far ribbons and structures, one batch per group: one draw call each. */
  let farBatches: MeshBatches[] = [];
  let builtCount = 0;
  let frames = 0;
  const frustum = new Frustum();
  const matrix = new Matrix4();
  const closest = new Vector3();

  function buildTile(state: TileState, ctx: WorldContext): void {
    if (!drape || !materials) return;
    const { tile } = state;
    const shoreGrid = state.shoreRect ? createDrapeGrid(ctx.grid, 1, state.shoreRect) : undefined;
    const surfaces = buildTileSurfaces(plans, tile.members, drape, tile.range, ctx.heightAt, shoreGrid);
    const geometries = tileGeometries(surfaces);
    for (const surface of SURFACES) {
      const geometry = geometries.near[surface];
      if (!geometry) continue;
      const near = new Mesh(geometry, materials.surfaces[surface]);
      near.name = `roads-${surface}-${tile.key}`;
      near.receiveShadow = true;
      state.near.add(near);
    }
    if (geometries.mid) {
      const mid = new Mesh(geometries.mid, materials.mid);
      mid.name = `roads-mid-${tile.key}`;
      mid.receiveShadow = true;
      state.mid.add(mid);
    }
    const builder = new MeshBuilder();
    const { xs, zs } = drape;
    const { range } = tile;
    const inside = (x: number, z: number): boolean =>
      x >= xs[range.c0] && x < xs[range.c1] && z >= zs[range.r0] && z < zs[range.r1];
    for (const index of tile.members) {
      const plan = plans[index];
      if (plan.mode === 'steps') buildSteps(plan, ctx.heightAt, builder, inside, stairBlocker);
    }
    if (builder.triangleCount > 0) {
      const steps = new Mesh(geometryFromArrays(builder.toArrays()), materials.steps);
      steps.name = `roads-steps-${tile.key}`;
      steps.receiveShadow = true;
      steps.castShadow = true;
      state.near.add(steps);
    }
    // Mid range: one shaded ramp per flight, so the stairs do not open up as gaps in the slope.
    const ramps = new MeshBuilder();
    for (const index of tile.members) {
      const plan = plans[index];
      if (plan.mode === 'steps') buildStairRamp(plan, ctx.heightAt, ramps, inside, stairBlocker);
    }
    if (ramps.triangleCount > 0) {
      const steps = new Mesh(geometryFromArrays(ramps.toArrays()), materials.steps);
      steps.name = `roads-steps-mid-${tile.key}`;
      steps.receiveShadow = true;
      state.mid.add(steps);
    }
    const wallBuilder = new MeshBuilder();
    for (const index of tile.members) {
      const plan = plans[index];
      if (hasWalls(plan)) buildWalls(plan, ctx.heightAt, wallBuilder, blockers, inside);
    }
    if (wallBuilder.triangleCount > 0) {
      const walls = new Mesh(geometryFromArrays(wallBuilder.toArrays()), materials.walls);
      walls.name = `roads-walls-${tile.key}`;
      walls.receiveShadow = true;
      walls.castShadow = true;
      state.near.add(walls);
    }
    state.built = true;
    builtCount += 1;
  }

  function releaseTiles(limit: number): void {
    if (builtCount <= limit) return;
    const idle = states
      .filter((s) => s.built && s.chunk.active < 0)
      .sort((a, b) => a.lastSeen - b.lastSeen);
    for (const state of idle) {
      if (builtCount <= limit) break;
      disposeGroup(state.near);
      disposeGroup(state.mid);
      state.built = false;
      builtCount -= 1;
    }
  }

  /** Static far tiles of one kind, merged into one batch after the boxes are taken. */
  function addFarTiles(
    tiles: FarTile[],
    name: string,
    shadows: boolean,
  ): { mesh: Mesh; box: Box3 }[] {
    if (!root || !materials) return [];
    const group = new Group();
    group.name = name;
    root.add(group);
    const meshes = tiles.map((tile) => {
      const material = shadows ? materials?.structure : materials?.far;
      const mesh = new Mesh(geometryFromArrays(tile.arrays), material);
      mesh.name = `${name}-${tile.key}`;
      mesh.receiveShadow = true;
      mesh.castShadow = shadows;
      group.add(mesh);
      mesh.geometry.computeBoundingBox();
      return { mesh, box: mesh.geometry.boundingBox?.clone() ?? new Box3() };
    });
    const batches = batchMeshes(
      meshes.map(({ mesh }) => mesh),
      group,
      name,
    );
    for (const mesh of batches.batched) mesh.geometry.dispose();
    farBatches.push(batches);
    return meshes;
  }

  /** Show or hide a far tile, batched or not. */
  function showFar(mesh: Mesh, visible: boolean): void {
    for (const batches of farBatches) if (batches.setVisible(mesh, visible)) return;
    mesh.visible = visible;
  }

  return {
    name: 'roads',
    async init(ctx: WorldContext): Promise<void> {
      const { settings } = ctx;
      await simplifierReady();
      const grid = createDrapeGrid(ctx.grid, settings.terrainStride);
      drape = grid;
      const network = plannedNetwork(ctx);
      plans = network.plans;
      materials = createRoadMaterials(ctx.textures, ctx.quality);
      blockers = network.blockers;
      stairBlocker = network.stairBlocker;
      materials.farStart.value = settings.lod.midM;

      root = new Group();
      root.name = 'roads';
      const tiles = new ChunkGroup({ name: 'roads-tiles', cullMarginM: 4 });
      chunks = tiles;
      root.add(tiles.object);
      const stride = settings.terrainStride;
      const beaches = beachTileKeys(ctx.grid);
      const tileCells = stride > 1 ? BAY_TILE_CELLS / stride
        : Math.max(1, Math.round(CONFIG.world.chunkSizeM / grid.stepX));
      states = indexTiles(plans, grid, tileCells).map((tile) => {
        const near = new Group();
        const mid = new Group();
        const { range } = tile;
        let shoreRect: TileRect | undefined;
        if (stride > 1) {
          const col0 = range.c0 * stride, row0 = range.r0 * stride;
          const rect = { col0, row0, cols: Math.min(range.c1 * stride, ctx.grid.cols - 1) - col0,
            rows: Math.min(range.r1 * stride, ctx.grid.rows - 1) - row0 };
          if (terrainTileStride(ctx.grid, rect, stride, beaches.has(tile.key)) === 1) {
            shoreRect = rect;
            for (let row = row0; row <= row0 + rect.rows; row++) {
              for (let col = col0; col <= col0 + rect.cols; col++) {
                const y = ctx.grid.heights[row * ctx.grid.cols + col];
                tile.minY = Math.min(tile.minY, y);
                tile.maxY = Math.max(tile.maxY, y);
              }
            }
          }
        }
        const bounds = new Box3(
          new Vector3(grid.xs[range.c0], tile.minY - 3, grid.zs[range.r0]),
          new Vector3(grid.xs[range.c1], tile.maxY + 3, grid.zs[range.r1]),
        );
        const chunk = tiles.add(
          tile.key,
          [
            { object: near, maxDistance: settings.lod.nearM },
            { object: mid, maxDistance: settings.lod.midM },
          ],
          { bounds },
        );
        return { tile, shoreRect, chunk, near, mid, built: false, lastSeen: 0 };
      });

      const far = FAR_RIBBONS[ctx.quality];
      const minorFarM = TIERS[ctx.quality].minorFarM;
      farTiles = [
        ...addFarTiles(
          buildFarRibbons(plans, 'major', ctx.heightAt, materials.colours, far),
          'roads-far-major',
          false,
        ).map((entry) => ({ ...entry, shown: true, farM: Infinity, marginM: 0 })),
        ...addFarTiles(
          buildFarRibbons(plans, 'minor', ctx.heightAt, materials.colours, far),
          'roads-far-minor',
          false,
        ).map((entry) => ({ ...entry, shown: true, farM: minorFarM, marginM: 0 })),
        ...addFarTiles(network.landmarks, 'roads-structures', true).map((entry) => ({
          ...entry,
          shown: true,
          farM: Infinity,
          marginM: settings.shadowRangeM,
        })),
      ];
      ctx.scene.add(root);
    },
    update(_dt: number, ctx: WorldContext): void {
      if (!chunks) return;
      const tier = TIERS[ctx.quality];
      const camera = ctx.camera;
      camera.updateMatrixWorld();
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(matrix);
      chunks.update(camera.position, frustum);
      for (const entry of farTiles) {
        let shown = frustum.intersectsBox(cullBox.copy(entry.box).expandByScalar(entry.marginM));
        if (shown && entry.farM < Infinity) {
          entry.box.clampPoint(camera.position, closest);
          shown = closest.distanceTo(camera.position) < entry.farM;
        }
        if (shown !== entry.shown) showFar(entry.mesh, shown);
        entry.shown = shown;
      }

      const waiting: TileState[] = [];
      for (const state of states) {
        if (state.chunk.active < 0) continue;
        state.lastSeen = ctx.time.elapsed;
        if (!state.built) waiting.push(state);
      }
      if (waiting.length > 0) {
        waiting.sort((a, b) => a.chunk.distance - b.chunk.distance);
        frames += 1;
        const budget = frames < 4 ? 250 : tier.buildMs;
        const start = performance.now();
        for (const state of waiting) {
          buildTile(state, ctx);
          if (performance.now() - start > budget) break;
        }
        releaseTiles(tier.maxTiles);
      }
    },
    dispose(): void {
      chunks?.dispose();
      for (const batches of farBatches) batches.dispose();
      farBatches = [];
      if (root) {
        root.traverse((node) => (node as Mesh).geometry?.dispose());
        root.removeFromParent();
      }
      materials?.dispose();
      root = null;
      chunks = null;
      materials = null;
      drape = null;
      plans = [];
      blockers = {};
      stairBlocker = undefined;
      states = [];
      farTiles = [];
      builtCount = 0;
      frames = 0;
    },
  };
}
