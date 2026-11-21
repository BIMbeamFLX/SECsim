/**
 * Harbour access: gangways from the quay to the pontoons, decks that sit on the ground they
 * touch, jetties only over water, the ship as an obstacle and calm water in the marina.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createPhysicsWorld, initRapier, type PhysicsWorld } from '../src/physics/world';
import { createPlayerController } from '../src/player/controller';
import type { Vec2 } from '../src/world/format';
import { heightAt, type HeightGrid } from '../src/world/heightfield';
import { buildDepthPixels } from '../src/world/layers/sea/depth';
import { buildShelter, shelterAt } from '../src/world/layers/sea/shelter';
import { PROCEDURAL_SHIP_SHAPE, shipHullPoints } from '../src/world/layers/harbour/ship';
import {
  buildPierSolid,
  createPierIndex,
  PIER,
  pierColliderFromSolid,
  type PierInput,
  type PierPlan,
  pierSurfaceHeight,
  planPiers,
  quaySiteOf,
  tessellateOnTerrain,
} from '../src/world/mesh/piers';
import { buildQuays, QUAY, quayCollider } from '../src/world/mesh/quay';
import { makeGrid } from './helpers';

/** Quay-level land north of z = -8, a slope into the sea, sea floor falling to the south. */
const quayGrid = makeGrid(41, 41, 8, 8, (_x, z) =>
  z <= -8 ? QUAY.harbourTopM : -1.5 - z * 0.02,
);

function physicsFor(grid: HeightGrid, plans: readonly PierPlan[]): PhysicsWorld {
  const groundAt = (x: number, z: number): number => heightAt(grid, x, z);
  const colliders = plans.map((plan) =>
    pierColliderFromSolid(buildPierSolid(plan, groundAt, grid)),
  );
  colliders.push({ key: 'quay', ...quayCollider(buildQuays(quaySiteOf(plans, grid))) });
  const physics = createPhysicsWorld(grid, [], colliders);
  physics.step(1 / 60);
  return physics;
}

/** Walk the player from (x, z) straight towards target; returns the final state. */
function walk(
  grid: HeightGrid,
  plans: readonly PierPlan[],
  from: Vec2,
  target: Vec2,
  seconds: number,
): { x: number; y: number; z: number } {
  const physics = physicsFor(grid, plans);
  const index = createPierIndex(plans, (x, z) => heightAt(grid, x, z));
  const player = createPlayerController(physics, grid, from[0], from[1], undefined, index);
  for (let i = 0; i < seconds * 60; i += 1) {
    const dx = target[0] - player.state.x;
    const dz = target[1] - player.state.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.5) break;
    player.update(1 / 60, { x: dx / length, z: dz / length, sprint: false });
    physics.step(1 / 60);
  }
  const { x, y, z } = player.state;
  player.dispose();
  physics.dispose();
  return { x, y, z };
}

describe('gangways', () => {
  const pontoon: PierInput = {
    kind: 'pier',
    line: [
      [0, -6],
      [0, 70],
    ],
    width_m: 3,
  };
  const offshore: PierInput = {
    kind: 'pier',
    line: [
      [40, 4],
      [40, 70],
    ],
    width_m: 3,
  };
  const plans = planPiers([pontoon, offshore], quayGrid);
  const gangways = plans.filter((plan) => plan.kind === 'gangway');

  beforeAll(async () => {
    await initRapier();
  });

  it('leads from the quay to a pontoon against the land and to one just off it', () => {
    expect(plans.filter((plan) => plan.kind === 'pontoon')).toHaveLength(2);
    expect(gangways.map((plan) => plan.id).sort()).toEqual([0, 1]);
  });

  it('starts at the quay, ends on the pontoon and is never steeper than the limit', () => {
    for (const plan of gangways) {
      const line = plan.line ?? [];
      const heights = plan.lineHeights ?? [];
      expect(heights).toHaveLength(line.length);
      expect(heights[0]).toBeCloseTo(QUAY.harbourTopM + PIER.gangwayPlateM, 5);
      expect(heights[heights.length - 1]).toBeCloseTo(PIER.pontoonTopM + PIER.gangwayPlateM, 5);
      for (let i = 1; i < line.length; i += 1) {
        const run = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
        expect(Math.abs(heights[i] - heights[i - 1])).toBeLessThanOrEqual(
          run * PIER.gangwayGrade + 1e-6,
        );
      }
      const [x, z] = line[line.length - 1];
      expect(pierSurfaceHeight(plan, () => 0, x, z)).toBeCloseTo(heights[heights.length - 1], 5);
    }
  });

  it('carries a walker from the quay down onto each pontoon', () => {
    for (const x of [0, 40]) {
      const end = walk(quayGrid, plans, [x, -30], [x, 50], 30);
      expect(end.z).toBeGreaterThan(45);
      expect(end.y).toBeCloseTo(PIER.pontoonTopM, 1);
    }
  });
});

describe('decks and jetties on the ground', () => {
  /** Land rising to the north at 30 %, sea south of z = 0. */
  const slope = makeGrid(41, 41, 8, 8, (_x, z) => (z < 0 ? 0.6 - z * 0.3 : -1 - z * 0.02));
  const ring: Vec2[] = [
    [-20, -30],
    [20, -30],
    [20, 30],
    [-20, 30],
  ];

  it('follows the ground exactly where it rises above the deck level', () => {
    const [deck] = planPiers([{ kind: 'pier', ring }], slope);
    const groundAt = (x: number, z: number): number => heightAt(slope, x, z);
    const solid = buildPierSolid(deck, groundAt, slope);
    for (let i = 0; i < solid.vertices.length; i += 3) {
      const x = solid.vertices[i];
      const z = solid.vertices[i + 2];
      const expected = Math.max(deck.topY, groundAt(x, z) + PIER.drapeLiftM);
      expect(solid.vertices[i + 1]).toBeCloseTo(expected, 4);
    }
    const mesh = tessellateOnTerrain(ring, slope, deck.topY - PIER.drapeLiftM);
    let area = 0;
    for (let t = 0; t < mesh.triangles.length; t += 3) {
      const [ax, az] = mesh.points[mesh.triangles[t]];
      const [bx, bz] = mesh.points[mesh.triangles[t + 1]];
      const [cx, cz] = mesh.points[mesh.triangles[t + 2]];
      area += Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / 2;
    }
    expect(area).toBeCloseTo(40 * 60, 1);
  });

  it('stands no more than one step above the ground a walker comes from', () => {
    const [deck] = planPiers([{ kind: 'pier', ring }], slope);
    expect(deck.topY).toBeLessThanOrEqual(QUAY.townTopM + PIER.deckStepM + 1e-6);
    const free = planPiers([{ kind: 'pier', ring: ring.map(([x, z]) => [x, z + 100]) }], slope);
    expect(free[0].topY).toBeCloseTo(PIER.deckTopM, 6);
  });

  it('turns a short line between two shores into a fixed jetty', () => {
    const channel = makeGrid(41, 41, 8, 8, (x) => (Math.abs(x) < 8 ? -1 : 1.5));
    const [plan] = planPiers(
      [
        {
          kind: 'pier',
          line: [
            [-12, 0],
            [12, 0],
          ],
          width_m: 3,
        },
      ],
      channel,
    );
    expect(plan.kind).toBe('jetty');
  });
});

describe('ship hull', () => {
  beforeAll(async () => {
    await initRapier();
  });

  it('is a convex body that stops rays from the side and from above', () => {
    const grid = makeGrid(21, 21, 8, 8, () => -10);
    const physics = createPhysicsWorld(grid, []);
    const desc = physics.rapier.ColliderDesc.convexHull(shipHullPoints(PROCEDURAL_SHIP_SHAPE));
    expect(desc).not.toBeNull();
    if (!desc) return;
    physics.world.createCollider(desc);
    physics.step(1 / 60);
    const side = physics.castRay({ x: 20, y: 1, z: 0 }, { x: -1, y: 0, z: 0 }, 40);
    const half = PROCEDURAL_SHIP_SHAPE.beamM / 2;
    expect(side?.distance ?? 0).toBeGreaterThan(20 - half - 0.01);
    expect(side?.distance ?? 99).toBeLessThan(20 - half * 0.55);
    const above = physics.castRay({ x: 0, y: 20, z: 0 }, { x: 0, y: -1, z: 0 }, 40);
    expect(above).not.toBeNull();
    physics.dispose();
  });
});

describe('calm harbour water', () => {
  const plans = planPiers(
    [
      {
        kind: 'pier',
        line: [
          [0, 4],
          [0, 60],
        ],
        width_m: 3,
      },
    ],
    quayGrid,
  );
  const shelter = buildShelter(quayGrid, plans);

  it('is full next to the pontoons, gone in the open sea and zero on land', () => {
    expect(shelterAt(quayGrid, shelter, 10, 30)).toBeCloseTo(1, 5);
    expect(shelterAt(quayGrid, shelter, 140, 120)).toBe(0);
    expect(shelterAt(quayGrid, shelter, 0, -40)).toBe(0);
  });

  it('is stored in the alpha channel of the depth texture', () => {
    const pixels = buildDepthPixels(quayGrid, shelter);
    let calm = 0;
    for (let i = 0; i < shelter.length; i += 1) {
      expect(pixels[i * 4 + 3]).toBe(Math.round((1 - shelter[i]) * 255));
      if (shelter[i] > 0.99) calm += 1;
    }
    expect(calm).toBeGreaterThan(10);
  });
});
