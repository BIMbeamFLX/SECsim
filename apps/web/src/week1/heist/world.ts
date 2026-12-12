/**
 * What the heist's stops share: the ground under a spot, a prop put there with a solid box the
 * player cannot walk through, the reach to a spot, and the keys a panel or a choice listens to.
 * Every port is optional where a test's context leaves it out (no physics, no page).
 */
import type { Object3D } from 'three';
import type { Week1Context } from '../types';
import type { HeistSpot } from './places';

/** One stop of the heist, as the heist (index.ts) drives it every frame. */
export interface HeistPiece {
  /** One frame; true while the piece holds the input or took this E. */
  update(dt: number, interact: boolean): boolean;
  prompt(): string | null;
  dispose(): void;
}

/** Where a panel or a choice hears its keys: the window in the game, a stand-in in tests. */
export type KeyTarget = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

/** The window, or null without a page. */
export function windowKeys(): KeyTarget | null {
  return typeof window === 'undefined' ? null : window;
}

/** Height of the walkable ground at (x, z): a deck or a mole above the terrain wins. */
export function groundAt(ctx: Week1Context, x: number, z: number): number {
  const physics = ctx.physics as Partial<Week1Context['physics']> | undefined;
  return typeof physics?.groundBelow === 'function'
    ? physics.groundBelow(x, z)
    : ctx.heightAt(x, z);
}

/** Horizontal distance from the player to a spot, metres. */
export function playerTo(ctx: Week1Context, spot: { x: number; z: number }): number {
  const at = ctx.player();
  return Math.hypot(at.x - spot.x, at.z - spot.z);
}

/** Stand an object on the ground at a spot, turned to its facing, in the scene. */
export function placeAt(ctx: Week1Context, object: Object3D, spot: HeistSpot): number {
  const y = groundAt(ctx, spot.x, spot.z);
  object.position.set(spot.x, y, spot.z);
  object.rotation.set(0, spot.facing, 0);
  ctx.scene.add(object);
  return y;
}

/**
 * A fixed box collider: half extents along the spot's own x, y and z, standing on y. Returns
 * what removes it; nothing happens without a physics world.
 */
export function solidBox(
  ctx: Week1Context,
  spot: HeistSpot,
  y: number,
  half: readonly [number, number, number],
): () => void {
  const physics = ctx.physics as Partial<Week1Context['physics']> | undefined;
  const rapier = physics?.rapier;
  const world = physics?.world;
  if (!rapier || !world) return () => {};
  const collider = world.createCollider(
    rapier.ColliderDesc.cuboid(half[0], half[1], half[2])
      .setTranslation(spot.x, y + half[1], spot.z)
      .setRotation({ x: 0, y: Math.sin(spot.facing / 2), z: 0, w: Math.cos(spot.facing / 2) }),
  );
  return () => {
    world.removeCollider(collider, false);
  };
}
