/**
 * Terrain material: MeshStandardMaterial whose colour, roughness and normal come from land
 * cover splatting in world space. Lighting, shadows and fog stay three's own.
 */
import {
  ClampToEdgeWrapping,
  Color,
  DataArrayTexture,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  NoColorSpace,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  UnsignedByteType,
  Vector2,
  Vector4,
  type IUniform,
  type Texture,
} from 'three';
import type { Quality } from '../../../config';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { addWorldVaryings, extendMaterial, insertAfter } from '../../../render/shader';
import type { TextureRegistry } from '../../../render/textures';
import type { HeightGrid } from '../../heightfield';
import type { TerrainMaps } from './maps';

/** Texture sets behind the material layers, in array order. */
export const TERRAIN_LAYERS = [
  'grass',
  'forest_floor',
  'soil',
  'basalt_rock',
  'sand_dark',
  'pebbles',
  'concrete',
] as const;

/** Largest edge of one material layer, texels: seven layers times three maps add up. */
const LAYER_SIZE_MAX = 512;
/** Camera distances between which detail normals and roughness fade out, metres. */
const DETAIL_RANGE: Record<Quality, [number, number]> = {
  low: [0, 0],
  medium: [45, 110],
  high: [70, 180],
};
const QUALITY_LEVEL: Record<Quality, number> = { low: 0, medium: 1, high: 2 };

/** The material with everything it owns. */
export interface TerrainMaterial {
  material: MeshStandardMaterial;
  /** Frees the material and the textures created for it (not the registry's). */
  dispose(): void;
}

interface PixelImage {
  data?: ArrayBufferView | null;
  width: number;
  height: number;
}

/** RGBA8 pixels of a texture at size x size; resamples through a canvas when needed. */
function texturePixels(texture: Texture, size: number): Uint8Array {
  const image = texture.image as PixelImage & CanvasImageSource;
  const raw = image.data;
  if (raw && image.width === size && image.height === size) {
    return new Uint8Array(raw.buffer, raw.byteOffset, size * size * 4);
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('2D canvas is not available');
  if (raw) {
    const source = document.createElement('canvas');
    source.width = image.width;
    source.height = image.height;
    const bytes = new Uint8ClampedArray(image.width * image.height * 4);
    bytes.set(new Uint8Array(raw.buffer, raw.byteOffset, bytes.length));
    source.getContext('2d')?.putImageData(new ImageData(bytes, image.width, image.height), 0, 0);
    g.drawImage(source, 0, 0, size, size);
  } else {
    g.drawImage(image, 0, 0, size, size);
  }
  return new Uint8Array(g.getImageData(0, 0, size, size).data.buffer);
}

/** Mean colour of sRGB RGBA8 pixels as a linear colour. */
function meanColour(pixels: Uint8Array): Color {
  const sum = [0, 0, 0];
  const step = 4 * 7;
  let count = 0;
  for (let i = 0; i + 2 < pixels.length; i += step) {
    for (let k = 0; k < 3; k += 1) sum[k] += (pixels[i + k] / 255) ** 2.2;
    count += 1;
  }
  return new Color(sum[0] / count, sum[1] / count, sum[2] / count);
}

function arrayTexture(
  layers: readonly Texture[],
  size: number,
  colour: boolean,
  anisotropy: number,
): DataArrayTexture {
  const data = new Uint8Array(size * size * 4 * layers.length);
  layers.forEach((layer, index) => data.set(texturePixels(layer, size), index * size * size * 4));
  const texture = new DataArrayTexture(data, size, size, layers.length);
  texture.format = RGBAFormat;
  texture.type = UnsignedByteType;
  texture.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function mapTexture(data: Uint8Array | Uint16Array, cols: number, rows: number): DataTexture {
  const type = data instanceof Uint16Array ? HalfFloatType : UnsignedByteType;
  const texture = new DataTexture(data, cols, rows, RGBAFormat, type);
  texture.colorSpace = NoColorSpace;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

const FRAGMENT_PARS = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2D secSplatA;
uniform sampler2D secSplatB;
uniform sampler2D secRelief;
uniform sampler2DArray secAlbedoArr;
#if SEC_TERRAIN_Q > 0
uniform sampler2DArray secNormalArr;
uniform sampler2DArray secOrmArr;
#endif
uniform vec4 secMapXform;
uniform vec2 secMapSize;
uniform float secScale[7];
uniform vec3 secMean[7];
uniform float secSeaLevel;
uniform vec2 secDetailRange;
${NOISE_GLSL}
// Linear tints per layer: grass, forest floor, soil, basalt, sand, pebbles, concrete.
const vec3 SEC_TINT[7] = vec3[7](
  vec3(1.0), vec3(0.57, 0.86, 1.20), vec3(0.74, 0.86, 0.95), vec3(0.50, 0.54, 0.62),
  vec3(0.60, 0.64, 0.72), vec3(0.63), vec3(0.31, 0.31, 0.33)
);
// Share of the texture contrast kept close up; the rest is the mean colour of the layer.
const float SEC_CONTRAST[7] = float[7](0.55, 0.7, 0.8, 0.9, 0.85, 0.9, 0.8);
const float SEC_FAR_SCALE = 0.217;

// Cubic B-spline lookup with four bilinear taps; hides the diamond pattern of the 8 m grid.
vec4 secBicubic(sampler2D tex, vec2 uv, vec2 size) {
  vec2 st = uv * size - 0.5;
  vec2 f = fract(st);
  vec2 i = st - f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (3.0 * f * f * f - 6.0 * f * f + 4.0) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 h0 = (i + w1 / g0 - 0.5) / size;
  vec2 h1 = (i + w3 / g1 + 1.5) / size;
  return
    (texture2D(tex, vec2(h0.x, h0.y)) * g0.x + texture2D(tex, vec2(h1.x, h0.y)) * g1.x) * g0.y +
    (texture2D(tex, vec2(h0.x, h1.y)) * g0.x + texture2D(tex, vec2(h1.x, h1.y)) * g1.x) * g1.y;
}
vec4 secTri(sampler2DArray tex, float layer, vec3 p, vec3 dx, vec3 dy, vec3 w, float s) {
  return
    textureGrad(tex, vec3(p.zy * s, layer), dx.zy * s, dy.zy * s) * w.x +
    textureGrad(tex, vec3(p.xz * s, layer), dx.xz * s, dy.xz * s) * w.y +
    textureGrad(tex, vec3(p.xy * s, layer), dx.xy * s, dy.xy * s) * w.z;
}
// Two value noises on rotated lattices: blobs of about 15 m without a visible grid.
float secBlobField(vec2 p) {
  vec2 a = vec2(0.866 * p.x - 0.5 * p.y, 0.5 * p.x + 0.866 * p.y) * 0.062;
  vec2 b = vec2(0.342 * p.x + 0.940 * p.y, -0.940 * p.x + 0.342 * p.y) * 0.097;
  return 0.6 * secNoise2(a + 50.0) + 0.4 * secNoise2(b + 13.0);
}
float secBumpField(vec2 p) {
  vec2 q = vec2(0.342 * p.x + 0.940 * p.y, -0.940 * p.x + 0.342 * p.y);
  return secNoise2(p) + 0.45 * secNoise2(q * 2.7 + 9.0);
}
// Nearest tree crown on a jittered grid: xy = offset to its centre in cells, z = random.
vec3 secCrown(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec3 best = vec3(0.0);
  float nearest = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = secHash22(i + g);
      vec2 d = g + o - f;
      float dd = dot(d, d);
      if (dd < nearest) {
        nearest = dd;
        best = vec3(d, o.x);
      }
    }
  }
  return best;
}
`;

const FRAGMENT_SPLAT = /* glsl */ `
vec3 secP = vSecWorldPos;
vec2 secXZ = secP.xz;
float secDist = length(vViewPosition);
vec3 secDPx = dFdx(secP);
vec3 secDPy = dFdy(secP);
float secFoot = max(length(secDPx), length(secDPy));
float secH = secP.y - secSeaLevel;

vec2 secUv = secXZ * secMapXform.xy + secMapXform.zw;
#if SEC_TERRAIN_Q > 0
vec4 secRel = secBicubic(secRelief, secUv, secMapSize);
#else
vec4 secRel = texture2D(secRelief, secUv);
#endif
vec3 secN = normalize(
  vec3(secRel.x, sqrt(max(1.0 - dot(secRel.xy, secRel.xy), 0.02)), secRel.y)
);
float secCav = secRel.z;

float secMacro = secFbm2(secXZ * 0.0032 + 11.0);
float secMid = secFbm2(secXZ * 0.027 + 3.7);
float secFine = secNoise2(secXZ * 0.33 + 19.0);
vec2 secWarp = vec2(secNoise2(secXZ * 0.055 + 5.1), secNoise2(secXZ * 0.055 + 41.3)) - 0.5;
vec2 secUvW = secUv + (secWarp * 14.0 + (secFine - 0.5) * 2.0) * secMapXform.xy;
vec4 secA = texture2D(secSplatA, secUvW);
vec4 secB = texture2D(secSplatB, secUvW);
float secDens = secB.a;

// Class weights, sharpened; what is left over is sea bed.
float secSea = clamp(1.0 - dot(secA, vec4(1.0)) - dot(secB.rgb, vec3(1.0)), 0.0, 1.0);
vec4 secCa = smoothstep(0.22, 0.78, secA);
vec3 secCb = smoothstep(0.22, 0.78, secB.rgb);
secSea = smoothstep(0.22, 0.78, secSea) * smoothstep(2.5, 0.6, secH);
secSea = max(secSea, smoothstep(0.3, -0.5, secH));
float secLand = dot(secCa, vec4(1.0)) + dot(secCb, vec3(1.0));
float secNorm = (1.0 - secSea) / max(secLand, 1e-3);
float secWU = secCa.r * secNorm;
float secWF = secCa.g * secNorm;
float secWA = secCa.b * secNorm;
float secWG = secCa.a * secNorm;
float secWS = secCb.r * secNorm;
float secWR = secCb.g * secNorm;
float secWC = secCb.b * secNorm;

float secTan = length(secN.xz) / max(secN.y, 0.05);
float secPatch = smoothstep(0.40, 0.60, secMid);
float secBlob = secBlobField(secXZ + secWarp * 20.0);
float secPatch2 = smoothstep(0.40, 0.60, secBlob);
// Built-up ground: yards and lanes are paved in patches, the denser the more; quays always.
float secDensE = max(secDens, smoothstep(9.0, 4.0, secH));
float secPavedT = secDensE * 1.5 - 0.3;
float secPaved = secWU * mix(
  smoothstep(-0.12, 0.12, secPavedT - secBlobField(secXZ.yx + 71.0)),
  smoothstep(0.15, 0.85, secPavedT),
  smoothstep(250.0, 1100.0, secDist)
);
float secGarden = secWU - secPaved;
// Unmapped flat ground at the waterfront is quay and promenade, not scrub.
float secQuay = secWC * smoothstep(14.0, 8.0, secH) * smoothstep(0.30, 0.14, secTan);
secWC -= secQuay;
secPaved += secQuay;

// Terraces (poios): bands along the contour lines, treads flat, risers dry stone walls.
float secPh = secP.y / 2.8 + (secMid - 0.5) * 1.6;
float secPhW = max(fwidth(secPh), 0.02);
float secTerr = (secWA + secGarden * 0.55 + secWC * 0.25)
  * smoothstep(0.10, 0.22, secTan) * (1.0 - smoothstep(1.1, 1.7, secTan))
  * (1.0 - smoothstep(0.3, 0.7, secPhW));
float secFr = fract(secPh);
float secRiser = smoothstep(0.80, 0.80 + secPhW, secFr)
  * (1.0 - smoothstep(1.0 - secPhW, 1.0, secFr));
vec2 secCell = floor((secXZ + secWarp * 30.0) / 38.0);
float secCrop = secHash12(secCell + vec2(floor(secPh) * 13.0 * step(0.12, secTan), 0.0));
float secGreenCrop = step(0.3, secCrop);
vec3 secCropTint = mix(vec3(1.15, 1.10, 1.8), vec3(0.58, 0.62, 1.9), fract(secCrop * 7.3));

// Material weights: 0 grass, 1 forest floor, 2 soil, 3 basalt, 4 sand, 5 pebbles, 6 concrete.
float secM[7];
float secGardenG = secGarden * (0.40 + 0.50 * secPatch2);
float secForestG = secWF * (0.25 + 0.3 * secPatch);
float secScrubG = secWC * (0.40 + 0.30 * secPatch);
float secScrubR = secWC * 0.15 * (1.0 - secPatch2);
float secFarmG = secWA * secGreenCrop;
float secSandS = secWS * (0.35 + 0.30 * secPatch);
secM[0] = secWG + secGardenG + secForestG + secScrubG + secFarmG;
secM[1] = secWF - secForestG;
secM[2] = (secGarden - secGardenG) + (secWC - secScrubG - secScrubR) + (secWA - secFarmG);
secM[3] = secWR + secScrubR;
secM[4] = secSandS + secSea * 0.6;
secM[5] = (secWS - secSandS) + secSea * 0.4;
secM[6] = secPaved;
secM[3] += max(1.0 - secSea - secLand * secNorm, 0.0);
vec3 secGrassTint = (
  secWG * vec3(0.80, 0.78, 2.10) + secGardenG * vec3(0.88, 0.80, 1.90) +
  secForestG * vec3(0.50, 0.54, 1.50) + secScrubG * vec3(1.55, 0.90, 2.30) +
  secFarmG * secCropTint
) / max(secM[0], 1e-3);
// Grass is never one green: drier, yellower patches against lush ones.
secGrassTint *= mix(vec3(1.25, 1.05, 0.80), vec3(0.82, 0.95, 1.10),
  smoothstep(0.25, 0.75, 0.6 * secBlob + 0.4 * secMid));

// Rock on steep ground (later and less under forest), pebbles at the waterline.
float secSteepAt = mix(0.78, 0.70, secWF);
float secSteep = smoothstep(secSteepAt, secSteepAt - 0.17,
  secN.y + (secFine - 0.5) * 0.10 + (secMid - 0.5) * 0.12) * (1.0 - secSea);
float secShore = smoothstep(2.6, 0.9, secH + (secMid - 0.5) * 1.2) * (1.0 - secSea)
  * (1.0 - secM[6]);
float secRiserW = secRiser * secTerr;
float secKeep = (1.0 - secSteep) * (1.0 - secRiserW);
for (int i = 0; i < 7; i++) secM[i] *= secKeep;
secM[3] += 1.0 - secKeep;
float secShoreTake = secShore * (1.0 - secM[3] - secM[5]);
secM[0] *= 1.0 - secShore; secM[1] *= 1.0 - secShore; secM[2] *= 1.0 - secShore;
secM[4] *= 1.0 - secShore; secM[6] *= 1.0 - secShore;
secM[5] += secShoreTake;

vec3 secAlb = vec3(0.0);
vec2 secDn = vec2(0.0);
vec3 secRockDelta = vec3(0.0);
float secRough = 0.0;
float secAo = 0.0;
float secDetail = 1.0 - smoothstep(secDetailRange.x, secDetailRange.y, secDist);
// Past the near range every layer is its mean colour with procedural mottling: no tiling.
float secFar = smoothstep(18.0, 90.0, secDist);
float secFlat = smoothstep(120.0, 500.0, secDist);
float secMottle = 0.84 + 0.32 * mix(
  0.55 * secFine + 0.45 * secNoise2(vec2(secXZ.y - secXZ.x, secXZ.x + secXZ.y) * 0.9),
  0.5, smoothstep(1.0, 4.0, secFoot)
);
for (int i = 0; i < 7; i++) {
  float w = secM[i];
  if (i == 3 || w < 0.004) continue;
  float s = secScale[i];
  float layer = float(i);
  vec3 c = vec3(0.0);
  if (secFar < 0.995) {
    vec3 cNear =
      textureGrad(secAlbedoArr, vec3(secXZ * s, layer), secDPx.xz * s, secDPy.xz * s).rgb;
    c += (1.0 - secFar) * mix(secMean[i], cNear, SEC_CONTRAST[i]);
  }
  c += secFar * secMean[i] * secMottle;
  vec3 tint = SEC_TINT[i];
  if (i == 0) tint *= secGrassTint;
  secAlb += w * c * tint;
  #if SEC_TERRAIN_Q > 0
  if (secDetail > 0.01) {
    vec3 uvl = vec3(secXZ * s, layer);
    secDn += w * (textureGrad(secNormalArr, uvl, secDPx.xz * s, secDPy.xz * s).xy * 2.0 - 1.0);
    vec3 orm = textureGrad(secOrmArr, uvl, secDPx.xz * s, secDPy.xz * s).rgb;
    secAo += w * mix(1.0, orm.r, secDetail);
    secRough += w * mix(0.93, orm.g, secDetail);
  } else {
    secAo += w;
    secRough += w * 0.93;
  }
  #else
  secAo += w;
  secRough += w * 0.93;
  #endif
}
if (secM[3] >= 0.004) {
  float w = secM[3];
  float s = secScale[3] * 0.6;
  vec3 tw = pow(abs(secN), vec3(4.0));
  tw /= tw.x + tw.y + tw.z;
  vec3 c = vec3(0.0);
  if (secFar < 0.995) {
    c += (1.0 - secFar) * secTri(secAlbedoArr, 3.0, secP, secDPx, secDPy, tw, s).rgb;
  }
  if (secFar > 0.005) {
    // Rock keeps a coarse second sample: cliffs are seen from far and must not go flat.
    vec3 cFar = secMean[3] * secMottle;
    if (secFlat < 0.995) {
      cFar = mix(
        secTri(secAlbedoArr, 3.0, secP + 3.1, secDPx, secDPy, tw, s * SEC_FAR_SCALE).rgb,
        cFar, secFlat * 0.8
      );
    }
    c += secFar * cFar;
  }
  secAlb += w * c * SEC_TINT[3];
  #if SEC_TERRAIN_Q > 0
  if (secDetail > 0.01) {
    vec3 tx = textureGrad(secNormalArr, vec3(secP.zy * s, 3.0), secDPx.zy * s, secDPy.zy * s)
      .xyz * 2.0 - 1.0;
    vec3 ty = textureGrad(secNormalArr, vec3(secP.xz * s, 3.0), secDPx.xz * s, secDPy.xz * s)
      .xyz * 2.0 - 1.0;
    vec3 tz = textureGrad(secNormalArr, vec3(secP.xy * s, 3.0), secDPx.xy * s, secDPy.xy * s)
      .xyz * 2.0 - 1.0;
    vec3 sg = sign(secN);
    vec3 bent = vec3(tx.z * sg.x, tx.y, tx.x) * tw.x + vec3(ty.x, ty.z * sg.y, ty.y) * tw.y +
      vec3(tz.x, tz.y, tz.z * sg.z) * tw.z;
    secRockDelta = w * secDetail * (normalize(bent + secN) - secN);
    vec3 orm = secTri(secOrmArr, 3.0, secP, secDPx, secDPy, tw, s).rgb;
    secAo += w * mix(1.0, orm.r, secDetail);
    secRough += w * mix(0.9, orm.g, secDetail);
  } else {
    secAo += w;
    secRough += w * 0.9;
  }
  #else
  secAo += w;
  secRough += w * 0.9;
  #endif
}

// Shading normal: relief, terraces, a metre-scale bump, then the detail maps.
vec3 secTx = normalize(vec3(1.0, 0.0, 0.0) - secN * secN.x);
vec3 secTz = normalize(vec3(0.0, 0.0, 1.0) - secN * secN.z);
vec3 secTread = normalize(mix(secN, vec3(0.0, 1.0, 0.0), 0.8));
vec3 secWall = normalize(vec3(secN.x, 0.7 * length(secN.xz) + 0.02, secN.z));
vec3 secNt = normalize(mix(secN, mix(secTread, secWall, secRiser), secTerr));
float secCanopy = secWF * (1.0 - secSteep) * smoothstep(140.0, 450.0, secDist);
#if SEC_TERRAIN_Q > 0
{
  vec2 bp = secXZ * 0.12;
  float e = 0.3;
  float b0 = secBumpField(bp);
  vec2 bg = vec2(secBumpField(bp + vec2(e, 0.0)) - b0, secBumpField(bp + vec2(0.0, e)) - b0);
  float amp = (1.0 - secM[6]) * (0.9 + 1.0 * secM[3]) * (1.0 - smoothstep(4.0, 14.0, secFoot));
  secNt = normalize(secNt - (secTx * bg.x + secTz * bg.y) * (amp * 0.12 / e));
}
if (secCanopy > 0.01) {
  // Forest seen from afar: crowns as shaded domes instead of bare forest floor.
  vec3 crown = secCrown(secXZ / 6.5);
  float resolved = 1.0 - smoothstep(2.5, 9.0, secFoot);
  float dome = clamp(1.0 - 1.3 * dot(crown.xy, crown.xy), 0.0, 1.0);
  secNt = normalize(
    secNt - (secTx * crown.x + secTz * crown.y) * (0.8 * secCanopy * resolved)
  );
  vec3 crowns = mix(vec3(0.014, 0.036, 0.012), vec3(0.045, 0.085, 0.026), crown.z)
    * (0.7 + 0.3 * mix(1.0, dome, resolved));
  secAlb = mix(secAlb, crowns, secCanopy * 0.9);
}
#else
secAlb = mix(secAlb, vec3(0.030, 0.065, 0.020), secCanopy * 0.85);
#endif
secNt = normalize(
  secNt + (secTx * secDn.x + secTz * secDn.y) * (secDetail * 0.55) + secRockDelta
);

// Large-scale variation, cavities, wet seam at the waterline, sea bed.
secAlb *= (0.80 + 0.40 * secMacro) * (0.90 + 0.20 * secMid);
secAlb *= 1.0 - 0.30 * max(secCav, 0.0) + 0.10 * max(-secCav, 0.0);
secAlb *= mix(1.0, secAo, 0.7);
float secWet = smoothstep(1.5, 0.25, secH + (secFine - 0.5) * 0.5);
secAlb *= mix(1.0, 0.55, secWet * (1.0 - secM[6]));
secRough = mix(secRough, 0.35, secWet * step(0.0, secH));
secAlb = mix(secAlb, vec3(0.010, 0.040, 0.050), smoothstep(0.0, -16.0, secH) * 0.9);
diffuseColor.rgb = secAlb;
`;

/** Build the terrain material for a grid and its maps. */
export function createTerrainMaterial(
  grid: HeightGrid,
  maps: TerrainMaps,
  textures: TextureRegistry,
  quality: Quality,
  textureSize: number,
  anisotropy: number,
): TerrainMaterial {
  const level = QUALITY_LEVEL[quality];
  const sets = TERRAIN_LAYERS.map((name) => textures.get(name));
  const size = Math.min(textureSize, LAYER_SIZE_MAX);
  const half = new Uint16Array(maps.relief.length);
  for (let i = 0; i < half.length; i += 1) half[i] = DataUtils.toHalfFloat(maps.relief[i]);

  const owned: Texture[] = [];
  const own = <T extends Texture>(texture: T): T => {
    owned.push(texture);
    return texture;
  };
  const uniforms: Record<string, IUniform> = {
    secSplatA: { value: own(mapTexture(maps.splatA, maps.cols, maps.rows)) },
    secSplatB: { value: own(mapTexture(maps.splatB, maps.cols, maps.rows)) },
    secRelief: { value: own(mapTexture(half, maps.cols, maps.rows)) },
    secAlbedoArr: {
      value: own(arrayTexture(sets.map((set) => set.map), size, true, anisotropy)),
    },
    secMapXform: {
      value: new Vector4(
        (grid.cols - 1) / grid.cols / grid.sizeX,
        (grid.rows - 1) / grid.rows / grid.sizeZ,
        0.5,
        0.5,
      ),
    },
    secMapSize: { value: new Vector2(maps.cols, maps.rows) },
    secScale: { value: sets.map((set) => 1 / set.repeatMeters) },
    secMean: { value: sets.map((set) => meanColour(texturePixels(set.map, size))) },
    secSeaLevel: { value: grid.seaLevel },
    secDetailRange: { value: new Vector2(...DETAIL_RANGE[quality]) },
  };
  if (level > 0) {
    uniforms.secNormalArr = {
      value: own(arrayTexture(sets.map((set) => set.normalMap), size, false, anisotropy)),
    };
    uniforms.secOrmArr = {
      value: own(arrayTexture(sets.map((set) => set.roughnessMap), size, false, anisotropy)),
    };
  }

  const material = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
  material.name = 'terrain';
  material.defines = { ...material.defines, SEC_TERRAIN_Q: level };
  extendMaterial(material, {
    key: `terrain-splat-${level}`,
    uniforms,
    edit(shader) {
      addWorldVaryings(shader);
      let fragment = insertAfter(shader.fragmentShader, 'common', FRAGMENT_PARS);
      fragment = insertAfter(fragment, 'map_fragment', FRAGMENT_SPLAT);
      fragment = insertAfter(
        fragment,
        'roughnessmap_fragment',
        'roughnessFactor = clamp(secRough, 0.05, 1.0);',
      );
      fragment = insertAfter(
        fragment,
        'normal_fragment_maps',
        'normal = normalize((viewMatrix * vec4(secNt, 0.0)).xyz);',
      );
      fragment = insertAfter(
        fragment,
        'aomap_fragment',
        'reflectedLight.indirectDiffuse *= 1.0 - 0.35 * max(secCav, 0.0);',
      );
      shader.fragmentShader = fragment;
    },
  });
  return {
    material,
    dispose(): void {
      material.dispose();
      for (const texture of owned) texture.dispose();
    },
  };
}
