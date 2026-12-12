/**
 * Fragment code of the terrain material. FRAGMENT_PARS goes after <common>, FRAGMENT_SPLAT
 * after <map_fragment>; it leaves secRough, secNt, secSpec, secAo and secCav for later chunks.
 */
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { BACKDROP_GROUND_GLSL } from '../backdrop/material';
import { terrainLayerGlsl } from './layers';

/** Declarations and helpers. */
export const FRAGMENT_PARS = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2D secSplatA;
uniform sampler2D secSplatB;
uniform sampler2D secSplatC;
uniform sampler2D secRelief;
uniform sampler2DArray secAlbedoArr;
#if SEC_TERRAIN_Q > 0
uniform sampler2DArray secNraArr;
#endif
${terrainLayerGlsl()}
uniform vec4 secMapXform;
uniform vec2 secMapSize;
// Always 0; added to loop bounds so they are not compile-time constants (see the layer loop).
uniform int secNoUnroll;
uniform float secScale[SEC_N];
uniform vec3 secMean[SEC_N];
uniform vec3 secTint[SEC_N];
uniform float secSeaLevel;
uniform vec2 secDetailRange;
// x, y = half extent of the bay, z = width of the blend into the backdrop at its edge (0 = off).
uniform vec3 secBay;
${NOISE_GLSL}
${BACKDROP_GROUND_GLSL}
const float SEC_FAR_SCALE = 0.217;
// Second and third sampling frame of the flat layers: turned and scaled against the first, so
// the tile grids never line up. Metres; the tile offsets are added per sample.
const mat2 SEC_R1 = mat2(0.7986, 0.6018, -0.6018, 0.7986);
const mat2 SEC_R2 = mat2(0.4540, -0.8910, 0.8910, 0.4540);
const float SEC_S1 = 0.81;
const float SEC_S2 = 0.23;
vec2 secU0, secU0x, secU0y, secU1, secU1x, secU1y, secU2, secU2x, secU2y;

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
// Close-up colour of a flat layer: two frames mixed by a patch mask, which removes the tiling.
vec4 secNearColour(float layer, float s, float mask) {
  vec4 a = vec4(0.0);
  if (mask < 0.995) {
    a = textureGrad(secAlbedoArr, vec3(secU0 * s, layer), secU0x * s, secU0y * s);
  }
  if (mask > 0.005) {
    vec3 uv = vec3(secU1 * s + vec2(0.37, 0.61), layer);
    a = mix(a, textureGrad(secAlbedoArr, uv, secU1x * s, secU1y * s), mask);
  }
  return a;
}
#if SEC_TERRAIN_Q > 0
// Same for the detail maps: xy = normal in world x and z, z = roughness, w = occlusion.
vec4 secNearDetail(float layer, float s, float mask) {
  vec4 a = vec4(0.0);
  if (mask < 0.995) {
    a = textureGrad(secNraArr, vec3(secU0 * s, layer), secU0x * s, secU0y * s);
    a.xy = a.xy * 2.0 - 1.0;
  }
  if (mask > 0.005) {
    vec3 uv = vec3(secU1 * s + vec2(0.37, 0.61), layer);
    vec4 b = textureGrad(secNraArr, uv, secU1x * s, secU1y * s);
    b.xy = (b.xy * 2.0 - 1.0) * SEC_R1;
    a = mix(a, b, mask);
  }
  return a;
}
#endif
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

/** Body: land cover to layer weights, layer sampling, shading normal, colour. */
export const FRAGMENT_SPLAT = /* glsl */ `
vec3 secP = vSecWorldPos;
vec2 secXZ = secP.xz;
float secDist = length(vViewPosition);
vec3 secDPx = dFdx(secP);
vec3 secDPy = dFdy(secP);
float secFoot = max(length(secDPx), length(secDPy));
float secH = secP.y - secSeaLevel;
secU0 = secXZ;
secU0x = secDPx.xz;
secU0y = secDPy.xz;
secU1 = SEC_R1 * secU0 * SEC_S1;
secU1x = SEC_R1 * secU0x * SEC_S1;
secU1y = SEC_R1 * secU0y * SEC_S1;
secU2 = SEC_R2 * secU0 * SEC_S2;
secU2x = SEC_R2 * secU0x * SEC_S2;
secU2y = SEC_R2 * secU0y * SEC_S2;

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
// Anchor quay paving to the surveyed ground. Inland, break up coarse cover boundaries.
vec2 secUvW = secUv + (secWarp * 14.0 + (secFine - 0.5) * 2.0) * secMapXform.xy
  * smoothstep(8.0, 18.0, secH);
vec4 secA = texture2D(secSplatA, secUvW);
vec4 secB = texture2D(secSplatB, secUvW);
vec4 secZone = texture2D(secSplatC, secUvW);
float secDens = secB.a;
float secOldTown = secZone.r;
float secNoLawn = secZone.g;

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
// Slope of the triangle itself: the relief map smooths away banks narrower than its 8 m grid.
vec3 secFace = normalize(cross(secDPy, secDPx));
float secTanF = max(secTan, 0.9 * length(secFace.xz) / max(abs(secFace.y), 0.05));
// Paving follows the smooth relief, so a graded crease shifts the ground over metres instead of
// along a triangle edge; only faces too steep to walk on count by themselves.
float secTanS = max(secTan, secTanF * smoothstep(0.65, 0.95, secTanF));
float secPatch = smoothstep(0.40, 0.60, secMid);
float secBlob = secBlobField(secXZ + secWarp * 20.0);
float secPatch2 = smoothstep(0.40, 0.60, secBlob);
// Patches of a few metres with ragged edges: worn spots, beds, tufts.
float secSmall = secBlobField(secXZ.yx * 3.3 + 23.0) + (secFine - 0.5) * 0.12;
float secPatch3 = smoothstep(0.42, 0.58, secSmall);
// Built-up ground: yards and lanes are paved in patches, the denser the more; quays always.
float secDensE = max(secDens, smoothstep(9.0, 4.0, secH));
float secPavedT = secDensE * 1.5 - 0.3;
float secPaved = secWU * mix(
  smoothstep(-0.12, 0.12, secPavedT - secBlobField(secXZ.yx + 71.0)),
  smoothstep(0.15, 0.85, secPavedT),
  smoothstep(250.0, 1100.0, secDist)
);
// Among buildings and on road verges there is no lawn: dense, level ground is paved, the
// rest are beds of soil, leaves and moss.
secPaved = mix(secPaved, secWU, secNoLawn * smoothstep(0.25, 0.6, secDens));
// Nobody paves a bank: sloping ground in town is planted, or rock where it meets the sea.
secPaved *= smoothstep(0.50, 0.26, secTanS + (secSmall - 0.5) * 0.3);
float secGarden = secWU - secPaved;
// Unmapped flat ground at the waterfront is quay and promenade, not scrub.
float secQuay = secWC * smoothstep(14.0, 8.0, secH) * smoothstep(0.30, 0.14, secTanF);
secWC -= secQuay;
secPaved += secQuay;

#ifdef SEC_AIRPORT_COAST
// Low grazing views across the headland. Let the hillside follow the surveyed relief.
const float secTerr = 0.0;
const float secRiser = 0.0;
float secCrop = secBlob;
#else
// Terraces (poios): bands along the contour lines, treads flat, risers dry stone walls.
float secPh = secP.y / 2.8 + (secMid - 0.5) * 1.6;
float secPhW = max(fwidth(secPh), 0.02);
float secTerr = (secWA + secGarden * 0.55 + secWC * 0.25)
  * smoothstep(0.10, 0.22, secTan) * (1.0 - smoothstep(1.1, 1.7, secTan))
  * (1.0 - smoothstep(0.3, 0.7, secPhW))
  * mix(0.3, 1.0, smoothstep(30.0, 120.0, secDist));
float secFr = fract(secPh);
float secRiser = smoothstep(0.80, 0.80 + secPhW, secFr)
  * (1.0 - smoothstep(1.0 - secPhW, 1.0, secFr));
vec2 secCell = floor((secXZ + secWarp * 30.0) / 38.0);
float secCrop = secHash12(secCell + vec2(floor(secPh) * 13.0 * step(0.12, secTan), 0.0));
#endif
float secGreenCrop = step(0.3, secCrop);
vec3 secCropTint = mix(vec3(1.12, 1.06, 0.80), vec3(0.72, 0.90, 0.85), fract(secCrop * 7.3));

// Land cover to material layers. Every cover is a mix of several layers in patches.
float secM[SEC_N];
vec3 secLT[SEC_N];
for (int i = 0; i < SEC_N; i++) {
  secM[i] = 0.0;
  secLT[i] = secTint[i];
}
float secLawnPark = secWG * (0.60 + 0.38 * secPatch2);
// Banks among buildings are beds of soil and leaves, the outskirts keep their lawns.
float secGardenG = secGarden * (0.66 + 0.30 * secPatch2) * (1.0 - secNoLawn);
float secLawnGarden = secGardenG * mix(0.45, 0.95, secPatch3);
float secGardenBare = secGarden - secGardenG;
float secForestMoss = secWF * (0.22 + 0.33 * secPatch);
float secForestG = secWF * 0.12 * secPatch2;
float secScrubG = secWC * (0.55 + 0.35 * secPatch);
float secScrubR = secWC * 0.15 * (1.0 - secPatch2);
float secScrubBare = secWC - secScrubG - secScrubR;
float secFarmG = secWA * secGreenCrop;
float secLawnFarm = secFarmG * 0.45;
float secSandS = secWS * (0.35 + 0.30 * secPatch);
secM[SEC_L_LAWN] = secLawnPark + secLawnGarden + secLawnFarm;
secLT[SEC_L_LAWN] *= (secLawnPark + secLawnGarden + secLawnFarm * secCropTint)
  / max(secM[SEC_L_LAWN], 1e-3);
float secScrubLush = secScrubG * mix(0.15, 0.75, secPatch3);
secM[SEC_L_GRASS] = (secWG - secLawnPark) + (secGardenG - secLawnGarden) + secForestG
  + secScrubLush;
secM[SEC_L_SPARSE] = (secScrubG - secScrubLush) + secScrubBare * 0.35;
secM[SEC_L_DRY] = secScrubBare * 0.35 + secGardenBare * 0.2 * (1.0 - secNoLawn);
secM[SEC_L_MOSS] = secForestMoss + secGardenBare * 0.25 * secNoLawn;
secM[SEC_L_FOREST] = secWF - secForestMoss - secForestG;
secM[SEC_L_SOIL] = (secWA - secFarmG) + secScrubBare * 0.30
  + secGardenBare * 0.35 * (1.0 - 0.5 * secNoLawn);
float secSoilFarm = secFarmG - secLawnFarm;
float secBed = secGardenBare * (0.45 + 0.125 * secNoLawn);
secM[SEC_L_SOILL] = secSoilFarm + secBed;
secLT[SEC_L_SOILL] *= (secBed + secSoilFarm * mix(vec3(1.0), secCropTint, 0.6))
  / max(secM[SEC_L_SOILL], 1e-3);
secM[SEC_L_SAND] = secSandS + secSea * 0.6;
secM[SEC_L_PEBBLE] = (secWS - secSandS) + secSea * 0.4;
// Calçada belongs to the old town. Elsewhere quays are concrete, yards and lanes concrete or
// basalt setts in patches of a few dozen metres.
float secSetts = smoothstep(0.42, 0.58, secBlobField(secXZ * 0.45 + 140.0))
  * smoothstep(5.0, 10.0, secH);
float secPlain = secPaved * (1.0 - secOldTown);
secM[SEC_L_PAVED] = secPlain * (1.0 - secSetts);
secM[SEC_L_SETTS] = secPlain * secSetts;
secM[SEC_L_CALCADA] = secPaved * secOldTown;
// Paving ends at an edge, it does not fade into the lawn: where the 8 m raster blends town
// into green, the paved share snaps to all or nothing along a ragged line (it used to tint the
// setts moss green over several metres). The snap widens with the pixel footprint, so in the
// distance the blend stays as smooth as the raster gives it.
float secPavedSum = secM[SEC_L_PAVED] + secM[SEC_L_SETTS] + secM[SEC_L_CALCADA];
float secEdgeW = clamp(secFoot * 0.12, 0.05, 0.5);
float secPavedSnap = smoothstep(0.5 - secEdgeW, 0.5 + secEdgeW,
  secPavedSum + (secSmall - 0.5) * 0.14 * (1.0 - 2.0 * abs(secPavedSum - 0.5)));
float secPavedGain = secPavedSnap / max(secPavedSum, 1e-3);
float secOtherGain = (1.0 - secPavedSnap) / max(1.0 - secPavedSum, 1e-3);
for (int i = 0; i < SEC_N; i++) {
  secM[i] *= (i == SEC_L_PAVED || i == SEC_L_SETTS || i == SEC_L_CALCADA)
    ? secPavedGain : secOtherGain;
}
float secRock = (secWR + secScrubR + max(1.0 - secSea - secLand * secNorm, 0.0)) * secOtherGain;
// Grass is never one green: drier, yellower patches against lush ones.
vec3 secLush = mix(vec3(1.14, 1.03, 0.84), vec3(0.88, 0.97, 1.05),
  smoothstep(0.25, 0.75, 0.6 * secBlob + 0.4 * secMid));
secLT[SEC_L_LAWN] *= secLush;
// Concrete is poured in slabs of different age: lighter and darker, some with a warmer stain.
secLT[SEC_L_PAVED] *= mix(vec3(0.86, 0.85, 0.83), vec3(1.06, 1.05, 1.02), secPatch3)
  * mix(1.0, 0.9, secPatch2 * (1.0 - secPatch));
secLT[SEC_L_GRASS] *= secLush;
secLT[SEC_L_SPARSE] *= secLush;
secLT[SEC_L_MOSS] *= secLush;

// Rock on steep ground (later and less under forest), pebbles at the waterline.
float secSteepAt = mix(0.78, 0.70, secWF);
float secSteep = smoothstep(secSteepAt, secSteepAt - 0.17,
  secN.y + (secFine - 0.5) * 0.10 + (secMid - 0.5) * 0.12) * (1.0 - secSea);
float secRiserW = secRiser * secTerr;
// Banks above the water are bare rock well before they count as steep.
float secBank = smoothstep(0.26, 0.52, secTanS + (secSmall - 0.5) * 0.3 + (secMid - 0.5) * 0.2)
  * smoothstep(24.0, 12.0, secH) * (1.0 - secSea);
float secKeep = (1.0 - secSteep) * (1.0 - secRiserW) * (1.0 - secBank);
for (int i = 0; i < SEC_N; i++) secM[i] *= secKeep;
secRock = secRock * secKeep + 1.0 - secKeep;
float secPavedAll = secM[SEC_L_PAVED] + secM[SEC_L_SETTS] + secM[SEC_L_CALCADA];
float secShore = smoothstep(2.6, 0.9, secH + (secMid - 0.5) * 1.2) * (1.0 - secSea)
  * (1.0 - secPavedAll);
float secShoreTake = secShore * (1.0 - secRock - secM[SEC_L_PEBBLE]);
for (int i = 0; i < SEC_N; i++) {
  if (i != SEC_L_PEBBLE) secM[i] *= 1.0 - secShore;
}
secM[SEC_L_PEBBLE] += secShoreTake;
// Near the sea the rock is the pitted, darker kind.
float secCoastal = smoothstep(30.0, 8.0, secH + (secMid - 0.5) * 14.0);
secM[SEC_L_COAST] = secRock * secCoastal;
secM[SEC_L_BASALT] = secRock - secM[SEC_L_COAST];
float secRockW = secRock;
float secBeach = smoothstep(0.02, 0.80, texture2D(secSplatC,secUv).b);
for (int i=0; i<SEC_N; i++) secM[i] *= 1.0-secBeach;
secM[SEC_L_PEBBLE] += secBeach;
float secPavedW = secM[SEC_L_PAVED] + secM[SEC_L_SETTS] + secM[SEC_L_CALCADA];

vec3 secAlb = vec3(0.0);
vec2 secDn = vec2(0.0);
vec3 secRockDelta = vec3(0.0);
float secRough = 0.0;
float secAo = 0.0;
float secSpec = 0.0;
float secWsum = 0.0;
float secDetail = 1.0 - smoothstep(secDetailRange.x, secDetailRange.y, secDist);
// Close up: the tile itself, freed of repetition by a second frame and shaded by a third,
// coarser one. Further out only the coarse frame, then the mean colour with mottling.
float secNearW = 1.0 - smoothstep(12.0, 46.0, secDist);
float secFar = smoothstep(70.0, 340.0, secDist);
float secFlat = smoothstep(120.0, 500.0, secDist);
// Grain that reads as blades at arm's length is noise at thirty metres: calm it down.
float secKeepC = mix(1.0, 0.65, smoothstep(6.0, 40.0, secDist));
float secMask = smoothstep(0.40, 0.60,
  secNoise2(secXZ * 0.23 + 31.0) + (secFine - 0.5) * 0.25);
float secMottle = 0.84 + 0.32 * mix(
  0.55 * secFine + 0.45 * secNoise2(vec2(secXZ.y - secXZ.x, secXZ.x + secXZ.y) * 0.9),
  0.5, smoothstep(1.0, 4.0, secFoot)
);
// secNoUnroll is 0, but a uniform: with a constant bound the D3D compiler unrolls this body
// once per layer, and the program took twice as long to link (4.0 s instead of 1.8 s).
for (int i = 0; i < SEC_N + secNoUnroll; i++) {
  float w = secM[i];
  if (i == SEC_L_BASALT || i == SEC_L_COAST || w < 0.004) continue;
  float s = secScale[i];
  float layer = float(i);
  vec3 mean = secMean[i];
  vec3 c = mean * secMottle;
  float h = 0.5;
  if (secFar < 0.995) {
    #if SEC_TERRAIN_Q > 0
    vec3 coarse =
      textureGrad(secAlbedoArr, vec3(secU2 * s + 0.5, layer), secU2x * s, secU2y * s).rgb;
    vec3 cTex = coarse;
    if (secNearW > 0.005) {
      vec4 fine = secNearColour(layer, s, secMask);
      vec3 shade = clamp(coarse / max(mean, vec3(0.004)), 0.6, 1.5);
      cTex = mix(cTex, fine.rgb * mix(vec3(1.0), shade, 0.55), secNearW);
      h = mix(0.5, fine.a, secNearW);
    }
    #else
    vec4 fine = textureGrad(secAlbedoArr, vec3(secU0 * s, layer), secU0x * s, secU0y * s);
    vec3 cTex = fine.rgb;
    h = mix(fine.a, 0.5, secFar);
    #endif
    c = mix(mix(mean, cTex, SEC_CONTRAST[i] * secKeepC), c, secFar);
  }
  // Height blend: where layers meet, the one standing proud in its texture wins.
  float we = w * w * exp2(7.0 * (h - 0.5));
  secWsum += we;
  secAlb += we * c * secLT[i];
  secSpec += we * SEC_SPEC[i];
  #if SEC_TERRAIN_Q > 0
  if (secDetail > 0.01) {
    vec4 d = secNearDetail(layer, s, secMask);
    secDn += we * d.xy * SEC_NRM[i];
    secAo += we * mix(1.0, d.w, secDetail);
    secRough += we * mix(0.93, max(d.z, SEC_ROUGH_MIN[i]), secDetail);
  } else {
    secAo += we;
    secRough += we * 0.93;
  }
  #else
  secAo += we;
  secRough += we * 0.93;
  #endif
}
for (int i = SEC_L_BASALT; i <= SEC_L_COAST + secNoUnroll; i++) {
  float w = secM[i];
  if (w < 0.004) continue;
  float layer = float(i);
  float s = secScale[i] * 0.6;
  vec3 tw = pow(abs(secN), vec3(4.0));
  tw /= tw.x + tw.y + tw.z;
  vec3 c = vec3(0.0);
  float h = 0.5;
  if (secFar < 0.995) {
    vec4 fine = secTri(secAlbedoArr, layer, secP, secDPx, secDPy, tw, s);
    #if SEC_TERRAIN_Q > 0
    // Boulder-sized light and dark from a coarse sample, so a rock face is not even gravel.
    vec3 big = secTri(secAlbedoArr, layer, secP + 3.1, secDPx, secDPy, tw, s * SEC_FAR_SCALE).rgb;
    fine.rgb *= mix(vec3(1.0), clamp(big / max(secMean[i], vec3(0.004)), 0.45, 1.7), 0.7);
    #endif
    c += (1.0 - secFar) * fine.rgb;
    h = mix(fine.a, 0.5, secFar);
  }
  if (secFar > 0.005) {
    // Rock keeps a coarse second sample: cliffs are seen from far and must not go flat.
    vec3 cFar = secMean[i] * secMottle;
    if (secFlat < 0.995) {
      cFar = mix(
        secTri(secAlbedoArr, layer, secP + 3.1, secDPx, secDPy, tw, s * SEC_FAR_SCALE).rgb,
        cFar, secFlat * 0.8
      );
    }
    c += secFar * cFar;
  }
  float we = w * w * exp2(7.0 * (h - 0.5));
  secWsum += we;
  secAlb += we * c * secLT[i];
  secSpec += we * SEC_SPEC[i];
  #if SEC_TERRAIN_Q > 0
  if (secDetail > 0.01) {
    vec2 tx = textureGrad(secNraArr, vec3(secP.zy * s, layer), secDPx.zy * s, secDPy.zy * s)
      .xy * 2.0 - 1.0;
    vec2 ty = textureGrad(secNraArr, vec3(secP.xz * s, layer), secDPx.xz * s, secDPy.xz * s)
      .xy * 2.0 - 1.0;
    vec2 tz = textureGrad(secNraArr, vec3(secP.xy * s, layer), secDPx.xy * s, secDPy.xy * s)
      .xy * 2.0 - 1.0;
    vec3 sg = sign(secN);
    vec3 bent = vec3(sg.x, tx.y, tx.x) * tw.x + vec3(ty.x, sg.y, ty.y) * tw.y +
      vec3(tz.x, tz.y, sg.z) * tw.z;
    secRockDelta += we * secDetail * (normalize(bent + secN) - secN);
    vec4 d = secTri(secNraArr, layer, secP, secDPx, secDPy, tw, s);
    secAo += we * mix(1.0, d.w, secDetail);
    secRough += we * mix(0.9, max(d.z, SEC_ROUGH_MIN[i]), secDetail);
  } else {
    secAo += we;
    secRough += we * 0.9;
  }
  #else
  secAo += we;
  secRough += we * 0.9;
  #endif
}
float secInv = 1.0 / max(secWsum, 1e-4);
secAlb *= secInv;
secDn *= secInv;
secRockDelta *= secInv;
secRough *= secInv;
secAo *= secInv;
secSpec *= secInv;

// Shading normal: relief, terraces, a metre-scale bump, then the detail maps.
vec3 secTx = normalize(vec3(1.0, 0.0, 0.0) - secN * secN.x);
vec3 secTz = normalize(vec3(0.0, 0.0, 1.0) - secN * secN.z);
vec3 secTread = normalize(mix(secN, vec3(0.0, 1.0, 0.0), 0.8));
vec3 secWall = normalize(vec3(secN.x, 0.7 * length(secN.xz) + 0.02, secN.z));
vec3 secNt = normalize(mix(secN, mix(secTread, secWall, secRiser), secTerr));
float secCanopy = secWF * (1.0 - secSteep) * smoothstep(140.0, 450.0, secDist);
#ifdef SEC_AIRPORT_COAST
// Clumps of low coastal scrub between the dry plots, leaving cliffs and paving clear.
float secBrush = (secWC + secWA + secWG + secGarden) * secKeep * (1.0 - secPavedW)
  * smoothstep(3.0, 13.0, secH) * smoothstep(0.05, 0.24, secTan)
  * smoothstep(0.31, 0.65, 0.55 * secMid + 0.45 * secBlob);
secCanopy = max(secCanopy, 0.85 * secBrush);
#endif
#if SEC_TERRAIN_Q > 0
{
  vec2 bp = secXZ * 0.12;
  float e = 0.3;
  float b0 = secBumpField(bp);
  vec2 bg = vec2(secBumpField(bp + vec2(e, 0.0)) - b0, secBumpField(bp + vec2(0.0, e)) - b0);
  float amp = (1.0 - secPavedW) * (0.9 + 1.0 * secRockW)
    * (1.0 - smoothstep(4.0, 14.0, secFoot));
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
  secNt + (secTx * secDn.x + secTz * secDn.y) * (secDetail * 0.7) + secRockDelta
);

// Large-scale variation, cavities, wet seam at the waterline, sea bed.
// Metre-scale fractures break up the exposed lava faces seen from the water.
float secFractureWeight = secRockW * secCoastal * (1.0 - secBeach) * smoothstep(0.35, 0.85, secTanS)
  * (1.0 - smoothstep(0.35, 1.0, secFoot));
if (secFractureWeight > 0.01) {
  float along = dot(secXZ, vec2(0.32, 0.19));
  float bed = secH * 0.45 + along * 0.35 + 2.2 * secSmall + secMid;
  float band = floor(bed);
  float joint = along - secH * 0.24 + 1.4 * secSmall + 0.17 * band;
  float block = secNoise2(vec2(floor(joint), band) * 9.7);
  vec2 rim = 0.5 - abs(fract(vec2(joint, bed)) - 0.5);
  vec2 cracks = (1.0 - smoothstep(vec2(0.0), vec2(0.085 + secFoot * 0.15), rim))
    * smoothstep(vec2(0.30), vec2(0.73), vec2(secSmall, 1.0 - secFine));
  float shade = 1.0 - 0.32 * max(cracks.x, cracks.y);
  vec3 lava = mix(vec3(0.020, 0.022, 0.027), vec3(0.082, 0.073, 0.067), block);
  secAlb = mix(secAlb, lava * shade * (0.65 + 0.70 * secFine), secFractureWeight * 0.68);
}
secAlb *= (0.80 + 0.40 * secMacro) * (0.90 + 0.20 * secMid);
secAlb *= 1.0 - 0.30 * max(secCav, 0.0) + 0.10 * max(-secCav, 0.0);
secAlb *= mix(1.0, secAo, 0.5);
float secWet = smoothstep(1.5, 0.25, secH + (secFine - 0.5) * 0.5);
secAlb *= mix(1.0, 0.55, secWet * (1.0 - secPavedW));
secRough = mix(secRough, 0.35, secWet * step(0.0, secH));
secSpec = mix(secSpec, 1.0, secWet * step(0.0, secH));
secAlb = mix(secAlb, vec3(0.010, 0.040, 0.050), smoothstep(0.0, -16.0, secH) * 0.9);
if (secBay.z > 0.0) {
  // Towards the edge of the bay the ground takes on the colours of the distant island, along a
  // ragged line, so the detailed world does not end on a straight seam.
  float secEdge = min(secBay.x - abs(secXZ.x), secBay.y - abs(secXZ.y));
  float secToBd = smoothstep(secBay.z, 0.0, secEdge + (secMid - 0.5) * secBay.z * 0.6);
  if (secToBd > 0.002) {
    BdGround secBd = bdGround(secP, secN, secFoot, 0.0);
    secAlb = mix(secAlb, secBd.colour, secToBd * 0.92);
  }
}
// Volcanic cobbles dry to graphite; the wave-washed band stays cooler and darker.
if (secBeach > 0.002) {
  float charcoal = 0.044;
  if (secFoot < 0.16) {
    vec2 stones = secXZ * vec2(6.8, 8.2);
    vec2 baseCell = floor(stones), local = fract(stones);
    float relief = 0.0;
    charcoal = 0.021 + 0.017 * secFine;
    for (int j=-1; j<=1; j++) for (int i=-1; i<=1; i++) {
      vec2 offset = vec2(float(i),float(j)), cell = baseCell + offset;
      float grain = secNoise2(cell * 5.17 + 31.0);
      float turn = 3.14 * secNoise2(cell * 3.31);
      vec2 delta = local - offset - vec2(0.30 + 0.37*grain,
        0.34 + 0.32*secNoise2(cell*4.7+8.0));
      delta.x -= (mod(cell.y,2.0)-0.5)*0.25;
      vec2 stone = mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*delta
        / vec2(0.51+0.15*grain, 0.41+0.12*secNoise2(cell*2.7));
      float dome = sqrt(max(0.0,1.0-dot(stone,stone)));
      if (dome > relief) {
        relief = dome;
        float lit = clamp(dome*0.80 - 0.34*delta.x - 0.39*delta.y,0.0,1.0);
        charcoal = (0.024 + 0.054*grain + 0.025*grain*grain) * (0.34+0.88*lit);
      }
    }
    charcoal=mix(charcoal,0.044,smoothstep(0.025,0.16,secFoot));
  }
  float dry=smoothstep(0.15,1.65,secH);
  secAlb=mix(secAlb,vec3(0.97,1.0,1.025)*charcoal*mix(0.52,1.0,dry),secBeach);
  secRough=mix(secRough,mix(0.35,0.86,dry),secBeach);
}
#ifdef SEC_AIRPORT_COAST
// Suppress grazing glare on the airport terrain only. Water and runway are separate materials.
secRough = max(secRough, 0.92);
secSpec *= 0.035;
#endif
diffuseColor.rgb = secAlb;
`;
