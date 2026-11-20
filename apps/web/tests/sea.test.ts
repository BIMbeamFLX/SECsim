import { describe, expect, it } from 'vitest';
import { CONFIG, type Quality } from '../src/config';
import { createRng } from '../src/util/random';
import type { Vec2 } from '../src/world/format';
import { heightAt } from '../src/world/heightfield';
import { placeBoats } from '../src/world/layers/harbour/berths';
import { BOAT_SIZE, BOAT_TYPES, buildBoatModel } from '../src/world/layers/harbour/boats';
import { hullHalfBreadth, hullSheer, ModelBuilder } from '../src/world/layers/harbour/model';
import { buildShipModel, findAnchorage, SHIP } from '../src/world/layers/harbour/ship';
import { OCEAN_GRID } from '../src/world/layers/sea';
import { buildDepthPixels, decodeDepth } from '../src/world/layers/sea/depth';
import { parseFeatureExtras } from '../src/world/layers/sea/extras';
import {
  buildBasin,
  buildChannel,
  emptyArrays,
  INLAND,
  offsetRing,
} from '../src/world/layers/sea/inland';
import { buildOceanGrid, oceanRingRadii } from '../src/world/layers/sea/ocean';
import {
  MAX_WAVE_HEIGHT_M,
  swellAtDepth,
  waveHeightAt,
  WAVES,
  waveSlopeAt,
  wavesGlsl,
} from '../src/world/layers/sea/waves';
import { createPierIndex, planPiers } from '../src/world/mesh/piers';
import { makeGrid } from './helpers';

const grid = makeGrid(81, 81, 8, 8, (_x, z) => (z >= 0 ? -1 - z * 0.05 : 0.5 - z * 0.05));
const groundAt = (x: number, z: number): number => heightAt(grid, x, z);
const QUALITIES: Quality[] = ['low', 'medium', 'high'];

describe('waves', () => {
  it('stay within the sum of the amplitudes', () => {
    for (let i = 0; i < 400; i += 1) {
      const h = waveHeightAt(i * 3.7, -i * 1.9, i * 0.31);
      expect(Math.abs(h)).toBeLessThanOrEqual(MAX_WAVE_HEIGHT_M + 1e-9);
    }
    expect(MAX_WAVE_HEIGHT_M).toBeLessThan(0.8);
  });

  it('report the slope of the height field', () => {
    const e = 1e-3;
    for (const [x, z, t] of [
      [10, 20, 0],
      [-340, 77, 12.5],
      [900, 1500, 300],
    ]) {
      const slope = waveSlopeAt(x, z, t);
      const dx = (waveHeightAt(x + e, z, t) - waveHeightAt(x - e, z, t)) / (2 * e);
      const dz = (waveHeightAt(x, z + e, t) - waveHeightAt(x, z - e, t)) / (2 * e);
      expect(slope.x).toBeCloseTo(dx, 5);
      expect(slope.z).toBeCloseTo(dz, 5);
    }
  });

  it('never loop: the horizontal Gerstner factors sum to less than one', () => {
    const sum = WAVES.reduce((s, w) => s + w.steepness * w.k * w.amplitudeM, 0);
    expect(sum).toBeLessThan(1);
    expect(WAVES.every((w) => Math.abs(Math.hypot(w.dirX, w.dirZ) - 1) < 1e-9)).toBe(true);
  });

  it('calm down towards the shore', () => {
    expect(swellAtDepth(0)).toBeLessThan(0.2);
    expect(swellAtDepth(4)).toBeGreaterThan(swellAtDepth(1));
    expect(swellAtDepth(50)).toBe(1);
  });

  it('generate GLSL for displacement, slope and floating', () => {
    const glsl = wavesGlsl();
    for (const name of ['secWaveDisplace', 'secWaveSlope', 'secFloatWave']) {
      expect(glsl).toContain(`${name}(`);
    }
    expect(glsl).not.toMatch(/NaN|Infinity|undefined/);
  });
});

describe('depth texture', () => {
  it('round-trips depth and keeps the waterline exact', () => {
    const pixels = buildDepthPixels(grid);
    expect(pixels).toHaveLength(grid.cols * grid.rows * 4);
    for (const node of [0, 40 * 81 + 3, 41 * 81 + 7, 60 * 81 + 40, 80 * 81 + 80]) {
      const depth = grid.seaLevel - grid.heights[node];
      const decoded = decodeDepth(pixels[node * 4], pixels[node * 4 + 1], pixels[node * 4 + 2]);
      if (depth < -4) expect(decoded).toBeCloseTo(-4, 1);
      else expect(Math.abs(decoded - depth)).toBeLessThan(depth > 3 ? 0.6 : 0.02);
      expect(pixels[node * 4 + 3]).toBe(255);
    }
  });
});

describe('ocean grid', () => {
  it('grows monotonically to the horizon', () => {
    for (const quality of QUALITIES) {
      const radii = oceanRingRadii(OCEAN_GRID[quality]);
      for (let i = 1; i < radii.length; i += 1) expect(radii[i]).toBeGreaterThan(radii[i - 1]);
      expect(radii[radii.length - 1]).toBeCloseTo(OCEAN_GRID[quality].horizonM, 3);
      expect(OCEAN_GRID[quality].horizonM).toBeLessThan(CONFIG.camera.farM);
    }
  });

  it('faces up everywhere and stays within the triangle budget of the sea', () => {
    for (const quality of QUALITIES) {
      const { positions, indices } = buildOceanGrid(OCEAN_GRID[quality]);
      expect(indices.length / 3).toBeLessThanOrEqual(CONFIG.quality[quality].layerTriangles.sea);
      for (let t = 0; t < indices.length; t += 3) {
        const a = indices[t] * 3;
        const b = indices[t + 1] * 3;
        const c = indices[t + 2] * 3;
        const normalY =
          (positions[b + 2] - positions[a + 2]) * (positions[c] - positions[a]) -
          (positions[b] - positions[a]) * (positions[c + 2] - positions[a + 2]);
        expect(normalY).toBeGreaterThan(0);
      }
    }
  });
});

describe('water on land', () => {
  const square: Vec2[] = [
    [0, -100],
    [10, -100],
    [10, -110],
    [0, -110],
  ];

  it('moves a ring outwards', () => {
    const outer = offsetRing(square, 0.5);
    const xs = outer.map((point) => point[0]);
    const zs = outer.map((point) => point[1]);
    expect(Math.min(...xs)).toBeCloseTo(-0.5, 5);
    expect(Math.max(...xs)).toBeCloseTo(10.5, 5);
    expect(Math.min(...zs)).toBeCloseTo(-110.5, 5);
    expect(Math.max(...zs)).toBeCloseTo(-99.5, 5);
  });

  it('builds a level basin above the highest ground of its outline', () => {
    const water = emptyArrays();
    const solid = emptyArrays();
    const level = buildBasin(square, groundAt, [0, 0.5, 0.6], [1, 1, 1], water, solid);
    expect(level).toBeCloseTo(groundAt(0, -110) + INLAND.basinLiftM, 5);
    expect(water.indices).toHaveLength(6);
    for (let i = 1; i < water.positions.length; i += 3) expect(water.positions[i]).toBe(level);
    const p = water.positions;
    for (let t = 0; t < water.indices.length; t += 3) {
      const a = water.indices[t] * 3;
      const b = water.indices[t + 1] * 3;
      const c = water.indices[t + 2] * 3;
      const normalY = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]);
      expect(normalY).toBeGreaterThan(0);
    }
    expect(solid.indices.length).toBeGreaterThan(0);
    expect(solid.positions.every((value) => Number.isFinite(value))).toBe(true);
    expect(buildBasin([[0, 0]], groundAt, [0, 0, 0], [1, 1, 1], water, solid)).toBeNull();
  });

  it('lays a channel on the ground', () => {
    const water = emptyArrays();
    const solid = emptyArrays();
    const way = {
      kind: 'stream',
      width_m: 3,
      points: [
        [0, -200],
        [0, -100],
      ] as Vec2[],
    };
    const steps = buildChannel(way, groundAt, water, solid);
    expect(steps).toBe(100 / INLAND.channelSampleM);
    expect(water.indices).toHaveLength(steps * 6);
    for (let i = 0; i < water.positions.length; i += 3) {
      const ground = groundAt(water.positions[i], water.positions[i + 2]);
      expect(water.positions[i + 1]).toBeCloseTo(ground + INLAND.streamLiftM, 5);
    }
  });

  it('reads optional feature fields tolerantly', () => {
    const extras = parseFeatureExtras({
      piers: [{ kind: 'breakwater' }, {}],
      water: [{ kind: 'swimming_pool' }],
      waterways: [
        { kind: 'stream', width_m: 3, points: [[0, 0], [1, 1]], tunnel: false, name: 'R' },
        { kind: 'stream', points: [[0, 0]] },
        'junk',
      ],
    });
    expect(extras.pierKinds).toEqual(['breakwater', undefined]);
    expect(extras.waterKinds).toEqual(['swimming_pool']);
    expect(extras.waterways).toHaveLength(1);
    expect(parseFeatureExtras(null).waterways).toEqual([]);
  });
});

describe('boats and ship', () => {
  const plans = planPiers(
    [
      {
        kind: 'pier',
        line: [
          [0, 10],
          [0, 130],
        ],
        width_m: 4,
      },
      {
        kind: 'pier',
        line: [
          [0, 80],
          [14, 80],
        ],
        width_m: 4,
      },
    ],
    grid,
  );
  const piers = createPierIndex(plans, groundAt);
  const marina: Vec2[] = [
    [-120, 20],
    [120, 20],
    [120, 200],
    [-120, 200],
  ];
  const options = {
    grid,
    piers,
    areas: [{ kind: 'marina', ring: marina }],
    maxBoats: 60,
    windDirection: { x: -0.6, z: 0.8 },
    keepClear: [{ x: 60, z: 150, radius: 30 }],
  };

  it('models are finite and small', () => {
    for (const type of BOAT_TYPES) {
      const fine = buildBoatModel(type, true);
      const coarse = buildBoatModel(type, false);
      expect(fine.positions.every((value) => Number.isFinite(value))).toBe(true);
      expect(fine.normals.every((value) => Number.isFinite(value))).toBe(true);
      expect(fine.triangleCount).toBeLessThan(450);
      expect(coarse.triangleCount).toBeLessThan(fine.triangleCount);
      expect(fine.indices.every((i) => i < fine.positions.length / 3)).toBe(true);
    }
    const ship = buildShipModel();
    expect(ship.solid.triangleCount).toBeLessThan(6000);
    expect(ship.solid.positions.every((value) => Number.isFinite(value))).toBe(true);
    expect(ship.rigging.length % 6).toBe(0);
  });

  it('hull sections are widest amidships and rise to bow and stern', () => {
    const builder = new ModelBuilder();
    builder.box(0, 0, 0, 1, 1, 1, [1, 1, 1]);
    expect(builder.triangleCount).toBe(12);
    const spec = {
      length: 10,
      beam: 3,
      draft: 0.5,
      freeboard: 1,
      sheerBow: 0.5,
      sheerStern: 0.2,
      transom: 0.5,
      widest: 0.45,
      bowPower: 2,
      sternPower: 2,
      bowRake: 0.5,
      sternRake: 0,
      stations: 8,
      profile: [
        [0, 0],
        [1, 1],
      ] as const,
      strips: [{ colour: [1, 1, 1] as const, paint: 0 }],
    };
    expect(hullHalfBreadth(spec, 0.45)).toBeCloseTo(1.5, 5);
    expect(hullHalfBreadth(spec, 1)).toBeLessThan(0.05);
    expect(hullHalfBreadth(spec, 0)).toBeCloseTo(0.75, 5);
    expect(hullSheer(spec, 1)).toBeCloseTo(1.5, 5);
    expect(hullSheer(spec, 0)).toBeCloseTo(1.2, 5);
  });

  it('places boats deterministically, afloat, off the piers and clear of the ship', () => {
    const boats = placeBoats({ ...options, rng: createRng('test') });
    const again = placeBoats({ ...options, rng: createRng('test') });
    expect(again).toEqual(boats);
    expect(boats.length).toBeGreaterThan(20);
    expect(boats.length).toBeLessThanOrEqual(60);
    for (const boat of boats) {
      expect(piers.contains(boat.x, boat.z)).toBe(false);
      expect(grid.seaLevel - groundAt(boat.x, boat.z)).toBeGreaterThan(0.7);
      expect(Math.hypot(boat.x - 60, boat.z - 150)).toBeGreaterThan(30);
      expect(boat.swell).toBeGreaterThan(0);
      expect(boat.swell).toBeLessThanOrEqual(1);
      expect(BOAT_SIZE[boat.type].length * boat.scale).toBeLessThan(14);
    }
    expect(placeBoats({ ...options, rng: createRng('other') })).not.toEqual(boats);
  });

  it('finds an anchorage that is deep and clear of piers', () => {
    const spot = findAnchorage(grid, piers, 0, -20);
    expect(spot).not.toBeNull();
    if (!spot) return;
    expect(grid.seaLevel - groundAt(spot.x, spot.z)).toBeGreaterThanOrEqual(SHIP.minDepthM);
    expect(piers.contains(spot.x, spot.z)).toBe(false);
    expect(findAnchorage(grid, piers, 0, -250, 30)).toBeNull();
  });
});
