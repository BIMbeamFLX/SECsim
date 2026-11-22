import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CONFIG, type Quality } from '../src/config';
import { pointInRing } from '../src/world/footprints';
import type { Building, FeatureArea, Road, WorldData } from '../src/world/format';
import { gridFromWorld } from '../src/world/heightfield';
import {
  fetchPropIndex,
  parseIndexNames,
  parsePropManifest,
} from '../src/world/layers/props/library';
import { placeProps } from '../src/world/layers/props/placement';
import { REAL_DISTANCE_SCALE } from '../src/world/layers/props/real';
import {
  STREET_DIR,
  STREET_DRAW,
  STREET_MODELS,
  WALL_LAMP_MOUNT_M,
  junctions,
  placeStreetProps,
  streetModelsFor,
  type StreetInput,
  type StreetModel,
  type StreetPlacement,
} from '../src/world/layers/props/street';
import {
  parsePlantGlb,
  parseVegManifest,
  REAL_SLOTS,
} from '../src/world/layers/vegetation/assets';
import { buildOccupancy, occupancyOf } from '../src/world/layers/vegetation/occupancy';
import { loadWorld } from '../src/world/load';
import { worldZones, type WorldZones } from '../src/world/zones';
import { REAL_WORLD_DIR, dirFetch, makeGrid } from './helpers';

function road(id: number, kind: string, width: number, points: [number, number][]): Road {
  return { id, kind, width_m: width, bridge: false, tunnel: false, points };
}

function box(x0: number, z0: number, x1: number, z1: number): [number, number][] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

function itemsOf(placement: StreetPlacement, model: StreetModel): number[] {
  const index = STREET_MODELS.indexOf(model);
  const out: number[] = [];
  for (let i = 0; i < placement.items.count; i += 1) {
    if (placement.items.model[i] === index) out.push(i);
  }
  return out;
}

/** Front direction (+z of the model) of item i. */
function front(placement: StreetPlacement, i: number): [number, number] {
  return [Math.sin(placement.items.rot[i]), Math.cos(placement.items.rot[i])];
}

const ZONES: WorldZones = {
  oldTown: [{ x: 0, z: 0, radius: 2000 }],
  centre: { x: 0, z: 0, radius: 100 },
  harbour: { x: 9000, z: 9000, radius: 10 },
};

describe('street furniture on a synthetic town', () => {
  const grid = makeGrid(101, 101, 8, 8, (_x, z) => (z > 300 ? -5 : 2 + (300 - z) * 0.05));
  const roads = [
    road(1, 'secondary', 8, [
      [-300, 0],
      [0, 0],
    ]),
    road(2, 'secondary', 8, [
      [0, 0],
      [300, 0],
    ]),
    road(3, 'residential', 6, [
      [0, 0],
      [0, -200],
    ]),
    road(4, 'pedestrian', 5, [
      [-300, 150],
      [300, 150],
    ]),
    road(5, 'residential', 4, [
      [200, -30],
      [200, -160],
    ]),
  ];
  const buildings: Building[] = [-260, -200, -140, -80, 40, 100].map((x, i) => ({
    id: `house${i}`,
    kind: 'yes',
    height_m: 12,
    ring: box(x, 154, x + 24, 170),
  }));
  const areas: FeatureArea[] = [{ kind: 'outdoor_seating', ring: box(-60, 40, -36, 60) }];
  // A pool right where the cafe bin would go, and a stream across the pedestrian street.
  const water = [{ ring: box(-156, 54, -144, 66), kind: 'pond' }];
  const waterways = [
    {
      kind: 'stream',
      width_m: 3,
      tunnel: false,
      points: [
        [-10, 100],
        [-10, 200],
      ] as [number, number][],
    },
  ];
  const occupancy = buildOccupancy({
    sizeX: grid.sizeX,
    sizeZ: grid.sizeZ,
    roads,
    buildings,
    areas,
  });
  const input: StreetInput = {
    grid,
    roads,
    pois: [
      { name: 'Bottles', kind: 'recycling', x: 150, z: 60 },
      { name: 'Cafe', kind: 'cafe', x: -150, z: 60 },
      { name: 'Gelado', kind: 'ice_cream', x: 120, z: -60 },
      { name: 'Car park', kind: 'parking', x: -150, z: -60 },
    ],
    areas,
    buildings,
    occupancy,
    zones: ZONES,
    quality: 'medium',
    seed: 11,
    water,
    waterways,
  };
  const placement = placeStreetProps(input);

  it('is deterministic', () => {
    const again = placeStreetProps(input);
    expect(Array.from(again.items.x)).toEqual(Array.from(placement.items.x));
    expect(Array.from(again.items.model)).toEqual(Array.from(placement.items.model));
    expect(again.counts).toEqual(placement.counts);
  });

  it('finds the T junction of the main road and the side street', () => {
    const nodes = [...junctions(roads).values()];
    expect(nodes).toHaveLength(1);
    expect(nodes[0]).toMatchObject({ x: 0, z: 0, ends: 3 });
  });

  it('puts a give way or stop sign before the junction, right of the traffic', () => {
    const signs = [...itemsOf(placement, 'sign_yield'), ...itemsOf(placement, 'sign_stop')];
    expect(signs).toHaveLength(1);
    const i = signs[0];
    // Traffic on the side street comes from the north (-z) and drives south: right is west.
    expect(placement.items.x[i]).toBeLessThan(-3);
    expect(placement.items.z[i]).toBeCloseTo(-7, 5);
    const [fx, fz] = front(placement, i);
    expect(fx).toBeCloseTo(0, 5);
    expect(fz).toBeCloseTo(-1, 5);
  });

  it('lines the pedestrian street with bins about every 40 m, beside the way', () => {
    const bins = itemsOf(placement, 'bin_post').filter(
      (i) => Math.abs(placement.items.z[i] - 150) < 5,
    );
    expect(bins.length).toBeGreaterThanOrEqual(12);
    for (const i of bins) {
      expect(Math.abs(placement.items.z[i] - 150)).toBeGreaterThan(2.5);
      const [, fz] = front(placement, i);
      // The opening faces the way.
      expect(Math.sign(fz)).toBe(Math.sign(150 - placement.items.z[i]));
    }
  });

  it('serves the cafe, the recycling point, the ice cream point and the car park', () => {
    const near = (model: StreetModel, x: number, z: number, range: number): number =>
      itemsOf(placement, model).filter(
        (i) => Math.hypot(placement.items.x[i] - x, placement.items.z[i] - z) < range,
      ).length;
    expect(near('bin_post', -150, 60, 13)).toBe(1);
    expect(near('ecoponto', 150, 60, 15)).toBe(1);
    expect(near('kiosk', 120, -60, 13)).toBe(1);
    expect(near('sign_parking', -150, -60, 11)).toBe(1);
  });

  it('marks the narrow old town street as one way: arrow at one end, no entry at the other', () => {
    const arrows = itemsOf(placement, 'sign_one_way');
    const stops = itemsOf(placement, 'sign_no_entry');
    expect(arrows).toHaveLength(1);
    expect(stops).toHaveLength(1);
    const za = placement.items.z[arrows[0]];
    const zs = placement.items.z[stops[0]];
    expect(Math.abs(za - zs)).toBeGreaterThan(100);
    // Each faces out of the street, towards a driver about to enter at its end.
    const [, fa] = front(placement, arrows[0]);
    expect(Math.sign(fa)).toBe(Math.sign(za - zs));
  });

  it('sets planters just inside the seating area', () => {
    const planters = STREET_MODELS.filter((m) => m.startsWith('planter_')).flatMap((m) =>
      itemsOf(placement, m),
    );
    expect(planters.length).toBeGreaterThan(3);
    for (const i of planters) {
      expect(pointInRing(areas[0].ring, placement.items.x[i], placement.items.z[i])).toBe(true);
    }
  });

  it('hangs facade items on the street side of old town walls, above head height', () => {
    const wall = [
      ...itemsOf(placement, 'wall_lamp'),
      ...itemsOf(placement, 'aircon'),
      ...itemsOf(placement, 'aircon_rusted'),
    ];
    expect(itemsOf(placement, 'wall_lamp').length).toBeGreaterThan(0);
    for (const i of wall) {
      const x = placement.items.x[i];
      const z = placement.items.z[i];
      const [fx, fz] = front(placement, i);
      const owner = buildings.find((b) => pointInRing(b.ring, x - fx * 0.3, z - fz * 0.3));
      expect(owner).toBeDefined();
      expect(pointInRing(owner?.ring ?? [], x + fx * 0.3, z + fz * 0.3)).toBe(false);
      expect(placement.items.y[i]).toBeGreaterThan(2 + (300 - z) * 0.05 + WALL_LAMP_MOUNT_M - 0.5);
    }
    expect(placement.lamps).toHaveLength(itemsOf(placement, 'wall_lamp').length);
  });

  it('keeps every ground item off buildings, and all but kerbside ones off carriageways', () => {
    // Signs, containers, wheelie bins, shelters and utility boxes stand on the kerb, which the
    // 2 m road raster may still count as carriageway; they keep their distance from the centre.
    const kerb = (model: StreetModel): boolean =>
      model.startsWith('sign_') ||
      ['container', 'wheelie_bin', 'bus_shelter', 'utility_box', 'utility_box_wide'].includes(
        model,
      );
    for (let i = 0; i < placement.items.count; i += 1) {
      const model = STREET_MODELS[placement.items.model[i]];
      if (model === 'wall_lamp' || model.startsWith('aircon')) continue;
      const x = placement.items.x[i];
      const z = placement.items.z[i];
      expect(buildings.some((b) => pointInRing(b.ring, x, z))).toBe(false);
      if (kerb(model)) {
        for (const r of roads) {
          if (r.kind === 'pedestrian') continue;
          for (let k = 0; k + 1 < r.points.length; k += 1) {
            const [ax, az] = r.points[k];
            const [bx, bz] = r.points[k + 1];
            const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) /
              ((bx - ax) ** 2 + (bz - az) ** 2)));
            const d = Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az));
            expect(d, model).toBeGreaterThan(r.width_m / 2 + 0.25);
          }
        }
      } else {
        expect(occupancy.at(x, z) & 1, model).toBe(0);
      }
    }
  });

  it('keeps out of ponds and streams', () => {
    for (let i = 0; i < placement.items.count; i += 1) {
      const x = placement.items.x[i];
      const z = placement.items.z[i];
      expect(pointInRing(water[0].ring, x, z)).toBe(false);
      expect(Math.abs(x + 10) < 2.5 && z > 100 && z < 200).toBe(false);
    }
  });

  it('places only the bins on low quality', () => {
    const low = placeStreetProps({ ...input, quality: 'low' });
    const kinds = new Set(Array.from(low.items.model).map((m) => STREET_MODELS[m]));
    expect([...kinds]).toEqual(['bin_post']);
    expect(STREET_DRAW.bin_post.tier).toBe('low');
    // Low quality does not download the other sets either.
    expect(streetModelsFor('low')).toEqual(['bin_post']);
    expect(streetModelsFor('high')).toEqual([...STREET_MODELS]);
  });

  it('keeps clear of the lamps, benches and cafe sets placed before', () => {
    const before = placeProps({
      grid,
      roads,
      pois: input.pois,
      areas,
      locations: [],
      occupancy,
      residentialLamps: true,
      spacingScale: 1,
      seed: 3,
    });
    const both = placeStreetProps({ ...input, taken: before.items });
    for (let i = 0; i < both.items.count; i += 1) {
      for (let j = 0; j < before.items.count; j += 1) {
        const d = Math.hypot(
          both.items.x[i] - before.items.x[j],
          both.items.z[i] - before.items.z[j],
        );
        expect(d).toBeGreaterThan(0.85);
      }
    }
  });
});

describe('street furniture index', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads its own folder next to the props folder', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      new Response(
        JSON.stringify({ props: url.includes('/street/') ? ['bin_post', 7] : ['ship'] }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const [street, props] = await Promise.all([
      fetchPropIndex('two/', STREET_DIR),
      fetchPropIndex('two/'),
    ]);
    expect(street).toEqual(['bin_post']);
    expect(props).toEqual(['ship']);
    expect(parseIndexNames({ props: 'x' })).toEqual([]);
  });
});

const MODELS_DIR = join(REAL_WORLD_DIR, '..', 'assets', 'models', 'street');
const hasModels = existsSync(join(MODELS_DIR, 'manifest.json'));

function manifestOf(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(MODELS_DIR, name, 'manifest.json'), 'utf8'));
}

/** The JSON chunk of a GLB file. */
function glbJson(path: string): {
  meshes: { primitives: { attributes: Record<string, number> }[] }[];
  materials?: unknown[];
  images?: unknown[];
  asset: { copyright?: string };
} {
  const data = readFileSync(path);
  const length = data.readUInt32LE(12);
  return JSON.parse(data.subarray(20, 20 + length).toString('utf8'));
}

describe.skipIf(!hasModels)('built street furniture sets on disk', () => {
  it('has every model within the budget of the brief', () => {
    const index = JSON.parse(readFileSync(join(MODELS_DIR, 'manifest.json'), 'utf8'));
    for (const name of STREET_MODELS) {
      expect(index.props).toContain(name);
      const raw = manifestOf(name);
      const manifest = parsePropManifest(raw);
      expect(manifest, name).not.toBeNull();
      const [lod0, lod1] = manifest?.triangles ?? [0, 0];
      expect(lod0, name).toBeLessThanOrEqual(1500);
      expect(lod1, name).toBeLessThanOrEqual(310);
      expect(lod1, name).toBeLessThan(lod0);
      expect(raw.texture_px as number, name).toBeLessThanOrEqual(1024);
      for (const file of manifest?.files ?? []) {
        expect(existsSync(join(MODELS_DIR, name, file)), `${name}/${file}`).toBe(true);
      }
    }
    expect(manifestOf('wall_lamp').origin).toBe('wall');
    expect(parsePropManifest(manifestOf('wall_lamp'))?.light).not.toBeNull();
  });

  it('ships one primitive and one material per level, textures only in lod0', () => {
    for (const name of STREET_MODELS) {
      for (const level of ['lod0', 'lod1']) {
        const doc = glbJson(join(MODELS_DIR, name, `${level}.glb`));
        const primitives = doc.meshes.flatMap((mesh) => mesh.primitives);
        expect(primitives, `${name} ${level}`).toHaveLength(1);
        expect(Object.keys(primitives[0].attributes)).toEqual(
          expect.arrayContaining(['POSITION', 'NORMAL', 'TEXCOORD_0']),
        );
        expect(doc.materials ?? []).toHaveLength(1);
        expect((doc.images ?? []).length > 0).toBe(level === 'lod0');
        expect(doc.asset.copyright, name).toMatch(/modified for SEC Simulator/);
      }
    }
    const lamp = glbJson(join(MODELS_DIR, 'wall_lamp', 'lod1.glb'));
    expect(Object.keys(lamp.meshes[0].primitives[0].attributes)).toContain('_GLOW');
  });

  it('offers a plant set for every slot that names one', () => {
    const plants = parseVegManifest(
      JSON.parse(readFileSync(join(MODELS_DIR, 'veg', 'manifest.json'), 'utf8')),
    );
    const names = new Set(plants.map((plant) => plant.name));
    for (const slot of REAL_SLOTS) {
      if (['strelitzia', 'hydrangea', 'agave'].includes(slot.species)) {
        expect(names.has(slot.plant), slot.plant).toBe(true);
      }
    }
    for (const plant of plants) {
      expect(plant.lods[0].triangles).toBeLessThanOrEqual(1500);
      expect(plant.lods[2].triangles).toBeLessThan(plant.lods[1].triangles);
    }
  });

  it('parses every plant level into a foliage geometry', async () => {
    const plants = parseVegManifest(
      JSON.parse(readFileSync(join(MODELS_DIR, 'veg', 'manifest.json'), 'utf8')),
    );
    for (const plant of plants) {
      for (const [level, lod] of plant.lods.entries()) {
        const data = readFileSync(join(MODELS_DIR, 'veg', lod.file));
        const geometry = await parsePlantGlb(
          data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
          plant,
        );
        // veg_build counts before welding drops degenerate triangles: a few may go.
        const drawn = (geometry.index?.count ?? 0) / 3;
        expect(Math.abs(drawn - lod.triangles), lod.file).toBeLessThanOrEqual(
          Math.max(2, lod.triangles * 0.01),
        );
        geometry.computeBoundingBox();
        const top = geometry.boundingBox?.max.y ?? 0;
        // The far levels may lose the tallest leaf, never grow.
        if (level === 0) expect(top).toBeCloseTo(plant.height, 1);
        expect(top, lod.file).toBeGreaterThan(plant.height * 0.75);
        expect(top, lod.file).toBeLessThan(plant.height + 0.05);
      }
    }
  });
});

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe.skipIf(!hasWorld)('street furniture in the baked world', () => {
  let world: WorldData;
  const placements = new Map<Quality, StreetPlacement>();

  beforeAll(async () => {
    world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    const grid = gridFromWorld(world);
    const occupancy = occupancyOf(world);
    for (const quality of ['low', 'medium', 'high'] as const) {
      placements.set(
        quality,
        placeStreetProps({
          grid,
          roads: world.roads,
          pois: world.features.pois,
          areas: world.features.areas,
          buildings: world.buildings,
          occupancy,
          zones: worldZones(world.meta.origin),
          quality,
          seed: 1,
          water: world.features.water,
          waterways: world.features.waterways ?? [],
        }),
      );
    }
  }, 120000);

  it('furnishes the city', () => {
    const counts = placements.get('medium')?.counts;
    expect(counts?.bin_post).toBeGreaterThan(100);
    expect(counts?.ecoponto).toBeGreaterThanOrEqual(5);
    expect((counts?.sign_yield ?? 0) + (counts?.sign_stop ?? 0)).toBeGreaterThan(100);
    expect(counts?.wall_lamp).toBeGreaterThan(50);
    expect(counts?.aircon).toBeGreaterThan(20);
    expect(counts?.bus_shelter).toBeGreaterThan(10);
    expect(counts?.sign_bus_stop ?? 0).toBeGreaterThanOrEqual((counts?.bus_shelter ?? 0) * 0.9);
    const planters = STREET_MODELS.filter((m) => m.startsWith('planter_')).reduce(
      (sum, m) => sum + (counts?.[m] ?? 0),
      0,
    );
    expect(planters).toBeGreaterThan(100);
  });

  it('stays inside half of the props budget at the old town places', () => {
    if (!hasModels) return;
    const triangles = STREET_MODELS.map((name) => {
      const raw = manifestOf(name).triangles as { lod0: number; lod1: number };
      return [raw.lod0, raw.lod1];
    });
    for (const quality of ['low', 'medium', 'high'] as const) {
      const placement = placements.get(quality);
      if (!placement) continue;
      const scale = REAL_DISTANCE_SCALE[quality];
      for (const location of world.locations) {
        let sum = 0;
        const calls = new Set<number>();
        for (let i = 0; i < placement.items.count; i += 1) {
          const model = placement.items.model[i];
          const draw = STREET_DRAW[STREET_MODELS[model]];
          const dx = placement.items.x[i] - location.x;
          const d = Math.hypot(dx, placement.items.z[i] - location.z);
          if (d >= draw.farM * scale) continue;
          const lod = d < draw.nearM * scale ? 0 : 1;
          sum += triangles[model][lod];
          calls.add(model * 2 + lod);
        }
        const budget = CONFIG.quality[quality].layerTriangles.props;
        expect(sum, `${quality} at ${location.name}`).toBeLessThanOrEqual(budget * 0.5);
        expect(calls.size).toBeLessThanOrEqual(STREET_MODELS.length * 2);
      }
    }
  });
});
