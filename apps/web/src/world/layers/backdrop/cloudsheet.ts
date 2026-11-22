/**
 * The top of the cloud bank seen from above: a few stacked horizontal layers over the island
 * (one draw call) whose density comes from the cloud cover map and drifting noise. Stacked
 * shells read as a sea of cloud with depth from the summits; where the ground rises into a
 * layer it thins out, so ridges and peaks stand clear. Hidden while the camera is below it.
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

/** Heights of the shells, metres: the sea of cloud tops out at about 1.4 km. */
export const SHEET_LAYERS_M = [1170, 1270, 1360, 1440] as const;
/** Camera heights over which the shells fade in, metres. */
export const SHEET_FADE_M = { start: 950, end: 1450 } as const;
/** Ground heights over which the shells appear: no deck over the coast, metres. */
const SHEET_GROUND_M = { start: 400, end: 800 } as const;
/**
 * Distance from the bay over which the shells fade in, metres. The puffs keep 900 m clear of
 * the bay too: from the summits the town shows below the bank as it does from the bay.
 */
export const SHEET_BAY_M = { start: 600, end: 1500 } as const;
/** A shell shows only this far below the camera (fading in between), metres. */
const SHEET_CLEARANCE_M = { start: 50, end: 280 } as const;
/**
 * Shell pixels thin out over this height above the ground below them, metres: as the puffs
 * do (PUFF_CONTACT_M), so a flat basin shows no plate with an edge.
 */
const SHEET_CONTACT_M = 420;
/**
 * The deck hugs the slopes: it thins out where the ground lies deeper than this below a shell,
 * metres. Over low valley floors and the coast it opens, so from above the belt wraps around
 * the mountains instead of lying as one flat sea out to the shore.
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
/** Scale of the billows, metres. */
const BILLOW_M = 1500;
/** The billows drift with the wind at this speed, metres per second. */
const DRIFT_MPS = 2.5;

/** Opacity of the shells for a camera height: 0 below SHEET_FADE_M.start. */
export function sheetFade(cameraY: number): number {
  const t = Math.min(
    Math.max((cameraY - SHEET_FADE_M.start) / (SHEET_FADE_M.end - SHEET_FADE_M.start), 0),
    1,
  );
  return t * t * (3 - 2 * t);
}

/**
 * Positions (x, y, z) and indices of the shells over a rectangle, lowest first: drawn in that
 * order, the upper shells cover the lower ones for a camera above them.
 */
export function buildSheetGeometry(
  rect: readonly [number, number, number, number],
  layers: readonly number[] = SHEET_LAYERS_M,
): { positions: Float32Array; indices: Uint16Array } {
  const [x0, z0, x1, z1] = rect;
  const positions = new Float32Array(layers.length * 4 * 3);
  const indices = new Uint16Array(layers.length * 6);
  layers.forEach((y, i) => {
    positions.set([x0, y, z0, x1, y, z0, x0, y, z1, x1, y, z1], i * 12);
    const v = i * 4;
    indices.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], i * 6);
  });
  return { positions, indices };
}

/** Uniforms of the shells. */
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
varying float vLayer;
#include <fog_pars_vertex>
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vLayer = clamp((world.y - ${SHEET_LAYERS_M[0].toFixed(1)}) /
    ${(SHEET_LAYERS_M[SHEET_LAYERS_M.length - 1] - SHEET_LAYERS_M[0]).toFixed(1)}, 0.0, 1.0);
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  ${FAR_CLAMP_GLSL}
  #include <fog_vertex>
}
`;

const fragmentShader = (fog: string): string => /* glsl */ `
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
varying float vLayer;
#include <fog_pars_fragment>
${NOISE_GLSL}

float billows(vec2 q) {
  return secNoise2(q) * 0.5 + secNoise2(q * 2.3 + 7.1) * 0.27 +
    secNoise2(q * 5.1 + 3.7) * 0.15 + secNoise2(q * 11.3 + 1.9) * 0.08;
}

void main() {
  vec2 uv = (vWorld.xz - uBox.xy) * uBox.zw;
  float ground = texture2D(uGroundMap, uv).r;
  float cover = texture2D(uCoverMap, uv).g;
  float fromBay = length(max(abs(vWorld.xz) - uBay, 0.0));
  float edge = smoothstep(${SHEET_GROUND_M.start.toFixed(1)},
    ${SHEET_GROUND_M.end.toFixed(1)}, ground) *
    smoothstep(${SHEET_BAY_M.start.toFixed(1)}, ${SHEET_BAY_M.end.toFixed(1)}, fromBay) *
    smoothstep(0.0, ${SHEET_CONTACT_M.toFixed(1)}, vWorld.y - ground) *
    (1.0 - smoothstep(${SHEET_HUG_M.start.toFixed(1)}, ${SHEET_HUG_M.end.toFixed(1)},
      vWorld.y - ground));
  // Only shells well below the camera, and not where they are seen edge-on: an edge of the
  // deck too, or the fade would draw a smooth rim at a fixed angle below the horizon.
  vec3 toCamera = cameraPosition - vWorld;
  edge *= smoothstep(${SHEET_CLEARANCE_M.start.toFixed(1)}, ${SHEET_CLEARANCE_M.end.toFixed(1)},
    toCamera.y) * smoothstep(0.03, 0.2, toCamera.y / length(toCamera));
  // The deck is the windward cloud: over slopes that fall to the south (the lee, where the
  // belt only spills over as tufts of puffs) it thins out.
  vec2 reach = vec2(0.0, ${SHEET_LEE.slopeM.toFixed(1)}) * uBox.zw;
  float grade = (texture2D(uGroundMap, uv + reach).r - texture2D(uGroundMap, uv - reach).r) /
    ${(2 * SHEET_LEE.slopeM).toFixed(1)};
  float windward = mix(${SHEET_LEE.keep.toFixed(2)}, 1.0, smoothstep(-0.12, 0.05, grade));
  float mask = cover * sqrt(cover) * smoothstep(0.0, 0.4, edge) * windward * uOpacity;
  if (mask < 0.01) discard;
  vec2 q = (vWorld.xz - uWind * uTime * ${DRIFT_MPS.toFixed(1)}) / ${BILLOW_M.toFixed(1)};
  q += vLayer * vec2(0.37, 0.61);
  float d = billows(q);
  // Upper shells only where the billows are thick: rounded tops instead of flat plates. Thin
  // cover opens gaps, so the deck from above is as broken as the bank of puffs from below.
  float threshold = mix(0.44, 0.68, vLayer) - 0.14 * cover +
    ${SHEET_EDGE_BREAK.toFixed(2)} * (1.0 - edge);
  // A wide ramp: the billows feather out into veils instead of ending at a cut line.
  float density = smoothstep(threshold - ${SHEET_FEATHER.below.toFixed(2)},
    threshold + ${SHEET_FEATHER.above.toFixed(2)}, d);
  density *= density;
  float alpha = density * mask * mix(0.72, 0.5, vLayer);
  if (alpha < 0.004) discard;
  // Lit side: the billows thin out towards the sun there.
  vec2 toSun = normalize(uSunDir.xz + vec2(1e-4, 0.0)) * 0.035;
  float ahead = billows(q + toSun);
  float lit = clamp(max(uSunDir.y, 0.0) * 0.55 + 0.3 + (d - ahead) * 10.0, 0.12, 1.0);
  // Thin veils are lit through and look grey; dense billow tops catch the full sun.
  vec3 colour = uSkyLight * (0.8 + 0.2 * vLayer) +
    uSunLight * lit * mix(0.55, 1.0, density);
  gl_FragColor = vec4(colour, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${fog}
}
`;

/** The shells with their uniforms. */
export interface CloudSheet {
  mesh: Mesh<BufferGeometry, ShaderMaterial>;
  uniforms: SheetUniforms;
  /** Fade in for a camera above the bank, hide it below; call every frame. */
  update(cameraY: number, opacity: number): void;
  dispose(): void;
}

/**
 * Create the shells over a rectangle [x0, z0, x1, z1]. coverMap is the island's relief map
 * (cloud cover in G), groundMap its height map, both on the map box; bay is the half size of
 * the detail world, kept clear like the puffs. Create it after the sky layer has set up the
 * scene fog: the fog code is chosen once, see farFogFragment.
 */
export function createCloudSheet(
  rect: readonly [number, number, number, number],
  coverMap: DataTexture,
  groundMap: DataTexture,
  box: Vector4,
  bay: { halfX: number; halfZ: number } = { halfX: 0, halfZ: 0 },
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
    fragmentShader: fragmentShader(farFogFragment()),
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
