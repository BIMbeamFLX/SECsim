import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { reachTwoJoints } from '../src/vehicles/rider';

/** A limb hanging down from a tilted, scaled parent: two segments of 0.3 m. */
function createLimb(): { root: Object3D; upper: Object3D; middle: Object3D; end: Object3D } {
  const root = new Object3D();
  root.position.set(3, 1, -2);
  root.rotation.set(0.2, 1.1, -0.1);
  root.scale.setScalar(0.5);
  const upper = new Object3D();
  upper.position.set(0.4, 2.8, 0);
  const middle = new Object3D();
  middle.position.set(0, -0.6, 0.06);
  const end = new Object3D();
  end.position.set(0, -0.6, -0.06);
  root.add(upper);
  upper.add(middle);
  middle.add(end);
  root.updateMatrixWorld(true);
  return { root, upper, middle, end };
}

describe('reachTwoJoints', () => {
  it('puts the end joint on a target in reach and keeps the segment lengths', () => {
    const { upper, middle, end } = createLimb();
    const start = upper.getWorldPosition(new Vector3());
    const upperLength = start.distanceTo(middle.getWorldPosition(new Vector3()));
    const lowerLength = middle
      .getWorldPosition(new Vector3())
      .distanceTo(end.getWorldPosition(new Vector3()));
    for (const offset of [
      [0.3, -0.2, 0.25],
      [-0.1, 0.35, 0.2],
      [0.05, -0.5, -0.05],
    ]) {
      const target = start.clone().add(new Vector3(...offset));
      reachTwoJoints(upper, middle, end, target);
      upper.updateWorldMatrix(true, true);
      const reached = end.getWorldPosition(new Vector3());
      const elbow = middle.getWorldPosition(new Vector3());
      expect(reached.distanceTo(target)).toBeLessThan(1e-3);
      expect(start.distanceTo(elbow)).toBeCloseTo(upperLength, 4);
      expect(elbow.distanceTo(reached)).toBeCloseTo(lowerLength, 4);
    }
  });

  it('stretches towards a target out of reach without producing NaN', () => {
    const { upper, middle, end } = createLimb();
    const start = upper.getWorldPosition(new Vector3());
    const target = start.clone().add(new Vector3(0, 0, 5));
    reachTwoJoints(upper, middle, end, target);
    upper.updateWorldMatrix(true, true);
    const reached = end.getWorldPosition(new Vector3());
    expect(Number.isFinite(reached.x + reached.y + reached.z)).toBe(true);
    const direction = reached.clone().sub(start).normalize();
    expect(direction.dot(new Vector3(0, 0, 1))).toBeGreaterThan(0.999);
    reachTwoJoints(upper, middle, end, start.clone());
    upper.updateWorldMatrix(true, true);
    expect(Number.isFinite(end.getWorldPosition(new Vector3()).length())).toBe(true);
  });
});
