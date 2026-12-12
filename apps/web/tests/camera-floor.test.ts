/**
 * The camera keeps its floor in a story shot too (player/camera.ts): a guided eye that would
 * stand inside a rise, as the hill around the Câmara stage (W1 spike, row 20), is lifted to
 * clearanceM above the ground there; over low ground the shot is left alone.
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import type { PhysicsWorld } from '../src/physics/world';
import { createCameraRig } from '../src/player/camera';
import { makeGrid } from './helpers';

/** A flat grid with a 9 m terrace east of x = 10. */
const grid = makeGrid(41, 41, 10, 10, (x) => (x > 10 ? 9 : 0));
const physics = { castRay: () => null } as unknown as PhysicsWorld;
const feet = { x: 0, y: 0, z: 0 };

/** The camera after the guide has fully blended in. */
function guided(eye: { x: number; y: number; z: number }): PerspectiveCamera {
  const camera = new PerspectiveCamera(50, 1, CONFIG.camera.nearM, CONFIG.camera.farM);
  const rig = createCameraRig(camera, physics, grid, {} as RAPIER.Collider);
  rig.update(0.1, feet);
  rig.setGuide({ eye, look: { x: 0, y: 1.5, z: 0 } });
  for (let i = 0; i < 40; i += 1) rig.update(0.1, feet);
  return camera;
}

describe('the guided camera floor', () => {
  it('lifts an eye that would stand inside the terrace above its ground', () => {
    const camera = guided({ x: 20, y: 5.6, z: 4 });
    expect(camera.position.y).toBeGreaterThanOrEqual(9 + CONFIG.camera.clearanceM - 1e-6);
  });

  it('leaves an eye over low ground where the shot puts it', () => {
    const camera = guided({ x: -6, y: 1.7, z: 4 });
    expect(camera.position.y).toBeCloseTo(1.7, 1);
  });
});
