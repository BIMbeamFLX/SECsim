import { describe, expect, it, vi } from 'vitest';
import { CustomBlending, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, Scene } from 'three';
import type { WorldContext } from '../src/world/context';
import { CONFIG } from '../src/config';
import { createBeamMaterial, createBeamMesh, metresPerPixel } from '../src/render/beam';
import {
  createMarkersLayer,
  createLabelMaterial,
  declutterLabels,
  labelLiftM,
  labelOnScreen,
  labelScale,
  buildPillarGeometry,
  pillarFade,
  pillarStrength,
  pillarWidth,
} from '../src/world/layers/markers';

describe('pillarStrength', () => {
  const cfg = CONFIG.markers;

  it('is full in the middle range and gone up close and far away', () => {
    expect(pillarStrength(0, cfg)).toBe(0);
    expect(pillarStrength(cfg.pillarShowM, cfg)).toBe(1);
    expect(pillarStrength(cfg.pillarFarM, cfg)).toBe(1);
    expect(pillarStrength(cfg.pillarGoneM, cfg)).toBe(0);
    expect(pillarStrength(5000, cfg)).toBe(0);
  });

  it('falls without a step between far and gone', () => {
    let last = 1;
    for (let d = cfg.pillarFarM; d <= cfg.pillarGoneM; d += 10) {
      const s = pillarStrength(d, cfg);
      expect(s).toBeLessThanOrEqual(last);
      expect(last - s).toBeLessThan(0.05);
      last = s;
    }
  });

  it('keeps passive entrance lights below an ordinary roof and out of the bay panorama', () => {
    expect(cfg.pillarHeightM).toBeLessThan(5);
    expect(pillarStrength(450, cfg)).toBe(0);
    expect(cfg.pillarFarM).toBeGreaterThan(cfg.pillarShowM);
  });
});

describe('pillarWidth', () => {
  const px = 0.001;

  it('keeps its width in metres while it is wide enough on screen', () => {
    expect(pillarWidth(100, 1.6, px, 4)).toEqual({ halfWidth: 1.6, alpha: 1 });
  });

  it('keeps the minimum width on screen far away and fades instead', () => {
    const far = pillarWidth(1500, 1.6, px, 4);
    expect(far.halfWidth).toBeCloseTo(3);
    expect(far.alpha).toBeCloseTo(1.6 / 3);
    expect(far.halfWidth * far.alpha).toBeCloseTo(1.6);
  });
});

describe('buildPillarGeometry', () => {
  it('builds one ribbon quad per base, standing on the base', () => {
    const geometry = buildPillarGeometry([
      { x: 1, y: 2, z: 3 },
      { x: -4, y: 5, z: 6 },
    ]);
    expect(geometry.getAttribute('position').count).toBe(8);
    expect(geometry.getIndex()?.count).toBe(12);
    expect(geometry.getAttribute('position').getY(4)).toBe(5);
    const corner = geometry.getAttribute('aCorner');
    const heights = Array.from({ length: 4 }, (_, k) => corner.getY(k));
    expect(heights).toEqual([0, 0, 1, 1]);
    expect(geometry.getAttribute('aStrength').getX(7)).toBe(1);
  });
});

describe('pillarFade', () => {
  const { pillarHideM, pillarShowM, spawnOffsetM } = { ...CONFIG.markers, ...CONFIG.player };

  it('hides the pillar around the arrival point', () => {
    const behind = spawnOffsetM + CONFIG.camera.distanceInitialM;
    expect(pillarFade(behind, pillarHideM, pillarShowM)).toBe(0);
    expect(pillarFade(0, pillarHideM, pillarShowM)).toBe(0);
  });

  it('rises smoothly to full strength', () => {
    const mid = pillarFade((pillarHideM + pillarShowM) / 2, pillarHideM, pillarShowM);
    expect(mid).toBeCloseTo(0.5);
    expect(pillarFade(pillarShowM, pillarHideM, pillarShowM)).toBe(1);
    let last = 0;
    for (let d = pillarHideM; d <= pillarShowM; d += 1) {
      const fade = pillarFade(d, pillarHideM, pillarShowM);
      expect(fade).toBeGreaterThanOrEqual(last);
      last = fade;
    }
  });
});

describe('declutterLabels', () => {
  const plate = (x: number, y: number, distance: number) => ({
    x,
    y,
    halfWidth: 0.2,
    halfHeight: 0.05,
    distance,
  });

  it('keeps the nearer of two overlapping plates', () => {
    expect(declutterLabels([plate(0, 0, 900), plate(0.1, 0.02, 300)])).toEqual([false, true]);
  });

  it('keeps plates that do not overlap and drops plates behind the camera', () => {
    expect(declutterLabels([plate(-0.5, 0, 900), plate(0.5, 0, 300), null])).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('respects the gap between plates', () => {
    const rects = [plate(0, 0, 1), plate(0, 0.105, 2)];
    expect(declutterLabels(rects)).toEqual([true, true]);
    expect(declutterLabels(rects, 0.01)).toEqual([true, false]);
  });
});

it('shows passive places with a pillar and a label, leaving ground rings to active goals', async () => {
  const scene = new Scene();
  const layer = createMarkersLayer();
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => ({
        measureText: () => ({ width: 80 }),
        beginPath() {},
        roundRect() {},
        fill() {},
        fillRect() {},
        fillText() {},
      }),
    }),
  });
  try {
    await layer.init({
      scene,
      heightAt: () => 0,
      data: {
        locations: [{ nr: 6, name: 'Market', x: 0, z: 0 }],
        buildings: [],
        features: { trees: [] },
      },
    } as unknown as WorldContext);
    const markers = scene.getObjectByName('markers');
    expect(markers?.getObjectByName('marker-label-6')).toBeDefined();
    expect(markers?.children.map((child) => child.name).sort()).toEqual([
      'marker-labels',
      'marker-pillars',
    ]);
  } finally {
    layer.dispose();
    vi.unstubAllGlobals();
  }
  expect(scene.children).toHaveLength(0);
});

describe('name plates', () => {
  it('are hidden by walls and buildings (Felix 2026-11-21)', () => {
    const material = createLabelMaterial(null);
    expect(material.depthTest).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.sizeAttenuation).toBe(false);
    material.dispose();
  });

  it('test their line of sight only while they reach into the frame', () => {
    const rect = { x: 0, y: 0, halfWidth: 0.1, halfHeight: 0.03, distance: 100 };
    expect(labelOnScreen(rect)).toBe(true);
    expect(labelOnScreen({ ...rect, x: 1.05 })).toBe(true);
    expect(labelOnScreen({ ...rect, x: 1.2 })).toBe(false);
    expect(labelOnScreen({ ...rect, y: -1.1 })).toBe(false);
    expect(labelOnScreen(null)).toBe(false);
  });

  it('are larger near and smaller far, never growing with distance', () => {
    expect(labelScale(20)).toBeCloseTo(labelScale(150), 9);
    expect(labelScale(5000)).toBeCloseTo(labelScale(2500), 9);
    expect(labelScale(20)).toBeGreaterThan(1);
    expect(labelScale(5000)).toBeLessThan(0.8);
    expect(labelScale(5000)).toBeGreaterThan(0.6);
    let last = labelScale(1);
    for (let d = 10; d <= 4000; d += 10) {
      const scale = labelScale(d);
      expect(scale).toBeLessThanOrEqual(last + 1e-12);
      last = scale;
    }
  });

  it('rise clear of the roof at their own axis, not of buildings further away', () => {
    const flat = (): number => 20;
    const square = (cx: number, cz: number, half: number): [number, number][] => [
      [cx - half, cz - half],
      [cx + half, cz - half],
      [cx + half, cz + half],
      [cx - half, cz + half],
    ];
    const axis = { x: 0, z: 0 };
    expect(labelLiftM(axis, [], flat, 16)).toBe(16);
    const tower = { ring: square(5, 0, 4), height_m: 30 };
    expect(labelLiftM(axis, [tower], flat, 16, 14, 4)).toBe(34);
    const far = { ring: square(60, 0, 4), height_m: 50 };
    expect(labelLiftM(axis, [far], flat, 16, 14, 4)).toBe(16);
    const low = { ring: square(0, 0, 4), height_m: 8 };
    expect(labelLiftM(axis, [low], flat, 16, 14, 4)).toBe(16);
  });

  it('measure roofs from the lowest ground under the building', () => {
    const slope = (x: number): number => 100 + x;
    const ring: [number, number][] = [
      [-5, -5],
      [5, -5],
      [5, 5],
      [-5, 5],
    ];
    expect(labelLiftM({ x: 0, z: 0 }, [{ ring, height_m: 25 }], slope, 10, 14, 4)).toBe(24);
  });
});

describe('light beam', () => {
  it('is depth-tested, premultiplied and never writes NaN at its top', () => {
    const material = createBeamMaterial();
    expect(material.depthTest).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.blending).toBe(CustomBlending);
    expect(material.blendSrc).toBe(OneFactor);
    expect(material.blendDst).toBe(OneMinusSrcAlphaFactor);
    // pow() and sqrt() of a negative remaining height are NaN, which drew black specks.
    expect(material.fragmentShader).toMatch(/up = clamp\(1\.0 - vCorner\.y, 0\.0, 1\.0\)/);
    expect(material.fragmentShader).not.toMatch(/sqrt\(up\)/);
  });

  it('stands its ribbons on the bases and keeps a warm orange core', () => {
    const mesh = createBeamMesh([{ x: 3, y: 4, z: 5 }], { heightM: 80 });
    expect(mesh.material.uniforms.uHeight.value).toBe(80);
    const colour = mesh.material.uniforms.uCoreColour.value;
    expect(colour.r).toBeGreaterThan(colour.g);
    expect(colour.g).toBeGreaterThan(colour.b);
    expect(Array.from(mesh.geometry.getAttribute('position').array.slice(0, 3))).toEqual([3, 4, 5]);
  });

  it('measures one pixel per metre of distance from the field of view', () => {
    const camera = new PerspectiveCamera(60, 1, 0.1, 100);
    expect(metresPerPixel(camera, 1000)).toBeCloseTo((2 * Math.tan(Math.PI / 6)) / 1000, 9);
  });
});
