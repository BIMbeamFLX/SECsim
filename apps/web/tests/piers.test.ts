import { beforeAll, describe, expect, it } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { isStandable, nearestWalkable, restrictToLand } from '../src/player/shore';
import type { Vec2 } from '../src/world/format';
import { heightAt, isWalkable } from '../src/world/heightfield';
import { loadWorld } from '../src/world/load';
import {
  bufferLine,
  buildPierColliders,
  buildPierMeshes,
  buildPierSolid,
  createPierIndex,
  PIER,
  pierColliderFromSolid,
  type PierInput,
  pierSurfaceHeight,
  planPiers,
  tessellateRing,
} from '../src/world/mesh/piers';
import { FIXTURE_BASE, fixtureFetch, makeGrid } from './helpers';

/** Land north of z = 0, sea south of it, 320 m square. */
const grid = makeGrid(41, 41, 8, 8, (_x, z) => (z >= 0 ? -1 - z * 0.05 : 0.5 - z * 0.05));
const groundAt = (x: number, z: number): number => heightAt(grid, x, z);

const DECK_RING: Vec2[] = [
  [-10, -20],
  [10, -20],
  [10, 60],
  [-10, 60],
];
const PIERS: PierInput[] = [
  { kind: 'pier', ring: DECK_RING },
  {
    kind: 'pier',
    line: [
      [40, 4],
      [40, 60],
    ],
    width_m: 4,
  },
  {
    kind: 'pier',
    line: [
      [40, 30],
      [52, 30],
    ],
    width_m: 4,
  },
  {
    kind: 'breakwater',
    ring: [
      [-80, 20],
      [-50, 20],
      [-50, 50],
      [-80, 50],
    ],
  },
  { line: [[0, 0]] },
];
const plans = planPiers(PIERS, grid);
const index = createPierIndex(plans, groundAt);

function ringArea(ring: readonly Vec2[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(sum) / 2;
}

describe('pier plans', () => {
  it('classifies decks, pontoons, fingers and rubble and drops unusable entries', () => {
    expect(plans.map((plan) => plan.kind)).toEqual([
      'deck',
      'pontoon',
      'pontoon',
      'breakwater',
      'gangway',
    ]);
    expect(plans.map((plan) => plan.id)).toEqual([0, 1, 2, 3, 1]);
    expect(plans[0].topY).toBeLessThanOrEqual(PIER.deckTopM);
    expect(plans[1].topY).toBeCloseTo(PIER.pontoonTopM, 5);
    expect(plans[1].widthM).toBe(PIER.pontoonWidthM);
    expect(plans[2].widthM).toBe(PIER.fingerWidthM);
    expect(plans[3].topY).toBeCloseTo(PIER.breakwaterCrestM, 5);
  });

  it('treats rings without kind as decks, drops jetties on land, trims them to the water', () => {
    const loose = planPiers(
      [
        { ring: DECK_RING },
        {
          line: [
            [0, -100],
            [0, -60],
          ],
          width_m: 4,
        },
        {
          line: [
            [60, -40],
            [60, 30],
          ],
          width_m: 6,
        },
      ],
      grid,
    );
    expect(loose.map((plan) => plan.kind)).toEqual(['deck', 'jetty']);
    const jetty = loose[1].line ?? [];
    let shore = -40;
    while (groundAt(60, shore) >= 0) shore += 0.5;
    expect(Math.abs(jetty[0][1] - (shore - PIER.jettyLandOverlapM))).toBeLessThan(0.6);
    expect(jetty[jetty.length - 1][1]).toBeCloseTo(30, 5);
  });

  it('widens a line to a ring of the requested width', () => {
    const ring = bufferLine(
      [
        [0, 0],
        [20, 0],
      ],
      3,
    );
    expect(ring).not.toBeNull();
    expect(ringArea(ring ?? [])).toBeCloseTo(60, 5);
    expect(bufferLine([[1, 1]], 3)).toBeNull();
  });
});

describe('pier tessellation', () => {
  const ring: Vec2[] = [
    [0, 0],
    [30, 0],
    [30, 10],
    [12, 10],
    [12, 31],
    [0, 31],
  ];
  const mesh = tessellateRing(ring, 6);

  it('covers the ring exactly with upward triangles no larger than a cell', () => {
    let area = 0;
    for (let t = 0; t < mesh.triangles.length; t += 3) {
      const [ax, az] = mesh.points[mesh.triangles[t]];
      const [bx, bz] = mesh.points[mesh.triangles[t + 1]];
      const [cx, cz] = mesh.points[mesh.triangles[t + 2]];
      const normalY = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      expect(normalY).toBeGreaterThan(0);
      area += normalY / 2;
      expect(Math.max(ax, bx, cx) - Math.min(ax, bx, cx)).toBeLessThanOrEqual(6 + 1e-6);
      expect(Math.max(az, bz, cz) - Math.min(az, bz, cz)).toBeLessThanOrEqual(6 + 1e-6);
    }
    expect(area).toBeCloseTo(ringArea(ring), 4);
  });

  it('finds the outline: its edges add up to the perimeter', () => {
    let length = 0;
    for (let e = 0; e < mesh.boundary.length; e += 2) {
      const a = mesh.points[mesh.boundary[e]];
      const b = mesh.points[mesh.boundary[e + 1]];
      length += Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
    expect(length).toBeCloseTo(30 + 10 + 18 + 21 + 12 + 31, 4);
  });
});

describe('pier solids', () => {
  const solids = plans.map((plan) => buildPierSolid(plan, groundAt));

  it('keeps decks flat over water and above ground that is higher', () => {
    expect(pierSurfaceHeight(plans[0], groundAt, 0, 40)).toBeCloseTo(plans[0].topY, 5);
    const onLand = pierSurfaceHeight(plans[0], groundAt, 0, -19);
    expect(onLand).toBeGreaterThanOrEqual(groundAt(0, -19));
    const high = makeGrid(41, 41, 8, 8, () => 9);
    const draped = planPiers([{ ring: DECK_RING }], high)[0];
    expect(pierSurfaceHeight(draped, () => 9, 0, 0)).toBeCloseTo(9 + PIER.drapeLiftM, 5);
  });

  it('makes rubble rise from below the water to its crest', () => {
    const rubble = plans[3];
    expect(pierSurfaceHeight(rubble, groundAt, -79.9, 35)).toBeLessThan(0);
    expect(pierSurfaceHeight(rubble, groundAt, -65, 35)).toBeGreaterThan(2);
  });

  it('builds colliders from the very vertices that are rendered', () => {
    for (const solid of solids) {
      const collider = pierColliderFromSolid(solid);
      const prefix = solid.plan.kind === 'gangway' ? 'gangway' : 'pier';
      expect(collider.key).toBe(`${prefix}-${solid.plan.id}`);
      expect(collider.vertices.every((value) => Number.isFinite(value))).toBe(true);
      expect(Array.from(collider.vertices.subarray(0, solid.vertices.length))).toEqual(
        Array.from(solid.vertices),
      );
      expect(Array.from(collider.indices.subarray(0, solid.topIndices.length))).toEqual(
        Array.from(solid.topIndices),
      );
      expect(collider.indices.every((i) => i < collider.vertices.length / 3)).toBe(true);
      for (let i = 0; i < solid.vertices.length; i += 3) {
        const expected = pierSurfaceHeight(
          solid.plan,
          groundAt,
          solid.vertices[i],
          solid.vertices[i + 2],
        );
        expect(solid.vertices[i + 1]).toBeCloseTo(expected, 5);
      }
    }
  });

  it('keeps one top and one inside kerb face along each exposed side of a level deck', () => {
    const below = () => -4;
    const deck = buildPierSolid(plans[0], below);
    const tiles = { concrete: 3, wall: 3, wood: 2, rock: 4 };
    const mesh = buildPierMeshes([deck], below, tiles).concrete!;
    expect(deck.boundary.length / 2).toBeGreaterThan(4);
    expect(mesh.indices.length - deck.topIndices.length).toBe(4 * 2 * 6);
    const nearBank = (x: number, z: number) =>
      Math.abs(x - 10) < 0.01 && z >= 0 && z <= 30 ? deck.plan.topY : -4;
    const withOpening = buildPierMeshes([deck], nearBank, tiles).concrete!;
    expect(withOpening.indices.length - deck.topIndices.length).toBe(5 * 2 * 6);
  });

  it('builds render meshes per material with valid indices', () => {
    const meshes = buildPierMeshes(solids, groundAt, { concrete: 3, wall: 3, wood: 2, rock: 4 });
    expect(Object.keys(meshes).sort()).toEqual(['concrete', 'rock', 'wall', 'wood']);
    for (const arrays of Object.values(meshes)) {
      const count = arrays.positions.length / 3;
      expect(arrays.normals).toHaveLength(count * 3);
      expect(arrays.colors).toHaveLength(count * 3);
      expect(arrays.uvs).toHaveLength(count * 2);
      expect(arrays.positions.every((value) => Number.isFinite(value))).toBe(true);
      expect(arrays.uvs.every((value) => Number.isFinite(value))).toBe(true);
      expect(arrays.indices.every((i) => i < count)).toBe(true);
    }
  });

  it('builds colliders for a loaded world', async () => {
    const data = await loadWorld(FIXTURE_BASE, fixtureFetch);
    const colliders = buildPierColliders(data);
    const piers = colliders.filter((collider) => collider.key.startsWith('pier-'));
    expect(piers.length).toBeLessThanOrEqual(data.features.piers.length);
    expect(colliders.filter((collider) => collider.key === 'quay').length).toBeLessThanOrEqual(1);
    for (const collider of colliders) {
      expect(collider.vertices.every((value) => Number.isFinite(value))).toBe(true);
      expect(collider.indices.length % 3).toBe(0);
    }
  });
});

describe('piers and the shore lock', () => {
  it('makes a point on a pier deck over water walkable', () => {
    expect(isWalkable(grid, 0, 40)).toBe(false);
    expect(index.contains(0, 40)).toBe(true);
    expect(isStandable(grid, 0, 40, index.contains)).toBe(true);
    expect(isStandable(grid, 0, 40)).toBe(false);
    expect(isStandable(grid, 40, 50, index.contains)).toBe(true);
  });

  it('keeps open water and the world edge closed', () => {
    expect(index.contains(20, 40)).toBe(false);
    expect(isStandable(grid, 20, 40, index.contains)).toBe(false);
    expect(isStandable(grid, 159, 0, () => true)).toBe(false);
  });

  it('lets a step onto the deck pass and stops a step off its edge', () => {
    expect(restrictToLand(grid, 0, -1, 0, 3)).toEqual({ dx: 0, dz: 0 });
    expect(restrictToLand(grid, 0, -1, 0, 3, index.contains)).toEqual({ dx: 0, dz: 3 });
    expect(restrictToLand(grid, 9.8, 40, 0.5, 0.2, index.contains)).toEqual({ dx: 0, dz: 0.2 });
    expect(restrictToLand(grid, 0, 59.8, 0, 0.5, index.contains)).toEqual({ dx: 0, dz: 0 });
  });

  it('reports the surface height and the nearest standable point', () => {
    expect(index.surfaceAt(0, 40)).toBeCloseTo(plans[0].topY, 5);
    expect(index.surfaceAt(40, 50)).toBeCloseTo(PIER.pontoonTopM, 5);
    expect(index.surfaceAt(20, 40)).toBeNull();
    const found = nearestWalkable(grid, 14, 40, 2000, () => false, index.contains);
    expect(found).not.toBeNull();
    expect(Math.hypot((found?.x ?? 99) - 14, (found?.z ?? 99) - 40)).toBeLessThan(6.5);
  });
});

describe('pier colliders in Rapier', () => {
  beforeAll(async () => {
    await initRapier();
  });

  it('carries a body at the height of the rendered deck', () => {
    const colliders = plans.map((plan) => pierColliderFromSolid(buildPierSolid(plan, groundAt)));
    const physics = createPhysicsWorld(grid, [], colliders);
    physics.step(1 / 60);
    expect(physics.groundBelow(0, 40)).toBeCloseTo(plans[0].topY, 2);
    expect(physics.groundBelow(40, 50)).toBeCloseTo(PIER.pontoonTopM, 2);
    expect(physics.groundBelow(46, 30)).toBeCloseTo(PIER.pontoonTopM, 2);
    expect(physics.groundBelow(20, 40)).toBeCloseTo(heightAt(grid, 20, 40), 2);
    const onRubble = physics.groundBelow(-65, 35) ?? Number.NaN;
    expect(Math.abs(onRubble - (index.surfaceAt(-65, 35) ?? 0))).toBeLessThan(0.6);
    physics.dispose();
  });
});
