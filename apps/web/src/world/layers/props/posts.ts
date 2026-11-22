/**
 * Solid posts of the street lamps: a cylinder round the foot of each lamp, so the figure and
 * the scooter go round the mast instead of through it.
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ScatterItems } from '../vegetation/scatter';
import { Prop } from './models';

/** One lamp post as an upright cylinder standing on the ground. */
export interface LampPost {
  x: number;
  /** Ground height at the foot, metres. */
  y: number;
  z: number;
  radiusM: number;
  heightM: number;
}

/** Size of the solid part of a post; the head above the figure needs no collider. */
export const LAMP_POST: Record<'modern' | 'historic', { radiusM: number; heightM: number }> = {
  modern: { radiusM: 0.12, heightM: 3 },
  historic: { radiusM: 0.16, heightM: 3 },
};

/** Collision group bit of the posts, so a query can leave thin props out. */
export const POST_GROUP_BIT = 0x0004;

/** Posts of all lamps among the placed items. */
export function lampPosts(items: ScatterItems): LampPost[] {
  const posts: LampPost[] = [];
  for (let i = 0; i < items.count; i += 1) {
    const model = items.model[i];
    if (model !== Prop.LampModern && model !== Prop.LampHistoric) continue;
    const size = model === Prop.LampHistoric ? LAMP_POST.historic : LAMP_POST.modern;
    posts.push({ x: items.x[i], y: items.y[i], z: items.z[i], ...size });
  }
  return posts;
}

/** A solid box standing on the ground, turned about the vertical axis. */
export interface PropBox {
  x: number;
  /** Ground height at the foot, metres. */
  y: number;
  z: number;
  rot: number;
  /** Half extents: x, full height, z, metres. */
  half: readonly [number, number, number];
}

/** Fixed box colliders for the larger street props, in the group of the posts. */
export function createBoxColliders(
  rapier: typeof RAPIER,
  world: RAPIER.World,
  boxes: readonly PropBox[],
): RAPIER.Collider[] {
  const groups = (POST_GROUP_BIT << 16) | 0xffff;
  return boxes.map((box) =>
    world.createCollider(
      rapier.ColliderDesc.cuboid(box.half[0], box.half[1] / 2, box.half[2])
        .setTranslation(box.x, box.y + box.half[1] / 2, box.z)
        .setRotation({ x: 0, y: Math.sin(box.rot / 2), z: 0, w: Math.cos(box.rot / 2) })
        .setCollisionGroups(groups),
    ),
  );
}

/** Fixed cylinder colliders for the posts; the caller removes them again. */
export function createPostColliders(
  rapier: typeof RAPIER,
  world: RAPIER.World,
  posts: readonly LampPost[],
): RAPIER.Collider[] {
  const groups = (POST_GROUP_BIT << 16) | 0xffff;
  return posts.map((post) =>
    world.createCollider(
      rapier.ColliderDesc.cylinder(post.heightM / 2, post.radiusM)
        .setTranslation(post.x, post.y + post.heightM / 2, post.z)
        .setCollisionGroups(groups),
    ),
  );
}
