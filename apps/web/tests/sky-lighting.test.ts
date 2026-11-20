import { describe, expect, it } from 'vitest';
import {
  buildSkyLut,
  type Rgb,
  skyIrradiance,
  sunTransmittance,
} from '../src/world/layers/sky/atmosphere';
import { isRadianceFile, prepareSkyHdri } from '../src/world/layers/sky/hdri';
import {
  adaptExposure,
  blueHour,
  exposureFactor,
  groundLight,
  HDRI_SHARE,
  hdriWeights,
  lampsOn,
  luminance,
  MAX_EXPOSURE_FACTOR,
  meteredIlluminance,
  REFERENCE_ILLUMINANCE,
  shadowStops,
  SKY_GAIN,
  SUN_IRRADIANCE,
  twilightGain,
  whiten,
} from '../src/world/layers/sky/lighting';

const DEG = Math.PI / 180;
const PARAMS = { haze: 0.35, viewerHeightKm: 0.05 };

/** Key and model sky for a sun elevation, as the sky layer derives them. */
function dayLight(elevationDeg: number): { sun: Rgb; sky: Rgb } {
  const elevation = elevationDeg * DEG;
  const through = sunTransmittance(elevation, PARAMS);
  const irradiance = skyIrradiance(buildSkyLut(elevation, PARAMS));
  const gain = SUN_IRRADIANCE * SKY_GAIN * twilightGain(elevation);
  return {
    sun: [through[0] * SUN_IRRADIANCE, through[1] * SUN_IRRADIANCE, through[2] * SUN_IRRADIANCE],
    sky: [irradiance[0] * gain, irradiance[1] * gain, irradiance[2] * gain],
  };
}

describe('fill light', () => {
  it('keeps shade 2.5 to 3.5 stops below sunlit ground on a clear day', () => {
    for (const elevationDeg of [40, 50, 62, 75]) {
      const { sun, sky } = dayLight(elevationDeg);
      const stops = shadowStops(groundLight(sun, elevationDeg * DEG, sky));
      expect(stops).toBeGreaterThanOrEqual(2.5);
      expect(stops).toBeLessThanOrEqual(3.5);
    }
  });

  it('is cooler than the sun but far less blue than the bare sky model', () => {
    const { sun, sky } = dayLight(60);
    const light = groundLight(sun, 60 * DEG, sky);
    const fill: Rgb = [
      light.sky[0] + light.bounce[0],
      light.sky[1] + light.bounce[1],
      light.sky[2] + light.bounce[2],
    ];
    expect(fill[2] / fill[0]).toBeGreaterThan(1.1);
    expect(fill[2] / fill[0]).toBeLessThan(0.7 * (sky[2] / sky[0]));
    expect(light.bounce[0]).toBeGreaterThan(light.bounce[2]);
  });

  it('whitens without changing the luminance', () => {
    const colour: Rgb = [0.2, 0.5, 1.4];
    expect(luminance(whiten(colour, 0.4))).toBeCloseTo(luminance(colour), 9);
    expect(whiten(colour, 1)[0]).toBeCloseTo(whiten(colour, 1)[2], 9);
  });

  it('has no key light from below the horizon', () => {
    const light = groundLight([3, 3, 3], -0.2, [0.1, 0.1, 0.1]);
    expect(luminance(light.key)).toBe(0);
    expect(shadowStops(light)).toBeCloseTo(0, 9);
  });
});

describe('exposure', () => {
  it('is neutral at noon, opens as the light falls and stops at the night level', () => {
    expect(exposureFactor(REFERENCE_ILLUMINANCE)).toBe(1);
    expect(exposureFactor(REFERENCE_ILLUMINANCE * 2)).toBe(1);
    let last = 1;
    for (const illuminance of [4, 2, 1, 0.5, 0.2, 0.05]) {
      const factor = exposureFactor(illuminance);
      expect(factor).toBeGreaterThanOrEqual(last);
      last = factor;
    }
    expect(exposureFactor(0)).toBe(MAX_EXPOSURE_FACTOR);
  });

  it('does not cancel the dusk: the picture still gets darker', () => {
    const dusk = 0.5;
    expect(dusk * exposureFactor(dusk)).toBeLessThan(REFERENCE_ILLUMINANCE);
  });

  it('opens up through sunset instead of waiting for the night', () => {
    const { sun, sky } = dayLight(1);
    const light = groundLight(sun, 1 * DEG, sky);
    const fill = luminance(light.sky) + luminance(light.bounce);
    const metered = meteredIlluminance(luminance(sun), 1 * DEG, fill);
    expect(exposureFactor(metered)).toBeGreaterThan(1.8);
  });

  it('meters a low sun by the walls it lights, not by the ground alone', () => {
    expect(meteredIlluminance(4, 5 * DEG, 0.5)).toBeGreaterThan(2.5);
    expect(meteredIlluminance(4, 70 * DEG, 0.5)).toBeCloseTo(4 * Math.sin(70 * DEG) + 0.5, 9);
    expect(meteredIlluminance(4, -0.1, 0.5)).toBe(0.5);
  });

  it('adapts gradually and snaps after a jump in time', () => {
    const step = adaptExposure(1, 4, 0.016);
    expect(step).toBeGreaterThan(1);
    expect(step).toBeLessThan(1.1);
    let value = 1;
    for (let i = 0; i < 600; i += 1) value = adaptExposure(value, 4, 0.016);
    expect(value).toBeCloseTo(4, 2);
    expect(adaptExposure(0, 2.5, 0.016)).toBe(2.5);
    expect(adaptExposure(1, 2.5, 5)).toBe(2.5);
    expect(adaptExposure(1, 2.5, 0)).toBe(2.5);
  });
});

describe('photographed skies', () => {
  it('hands over from the golden hour sky to the day sky and fades out at night', () => {
    const noon = hdriWeights(65 * DEG);
    expect(noon.day).toBeCloseTo(HDRI_SHARE, 6);
    expect(noon.golden).toBeCloseTo(0, 6);
    const low = hdriWeights(4 * DEG);
    expect(low.golden).toBeCloseTo(HDRI_SHARE, 6);
    expect(low.day).toBe(0);
    const between = hdriWeights(15 * DEG);
    expect(between.day).toBeGreaterThan(0);
    expect(between.golden).toBeGreaterThan(0);
    expect(between.day + between.golden).toBeCloseTo(HDRI_SHARE, 6);
    const night = hdriWeights(-10 * DEG);
    expect(night.day + night.golden).toBe(0);
  });

  it('switches the town lamps on as the daylight goes', () => {
    expect(lampsOn(1)).toBe(0);
    expect(lampsOn(0.58)).toBeCloseTo(0, 9);
    expect(lampsOn(0.33)).toBeCloseTo(0.5, 9);
    expect(lampsOn(0)).toBe(1);
  });

  it('brightens the twilight sky only', () => {
    expect(twilightGain(0.3)).toBe(1);
    expect(twilightGain(3 * DEG)).toBeCloseTo(1, 6);
    expect(twilightGain(0)).toBeCloseTo(2 ** 0.6, 6);
    expect(twilightGain(-4 * DEG)).toBeGreaterThan(4);
    expect(twilightGain(-20 * DEG)).toBe(6);
  });

  it('has its blue hour after sunset and none by day or at night', () => {
    expect(blueHour(10 * DEG)).toBe(0);
    expect(blueHour(-4 * DEG)).toBeGreaterThan(0.9);
    expect(blueHour(-12 * DEG)).toBe(0);
    expect(blueHour(-1 * DEG)).toBeGreaterThan(blueHour(1 * DEG));
  });

  /** Uniform sky of radiance 1 with one very bright pixel as the sun. */
  function panorama(width: number, height: number): Float32Array {
    const data = new Float32Array(width * height * 4).fill(1);
    const sunRow = Math.floor(height / 4);
    const sunColumn = Math.floor((width * 3) / 4);
    for (let c = 0; c < 3; c += 1) data[(sunRow * width + sunColumn) * 4 + c] = 50000;
    return data;
  }

  it('finds the sun, cuts it out and measures the remaining sky', () => {
    const table = prepareSkyHdri(panorama(256, 128), 256, 128, 4, 64);
    expect(table).not.toBeNull();
    if (!table) return;
    expect(table.width).toBe(64);
    expect(table.height).toBe(16);
    expect(table.sunAzimuth).toBeCloseTo(Math.PI / 2, 1);
    expect(table.sunElevation).toBeCloseTo(Math.PI / 4, 1);
    expect(luminance(table.irradiance)).toBeGreaterThan(Math.PI * 0.99);
    expect(luminance(table.irradiance)).toBeLessThan(Math.PI * 1.05);
    expect(Math.max(...table.data)).toBeLessThan(2);
  });

  it('reads the upper half only, horizon row first', () => {
    const width = 16;
    const height = 8;
    const data = new Float32Array(width * height * 3);
    for (let row = 0; row < height; row += 1) {
      data.fill(row + 1, row * width * 3, (row + 1) * width * 3);
    }
    const table = prepareSkyHdri(data, width, height, 3, 16);
    expect(table?.height).toBe(4);
    expect(table?.data[0]).toBe(4);
    expect(table?.data[(3 * 16 + 5) * 4]).toBe(1);
    expect(table?.data[3]).toBe(1);
  });

  it('rejects unusable input', () => {
    expect(prepareSkyHdri(new Float32Array(10), 64, 32, 4, 32)).toBeNull();
    expect(prepareSkyHdri(new Float32Array(64 * 32 * 4), 64, 32, 4, 32)).toBeNull();
    const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
    expect(isRadianceFile(bytes('#?RADIANCE\nFORMAT=32-bit_rle_rgbe'))).toBe(true);
    expect(isRadianceFile(bytes('<!doctype html><html></html>'))).toBe(false);
  });
});
