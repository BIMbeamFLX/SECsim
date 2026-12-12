import { describe, expect, it } from 'vitest';
import { heightAt, gridFromWorld, isSea } from '../src/world/heightfield';
import {
  decodeHeights,
  decodeLandcover,
  loadWorld,
  validateBuildings,
  validateFeatures,
  validateLocations,
  validateMeta,
  validateRoads,
  worldBaseUrl,
  WorldFormatError,
} from '../src/world/load';
import { lonLatToLocal } from '../src/world/projection';
import { FIXTURE_BASE, fixtureFetch } from './helpers';

function validMeta(): Record<string, unknown> {
  return {
    version: 1,
    bbox: { west: -16.94, south: 32.63, east: -16.89, north: 32.684 },
    origin: { lon: -16.915, lat: 32.657 },
    size_m: { x: 16, z: 24 },
    grid: { cols: 3, rows: 4, cell_x_m: 8, cell_z_m: 8 },
    height: { file: 'height.u16', scale_m: 0.1, offset_m: -100 },
    landcover: { file: 'landcover.u8', classes: { '0': 'unknown', '1': 'sea' } },
    sea_level_m: 0,
    generated_at: '2026-11-20T00:00:00Z',
    sources: [{ name: 'n', license: 'l', attribution: 'a', url: 'u' }],
  };
}

describe('validateMeta', () => {
  it('accepts a valid meta', () => {
    expect(validateMeta(validMeta()).grid.cols).toBe(3);
  });

  it('rejects a wrong version', () => {
    expect(() => validateMeta({ ...validMeta(), version: 2 })).toThrow(WorldFormatError);
    expect(() => validateMeta({ ...validMeta(), version: 2 })).toThrow('meta.version');
  });

  it('rejects missing or non-numeric fields with their path', () => {
    const meta = validMeta();
    (meta.grid as Record<string, unknown>).cols = '3';
    expect(() => validateMeta(meta)).toThrow('meta.grid.cols');
    expect(() => validateMeta({ ...validMeta(), sources: undefined })).toThrow('meta.sources');
    expect(() => validateMeta(null)).toThrow(WorldFormatError);
  });

  it('rejects a grid that is not node-registered over the full extent', () => {
    const meta = validMeta();
    meta.grid = { cols: 2, rows: 3, cell_x_m: 8, cell_z_m: 8 };
    expect(() => validateMeta(meta)).toThrow('node-registered');
  });

  it('rejects an inverted bbox', () => {
    const meta = validMeta();
    meta.bbox = { west: 1, south: 0, east: 0, north: 1 };
    expect(() => validateMeta(meta)).toThrow('meta.bbox');
  });
});

describe('binary rasters', () => {
  const meta = validateMeta(validMeta());

  it('decodes little-endian uint16 heights with scale and offset', () => {
    const buffer = new ArrayBuffer(24);
    const view = new DataView(buffer);
    view.setUint16(0, 1000, true);
    view.setUint16(2, 1005, true);
    view.setUint16(22, 65535, true);
    const heights = decodeHeights(buffer, meta);
    expect(heights[0]).toBeCloseTo(0, 4);
    expect(heights[1]).toBeCloseTo(0.5, 4);
    expect(heights[11]).toBeCloseTo(6453.5, 2);
  });

  it('rejects rasters of the wrong size', () => {
    expect(() => decodeHeights(new ArrayBuffer(23), meta)).toThrow('24 bytes');
    expect(() => decodeLandcover(new ArrayBuffer(13), meta)).toThrow('12 bytes');
    expect(decodeLandcover(new ArrayBuffer(12), meta)).toHaveLength(12);
  });
});

describe('json validation', () => {
  const ring = [
    [0, 0],
    [1, 0],
    [1, 1],
  ];

  it('accepts buildings and keeps optional fields', () => {
    const [b] = validateBuildings({
      buildings: [{ id: 7, ring, holes: [ring], height_m: 6, kind: 'yes', colour: '#fff' }],
    });
    expect(b.holes).toHaveLength(1);
    expect(b.colour).toBe('#fff');
    expect(b.levels).toBeUndefined();
  });

  it('replaces only the default Lido height and defers to a future survey', () => {
    const building = { id: 'w1470235859', ring, height_m: 12, kind: 'yes' };
    const buildings = validateBuildings({ buildings: [
      { ...building, height_source: 'default' }, { ...building, height_source: 'tag' },
      { ...building, id: 'next', height_source: 'default' },
    ] });
    expect(buildings.map(b => b.height_m)).toEqual([6.8, 12, 12]);
  });

  it('rejects broken buildings', () => {
    const base = { id: 1, ring, height_m: 6, kind: 'yes' };
    expect(() => validateBuildings({ buildings: [{ ...base, ring: ring.slice(0, 2) }] })).toThrow(
      'buildings[0].ring',
    );
    expect(() => validateBuildings({ buildings: [{ ...base, height_m: 0 }] })).toThrow(
      'buildings[0].height_m',
    );
    expect(() => validateBuildings({ buildings: [{ ...base, ring: [[0, 0], [1, NaN], [1, 1]] }] }))
      .toThrow('buildings[0].ring[1][1]');
    expect(() => validateBuildings({})).toThrow('buildings.buildings');
  });

  it('validates roads', () => {
    const road = {
      id: 'r', kind: 'residential', width_m: 6, bridge: false, tunnel: false, points: ring,
    };
    expect(validateRoads({ roads: [road] })[0].kind).toBe('residential');
    expect(() => validateRoads({ roads: [{ ...road, bridge: 'no' }] })).toThrow('roads[0].bridge');
    expect(() => validateRoads({ roads: [{ ...road, points: [[0, 0]] }] })).toThrow(
      'roads[0].points',
    );
  });

  it('validates features', () => {
    const features = {
      trees: [[1, 2]],
      areas: [{ kind: 'park', ring }],
      piers: [{ line: [[0, 0], [0, 9]], width_m: 4 }],
      water: [{ ring }],
      pois: [{ name: 'p', kind: 'k', x: 1, z: 2 }],
    };
    expect(validateFeatures(features).trees).toEqual([[1, 2]]);
    expect(() => validateFeatures({ ...features, piers: [{}] })).toThrow('ring or line');
    expect(() => validateFeatures({ ...features, trees: undefined })).toThrow('features.trees');
  });

  it('passes the optional kinds and waterways on', () => {
    const ring = [[0, 0], [4, 0], [4, 4]];
    const base = { trees: [], areas: [], pois: [] };
    const plain = validateFeatures({ ...base, piers: [{ ring }], water: [{ ring }] });
    expect(plain.piers[0].kind).toBeUndefined();
    expect(plain.waterways).toBeUndefined();
    const full = validateFeatures({
      ...base,
      piers: [{ ring, kind: 'breakwater' }],
      water: [{ ring, kind: 'swimming_pool' }],
      waterways: [{ kind: 'stream', width_m: 2, points: [[0, 0], [5, 5]], tunnel: true }],
    });
    expect(full.piers[0].kind).toBe('breakwater');
    expect(full.water[0].kind).toBe('swimming_pool');
    expect(full.waterways).toEqual([
      { kind: 'stream', width_m: 2, points: [[0, 0], [5, 5]], tunnel: true, name: undefined },
    ]);
    expect(() =>
      validateFeatures({ ...base, piers: [], water: [], waterways: [{ kind: 'stream' }] }),
    ).toThrow('features.waterways[0].width_m');
  });

  it('validates locations', () => {
    const location = {
      nr: 2, name: 'Coworking', purpose: 'Base', lat: 32.65, lon: -16.91, x: 1, z: 2,
      verified: false,
    };
    expect(validateLocations({ locations: [location] })[0].nr).toBe(2);
    expect(() => validateLocations({ locations: [{ ...location, x: null }] })).toThrow(
      'locations[0].x',
    );
  });
});

describe('loadWorld', () => {
  it('selects the world directory from the query string', () => {
    const cdn = 'https://cdn.example.org/secsim/';
    expect(worldBaseUrl('', cdn, './')).toBe(`${cdn}world/`);
    expect(worldBaseUrl('?world=other', cdn, './')).toBe(`${cdn}world/`);
    // The fixture is git data and ships with the app, not with the asset server.
    expect(worldBaseUrl('?world=fixture', cdn, '/app/')).toBe('/app/world-fixture/');
  });

  it('loads the committed fixture world', async () => {
    const world = await loadWorld(FIXTURE_BASE, fixtureFetch);
    const { cols, rows } = world.meta.grid;
    expect(world.heights).toHaveLength(cols * rows);
    expect(world.landcover).toHaveLength(cols * rows);
    expect(world.buildings).toHaveLength(30);
    expect(world.roads).toHaveLength(5);
    expect(world.locations).toHaveLength(3);
    expect(world.locations.some((l) => l.nr === 2 && l.name === 'Coworking')).toBe(true);
    expect(world.features.trees.length).toBeGreaterThan(100);
  });

  it('fixture follows the contract: sea below 0, land from 0.5 m, locations on land', async () => {
    const world = await loadWorld(FIXTURE_BASE, fixtureFetch);
    const grid = gridFromWorld(world);
    let sea = 0;
    world.heights.forEach((h, i) => {
      if (world.landcover[i] === 1) {
        sea += 1;
        expect(h).toBeLessThan(0);
      } else {
        expect(h).toBeGreaterThanOrEqual(0.5 - 1e-4);
      }
    });
    expect(sea).toBeGreaterThan(1000);
    for (const location of world.locations) {
      expect(isSea(grid, location.x, location.z)).toBe(false);
      expect(heightAt(grid, location.x, location.z)).toBeGreaterThan(0.5);
      const [x, z] = lonLatToLocal(world.meta.origin, location.lon, location.lat);
      expect(x).toBeCloseTo(location.x, 1);
      expect(z).toBeCloseTo(location.z, 1);
    }
    const [xEast] = lonLatToLocal(world.meta.origin, world.meta.bbox.east, world.meta.origin.lat);
    expect(xEast * 2).toBeCloseTo(world.meta.size_m.x, 3);
  });

  it('reports a missing world with the URL', async () => {
    await expect(loadWorld('fixture:/missing/', fixtureFetch)).rejects.toThrow(
      'fixture:/missing/meta.json: HTTP 404',
    );
  });

  it('reports HTML served instead of JSON', async () => {
    const htmlFetch = async (): Promise<Response> => new Response('<!doctype html>');
    await expect(loadWorld('x/', htmlFetch)).rejects.toThrow('not valid JSON');
  });
});
