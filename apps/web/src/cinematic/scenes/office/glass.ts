/**
 * Window glass with rain, shared by the office and the cabin. The view behind the glass is a
 * texture mapped on a virtual plane outside the window, so it shows parallax when the camera
 * moves. Drops refract that view; rain 0 gives clean glass.
 */
import { Color, ShaderMaterial, type Texture, Vector3, Vector4 } from 'three';

/** Virtual picture plane behind a window, in world space. */
export interface ViewPlane {
  /** World position of the texture's lower left corner (uv 0, 0). */
  origin: Vector3;
  /** Direction and length of the texture's u axis, metres. */
  right: Vector3;
  /** Direction and length of the texture's v axis, metres. */
  up: Vector3;
}

/** Options of createRainGlass. */
export interface RainGlassOptions {
  view: Texture;
  plane: ViewPlane;
  /** Size of one drop cell, metres; drops are about a third of it. */
  dropCellM?: number;
  /** Rain amount, 0 to 1. */
  rain?: number;
  /** Grey haze over the view, 0 to 1. */
  haze?: number;
  /** 'plane': view on the virtual plane (parallax); 'uv': view stretched over the mesh uv. */
  mapping?: 'plane' | 'uv';
  hazeColor?: number;
}

/** Uniforms of the rain glass, to animate from a set. */
export interface RainGlassUniforms {
  uTime: { value: number };
  uRain: { value: number };
  uHaze: { value: number };
  uBright: { value: number };
  uView: { value: Texture };
  /** uv scale (xy) and offset (zw) applied to the view lookup. */
  uUvXform: { value: Vector4 };
}

const VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * instanceMatrixOrIdentity() * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uView;
uniform vec3 uOrigin;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec4 uUvXform;
uniform float uTime;
uniform float uRain;
uniform float uHaze;
uniform float uBright;
uniform float uCell;
uniform vec3 uHazeColor;
varying vec3 vWorld;
varying vec2 vUv;

float hash1(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 hash3(vec2 p) {
  return vec3(hash1(p), hash1(p + 17.31), hash1(p + 41.97));
}

// Static drops that slowly appear and dry: xy offset of the lens, z coverage.
vec3 beads(vec2 p, float t) {
  vec2 cell = floor(p);
  vec2 f = fract(p) - 0.5;
  vec3 n = hash3(cell);
  vec2 d = f - (n.xy - 0.5) * 0.55;
  float r = mix(0.1, 0.32, n.z * n.z);
  float life = fract(t * 0.05 + n.z * 7.0);
  float m = smoothstep(r, r * 0.55, length(d)) * smoothstep(1.0, 0.75, life);
  return vec3(d / r, m);
}

// Drops running down in columns, with a thin wet trail.
vec3 runners(vec2 p, float t) {
  vec2 size = vec2(3.0, 9.0);
  vec2 q = p / size;
  float column = floor(q.x);
  float h = hash1(vec2(column, 3.7));
  q.y += t * (0.08 + 0.14 * h) + h * 13.0;
  vec2 cell = vec2(column, floor(q.y));
  float k = hash1(cell);
  vec2 f = fract(q);
  float cx = 0.5 + 0.28 * sin(f.y * 9.0 + k * 30.0) * (0.4 + k);
  float cy = 0.3 + 0.4 * k;
  vec2 d = (f - vec2(cx, cy)) * size;
  d.y *= 0.75;
  float m = smoothstep(0.65, 0.4, length(d)) * step(0.35, k);
  float trail = smoothstep(0.35, 0.05, abs(d.x)) * step(cy, f.y) * (1.0 - (f.y - cy) / (1.0 - cy));
  return vec3(d * 0.9, max(m, trail * 0.35 * step(0.35, k)));
}

vec2 viewUv(vec3 world) {
  vec3 dir = normalize(world - cameraPosition);
  vec3 n = normalize(cross(uRight, uUp));
  float denom = dot(dir, n);
  float s = abs(denom) > 1e-4 ? dot(uOrigin - world, n) / denom : 0.0;
  vec3 hit = world + dir * max(s, 0.0) - uOrigin;
  return vec2(dot(hit, uRight) / dot(uRight, uRight), dot(hit, uUp) / dot(uUp, uUp));
}

void main() {
  vec2 p = vWorld.xy / uCell + vec2(vWorld.z / uCell, 0.0);
  vec3 b = beads(p, uTime);
  vec3 r = runners(p * 0.8, uTime);
  float cover = clamp(max(b.z, r.z) * uRain, 0.0, 1.0);
  vec2 lens = (b.xy * b.z + r.xy * r.z) * uRain;
#ifdef UV_VIEW
  vec2 uv = vUv;
#else
  vec2 uv = viewUv(vWorld);
#endif
  uv = uv * uUvXform.xy + uUvXform.zw;
  vec3 sharp = texture2D(uView, uv - lens * 0.035).rgb;
  vec3 soft = texture2D(uView, uv, 3.0).rgb;
  vec3 colour = mix(soft, sharp, mix(1.0 - 0.55 * uRain, 1.0, cover));
  colour = mix(colour, uHazeColor, uHaze * (1.0 - 0.5 * cover));
  colour += cover * 0.06 * (0.5 + 0.5 * lens.y);
  gl_FragColor = vec4(colour * uBright, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const INSTANCE_HELPER = /* glsl */ `
mat4 instanceMatrixOrIdentity() {
#ifdef USE_INSTANCING
  return instanceMatrix;
#else
  return mat4(1.0);
#endif
}`;

/** Create the rain glass material; works on plain and instanced meshes. */
export function createRainGlass(options: RainGlassOptions): ShaderMaterial {
  const material = new ShaderMaterial({
    uniforms: {
      uView: { value: options.view },
      uOrigin: { value: options.plane.origin.clone() },
      uRight: { value: options.plane.right.clone() },
      uUp: { value: options.plane.up.clone() },
      uUvXform: { value: new Vector4(1, 1, 0, 0) },
      uTime: { value: 0 },
      uRain: { value: options.rain ?? 1 },
      uHaze: { value: options.haze ?? 0.2 },
      uBright: { value: 1 },
      uCell: { value: options.dropCellM ?? 0.035 },
      uHazeColor: { value: new Color(options.hazeColor ?? 0x9aa0a6) },
    },
    vertexShader: INSTANCE_HELPER + VERTEX,
    fragmentShader: FRAGMENT,
    defines: options.mapping === 'uv' ? { UV_VIEW: '' } : {},
  });
  return material;
}

/** Typed access to the animated uniforms of a rain glass material. */
export function rainUniforms(material: ShaderMaterial): RainGlassUniforms {
  return material.uniforms as unknown as RainGlassUniforms;
}

/** Point the glass at another view plane, e.g. when the window moves. */
export function setViewPlane(material: ShaderMaterial, plane: ViewPlane): void {
  (material.uniforms.uOrigin.value as Vector3).copy(plane.origin);
  (material.uniforms.uRight.value as Vector3).copy(plane.right);
  (material.uniforms.uUp.value as Vector3).copy(plane.up);
}
