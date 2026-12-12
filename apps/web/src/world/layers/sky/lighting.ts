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
/** Fill (sky and bounce) on level ground at a clear noon; the exposure factor is 1 there. */
export const REFERENCE_FILL = 0.66;
/** Exponent of the exposure response: 1 would cancel every change of light, 0 none. */
export const EXPOSURE_RESPONSE = 0.75;
/** Largest exposure factor, reached at the end of dusk and kept through the night. */
export const MAX_EXPOSURE_FACTOR = 3;
/** Time the exposure needs to follow a change of light, seconds. */
export const EXPOSURE_ADAPT_S = 1.2;
/**
 * Least fill at night: town glow, lit windows and an eye adapted to the dark. Playable over
 * realistic (Felix): figure and paths stay readable away from street lamps. Near neutral and a
 * touch cool, so red roofs do not glow and the night still reads as night.
 */
export const TOWN_LIGHT: Rgb = [0.15, 0.158, 0.19];
/**
 * Brightness on screen the guide light adds at night, in the units of exposure times light
 * (open level ground at night is about 0.46, at a clear noon about 5).
 */
export const GUIDE_SCREEN = 0.45;
/**
 * Brightness on screen of open ground at which the guide light starts to grow (about 17:00 in
 * late May): it grows through the golden hour, slowly, instead of at once after sunset.
 */
const GUIDE_START = 2.5;
/** Camera distance to the figure from which the guide light fades out, metres. */
export const GUIDE_FADE_START_M = 25;
/** Camera distance to the figure at which the guide light is gone, metres. */
export const GUIDE_FADE_END_M = 40;
/** Irradiance of the full moon in scene units; far above the real 1e-6 of the sun. */
export const MOON_IRRADIANCE = 0.08;
/** Sine of the moon's height from which its light on level ground stays steady. */
export const MOON_STEADY_SINE = 0.5;
/** Sky without sun and moon: airglow and the town's light scattered overhead. */
export const NIGHT_ZENITH: Rgb = [0.0055, 0.009, 0.019];
export const NIGHT_HORIZON: Rgb = [0.014, 0.018, 0.03];
/** Sky radiance of the blue hour at its peak, added to the model. */
export const BLUE_HOUR_ZENITH: Rgb = [0.02, 0.042, 0.115];
export const BLUE_HOUR_HORIZON: Rgb = [0.05, 0.068, 0.125];

/**
 * Warm light still reaching the upper cloud deck once the promenade falls into shadow.
 * Strongest just below the horizon, gone before the night sky takes over. Use solar
 * elevation so dawn and dusk share the same colours.
 */
export function cloudAfterglow(sunElevation: number): number {
  const degrees = (sunElevation * 180) / Math.PI;
  return smooth(-9, -2, degrees) * (1 - smooth(-2, 17, degrees));
}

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
 * Factor on the daylight exposure for the fill luminance on level ground (the light in the
 * shade); 1 at noon, capped at night. Metering the shade keeps both shade and sunlit ground
 * getting darker through the evening: the factor never rises faster than the fill falls.
 */
export function exposureFactor(fill: number): number {
  const ratio = REFERENCE_FILL / Math.max(fill, 1e-4);
  return Math.min(Math.max(ratio ** EXPOSURE_RESPONSE, 1), MAX_EXPOSURE_FACTOR);
}

/** What the light balance needs at one moment; colours are linear irradiances. */
export interface SceneLightInput {
  /** Key light facing the light: the sun, or the moon at night. */
  key: Rgb;
  /** Height of the key light, radians. */
  keyElevation: number;
  /** True when the key is the moon. */
  keyIsMoon: boolean;
  /** The sky's irradiance on level ground. */
  sky: Rgb;
}

/** Light on level ground and the exposure factor that goes with it. */
export interface SceneLight extends GroundLight {
  /** Town light on level ground. */
  town: Rgb;
  /** Luminance in the shade: sky, bounce and town. */
  fill: number;
  /** Luminance on open level ground: fill plus key. */
  open: number;
  /** Factor on the daylight exposure. */
  exposure: number;
}

/**
 * Light balance and exposure. The town light only tops the sky fill up to a fixed floor, so
 * the fill never rises while the sky goes dark (a floor that followed the lamps would brighten
 * the dusk). The exposure follows the scene without the moon; the moon only shifts light from
 * the shade to what it lights, as an eye fully adapted to the night sees it.
 */
export function sceneLight(input: SceneLightInput): SceneLight {
  const light = groundLight(input.key, input.keyElevation, input.sky);
  const base = input.keyIsMoon ? groundLight([0, 0, 0], 0, input.sky) : light;
  const skyFill = luminance(base.sky) + luminance(base.bounce);
  const townLevel = luminance(TOWN_LIGHT);
  const share = Math.min(Math.max(1 - skyFill / townLevel, 0), 1);
  const town: Rgb = [TOWN_LIGHT[0] * share, TOWN_LIGHT[1] * share, TOWN_LIGHT[2] * share];
  const fill = luminance(light.sky) + luminance(light.bounce) + townLevel * share;
  const open = luminance(light.key) + fill;
  const baseFill = luminance(base.sky) + luminance(base.bounce) + townLevel * share;
  const baseOpen = luminance(base.key) + baseFill;
  const exposure = (exposureFactor(baseFill) * baseOpen) / Math.max(open, 1e-6);
  return { ...light, town, fill, open, exposure };
}

/** Brightness on screen of open level ground on a moonless night, exposure times light. */
export function nightBrightness(): number {
  const floor = luminance(TOWN_LIGHT);
  return exposureFactor(floor) * floor;
}

/**
 * Irradiance of the soft light that follows the player at night so the figure and the ground
 * around it stay readable (playable over realistic). It grows only while open ground on screen
 * gets darker, through the golden hour, and gives back far less than open ground loses; at
 * night it adds GUIDE_SCREEN on screen and stays steady. Shaded ground next to the player gets
 * slowly brighter while it grows. It fades out when the camera is far from the figure
 * (photos, cinematics), where it would light a stray pool on the ground.
 */
export function guideLight(light: SceneLight, cameraDistanceM: number): number {
  const night = nightBrightness();
  const screen = light.exposure * light.open;
  const grown = Math.min(Math.max((GUIDE_START - screen) / (GUIDE_START - night), 0), 1);
  const near = 1 - smooth(GUIDE_FADE_START_M, GUIDE_FADE_END_M, cameraDistanceM);
  return (GUIDE_SCREEN * grown * near) / Math.max(light.exposure, 1e-6);
}

/**
 * Intensity of the moon as key light, facing it, for its strength and height in radians.
 * Once the moon is high its light on level ground stays steady, so the night neither
 * brightens nor darkens while it crosses the sky (playable over realistic).
 */
export function moonKeyIntensity(strength: number, elevation: number): number {
  const sine = Math.sin(elevation);
  return sine > MOON_STEADY_SINE ? (strength * MOON_STEADY_SINE) / sine : strength;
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
