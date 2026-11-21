/**
 * Guard of the whole-frame budget at one measuring point: location 7, follow camera looking
 * north from 7 m, the heaviest view of the browser sweep for terrain and buildings
 * (2026-11-21, 5 places x 4 directions x 3 tiers). Terrain, buildings and roads, the layers
 * with the most triangles, are built in node on the baked world and counted exactly as the
 * debug statistics count them; the other layers enter with what the browser measured at the
 * same view. Each of the three must stay within its layer budget, and the frame within
 * maxTriangles and maxDrawCalls. Skipped when the generated world is missing.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DataTexture, PerspectiveCamera, Scene, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG, type Quality } from '../src/config';
import { measureObjects, type RenderStats } from '../src/render/stats';
import type { TextureSet } from '../src/render/textures';
import { resolveArrival } from '../src/player/shore';
import { createRng } from '../src/util/random';
import type { Layer, WorldContext } from '../src/world/context';
import { createFootprintIndex } from '../src/world/footprints';
import type { WorldData } from '../src/world/format';
import { gridFromWorld, heightAt, type HeightGrid } from '../src/world/heightfield';
import { createBuildingsLayer } from '../src/world/layers/buildings';
import { createRoadsLayer } from '../src/world/layers/roads';
import { createTerrainLayer } from '../src/world/layers/terrain';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const BASE = 'real:/';
const ready = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

const PLACE_NR = 7;
const VIEW = { yaw: 0, pitch: 0.3, distanceM: 7, aspect: 16 / 9 };
/** Frames run before counting: LOD scales settle and detail meshes are built on demand. */
const FRAMES = 160;

/**
 * What the browser measured at this view for the layers not built here (main pass), and for
 * the shadow cascades and post passes on top (frame minus main pass), 2026-11-21.
 */
const MEASURED_ELSEWHERE: Record<Quality, { triangles: number; calls: number; passes: number }> = {
  low: { triangles: 100000, calls: 100, passes: 41 },
  medium: { triangles: 319000, calls: 179, passes: 95 },
  high: { triangles: 848000, calls: 290, passes: 129 },
};
/** Headroom on the frame limits for what the browser measures more than this model. */
const FRAME_SHARE = 0.95;

/** Stand-in texture registry: flat sets at the size the terrain arrays read, no canvas. */
function stubTextures(quality: Quality): WorldContext['textures'] {
  const size = Math.min(CONFIG.quality[quality].textureSize, 512);
  const image = (): DataTexture => {
    const texture = new DataTexture(new Uint8Array(size * size * 4).fill(128), size, size);
    texture.needsUpdate = true;
    return texture;
  };
  const sets = new Map<string, TextureSet>();
  return {
    get: (name: string) => {
      let set = sets.get(name);
      if (!set) {
        const orm = image();
        set = {
          name,
          map: image(),
          normalMap: image(),
          roughnessMap: orm,
          aoMap: orm,
          metalnessMap: orm,
          repeatMeters: 2,
          source: 'procedural',
          meanColor: [0.3, 0.3, 0.3],
          ready: Promise.resolve(),
        };
        sets.set(name, set);
      }
      return set;
    },
    has: () => true,
  } as unknown as WorldContext['textures'];
}

interface Frame {
  layers: Record<string, RenderStats>;
}

/** Build the three layers for one tier at the measuring point and count the main pass. */
async function measure(world: WorldData, grid: HeightGrid, quality: Quality): Promise<Frame> {
  const place = world.locations.find((location) => location.nr === PLACE_NR);
  if (!place) throw new Error(`no location ${PLACE_NR}`);
  const footprints = createFootprintIndex(world.buildings);
  const arrival = resolveArrival(
    grid,
    world.roads,
    place.x,
    place.z + CONFIG.player.spawnOffsetM,
    CONFIG.player.arrivalRoadRadiusM,
    (x, z) => footprints.blocks(x, z, CONFIG.player.radiusM * 2),
  ) ?? { x: place.x, z: place.z + CONFIG.player.spawnOffsetM };
  const feetY = Math.max(heightAt(grid, arrival.x, arrival.z), 0);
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
  const ctx = {
    scene,
    camera,
    renderer: { capabilities: { getMaxAnisotropy: () => 8 } },
    data: world,
    grid,
    heightAt: (x: number, z: number) => heightAt(grid, x, z),
    quality,
    settings: CONFIG.quality[quality],
    time: { hours: 12, elapsed: 0 },
    focus: target.clone(),
    textures: stubTextures(quality),
    rng: (seedName: string) => createRng(`${CONFIG.world.seed}:${seedName}`),
    env: {
      daylight: 1,
      sunDirection: new Vector3(0.3, 0.8, 0.2),
      horizonColor: new Vector3(0.6, 0.7, 0.8),
    },
    assetBaseUrl: 'none:/',
  } as unknown as WorldContext;
  const layers: Layer[] = [createTerrainLayer(), createBuildingsLayer(), createRoadsLayer()];
  const roots = new Map<string, Object3D[]>();
  for (const layer of layers) {
    const before = new Set(scene.children);
    await layer.init(ctx);
    roots.set(
      layer.name,
      scene.children.filter((child) => !before.has(child)),
    );
  }
  for (let frame = 0; frame < FRAMES; frame += 1) {
    ctx.time.elapsed += 1 / 30;
    for (const layer of layers) layer.update?.(1 / 30, ctx);
  }
  const result: Frame = { layers: {} };
  for (const [name, list] of roots) result.layers[name] = measureObjects(list, camera);
  for (const layer of layers) layer.dispose();
  return result;
}

describe.skipIf(!ready)('frame budget at location 7, looking north', () => {
  let world: WorldData;
  let grid: HeightGrid;

  for (const quality of ['low', 'medium', 'high'] as const) {
    it(`keeps ${quality} within its layer and frame budgets`, async () => {
      world ??= await loadWorld(BASE, dirFetch(REAL_WORLD_DIR, BASE));
      grid ??= gridFromWorld(world);
      const { layers } = await measure(world, grid, quality);
      const settings = CONFIG.quality[quality];
      const detail = JSON.stringify(layers);
      for (const name of ['terrain', 'buildings', 'roads'] as const) {
        expect(layers[name].triangles, `${name} ${detail}`).toBeLessThanOrEqual(
          settings.layerTriangles[name],
        );
      }
      // The terrain is one batch: one call, whatever its level of detail.
      expect(layers.terrain.drawCalls).toBe(1);
      expect(layers.buildings.triangles).toBeGreaterThan(10000);
      const elsewhere = MEASURED_ELSEWHERE[quality];
      const own = Object.values(layers);
      const triangles = own.reduce((sum, stats) => sum + stats.triangles, elsewhere.triangles);
      const calls = own.reduce((sum, stats) => sum + stats.drawCalls, elsewhere.calls);
      expect(triangles, detail).toBeLessThanOrEqual(settings.maxTriangles * FRAME_SHARE);
      expect(calls + elsewhere.passes, detail).toBeLessThanOrEqual(
        settings.maxDrawCalls * FRAME_SHARE,
      );
    }, 180000);
  }
});
