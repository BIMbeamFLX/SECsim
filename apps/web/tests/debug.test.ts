import { BoxGeometry, InstancedMesh, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG, LAYER_NAMES } from '../src/config';
import { parsePhoto, parseUrlOptions } from '../src/debug';
import { isValidPhotoPose } from '../src/player/camera';
import { measureObjects, meshTriangles } from '../src/render/stats';
import { createLayers, knownLayerNames } from '../src/world/layers';

describe('parseUrlOptions', () => {
  it('defaults to everything', () => {
    expect(parseUrlOptions('')).toEqual({
      quality: null,
      autoQuality: false,
      renderScale: null,
      layers: null,
      hours: null,
      photo: null,
      hideHud: false,
      post: true,
      passersby: true,
      stats: false,
      step: null,
      flags: [],
    });
  });

  it('reads the story step and the week 1 flags for a start mid-week', () => {
    const options = parseUrlOptions('?step=lock-in&flags=coffee, coffee-box,,');
    expect(options.step).toBe('lock-in');
    expect(options.flags).toEqual(['coffee', 'coffee-box']);
    // An empty step is no step; the game itself warns about an unknown id.
    expect(parseUrlOptions('?step=%20').step).toBeNull();
    expect(parseUrlOptions('?step=no-such-step').step).toBe('no-such-step');
  });

  it('turns the passers-by off with ?passersby=0 only', () => {
    expect(parseUrlOptions('?passersby=0').passersby).toBe(false);
    expect(parseUrlOptions('?passersby=1').passersby).toBe(true);
    expect(parseUrlOptions('?quality=low').passersby).toBe(true);
  });

  it('reads layers, time, quality, hud and photo', () => {
    const options = parseUrlOptions(
      '?layers=sky, Terrain,,sea&time=15.5&quality=high&hud=0&photo=1,2,3,4,5,6,35',
    );
    expect(options.layers).toEqual(['sky', 'terrain', 'sea']);
    expect(options.hours).toBe(15.5);
    expect(options.quality).toBe('high');
    expect(options.hideHud).toBe(true);
    expect(options.photo).toEqual({ x: 1, y: 2, z: 3, lookX: 4, lookY: 5, lookZ: 6, fov: 35 });
  });

  it('wraps the time and ignores malformed values', () => {
    expect(parseUrlOptions('?time=25').hours).toBe(1);
    expect(parseUrlOptions('?time=-1').hours).toBe(23);
    expect(parseUrlOptions('?time=noon').hours).toBeNull();
    expect(parseUrlOptions('?time=').hours).toBeNull();
    expect(parseUrlOptions('?quality=ultra').quality).toBeNull();
    expect(parseUrlOptions('?layers=').layers).toEqual([]);
  });

  it('rejects malformed photo poses', () => {
    expect(parsePhoto('1,2,3,4,5')).toBeNull();
    expect(parsePhoto('1,2,3,4,5,x')).toBeNull();
    expect(parsePhoto('1,2,3,1,2,3')).toBeNull();
    expect(parsePhoto('1,2,3,4,5,6,7,8')).toBeNull();
    expect(parsePhoto('1,2,,4,5,6')).toBeNull();
    expect(parsePhoto(' 0, 10 ,0, 0,0,-5')).toEqual({
      x: 0,
      y: 10,
      z: 0,
      lookX: 0,
      lookY: 0,
      lookZ: -5,
    });
    expect(isValidPhotoPose({ x: 0, y: 0, z: 0, lookX: 0, lookY: 0, lookZ: 0 })).toBe(false);
    expect(isValidPhotoPose({ x: 0, y: 0, z: 0, lookX: 1, lookY: 0, lookZ: NaN })).toBe(false);
  });
});

describe('layers', () => {
  it('creates all world layers in the fixed order by default', async () => {
    const layers = await createLayers();
    expect(layers.map((layer) => layer.name)).toEqual([...LAYER_NAMES]);
    expect([...LAYER_NAMES]).toEqual([
      'sky',
      'terrain',
      'backdrop',
      'sea',
      'harbour',
      'buildings',
      'landmarks',
      'roads',
      'vegetation',
      'props',
      'crowd',
      'traffic',
      'markers',
    ]);
  });

  it('filters by name, keeps the order and ignores unknown names', async () => {
    const layers = await createLayers(['sea', 'nonsense', 'sky']);
    expect(layers.map((layer) => layer.name)).toEqual(['sky', 'sea']);
    expect(await createLayers([])).toEqual([]);
    expect(knownLayerNames()).toContain('texlab');
  });

  it('has a consistent budget per quality tier', () => {
    for (const settings of Object.values(CONFIG.quality)) {
      const sum = Object.values(settings.layerTriangles).reduce((a, b) => a + b, 0);
      expect(sum).toBe(settings.maxTriangles);
      expect(Object.keys(settings.layerTriangles).sort()).toEqual([...LAYER_NAMES].sort());
      expect(settings.lod.nearM).toBeLessThan(settings.lod.midM);
      expect(settings.lod.midM).toBeLessThan(settings.lod.farM);
      expect(Number.isInteger(Math.log2(settings.textureSize))).toBe(true);
    }
  });
});

describe('render statistics', () => {
  it('counts triangles, instances and draw calls of visible objects in view', () => {
    const camera = new PerspectiveCamera(50, 1, 0.1, 1000);
    camera.position.set(0, 0, 20);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const box = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    const hidden = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    hidden.visible = false;
    const behind = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    behind.position.set(0, 0, 500);
    behind.updateMatrixWorld();
    const instanced = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial(), 5);
    instanced.frustumCulled = false;
    expect(meshTriangles(box)).toBe(12);
    expect(meshTriangles(instanced)).toBe(60);
    expect(measureObjects([box, hidden, behind, instanced], camera)).toEqual({
      triangles: 72,
      drawCalls: 2,
      objects: 2,
    });
    expect(measureObjects([box, behind]).triangles).toBe(24);
  });
});
