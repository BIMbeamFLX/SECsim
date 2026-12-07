import type { Object3D, Scene, ShaderMaterial } from 'three';

/** Atlas elevations above the waterline, taken from the two authored waterfront GLBs. */
interface Elevation {
  x: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
  row: number;
}

/** Fade an elevation completely before switching between the two sides of the city. */
export const REFLECTION_RANGE_M = 245;

/** Bind the eight azimuths of each waterfront asset to its actual world placement. */
export function trackWaterfront(
  scene: Scene, material: ShaderMaterial,
): (eye: Object3D, seaLevel: number) => void {
  const sites: (Elevation & { source: Object3D })[] = [];
  const harbour = scene.children.find(node => node.name === 'harbour');
  const ship = harbour?.getObjectByName('three-master');
  // Only the model used for the bake has this LOD child; the procedural fallback differs.
  if (ship?.getObjectByName('fine')) {
    sites.push({ source: ship, x: ship.position.x, z: ship.position.z, yaw: ship.rotation.y,
      width: 50, height: 34, row: 0 });
  }
  function includeFort(name: string, site: Elevation): void {
    const source = scene.getObjectByName(name);
    if (source) sites.push({ ...site, source });
  }
  includeFort('SOLID_TiagoTerraces', { x: 1533, z: 1145, yaw: 0, width: 124, height: 32, row: 1 });
  includeFort('SOLID_MolheTerraces', { x: -30, z: 1755, yaw: 0, width: 78, height: 24, row: 2 });

  return (eye: Object3D, seaLevel: number): void => {
    let nearest: Elevation | undefined;
    let distance = REFLECTION_RANGE_M;
    for (const site of sites) {
      const d = Math.hypot(eye.position.x - site.x, eye.position.z - site.z);
      if (d >= distance) continue;
      let parent: Object3D | null = site.source;
      while (parent?.visible) parent = parent.parent;
      if (parent) continue;
      nearest = site;
      distance = d;
    }
    const u = material.uniforms;
    u.uRefWeight.value = nearest ? Math.min(1, (REFLECTION_RANGE_M - distance) / 60) : 0;
    if (!nearest || distance < 0.1) { u.uRefWeight.value = 0; return; }
    const nx = (eye.position.x - nearest.x) / distance;
    const nz = (eye.position.z - nearest.z) / distance;
    const angle = Math.atan2(nx, nz) - nearest.yaw;
    const frame = ((angle * 4 / Math.PI) % 8 + 8) % 8;
    u.uRefOrigin.value.set(nearest.x, seaLevel, nearest.z);
    u.uRefAxis.value.set(nz, -nx, nx, nz);
    u.uRefFrame.value.set(nearest.width, nearest.height, nearest.row, frame);
  };
}

/** Project the reflected ray onto the local waterfront elevation; empty pixels retain sky. */
export const WATERFRONT_GLSL = /* glsl */ `
uniform sampler2D uWaterfront;
uniform vec3 uRefOrigin;
uniform vec4 uRefAxis;
uniform vec4 uRefFrame;
uniform float uRefWeight;
uniform float uFortLamp;
vec3 secWaterfront(vec3 sky, vec3 V, vec3 R, float shelter, out float occlusion) {
  occlusion = 0.0;
  if (uRefWeight <= 0.0) return sky;
  // A broken reflection retains the broad form even when a ripple tips its normal steeply.
  vec3 ray = mix(vec3(-V.x, V.y, -V.z), R, mix(0.24, 0.13, shelter));
  float facing = dot(ray.xz, uRefAxis.zw);
  if (facing >= -0.02) return sky;
  float travel = dot(uRefOrigin.xz - vWorld.xz, uRefAxis.zw) / facing;
  if (travel <= 0.0 || travel > 165.0) return sky;
  vec3 hit = vWorld - uRefOrigin + ray * travel;
  vec2 uv = vec2(dot(hit.xz, uRefAxis.xy) / uRefFrame.x + 0.5, hit.y / uRefFrame.y);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return sky;
  // Half-texel gutters prevent blending from adjacent camera angles at the waterline.
  uv = clamp(uv, 0.5 / 128.0, 1.0 - 0.5 / 128.0);
  float row = 3.0 - uRefFrame.z;
  float col = floor(uRefFrame.w);
  vec4 a = texture2D(uWaterfront, (vec2(col, row) + uv) / vec2(8.0, 4.0));
  vec4 b = texture2D(uWaterfront, (vec2(mod(col + 1.0, 8.0), row) + uv) / vec2(8.0, 4.0));
  vec4 ink = mix(vec4(a.rgb * a.a, a.a), vec4(b.rgb * b.a, b.a), fract(uRefFrame.w));
  float visibility = uRefWeight * (1.0 - smoothstep(65.0, 165.0, travel));
  occlusion = visibility * ink.a;
  vec3 reflected = ink.rgb * uLight;
  if (uRefFrame.z == 1.0 && uFortLamp > 0.0) {
    vec4 ea = texture2D(uWaterfront, (vec2(col, 0.0) + uv) / vec2(8.0, 4.0));
    vec4 eb = texture2D(uWaterfront, (vec2(mod(col + 1.0, 8.0), 0.0) + uv) / vec2(8.0, 4.0));
    reflected += uFortLamp * mix(ea.rgb * ea.a, eb.rgb * eb.a, fract(uRefFrame.w));
  }
  return sky * (1.0 - occlusion) + visibility * reflected;
}
`;
