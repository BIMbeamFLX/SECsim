import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, InterleavedBuffer, InterleavedBufferAttribute, Vector3 } from 'three';
import { dressVehicleRear } from '../src/world/layers/traffic/rearDetails';
import { beforeAll, describe, expect, it } from 'vitest';
import { HANDOVER } from '../src/cinematic/scenes/arrival/handover';
import { CONFIG, LAYER_NAMES } from '../src/config';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { createFootprintIndex } from '../src/world/footprints';
import type { Building, FeaturePoi, Road, WorldData, WorldLocation } from '../src/world/format';
import { gridFromWorld } from '../src/world/heightfield';
import { createVehicleColliders, parkedVehiclePose, TRAFFIC_TIERS } from '../src/world/layers/traffic';
import {
  parseVehicleIndex,
  parseVehicleManifest,
  shadeVehicleGlass,
  shapeOf,
} from '../src/world/layers/traffic/library';
import {
  TRAFFIC,
  findJunctions,
  footprintsOverlap,
  placeTraffic,
  type Footprint,
  type TrafficInput,
  type TrafficPlacement,
  type VehicleShape,
} from '../src/world/layers/traffic/placement';
import { createRoadIndex } from '../src/vehicles/roadIndex';
import { loadWorld } from '../src/world/load';
import { REAL_WORLD_DIR, dirFetch, makeGrid } from './helpers';

function road(id: number, kind: string, width: number, points: [number, number][]): Road {
  return { id, kind, width_m: width, bridge: false, tunnel: false, points };
}

const SHAPES: VehicleShape[] = [
  {
    kind: 'car',
    lengthM: 4.4,
    widthM: 1.8,
    heightM: 1.4,
    palette: [
      [0.8, 0.8, 0.8],
      [0.2, 0.02, 0.02],
    ],
  },
  { kind: 'car', lengthM: 4.0, widthM: 1.75, heightM: 1.45, palette: [[0.1, 0.1, 0.12]] },
  { kind: 'taxi', lengthM: 4.5, widthM: 1.85, heightM: 1.4, palette: [] },
  { kind: 'van', lengthM: 4.9, widthM: 1.9, heightM: 2.2, palette: [[0.85, 0.85, 0.83]] },
  { kind: 'bus', lengthM: 12, widthM: 2.55, heightM: 3.1, palette: [] },
  { kind: 'scooter', lengthM: 1.6, widthM: 0.7, heightM: 1.2, palette: [[0.4, 0.7, 0.6]] },
];

function printOf(placement: TrafficPlacement, i: number): Footprint {
  const shape = SHAPES[placement.items.model[i]];
  const rot = placement.items.rot[i];
  return {
    x: placement.items.x[i],
    z: placement.items.z[i],
    dx: Math.sin(rot),
    dz: Math.cos(rot),
    halfL: shape.lengthM / 2,
    halfW: shape.widthM / 2,
  };
}

function kindAt(placement: TrafficPlacement, i: number): string {
  return SHAPES[placement.items.model[i]].kind;
}

describe('vehicle manifests', () => {
  const manifest = {
    name: 'car_hatch',
    kind: 'car',
    title: 'Car',
    author: 'Quaternius',
    source: 'https://poly.pizza/m/unqqkULtRU',
    license: 'CC0-1.0',
    size_m: { x: 1.92, y: 1.4, z: 4.05 },
    collider: { centre: [0, 0.6, 0], half: [0.89, 0.6, 2.02] },
    triangles: { lod0: 1714, lod1: 300, lod2: 20 },
    paint: { palette: ['#e9e9e6', 'red', '#8e1e1e'] },
    glow: true,
    files: { 'lod0.glb': {}, 'lod1.glb': {}, 'lod2.glb': {} },
  };

  it('accepts a complete manifest and keeps only hex paint', () => {
    const parsed = parseVehicleManifest(manifest);
    expect(parsed?.kind).toBe('car');
    expect(parsed?.triangles).toEqual([1714, 300, 20]);
    expect(parsed?.palette).toEqual(['#e9e9e6', '#8e1e1e']);
    const shape = shapeOf(parsed!);
    expect(shape.lengthM).toBeCloseTo(4.04, 6);
    expect(shape.widthM).toBeCloseTo(1.78, 6);
    // sRGB #e9e9e6 is about 0.82 in linear light.
    expect(shape.palette[0][0]).toBeGreaterThan(0.78);
    expect(shape.palette[0][0]).toBeLessThan(0.85);
  });

  it('rejects missing levels, unknown kinds and broken boxes', () => {
    expect(parseVehicleManifest({ ...manifest, files: { 'lod0.glb': {} } })).toBeNull();
    expect(parseVehicleManifest({ ...manifest, kind: 'tank' })).toBeNull();
    expect(parseVehicleManifest({ ...manifest, collider: { centre: [0, 0, 0], half: [1, 0, 2] } }))
      .toBeNull();
    expect(parseVehicleIndex({ vehicles: ['taxi', '../x', 3] })).toEqual(['taxi']);
    expect(parseVehicleIndex(null)).toEqual([]);
  });
});

describe('parked vehicle hero fittings', () => {
  it('retains meshopt attributes and merges opaque fittings into a single draw', () => {
    const body = new BoxGeometry(1.95, 2.2, 4.9).translate(0, 1.1, 0);
    const count = body.getAttribute('position').count;
    body.setAttribute('color', new InterleavedBufferAttribute(
      new InterleavedBuffer(new Uint16Array(count * 4).fill(65535), 4), 4, 0, true,
    ));
    body.setAttribute('aPaint', new Float32BufferAttribute(new Float32Array(count).fill(1), 1));
    body.setAttribute('aGlow', new Float32BufferAttribute(new Float32Array(count), 1));
    const truckBody = body.clone();
    // Outer vertices of Kenney's octagonal front plate holder.
    truckBody.getAttribute('position').setXYZ(0, .2625, .3697, 3.3);
    const truck = dressVehicleRear(truckBody, 'truck_box');
    expect(truck.groups).toHaveLength(0);
    const position = truck.getAttribute('position'), normal = truck.getAttribute('normal');
    expect(position.getZ(0)).toBeLessThan(3.214);
    const front = Array.from({ length: position.count - count }, (_, i) => count + i)
      .filter(i => position.getZ(i) > 3);
    expect(front.length).toBeGreaterThan(0);
    expect(front.every(i => normal.getZ(i) === 1)).toBe(true);
    truck.dispose();
    for (const [name, sill, frontZ] of [
      ['car_hatch', .951, 1.97], ['car_sedan', .815, 2.23],
    ] as const) {
      const car = dressVehicleRear(body.clone(), name);
      const vertices = car.getAttribute('position');
      const added = Array.from({ length: vertices.count - count }, (_, i) => count + i);
      expect(car.groups).toHaveLength(0);
      expect(added.some(i => vertices.getZ(i) > frontZ)).toBe(true);
      for (const side of [-1, 1]) {
        expect(added.some(i => vertices.getX(i) * side > .2 && vertices.getZ(i) > .5 &&
          vertices.getY(i) > sill && vertices.getY(i) < sill + .08)).toBe(true);
        if (name === 'car_sedan') {
          for (const axle of [1.2717, -1.3288]) {
            const rim = added.filter(i => car.getAttribute('normal').getX(i) === side &&
              Math.hypot(vertices.getY(i) - .2792, vertices.getZ(i) - axle) < .15);
            expect(rim).toHaveLength(48);
          }
        }
      }
      car.dispose();
    }
    const sport = dressVehicleRear(body.clone(), 'car_sport');
    expect(sport.groups).toHaveLength(0);
    // Front and rear fittings, both handles and five pockets and bevels on each rim.
    expect((sport.index!.count - body.index!.count) / 3).toBeLessThanOrEqual(240);
    const sportNormals = sport.getAttribute('normal');
    for (const side of [-1, 1]) {
      let rimVertices = 0;
      for (let i = count; i < sportNormals.count; i++) {
        if (sportNormals.getX(i) === side && sport.getAttribute('position').getY(i) < .6) rimVertices++;
      }
      expect(rimVertices).toBe(80);
    }
    const sportPoints = sport.getAttribute('position');
    expect(Array.from({ length: sportPoints.count - count }, (_, i) => sportPoints.getZ(count + i))
      .some(depth => depth > 2.18)).toBe(true);
    sport.dispose();
    expect(dressVehicleRear(body, 'scooter_parked')).toBe(body);
    const dressed = dressVehicleRear(body, 'van');
    expect(dressed.groups).toHaveLength(0);
    expect(dressed.getAttribute('position').count).toBeGreaterThan(count);
    expect(dressed.getAttribute('color').array).toBeInstanceOf(Uint16Array);
    expect(dressed.getAttribute('color').getW(count)).toBe(1);
    expect(dressed.getAttribute('aPaint').getX(count - 1)).toBe(1);
    expect(dressed.getAttribute('aPaint').getX(count)).toBe(0);
    expect(dressed.index!.count - body.index!.count).toBeLessThan(450);
    dressed.dispose();
  });
});

describe('traffic helpers', () => {
  it('tilts the parked collider around the same base as the body', async () => {
    await initRapier();
    const grid = makeGrid(11, 11, 2, 2, (x, z) => 8 + 0.05 * z - 0.03 * x);
    const world = createPhysicsWorld(grid, []);
    try {
      const box = { x: 0, y: 8.02, z: 0, rot: 0.25, half: [1, 1, 3] as [number, number, number] };
      const pose = parkedVehiclePose(box, grid);
      const [collider] = createVehicleColliders(world.rapier, world.world, [box], [pose]);
      const bottom = new Vector3(0, -1, 2).applyQuaternion(collider.rotation()).add(collider.translation());
      expect(bottom.distanceTo(new Vector3(0, 0, 2).applyMatrix4(pose))).toBeLessThan(1e-5);
    } finally {
      world.dispose();
    }
  });

  it('seats all four corners of a parked vehicle on the sloped road in either direction', () => {
    const surface = (x: number, z: number): number => 8 + x * 0.04 - z * 0.05;
    const grid = makeGrid(21, 21, 2, 2, surface);
    for (const rot of [0.8, 0.8 + Math.PI]) {
      const pose = parkedVehiclePose({ x: 0, y: 8.02, z: 0, rot, half: [1, 1, 3] }, grid);
      for (const x of [-1, 1]) {
        for (const z of [-3, 3]) {
          const corner = new Vector3(x, 0, z).applyMatrix4(pose);
          expect(corner.y - surface(corner.x, corner.z)).toBeCloseTo(0.02, 5);
        }
      }
      expect(pose.determinant()).toBeCloseTo(1, 6);
    }
  });
  it('keeps the same glass tint at the same height across detail levels', () => {
    const levels = [1, 0.5].map(bottom => {
      const geometry = new BufferGeometry();
      const heights = [bottom, 1.5, 2, 3];
      const glass = [0.022, 0.03, 0.038];
      geometry.setAttribute('position', new Float32BufferAttribute(heights.flatMap(y => [0, y, 0]), 3));
      geometry.setAttribute('color', new Float32BufferAttribute([...glass, ...glass, ...glass, 1, 0, 0], 3));
      return geometry;
    });
    shadeVehicleGlass(levels);
    const [fine, coarse] = levels.map(g => g.getAttribute('color'));
    expect(coarse.getZ(1)).toBe(fine.getZ(1));
    expect(fine.getZ(2)).toBeGreaterThan(fine.getZ(1));
    expect(fine.getZ(1)).toBeGreaterThan(fine.getZ(0));
    expect(coarse.getX(3)).toBe(1);
  });
  it('tells overlapping footprints from neighbours in a parking row', () => {
    const a = { x: 0, z: 0, dx: 1, dz: 0, halfL: 2.2, halfW: 0.9 };
    expect(footprintsOverlap(a, { ...a, x: 4 })).toBe(true);
    expect(footprintsOverlap(a, { ...a, x: 5.5 })).toBe(false);
    expect(footprintsOverlap(a, { ...a, x: 2.5, z: 1.5, dx: 0, dz: 1 })).toBe(true);
    expect(footprintsOverlap(a, { ...a, z: 2 })).toBe(false);
  });

  it('finds crossings and tees, not the joint between two parts of one street', () => {
    const roads = [
      road(1, 'residential', 6, [[-50, 0], [0, 0], [50, 0]]),
      road(2, 'residential', 6, [[0, -50], [0, 0]]),
      road(3, 'residential', 6, [[50, 0], [100, 0]]),
      road(4, 'footway', 2, [[100, 0], [100, 40]]),
    ];
    expect(findJunctions(roads)).toEqual([[0, 0]]);
  });
});

describe('traffic placement in a synthetic town', () => {
  const grid = makeGrid(101, 101, 8, 8, () => 2);
  const roads = [
    road(1, 'residential', 7, [[-380, 0], [0, 0], [380, 0]]),
    road(2, 'residential', 7, [[0, -380], [0, -200], [0, 0], [0, 380]]),
    road(3, 'steps', 2, [[200, 6], [200, 60]]),
    road(4, 'secondary', 8, [[-380, -200], [0, -200], [380, -200]]),
  ];
  const locations: WorldLocation[] = [
    { nr: 7, name: 'Centre', purpose: '', lat: 0, lon: 0, x: -150, z: 5, verified: true },
  ];
  const pois: FeaturePoi[] = [
    { name: 'Rank', kind: 'taxi', x: 100, z: 9 },
    { name: 'Station', kind: 'bus_station', x: -300, z: -192 },
    { name: 'Cafe A', kind: 'cafe', x: 300, z: 10 },
    { name: 'Cafe B', kind: 'bar', x: 305, z: 14 },
  ];
  // A house whose front reaches into the street: the kerb in front of it stays empty.
  const house: Building = {
    id: 'house',
    kind: 'house',
    height_m: 8,
    ring: [[-260, -3], [-230, -3], [-230, 3], [-260, 3]],
  };
  const footprints = createFootprintIndex([house]);
  const input: TrafficInput = {
    grid,
    roads,
    pois,
    locations,
    footprints,
    shapes: SHAPES,
    seed: 7,
    fill: 0.8,
    maxVehicles: 10000,
  };
  const placement = placeTraffic(input);
  const indices = Array.from({ length: placement.items.count }, (_, i) => i);

  it('keeps the whole parked body outside a painted footpath crossing', () => {
    const street = road(1, 'residential', 7, [[-100, 0], [100, 0]]);
    const options = { ...input, roads: [street], pois: [], locations: [], fill: 1 };
    const original = placeTraffic(options);
    const i = original.boxes.findIndex((box) => Math.abs(box.x) < 50);
    expect(i).toBeGreaterThanOrEqual(0);
    const car = printOf(original, i);
    const x = car.x + car.halfL;
    const crossing = { x, z: 0, dx: 1, dz: 0, halfL: 1.6, halfW: 3.5 };
    expect(footprintsOverlap(car, crossing)).toBe(true);
    const marked = placeTraffic({ ...options, roads: [
      road(1, 'residential', 7, [[-100, 0], [x, 0], [100, 0]]),
      road(2, 'footway', 2, [[x, -9], [x, 0], [x, 9]]),
    ] });
    expect(marked.boxes.length).toBeGreaterThan(0);
    for (let n = 0; n < marked.items.count; n++) {
      expect(footprintsOverlap(printOf(marked, n), crossing)).toBe(false);
    }
  });

  it('is deterministic and gives every vehicle a box', () => {
    const again = placeTraffic(input);
    expect(Array.from(again.items.x)).toEqual(Array.from(placement.items.x));
    expect(Array.from(again.items.model)).toEqual(Array.from(placement.items.model));
    expect(placement.boxes.length).toBe(placement.items.count);
    placement.boxes.forEach((box, i) => {
      const shape = SHAPES[placement.items.model[i]];
      expect(box.half).toEqual([shape.widthM / 2, shape.heightM / 2, shape.lengthM / 2]);
      expect(box.y).toBeCloseTo(2 + TRAFFIC.liftM, 5);
    });
  });

  it.each(['pedestrian', 'residential', 'tertiary'])('parks cafe scooters lengthwise outside a %s street', (kind) => {
    const placed = placeTraffic({
      ...input,
      roads: [road(1, kind, 5, [[-100, 0], [100, 0]])],
      pois: [{ name: 'Cafe', kind: 'cafe', x: 10, z: 5 }],
      locations: [],
    });
    expect(placed.counts.scooter).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < placed.items.count; i++) {
      if (kindAt(placed, i) !== 'scooter') continue;
      const slot = printOf(placed, i);
      expect(Math.abs(slot.dx)).toBeCloseTo(1);
      expect(Math.abs(slot.z) - slot.halfW).toBeCloseTo(2.5 + TRAFFIC.kerbGapM);
    }
  });

  it('parks cars along one kerb with the junction, stairs and place kept free', () => {
    const parked = indices.filter((i) => ['car', 'van'].includes(kindAt(placement, i)));
    expect(parked.length).toBeGreaterThan(60);
    for (const i of parked) {
      const print = printOf(placement, i);
      expect(Math.hypot(print.x, print.z)).toBeGreaterThanOrEqual(
        TRAFFIC.junctionClearM + print.halfL - 1e-6,
      );
      expect(Math.hypot(print.x + 150, print.z - 5)).toBeGreaterThanOrEqual(
        TRAFFIC.placeClearM + print.halfL - 1e-6,
      );
      for (let z = 6; z <= 60; z += 2) {
        expect(Math.hypot(print.x - 200, print.z - z)).toBeGreaterThanOrEqual(
          TRAFFIC.structureClearM + print.halfL - 1e-6,
        );
      }
    }
    const onMain = parked.filter(
      (i) => Math.abs(placement.items.z[i]) < 6 && Math.abs(placement.items.x[i]) > 20,
    );
    const sides = new Set(onMain.map((i) => Math.sign(placement.items.z[i])));
    expect(onMain.length).toBeGreaterThan(20);
    expect(sides.size).toBe(1);
    // Inside the carriageway, at the kerb.
    for (const i of onMain) {
      const width = SHAPES[placement.items.model[i]].widthM;
      expect(Math.abs(placement.items.z[i])).toBeCloseTo(3.5 - width / 2 - TRAFFIC.kerbGapM, 5);
    }
  });

  it('keeps every part of a vehicle out of buildings', () => {
    for (const i of indices) {
      const print = printOf(placement, i);
      for (const along of [-1, 0, 1]) {
        for (const across of [-1, 0, 1]) {
          const x = print.x + print.dx * print.halfL * along - print.dz * print.halfW * across;
          const z = print.z + print.dz * print.halfL * along + print.dx * print.halfW * across;
          expect(footprints.contains(x, z)).toBe(false);
        }
      }
    }
  });

  it('lets no two vehicles overlap', () => {
    for (const i of indices) {
      for (const j of indices) {
        if (j <= i) continue;
        expect(footprintsOverlap(printOf(placement, i), printOf(placement, j))).toBe(false);
      }
    }
  });

  it('stands a taxi rank, a bus at the station and scooters outside the cafes', () => {
    const near = (kind: string, x: number, z: number, radius: number) =>
      indices.filter(
        (i) =>
          kindAt(placement, i) === kind &&
          Math.hypot(placement.items.x[i] - x, placement.items.z[i] - z) < radius,
      ).length;
    expect(near('taxi', 100, 9, 20)).toBeGreaterThanOrEqual(TRAFFIC.taxi.min);
    expect(near('taxi', 100, 9, 20)).toBeLessThanOrEqual(TRAFFIC.taxi.max);
    expect(near('bus', -300, -192, 40)).toBeGreaterThanOrEqual(1);
    expect(near('scooter', 302, 12, 25)).toBeGreaterThanOrEqual(TRAFFIC.scooter.min);
    expect(near('scooter', 302, 12, 25)).toBeLessThanOrEqual(TRAFFIC.scooter.max);
    expect(placement.counts.taxi + placement.counts.bus + placement.counts.scooter).toBe(
      indices.filter((i) => ['taxi', 'bus', 'scooter'].includes(kindAt(placement, i))).length,
    );
  });

  it('keeps taxis, buses and scooters when the cap cuts and drops far cars first', () => {
    const capped = placeTraffic({ ...input, maxVehicles: 20 });
    expect(capped.items.count).toBe(20);
    const special = placement.counts.taxi + placement.counts.bus + placement.counts.scooter;
    const kept = capped.counts.taxi + capped.counts.bus + capped.counts.scooter;
    expect(kept).toBe(Math.min(20, special));
  });

  it('leaves steep streets and clearings empty', () => {
    const steep = makeGrid(101, 101, 8, 8, (x) => 50 + x * 0.15);
    const onSlope = placeTraffic({ ...input, grid: steep, pois: [] });
    expect(onSlope.counts.car + onSlope.counts.van).toBe(0);
    const cleared = placeTraffic({ ...input, clearings: [{ x: 200, z: -200, radiusM: 60 }] });
    for (let i = 0; i < cleared.items.count; i += 1) {
      expect(Math.hypot(cleared.items.x[i] - 200, cleared.items.z[i] + 200)).toBeGreaterThan(60);
    }
  });
});

describe('traffic budget', () => {
  it('is a layer of its own with a budget per tier', () => {
    expect(LAYER_NAMES).toContain('traffic');
    for (const quality of ['low', 'medium', 'high'] as const) {
      const tier = TRAFFIC_TIERS[quality];
      expect(CONFIG.quality[quality].layerTriangles.traffic).toBeGreaterThan(0);
      expect(tier.nearM).toBeLessThan(tier.midM);
      expect(tier.midM).toBeLessThan(tier.farM);
    }
  });
});

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe.skipIf(!hasWorld)('traffic placement in the baked world', () => {
  let world: WorldData;
  let placement: TrafficPlacement;
  const start = { ...HANDOVER.spawnHint, radiusM: 15 };

  beforeAll(async () => {
    world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    placement = placeTraffic({
      grid: gridFromWorld(world),
      roads: world.roads,
      pois: world.features.pois,
      locations: world.locations,
      footprints: createFootprintIndex(world.buildings),
      shapes: SHAPES,
      seed: 1,
      fill: TRAFFIC_TIERS.medium.fill,
      maxVehicles: TRAFFIC_TIERS.medium.maxVehicles,
      clearings: [start],
    });
  });

  it('fills the town within the tier cap', () => {
    expect(placement.items.count).toBeLessThanOrEqual(TRAFFIC_TIERS.medium.maxVehicles);
    expect(placement.counts.car).toBeGreaterThan(300);
    expect(placement.counts.taxi).toBeGreaterThanOrEqual(TRAFFIC.taxi.min * 4);
    expect(placement.counts.bus).toBeGreaterThanOrEqual(2);
    expect(placement.counts.scooter).toBeGreaterThanOrEqual(20);
  });

  it('keeps both ends of every cafe scooter clear of all mapped streets', () => {
    const roads = createRoadIndex(world.roads);
    for (let i = 0; i < placement.items.count; i++) {
      if (kindAt(placement, i) !== 'scooter') continue;
      const slot = printOf(placement, i);
      for (const along of [-slot.halfL, 0, slot.halfL]) {
        expect(roads.isRoad(slot.x + along * slot.dx, slot.z + along * slot.dz, slot.halfW)).toBe(false);
      }
    }
  });

  it('keeps places, the move-in start and buildings free', () => {
    const footprints = createFootprintIndex(world.buildings);
    for (let i = 0; i < placement.items.count; i += 1) {
      const x = placement.items.x[i];
      const z = placement.items.z[i];
      expect(footprints.contains(x, z)).toBe(false);
      expect(Math.hypot(x - start.x, z - start.z)).toBeGreaterThan(start.radiusM);
      for (const location of world.locations) {
        expect(Math.hypot(x - location.x, z - location.z)).toBeGreaterThan(TRAFFIC.placeClearM);
      }
    }
  });
});
