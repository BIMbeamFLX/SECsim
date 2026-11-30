/** Budget of the mesh view: draw calls and GPU uploads, without a GPU (no canvas in node). */
import { InstancedMesh, Scene } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createMeshView, type MeshView } from '../src/mesh/view';

describe('mesh view budget', () => {
  let scene: Scene;
  let view: MeshView;
  let boxes: InstancedMesh;

  beforeAll(() => {
    // A canvas without a 2D context: the view still builds, signs just stay blank.
    (globalThis as { document?: unknown }).document ??= {
      createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    };
    scene = new Scene();
    view = createMeshView(scene);
    boxes = scene.getObjectByName('mesh-boxes') as InstancedMesh;
  });

  it('a hidden carried antenna touches no buffer, frame after frame', () => {
    const before = boxes.instanceMatrix.version;
    for (let i = 0; i < 100; i += 1) view.setCarried(null);
    expect(boxes.instanceMatrix.version).toBe(before);
  });

  it('a carried antenna uploads its own two slots only', () => {
    const matrix = boxes.instanceMatrix;
    // What the renderer does after an upload.
    matrix.clearUpdateRanges();
    matrix.onUploadCallback();
    view.setCarried({ x: 1, y: 2, z: 3 }, 0, 0.1);
    view.setCarried({ x: 1.1, y: 2, z: 3 }, 0, 0.2);
    expect(matrix.updateRanges).toEqual([{ start: 0, count: 32 }]);
    const after = matrix.version;
    view.setCarried(null);
    expect(matrix.version).toBe(after + 1);
    view.setCarried(null);
    expect(matrix.version).toBe(after + 1);
  });

  it('clearing an empty preview touches no box buffer', () => {
    view.setPreview(null, []);
    const before = boxes.instanceMatrix.version;
    for (let i = 0; i < 10; i += 1) view.setPreview(null, []);
    expect(boxes.instanceMatrix.version).toBe(before);
  });

  it('draws all why-not signs in one call', () => {
    const idle = view.stats().drawables;
    const at = { x: 0, y: 0, z: 0 };
    view.setSigns([
      { at, text: 'That hill.', kind: 'hill' },
      { at: { ...at, x: 5 }, text: 'That roof.', kind: 'roof' },
      { at: { ...at, x: 9 }, text: 'Too far.', kind: 'far' },
      { at: { ...at, x: 13 }, text: 'On air!', kind: 'note' },
    ]);
    expect(view.stats().drawables).toBe(idle + 1);
    view.setSigns([]);
    expect(view.stats().drawables).toBe(idle);
  });

  it('draws no glow for a node marked glow: false (held gateway, repair round 1)', () => {
    const glow = scene.getObjectByName('mesh-glow') as InstancedMesh;
    const tip = { x: 0, y: 13, z: 0 };
    const held = { tip, baseY: 0, flipped: false, onPerch: true, glow: false } as const;
    view.setNodes([{ ...held, status: 'gateway' }]);
    expect(glow.count).toBe(0);
    view.setNodes([{ tip, baseY: 0, status: 'gateway', flipped: false, onPerch: true }]);
    expect(glow.count).toBe(2);
    view.setNodes([]);
  });

  it('never adds more than six draw calls', () => {
    const tip = { x: 0, y: 10, z: 0 };
    view.setNodes([{ tip, baseY: 0, status: 'onAir', flipped: false, onPerch: true }]);
    view.setStrings([{ from: tip, to: { x: 100, y: 10, z: 0 }, state: 'good' }]);
    view.ring(tip, 10, 1);
    view.setSigns([{ at: tip, text: 'On air!', kind: 'note' }]);
    view.flash([{ from: tip, to: { x: 100, y: 10, z: 0 }, state: 'good' }], 3);
    expect(view.stats().drawables).toBe(6);
    // Aiming again ends the flash, so the preview takes its place.
    view.setPreview({ tip, baseY: 0, foot: null, empty: false }, [{ from: tip, to: { x: 50, y: 10, z: 0 }, state: 'shaky' }]);
    expect(view.stats().drawables).toBe(6);
    // So does the broken string of a newer plant that failed.
    view.setPreview(null, []);
    view.flash([{ from: tip, to: { x: 100, y: 10, z: 0 }, state: 'good' }], 3);
    view.setPreview(null, [{ from: tip, to: { x: 30, y: 10, z: 0 }, state: 'none' }]);
    expect(view.stats().drawables).toBe(6);
    // And a newer working plant's flash clears an older broken string.
    view.flash([{ from: tip, to: { x: 100, y: 10, z: 0 }, state: 'good' }], 3);
    expect(view.stats().drawables).toBe(6);
    expect(view.stats().preview).toBe(0);
  });
});
