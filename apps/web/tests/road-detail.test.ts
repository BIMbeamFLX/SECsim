/**
 * Close-up detail of the far roads and slopes: the road attribute that carries the markings,
 * guard walls on the downhill side, rock cuts on the uphill side, none of it on the low tier,
 * and the ground clumps placed around the camera.
 */
import { describe, expect, it } from 'vitest';
import { COVER, parseCollageRoads } from '../src/world/layers/backdrop/collage';
import {
  buildExpressway,
  EXPRESSWAY,
  ROAD_KIND,
  type RoadFurniture,
} from '../src/world/layers/backdrop/expressway';
import {
  CLUMP,
  CLUMP_STRIDE,
  clumpKind,
  clumpKindAt,
  placeClumps,
  roadClearance,
} from '../src/world/layers/backdrop/scatter';

const BAY = { halfX: 1000, halfZ: 1000 };

/** A straight mountain road along +x on a slope rising 1:1 towards +z (left of the road). */
function crossSlope(furniture: RoadFurniture): ReturnType<typeof buildExpressway> {
  const doc = {
    version: 1,
    section_types: { '0': 'road', '1': 'tunnel', '2': 'viaduct', '3': 'gallery' },
    links: [
      {
        id: 9,
        kind: 'mountain',
        points: [0, 1, 2, 3, 4].map((k) => [2000 + k * 25, 0, 50]),
        section: [0, 0, 0, 0, 0],
      },
    ],
    tunnels: [],
    local_roads: [],
  };
  return buildExpressway(parseCollageRoads(doc), {
    bay: BAY,
    groundAt: (_x, z) => 50 + z,
    localRank: -1,
    furniture,
  });
}

describe('far road detail', () => {
  it('carries along, across and the half width on the asphalt', () => {
    const built = crossSlope('full');
    expect(built.road.length).toBe(built.positions.length);
    const half = EXPRESSWAY.mountainWidthM / 2;
    let asphalt = 0;
    let maxAlong = 0;
    for (let v = 0; v < built.road.length / 3; v += 1) {
      const kind = built.road[v * 3 + 2];
      if (kind <= 0) continue;
      asphalt += 1;
      expect(kind).toBeCloseTo(half, 5);
      expect(Math.abs(built.road[v * 3 + 1])).toBeCloseTo(half, 5);
      maxAlong = Math.max(maxAlong, built.road[v * 3]);
    }
    expect(asphalt).toBeGreaterThanOrEqual(4);
    expect(maxAlong).toBeCloseTo(100, 3);
  });

  it('puts the guard wall downhill and the rock cut uphill', () => {
    const built = crossSlope('full');
    const half = EXPRESSWAY.mountainWidthM / 2;
    let rock = 0;
    let guardTop = 0;
    for (let v = 0; v < built.road.length / 3; v += 1) {
      const z = built.positions[v * 3 + 2];
      const y = built.positions[v * 3 + 1];
      if (built.road[v * 3 + 2] === ROAD_KIND.rock) {
        rock += 1;
        // Uphill (+z), on or beyond the edge, above the ground it covers or at the edge foot.
        expect(z).toBeGreaterThanOrEqual(half - 1e-3);
        expect(z).toBeLessThanOrEqual(half + EXPRESSWAY.cutRowsM[1] + 1e-3);
      }
      // Guard cap: the highest structure vertices on the downhill side.
      if (built.road[v * 3 + 2] === ROAD_KIND.structure && z < 0 && z > -half - 1e-3) {
        guardTop = Math.max(guardTop, y);
      }
    }
    expect(rock).toBeGreaterThan(0);
    const deckTop = Math.max(...Array.from({ length: built.road.length / 3 }, (_, v) =>
      (built.road[v * 3 + 2] > 0 ? built.positions[v * 3 + 1] : -Infinity)));
    expect(guardTop).toBeCloseTo(deckTop + EXPRESSWAY.parapetM, 1);
  });

  it('builds neither walls nor cuts without furniture (the low tier), fewer when lite', () => {
    const plain = crossSlope('none');
    const lite = crossSlope('lite');
    const full = crossSlope('full');
    expect(plain.road.every((value, k) => k % 3 !== 2 || value !== ROAD_KIND.rock)).toBe(true);
    expect(lite.road.some((value, k) => k % 3 === 2 && value === ROAD_KIND.rock)).toBe(true);
    expect(plain.indices.length).toBeLessThan(lite.indices.length);
    expect(lite.indices.length).toBeLessThan(full.indices.length);
  });
});

describe('ground clumps', () => {
  const flat = { cellM: 8, radiusM: 100, max: 1000, heightAt: () => 20, kindAt: () => CLUMP.shrub };

  it('places deterministically, nearest first and within the radius and the limit', () => {
    const a = placeClumps(500, 500, flat);
    expect(a).toEqual(placeClumps(500, 500, flat));
    expect(a.length / CLUMP_STRIDE).toBeGreaterThan(50);
    let last = 0;
    for (let o = 0; o < a.length; o += CLUMP_STRIDE) {
      const d = Math.hypot(a[o] - 500, a[o + 2] - 500);
      expect(d).toBeLessThanOrEqual(100);
      expect(d).toBeGreaterThanOrEqual(last - 1e-3);
      last = d;
      expect(a[o + 1]).toBe(20);
    }
    const few = placeClumps(500, 500, { ...flat, max: 10 });
    expect(few.length / CLUMP_STRIDE).toBe(10);
    expect(Array.from(few)).toEqual(Array.from(a.slice(0, 10 * CLUMP_STRIDE)));
  });

  it('keeps each clump in its spot as the camera moves', () => {
    const a = placeClumps(500, 500, flat);
    const b = placeClumps(520, 500, flat);
    const key = (p: Float32Array, o: number): string => `${p[o].toFixed(2)},${p[o + 2].toFixed(2)}`;
    const inB = new Set(Array.from({ length: b.length / CLUMP_STRIDE }, (_, i) =>
      key(b, i * CLUMP_STRIDE)));
    let shared = 0;
    for (let o = 0; o < a.length; o += CLUMP_STRIDE) if (inB.has(key(a, o))) shared += 1;
    expect(shared / (a.length / CLUMP_STRIDE)).toBeGreaterThan(0.6);
  });

  it('grows nothing on sea, town or sand, and rock or boulders on cliffs', () => {
    expect(clumpKind(COVER.sea, 0, 10)).toBe(-1);
    expect(clumpKind(COVER.urban, 0, 10)).toBe(-1);
    expect(clumpKind(COVER.laurel, 0.1, 1)).toBe(-1);
    expect(clumpKind(COVER.laurel, 0.1, 600)).toBe(CLUMP.laurel);
    expect(clumpKind(COVER.laurel, 0.7, 600)).toBe(CLUMP.boulder);
    expect(clumpKind(COVER.grass, 0.1, 600)).toBe(CLUMP.shrub);
  });

  it('keeps clear of roads, the bay and built-up cells', () => {
    const doc = {
      version: 1,
      section_types: { '0': 'road', '1': 'tunnel', '2': 'viaduct', '3': 'gallery' },
      links: [{ id: 1, kind: 'mountain', points: [[2000, 0, 50], [2100, 0, 50]], section: [0, 0] }],
      tunnels: [],
      local_roads: [],
    };
    const near = roadClearance(parseCollageRoads(doc), 3, { link: () => 7, local: () => 6 }, 7);
    expect(near(2050, 10)).toBe(true);
    expect(near(2050, 11)).toBe(false);
    expect(near(1900, 0)).toBe(false);
    const cols = 200;
    const rows = 40;
    const grid = { cols, rows, cellM: 25, x0: 0, z0: -500, heights: new Float32Array(cols * rows)
      .fill(300), seaLevel: 0 };
    const cover = new Uint8Array(cols * rows).fill(COVER.laurel);
    const town = { cols: 1, rows: 1, cellM: 32, x0: 3000, z0: 0, counts: new Uint8Array([4]) };
    const kindAt = clumpKindAt(grid, cover, town, BAY, 120, near);
    expect(kindAt(2050, 0)).toBe(-1);
    expect(kindAt(2050, 100)).toBe(CLUMP.laurel);
    expect(kindAt(1050, 100)).toBe(-1);
    expect(kindAt(3010, 10)).toBe(-1);
  });
});
