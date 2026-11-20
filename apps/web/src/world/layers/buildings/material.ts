/**
 * One material for all building surfaces. The fragment shader draws facades procedurally
 * (floors, window bays, doors, shutters, basalt surrounds, balconies, weathering, lit windows)
 * from per-vertex parameters, so a chunk needs a single draw call. Features are box-filtered
 * with the pixel footprint and fade to their mean at distance.
 */
import { Color, MeshStandardMaterial, Vector3, type IUniform, type Texture } from 'three';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import {
  addWorldVaryings,
  extendMaterial,
  insertAfter,
  replaceChunk,
} from '../../../render/shader';
import type { TextureSet } from '../../../render/textures';

/** Uniforms the layer updates every frame. */
export interface BuildingUniforms {
  /** Share of windows that are lit, 0..1. */
  uLit: IUniform<number>;
  /** Sky colour mirrored in window glass, linear. */
  uSky: IUniform<Color>;
  [name: string]: IUniform;
}

const VERTEX_PARS = /* glsl */ `
attribute vec4 aParams;
attribute vec4 aStyle;
attribute vec4 aTint;
attribute vec4 aAccent;
varying vec4 vSecParams;
varying vec4 vSecStyle;
varying vec4 vSecTint;
varying vec3 vSecAccent;
varying vec2 vSecUv;
`;

const VERTEX_MAIN = /* glsl */ `
vSecParams = aParams;
vSecStyle = aStyle;
vSecTint = aTint;
vSecAccent = aAccent.rgb;
vSecUv = uv;
`;

const FRAGMENT_PARS = /* glsl */ `
uniform sampler2D uWallMap;
uniform sampler2D uWallOrm;
uniform sampler2D uRoofMap;
uniform sampler2D uRoofNormal;
uniform sampler2D uRoofOrm;
uniform float uWallScale;
uniform float uRoofScale;
uniform vec3 uRoofMean;
uniform float uLit;
uniform vec3 uSky;
varying vec4 vSecParams;
varying vec4 vSecStyle;
varying vec4 vSecTint;
varying vec3 vSecAccent;
varying vec2 vSecUv;

vec3 secAlbedo;
float secRough;
vec3 secEmissive;
vec3 secMapN;
float secGlass;

${NOISE_GLSL}

const vec3 SEC_BASALT = vec3(0.085, 0.083, 0.082);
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
vec3 secBasalt(vec2 p, float detail) {
  vec2 cell = vec2(p.x * 2.4 + step(1.0, mod(p.y * 3.2, 2.0)) * 0.5, p.y * 3.2);
  float shade = secHash12(floor(cell));
  vec2 f = fract(cell);
  float joint = smoothstep(0.0, 0.08, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
  return SEC_BASALT * mix(1.0, (0.65 + 0.8 * shade) * (0.55 + 0.45 * joint), detail);
}

void secPlaster(float along, float y, float seed, float age, vec3 tint) {
  float eaveY = vSecParams.x;
  float ground = vSecParams.w;
  vec2 puv = vec2(along + fract(seed * 0.137) * 9.0, y) * uWallScale;
  vec3 tex = texture2D(uWallMap, puv).rgb;
  vec3 orm = texture2D(uWallOrm, puv).rgb;
  vec3 col = tint * tex * 1.05 * mix(1.0, orm.r, 0.5);
  float blotch = secFbm2(vec2(along * 0.31 + seed, y * 0.31));
  col *= 1.0 - age * 0.2 * smoothstep(0.42, 0.8, blotch);
  float run = secNoise2(vec2(along * 4.3 + seed, y * 0.22));
  float below = max(eaveY - y, 0.0);
  col *= 1.0 - age * 0.3 * exp(-below * 0.6) * smoothstep(0.35, 0.9, run);
  float above = max(y - ground, 0.0);
  float splash = (0.15 + 0.4 * age) * exp(-above * 1.7) * step(0.5, vSecParams.z);
  col = mix(col, vec3(0.17, 0.15, 0.125), splash);
  secAlbedo = col;
  secRough = orm.g;
  secMapN = texture2D(normalMap, puv).xyz * 2.0 - 1.0;
}

void secWall(float along, float y, vec2 fw) {
  float eaveY = vSecParams.x;
  float fh = max(vSecParams.y, 2.0);
  float len = vSecParams.z;
  float ground = vSecParams.w;
  int facade = int(vSecStyle.x + 0.5) / 16;
  float levels = floor(vSecStyle.y + 0.5);
  int flags = int(vSecStyle.z + 0.5);
  float seed = secSeed();
  float age = vSecTint.a;
  vec3 wall = secLin(vSecTint.rgb);
  vec3 accent = secLin(vSecAccent);
  bool basaltFrames = (flags & 1) != 0;
  bool shutters = (flags & 2) != 0;
  bool balconies = (flags & 4) != 0;
  bool quoins = (flags & 8) != 0;
  bool basaltSocle = (flags & 16) != 0;
  bool shops = (flags & 32) != 0;
  bool tower = (flags & 64) != 0;

  float r1 = secHash12(vec2(seed, 1.7));
  float r2 = secHash12(vec2(seed, 9.2));
  float r3 = secHash12(vec2(seed, 23.1));
  float r4 = secHash12(vec2(seed, 57.9));
  float edgeId = floor(len * 16.0 + 0.5) * 0.37 + seed;
  float detail = 1.0 - smoothstep(0.04, 0.22, max(fw.x, fw.y));
  float below = eaveY - y;
  float floorY = eaveY - levels * fh;
  vec3 col = secAlbedo;
  vec3 stone = secBasalt(vec2(along, y), detail);
  vec3 trimCol = basaltFrames ? stone : mix(wall, vec3(0.8), 0.5) * 1.02;
  float glass = 0.0;
  float smooth_ = 0.0;
  vec3 emissive = vec3(0.0);

  if (!tower) {
    vec3 paint = r3 < 0.4 ? mix(accent, wall, 0.45) : mix(wall * 0.5, vec3(0.2), 0.35);
    vec3 socle = basaltSocle ? stone : paint;
    col = mix(col, socle, secSpan(y, ground - 50.0, ground + 0.75, fw.y));
  }
  if (quoins && len > 4.5) {
    float q = max(secSpan(along, 0.0, 0.36, fw.x), secSpan(along, len - 0.36, len, fw.x));
    col = mix(col, stone, q);
  }
  if (facade != 3) {
    float band = secSpan(below, 0.0, 0.24, fw.y);
    col = mix(col, trimCol, band * 0.9);
    col *= 1.0 - 0.25 * secSpan(below, 0.24, 0.5, fw.y) * exp(-max(below - 0.24, 0.0) * 6.0);
  }

  float fi = floor(below / fh);
  float cy = (fi + 1.0) * fh - below;
  bool inFloors = below > 0.0 && fi < levels - 0.5;
  bool groundFloor = fi > levels - 1.5;

  if (facade == 0 && inFloors) {
    float margin = 0.5 + 0.25 * r2;
    float usable = len - 2.0 * margin;
    float n = floor(usable / mix(2.2, 3.0, r1) + 0.4);
    if (n >= 1.0) {
      float bw = usable / n;
      float bi = clamp(floor((along - margin) / bw), 0.0, n - 1.0);
      float cx = along - margin - (bi + 0.5) * bw;
      vec2 p = vec2(cx, cy);
      vec2 period = vec2(bw, fh);
      vec2 wid = vec2(bi + edgeId * 3.1, fi + seed * 0.77);
      float wr = secHash12(wid);
      float wr2 = secHash12(wid + 41.3);
      float ww = min(mix(0.95, 1.25, r3), bw - 0.9);
      float wh = min(mix(1.45, 1.75, r2), fh - 1.35);
      float sill = 0.95;
      bool balcony = balconies && !groundFloor && (r4 < 0.5 || mod(bi, 2.0) < 0.5);
      if (balcony) {
        sill = 0.14;
        wh = min(2.2, fh - 0.75);
      }
      bool doorOk = abs(ground - floorY) < 0.9;
      float doorBay = floor(secHash12(vec2(edgeId, 3.3)) * n);
      bool door = groundFloor && doorOk && len > 3.0 &&
        ((abs(bi - doorBay) < 0.5 && secHash12(vec2(edgeId, 7.7)) < 0.75) || (shops && wr < 0.5));
      if (door) {
        sill = 0.03;
        wh = min(2.2, fh - 0.5);
        ww = min(shops ? 1.35 : 1.05, bw - 0.6);
      }
      vec2 lo = vec2(-0.5 * ww, sill);
      vec2 hi = vec2(0.5 * ww, sill + wh);
      float open = secRectP(p, lo, hi, fw, period);
      float frame = secRectP(p, lo - 0.13, hi + vec2(0.13, 0.15), fw, period);
      col = mix(col, trimCol, frame);
      float under = secSpan(cx, lo.x, hi.x, fw.x) * step(cy, lo.y);
      under *= exp(-max(lo.y - cy, 0.0) * 1.6);
      col *= 1.0 - age * 0.4 * under * secNoise2(vec2(along * 9.0, seed)) * detail;

      vec2 q = clamp((p - lo) / (hi - lo), 0.0, 1.0);
      vec3 inner = SEC_GLASS;
      float isGlass = 1.0;
      float lit = step(wr, uLit * (0.35 + 1.3 * r4 * r4));
      if (door) {
        vec2 panel = abs(fract(q * vec2(2.0, 3.0)) - 0.5);
        float inset = step(max(panel.x, panel.y), 0.36);
        inner = accent * (0.75 + 0.3 * r2) * mix(1.0, 0.72 + 0.28 * inset, detail);
        isGlass = 0.0;
        lit = 0.0;
        if (shops && wr2 < 0.6) {
          float pane = step(0.3, q.y) * step(abs(q.x - 0.5), 0.4) * step(q.y, 0.92);
          inner = mix(inner, SEC_GLASS, pane);
          isGlass = pane;
          lit = pane * step(wr, uLit * 1.6);
        }
      } else if (shutters && wr2 < 0.2) {
        float louvre = 0.7 + 0.3 * step(0.5, fract(cy * 13.0));
        inner = accent * mix(0.85, louvre, detail);
        isGlass = 0.0;
        lit = 0.0;
      } else {
        float drawn = step(wr2, 0.75) * step(1.0 - 0.9 * secHash12(wid + 7.7), q.y);
        inner = mix(inner, vec3(0.5, 0.48, 0.43), drawn * 0.8);
        float bar = max(
          secSpan(cx, -0.03, 0.03, fw.x),
          secSpan(cy, sill + wh * 0.62 - 0.03, sill + wh * 0.62 + 0.03, fw.y)
        );
        float rim = 1.0 - secRect(p, lo + 0.06, hi - 0.06, fw);
        float sash = max(bar, rim) * detail;
        vec3 sashCol = r4 < 0.7 ? vec3(0.8, 0.79, 0.76) : accent;
        inner = mix(inner, sashCol, sash);
        isGlass = (1.0 - sash) * (1.0 - drawn * 0.6);
        vec3 warm = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.8, 0.5), wr2);
        if (wr2 > 0.94) warm = vec3(0.5, 0.68, 1.0);
        emissive += warm * lit * (1.0 - sash * 0.85) * mix(0.55 + 0.6 * q.y, 0.8, drawn);
      }
      inner *= 1.0 - 0.5 * secSpan(cy, hi.y - 0.14, hi.y, fw.y) * detail;
      col = mix(col, inner, open);
      glass = open * isGlass;
      smooth_ = open;
      emissive *= open;

      if (shutters && !door && bw > ww + 1.5) {
        float sx = abs(cx) - (0.5 * ww + 0.13);
        float leaf = secSpanP(sx, 0.0, 0.46, fw.x, bw) * secSpanP(cy, lo.y, hi.y, fw.y, fh);
        float louvre = 0.72 + 0.28 * step(0.5, fract(cy * 13.0));
        col = mix(col, accent * mix(0.86, louvre, detail), leaf);
      }
      if (balcony) {
        float reach = 0.5 * ww + 0.42;
        float sx = secSpanP(cx, -reach, reach, fw.x, bw);
        float bars = mix(step(fract(cx * 8.0), 0.2), 0.2, 1.0 - detail);
        float rail = max(bars * secSpan(cy, 0.12, 1.0, fw.y), secSpan(cy, 0.96, 1.03, fw.y));
        col = mix(col, vec3(0.012), sx * rail * 0.92);
        glass *= 1.0 - sx * rail;
        col = mix(col, SEC_BASALT * 1.6, sx * secSpanP(cy, 0.0, 0.12, fw.y, fh));
      }
      if (balconies && fi > 0.5 && (r4 < 0.5 || mod(bi, 2.0) < 0.5)) {
        float reach = 0.5 * ww + 0.42;
        float shade = secSpan(cx, -reach, reach, fw.x) * smoothstep(0.45, 0.0, fh - cy);
        col *= 1.0 - 0.35 * shade * detail;
      }
    }
  } else if ((facade == 1 || facade == 2) && inFloors) {
    float margin = 0.25;
    float usable = len - 2.0 * margin;
    float n = floor(usable / (facade == 2 ? mix(3.2, 3.9, r1) : mix(2.7, 3.5, r1)) + 0.5);
    if (n >= 1.0) {
      float bw = usable / n;
      float bi = clamp(floor((along - margin) / bw), 0.0, n - 1.0);
      float cx = along - margin - (bi + 0.5) * bw;
      vec2 p = vec2(cx, cy);
      vec2 period = vec2(bw, fh);
      vec2 wid = vec2(bi + edgeId * 3.1, fi + seed * 0.77);
      float wr = secHash12(wid);
      float wr2 = secHash12(wid + 41.3);
      float lit = step(wr, uLit * (0.35 + 1.3 * r4 * r4));
      vec3 warm = mix(vec3(1.0, 0.6, 0.26), vec3(1.0, 0.82, 0.55), wr2);
      bool loggia = facade == 2 || secHash12(vec2(bi + edgeId, 5.0)) < 0.35;
      if (groundFloor) {
        vec2 lo = vec2(-0.5 * bw + 0.3, 0.12);
        vec2 hi = vec2(0.5 * bw - 0.3, min(2.7, fh - 0.45));
        float open = secRectP(p, lo, hi, fw, period);
        float mullion = secSpan(abs(fract(cx / 1.3) - 0.5) * 1.3, 0.0, 0.035, fw.x) * detail;
        col = mix(col, mix(SEC_GLASS, vec3(0.05), mullion), open);
        glass = open * (1.0 - mullion);
        smooth_ = open;
        emissive += warm * step(wr, uLit * 1.4) * open * 0.7;
      } else if (loggia) {
        vec2 lo = vec2(-0.5 * bw + 0.13, 0.0);
        vec2 hi = vec2(0.5 * bw - 0.13, fh - 0.3);
        float open = secRectP(p, lo, hi, fw, period);
        vec2 q = clamp((p - lo) / (hi - lo), 0.0, 1.0);
        vec3 back = wall * 0.3 * (0.75 + 0.25 * q.y);
        float pane = step(0.14, q.x) * step(q.x, 0.86) * step(cy, hi.y - 0.25);
        back = mix(back, SEC_GLASS, pane * 0.9);
        back = mix(back, vec3(0.3, 0.29, 0.27), pane * step(wr2, 0.4) * step(0.5, q.x) * 0.7);
        vec3 glow = warm * lit * pane * 0.75;
        float guard = secSpan(cy, 0.0, 1.05, fw.y);
        float railTop = secSpan(cy, 1.0, 1.06, fw.y) * detail;
        vec3 guardCol = facade == 2 ? vec3(0.32, 0.42, 0.46) : wall * 0.8;
        back = mix(back, guardCol, guard * (facade == 2 ? 0.62 : 1.0));
        back = mix(back, vec3(0.55), railTop);
        glow *= 1.0 - guard * 0.5;
        col = mix(col, back, open);
        glass = open * max(pane * (1.0 - guard), facade == 2 ? guard * 0.8 : 0.0);
        smooth_ = glass;
        emissive += glow * open;
      } else {
        vec2 lo = vec2(-0.5 * bw + 0.1, 0.95);
        vec2 hi = vec2(0.5 * bw - 0.1, fh - 0.7);
        float open = secRectP(p, lo, hi, fw, period);
        float mullion = max(
          secSpan(abs(cx), 0.0, 0.03, fw.x),
          1.0 - secRect(p, lo + 0.05, hi - 0.05, fw)
        ) * detail;
        float drawn = step(wr2, 0.5) * step(1.0 - 0.8 * wr, (cy - lo.y) / (hi.y - lo.y));
        vec3 inner = mix(SEC_GLASS, vec3(0.5, 0.49, 0.46), drawn * 0.75);
        inner = mix(inner, vec3(0.1), mullion);
        col = mix(col, inner, open);
        glass = open * (1.0 - mullion) * (1.0 - drawn * 0.6);
        smooth_ = open;
        emissive += warm * lit * open * (1.0 - mullion) * 0.8;
      }
    }
  } else if (facade == 4) {
    if (tower) {
      float radius = min(0.6, len * 0.17);
      vec2 p = vec2(along - 0.5 * len, y - (eaveY - 1.2 - 2.2 * radius));
      float sd = secSlot(p, 2.2 * radius, radius);
      float px = max(fw.x, fw.y);
      col = mix(col, stone, clamp(0.5 - (sd - 0.16) / px, 0.0, 1.0));
      col = mix(col, vec3(0.008), clamp(0.5 - sd / px, 0.0, 1.0));
      col = mix(col, stone, secSpan(below, 0.0, 0.3, fw.y));
    } else if (below > 0.0) {
      float height = levels * fh;
      float usable = len - 3.0;
      float n = floor(usable / 4.6 + 0.5);
      if (n >= 1.0 && height > 5.0) {
        float bw = usable / n;
        float bi = clamp(floor((along - 1.5) / bw), 0.0, n - 1.0);
        float cx = along - 1.5 - (bi + 0.5) * bw;
        float halfH = clamp(height * 0.19, 0.9, 2.4);
        vec2 p = vec2(cx, y - (floorY + height * 0.58));
        float sd = secSlot(p, halfH, 0.5);
        float px = max(fw.x, fw.y);
        float far = smoothstep(0.5, 1.5, px);
        float open = mix(clamp(0.5 - sd / px, 0.0, 1.0), 0.03, far);
        col = mix(col, stone, mix(clamp(0.5 - (sd - 0.16) / px, 0.0, 1.0), 0.05, far));
        float pick = secHash12(floor(p * 5.0));
        vec3 stained = mix(vec3(0.02, 0.03, 0.07), vec3(0.09, 0.03, 0.02), pick);
        col = mix(col, stained, open);
        glass = open * 0.6;
        smooth_ = open;
        emissive += vec3(1.0, 0.7, 0.35) * open * uLit * 0.5;
      }
    }
  }

  secAlbedo = col;
  secRough = mix(secRough, 0.07, glass);
  secRough = mix(secRough, 0.55, max(smooth_ - glass, 0.0));
  secMapN = normalize(mix(secMapN, vec3(0.0, 0.0, 1.0), smooth_));
  float farLit = smoothstep(0.35, 1.2, max(fw.x, fw.y));
  secEmissive = emissive * mix(1.7, 2.4, farLit);
  secGlass = glass;
}

void secRoof(int surface) {
  float seed = secSeed();
  float age = vSecTint.a;
  int flags = int(vSecStyle.z + 0.5);
  vec3 target = secLin(vSecTint.rgb);
  vec2 world = vSecWorldPos.xz;
  if (surface == 2) {
    vec2 uv = world * uWallScale * 0.8;
    vec3 tex = texture2D(uWallMap, uv).rgb;
    vec3 col = target * tex;
    col *= 0.82 + 0.3 * secFbm2(world * 0.6 + seed);
    col *= 1.0 - 0.3 * smoothstep(0.55, 0.85, secFbm2(world * 0.17 + seed * 3.0));
    secAlbedo = col;
    secRough = 0.95;
    secMapN = texture2D(normalMap, uv).xyz * 2.0 - 1.0;
    return;
  }
  if (surface == 4) {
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
  vec2 uv = (vSecUv + vec2(fract(seed * 0.173), fract(seed * 0.291)) * 2.0) * uRoofScale;
  vec3 tex = texture2D(uRoofMap, uv).rgb;
  vec3 orm = texture2D(uRoofOrm, uv).rgb;
  vec3 rel = clamp(tex / max(uRoofMean, vec3(0.02)), 0.0, 2.4);
  vec3 col = (flags & 128) != 0 ? target * dot(rel, vec3(0.3333)) : target * rel;
  float macro = secFbm2(world * 0.23 + seed);
  col *= 1.0 - 0.4 * age * smoothstep(0.35, 0.8, macro);
  float streak = secNoise2(vec2(vSecUv.x * 2.7 + seed, vSecUv.y * 0.35));
  col *= 1.0 - 0.25 * age * smoothstep(0.5, 0.95, streak);
  float lichen = smoothstep(0.6, 0.8, secFbm2(world * 0.9 + 31.0 + seed));
  col = mix(col, vec3(0.3, 0.29, 0.2), lichen * age * 0.4);
  secAlbedo = col * mix(1.0, orm.r, 0.6);
  secRough = orm.g;
  secMapN = texture2D(uRoofNormal, uv).xyz * 2.0 - 1.0;
}

void secSurface() {
  int surface = int(mod(vSecStyle.x + 0.5, 16.0));
  secEmissive = vec3(0.0);
  secGlass = 0.0;
  if (surface == 0 || surface == 3) {
    secPlaster(vSecUv.x, vSecUv.y, secSeed(), vSecTint.a, secLin(vSecTint.rgb));
    if (surface == 0) secWall(vSecUv.x, vSecUv.y, fwidth(vSecUv));
  } else {
    secRoof(surface);
  }
}
`;

const FRAGMENT_EMISSIVE = /* glsl */ `
{
  vec3 secView = normalize(cameraPosition - vSecWorldPos);
  vec3 secN = normalize(vSecWorldNormal);
  vec3 secR = reflect(-secView, secN);
  float secFresnel = 0.04 + 0.96 * pow(1.0 - max(dot(secView, secN), 0.0), 5.0);
  vec3 secMirror = mix(uSky * 0.3, uSky, smoothstep(-0.1, 0.3, secR.y));
  totalEmissiveRadiance += secEmissive + secGlass * secMirror * (0.03 + 0.5 * secFresnel);
}
`;

/** Mean colour of a texture in linear space; fallback if the pixels are not readable. */
export function meanLinearColour(texture: Texture, fallback: Vector3): Vector3 {
  const image = texture.image as { data?: ArrayLike<number> } | null;
  const data = image?.data;
  if (!data || data.length < 4) return fallback.clone();
  const sum = new Vector3();
  const step = Math.max(1, Math.floor(data.length / 4 / 4096)) * 4;
  let count = 0;
  for (let i = 0; i + 2 < data.length; i += step) {
    sum.x += (data[i] / 255) ** 2.2;
    sum.y += (data[i + 1] / 255) ** 2.2;
    sum.z += (data[i + 2] / 255) ** 2.2;
    count += 1;
  }
  return count > 0 ? sum.divideScalar(count) : fallback.clone();
}

/** Create the shared building material and the uniforms to animate it. */
export function createBuildingMaterial(
  plaster: TextureSet,
  roofTile: TextureSet,
): { material: MeshStandardMaterial; uniforms: BuildingUniforms } {
  const uniforms: BuildingUniforms = {
    uLit: { value: 0 },
    uSky: { value: new Color(0.5, 0.65, 0.8) },
    uWallMap: { value: plaster.map },
    uWallOrm: { value: plaster.roughnessMap },
    uRoofMap: { value: roofTile.map },
    uRoofNormal: { value: roofTile.normalMap },
    uRoofOrm: { value: roofTile.roughnessMap },
    uWallScale: { value: 1 / plaster.repeatMeters },
    uRoofScale: { value: 1 / roofTile.repeatMeters },
    uRoofMean: { value: meanLinearColour(roofTile.map, new Vector3(0.3, 0.11, 0.06)) },
  };
  const material = new MeshStandardMaterial({
    normalMap: plaster.normalMap,
    roughness: 1,
    metalness: 0,
  });
  material.name = 'buildings';
  extendMaterial(material, {
    key: 'sec-buildings-1',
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
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        'normal_fragment_maps',
        'normal = normalize(tbn * secMapN);',
      );
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'emissivemap_fragment',
        FRAGMENT_EMISSIVE,
      );
    },
  });
  return { material, uniforms };
}
