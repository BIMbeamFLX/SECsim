import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Road, Vec2 } from '../src/world/format';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import { buildBridge, buildBridgeColliders, deckProfile } from '../src/world/layers/roads/bridges';
import { MeshBuilder } from '../src/world/layers/roads/builder';
import {
  clipToTerrain,
  createDrapeGrid,
  drapeHeight,
  drapeNormal,
  signedArea2,
  type CellRange,
} from '../src/world/layers/roads/drape';
import { buildFarRibbons, buildLandmarks } from '../src/world/layers/roads/far';
import {
  deckHeight,
  MARK_LANES,
  MARK_ZEBRA,
  planRoads,
  visibleRuns,
} from '../src/world/layers/roads/network';
import { createOccupancy } from '../src/world/layers/roads/occupancy';
import {
  cleanLine,
  cumulativeLength,
  filletLine,
  locateOnLine,
  offsetLine,
  pointAt,
  ribbonShape,
  splitLineAt,
} from '../src/world/layers/roads/path';
import {
  buildStairRamps,
  buildSteps,
  layoutSteps,
  RAMP_TOLERANCE_M,
  rampProfile,
  TREAD_MAX_M,
  TREAD_MIN_M,
} from '../src/world/layers/roads/steps';
import { makeCutShape, subtractConvex } from '../src/world/layers/roads/cut';
import { roadStyle, SURFACES } from '../src/world/layers/roads/style';
import {
  ALONG_UNITS_PER_M,
  buildTileSurfaces,
  FEATURE_BORDER,
  FEATURE_WAVE,
  FEATURE_WORN,
  FEATURE_ZEBRA,
  ROAD_UNITS_PER_M,
  segmentFeature,
  type TileSurfaces,
} from '../src/world/layers/roads/surface';
import { indexTiles } from '../src/world/layers/roads/tiles';
import { archOutline, buildPortal, portalSize } from '../src/world/layers/roads/tunnels';
import { loadWorld } from '../src/world/load';
import { buildTerrainArrays, type MeshArrays } from '../src/world/mesh/terrain';
import { createRandom, dirFetch, makeGrid, REAL_WORLD_DIR } from './helpers';

function road(kind: string, points: Vec2[], extra: Partial<Road> = {}): Road {
  return { id: kind, kind, width_m: 6.4, bridge: false, tunnel: false, points, ...extra };
}

it('inlays the walking routes without painting the adjacent traffic lanes', () => {
  const points: Vec2[] = [[0, 0], [20, 0]];
  const feature = (r: Road) => segmentFeature(planRoads([r], () => 0)[0], 0);
  const name = 'Avenida Arriaga';
  expect(feature(road('pedestrian', points, { name, surface: 'sett' }))).toBe(FEATURE_WAVE);
  expect(feature(road('pedestrian', points, { name: 'Rua da Carreira', surface: 'sett' }))).toBe(FEATURE_BORDER);
  expect(feature(road('service', points, { id: 'cowork-descent', surface: 'sett' }))).toBe(FEATURE_BORDER);
  expect(feature(road('secondary', points, { name, surface: 'sett' }))).toBe(0);
  expect(feature(road('footway', points, { name: 'Promenade do Funchal', surface: 'sett' }))).toBe(FEATURE_BORDER);
  expect(feature(road('pedestrian', points, { name: 'Other', surface: 'sett' }))).toBe(0);
});

/** Rolling test terrain: 41 x 41 nodes of 8 m, heights between about 20 and 60 m. */
const hills = makeGrid(41, 41, 8, 8, (x, z) => 40 + 12 * Math.sin(x / 31) + 9 * Math.cos(z / 23));
const hillAt = (x: number, z: number): number => heightAt(hills, x, z);
const whole = (cols: number, rows: number): CellRange => {
  return { c0: 0, c1: cols - 1, r0: 0, r1: rows - 1 };
};

function trianglesOf(surfaces: TileSurfaces): number {
  let count = 0;
  for (const surface of SURFACES) count += (surfaces[surface]?.indices.length ?? 0) / 3;
  return count;
}

/** Sum of the triangle areas projected onto the ground plane. */
function groundArea(positions: Float32Array, indices: Uint32Array): number {
  let sum = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3;
    const b = indices[t + 1] * 3;
    const c = indices[t + 2] * 3;
    const ux = positions[b] - positions[a];
    const uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a];
    const vz = positions[c + 2] - positions[a + 2];
    sum += (uz * vx - ux * vz) / 2;
  }
  return sum;
}

function expectUpFacing(mesh: MeshArrays): void {
  for (let i = 0; i < mesh.normals.length; i += 3) {
    expect(Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2])).toBeCloseTo(1, 4);
  }
  expect(mesh.positions.every((value) => Number.isFinite(value))).toBe(true);
  expect(mesh.indices.every((index) => index < mesh.positions.length / 3)).toBe(true);
}

describe('drape grid', () => {
  it('reproduces heightAt and the terrain mesh normals at full resolution', () => {
    const drape = createDrapeGrid(hills, 1);
    const random = createRandom(7);
    for (let i = 0; i < 400; i += 1) {
      const x = (random() - 0.5) * hills.sizeX * 1.05;
      const z = (random() - 0.5) * hills.sizeZ * 1.05;
      expect(drapeHeight(drape, x, z)).toBeCloseTo(heightAt(hills, x, z), 4);
    }
    const mesh = buildTerrainArrays(hills, 1);
    const n = [0, 0, 0];
    for (const node of [0, 57, 41 * 20 + 13, 41 * 41 - 1]) {
      drapeNormal(drape, mesh.positions[node * 3], mesh.positions[node * 3 + 2], n);
      expect(n[0]).toBeCloseTo(mesh.normals[node * 3], 5);
      expect(n[1]).toBeCloseTo(mesh.normals[node * 3 + 1], 5);
      expect(n[2]).toBeCloseTo(mesh.normals[node * 3 + 2], 5);
    }
  });

  it('follows the coarser terrain mesh of a stride, including the short last cell', () => {
    const bumpy = (x: number, _z: number, col: number, row: number): number =>
      5 + ((col * 7 + row * 3) % 5) + x * 0.01;
    const odd = makeGrid(10, 8, 8, 8, bumpy);
    const drape = createDrapeGrid(odd, 2);
    const mesh = buildTerrainArrays(odd, 2);
    expect(drape.nx * drape.nz).toBe(mesh.positions.length / 3);
    for (let i = 0; i < mesh.positions.length / 3; i += 1) {
      const x = mesh.positions[i * 3];
      const z = mesh.positions[i * 3 + 2];
      expect(drapeHeight(drape, x, z)).toBeCloseTo(mesh.positions[i * 3 + 1], 4);
    }
    expect(drape.xs[drape.nx - 1] - drape.xs[drape.nx - 2]).toBeCloseTo(8, 6);
    expect(drape.xs[1] - drape.xs[0]).toBeCloseTo(16, 6);
  });

  it('cuts a polygon into upward pieces that are flat on the terrain and keep its area', () => {
    const drape = createDrapeGrid(hills, 1);
    const polygon = [-33.3, -20.1, 41.7, -9.4, 47.2, 14.9, -29.8, 21.6];
    let area = 0;
    let pieces = 0;
    clipToTerrain(drape, polygon, 4, whole(drape.nx, drape.nz), (points, count) => {
      pieces += 1;
      const piece = signedArea2(points, count);
      expect(piece).toBeLessThan(0);
      area += -piece / 2;
      let cx = 0;
      let cz = 0;
      let mean = 0;
      for (let k = 0; k < count; k += 1) {
        cx += points[k * 2] / count;
        cz += points[k * 2 + 1] / count;
        mean += drapeHeight(drape, points[k * 2], points[k * 2 + 1]) / count;
      }
      if (count === 3) expect(drapeHeight(drape, cx, cz)).toBeCloseTo(mean, 6);
      const mx = (points[0] + points[2]) / 2;
      const mz = (points[1] + points[3]) / 2;
      const edge =
        (drapeHeight(drape, points[0], points[1]) + drapeHeight(drape, points[2], points[3])) / 2;
      expect(drapeHeight(drape, mx, mz)).toBeCloseTo(edge, 6);
    });
    expect(pieces).toBeGreaterThan(40);
    expect(area).toBeCloseTo(Math.abs(signedArea2(polygon, 4)) / 2, 4);
  });

  it('visits only the cells of the given range and accepts both windings', () => {
    const drape = createDrapeGrid(hills, 1);
    const square = [-16, -16, 16, -16, 16, 16, -16, 16];
    const reversed = [-16, 16, 16, 16, 16, -16, -16, -16];
    const areaOf = (polygon: number[], range: CellRange): number => {
      let area = 0;
      clipToTerrain(drape, polygon, 4, range, (points, count) => {
        area += -signedArea2(points, count) / 2;
      });
      return area;
    };
    const all = whole(drape.nx, drape.nz);
    expect(areaOf(square, all)).toBeCloseTo(1024, 6);
    expect(areaOf(reversed, all)).toBeCloseTo(1024, 6);
    const west = areaOf(square, { ...all, c1: 20 });
    const east = areaOf(square, { ...all, c0: 20 });
    expect(west).toBeCloseTo(512, 6);
    expect(west + east).toBeCloseTo(1024, 6);
  });
});

describe('road lines', () => {
  it('cleans, measures and locates', () => {
    const line = cleanLine([[0, 0], [0, 0.01], [10, 0], [10, 0], [10, 5]]);
    expect(line).toEqual([[0, 0], [10, 0], [10, 5]]);
    expect(cleanLine([[1, 1], [1, 1.01]])).toEqual([]);
    const cum = cumulativeLength(line);
    expect(cum[2]).toBeCloseTo(15, 9);
    expect(locateOnLine(line, cum, 10.5, 2)).toBeCloseTo(12, 9);
    const p = pointAt(line, cum, 12);
    expect([p.x, p.z, p.tx, p.tz, p.segment]).toEqual([10, 2, 0, 1, 1]);
  });

  it('rounds corners without moving the ends', () => {
    const corner: Vec2[] = [[0, 0], [40, 0], [40, 40]];
    const smooth = filletLine(corner, 6);
    expect(smooth[0]).toEqual([0, 0]);
    expect(smooth[smooth.length - 1]).toEqual([40, 40]);
    expect(smooth.length).toBeGreaterThan(6);
    let sharpest = 0;
    for (let i = 1; i < smooth.length - 1; i += 1) {
      const a = Math.atan2(smooth[i][1] - smooth[i - 1][1], smooth[i][0] - smooth[i - 1][0]);
      const b = Math.atan2(smooth[i + 1][1] - smooth[i][1], smooth[i + 1][0] - smooth[i][0]);
      sharpest = Math.max(sharpest, Math.abs(b - a));
    }
    expect(sharpest).toBeLessThan(0.35);
    for (const [x, z] of smooth) expect(Math.hypot(x - 40, z)).toBeLessThan(40.001);
    expect(filletLine([[0, 0], [5, 0]], 6)).toEqual([[0, 0], [5, 0]]);
  });

  it('splits at arc lengths and offsets to the true left', () => {
    const split = splitLineAt([[0, 0], [10, 0], [10, 10]], [4, 10.01, 15, 99]);
    expect(split).toEqual([[0, 0], [4, 0], [10, 0], [10, 5], [10, 10]]);
    const edges = offsetLine([[0, 0], [10, 0]], 2);
    expect(edges.left).toEqual([[0, -2], [10, -2]]);
    expect(edges.right).toEqual([[0, 2], [10, 2]]);
  });

  it('mitres gentle bends and never folds at sharp ones', () => {
    const gentle = ribbonShape([[0, 0], [30, 0], [60, 6]], 3);
    expect(gentle.fans).toHaveLength(0);
    expect([gentle.quads[2], gentle.quads[3]]).toEqual([gentle.quads[8], gentle.quads[9]]);
    const hairpin = ribbonShape([[0, 0], [20, 0], [0, 3]], 4);
    expect(hairpin.fans).toHaveLength(1);
    expect(hairpin.fanSegments).toEqual([1]);
    const fan = hairpin.fans[0];
    for (let k = 1; k < fan.length / 2; k += 1) {
      expect(Math.hypot(fan[k * 2] - 20, fan[k * 2 + 1])).toBeCloseTo(4, 9);
      expect(fan[k * 2]).toBeGreaterThanOrEqual(20 - 1e-9);
    }
    for (let i = 0; i < 2; i += 1) {
      const q = hairpin.quads.subarray(i * 8, i * 8 + 8);
      expect(Math.abs(signedArea2(q, 4)) / 2).toBeCloseTo(8 * Math.hypot(20, i * 3), 6);
    }
  });
});

describe('road style', () => {
  it('picks surfaces by tag, class and zone', () => {
    expect(roadStyle(road('secondary', [[0, 0], [9, 0]])).surface).toBe('asphalt');
    expect(roadStyle(road('service', [[0, 0], [9, 0]])).surface).toBe('concrete');
    expect(roadStyle(road('path', [[0, 0], [9, 0]])).surface).toBe('soil');
    const sett = road('residential', [[0, 0], [9, 0]], { surface: 'sett' });
    expect(roadStyle(sett).surface).toBe('cobble');
    expect(roadStyle(road('pedestrian', [[0, 0], [9, 0]])).surface).toBe('calcada');
    const footway = road('footway', [[0, 0], [9, 0]], { width_m: 50 });
    expect(roadStyle(footway).surface).toBe('concrete');
    expect(roadStyle(footway, [{ x: 0, z: 0, radius: 50 }]).surface).toBe('calcada');
    expect(roadStyle(footway).widthM).toBe(4);
  });

  it('marks and paves only where it fits', () => {
    const main = roadStyle(road('secondary', [[0, 0], [9, 0]]));
    expect([main.lanes, main.sidewalkM, main.far, main.detail]).toEqual([2, 2, 'major', false]);
    expect(roadStyle(road('trunk', [[0, 0], [9, 0]], { width_m: 9.6 })).lanes).toBe(3);
    expect(roadStyle(road('trunk', [[0, 0], [9, 0]])).sidewalkM).toBe(0);
    expect(roadStyle(road('secondary', [[0, 0], [9, 0]], { surface: 'sett' })).lanes).toBe(0);
    expect(roadStyle(road('secondary', [[0, 0], [9, 0]], { bridge: true })).sidewalkM).toBe(0);
    const lane = roadStyle(road('residential', [[0, 0], [9, 0]], { width_m: 3 }));
    expect([lane.lanes, lane.sidewalkM, lane.far]).toEqual([0, 0, null]);
    expect(roadStyle(road('footway', [[0, 0], [9, 0]])).detail).toBe(true);
  });
});

describe('road plans', () => {
  const valley = (x: number): number => 50 - 20 * Math.exp(-((x / 30) ** 2));
  const hill = (x: number): number => 50 + 25 * Math.exp(-((x / 40) ** 2));

  it('spans chained bridge ways in one straight line and keeps low ones on the ground', () => {
    const plans = planRoads(
      [
        road('trunk', [[-80, 0], [0, 0]], { bridge: true }),
        road('trunk', [[0, 0], [80, 0]], { bridge: true, id: 'b' }),
        road('footway', [[-200, 50], [-150, 50]], { bridge: true, width_m: 2 }),
      ],
      (x) => valley(x),
    );
    expect(plans.map((p) => p.mode)).toEqual(['bridge', 'bridge', 'surface']);
    expect(plans[0].startY).toBeCloseTo(valley(-80), 6);
    expect(plans[0].endY).toBeCloseTo(valley(80), 2);
    expect(plans[1].startY).toBeCloseTo(plans[0].endY, 9);
    expect([plans[0].startOpen, plans[0].endOpen, plans[1].endOpen]).toEqual([true, false, true]);
    expect(deckHeight(plans[0], plans[0].length, 0, 0, valley)).toBeGreaterThan(valley(0) + 15);
    for (let i = 1; i < plans[0].line.length; i += 1) {
      expect(plans[0].cum[i] - plans[0].cum[i - 1]).toBeLessThanOrEqual(6 + 1e-9);
    }
  });

  it('hides a tunnel between its portals and keeps the approaches', () => {
    const plans = planRoads(
      [
        road('secondary', [[-150, 0], [150, 0]], { tunnel: true }),
        road('secondary', [[-150, 30], [150, 30]], { tunnel: true, id: 'flat' }),
      ],
      (x, z) => (z < 15 ? hill(x) : 50),
    );
    expect(plans.map((p) => p.mode)).toEqual(['tunnel', 'surface']);
    const [tunnel] = plans;
    expect(tunnel.portals).toHaveLength(2);
    expect(tunnel.portals[0].into).toBe(1);
    expect(tunnel.portals[1].into).toBe(-1);
    const mouth = pointAt(tunnel.line, tunnel.cum, tunnel.portals[0].at);
    expect(hill(mouth.x) - 50).toBeGreaterThanOrEqual(3 - 1e-6);
    expect(hill(mouth.x) - 50).toBeLessThan(4.5);
    const runs = visibleRuns(tunnel);
    expect(runs).toHaveLength(2);
    expect(runs[0][runs[0].length - 1][0]).toBeCloseTo(mouth.x, 6);
    expect(visibleRuns(plans[1])).toHaveLength(1);
  });

  it('pauses lane markings where another road joins, but not for driveways', () => {
    const plans = planRoads(
      [
        road('secondary', [[-100, 0], [0, 0], [100, 0]]),
        road('residential', [[0, 0], [0, 80]], { id: 'side' }),
        road('service', [[50, 0], [50, 40]], { id: 'drive', width_m: 3 }),
        road('secondary', [[100, 0], [200, 0]], { id: 'next' }),
      ],
      () => 10,
    );
    const main = plans[0];
    const state = (at: number): number => main.marked[pointAt(main.line, main.cum, at).segment];
    expect(state(50)).toBe(1);
    expect(state(100)).toBe(0);
    expect(state(103)).toBe(0);
    expect(state(110)).toBe(1);
    expect(state(150)).toBe(1);
    expect(state(199)).toBe(1);
    expect(plans[3].marked.every((m) => m === 1)).toBe(true);
    expect(plans.every((p) => p.prio >= 0 && p.prio <= 7)).toBe(true);
  });

  it('keeps the mapped Bettencourt stripes inside a junction marking gap', () => {
    for (const id of ['w1429088036', 'ordinary-footway']) {
      const [main] = planRoads([
        road('secondary', [[-30, 0], [-4, 0], [0, 0], [30, 0]]),
        road('footway', [[-4, -4], [-4, 0], [-4, 4]], { id, width_m: 2 }),
        road('secondary', [[0, 0], [0, 30]], { id: 'side' }),
      ], () => 1);
      const feature = segmentFeature(main, pointAt(main.line, main.cum, 26).segment);
      expect(feature === FEATURE_ZEBRA).toBe(id === 'w1429088036');
    }
  });

  it('paints a zebra crossing where a footpath meets a road between junctions', () => {
    const plans = planRoads(
      [
        road('secondary', [[-100, 0], [-20, 0], [100, 0]]),
        road('footway', [[-20, 0], [-20, 60]], { id: 'foot', width_m: 2 }),
        road('residential', [[100, 0], [100, 80]], { id: 'side' }),
      ],
      () => 10,
    );
    const main = plans[0];
    const state = (at: number): number => main.marked[pointAt(main.line, main.cum, at).segment];
    expect(state(80)).toBe(MARK_ZEBRA);
    expect(state(81.5)).toBe(MARK_ZEBRA);
    expect(state(78)).toBe(MARK_LANES);
    expect(state(82)).toBe(MARK_LANES);
    expect(segmentFeature(main, pointAt(main.line, main.cum, 80).segment)).toBe(FEATURE_ZEBRA);
    expect(segmentFeature(main, 0)).toBe(2);
    expect(segmentFeature(plans[2], 1)).toBe(FEATURE_WORN);
    expect(segmentFeature(plans[1], 0)).toBe(0);
    const pavement = buildTileSurfaces(plans, [0, 1, 2], createDrapeGrid(hills, 1),
      whole(41, 41), hillAt).calcada!;
    const sides = new Set<number>();
    for (let i = 0; i < pavement.positions.length / 3; i++) {
      if ((pavement.road[i * 4 + 3] & 7) !== FEATURE_ZEBRA) continue;
      expect(Math.abs(pavement.positions[i * 3] + 20)).toBeLessThanOrEqual(1.601);
      const lateral = pavement.positions[i * 3 + 2];
      if (Math.abs(lateral) > main.style.widthM / 2) sides.add(Math.sign(lateral));
    }
    expect(sides).toEqual(new Set([-1, 1]));
  });

  it('is deterministic and skips degenerate ways', () => {
    const roads = [
      road('primary', [[0, 0], [30, 5], [60, 40]]),
      road('footway', [[5, 5], [5, 5]]),
      road('steps', [[0, 0], [0, 20]], { width_m: 2 }),
      road('path', [[0, 0], [9, 9]], { width_m: 0 }),
    ];
    const a = planRoads(roads, hillAt);
    const b = planRoads(roads, hillAt);
    expect(a).toHaveLength(2);
    expect(a.map((p) => p.mode)).toEqual(['surface', 'steps']);
    expect(JSON.stringify(a.map((p) => p.line))).toBe(JSON.stringify(b.map((p) => p.line)));
  });
});

describe('road surfaces', () => {
  const drape = createDrapeGrid(hills, 1);
  const all = whole(drape.nx, drape.nz);

  it('lays ribbons into the terrain with a small lift and the full width', () => {
    const plans = planRoads([road('residential', [[-100, -60], [90, 70]], { width_m: 6 })], hillAt);
    const surfaces = buildTileSurfaces(plans, [0], drape, all, hillAt);
    const asphalt = surfaces.asphalt;
    const pavement = surfaces.calcada;
    expect(asphalt).toBeDefined();
    expect(pavement).toBeDefined();
    if (!asphalt || !pavement) return;
    const length = Math.hypot(190, 130);
    expect(groundArea(asphalt.positions, asphalt.indices)).toBeCloseTo(6 * length, 1);
    const pavementArea = groundArea(pavement.positions, pavement.indices);
    expect(pavementArea).toBeGreaterThan(3 * length);
    expect(pavementArea).toBeLessThan(3.03 * length);
    for (let i = 0; i < asphalt.positions.length / 3; i += 1) {
      const x = asphalt.positions[i * 3];
      const z = asphalt.positions[i * 3 + 2];
      const lift = asphalt.positions[i * 3 + 1] - hillAt(x, z);
      expect(lift).toBeGreaterThan(0.02);
      expect(lift).toBeLessThan(0.08);
      expect(asphalt.normals[i * 3 + 1]).toBeGreaterThan(20000);
      expect(Math.abs(asphalt.road[i * 4])).toBeLessThanOrEqual(3 * ROAD_UNITS_PER_M + 1);
      expect(asphalt.road[i * 4 + 1]).toBeGreaterThanOrEqual(-1);
      expect(asphalt.road[i * 4 + 1]).toBeLessThanOrEqual((99 + length) * ALONG_UNITS_PER_M);
      expect(asphalt.road[i * 4 + 2]).toBe(3 * ROAD_UNITS_PER_M);
    }
    expect(asphalt.baseIndexCount).toBe(asphalt.indices.length);
    expect(pavement.road[3] % 8).toBe(1);
  });

  it('keeps footpaths as detail, paints lanes on main roads and hides tunnels', () => {
    const tunnelGround = (x: number, z: number): number =>
      z > 100 ? 50 + 25 * Math.exp(-((x / 40) ** 2)) : 30;
    const plans = planRoads(
      [
        road('footway', [[-100, 0], [100, 0]], { width_m: 2 }),
        road('secondary', [[-100, 40], [100, 40]]),
        road('secondary', [[-150, 130], [150, 130]], { tunnel: true, id: 't' }),
      ],
      tunnelGround,
    );
    const flat = createDrapeGrid(makeGrid(41, 41, 8, 8, tunnelGround), 1);
    const surfaces = buildTileSurfaces(plans, [0, 1, 2], flat, whole(41, 41), tunnelGround);
    expect(surfaces.concrete?.baseIndexCount).toBe(0);
    expect(surfaces.concrete?.indices.length).toBeGreaterThan(0);
    const asphalt = surfaces.asphalt;
    if (!asphalt) throw new Error('no asphalt');
    let lanes = 0;
    let hiddenLeft = 0;
    for (let i = 0; i < asphalt.positions.length / 3; i += 1) {
      if (asphalt.road[i * 4 + 3] % 8 === 2) lanes += 1;
      const x = asphalt.positions[i * 3];
      if (asphalt.positions[i * 3 + 2] > 100 && Math.abs(x) < 50) hiddenLeft += 1;
    }
    expect(lanes).toBeGreaterThan(0);
    expect(hiddenLeft).toBe(0);
  });

  it('gives every piece of a road to exactly one tile', () => {
    const plans = planRoads([road('service', [[-150, -140], [140, 150]], { width_m: 4 })], hillAt);
    const tiles = indexTiles(plans, drape, 8);
    expect(tiles.length).toBeGreaterThan(4);
    let area = 0;
    for (const tile of tiles) {
      expect(tile.members).toEqual([0]);
      expect(tile.maxY).toBeGreaterThanOrEqual(tile.minY);
      const part = buildTileSurfaces(plans, tile.members, drape, tile.range, hillAt).concrete;
      if (part) area += groundArea(part.positions, part.indices);
    }
    expect(area).toBeCloseTo(4 * Math.hypot(290, 290), 1);
    const once = buildTileSurfaces(plans, [0], drape, all, hillAt);
    const twice = buildTileSurfaces(plans, [0], drape, all, hillAt);
    expect(trianglesOf(once)).toBe(trianglesOf(twice));
    expect(once.concrete?.positions).toEqual(twice.concrete?.positions);
  });

  it('puts the deck top of a bridge on the deck, not on the ground', () => {
    const valley = (x: number): number => 50 - 20 * Math.exp(-((x / 30) ** 2));
    const plans = planRoads([road('trunk', [[-80, 0], [80, 0]], { bridge: true })], valley);
    const grid = createDrapeGrid(makeGrid(41, 41, 8, 8, valley), 1);
    const asphalt = buildTileSurfaces(plans, [0], grid, whole(41, 41), valley).asphalt;
    if (!asphalt) throw new Error('no deck');
    let lowest = Infinity;
    for (let i = 1; i < asphalt.positions.length; i += 3) {
      lowest = Math.min(lowest, asphalt.positions[i]);
    }
    expect(lowest).toBeGreaterThan(valley(80) - 0.01);
    expect(groundArea(asphalt.positions, asphalt.indices)).toBeCloseTo(160 * (6.4 + 0.7), 1);
  });
});

describe('stairs', () => {
  it('steps up a slope with level treads that never sink into the ground', () => {
    const slope = (x: number): number => 10 + 0.3 * x;
    const [plan] = planRoads([road('steps', [[0, 0], [20, 0]], { width_m: 2 })], slope);
    const steps = layoutSteps(plan, slope);
    expect(steps.length).toBeGreaterThan(30);
    expect(steps.length).toBeLessThan(45);
    let total = 0;
    for (let k = 0; k < steps.length; k += 1) {
      const step = steps[k];
      total += step.run;
      expect(step.run).toBeGreaterThanOrEqual(TREAD_MIN_M - 1e-9);
      expect(step.run).toBeLessThanOrEqual(TREAD_MAX_M + TREAD_MIN_M);
      expect(step.level).toBeGreaterThan(slope(step.at + step.run));
      if (k > 0) expect(step.level - steps[k - 1].level).toBeCloseTo(0.3 * step.run, 1);
    }
    expect(total).toBeCloseTo(20, 6);
    const builder = new MeshBuilder();
    expect(buildSteps(plan, slope, builder)).toBe(steps.length);
    const mesh = builder.toArrays();
    expectUpFacing(mesh);
    let treads = 0;
    for (let i = 1; i < mesh.normals.length; i += 12) if (mesh.normals[i] > 0.99) treads += 1;
    expect(treads).toBe(steps.length);
    const half = new MeshBuilder();
    expect(buildSteps(plan, slope, half, (x) => x < 10)).toBeLessThan(steps.length);
  });

  it('replaces a flight by a ramp through the tread centres', () => {
    const hill = (x: number): number => (x < 10 ? 10 + 0.5 * x : 15 + 0.1 * (x - 10));
    const stairs = road('steps', [[0, 0], [20, 0], [20, 12]], { width_m: 2 });
    const [plan] = planRoads([stairs], hill);
    const steps = layoutSteps(plan, hill);
    const profile = rampProfile(plan, hill);
    expect(profile.length).toBeLessThan(steps.length / 3);
    expect(profile[0].at).toBe(0);
    expect(profile[profile.length - 1].at).toBeCloseTo(plan.length, 6);
    expect(profile.some((station) => Math.abs(station.at - 20) < 1e-6)).toBe(true);
    for (const step of steps) {
      const at = step.at + step.run / 2;
      const k = profile.findIndex((station) => station.at >= at);
      const a = profile[Math.max(k - 1, 0)];
      const b = profile[k];
      const t = b.at > a.at ? (at - a.at) / (b.at - a.at) : 0;
      expect(Math.abs(a.y + (b.y - a.y) * t - step.level)).toBeLessThanOrEqual(
        RAMP_TOLERANCE_M + 1e-9,
      );
    }
    const ramps = buildStairRamps([stairs, road('path', [[0, 5], [20, 5]])], hill);
    expect(ramps).toHaveLength(1);
    const [ramp] = ramps;
    expect(ramp.id).toBe(stairs.id);
    expect(ramp.vertices).toHaveLength(profile.length * 12);
    expect(ramp.indices).toHaveLength((profile.length - 1) * 18);
    expect(Math.max(...ramp.indices)).toBe(profile.length * 4 - 1);
    const treads = new MeshBuilder();
    buildSteps(plan, hill, treads);
    expect(ramp.indices.length).toBeLessThan(treads.toArrays().indices.length / 4);
    for (let k = 0; k < profile.length; k += 1) {
      const top = ramp.vertices[k * 12 + 1];
      expect(ramp.vertices[k * 12 + 4]).toBe(top);
      expect(ramp.vertices[k * 12 + 7]).toBeLessThan(top);
      expect(ramp.vertices[k * 12 + 10]).toBeLessThan(top);
      expect(Math.hypot(
        ramp.vertices[k * 12] - ramp.vertices[k * 12 + 3],
        ramp.vertices[k * 12 + 2] - ramp.vertices[k * 12 + 5],
      )).toBeCloseTo(2, 5);
    }
  });

  it('turns flat stretches into long landings', () => {
    const [plan] = planRoads([road('steps', [[0, 0], [12, 0]], { width_m: 2 })], () => 5);
    const steps = layoutSteps(plan, () => 5);
    expect(steps).toHaveLength(5);
    expect(new Set(steps.map((s) => s.level)).size).toBe(1);
  });
});

describe('bridges and tunnels', () => {
  const valley = (x: number): number => 50 - 20 * Math.exp(-((x / 30) ** 2));
  const roads = [
    road('trunk', [[-80, 0], [80, 0]], { bridge: true }),
    road('residential', [[0, -60], [0, 60]], { id: 'below' }),
  ];

  it('builds a deck with parapets and piers that the collider shares', () => {
    const plans = planRoads(roads, valley);
    const builder = new MeshBuilder();
    buildBridge(plans[0], valley, builder);
    const mesh = builder.toArrays();
    expectUpFacing(mesh);
    const profile = deckProfile(plans[0]);
    let top = -Infinity;
    let bottom = Infinity;
    let widest = 0;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      top = Math.max(top, mesh.positions[i + 1]);
      bottom = Math.min(bottom, mesh.positions[i + 1]);
      widest = Math.max(widest, Math.abs(mesh.positions[i + 2]));
    }
    expect(top).toBeGreaterThanOrEqual(valley(80) + profile.parapet - 1e-4);
    expect(top).toBeLessThan(valley(80) + profile.parapet + 0.13);
    expect(bottom).toBeLessThan(valley(0) - 1);
    expect(widest).toBeCloseTo(profile.half + profile.wall, 4);

    const colliders = buildBridgeColliders(roads, valley);
    expect(colliders).toHaveLength(1);
    expect(colliders[0].id).toBe('trunk');
    expect(colliders[0].indices.length % 3).toBe(0);
    expect(colliders[0].vertices.length).toBeLessThan(mesh.positions.length);
    expect(buildBridgeColliders(roads, valley)[0].vertices).toEqual(colliders[0].vertices);
  });

  it('keeps piers off the road below', () => {
    const plans = planRoads(roads, valley);
    const blocked = createOccupancy(plans, (p) => p.mode === 'surface');
    expect(blocked(0, 0)).toBe(true);
    expect(blocked(3.5, 20, 1)).toBe(true);
    expect(blocked(30, 0, 1)).toBe(false);
    const free = new MeshBuilder();
    buildBridge(plans[0], valley, free);
    const kept = new MeshBuilder();
    buildBridge(plans[0], valley, kept, blocked);
    expect(kept.triangleCount).toBeLessThan(free.triangleCount);
  });

  it('keeps a continuous collision guard behind the open waterfront handrails', () => {
    const walk = road('pedestrian', [[0, 0], [25, 0]], { bridge: true, channelBridge: true, width_m: 5 });
    const ground = () => 4;
    const solid = buildBridgeColliders([walk], ground)[0];
    for (const id of ['w453765531', 'w448147009', 'w448326456']) {
      const mapped = { ...walk, id };
      const collision = buildBridgeColliders([mapped], ground)[0];
      expect(collision.vertices).toEqual(solid.vertices);
      expect(collision.indices).toEqual(solid.indices);
      const visible = new MeshBuilder();
      buildBridge(planRoads([mapped], ground)[0], ground, visible);
      expect(visible.triangleCount).toBeGreaterThan(collision.indices.length / 3);
    }
  });

  it('builds arched portals facing out of the hill', () => {
    const hill = (x: number): number => 50 + 25 * Math.exp(-((x / 40) ** 2));
    const [plan] = planRoads([road('secondary', [[-150, 0], [150, 0]], { tunnel: true })], hill);
    const size = portalSize(plan);
    const outline = archOutline(size);
    expect(outline[0]).toEqual([size.width / 2, 0]);
    expect(outline[outline.length - 1]).toEqual([-size.width / 2, 0]);
    expect(Math.max(...outline.map((p) => p[1]))).toBeCloseTo(size.height, 6);
    const builder = new MeshBuilder();
    buildPortal(plan, plan.portals[0], hill, builder);
    const mesh = builder.toArrays();
    expectUpFacing(mesh);
    expect(builder.triangleCount).toBeGreaterThan(40);
    let facingOut = 0;
    for (let i = 0; i < mesh.normals.length; i += 3) if (mesh.normals[i] < -0.99) facingOut += 1;
    expect(facingOut).toBeGreaterThan(30);
  });

  it('groups distant ribbons and landmarks into far tiles', () => {
    const hill = (x: number): number => 50 + 25 * Math.exp(-((x / 40) ** 2));
    const plans = planRoads(
      [
        road('secondary', [[-150, 0], [150, 0]], { tunnel: true }),
        road('trunk', [[-80, 300], [80, 300]], { bridge: true }),
        road('residential', [[-80, 500], [80, 500]]),
        road('footway', [[-80, 600], [80, 600]], { width_m: 2 }),
      ],
      (x, z) => {
        if (z > 200 && z < 400) return 50 - 20 * Math.exp(-((x / 30) ** 2));
        return z < 100 ? hill(x) : 50;
      },
    );
    const colours = { soil: [1, 0, 0], concrete: [0, 1, 0], calcada: [0, 0, 1], cobble: [1, 1, 0],
      asphalt: [0.5, 0.5, 0.5] } as const;
    const options = { sampleSpacingM: 10, stripWidthM: 6, liftM: 0.4 };
    const major = buildFarRibbons(plans, 'major', () => 50, colours, options);
    const minor = buildFarRibbons(plans, 'minor', () => 50, colours, options);
    expect(major).toHaveLength(1);
    expect(minor).toHaveLength(1);
    const xs = major[0].arrays.positions.filter((_, i) => i % 3 === 0);
    expect(xs.some((x) => Math.abs(x) < 40)).toBe(false);
    expect(major[0].arrays.colors[0]).toBeCloseTo(0.5, 6);
    const landmarks = buildLandmarks(plans, () => 50);
    expect(landmarks.length).toBeGreaterThan(0);
    for (const tile of landmarks) expectUpFacing(tile.arrays);
  });
});

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe.skipIf(!hasWorld)('roads of the baked real world', () => {
  it('stay within the tile budget and build deterministically', async () => {
    const world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    const grid = gridFromWorld(world);
    const ground = (x: number, z: number): number => heightAt(grid, x, z);
    const plans = planRoads(world.roads, ground);
    const drape = createDrapeGrid(grid, 1);
    const tiles = indexTiles(plans, drape, 32);
    expect(plans.length).toBeGreaterThan(world.roads.length * 0.95);
    expect(plans.filter((p) => p.mode === 'bridge').length).toBeGreaterThan(10);
    expect(plans.filter((p) => p.mode === 'tunnel').length).toBeGreaterThan(5);
    let largest = 0;
    for (const tile of tiles) {
      const surfaces = buildTileSurfaces(plans, tile.members, drape, tile.range, ground);
      largest = Math.max(largest, trianglesOf(surfaces));
      for (const surface of SURFACES) {
        const arrays = surfaces[surface];
        if (!arrays) continue;
        expect(arrays.positions.every((value) => Number.isFinite(value))).toBe(true);
      }
    }
    expect(largest).toBeLessThan(30000);
    const busy = tiles.reduce((a, b) => (a.members.length > b.members.length ? a : b));
    const once = buildTileSurfaces(plans, busy.members, drape, busy.range, ground);
    const twice = buildTileSurfaces(plans, busy.members, drape, busy.range, ground);
    for (const surface of SURFACES) expect(once[surface]?.indices).toEqual(twice[surface]?.indices);
  });
});

describe('overlap removal', () => {
  const area = (p: number[]): number => {
    let sum = 0;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length;
      sum += p[i] * p[j + 1] - p[j] * p[i + 1];
    }
    return Math.abs(sum) / 2;
  };

  it('cuts a crossing ribbon out of another and keeps the rest', () => {
    const lower = [0, -2, 20, -2, 20, 2, 0, 2];
    const cutter = makeCutShape(new Float64Array([8, -10, 12, -10, 12, 10, 8, 10]), 1);
    const pieces = subtractConvex(lower, cutter, 0);
    expect(pieces.reduce((sum, piece) => sum + area(piece), 0)).toBeCloseTo(80 - 16, 9);
    for (const piece of pieces) {
      for (let i = 0; i < piece.length; i += 2) {
        expect(piece[i] <= 8 + 1e-9 || piece[i] >= 12 - 1e-9).toBe(true);
      }
    }
  });

  it('leaves shapes alone that only touch and reaches a hair under the cutter', () => {
    const lower = [0, 0, 4, 0, 4, 4, 0, 4];
    const beside = makeCutShape(new Float64Array([4, 0, 8, 0, 8, 4, 4, 4]), 1);
    expect(subtractConvex(lower, beside)).toEqual([lower]);
    const over = makeCutShape(new Float64Array([2, -1, 9, -1, 9, 5, 2, 5]), 1);
    const [piece] = subtractConvex(lower, over, 0.01);
    expect(area(piece)).toBeCloseTo(2.01 * 4, 9);
  });

  it('draws every spot of a junction exactly once', () => {
    const roads = [
      road('residential', [[-60, 0], [60, 0]], { width_m: 6 }),
      road('residential', [[0, -60], [0, 60]], { width_m: 6 }),
    ];
    const flat = makeGrid(64, 64, 4, 4, () => 10);
    const drape = createDrapeGrid(flat, 1);
    const ground = (): number => 10;
    const plans = planRoads(roads, ground);
    const range = { c0: 0, c1: drape.nx - 1, r0: 0, r1: drape.nz - 1 };
    const surfaces = buildTileSurfaces(plans, [0, 1], drape, range, ground);
    const asphalt = surfaces.asphalt;
    const pavement = surfaces.calcada;
    expect(asphalt && pavement).toBeTruthy();
    if (!asphalt || !pavement) return;
    const cross = 2 * 120 * 6 - 36;
    expect(groundArea(asphalt.positions, asphalt.indices)).toBeGreaterThan(cross);
    expect(groundArea(asphalt.positions, asphalt.indices)).toBeLessThan(cross * 1.002);
    const band = 2 * 120 * 9 - 81 - cross;
    expect(groundArea(pavement.positions, pavement.indices)).toBeGreaterThan(band * 0.98);
    expect(groundArea(pavement.positions, pavement.indices)).toBeLessThan(band * 1.02);
  });
});
