import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Road, WorldData } from '../src/world/format';
import { gridFromWorld, isSea } from '../src/world/heightfield';
import { PROP_COUNT, Prop, buildPropModels } from '../src/world/layers/props/models';
import {
  HISTORIC_RADIUS_M,
  nearestLamps,
  placeProps,
  walkLine,
} from '../src/world/layers/props/placement';
import { Occ, buildOccupancy, occupancyOf } from '../src/world/layers/vegetation/occupancy';
import { loadWorld } from '../src/world/load';
import { REAL_WORLD_DIR, dirFetch, makeGrid } from './helpers';

function road(id: number, kind: string, width: number, points: [number, number][]): Road {
  return { id, kind, width_m: width, bridge: false, tunnel: false, points };
}

describe('prop models', () => {
  const models = buildPropModels();

  it('has two detail levels per slot inside the budget', () => {
    expect(models.length).toBe(PROP_COUNT);
    for (const model of models) {
      const near = (model.lods[0].index?.count ?? 0) / 3;
      const far = (model.lods[1].index?.count ?? 0) / 3;
      expect(near).toBeGreaterThan(far);
      expect(near).toBeLessThanOrEqual(420);
      expect(far).toBeLessThanOrEqual(80);
      expect(model.farM).toBeGreaterThan(model.nearM);
    }
  });

  it('marks lamp glass as glowing', () => {
    for (const slot of [Prop.LampModern, Prop.LampHistoric]) {
      const glow = models[slot].lods[0].getAttribute('aWind');
      let lit = 0;
      for (let i = 0; i < glow.count; i += 1) if (glow.getY(i) > 0.5) lit += 1;
      expect(lit).toBeGreaterThan(3);
    }
    const bench = models[Prop.Bench].lods[0].getAttribute('aWind');
    for (let i = 0; i < bench.count; i += 1) expect(bench.getY(i)).toBe(0);
  });
});

describe('walkLine', () => {
  it('visits evenly spaced points with tangents', () => {
    const visited: number[][] = [];
    walkLine(
      [
        [0, 0],
        [10, 0],
        [10, 10],
      ],
      4,
      1,
      (x, z, tx, tz, k) => visited.push([x, z, tx, tz, k]),
    );
    expect(visited.map((v) => v[4])).toEqual([0, 1, 2, 3, 4]);
    expect(visited[0].slice(0, 4)).toEqual([1, 0, 1, 0]);
    expect(visited[3][0]).toBe(10);
    expect(visited[3][1]).toBeCloseTo(3, 9);
    expect(visited[3].slice(2, 4)).toEqual([0, 1]);
  });
});

describe('prop placement on a synthetic town', () => {
  const grid = makeGrid(101, 101, 8, 8, (_x, z) => (z > 300 ? -5 : 2 + (300 - z) * 0.05));
  const roads = [
    road(1, 'secondary', 8, [
      [-380, 0],
      [380, 0],
    ]),
    road(2, 'pedestrian', 5, [
      [-380, 285],
      [380, 285],
    ]),
    { ...road(3, 'secondary', 8, [[-380, -100], [380, -100]]), tunnel: true },
  ];
  const buildings = [
    {
      id: 'cafe',
      kind: 'yes',
      height_m: 6,
      ring: [
        [100, 40],
        [120, 40],
        [120, 60],
        [100, 60],
      ] as [number, number][],
    },
  ];
  const occupancy = buildOccupancy({
    sizeX: grid.sizeX,
    sizeZ: grid.sizeZ,
    roads,
    buildings,
    areas: [],
  });
  const input = {
    grid,
    roads,
    pois: [
      { name: 'Cafe', kind: 'cafe', x: 110, z: 50 },
      { name: 'View', kind: 'viewpoint', x: -200, z: 150 },
    ],
    areas: [],
    locations: [
      { nr: 7, name: 'Centre', purpose: '', lat: 0, lon: 0, x: 0, z: 0, verified: true },
    ],
    occupancy,
    residentialLamps: true,
    spacingScale: 1,
    seed: 5,
  };
  const placement = placeProps(input);

  it('is deterministic', () => {
    const again = placeProps(input);
    expect(Array.from(again.items.x)).toEqual(Array.from(placement.items.x));
    expect(again.lamps).toEqual(placement.lamps);
  });

  it('lines the main road with lamps on both sides, none in the tunnel', () => {
    const lampSlots: number[] = [Prop.LampModern, Prop.LampHistoric];
    let north = 0;
    let south = 0;
    for (let i = 0; i < placement.items.count; i += 1) {
      if (!lampSlots.includes(placement.items.model[i])) continue;
      const z = placement.items.z[i];
      expect(Math.abs(z + 100)).toBeGreaterThan(20);
      if (Math.abs(z) < 10) {
        if (z < 0) north += 1;
        else south += 1;
        expect(Math.abs(z)).toBeGreaterThan(4);
      }
    }
    expect(north).toBeGreaterThan(5);
    expect(south).toBeGreaterThan(5);
    expect(placement.lamps.length).toBe(
      (placement.counts[Prop.LampModern] ?? 0) + (placement.counts[Prop.LampHistoric] ?? 0),
    );
  });

  it('uses historic lamps in the centre and modern ones outside', () => {
    for (let i = 0; i < placement.items.count; i += 1) {
      const x = placement.items.x[i];
      const z = placement.items.z[i];
      if (Math.abs(z) > 10) continue;
      const model = placement.items.model[i];
      if (Math.hypot(x, z) < HISTORIC_RADIUS_M - 5) expect(model).toBe(Prop.LampHistoric);
    }
    expect(placement.counts[Prop.LampHistoric]).toBeGreaterThan(10);
  });

  it('keeps every prop on free ground', () => {
    for (let i = 0; i < placement.items.count; i += 1) {
      const x = placement.items.x[i];
      const z = placement.items.z[i];
      expect(isSea(grid, x, z)).toBe(false);
      const model = placement.items.model[i];
      const kerbside = model === Prop.LampModern || model === Prop.LampHistoric;
      const mask = kerbside ? Occ.Building : Occ.Building | Occ.Road;
      expect(occupancy.at(x, z) & mask).toBe(0);
    }
  });

  it('puts bollards and benches on the promenade, parasols at the cafe', () => {
    expect(placement.counts[Prop.Bollard]).toBeGreaterThan(50);
    expect(placement.counts[Prop.Bench]).toBeGreaterThan(3);
    const parasols =
      (placement.counts[Prop.ParasolCream] ?? 0) +
      (placement.counts[Prop.ParasolTerracotta] ?? 0) +
      (placement.counts[Prop.ParasolGreen] ?? 0);
    expect(parasols).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < placement.items.count; i += 1) {
      if (placement.items.model[i] !== Prop.Bollard) continue;
      expect(placement.items.z[i]).toBeGreaterThan(285);
    }
  });

  it('finds the nearest lamps', () => {
    const near = nearestLamps(placement.lamps, 0, 0, 3, 80);
    expect(near.length).toBe(3);
    const d = near.map((lamp) => Math.hypot(lamp.x, lamp.z));
    expect(d[0]).toBeLessThanOrEqual(d[1]);
    expect(d[1]).toBeLessThanOrEqual(d[2]);
    expect(nearestLamps(placement.lamps, 0, -350, 3, 20)).toEqual([]);
  });
});

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe.skipIf(!hasWorld)('prop placement in the baked world', () => {
  let world: WorldData;

  beforeAll(async () => {
    world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
  });

  it('stays sparse', () => {
    const placement = placeProps({
      grid: gridFromWorld(world),
      roads: world.roads,
      pois: world.features.pois,
      areas: world.features.areas,
      locations: world.locations,
      occupancy: occupancyOf(world),
      residentialLamps: true,
      spacingScale: 1,
      seed: 1,
    });
    expect(placement.lamps.length).toBeGreaterThan(1000);
    expect(placement.items.count).toBeLessThan(16000);
    expect(placement.counts[Prop.LampHistoric]).toBeGreaterThan(50);
  });
});
