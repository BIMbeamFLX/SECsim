/**
 * Screen anchors (ui/anchors.ts): 2D tags over world points that no building can hide (Felix,
 * 2026-12-11). The projection, the edge pin, the range and the HUD insets.
 */
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import {
  ANCHOR_INSETS,
  arrowReach,
  fitTag,
  insetsFor,
  KEEP_OUT_GAP,
  projectAnchor,
} from '../src/ui/anchors';

const BOX = { width: 1280, height: 720 };
const NONE = { top: 0, right: 0, bottom: 0, left: 0 };

/** A camera at the origin looking down -z. */
function camera(): PerspectiveCamera {
  const cam = new PerspectiveCamera(60, BOX.width / BOX.height, 0.1, 5000);
  cam.position.set(0, 0, 0);
  cam.lookAt(0, 0, -1);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return cam;
}

describe('screen anchors', () => {
  it('puts a point straight ahead in the middle of the screen', () => {
    const place = projectAnchor({ x: 0, y: 0, z: -10 }, camera(), BOX, {}, NONE);
    expect(place?.x).toBeCloseTo(640, 6);
    expect(place?.y).toBeCloseTo(360, 6);
    expect(place?.edge).toBe(false);
  });

  it('keeps a point behind a wall: no depth, no sight test, only the camera decides', () => {
    // The same place whatever stands between: the function never asks the world.
    const a = projectAnchor({ x: 2, y: 1, z: -20 }, camera(), BOX, {}, NONE);
    expect(a?.edge).toBe(false);
    expect(a?.x).toBeGreaterThan(640);
    expect(a?.y).toBeLessThan(360);
  });

  it('hides a point behind the camera, or pins it to the lower edge on its side', () => {
    const cam = camera();
    expect(projectAnchor({ x: 3, y: 0, z: 10 }, cam, BOX, {}, NONE)).toBeNull();
    const pinned = projectAnchor({ x: 3, y: 0, z: 10 }, cam, BOX, { edge: true }, NONE);
    expect(pinned?.edge).toBe(true);
    expect(pinned?.x).toBeCloseTo(BOX.width, 6);
    const straight = projectAnchor({ x: 0, y: 0, z: 10 }, cam, BOX, { edge: true }, NONE);
    expect(straight?.y).toBeCloseTo(BOX.height, 6);
    expect(straight?.x).toBeCloseTo(640, 6);
  });

  it('pins an off-screen point to the edge it lies beyond, with the arrow towards it', () => {
    const cam = camera();
    const left = projectAnchor({ x: -100, y: 0, z: -10 }, cam, BOX, { edge: true }, NONE);
    expect(left?.edge).toBe(true);
    expect(left?.x).toBeCloseTo(0, 6);
    expect(left?.y).toBeCloseTo(360, 6);
    expect(Math.cos(left?.angle ?? 0)).toBeCloseTo(-1, 6);
    const up = projectAnchor({ x: 0, y: 100, z: -10 }, cam, BOX, { edge: true }, NONE);
    expect(up?.y).toBeCloseTo(0, 6);
    expect(projectAnchor({ x: -100, y: 0, z: -10 }, cam, BOX, {}, NONE)).toBeNull();
  });

  it('keeps a speech bubble whose point is in an inset band, nudged clear, not hidden', () => {
    const cam = camera();
    const insets = { top: 112, right: 72, bottom: 150, left: 24 };
    // A head just under the top edge: inside the screen, inside the top band.
    const point = { x: 0, y: 5.2, z: -10 };
    const raw = projectAnchor(point, cam, BOX, {}, insets);
    expect(raw).not.toBeNull();
    expect(raw?.edge).toBe(false);
    expect(raw?.y).toBeGreaterThan(0);
    expect(raw?.y).toBeLessThan(insets.top);
    const placed = fitTag({ ...(raw ?? { x: 0, y: 0, edge: false, angle: 0 }) }, 80, 40, BOX, insets);
    // The bubble (above its point) lies wholly below the top band.
    expect(placed.y - 40).toBeGreaterThanOrEqual(insets.top - 1e-9);
    // Off the real screen it still hides.
    expect(projectAnchor({ x: 0, y: 50, z: -10 }, cam, BOX, {}, insets)).toBeNull();
  });

  it('keeps clear of the HUD: inside the insets, or pinned onto them', () => {
    const cam = camera();
    const insets = { top: 100, right: 50, bottom: 150, left: 30 };
    // Ahead but low: under the prompt stack, so it pins to the stack's top.
    const low = projectAnchor({ x: 0, y: -5.5, z: -10 }, cam, BOX, { edge: true }, insets);
    expect(low?.edge).toBe(true);
    expect(low?.y).toBeCloseTo(BOX.height - insets.bottom, 6);
    const far = projectAnchor({ x: 0, y: 0, z: 100 }, cam, BOX, { edge: true }, insets);
    expect(far?.y).toBeCloseTo(BOX.height - insets.bottom, 6);
    const right = projectAnchor({ x: 100, y: 0, z: -10 }, cam, BOX, { edge: true }, insets);
    expect(right?.x).toBeCloseTo(BOX.width - insets.right, 6);
  });

  it('hides beyond its range', () => {
    const cam = camera();
    expect(projectAnchor({ x: 0, y: 0, z: -50 }, cam, BOX, { maxM: 40 }, NONE)).toBeNull();
    expect(projectAnchor({ x: 0, y: 0, z: -30 }, cam, BOX, { maxM: 40 }, NONE)).not.toBeNull();
    expect(projectAnchor({ x: 0, y: 0, z: -50 }, cam, BOX, { maxM: 40, edge: true }, NONE)).toBeNull();
  });

  it('shrinks the insets on a phone so half the screen stays free', () => {
    expect(insetsFor(1280, 720)).toEqual(ANCHOR_INSETS);
    const phone = insetsFor(375, 812);
    expect(phone.top + phone.bottom).toBeLessThanOrEqual(812 * 0.5 + 1e-9);
    expect(phone.left + phone.right).toBeLessThanOrEqual(375 * 0.4 + 1e-9);
    const tiny = insetsFor(400, 300);
    expect(tiny.top + tiny.bottom).toBeCloseTo(150, 6);
  });

  it('never puts the goal plate under the top-left stack, even with a two-line chip', () => {
    // Phone 375x812: goal chip on two lines plus the wallet end 128 px down; desktop with the
    // chip's nav line 133 px down. Measured from the live HUD (Felix: no hidden menus).
    for (const [box, stackBottom] of [
      [{ width: 375, height: 812 }, 128],
      [{ width: 1280, height: 720 }, 133],
    ] as const) {
      const insets = insetsFor(box.width, box.height, ANCHOR_INSETS, stackBottom);
      expect(insets.top).toBeGreaterThanOrEqual(stackBottom + KEEP_OUT_GAP);
      const cam = new PerspectiveCamera(60, box.width / box.height, 0.1, 5000);
      cam.lookAt(0, 0, -1);
      cam.updateMatrixWorld();
      // A goal up and to the left, off the screen: pinned to the top-left corner of the insets.
      const place = projectAnchor({ x: -100, y: 120, z: -10 }, cam, box, { edge: true }, insets);
      expect(place?.edge).toBe(true);
      const halfW = 60;
      const tall = 30;
      if (!place) continue;
      fitTag(place, halfW, tall, box, insets);
      // The plate's top edge is below the stack's bottom.
      expect(place.y - tall / 2).toBeGreaterThanOrEqual(stackBottom);
      expect(place.x - halfW).toBeGreaterThanOrEqual(0);
    }
    // No stack measured: the fixed insets.
    expect(insetsFor(1280, 720, ANCHOR_INSETS, 0)).toEqual(ANCHOR_INSETS);
    expect(insetsFor(1280, 720, ANCHOR_INSETS, 60).top).toBe(ANCHOR_INSETS.top);
  });

  it('sets the edge arrow just past the body along its angle', () => {
    expect(arrowReach(0, 90, 15)).toBeCloseTo(96, 6);
    expect(arrowReach(Math.PI / 2, 90, 15)).toBeCloseTo(21, 6);
    expect(arrowReach(Math.PI, 30, 15)).toBeCloseTo(36, 6);
  });
});
