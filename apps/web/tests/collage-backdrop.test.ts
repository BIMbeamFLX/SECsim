import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  afterIslandSwitch,
  arrivalIsland,
  ISLAND_SWITCH_SHOT,
  shiftedPatch,
} from '../src/cinematic/scenes/approach/island';
import type { AirportPatch } from '../src/cinematic/scenes/approach/airport';
import { ROUTE_SHOTS } from '../src/cinematic/scenes/approach/flight';
import { cutBackdrop } from '../src/cinematic/scenes/approach/sky';
import { INTRO_WARM_VIEWS } from '../src/cinematic/shots';
import { CONFIG } from '../src/config';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import { preferredIsland } from '../src/world/layers/backdrop';
import {
  COLLAGE_SEA_MARGIN_M,
  COVER,
  cropRaster,
  decodeCollage,
  landWindow,
  loadCollage,
  parseCollageRoads,
  parsePatches,
  patchOffset,
  prefetchCollage,
  SECTION,
  validateCollageMeta,
  type CollageMeta,
  type CollageRoads,
} from '../src/world/layers/backdrop/collage';
import { buildApron } from '../src/world/layers/backdrop/apron';
import { buildCoverPixels, coverChannel } from '../src/world/layers/backdrop/cover';
import {
  BEND_MIN_DEG,
  buildExpressway,
  EXPRESSWAY,
  planWithRoads,
  portalPose,
  ribbonVertices,
  roundBends,
} from '../src/world/layers/backdrop/expressway';
import { HOUSE_STRIDE, placeFillerHouses } from '../src/world/layers/backdrop/houses';
import {
  BACKDROP_TIERS,
  cloudShareAt,
  terrainBudget,
  terrainEdge,
} from '../src/world/layers/backdrop/island';
import {
  LIGHT_BAY_CLEARANCE_M,
  LIGHT_STRIDE,
  placeLights,
} from '../src/world/layers/backdrop/lights';
import { prepareSurface, type Bay } from '../src/world/layers/backdrop/surface';
import {
  islandControl,
  registerIslandControl,
  type IslandControl,
} from '../src/world/layers/backdrop/switch';
import { buildTiles, mergeTiles, planTiles } from '../src/world/layers/backdrop/tiles';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const ORIGIN = { lon: -16.915, lat: 32.657 };

function meta(cols: number, rows: number): Record<string, unknown> {
  return {
    version: 1,
    kind: 'collage',
    origin: ORIGIN,
    grid: { cols, rows, cell_m: 25, x0_m: -100, z0_m: -100 },
    height: { file: 'height.u16', scale_m: 0.1, offset_m: -100 },
    landcover: { file: 'landcover.u8' },
    town: { file: 'town.u8', cols: 2, rows: 2, cell_m: 32, x0_m: 0, z0_m: 0 },
    files: { patches: 'patches.json', roads: 'roads.json' },
    sea_level_m: 0,
  };
}

/** Heights in metres to height.u16 bytes. */
function u16(heights: number[]): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(heights.length * 2));
  heights.forEach((h, i) => view.setUint16(i * 2, Math.round((h + 100) / 0.1), true));
  return view.buffer;
}

const ROADS_DOC = {
  version: 1,
  section_types: { '0': 'road', '1': 'tunnel', '2': 'viaduct', '3': 'gallery' },
  links: [
    {
      id: 7,
      kind: 'ring',
      // Outside a 1 km bay: road, viaduct over a valley, tunnel, road again.
      points: [
        [2000, 0, 50],
        [2025, 0, 50],
        [2050, 0, 50],
        [2075, 0, 50],
        [2100, 0, 50],
        [2125, 0, 50],
        [2150, 0, 50],
        [2175, 0, 50],
        [2200, 0, 50],
      ],
      section: [0, 2, 2, 2, 2, 1, 1, 1, 0],
    },
    {
      id: 8,
      kind: 'real',
      points: [
        [0, 0, 5],
        [25, 0, 5],
      ],
      section: [0, 0],
    },
  ],
  tunnels: [
    { link: 7, portal_a: [2125, 0], portal_b: [2175, 0] },
    { link: 8, portal_a: [0, 0], portal_b: [25, 0] },
  ],
  local_roads: [
    { patch: 'x', rank: 1, ref: 'ER1', tunnel: false, bridge: false,
      points: [[3000, 0], [3050, 0]] },
    { patch: 'x', rank: 3, ref: '', tunnel: false, bridge: false,
      points: [[3000, 50], [3050, 50]] },
  ],
};

const BAY = { halfX: 1000, halfZ: 1000 };

describe('collage format', () => {
  it('validates the meta and rejects another kind', () => {
    const m = validateCollageMeta(meta(4, 3));
    expect(m.grid.cell_m).toBe(25);
    expect(m.town.cols).toBe(2);
    expect(() => validateCollageMeta({ ...meta(4, 3), kind: 'world' })).toThrow();
    expect(() => validateCollageMeta({ ...meta(4, 3), grid: { cols: 1 } })).toThrow();
  });

  it('crops the raster to the land plus a sea margin', () => {
    const cols = 200;
    const rows = 120;
    const heights = new Float32Array(cols * rows).fill(-20);
    for (let r = 50; r < 60; r += 1) for (let c = 90; c < 110; c += 1) heights[r * cols + c] = 30;
    const w = landWindow(heights, cols, rows, 0, 10);
    expect(w).toEqual({ col0: 80, row0: 40, cols: 40, rows: 30 });
    const cropped = cropRaster(heights, cols, w, (n) => new Float32Array(n));
    expect(cropped[10 * 40 + 10]).toBe(30);
    expect(cropped[0]).toBe(-20);
    // Without land the raster stays whole.
    expect(landWindow(new Float32Array(12).fill(-1), 4, 3, 0, 2)).toEqual({
      col0: 0,
      row0: 0,
      cols: 4,
      rows: 3,
    });
  });

  it('decodes heights and landcover on the same cropped nodes', () => {
    const margin = Math.ceil(COLLAGE_SEA_MARGIN_M / 25);
    const cols = margin * 2 + 3;
    const rows = margin * 2 + 3;
    const heights = new Array(cols * rows).fill(-30);
    const cover = new Uint8Array(cols * rows).fill(COVER.sea);
    const land = (margin + 1) * cols + margin + 1;
    heights[land] = 412.3;
    cover[land] = COVER.laurel;
    const m = validateCollageMeta(meta(cols, rows)) as CollageMeta;
    const { grid, cover: cropped } = decodeCollage(m, u16(heights), cover.buffer);
    // One land node: the window is that node plus the margin on every side.
    expect(grid.cols).toBe(2 * margin + 1);
    expect(grid.rows).toBe(2 * margin + 1);
    expect(grid.x0).toBe(-100 + 25);
    const centre = margin * grid.cols + margin;
    expect(grid.heights[centre]).toBeCloseTo(412.3, 1);
    expect(cropped[centre]).toBe(COVER.laurel);
    expect(() => decodeCollage(m, u16([1, 2]), cover.buffer)).toThrow();
  });

  it('parses roads, tunnels, local roads and patch offsets', () => {
    const roads = parseCollageRoads(ROADS_DOC);
    expect(roads.links[0].section[1]).toBe(SECTION.viaduct);
    expect(roads.links[0].section[5]).toBe(SECTION.tunnel);
    expect(roads.links[0].points[2]).toBe(50);
    expect(roads.tunnels[0].a).toEqual([2125, 0]);
    expect(roads.local[1].rank).toBe(3);
    const patches = parsePatches({
      patches: [{ name: 'airport', offset_m: { dx: -5875, dz: 3225 }, core_rect_m: [1, 2, 3, 4] }],
    });
    expect(patchOffset(patches, 'airport')).toEqual([-5875, 3225]);
    expect(patchOffset(patches, 'nowhere')).toEqual([0, 0]);
    expect(patches[0].core).toEqual([1, 2, 3, 4]);
  });

  it('loads nothing without a bake or for another origin', async () => {
    const missing = async (): Promise<Response> => new Response('no', { status: 404 });
    expect(await loadCollage('x/', ORIGIN, missing)).toBeNull();
    const html = async (): Promise<Response> => new Response('<!doctype html>');
    expect(await loadCollage('x/', ORIGIN, html)).toBeNull();
    const other = async (): Promise<Response> =>
      new Response(JSON.stringify({ ...meta(4, 3), origin: { lon: 0, lat: 0 } }));
    expect(await loadCollage('x/', ORIGIN, other)).toBeNull();
  });

  it('chooses the collage unless ?island=real asks for the real island', () => {
    expect(preferredIsland('')).toBe('collage');
    expect(preferredIsland('?island=real&time=9')).toBe('real');
  });

  it('fetches the files ahead once, not again after a quality switch', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string): Promise<Response> => {
      urls.push(url);
      return url.endsWith('meta.json')
        ? new Response(JSON.stringify(meta(4, 3)))
        : new Response(new Uint8Array(4));
    });
    const metas = (): number => urls.filter((url) => url.endsWith('meta.json')).length;
    try {
      prefetchCollage('ahead/');
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(urls.length).toBeGreaterThan(1);
      // The first build takes the responses; the layer built after a switch prefetches again.
      await loadCollage('ahead/', ORIGIN).catch(() => null);
      expect(metas()).toBe(1);
      prefetchCollage('ahead/');
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(metas()).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('collage landcover map', () => {
  it('spreads each class into its channel and blurs the edges', () => {
    expect(coverChannel(COVER.laurel)).toBe(0);
    expect(coverChannel(COVER.urban)).toBe(-1);
    const cols = 9;
    const rows = 5;
    const cover = new Uint8Array(cols * rows).fill(COVER.grass);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < 4; c += 1) cover[r * cols + c] = COVER.laurel;
    }
    const pixels = buildCoverPixels(cover, cols, rows, 1);
    const at = (c: number, r: number, ch: number): number => pixels[(r * cols + c) * 4 + ch];
    expect(at(0, 2, 0)).toBe(255);
    expect(at(8, 2, 3)).toBe(255);
    // Next to the edge a third of the 3 x 3 box is the other class.
    expect(at(3, 2, 0)).toBe(Math.round((2 / 3) * 255));
    expect(at(4, 2, 0)).toBe(Math.round((1 / 3) * 255));
    for (let i = 0; i < cols * rows; i += 1) {
      expect(pixels[i * 4] + pixels[i * 4 + 3]).toBeGreaterThanOrEqual(254);
    }
  });
});

describe('collage roads as far meshes', () => {
  const roads: CollageRoads = parseCollageRoads(ROADS_DOC);
  const arrays = buildExpressway(roads, { bay: BAY, groundAt: () => 10, localRank: 2 });

  it('builds nothing inside the bay and stays within the network', () => {
    for (let i = 0; i < arrays.positions.length; i += 3) {
      const x = arrays.positions[i];
      const z = arrays.positions[i + 2];
      expect(Math.abs(x) > BAY.halfX || Math.abs(z) > BAY.halfZ).toBe(true);
      expect(x).toBeGreaterThan(1980);
      expect(x).toBeLessThan(3060);
    }
    expect(arrays.indices.length % 3).toBe(0);
    expect(Math.max(...arrays.indices)).toBeLessThan(arrays.positions.length / 3);
  });

  it('puts piers under viaducts, portals at tunnel ends and no deck in the tunnel', () => {
    let pierFoot = false;
    let portalTop = false;
    let inTunnel = false;
    for (let i = 0; i < arrays.positions.length; i += 3) {
      const x = arrays.positions[i];
      const y = arrays.positions[i + 1];
      if (x > 2050 && x < 2100 && y < 10) pierFoot = true;
      if (Math.abs(x - 2125) < 3 && y > 50 + EXPRESSWAY.portalHeightM - 0.5) portalTop = true;
      if (x > 2135 && x < 2165) inTunnel = true;
    }
    expect(pierFoot).toBe(true);
    expect(portalTop).toBe(true);
    expect(inTunnel).toBe(false);
    expect(portalPose(roads.links[0].points, 2125, 0)?.y).toBe(50);
    expect(portalPose(roads.links[0].points, 9000, 0)).toBeNull();
  });

  it('rounds sharp bends and keeps the original vertices', () => {
    // A hairpin: 25 m east, then 25 m back west, 15 m further south.
    const line = new Float32Array([0, 0, 25, 0, 25, 15, 0, 15]);
    const { points, source } = roundBends(line, 2);
    expect(points.length / 2).toBeGreaterThan(4);
    expect(source.length).toBe(points.length / 2);
    for (let i = 0; i < 4; i += 1) {
      const at = source.indexOf(i);
      expect([points[at * 2], points[at * 2 + 1]]).toEqual([line[i * 2], line[i * 2 + 1]]);
    }
    // No vertex of the rounded line turns as sharply as the raw corner.
    const heading = (i: number): number =>
      Math.atan2(points[i * 2 + 3] - points[i * 2 + 1], points[i * 2 + 2] - points[i * 2]);
    let sharpest = 0;
    for (let i = 1; i < points.length / 2 - 1; i += 1) {
      const turn = heading(i) - heading(i - 1);
      sharpest = Math.max(sharpest, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))));
    }
    expect((sharpest * 180) / Math.PI).toBeLessThan(80);
    // Gentle bends stay as they are.
    const rise = 25 * Math.tan(((BEND_MIN_DEG - 5) * Math.PI) / 180);
    const gentle = new Float32Array([0, 0, 25, 0, 50, rise]);
    expect(roundBends(gentle, 2).points).toEqual(gentle);
  });

  it('builds mountain roads narrower, with a retaining wall where they stand above the ground', () => {
    const doc = {
      ...ROADS_DOC,
      links: [
        {
          id: 9,
          kind: 'mountain',
          points: [
            [2000, 0, 12],
            [2025, 0, 13],
            [2050, 0, 14],
          ],
          section: [0, 0, 0],
        },
      ],
      tunnels: [],
      local_roads: [],
    };
    const ground = (x: number): number => (x < 2010 ? 12 : 10);
    const built = buildExpressway(parseCollageRoads(doc), {
      bay: BAY,
      groundAt: (x) => ground(x),
      localRank: -1,
      furniture: 'none',
    });
    let maxZ = 0;
    let wallFoot = false;
    for (let i = 0; i < built.positions.length; i += 3) {
      maxZ = Math.max(maxZ, Math.abs(built.positions[i + 2]));
      const x = built.positions[i];
      if (x > 2010 && built.positions[i + 1] <= 10 - EXPRESSWAY.wallFootM + 1e-3) wallFoot = true;
    }
    expect(maxZ).toBeCloseTo(EXPRESSWAY.mountainWidthM / 2, 3);
    expect(wallFoot).toBe(true);
  });

  it('keeps a mountain road on a cross slope above the ground under both edges', () => {
    const doc = {
      ...ROADS_DOC,
      links: [
        {
          id: 9,
          kind: 'mountain',
          // Along +x on a slope rising 1:1 towards +z (left of the direction), the line at
          // the centre ground; a 6 m ridge across the road between the second and third vertex.
          points: [
            [2000, 0, 50],
            [2025, 0, 50],
            [2050, 0, 50],
            [2075, 0, 50],
          ],
          section: [0, 0, 0, 0],
        },
      ],
      tunnels: [],
      local_roads: [],
    };
    const ground = (x: number, z: number): number =>
      50 + z + Math.max(0, 6 - Math.abs(x - 2037.5) * 2);
    const built = buildExpressway(parseCollageRoads(doc), {
      bay: BAY,
      groundAt: ground,
      localRank: -1,
      // Walls and deck only: guard walls and rock cuts are tested in road-detail.test.ts.
      furniture: 'none',
    });
    const half = EXPRESSWAY.mountainWidthM / 2;
    const asphalt: number[][] = [];
    for (let i = 0; i < built.positions.length; i += 3) {
      if (built.colors[i] < 0.1) {
        asphalt.push([built.positions[i], built.positions[i + 1], built.positions[i + 2]]);
      }
    }
    // Every deck corner clears the ground under it, the uphill edge included.
    for (const [x, y, z] of asphalt) {
      expect(y).toBeGreaterThanOrEqual(ground(x, z) + EXPRESSWAY.groundLiftM - 1e-3);
    }
    // The ribbon clears the ridge between its vertices too.
    const deck = asphalt.filter(([, , z]) => z > 0).sort((a, b) => a[0] - b[0]);
    const at = (x: number): number => {
      const k = deck.findIndex((v) => v[0] >= x);
      const [a, b] = [deck[k - 1], deck[k]];
      return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    };
    expect(at(2037.5)).toBeGreaterThanOrEqual(ground(2037.5, half) + EXPRESSWAY.groundLiftM - 1e-3);
    // Walls stand on the downhill side; uphill only where the ridge lifts the road. Every
    // drawn wall foot lies in the ground under its edge.
    const feet = Array.from(new Set(built.indices)).filter((v) => built.colors[v * 3] > 0.1);
    expect(feet.length).toBeGreaterThan(0);
    for (const v of feet) {
      const [x, y, z] = [v * 3, v * 3 + 1, v * 3 + 2].map((k) => built.positions[k]);
      expect(y).toBeCloseTo(ground(x, z) - EXPRESSWAY.wallFootM, 3);
      if (x < 2010 || x > 2065) expect(z).toBeLessThan(0);
    }
  });

  it('collapses straight runs of the ribbon but keeps bends and section changes', () => {
    const n = 12;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      p[i * 3] = i * 25;
      p[i * 3 + 1] = i < 8 ? 0 : (i - 7) * 20; // a bend after vertex 7
      p[i * 3 + 2] = 10 + i;
    }
    const section = new Uint8Array(n);
    section[10] = SECTION.viaduct;
    const top = p.filter((_, k) => k % 3 === 2);
    const keep = ribbonVertices(p, section, top, new Float32Array(n).fill(Number.NaN));
    expect(Array.from(keep)).toEqual([1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1]);
  });

  it('draws core main roads only up to the rank of the tier', () => {
    const none = buildExpressway(roads, { bay: BAY, groundAt: () => 10, localRank: -1 });
    const all = buildExpressway(roads, { bay: BAY, groundAt: () => 10, localRank: 3 });
    expect(none.indices.length).toBeLessThan(arrays.indices.length);
    expect(all.indices.length).toBeGreaterThan(arrays.indices.length);
  });
});

describe('collage night lights', () => {
  const town = {
    cols: 4,
    rows: 1,
    cellM: 32,
    x0: 1050,
    z0: 0,
    counts: new Uint8Array([3, 0, 9, 1]),
  };
  it('lights built-up cells and lamps outside tunnels, clear of the bay', () => {
    const roads = parseCollageRoads(ROADS_DOC);
    const lights = placeLights(town, roads, {
      bay: BAY,
      groundAt: () => 20,
      maxLights: 1000,
      seed: 1,
    });
    expect(lights.length % LIGHT_STRIDE).toBe(0);
    let lamps = 0;
    for (let o = 0; o < lights.length; o += LIGHT_STRIDE) {
      const x = lights[o];
      const z = lights[o + 2];
      const out = Math.hypot(Math.max(Math.abs(x) - BAY.halfX, 0), Math.max(Math.abs(z) - 1000, 0));
      expect(out).toBeGreaterThanOrEqual(LIGHT_BAY_CLEARANCE_M);
      // No lamp inside the tunnel between its portals.
      if (z === 0 && x > 2130 && x < 2170) throw new Error('lamp in the tunnel');
      if (x >= 2000) {
        lamps += 1;
        expect(lights[o + 4]).toBe(1);
      } else {
        expect(lights[o + 4]).toBeLessThan(0.71);
      }
    }
    expect(lamps).toBeGreaterThan(0);
    // The first cell lies inside the bay clearance, the second is empty: two cells are lit.
    const cells = Array.from({ length: lights.length / LIGHT_STRIDE }, (_, i) => lights[i * 5])
      .filter((x) => x < 2000);
    expect(cells.length).toBe(2);
  });

  it('thins evenly to the limit', () => {
    const many = { ...town, cols: 50, x0: 2000, counts: new Uint8Array(50).fill(2) };
    const options = { bay: BAY, groundAt: () => 20, maxLights: 10, seed: 2 };
    const lights = placeLights(many, null, options);
    expect(lights.length / LIGHT_STRIDE).toBe(10);
  });
});

describe('collage island build helpers', () => {
  it('merges tiles into blocks with offset indices', () => {
    const cols = 140;
    const rows = 70;
    const heights = new Float32Array(cols * rows).fill(50);
    const grid = { cols, rows, cellM: 25, x0: 0, z0: 0, heights, seaLevel: 0 };
    const surface = prepareSurface(grid, null);
    const plan = planTiles(grid, surface, null, 1e9);
    const tiles = buildTiles(grid, surface, plan);
    const blocks = mergeTiles(tiles, 2);
    expect(tiles.length).toBe(6);
    expect(blocks.length).toBe(2);
    const triangles = (n: number): number => n / 3;
    const total = tiles.reduce((sum, t) => sum + triangles(t.indices.length), 0);
    expect(blocks.reduce((sum, b) => sum + triangles(b.indices.length), 0)).toBe(total);
    for (const block of blocks) {
      expect(Math.max(...block.indices)).toBeLessThan(block.positions.length / 3);
    }
  });

  it('puts filler houses in the ring around the bay, never inside a core', () => {
    const cols = 200;
    const rows = 200;
    const heights = new Float32Array(cols * rows).fill(60);
    const grid = { cols, rows, cellM: 25, x0: -2500, z0: -2500, heights, seaLevel: 0 };
    const bay: Bay = { halfX: 500, halfZ: 500, heightAt: () => 60 };
    const core = [500, -1600, 1600, 1600] as const;
    const houses = placeFillerHouses(grid, bay, [core], 7, 100000);
    expect(houses.length).toBeGreaterThan(HOUSE_STRIDE * 50);
    for (let o = 0; o < houses.length; o += HOUSE_STRIDE) {
      const x = houses[o];
      const z = houses[o + 2];
      expect(x >= core[0] && x <= core[2] && z >= core[1] && z <= core[3]).toBe(false);
      const out = Math.hypot(Math.max(Math.abs(x) - 500, 0), Math.max(Math.abs(z) - 500, 0));
      expect(out).toBeGreaterThan(0);
      expect(out).toBeLessThan(1100);
    }
    expect(placeFillerHouses(grid, bay, [core], 7, 100000)).toEqual(houses);
    expect(placeFillerHouses(grid, bay, [core], 7, 10).length).toBe(10 * HOUSE_STRIDE);
  });

  it('thins the cloud belt at night and builds it up in the afternoon', () => {
    expect(cloudShareAt(3)).toBeLessThan(cloudShareAt(15));
    expect(cloudShareAt(15)).toBeLessThanOrEqual(1.1);
    expect(cloudShareAt(23)).toBeGreaterThan(0.5);
  });
});

describe('island switch of the intro', () => {
  it('switches in the cabin shot of the base turn, after the coast pass', () => {
    expect(ISLAND_SWITCH_SHOT).toBe('s16');
    expect(afterIslandSwitch('s12')).toBe(false);
    expect(afterIslandSwitch('s15')).toBe(false);
    for (const id of ['s16', 's17', 's18', 's19', 's20', 's25a', 's27']) {
      expect(afterIslandSwitch(id)).toBe(true);
    }
    // The cabin shot lies in the base turn, before the plane rolls out onto final.
    expect(ROUTE_SHOTS.s16.mark).toBe('finalStartS');
    expect(ROUTE_SHOTS.s16.offsetS + 5).toBeLessThan(0);
  });

  it('hands out the airport patch in the collage frame', () => {
    const patch = {
      object: new Group(),
      bounds: [100, -50, 300, 50],
      runway: { start: [0, 0], end: [10, 0] },
      groundAt: (x: number) => x,
      pavementAt: () => null,
      pillars: () => [{ x: 1, z: 2, bottom: 0, top: 5 }],
      triangles: () => 0,
      place: () => undefined,
      dispose: () => undefined,
    } as unknown as AirportPatch;
    const moved = shiftedPatch(patch, -5875, 3225);
    expect(moved.bounds).toEqual([100 - 5875, -50 + 3225, 300 - 5875, 50 + 3225]);
    expect(moved.groundAt(-5775, 0)).toBe(100);
    expect(moved.pillars()[0]).toMatchObject({ x: -5874, z: 3227 });
    expect(moved.runway.start).toEqual([-5875, 3225]);
    expect(shiftedPatch(patch, 0, 0)).toBe(patch);
  });

  it('finds the control of a scene and gives the arrival its offsets', () => {
    const scene = new Scene();
    expect(arrivalIsland(scene).groundAt).toBeNull();
    const control: IslandControl = {
      shown: 'collage',
      kinds: ['real', 'collage'],
      show: async () => true,
      select: () => true,
      release: () => undefined,
      groundAt: () => 42,
      patchOffset: (name) => (name === 'airport' ? [-5875, 3225] : [-2150, -200]),
    };
    registerIslandControl(scene, control);
    expect(islandControl(scene)).toBe(control);
    const island = arrivalIsland(scene);
    expect(island.forecourt).toEqual([-5875, 3225]);
    expect(island.coast).toEqual([-2150, -200]);
    expect(island.groundAt?.(0, 0)).toBe(42);
    registerIslandControl(scene, null);
    expect(islandControl(scene)).toBeNull();
  });

  it('moves the backdrop hole without touching the materials', () => {
    const scene = new Scene();
    const backdrop = new Group();
    backdrop.name = 'backdrop';
    const material = new MeshBasicMaterial();
    backdrop.add(new Mesh(new PlaneGeometry(1, 1), material));
    scene.add(backdrop);
    const renderer = { localClippingEnabled: false } as unknown as Parameters<
      typeof cutBackdrop
    >[1];
    const cut = cutBackdrop(scene, renderer, [100, -50, 300, 50], 0);
    const planes = material.clippingPlanes ?? [];
    expect(planes[0].constant).toBe(100);
    cut.move([-5775, 3175, -5575, 3275]);
    expect(material.clippingPlanes).toBe(planes);
    expect(planes[0].constant).toBe(-5775);
    expect(planes[1].constant).toBe(5575);
    cut.restore();
    expect(material.clippingPlanes).toBeNull();
  });

  it('warms the airport and the coast road at their collage positions', () => {
    const airport = INTRO_WARM_VIEWS[2];
    expect(airport.position[0]).toBeLessThan(9000);
    expect(airport.position[0]).toBeGreaterThan(6000);
  });
});

const COLLAGE_DIR = join(REAL_WORLD_DIR, '..', 'world-collage');
const hasCollage = existsSync(join(COLLAGE_DIR, 'meta.json'));
const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe.skipIf(!hasCollage)('baked collage island', () => {
  it('loads, crops to the land and fits every tier with its roads', async () => {
    const loaded = await loadCollage('real:/', ORIGIN, dirFetch(join(COLLAGE_DIR, '..'), 'real:/'));
    if (!loaded) throw new Error('collage missing');
    const { grid, cover, roads, patches } = loaded;
    let land = 0;
    let laurel = 0;
    let highest = 0;
    for (let i = 0; i < grid.heights.length; i += 1) {
      if (grid.heights[i] > 0) land += 1;
      if (cover[i] === COVER.laurel) laurel += 1;
      highest = Math.max(highest, grid.heights[i]);
    }
    expect((land * 625) / 1e6).toBeGreaterThan(170);
    expect((land * 625) / 1e6).toBeLessThan(178);
    expect(laurel / land).toBeGreaterThan(0.15);
    expect(highest).toBeGreaterThan(1850);
    // Cropped: far less than the 1697 x 1009 baked nodes.
    expect(grid.cols * grid.rows).toBeLessThan(1697 * 1009 * 0.6);
    expect(patchOffset(patches, 'airport')).toEqual([-5875, 3225]);

    const bay: Bay = { halfX: 2343, halfZ: 2985, heightAt: () => 100 };
    const surface = prepareSurface(grid, bay);
    for (const tier of ['low', 'medium', 'high'] as const) {
      const budget = CONFIG.quality[tier].layerTriangles.backdrop;
      const localRank = { low: 0, medium: 2, high: 3 }[tier];
      const { roads: far, plan } = planWithRoads(roads, grid, surface, bay, budget, localRank,
        BACKDROP_TIERS[tier].furniture);
      const roadTriangles = far.indices.length / 3;
      expect(roadTriangles).toBeLessThan(budget * 0.4);
      expect(plan.triangles + roadTriangles).toBeLessThanOrEqual(budget);
    }
  });

  it.skipIf(!hasWorld)('keeps the medium terrain at stride 4 on the in-game budget', async () => {
    // In the game the apron and the houses come off the backdrop budget first, and the far
    // roads and their furniture off the rest. Medium then pays for exactly stride 4 on every
    // tile, with little to spare: this pins it, so road or furniture growth shows up here
    // instead of as a terrain of 200 m cells in the game.
    const loaded = await loadCollage('real:/', ORIGIN, dirFetch(join(COLLAGE_DIR, '..'), 'real:/'));
    if (!loaded) throw new Error('collage missing');
    const { grid, roads } = loaded;
    const bayGrid = gridFromWorld(await loadWorld('bay:/', dirFetch(REAL_WORLD_DIR, 'bay:/')));
    const bay: Bay = {
      halfX: bayGrid.sizeX / 2,
      halfZ: bayGrid.sizeZ / 2,
      heightAt: (x, z) => heightAt(bayGrid, x, z),
    };
    const surface = prepareSurface(grid, bay);
    const tier = BACKDROP_TIERS.medium;
    const stride = CONFIG.quality.medium.terrainStride;
    const apron = buildApron(grid, bay,
      terrainEdge(bayGrid.cols, bayGrid.cellX, bayGrid.sizeX, stride),
      terrainEdge(bayGrid.rows, bayGrid.cellZ, bayGrid.sizeZ, stride));
    // The town places at most tier.houses houses.
    const budget = terrainBudget(CONFIG.quality.medium.layerTriangles.backdrop,
      apron.indices.length / 3, tier.houses);
    const planned = planWithRoads(roads, grid, surface, bay, budget, tier.localRank,
      tier.furniture);
    const roadTriangles = planned.roads.indices.length / 3;
    expect(planned.plan.triangles + roadTriangles).toBeLessThanOrEqual(budget);
    expect(Math.max(...planned.plan.strides)).toBe(4);
    expect(planned.plan.triangles).toBeGreaterThan(30000);
    // And 2000 road triangles more would cost the far tiles only, not the whole terrain.
    const tight = planWithRoads(roads, grid, surface, bay, budget - 2000, tier.localRank,
      tier.furniture);
    expect(tight.plan.triangles).toBeGreaterThan(planned.plan.triangles * 0.9);
    const stride4 = tight.plan.strides.filter((value) => value === 4).length;
    expect(stride4 / tight.plan.strides.length).toBeGreaterThan(0.7);
  });
});

describe('collage town map', () => {
  it('marks the cells whose centre lies in a core in the green channel', async () => {
    const { createTownTexture } = await import('../src/world/layers/backdrop/material');
    const town = { cols: 4, rows: 3, cellM: 10, x0: 0, z0: 0, counts: new Uint8Array(12).fill(2) };
    const texture = createTownTexture(town, [[10, 0, 25, 14]]);
    const data = texture.image.data as Uint8Array;
    const green = Array.from({ length: 12 }, (_, i) => data[i * 2 + 1]);
    // Centres x 5, 15, 25, 35 and z 5, 15, 25: cells 1 and 2 of row 0 are inside.
    expect(green).toEqual([0, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(data[0]).toBe(2);
    texture.dispose();
  });
});
