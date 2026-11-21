import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Frustum,
  Matrix4,
  Mesh,
  Sphere,
  Vector3,
} from 'three';
import { batchedTriangles, type MeshBatches } from '../../render/batch';
import { ChunkGroup, chunkKey, type ChunkLevel } from '../chunks';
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
  LOD_TOLERANCE,
  TILE_CELLS,
  adjustLodScale,
  lodMaxDistances,
  lodStrides,
  skirtDepth,
} from './terrain/lod';
import { buildTerrainMaps, type TerrainMaps } from './terrain/maps';
import { createTerrainMaterial, type TerrainMaterial } from './terrain/material';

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
 * Share of the terrain budget the LOD scale aims at: tiles that turn into view overshoot for a
 * few frames before the scale catches up, and the margin keeps that inside the budget.
 */
const BUDGET_TARGET = 0.93;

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
  const frustum = new Frustum();
  const viewProjection = new Matrix4();

  /** Triangles in view, counted exactly as the batch culls and the debug statistics count. */
  function trianglesInView(): number {
    let triangles = 0;
    for (const batch of batches?.batches ?? []) triangles += batchedTriangles(batch, frustum);
    return triangles;
  }

  return {
    name: 'terrain',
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
      budget = settings.layerTriangles.terrain * BUDGET_TARGET;
      lodScale = 1;

      const material = surface.material;
      const strides = lodStrides(settings.terrainStride);
      tiles = new ChunkGroup({ name: 'terrain' });
      for (const rect of terrainTileRects(grid, TILE_CELLS)) {
        const errors = strides.map((stride) => terrainTileError(grid, rect, stride));
        const distances = lodMaxDistances(errors, LOD_TOLERANCE[quality]);
        const skirtM = skirtDepth(errors[errors.length - 1]);
        const levels: ChunkLevel[] = strides.map((stride, index) => {
          const mesh = new Mesh(tileGeometry(grid, rect, stride, skirtM), material);
          mesh.name = `terrain ${rect.col0},${rect.row0} /${stride}`;
          mesh.receiveShadow = true;
          mesh.castShadow = settings.terrainCastsShadow;
          mesh.matrixAutoUpdate = false;
          return { object: mesh, maxDistance: distances[index] };
        });
        const bounds = (levels[0].object as Mesh).geometry.boundingBox ?? undefined;
        tiles.add(chunkKey(rect.col0 / TILE_CELLS, rect.row0 / TILE_CELLS), levels, { bounds });
      }
      tiles.update(ctx.camera.position);
      batches = tiles.batch();
      ctx.scene.add(tiles.object);
    },
    update(_dt: number, ctx: WorldContext): void {
      if (!tiles) return;
      tiles.update(ctx.camera.position);
      viewProjection.multiplyMatrices(
        ctx.camera.projectionMatrix,
        ctx.camera.matrixWorldInverse,
      );
      frustum.setFromProjectionMatrix(viewProjection);
      const next = adjustLodScale(lodScale, trianglesInView(), budget);
      if (next !== lodScale) {
        lodScale = next;
        tiles.setLodScale(lodScale);
      }
    },
    dispose(): void {
      tiles?.dispose();
      surface?.dispose();
      tiles = null;
      batches = null;
      surface = null;
    },
  };
}
