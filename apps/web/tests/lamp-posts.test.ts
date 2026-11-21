import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { initRapier } from '../src/physics/world';
import { Prop } from '../src/world/layers/props/models';
import {
  createPostColliders,
  LAMP_POST,
  lampPosts,
  POST_GROUP_BIT,
} from '../src/world/layers/props/posts';
import type { ScatterItems } from '../src/world/layers/vegetation/scatter';

beforeAll(async () => {
  await initRapier();
});

/** Placed items: a modern lamp, a bench and a historic lamp. */
function items(): ScatterItems {
  const count = 3;
  return {
    count,
    x: Float32Array.from([10, 20, 30]),
    y: Float32Array.from([5, 5, 7]),
    z: Float32Array.from([0, 0, 4]),
    model: Uint16Array.from([Prop.LampModern, Prop.Bench, Prop.LampHistoric]),
    scale: new Float32Array(count).fill(1),
    scaleY: new Float32Array(count).fill(1),
    rot: new Float32Array(count),
    tint: new Float32Array(count * 3),
  };
}

describe('lamp posts', () => {
  it('stands one post at the foot of every lamp and none elsewhere', () => {
    const posts = lampPosts(items());
    expect(posts).toHaveLength(2);
    expect(posts[0]).toEqual({ x: 10, y: 5, z: 0, ...LAMP_POST.modern });
    expect(posts[1]).toEqual({ x: 30, y: 7, z: 4, ...LAMP_POST.historic });
  });

  it('stops a ray at the mast and lets it pass beside and above', () => {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const colliders = createPostColliders(RAPIER, world, lampPosts(items()));
    world.step();
    expect(colliders).toHaveLength(2);
    const cast = (y: number, z: number): number | null =>
      world.castRay(new RAPIER.Ray({ x: 0, y, z }, { x: 1, y: 0, z: 0 }), 50, true)
        ?.timeOfImpact ?? null;
    const hit = cast(6, 0);
    expect(hit).not.toBeNull();
    expect(hit as number).toBeCloseTo(10 - LAMP_POST.modern.radiusM, 3);
    expect(cast(6, 0.5)).toBeNull();
    expect(cast(5 + LAMP_POST.modern.heightM + 0.2, 0)).toBeNull();
    expect(colliders[0].collisionGroups() >>> 16).toBe(POST_GROUP_BIT);
    for (const collider of colliders) world.removeCollider(collider, false);
    expect(world.colliders.len()).toBe(0);
    world.free();
  });
});
