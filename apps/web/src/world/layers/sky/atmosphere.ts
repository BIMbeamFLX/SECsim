/**
 * Single-scattering model of the Earth's atmosphere (Rayleigh, Mie, ozone); pure, no three.
 * The sky dome samples a small table built here, the same table gives light and haze colours.
 * Lengths in kilometres, angles in radians, colours as linear RGB triples.
 */

/** Linear RGB triple. */
export type Rgb = [number, number, number];

const GROUND_RADIUS_KM = 6360;
const TOP_RADIUS_KM = 6460;
const RAYLEIGH_SCATTER: Rgb = [5.802e-3, 13.558e-3, 33.1e-3];
const RAYLEIGH_SCALE_KM = 8;
const MIE_SCATTER_CLEAR = 3.996e-3;
const MIE_EXTINCTION_RATIO = 1.11;
const MIE_SCALE_KM = 1.2;
const OZONE_ABSORB: Rgb = [0.65e-3, 1.881e-3, 0.085e-3];
const OZONE_CENTRE_KM = 25;
const OZONE_HALF_WIDTH_KM = 15;
/** Asymmetry of the Mie phase function. */
export const MIE_G = 0.8;
/** Isotropic term added to both phase functions; stands in for multiple scattering. */
export const MULTI_SCATTER = 0.03;

const VIEW_STEPS = 24;
const LIGHT_STEPS = 8;
/** Half the angular diameter of the sun, radians. */
const SUN_RADIUS_RAD = 0.00465;

/** Table columns: azimuth from the sun, 0..180 degrees. */
export const SKY_LUT_WIDTH = 16;
/** Table rows: elevation 0..90 degrees, denser at the horizon. */
export const SKY_LUT_HEIGHT = 32;

/** Inputs of the model. */
export interface AtmosphereParams {
  /** Haze 0 (crisp) .. 1 (milky); scales the aerosol load. */
  haze: number;
  /** Height of the viewer above sea level, kilometres. */
  viewerHeightKm: number;
}

/** In-scattering tables for one sun elevation, both without their phase function. */
export interface SkyLut {
  width: number;
  height: number;
  sunElevation: number;
  /** RGB per texel, row-major from the horizon row up. */
  rayleigh: Float32Array;
  mie: Float32Array;
}

function mieScatter(haze: number): number {
  return MIE_SCATTER_CLEAR * (0.3 + 1.8 * Math.min(Math.max(haze, 0), 1));
}

function ozoneDensity(heightKm: number): number {
  return Math.max(0, 1 - Math.abs(heightKm - OZONE_CENTRE_KM) / OZONE_HALF_WIDTH_KM);
}

/** Distance along a ray from radius r0 to a sphere, or -1 if it is missed. */
function sphereExit(r0: number, cosZenith: number, radius: number, near: boolean): number {
  const b = r0 * cosZenith;
  const disc = b * b - (r0 * r0 - radius * radius);
  if (disc < 0) return -1;
  const root = Math.sqrt(disc);
  return near ? -b - root : -b + root;
}

/** Optical depths (Rayleigh, Mie, ozone) from a point to space; null if the ground blocks. */
function depthToSpace(r0: number, cosZenith: number): Rgb | null {
  const ground = sphereExit(r0, cosZenith, GROUND_RADIUS_KM, true);
  if (cosZenith < 0 && ground > 0) return null;
  const length = sphereExit(r0, cosZenith, TOP_RADIUS_KM, false);
  if (length <= 0) return [0, 0, 0];
  let rayleigh = 0;
  let mie = 0;
  let ozone = 0;
  for (let i = 0; i < LIGHT_STEPS; i += 1) {
    const a = i / LIGHT_STEPS;
    const b = (i + 1) / LIGHT_STEPS;
    const t = length * (0.5 * (a + b)) ** 2;
    const dt = length * (b * b - a * a);
    const h = Math.sqrt(r0 * r0 + t * t + 2 * r0 * t * cosZenith) - GROUND_RADIUS_KM;
    rayleigh += Math.exp(-h / RAYLEIGH_SCALE_KM) * dt;
    mie += Math.exp(-h / MIE_SCALE_KM) * dt;
    ozone += ozoneDensity(h) * dt;
  }
  return [rayleigh, mie, ozone];
}

function extinction(depth: Rgb, mieExtinction: number, channel: 0 | 1 | 2): number {
  return Math.exp(
    -(
      RAYLEIGH_SCATTER[channel] * depth[0] +
      mieExtinction * depth[1] +
      OZONE_ABSORB[channel] * depth[2]
    ),
  );
}

/** Fraction of sunlight reaching the viewer for a sun elevation, averaged over the disc. */
export function sunTransmittance(sunElevation: number, params: AtmosphereParams): Rgb {
  const r0 = GROUND_RADIUS_KM + params.viewerHeightKm;
  const mieExtinction = mieScatter(params.haze) * MIE_EXTINCTION_RATIO;
  const out: Rgb = [0, 0, 0];
  for (const offset of [-0.7, 0, 0.7]) {
    const depth = depthToSpace(r0, Math.sin(sunElevation + offset * SUN_RADIUS_RAD));
    if (!depth) continue;
    for (const c of [0, 1, 2] as const) out[c] += extinction(depth, mieExtinction, c) / 3;
  }
  return out;
}

/** In-scattered light along one view ray, without phase functions: [rayleigh, mie]. */
export function scatterAlongRay(
  elevation: number,
  azimuthFromSun: number,
  sunElevation: number,
  params: AtmosphereParams,
): [Rgb, Rgb] {
  const r0 = GROUND_RADIUS_KM + params.viewerHeightKm;
  const mieS = mieScatter(params.haze);
  const mieE = mieS * MIE_EXTINCTION_RATIO;
  const dx = Math.cos(elevation) * Math.cos(azimuthFromSun);
  const dy = Math.sin(elevation);
  const dz = Math.cos(elevation) * Math.sin(azimuthFromSun);
  const sx = Math.cos(sunElevation);
  const sy = Math.sin(sunElevation);

  let length = sphereExit(r0, dy, TOP_RADIUS_KM, false);
  const ground = sphereExit(r0, dy, GROUND_RADIUS_KM, true);
  if (dy < 0 && ground > 0) length = ground;
  const rayleigh: Rgb = [0, 0, 0];
  const mie: Rgb = [0, 0, 0];
  const view: Rgb = [0, 0, 0];
  for (let i = 0; i < VIEW_STEPS; i += 1) {
    const a = i / VIEW_STEPS;
    const b = (i + 1) / VIEW_STEPS;
    const t = length * (0.5 * (a + b)) ** 2;
    const dt = length * (b * b - a * a);
    const px = dx * t;
    const py = r0 + dy * t;
    const pz = dz * t;
    const r = Math.sqrt(px * px + py * py + pz * pz);
    const h = r - GROUND_RADIUS_KM;
    const densityR = Math.exp(-h / RAYLEIGH_SCALE_KM);
    const densityM = Math.exp(-h / MIE_SCALE_KM);
    view[0] += densityR * dt * 0.5;
    view[1] += densityM * dt * 0.5;
    view[2] += ozoneDensity(h) * dt * 0.5;
    const light = depthToSpace(r, (px * sx + py * sy) / r);
    if (light) {
      const total: Rgb = [view[0] + light[0], view[1] + light[1], view[2] + light[2]];
      for (const c of [0, 1, 2] as const) {
        const through = extinction(total, mieE, c);
        rayleigh[c] += through * densityR * dt * RAYLEIGH_SCATTER[c];
        mie[c] += through * densityM * dt * mieS;
      }
    }
    view[0] += densityR * dt * 0.5;
    view[1] += densityM * dt * 0.5;
    view[2] += ozoneDensity(h) * dt * 0.5;
  }
  return [rayleigh, mie];
}

/** Elevation of a table row coordinate v in 0..1. */
export function lutElevation(v: number): number {
  return v * v * (Math.PI / 2);
}

/** Table row coordinate 0..1 of an elevation; inverse of lutElevation. */
export function lutRow(elevation: number): number {
  return Math.sqrt(Math.min(Math.max(elevation / (Math.PI / 2), 0), 1));
}

/** Build the in-scattering tables for a sun elevation. */
export function buildSkyLut(sunElevation: number, params: AtmosphereParams): SkyLut {
  const width = SKY_LUT_WIDTH;
  const height = SKY_LUT_HEIGHT;
  const rayleigh = new Float32Array(width * height * 3);
  const mie = new Float32Array(width * height * 3);
  for (let j = 0; j < height; j += 1) {
    const elevation = lutElevation((j + 0.5) / height);
    for (let i = 0; i < width; i += 1) {
      const azimuth = ((i + 0.5) / width) * Math.PI;
      const [r, m] = scatterAlongRay(elevation, azimuth, sunElevation, params);
      rayleigh.set(r, (j * width + i) * 3);
      mie.set(m, (j * width + i) * 3);
    }
  }
  return { width, height, sunElevation, rayleigh, mie };
}

/** Rayleigh phase function. */
export function rayleighPhase(cosTheta: number): number {
  return (3 / (16 * Math.PI)) * (1 + cosTheta * cosTheta);
}

/** Cornette-Shanks phase function for aerosols. */
export function miePhase(cosTheta: number, g = MIE_G): number {
  const g2 = g * g;
  return (
    ((3 / (8 * Math.PI)) * ((1 - g2) * (1 + cosTheta * cosTheta))) /
    ((2 + g2) * (1 + g2 - 2 * g * cosTheta) ** 1.5)
  );
}

function bilinear(data: Float32Array, width: number, height: number, u: number, v: number): Rgb {
  const x = Math.min(Math.max(u * width - 0.5, 0), width - 1);
  const y = Math.min(Math.max(v * height - 0.5, 0), height - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const fx = x - x0;
  const fy = y - y0;
  const out: Rgb = [0, 0, 0];
  for (const c of [0, 1, 2] as const) {
    const top = data[(y0 * width + x0) * 3 + c] * (1 - fx) + data[(y0 * width + x1) * 3 + c] * fx;
    const bottom =
      data[(y1 * width + x0) * 3 + c] * (1 - fx) + data[(y1 * width + x1) * 3 + c] * fx;
    out[c] = top * (1 - fy) + bottom * fy;
  }
  return out;
}

/** Sky radiance per unit of sun irradiance for a view direction, from the tables. */
export function sampleSky(lut: SkyLut, elevation: number, azimuthFromSun: number): Rgb {
  const u = Math.min(Math.abs(azimuthFromSun), Math.PI) / Math.PI;
  const v = lutRow(elevation);
  const rayleigh = bilinear(lut.rayleigh, lut.width, lut.height, u, v);
  const mie = bilinear(lut.mie, lut.width, lut.height, u, v);
  const cosTheta =
    Math.cos(elevation) * Math.cos(azimuthFromSun) * Math.cos(lut.sunElevation) +
    Math.sin(elevation) * Math.sin(lut.sunElevation);
  const pr = rayleighPhase(cosTheta) + MULTI_SCATTER;
  const pm = miePhase(cosTheta) + MULTI_SCATTER;
  return [
    rayleigh[0] * pr + mie[0] * pm,
    rayleigh[1] * pr + mie[1] * pm,
    rayleigh[2] * pr + mie[2] * pm,
  ];
}

/** Sky irradiance on a horizontal surface per unit of sun irradiance (cosine-weighted). */
export function skyIrradiance(lut: SkyLut): Rgb {
  const out: Rgb = [0, 0, 0];
  const rows = 8;
  const columns = 8;
  for (let j = 0; j < rows; j += 1) {
    const elevation = ((j + 0.5) / rows) * (Math.PI / 2);
    const weight =
      Math.sin(elevation) * Math.cos(elevation) * (Math.PI / 2 / rows) * (Math.PI / columns) * 2;
    for (let i = 0; i < columns; i += 1) {
      const sample = sampleSky(lut, elevation, ((i + 0.5) / columns) * Math.PI);
      for (const c of [0, 1, 2] as const) out[c] += sample[c] * weight;
    }
  }
  return out;
}
