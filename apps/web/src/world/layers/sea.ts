import {
  BufferAttribute,
  Color,
  Group,
  Mesh,
  SRGBColorSpace,
  TextureLoader,
  type ShaderMaterial,
  type Texture,
  Vector3,
  Vector4,
} from 'three';
import type { Quality } from '../../config';
import type { Layer, WorldContext } from '../context';
import { ringIndex, ringRange } from '../mesh/geometry';
import { planWorldPiers } from '../mesh/piers';
import { createDepthTexture } from './sea/depth';
import { createInlandWater, type InlandWater } from './sea/inland';
import { buildShelter } from './sea/shelter';
import { trackWaterfront } from './sea/waterfront';
import { passengerWakeFor } from './sea/passengerWake';
import { trackQuayLights } from './sea/quayLights';
import {
  createDeepWaterDepth,
  createOceanGeometry,
  OPAQUE_WATER_DEPTH_M,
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

/** Compass sectors around the camera the ocean grid is sorted into. */
export const OCEAN_SECTORS = 24;
/**
 * The ocean is a disc around the camera and never culled as a whole; only the sectors inside
 * the view wedge on the water plane are drawn, OCEAN_WEDGE_MARGIN wider on either side: waves
 * move a vertex up to about 2 m sideways, which is 27 degrees for the nearest water a camera
 * 3 m above the sea can see.
 */
export const OCEAN_WEDGE_MARGIN = (30 * Math.PI) / 180;
/** Below this height above the sea, and looking steeply up or down, the whole disc is drawn. */
export const OCEAN_WEDGE_MIN_HEIGHT_M = 1.5;

/**
 * Sectors of the ocean disc a camera can see: its heading on the water plane (unit dirX,
 * dirZ; flat is the horizontal length of the view direction, dirY its vertical part), the
 * tangent of half its vertical field of view and its aspect. All sectors when the view is
 * too steep for a wedge.
 */
export function oceanSectorsInView(
  dirX: number,
  dirY: number,
  dirZ: number,
  tanHalfFov: number,
  aspect: number,
  sectors = OCEAN_SECTORS,
  margin = OCEAN_WEDGE_MARGIN,
): boolean[] {
  const flat = Math.hypot(dirX, dirZ);
  const level = flat - tanHalfFov * Math.abs(dirY);
  if (level <= 0.25) return new Array<boolean>(sectors).fill(true);
  const half = Math.atan((tanHalfFov * aspect) / level) + margin + Math.PI / sectors;
  if (half >= Math.PI) return new Array<boolean>(sectors).fill(true);
  const heading = Math.atan2(dirZ, dirX);
  return Array.from({ length: sectors }, (_, k) => {
    const centre = ((k + 0.5) / sectors) * Math.PI * 2;
    let off = Math.abs(centre - heading) % (Math.PI * 2);
    if (off > Math.PI) off = Math.PI * 2 - off;
    return off <= half;
  });
}

/** Light state for the water shaders from the shared context. */
export function waterLightState(ctx: WorldContext, out: WaterLightState): WaterLightState {
  out.elapsed = ctx.time.elapsed;
  out.sunDirection.copy(ctx.env.sunDirection);
  out.moonDirection = ctx.env.moonDirection;
  out.moonlight = ctx.env.moonVisibility * (1 - ctx.env.daylight);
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
  let deepWater: Mesh | null = null;
  let oceanOffsets: number[] = [];
  const oceanDir = new Vector3();
  let oceanMaterial: WaterMaterial | null = null;
  let depthMap: Texture | null = null;
  let waterfront: Texture | null = null;
  let updateReflection: ReturnType<typeof trackWaterfront> | null = null;
  let updateQuayLights: ReturnType<typeof trackQuayLights> | null = null;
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
      waterfront = await new TextureLoader().loadAsync(
        ctx.assetBaseUrl + 'models/world/waterfront-reflections.webp',
      ).catch(() => null);
      if (waterfront) waterfront.colorSpace = SRGBColorSpace;
      oceanMaterial = createWaterMaterial({
        mode: 'ocean',
        wake: passengerWakeFor(ctx.scene),
        normalMap: ripples,
        depthMap,
        waterfront,
        quayLights: true,
        depthGrid: new Vector4(ctx.grid.sizeX, ctx.grid.sizeZ, ctx.grid.cols, ctx.grid.rows),
        grid,
      });
      const geometry = createOceanGeometry(grid);
      const index = geometry.getIndex();
      const ring = ringIndex(
        geometry.getAttribute('position').array as Float32Array,
        index ? (index.array as Uint32Array) : new Uint32Array(0),
        OCEAN_SECTORS,
      );
      geometry.setIndex(new BufferAttribute(ring.indices, 1));
      geometry.setDrawRange(0, ring.offsets[OCEAN_SECTORS]);
      oceanOffsets = ring.offsets;
      ocean = new Mesh(geometry, oceanMaterial.material);
      ocean.name = 'ocean';
      ocean.frustumCulled = false;
      ocean.renderOrder = 1;
      ocean.position.y = ctx.data.meta.sea_level_m;
      if (ctx.quality === 'low') {
        deepWater = new Mesh(geometry, createDeepWaterDepth(oceanMaterial.material));
        deepWater.name = 'deep-water-depth';
        deepWater.frustumCulled = false;
        deepWater.renderOrder = 0.4; // After opaque boats and quay walls, before terrain (0.5).
        deepWater.visible = false;
        ocean.add(deepWater);
      }
      root.add(ocean);

      inland = await createInlandWater(ctx, ripples);
      root.add(inland.object);

      light = waterLightState(ctx, {
        elapsed: 0,
        sunDirection: ctx.env.sunDirection.clone(),
        moonDirection: ctx.env.moonDirection,
        moonlight: 0,
        sunColor: new Color(),
        daylight: 1,
        horizonColor: new Color(),
        envMap: null,
      });
      ctx.scene.add(root);
    },
    update(dt: number, ctx: WorldContext): void {
      if (!ocean || !oceanMaterial || !light) return;
      waterLightState(ctx, light);
      ocean.position.x = ctx.camera.position.x;
      ocean.position.z = ctx.camera.position.z;
      if (deepWater) {
        deepWater.visible = ctx.camera.position.y > ocean.position.y &&
          ctx.heightAt(ocean.position.x, ocean.position.z) <= ocean.position.y - OPAQUE_WATER_DEPTH_M;
      }
      ctx.camera.getWorldDirection(oceanDir);
      const low = ctx.camera.position.y - ocean.position.y < OCEAN_WEDGE_MIN_HEIGHT_M;
      const range = low
        ? null
        : ringRange(
            oceanOffsets,
            oceanSectorsInView(
              oceanDir.x,
              oceanDir.y,
              oceanDir.z,
              Math.tan((ctx.camera.fov * Math.PI) / 360),
              ctx.camera.aspect,
            ),
          );
      if (range) ocean.geometry.setDrawRange(range.start, range.count);
      else ocean.geometry.setDrawRange(0, oceanOffsets[OCEAN_SECTORS]);
      oceanMaterial.update(light);
      // Shader warm-up uses dt=0 before the harbour exists. Bind its berth on the first live frame.
      if (waterfront && dt > 0) {
        updateReflection ??= trackWaterfront(ctx.scene, oceanMaterial.material);
        updateReflection(ctx.camera, ocean.position.y);
      }
      if (dt > 0) {
        updateQuayLights ??= trackQuayLights(
          ctx.scene, oceanMaterial.material, ocean.position.y, ctx.heightAt,
          ctx.quality === 'low' ? 3 : undefined,
        );
        updateQuayLights(ctx.camera, ctx.env.daylight, ctx.time.elapsed);
      }
      inland?.update(light, ctx.camera);
    },
    dispose(): void {
      root?.removeFromParent();
      ocean?.geometry.dispose();
      (ocean?.material as ShaderMaterial | undefined)?.dispose();
      (deepWater?.material as ShaderMaterial | undefined)?.dispose();
      deepWater = null;
      depthMap?.dispose();
      waterfront?.dispose();
      inland?.dispose();
      root = null;
      ocean = null;
      oceanMaterial = null;
      depthMap = null;
      waterfront = null;
      updateReflection = null;
      updateQuayLights = null;
      inland = null;
      light = null;
    },
  };
}
