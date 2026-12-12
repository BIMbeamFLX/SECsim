/**
 * The low tier through the real roads and terrain layers: both must draw the nearest ground
 * from the full grid (road-ground.test.ts shows why), whatever the tier's terrainStride says.
 */
import { DataTexture, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../src/config';
import type { TextureSet } from '../src/render/textures';
import { createRng } from '../src/util/random';
import type { WorldContext } from '../src/world/context';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import { createRoadsLayer } from '../src/world/layers/roads';
import { createTerrainLayer } from '../src/world/layers/terrain';
import { loadWorld } from '../src/world/load';
import { FIXTURE_BASE, fixtureFetch } from './helpers';

const calls = vi.hoisted(() => ({ drape: [] as number[], tiles: [] as number[] }));

vi.mock('../src/world/layers/roads/drape', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/world/layers/roads/drape')>();
  return {
    ...actual,
    createDrapeGrid: (...args: Parameters<typeof actual.createDrapeGrid>) => {
      const drape = actual.createDrapeGrid(...args);
      calls.drape.push(drape.nx);
      return drape;
    },
  };
});

vi.mock('../src/world/mesh/terrain', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/world/mesh/terrain')>();
  return {
    ...actual,
    buildTerrainTileArrays: (...args: Parameters<typeof actual.buildTerrainTileArrays>) => {
      calls.tiles.push(args[2] ?? 1);
      return actual.buildTerrainTileArrays(...args);
    },
  };
});

/** Flat stand-in textures at the size the terrain arrays read, no canvas. */
function stubTextures(): WorldContext['textures'] {
  const size = Math.min(CONFIG.quality.low.textureSize, 512);
  const image = (): DataTexture =>
    new DataTexture(new Uint8Array(size * size * 4).fill(128), size, size);
  return {
    get: (name: string) =>
      ({
        name,
        map: image(),
        normalMap: image(),
        roughnessMap: image(),
        aoMap: image(),
        metalnessMap: image(),
        repeatMeters: 2,
        source: 'procedural',
        meanColor: [0.3, 0.3, 0.3],
        ready: Promise.resolve(),
      }) as TextureSet,
    has: () => true,
  } as unknown as WorldContext['textures'];
}

describe('nearest ground on the low tier', () => {
  it('drapes roads and builds terrain level 0 on the full grid', async () => {
    expect(CONFIG.quality.low.terrainStride).toBeGreaterThan(1);
    const world = await loadWorld(FIXTURE_BASE, fixtureFetch);
    const grid = gridFromWorld(world);
    const camera = new PerspectiveCamera(50, 16 / 9, 0.3, 40000);
    camera.position.set(0, 200, 0);
    camera.updateMatrixWorld();
    const ctx = {
      scene: new Scene(),
      camera,
      renderer: { capabilities: { getMaxAnisotropy: () => 8 } },
      data: world,
      grid,
      heightAt: (x: number, z: number) => heightAt(grid, x, z),
      quality: 'low',
      settings: CONFIG.quality.low,
      time: { hours: 12, elapsed: 0 },
      focus: new Vector3(),
      textures: stubTextures(),
      rng: (seed: string) => createRng(`${CONFIG.world.seed}:${seed}`),
      env: {
        daylight: 1,
        sunDirection: new Vector3(0.3, 0.8, 0.2),
        horizonColor: new Vector3(0.6, 0.7, 0.8),
      },
      assetBaseUrl: 'none:/',
    } as unknown as WorldContext;
    const layers = [createTerrainLayer(), createRoadsLayer()];
    for (const layer of layers) await layer.init(ctx);
    for (const layer of layers) layer.dispose();
    expect(calls.drape).toEqual([grid.cols]);
    expect(calls.tiles.length).toBeGreaterThan(0);
    expect(new Set(calls.tiles)).toEqual(new Set([1]));
  });
});
