/**
 * Harbour access: gangways from the quay to the pontoons, decks that sit on the ground they
 * touch, jetties only over water, the ship as an obstacle and calm water in the marina.
 */
import { Scene } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createPhysicsWorld, initRapier, type PhysicsWorld } from '../src/physics/world';
import { createPlaceholderAvatar } from '../src/player/avatar';
import { createPlayerController } from '../src/player/controller';
import { createRng } from '../src/util/random';
import { createVehicles } from '../src/vehicles';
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
  const quay = quayCollider(buildQuays(quaySiteOf(plans, grid)));
  if (quay.indices.length > 0) colliders.push({ key: 'quay', ...quay });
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

describe('rubble at the waterline', () => {
  /** A mole: a quay-level plateau 24 m wide along x, 3 m of water on both sides. */
  const moleGrid = makeGrid(61, 41, 8, 8, (x, z) =>
    Math.abs(z) <= 12 && Math.abs(x) <= 160 ? QUAY.harbourTopM : -3,
  );
  /** Breakwater along the seaward (south, +z) edge; its outline lies out in the water. */
  const outlineZ = 17;
  const plans = planPiers(
    [
      {
        kind: 'breakwater',
        ring: [
          [-100, 4],
          [100, 4],
          [100, outlineZ],
          [-100, outlineZ],
        ],
      },
    ],
    moleGrid,
  );

  beforeAll(async () => {
    await initRapier();
  });

  it('stops a walker on the mound before it dips under the water', () => {
    for (const x of [-40, 0, 25]) {
      // The mound is under water for its last metres to the outline: 20 s of pushing on.
      const end = walk(moleGrid, plans, [x, 0], [x, 60], 20);
      expect(end.z, `walk at x ${x}`).toBeGreaterThan(9);
      expect(end.z, `walk at x ${x}`).toBeLessThan(outlineZ - 1);
      expect(end.y, `walk at x ${x}`).toBeGreaterThan(moleGrid.seaLevel);
    }
  });

  it('moves a teleport off the submerged foot of the mound', () => {
    const physics = physicsFor(moleGrid, plans);
    const index = createPierIndex(plans, (x, z) => heightAt(moleGrid, x, z));
    expect(index.contains(0, outlineZ - 0.5)).toBe(true);
    expect(index.surfaceAt(0, outlineZ - 0.5)).toBeLessThan(moleGrid.seaLevel);
    const player = createPlayerController(physics, moleGrid, 0, 0, undefined, index);
    expect(player.teleport(0, outlineZ - 0.5)).toBe(true);
    expect(player.state.z).toBeLessThan(outlineZ - 1);
    expect(player.state.y).toBeGreaterThan(moleGrid.seaLevel);
    expect(player.teleport(0, 6)).toBe(true);
    expect(player.state.z).toBeCloseTo(6, 6);
    expect(player.state.y).toBeGreaterThan(QUAY.harbourTopM - 0.1);
    player.dispose();
    physics.dispose();
  });

  it('stops a scooter on the mound before it dips under the water, and its teleport', async () => {
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const physics = physicsFor(moleGrid, plans);
    const index = createPierIndex(plans, (x, z) => heightAt(moleGrid, x, z));
    const player = createPlayerController(physics, moleGrid, 0, 0, undefined, index);
    const vehicles = await createVehicles({
      scene: new Scene(),
      physics,
      grid: moleGrid,
      roads: [],
      locations: [],
      player,
      avatar: createPlaceholderAvatar(),
      isBlocked: () => false,
      modelUrl: 'missing:/scooter.glb',
      spawn: { x: 0, z: 0 },
      rng: createRng('rubble-waterline'),
    });
    const camera = { yaw: 0, bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0, fovDeg: 0 } };
    expect(vehicles.debug.mount()).toBe(true);
    // On the seaward slope of the mound, 4.5 m from its outline; heading 0 looks out to sea.
    expect(vehicles.debug.teleportTo(0, outlineZ - 4.5, 0)).toBe(true);
    expect(vehicles.debug.getState().z).toBeCloseTo(outlineZ - 4.5, 6);
    vehicles.debug.drive({ throttle: 1, steer: 0, boost: false });
    for (let i = 0; i < 60 * 6; i += 1) {
      vehicles.drive(1 / 60, { throttle: 0, steer: 0, boost: false });
      physics.step(1 / 60);
      vehicles.update(1 / 60, camera, false);
      expect(vehicles.debug.getState().y).toBeGreaterThan(moleGrid.seaLevel);
    }
    expect(vehicles.debug.getState().z).toBeGreaterThan(outlineZ - 4);
    expect(vehicles.debug.getState().z).toBeLessThan(outlineZ - 1);
    vehicles.debug.drive(null);
    expect(vehicles.debug.teleportTo(0, outlineZ - 1.5, 0)).toBe(true);
    expect(vehicles.debug.getState().y).toBeGreaterThan(moleGrid.seaLevel);
    vehicles.dispose();
    player.dispose();
    physics.dispose();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
});

describe('the outline of a pontoon', () => {
  /** Askew to the axes, so that a ray down the very edge misses the collider on some edges. */
  const plans = planPiers(
    [
      {
        kind: 'pier',
        line: [
          [0, -6],
          [25, 60],
        ],
        width_m: 3,
      },
    ],
    quayGrid,
  );
  const pontoon = plans.find((plan) => plan.kind === 'pontoon')!;

  beforeAll(async () => {
    await initRapier();
  });

  it('stays pier for a teleport where the ray down the very edge misses the collider', () => {
    const physics = physicsFor(quayGrid, plans);
    const index = createPierIndex(plans, (x, z) => heightAt(quayGrid, x, z));
    const player = createPlayerController(physics, quayGrid, 0, -30, undefined, index);
    const edges = pontoon.ring
      .map(([x, z], i): Vec2 => {
        const [nextX, nextZ] = pontoon.ring[(i + 1) % pontoon.ring.length];
        return [(x + nextX) / 2, (z + nextZ) / 2];
      })
      .filter(([x, z]) => index.contains(x, z) && physics.groundBelow(x, z) < quayGrid.seaLevel);
    expect(edges.length).toBeGreaterThan(0);
    for (const [x, z] of edges) {
      expect(player.teleport(x, z)).toBe(true);
      expect(Math.hypot(player.state.x - x, player.state.z - z)).toBeLessThan(1e-6);
      expect(player.state.y).toBeCloseTo(PIER.pontoonTopM, 5);
    }
    player.dispose();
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
