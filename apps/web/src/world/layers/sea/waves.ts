/**
 * The swell of the bay as a fixed set of Gerstner waves. The same numbers drive the ocean
 * shader (GLSL generated below) and the CPU sampling used for floating objects, so boats and
 * water move together. No three, no DOM: testable in Node.
 */

/** One wave train. */
export interface Wave {
  /** Unit direction of travel on the ground plane (x east, z south). */
  dirX: number;
  dirZ: number;
  /** Wavelength, metres. */
  lengthM: number;
  /** Amplitude, metres. */
  amplitudeM: number;
  /** Wave number 2 PI / length, 1/m. */
  k: number;
  /** Angular frequency of a deep water wave, 1/s. */
  omega: number;
  /** Horizontal Gerstner factor (crest sharpening), 0..1. */
  steepness: number;
  /** Phase offset, radians. */
  phase: number;
}

const GRAVITY_MPS2 = 9.81;
/** Share of the maximum crest sharpness that still avoids loops. */
const SHARPNESS = 0.55;

/** Compass direction of travel (0 = north, 90 = east), wavelength and amplitude per wave. */
const WAVE_TABLE: readonly (readonly [number, number, number, number])[] = [
  [352, 61, 0.2, 0.0],
  [18, 43, 0.13, 1.7],
  [322, 27, 0.085, 4.1],
  [236, 15.5, 0.05, 2.9],
  [12, 9.5, 0.032, 5.3],
  [291, 6.1, 0.02, 0.9],
];

function makeWave(row: readonly [number, number, number, number], count: number): Wave {
  const [compassDeg, lengthM, amplitudeM, phase] = row;
  const angle = (compassDeg * Math.PI) / 180;
  const k = (2 * Math.PI) / lengthM;
  return {
    dirX: Math.sin(angle),
    dirZ: -Math.cos(angle),
    lengthM,
    amplitudeM,
    k,
    omega: Math.sqrt(GRAVITY_MPS2 * k),
    steepness: SHARPNESS / (k * amplitudeM * count),
    phase,
  };
}

/** The wave trains of the bay, longest first. */
export const WAVES: readonly Wave[] = WAVE_TABLE.map((row) => makeWave(row, WAVE_TABLE.length));

/** Sum of all amplitudes: the surface never leaves +/- this height, metres. */
export const MAX_WAVE_HEIGHT_M = WAVES.reduce((sum, wave) => sum + wave.amplitudeM, 0);

/** Water depth at which the swell has its full height, metres. */
export const FULL_SWELL_DEPTH_M = 9;
/** Share of the swell that is left right at the waterline. */
export const SHORE_SWELL = 0.12;

/** How much of the swell is left over water of the given depth, 0..1. */
export function swellAtDepth(depthM: number): number {
  const t = Math.min(Math.max(depthM / FULL_SWELL_DEPTH_M, 0), 1);
  return SHORE_SWELL + (1 - SHORE_SWELL) * t * t * (3 - 2 * t);
}

/** Surface height above the still water level at (x, z) and time t, metres. */
export function waveHeightAt(x: number, z: number, t: number, waveCount = WAVES.length): number {
  let height = 0;
  for (let i = 0; i < Math.min(waveCount, WAVES.length); i += 1) {
    const w = WAVES[i];
    height += w.amplitudeM * Math.sin(w.k * (w.dirX * x + w.dirZ * z) - w.omega * t + w.phase);
  }
  return height;
}

/** Surface slope (dh/dx, dh/dz) at (x, z) and time t. */
export function waveSlopeAt(
  x: number,
  z: number,
  t: number,
  waveCount = WAVES.length,
): { x: number; z: number } {
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < Math.min(waveCount, WAVES.length); i += 1) {
    const w = WAVES[i];
    const theta = w.k * (w.dirX * x + w.dirZ * z) - w.omega * t + w.phase;
    const c = w.amplitudeM * w.k * Math.cos(theta);
    sx += c * w.dirX;
    sz += c * w.dirZ;
  }
  return { x: sx, z: sz };
}

function glslFloat(value: number): string {
  const text = value.toFixed(5);
  return text.includes('.') ? text : `${text}.0`;
}

/** Number of leading (longest) waves that move floating objects. */
export const FLOAT_WAVE_COUNT = 3;

/**
 * GLSL for the wave set, unrolled with constants:
 * secWaveDisplace(p, t, spacing) is the Gerstner offset of a surface point (waves shorter than
 * a few mesh spacings are left out), secWaveSlope(p, t, dist) the surface slope with waves
 * fading by view distance, secFloatWave(p, t) = (height, dh/dx, dh/dz) of the long swell only.
 */
export function wavesGlsl(): string {
  const displace: string[] = [];
  const slope: string[] = [];
  const float: string[] = [];
  WAVES.forEach((w, i) => {
    const dir = `vec2(${glslFloat(w.dirX)}, ${glslFloat(w.dirZ)})`;
    const theta =
      `${glslFloat(w.k)} * dot(${dir}, p) - ${glslFloat(w.omega)} * t + ${glslFloat(w.phase)}`;
    const len = glslFloat(w.lengthM);
    displace.push(
      `  {
    float th = ${theta};
    float f = 1.0 - smoothstep(${len} / 6.0, ${len} / 3.0, spacing);
    float c = cos(th) * ${glslFloat(w.steepness * w.amplitudeM)} * f;
    d += vec3(${glslFloat(w.dirX)} * c, ${glslFloat(w.amplitudeM)} * f * sin(th), ` +
        `${glslFloat(w.dirZ)} * c);
  }`,
    );
    slope.push(
      `  {
    float f = 1.0 - smoothstep(${len} * 25.0, ${len} * 90.0, dist);
    s += ${dir} * (${glslFloat(w.amplitudeM * w.k)} * f * cos(${theta}));
  }`,
    );
    if (i < FLOAT_WAVE_COUNT) {
      float.push(
        `  {
    float th = ${theta};
    r.x += ${glslFloat(w.amplitudeM)} * sin(th);
    r.yz += ${dir} * (${glslFloat(w.amplitudeM * w.k)} * cos(th));
  }`,
      );
    }
  });
  return `
vec3 secWaveDisplace(vec2 p, float t, float spacing) {
  vec3 d = vec3(0.0);
${displace.join('\n')}
  return d;
}
vec2 secWaveSlope(vec2 p, float t, float dist) {
  vec2 s = vec2(0.0);
${slope.join('\n')}
  return s;
}
vec3 secFloatWave(vec2 p, float t) {
  vec3 r = vec3(0.0);
${float.join('\n')}
  return r;
}
`;
}
