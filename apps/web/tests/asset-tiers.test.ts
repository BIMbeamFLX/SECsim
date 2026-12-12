import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractInlineWasm } from '../scripts/rapier-wasm';
import { fetchCharacterFile } from '../src/player/avatar/model';
import { fetchScooterFile } from '../src/vehicles/model';
import { creditSections, parseCredits } from '../src/ui/credits';
import { loadBackdrop } from '../src/world/layers/backdrop/format';
import {
  fetchPropIndex,
  parsePropManifest,
  pickDetailFile,
} from '../src/world/layers/props/library';
import { SURFACE_TEXTURES } from '../src/world/layers/roads/materials';
import { skyHdriUrls } from '../src/world/layers/sky/hdri';
import { TERRAIN_LAYERS } from '../src/world/layers/terrain/layers';
import { SHARED_TERRAIN_SETS, terrainSourceTier } from '../src/world/layers/terrain/material';
import { barkUrls } from '../src/world/layers/vegetation/bark';

const PROP = {
  name: 'ship',
  size_m: { x: 11, y: 41, z: 40 },
  bounds: { min: [-5, -3, -15], max: [5, 37, 24] },
  triangles: { lod0: 30000, lod1: 6000 },
  apex: [0, 37, 0],
  files: { 'lod0.glb': {}, 'lod1.glb': {}, 'lod0_512.glb': {} },
};

describe('files per quality tier', () => {
  it('loads the small bark copy for small atlas tiles, the original as fallback', () => {
    expect(barkUrls(128)).toEqual([
      'assets/textures/palm_bark/diff_512.jpg',
      'assets/textures/palm_bark/diff.jpg',
    ]);
    expect(barkUrls(800)[0]).toBe('assets/textures/palm_bark/diff_1024.jpg');
    expect(barkUrls(2048)).toEqual(['assets/textures/palm_bark/diff.jpg']);
  });

  it('asks for the sky copy of the tier width before the full file', () => {
    expect(skyHdriUrls('a/', 'day', 256)).toEqual(['a/day_256.hdr', 'a/day.hdr']);
  });

  it('picks the lighter detail level a prop offers for the tier', () => {
    const manifest = parsePropManifest(PROP);
    expect(manifest).not.toBeNull();
    if (!manifest) return;
    expect(pickDetailFile(manifest, 'low')).toBe('lod0_512.glb');
    expect(pickDetailFile(manifest, 'medium')).toBe('lod0.glb');
    expect(pickDetailFile({ ...manifest, files: [] }, 'low')).toBe('lod0.glb');
  });

  it('reads terrain sets shared with roads and harbour at the tier the others load', () => {
    for (const name of [...Object.values(SURFACE_TEXTURES), 'basalt_rock', 'concrete']) {
      expect(SHARED_TERRAIN_SETS.has(name), name).toBe(true);
    }
    const terrainOnly = TERRAIN_LAYERS.filter((layer) => !SHARED_TERRAIN_SETS.has(layer.name));
    expect(terrainOnly.length).toBeGreaterThan(5);
    expect(terrainSourceTier('calcada', 'high')).toBe('high');
    expect(terrainSourceTier('moss', 'high')).toBe('medium');
    expect(terrainSourceTier('calcada', 'medium')).toBe('medium');
  });
});

describe('shared downloads', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is fetched once per base URL', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ props: ['ship'] })));
    vi.stubGlobal('fetch', fetchMock);
    const [a, b] = await Promise.all([fetchPropIndex('once/'), fetchPropIndex('once/')]);
    expect(a).toEqual(['ship']);
    expect(b).toBe(a);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('downloads a character file once for all figures that use it', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal('fetch', fetchMock);
    const [a, b] = await Promise.all([
      fetchCharacterFile('models/x.glb'),
      fetchCharacterFile('models/x.glb'),
    ]);
    expect(a.byteLength).toBe(3);
    expect(b).toBe(a);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('downloads the scooter once for the intro and the game', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([4, 5])));
    vi.stubGlobal('fetch', fetchMock);
    const a = await fetchScooterFile('models/scooter-test.glb');
    const b = await fetchScooterFile('models/scooter-test.glb');
    expect(b).toBe(a);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reads the backdrop once per base URL unless a fetch is passed in', async () => {
    const fetchMock = vi.fn(async () => new Response('', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await loadBackdrop('backdrop-test/')).toBeNull();
    expect(await loadBackdrop('backdrop-test/')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const own = vi.fn(async () => new Response('', { status: 404 }));
    await loadBackdrop('backdrop-test/', own);
    await loadBackdrop('backdrop-test/', own);
    expect(own).toHaveBeenCalledTimes(2);
  });
});

describe('credits', () => {
  it('links the licence of the map data', () => {
    const file = parseCredits(JSON.parse(readFileSync('public/credits.json', 'utf8')));
    expect(file).not.toBeNull();
    if (!file) return;
    const data = creditSections(file).find((section) => section.heading === 'Map data');
    const osm = data?.lines[0];
    expect(osm?.licenseUrl).toBe('https://opendatacommons.org/licenses/odbl/1-0/');
  });
});

describe('rapier binary', () => {
  it('cuts the inlined base64 out of the compat module', () => {
    const code = 'x;yield EI({module_or_path:oC.toByteArray("AGFzbQEAAA==").buffer});y';
    const found = extractInlineWasm(code, 'URL');
    expect(found?.base64).toBe('AGFzbQEAAA==');
    expect(found?.code).toBe('x;yield EI({module_or_path:URL});y');
    expect(extractInlineWasm('no binary here', 'URL')).toBeNull();
  });

  it('finds the binary in the installed package', () => {
    const path = new URL(import.meta.resolve('@dimforge/rapier3d-compat'));
    const found = extractInlineWasm(readFileSync(path, 'utf8'), 'URL');
    expect(found).not.toBeNull();
    expect(Buffer.from(found?.base64 ?? '', 'base64').subarray(0, 4)).toEqual(
      Buffer.from([0, 0x61, 0x73, 0x6d]),
    );
  });
});
