/**
 * Materials of the vegetation layer: alpha tested leaf cards that sway in the wind, the
 * crossed billboards used far away and the fading ground tufts. All share one shader family.
 */
import {
  DoubleSide,
  MeshLambertMaterial,
  Vector3,
  Vector4,
  type IUniform,
  type Texture,
} from 'three';
import { extendMaterial, insertAfter, replaceChunk } from '../../../render/shader';

/** Uniforms shared by all vegetation materials; update the values once per frame. */
export interface FoliageUniforms {
  [name: string]: IUniform;
  /** Seconds since start. */
  uSecTime: IUniform<number>;
  /** xz: unit wind direction, w: strength factor (1 = fresh breeze). */
  uSecWind: IUniform<Vector4>;
  /** Centre of the tuft area. */
  uSecFocus: IUniform<Vector3>;
  /** x: start and y: end of the tuft fade, metres from the focus. */
  uSecFade: IUniform<Vector3>;
  /** x: nearest distance at which billboards show, y: far distance per metre of plant
   * height, z: largest far distance; metres. */
  uSecImpostor: IUniform<Vector3>;
  /**
   * Per plant model (billboard atlas cell): the distance from which its billboard shows,
   * metres. A small plant hands over from its mesh earlier than a tree.
   */
  uSecStart: IUniform<Float32Array>;
}

/** Plant models a billboard atlas holds at most (IMPOSTOR_GRID squared). */
export const IMPOSTOR_MODELS = 64;

/** Fresh uniform set with calm defaults. */
export function createFoliageUniforms(): FoliageUniforms {
  return {
    uSecTime: { value: 0 },
    uSecWind: { value: new Vector4(1, 0, 0, 1) },
    uSecFocus: { value: new Vector3() },
    uSecFade: { value: new Vector3(20, 30, 0) },
    uSecImpostor: { value: new Vector3(200, 260, 3000) },
    uSecStart: { value: new Float32Array(IMPOSTOR_MODELS).fill(200) },
  };
}

/** What a vegetation material is used for. */
export type FoliageKind = 'plant' | 'tuft' | 'impostor';

const VERTEX_PARS = /* glsl */ `
attribute vec2 aWind;
uniform float uSecTime;
uniform vec4 uSecWind;
uniform vec3 uSecFocus;
uniform vec3 uSecFade;
uniform vec3 uSecImpostor;
#ifdef SEC_IMPOSTOR
attribute float aCell;
attribute float aFace;
uniform float uSecGrid;
uniform float uSecStart[${IMPOSTOR_MODELS}];
varying float vSecFace;
#endif
`;

const TUFT_BEGIN = /* glsl */ `
#ifdef USE_INSTANCING
{
  vec3 secRoot = instanceMatrix[3].xyz;
  float secD = distance(secRoot.xz, uSecFocus.xz);
  transformed *= 1.0 - smoothstep(uSecFade.x, uSecFade.y, secD);
}
#endif
`;

/**
 * Width of the single far quad relative to the crossed pair: seen from the side two crossed
 * quads cover a little more than one, so the canopy keeps its mass.
 */
export const BILLBOARD_WIDEN = 1.12;

/** Share of the outward puff of the crossed quads that the far quad leans to the camera. */
export const FACING_LEAN = 0.7;

const IMPOSTOR_BEGIN = /* glsl */ `
#ifdef USE_INSTANCING
{
  vec3 secRoot = instanceMatrix[3].xyz;
  vSecFace = aFace;
  if (aFace > 0.5) {
    // One quad turned about the vertical towards the camera (far chunks).
    vec2 secTo = cameraPosition.xz - secRoot.xz;
    vec2 secRight = normalize(vec2(secTo.y, -secTo.x) + vec2(1e-5, 0.0));
    float secWidth = max(length(instanceMatrix[0].xyz), 1e-5);
    float secSide = transformed.x * ${BILLBOARD_WIDEN.toFixed(2)};
    transformed.x = secSide * dot(secRight, instanceMatrix[0].xz) / secWidth;
    transformed.z = secSide * dot(secRight, instanceMatrix[2].xz) / secWidth;
    // Of a crossed pair the camera sees the halves that lean towards it: light the one quad
    // like those, puffed towards the camera as the pair is puffed outwards.
    float secOut = (position.y > 0.5 ? 0.35 : 0.9) * ${FACING_LEAN.toFixed(2)};
    vec2 secNear = normalize(secTo + vec2(1e-5, 0.0)) * secOut;
    vNormal = normalize(normalMatrix * vec3(secNear.x, 1.0, secNear.y));
  }
  float secD = distance(secRoot, cameraPosition);
  float secFar = clamp(instanceMatrix[1].y * uSecImpostor.y, uSecImpostor.x * 1.15, uSecImpostor.z);
  float secStart = uSecStart[int(clamp(aCell + 0.5, 0.0, ${IMPOSTOR_MODELS - 1}.0))];
  transformed *= step(secStart, secD) * (1.0 - smoothstep(secFar * 0.85, secFar, secD));
}
#endif
`;

const IMPOSTOR_UV = /* glsl */ `
#ifdef SEC_IMPOSTOR
  vMapUv = (vec2(mod(aCell, uSecGrid), floor(aCell / uSecGrid)) + uv) / uSecGrid;
#endif
`;

/** World space wind after instancing: slow trunk bend plus fast leaf flutter. */
const PROJECT = /* glsl */ `
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 secWorld = modelMatrix * mvPosition;
#ifdef USE_INSTANCING
  vec3 secOrigin = (modelMatrix * instanceMatrix[3]).xyz;
#else
  vec3 secOrigin = modelMatrix[3].xyz;
#endif
{
  // Neighbouring crowns catch the same gust as it travels downwind.
  float secFront = dot(secOrigin.xz, uSecWind.xy) * 0.12
    - uSecTime * (0.35 + 0.6 * uSecWind.w);
  float secGust = 0.55 + 0.34 * sin(secFront)
    + 0.11 * sin(uSecTime * 2.3 + dot(secOrigin.xz, vec2(0.31, 0.23)));
  secWorld.xz += uSecWind.xy * (aWind.x * secGust * uSecWind.w);
  float secT = uSecTime * 4.2 + secWorld.x * 1.9 + secWorld.z * 1.3 + secWorld.y * 0.7;
  secWorld.xyz += vec3(sin(secT), 0.6 * sin(secT * 1.31 + 1.0), cos(secT * 0.83))
    * (aWind.y * uSecWind.w * (0.6 + secGust));
}
mvPosition = viewMatrix * secWorld;
gl_Position = projectionMatrix * mvPosition;
`;

/** Leaf normals are authored (puffed); do not flip them on back faces. */
const NORMAL = /* glsl */ `
float faceDirection = 1.0;
vec3 normal = normalize(vNormal);
vec3 nonPerturbedNormal = normal;
`;

/**
 * Coverage one far quad needs more than a crossed pair, whose second quad fills the gaps of
 * the first: without it the crowns of the far level come out thinner and darker.
 */
export const FACING_COVERAGE = 0.9;

const FRAGMENT_PARS = /* glsl */ `
#ifdef SEC_IMPOSTOR
varying float vSecFace;
#endif
`;

/** Thin cards lose coverage in small mip levels; boost alpha with distance before the test. */
const ALPHA = /* glsl */ `
diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + 1.6 * smoothstep(12.0, 160.0, vViewPosition.z)));
#ifdef SEC_IMPOSTOR
diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + ${FACING_COVERAGE.toFixed(2)} * vSecFace));
#endif
#include <alphatest_fragment>
`;

/** Light passing through leaves when the sun is behind them. */
const TRANSLUCENCY = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  float secBack = max(dot(-normal, directionalLights[0].direction), 0.0);
  reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb
    * (RECIPROCAL_PI * 0.45 * secBack);
}
#endif
`;

/**
 * Material for plants, tufts or far billboards. The caller disposes it; never the map.
 * alphaTest overrides the cut of the kind; 0 draws the map opaque.
 */
export function createFoliageMaterial(
  map: Texture,
  uniforms: FoliageUniforms,
  kind: FoliageKind,
  impostorGrid = 1,
  alphaTest = kind === 'impostor' ? 0.42 : 0.38,
): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    map,
    vertexColors: kind !== 'impostor',
    side: DoubleSide,
    alphaTest,
  });
  material.name = `vegetation-${kind}`;
  material.alphaToCoverage = alphaTest > 0;
  if (kind === 'impostor') material.defines = { SEC_IMPOSTOR: '' };
  const all: Record<string, IUniform> = { ...uniforms, uSecGrid: { value: impostorGrid } };
  return extendMaterial(material, {
    key: `sec-foliage-${kind}`,
    uniforms: all,
    edit(shader) {
      let vertex = insertAfter(shader.vertexShader, 'common', VERTEX_PARS);
      vertex = insertAfter(vertex, 'uv_vertex', IMPOSTOR_UV);
      if (kind === 'tuft') vertex = insertAfter(vertex, 'begin_vertex', TUFT_BEGIN);
      if (kind === 'impostor') vertex = insertAfter(vertex, 'begin_vertex', IMPOSTOR_BEGIN);
      shader.vertexShader = replaceChunk(vertex, 'project_vertex', PROJECT);
      let fragment = insertAfter(shader.fragmentShader, 'common', FRAGMENT_PARS);
      fragment = replaceChunk(fragment, 'normal_fragment_begin', NORMAL);
      fragment = replaceChunk(fragment, 'alphatest_fragment', ALPHA);
      shader.fragmentShader = insertAfter(fragment, 'lights_fragment_end', TRANSLUCENCY);
    },
  });
}
