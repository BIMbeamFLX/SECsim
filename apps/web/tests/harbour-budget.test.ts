/**
 * Guard of the harbour triangle budget at the marina measuring point (location 4, follow
 * camera looking east from 7 m, the worst view of the browser check). The harbour layer is
 * built in node on the baked world: quays, piers, armour and posts are counted exactly as the
 * debug statistics count them; boats and the ship are counted like BoatFleet and the ship LOD
 * would draw the real models, from the triangle counts in their manifests.
 * Skipped when the generated world or the downloaded models are missing.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  Frustum,
  InstancedMesh,
  Matrix4,
  type Object3D,
  PerspectiveCamera,
  Scene,
  Sphere,
  Vector3,
} from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG, type Quality } from '../src/config';
import { createPhysicsWorld, initRapier, type PhysicsWorld } from '../src/physics/world';
import { measureObjects } from '../src/render/stats';
import { markerGround, placeArrival } from '../src/player/shore';
import { createRng } from '../src/util/random';
import { createFootprintIndex } from '../src/world/footprints';
import type { WorldContext } from '../src/world/context';
import type { WorldData } from '../src/world/format';
import { gridFromWorld, heightAt, type HeightGrid } from '../src/world/heightfield';
import { createHarbourLayer, REAL_DETAIL } from '../src/world/layers/harbour';
import { BOAT_PROPS, pickBoatLevel } from '../src/world/layers/harbour/fleet';
import type { BoatType } from '../src/world/layers/harbour/boats';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const BASE = 'real:/';
const PROPS_DIR = join(REAL_WORLD_DIR, '..', 'assets', 'models', 'props');
const ready = existsSync(join(REAL_WORLD_DIR, 'meta.json')) && existsSync(PROPS_DIR);

/** Location the browser check teleports to, and the follow camera there (debug setView). */
const MARINA_NR = 4;
const VIEW = { yaw: -Math.PI / 2, pitch: 0.3, distanceM: 7, aspect: 16 / 9 };
/** Height of the standing figure's feet over the ground at the arrival point, metres. */
const FEET_OVER_GROUND_M = 0;
/**
 * Share of the budget the model may use. In the browser the same view measured 1 to 2 % more
 * (2026-11-21: low 42 572 / model 41 732, high 139 577 / 138 177), so the guard keeps 3 %.
 */
const MODEL_SHARE = 0.97;

interface Manifest {
  triangles: { lod0: number; lod1: number };
  size_m: { y: number };
}

function manifest(name: string, dir = PROPS_DIR): Manifest {
  return JSON.parse(readFileSync(join(dir, name, 'manifest.json'), 'utf8')) as Manifest;
}

/** Stand-in texture registry: no images, the repeat is all the harbour reads. */
const TEXTURES = {
  get: () => ({
    map: null,
    normalMap: null,
    roughnessMap: null,
    aoMap: null,
    metalnessMap: null,
    repeatMeters: 2,
    meanColor: [0.5, 0.5, 0.5],
  }),
} as unknown as WorldContext['textures'];

/** Harbour triangles at the measuring point for one tier: static exact, models modelled. */
async function measure(
  world: WorldData,
  grid: HeightGrid,
  physics: PhysicsWorld,
  quality: Quality,
): Promise<{ total: number; fixed: number; boats: number; ship: number }> {
  const marina = world.locations.find((location) => location.nr === MARINA_NR);
  if (!marina) throw new Error('no marina');
  // The arrival point of teleport(4): the walkway on the mole by the ship (PLACE_ANCHORS).
  const footprints = createFootprintIndex(world.buildings);
  const arrival = placeArrival(
    grid,
    world.roads,
    markerGround(grid, world.buildings, world.features.trees),
    marina,
    (x, z) => footprints.blocks(x, z, CONFIG.player.radiusM * 2),
  );
  const feetY = Math.max(heightAt(grid, arrival.x, arrival.z), 0) + FEET_OVER_GROUND_M;
  const target = new Vector3(arrival.x, feetY + CONFIG.camera.targetHeightM, arrival.z);
  const camera = new PerspectiveCamera(CONFIG.camera.fovDeg, VIEW.aspect, 0.3, 40000);
  const back = new Vector3(
    Math.sin(VIEW.yaw) * Math.cos(VIEW.pitch),
    Math.sin(VIEW.pitch),
    Math.cos(VIEW.yaw) * Math.cos(VIEW.pitch),
  );
  camera.position.copy(target).addScaledVector(back, VIEW.distanceM);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const scene = new Scene();
  const windTo = (CONFIG.weather.windFromDeg + 180) * (Math.PI / 180);
  const ctx = {
    scene,
    camera,
    physics,
    data: world,
    grid,
    heightAt: (x: number, z: number) => heightAt(grid, x, z),
    quality,
    settings: CONFIG.quality[quality],
    time: { hours: 12, elapsed: 0 },
    focus: target.clone(),
    textures: TEXTURES,
    rng: (seedName: string) => createRng(`${CONFIG.world.seed}:${seedName}`),
    env: { daylight: 1 },
    weather: {
      windDirection: { x: Math.sin(windTo), z: -Math.cos(windTo) },
      windSpeedMps: CONFIG.weather.windSpeedMps,
      cloudCover: 0,
      haze: 0,
    },
    assetBaseUrl: 'none:/',
  } as unknown as WorldContext;
  const layer = createHarbourLayer();
  await layer.init(ctx);
  layer.update?.(1 / 60, ctx);

  // The procedural stand-ins of boats and ship are hidden and replaced by the real models.
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  const real = REAL_DETAIL[quality];
  let boats = 0;
  let ship = 0;
  const hidden: Object3D[] = [];
  scene.traverse((node) => {
    const boat = /^boats-(\w+)-fine$/.exec(node.name);
    if (node.name === 'three-master') {
      const at = node.position.distanceTo(camera.position);
      const lods = manifest('funchal-carrack', join(REAL_WORLD_DIR, '..', 'models', 'world')).triangles;
      ship = at < real.shipNearM ? lods.lod0 : lods.lod1;
      for (const part of node.children) if (part.name !== 'ship-flag') hidden.push(part);
    } else if (boat && node instanceof InstancedMesh) {
      const props = manifest(BOAT_PROPS[boat[1] as BoatType]);
      const sphere = new Sphere(new Vector3(), props.size_m.y);
      const matrix = new Matrix4();
      const fine: number[] = [];
      for (let i = 0; i < node.count; i += 1) {
        node.getMatrixAt(i, matrix);
        sphere.center.setFromMatrixPosition(matrix);
        const distanceSq = sphere.center.distanceToSquared(camera.position);
        const lod = pickBoatLevel(distanceSq, real.boatNearM, ctx.settings.lod.farM);
        sphere.center.y += props.size_m.y * 0.5;
        if (lod < 0 || !frustum.intersectsSphere(sphere)) continue;
        if (lod === 0) fine.push(distanceSq);
        else boats += props.triangles.lod1;
      }
      boats += fine.length * props.triangles.lod1;
      const detail = props.triangles.lod0 - props.triangles.lod1;
      boats += Math.min(fine.length, real.fineBoats) * detail;
    }
    if (/^boats-\w+-(fine|coarse)$/.test(node.name)) hidden.push(node);
  });
  for (const node of hidden) node.visible = false;
  const fixed = measureObjects([...scene.children], camera).triangles;
  layer.dispose();
  return { total: fixed + boats + ship, fixed, boats, ship };
}

describe.skipIf(!ready)('harbour budget at the marina', () => {
  let world: WorldData;
  let grid: HeightGrid;
  let physics: PhysicsWorld;

  beforeAll(async () => {
    await initRapier();
    world = await loadWorld(BASE, dirFetch(REAL_WORLD_DIR, BASE));
    grid = gridFromWorld(world);
    physics = createPhysicsWorld(grid, [], []);
  }, 60000);

  for (const quality of ['low', 'medium', 'high'] as const) {
    it(`stays within the ${quality} budget`, async () => {
      const result = await measure(world, grid, physics, quality);
      const budget = CONFIG.quality[quality].layerTriangles.harbour;
      expect(result.fixed).toBeGreaterThan(5000);
      expect(result.total, JSON.stringify(result)).toBeLessThanOrEqual(budget * MODEL_SHARE);
    }, 120000);
  }
});
