/** Distance culling for single objects: hide what is too far from the camera to read. */
import { Group, LOD, Object3D } from 'three';

/** Relative band around the cull distance in which the state does not flip. */
const HYSTERESIS = 0.1;

/**
 * Move the current children of root under a LOD that draws them up to farM from the camera
 * and nothing beyond; three updates it on every render. Returns the group that holds the
 * visible content: add later children there, not to root.
 */
export function addDistanceCull(root: Object3D, farM: number): Group {
  const near = new Group();
  near.name = `${root.name || 'object'}-near`;
  for (const child of [...root.children]) near.add(child);
  const lod = new LOD();
  lod.name = `${root.name || 'object'}-lod`;
  lod.addLevel(near, 0);
  lod.addLevel(new Object3D(), farM, HYSTERESIS);
  root.add(lod);
  return near;
}

/** The content group addDistanceCull created under root, or null. */
export function culledContent(root: Object3D): Group | null {
  const lod = root.children.find((child): child is LOD => (child as LOD).isLOD === true);
  const near = lod?.levels[0]?.object;
  return near instanceof Group ? near : null;
}
