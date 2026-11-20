import { describe, expect, it } from 'vitest';
import {
  generateTexturePixels,
  isTextureName,
  normalsFromHeight,
  TEXTURE_NAMES,
  textureRepeatMeters,
} from '../src/render/texgen';

const SIZE = 64;

/**
 * Colour jump across the tile border relative to the largest jump between any two neighbouring
 * inner rows or columns. A periodic pattern stays near or below 1.
 */
function seamRatio(pixels: Uint8Array, size: number): number {
  const jump = (k: number, vertical: boolean): number => {
    const next = (k + 1) % size;
    let sum = 0;
    for (let i = 0; i < size; i += 1) {
      for (let c = 0; c < 3; c += 1) {
        const a = vertical ? (i * size + k) * 4 + c : (k * size + i) * 4 + c;
        const b = vertical ? (i * size + next) * 4 + c : (next * size + i) * 4 + c;
        sum += Math.abs(pixels[a] - pixels[b]);
      }
    }
    return sum;
  };
  let ratio = 0;
  for (const vertical of [true, false]) {
    let inner = 1;
    for (let k = 0; k < size - 1; k += 1) inner = Math.max(inner, jump(k, vertical));
    ratio = Math.max(ratio, jump(size - 1, vertical) / inner);
  }
  return ratio;
}

describe('texture generator', () => {
  it('knows the required names', () => {
    const required = [
      'asphalt',
      'cobble_basalt',
      'calcada',
      'concrete',
      'plaster',
      'roof_tile',
      'basalt_rock',
      'soil',
      'grass',
      'forest_floor',
      'sand_dark',
      'pebbles',
      'wood',
      'water_normal',
    ];
    for (const name of required) expect(isTextureName(name)).toBe(true);
    expect(isTextureName('marble')).toBe(false);
  });

  it.each(TEXTURE_NAMES)('%s: valid, deterministic and seamless', (name) => {
    const a = generateTexturePixels(name, SIZE);
    const b = generateTexturePixels(name, SIZE);
    expect(a.size).toBe(SIZE);
    expect(a.repeatMeters).toBe(textureRepeatMeters(name));
    expect(a.repeatMeters).toBeGreaterThan(0);
    for (const pixels of [a.albedo, a.normal, a.orm]) {
      expect(pixels.length).toBe(SIZE * SIZE * 4);
    }
    expect(Buffer.from(a.albedo).equals(Buffer.from(b.albedo))).toBe(true);
    expect(Buffer.from(a.normal).equals(Buffer.from(b.normal))).toBe(true);

    let variation = 0;
    let badNormals = 0;
    let badPixels = 0;
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      const nx = a.normal[i * 4] / 127.5 - 1;
      const ny = a.normal[i * 4 + 1] / 127.5 - 1;
      const nz = a.normal[i * 4 + 2] / 127.5 - 1;
      const length = Math.hypot(nx, ny, nz);
      if (length < 0.97 || length > 1.03 || nz <= 0) badNormals += 1;
      if (a.albedo[i * 4 + 3] !== 255 || a.orm[i * 4 + 2] !== 0) badPixels += 1;
      variation += Math.abs(a.normal[i * 4] - 128) + Math.abs(a.normal[i * 4 + 1] - 128);
    }
    expect(badNormals).toBe(0);
    expect(badPixels).toBe(0);
    expect(variation).toBeGreaterThan(0);
    expect(seamRatio(a.albedo, SIZE)).toBeLessThan(1.25);
    expect(seamRatio(a.normal, SIZE)).toBeLessThan(1.25);
  });

  it('rejects sizes that are not a power of two', () => {
    expect(() => generateTexturePixels('grass', 100)).toThrow();
    expect(() => generateTexturePixels('grass', 32)).toThrow();
  });

  it('derives normals that lean away from a slope and wrap around', () => {
    const size = 8;
    const height = new Float32Array(size * size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) height[y * size + x] = Math.sin((x / size) * Math.PI * 2);
    }
    const normal = normalsFromHeight(height, size, 1);
    const at = (x: number, y: number, c: number): number => normal[(y * size + x) * 4 + c];
    expect(at(0, 3, 0)).toBeLessThan(120);
    expect(at(4, 3, 0)).toBeGreaterThan(136);
    expect(at(0, 3, 1)).toBe(128);
    expect(at(2, 0, 0)).toBe(at(2, 7, 0));
  });
});
