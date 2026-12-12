import {
  Frustum,
  Group,
  Matrix4,
  type BufferGeometry,
  type DataTexture,
  type Material,
  type Texture,
} from 'three';
import { CONFIG } from '../../config';
import { drawingHeightPx, steadyViewScale, viewScale } from '../../render/screenLod';
import { runInSlices } from '../../render/slices';
import { toSeed } from '../../util/random';
import type { Layer, WorldContext } from '../context';
import {
  VEG_DIR,
  loadRealPlants,
  swapRealModels,
  type RealPlant,
} from './vegetation/assets';
import { createAtlasTexture } from './vegetation/atlas';
import { applyRealBark } from './vegetation/bark';
import {
  buildFlowerGeometry,
  buildTuftGeometry,
  createTuftField,
  type TuftField,
} from './vegetation/grass';
import {
  IMPOSTOR_GRID,
  bakeImpostors,
  createImpostorField,
  type ImpostorAtlas,
  type ImpostorField,
} from './vegetation/impostor';
import { createFoliageMaterial, createFoliageUniforms } from './vegetation/material';
import { createBuiltUpSampler, createVergeSampler } from './terrain/maps';
import { clearTreeCrowns } from './vegetation/clearance';
import { occupancyOf } from './vegetation/occupancy';
import {
  countBySpecies,
  placePlants,
  placePlantsInSteps,
  type PlacementInput,
  type PlantSet,
} from './vegetation/placement';
import { buildPlantModels, modelIndex, type PlantModel } from './vegetation/plants';
import { Scatter, type ScatterModel } from './vegetation/scatter';
import { handoverM, VEGETATION_SETTINGS } from './vegetation/settings';

/** Largest plant radius, used as view test margin, metres. */
const PLANT_MARGIN_M = 14;

/** Billboard chunks span this many world chunks per edge, to save draw calls. */
const IMPOSTOR_CHUNKS = 2;

/** Lowest factor the triangle budget may shrink the detail distances to. */
const LOD_SCALE_MIN = 0.35;

/** Real sets drawn as ground cover, large first. */
const FERN_SETS = ['fern_large', 'fern_small'] as const;

/**
 * Scattered and wall plants keep this far from every place point, metres. The flat door the
 * story uses lies up to about 10 m from the flat's point; a wall bougainvillea 9 m from it hid
 * both flatmates in the move-in shot (round 4).
 */
const PLACE_CLEARING_M = 14;

/**
 * Placements per world and tier, so a tier visited or prepared before places nothing again.
 * A placement still running in slices (prepare) is there as its promise.
 */
const PLACEMENTS = new WeakMap<object, Map<string, Promise<PlantSet>>>();

/** Placement input and cache key of a tier. */
function placementOf(ctx: WorldContext): { key: string; input: PlacementInput } {
  const settings = VEGETATION_SETTINGS[ctx.quality];
  const seed = toSeed(`${CONFIG.world.seed}:vegetation`);
  return {
    key: `${settings.density}:${settings.maxPlants}:${seed}`,
    input: {
      grid: ctx.grid,
      trees: ctx.data.features.trees,
      coworkGarden: ctx.data.roads.some(road => road.id === 'cowork-descent'),
      occupancy: occupancyOf(ctx.data),
      density: settings.density,
      maxPlants: settings.maxPlants,
      seed,
      clearings: ctx.data.locations.map((l) => ({ x: l.x, z: l.z, radiusM: PLACE_CLEARING_M })),
    },
  };
}

function placementsOf(ctx: WorldContext): Map<string, Promise<PlantSet>> {
  let byTier = PLACEMENTS.get(ctx.data);
  if (!byTier) {
    byTier = new Map();
    PLACEMENTS.set(ctx.data, byTier);
  }
  return byTier;
}

/** Place the plants of ctx's tier in slices between frames, unless already placed. */
function preparePlants(ctx: WorldContext): Promise<PlantSet> {
  const byTier = placementsOf(ctx);
  const { key, input } = placementOf(ctx);
  let plants = byTier.get(key);
  if (!plants) {
    plants = runInSlices(placePlantsInSteps(input));
    byTier.set(key, plants);
  }
  return plants;
}

/** A copy of the plants for a world and tier; the layer scales and remaps its copy. */
async function placedPlants(ctx: WorldContext): Promise<PlantSet> {
  const byTier = placementsOf(ctx);
  const { key, input } = placementOf(ctx);
  let pending = byTier.get(key);
  if (!pending) {
    pending = Promise.resolve(placePlants(input));
    byTier.set(key, pending);
  }
  const plants = await pending;
  return {
    count: plants.count,
    x: plants.x.slice(),
    y: plants.y.slice(),
    z: plants.z.slice(),
    model: plants.model.slice(),
    scale: plants.scale.slice(),
    scaleY: plants.scaleY.slice(),
    rot: plants.rot.slice(),
    tint: plants.tint.slice(),
  };
}

/**
 * Plants of the bay: mapped trees plus scatter by land cover and elevation. Near plants are
 * instanced meshes with per plant level of detail, far ones crossed billboards per chunk, and
 * ground cover follows the player. Palms, bananas and ferns come from real models when the
 * built sets are present (tools/blender/veg_build.py), otherwise from the procedural meshes.
 */
export function createVegetationLayer(): Layer {
  let root: Group | null = null;
  let scatter: Scatter | null = null;
  let field: ImpostorField | null = null;
  let tufts: TuftField | null = null;
  let impostors: ImpostorAtlas | null = null;
  let atlas: DataTexture | null = null;
  let models: PlantModel[] = [];
  let real: RealPlant[] = [];
  let materials: Material[] = [];
  let geometries: BufferGeometry[] = [];
  const uniforms = createFoliageUniforms();
  const frustum = new Frustum();
  const projection = new Matrix4();
  let lodScale = 1;
  /** Factor of the view on the far thresholds, 1 in the reference view. */
  let view = 0;

  return {
    name: 'vegetation',
    async prepare(ctx: WorldContext): Promise<void> {
      await preparePlants(ctx);
    },
    async init(ctx: WorldContext): Promise<void> {
      const settings = VEGETATION_SETTINGS[ctx.quality];
      const seed = toSeed(`${CONFIG.world.seed}:vegetation`);
      const anisotropy = Math.min(ctx.settings.anisotropy, 8);
      const plants = await placedPlants(ctx);

      const base = ctx.assetBaseUrl;
      const leafAtlas = createAtlasTexture(settings.atlasTilePx, anisotropy);
      atlas = leafAtlas;
      models = buildPlantModels();
      const [loaded, realBark] = await Promise.all([
        loadRealPlants(`${base}${VEG_DIR}`, ctx.quality, anisotropy),
        applyRealBark(leafAtlas, settings.atlasTilePx, base),
      ]);
      real = loaded;
      const swap = swapRealModels(models, real, modelIndex);
      for (let i = 0; i < plants.count; i += 1) {
        const from = plants.model[i];
        plants.scale[i] *= swap.scale[from];
        plants.scaleY[i] *= swap.scale[from];
        plants.model[i] = swap.canonical[from];
      }

      clearTreeCrowns(plants, models, ctx.data, ctx.grid, occupancyOf(ctx.data));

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
      const realMaterials = new Map<RealPlant, Material>();
      const materialOf = (plant: RealPlant, kind: 'plant' | 'tuft'): Material => {
        let material = realMaterials.get(plant);
        if (!material) {
          material = createFoliageMaterial(plant.map, uniforms, kind, 1, plant.info.alphaTest);
          material.name = `vegetation-${plant.info.name}`;
          realMaterials.set(plant, material);
          materials.push(material);
        }
        return material;
      };

      root = new Group();
      root.name = 'vegetation';
      scatter = new Scatter(
        plants,
        models.map((model): ScatterModel => {
          const farM = handoverM(model.height, settings.midM);
          const nearM = Math.min(settings.nearM, Math.max(22, model.height * 14), farM * 0.6);
          if (!model.real) return { lods: model.lods, nearM, farM };
          const dense = model.species === 'banana' ? 0.7 : 1;
          return {
            lods: model.lods,
            nearM: settings.realNearM * dense,
            midM: nearM * dense,
            farM,
            material: materialOf(model.real, 'plant'),
            shadowLods: 2,
            nearShadowGeometry: model.species === 'palm' ? model.lods[1] : undefined,
          };
        }),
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
      geometries = [buildTuftGeometry(18), buildTuftGeometry(7), buildFlowerGeometry()];
      const ferns = FERN_SETS.map((name) => real.find((plant) => plant.info.name === name))
        .filter((plant): plant is RealPlant => plant !== undefined)
        .map((plant) => ({ lods: plant.lods, material: materialOf(plant, 'tuft') }));
      tufts = createTuftField(
        ctx.grid,
        occupancyOf(ctx.data),
        {
          grass: [geometries[0], geometries[1]],
          grassMaterial: tuftMaterial,
          flower: geometries[2],
          flowerMaterial: tuftMaterial,
          ferns,
        },
        settings.tuftRadiusM,
        settings.tuftSpacingM,
        seed,
        createBuiltUpSampler(ctx.grid, ctx.data.buildings),
        createVergeSampler(ctx.grid),
      );
      uniforms.uSecFade.value.set(settings.tuftRadiusM * 0.6, settings.tuftRadiusM, 0);
      uniforms.uSecImpostor.value.set(settings.midM, settings.farPerMetre, ctx.settings.lod.farM);
      root.add(scatter.object, field.group.object, tufts.object);
      root.userData.plants = plants.count;
      root.userData.species = countBySpecies(plants);
      root.userData.realPlants = real.map((plant) => plant.info.name);
      root.userData.realBark = realBark;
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
      models.forEach((model, index) => {
        uniforms.uSecStart.value[index] = handoverM(model.height, settings.midM) * lodScale;
      });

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
      view = steadyViewScale(view, viewScale(drawingHeightPx(ctx.renderer, ctx.renderScale), ctx.camera.fov));
      const far = field.update(
        ctx.camera.position,
        settings.midM * lodScale,
        settings.farPerMetre,
        settings.facingM * view,
        frustum,
      );
      tufts.update(ctx.focus.x, ctx.focus.z);

      const total = near + far + tufts.triangles;
      const budget = ctx.settings.layerTriangles.vegetation;
      if (total > budget) lodScale = Math.max(LOD_SCALE_MIN, lodScale * 0.94);
      else if (total < budget * 0.8) lodScale = Math.min(1, lodScale * 1.02);
      root.userData.triangles = total;
      root.userData.lodScale = lodScale;
      root.userData.instances = scatter.instances;
    },
    dispose(): void {
      scatter?.dispose();
      field?.dispose();
      tufts?.dispose();
      const maps = new Set<Texture>();
      for (const plant of real) {
        for (const geometry of plant.lods) geometry.dispose();
        maps.add(plant.map);
      }
      for (const map of maps) map.dispose();
      for (const model of models) {
        if (!model.real) for (const geometry of model.lods) geometry.dispose();
      }
      for (const geometry of geometries) geometry.dispose();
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
      real = [];
      materials = [];
      geometries = [];
    },
  };
}
