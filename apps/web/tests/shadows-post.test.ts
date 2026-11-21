import { CustomToneMapping, ShaderChunk, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  bloomThresholdForExposure,
  installSceneToneMapping,
  isSceneToneMappingInstalled,
  POST_TIERS,
  resolvePostSettings,
  TONE_LOOK_POWER,
  uninstallSceneToneMapping,
  warmthGains,
} from '../src/render/post';
import {
  clampLightDirection,
  MIN_LIGHT_ELEVATION_RAD,
  overviewShadowsStale,
  SHADOW_TIERS,
  shadowDistanceScale,
} from '../src/render/shadows';

describe('shadow tiers', () => {
  it('reach at least 250 m on medium and grow with the tier', () => {
    expect(SHADOW_TIERS.medium.distanceM).toBeGreaterThanOrEqual(250);
    expect(SHADOW_TIERS.low.distanceM).toBeLessThan(SHADOW_TIERS.medium.distanceM);
    expect(SHADOW_TIERS.medium.distanceM).toBeLessThan(SHADOW_TIERS.high.distanceM);
    expect(SHADOW_TIERS.low.mapSize).toBeLessThan(SHADOW_TIERS.high.mapSize);
  });
});

describe('shadowDistanceScale', () => {
  it('stays 1 while walking, whatever the view hits', () => {
    expect(shadowDistanceScale(2, 5000, 320)).toBe(1);
    expect(shadowDistanceScale(25, 8000, 320)).toBe(1);
    expect(shadowDistanceScale(Number.NaN, 100, 320)).toBe(1);
  });

  it('grows in fixed steps for elevated cameras and is capped', () => {
    const scale = shadowDistanceScale(400, 1500, 320);
    expect(scale).toBeGreaterThan(1);
    expect(scale * 320).toBeGreaterThanOrEqual(1500 * 1.6);
    const steps = Math.log(scale) / Math.log(1.25);
    expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-9);
    expect(shadowDistanceScale(400, 1510, 320)).toBe(scale);
    expect(shadowDistanceScale(5000, 8000, 320)).toBe(16);
  });

  it('is limited by the height so a glance at the horizon does not blow it up', () => {
    expect(shadowDistanceScale(40, 8000, 320)).toBe(shadowDistanceScale(40, 240, 320));
  });
});

describe('clampLightDirection', () => {
  it('keeps a high light and normalises it', () => {
    const out = clampLightDirection({ x: 0, y: 2, z: 2 }, new Vector3());
    expect(out.length()).toBeCloseTo(1, 9);
    expect(out.y).toBeCloseTo(Math.SQRT1_2, 9);
  });

  it('lifts a low or set light to the minimum elevation, same azimuth', () => {
    const out = clampLightDirection({ x: -0.8, y: -0.2, z: 0.6 }, new Vector3());
    expect(out.length()).toBeCloseTo(1, 9);
    expect(Math.asin(out.y)).toBeCloseTo(MIN_LIGHT_ELEVATION_RAD, 9);
    expect(Math.atan2(out.x, out.z)).toBeCloseTo(Math.atan2(-0.8, 0.6), 9);
    expect(clampLightDirection({ x: 0, y: -1, z: 0 }, new Vector3()).y).toBe(1);
  });
});

describe('post settings', () => {
  it('grades every tier and adds stages with the tier', () => {
    expect(POST_TIERS.low.enabled).toBe(true);
    expect(POST_TIERS.low.bloom).toBeNull();
    expect(POST_TIERS.medium.enabled).toBe(true);
    expect(POST_TIERS.medium.bloom).not.toBeNull();
  });

  it('limits ambient occlusion to near geometry and spends more on high', () => {
    const medium = POST_TIERS.medium.ambientOcclusion;
    const high = POST_TIERS.high.ambientOcclusion;
    expect(POST_TIERS.low.ambientOcclusion).toBeNull();
    expect(medium).not.toBeNull();
    expect(high).not.toBeNull();
    if (!medium || !high) return;
    for (const tier of [medium, high]) {
      expect(tier.rangeM).toBeLessThanOrEqual(100);
      expect(tier.radiusM).toBeLessThanOrEqual(2);
      expect(tier.intensity).toBeLessThanOrEqual(1);
    }
    expect(medium.samples).toBeLessThan(high.samples);
  });

  it('installs the scene tone curve into three and removes it again', () => {
    const before = ShaderChunk.tonemapping_pars_fragment;
    expect(isSceneToneMappingInstalled()).toBe(false);
    expect(installSceneToneMapping()).toBe(CustomToneMapping);
    expect(installSceneToneMapping()).toBe(CustomToneMapping);
    expect(isSceneToneMappingInstalled()).toBe(true);
    const patched = ShaderChunk.tonemapping_pars_fragment;
    expect(patched.match(/vec3 CustomToneMapping\(/g)?.length).toBe(1);
    expect(patched).toContain('agxDefaultContrastApprox( color )');
    expect(patched).toContain(TONE_LOOK_POWER.toFixed(3));
    uninstallSceneToneMapping();
    expect(ShaderChunk.tonemapping_pars_fragment).toBe(before);
    expect(before).toContain('LINEAR_SRGB_TO_LINEAR_REC2020');
    expect(before).toContain('vec3 agxDefaultContrastApprox( vec3 x )');
  });

  it('keeps shadows on for overview shots', () => {
    expect(shadowDistanceScale(650, 3300, SHADOW_TIERS.medium.distanceM)).toBe(16);
  });

  it('redraws a standing overview only when something moved', () => {
    expect(overviewShadowsStale(false, 0, false)).toBe(false);
    expect(overviewShadowsStale(false, 1e-7, false)).toBe(false);
    expect(overviewShadowsStale(true, 0, false)).toBe(true);
    expect(overviewShadowsStale(false, 0, true)).toBe(true);
    expect(overviewShadowsStale(false, 1e-4, false)).toBe(true);
  });

  it('resolves tier names and passes explicit settings through', () => {
    expect(resolvePostSettings('medium')).toBe(POST_TIERS.medium);
    const custom = { ...POST_TIERS.high, bloom: null };
    expect(resolvePostSettings(custom)).toBe(custom);
  });

  it('keeps the grade subtle', () => {
    for (const tier of Object.values(POST_TIERS)) {
      expect(Math.abs(tier.grade.warmth)).toBeLessThanOrEqual(0.06);
      expect(tier.grade.saturation).toBeLessThanOrEqual(1.1);
      expect(tier.grade.vignette).toBeLessThanOrEqual(0.2);
      if (tier.bloom) expect(tier.bloom.strength).toBeLessThanOrEqual(0.3);
    }
  });

  it('warms by raising red and lowering blue, clamped', () => {
    expect(warmthGains(0)).toEqual([1, 1, 1]);
    const [r, g, b] = warmthGains(0.04);
    expect(r).toBeGreaterThan(1);
    expect(g).toBe(1);
    expect(b).toBeLessThan(1);
    expect(warmthGains(9)).toEqual([1.5, 1, 0.5]);
  });

  it('scales the bloom threshold against the exposure', () => {
    expect(bloomThresholdForExposure(1.2, 0.5)).toBeCloseTo(2.4, 9);
    expect(Number.isFinite(bloomThresholdForExposure(1.2, 0))).toBe(true);
  });
});
