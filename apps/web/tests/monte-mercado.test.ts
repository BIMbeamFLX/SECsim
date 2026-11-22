import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BufferGeometry, Int16BufferAttribute, Uint8BufferAttribute } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { RIDEABLES, SCOOTER } from '../src/vehicles/config';
import { pointInRing } from '../src/world/footprints';
import type { Road, Vec2, WorldData } from '../src/world/format';
import { gridFromWorld, heightAt, isWalkable } from '../src/world/heightfield';
import {
  CABLE_CAR,
  type CableCarGround,
  parseCableCarLine,
  planCableCar,
  poseAt,
  ropeHeight,
} from '../src/world/layers/props/cablecar';
import {
  anchorNumber,
  buildingIndex,
  parseMonteMercadoIndex,
  parseMonteMercadoManifest,
  toFloatAttributes,
} from '../src/world/layers/props/montemercado';
import {
  courtyardStalls,
  parkingSpots,
  type PropGround,
  sledgeQueue,
  stallCorners,
  stallsNear,
} from '../src/world/layers/props/stalls';
import { Occ, occupancyOf } from '../src/world/layers/vegetation/occupancy';
import { loadWorld } from '../src/world/load';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

const flat: CableCarGround = { ground: () => 0, top: () => 0, free: () => true };

/** Lowest clearance of the rope over a ground, outside the station exits. */
function worstClearance(
  plan: NonNullable<ReturnType<typeof planCableCar>>,
  ground: CableCarGround,
): number {
  let worst = Infinity;
  const total = plan.supports[plan.supports.length - 1].s;
  for (let i = 0; i + 1 < plan.supports.length; i += 1) {
    const a = plan.supports[i];
    const b = plan.supports[i + 1];
    const span = b.s - a.s;
    for (let k = 1; k < 40; k += 1) {
      const t = k / 40;
      const s = a.s + span * t;
      if (s < CABLE_CAR.stationExitM || s > total - CABLE_CAR.stationExitM) continue;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const rope = ropeHeight(a.ropeY, b.ropeY, span, t, CABLE_CAR.sagRatio);
      worst = Math.min(worst, rope - ground.top(x, z));
    }
  }
  return worst;
}

describe('cable car plan', () => {
  const line: Vec2[] = [
    [0, 0],
    [0, -1000],
  ];

  it('puts stations at the ends and keeps spans short over flat ground', () => {
    const plan = planCableCar(line, flat);
    expect(plan).not.toBeNull();
    if (!plan) return;
    const { supports } = plan;
    expect(supports[0].kind).toBe('station');
    expect(supports[supports.length - 1].kind).toBe('station');
    expect(supports[0].ropeY).toBeCloseTo(CABLE_CAR.stationRopeM);
    for (let i = 0; i + 1 < supports.length; i += 1) {
      expect(supports[i + 1].s - supports[i].s).toBeLessThanOrEqual(CABLE_CAR.maxSpanM + 1e-6);
      expect(supports[i + 1].s - supports[i].s).toBeGreaterThanOrEqual(CABLE_CAR.minSpanM);
    }
    for (const pylon of supports.filter((s) => s.kind === 'pylon')) {
      expect(pylon.ropeY - pylon.ground).toBeGreaterThanOrEqual(CABLE_CAR.pylonRopeM);
      // Heading north: the model's +z faces (0, -1).
      expect(Math.abs(Math.abs(pylon.yaw) - Math.PI)).toBeLessThan(1e-6);
    }
    expect(worstClearance(plan, flat)).toBeGreaterThanOrEqual(CABLE_CAR.clearanceM - 0.06);
  });

  it('raises or adds pylons over a hill and over a tall roof', () => {
    const hill = (x: number, z: number): number => 45 * Math.exp(-(((z + 520) / 70) ** 2)) + x * 0;
    const roof = (x: number, z: number): boolean =>
      Math.abs(x) < 15 && z < -250 && z > -290;
    const ground: CableCarGround = {
      ground: hill,
      top: (x, z) => hill(x, z) + (roof(x, z) ? 30 : 0),
      free: (x, z) => !roof(x, z),
    };
    const plan = planCableCar(line, ground);
    expect(plan).not.toBeNull();
    if (!plan) return;
    expect(worstClearance(plan, ground)).toBeGreaterThanOrEqual(CABLE_CAR.clearanceM - 0.06);
    for (const pylon of plan.supports.filter((s) => s.kind === 'pylon')) {
      expect(pylon.ropeY - pylon.ground).toBeLessThanOrEqual(CABLE_CAR.maxPylonRopeM + 1e-6);
      expect(roof(pylon.x, pylon.z)).toBe(false);
    }
  });

  it('stands a pylon on every bend of the line', () => {
    const bent: Vec2[] = [
      [0, 0],
      [0, -400],
      [70, -800],
    ];
    const plan = planCableCar(bent, flat);
    expect(plan).not.toBeNull();
    const nearest = Math.min(
      ...(plan?.supports ?? []).map((s) => Math.hypot(s.x - 0, s.z + 400)),
    );
    expect(nearest).toBeLessThan(0.01);
  });

  it('runs the gondolas round a closed loop, up on the right track', () => {
    const plan = planCableCar(line, flat);
    if (!plan) throw new Error('no plan');
    const { loop } = plan;
    const expected = 2 * 1000 + Math.PI * CABLE_CAR.gaugeM;
    expect(loop.total).toBeGreaterThan(expected);
    // The rope also climbs from the stations to the pylons and sags between them.
    expect(loop.total).toBeLessThan(expected + 10);
    expect(plan.gondolas).toBe(Math.round(loop.total / CABLE_CAR.spacingM));
    const pose = { x: 0, y: 0, z: 0, yaw: 0 };
    poseAt(loop, 100, pose);
    // Going north from the valley station on the right track: east of the line.
    expect(pose.x).toBeCloseTo(CABLE_CAR.gaugeM / 2, 3);
    expect(Math.abs(Math.abs(pose.yaw) - Math.PI)).toBeLessThan(1e-6);
    poseAt(loop, loop.total / 2 + 100, pose);
    expect(pose.x).toBeCloseTo(-CABLE_CAR.gaugeM / 2, 3);
    expect(Math.abs(pose.yaw)).toBeLessThan(1e-6);
    const again = { ...pose };
    poseAt(loop, loop.total * 3 + loop.total / 2 + 100, again);
    expect(again.x).toBeCloseTo(pose.x, 3);
    expect(again.z).toBeCloseTo(pose.z, 2);
  });

  it('reads the polyline of the collage roads and rejects broken input', () => {
    expect(parseCableCarLine({ cable_car: [[1, 2], [3, 4]] })).toEqual([[1, 2], [3, 4]]);
    expect(parseCableCarLine({ cable_car: [[1, 2]] })).toBeNull();
    expect(parseCableCarLine({ cable_car: [[1, 'x'], [3, 4]] })).toBeNull();
    expect(parseCableCarLine({})).toBeNull();
    expect(parseCableCarLine(null)).toBeNull();
  });
});

/** Open ground with one wall along x = 0 (buildings at x < 0) and a road along z = 40. */
const plaza: PropGround = {
  free: (x, z, r) => x - r > 0 && Math.abs(z - 40) > 4 + r,
  wall: (x, _z, reach) => (x > 0 && x <= reach ? { x: 1, z: 0, distance: x } : null),
  height: () => 0,
};

describe('market stalls, sledges and parking', () => {
  it('fills a courtyard with two rows facing the aisle, inside the walls', () => {
    const court: Vec2[] = [
      [0, 0],
      [26, 0],
      [26, 13],
      [0, 13],
    ];
    const spots = courtyardStalls(court, { pitchM: 3.3, marginM: 0.6, max: 10 });
    expect(spots.length).toBe(10);
    for (const spot of spots) {
      for (const [x, z] of stallCorners(spot)) expect(pointInRing(court, x, z)).toBe(true);
    }
    const facings = new Set(spots.map((s) => Math.round(Math.cos(s.rot))));
    expect(facings).toEqual(new Set([1, -1]));
    for (const spot of spots) {
      // Fronts face the middle of the courtyard.
      expect(Math.sign(Math.cos(spot.rot))).toBe(spot.z < 6.5 ? 1 : -1);
    }
  });

  it('puts stalls with their backs to a wall, apart and off the marker', () => {
    const spots = stallsNear([6, 10], plaza, {
      count: 3,
      minM: 2,
      maxM: 20,
      wallReachM: 3,
      spacingM: 3.4,
      keepAway: [{ x: 6, z: 10, r: 4.5 }],
    });
    expect(spots.length).toBe(3);
    for (const spot of spots) {
      expect(Math.hypot(spot.x - 6, spot.z - 10)).toBeGreaterThanOrEqual(4.5);
      // Front (+z of the model) faces away from the wall: east.
      expect(Math.sin(spot.rot)).toBeCloseTo(1, 5);
      for (const [x, z] of stallCorners(spot)) expect(plaza.free(x, z, 0)).toBe(true);
    }
    for (let i = 0; i < spots.length; i += 1) {
      for (let j = i + 1; j < spots.length; j += 1) {
        expect(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z)).toBeGreaterThanOrEqual(
          3.4,
        );
      }
    }
  });

  it('queues sledges at the right edge of the road, fronts downhill', () => {
    const road: Road = {
      id: 1,
      kind: 'tertiary',
      width_m: 6,
      bridge: false,
      tunnel: false,
      points: [
        [0, 0],
        [0, 100],
      ],
    };
    // The road falls towards +z (south).
    const height = (_x: number, z: number): number => 50 - z * 0.2;
    const spots = sledgeQueue([3, 30], [road], height, {
      count: 3,
      spacingM: 2.4,
      maxDistanceM: 40,
      edgeM: 0.8,
    });
    expect(spots.length).toBe(3);
    expect(spots[0].z).toBeCloseTo(30, 5);
    for (const spot of spots) {
      expect(Math.cos(spot.rot)).toBeCloseTo(1, 5);
      // Right of a sledge facing south (+z) is west (-x).
      expect(spot.x).toBeCloseTo(-(3 - 0.8), 5);
    }
    expect(spots[1].z).toBeLessThan(spots[0].z);
    expect(sledgeQueue([500, 30], [road], height, {
      count: 3,
      spacingM: 2.4,
      maxDistanceM: 40,
      edgeM: 0.8,
    })).toEqual([]);
  });

  it('parks rideables along a wall, length along it', () => {
    const spots = parkingSpots([3, 10], plaza, {
      count: 2,
      minM: 1.5,
      maxM: 9,
      wallReachM: 1.2,
      spacingM: 1.3,
      keepAway: [],
    });
    expect(spots.length).toBe(2);
    for (const spot of spots) {
      expect(spot.x).toBeLessThanOrEqual(1.2);
      expect(Math.abs(Math.sin(spot.rot))).toBeLessThan(1e-6);
    }
  });
});

describe('monte-mercado manifests and rideables', () => {
  const manifest = {
    name: 'pylon',
    size_m: { x: 6.2, y: 16.6, z: 2.5 },
    triangles: { lod0: 420, lod1: 76 },
    files: { 'lod0.glb': {}, 'lod1.glb': {} },
    anchors: { rope_y_m: 16, stretch_from_y_m: 1 },
  };

  it('parses the index and the manifests the build writes', () => {
    expect(parseMonteMercadoIndex({ models: ['pylon', 'gondola', 'castle'] })).toEqual([
      'gondola',
      'pylon',
    ]);
    expect(parseMonteMercadoIndex('<!doctype html>')).toEqual([]);
    const parsed = parseMonteMercadoManifest(manifest);
    expect(parsed?.levels).toEqual(['lod0.glb', 'lod1.glb']);
    expect(parsed?.triangles).toEqual([420, 76]);
    expect(parsed && anchorNumber(parsed, 'rope_y_m', 0)).toBe(16);
    expect(parsed && anchorNumber(parsed, 'missing', 7)).toBe(7);
    expect(parseMonteMercadoManifest({ ...manifest, name: 'castle' })).toBeNull();
    expect(parseMonteMercadoManifest({ ...manifest, files: {} })).toBeNull();
    expect(parseMonteMercadoManifest(null)).toBeNull();
  });

  it('turns quantized attributes into floats', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Int16BufferAttribute([32767, -32767, 0], 3, true));
    geometry.setAttribute('color', new Uint8BufferAttribute([255, 0, 128, 255], 4, true));
    toFloatAttributes(geometry);
    const position = geometry.getAttribute('position');
    expect(position.array).toBeInstanceOf(Float32Array);
    expect(position.getX(0)).toBeCloseTo(1, 5);
    expect(position.getY(0)).toBeCloseTo(-1, 5);
    expect(geometry.getAttribute('color').getZ(0)).toBeCloseTo(128 / 255, 5);
  });

  it('finds the nearest wall and the roofs on the exact outlines', () => {
    const index = buildingIndex([
      {
        id: 1,
        kind: 'house',
        height_m: 9,
        ring: [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
        ],
      },
    ]);
    const wall = index.wall(12, 5, 3);
    expect(wall?.distance).toBeCloseTo(2, 6);
    expect(wall?.x).toBeCloseTo(1, 6);
    expect(index.wall(15, 5, 3)).toBeNull();
    expect(index.wall(5, 5, 3)).toBeNull();
    expect(index.under(5, 5).map((b) => b.height_m)).toEqual([9]);
    expect(index.under(-1, 5)).toEqual([]);
  });

  it('keeps the rideables between sprinting and the scooter', () => {
    const sprint = CONFIG.player.sprintSpeedMps;
    for (const rideable of Object.values(RIDEABLES)) {
      expect(rideable.maxSpeedMps).toBeGreaterThan(sprint);
      expect(rideable.maxSpeedMps).toBeLessThan(SCOOTER.drive.maxSpeedMps);
    }
  });
});

const COLLAGE_ROADS = join(REAL_WORLD_DIR, '..', 'world-collage', 'roads.json');
const hasWorld =
  existsSync(join(REAL_WORLD_DIR, 'meta.json')) && existsSync(COLLAGE_ROADS);

describe.skipIf(!hasWorld)('monte-mercado in the baked world', () => {
  let world: WorldData;
  let line: Vec2[] | null;

  beforeAll(async () => {
    world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    line = parseCableCarLine(JSON.parse(readFileSync(COLLAGE_ROADS, 'utf8')));
  });

  it('plans the Monte line clear of the ground and the roofs', () => {
    expect(line).not.toBeNull();
    if (!line) return;
    const grid = gridFromWorld(world);
    const roofs = world.buildings.filter((b) =>
      b.ring.some(([x, z]) => x > 1100 && x < 1500 && z > -2200 && z < 1200),
    );
    const roofAt = (x: number, z: number): number =>
      roofs.reduce((top, b) => (pointInRing(b.ring, x, z) ? Math.max(top, b.height_m) : top), 0);
    const occupancy = occupancyOf(world);
    const ground: CableCarGround = {
      ground: (x, z) => heightAt(grid, x, z),
      top: (x, z) => heightAt(grid, x, z) + roofAt(x, z),
      free: (x, z) => isWalkable(grid, x, z) && roofAt(x, z) === 0 &&
        !occupancy.blocked(x, z, Occ.Road, 1),
    };
    const plan = planCableCar(line, ground);
    expect(plan).not.toBeNull();
    if (!plan) return;
    const pylons = plan.supports.filter((s) => s.kind === 'pylon');
    expect(pylons.length).toBeGreaterThan(8);
    expect(pylons.length).toBeLessThan(40);
    // The plan checks every 2.5 m; a roof corner between two checks may come a little closer.
    expect(worstClearance(plan, ground)).toBeGreaterThanOrEqual(CABLE_CAR.clearanceM - 0.5);
    for (const pylon of pylons) {
      expect(pylon.ropeY - pylon.ground).toBeLessThanOrEqual(CABLE_CAR.maxPylonRopeM + 1e-6);
      expect(ground.free(pylon.x, pylon.z)).toBe(true);
    }
    expect(plan.gondolas).toBeGreaterThan(30);
    expect(plan.gondolas).toBeLessThan(60);
  });

  it('finds the market hall courtyard and the sledge start', () => {
    const hall = world.locations.find((l) => l.nr === 6);
    const building = world.buildings.find(
      (b) => b.holes?.length && hall && pointInRing(b.ring, hall.x, hall.z),
    );
    const court = building?.holes?.[0];
    expect(court).toBeDefined();
    if (!court) return;
    expect(courtyardStalls(court, { pitchM: 3.3, marginM: 0.6, max: 10 }).length).toBe(10);
    const grid = gridFromWorld(world);
    const start = world.features.pois.find((p) => /carros de cesto/i.test(p.name) &&
      p.kind === 'attraction');
    expect(start).toBeDefined();
    if (!start) return;
    const queue = sledgeQueue([start.x, start.z], world.roads, (x, z) => heightAt(grid, x, z),
      { count: 3, spacingM: 2.4, maxDistanceM: 40, edgeM: 0.8 });
    expect(queue.length).toBe(3);
    const occupancy = occupancyOf(world);
    const ground: PropGround = {
      free: (x, z, r) =>
        isWalkable(grid, x, z) && !occupancy.blocked(x, z, Occ.Building | Occ.Road, r),
      wall: (x, z, reach) => occupancy.wallNormal(x, z, reach),
      height: (x, z) => heightAt(grid, x, z),
    };
    const marker: Vec2 = [hall ? hall.x - 14.9 : 0, hall ? hall.z - 19.9 : 0];
    const front = stallsNear(marker, ground, { count: 4, minM: 5, maxM: 24, wallReachM: 3,
      spacingM: 3.4, keepAway: [{ x: marker[0], z: marker[1], r: 4.5 }] });
    expect(front.length).toBeGreaterThan(0);
  });
});
