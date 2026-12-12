import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { DEFAULT_SKY_DATE, moonState } from '../src/world/layers/sky/astro';
import {
  buildSkyLut,
  type Rgb,
  skyIrradiance,
  sunTransmittance,
} from '../src/world/layers/sky/atmosphere';
import { isRadianceFile, prepareSkyHdri } from '../src/world/layers/sky/hdri';
import {
  adaptExposure,
  BLUE_HOUR_ZENITH,
  blueHour,
  cloudAfterglow,
  exposureFactor,
  groundLight,
  GUIDE_FADE_END_M,
  GUIDE_FADE_START_M,
  GUIDE_SCREEN,
  guideLight,
  HDRI_SHARE,
  hdriWeights,
  lampsOn,
  luminance,
  MAX_EXPOSURE_FACTOR,
  MOON_IRRADIANCE,
  MOON_STEADY_SINE,
  moonKeyIntensity,
  nightBrightness,
  NIGHT_ZENITH,
  REFERENCE_FILL,
  sceneLight,
  type SceneLight,
  shadowStops,
  SKY_GAIN,
  SUN_IRRADIANCE,
  TOWN_LIGHT,
  twilightGain,
  whiten,
} from '../src/world/layers/sky/lighting';
import { sunDirection } from '../src/world/sun';

const DEG = Math.PI / 180;
const PARAMS = { haze: 0.35, viewerHeightKm: 0.05 };

function smooth(edge0: number, edge1: number, x: number): number {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * Light balance at a solar time, derived like the app (daylight in game.ts) and the sky
 * layer (sky irradiance, moon as key at night) do it, for the default date in Funchal.
 */
function lightAt(hours: number): SceneLight {
  const sun = sunDirection(hours, DEFAULT_SKY_DATE.latitudeDeg, CONFIG.time.declinationDeg);
  const elevation = Math.asin(sun.y);
  const params = { haze: CONFIG.weather.haze, viewerHeightKm: 0.05 };
  const through = sunTransmittance(elevation, params);
  const strongest = Math.max(...through);
  const gain = SUN_IRRADIANCE * SKY_GAIN * twilightGain(elevation);
  const irradiance = skyIrradiance(buildSkyLut(elevation, params));
  const blue = blueHour(elevation);
  const sky: Rgb = [0, 0, 0];
  for (const c of [0, 1, 2] as const) {
    sky[c] = gain * irradiance[c] + Math.PI * (NIGHT_ZENITH[c] + BLUE_HOUR_ZENITH[c] * blue);
  }
  const sunKey = SUN_IRRADIANCE * strongest;
  const keyIsMoon = sunKey <= 0.02;
  let key: Rgb = [
    through[0] * SUN_IRRADIANCE,
    through[1] * SUN_IRRADIANCE,
    through[2] * SUN_IRRADIANCE,
  ];
  let keyElevation = elevation;
  if (keyIsMoon) {
    const moon = moonState(hours, DEFAULT_SKY_DATE);
    const up = smooth(-0.02, 0.12, moon.direction.y);
    const strength = MOON_IRRADIANCE * moon.illumination * up * smooth(0.02, 0.14, -elevation);
    keyElevation = Math.asin(moon.direction.y);
    const intensity = moonKeyIntensity(strength, keyElevation);
    key = [intensity, intensity, intensity];
  }
  return sceneLight({ key, keyElevation, keyIsMoon, sky });
}

/** Brightness on screen of open and of shaded level ground, relative units. */
function brightness(light: SceneLight): { open: number; shade: number } {
  return { open: light.exposure * light.open, shade: light.exposure * light.fill };
}

/** Same, next to the player: the guide light adds to both, follow camera 6 m away. */
function brightnessNearPlayer(light: SceneLight): { open: number; shade: number } {
  const guide = light.exposure * guideLight(light, 6);
  const plain = brightness(light);
  return { open: plain.open + guide, shade: plain.shade + guide };
}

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
    expect(exposureFactor(REFERENCE_FILL)).toBe(1);
    expect(exposureFactor(REFERENCE_FILL * 2)).toBe(1);
    let last = 1;
    for (const fill of [0.6, 0.4, 0.2, 0.1, 0.05, 0.01]) {
      const factor = exposureFactor(fill);
      expect(factor).toBeGreaterThanOrEqual(last);
      last = factor;
    }
    expect(exposureFactor(0)).toBe(MAX_EXPOSURE_FACTOR);
  });

  it('is neutral on a clear noon in Funchal', () => {
    expect(lightAt(12).exposure).toBeCloseTo(1, 2);
  });

  it('does not cancel the dusk: the shade still gets darker', () => {
    expect(0.2 * exposureFactor(0.2)).toBeLessThan(0.4 * exposureFactor(0.4));
  });

  it('opens up through sunset instead of waiting for the night', () => {
    expect(lightAt(19).exposure).toBeGreaterThan(1.5);
  });

  it('lets the ground get darker from 16:30 to 22:00, in the sun and in the shade', () => {
    const tolerance = 1.005;
    let last = brightness(lightAt(16.5));
    for (let minutes = 16.5 * 60 + 5; minutes <= 22 * 60; minutes += 5) {
      const now = brightness(lightAt(minutes / 60));
      expect(now.open, `open ground at ${minutes} min`).toBeLessThanOrEqual(last.open * tolerance);
      expect(now.shade, `shaded ground at ${minutes} min`).toBeLessThanOrEqual(
        last.shade * tolerance,
      );
      last = now;
    }
  });

  it('keeps sunset between day and night', () => {
    const noon = brightness(lightAt(13));
    const sunset = brightness(lightAt(19));
    const night = brightness(lightAt(22));
    expect(sunset.shade).toBeLessThan(noon.shade);
    expect(sunset.shade).toBeGreaterThan(night.shade * 1.2);
    expect(sunset.open).toBeGreaterThan(night.open);
  });

  it('makes the night clearly darker than the day', () => {
    const noon = brightness(lightAt(13));
    const night = brightness(lightAt(22));
    expect(night.open / noon.open).toBeLessThan(0.1);
    expect(night.shade / noon.shade).toBeLessThan(0.6);
    expect(night.shade).toBeGreaterThan(0);
  });

  it('keeps the night playable: ground away from lamps stays readable (Felix 2026-11-21)', () => {
    const noon = brightness(lightAt(13));
    for (const hours of [21, 22, 23, 0, 2, 4]) {
      const night = brightness(lightAt(hours));
      expect(night.open / noon.open, `open at ${hours} h`).toBeGreaterThan(0.08);
      expect(night.shade / noon.shade, `shade at ${hours} h`).toBeGreaterThan(0.5);
    }
  });

  it('never brightens from 20:00 to 22:00, with or without the guide light', () => {
    let last = brightness(lightAt(20));
    let lastNear = brightnessNearPlayer(lightAt(20));
    for (let minutes = 20 * 60 + 5; minutes <= 22 * 60; minutes += 5) {
      const light = lightAt(minutes / 60);
      const now = brightness(light);
      const near = brightnessNearPlayer(light);
      const pairs: [number, number, string][] = [
        [now.open, last.open, 'open'],
        [now.shade, last.shade, 'shade'],
        [near.open, lastNear.open, 'open near the player'],
        [near.shade, lastNear.shade, 'shade near the player'],
      ];
      for (const [value, before, what] of pairs) {
        expect(value, `${what} at ${minutes} min`).toBeLessThanOrEqual(before * (1 + 1e-9));
      }
      last = now;
      lastNear = near;
    }
  });

  it('lets the moon light the ground without making the picture brighter', () => {
    const sky: Rgb = [0.02, 0.025, 0.04];
    const dark = sceneLight({ key: [0, 0, 0], keyElevation: 0.8, keyIsMoon: true, sky });
    const lit = sceneLight({ key: [0.06, 0.06, 0.06], keyElevation: 0.8, keyIsMoon: true, sky });
    expect(lit.open).toBeGreaterThan(dark.open);
    expect(lit.exposure * lit.open).toBeCloseTo(dark.exposure * dark.open, 9);
    expect(lit.exposure * lit.fill).toBeLessThan(dark.exposure * dark.fill);
  });

  it('only tops the sky fill up to the town floor, never past it', () => {
    const dark = (sky: Rgb): SceneLight =>
      sceneLight({ key: [0, 0, 0], keyElevation: 0, keyIsMoon: true, sky });
    const bright = sceneLight({
      key: [0, 0, 0],
      keyElevation: 0,
      keyIsMoon: false,
      sky: [1, 1, 1],
    });
    expect(luminance(bright.town)).toBe(0);
    expect(luminance(dark([0, 0, 0]).town)).toBeCloseTo(luminance(TOWN_LIGHT), 9);
    expect(dark([0, 0, 0]).fill).toBeCloseTo(luminance(TOWN_LIGHT), 9);
    expect(dark([0.05, 0.05, 0.05]).fill).toBeCloseTo(luminance(TOWN_LIGHT), 9);
  });

  it('keeps the night light near neutral, so red roofs do not glow', () => {
    const [r, g, b] = TOWN_LIGHT;
    expect(r / g).toBeLessThan(1);
    expect(b / g).toBeGreaterThan(1);
    expect(b / r).toBeLessThan(1.4);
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

describe('moon', () => {
  it('lights level ground steadily once it is high', () => {
    const level = (elevation: number): number =>
      moonKeyIntensity(1, elevation) * Math.sin(elevation);
    const steady = Math.asin(MOON_STEADY_SINE);
    expect(level(steady + 0.2)).toBeCloseTo(MOON_STEADY_SINE, 9);
    expect(level(Math.PI / 2)).toBeCloseTo(MOON_STEADY_SINE, 9);
    expect(level(steady - 0.2)).toBeLessThan(MOON_STEADY_SINE);
    expect(moonKeyIntensity(1, steady - 0.2)).toBe(1);
  });
});

describe('guide light', () => {
  it('is off by day and at full strength at night', () => {
    expect(guideLight(lightAt(13), 6)).toBe(0);
    expect(guideLight(lightAt(17), 6)).toBe(0);
    const night = lightAt(22);
    expect(night.exposure * guideLight(night, 6)).toBeCloseTo(GUIDE_SCREEN, 9);
  });

  it('fades out when the camera is far from the figure', () => {
    const night = lightAt(22);
    const full = guideLight(night, GUIDE_FADE_START_M);
    expect(full).toBeGreaterThan(0);
    expect(guideLight(night, (GUIDE_FADE_START_M + GUIDE_FADE_END_M) / 2)).toBeLessThan(full);
    expect(guideLight(night, GUIDE_FADE_END_M)).toBe(0);
  });

  it('never makes open ground next to the player brighter through the dusk', () => {
    const tolerance = 1.005;
    let last = brightnessNearPlayer(lightAt(16.5));
    for (let minutes = 16.5 * 60 + 5; minutes <= 22 * 60; minutes += 5) {
      const now = brightnessNearPlayer(lightAt(minutes / 60));
      expect(now.open, `open at ${minutes} min`).toBeLessThanOrEqual(last.open * tolerance);
      last = now;
    }
  });

  it('grows slowly through the golden hour, not at once after sunset', () => {
    expect(guideLight(lightAt(16.5), 6)).toBe(0);
    const screen = (hours: number): number => {
      const light = lightAt(hours);
      return light.exposure * guideLight(light, 6);
    };
    expect(screen(18)).toBeGreaterThan(0.3 * GUIDE_SCREEN);
    for (let minutes = 16.5 * 60; minutes < 20 * 60; minutes += 5) {
      const step = screen((minutes + 5) / 60) - screen(minutes / 60);
      expect(step, `growth at ${minutes} min`).toBeLessThan(0.06 * GUIDE_SCREEN);
    }
  });

  it('measures the moonless night like the light balance does', () => {
    const moonless = sceneLight({
      key: [0, 0, 0],
      keyElevation: 0,
      keyIsMoon: true,
      sky: [0, 0, 0],
    });
    expect(moonless.exposure * moonless.open).toBeCloseTo(nightBrightness(), 9);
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

  it('colours the grill and the dawn walk, then leaves the full night sky alone', () => {
    const glowAt = (hour: number) => {
      const sun = sunDirection(hour, DEFAULT_SKY_DATE.latitudeDeg, CONFIG.time.declinationDeg);
      return cloudAfterglow(Math.asin(sun.y));
    };
    expect(glowAt(12)).toBe(0);
    expect(glowAt(18.5)).toBeGreaterThan(0.5);
    expect(glowAt(19)).toBeGreaterThan(glowAt(18.5));
    expect(glowAt(19.5)).toBeGreaterThan(0);
    expect(glowAt(20)).toBe(0);
    expect(glowAt(6)).toBeCloseTo(glowAt(18), 8);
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
