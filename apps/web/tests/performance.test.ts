import {
  BoxGeometry,
  DataTexture,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Texture,
} from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG, LAYER_NAMES } from '../src/config';
import { addDistanceCull, culledContent } from '../src/render/distanceCull';
import { collectTextures, pendingMaterials } from '../src/render/warmup';
import { loadingText, stepShare } from '../src/ui/progress';
import { isBlockShown } from '../src/world/layers/buildings';
import * as terrainLod from '../src/world/layers/terrain/lod';
import { VEGETATION_SETTINGS } from '../src/world/layers/vegetation/settings';

describe('render budgets', () => {
  it('grow from low to medium to high for every layer', () => {
    const { low, medium, high } = CONFIG.quality;
    for (const name of LAYER_NAMES) {
      expect(low.layerTriangles[name]).toBeLessThan(medium.layerTriangles[name]);
      expect(medium.layerTriangles[name]).toBeLessThan(high.layerTriangles[name]);
    }
  });

  it('live only in CONFIG.quality, no copies in the layers', () => {
    expect('TERRAIN_TRIANGLES' in terrainLod).toBe(false);
    for (const settings of Object.values(VEGETATION_SETTINGS)) {
      expect('triangleBudget' in settings).toBe(false);
    }
  });
});

describe('building blocks', () => {
  it('take over beyond the hand-over distance, with hysteresis, and end at farM', () => {
    expect(isBlockShown(700, 700, Infinity, false)).toBe(false);
    expect(isBlockShown(900, 700, Infinity, false)).toBe(true);
    expect(isBlockShown(800, 700, Infinity, true)).toBe(true);
    expect(isBlockShown(760, 700, Infinity, true)).toBe(false);
    expect(isBlockShown(3000, 400, 3750, false)).toBe(true);
    expect(isBlockShown(3800, 400, 3750, true)).toBe(false);
  });
});

describe('distance cull', () => {
  it('hides the content beyond the distance and keeps later additions inside', () => {
    const root = new Group();
    root.name = 'figure';
    const body = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    root.add(body);
    const near = addDistanceCull(root, 100);
    expect(culledContent(root)).toBe(near);
    expect(near.children).toEqual([body]);
    const extra = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    near.add(extra);

    const camera = new PerspectiveCamera(50, 1, 0.1, 1000);
    const lod = root.children[0] as Group & { update(camera: PerspectiveCamera): void };
    camera.position.set(0, 0, 50);
    camera.updateMatrixWorld();
    root.updateMatrixWorld(true);
    lod.update(camera);
    expect(near.visible).toBe(true);
    camera.position.set(0, 0, 150);
    camera.updateMatrixWorld();
    lod.update(camera);
    expect(near.visible).toBe(false);
    expect(extra.parent).toBe(near);
    root.position.x = 5;
    extra.position.x = 2;
    root.updateMatrixWorld(true);
    expect(extra.matrixWorld.elements[12]).toBe(0);
    camera.position.z = 40;
    camera.updateMatrixWorld();
    lod.update(camera);
    expect(near.visible).toBe(true);
    expect(extra.matrixWorld.elements[12]).toBe(7);
  });
});

describe('shader warm-up', () => {
  it('keeps only the materials whose programs are not ready', () => {
    const a = new MeshBasicMaterial();
    const b = new MeshBasicMaterial();
    const ready = new Set<Material>([a]);
    expect(pendingMaterials([a, b], (material) => ready.has(material))).toEqual([b]);
  });

  it('finds textures in material slots, uniforms and arrays', () => {
    const map = new Texture();
    const material = new MeshStandardMaterial({ map });
    const data = new DataTexture(new Uint8Array(4), 1, 1);
    const list = new Texture();
    const found = collectTextures([
      ...Object.values(material),
      { value: data },
      { value: [list, null] },
      { value: 3 },
    ]);
    expect([...found]).toEqual([map, data, list]);
  });
});

describe('loading progress', () => {
  it('names the step and the share done', () => {
    expect(loadingText('terrain', 0.214)).toBe('Loading world ... terrain (21 %)');
    expect(loadingText('shaders 3/9', 2)).toBe('Loading world ... shaders 3/9 (100 %)');
    expect(stepShare(0.15, 0.7, 0.5)).toBeCloseTo(0.425, 9);
    expect(stepShare(0.7, 1, -1)).toBe(0.7);
  });
});
