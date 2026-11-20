import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import {
  celestialPole,
  DEFAULT_SKY_DATE,
  equationOfTimeMinutes,
  moonIllumination,
  moonPhase,
  moonState,
  siderealAngle,
  solarDeclinationDeg,
  solarHoursFromClock,
  sunDirectionAt,
} from '../src/world/layers/sky/astro';
import {
  buildSkyLut,
  lutElevation,
  lutRow,
  miePhase,
  rayleighPhase,
  sampleSky,
  scatterAlongRay,
  SKY_LUT_HEIGHT,
  SKY_LUT_WIDTH,
  skyIrradiance,
  sunTransmittance,
} from '../src/world/layers/sky/atmosphere';
import {
  fogAmount,
  installAerialPerspective,
  isAerialPerspectiveInstalled,
  uninstallAerialPerspective,
  visibilityM,
} from '../src/world/layers/sky/fog';

const DEG = Math.PI / 180;
const PARAMS = { haze: 0.3, viewerHeightKm: 0.05 };

describe('astro', () => {
  it('gives the solstice and equinox declinations', () => {
    expect(solarDeclinationDeg(172)).toBeCloseTo(23.44, 1);
    expect(solarDeclinationDeg(355)).toBeCloseTo(-23.44, 1);
    expect(Math.abs(solarDeclinationDeg(81))).toBeLessThan(0.5);
    expect(solarDeclinationDeg(148)).toBeGreaterThan(20);
  });

  it('keeps the equation of time within its known range', () => {
    for (let day = 1; day <= 365; day += 7) {
      expect(Math.abs(equationOfTimeMinutes(day))).toBeLessThan(17.5);
    }
    expect(equationOfTimeMinutes(307)).toBeGreaterThan(15);
  });

  it('puts solar noon in Funchal near 14:05 on the summer clock', () => {
    expect(solarHoursFromClock(14.08, DEFAULT_SKY_DATE)).toBeCloseTo(12, 1);
    const solar = solarHoursFromClock(16.5, DEFAULT_SKY_DATE);
    expect(solar).toBeGreaterThan(14.3);
    expect(solar).toBeLessThan(14.55);
  });

  it('has the sun high in the south at noon and below the horizon at midnight', () => {
    const noon = sunDirectionAt(12, DEFAULT_SKY_DATE);
    expect(Math.asin(noon.y) / DEG).toBeCloseTo(90 - 32.65 + solarDeclinationDeg(148), 1);
    expect(noon.z).toBeGreaterThan(0);
    expect(Math.abs(noon.x)).toBeLessThan(1e-9);
    expect(sunDirectionAt(0, DEFAULT_SKY_DATE).y).toBeLessThan(0);
    expect(sunDirectionAt(17, DEFAULT_SKY_DATE).x).toBeLessThan(0);
  });

  it('cycles the moon phase with the synodic month', () => {
    expect(moonPhase(19)).toBeLessThan(0.02);
    expect(moonPhase(19 + 14.77)).toBeCloseTo(0.5, 1);
    expect(moonIllumination(0)).toBeCloseTo(0, 6);
    expect(moonIllumination(0.5)).toBeCloseTo(1, 6);
    expect(moonIllumination(0.25)).toBeCloseTo(0.5, 6);
  });

  it('places the default moon high in the evening sky, away from the sun', () => {
    const moon = moonState(21.5, DEFAULT_SKY_DATE);
    const length = Math.hypot(moon.direction.x, moon.direction.y, moon.direction.z);
    expect(length).toBeCloseTo(1, 6);
    expect(moon.direction.y).toBeGreaterThan(0.3);
    expect(moon.illumination).toBeGreaterThan(0.7);
    const sun = sunDirectionAt(21.5, DEFAULT_SKY_DATE);
    const cos = sun.x * moon.direction.x + sun.y * moon.direction.y + sun.z * moon.direction.z;
    expect(Math.acos(cos) / DEG).toBeGreaterThan(110);
  });

  it('rotates the stars once per sidereal day around the pole', () => {
    const a = siderealAngle(0, 100);
    const b = siderealAngle(23.9345, 100);
    const turn = 2 * Math.PI;
    const delta = (((b - a) % turn) + turn) % turn;
    expect(Math.min(delta, turn - delta)).toBeLessThan(0.001);
    const pole = celestialPole(32.65);
    expect(Math.asin(pole.y) / DEG).toBeCloseTo(32.65, 6);
    expect(pole.z).toBeLessThan(0);
  });
});

describe('atmosphere', () => {
  it('lets most light through at noon and reddens it at sunset', () => {
    const noon = sunTransmittance(70 * DEG, PARAMS);
    expect(noon[0]).toBeGreaterThan(0.8);
    expect(noon[2]).toBeGreaterThan(0.55);
    const low = sunTransmittance(1 * DEG, PARAMS);
    expect(low[0]).toBeGreaterThan(low[1]);
    expect(low[1]).toBeGreaterThan(low[2] * 2);
    expect(low[0]).toBeLessThan(noon[0] * 0.5);
  });

  it('blocks the sun below the horizon', () => {
    const through = sunTransmittance(-3 * DEG, PARAMS);
    expect(Math.max(...through)).toBe(0);
  });

  it('makes the zenith blue and the horizon brighter by day', () => {
    const lut = buildSkyLut(50 * DEG, PARAMS);
    const zenith = sampleSky(lut, 85 * DEG, Math.PI / 2);
    const horizon = sampleSky(lut, 2 * DEG, Math.PI / 2);
    expect(zenith[2]).toBeGreaterThan(zenith[0] * 2);
    expect(horizon[1]).toBeGreaterThan(zenith[1] * 1.5);
    for (const value of [...zenith, ...horizon]) expect(Number.isFinite(value)).toBe(true);
  });

  it('glows warm towards a low sun and stays lit in early twilight', () => {
    const lut = buildSkyLut(1 * DEG, PARAMS);
    const towards = sampleSky(lut, 3 * DEG, 0.05);
    const away = sampleSky(lut, 3 * DEG, Math.PI - 0.05);
    expect(towards[0]).toBeGreaterThan(away[0] * 3);
    expect(towards[0]).toBeGreaterThan(towards[2]);
    const dusk = buildSkyLut(-4 * DEG, PARAMS);
    const glow = sampleSky(dusk, 5 * DEG, 0.1);
    expect(glow[0]).toBeGreaterThan(0);
    const night = buildSkyLut(-25 * DEG, PARAMS);
    expect(Math.max(...sampleSky(night, 30 * DEG, 0.1))).toBeLessThan(1e-6);
  });

  it('keeps sky irradiance well below the direct sun', () => {
    const irradiance = skyIrradiance(buildSkyLut(50 * DEG, PARAMS));
    expect(irradiance[2]).toBeGreaterThan(irradiance[0]);
    expect(irradiance[1]).toBeGreaterThan(0.02);
    expect(irradiance[1]).toBeLessThan(0.3);
  });

  it('has the table size the shader expects and an invertible row mapping', () => {
    const lut = buildSkyLut(30 * DEG, PARAMS);
    expect(lut.rayleigh.length).toBe(SKY_LUT_WIDTH * SKY_LUT_HEIGHT * 3);
    expect(lut.mie.length).toBe(SKY_LUT_WIDTH * SKY_LUT_HEIGHT * 3);
    for (const v of [0, 0.2, 0.5, 0.9, 1]) expect(lutRow(lutElevation(v))).toBeCloseTo(v, 9);
  });

  it('scatters more aerosol light with more haze', () => {
    const clear = scatterAlongRay(5 * DEG, 1, 40 * DEG, { haze: 0, viewerHeightKm: 0.05 });
    const hazy = scatterAlongRay(5 * DEG, 1, 40 * DEG, { haze: 0.8, viewerHeightKm: 0.05 });
    expect(hazy[1][0]).toBeGreaterThan(clear[1][0] * 1.5);
  });

  it('normalises the phase functions over the sphere', () => {
    let rayleigh = 0;
    let mie = 0;
    const steps = 20000;
    for (let i = 0; i < steps; i += 1) {
      const cos = -1 + (2 * (i + 0.5)) / steps;
      rayleigh += rayleighPhase(cos) * (2 / steps) * 2 * Math.PI;
      mie += miePhase(cos) * (2 / steps) * 2 * Math.PI;
    }
    expect(rayleigh).toBeCloseTo(1, 3);
    expect(mie).toBeCloseTo(1, 2);
  });
});

describe('aerial perspective', () => {
  it('leaves the town clear and veils distant mountains, blue first', () => {
    const far = visibilityM(0.3);
    const near = fogAmount(800, 30, 20, far);
    const mountains = fogAmount(6000, 30, 800, far);
    expect(near[1]).toBeLessThan(0.12);
    expect(mountains[1]).toBeGreaterThan(0.22);
    expect(mountains[1]).toBeLessThan(0.75);
    expect(mountains[2]).toBeGreaterThan(mountains[0]);
  });

  it('thins out with height and thickens with haze', () => {
    const far = visibilityM(0.3);
    expect(fogAmount(3000, 1500, 0, far)[1]).toBeLessThan(fogAmount(3000, 0, 0, far)[1]);
    expect(visibilityM(0.8)).toBeLessThan(visibilityM(0.1));
    expect(fogAmount(far, 0, 0, far)[1]).toBeCloseTo(1 - Math.exp(-3), 6);
  });

  it('installs and removes its shader chunks without leaving traces', () => {
    const before = {
      fragment: ShaderChunk.fog_fragment,
      vertex: ShaderChunk.fog_vertex,
      lights: ShaderChunk.lights_pars_begin,
    };
    expect(isAerialPerspectiveInstalled()).toBe(false);
    installAerialPerspective();
    installAerialPerspective();
    expect(isAerialPerspectiveInstalled()).toBe(true);
    expect(ShaderChunk.fog_fragment).toContain('vSecFogRay');
    expect(ShaderChunk.fog_vertex).toContain('vSecFogRay');
    expect(ShaderChunk.fog_pars_fragment).toContain('uniform vec3 fogColor');
    expect(ShaderChunk.lights_pars_begin).toContain('#define SEC_LIGHTS_DECLARED');
    uninstallAerialPerspective();
    expect(ShaderChunk.fog_fragment).toBe(before.fragment);
    expect(ShaderChunk.fog_vertex).toBe(before.vertex);
    expect(ShaderChunk.lights_pars_begin).toBe(before.lights);
  });

  it('relies on shader names that this three version still declares', () => {
    expect(ShaderChunk.lights_pars_begin).toContain('uniform SunLight sunLights[ NUM_SUN_LIGHTS ]');
    expect(ShaderChunk.tonemapping_pars_fragment).toContain('toneMappingExposure');
  });
});
