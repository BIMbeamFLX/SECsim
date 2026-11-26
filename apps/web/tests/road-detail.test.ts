/**
 * Close-up detail of the far roads and slopes: the road attribute that carries the markings,
 * guard rails and parapets on the downhill side, rock cuts on the uphill side, none of it on
 * the low tier, and the ground clumps placed around the camera.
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
  cellKey,
  CLUMP,
  type ClumpCache,
  CLUMP_STRIDE,
  clumpKind,
  clumpKindAt,
  placeClumps,
  roadClearance,
  warmClumps,
} from '../src/world/layers/backdrop/scatter';

const BAY = { halfX: 1000, halfZ: 1000 };

/**
 * A straight mountain road along +x on a slope rising by rise per metre towards +z (left of the
 * road), sampled every 25 m.
 */
function crossSlope(furniture: RoadFurniture, rise = 1, samples = 5,
  floorAt?: (x: number, z: number) => number,
  groundAt: (x: number, z: number) => number = (_x, z) => 50 + z * rise,
  kind: 'mountain' | 'expressway' = 'mountain',
): ReturnType<typeof buildExpressway> {
  const doc = {
    version: 1,
    section_types: { '0': 'road', '1': 'tunnel', '2': 'viaduct', '3': 'gallery' },
    links: [
      {
        id: 9,
        kind,
        points: Array.from({ length: samples }, (_, k) => [2000 + k * 25, 0, 50]),
        section: new Array(samples).fill(0),
      },
    ],
    tunnels: [],
    local_roads: [],
  };
  return buildExpressway(parseCollageRoads(doc), {
    bay: BAY,
    groundAt,
    floorAt,
    localRank: -1,
    furniture,
  });
}

/** x of the vertices of a kind (ROAD_KIND or > 0 for asphalt), deduplicated, sorted. */
function stationsOf(built: ReturnType<typeof buildExpressway>, kind: number): number[] {
  const xs = new Set<number>();
  for (let v = 0; v < built.road.length / 3; v += 1) {
    const k = built.road[v * 3 + 2];
    if (kind > 0 ? k > 0 : k === kind) xs.add(Math.round(built.positions[v * 3]));
  }
  return [...xs].sort((p, q) => p - q);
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

  it('puts the guard rail downhill and the rock cut uphill', () => {
    const built = crossSlope('full');
    const half = EXPRESSWAY.mountainWidthM / 2;
    let rock = 0;
    let guardTop = 0;
    const rail: [number, number][] = [];
    for (let v = 0; v < built.road.length / 3; v += 1) {
      const z = built.positions[v * 3 + 2];
      const y = built.positions[v * 3 + 1];
      if (built.road[v * 3 + 2] === ROAD_KIND.rock) {
        rock += 1;
        // Uphill (+z), on or beyond the edge, above the ground it covers or at the edge foot.
        expect(z).toBeGreaterThanOrEqual(half - 1e-3);
        expect(z).toBeLessThanOrEqual(half + EXPRESSWAY.cutRowsM[1] + 1e-3);
      }
      // Guard rail: an upright strip on the downhill side, a little in from the edge; its
      // across value is the height above the road, which the material draws the beam from.
      if (built.road[v * 3 + 2] === ROAD_KIND.rail) {
        expect(z).toBeCloseTo(-half + EXPRESSWAY.railInsetM, 3);
        guardTop = Math.max(guardTop, y);
        rail.push([y, built.road[v * 3 + 1]]);
      }
    }
    expect(rock).toBeGreaterThan(0);
    const deckTop = Math.max(...Array.from({ length: built.road.length / 3 }, (_, v) =>
      (built.road[v * 3 + 2] > 0 ? built.positions[v * 3 + 1] : -Infinity)));
    expect(guardTop).toBeCloseTo(deckTop + EXPRESSWAY.railM, 3);
    for (const [y, height] of rail) expect(height).toBeCloseTo(y - deckTop, 3);
    // No wall on a mountain road: nothing solid stands between the rider and the sea.
    expect(stationsOf(built, ROAD_KIND.parapet)).toEqual([]);
  });

  it('gives the expressway a low whitewashed parapet with a cap', () => {
    const built = crossSlope('full', 1, 5, undefined, undefined, 'expressway');
    const half = EXPRESSWAY.widthM / 2;
    const deckTop = Math.max(...Array.from({ length: built.road.length / 3 }, (_, v) =>
      (built.road[v * 3 + 2] > 0 ? built.positions[v * 3 + 1] : -Infinity)));
    let top = -Infinity;
    let inner = 0;
    for (let v = 0; v < built.road.length / 3; v += 1) {
      if (built.road[v * 3 + 2] !== ROAD_KIND.parapet) continue;
      const z = built.positions[v * 3 + 2];
      expect(z).toBeLessThan(0);
      expect(z).toBeGreaterThanOrEqual(-half - 1e-3);
      top = Math.max(top, built.positions[v * 3 + 1]);
      inner = Math.max(inner, z + half);
      expect(built.road[v * 3 + 1]).toBeCloseTo(built.positions[v * 3 + 1] - deckTop, 3);
    }
    expect(top).toBeCloseTo(deckTop + EXPRESSWAY.parapetM, 3);
    expect(inner).toBeCloseTo(EXPRESSWAY.parapetThickM, 3);
    // Low enough to look over from a scooter seat.
    expect(EXPRESSWAY.parapetM).toBeLessThanOrEqual(0.65);
    expect(stationsOf(built, ROAD_KIND.rail)).toEqual([]);
  });

  it('cuts a moderate slope too, the face no higher than the slope behind it', () => {
    // About 22 degrees: the ground 4 m out is barely above the lifted road top, 8 m out it is.
    const built = crossSlope('full', 0.4);
    const half = EXPRESSWAY.mountainWidthM / 2;
    const behind = 50 + (half + EXPRESSWAY.cutRowsM[1]) * 0.4 + EXPRESSWAY.cutLiftM;
    let rock = 0;
    for (let v = 0; v < built.road.length / 3; v += 1) {
      if (built.road[v * 3 + 2] !== ROAD_KIND.rock) continue;
      rock += 1;
      expect(built.positions[v * 3 + 1]).toBeLessThanOrEqual(behind + 1e-3);
    }
    expect(rock).toBeGreaterThan(0);
    expect(stationsOf(crossSlope('full', 0.15), ROAD_KIND.rock)).toEqual([]);
  });

  it('keeps the stations of a cut on a long straight graded road', () => {
    // Nine samples on one straight grade collapse to two ribbon stations without furniture.
    // A bank rising only beside the middle of the run still gets its cut: the run keeps the
    // stations where the cut starts and ends.
    const bank = (x: number, z: number): number =>
      50 + (x > 2060 && x < 2140 ? Math.max(z - 4.5, 0) : 0);
    expect(stationsOf(crossSlope('none', 0, 9, undefined, bank), 1)).toEqual([2000, 2200]);
    const full = crossSlope('full', 0, 9, undefined, bank);
    const cut = stationsOf(full, ROAD_KIND.rock);
    expect(cut.length).toBeGreaterThanOrEqual(2);
    for (const x of cut) expect(x > 2060 && x < 2140).toBe(true);
  });

  it('takes wall feet down to the lowest drawn ground', () => {
    // Downhill (-z) the raster lies 1:1 lower; the coarse rendered tiles lie 6 m under that.
    const deep = crossSlope('none', 1, 5, (_x, z) => 50 + z - 6);
    const shallow = crossSlope('none', 1, 5);
    const lowest = (built: ReturnType<typeof buildExpressway>): number =>
      Math.min(...Array.from({ length: built.positions.length / 3 }, (_, v) =>
        built.positions[v * 3 + 1]));
    expect(lowest(deep)).toBeCloseTo(lowest(shallow) - 6, 3);
    expect(deep.indices.length).toBe(shallow.indices.length);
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

  it('gives the same clumps from a cache, and drops cells that fell out of reach', () => {
    const cache: ClumpCache = new Map();
    expect(Array.from(placeClumps(500, 500, flat, cache))).toEqual(
      Array.from(placeClumps(500, 500, flat)));
    let sampled = 0;
    const counting = { ...flat, heightAt: () => { sampled += 1; return 20; } };
    expect(Array.from(placeClumps(500, 500, counting, cache))).toEqual(
      Array.from(placeClumps(500, 500, flat)));
    expect(sampled).toBe(0);
    placeClumps(5000, 500, flat, cache);
    expect(cache.has(cellKey(Math.floor(500 / flat.cellM), Math.floor(500 / flat.cellM))))
      .toBe(false);
  });

  it('samples new surroundings a few cells at a time, then places without sampling', () => {
    let sampled = 0;
    const counting = { ...flat, heightAt: () => { sampled += 1; return 20; } };
    const cache: ClumpCache = new Map();
    let missing = warmClumps(500, 500, counting, cache, 40);
    expect(cache.size).toBe(40);
    expect(missing).toBeGreaterThan(300);
    let rounds = 1;
    while (missing > 0) {
      const before = missing;
      missing = warmClumps(500, 500, counting, cache, 40);
      expect(before - missing).toBe(Math.min(before, 40));
      rounds += 1;
    }
    expect(rounds).toBeGreaterThan(8);
    // Everything is cached: the placement itself samples nothing more and is the same.
    const seen = sampled;
    expect(Array.from(placeClumps(500, 500, counting, cache))).toEqual(
      Array.from(placeClumps(500, 500, flat)));
    expect(sampled).toBe(seen);
    expect(warmClumps(500, 500, counting, cache, 40)).toBe(0);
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
