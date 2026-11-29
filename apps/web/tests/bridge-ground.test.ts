/**
 * Ground on bridges: deck ends that land on the top of a blurred gorge bank, one groundBelow
 * for terrain and decks, and scooter, figure, teleport and dismount on the deck.
 */
import { Scene } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { createPlaceholderAvatar } from '../src/player/avatar';
import { createPlayerController } from '../src/player/controller';
import { createRng } from '../src/util/random';
import { createVehicles } from '../src/vehicles';
import type { Road, Vec2 } from '../src/world/format';
import { heightAt } from '../src/world/heightfield';
import {
  deckHeight,
  LANDING_MAX_M,
  landingPoints,
  planRoads,
} from '../src/world/layers/roads/network';
import { makeGrid } from './helpers';

const DT = 1 / 60;

function road(kind: string, id: string, points: Vec2[], extra: Partial<Road> = {}): Road {
  const width = kind === 'footway' ? 3 : 6.4;
  return { id, kind, width_m: width, bridge: false, tunnel: false, points, ...extra };
}

/** A gorge whose banks the 8 m grid blurs: floor 1 m, top 11 m, 1.25 m rise per metre. */
const gorge = (x: number): number => {
  const d = Math.abs(x);
  if (d <= 16) return 1;
  if (d >= 24) return 11;
  return 1 + (d - 16) * 1.25;
};
const gorgeGrid = makeGrid(61, 21, 8, 8, (x) => gorge(x));
const gorgeAt = (x: number, z: number): number => heightAt(gorgeGrid, x, z);
/** OSM puts the bridge ends at x = -20 and 20, half-way up the blurred banks. */
const footbridge: Road[] = [
  road('footway', 'west', [[-60, 0], [-20, 0]]),
  road('footway', 'bridge', [[-20, 0], [20, 0]], { bridge: true }),
  road('footway', 'east', [[20, 0], [60, 0]]),
];

/** A valley 20 m deep under a straight car bridge, like the Estrada Monumental. */
const valley = (x: number): number => 50 - 20 * Math.exp(-((x / 30) ** 2));
const valleyGrid = makeGrid(61, 21, 8, 8, (x) => valley(x));
const valleyRoads: Road[] = [
  road('secondary', 'approach', [[-200, 0], [-80, 0]]),
  road('secondary', 'bridge', [[-80, 0], [80, 0]], { bridge: true }),
  road('secondary', 'exit', [[80, 0], [200, 0]]),
];

beforeAll(async () => {
  await initRapier();
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
  });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('deck landings', () => {
  it('finds the top of a steep bank and ignores level or climbing ground', () => {
    const east: Vec2[] = [[20, 0], [60, 0]];
    const points = landingPoints(east, gorgeAt);
    expect(points).not.toBeNull();
    const last = points?.at(-1) ?? [0, 0];
    expect(last[0]).toBeGreaterThan(23);
    expect(last[0]).toBeLessThan(25.5);
    expect(landingPoints([[30, 0], [60, 0]], gorgeAt)).toBeNull();
    expect(landingPoints([[-10, 0], [10, 0]], gorgeAt)).toBeNull();
    const ramp = (x: number): number => 0.5 * x;
    expect(landingPoints([[0, 0], [LANDING_MAX_M * 3, 0]], ramp)).toBeNull();
  });

  it('extends a footbridge to the bank tops, so its ends meet the ground without a step', () => {
    const plans = planRoads(footbridge, gorgeAt);
    const bridge = plans[1];
    expect(bridge.mode).toBe('bridge');
    expect(bridge.line[0][0]).toBeLessThan(-23);
    expect(bridge.line.at(-1)?.[0]).toBeGreaterThan(23);
    for (const [end, out] of [[0, -1], [bridge.line.length - 1, 1]] as const) {
      const [x, z] = bridge.line[end];
      const deck = deckHeight(bridge, end === 0 ? 0 : bridge.length, x, z, gorgeAt);
      for (const beyond of [1, 3, 5]) {
        expect(Math.abs(gorgeAt(x + out * beyond, z) - deck)).toBeLessThan(0.3);
      }
    }
    const middle = deckHeight(bridge, bridge.length / 2, 0, 0, gorgeAt);
    expect(middle).toBeGreaterThan(10.5);
    expect(plans[0].line.at(-1)).toEqual([-20, 0]);
  });

  it('leaves an end continued by steps where it is', () => {
    const roads = [
      road('steps', 'west', [[-60, 0], [-20, 0]], { width_m: 2 }),
      ...footbridge.slice(1),
    ];
    const bridge = planRoads(roads, gorgeAt)[1];
    expect(bridge.line[0]).toEqual([-20, 0]);
    expect(bridge.line.at(-1)?.[0]).toBeGreaterThan(23);
  });
});

describe('joining decks', () => {
  it('keeps both Bettencourt pavements connected across the carriageway above the channel', () => {
    const roads = [
      road('secondary_link', 'w110233698', [[-80, 0], [80, 0]], { bridge: true, width_m: 3.2 }),
      road('footway', 'w1429088032', [[-80, -7.5], [80, -7.5]], { bridge: true }),
      road('footway', 'w1429088034', [[80, 5.6], [-80, 5.6]], { bridge: true }),
    ];
    const physics = createPhysicsWorld(valleyGrid, [], [], roads);
    try {
      const deck = physics.groundBelow(3, 0);
      for (let z = -7.5; z <= 5.6; z += .1) expect(physics.groundBelow(3, z)).toBeCloseTo(deck, 2);
      const ray = new physics.rapier.Ray({ x: 3, y: deck + .7, z: -7.5 }, { x: 0, y: 0, z: 1 });
      expect(physics.world.castRay(ray, 13.1, true)).toBeNull();
      expect(physics.world.castRay(ray, 16, true)).not.toBeNull();
      expect(physics.groundBelow(3, 3, valley(3))).toBeLessThan(deck - 10);
    } finally {
      physics.dispose();
    }
  });

  it('drops the parapets between a slip road and the deck it runs along', () => {
    const roads: Road[] = [
      road('trunk', 'main', [[-80, 0], [80, 0]], { bridge: true }),
      road('trunk_link', 'slip', [[-80, 4], [80, 4]], { bridge: true, width_m: 3.2 }),
      road('trunk', 'apart', [[-80, 40], [80, 40]], { bridge: true }),
    ];
    const [main, slip, apart] = planRoads(roads, (x) => valley(x));
    expect([main.mode, slip.mode, apart.mode]).toEqual(['bridge', 'bridge', 'bridge']);
    const sides = (flags?: Uint8Array): number =>
      (flags ?? new Uint8Array(0)).reduce((a, b) => a | b, 0);
    expect(sides(main.joined)).toBeGreaterThan(0);
    expect(sides(slip.joined)).toBeGreaterThan(0);
    expect(sides(main.joined) & sides(slip.joined)).toBe(0);
    expect(apart.joined).toBeUndefined();

    const physics = createPhysicsWorld(valleyGrid, [], [], roads);
    const deck = physics.groundBelow(10, 0);
    const ray = new physics.rapier.Ray({ x: 10, y: deck + 0.5, z: 0 }, { x: 0, y: 0, z: 1 });
    const hit = physics.world.castRay(ray, 6, true);
    expect(hit).toBeNull();
    const back = new physics.rapier.Ray({ x: 10, y: deck + 0.5, z: 0 }, { x: 0, y: 0, z: -1 });
    expect(physics.world.castRay(back, 6, true)).not.toBeNull();
    physics.dispose();
  });
});

describe('groundBelow', () => {
  it('knows terrain and decks, and keeps the road below a bridge with a low hint', () => {
    const physics = createPhysicsWorld(valleyGrid, [], [], valleyRoads);
    const deck = physics.groundBelow(0, 0);
    expect(deck).toBeGreaterThan(valley(80) - 0.3);
    expect(deck).toBeLessThan(valley(80) + 0.3);
    const below = physics.groundBelow(13, 0, valley(13) + 0.2);
    expect(below).toBeCloseTo(heightAt(valleyGrid, 13, 0), 6);
    expect(physics.groundBelow(0, 0, deck - 0.5)).toBeCloseTo(deck, 4);
    expect(physics.groundBelow(0, 40)).toBeCloseTo(heightAt(valleyGrid, 0, 40), 6);
    expect(physics.groundBelow(150, 0, 999)).toBeCloseTo(heightAt(valleyGrid, 150, 0), 6);
    physics.dispose();
  });
});

describe('walking over a bridge with landed ends', () => {
  it('crosses the gorge on foot and lands on the deck when teleported to its middle', () => {
    const physics = createPhysicsWorld(gorgeGrid, [], [], footbridge);
    const player = createPlayerController(physics, gorgeGrid, -50, 0);
    let lowest = Infinity;
    for (let i = 0; i < 60 * 20 && player.state.x < 45; i += 1) {
      player.update(DT, { x: 1, z: 0, sprint: true });
      physics.step(DT);
      if (Math.abs(player.state.x) < 16) lowest = Math.min(lowest, player.state.y);
    }
    expect(player.state.x).toBeGreaterThan(45);
    expect(lowest).toBeGreaterThan(10.5);

    expect(player.teleport(0, 0)).toBe(true);
    expect(player.state.y).toBeGreaterThan(10.5);
    expect(player.teleport(0, 0, 1)).toBe(true);
    expect(player.state.y).toBeCloseTo(1, 1);
    physics.dispose();
  });

  it('crosses a ravine whose floor lies below sea level, and is teleported onto its deck', () => {
    const ravine = makeGrid(61, 21, 8, 8, (x) => gorge(x) - 3);
    const physics = createPhysicsWorld(ravine, [], [], footbridge);
    const player = createPlayerController(physics, ravine, -50, 0);
    for (let i = 0; i < 60 * 20 && player.state.x < 45; i += 1) {
      player.update(DT, { x: 1, z: 0, sprint: true });
      physics.step(DT);
    }
    expect(player.state.x).toBeGreaterThan(45);
    expect(player.teleport(0, 0)).toBe(true);
    expect(Math.abs(player.state.x)).toBeLessThan(0.01);
    expect(player.state.y).toBeGreaterThan(7.5);
    expect(player.teleport(0, 0, -2)).toBe(true);
    expect(Math.abs(player.state.x)).toBeGreaterThan(15);
    physics.dispose();
  });
});

describe('riding over a bridge', () => {
  it('stays on the deck at speed, reports contact and drops the rider on the deck', async () => {
    const physics = createPhysicsWorld(valleyGrid, [], [], valleyRoads);
    const player = createPlayerController(physics, valleyGrid, -120, 0);
    const vehicles = await createVehicles({
      scene: new Scene(),
      physics,
      grid: valleyGrid,
      roads: valleyRoads,
      locations: [],
      player,
      avatar: createPlaceholderAvatar(),
      isBlocked: () => false,
      modelUrl: 'missing:/scooter.glb',
      spawn: { x: -120, z: 0 },
      rng: createRng('bridge-ground'),
    });
    const camera = { yaw: 0, bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0, fovDeg: 0 } };
    const parked = vehicles.debug.getState();
    expect(Math.abs(parked.z)).toBeGreaterThan(valleyRoads[0].width_m / 2 + 1);
    // Start the drive in the approach lane after collecting the scooter from the verge.
    expect(vehicles.debug.teleportTo(-120, 0, Math.PI / 2)).toBe(true);
    expect(vehicles.debug.mount()).toBe(true);
    expect(Math.abs(vehicles.debug.getState().heading - Math.PI / 2)).toBeLessThan(0.05);
    const deckY = physics.groundBelow(0, 0);
    let lowestOnDeck = Infinity;
    let slowestOnDeck = Infinity;
    let airborne = 0;
    vehicles.debug.drive({ throttle: 1, steer: 0, boost: false });
    for (let i = 0; i < 60 * 30; i += 1) {
      vehicles.drive(DT, { throttle: 0, steer: 0, boost: false });
      physics.step(DT);
      vehicles.update(DT, camera, false);
      const state = vehicles.debug.getState();
      if (!state.onGround) airborne += 1;
      if (Math.abs(state.x) < 70) {
        lowestOnDeck = Math.min(lowestOnDeck, state.y);
        slowestOnDeck = Math.min(slowestOnDeck, state.speed);
      }
      if (state.x > 100) break;
    }
    const end = vehicles.debug.getState();
    expect(end.x).toBeGreaterThan(100);
    expect(lowestOnDeck).toBeGreaterThan(deckY - 0.3);
    expect(slowestOnDeck).toBeGreaterThan(5);
    expect(airborne).toBe(0);
    expect(vehicles.riderState()?.onGround).toBe(true);

    expect(vehicles.debug.teleportTo(0, 0)).toBe(true);
    expect(vehicles.debug.getState().y).toBeCloseTo(deckY, 1);
    vehicles.debug.drive(null);
    expect(vehicles.debug.dismount()).toBe(true);
    expect(player.state.y).toBeGreaterThan(deckY - 0.3);
    expect(player.state.y).toBeLessThan(deckY + 0.3);
    vehicles.dispose();
    physics.dispose();
  });
});
