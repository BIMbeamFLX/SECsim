import { Frustum, Group, Matrix4, type Material, type Texture } from 'three';
import { CONFIG } from '../../config';
import { toSeed } from '../../util/random';
import type { Layer, WorldContext } from '../context';
import { createAtlasTexture } from './vegetation/atlas';
import { createTuftField, type TuftField } from './vegetation/grass';
import {
  IMPOSTOR_GRID,
  bakeImpostors,
  createImpostorField,
  type ImpostorAtlas,
  type ImpostorField,
} from './vegetation/impostor';
import { createFoliageMaterial, createFoliageUniforms } from './vegetation/material';
import { occupancyOf } from './vegetation/occupancy';
import { countBySpecies, placePlants } from './vegetation/placement';
import { buildPlantModels, type PlantModel } from './vegetation/plants';
import { Scatter } from './vegetation/scatter';
import { VEGETATION_SETTINGS } from './vegetation/settings';

/** Largest plant radius, used as view test margin, metres. */
const PLANT_MARGIN_M = 14;

/** Billboard chunks span this many world chunks per edge, to save draw calls. */
const IMPOSTOR_CHUNKS = 2;

/** Lowest factor the triangle budget may shrink the detail distances to. */
const LOD_SCALE_MIN = 0.35;

/**
 * Plants of the bay: mapped trees plus scatter by land cover and elevation. Near plants are
 * instanced meshes with per plant level of detail, far ones crossed billboards per chunk, and
 * ground tufts follow the player.
 */
export function createVegetationLayer(): Layer {
  let root: Group | null = null;
  let scatter: Scatter | null = null;
  let field: ImpostorField | null = null;
  let tufts: TuftField | null = null;
  let impostors: ImpostorAtlas | null = null;
  let atlas: Texture | null = null;
  let models: PlantModel[] = [];
  let materials: Material[] = [];
  const uniforms = createFoliageUniforms();
  const frustum = new Frustum();
  const projection = new Matrix4();
  let lodScale = 1;

  return {
    name: 'vegetation',
    async init(ctx: WorldContext): Promise<void> {
      const settings = VEGETATION_SETTINGS[ctx.quality];
      const seed = toSeed(`${CONFIG.world.seed}:vegetation`);
      const occupancy = occupancyOf(ctx.data);
      const plants = placePlants({
        grid: ctx.grid,
        trees: ctx.data.features.trees,
        occupancy,
        density: settings.density,
        maxPlants: settings.maxPlants,
        seed,
      });

      atlas = createAtlasTexture(settings.atlasTilePx, Math.min(ctx.settings.anisotropy, 8));
      models = buildPlantModels();
      impostors = bakeImpostors(ctx.renderer, models, atlas, settings.impostorCellPx);
      const plantMaterial = createFoliageMaterial(atlas, uniforms, 'plant');
      const tuftMaterial = createFoliageMaterial(atlas, uniforms, 'tuft');
      const farMaterial = createFoliageMaterial(
        impostors.texture,
        uniforms,
        'impostor',
        IMPOSTOR_GRID,
      );
      materials = [plantMaterial, tuftMaterial, farMaterial];

      root = new Group();
      root.name = 'vegetation';
      scatter = new Scatter(
        plants,
        models.map((model) => ({
          lods: model.lods,
          nearM: Math.min(settings.nearM, Math.max(22, model.height * 14)),
          farM: settings.midM,
        })),
        plantMaterial,
        {
          name: 'vegetation-plants',
          cellSize: 64,
          capacity: settings.capacity,
          castShadow: ctx.quality !== 'low',
          marginM: PLANT_MARGIN_M,
        },
      );
      field = createImpostorField(
        plants,
        impostors.frames,
        farMaterial,
        settings.impostorCellPx,
        CONFIG.world.chunkSizeM * IMPOSTOR_CHUNKS,
        ctx.settings.lod.farM,
      );
      tufts = createTuftField(
        ctx.grid,
        occupancy,
        tuftMaterial,
        settings.tuftRadiusM,
        settings.tuftSpacingM,
        seed,
      );
      uniforms.uSecFade.value.set(settings.tuftRadiusM * 0.6, settings.tuftRadiusM, 0);
      uniforms.uSecImpostor.value.set(settings.midM, settings.farPerMetre, ctx.settings.lod.farM);
      root.add(scatter.object, field.group.object, tufts.mesh);
      root.userData.plants = plants.count;
      root.userData.species = countBySpecies(plants);
      lodScale = 1;
      ctx.scene.add(root);
    },
    update(_dt: number, ctx: WorldContext): void {
      if (!scatter || !field || !tufts || !root) return;
      const settings = VEGETATION_SETTINGS[ctx.quality];
      uniforms.uSecTime.value = ctx.time.elapsed;
      uniforms.uSecWind.value.set(
        ctx.weather.windDirection.x,
        ctx.weather.windDirection.z,
        0,
        ctx.weather.windSpeedMps / 5,
      );
      uniforms.uSecFocus.value.copy(ctx.focus);
      uniforms.uSecImpostor.value.x = settings.midM * lodScale;

      ctx.camera.updateMatrixWorld();
      projection.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      const near = scatter.update({
        camera: ctx.camera.position,
        frustum,
        focus: ctx.focus,
        shadowRadiusM: Math.min(ctx.settings.shadowRangeM, settings.nearM),
        lodScale,
      });
      const far = field.update(ctx.camera.position, settings.midM * lodScale, settings.farPerMetre);
      tufts.update(ctx.focus.x, ctx.focus.z);

      const total = near + far + tufts.mesh.count * 6;
      if (total > settings.triangleBudget) lodScale = Math.max(LOD_SCALE_MIN, lodScale * 0.94);
      else if (total < settings.triangleBudget * 0.8) lodScale = Math.min(1, lodScale * 1.02);
      root.userData.triangles = total;
      root.userData.lodScale = lodScale;
      root.userData.instances = scatter.instances;
    },
    dispose(): void {
      scatter?.dispose();
      field?.dispose();
      tufts?.dispose();
      for (const model of models) for (const geometry of model.lods) geometry.dispose();
      for (const material of materials) material.dispose();
      impostors?.dispose();
      atlas?.dispose();
      root?.removeFromParent();
      root = null;
      scatter = null;
      field = null;
      tufts = null;
      impostors = null;
      atlas = null;
      models = [];
      materials = [];
    },
  };
}
