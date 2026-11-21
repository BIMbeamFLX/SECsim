import { Color, Group, Mesh, type ShaderMaterial, type Texture, Vector4 } from 'three';
import type { Quality } from '../../config';
import type { Layer, WorldContext } from '../context';
import { planWorldPiers } from '../mesh/piers';
import { createDepthTexture } from './sea/depth';
import { createInlandWater, type InlandWater } from './sea/inland';
import { buildShelter } from './sea/shelter';
import {
  createOceanGeometry,
  createWaterMaterial,
  type OceanGridOptions,
  type WaterLightState,
  type WaterMaterial,
} from './sea/ocean';

/** Polar grid of the ocean per quality tier. */
export const OCEAN_GRID: Record<Quality, OceanGridOptions> = {
  low: { segments: 64, innerRings: 26, innerSpacingM: 4, outerRings: 20, horizonM: 38000 },
  medium: { segments: 112, innerRings: 60, innerSpacingM: 2.5, outerRings: 28, horizonM: 38000 },
  high: { segments: 176, innerRings: 110, innerSpacingM: 2, outerRings: 40, horizonM: 38000 },
};

const HORIZON_FALLBACK = new Color(0xb9cfe3);

/** Light state for the water shaders from the shared context. */
export function waterLightState(ctx: WorldContext, out: WaterLightState): WaterLightState {
  out.elapsed = ctx.time.elapsed;
  out.sunDirection.copy(ctx.env.sunDirection);
  out.daylight = ctx.env.daylight;
  out.sunColor.copy(ctx.sun.color);
  const fog = ctx.scene.fog;
  out.horizonColor.copy(fog ? fog.color : (ctx.env.horizonColor ?? HORIZON_FALLBACK));
  out.envMap = ctx.env.envMap;
  return out;
}

/** Sea, pools, ponds and streams: everything that is water. */
export function createSeaLayer(): Layer {
  let root: Group | null = null;
  let ocean: Mesh | null = null;
  let oceanMaterial: WaterMaterial | null = null;
  let depthMap: Texture | null = null;
  let inland: InlandWater | null = null;
  let light: WaterLightState | null = null;

  return {
    name: 'sea',
    async init(ctx: WorldContext): Promise<void> {
      root = new Group();
      root.name = 'sea';
      const ripples = ctx.textures.get('water_normal').normalMap;
      const shelter = buildShelter(ctx.grid, planWorldPiers(ctx.data, ctx.grid));
      depthMap = createDepthTexture(ctx.grid, shelter);
      const grid = OCEAN_GRID[ctx.quality];
      oceanMaterial = createWaterMaterial({
        mode: 'ocean',
        normalMap: ripples,
        depthMap,
        depthGrid: new Vector4(ctx.grid.sizeX, ctx.grid.sizeZ, ctx.grid.cols, ctx.grid.rows),
        grid,
      });
      ocean = new Mesh(createOceanGeometry(grid), oceanMaterial.material);
      ocean.name = 'ocean';
      ocean.frustumCulled = false;
      ocean.renderOrder = 1;
      ocean.position.y = ctx.data.meta.sea_level_m;
      root.add(ocean);

      inland = await createInlandWater(ctx, ripples);
      root.add(inland.object);

      light = waterLightState(ctx, {
        elapsed: 0,
        sunDirection: ctx.env.sunDirection.clone(),
        sunColor: new Color(),
        daylight: 1,
        horizonColor: new Color(),
        envMap: null,
      });
      ctx.scene.add(root);
    },
    update(_dt: number, ctx: WorldContext): void {
      if (!ocean || !oceanMaterial || !light) return;
      waterLightState(ctx, light);
      ocean.position.x = ctx.camera.position.x;
      ocean.position.z = ctx.camera.position.z;
      oceanMaterial.update(light);
      inland?.update(light, ctx.camera);
    },
    dispose(): void {
      root?.removeFromParent();
      ocean?.geometry.dispose();
      (ocean?.material as ShaderMaterial | undefined)?.dispose();
      depthMap?.dispose();
      inland?.dispose();
      root = null;
      ocean = null;
      oceanMaterial = null;
      depthMap = null;
      inland = null;
      light = null;
    },
  };
}
