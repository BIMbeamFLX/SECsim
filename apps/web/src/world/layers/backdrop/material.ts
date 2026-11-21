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
  RedFormat,
  RGBAFormat,
  RGFormat,
  Vector4,
  type IUniform,
} from 'three';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { extendMaterial, insertAfter, insertBefore, replaceChunk } from '../../../render/shader';
import type { BackdropGrid, TownGrid } from './format';
import { farFogFragment } from './haze';

type Rgb = readonly [number, number, number];

/**
 * Ground colours, sRGB 0..1, tuned by eye against the detailed terrain so both read as one
 * landscape from afar: scrub below, forest above, heath and bare ground near the summits.
 */
export const BACKDROP_PALETTE = {
  scrub: [0.45, 0.46, 0.28],
  /** Lower slopes next to the bay, matched to the detailed terrain. */
  lush: [0.3, 0.35, 0.2],
  forest: [0.18, 0.31, 0.16],
  grass: [0.36, 0.44, 0.25],
  laurel: [0.12, 0.24, 0.13],
  heath: [0.31, 0.34, 0.2],
  barren: [0.5, 0.42, 0.29],
  /** Laurisilva canopy: sunlit crowns, the dense body and the gaps between crowns. */
  laurelLit: [0.14, 0.24, 0.11],
  laurelBody: [0.075, 0.15, 0.075],
  laurelGap: [0.035, 0.065, 0.04],
  /** Planted forest (eucalyptus, pine): greyer and lighter than the laurel. */
  plantation: [0.15, 0.21, 0.115],
  /** Upland grass, broom and heather of the plateaus and the summit massif. */
  upland: [0.47, 0.43, 0.27],
  /** Dry grass and bare soil of terraced plots near the bay. */
  dry: [0.46, 0.43, 0.29],
  soil: [0.4, 0.31, 0.22],
  rock: [0.38, 0.35, 0.33],
  rockRed: [0.44, 0.29, 0.22],
  basalt: [0.17, 0.16, 0.16],
  seabed: [0.1, 0.2, 0.26],
  urban: [0.5, 0.49, 0.45],
  wall: [0.94, 0.93, 0.89],
  roof: [0.64, 0.36, 0.25],
  roofDark: [0.5, 0.3, 0.23],
  roofGrey: [0.66, 0.64, 0.6],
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
  /** Buildings per cell around the bay (red channel, count / 255), or a dummy. */
  uBdTownMap: IUniform<DataTexture>;
  /** xy = world position of the map's corner, zw = 1 / world size; 0 without one. */
  uBdTown: IUniform<Vector4>;
  /** Share of windows that are lit, 0..1 (see litWindowShare of the buildings). */
  uBdLit: IUniform<number>;
  /** Landcover weights (cover.ts): R laurel, G forest, B rock, A grass; or a dummy. */
  uBdCoverMap: IUniform<DataTexture>;
  /** xy = world position of the map's corner, zw = 1 / world size; zw 0 without a map. */
  uBdCover: IUniform<Vector4>;
  /**
   * 1 if the town map's green channel marks where its raster is complete (the collage cores);
   * outside them the material paints its own scattered settlement. 0 trusts the red channel.
   */
  uBdCoreMask: IUniform<number>;
}

/** Buildings per raster cell that count as fully built-up. */
export const TOWN_FULL_COUNT = 3;
/** Distance from the bay over which the ground keeps the lusher tone of the bay. */
export const LUSH_REACH_M = { full: 500, end: 3500 } as const;
/** Distance from the bay over which the grey of the settlement fades in, metres. */
export const TOWN_TINT_FADE_M = { start: 60, full: 420 } as const;
/**
 * Distance from the bay over which the landcover map takes over from the plain ground colour:
 * at the bay edge the island must match the terrain's edge colour (BACKDROP_GROUND_GLSL).
 */
export const COVER_FADE_M = { start: 120, full: 650 } as const;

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


/**
 * GLSL: ground colour of the distant island without settlement, cloud and relief shade, and the
 * noise values the backdrop reuses. Needs NOISE_GLSL. The terrain blends into it at the edge of
 * the bay, so both meet in the same colour.
 */
export const BACKDROP_GROUND_GLSL = /* glsl */ `
struct BdGround {
  vec3 colour;
  vec3 normal;
  float nLow;
  float nMid;
  float nFine;
  float band;
};

BdGround bdGround(vec3 p, vec3 n, float footprint, float fromBay) {
  float h = p.y;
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
  float nearBay = 1.0 - smoothstep(${LUSH_REACH_M.full.toFixed(1)},
    ${LUSH_REACH_M.end.toFixed(1)}, fromBay);
  vec3 low = mix(${glslColour(P.scrub)}, ${glslColour(P.lush)},
    nearBay * (0.7 + 0.3 * nMid));
  // Terraced plots on the lower slopes: dry grass, bare soil and crops in patches.
  float plots = smoothstep(0.48, 0.62, secFbm2(p.xz / 140.0 + 77.0))
    * (1.0 - smoothstep(350.0, 700.0, h));
  low = mix(low, mix(${glslColour(P.dry)}, ${glslColour(P.soil)}, nFine), plots * 0.6);
  vec3 c = mix(low, ${glslColour(P.forest)}, smoothstep(180.0, 480.0, band));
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
  return BdGround(c, n, nLow, nMid, nFine, band);
}
`;

const FRAGMENT_PARS = /* glsl */ `
varying vec3 vBdWorld;
uniform sampler2D uBdReliefMap;
uniform vec4 uBdRelief;
uniform vec4 uBdCloud;
uniform vec4 uBdBay;
uniform vec3 uBdCloudColor;
uniform sampler2D uBdTownMap;
uniform vec4 uBdTown;
uniform float uBdLit;
uniform sampler2D uBdCoverMap;
uniform vec4 uBdCover;
uniform float uBdCoreMask;
${NOISE_GLSL}
${BACKDROP_GROUND_GLSL}
#define HOUSE_CELL_M 17.0

// Landcover of the collage over the ground colour: dense laurel canopy, planted forest,
// upland grass and rock. The map position is jittered so its 25 m cells never show.
vec3 bdCoverColour(vec3 c, vec3 p, inout vec3 n, float footprint, float fromBay, BdGround g) {
  if (uBdCover.z <= 0.0) return c;
  float on = smoothstep(${COVER_FADE_M.start.toFixed(1)}, ${COVER_FADE_M.full.toFixed(1)},
    fromBay);
  if (on <= 0.0) return c;
  vec2 jitter = vec2(secNoise2(p.xz / 70.0 + 5.1), secNoise2(p.xz / 70.0 + 41.3)) - 0.5;
  vec4 w = texture2D(uBdCoverMap, (p.xz + jitter * 80.0 - uBdCover.xy) * uBdCover.zw);
  // Ragged edges: the share decides against noise instead of fading linearly.
  float edge = g.nMid * 0.5 + g.nFine * 0.3 + 0.1;
  w = smoothstep(edge - 0.28, edge + 0.28, w);
  // Crowns only where a pixel is small enough to show them; clumps of trees everywhere.
  float crownFade = 1.0 - smoothstep(2.0, 9.0, footprint);
  float crowns = 0.5;
  if (crownFade > 0.0) {
    crowns = mix(0.5, secNoise2(p.xz / 9.0 + 3.3) * 0.6 + secNoise2(p.xz / 4.0) * 0.4,
      crownFade);
  }
  float clumps = secNoise2(p.xz / 55.0 + 17.0);
  vec3 laurel = mix(${glslColour(P.laurelGap)}, ${glslColour(P.laurelBody)},
    smoothstep(0.2, 0.55, crowns + (clumps - 0.5) * 0.5));
  laurel = mix(laurel, ${glslColour(P.laurelLit)}, smoothstep(0.55, 0.85, crowns) * 0.8);
  laurel *= 0.85 + 0.3 * g.nMid;
  vec3 forest = ${glslColour(P.plantation)} * (0.72 + 0.5 * crowns) * (0.85 + 0.3 * clumps);
  // Grass: terraces and pasture low down, heath and broom on the plateaus and summits.
  vec3 pasture = mix(${glslColour(P.lush)}, ${glslColour(P.dry)}, g.nFine * 0.6);
  vec3 heath = mix(${glslColour(P.upland)}, ${glslColour(P.heath)}, g.nMid);
  vec3 upland = mix(pasture, heath, smoothstep(650.0, 1150.0, g.band)) * (0.8 + 0.4 * g.nFine);
  vec3 rock = mix(${glslColour(P.rock)}, ${glslColour(P.rockRed)}, smoothstep(0.4, 0.7, g.nLow)) *
    (0.75 + 0.45 * g.nFine);
  // The forest classes cover steep slopes too; only cliffs stay bare.
  float cliff = smoothstep(0.62, 0.5, n.y + (g.nMid - 0.5) * 0.2);
  vec3 cover = c;
  cover = mix(cover, upland, w.a);
  cover = mix(cover, forest, w.g);
  cover = mix(cover, laurel, w.r);
  float bare = max(w.b * smoothstep(0.97, 0.8, n.y + (g.nMid - 0.5) * 0.3), cliff);
  cover = mix(cover, rock, bare);
  // Canopy relief: crowns tilt the normal a little where the forest is dense.
  float canopy = max(w.r, w.g) * crownFade;
  if (canopy > 0.0) {
    vec2 tilt = vec2(secNoise2(p.xz / 6.0 + 1.3), secNoise2(p.xz / 6.0 + 8.8)) - 0.5;
    n = normalize(n + vec3(tilt.x, 0.0, tilt.y) * 0.5 * canopy);
  }
  return mix(c, cover, on);
}

struct BdSurface {
  vec3 albedo;
  vec3 normal;
  float mist;
  vec3 glow;
};

BdSurface bdSurface(vec3 p) {
  vec4 relief = texture2D(uBdReliefMap, (p.xz - uBdRelief.xy) * uBdRelief.zw);
  vec2 nxz = relief.rb * 2.0 - 1.0;
  vec3 n = vec3(nxz.x, sqrt(max(1.0 - dot(nxz, nxz), 0.01)), nxz.y);
  float h = p.y;
  float footprint = sqrt(length(dFdx(p.xz)) * length(dFdy(p.xz)));
  float fromBay = length(max(abs(p.xz) - uBdBay.xy, 0.0));
  BdGround g = bdGround(p, n, footprint, fromBay);
  n = g.normal;
  vec3 c = bdCoverColour(g.colour, p, n, footprint, fromBay, g);
  float nFine = g.nFine;
  float band = g.band;

  float town = (1.0 - smoothstep(3500.0, 12000.0, length(p.xz))) *
    (1.0 - smoothstep(380.0, 780.0, h));
  float village = smoothstep(0.5, 0.68, secFbm2(p.xz / 1700.0 + 91.0)) *
    (1.0 - smoothstep(250.0, 620.0, h)) * 0.6;
  float quarter = 0.35 + 0.65 * smoothstep(0.3, 0.7, secFbm2(p.xz / 420.0 + 57.0));
  float density = max(town, village * 0.5) * quarter * smoothstep(0.82, 0.94, n.y) *
    smoothstep(2.0, 20.0, h);
  vec2 tuv = (p.xz - uBdTown.xy) * uBdTown.zw;
  vec2 tin = min(tuv, 1.0 - tuv);
  float mapped = smoothstep(0.0, 0.04, min(tin.x, tin.y)) * step(1e-9, uBdTown.z);
  vec2 townTex = texture2D(uBdTownMap, tuv).rg;
  mapped *= uBdCoreMask > 0.5 ? step(0.5, townTex.g) : 1.0;
  float counted = townTex.r * ${(255 / TOWN_FULL_COUNT).toFixed(2)};
  density = mix(density, clamp(counted, 0.0, 1.0) * smoothstep(1.0, 6.0, h), mapped);
  // Next to the bay the ground matches the detailed terrain; the built-up grey comes later.
  float townTint = smoothstep(${TOWN_TINT_FADE_M.start.toFixed(1)},
    ${TOWN_TINT_FADE_M.full.toFixed(1)}, fromBay);
  c = mix(c, ${glslColour(P.urban)} * (0.8 + 0.4 * nFine), min(density * 0.6, 0.32) * townTint);
  vec2 cell = p.xz / HOUSE_CELL_M;
  vec2 id = floor(cell);
  vec2 rnd = secHash22(id);
  vec2 shape = secHash22(id + 17.0);
  vec2 q = abs(fract(cell) - 0.5 - (shape - 0.5) * 0.3) - (0.17 + 0.16 * shape.yx);
  float px = footprint / HOUSE_CELL_M;
  float house = step(rnd.x, density) * (1.0 - smoothstep(-px, px, max(q.x, q.y)));
  float blur = smoothstep(0.2, 0.8, px);
  float cover = mix(house, density * 0.36, blur) * smoothstep(uBdBay.z, uBdBay.w, fromBay);
  vec3 tiles = mix(${glslColour(P.roof)}, ${glslColour(P.roofDark)}, shape.y);
  tiles = mix(tiles, ${glslColour(P.roofGrey)}, step(0.86, rnd.y));
  float lit = step(0.0, q.y + 0.07) * (1.0 - blur);
  vec3 houseColour = mix(tiles * (0.85 + 0.3 * shape.x), ${glslColour(P.wall)},
    mix(lit, 0.3, blur));
  c = mix(c, houseColour, cover);
  float pane = 1.0 - smoothstep(-px, px, max(q.x, q.y) + 0.06);
  float window = step(shape.y, uBdLit * 1.6) * pane * step(rnd.x, density);
  vec3 glow = vec3(1.0, 0.62, 0.3) * mix(window, density * uBdLit * 0.3, blur) *
    smoothstep(uBdBay.z, uBdBay.w, fromBay) * 0.55;

  c *= mix(0.42, 1.0, relief.a);

  float inBand = smoothstep(uBdCloud.x - 60.0, uBdCloud.x + 260.0, band) *
    (1.0 - smoothstep(uBdCloud.y, uBdCloud.y + 160.0, band));
  float wisps = smoothstep(0.35, 0.75, secFbm2(p.xz / 900.0 + 13.0));
  float mist = inBand * relief.g * relief.g * mix(0.45, 1.0, wisps) * uBdCloud.z;
  return BdSurface(c, n, mist, glow * (1.0 - mist));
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

/**
 * Texture of the settlement raster (red: buildings per cell); a single empty texel without
 * one. With core rectangles the green channel is 255 in cells whose centre lies in a core.
 */
export function createTownTexture(
  town: TownGrid | null,
  cores: readonly (readonly [number, number, number, number])[] = [],
): DataTexture {
  if (town && cores.length > 0) {
    const pixels = new Uint8Array(town.cols * town.rows * 2);
    for (let i = 0; i < town.counts.length; i += 1) pixels[i * 2] = town.counts[i];
    // Cells whose centre lies in a core: from the first centre at or after the rectangle's
    // start to the last one at or before its end.
    const first = (edge: number, origin: number): number =>
      Math.max(Math.ceil((edge - origin) / town.cellM - 0.5), 0);
    const last = (edge: number, origin: number, count: number): number =>
      Math.min(Math.floor((edge - origin) / town.cellM - 0.5), count - 1);
    for (const [x0, z0, x1, z1] of cores) {
      for (let row = first(z0, town.z0); row <= last(z1, town.z0, town.rows); row += 1) {
        for (let col = first(x0, town.x0); col <= last(x1, town.x0, town.cols); col += 1) {
          pixels[(row * town.cols + col) * 2 + 1] = 255;
        }
      }
    }
    const texture = new DataTexture(pixels, town.cols, town.rows, RGFormat);
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    return texture;
  }
  const texture = town
    ? new DataTexture(town.counts, town.cols, town.rows, RedFormat)
    : new DataTexture(new Uint8Array(1), 1, 1, RedFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** Texture of the landcover weights (cover.ts); a single empty texel without one. */
export function createCoverTexture(pixels: Uint8Array | null, cols = 1, rows = 1): DataTexture {
  const texture = new DataTexture(pixels ?? new Uint8Array(4), cols, rows, RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Map box of a raster whose texel centres are the nodes of grid (corner, 1 / size). */
export function nodeMapBox(
  grid: Pick<BackdropGrid, 'cols' | 'rows' | 'cellM' | 'x0' | 'z0'>,
): Vector4 {
  const half = grid.cellM / 2;
  return new Vector4(
    grid.x0 - half,
    grid.z0 - half,
    1 / (grid.cols * grid.cellM),
    1 / (grid.rows * grid.cellM),
  );
}

/** Create the uniforms of the backdrop material; townMap is createTownTexture's. */
export function createBackdropUniforms(
  relief: DataTexture,
  grid: BackdropGrid,
  townMap: DataTexture,
  town: TownGrid | null = null,
  coverMap: DataTexture | null = null,
): BackdropUniforms {
  const townBox = town
    ? new Vector4(
        town.x0,
        town.z0,
        1 / (town.cols * town.cellM),
        1 / (town.rows * town.cellM),
      )
    : new Vector4(0, 0, 0, 0);
  return {
    uBdTownMap: { value: townMap },
    uBdLit: { value: 0 },
    uBdTown: { value: townBox },
    uBdReliefMap: { value: relief },
    uBdRelief: { value: nodeMapBox(grid) },
    uBdCoverMap: { value: coverMap ?? createCoverTexture(null) },
    uBdCover: { value: coverMap ? nodeMapBox(grid) : new Vector4(0, 0, 0, 0) },
    uBdCoreMask: { value: 0 },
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
      fragment = insertAfter(
        fragment,
        'emissivemap_fragment',
        'totalEmissiveRadiance += bdS.glow;',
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
