/**
 * Boats drawn from real models: one instanced mesh per detail level for the whole harbour,
 * holding the visible boats. The detail level is chosen per boat; swell runs in the shader.
 */
import {
  type BufferGeometry,
  DynamicDrawUsage,
  type Frustum,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  type IUniform,
  Matrix4,
  type MeshStandardMaterial,
  Quaternion,
  Sphere,
  Vector3,
} from 'three';
import { extendMaterial, insertAfter } from '../../../render/shader';
import type { PropName } from '../props/library';
import { wavesGlsl } from '../sea/waves';
import { type BoatPlacement, type BoatType, FLOAT_VERTEX } from './boats';
import { rgb } from './model';

/** Prop set drawn for each boat type. */
export const BOAT_PROPS: Record<BoatType, PropName> = {
  fishing: 'fishing_boat',
  sail: 'sailboat',
  motor: 'fisher_boat',
};

/** Roll gain per boat type: small open boats rock more. */
const ROLL_GAIN: Record<BoatType, number> = { fishing: 1.5, sail: 0.8, motor: 1 };

/**
 * Extend a boat material: rock on the swell and repaint the hull skin (aPaint) in the colour
 * of the instance, keeping the shading of the texture. paintLuminance is the mean luminance
 * of the unpainted skin.
 */
export function extendBoatMaterial(
  material: MeshStandardMaterial,
  time: IUniform<number>,
  paintLuminance: number,
): MeshStandardMaterial {
  return extendMaterial(material, {
    key: `harbour-real-boat:${paintLuminance.toFixed(3)}`,
    uniforms: { uSecTime: time, uSecPaintLum: { value: paintLuminance } },
    edit(shader) {
      shader.vertexShader = insertAfter(
        shader.vertexShader,
        'common',
        `uniform float uSecTime;
attribute vec3 aHull;
attribute vec4 aMotion;
attribute float aPaint;
varying vec3 vSecHull;
varying float vSecPaint;
${wavesGlsl()}`,
      );
      shader.vertexShader = insertAfter(
        shader.vertexShader,
        'begin_vertex',
        `${FLOAT_VERTEX}
vSecHull = aHull;
vSecPaint = aPaint;`,
      );
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'common',
        'uniform float uSecPaintLum;\nvarying vec3 vSecHull;\nvarying float vSecPaint;',
      );
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'map_fragment',
        `{
  float secLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 secPainted = vSecHull * clamp(secLum / uSecPaintLum, 0.0, 1.25);
  diffuseColor.rgb = mix(diffuseColor.rgb, secPainted, smoothstep(0.35, 0.65, vSecPaint));
}`,
      );
    },
  });
}

/** One detail level of a fleet. */
export interface FleetLevel {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
  triangles: number;
}

/** Options of BoatFleet. */
export interface FleetOptions {
  name: string;
  /** Boats closer than this use the detailed level, metres. */
  nearM: number;
  /** Boats beyond this are not drawn, metres. */
  farM: number;
  /** Radius of one boat for the view test, metres. */
  radiusM: number;
  /** Upper bound of boats drawn in detail; the nearest win. */
  maxFine: number;
}

interface Pool {
  mesh: InstancedMesh;
  matrices: Float32Array;
  hull: InstancedBufferAttribute;
  motion: InstancedBufferAttribute;
  boatAtSlot: Int32Array;
  changed: boolean;
  triangles: number;
  used: number;
}

/** Detail level of a boat at a squared distance: 0, 1 or -1 (not drawn). */
export function pickBoatLevel(distanceSq: number, nearM: number, farM: number): number {
  if (distanceSq >= farM * farM) return -1;
  return distanceSq < nearM * nearM ? 0 : 1;
}

/** All boats of one type, drawn from a real model with per boat level of detail. */
export class BoatFleet {
  /** Add this to the scene. */
  readonly object = new Group();
  /** Triangles submitted by the last update. */
  triangles = 0;
  /** Boats submitted by the last update, per detail level. */
  readonly instances: [number, number] = [0, 0];
  private readonly pools: Pool[] = [];
  private readonly matrices: Float32Array;
  private readonly hulls: Float32Array;
  private readonly motions: Float32Array;
  private readonly sphere = new Sphere();
  private readonly fine: { index: number; distanceSq: number }[] = [];

  constructor(
    private readonly boats: readonly BoatPlacement[],
    levels: readonly [FleetLevel, FleetLevel],
    seaY: number,
    phase: (index: number) => number,
    private readonly options: FleetOptions,
  ) {
    this.object.name = options.name;
    const count = boats.length;
    this.matrices = new Float32Array(count * 16);
    this.hulls = new Float32Array(count * 3);
    this.motions = new Float32Array(count * 4);
    const matrix = new Matrix4();
    const position = new Vector3();
    const rotation = new Quaternion();
    const scale = new Vector3();
    const up = new Vector3(0, 1, 0);
    boats.forEach((boat, i) => {
      position.set(boat.x, seaY, boat.z);
      rotation.setFromAxisAngle(up, boat.yaw);
      scale.setScalar(boat.scale);
      matrix.compose(position, rotation, scale).toArray(this.matrices, i * 16);
      this.hulls.set(rgb(boat.hull), i * 3);
      const r = phase(i);
      this.motions.set([boat.swell, ROLL_GAIN[boat.type], 0.9 + r * 0.8, r * 6.2832], i * 4);
    });
    levels.forEach((level, lod) => {
      const hull = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
      const motion = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
      hull.setUsage(DynamicDrawUsage);
      motion.setUsage(DynamicDrawUsage);
      level.geometry.setAttribute('aHull', hull);
      level.geometry.setAttribute('aMotion', motion);
      const mesh = new InstancedMesh(level.geometry, level.material, Math.max(1, count));
      mesh.name = `${options.name}-lod${lod}`;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = lod === 0;
      mesh.receiveShadow = true;
      mesh.count = 0;
      mesh.visible = false;
      this.object.add(mesh);
      this.pools.push({
        mesh,
        matrices: mesh.instanceMatrix.array as Float32Array,
        hull,
        motion,
        boatAtSlot: new Int32Array(count).fill(-1),
        changed: false,
        triangles: level.triangles,
        used: 0,
      });
    });
  }

  /** Select boats for the view and refresh reassigned slots. Returns the triangles submitted. */
  update(camera: Vector3, frustum: Frustum, focus: Vector3, shadowRadiusM: number): number {
    const { boats, pools, options } = this;
    for (const pool of pools) {
      pool.used = 0;
      pool.changed = false;
    }
    this.fine.length = 0;
    this.sphere.radius = options.radiusM;
    const shadowSq = shadowRadiusM * shadowRadiusM;
    for (let i = 0; i < boats.length; i += 1) {
      const x = this.matrices[i * 16 + 12];
      const y = this.matrices[i * 16 + 13];
      const z = this.matrices[i * 16 + 14];
      const dx = x - camera.x;
      const dy = y - camera.y;
      const dz = z - camera.z;
      const distanceSq = dx * dx + dy * dy + dz * dz;
      const lod = pickBoatLevel(distanceSq, options.nearM, options.farM);
      if (lod < 0) continue;
      this.sphere.center.set(x, y + options.radiusM * 0.5, z);
      if (!frustum.intersectsSphere(this.sphere)) {
        const fx = x - focus.x;
        const fz = z - focus.z;
        if (lod !== 0 || fx * fx + fz * fz > shadowSq) continue;
      }
      if (lod === 0) {
        this.fine.push({ index: i, distanceSq });
        continue;
      }
      this.submit(1, i);
    }
    this.fine.sort((a, b) => a.distanceSq - b.distanceSq);
    this.fine.forEach((entry, rank) => {
      this.submit(rank < options.maxFine ? 0 : 1, entry.index);
    });
    this.triangles = 0;
    pools.forEach((pool, lod) => {
      pool.mesh.count = pool.used;
      pool.mesh.visible = pool.used > 0;
      this.instances[lod] = pool.used;
      if (pool.used === 0) return;
      if (pool.changed) {
        pool.mesh.instanceMatrix.needsUpdate = true;
        pool.hull.needsUpdate = true;
        pool.motion.needsUpdate = true;
      }
      this.triangles += pool.used * pool.triangles;
    });
    return this.triangles;
  }

  private submit(lod: number, i: number): void {
    const pool = this.pools[lod];
    const slot = pool.used++;
    if (pool.boatAtSlot[slot] === i) return;
    pool.boatAtSlot[slot] = i;
    pool.changed = true;
    pool.matrices.set(this.matrices.subarray(i * 16, i * 16 + 16), slot * 16);
    (pool.hull.array as Float32Array).set(this.hulls.subarray(i * 3, i * 3 + 3), slot * 3);
    (pool.motion.array as Float32Array).set(this.motions.subarray(i * 4, i * 4 + 4), slot * 4);
  }

  /** Remove from the scene and free the instance buffers; geometries stay with their owner. */
  dispose(): void {
    for (const pool of this.pools) pool.mesh.dispose();
    this.object.removeFromParent();
    this.object.clear();
    this.pools.length = 0;
  }
}
