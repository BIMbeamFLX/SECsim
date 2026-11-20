import { describe, expect, it } from 'vitest';
import {
  FILE_TEXTURE_SIZE,
  parseTextureManifest,
  pickTextureFiles,
} from '../src/render/texfiles';
import { createTextureRegistry } from '../src/render/textures';

const files = (suffix: string) => ({
  map: `grass/diff${suffix}.jpg`,
  normalMap: `grass/nor${suffix}.jpg`,
  arm: `grass/arm${suffix}.jpg`,
});

const entry = (over: Record<string, unknown> = {}) => ({
  asset: 'leafy_grass',
  source: 'polyhaven',
  license: 'CC0-1.0',
  repeatMeters: 2,
  mean: [90, 100, 50],
  sizes: { 2048: files(''), 1024: files('_1024'), 512: files('_512') },
  ...over,
});

describe('texture manifest', () => {
  it('parses the manifest written by tools/assets', () => {
    const manifest = parseTextureManifest({ version: 1, textures: { grass: entry() } });
    expect(manifest).not.toBeNull();
    const grass = manifest?.textures.grass;
    expect(grass?.repeatMeters).toBe(2);
    expect(grass?.mean).toEqual([90, 100, 50]);
    expect(Object.keys(grass?.sizes ?? {})).toEqual(['512', '1024', '2048']);
    expect(grass?.license).toBe('CC0-1.0');
  });

  it('rejects what is not a manifest', () => {
    expect(parseTextureManifest(null)).toBeNull();
    expect(parseTextureManifest([])).toBeNull();
    expect(parseTextureManifest({ textures: 3 })).toBeNull();
  });

  it('drops sets with unsafe paths, bad names or bad sizes', () => {
    const escape = { ...files(''), map: '../secret.jpg' };
    const remote = { ...files(''), arm: 'https://evil.example/arm.jpg' };
    const manifest = parseTextureManifest({
      textures: {
        good: entry(),
        'Bad Name': entry(),
        escape: entry({ sizes: { 512: escape } }),
        remote: entry({ sizes: { 512: remote } }),
        flat: entry({ repeatMeters: 0 }),
        empty: entry({ sizes: {} }),
        partial: entry({ sizes: { 512: files('_512'), 1024: escape } }),
        plain: entry({ mean: 'green' }),
      },
    });
    expect(Object.keys(manifest?.textures ?? {}).sort()).toEqual(['good', 'partial', 'plain']);
    expect(Object.keys(manifest?.textures.partial.sizes ?? {})).toEqual(['512']);
    expect(manifest?.textures.plain.mean).toBeNull();
  });

  it('picks the files of a quality tier', () => {
    const grass = parseTextureManifest({ textures: { grass: entry() } })?.textures.grass;
    if (!grass) throw new Error('manifest did not parse');
    expect(pickTextureFiles(grass, FILE_TEXTURE_SIZE.low).size).toBe(512);
    expect(pickTextureFiles(grass, FILE_TEXTURE_SIZE.medium).files.map).toBe('grass/diff_1024.jpg');
    expect(pickTextureFiles(grass, FILE_TEXTURE_SIZE.high).files.arm).toBe('grass/arm.jpg');
    expect(pickTextureFiles(grass, 1500).size).toBe(1024);
    expect(pickTextureFiles(grass, 100).size).toBe(512);
  });
});

describe('texture registry without downloaded assets', () => {
  it('generates sets, packs ao, roughness and metalness into one texture', async () => {
    const registry = createTextureRegistry();
    const set = registry.get('grass', 'low');
    expect(set.source).toBe('procedural');
    expect(set.aoMap).toBe(set.roughnessMap);
    expect(set.metalnessMap).toBe(set.roughnessMap);
    expect(registry.get('grass', 'low')).toBe(set);
    await expect(set.ready).resolves.toBeUndefined();
    await expect(registry.whenIdle()).resolves.toBeUndefined();
    registry.dispose();
  });

  it('knows no file-only names and stays usable when the manifest is missing', async () => {
    const registry = createTextureRegistry();
    expect(await registry.loadOverrides('http://127.0.0.1:9/none/')).toEqual([]);
    expect(registry.has('grass_lawn')).toBe(false);
    expect(registry.has('basalt_rock')).toBe(true);
    expect(() => registry.get('grass_lawn')).toThrow(/Unknown texture set/);
    registry.dispose();
  });
});
