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
import { batchedTriangles, type MeshBatches } from '../../render/batch';
import { type Chunk, ChunkGroup, chunkKey, type ChunkLevel } from '../chunks';
import type { Layer, WorldContext } from '../context';
import type { HeightGrid } from '../heightfield';
import {
  buildTerrainTileArrays,
  terrainTileError,
  terrainTileRects,
  type TileRect,
} from '../mesh/terrain';
import { worldZones } from '../zones';
import {
  LOD_HYSTERESIS,
  LOD_TOLERANCE,
  TILE_CELLS,
  lodMaxDistances,
  lodStrides,
  nextLodScale,
  skirtDepth,
  solveLodScale,
  type LodTile,
} from './terrain/lod';
import { buildTerrainMaps, type TerrainMaps } from './terrain/maps';
import {
  createTerrainMaterial,
  terrainProgramTwin,
  type TerrainMaterial,
} from './terrain/material';

function tileGeometry(
  grid: HeightGrid,
  rect: TileRect,
  stride: number,
  skirtM: number,
): BufferGeometry {
  const arrays = buildTerrainTileArrays(grid, rect, stride, skirtM);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(arrays.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(arrays.normals, 3));
  geometry.setIndex(new BufferAttribute(arrays.indices, 1));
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
 * Stride 1 tiles are exactly heightAt() and the collider; coarser tiles deviate by at most
 * LOD_TOLERANCE times their distance while the triangle budget holds. All tiles and levels sit
 * in one BatchedMesh: the whole terrain is one draw call per pass.
 */
export function createTerrainLayer(): Layer {
  let tiles: ChunkGroup | null = null;
  let batches: MeshBatches | null = null;
  let surface: TerrainMaterial | null = null;
  let budget = 0;
  let lodScale = 1;
  let tileLods: TileLod[] = [];
  const frustum = new Frustum();
  const ahead = new Frustum();
  const viewProjection = new Matrix4();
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
      lodScale = 1;
      tileLods = [];

      const material = surface.material;
      const strides = lodStrides(settings.terrainStride);
      tiles = new ChunkGroup({ name: 'terrain', hysteresis: LOD_HYSTERESIS });
      for (const rect of terrainTileRects(grid, TILE_CELLS)) {
        const errors = strides.map((stride) => terrainTileError(grid, rect, stride));
        const distances = lodMaxDistances(errors, LOD_TOLERANCE[quality]);
        const skirtM = skirtDepth(errors[errors.length - 1]);
        const levels: ChunkLevel[] = strides.map((stride, index) => {
          const mesh = new Mesh(tileGeometry(grid, rect, stride, skirtM), material);
          mesh.name = `terrain ${rect.col0},${rect.row0} /${stride}`;
          mesh.receiveShadow = true;
          mesh.renderOrder = TERRAIN_RENDER_ORDER;
          mesh.castShadow = settings.terrainCastsShadow;
          mesh.matrixAutoUpdate = false;
          return { object: mesh, maxDistance: distances[index] };
        });
        const bounds = (levels[0].object as Mesh).geometry.boundingBox ?? undefined;
        const chunk = tiles.add(chunkKey(rect.col0 / TILE_CELLS, rect.row0 / TILE_CELLS), levels, {
          bounds,
        });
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
      const target = budget * BUDGET_TARGET;
      const now = solveLodScale(inView, target, MIN_LOD_SCALE);
      const later = solveLodScale(inAhead, target, MIN_LOD_SCALE);
      lodScale = nextLodScale(lodScale, now, later);
      tiles.setLodScale(lodScale);
      tiles.update(camera.position);
      // The batch culls each level by its own bounds, a little wider than the tile's: should
      // that tip the count over the budget, step down at once.
      for (let step = 0; step < 3 && lodScale > MIN_LOD_SCALE; step += 1) {
        const drawn = trianglesInView();
        if (drawn <= budget) break;
        lodScale = Math.max(lodScale * Math.min(0.9, Math.sqrt(budget / drawn)), MIN_LOD_SCALE);
        tiles.setLodScale(lodScale);
        tiles.update(camera.position);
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
