/**
 * Fixed boxes of the Walk in the physics world (the herd's block, the portal): installed through
 * ctx.physics.world, removed by the callback they return. A box out of the camera's rays joins
 * the lamp-post group, as the parked trailer does: the camera does not pull in for it. Without a
 * physics world (node tests) nothing is installed.
 */
import { Quaternion, Vector3 } from 'three';
import type { PhysicsWorld } from '../../physics/world';
import { POST_GROUP_BIT } from '../layers/props/posts';

/** A fixed box: its centre, half sizes and turn about the vertical (radians, 0: local z = +z). */
export interface SolidBox {
  centre: readonly [number, number, number];
  half: readonly [number, number, number];
  yaw: number;
}

const UP = new Vector3(0, 1, 0);

/** Install fixed boxes; returns their removal. cameraRays false keeps them out of the camera. */
export function installSolids(
  physics: Partial<Pick<PhysicsWorld, 'rapier' | 'world'>>,
  boxes: readonly SolidBox[],
  cameraRays = true,
): () => void {
  const { rapier, world } = physics;
  if (!rapier || typeof world?.createCollider !== 'function') return () => {};
  const turn = new Quaternion();
  const colliders = boxes.map((box) => {
    turn.setFromAxisAngle(UP, box.yaw);
    let desc = rapier.ColliderDesc.cuboid(box.half[0], box.half[1], box.half[2])
      .setTranslation(box.centre[0], box.centre[1], box.centre[2])
      .setRotation({ x: turn.x, y: turn.y, z: turn.z, w: turn.w });
    if (!cameraRays) desc = desc.setCollisionGroups((POST_GROUP_BIT << 16) | 0xffff);
    return world.createCollider(desc);
  });
  return () => {
    for (const collider of colliders.splice(0)) world.removeCollider(collider, false);
  };
}
