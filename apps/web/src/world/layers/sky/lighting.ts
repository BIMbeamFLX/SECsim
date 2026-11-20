/**
 * Light balance of the scene: fill light against the sun, exposure following the light level
 * and the blend of the photographed skies. Pure, no three; colours are linear RGB triples.
 */
import type { Rgb } from './atmosphere';

/** Sun irradiance above the atmosphere in scene units (a white wall in the sun is about 1). */
export const SUN_IRRADIANCE = 5.2;
/** Artistic gain on the sky radiance; single scattering alone is too dark. */
export const SKY_GAIN = 2.8;
/** Share of the model's sky irradiance that reaches the scene as fill light. */
export const SKY_FILL = 0.52;
/** How far the fill is pulled to grey; stands in for multiple scattering and thin cloud. */
export const SKY_FILL_WHITEN = 0.38;
/** Albedo of sunlit ground and walls that throw light back, warm like stone and plaster. */
export const BOUNCE_ALBEDO: Rgb = [0.34, 0.3, 0.24];
/** Share of the light on the ground that returns as fill from all sides. */
export const BOUNCE_FRACTION = 0.13;
/** Illuminance of a clear noon in scene units; the exposure factor is 1 there. */
export const REFERENCE_ILLUMINANCE = 5.4;
/** Exponent of the exposure response: 1 would cancel every change of light, 0 none. */
export const EXPOSURE_RESPONSE = 0.5;
/** Largest exposure factor, reached at the end of dusk and kept through the night. */
export const MAX_EXPOSURE_FACTOR = 2;
/** Time the exposure needs to follow a change of light, seconds. */
export const EXPOSURE_ADAPT_S = 1.2;
/** A sunlit wall counts at least this much of the sun for metering, however low the sun. */
const METER_MIN_COSINE = 0.7;

/** Relative luminance of a linear RGB triple. */
export function luminance(rgb: Readonly<Rgb>): number {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

/** Pull a colour towards its own grey by amount 0..1, keeping the luminance. */
export function whiten(rgb: Readonly<Rgb>, amount: number): Rgb {
  const grey = luminance(rgb);
  return [
    rgb[0] + (grey - rgb[0]) * amount,
    rgb[1] + (grey - rgb[1]) * amount,
    rgb[2] + (grey - rgb[2]) * amount,
  ];
}

/** Light arriving on open, level ground. */
export interface GroundLight {
  /** Irradiance of the key light on level ground. */
  key: Rgb;
  /** Fill from the sky dome. */
  sky: Rgb;
  /** Fill thrown back by sunlit ground and walls; uniform from all sides. */
  bounce: Rgb;
}

/**
 * Balance of key and fill on level ground. keyIrradiance is the key light facing the light,
 * keyElevation its height in radians, skyIrradiance the model's sky on a level surface.
 */
export function groundLight(
  keyIrradiance: Readonly<Rgb>,
  keyElevation: number,
  skyIrradiance: Readonly<Rgb>,
): GroundLight {
  const cosine = Math.max(Math.sin(keyElevation), 0);
  const key: Rgb = [
    keyIrradiance[0] * cosine,
    keyIrradiance[1] * cosine,
    keyIrradiance[2] * cosine,
  ];
  const fill = whiten(skyIrradiance, SKY_FILL_WHITEN);
  const sky: Rgb = [fill[0] * SKY_FILL, fill[1] * SKY_FILL, fill[2] * SKY_FILL];
  const bounce: Rgb = [0, 0, 0];
  for (const c of [0, 1, 2] as const) {
    bounce[c] = BOUNCE_FRACTION * BOUNCE_ALBEDO[c] * (key[c] + sky[c]);
  }
  return { key, sky, bounce };
}

/** Photographic stops between sunlit and shaded level ground. */
export function shadowStops(light: GroundLight): number {
  const fill = luminance(light.sky) + luminance(light.bounce);
  if (!(fill > 0)) return Number.POSITIVE_INFINITY;
  return Math.log2((luminance(light.key) + fill) / fill);
}

/**
 * Light level the exposure reacts to: level ground, but a low sun still counts because it
 * lights the walls. All arguments are luminances in scene units.
 */
export function meteredIlluminance(
  keyIrradiance: number,
  keyElevation: number,
  fillIrradiance: number,
): number {
  const cosine = Math.max(Math.sin(keyElevation), keyElevation > 0 ? METER_MIN_COSINE : 0);
  return Math.max(keyIrradiance, 0) * cosine + Math.max(fillIrradiance, 0);
}

/** Factor on the daylight exposure for a metered illuminance; 1 at noon, capped at night. */
export function exposureFactor(illuminance: number): number {
  const ratio = REFERENCE_ILLUMINANCE / Math.max(illuminance, 1e-4);
  return Math.min(Math.max(ratio ** EXPOSURE_RESPONSE, 1), MAX_EXPOSURE_FACTOR);
}

/** Move the exposure towards its target like an eye adapting; jumps of time snap. */
export function adaptExposure(current: number, target: number, dt: number): number {
  if (!(current > 0) || !(dt > 0)) return target;
  if (dt > 1) return target;
  const rate = 1 - Math.exp(-dt / EXPOSURE_ADAPT_S);
  return current * (target / current) ** rate;
}

/** Sun elevation below which the photographed skies no longer contribute, radians. */
const HDRI_OFF_ELEVATION = -0.07;
/** Sun elevation from which they contribute in full. */
const HDRI_FULL_ELEVATION = 0.02;
/** Below this sun elevation the golden hour sky is used alone. */
const GOLDEN_ELEVATION = 0.1;
/** Above this sun elevation the daytime sky is used alone. */
const DAY_ELEVATION = 0.42;
/** Largest share of the photographed sky in the fill light; the rest is the model. */
export const HDRI_SHARE = 0.75;

function smooth(edge0: number, edge1: number, x: number): number {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

/** Shares of the photographed skies in the fill light for a sun elevation in radians. */
export function hdriWeights(sunElevation: number): { day: number; golden: number } {
  const share = HDRI_SHARE * smooth(HDRI_OFF_ELEVATION, HDRI_FULL_ELEVATION, sunElevation);
  const day = smooth(GOLDEN_ELEVATION, DAY_ELEVATION, sunElevation);
  return { day: share * day, golden: share * (1 - day) };
}

/** Sun elevation in degrees below which the twilight gain sets in. */
const TWILIGHT_START_DEG = 3;
/** Largest twilight gain on the single scattering, which only keeps the glow at the sun. */
const TWILIGHT_MAX_GAIN = 6;

/** Share 0..1 of the town's lamps that burn, from the app's daylight value (as the props). */
export function lampsOn(daylight: number): number {
  return 1 - Math.min(Math.max((daylight - 0.08) / 0.5, 0), 1);
}

/**
 * Extra brightness of the modelled sky in twilight. Single scattering alone goes dark within
 * two degrees after sunset; this keeps the warm band over the sun for a while longer.
 */
export function twilightGain(sunElevation: number): number {
  const degrees = (sunElevation * 180) / Math.PI;
  if (degrees >= TWILIGHT_START_DEG) return 1;
  const stops = degrees >= 0 ? 0.6 * (1 - degrees / TWILIGHT_START_DEG) : 0.6 - 0.5 * degrees;
  return Math.min(2 ** stops, TWILIGHT_MAX_GAIN);
}

/**
 * Strength 0..1 of the blue hour: the deep blue that multiple scattering and ozone leave in
 * the sky from sunset until the sun is about nine degrees down. The model lacks both.
 */
export function blueHour(sunElevation: number): number {
  return smooth(0.09, -0.03, sunElevation) * (1 - smooth(-0.06, -0.17, sunElevation));
}
