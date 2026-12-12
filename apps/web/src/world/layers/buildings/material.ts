/**
 * One material for all building surfaces. The fragment shader draws facades procedurally
 * (facade.glsl.ts) and textures roofs, railings, awnings and roof clutter from per-vertex
 * parameters, so a chunk needs a single draw call. Features are box-filtered with the pixel
 * footprint and fade to their mean at distance.
 */
import {
  Color,
  MeshStandardMaterial,
  ShaderChunk,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import {
  addWorldVaryings,
  extendMaterial,
  insertAfter,
  replaceChunk,
} from '../../../render/shader';
import type { TextureSet } from '../../../render/textures';
import { FACADE_GLSL } from './facade.glsl';
import { Surface } from './style';

/** Uniforms the layer updates every frame. */
export interface BuildingUniforms {
  /** Share of windows that are lit, 0..1. */
  uLit: IUniform<number>;
  /** Position of the authored apartment entrance in this bake. */
  uFlatEntrance: IUniform<Vector3>;
  /** Sky colour mirrored in window glass when there is no environment map, linear. */
  uSky: IUniform<Color>;
  /** Direction to the sun in world space; a zero y disables painted shadows. */
  uSunDir: IUniform<Vector3>;
  /** 1 / repeatMeters of the wall, stone, roof and second roof texture. */
  uScale: IUniform<Vector4>;
  /**
   * Dithered cross-fade between two detail levels: x is the progress 0..1, y the side
   * (0 off, 1 the level that appears, -1 the level that leaves). The two sides keep
   * complementary pixels, so together they always cover the building once.
   */
  uFade: IUniform<Vector2>;
  [name: string]: IUniform;
}

/** Texture sets the building material samples. */
export interface BuildingTextures {
  wall: TextureSet;
  /** Rubble masonry. */
  stone: TextureSet;
  roof: TextureSet;
  /** Second, older roof tile. */
  roofB: TextureSet;
}

const VERTEX_PARS = /* glsl */ `
attribute vec4 aParams;
attribute vec4 aStyle;
attribute vec4 aTint;
attribute vec4 aAccent;
attribute vec4 aBay;
varying vec4 vSecParams;
varying vec4 vSecStyle;
varying vec4 vSecTint;
varying vec4 vSecAccent;
varying vec4 vSecBay;
varying vec2 vSecUv;
`;

const VERTEX_MAIN = /* glsl */ `
vSecParams = aParams;
vSecStyle = aStyle;
vSecTint = aTint;
vSecAccent = aAccent;
vSecBay = aBay;
vSecUv = uv;
`;

const FRAGMENT_PARS = /* glsl */ `
uniform sampler2D uWallMap;
uniform sampler2D uWallOrm;
uniform sampler2D uStoneMap;
uniform sampler2D uRoofMap;
uniform sampler2D uRoofNormal;
uniform sampler2D uRoofOrm;
uniform sampler2D uRoofBMap;
uniform sampler2D uRoofBNormal;
uniform vec4 uScale;
uniform float uLit;
uniform vec3 uFlatEntrance;
uniform vec3 uSky;
uniform vec3 uSunDir;
uniform vec2 uFade;
varying vec4 vSecParams;
varying vec4 vSecStyle;
varying vec4 vSecTint;
varying vec4 vSecAccent;
varying vec4 vSecBay;
varying vec2 vSecUv;

vec3 secAlbedo;
float secRough;
float secMetal;
vec3 secEmissive;
vec3 secMapN;
float secGlass;
float secSunOcc;
float secAo;
/** View and sun direction in the frame of a wall: along, up, outwards. */
vec3 secVt;
vec3 secSt;

${NOISE_GLSL}

// Weathering noise: flat on the low tier, where the fill rate is the budget.
#ifdef SEC_FACADE_LITE
#define secWearNoise(p) 0.5
#define secWearFbm(p) 0.5
#else
#define secWearNoise(p) secNoise2(p)
#define secWearFbm(p) secFbm2(p)
#endif

const vec3 SEC_BASALT = vec3(0.075, 0.074, 0.074);
const vec3 SEC_GLASS = vec3(0.02, 0.028, 0.036);

vec3 secLin(vec3 c) { return pow(c, vec3(2.2)); }
/** Building seed folded to 0..256 so that hashes and noise keep their precision. */
float secSeed() { return mod(floor(vSecStyle.w + 0.5), 4096.0) / 16.0; }

/** Box-filtered indicator of [lo, hi] at p for a pixel footprint w. */
float secSpan(float p, float lo, float hi, float w) {
  w = max(w, 1e-4);
  return clamp((min(p + 0.5 * w, hi) - max(p - 0.5 * w, lo)) / w, 0.0, 1.0);
}
/** Like secSpan for a feature repeating with the given period: tends to its mean coverage. */
float secSpanP(float p, float lo, float hi, float w, float period) {
  float far = smoothstep(0.45, 1.1, w / period);
  return mix(secSpan(p, lo, hi, w), clamp((hi - lo) / period, 0.0, 1.0), far);
}
float secRect(vec2 p, vec2 lo, vec2 hi, vec2 w) {
  return secSpan(p.x, lo.x, hi.x, w.x) * secSpan(p.y, lo.y, hi.y, w.y);
}
float secRectP(vec2 p, vec2 lo, vec2 hi, vec2 w, vec2 period) {
  return secSpanP(p.x, lo.x, hi.x, w.x, period.x) * secSpanP(p.y, lo.y, hi.y, w.y, period.y);
}
/** Signed distance to a vertical slot with round ends. */
float secSlot(vec2 p, float halfHeight, float radius) {
  p.y = abs(p.y) - max(halfHeight - radius, 0.0);
  return length(vec2(p.x, max(p.y, 0.0))) - radius;
}
/** Stable screen-space dither value 0..1. */
float secDither() {
  return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
}

${FACADE_GLSL}

void secRoof(int surface) {
  float seed = secSeed();
  float age = vSecTint.a;
  int flags = int(vSecStyle.z + 0.5);
  vec3 target = secLin(vSecTint.rgb);
  vec2 world = vSecWorldPos.xz;
  if (surface == ${Surface.RoofFlat}) {
    vec2 uv = world * uScale.x * 0.8;
    vec3 tex = texture2D(uWallMap, uv).rgb;
    vec3 mean = max(textureLod(uWallMap, vec2(0.5), 12.0).rgb, vec3(0.05));
    vec3 col = target * clamp(tex / mean, 0.0, 1.6);
    col *= 0.82 + 0.3 * secWearFbm(world * 0.6 + seed);
    col *= 1.0 - 0.3 * smoothstep(0.55, 0.85, secWearFbm(world * 0.17 + seed * 3.0));
    float tiled = step(target.g * 1.35, target.r);
    vec2 slab = abs(fract(vSecUv / 0.3) - 0.5);
    float px = max(fwidth(vSecUv.x), fwidth(vSecUv.y)) / 0.3;
    float joint = smoothstep(0.5 - px - 0.03, 0.5, max(slab.x, slab.y));
    float tileDetail = tiled * (1.0 - smoothstep(0.3, 1.0, px));
    col *= 1.0 - 0.35 * tileDetail * joint;
    col *= 1.0 + 0.16 * tileDetail * (secHash12(floor(vSecUv / 0.3)) - 0.5);
    secAlbedo = col;
    secRough = 0.92;
    #ifdef SEC_FACADE_LITE
    secMapN = vec3(0.0, 0.0, 1.0);
    #else
    secMapN = texture2D(normalMap, uv).xyz * 2.0 - 1.0;
    #endif
    return;
  }
  bool roofB = (flags & 256) != 0;
  if (surface == ${Surface.Ridge}) {
    float across = vSecUv.x;
    float segment = fract(vSecUv.y / 0.42);
    vec3 col = target * 0.92 * (0.72 + 0.34 * (1.0 - across * across));
    col *= 1.0 - 0.35 * smoothstep(0.86, 1.0, segment);
    col *= 0.85 + 0.3 * secHash12(vec2(floor(vSecUv.y / 0.42), seed));
    secAlbedo = col;
    secRough = 0.85;
    secMapN = normalize(vec3(across * 0.9, 0.0, 1.0));
    return;
  }
  vec2 base = vSecUv + vec2(fract(seed * 0.173), fract(seed * 0.291)) * 2.0;
  vec3 tex;
  vec3 mean;
  float ao = 1.0;
  if (roofB) {
    vec2 uv = base * uScale.w;
    vec2 wrapped = vec2(uv.x, 0.045 + fract(uv.y) * 0.925);
    vec2 dx = dFdx(uv);
    vec2 dy = dFdy(uv);
    tex = textureGrad(uRoofBMap, wrapped, dx, dy).rgb;
    mean = textureLod(uRoofBMap, vec2(0.5), 12.0).rgb;
    float moss = clamp((tex.g - max(tex.r, tex.b)) * 6.0, 0.0, 1.0);
    tex = mix(tex, vec3(dot(tex, vec3(0.3333))) * vec3(1.0, 0.95, 0.78), moss * 0.75);
    mean = mix(mean, vec3(dot(mean, vec3(0.3333))) * vec3(1.1, 0.9, 0.75), 0.6);
    #ifdef SEC_FACADE_LITE
    secMapN = vec3(0.0, 0.0, 1.0);
    #else
    secMapN = textureGrad(uRoofBNormal, wrapped, dx, dy).xyz * 2.0 - 1.0;
    #endif
    secRough = 0.88;
  } else {
    vec2 uv = base * uScale.z;
    tex = texture2D(uRoofMap, uv).rgb;
    mean = textureLod(uRoofMap, vec2(0.5), 12.0).rgb;
    #ifdef SEC_FACADE_LITE
    ao = 0.85;
    secRough = 0.85;
    secMapN = vec3(0.0, 0.0, 1.0);
    #else
    vec3 orm = texture2D(uRoofOrm, uv).rgb;
    ao = orm.r;
    secRough = orm.g;
    secMapN = texture2D(uRoofNormal, uv).xyz * 2.0 - 1.0;
    #endif
  }
  vec3 rel = clamp(tex / max(mean, vec3(0.02)), 0.0, 2.4);
  vec3 col = (flags & 128) != 0 ? target * dot(rel, vec3(0.3333)) : target * rel;
  float macro = secWearFbm(world * 0.23 + seed);
  col *= 1.0 - 0.4 * age * smoothstep(0.35, 0.8, macro);
  float streak = secWearNoise(vec2(vSecUv.x * 2.7 + seed, vSecUv.y * 0.35));
  col *= 1.0 - 0.25 * age * smoothstep(0.5, 0.95, streak);
  float lichen = smoothstep(0.6, 0.8, secWearFbm(world * 0.9 + 31.0 + seed));
  col = mix(col, vec3(0.3, 0.29, 0.2), lichen * age * 0.4);
  col *= 0.8 + 0.2 * smoothstep(0.0, 0.35, vSecUv.y);
  secAlbedo = col * mix(1.0, ao, 0.6);
}

/** Railings, glass balustrades, collectors, awnings, spire tiles and dressed stone. */
void secFitting(int surface) {
  vec3 tint = secLin(vSecTint.rgb);
  float seed = secSeed();
  vec2 uv = vec2(vSecUv.x, vSecUv.y - vSecParams.w);
  vec2 fw = fwidth(vSecUv);
  float px = max(fw.x, fw.y);
  secMapN = vec3(0.0, 0.0, 1.0);
  if (surface == ${Surface.Rail}) {
    float cover;
    if (vSecAccent.a * 255.0 > 0.5 && vSecAccent.a * 255.0 < 1.5) {
      cover = secSpanP(fract(vSecUv.x / 0.24) * 0.24, 0.0, 0.075, fw.x, 0.24);
      cover = max(cover, secSpanP(fract(vSecUv.y / 1.2) * 1.2, 0.0, 0.09, fw.y, 1.2));
      secRough = 0.8;
    } else {
      float bar = secSpanP(fract(uv.x / 0.115) * 0.115, 0.0, 0.02, fw.x, 0.115);
      float top = secSpan(uv.y, 0.875, 0.93, fw.y);
      float mid = secSpan(uv.y, 0.74, 0.765, fw.y);
      float foot = secSpan(uv.y, 0.0, 0.035, fw.y);
      vec2 loop = vec2((fract(uv.x / 0.115 + 0.5) - 0.5) * 0.115, uv.y - 0.82);
      float curl = 1.0 - smoothstep(0.006, 0.006 + px, abs(length(loop) - 0.04));
      cover = max(max(bar * step(uv.y, 0.75), max(top, mid)), max(foot, curl));
      secRough = 0.45;
      secMetal = 0.6;
    }
    float far = smoothstep(0.02, 0.08, px);
    if (cover < mix(0.5, secDither(), far)) discard;
    secAlbedo = tint;
    return;
  }
  if (surface == ${Surface.MarketGlass} || surface == ${Surface.MarketStall}) {
    // Tall panes catch the sky. The lintel and jambs shelter the edges of the glass.
    float jamb = min(uv.x, vSecParams.z - uv.x);
    float rim = smoothstep(0.0, 0.13, min(jamb, uv.y));
    secAlbedo = tint * mix(0.36, 1.09, smoothstep(0.0, 2.7, uv.y)) * (0.48 + 0.52 * rim);
    secRough = 0.11;
    secGlass = 0.78;
    if (surface == ${Surface.MarketStall}) {
      // A pair of stepped timber trays, 28 cm behind the glass. Slip the display past the
      // external mullions at walking speed. The low tier keeps just the two painted shelves.
      vec2 p = uv;
      #ifndef SEC_FACADE_LITE
      vec3 n = normalize(vSecWorldNormal);
      vec3 eye = cameraPosition - vSecWorldPos;
      p -= 0.28 * vec2(dot(eye.xz, vec2(n.z, -n.x)), eye.y) / max(dot(eye, n), 0.45);
      #endif
      float tray = secRect(p, vec2(0.03, -0.6), vec2(vSecParams.z - 0.03, 0.82), fw);
      float row = floor(p.y / 0.41);
      float slot = p.x + row * 0.34;
      float bin = mod(floor(slot / 0.68) + row, 3.0);
      vec3 crop = bin < 0.5 ? vec3(0.93, 0.28, 0.028)
        : (bin < 1.5 ? vec3(0.48, 0.64, 0.065) : vec3(0.74, 0.073, 0.036));
      float wood = secSpan(mod(p.y, 0.41), 0.0, 0.135, fw.y);
      #ifndef SEC_FACADE_LITE
      float divider = secSpan(mod(slot, 0.68), 0.0, 0.034, fw.x);
      wood = max(wood, divider);
      vec2 fruit = fract(vec2(slot / 0.136 + 0.5 * floor(p.y / 0.136), p.y / 0.136)) - 0.5;
      float mound = 1.0 - smoothstep(0.35, 0.52, length(fruit - vec2(-0.045, 0.09)));
      crop *= mix(0.32 + 0.66 * mound, 0.71, smoothstep(0.012, 0.062, px));
      #endif
      vec3 goods = mix(crop, vec3(0.29, 0.14, 0.057), wood);
      secAlbedo = mix(secAlbedo, goods * 0.6, tray);
      secEmissive = mix(vec3(0.038, 0.024, 0.011), goods * 0.31, tray) * uLit * rim;
    }
    return;
  }
  if (surface == ${Surface.GlassRail}) {
    float rail = secSpan(uv.y, 0.99, 1.06, fw.y);
    float post = secSpanP(fract(vSecUv.x / 1.6) * 1.6, 0.0, 0.05, fw.x, 1.6);
    float metal = max(rail, post);
    secAlbedo = mix(tint * 0.16, vec3(0.5, 0.51, 0.52), metal);
    secRough = mix(0.05, 0.4, metal);
    secMetal = metal * 0.7;
    secGlass = 0.55 * (1.0 - metal);
    return;
  }
  if (surface == ${Surface.Solar}) {
    vec2 panel = vec2(1.04, 1.63);
    vec2 m = abs(fract(vSecUv / panel) - 0.5) * panel;
    float frame = max(
      secSpan(m.x, 0.5 * panel.x - 0.03, panel.x, fw.x),
      secSpan(m.y, 0.5 * panel.y - 0.03, panel.y, fw.y)
    );
    vec2 c = abs(fract(vSecUv / 0.157) - 0.5);
    float lines = (1.0 - smoothstep(0.02, 0.2, px)) * step(0.46, max(c.x, c.y));
    vec3 cell = mix(vec3(0.008, 0.014, 0.04), vec3(0.03, 0.04, 0.07), lines);
    secAlbedo = mix(cell, vec3(0.6, 0.61, 0.62), frame);
    secRough = mix(0.08, 0.4, frame);
    secMetal = frame * 0.8;
    secGlass = (1.0 - frame) * 0.8;
    return;
  }
  if (surface == ${Surface.Awning}) {
    float striped = step(0.5, vSecAccent.a * 255.0) * step(vSecAccent.a * 255.0, 1.5);
    float stripe = secSpanP(fract(vSecUv.x / 0.3) * 0.3, 0.0, 0.15, fw.x, 0.3);
    vec3 col = mix(tint, vec3(0.82, 0.79, 0.7), striped * stripe);
    col *= 0.9 + 0.1 * sin(vSecUv.x * 9.0 + seed) * sin(vSecUv.y * 5.0);
    col *= 0.85 + 0.15 * secWearNoise(vSecUv * 1.7 + seed);
    secAlbedo = col;
    secRough = 0.92;
    return;
  }
  if (surface == ${Surface.Spire}) {
    float s = 0.32;
    vec2 d = vec2(vSecUv.x + vSecUv.y, vSecUv.x - vSecUv.y) / s;
    vec2 id = floor(d);
    float pick = mod(id.x + 2.0 * id.y, 3.0);
    vec3 col = pick < 0.5 ? vec3(0.78, 0.77, 0.72)
      : (pick < 1.5 ? vec3(0.05, 0.12, 0.3) : vec3(0.62, 0.42, 0.1));
    vec2 f = abs(fract(d) - 0.5);
    float joint = smoothstep(0.5 - px / s - 0.04, 0.5, max(f.x, f.y));
    col = mix(col, vec3(0.3, 0.29, 0.27), joint * (1.0 - smoothstep(0.1, 0.5, px / s)));
    col = mix(col, vec3(0.4, 0.41, 0.44), smoothstep(0.15, 0.6, px / s) * 0.7);
    secAlbedo = col * (0.85 + 0.3 * secHash12(id + seed));
    secRough = 0.3;
    return;
  }
  vec3 block = secBasalt(vec2(vSecUv.x, vSecUv.y * 0.6), 1.0 - smoothstep(0.04, 0.22, px));
  secAlbedo = block * (tint / SEC_BASALT) * 0.85;
  secRough = 0.78;
  #ifndef SEC_FACADE_LITE
  secMapN = texture2D(normalMap, vSecUv * uScale.x).xyz * 2.0 - 1.0;
  #endif
}

void secSurface() {
  if (uFade.y != 0.0) {
    float secKeep = secDither();
    if (uFade.y > 0.0 ? secKeep >= uFade.x : secKeep < uFade.x) discard;
  }
  int surface = int(mod(vSecStyle.x + 0.5, 16.0));
  secEmissive = vec3(0.0);
  secGlass = 0.0;
  secSunOcc = 1.0;
  secAo = 1.0;
  secMetal = 0.0;
  if (surface == ${Surface.Wall} || surface == ${Surface.Plain}) {
    secPlaster(vSecUv.x, vSecUv.y, secSeed(), vSecTint.a, secLin(vSecTint.rgb));
    if (surface == ${Surface.Wall}) {
      vec3 n = normalize(vSecWorldNormal);
      vec3 t = normalize(vec3(n.z, 0.0, -n.x) + vec3(1e-5, 0.0, 0.0));
      vec3 v = normalize(cameraPosition - vSecWorldPos);
      secVt = vec3(dot(v, t), v.y, dot(v, n));
      secSt = vec3(dot(uSunDir, t), uSunDir.y, dot(uSunDir, n));
      secWall(vSecUv.x, vSecUv.y, fwidth(vSecUv));
    }
  } else if (surface == ${Surface.RoofTile} || surface == ${Surface.RoofFlat} ||
    surface == ${Surface.Ridge}) {
    secRoof(surface);
  } else {
    secFitting(surface);
  }
}
`;

const FRAGMENT_EMISSIVE = /* glsl */ `
{
  vec3 secView = normalize(cameraPosition - vSecWorldPos);
  vec3 secN = inverseTransformDirection(normal, viewMatrix);
  vec3 secR = reflect(-secView, secN);
  float secFresnel = 0.04 + 0.96 * pow(1.0 - max(dot(secView, secN), 0.0), 5.0);
  vec3 secMirror = mix(uSky * 0.3, uSky, smoothstep(-0.1, 0.3, secR.y));
  #if defined( ENVMAP_TYPE_CUBE_UV ) && ! defined( SEC_FACADE_LITE )
    secMirror = textureCubeUV(envMap, envMapRotation * secR, 0.06).rgb * envMapIntensity;
  #endif
  secMirror *= mix(0.3, 1.0, smoothstep(-0.05, 0.3, secR.y));
  totalEmissiveRadiance += secEmissive + secGlass * secMirror * (0.05 + 0.6 * secFresnel);
}
`;

const FRAGMENT_LIGHT = /* glsl */ `
reflectedLight.directDiffuse *= secSunOcc;
reflectedLight.directSpecular *= secSunOcc;
reflectedLight.indirectDiffuse *= secAo;
`;

/** Point the texture uniforms of the building material at the given sets. */
export function applyBuildingTextures(
  material: MeshStandardMaterial,
  uniforms: BuildingUniforms,
  sets: BuildingTextures,
): void {
  // The lite shader reads no normal map (see createBuildingMaterial).
  if (material.normalMap) material.normalMap = sets.wall.normalMap;
  uniforms.uWallMap.value = sets.wall.map;
  uniforms.uWallOrm.value = sets.wall.roughnessMap;
  uniforms.uStoneMap.value = sets.stone.map;
  uniforms.uRoofMap.value = sets.roof.map;
  uniforms.uRoofNormal.value = sets.roof.normalMap;
  uniforms.uRoofOrm.value = sets.roof.roughnessMap;
  uniforms.uRoofBMap.value = sets.roofB.map;
  uniforms.uRoofBNormal.value = sets.roofB.normalMap;
  uniforms.uScale.value.set(
    1 / sets.wall.repeatMeters,
    1 / sets.stone.repeatMeters,
    1 / sets.roof.repeatMeters,
    1 / sets.roofB.repeatMeters,
  );
}

/**
 * Create the shared building material and the uniforms to animate it. lite (the low tier)
 * compiles the cheap facade: one texture read per wall or roof pixel, flat weathering, no
 * normal maps, projected room backs and sky colour in the glass.
 * About a third of the full shader's cost per pixel on an integrated GPU.
 */
export function createBuildingMaterial(
  sets: BuildingTextures,
  lite = false,
): {
  material: MeshStandardMaterial;
  uniforms: BuildingUniforms;
} {
  const uniforms: BuildingUniforms = {
    uLit: { value: 0 },
    uFlatEntrance: { value: new Vector3(0, -1e5, 0) },
    uSky: { value: new Color(0.5, 0.65, 0.8) },
    uSunDir: { value: new Vector3(0, 1, 0) },
    uScale: { value: new Vector4(1, 1, 1, 1) },
    uWallMap: { value: null },
    uWallOrm: { value: null },
    uStoneMap: { value: null },
    uRoofMap: { value: null },
    uRoofNormal: { value: null },
    uRoofOrm: { value: null },
    uRoofBMap: { value: null },
    uRoofBNormal: { value: null },
    uFade: { value: new Vector2(0, 0) },
  };
  const material = new MeshStandardMaterial({
    normalMap: lite ? null : sets.wall.normalMap,
    roughness: 1,
    metalness: 0,
  });
  if (lite) material.defines = { ...material.defines, SEC_FACADE_LITE: '' };
  material.name = 'buildings';
  applyBuildingTextures(material, uniforms, sets);
  extendMaterial(material, {
    key: lite ? 'sec-buildings-3-lite' : 'sec-buildings-3',
    uniforms,
    edit(shader) {
      addWorldVaryings(shader);
      shader.vertexShader = insertAfter(shader.vertexShader, 'common', VERTEX_PARS);
      shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex', VERTEX_MAIN);
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'clipping_planes_pars_fragment',
        FRAGMENT_PARS,
      );
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        'map_fragment',
        'secSurface();\ndiffuseColor.rgb *= secAlbedo;',
      );
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'roughnessmap_fragment',
        'roughnessFactor = secRough;',
      );
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'metalnessmap_fragment',
        'metalnessFactor = secMetal;',
      );
      // Without a normal map three builds no tangent frame; the lite walls keep their
      // geometric normal (slat and pane tilt are sub-pixel at the scales low renders at).
      if (!lite) {
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          'normal_fragment_maps',
          'normal = normalize(tbn * secMapN);',
        );
      }
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'emissivemap_fragment',
        FRAGMENT_EMISSIVE,
      );
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'lights_fragment_end',
        FRAGMENT_LIGHT,
      );
      // Point lights (the guide light over the figure, lamps) leave no hard glint on glass;
      // the sky and the room behind the pane still show in it.
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        'lights_fragment_begin',
        ShaderChunk.lights_fragment_begin.replace(
          'getPointLightInfo( pointLight, geometryPosition, directLight );',
          'getPointLightInfo( pointLight, geometryPosition, directLight );\n' +
            '\t\tdirectLight.color *= 1.0 - secGlass;',
        ),
      );
    },
  });
  return { material, uniforms };
}

/**
 * The two materials of a cross-fade between detail levels: copies of the building material
 * on the same program and the same uniforms, except for their side of the fade. set() gives
 * both the progress.
 */
export function createBuildingFadeMaterials(base: MeshStandardMaterial): {
  appear: MeshStandardMaterial;
  leave: MeshStandardMaterial;
  set(progress: number): void;
} {
  const side = (name: string, sign: number): [MeshStandardMaterial, IUniform<Vector2>] => {
    const fade = { value: new Vector2(0, sign) };
    const material = base.clone();
    // MeshStandardMaterial.copy resets defines to { STANDARD }: without SEC_FACADE_LITE the
    // low tier's copies (no normal map) would compile the full shader and fail on normalMap.
    material.defines = { ...base.defines };
    material.name = name;
    material.onBeforeCompile = (shader, renderer) => {
      try {
        base.onBeforeCompile(shader, renderer);
      } finally {
        shader.uniforms.uFade = fade;
      }
    };
    material.customProgramCacheKey = () => base.customProgramCacheKey();
    return [material, fade];
  };
  const [appear, appearFade] = side('buildings-appear', 1);
  const [leave, leaveFade] = side('buildings-leave', -1);
  return {
    appear,
    leave,
    set(progress: number): void {
      appearFade.value.x = progress;
      leaveFade.value.x = progress;
    },
  };
}
