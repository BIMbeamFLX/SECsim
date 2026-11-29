/**
 * Night lights of the island: one warm point per built-up cell of the settlement raster and
 * street lamps along the main roads, drawn as screen-sized points that grow brighter as the
 * daylight goes. One draw call, no light sources. The placement is pure and testable.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Points,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  type IUniform,
} from 'three';
import { hash2i, mulberry32 } from '../../../util/random';
import type { CollageRoads } from './collage';
import type { TownGrid } from './format';
import { FAR_CLAMP_GLSL } from './material';
import { distanceToBay } from './surface';

/** Floats per light in the array of placeLights: x, y, z, size, warmth (0 white .. 1 sodium). */
export const LIGHT_STRIDE = 5;
/** Lights closer to the bay than this are left to the detailed world, metres. */
export const LIGHT_BAY_CLEARANCE_M = 120;
/** Spacing of the street lamps along main roads, metres. */
export const LAMP_SPACING_M = 45;

/** Options of placeLights. */
export interface LightOptions {
  bay: { halfX: number; halfZ: number };
  groundAt(x: number, z: number): number;
  /** Upper bound of lights; the town cells are thinned evenly beyond it. */
  maxLights: number;
  seed: number;
}

/**
 * Lights of the settlement raster (cells with buildings, brightness by count) and lamps along
 * the core main roads and the expressway outside tunnels, LIGHT_STRIDE floats each.
 */
export function placeLights(
  town: TownGrid | null,
  roads: CollageRoads | null,
  options: LightOptions,
): Float32Array {
  const out: number[] = [];
  if (town) {
    for (let row = 0; row < town.rows; row += 1) {
      for (let col = 0; col < town.cols; col += 1) {
        const count = town.counts[row * town.cols + col];
        if (count === 0) continue;
        const random = mulberry32(hash2i(col, row, options.seed));
        const x = town.x0 + (col + 0.2 + 0.6 * random()) * town.cellM;
        const z = town.z0 + (row + 0.2 + 0.6 * random()) * town.cellM;
        if (distanceToBay(options.bay, x, z) < LIGHT_BAY_CLEARANCE_M) continue;
        const ground = options.groundAt(x, z);
        if (ground < 0.5) continue;
        const size = Math.min(0.6 + 0.25 * count, 1.8);
        out.push(x, ground + 5, z, size, 0.15 + 0.55 * random());
      }
    }
  }
  if (roads) {
    const lamps = (points: Float32Array, stride: number, skip: (i: number) => boolean): void => {
      let since = LAMP_SPACING_M;
      for (let i = 1; i < points.length / stride; i += 1) {
        const x = points[i * stride];
        const z = points[i * stride + 1];
        since += Math.hypot(x - points[(i - 1) * stride], z - points[(i - 1) * stride + 1]);
        if (since < LAMP_SPACING_M || skip(i)) continue;
        if (distanceToBay(options.bay, x, z) < LIGHT_BAY_CLEARANCE_M) continue;
        since = 0;
        const y = stride === 3 ? points[i * stride + 2] : options.groundAt(x, z);
        out.push(x, Math.max(y, options.groundAt(x, z)) + 9, z, 0.7, 1);
      }
    };
    for (const link of roads.links) lamps(link.points, 3, (i) => link.section[i] === 1);
    for (const road of roads.local) {
      if (road.rank <= 2 && !road.tunnel) lamps(road.points, 2, () => false);
    }
  }
  const total = out.length / LIGHT_STRIDE;
  if (total <= options.maxLights) return new Float32Array(out);
  const thinned = new Float32Array(options.maxLights * LIGHT_STRIDE);
  for (let i = 0; i < options.maxLights; i += 1) {
    const source = Math.floor((i * total) / options.maxLights) * LIGHT_STRIDE;
    thinned.set(out.slice(source, source + LIGHT_STRIDE), i * LIGHT_STRIDE);
  }
  return thinned;
}

/** Uniforms of the light points. */
export interface LightUniforms {
  [name: string]: IUniform;
  /** 0 by day, 1 at full night. */
  uNight: IUniform<number>;
  /** Device pixel ratio times the drawing buffer scale. */
  uPixel: IUniform<number>;
}

const VERTEX = /* glsl */ `
attribute float aSize;
attribute float aWarm;
uniform float uNight;
uniform float uPixel;
varying vec3 vColour;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float range = -mvPosition.z;
  float diameter = min(aSize * 2600.0 / max(range, 1.0), 3.5) * uPixel;
  gl_PointSize = max(1.0, diameter);
  // Below one scene pixel the rasterizer still draws a full point. Preserve its lit area.
  float energy = min(1.0, diameter * diameter);
  vec3 sodium = vec3(1.0, 0.36, 0.075);
  vec3 white = vec3(0.92, 0.78, 0.56);
  vColour = mix(white, sodium, aWarm) * uNight * energy * mix(1.05, 1.65, aWarm);
  gl_Position = projectionMatrix * mvPosition;
  ${FAR_CLAMP_GLSL}
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vColour;
#include <fog_pars_fragment>
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float fall = 1.0 - smoothstep(0.2, 0.5, length(d));
  gl_FragColor = vec4(vColour * fall, 1.0);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb *= 1.0 - 0.75 * fogFactor;
  #endif
}
`;

/** The light points of placeLights output as one Points object. */
export function createLightPoints(
  lights: Float32Array,
): { points: Points; material: ShaderMaterial; uniforms: LightUniforms } {
  const count = lights.length / LIGHT_STRIDE;
  const positions = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const warm = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const o = i * LIGHT_STRIDE;
    positions.set([lights[o], lights[o + 1], lights[o + 2]], i * 3);
    size[i] = lights[o + 3];
    warm[i] = lights[o + 4];
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new BufferAttribute(size, 1));
  geometry.setAttribute('aWarm', new BufferAttribute(warm, 1));
  geometry.computeBoundingSphere();
  const uniforms: LightUniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    uNight: { value: 0 },
    uPixel: { value: 1 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const points = new Points(geometry, material);
  points.name = 'backdrop-lights';
  return { points, material, uniforms };
}
