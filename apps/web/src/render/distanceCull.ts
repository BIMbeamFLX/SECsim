/** Distance culling for single objects: hide what is too far from the camera to read. */
import { type Camera, Group, LOD, Object3D, type PerspectiveCamera, Vector3 } from 'three';
import { currentDrawingHeightPx, projectedPx } from './screenLod';

/** Relative band around the cull distance in which the state does not flip. */
const HYSTERESIS = 0.1;

const eye = new Vector3();
const centre = new Vector3();

/** Hidden rigs still animate locally. Defer propagation until a camera can draw them. */
class DistanceCulledContent extends Group {
  override updateMatrixWorld(force?: boolean): void {
    if (this.visible) super.updateMatrixWorld(force);
  }
}

/**
 * The LOD of addDistanceCull. Besides hiding the content beyond farM it can tell a listener
 * how large the object is on screen, each time the renderer projects it for the main view
 * (never for a shadow pass): detail levels switch there, with the camera that draws them.
 */
export class CullLOD extends LOD {
  /** Height of the object in metres, for its size on screen. */
  sizeM = 1;
  /** Called with the height on screen in pixels and the camera distance in metres. */
  onScreenSize: ((px: number, distanceM: number) => void) | null = null;

  override update(camera: Camera): void {
    const content = this.levels[0]?.object;
    const wasHidden = content?.visible === false;
    super.update(camera);
    // The renderer already updated the scene before selecting this camera's LOD.
    if (wasHidden && content.visible) content.updateMatrixWorld(true);
    if (!this.onScreenSize) return;
    eye.setFromMatrixPosition(camera.matrixWorld);
    centre.setFromMatrixPosition(this.matrixWorld);
    const lens = camera as PerspectiveCamera;
    const zoom = lens.zoom > 0 ? lens.zoom : 1;
    const distance = eye.distanceTo(centre) / zoom;
    const fov = lens.isPerspectiveCamera ? lens.fov : 50;
    this.onScreenSize(projectedPx(this.sizeM, distance, currentDrawingHeightPx(), fov), distance);
  }
}

/**
 * Move the current children of root under a LOD that draws them up to farM from the camera
 * and nothing beyond; three updates it on every render. Returns the group that holds the
 * visible content: add later children there, not to root.
 */
export function addDistanceCull(root: Object3D, farM: number): Group {
  const near = new DistanceCulledContent();
  near.name = `${root.name || 'object'}-near`;
  for (const child of [...root.children]) near.add(child);
  const lod = new CullLOD();
  lod.name = `${root.name || 'object'}-lod`;
  lod.addLevel(near, 0);
  lod.addLevel(new Object3D(), farM, HYSTERESIS);
  root.add(lod);
  return near;
}

/** The LOD addDistanceCull created under root, or null. */
export function cullLod(root: Object3D): CullLOD | null {
  return root.children.find((child): child is CullLOD => child instanceof CullLOD) ?? null;
}

/** The content group addDistanceCull created under root, or null. */
export function culledContent(root: Object3D): Group | null {
  const near = cullLod(root)?.levels[0]?.object;
  return near instanceof Group ? near : null;
}

/**
 * Which of two detail levels shows for a size on screen: the simple one below thresholdPx,
 * with a band around it so a figure walking at that distance does not flip back and forth.
 */
export function isSimpleShown(
  px: number,
  thresholdPx: number,
  shown: boolean,
  band = 0.12,
): boolean {
  return px < thresholdPx * (shown ? 1 + band : 1 - band);
}
