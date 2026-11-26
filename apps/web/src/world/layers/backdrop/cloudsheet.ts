/**
 * The top of the cloud bank seen from above: one plane at the top of the bank (one draw call)
 * from which every pixel marches down the slab of cloud along its own line of sight, with a
 * jittered start. Density comes from the cloud cover map and drifting noise and thins towards
 * the top, so the billows end in rounded, sunlit tops that shade themselves. A stack of flat
 * shells showed as translucent slices with seams from an aircraft; the march has none. Where
 * the ground rises into the slab the cloud thins out, so ridges and peaks stand clear. Hidden
 * while the camera is below it.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type DataTexture,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { farFogFragment } from './haze';
import { FAR_CLAMP_GLSL } from './material';

/** Base and top of the slab the deck fills, metres: the sea of cloud tops out at about 1.4 km. */
export const SHEET_SLAB_M = { base: 1170, top: 1440 } as const;
/** Samples per line of sight through the slab, by quality tier. */
export const SHEET_STEPS = { low: 4, medium: 6, high: 8 } as const;
/** Camera heights over which the deck fades in, metres. */
export const SHEET_FADE_M = { start: 950, end: 1450 } as const;
/** Ground heights over which the deck appears: no deck over the coast, metres. */
const SHEET_GROUND_M = { start: 400, end: 800 } as const;
/**
 * Distance from the bay over which the deck fades in, metres. The puffs keep 900 m clear of
 * the bay too: from the summits the town shows below the bank as it does from the bay.
 */
export const SHEET_BAY_M = { start: 600, end: 1500 } as const;
/** Cloud shows only this far below the camera (fading in between), metres. */
const SHEET_CLEARANCE_M = { start: 50, end: 280 } as const;
/**
 * Cloud thins out over this height above the ground below it, metres: as the puffs do
 * (PUFF_CONTACT_M), so a flat basin shows no plate with an edge.
 */
const SHEET_CONTACT_M = 420;
/**
 * The deck hugs the slopes: it thins out where the ground lies deeper than this below the
 * cloud, metres. Over low valley floors and the coast it opens, so from above the belt wraps
 * around the mountains instead of lying as one flat sea out to the shore.
 */
export const SHEET_HUG_M = { start: 380, end: 820 } as const;
/**
 * Towards any edge of the deck (ground close below, coast, bay) only the thickest billows
 * remain: the threshold rises by this much, so the deck breaks up into tufts instead of
 * fading out as a smooth plate with a rim.
 */
const SHEET_EDGE_BREAK = 0.42;
/** Slope estimate (half span, metres) and the share of the deck kept over a lee slope. */
export const SHEET_LEE = { slopeM: 300, keep: 0.25 } as const;
/** Noise range below and above the threshold over which a billow feathers out. */
const SHEET_FEATHER = { below: 0.06, above: 0.22 } as const;
/**
 * Optical depth of dense cloud per metre of sight line: the slab seen straight down
 * (270 m) lets about 4 % of the ground through where it is full.
 */
export const SHEET_EXTINCTION = 0.012;
/**
 * Self-shadow: distance towards the sun at which the cloud over a sample is looked up, metres,
 * and how dark a fully shaded billow gets.
 */
const SHEET_SHADOW = { reachM: 160, depth: 0.55 } as const;
/** Scale of the billows, metres. */
const BILLOW_M = 1500;
/** The billows drift with the wind at this speed, metres per second. */
const DRIFT_MPS = 2.5;
/**
 * Start of the march: scale of the smooth jitter over the slab, metres, and the share of it
 * that varies per pixel. The per-pixel share only dithers what the smooth one leaves: at 0.2
 * neighbouring pixels differed enough to show as a fixed screen-door stipple on thin cloud.
 */
export const SHEET_JITTER = { scaleM: 170, pixel: 0.04 } as const;
const JITTER = SHEET_JITTER;
/** Noise offset per unit of height share: the billows lean instead of standing as columns. */
const LEAN = 'vec2(0.37, 0.61)';

/** Opacity of the deck for a camera height: 0 below SHEET_FADE_M.start. */
export function sheetFade(cameraY: number): number {
  const t = Math.min(
    Math.max((cameraY - SHEET_FADE_M.start) / (SHEET_FADE_M.end - SHEET_FADE_M.start), 0),
    1,
  );
  return t * t * (3 - 2 * t);
}

/** Positions (x, y, z) and indices of the one plane at the top of the slab over a rectangle. */
export function buildSheetGeometry(
  rect: readonly [number, number, number, number],
  y: number = SHEET_SLAB_M.top,
): { positions: Float32Array; indices: Uint16Array } {
  const [x0, z0, x1, z1] = rect;
  return {
    positions: new Float32Array([x0, y, z0, x1, y, z0, x0, y, z1, x1, y, z1]),
    indices: new Uint16Array([0, 2, 1, 1, 2, 3]),
  };
}

/** Uniforms of the deck. */
export interface SheetUniforms {
  [name: string]: IUniform;
  /** Relief map of the island (relief.ts): G holds the cloud cover. */
  uCoverMap: IUniform<DataTexture>;
  uGroundMap: IUniform<DataTexture>;
  /** Map box of both maps: corner and 1 / world size. */
  uBox: IUniform<Vector4>;
  /** Half size of the bay (the detail world) around the origin, metres. */
  uBay: IUniform<Vector2>;
  uSunDir: IUniform<Vector3>;
  uSunLight: IUniform<Color>;
  uSkyLight: IUniform<Color>;
  uWind: IUniform<Vector2>;
  uTime: IUniform<number>;
  uOpacity: IUniform<number>;
}

const VERTEX = /* glsl */ `
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  ${FAR_CLAMP_GLSL}
  #include <fog_vertex>
}
`;

const f = (v: number, digits = 1): string => v.toFixed(digits);
const SLAB_H = SHEET_SLAB_M.top - SHEET_SLAB_M.base;

const fragmentShader = (fog: string, steps: number): string => /* glsl */ `
uniform sampler2D uCoverMap;
uniform sampler2D uGroundMap;
uniform vec4 uBox;
uniform vec2 uBay;
uniform vec3 uSunDir;
uniform vec3 uSunLight;
uniform vec3 uSkyLight;
uniform vec2 uWind;
uniform float uTime;
uniform float uOpacity;
varying vec3 vWorld;
#include <fog_pars_fragment>
${NOISE_GLSL}

float billows(vec2 q) {
  return secNoise2(q) * 0.5 + secNoise2(q * 2.3 + 7.1) * 0.27 +
    secNoise2(q * 5.1 + 3.7) * 0.15 + secNoise2(q * 11.3 + 1.9) * 0.08;
}

// Density 0..1 of a billow for noise value d at height share h in the slab. The threshold
// rises towards the top: the billows end in rounded tops instead of a flat lid.
float shape(float d, float h, float cover, float edge) {
  float threshold = mix(0.44, 0.68, h) - 0.14 * cover + ${f(SHEET_EDGE_BREAK, 2)} * (1.0 - edge);
  float density = smoothstep(threshold - ${f(SHEET_FEATHER.below, 2)},
    threshold + ${f(SHEET_FEATHER.above, 2)}, d);
  return density * density;
}

void main() {
  vec3 dir = normalize(vWorld - cameraPosition);
  // Only from above, and not edge-on: grazing, the deck would draw a smooth rim at a fixed
  // angle below the horizon.
  float steep = smoothstep(0.03, 0.2, -dir.y);
  if (steep * uOpacity < 0.01) discard;
  // Down the sight line from the top of the slab to its base. The start is jittered: mostly by
  // a smooth noise over the slab, so the steps of neighbouring pixels shift together and any
  // remaining step contour wobbles like a billow edge instead of ruling a seam; a trace per
  // pixel (interleaved gradient noise) dithers what is left without a visible stipple.
  float stepM = ${f(SLAB_H)} / -dir.y / ${steps}.0;
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float jitter = clamp(secNoise2(vWorld.xz / ${f(JITTER.scaleM)}) * ${f(1 - JITTER.pixel, 2)} +
    ign * ${f(JITTER.pixel, 2)}, 0.0, 0.999);
  vec2 drift = uWind * uTime * ${f(DRIFT_MPS)};
  vec2 toSun = uSunDir.xz / max(length(uSunDir.xz), 1e-3) * ${f(SHEET_SHADOW.reachM)};
  float sunRise = ${f(SHEET_SHADOW.reachM)} * uSunDir.y / max(length(uSunDir.xz), 0.15);
  vec2 reach = vec2(0.0, ${f(SHEET_LEE.slopeM)}) * uBox.zw;
  float through = 1.0;
  vec3 light = vec3(0.0);
  for (int i = 0; i < ${steps}; i++) {
    vec3 s = vWorld + dir * (stepM * (float(i) + jitter));
    vec2 uv = (s.xz - uBox.xy) * uBox.zw;
    float ground = texture2D(uGroundMap, uv).r;
    float above = s.y - ground;
    if (above < 0.0) break;
    float cover = texture2D(uCoverMap, uv).g;
    float fromBay = length(max(abs(s.xz) - uBay, 0.0));
    float edge = smoothstep(${f(SHEET_GROUND_M.start)}, ${f(SHEET_GROUND_M.end)}, ground) *
      smoothstep(${f(SHEET_BAY_M.start)}, ${f(SHEET_BAY_M.end)}, fromBay) *
      smoothstep(0.0, ${f(SHEET_CONTACT_M)}, above) *
      (1.0 - smoothstep(${f(SHEET_HUG_M.start)}, ${f(SHEET_HUG_M.end)}, above)) *
      smoothstep(${f(SHEET_CLEARANCE_M.start)}, ${f(SHEET_CLEARANCE_M.end)},
        cameraPosition.y - s.y);
    // The deck is the windward cloud: over slopes that fall to the south (the lee, where the
    // belt only spills over as tufts of puffs) it thins out.
    float grade = (texture2D(uGroundMap, uv + reach).r - texture2D(uGroundMap, uv - reach).r) /
      ${f(2 * SHEET_LEE.slopeM)};
    float windward = mix(${f(SHEET_LEE.keep, 2)}, 1.0, smoothstep(-0.12, 0.05, grade));
    float mask = cover * sqrt(cover) * smoothstep(0.0, 0.4, edge) * windward;
    if (mask < 0.01) continue;
    float h = clamp((s.y - ${f(SHEET_SLAB_M.base)}) / ${f(SLAB_H)}, 0.0, 1.0);
    vec2 q = (s.xz - drift) / ${f(BILLOW_M)} + h * ${LEAN};
    float density = shape(billows(q), h, cover, edge) * mask;
    if (density < 0.002) continue;
    float alpha = 1.0 - exp(-${f(SHEET_EXTINCTION, 4)} * stepM * density);
    // Self-shadow: the cloud between the sample and the sun. Above the slab there is none.
    float hSun = h + sunRise / ${f(SLAB_H)};
    vec2 qSun = (s.xz + toSun - drift) / ${f(BILLOW_M)} + min(hSun, 1.0) * ${LEAN};
    float shade = hSun < 1.0 ? shape(billows(qSun), hSun, cover, edge) : 0.0;
    float lit = (1.0 - ${f(SHEET_SHADOW.depth, 2)} * shade) *
      clamp(uSunDir.y * 0.6 + 0.45, 0.2, 1.0);
    // Thin veils are lit through and look grey; dense billow tops catch the full sun. Deeper in
    // the slab the sky is partly cut off.
    vec3 colour = uSkyLight * (0.75 + 0.25 * h) + uSunLight * lit * mix(0.55, 1.0, density);
    light += through * alpha * colour;
    through *= 1.0 - alpha;
    if (through < 0.03) break;
  }
  float cloud = 1.0 - through;
  float alphaOut = cloud * steep * uOpacity;
  if (alphaOut < 0.004) discard;
  gl_FragColor = vec4(light / max(cloud, 1e-4), alphaOut);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${fog}
}
`;

/** The deck with its uniforms. */
export interface CloudSheet {
  mesh: Mesh<BufferGeometry, ShaderMaterial>;
  uniforms: SheetUniforms;
  /** Fade in for a camera above the bank, hide it below; call every frame. */
  update(cameraY: number, opacity: number): void;
  dispose(): void;
}

/**
 * Create the deck over a rectangle [x0, z0, x1, z1]. coverMap is the island's relief map
 * (cloud cover in G), groundMap its height map, both on the map box; bay is the half size of
 * the detail world, kept clear like the puffs; steps the samples per sight line
 * (SHEET_STEPS). Create it after the sky layer has set up the scene fog: the fog code is
 * chosen once, see farFogFragment.
 */
export function createCloudSheet(
  rect: readonly [number, number, number, number],
  coverMap: DataTexture,
  groundMap: DataTexture,
  box: Vector4,
  bay: { halfX: number; halfZ: number } = { halfX: 0, halfZ: 0 },
  steps: number = SHEET_STEPS.medium,
): CloudSheet {
  const { positions, indices } = buildSheetGeometry(rect);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  const uniforms: SheetUniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    uCoverMap: { value: coverMap },
    uGroundMap: { value: groundMap },
    uBox: { value: box.clone() },
    uBay: { value: new Vector2(bay.halfX, bay.halfZ) },
    uSunDir: { value: new Vector3(0, 1, 0) },
    uSunLight: { value: new Color(1, 1, 1) },
    uSkyLight: { value: new Color(0.3, 0.35, 0.4) },
    uWind: { value: new Vector2(0, 0) },
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: fragmentShader(farFogFragment(), Math.max(1, Math.round(steps))),
    fog: true,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'backdrop-cloud-sheet';
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    uniforms,
    update(cameraY: number, opacity: number): void {
      const fade = sheetFade(cameraY) * opacity;
      uniforms.uOpacity.value = fade;
      mesh.visible = fade > 0.001;
    },
    dispose(): void {
      geometry.dispose();
      material.dispose();
    },
  };
}
