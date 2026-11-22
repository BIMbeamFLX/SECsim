import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import {
  buildRingGeometry,
  createLabelMaterial,
  declutterLabels,
  labelLiftM,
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

  it('reaches no farther than across the bay', () => {
    expect(cfg.pillarGoneM).toBeLessThanOrEqual(2000);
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

describe('buildRingGeometry', () => {
  it('drapes the ring on the ground with a bright middle and dark edges', () => {
    const slope = (x: number, z: number): number => 10 + 0.5 * x + 0.1 * z;
    const geometry = buildRingGeometry([{ x: 100, z: -40 }], slope, 2.5, 0.7, 0.08);
    const positions = geometry.getAttribute('position');
    const colours = geometry.getAttribute('color');
    for (let i = 0; i < positions.count; i += 1) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      expect(positions.getY(i)).toBeCloseTo(slope(x, z) + 0.08, 5);
      const radius = Math.hypot(x - 100, z + 40);
      expect(radius).toBeGreaterThan(2.1);
      expect(radius).toBeLessThan(2.9);
      expect(colours.getX(i)).toBe(Math.abs(radius - 2.5) < 0.01 ? 1 : 0);
    }
    expect(geometry.index?.count).toBe(48 * 2 * 6);
  });
});

describe('name plates', () => {
  it('are hidden by walls and buildings (Felix 2026-11-21)', () => {
    const material = createLabelMaterial(null);
    expect(material.depthTest).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.sizeAttenuation).toBe(false);
    material.dispose();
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
