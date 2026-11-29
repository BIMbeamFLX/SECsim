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
  Vector3,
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
  /**
   * Bare basalt, dark grey-brown; red-brown only high up, where the tuff beds crop out. Blue
   * stays below green: under the blue sky light a warm grey with equal green and blue turns
   * mauve, which read as pink rock from afar.
   */
  rock: [0.28, 0.27, 0.23],
  rockRed: [0.35, 0.26, 0.17],
  basalt: [0.17, 0.16, 0.16],
  /** Cliff faces: grey basalt flows, their dark joints and red-brown tuff between them. */
  cliffBasalt: [0.28, 0.27, 0.235],
  cliffDark: [0.15, 0.145, 0.125],
  tuff: [0.4, 0.28, 0.17],
  ochre: [0.48, 0.42, 0.33],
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
  /** Baked shading per node (shade.ts): R openness, G curvature, B rock, A 1 if baked. */
  uBdShadeMap: IUniform<DataTexture>;
  /** Half-float heights per node (shade.ts) for the ridge shadows. */
  uBdHeightMap: IUniform<DataTexture>;
  /** Unit vector towards the key light (sun, or moon at night). */
  uBdKeyDir: IUniform<Vector3>;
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

/**
 * Erosion detail below the 25 m raster: gullies and spurs along the fall line (spacing per
 * octave, metres) and how far they tilt the normal. They fade out where a pixel is wider than
 * a quarter of the spacing and on slopes flatter than gentle.
 */
export const GULLIES = { coarseM: 120, fineM: 42, tilt: 1.1, fineTilt: 0.5 } as const;
/**
 * Ridge shadow trace towards the key light: first step and growth, metres. The number of
 * steps is per tier (BackdropDetail); 8 steps reach about 2.3 km.
 */
export const RIDGE_SHADOW = { firstM: 30, growth: 1.85, biasM: 4 } as const;

/** Per-tier cost of the island material. */
export interface BackdropDetail {
  /** Steps of the ridge shadow trace; 0 turns the shadows off. */
  shadowSteps: number;
  /** Whether the fine gully octave is drawn. */
  fineGullies: boolean;
}

/** Full detail: what the material draws without a tier. */
export const FULL_DETAIL: BackdropDetail = { shadowSteps: 8, fineGullies: true };
/**
 * Close-up ground detail of the island: full while a pixel is narrower than fullM, gone at
 * fadeM (metres per pixel; about 100 and 400 m from the camera at 720p and 70 degrees, less
 * on ground seen edge-on). The finest
 * octave (tufts, stones) fades from fineM to fullM, before it would shimmer.
 */
export const NEAR_GROUND = { fineM: 0.05, fullM: 0.1, fadeM: 0.45 } as const;
/** Raster slope (1 - normal.y) where faces start to turn to bare rock, and where they are. */
export const STEEP_ROCK = { start: 0.34, full: 0.52 } as const;
/** Spacing of the lava flow banks and of their thin ledges in cliff faces, metres. */
export const STRATA_M = { banks: 38, ledges: 11 } as const;

/**
 * Camera distance over which the mist of the cloud band builds up on the ground, metres:
 * close ground stays clear, as it does when one stands inside the belt.
 */
export const MIST_NEAR_M = { start: 120, end: 1500 } as const;
/** Mist taken away when the ground is seen from above: view elevation (sine) and share. */
export const MIST_STEEP = { start: 0.25, end: 0.7, share: 0.65 } as const;
/**
 * Shift of the mist noise per metre of height (x, z): a steep slope crosses the wisps as a flat
 * one does, instead of smearing them into streaks along its fall line.
 */
export const MIST_SHEAR = { x: 0.8, z: 0.6 } as const;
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
  float crownFade = 1.0 - smoothstep(1.5, 7.0, footprint);
  float crowns = crownFade > 0.0 ? mix(0.5, secNoise3(p / 7.0), crownFade) : 0.5;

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

/**
 * GLSL: share of the cloud colour over the ground at p (0..1). band is the ground height with
 * the colour noise of bdGround, cover the cloud cover from the relief map (G). Ground and roads
 * both call it, so a road inside the band is exactly as misty as the slope it crosses. Needs
 * NOISE_GLSL, uBdCloud and cameraPosition.
 */
export const MIST_GLSL = /* glsl */ `
float bdMist(vec3 p, float band, float cover) {
  float inBand = smoothstep(uBdCloud.x - 60.0, uBdCloud.x + 260.0, band) *
    (1.0 - smoothstep(uBdCloud.y, uBdCloud.y + 160.0, band));
  // Mist is cloud seen through depth: thin on the ground around the camera, full far off, so
  // standing in the belt (on a pass) the slopes nearby keep their colour and the cloud thickens
  // with distance instead of whitening the ground like a flat slab.
  vec3 toCamera = cameraPosition - p;
  float range = length(toCamera);
  float seen = smoothstep(${MIST_NEAR_M.start.toFixed(1)}, ${MIST_NEAR_M.end.toFixed(1)}, range);
  // Looked at steeply from above, the line of sight crosses the belt on a short path: the
  // ground shows through and the cloud itself (puffs, deck) carries the white, so the slopes
  // do not read as snow.
  seen *= 1.0 - ${MIST_STEEP.share.toFixed(2)} *
    smoothstep(${MIST_STEEP.start.toFixed(2)}, ${MIST_STEEP.end.toFixed(2)}, toCamera.y / range);
  float mist = inBand * cover * cover * uBdCloud.z * seen;
  if (mist > 0.002) {
    // Wisps at two scales: banks of a kilometre torn into shreds of a few hundred metres. The
    // height shifts the noise too: on a steep face seen from above, a pattern of x and z alone
    // would stretch down the fall line into streaks like smoke.
    vec2 q = p.xz + vec2(${MIST_SHEAR.x.toFixed(2)}, ${MIST_SHEAR.z.toFixed(2)}) * p.y;
    mist *= mix(0.45, 1.0, smoothstep(0.35, 0.75, secFbm2(q / 900.0 + 13.0))) *
      mix(0.55, 1.0, smoothstep(0.3, 0.7, secFbm2(q / 260.0 + 41.0)));
  }
  return mist;
}

/**
 * The mist band height of bdGround (ground height plus its colour noise) for a point off the
 * terrain mesh, such as a road on it; footprint as in bdSurface.
 */
float bdMistBand(vec3 p, float footprint) {
  float mid = 1.0 - smoothstep(40.0, 200.0, footprint);
  float nLow = secFbm2(p.xz / 2300.0);
  float nMid = mix(0.5, secFbm2(p.xz / 310.0 + 31.7), mid);
  return p.y + (nMid - 0.5) * 260.0 + (nLow - 0.5) * 240.0;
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
uniform sampler2D uBdShadeMap;
uniform sampler2D uBdHeightMap;
uniform vec3 uBdKeyDir;
${NOISE_GLSL}
${BACKDROP_GROUND_GLSL}
${MIST_GLSL}
#define HOUSE_CELL_M 17.0

// Landcover of the collage over the ground colour: dense laurel canopy, planted forest,
// upland grass and rock. The map position is jittered so its 25 m cells never show. rasterNy
// is the up component of the raster normal: cliffs follow it, not the shading detail in n.
// wooded returns the share of laurel and planted forest (0 without a cover map).
vec3 bdCoverColour(vec3 c, vec3 p, inout vec3 n, float rasterNy, float footprint,
    float fromBay, BdGround g, out float wooded) {
  wooded = 0.0;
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
    crowns = mix(0.5, secNoise3(p / 9.0 + 3.3) * 0.6 + secNoise3(p / 3.1) * 0.4, crownFade);
  }
  float clumps = secNoise2(p.xz / 55.0 + 17.0);
  vec3 laurel = mix(${glslColour(P.laurelGap)}, ${glslColour(P.laurelBody)},
    smoothstep(0.2, 0.55, crowns + (clumps - 0.5) * 0.5));
  laurel = mix(laurel, ${glslColour(P.laurelLit)}, smoothstep(0.55, 0.85, crowns) * 0.6);
  laurel *= 0.85 + 0.3 * g.nMid;
  vec3 forest = ${glslColour(P.plantation)} * (0.72 + 0.5 * crowns) * (0.85 + 0.3 * clumps);
  // Grass: terraces and pasture low down, heath and broom on the plateaus and summits.
  vec3 pasture = mix(${glslColour(P.lush)}, ${glslColour(P.dry)}, g.nFine * 0.6);
  vec3 heath = mix(${glslColour(P.upland)}, ${glslColour(P.heath)}, g.nMid);
  vec3 upland = mix(pasture, heath, smoothstep(650.0, 1150.0, g.band)) * (0.8 + 0.4 * g.nFine);
  vec3 rock = mix(${glslColour(P.rock)}, ${glslColour(P.rockRed)},
    0.35 * smoothstep(0.4, 0.7, g.nLow) * smoothstep(800.0, 1400.0, p.y)) *
    (0.75 + 0.45 * g.nFine);
  // The forest classes cover steep slopes too; only cliffs stay bare, and under laurel or
  // planted forest only some of them (the filler is steeper than the real island).
  float cliff = smoothstep(0.56, 0.44, rasterNy + (g.nMid - 0.5) * 0.2) *
    (1.0 - 0.55 * max(w.r, w.g));
  vec3 cover = c;
  cover = mix(cover, upland, w.a);
  cover = mix(cover, forest, w.g);
  cover = mix(cover, laurel, w.r);
  float bare = max(w.b * smoothstep(0.97, 0.8, rasterNy + (g.nMid - 0.5) * 0.3), cliff);
  cover = mix(cover, rock, bare);
  // Canopy relief: crowns tilt the normal a little where the forest is dense.
  wooded = max(w.r, w.g) * on;
  float canopy = max(w.r, w.g) * crownFade;
  if (canopy > 0.0) {
    vec2 tilt = vec2(secNoise3(p / 6.0 + 1.3), secNoise3(p / 6.0 + 8.8)) - 0.5;
    n = normalize(n + vec3(tilt.x, 0.0, tilt.y) * 0.5 * canopy);
  }
  return mix(c, cover, on);
}

// Gullies and spurs along the fall line, finer than the raster: stripes stretched downhill,
// blended over six fixed orientations by how well each follows the fall line, so the pattern
// bends with the slope without swirling. x = tilt along the fall's left side, y = floor 0..1.
vec2 bdFlow(vec2 p, vec2 fall, float spacing, float detail) {
  vec2 acc = vec2(0.0);
  float wsum = 1e-4;
  for (int k = 0; k < 6; k++) {
    float a = float(k) * 0.5235988;
    vec2 d = vec2(cos(a), sin(a));
    float c = dot(d, fall);
    float w = c * c;
    w *= w;
    w *= w;
    float along = dot(p, d) / spacing;
    float across = dot(p, vec2(-d.y, d.x)) / spacing;
    float o = float(k) * 7.31;
    float warp = secNoise2(vec2(along * 0.11, across * 0.38) + o);
    float amp = mix(0.75, smoothstep(0.15, 0.8,
      secNoise2(vec2(along * 0.17, across * 0.29) + o + 11.0)), detail);
    float phase = 6.2831853 * (across + warp * 2.6);
    float low = 0.5 - 0.5 * cos(phase);
    acc += w * amp * vec2(sin(phase) * sign(c), low * low * low);
    wsum += w;
  }
  return acc / wsum;
}

// Rock colour. On gentle ground mottled scoria, tuff and grey basalt; on walls (wall -> 1)
// grey basalt banks with dark joints and red-brown tuff between them, bent a little so they
// read as old lava flows. The banks average out where pixels are large.
vec3 bdCliff(vec3 p, float footprint, BdGround g, float wall) {
  float layer = p.y + (secNoise2(p.xz / 520.0) - 0.5) * 90.0 + (g.nMid - 0.5) * 26.0;
  float banks = fract(layer / ${STRATA_M.banks.toFixed(1)});
  float ledges = fract(layer / ${STRATA_M.ledges.toFixed(1)} + 0.37);
  float near = 1.0 - smoothstep(${(STRATA_M.banks / 6).toFixed(1)},
    ${(STRATA_M.banks / 2.5).toFixed(1)}, footprint);
  float fine = 1.0 - smoothstep(${(STRATA_M.ledges / 6).toFixed(1)},
    ${(STRATA_M.ledges / 2.5).toFixed(1)}, footprint);
  vec3 basalt = mix(${glslColour(P.cliffDark)}, ${glslColour(P.cliffBasalt)},
    0.45 + 0.55 * g.nFine);
  vec3 tuff = mix(mix(${glslColour(P.tuff)}, ${glslColour(P.ochre)}, g.nMid), basalt, 0.5);
  // Soft-edged tuff beds that pinch out along the wall, so no band runs like a ruled line.
  float tuffBand = smoothstep(0.46, 0.62, banks) * (1.0 - smoothstep(0.7, 0.9, banks)) *
    smoothstep(0.3, 0.62, secNoise2(p.xz / 170.0 + layer * 0.004 + 3.7));
  float patches = smoothstep(0.3, 0.7, g.nMid * 0.6 + g.nLow * 0.4);
  float share = mix(patches * 0.3, mix(0.2, tuffBand, near) * (0.4 + 0.45 * g.nLow), wall);
  // Red tuff beds belong to the summit massif; lower walls are mostly grey basalt flows.
  share *= mix(0.35, 1.0, smoothstep(500.0, 1200.0, p.y));
  vec3 rock = mix(basalt, tuff, share);
  rock *= 1.0 - 0.14 * smoothstep(0.74, 0.96, ledges) * fine * wall;
  return rock;
}

// Share of the key light that reaches p past the ridges: a short trace over the height map.
float bdRidgeShadow(vec3 p) {
  vec3 k = uBdKeyDir;
  float level = length(k.xz);
  if (BD_SHADOW_STEPS == 0 || k.y <= 0.0 || level < 1e-3) return 1.0;
  vec2 dir = k.xz / level;
  float rise = k.y / level;
  float lit = 1.0;
  float d = ${RIDGE_SHADOW.firstM.toFixed(1)};
  for (int i = 0; i < BD_SHADOW_STEPS; i++) {
    vec2 q = (p.xz + dir * d - uBdRelief.xy) * uBdRelief.zw;
    float h = texture2D(uBdHeightMap, q).r;
    float ray = p.y + ${RIDGE_SHADOW.biasM.toFixed(1)} + d * rise;
    lit = min(lit, clamp(0.5 + (ray - h) / (0.07 * d + 6.0), 0.0, 1.0));
    d *= ${RIDGE_SHADOW.growth.toFixed(2)};
  }
  return lit;
}

// Ground a few hundred metres from the camera: grass in tufts with light dry blades and dark
// hollows; a mosaic of fern and bramble (dark), straw-coloured dry grass and red-brown erosion
// scars a few metres across, so a slope beside the road is not one flat colour; loose stones
// on slopes; and normal relief strong enough to catch the light. 3D noise, so a steep cut reads
// as broken ground instead of streaks. Fades out where a pixel is wider than NEAR_GROUND.fadeM.
vec3 bdNearGround(vec3 c, vec3 p, inout vec3 n, float footprint, float slope, float wooded,
    float bare, float detailOn) {
  float on = (1.0 - smoothstep(${NEAR_GROUND.fullM.toFixed(2)}, ${NEAR_GROUND.fadeM.toFixed(2)},
    footprint)) * detailOn;
  if (on <= 0.0) return c;
  float fine = 1.0 - smoothstep(${NEAR_GROUND.fineM.toFixed(2)}, ${NEAR_GROUND.fullM.toFixed(2)},
    footprint);
  // Four noise lookups in all: the ground under the camera covers much of the screen.
  float n1 = secNoise3(p / 1.7 + 3.0);
  float n2 = secNoise3(p / 0.6 + 9.0);
  float n3 = secNoise3(p / 4.5 + 15.0);
  float n4 = secNoise3(p / 10.0 + 21.0);
  float tuft = mix(n1, n1 * 0.55 + n2 * 0.45, fine);
  float body = smoothstep(0.2, 0.8, tuft);
  float growth = (1.0 - bare);
  // Patches a few metres across, broken up by the tuft octave and gone before a pixel is wide
  // enough to show them as a print; wide thresholds, as sharp ones turn the value noise into
  // camouflage.
  float mosaic = 1.0 - smoothstep(0.03, 0.12, footprint);
  float ferns = smoothstep(0.4, 0.78, n3 * 0.7 + n1 * 0.3) * growth * mosaic;
  float straw = smoothstep(0.4, 0.8, n4 * 0.7 + n1 * 0.3) * (1.0 - smoothstep(0.4, 0.7, n3)) *
    (1.0 - wooded * 0.7) * growth * mosaic;
  float soil = smoothstep(0.66, 0.84, n4 * 0.6 + (1.0 - n3) * 0.4) * (1.0 - wooded * 0.8) *
    growth * smoothstep(0.08, 0.3, slope);
  float stones = smoothstep(0.78, 0.9, n2) * smoothstep(0.58, 0.8, n3) *
    smoothstep(0.2, 0.45, slope) * fine;
  // Strong tufts close by, the old gentle mottle further out (from the air strong tufts read
  // as spots).
  float close = 1.0 - smoothstep(0.035, 0.11, footprint);
  vec3 near = c * (1.0 + (body - 0.5) * mix(0.4, 0.8, close));
  near = mix(near, near * vec3(0.6, 0.76, 0.55), ferns * 0.6);
  near = mix(near, near * vec3(1.35, 1.22, 0.8), straw * 0.5);
  vec3 earth = mix(${glslColour(P.soil)}, mix(${glslColour(P.tuff)}, ${glslColour(P.soil)}, 0.4),
    smoothstep(700.0, 1200.0, p.y));
  near = mix(near, earth * (0.65 + 0.6 * tuft), soil * (0.35 + 0.2 * mosaic));
  near = mix(near, ${glslColour(P.cliffBasalt)} * (0.7 + 0.6 * tuft), stones * 0.6);
  n = normalize(n + vec3(n1 - 0.5, 0.0, mix(n3, n2, fine) - 0.5) * mix(0.45, 0.8, close) * on);
  return mix(c, near, on);
}

struct BdSurface {
  vec3 albedo;
  vec3 normal;
  float mist;
  vec3 glow;
  /** Factor on the direct light: ridge shadow and openness. */
  float sun;
  /** Factor on the sky and bounce light: openness of the ground. */
  float occlusion;
};

BdSurface bdSurface(vec3 p) {
  vec2 uv = (p.xz - uBdRelief.xy) * uBdRelief.zw;
  vec4 relief = texture2D(uBdReliefMap, uv);
  vec4 shade = texture2D(uBdShadeMap, uv);
  vec2 nxz = relief.rb * 2.0 - 1.0;
  vec3 n = vec3(nxz.x, sqrt(max(1.0 - dot(nxz, nxz), 0.01)), nxz.y);
  float h = p.y;
  vec2 dx = dFdx(p.xz), dy = dFdy(p.xz);
  float footprint = sqrt(length(dx) * length(dy));
  float fromBay = length(max(abs(p.xz) - uBdBay.xy, 0.0));
  // The detail below fades in like the landcover, so the seam keeps the terrain's look.
  float detailOn = smoothstep(${COVER_FADE_M.start.toFixed(1)}, ${COVER_FADE_M.full.toFixed(1)},
    fromBay) * smoothstep(1.0, 30.0, h);
  float baked = step(0.5, shade.a);
  float curv = (shade.g - 0.5) * 2.0 * baked * detailOn;

  // Erosion below the raster: gullies down every slope steeper than a few degrees. They only
  // tilt the light (gullyTilt): what grows or stays bare follows the raster slope, so a gully
  // wall on a forested face does not turn to rock.
  float slope = 1.0 - n.y;
  float gate = smoothstep(0.02, 0.12, slope) * detailOn;
  float floorShare = 0.0;
  float crest = 0.0;
  vec3 gullyTilt = vec3(0.0);
  if (gate > 0.0) {
    vec2 fall = normalize(n.xz + vec2(1e-6, 0.0));
    vec2 side = vec2(-fall.y, fall.x);
    float coarse = 1.0 - smoothstep(${(GULLIES.coarseM / 6).toFixed(1)},
      ${(GULLIES.coarseM / 2.5).toFixed(1)}, footprint);
    vec2 flow = bdFlow(p.xz, fall, ${GULLIES.coarseM.toFixed(1)}, coarse) * gate;
    float tilt = flow.x * ${GULLIES.tilt.toFixed(2)} * mix(0.35, 1.0, coarse);
    floorShare = flow.y;
    float fine = 1.0 - smoothstep(${(GULLIES.fineM / 6).toFixed(1)},
      ${(GULLIES.fineM / 2.5).toFixed(1)}, footprint);
    if (BD_FINE_GULLIES == 1 && fine > 0.0) {
      vec2 rill = bdFlow(p.xz + 91.0, fall, ${GULLIES.fineM.toFixed(1)}, 1.0) * gate * fine;
      tilt += rill.x * ${GULLIES.fineTilt.toFixed(2)};
      floorShare = mix(floorShare, rill.y, 0.35 * fine);
    }
    crest = gate * (1.0 - floorShare);
    gullyTilt = vec3(side.x, 0.0, side.y) * tilt * (0.6 + 1.6 * slope);
  }

  BdGround g = bdGround(p, n, footprint, fromBay);
  n = normalize(g.normal + gullyTilt);
  float wooded = 0.0;
  vec3 c = bdCoverColour(g.colour, p, n, 1.0 - slope, footprint, fromBay, g, wooded);
  // Gully floors hold denser, darker growth; spurs and ridges are lighter and drier.
  c *= 1.0 - 0.3 * floorShare * gate;
  c *= 1.0 + 0.24 * curv;
  // Bare rock: the baked share, sharpened on spurs, plus raster faces too steep for plants
  // (above about 55 degrees; laurel and heath cling to anything gentler on Madeira). Under
  // forest the baked share only breaks through on the sharpest spurs, and walls stay wooded
  // in part: laurel hangs on faces far steeper than a pine stand.
  float steepRock = smoothstep(${STEEP_ROCK.start.toFixed(2)}, ${STEEP_ROCK.full.toFixed(2)},
    slope + (g.nMid - 0.5) * 0.12) *
    mix(1.0, 0.45, wooded);
  float bakedRock = shade.b * baked * mix(1.0, 0.25 * crest * crest, wooded);
  float bare = max(bakedRock * (0.2 + 0.55 * crest) * smoothstep(0.03, 0.2, slope),
    steepRock) *
    smoothstep(0.25, 0.55, g.nFine + 0.25 * crest + 0.2 * shade.b) * detailOn;
  float wall = smoothstep(0.36, 0.52, slope);
  c = mix(c, bdCliff(p, footprint, g, wall) * (0.85 + 0.3 * crest), clamp(bare, 0.0, 1.0));
  c = bdNearGround(c, p, n, footprint, slope, wooded, clamp(bare, 0.0, 1.0), detailOn);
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
  // Stagger neighbouring rows so the houses do not align in long columns.
  cell.x += fract(floor(cell.y) * 0.618034);
  vec2 id = floor(cell);
  vec2 rnd = secHash22(id);
  vec2 shape = secHash22(id + 17.0);
  vec2 local = fract(cell) - 0.5 - (shape - 0.5) * 0.3;
  vec2 halfSize = 0.17 + 0.16 * shape.yx;
  vec2 q = abs(local) - halfSize;
  float px = footprint / HOUSE_CELL_M;
  float house = step(rnd.x, density) * (1.0 - smoothstep(-px, px, max(q.x, q.y)));
  // At a grazing angle the painted roof collapses to a stripe. Blend to its
  // average area (mean width and depth are each half a cell).
  float pixelAspect = abs(dx.x * dy.y - dx.y * dy.x) /
    max(max(dot(dx, dx), dot(dy, dy)), 1e-6);
  float blur = max(smoothstep(0.2, 0.8, px), 1.0 - smoothstep(0.10, 0.46, pixelAspect));
  float cover = mix(house, density * 0.25, blur) * smoothstep(uBdBay.z, uBdBay.w, fromBay);
  vec3 tiles = mix(${glslColour(P.roof)}, ${glslColour(P.roofDark)}, shape.y);
  tiles = mix(tiles, ${glslColour(P.roofGrey)}, step(0.86, rnd.y));
  // One visible facade along the south eave of a painted roof.
  float lit = smoothstep(-px, px, local.y - halfSize.y + 0.12);
  vec3 houseColour = mix(tiles * (0.85 + 0.3 * shape.x), ${glslColour(P.wall)},
    mix(lit, 0.3, blur));
  c = mix(c, houseColour, cover);
  float pane = 1.0 - smoothstep(-px, px, max(q.x, q.y) + 0.06);
  float window = step(shape.y, uBdLit * 1.6) * pane * step(rnd.x, density);
  vec3 glow = vec3(1.0, 0.62, 0.3) * mix(window, density * uBdLit * 0.3, blur) *
    smoothstep(uBdBay.z, uBdBay.w, fromBay) * 0.55;

  // Valley shade: the client's own estimate, softer where the baked openness takes over.
  c *= mix(mix(0.42, 0.72, baked), 1.0, relief.a);
  float open = mix(1.0, shade.r, baked);
  float occlusion = mix(1.0, (0.3 + 0.7 * open * sqrt(open)) * (1.0 - 0.25 * floorShare * gate),
    detailOn);
  float sun = mix(1.0, bdRidgeShadow(p) * (0.72 + 0.28 * open), detailOn);

  float mist = bdMist(p, band, relief.g);
  return BdSurface(c, n, mist, glow * (1.0 - mist), sun, occlusion);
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
  shading: { shade: DataTexture; height: DataTexture } | null = null,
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
    uBdShadeMap: { value: shading?.shade ?? placeholderTexture() },
    uBdHeightMap: { value: shading?.height ?? placeholderTexture() },
    uBdKeyDir: { value: new Vector3(0, 1, 0) },
  };
}

/** One transparent black texel: no baked shade, height 0. */
function placeholderTexture(): DataTexture {
  const texture = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Lit material for the island tiles and the apron. Create it after the sky layer has set up
 * the scene fog: the fog code is chosen once, see farFogFragment.
 */
export function createBackdropMaterial(
  uniforms: BackdropUniforms,
  detail: BackdropDetail = FULL_DETAIL,
): MeshLambertMaterial {
  const material = new MeshLambertMaterial();
  const steps = Math.max(Math.round(detail.shadowSteps), 0);
  const fine = detail.fineGullies ? 1 : 0;
  material.defines = { BD_SHADOW_STEPS: steps, BD_FINE_GULLIES: fine };
  const fog = farFogFragment();
  return extendMaterial(material, {
    key: `backdrop-island-${steps}-${fine}`,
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
        'lights_fragment_end',
        'reflectedLight.directDiffuse *= bdS.sun;\n' +
          'reflectedLight.indirectDiffuse *= bdS.occlusion;',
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
