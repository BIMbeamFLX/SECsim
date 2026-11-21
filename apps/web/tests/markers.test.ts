import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { buildRingGeometry, declutterLabels, pillarFade } from '../src/world/layers/markers';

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
