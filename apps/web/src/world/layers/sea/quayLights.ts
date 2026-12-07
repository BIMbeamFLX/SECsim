import { type Camera, type Points, type Scene, type ShaderMaterial, Vector3 } from 'three';
import { lampsOn } from '../sky/lighting';

export const QUAY_GLINTS = 6;
const REACH_M = 170;
const SEA_PROBES = Array.from({ length: 8 }, (_, i) => [
  30 * Math.sin(i * Math.PI / 4), 30 * Math.cos(i * Math.PI / 4),
]);

interface Lamp {
  x: number;
  y: number;
  z: number;
  warmth: number;
  priorityDistance: number;
}

/** A bulb and the eye see each other in a flat mirror at this fraction of their ground separation. */
export function specularFoot(eyeHeight: number, lampHeight: number): number {
  return eyeHeight / Math.max(0.01, eyeHeight + lampHeight);
}

/** Bind to the very same bulb vertices and colours that the street-prop layer draws at night. */
export function trackQuayLights(
  scene: Scene, material: ShaderMaterial, sea: number, heightAt: (x: number, z: number) => number,
  limit = QUAY_GLINTS,
) {
  const bulbs = scene.getObjectByName('props-lamp-glow') as Points | undefined;
  const source = bulbs?.geometry.getAttribute('position');
  const colour = bulbs?.geometry.getAttribute('color');
  const candidates: Lamp[] = [];
  for (let i = 0; source && colour && i < source.count; i++) {
    const x = source.getX(i), y = source.getY(i) - sea, z = source.getZ(i);
    if (y <= 0 || y > 18) continue;
    if (!SEA_PROBES.some(([dx, dz]) => heightAt(x + dx, z + dz) < sea - 0.12)) continue;
    candidates.push({ x, y, z, warmth: 1 - colour.getZ(i), priorityDistance: 0 });
  }
  const selected: Lamp[] = [];
  const forward = new Vector3();
  const projected = new Vector3();
  let nextPick = 0;
  return (camera: Camera, daylight: number, elapsed: number): void => {
    const u = material.uniforms;
    const power = lampsOn(daylight);
    const eye = camera.position;
    u.uQuayCount.value = 0;
    if (power < 0.02 || !bulbs?.visible || !bulbs.parent?.visible || eye.y <= sea) return;
    if (elapsed >= nextPick) {
      nextPick = elapsed + 0.12;
      selected.length = 0;
      camera.getWorldDirection(forward);
      for (const lamp of candidates) {
        const dx = lamp.x - eye.x, dz = lamp.z - eye.z;
        const distance = Math.hypot(dx, dz);
        if (distance < REACH_M && dx * forward.x + dz * forward.z >= -0.2 * distance) {
          // Rank the reflection on the water. A nearby bulb beside the ship can otherwise
          // displace a visible lamp across the basin. Trails just beyond the edge still count.
          const t = specularFoot(eye.y - sea, lamp.y);
          projected.set(eye.x + dx * t, sea, eye.z + dz * t).project(camera);
          const outside = Math.abs(projected.z) > 1 ? 2
            : Math.max(0, Math.abs(projected.x) - 1, Math.abs(projected.y) - 1);
          lamp.priorityDistance = distance + REACH_M * outside;
          selected.push(lamp);
        }
      }
      selected.sort((a, b) => a.priorityDistance - b.priorityDistance);
      selected.length = Math.min(selected.length, limit, QUAY_GLINTS);
    }
    u.uQuayCount.value = selected.length;
    selected.forEach((lamp, i) => {
      const dx = lamp.x - eye.x, dz = lamp.z - eye.z;
      const distance = Math.hypot(dx, dz);
      const dirX = distance === 0 ? 1 : dx / distance;
      const dirZ = distance === 0 ? 0 : dz / distance;
      const t = specularFoot(eye.y - sea, lamp.y);
      // Angular spread of the wave slopes widens a glint and stretches it toward the observer.
      const lateral = 1.1 + distance * 0.045;
      const along = 3.0 + distance * 0.38;
      u.uQuayFoot.value[i].set(eye.x + dx * t, eye.z + dz * t, dirZ / lateral, -dirX / lateral);
      u.uQuayTrail.value[i].set(dirX / along, dirZ / along,
        power * Math.max(0, 1 - distance / REACH_M), lamp.warmth);
    });
  };
}

/** Six broad specular footprints, broken into moving scales by the ocean's existing normals. */
export const QUAY_LIGHT_GLSL = /* glsl */ `
uniform int uQuayCount;
uniform vec4 uQuayFoot[${QUAY_GLINTS}];
uniform vec4 uQuayTrail[${QUAY_GLINTS}];
vec3 secQuayGlints(vec2 water, vec2 ripple, float depth) {
  vec3 light = vec3(0.0);
  if (uQuayCount == 0 || depth <= 0.0) return light;
  for (int i = 0; i < ${QUAY_GLINTS}; i++) {
    if (i >= uQuayCount) break;
    vec2 delta = water - uQuayFoot[i].xy;
    float across = dot(delta, uQuayFoot[i].zw);
    float along = dot(delta, uQuayTrail[i].xy);
    float envelope = max(0.0, 1.0 - across * across - along * along);
    if (envelope == 0.0) continue;
    float facet = smoothstep(-0.12, 0.42, ripple.x + ripple.y * 0.45 + along * 0.23);
    vec3 tint = mix(vec3(1.0, 0.69, 0.34), vec3(1.0, 0.46, 0.15), uQuayTrail[i].w);
    light += tint * uQuayTrail[i].z * envelope * envelope * (0.018 + 0.46 * facet * facet);
  }
  return light;
}
`;
