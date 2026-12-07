import {
  DoubleSide,
  Frustum,
  Group,
  Matrix4,
  Quaternion,
  Vector3,
  MeshStandardMaterial,
  type IUniform,
} from 'three';
import { HANDOVER } from '../../cinematic/scenes/arrival/handover';
import { CONFIG, type Quality } from '../../config';
import type { PhysicsWorld } from '../../physics/world';
import { extendMaterial, insertAfter } from '../../render/shader';
import { toSeed } from '../../util/random';
import type { Layer, WorldContext } from '../context';
import { createFootprintIndex } from '../footprints';
import { heightAt, type HeightGrid } from '../heightfield';
import { POST_GROUP_BIT } from './props/posts';
import { plannedNetwork } from './roads';
import { lampsOn } from './sky/lighting';
import { loadVehicleAssets, shapeOf, type VehicleAsset } from './traffic/library';
import {
  placeTraffic,
  type Clearing,
  type TrafficPlacement,
  type VehicleBox,
  type VehicleKind,
} from './traffic/placement';
import { Scatter, type ScatterModel } from './vegetation/scatter';

/** Vehicles per quality tier: how many, how full the kerbs are and the detail distances. */
export const TRAFFIC_TIERS: Record<
  Quality,
  {
    maxVehicles: number;
    fill: number;
    /** lod0 up to nearM, lod1 up to midM, the box up to farM (cars; buses and scooters scale). */
    nearM: number;
    midM: number;
    farM: number;
    capacity: [number, number, number];
    shadows: boolean;
  }
> = {
  low: {
    maxVehicles: 700,
    fill: 0.4,
    nearM: 18,
    midM: 60,
    farM: 160,
    capacity: [24, 160, 700],
    shadows: false,
  },
  medium: {
    maxVehicles: 2000,
    fill: 0.55,
    nearM: 28,
    midM: 90,
    farM: 240,
    capacity: [48, 320, 2000],
    shadows: true,
  },
  high: {
    maxVehicles: 4000,
    fill: 0.6,
    nearM: 45,
    midM: 140,
    farM: 380,
    capacity: [96, 640, 4000],
    shadows: true,
  },
};

/** Distance factor per kind: a bus reads from further away than a scooter. */
const KIND_REACH: Record<VehicleKind, number> = {
  car: 1,
  taxi: 1,
  van: 1.1,
  truck: 1.3,
  bus: 1.7,
  scooter: 0.45,
};

/** Kinds whose lamps and signs are on at night (taxis wait at the rank, buses at the stop). */
const LIT_KINDS = new Set<VehicleKind>(['taxi', 'bus']);

/** Emissive strength of lamps and signs at night. */
const GLOW_STRENGTH = 2.5;

/** Lowest factor on the detail distances when the view holds more than the layer budget. */
const MIN_LOD_SCALE = 0.35;

/** Areas of the move-in kept free: scooter, trailer and Gigi at the start, and the flat. */
const MOVE_IN_START_M = 15;
const MOVE_IN_GOAL_M = 25;

type World = PhysicsWorld['world'];

/** Placements per world, tier and model list, so a tier visited before places nothing again. */
const PLACEMENTS = new WeakMap<object, Map<string, TrafficPlacement>>();

/**
 * Vertex colours where aPaint is 0, instance paint times the shade where it is 1, and faces
 * marked by aGlow lit at night when glow is given.
 */
export function createVehicleMaterial(glow: IUniform<number> | null): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.04,
    side: DoubleSide,
  });
  material.name = glow ? 'traffic-lit' : 'traffic';
  return extendMaterial(material, {
    key: glow ? 'sec-traffic-lit' : 'sec-traffic',
    uniforms: { uSecGlow: glow ?? { value: 0 } },
    edit(shader) {
      // The paint and light channels survive meshopt. The packed window swatch
      // is shared by all vehicle sources, including buses with fixed paint.
      const finish = 'varying vec3 vVehicleFinish;';
      shader.vertexShader = insertAfter(
        insertAfter(shader.vertexShader, 'common',
          'attribute float aPaint;\nattribute float aGlow;\n' + finish),
        'color_vertex',
        `float glazing = 0.0;
#ifdef USE_COLOR
  glazing = 1.0 - step(0.008, distance(color.rgb, vec3(.022,.030,.038)));
#endif
vVehicleFinish = vec3(aPaint, glazing, aGlow);
#if ( defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) ) && defined( USE_INSTANCING_COLOR )
  vColor.rgb = color.rgb * mix(vec3(1.0), instanceColor.rgb, aPaint);
#endif`,
      );
      let fragment = insertAfter(shader.fragmentShader, 'common', 'uniform float uSecGlow;\n' + finish);
      // Smoked glass picks up the same filtered sky as the bodywork. Use the
      // standard material's existing reflection sample as the bright layer over the dark cabin.
      fragment = insertAfter(fragment, 'metalnessmap_fragment', `
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13,.165,.175), vVehicleFinish.y);
        metalnessFactor = mix(metalnessFactor, .68, vVehicleFinish.y);`);
      fragment = insertAfter(fragment, 'roughnessmap_fragment', `
        roughnessFactor = mix(roughnessFactor, .32, vVehicleFinish.x);
        roughnessFactor = mix(roughnessFactor, .13, max(vVehicleFinish.y, vVehicleFinish.z));`);
      shader.fragmentShader = insertAfter(fragment, 'emissivemap_fragment',
        'totalEmissiveRadiance += diffuseColor.rgb * (vVehicleFinish.z * uSecGlow);');
    },
  });
}

/** Rigid pose tangent to the ground sampled at both ends and both sides of the vehicle. */
export function parkedVehiclePose(box: VehicleBox, grid: HeightGrid): Matrix4 {
  const sin = Math.sin(box.rot), cos = Math.cos(box.rot);
  const grade = (dx: number, dz: number, radius: number): number =>
    (heightAt(grid, box.x + dx * radius, box.z + dz * radius) -
     heightAt(grid, box.x - dx * radius, box.z - dz * radius)) / (2 * radius);
  const forward = new Vector3(sin, grade(sin, cos, box.half[2]), cos).normalize();
  const right = new Vector3(cos, grade(cos, -sin, box.half[0]), -sin);
  const up = new Vector3().crossVectors(forward, right).normalize();
  right.crossVectors(up, forward);
  return new Matrix4().makeBasis(right, up, forward).setPosition(box.x, box.y, box.z);
}

/** Fixed boxes for the vehicles in the lamp post group: the figure and the scooter go round. */
export function createVehicleColliders(
  rapier: PhysicsWorld['rapier'],
  world: World,
  boxes: readonly VehicleBox[],
  poses?: readonly Matrix4[],
): ReturnType<World['createCollider']>[] {
  const groups = (POST_GROUP_BIT << 16) | 0xffff;
  const rotation = new Quaternion();
  const centre = new Vector3();
  return boxes.map((box, i) => {
    const pose = poses?.[i] ?? new Matrix4().makeRotationY(box.rot).setPosition(box.x, box.y, box.z);
    centre.set(0, box.half[1], 0).applyMatrix4(pose);
    return world.createCollider(
      rapier.ColliderDesc.cuboid(...box.half)
        .setTranslation(centre.x, centre.y, centre.z)
        .setRotation(rotation.setFromRotationMatrix(pose))
        .setCollisionGroups(groups),
    );
  });
}

/**
 * Standing vehicles: parked cars along one kerb of town streets, taxi ranks, buses at the bus
 * station and on the sea front, scooters outside cafes. Models from public/assets/models/vehicles
 * (tools/blender/asset_vehicles_build.py); without them the layer draws nothing. Three levels
 * per model, the distances shrink while the view holds more than the layer budget. No moving
 * traffic yet.
 */
export function createTrafficLayer(): Layer {
  let root: Group | null = null;
  let scatter: Scatter | null = null;
  let assets: VehicleAsset[] = [];
  let materials: MeshStandardMaterial[] = [];
  let colliders: { world: World; list: ReturnType<World['createCollider']>[] } | null = null;
  let lodScale = 1;
  const glow: IUniform<number> = { value: 0 };
  const frustum = new Frustum();
  const projection = new Matrix4();

  return {
    name: 'traffic',
    async init(ctx: WorldContext): Promise<void> {
      assets = await loadVehicleAssets(ctx.assetBaseUrl);
      if (assets.length === 0) return;
      const tier = TRAFFIC_TIERS[ctx.quality];
      let byTier = PLACEMENTS.get(ctx.data);
      if (!byTier) {
        byTier = new Map();
        PLACEMENTS.set(ctx.data, byTier);
      }
      const key = `${ctx.quality}:${assets.map((asset) => asset.manifest.name).join(',')}`;
      let placement = byTier.get(key);
      if (!placement) {
        const goal = ctx.data.locations.find((l) => l.nr === HANDOVER.goalNr);
        const clearings: Clearing[] = [
          { ...HANDOVER.spawnHint, radiusM: MOVE_IN_START_M },
          ...(goal ? [{ x: goal.x, z: goal.z, radiusM: MOVE_IN_GOAL_M }] : []),
        ];
        placement = placeTraffic({
          grid: ctx.grid,
          roads: ctx.data.roads,
          roadPlans: plannedNetwork(ctx).plans,
          pois: ctx.data.features.pois,
          locations: ctx.data.locations,
          footprints: createFootprintIndex(ctx.data.buildings),
          shapes: assets.map((asset) => shapeOf(asset.manifest)),
          seed: toSeed(`${CONFIG.world.seed}:traffic`),
          fill: tier.fill,
          maxVehicles: tier.maxVehicles,
          clearings,
        });
        placement.items.poses = placement.boxes.map((box) => parkedVehiclePose(box, ctx.grid));
        byTier.set(key, placement);
      }
      const parked = createVehicleMaterial(null);
      const lit = createVehicleMaterial(glow);
      materials = [parked, lit];
      const models: ScatterModel[] = assets.map((asset) => {
        const reach = KIND_REACH[asset.manifest.kind];
        return {
          lods: [...asset.lods],
          nearM: tier.nearM * reach,
          midM: tier.midM * reach,
          farM: tier.farM * reach,
          material: LIT_KINDS.has(asset.manifest.kind) && asset.manifest.glow ? lit : parked,
        };
      });
      scatter = new Scatter(placement.items, models, parked, {
        name: 'traffic-vehicles',
        // Cull long rows of parked cars in shorter sections at the edge of the view.
        cellSize: 24,
        capacity: tier.capacity,
        castShadow: tier.shadows,
        marginM: 7,
      });
      root = new Group();
      root.name = 'traffic';
      root.add(scatter.object);
      const { rapier, world } = ctx.physics;
      colliders = { world, list: createVehicleColliders(rapier, world, placement.boxes, placement.items.poses) };
      root.userData.counts = placement.counts;
      root.userData.vehicles = placement.items.count;
      root.userData.models = assets.map((asset) => asset.manifest.name);
      ctx.scene.add(root);
    },
    update(_dt: number, ctx: WorldContext): void {
      if (!scatter) return;
      ctx.camera.updateMatrixWorld();
      projection.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      const triangles = scatter.update({
        camera: ctx.camera.position,
        frustum,
        focus: ctx.focus,
        shadowRadiusM: Math.min(ctx.settings.shadowRangeM, 60),
        lodScale,
      });
      const budget = ctx.settings.layerTriangles.traffic;
      if (triangles > budget) {
        lodScale = Math.max(MIN_LOD_SCALE, lodScale * Math.sqrt(budget / triangles) * 0.98);
      } else if (triangles < budget * 0.7) {
        lodScale = Math.min(1, lodScale * 1.02);
      }
      glow.value = lampsOn(ctx.env.daylight) * GLOW_STRENGTH;
    },
    dispose(): void {
      for (const collider of colliders?.list ?? []) {
        colliders?.world.removeCollider(collider, false);
      }
      colliders = null;
      scatter?.dispose();
      scatter = null;
      for (const asset of assets) asset.dispose();
      assets = [];
      for (const material of materials) material.dispose();
      materials = [];
      root?.removeFromParent();
      root = null;
      lodScale = 1;
    },
  };
}
