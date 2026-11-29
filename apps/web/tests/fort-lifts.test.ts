import { Box3, Group, Mesh } from 'three';
import { expect, it } from 'vitest';
import { createPhysicsWorld, initRapier } from '../src/physics/world';
import { createPlayerController } from '../src/player/controller';
import { createFortLifts } from '../src/world/layers/landmarks/fortLifts';
import { makeGrid } from './helpers';

it('carries the player and cabin together while the guide rails stay fixed', async () => {
  await initRapier();
  const grid = makeGrid(11, 11, 400, 400, () => 2);
  const physics = createPhysicsWorld(grid, []);
  const player = createPlayerController(physics, grid, 1490.4, 1130);
  const lifts = createFortLifts(physics, player, () => 2);
  try {
    const cabin = lifts.root.children.find(node => node instanceof Group)!;
    const shaft = lifts.root.children.find(node => node instanceof Mesh)!;
    const fixed = new Box3().setFromObject(shaft);
    const floor = cabin.position.y;
    expect(cabin.children).toHaveLength(2);
    expect(lifts.prompt()).toContain('up');
    lifts.update(0, true);
    for (let i = 0; i < 400; i++) lifts.update(1 / 60, false);
    expect(cabin.position.y).toBeCloseTo(15.2);
    expect(player.state.y).toBeCloseTo(15.225);
    expect(new Box3().setFromObject(shaft).equals(fixed)).toBe(true);
    lifts.update(0, true);
    for (let i = 0; i < 400; i++) lifts.update(1 / 60, false);
    expect(cabin.position.y).toBeCloseTo(floor);
    expect(player.state.y).toBeCloseTo(floor + 0.025);
  } finally {
    lifts.dispose();
    physics.dispose();
  }
});
