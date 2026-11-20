/**
 * Material of the distant island. Everything is derived per pixel from the world position
 * and the relief map: ground colour by height, slope and side of the island, scattered houses
 * on the lower slopes, mist in the cloud band and aerial perspective.
 */
import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  RGBAFormat,
  Vector4,
  type IUniform,
} from 'three';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { extendMaterial, insertAfter, insertBefore, replaceChunk } from '../../../render/shader';
import type { BackdropGrid } from './format';
import { farFogFragment } from './haze';

type Rgb = readonly [number, number, number];

/**
 * Ground colours, sRGB 0..1, tuned by eye against the detailed terrain so both read as one
 * landscape from afar: scrub below, forest above, heath and bare ground near the summits.
 */
export const BACKDROP_PALETTE = {
  scrub: [0.45, 0.46, 0.28],
  forest: [0.18, 0.31, 0.16],
  grass: [0.37, 0.49, 0.23],
  laurel: [0.12, 0.24, 0.13],
  heath: [0.31, 0.34, 0.2],
  barren: [0.5, 0.42, 0.29],
  rock: [0.38, 0.35, 0.33],
  rockRed: [0.44, 0.29, 0.22],
  basalt: [0.17, 0.16, 0.16],
  seabed: [0.1, 0.2, 0.26],
  urban: [0.54, 0.53, 0.49],
  wall: [0.93, 0.91, 0.86],
  roof: [0.7, 0.4, 0.27],
} as const satisfies Record<string, Rgb>;

/** Uniforms of the backdrop material. */
export interface BackdropUniforms {
  [name: string]: IUniform;
  uBdReliefMap: IUniform<DataTexture>;
  /** xy = world position of the map's corner, zw = 1 / world size of the map. */
  uBdRelief: IUniform<Vector4>;
  /** xy = half extent of the bay, zw = distances from it between which painted houses fade in. */
  uBdBay: IUniform<Vector4>;
  /** x = cloud base, y = cloud top in metres, z = mist strength 0..1. */
  uBdCloud: IUniform<Vector4>;
  /** Lit colour of the cloud bank, linear. */
  uBdCloudColor: IUniform<Color>;
}

function toLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** GLSL vec3 literal of an sRGB colour in linear space. */
export function glslColour(colour: Rgb): string {
  return `vec3(${colour.map((c) => toLinear(c).toFixed(4)).join(', ')})`;
}

/** Ground deeper than this below sea level is not drawn; the sea layer covers it, metres. */
const SUBMERGED_CUT_M = 2.5;

const SURFACE_MAIN = /* glsl */ `
if (vBdWorld.y < ${(-SUBMERGED_CUT_M).toFixed(1)}) discard;
BdSurface bdS = bdSurface(vBdWorld);
diffuseColor.rgb = bdS.albedo;
`;

const P = BACKDROP_PALETTE;

const VERTEX_PARS = /* glsl */ `
varying vec3 vBdWorld;
`;

/** Keeps geometry beyond the camera's far plane on that plane instead of clipping it. */
export const FAR_CLAMP_GLSL = /* glsl */ `
gl_Position.z = min(gl_Position.z, gl_Position.w * 0.999999);
`;

const VERTEX_MAIN = /* glsl */ `
vBdWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
${FAR_CLAMP_GLSL}
`;

const FRAGMENT_PARS = /* glsl */ `
varying vec3 vBdWorld;
uniform sampler2D uBdReliefMap;
uniform vec4 uBdRelief;
uniform vec4 uBdCloud;
uniform vec4 uBdBay;
uniform vec3 uBdCloudColor;
${NOISE_GLSL}
#define HOUSE_CELL_M 17.0

struct BdSurface {
  vec3 albedo;
  vec3 normal;
  float mist;
};

BdSurface bdSurface(vec3 p) {
  vec4 relief = texture2D(uBdReliefMap, (p.xz - uBdRelief.xy) * uBdRelief.zw);
  vec2 nxz = relief.rb * 2.0 - 1.0;
  vec3 n = vec3(nxz.x, sqrt(max(1.0 - dot(nxz, nxz), 0.01)), nxz.y);
  float h = p.y;
  float footprint = sqrt(length(dFdx(p.xz)) * length(dFdy(p.xz)));
  float fine = 1.0 - smoothstep(5.0, 26.0, footprint);
  float mid = 1.0 - smoothstep(40.0, 200.0, footprint);

  float nLow = secFbm2(p.xz / 2300.0);
  float nMid = mix(0.5, secFbm2(p.xz / 310.0 + 31.7), mid);
  float nFine = mix(0.5, smoothstep(0.28, 0.72, secFbm2(p.xz / 38.0 + 7.3)), fine);
  float crowns = mix(0.5, secNoise2(p.xz / 7.0), 1.0 - smoothstep(1.5, 7.0, footprint));

  vec2 tilt = vec2(secNoise2(p.xz / 47.0 + 3.1), secNoise2(p.xz / 47.0 + 47.9)) - 0.5;
  n = normalize(n + vec3(tilt.x, 0.0, tilt.y) * 0.4 * fine);

  float band = h + (nMid - 0.5) * 260.0 + (nLow - 0.5) * 240.0;
  float wet = clamp(smoothstep(-4500.0, -12500.0, p.z) + max(-n.z, 0.0) * 0.45, 0.0, 1.0);
  vec3 c = mix(${glslColour(P.scrub)}, ${glslColour(P.forest)}, smoothstep(180.0, 480.0, band));
  float meadow = (1.0 - smoothstep(350.0, 720.0, band)) * smoothstep(0.5, 0.64, nMid);
  c = mix(c, ${glslColour(P.grass)}, meadow * 0.6);
  c = mix(c, ${glslColour(P.laurel)}, wet * smoothstep(60.0, 320.0, band) * 0.8);
  c = mix(c, ${glslColour(P.heath)}, smoothstep(1000.0, 1350.0, band));
  c = mix(c, ${glslColour(P.barren)}, smoothstep(1380.0, 1720.0, band));
  c *= (0.68 + 0.64 * nFine) * (0.8 + 0.4 * crowns) * (0.7 + 0.6 * nMid) * (0.88 + 0.24 * nLow);
  c *= mix(0.76, 1.0, n.y * n.y);

  float steep = smoothstep(0.8, 0.6, n.y + (nFine - 0.5) * 0.14 + (nMid - 0.5) * 0.1);
  float red = smoothstep(0.45, 0.7, nLow) * smoothstep(900.0, 1500.0, h);
  vec3 rock = mix(${glslColour(P.rock)}, ${glslColour(P.rockRed)}, red) * (0.78 + 0.44 * nFine);
  c = mix(c, rock, steep);
  c = mix(${glslColour(P.basalt)}, c, smoothstep(1.0, 14.0, h + (nMid - 0.5) * 10.0));
  c = mix(${glslColour(P.seabed)}, c, smoothstep(-6.0, 0.5, h));

  float town = (1.0 - smoothstep(3500.0, 12000.0, length(p.xz))) *
    (1.0 - smoothstep(380.0, 780.0, h));
  float village = smoothstep(0.5, 0.68, secFbm2(p.xz / 1700.0 + 91.0)) *
    (1.0 - smoothstep(250.0, 620.0, h)) * 0.6;
  float quarter = 0.35 + 0.65 * smoothstep(0.3, 0.7, secFbm2(p.xz / 420.0 + 57.0));
  float density = max(town, village * 0.5) * quarter * smoothstep(0.82, 0.94, n.y) *
    smoothstep(2.0, 20.0, h);
  c = mix(c, ${glslColour(P.urban)} * (0.8 + 0.4 * nFine), min(density * 0.6, 0.3));
  vec2 cell = p.xz / HOUSE_CELL_M;
  vec2 id = floor(cell);
  vec2 rnd = secHash22(id);
  vec2 shape = secHash22(id + 17.0);
  vec2 q = abs(fract(cell) - 0.5 - (shape - 0.5) * 0.3) - (0.17 + 0.16 * shape.yx);
  float px = footprint / HOUSE_CELL_M;
  float house = step(rnd.x, density) * (1.0 - smoothstep(-px, px, max(q.x, q.y)));
  float blur = smoothstep(0.2, 0.8, px);
  float fromBay = length(max(abs(p.xz) - uBdBay.xy, 0.0));
  float cover = mix(house, density * 0.36, blur) * smoothstep(uBdBay.z, uBdBay.w, fromBay);
  vec3 houseColour = mix(${glslColour(P.wall)}, ${glslColour(P.roof)},
    mix(step(0.4, rnd.y), 0.6, blur));
  c = mix(c, houseColour * (0.8 + 0.3 * shape.x), cover);

  c *= mix(0.42, 1.0, relief.a);

  float inBand = smoothstep(uBdCloud.x - 60.0, uBdCloud.x + 260.0, band) *
    (1.0 - smoothstep(uBdCloud.y, uBdCloud.y + 160.0, band));
  float wisps = smoothstep(0.35, 0.75, secFbm2(p.xz / 900.0 + 13.0));
  float mist = inBand * relief.g * relief.g * mix(0.45, 1.0, wisps) * uBdCloud.z;
  return BdSurface(c, n, mist);
}
`;

/** Build the relief texture from buildReliefPixels output. */
export function createReliefTexture(pixels: Uint8Array, grid: BackdropGrid): DataTexture {
  const texture = new DataTexture(pixels, grid.cols, grid.rows, RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Create the uniforms of the backdrop material. */
export function createBackdropUniforms(relief: DataTexture, grid: BackdropGrid): BackdropUniforms {
  const half = grid.cellM / 2;
  return {
    uBdReliefMap: { value: relief },
    uBdRelief: {
      value: new Vector4(
        grid.x0 - half,
        grid.z0 - half,
        1 / (grid.cols * grid.cellM),
        1 / (grid.rows * grid.cellM),
      ),
    },
    uBdBay: { value: new Vector4(0, 0, 0, 1) },
    uBdCloud: { value: new Vector4(900, 1350, 0.6, 0) },
    uBdCloudColor: { value: new Color(1, 1, 1) },
  };
}

/**
 * Lit material for the island tiles and the apron. Create it after the sky layer has set up
 * the scene fog: the fog code is chosen once, see farFogFragment.
 */
export function createBackdropMaterial(uniforms: BackdropUniforms): MeshLambertMaterial {
  const material = new MeshLambertMaterial();
  const fog = farFogFragment();
  return extendMaterial(material, {
    key: 'backdrop-island',
    uniforms,
    edit(shader) {
      shader.vertexShader = insertAfter(
        insertAfter(shader.vertexShader, 'common', VERTEX_PARS),
        'project_vertex',
        VERTEX_MAIN,
      );
      let fragment = insertAfter(shader.fragmentShader, 'common', FRAGMENT_PARS);
      fragment = insertAfter(
        fragment,
        'color_fragment',
        SURFACE_MAIN,
      );
      fragment = insertAfter(
        fragment,
        'normal_fragment_begin',
        'normal = normalize((viewMatrix * vec4(bdS.normal, 0.0)).xyz);',
      );
      fragment = insertBefore(
        fragment,
        'opaque_fragment',
        'outgoingLight = mix(outgoingLight, uBdCloudColor, bdS.mist);',
      );
      shader.fragmentShader = replaceChunk(fragment, 'fog_fragment', fog);
    },
  });
}
