import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  type InstancedMesh,
  type DataTexture,
  type MeshLambertMaterial,
} from 'three';
import type { Quality } from '../../config';
import type { Layer, WorldContext } from '../context';
import { worldBaseUrl } from '../load';
import { buildApron } from './backdrop/apron';
import { cloudCover, placePuffs, type CloudParams } from './backdrop/cloudfield';
import { createCloudBank, createPuffAtlas, type CloudBank } from './backdrop/clouds';
import {
  createHouses,
  HOUSE_RING_M,
  HOUSE_STRIDE,
  HOUSE_TRIANGLES,
  placeHouses,
  placeTownHouses,
} from './backdrop/houses';
import {
  loadBackdrop,
  sharesOrigin,
  type BackdropGrid,
  type TownGrid,
} from './backdrop/format';
import {
  createBackdropMaterial,
  createBackdropUniforms,
  createReliefTexture,
  createTownTexture,
  type BackdropUniforms,
} from './backdrop/material';
import { buildReliefPixels } from './backdrop/relief';
import { prepareSurface, type Bay } from './backdrop/surface';
import { buildTiles, planTiles } from './backdrop/tiles';
import { litWindowShare } from './buildings';

/**
 * Per-tier counts of the backdrop: houses, cloud puffs and the puff atlas size. Its triangle
 * budget (island, apron and houses together) is CONFIG.quality[tier].layerTriangles.backdrop.
 */
export const BACKDROP_TIERS: Record<Quality, { houses: number; puffs: number; atlas: number }> = {
  low: { houses: 1100, puffs: 220, atlas: 256 },
  medium: { houses: 5200, puffs: 520, atlas: 512 },
  high: { houses: 11000, puffs: 900, atlas: 512 },
};

/** Height band of the cloud bank above sea level, metres. */
const CLOUD_BAND_M = { base: 900, top: 1380 } as const;
/** Share of the sun and sky light the cloud bank reflects. */
const CLOUD_ALBEDO = { sun: 0.95 / Math.PI, sky: 0.62 } as const;
/** How much the cloud bank whitens the ground inside it, 0..1. */
const MIST_STRENGTH = 0.6;
const NIGHT_GLOW = new Color(0.012, 0.014, 0.022);
/** Drawn after the sky dome, which does not write depth. */
const RENDER_ORDER = { island: 1, clouds: 2 } as const;

function geometryOf(positions: Float32Array, indices: Uint16Array | Uint32Array): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  // The material shades from the relief map; these normals serve passes that override it.
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

/** Coordinates of the detailed terrain's vertices along one axis for a node stride. */
export function terrainEdge(nodes: number, cell: number, size: number, stride: number): number[] {
  const edge: number[] = [];
  for (let i = 0; i < nodes - 1; i += stride) edge.push(-size / 2 + i * cell);
  edge.push(size / 2);
  return edge;
}

/**
 * Distant scenery: the rest of the island around the bay and the cloud bank on its slopes.
 * Land only and without collision; needs backdrop.json from tools/bake/backdrop.py.
 */
export function createBackdropLayer(): Layer {
  let root: Group | null = null;
  let scene: WorldContext['scene'] | null = null;
  let material: MeshLambertMaterial | null = null;
  let uniforms: BackdropUniforms | null = null;
  let relief: DataTexture | null = null;
  let townMap: DataTexture | null = null;
  let atlas: DataTexture | null = null;
  let clouds: CloudBank | null = null;
  let suburb: InstancedMesh[] = [];
  const sunLight = new Color();
  const skyLight = new Color();
  const mistLight = new Color();

  function addIsland(
    ctx: WorldContext,
    grid: BackdropGrid,
    town: TownGrid | null,
    bay: Bay,
    group: Group,
  ): void {
    if (!material || !uniforms) return;
    const budget = BACKDROP_TIERS[ctx.quality];
    const triangles = ctx.settings.layerTriangles.backdrop;
    const stride = ctx.settings.terrainStride;
    const apron = buildApron(
      grid,
      bay,
      terrainEdge(ctx.grid.cols, ctx.grid.cellX, ctx.grid.sizeX, stride),
      terrainEdge(ctx.grid.rows, ctx.grid.cellZ, ctx.grid.sizeZ, stride),
    );
    const surface = prepareSurface(grid, bay);
    const rng = ctx.rng('backdrop:houses');
    let houses: Float32Array;
    if (town) {
      const placed = placeTownHouses(town, grid, bay, rng.int(0x7fffffff), budget.houses);
      houses = placed.houses;
      const reach = Math.max(placed.reachM, HOUSE_RING_M.full);
      uniforms.uBdBay.value.set(bay.halfX, bay.halfZ, reach * 0.8, reach);
    } else {
      houses = placeHouses(grid, bay, rng, budget.houses);
    }
    const spent = apron.indices.length / 3 + (houses.length / HOUSE_STRIDE) * HOUSE_TRIANGLES;
    const plan = planTiles(grid, surface, bay, triangles - spent);
    const parts = [
      ...buildTiles(grid, surface, plan).map((tile) => ({
        name: `backdrop-tile-${tile.tx}-${tile.tz}`,
        geometry: geometryOf(tile.positions, tile.indices),
      })),
      { name: 'backdrop-apron', geometry: geometryOf(apron.positions, apron.indices) },
    ];
    for (const part of parts) {
      const mesh = new Mesh(part.geometry, material);
      mesh.name = part.name;
      mesh.renderOrder = RENDER_ORDER.island;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    suburb = createHouses(houses, uniforms.uBdLit);
    for (const mesh of suburb) {
      mesh.renderOrder = RENDER_ORDER.island;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
  }

  function applyLight(ctx: WorldContext): void {
    if (!uniforms) return;
    uniforms.uBdLit.value = litWindowShare(ctx.time.hours, ctx.env.daylight);
    const haze = ctx.scene.fog ? ctx.scene.fog.color : ctx.env.horizonColor;
    sunLight.copy(ctx.sun.color).multiplyScalar(ctx.sun.intensity * CLOUD_ALBEDO.sun);
    skyLight.copy(haze).multiplyScalar(CLOUD_ALBEDO.sky).add(NIGHT_GLOW);
    mistLight.copy(sunLight).multiplyScalar(0.5);
    uniforms.uBdCloudColor.value.copy(skyLight).multiplyScalar(0.9).add(mistLight);
    if (!clouds) return;
    clouds.uniforms.uSunDir.value.copy(ctx.env.sunDirection);
    clouds.uniforms.uSunLight.value.copy(sunLight);
    clouds.uniforms.uSkyLight.value.copy(skyLight);
    clouds.uniforms.uTime.value = ctx.time.elapsed;
    clouds.sort(ctx.camera.position);
  }

  return {
    name: 'backdrop',
    async init(ctx: WorldContext): Promise<void> {
      const base = worldBaseUrl(window.location.search, ctx.assetBaseUrl);
      const loaded = await loadBackdrop(base);
      if (!loaded || !sharesOrigin(loaded.meta, ctx.data.meta.origin)) {
        console.warn('backdrop: no backdrop.json for this world, distant scenery is off');
        return;
      }
      const { grid, town } = loaded;
      const budget = BACKDROP_TIERS[ctx.quality];
      const bay: Bay = {
        halfX: ctx.grid.sizeX / 2,
        halfZ: ctx.grid.sizeZ / 2,
        heightAt: ctx.heightAt,
      };
      const cloudParams: CloudParams = {
        baseM: CLOUD_BAND_M.base,
        topM: CLOUD_BAND_M.top,
        cover: ctx.weather.cloudCover,
        wind: ctx.weather.windDirection,
        seed: ctx.rng('backdrop:cloud-field').int(1 << 30),
      };

      relief = createReliefTexture(
        buildReliefPixels(grid, (x, z) => cloudCover(grid, x, z, cloudParams)),
        grid,
      );
      townMap = createTownTexture(town);
      uniforms = createBackdropUniforms(relief, grid, townMap, town);
      uniforms.uBdBay.value.set(bay.halfX, bay.halfZ, HOUSE_RING_M.full, HOUSE_RING_M.end);
      uniforms.uBdCloud.value.set(cloudParams.baseM, cloudParams.topM, MIST_STRENGTH, 0);
      material = createBackdropMaterial(uniforms);

      root = new Group();
      root.name = 'backdrop';
      addIsland(ctx, grid, town, bay, root);

      const puffs = placePuffs(grid, bay, cloudParams, ctx.rng('backdrop:puffs'), budget.puffs);
      if (puffs.length > 0) {
        atlas = createPuffAtlas(budget.atlas, 'backdrop:puff-atlas');
        clouds = createCloudBank(puffs, atlas);
        clouds.uniforms.uWind.value.set(
          ctx.weather.windDirection.x,
          ctx.weather.windDirection.z,
        );
        clouds.mesh.renderOrder = RENDER_ORDER.clouds;
        root.add(clouds.mesh);
      }
      scene = ctx.scene;
      scene.add(root);
      applyLight(ctx);
    },
    update(_dt: number, ctx: WorldContext): void {
      applyLight(ctx);
    },
    dispose(): void {
      if (root) {
        scene?.remove(root);
        for (const child of root.children) {
          if (child instanceof Mesh && child !== clouds?.mesh) child.geometry.dispose();
        }
      }
      for (const mesh of suburb) {
        (mesh.material as MeshLambertMaterial).dispose();
        mesh.dispose();
      }
      suburb = [];
      clouds?.dispose();
      material?.dispose();
      relief?.dispose();
      townMap?.dispose();
      atlas?.dispose();
      root = null;
      clouds = null;
      material = null;
      uniforms = null;
      relief = null;
      townMap = null;
      atlas = null;
    },
  };
}
