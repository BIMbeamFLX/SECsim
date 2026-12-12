import { describe, expect, it } from 'vitest';
import { isTextureName } from '../src/render/texgen';
import { FRAGMENT_SPLAT } from '../src/world/layers/terrain/shader.glsl';
import {
  TERRAIN_LAYERS,
  layerTint,
  srgbByteToLinear,
  terrainLayerGlsl,
} from '../src/world/layers/terrain/layers';
import {
  flipRows,
  measureMeanLinear,
  packNormalRoughAo,
  writeHeightAlpha,
} from '../src/world/layers/terrain/pixels';

const rgba = (pixels: number[][]): Uint8Array => Uint8Array.from(pixels.flat());

describe('terrain layers', () => {
  it('keeps poios in the bay and replaces their repeating risers on the airport coast', () => {
    const coast = FRAGMENT_SPLAT.replace(
      /#ifdef SEC_AIRPORT_COAST([\s\S]*?)(?:#else[\s\S]*?)?#endif/g, '$1',
    );
    expect(FRAGMENT_SPLAT).toContain('fract(secPh)');
    expect(coast).not.toContain('secPh');
    expect(coast).toContain('secBrush');
    expect(coast.indexOf('secSpec *= 0.035')).toBeGreaterThan(coast.indexOf('secWet'));
    expect(coast).toContain('secRough = max(secRough, 0.92)');
  });

  it('fall back to generated sets and keep the rock layers adjacent', () => {
    const ids = TERRAIN_LAYERS.map((spec) => spec.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const spec of TERRAIN_LAYERS) expect(isTextureName(spec.fallback)).toBe(true);
    expect(ids.indexOf('COAST')).toBe(ids.indexOf('BASALT') + 1);
  });

  it('keep ground cover matt and rock dark', () => {
    const byId = Object.fromEntries(TERRAIN_LAYERS.map((spec) => [spec.id, spec]));
    for (const id of ['LAWN', 'GRASS', 'SPARSE', 'MOSS']) {
      expect(byId[id].specular).toBeLessThanOrEqual(0.2);
      expect(byId[id].roughMin).toBeGreaterThanOrEqual(0.85);
      expect(byId[id].target[1]).toBeGreaterThan(byId[id].target[0]);
    }
    for (const id of ['BASALT', 'COAST', 'SAND', 'PEBBLE']) {
      expect(Math.max(...byId[id].target)).toBeLessThan(100);
    }
  });

  it('steers the mean colour of a texture to the target', () => {
    const spec = { ...TERRAIN_LAYERS[0], target: [100, 100, 100] as const };
    const target = srgbByteToLinear(100);
    const full = layerTint([target * 2, target, target / 2], { ...spec, steer: 1 });
    expect(full[0]).toBeCloseTo(0.5, 5);
    expect(full[1]).toBeCloseTo(1, 5);
    expect(full[2]).toBeCloseTo(2, 5);
    expect(layerTint([0.5, 0.1, 0.01], { ...spec, steer: 0 })).toEqual([1, 1, 1]);
    const clamped = layerTint([1e-6, 1, 1], { ...spec, steer: 1 });
    expect(clamped[0]).toBe(4);
    expect(clamped[1]).toBeGreaterThanOrEqual(0.15);
  });

  it('emits one shader constant per layer', () => {
    const glsl = terrainLayerGlsl();
    expect(glsl).toContain(`#define SEC_N ${TERRAIN_LAYERS.length}`);
    TERRAIN_LAYERS.forEach((spec, index) => {
      expect(glsl).toContain(`#define SEC_L_${spec.id} ${index}`);
    });
    const list = /SEC_SPEC\[SEC_N\] = float\[SEC_N\]\(([^)]*)\)/.exec(glsl)?.[1] ?? '';
    const values = list.split(', ');
    expect(values).toHaveLength(TERRAIN_LAYERS.length);
    for (const value of values) expect(value).toMatch(/^\d+\.\d+$/);
  });
});

describe('terrain pixels', () => {
  it('flips rows', () => {
    const pixels = rgba([
      [1, 1, 1, 1],
      [2, 2, 2, 2],
      [3, 3, 3, 3],
      [4, 4, 4, 4],
    ]);
    flipRows(pixels, 2);
    expect([...pixels]).toEqual([3, 3, 3, 3, 4, 4, 4, 4, 1, 1, 1, 1, 2, 2, 2, 2]);
  });

  it('averages colour in linear light', () => {
    const pixels = new Uint8Array(4 * 7 * 2);
    pixels.set([255, 255, 255, 255], 0);
    const mean = measureMeanLinear(pixels);
    expect(mean[0]).toBeCloseTo(0.5, 5);
    expect(measureMeanLinear(new Uint8Array(0))).toEqual([0, 0, 0]);
  });

  it('writes a height estimate from luminance into alpha', () => {
    const pixels = new Uint8Array(4 * 100);
    for (let i = 0; i < 100; i += 1) pixels.fill(i < 50 ? 60 : 180, i * 4, i * 4 + 3);
    writeHeightAlpha(pixels);
    expect(pixels[3]).toBeLessThan(100);
    expect(pixels[4 * 99 + 3]).toBeGreaterThan(155);
    expect(pixels[0]).toBe(60);
    const flat = new Uint8Array(4 * 4).fill(90);
    writeHeightAlpha(flat);
    expect(Math.abs(flat[3] - 128)).toBeLessThanOrEqual(1);
  });

  it('packs normal xy, roughness and occlusion', () => {
    const normal = rgba([[10, 20, 250, 255]]);
    const arm = rgba([[200, 150, 0, 255]]);
    expect([...packNormalRoughAo(normal, arm)]).toEqual([10, 20, 150, 200]);
  });
});
