/**
 * Cloud bank as instanced sprites: one draw call, lit per pixel from the fake normals of the
 * puff atlas, sorted back to front whenever the camera has moved far enough. Upright seen
 * from the side, they turn towards a camera above them, so the bank never shows as a board;
 * with a height map they thin out where they touch a slope instead of cutting into it.
 */
import {
  Color,
  DataTexture,
  DoubleSide,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';
import { PUFF, PUFF_STRIDE, PUFF_VARIANTS } from './cloudfield';
import { ATLAS_GRID, generatePuffAtlas } from './cloudgen';
import { farFogFragment } from './haze';
import { FAR_CLAMP_GLSL } from './material';

/** Camera travel after which the puffs are sorted again, metres. */
const RESORT_DISTANCE_M = 150;
/** Puffs fade out between these camera distances, metres: sprites look flat up close. */
const NEAR_FADE_M = { start: 500, end: 2200 } as const;
const NEAR_FADE = { start: NEAR_FADE_M.start.toFixed(1), end: NEAR_FADE_M.end.toFixed(1) };
/** Amplitude of the slow drift along the wind, metres. */
const DRIFT_M = 140;
/**
 * Slow breathing of each puff: its opacity swings over about 20 minutes with its own phase,
 * so gaps open and close in the bank and a summit shows now and then.
 */
const BREATH = { rate: 0.0052, depth: 0.55 } as const;
/** Puff pixels thin out over this height above the ground below them, metres. */
export const PUFF_CONTACT_M = 240;
/** Lower share of a puff seen from the side over which its base fades out. */
const BASE_WISPS = 0.3;
/**
 * View elevation (sine) over which a puff turns from upright to facing the camera, and how far
 * its facing direction is bent from the camera towards straight up; thinOut is the share of
 * puffs that fade out seen from straight above, deckShare how much the rest gives way to the
 * deck while the camera is above the bank.
 */
const FACE_UP = { start: 0.12, end: 0.55, flatten: 0.6, thinOut: 0.5, deckShare: 0.7 } as const;
/**
 * A puff seen from above: share of the sprite (from the fold) over which the mirrored normals
 * fade in, how strongly the whole sprite bulges as one dome, and how much of the atlas relief
 * stays on it.
 */
const TOP = { fold: 0.45, dome: 0.5, detail: 0.9 } as const;
/**
 * Relief of a puff seen from above. A soft round sprite lying back on a slope reads as a flat
 * lens (a saucer): its outline is cut into lobes by the billows of the atlas (a second lookup
 * with the axes swapped gives lumps that do not line up with the first), thin parts between
 * the lumps open (cut: thickness under the round falloff where a pixel starts and where it is
 * solid), and the hollows between the billows lie in shade (hollow: how dark).
 */
const TOP_RELIEF = { cut: [0.1, 0.42], lumps: 0.75, hollow: 0.34 } as const;

/** Uniforms of the cloud material. */
export interface CloudUniforms {
  [name: string]: IUniform;
  uAtlas: IUniform<DataTexture>;
  /** Unit vector towards the sun. */
  uSunDir: IUniform<Vector3>;
  /** Direct sun light on the clouds, linear. */
  uSunLight: IUniform<Color>;
  /** Sky light on the clouds, linear. */
  uSkyLight: IUniform<Color>;
  /** Unit vector the wind blows towards (x, z). */
  uWind: IUniform<Vector2>;
  /** Town light on the underside at night, linear; strongest near the bay. */
  uGlow: IUniform<Color>;
  uTime: IUniform<number>;
  uOpacity: IUniform<number>;
  /** 0..1, how far the camera is above the bank (sheetFade): the deck takes over. */
  uAbove: IUniform<number>;
  /** Island heights (shade.ts createHeightTexture) or a 1 x 1 stand-in. */
  uGroundMap: IUniform<DataTexture>;
  /** xy = world corner of the height map, zw = 1 / its world size; z = 0 without one. */
  uGroundBox: IUniform<Vector4>;
}

const VERTEX = /* glsl */ `
attribute vec3 aCentre;
attribute vec4 aShape;
attribute float aAlpha;
uniform vec2 uWind;
uniform float uAbove;
uniform float uTime;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vToCamera;
varying vec3 vView;
varying vec3 vWorld;
varying float vAlpha;
varying float vMirror;
varying float vGlow;
varying float vBase;
varying vec2 vLocal;
varying vec2 vTile;
varying float vFace;
#include <fog_pars_vertex>

void main() {
  float drift = sin(uTime * 0.013 + aShape.w) * ${DRIFT_M.toFixed(1)};
  vec3 centre = aCentre + vec3(uWind.x, 0.0, uWind.y) * drift;
  vec3 toCamera = cameraPosition - centre;
  float range = length(toCamera);
  vec3 level = normalize(vec3(toCamera.x, 0.0, toCamera.z) + vec3(0.0, 0.0, 1e-4));
  vec3 right = vec3(level.z, 0.0, -level.x);
  vec3 view = toCamera / range;
  // Seen from above the sprite leans back to face the camera and widens a little.
  float face = smoothstep(${FACE_UP.start.toFixed(2)}, ${FACE_UP.end.toFixed(2)}, view.y);
  // It leans back only part of the way towards the camera, nearer to lying flat: fully
  // facing a camera high above, its lower half would reach down and cut into the slope along
  // a hard line.
  vec3 lean = normalize(mix(view, vec3(0.0, 1.0, 0.0), ${FACE_UP.flatten.toFixed(2)}));
  vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), cross(lean, right), face));
  vec3 facing = normalize(mix(level, lean, face));
  vec3 world = centre + right * position.x * aShape.x * (1.0 + 0.25 * face) +
    up * position.y * aShape.y * (1.0 + 0.6 * face);
  vWorld = world;
  vUp = up;
  // Seen from the side the flat base dissolves into wisps instead of ruling a line.
  vBase = mix(uv.y, 1.0, face);

  float variant = floor(aShape.z);
  vMirror = fract(aShape.z) > 0.25 ? -1.0 : 1.0;
  vec2 tile = vec2(mod(variant, ${ATLAS_GRID}.0), floor(variant / ${ATLAS_GRID}.0));
  vLocal = vec2(vMirror < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
  vTile = tile;
  vFace = face;

  vRight = right;
  vToCamera = facing;
  vView = toCamera / range;
  float breath = smoothstep(-0.35, 0.65, sin(uTime * ${BREATH.rate} + aShape.w * 2.7));
  // From above, the lattice of overlapping sprites would close into one blanket: a share of
  // them (picked by phase) fades out, so the ground shows between the tufts of the belt.
  // Above the bank the deck (cloudsheet.ts) carries the cloud and most puffs give way to it.
  float sparse = mix(1.0, step(${FACE_UP.thinOut.toFixed(2)}, fract(aShape.w * 3.71)), face) *
    (1.0 - ${FACE_UP.deckShare.toFixed(2)} * face * uAbove);
  vAlpha = aAlpha * smoothstep(${NEAR_FADE.start}, ${NEAR_FADE.end}, range) *
    (1.0 - ${BREATH.depth.toFixed(2)} * (1.0 - breath)) * sparse;
  // Lit from below by the town: near the bay, mostly on the lower half of the sprite.
  vGlow = (1.0 - smoothstep(2500.0, 9000.0, length(centre.xz))) * (1.0 - uv.y * 0.7);
  vec4 mvPosition = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  ${FAR_CLAMP_GLSL}
  #include <fog_vertex>
}
`;

const fragmentShader = (fog: string): string => /* glsl */ `
uniform sampler2D uAtlas;
uniform vec3 uSunDir;
uniform vec3 uSunLight;
uniform vec3 uSkyLight;
uniform float uOpacity;
uniform vec3 uGlow;
uniform sampler2D uGroundMap;
uniform vec4 uGroundBox;
varying float vGlow;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vToCamera;
varying vec3 vView;
varying vec3 vWorld;
varying float vAlpha;
varying float vMirror;
varying float vBase;
varying vec2 vLocal;
varying vec2 vTile;
varying float vFace;
#include <fog_pars_fragment>

void main() {
  // Seen from above a cloud has no flat base: the lower half mirrors the rounded upper one.
  // Both samples outside any branch: mip selection needs derivatives in uniform control flow.
  vec4 puff = texture2D(uAtlas, (vTile + vLocal) / ${ATLAS_GRID}.0);
  vec4 upper = texture2D(uAtlas, (vTile + vec2(vLocal.x, 1.0 - vLocal.y)) / ${ATLAS_GRID}.0);
  upper.g = 1.0 - upper.g;
  puff = mix(puff, upper, smoothstep(0.3, 0.8, vFace) * step(vLocal.y, 0.5));
  // Round mask in the sprite's own frame: where a sprite is seen strongly foreshortened the
  // coarse mip levels of the atlas bleed to the quad border, which would show as a smoky
  // rectangle or a straight-edged streak.
  vec2 r = vLocal * 2.0 - 1.0;
  // From above the mask widens into a soft round falloff: a tuft, not a plate with a rim.
  float round = 1.0 - smoothstep(mix(0.82, 0.3, vFace), 1.0, length(r));
  // And the billows shape it: lumps of a second lookup (axes swapped, so they do not line up
  // with the first) cut the outline into lobes and open the thin parts in between.
  float top = smoothstep(0.3, 0.8, vFace);
  vec4 lumps = texture2D(uAtlas, (vTile + vec2(vLocal.y, vLocal.x)) / ${ATLAS_GRID}.0);
  float billow = max(puff.b, lumps.b * ${TOP_RELIEF.lumps.toFixed(2)});
  float body = round * (0.3 + 0.7 * billow);
  float alpha = puff.a * vAlpha * uOpacity * round * mix(1.0,
    smoothstep(${TOP_RELIEF.cut[0].toFixed(2)}, ${TOP_RELIEF.cut[1].toFixed(2)}, body), top);
  if (uGroundBox.z > 0.0) {
    float ground = texture2D(uGroundMap, (vWorld.xz - uGroundBox.xy) * uGroundBox.zw).r;
    alpha *= smoothstep(0.0, ${PUFF_CONTACT_M.toFixed(1)}, vWorld.y - ground);
  }
  alpha *= smoothstep(0.0, ${BASE_WISPS.toFixed(2)}, vBase + (puff.b - 0.5) * 0.12);
  if (alpha < 0.004) discard;
  vec2 tilt = (puff.rg * 2.0 - 1.0) * vec2(vMirror, 1.0);
  // From above the mirrored lower half turns its normals the other way: fade them out towards
  // the fold, or the sun would draw a sharp bright-dark line straight across every sprite.
  tilt.y *= mix(1.0, smoothstep(0.0, ${TOP.fold.toFixed(2)}, abs(r.y)), top);
  // Seen from above a puff is the dome of a cumulus top: its sun side bright, the far side in
  // its own soft shadow; the atlas adds the billows on it.
  vec2 dome = r * vec2(vMirror, 1.0) * ${TOP.dome.toFixed(2)};
  tilt = mix(tilt, dome + tilt * ${TOP.detail.toFixed(2)}, top);
  tilt /= max(1.0, length(tilt) / 0.95);
  float facing = sqrt(max(1.0 - dot(tilt, tilt), 0.0));
  vec3 n = normalize(vRight * tilt.x + vUp * tilt.y + vToCamera * facing);
  float thickness = puff.b;
  float sun = clamp(dot(n, uSunDir) * 0.6 + 0.4, 0.0, 1.0);
  // From above the hollows between the billows and the thin rim lie in their neighbours' shade.
  sun *= 1.0 - ${TOP_RELIEF.hollow.toFixed(2)} * top * (1.0 - smoothstep(0.25, 0.75, body));
  float sky = 0.7 + 0.3 * n.y;
  vec3 colour = uSkyLight * sky * mix(1.0, 0.82, thickness) +
    uSunLight * sun * mix(1.0, 0.7, thickness * (1.0 - sun));
  float towardsSun = pow(max(dot(-vView, uSunDir), 0.0), 8.0);
  colour += uSunLight * towardsSun * (1.0 - thickness) * 0.6;
  colour += uGlow * vGlow;
  gl_FragColor = vec4(colour, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${fog}
}
`;

/** Build the atlas texture of the puffs. */
export function createPuffAtlas(size: number, seed: string): DataTexture {
  const texture = new DataTexture(generatePuffAtlas(size, seed), size, size, RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Order of the puffs from far to near for a camera position (x, z). */
export function sortPuffsBackToFront(puffs: Float32Array, x: number, z: number): Uint32Array {
  const count = puffs.length / PUFF_STRIDE;
  const distance = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const o = i * PUFF_STRIDE;
    distance[i] = (puffs[o + PUFF.x] - x) ** 2 + (puffs[o + PUFF.z] - z) ** 2;
  }
  return new Uint32Array(count).map((_, i) => i).sort((a, b) => distance[b] - distance[a]);
}

/** The cloud bank mesh with its sort state. */
export interface CloudBank {
  mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  uniforms: CloudUniforms;
  /** Sort the puffs again if the camera has moved far enough since the last sort. */
  sort(camera: Vector3): void;
  dispose(): void;
}

/** Island heights the puffs fade against: the texture and its map box (corner, 1 / size). */
export interface CloudGround {
  map: DataTexture;
  box: Vector4;
}

/**
 * Create the cloud bank from placePuffs output. Create it after the sky layer has set up the
 * scene fog: the fog code is chosen once, see farFogFragment. Without ground the puffs are not
 * faded against slopes; the 1 x 1 stand-in it then uses is disposed with the bank.
 */
export function createCloudBank(
  puffs: Float32Array,
  atlas: DataTexture,
  ground: CloudGround | null = null,
): CloudBank {
  if (ATLAS_GRID * ATLAS_GRID !== PUFF_VARIANTS) throw new Error('puff atlas / variant mismatch');
  const count = puffs.length / PUFF_STRIDE;
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(quad.index);
  geometry.setAttribute('position', quad.attributes.position);
  geometry.setAttribute('uv', quad.attributes.uv);
  const buffer = new InstancedInterleavedBuffer(new Float32Array(puffs.length), PUFF_STRIDE);
  geometry.setAttribute('aCentre', new InterleavedBufferAttribute(buffer, 3, PUFF.x));
  geometry.setAttribute('aShape', new InterleavedBufferAttribute(buffer, 4, PUFF.width));
  geometry.setAttribute('aAlpha', new InterleavedBufferAttribute(buffer, 1, PUFF.alpha));
  geometry.instanceCount = count;
  const standIn = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat);
  standIn.needsUpdate = true;

  const uniforms: CloudUniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    uAtlas: { value: atlas },
    uSunDir: { value: new Vector3(0, 1, 0) },
    uSunLight: { value: new Color(1, 1, 1) },
    uSkyLight: { value: new Color(0.3, 0.35, 0.4) },
    uWind: { value: new Vector2(0, 0) },
    uGlow: { value: new Color(0, 0, 0) },
    uTime: { value: 0 },
    uOpacity: { value: 1 },
    uAbove: { value: 0 },
    uGroundMap: { value: ground?.map ?? standIn },
    uGroundBox: { value: ground?.box.clone() ?? new Vector4(0, 0, 0, 0) },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: fragmentShader(farFogFragment()),
    fog: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'backdrop-clouds';
  mesh.frustumCulled = false;

  const sortedAt = new Vector3(Infinity, 0, Infinity);
  return {
    mesh,
    uniforms,
    sort(camera: Vector3): void {
      const moved = Math.hypot(camera.x - sortedAt.x, camera.z - sortedAt.z);
      if (moved < RESORT_DISTANCE_M) return;
      sortedAt.copy(camera);
      const order = sortPuffsBackToFront(puffs, camera.x, camera.z);
      const target = buffer.array as Float32Array;
      for (let i = 0; i < count; i += 1) {
        const source = order[i] * PUFF_STRIDE;
        target.set(puffs.subarray(source, source + PUFF_STRIDE), i * PUFF_STRIDE);
      }
      buffer.needsUpdate = true;
    },
    dispose(): void {
      quad.dispose();
      geometry.dispose();
      material.dispose();
      standIn.dispose();
    },
  };
}
