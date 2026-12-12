import { Scene } from 'three';
import { expect, it, vi } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { createPlaceholderAvatar } from '../src/player/avatar';
import { createPlayerController } from '../src/player/controller';
import { createRng } from '../src/util/random';
import { createVehicles } from '../src/vehicles';
import type { ScooterState } from '../src/vehicles/dynamics';
import { createRoofHop, deckY, HOP } from '../src/vehicles/roofHop';
import { makeGrid } from './helpers';

const throttle = { throttle: 1, boost: true, steer: 0 };
const ground = (x: number, z: number) => 50 + (x - 110) * 0.07 - (z - HOP.z) * 0.25;
const ready = { x: HOP.entryX, z: HOP.z, y: deckY(ground, HOP.entryX, HOP.z),
  heading: HOP.heading, pitch: 0, steer: 0, lean: 0, speed: 11 };

it('leaves unboosted travel, nearby streets, reverse, trailers and occupied landings alone', () => {
  const hop = createRoofHop(ground, () => true);
  const dt = 1 / 60;
  expect(hop.step(ready, { ...throttle, boost: false }, dt, false)).toBeNull();
  expect(hop.step({ ...ready, z: 759 }, throttle, dt, false)).toBeNull();
  expect(hop.step({ ...ready, heading: 1.56 }, throttle, dt, false)).toBeNull();
  expect(hop.step({ ...ready, speed: -1 }, throttle, dt, false)).toBeNull();
  expect(hop.step(ready, throttle, dt, true)).toBeNull();
  expect(hop.prompt(ready, true)).toContain('unhitch');
  const occupied = createRoofHop(ground, () => false);
  expect(occupied.step(ready, throttle, dt, false)).toBeNull();
  expect(occupied.prompt(ready, false)).toContain('Clear');
});

it.each([1 / 120, 1 / 30, 0.099])('clears the roof and levels both wheels at dt=%s', dt => {
  const hop = createRoofHop(ground, () => true);
  let state: ScooterState = ready;
  let twist = 0;
  let roof = Infinity;
  for (let i = 0; i < 600; i++) {
    const next = hop.step(state, { ...throttle, steer: -1 }, dt, false);
    if (!next) break;
    state = next;
    if (state.x >= 104 && state.x <= 115) roof = Math.min(roof, state.y);
    twist = Math.max(twist, hop.twist);
  }
  expect(roof).toBeGreaterThan(60);
  expect(twist).toBeCloseTo(2 * Math.PI);
  expect(hop.active).toBe(false);
  expect(state.x).toBe(HOP.landX);
  expect(state.y).toBeCloseTo(ground(state.x, state.z));
  expect(state.pitch).toBeCloseTo(Math.atan(-0.07));
  expect(hop.prompt(state, false)).toContain('360° landed');
  expect(hop.cameraLift).toBe(0);
});

it('rides the real ramp collider, lands and hands control back, even after a cancelled run', async () => {
  await initRapier();
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const grid = makeGrid(51, 211, 8, 8, ground);
  const physics = createPhysicsWorld(grid, [{
    id: HOP.house, kind: 'yes', height_m: 6.5,
    ring: [[105.58, 770.6], [114.94, 767.91], [114.13, 762.31], [104.19, 765.81]],
  }]);
  const spawn = { x: 154, z: HOP.z };
  const player = createPlayerController(physics, grid, 154, 760, () => false);
  const scene = new Scene();
  const vehicles = await createVehicles({
    scene, physics, grid, roads: [], locations: [], player,
    avatar: createPlaceholderAvatar(), isBlocked: () => false,
    modelUrl: 'missing:/scooter.glb', spawn, roofHop: true, rng: createRng('hop'),
  });
  try {
    const camera = { yaw: 0, bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0, fovDeg: 0 } };
    const tick = () => {
      vehicles.drive(1 / 30, throttle);
      physics.step(1 / 30);
      vehicles.update(1 / 30, camera, false);
    };
    expect(vehicles.debug.mount()).toBe(true);
    for (let run = 0; run < 2; run++) {
      expect(vehicles.teleportRider(spawn.x, spawn.z, HOP.heading)).toBe(true);
      expect(vehicles.hud().prompt).toContain('W + Shift');
      for (let i = 0; i < 150 && vehicles.debug.getState().x > 110; i++) tick();
      expect(vehicles.debug.getState().y).toBeGreaterThan(60);
      expect(vehicles.debug.dismount()).toBe(false);
    }
    for (let i = 0; i < 90 && vehicles.debug.getState().x >= HOP.landX; i++) tick();
    expect(vehicles.debug.getState().onGround).toBe(true);
    expect(vehicles.debug.getState().x).toBeLessThan(HOP.landX);
    expect(vehicles.hud().prompt).toContain('Roof cleared');
    expect(vehicles.debug.dismount()).toBe(true);
  } finally {
    vehicles.dispose();
    player.dispose();
    physics.dispose();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
});
