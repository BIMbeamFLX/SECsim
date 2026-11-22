import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type PerspectiveCamera,
  ShaderMaterial,
  Vector2,
} from 'three';

/**
 * Soft light column: one camera-facing ribbon per base, a warm core with a wide halo, fading
 * upward. Depth-tested, so hills and buildings hide it. It keeps a minimum width on screen and
 * gets fainter instead of thinner, and a far column draws only its lower part, so a distant
 * place glows low instead of drawing a line across the sky.
 */
export interface BeamStyle {
  /** Colour of the halo and the upper column, sRGB hex. */
  colour: number;
  /** Colour of the core near the ground, sRGB hex. */
  coreColour: number;
  /** Opacity of the core at the base, 0..1. */
  opacity: number;
  /** Light the column adds on top of what it covers (glow at night), 0..1. */
  glow: number;
  heightM: number;
  /** Half width of the core up close, metres. */
  radiusM: number;
  /** Width of the core never drops below this on screen, pixels. */
  minPx: number;
  /** Halo half width in core half widths. */
  halo: number;
  /** Camera distance range over which the column shrinks to its lower part, metres. */
  shortenM: readonly [number, number];
  /** How fast the column fades upward: exponent on the remaining height, near and far. */
  fall: readonly [number, number];
}

/** Defaults shared by place pillars and the goal beacon. */
export const BEAM_DEFAULTS: BeamStyle = {
  colour: 0xf7931a,
  coreColour: 0xffa133,
  opacity: 1,
  glow: 0.25,
  heightM: 120,
  radiusM: 1.6,
  minPx: 5,
  halo: 3,
  shortenM: [400, 1600],
  fall: [1.1, 5],
};

const VERTEX = /* glsl */ `
#include <common>
attribute vec2 aCorner;
attribute float aStrength;
uniform float uHeight;
uniform float uRadius;
uniform float uMetresPerPx;
uniform float uMinPx;
uniform float uHalo;
uniform vec2 uShorten;
varying vec2 vCorner;
varying float vAlpha;
varying float vShort;
void main() {
  vec3 foot = (modelMatrix * vec4(position, 1.0)).xyz;
  vec3 axis = foot + vec3(0.0, aCorner.y * uHeight, 0.0);
  vec2 toCamera = cameraPosition.xz - axis.xz;
  float distance = max(length(toCamera), 1.0);
  vec2 dir = toCamera / distance;
  float core = max(uRadius, 0.5 * uMinPx * uMetresPerPx * distance);
  vec3 world = axis + vec3(dir.y, 0.0, -dir.x) * aCorner.x * core * uHalo;
  vec2 base = cameraPosition.xz - foot.xz;
  vShort = smoothstep(uShorten.x, uShorten.y, length(base));
  vCorner = aCorner;
  // Wider than the core on screen: fainter, but by the square root so mid range still reads.
  vAlpha = aStrength * sqrt(uRadius / core);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform vec3 uCoreColour;
uniform float uOpacity;
uniform float uGlow;
uniform float uHalo;
uniform vec2 uFall;
varying vec2 vCorner;
varying float vAlpha;
varying float vShort;
void main() {
  float r = vCorner.x * uHalo;
  float core = exp(-r * r * 2.0);
  float halo = 0.4 * exp(-r * r * 0.3) * (1.0 - smoothstep(0.6, 1.0, abs(vCorner.x)));
  // Interpolation can push the corner past 1 at the top: clamp, or pow() returns NaN (black).
  float up = clamp(1.0 - vCorner.y, 0.0, 1.0);
  float height = pow(up, mix(uFall.x, uFall.y, vShort));
  float foot = smoothstep(0.0, 0.015, vCorner.y);
  float alpha = clamp(uOpacity * vAlpha * (core + halo) * height * foot, 0.0, 1.0);
  if (alpha < 0.002) discard;
  vec3 colour = mix(uColour, uCoreColour, core * up);
  // Premultiplied: covers what is behind by alpha and adds a little light on top (night glow).
  gl_FragColor = vec4(colour * alpha * (1.0 + uGlow), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Ribbon geometry: one quad per base; aStrength per vertex, 1 by default. */
export function buildBeamGeometry(
  bases: readonly { x: number; y: number; z: number }[],
): BufferGeometry {
  const corners = [-1, 0, 1, 0, 1, 1, -1, 1];
  const positions = new Float32Array(bases.length * 12);
  const cornerData = new Float32Array(bases.length * 8);
  const strength = new Float32Array(bases.length * 4).fill(1);
  const indices: number[] = [];
  bases.forEach((base, i) => {
    for (let k = 0; k < 4; k += 1) positions.set([base.x, base.y, base.z], (i * 4 + k) * 3);
    cornerData.set(corners, i * 8);
    const o = i * 4;
    indices.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aCorner', new BufferAttribute(cornerData, 2));
  geometry.setAttribute('aStrength', new BufferAttribute(strength, 1));
  geometry.setIndex(indices);
  return geometry;
}

/** Shader material of a light column. */
export function createBeamMaterial(style: Partial<BeamStyle> = {}): ShaderMaterial {
  const s = { ...BEAM_DEFAULTS, ...style };
  return new ShaderMaterial({
    name: 'light-beam',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uColour: { value: new Color(s.colour) },
      uCoreColour: { value: new Color(s.coreColour) },
      uOpacity: { value: s.opacity },
      uGlow: { value: s.glow },
      uHeight: { value: s.heightM },
      uRadius: { value: s.radiusM },
      uMetresPerPx: { value: 0.001 },
      uMinPx: { value: s.minPx },
      uHalo: { value: s.halo },
      uShorten: { value: new Vector2(s.shortenM[0], s.shortenM[1]) },
      uFall: { value: new Vector2(s.fall[0], s.fall[1]) },
    },
    transparent: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthTest: true,
    depthWrite: false,
    side: DoubleSide,
  });
}

/** World size of one pixel per metre of distance for a camera and a drawing buffer height. */
export function metresPerPixel(camera: PerspectiveCamera, bufferHeight: number): number {
  return (2 * Math.tan((camera.fov * Math.PI) / 360)) / (Math.max(bufferHeight, 1) * camera.zoom);
}

/** Light column mesh for the bases; it keeps its minimum width on screen by itself. */
export function createBeamMesh(
  bases: readonly { x: number; y: number; z: number }[],
  style: Partial<BeamStyle> = {},
): Mesh<BufferGeometry, ShaderMaterial> {
  const mesh = new Mesh(buildBeamGeometry(bases), createBeamMaterial(style));
  mesh.name = 'light-beam';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    if (!(camera as PerspectiveCamera).isPerspectiveCamera) return;
    const height = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
    mesh.material.uniforms.uMetresPerPx.value = metresPerPixel(
      camera as PerspectiveCamera,
      height,
    );
  };
  return mesh;
}
