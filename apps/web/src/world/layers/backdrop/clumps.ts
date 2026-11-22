/**
 * Ground clumps near the camera on the distant island: one instanced, flat-shaded low-poly
 * lump (crowns, tufts and boulders by colour and size), re-placed around the camera as it
 * moves and shrunk away towards the edge of its radius, so it never pops.
 */
import {
  type BufferGeometry,
  Color,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { extendMaterial, insertAfter, replaceChunk } from '../../../render/shader';
import { farFogFragment } from './haze';
import { CLUMP_STRIDE, placeClumps, type ScatterInput } from './scatter';

/** Linear colour ranges per clump kind (see CLUMP): dark, light. */
const CLUMP_COLOURS: readonly (readonly [readonly number[], readonly number[]])[] = [
  [[0.018, 0.04, 0.015], [0.045, 0.09, 0.03]],
  [[0.026, 0.042, 0.02], [0.06, 0.08, 0.035]],
  [[0.035, 0.05, 0.016], [0.09, 0.095, 0.03]],
  [[0.07, 0.066, 0.058], [0.16, 0.15, 0.13]],
];

/** Re-place the clumps once the camera has moved this share of the radius. */
const REPLACE_SHARE = 0.12;
/**
 * Camera height above a clump over which it shrinks away, metres: seen from the air the ring of
 * clumps around the camera would show as a patch; the ground shading carries the cover there.
 */
const FADE_ABOVE_M = { start: 60, end: 130 } as const;
/** Lifted this high above the ground the camera places no clumps at all, metres. */
const HIGH_ABOVE_M = 220;

/**
 * Low-poly lump: an icosahedron with its vertices pushed in and out a little, merged and
 * smooth-shaded so it reads as a crown or a bush rather than a cut gem.
 */
function lumpGeometry(): BufferGeometry {
  const geometry = mergeVertices(new IcosahedronGeometry(0.5, 0).deleteAttribute('normal')
    .deleteAttribute('uv'));
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const hash = Math.abs((Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453) % 1);
    const k = 0.82 + 0.36 * hash;
    position.setXYZ(i, x * k, Math.max(y * k, -0.2), z * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** The clump layer of one island. */
export interface NearClumps {
  readonly mesh: InstancedMesh;
  /** Re-place around the camera if it moved far enough; hide high above the ground. */
  update(x: number, y: number, z: number): void;
  dispose(): void;
}

/** Create the clumps; nothing is placed until the first update. */
export function createNearClumps(max: number, scatter: Omit<ScatterInput, 'max'>): NearClumps {
  const geometry = lumpGeometry();
  const material = new MeshLambertMaterial();
  const fog = farFogFragment();
  const radius = scatter.radiusM;
  // Distance of the farthest placed clump: the fade ends there when max cuts the radius short.
  const reach = { value: radius };
  extendMaterial(material, {
    key: 'backdrop-clumps',
    uniforms: { uClumpReach: reach },
    edit(shader) {
      // Darker towards the foot of the lump: the ground shades its underside.
      shader.vertexShader = insertAfter(
        shader.vertexShader,
        'color_vertex',
        'vColor.rgb *= mix(0.45, 1.05, smoothstep(-0.2, 0.45, position.y));',
      );
      // Shrink towards the edge of the radius: clumps grow in and out with the camera.
      shader.vertexShader = insertAfter(
        `uniform float uClumpReach;
${shader.vertexShader}`,
        'begin_vertex',
        `{
  vec3 centre = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float d = distance(centre.xz, cameraPosition.xz);
  float above = cameraPosition.y - centre.y;
  transformed *= (1.0 - smoothstep(uClumpReach * 0.6, uClumpReach * 0.97, d)) *
    (1.0 - smoothstep(${FADE_ABOVE_M.start.toFixed(1)}, ${FADE_ABOVE_M.end.toFixed(1)}, above));
}`,
      );
      shader.fragmentShader = replaceChunk(shader.fragmentShader, 'fog_fragment', fog);
    },
  });
  const mesh = new InstancedMesh(geometry, material, Math.max(max, 1));
  mesh.name = 'backdrop-clumps';
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(Math.max(max, 1) * 3), 3);
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const scale = new Vector3();
  const position = new Vector3();
  const colour = new Color();
  let centre: [number, number] | null = null;
  return {
    mesh,
    update(x, y, z) {
      if (max <= 0) return;
      if (y - scatter.heightAt(x, z) > HIGH_ABOVE_M) {
        mesh.count = 0;
        centre = null;
        return;
      }
      if (centre && Math.hypot(x - centre[0], z - centre[1]) < radius * REPLACE_SHARE) return;
      centre = [x, z];
      const placed = placeClumps(x, z, { ...scatter, max });
      const count = placed.length / CLUMP_STRIDE;
      for (let i = 0; i < count; i += 1) {
        const o = i * CLUMP_STRIDE;
        const width = placed[o + 3];
        const height = placed[o + 4];
        position.set(placed[o], placed[o + 1] + height * 0.12, placed[o + 2]);
        rotation.setFromAxisAngle(up, placed[o + 5]);
        scale.set(width, height, width * (0.75 + 0.5 * placed[o + 7]));
        mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
        const [dark, light] = CLUMP_COLOURS[placed[o + 6]];
        const t = placed[o + 7];
        colour.setRGB(dark[0] + (light[0] - dark[0]) * t, dark[1] + (light[1] - dark[1]) * t,
          dark[2] + (light[2] - dark[2]) * t);
        mesh.setColorAt(i, colour);
      }
      mesh.count = count;
      const last = (count - 1) * CLUMP_STRIDE;
      reach.value = count < max || count === 0
        ? radius
        : Math.hypot(placed[last] - x, placed[last + 2] - z);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
