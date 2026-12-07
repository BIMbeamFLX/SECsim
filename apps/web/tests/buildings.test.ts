import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Building, Vec2 } from '../src/world/format';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import { litWindowShare } from '../src/world/layers/buildings';
import {
  buildBuildingMesh,
  linkNeighbours,
  planBuilding,
  type BuildingArrays,
  type BuildingPlan,
} from '../src/world/layers/buildings/mesher';
import {
  coverByRects,
  insetRing,
  orientedBox,
  rectPoint,
  ringArea,
} from '../src/world/layers/buildings/roof';
import {
  classifyZone,
  Facade,
  Flag,
  parseColourTag,
  PLACE_FACADE_RADIUS_M,
  Surface,
  type Zoning,
} from '../src/world/layers/buildings/style';
import { loadWorld } from '../src/world/load';
import {
  buildWallTiles,
  prepareFootprint,
  type GroundSampler,
} from '../src/world/mesh/buildings';
import { worldZones } from '../src/world/zones';
import { dirFetch, FIXTURE_BASE, fixtureFetch, REAL_WORLD_DIR } from './helpers';

const flat = (): number => 20;
const zoning: Zoning = {
  zones: {
    oldTown: [{ x: 4000, z: 0, radius: 380 }],
    centre: { x: 2000, z: 0, radius: 700 },
    harbour: { x: 0, z: 0, radius: 350 },
  },
  places: [],
  groundAt: flat,
  seaLevel: 0,
};
const SEED = 1234;

function house(ring: Vec2[], extra: Partial<Building> = {}): Building {
  return { id: 'h1', ring, height_m: 6, kind: 'house', ...extra };
}

function rectangle(x: number, z: number, w: number, d: number, angle = 0): Vec2[] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const corners: Vec2[] = [[0, 0], [w, 0], [w, -d], [0, -d]];
  return corners.map(([px, pz]): Vec2 => [x + px * c - pz * s, z + px * s + pz * c]);
}

function plan(building: Building, ground: GroundSampler = flat): BuildingPlan {
  const result = planBuilding(building, ground, 1.5, { ...zoning, groundAt: ground }, SEED);
  if (!result) throw new Error('no plan');
  return result;
}

function triangles(arrays: BuildingArrays): number {
  return arrays.indices.length / 3;
}

function expectValid(arrays: BuildingArrays): void {
  const count = arrays.positions.length / 3;
  expect(arrays.normals.length).toBe(count * 3);
  expect(arrays.uvs.length).toBe(count * 2);
  expect(arrays.params.length).toBe(count * 4);
  expect(arrays.styles.length).toBe(count * 4);
  expect(arrays.tints.length).toBe(count * 4);
  expect(arrays.accents.length).toBe(count * 4);
  expect(arrays.positions.every((v) => Number.isFinite(v))).toBe(true);
  expect(arrays.uvs.every((v) => Number.isFinite(v))).toBe(true);
  expect(arrays.params.every((v) => Number.isFinite(v))).toBe(true);
  expect(arrays.indices.every((i) => i < count)).toBe(true);
  for (let i = 0; i < count; i += 1) {
    const length = Math.hypot(
      arrays.normals[i * 3],
      arrays.normals[i * 3 + 1],
      arrays.normals[i * 3 + 2],
    );
    expect(length).toBeGreaterThan(124);
    expect(length).toBeLessThan(130);
  }
}

/** Every triangle must wind counter-clockwise around its stored vertex normal. */
function expectFrontFacing(arrays: BuildingArrays): void {
  const p = arrays.positions;
  for (let t = 0; t < arrays.indices.length; t += 3) {
    const [a, b, c] = [arrays.indices[t], arrays.indices[t + 1], arrays.indices[t + 2]];
    const ux = p[b * 3] - p[a * 3];
    const uy = p[b * 3 + 1] - p[a * 3 + 1];
    const uz = p[b * 3 + 2] - p[a * 3 + 2];
    const vx = p[c * 3] - p[a * 3];
    const vy = p[c * 3 + 1] - p[a * 3 + 1];
    const vz = p[c * 3 + 2] - p[a * 3 + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const dot =
      nx * arrays.normals[a * 3] + ny * arrays.normals[a * 3 + 1] + nz * arrays.normals[a * 3 + 2];
    expect(dot).toBeGreaterThan(0);
  }
}

function surfaceOf(arrays: BuildingArrays, vertex: number): number {
  return arrays.styles[vertex * 4] % 16;
}

describe('roof planning', () => {
  it('finds the oriented box of a rotated rectangle', () => {
    const box = orientedBox(rectangle(10, 5, 12, 6, 0.4));
    expect(box.halfL).toBeCloseTo(6, 5);
    expect(box.halfW).toBeCloseTo(3, 5);
    expect(Math.abs(box.ux)).toBeCloseTo(Math.cos(0.4), 5);
    const corner = rectPoint(box, box.halfL, box.halfW);
    expect(Math.hypot(corner[0] - box.cx, corner[1] - box.cz)).toBeCloseTo(Math.hypot(6, 3), 5);
  });

  it('covers an L shape with two rectangles', () => {
    const ring: Vec2[] = [[0, 0], [12, 0], [12, -5], [5, -5], [5, -14], [0, -14]];
    const rects = coverByRects(ring, orientedBox(ring));
    expect(rects).toHaveLength(2);
    const covered = rects.reduce((sum, rect) => sum + rect.halfL * rect.halfW * 4, 0);
    expect(covered).toBeGreaterThanOrEqual(ringArea(ring));
    for (const rect of rects) expect(rect.halfL).toBeGreaterThanOrEqual(rect.halfW);
  });

  it('gives up on outlines it cannot cover', () => {
    const triangle: Vec2[] = [[0, 0], [20, 0], [0, -3]];
    expect(coverByRects(triangle, orientedBox(triangle))).toEqual([]);
  });

  it('insets rings inwards for both orientations and rejects collapse', () => {
    const ring = rectangle(0, 0, 10, 6);
    for (const candidate of [ring, [...ring].reverse()]) {
      const inner = insetRing(candidate, 1);
      expect(inner).not.toBeNull();
      expect(ringArea(inner ?? [])).toBeCloseTo(8 * 4, 5);
    }
    expect(insetRing(ring, 3.5)).toBeNull();
  });
});

describe('building style', () => {
  it('parses colour tags', () => {
    expect(parseColourTag('#fff')).toEqual([255, 255, 255]);
    expect(parseColourTag('Light Yellow')).toEqual([255, 255, 224]);
    expect(parseColourTag('stone')).toBeNull();
    expect(parseColourTag(undefined)).toBeNull();
  });

  it('assigns zones from distance, height and the sea', () => {
    const ground = (x: number): number => (x < -100 ? -5 : 20);
    const local: Zoning = { ...zoning, groundAt: ground };
    expect(classifyZone(4100, 0, 20, local)).toBe('A');
    expect(classifyZone(2100, 0, 20, local)).toBe('B');
    expect(classifyZone(-60, 0, 5, local)).toBe('C');
    expect(classifyZone(2100, 0, 300, local)).toBe('E');
  });

  it('gives sheds windows next to a mission place, not elsewhere', () => {
    const shed = house(rectangle(500, 0, 9, 6), { kind: 'shed', height_m: 3.5 });
    const far = plan(shed);
    expect(far.style.facade).toBe(Facade.Blank);
    const local: Zoning = { ...zoning, places: [[505, -3 + PLACE_FACADE_RADIUS_M - 5]] };
    const near = planBuilding(shed, flat, 1.5, local, SEED);
    expect(near?.style.facade).toBe(Facade.Traditional);
    expect(near?.layouts.some((layout) => layout.bays > 0)).toBe(true);
  });

  it('is deterministic and honours tags', () => {
    const ring = rectangle(0, 0, 12, 8);
    const a = plan(house(ring, { colour: '#102030', roof_shape: 'flat', levels: 2 }));
    const b = plan(house(ring, { colour: '#102030', roof_shape: 'flat', levels: 2 }));
    expect(a.style).toEqual(b.style);
    expect(a.style.wall).toEqual([16, 32, 48]);
    expect(a.roofKind).toBe('flat');
    expect(a.style.levels).toBe(2);
    expect(plan(house(ring, { roof_shape: 'gabled' })).roofKind).toBe('gable');
    expect(plan(house(ring, { roof_shape: 'hipped' })).roofKind).toBe('hip');
    const grey = plan(house(ring, { roof_shape: 'hipped', roof_colour: 'grey' }));
    expect(grey.style.flags & Flag.SolidRoof).toBe(Flag.SolidRoof);
    const church = plan(house(rectangle(0, 0, 30, 12), { kind: 'church', height_m: 12 }));
    expect(church.style.facade).toBe(Facade.Church);
    expect(church.style.towers).toBe(1);
    expect(plan(house(ring, { kind: 'hotel', levels: 8, height_m: 26 })).roofKind).toBe('flat');
  });

  it('lights windows only when it is dark', () => {
    expect(litWindowShare(13, 1)).toBe(0);
    expect(litWindowShare(21, 0)).toBeCloseTo(0.42, 5);
    expect(litWindowShare(3, 0)).toBeLessThan(litWindowShare(21, 0));
  });

  it('follows a clipped street corner and a recessed bay on otherwise rectangular roofs', () => {
    const corner: Vec2[] = [[0, 0], [16, 0], [20, 4], [20, 15], [0, 15]];
    const bay: Vec2[] = [[0, 0], [8, 0], [8, 3], [12, 3], [12, 0], [20, 0], [20, 15], [0, 15]];
    const chamfer = plan(house(corner, { roof_shape: 'hipped' }));
    expect(chamfer.roofKind).toBe('perimeter');
    const recessed = plan(house(bay, { roof_shape: 'hipped' }));
    expect(recessed.rects.length).toBeGreaterThan(1);
  });
});

describe('building mesh', () => {
  it('keeps the walls on the collision solid', () => {
    const slope = (x: number, z: number): number => 30 + 0.3 * x - 0.2 * z;
    const building = house(rectangle(5, 5, 12, 8, 0.3), { roof_shape: 'hipped' });
    const footprint = prepareFootprint(building, slope, 1.5);
    const tile = buildWallTiles([building], slope, 1.5, 256)[0];
    const mesh = buildBuildingMesh([plan(building, slope)], 2, slope);
    const walls: number[] = [];
    for (let i = 0; i < mesh.positions.length / 3; i += 1) {
      if (surfaceOf(mesh, i) !== Surface.Wall) continue;
      walls.push(...mesh.positions.slice(i * 3, i * 3 + 3));
    }
    expect(walls).toHaveLength(tile.vertices.length);
    walls.forEach((value, i) => expect(value).toBeCloseTo(tile.vertices[i], 4));
    const ys = walls.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeCloseTo(footprint?.baseY ?? NaN, 4);
    expect(Math.max(...ys)).toBeCloseTo(footprint?.roofY ?? NaN, 4);
  });

  it('builds valid, front facing geometry for every roof type and detail', () => {
    const lShape: Vec2[] = [[0, 0], [12, 0], [12, -5], [5, -5], [5, -14], [0, -14]];
    const irregular: Vec2[] = [[0, 0], [40, 0], [20, -30]];
    const buildings = [
      house(rectangle(0, 0, 12, 8), { id: 'hip', roof_shape: 'hipped' }),
      house(rectangle(20, 0, 12, 8), { id: 'gable', roof_shape: 'gabled' }),
      house(rectangle(40, 0, 6, 4), { id: 'skillion', roof_shape: 'skillion' }),
      house(rectangle(60, 0, 20, 14), { id: 'flat', roof_shape: 'flat', levels: 5, height_m: 15 }),
      house(lShape.map(([x, z]): Vec2 => [x + 100, z]), { id: 'l', roof_shape: 'hipped' }),
      house(irregular.map(([x, z]): Vec2 => [x + 140, z]), { id: 'irr', roof_shape: 'hipped' }),
      house(rectangle(200, 0, 30, 12), { id: 'church', kind: 'church', height_m: 12 }),
    ];
    const plans = buildings.map((building) => plan(building));
    expect(plans.map((p) => p.roofKind)).toEqual([
      'hip', 'gable', 'skillion', 'flat', 'hip', 'perimeter', 'gable',
    ]);
    expect(plans[4].rects).toHaveLength(2);
    const counts = ([0, 1, 2] as const).map((detail) => {
      const mesh = buildBuildingMesh(plans, detail, flat);
      expectValid(mesh);
      expectFrontFacing(mesh);
      return triangles(mesh);
    });
    expect(counts[0]).toBeGreaterThan(counts[1]);
    expect(counts[1]).toBeGreaterThanOrEqual(counts[2]);
  });

  it('puts pitched roofs above the eave and keeps the far level small', () => {
    const p = plan(house(rectangle(0, 0, 12, 8), { roof_shape: 'hipped' }));
    const far = buildBuildingMesh([p], 2, flat);
    expect(triangles(far)).toBe(4 * 2 + 6);
    let ridge = -Infinity;
    for (let i = 0; i < far.positions.length / 3; i += 1) {
      if (surfaceOf(far, i) === Surface.RoofTile) ridge = Math.max(ridge, far.positions[i * 3 + 1]);
    }
    expect(ridge).toBeGreaterThan(p.footprint.roofY + 1);
    expect(ridge).toBeLessThan(p.footprint.roofY + 4.6);
  });

  it('meshes the fixture world', async () => {
    const world = await loadWorld(FIXTURE_BASE, fixtureFetch);
    const grid = gridFromWorld(world);
    const ground = (x: number, z: number): number => heightAt(grid, x, z);
    const local: Zoning = { ...zoning, groundAt: ground };
    const plans = world.buildings
      .map((building) => planBuilding(building, ground, 1.5, local, SEED))
      .filter((p): p is BuildingPlan => p !== null);
    expect(plans.length).toBeGreaterThan(25);
    for (const detail of [0, 1, 2] as const) {
      const mesh = buildBuildingMesh(plans, detail, ground);
      expectValid(mesh);
      expectFrontFacing(mesh);
    }
  });
});

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe.skipIf(!hasWorld)('buildings of the baked world', () => {
  it('stays inside the triangle budget when the whole city is in view', async () => {
    const world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    const grid = gridFromWorld(world);
    const ground = (x: number, z: number): number => heightAt(grid, x, z);
    const local: Zoning = {
      zones: worldZones(world.meta.origin),
      places: world.locations.map((location): Vec2 => [location.x, location.z]),
      groundAt: ground,
      seaLevel: 0,
    };
    const plans = world.buildings
      .map((building) => planBuilding(building, ground, 1.5, local, SEED))
      .filter((p): p is BuildingPlan => p !== null);
    const far = buildBuildingMesh(plans, 2, ground);
    expectValid(far);
    expect(triangles(far)).toBeLessThan(450000);
    const zones = new Set(plans.map((p) => p.style.zone));
    expect([...zones].sort()).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    const pitched = plans.filter((p) => p.roofKind !== 'flat').length;
    expect(pitched / plans.length).toBeGreaterThan(0.6);
  }, 60000);

  /** Footprints below this area count as sheds, square metres. */
  const SHED_AREA_M2 = 8;
  /** Area of a ring seen from above (shoelace), square metres. */
  const footprintArea = (ring: readonly Vec2[]): number =>
    Math.abs(
      ring.reduce((sum, [x, z], i) => {
        const [nx, nz] = ring[(i + 1) % ring.length];
        return sum + x * nz - nx * z;
      }, 0),
    ) / 2;

  it('shows windows on every building next to a mission place', async () => {
    const world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    const grid = gridFromWorld(world);
    const ground = (x: number, z: number): number => heightAt(grid, x, z);
    const places = world.locations.map((location): Vec2 => [location.x, location.z]);
    const local: Zoning = {
      zones: worldZones(world.meta.origin),
      places,
      groundAt: ground,
      seaLevel: 0,
    };
    const near = (x: number, z: number): boolean =>
      places.some(([px, pz]) => Math.hypot(px - x, pz - z) < PLACE_FACADE_RADIUS_M + 40);
    const plans = world.buildings
      .filter((building) => building.ring.some(([x, z]) => near(x, z)))
      .map((building) => planBuilding(building, ground, 1.5, local, SEED))
      .filter((p): p is BuildingPlan => p !== null);
    linkNeighbours(plans);
    const blind = plans.filter((p) => {
      const close = places.some(([px, pz]) => Math.hypot(px - p.x, pz - p.z) < 80);
      if (!close || p.style.landmark === 'fort') return false;
      // A shed smaller than a parking space has no room for a window bay.
      if (footprintArea(p.building.ring) < SHED_AREA_M2) return false;
      const free = p.layouts.filter((layout) => !layout.shared);
      return free.length > 0 && free.every((layout) => layout.bays === 0);
    });
    expect(plans.length).toBeGreaterThan(20);
    expect(blind.map((p) => `${p.building.id} ${p.building.kind}`)).toEqual([]);
  }, 60000);
});
