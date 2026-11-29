import {
  BatchedMesh,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Frustum,
  MathUtils,
  Matrix4,
  Mesh,
  type Object3D,
  type PerspectiveCamera,
  Sphere,
  Vector3,
} from 'three';
import { cutChannel } from '../channel-cut';
import { CONFIG } from '../../config';
import { batchedTriangles, type MeshBatches } from '../../render/batch';
import { drawingHeightPx, steadyViewScale, viewScale } from '../../render/screenLod';
import { simplifierReady, simplifyToError } from '../../render/simplify';
import { runInSlices } from '../../render/slices';
import { type Chunk, ChunkGroup, chunkKey, type ChunkLevel } from '../chunks';
import type { Layer, WorldContext } from '../context';
import type { HeightGrid } from '../heightfield';
import { QUAY } from '../mesh/quay';
import {
  adaptiveTileLevels,
  buildTerrainTileArrays,
  buildTileFromSurface,
  terrainCare,
  terrainTileRects,
  tileCrossesHeight,
  type TerrainCare,
  type TileArrays,
  type TileLevel,
  type TileRect,
} from '../mesh/terrain';
import { worldZones } from '../zones';
import {
  BAY_TILE_CELLS,
  LOD_ERROR_PX,
  LOD_HYSTERESIS,
  LOD_TARGET_ERRORS_M,
  lodMaxDistances,
  lodTolerancePx,
  nextLodScale,
  seamSkirtDepth,
  solveLodScale,
  switchErrorM,
  type LodTile,
} from './terrain/lod';
import { buildTerrainMaps, type TerrainMaps } from './terrain/maps';
import {
  createTerrainMaterial,
  terrainProgramTwin,
  type TerrainMaterial,
} from './terrain/material';

/** A tile at its finest stride without a skirt, and its detail levels. */
interface PlannedTile {
  rect: TileRect;
  base: TileArrays;
  levels: TileLevel[];
}

/** Planned tiles per height grid and stride: they survive setQuality between equal strides. */
const PLANS = new WeakMap<HeightGrid, Map<number, Promise<PlannedTile[]>>>();

/** Cut the grid into tiles and simplify each into its levels, pausing after every tile. */
function* planTilesInSteps(
  grid: HeightGrid,
  stride: number,
  care: TerrainCare,
): Generator<void, PlannedTile[]> {
  const tiles: PlannedTile[] = [];
  // Beaches carry small grounded boats and real stones. Preserve their ground profile across tiers.
  const beachNodes = new Set(grid.beaches?.flatMap(area => area.ring.map(([x,z]) => {
    const c = Math.floor((x+grid.sizeX/2) / grid.cellX / BAY_TILE_CELLS);
    const r = Math.floor((z+grid.sizeZ/2) / grid.cellZ / BAY_TILE_CELLS);
    return chunkKey(c,r);
  })));
  for (const rect of terrainTileRects(grid, BAY_TILE_CELLS)) {
    const beach = beachNodes.has(chunkKey(rect.col0/BAY_TILE_CELLS, rect.row0/BAY_TILE_CELLS));
    // Skipping every second height sample can put the bank in front of a vertical quay.
    // At the waterline, build from the same grid used to place the wall and its collider.
    const shore = stride > 1 && tileCrossesHeight(grid, rect, grid.seaLevel + QUAY.waterlineM);
    const tileStride = beach || shore ? 1 : stride;
    const base = buildTerrainTileArrays(grid, rect, tileStride, 0);
    const levels = adaptiveTileLevels(
      grid,
      rect,
      base,
      tileStride,
      beach ? [0.06, 0.14] : LOD_TARGET_ERRORS_M,
      simplifyToError,
      care,
    );
    tiles.push({ rect, base, levels });
    yield;
  }
  return tiles;
}

/**
 * The tiles of a grid at a stride with their levels: about 1.5 s of work for the bay at
 * stride 1, done once per world in slices between frames.
 */
function plannedTiles(
  grid: HeightGrid,
  stride: number,
  care: () => TerrainCare,
): Promise<PlannedTile[]> {
  let byStride = PLANS.get(grid);
  if (!byStride) {
    byStride = new Map();
    PLANS.set(grid, byStride);
  }
  let plan = byStride.get(stride);
  if (!plan) {
    plan = simplifierReady().then(() => runInSlices(planTilesInSteps(grid, stride, care())));
    byStride.set(stride, plan);
  }
  return plan;
}

function tileGeometry(
  grid: HeightGrid,
  tile: PlannedTile,
  level: number,
  skirtM: number,
): BufferGeometry {
  const { rect } = tile;
  const arrays = buildTileFromSurface(tile.base, tile.levels[level].surface, skirtM);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(arrays.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(arrays.normals, 3));
  geometry.setIndex(new BufferAttribute(arrays.indices, 1));
  cutChannel(geometry, grid.channelCuts);
  const x0 = -grid.sizeX / 2 + rect.col0 * grid.cellX;
  const z0 = -grid.sizeZ / 2 + rect.row0 * grid.cellZ;
  geometry.boundingBox = new Box3(
    new Vector3(x0, arrays.minY - skirtM, z0),
    new Vector3(x0 + rect.cols * grid.cellX, arrays.maxY, z0 + rect.rows * grid.cellZ),
  );
  geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new Sphere());
  return geometry;
}

/**
 * Share of the terrain budget the LOD scale aims at. The solver counts tiles by their bounds
 * and levels exactly as they switch; the margin covers the batch culling each level by its
 * own bounds.
 */
const BUDGET_TARGET = 0.93;
/** Smallest LOD distance scale. */
const MIN_LOD_SCALE = 0.1;
/**
 * The view ahead: the camera frustum widened by this much on each side, radians. The scale
 * the solver allows for it holds while the camera turns within that margin.
 */
const AHEAD_MARGIN_RAD = { horizontal: 0.7, vertical: 0.35 } as const;
/** Steepest half angle of the view ahead, radians. */
const AHEAD_MAX_HALF_RAD = 1.45;

/** One tile with what the LOD solver needs about it. */
interface TileLod extends LodTile {
  chunk: Chunk;
}

const aheadProjection = new Matrix4();
const aheadViewProjection = new Matrix4();

/** Frustum of the camera widened by AHEAD_MARGIN_RAD, for the view ahead. */
function aheadFrustum(camera: PerspectiveCamera, into: Frustum): Frustum {
  const halfV = MathUtils.degToRad(camera.fov) / 2;
  const tanV = Math.tan(halfV);
  const halfH = Math.atan(tanV * camera.aspect);
  const v = Math.tan(Math.min(halfV + AHEAD_MARGIN_RAD.vertical, AHEAD_MAX_HALF_RAD));
  const h = Math.tan(Math.min(halfH + AHEAD_MARGIN_RAD.horizontal, AHEAD_MAX_HALF_RAD));
  const near = camera.near;
  aheadProjection.makePerspective(-h * near, h * near, v * near, -v * near, near, camera.far);
  aheadViewProjection.multiplyMatrices(aheadProjection, camera.matrixWorldInverse);
  return into.setFromProjectionMatrix(aheadViewProjection);
}

/**
 * Opaque layers draw at render order 0, the sea and the backdrop from 1. The terrain comes
 * between them: its fragment shader is the costliest of the frame, and drawn after buildings,
 * roads and plants the depth test rejects the ground they cover before it is shaded. Roads and
 * paving lie on it with a negative polygon offset, so they win either way.
 */
export const TERRAIN_RENDER_ORDER = 0.5;

/** Splat and relief maps per world: they depend on the data only and survive setQuality. */
const MAPS = new WeakMap<object, TerrainMaps>();

function terrainMaps(ctx: WorldContext): TerrainMaps {
  let maps = MAPS.get(ctx.data);
  if (!maps) {
    maps = buildTerrainMaps(ctx.grid, ctx.data.buildings, worldZones(ctx.data.meta.origin));
    MAPS.set(ctx.data, maps);
  }
  return maps;
}

/** Width of the band inside the edge of the bay where the ground turns into the backdrop, m. */
const BAY_BLEND_M = 260;

/**
 * Terrain surface: tiles with distance LOD and skirts, textured by land cover splatting.
 * The finest level of a tile is the regular grid (at stride 1 exactly heightAt() and the
 * collider); the further levels are that grid simplified, with the nodes on edges and cliffs
 * kept, and deviate by at most LOD_ERROR_PX pixels on screen, whatever the viewport and the
 * lens, while the triangle budget holds. All tiles and levels sit in one BatchedMesh: the whole terrain is one draw
 * call per pass.
 */
export function createTerrainLayer(): Layer {
  let tiles: ChunkGroup | null = null;
  let batches: MeshBatches | null = null;
  let surface: TerrainMaterial | null = null;
  let budget = 0;
  let lodScale = 1;
  /** Factor of the view on the level distances, 1 in the reference view. */
  let view = 0;
  let tileLods: TileLod[] = [];
  const frustum = new Frustum();
  const ahead = new Frustum();
  const viewProjection = new Matrix4();
  const previousView = new Matrix4();
  const previousProjection = new Matrix4();
  const previousPosition = new Vector3();
  let settledHeight = 0;
  const inView: TileLod[] = [];
  const inAhead: TileLod[] = [];

  /** Triangles in view, counted exactly as the batch culls and the debug statistics count. */
  function trianglesInView(): number {
    let triangles = 0;
    for (const batch of batches?.batches ?? []) triangles += batchedTriangles(batch, frustum);
    return triangles;
  }

  return {
    name: 'terrain',
    async prepare(ctx: WorldContext): Promise<Object3D[]> {
      // The splat program differs per tier and is the slowest of all to link: link it ahead
      // on a stand-in drawn like the terrain (one batch, shadows as the tier has them).
      const standIn = new BatchedMesh(1, 3, 3, terrainProgramTwin(ctx.quality));
      // One triangle with the attributes of a tile: the program depends on which there are.
      const triangle = new BufferGeometry();
      triangle.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
      triangle.setAttribute('normal', new BufferAttribute(new Float32Array(9), 3));
      triangle.setIndex(new BufferAttribute(new Uint32Array([0, 1, 2]), 1));
      standIn.addInstance(standIn.addGeometry(triangle));
      triangle.dispose();
      standIn.receiveShadow = true;
      standIn.castShadow = ctx.settings.terrainCastsShadow;
      standIn.renderOrder = TERRAIN_RENDER_ORDER;
      return [standIn];
    },
    async init(ctx: WorldContext): Promise<void> {
      const { grid, settings, quality } = ctx;
      const maps = terrainMaps(ctx);
      const anisotropy = Math.min(
        settings.anisotropy,
        ctx.renderer.capabilities.getMaxAnisotropy(),
      );
      surface = createTerrainMaterial(
        grid,
        maps,
        ctx.textures,
        quality,
        settings.textureSize,
        anisotropy,
        BAY_BLEND_M,
      );
      budget = settings.layerTriangles.terrain;
      settledHeight = 0;
      lodScale = 1;
      view = 0;
      tileLods = [];

      const material = surface.material;
      const built = surface;
      const planned = await plannedTiles(grid, settings.terrainStride, () =>
        terrainCare(
          grid,
          ctx.data.roads.filter((road) => !road.bridge && !road.tunnel).map((road) => road.points),
          ctx.data.buildings.map((building) => building.ring),
          CONFIG.physics.foundationM,
        ),
      );
      // Disposed or set up anew while the tiles were planned: this run is void.
      if (surface !== built) return;
      // Tiles outside the view are hidden by their boxes; where the terrain casts shadows,
      // those within the shadow range of the view stay.
      tiles = new ChunkGroup({
        name: 'terrain',
        hysteresis: LOD_HYSTERESIS,
        cullMarginM: settings.terrainCastsShadow ? settings.shadowRangeM : 0,
      });
      const tolerance = lodTolerancePx(LOD_ERROR_PX[quality]);
      let worldErrorM = 0;
      for (const tile of planned) {
        for (const level of tile.levels) worldErrorM = Math.max(worldErrorM, level.errorM);
      }
      for (const tile of planned) {
        const { rect } = tile;
        const errors = tile.levels.map((level) => level.errorM);
        const distances = lodMaxDistances(
          tile.levels.map((level) => switchErrorM(level, LOD_ERROR_PX[quality])),
          tolerance,
        );
        const levels: ChunkLevel[] = tile.levels.map((_, index) => {
          const skirtM = seamSkirtDepth(errors[index], worldErrorM);
          const mesh = new Mesh(tileGeometry(grid, tile, index, skirtM), material);
          mesh.name = `terrain ${rect.col0},${rect.row0} #${index}`;
          mesh.receiveShadow = true;
          mesh.renderOrder = TERRAIN_RENDER_ORDER;
          mesh.castShadow = settings.terrainCastsShadow;
          mesh.matrixAutoUpdate = false;
          return { object: mesh, maxDistance: distances[index] };
        });
        const bounds = (levels[0].object as Mesh).geometry.boundingBox ?? undefined;
        const key = chunkKey(rect.col0 / BAY_TILE_CELLS, rect.row0 / BAY_TILE_CELLS);
        const chunk = tiles.add(key, levels, { bounds });
        tileLods.push({
          chunk,
          active: -1,
          distance: Infinity,
          maxDistances: distances,
          triangles: levels.map(({ object }) => ((object as Mesh).geometry.index?.count ?? 0) / 3),
        });
      }
      tiles.update(ctx.camera.position);
      batches = tiles.batch();
      ctx.scene.add(tiles.object);
    },
    update(_dt: number, ctx: WorldContext): void {
      if (!tiles) return;
      const camera = ctx.camera;
      const height = drawingHeightPx(ctx.renderer, ctx.renderScale);
      if (
        settledHeight === height &&
        previousView.equals(camera.matrixWorldInverse) &&
        previousProjection.equals(camera.projectionMatrix) &&
        previousPosition.equals(camera.position)
      ) return;
      const previousScale = lodScale;
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(viewProjection);
      aheadFrustum(camera, ahead);
      inView.length = 0;
      inAhead.length = 0;
      for (const tile of tileLods) {
        tile.distance = tile.chunk.box.distanceToPoint(camera.position);
        tile.active = tile.chunk.active;
        if (!ahead.intersectsSphere(tile.chunk.sphere)) continue;
        inAhead.push(tile);
        if (frustum.intersectsSphere(tile.chunk.sphere)) inView.push(tile);
      }
      // Solve the scale for this frame before the tiles switch, so a turn never overshoots.
      // The level distances hold the error in pixels: they follow the viewport and the lens.
      view = steadyViewScale(view, viewScale(height, camera.fov));
      const target = budget * BUDGET_TARGET;
      const now = solveLodScale(inView, target, MIN_LOD_SCALE, undefined, undefined, view);
      const later = solveLodScale(inAhead, target, MIN_LOD_SCALE, undefined, undefined, view);
      lodScale = nextLodScale(lodScale, now, later);
      tiles.setLodScale(lodScale);
      tiles.update(camera.position, frustum);
      // The batch culls each level by its own bounds, a little wider than the tile's: should
      // that tip the count over the budget, step down at once.
      for (let step = 0; step < 3 && lodScale > MIN_LOD_SCALE; step += 1) {
        const drawn = trianglesInView();
        if (drawn <= budget) break;
        lodScale = Math.max(lodScale * Math.min(0.9, Math.sqrt(budget / drawn)), MIN_LOD_SCALE);
        tiles.setLodScale(lodScale);
        tiles.update(camera.position, frustum);
      }
      // Hysteresis reads the previous active levels. Reuse only a fixed point of the solver.
      settledHeight = previousScale === lodScale && tileLods.every(t => t.active === t.chunk.active)
        ? height : 0;
      if (settledHeight) {
        previousView.copy(camera.matrixWorldInverse);
        previousProjection.copy(camera.projectionMatrix);
        previousPosition.copy(camera.position);
      }
    },
    dispose(): void {
      tiles?.dispose();
      surface?.dispose();
      tiles = null;
      batches = null;
      surface = null;
      tileLods = [];
    },
  };
}
