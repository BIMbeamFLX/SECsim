/**
 * Soft occluders: foliage, hulls and props that have no physics collider. The camera does not
 * pull in for them; instead its near plane moves forward and clips them away.
 */
import {
  type Box3,
  InstancedMesh,
  Matrix4,
  Mesh,
  Ray,
  Raycaster,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Intersection,
  type Object3D,
} from 'three';

/** Tunables of the soft occluder probe. */
export interface SoftProbeSettings {
  /** Spread of the side rays around the camera position, metres. */
  radiusM: number;
  /** Meshes with more triangles are tested by their bounding box only. */
  maxTriangles: number;
  /** Occluders with a larger bounding diameter are ignored (merged batches, impostors), metres. */
  maxSizeM: number;
}

/** Near-plane limits for clipping soft occluders. */
export interface NearClipSettings {
  /** Normal near plane, metres. */
  nearM: number;
  /** Space in front of the target the clip never cuts into, metres. */
  keepM: number;
  /** Extra depth clipped beyond the occluder's entry point, metres. */
  marginM: number;
}

/**
 * Near plane for a camera at distance from its target, given the distance from the target at
 * which the nearest soft occluder starts (null: none). Clips the occluder, keeps the target.
 */
export function nearPlaneFor(distance: number, hit: number | null, cfg: NearClipSettings): number {
  if (hit === null) return cfg.nearM;
  const wanted = distance - hit + cfg.marginM;
  const limit = Math.max(cfg.nearM, distance - cfg.keepM);
  return Math.min(Math.max(wanted, cfg.nearM), limit);
}

/** Whether a segment from origin along unit dir for length passes within reach of a point. */
export function segmentNear(
  origin: Vector3,
  dir: Vector3,
  length: number,
  point: Vector3,
  reach: number,
): boolean {
  const px = point.x - origin.x;
  const py = point.y - origin.y;
  const pz = point.z - origin.z;
  const t = Math.min(Math.max(px * dir.x + py * dir.y + pz * dir.z, 0), length);
  const dx = px - dir.x * t;
  const dy = py - dir.y * t;
  const dz = pz - dir.z * t;
  return dx * dx + dy * dy + dz * dz <= reach * reach;
}

/** Finds where the view between target and camera first runs into a soft occluder. */
export interface SoftOccluderProbe {
  /**
   * Distance from target towards camera at which the first soft occluder starts, or null.
   * The rays fan out from target to camera and to four points radiusM around it.
   */
  nearestHit(target: Vector3, camera: Vector3): number | null;
}

/** Ray directions from the target: to the camera and to four points around it. */
const FAN: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Smallest instance scale assumed; larger geometry is skipped without visiting instances. */
const MIN_INSTANCE_SCALE = 0.125;

/** Make sure a geometry has both bounding volumes; returns its triangle count. */
function prepare(geometry: BufferGeometry): number {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const count = geometry.index ? geometry.index.count : geometry.attributes.position.count;
  return count / 3;
}

/** Create a probe over the meshes below roots(); roots are read on every call. */
export function createSoftOccluderProbe(
  roots: () => readonly Object3D[],
  cfg: SoftProbeSettings,
): SoftOccluderProbe {
  const raycaster = new Raycaster();
  const rays = FAN.map(() => ({ dir: new Vector3(), length: 0 }));
  const origin = new Vector3();
  const axis = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const end = new Vector3();
  const point = new Vector3();
  const instance = new Matrix4();
  const world = new Matrix4();
  const inverse = new Matrix4();
  const localRay = new Ray();
  const sphere = new Sphere();
  const probe = new Mesh();
  const hits: Intersection[] = [];
  let reach = 0;
  let best: number | null = null;

  function aim(target: Vector3, camera: Vector3): boolean {
    origin.copy(target);
    axis.subVectors(camera, target);
    const length = axis.length();
    if (length < 1e-3) return false;
    axis.divideScalar(length);
    right.set(-axis.z, 0, axis.x);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    up.crossVectors(right, axis).normalize();
    FAN.forEach(([a, b], i) => {
      end.copy(camera).addScaledVector(right, a * cfg.radiusM);
      end.addScaledVector(up, b * cfg.radiusM);
      const ray = rays[i];
      ray.dir.subVectors(end, target);
      ray.length = ray.dir.length();
      ray.dir.divideScalar(ray.length);
    });
    reach = length + cfg.radiusM;
    return true;
  }

  function note(distance: number): void {
    if (best === null || distance < best) best = distance;
  }

  function testBox(local: Box3, matrix: Matrix4): void {
    inverse.copy(matrix).invert();
    for (const ray of rays) {
      localRay.origin.copy(origin);
      localRay.direction.copy(ray.dir);
      localRay.applyMatrix4(inverse);
      if (!localRay.intersectBox(local, point)) continue;
      const distance = point.applyMatrix4(matrix).distanceTo(origin);
      if (distance <= ray.length) note(distance);
    }
  }

  /** Test one placement of a mesh's geometry; matrix maps it into world space. */
  function testPlacement(mesh: Mesh, matrix: Matrix4, triangles: number): void {
    const { boundingSphere, boundingBox } = mesh.geometry;
    if (!boundingSphere || !boundingBox) return;
    sphere.copy(boundingSphere).applyMatrix4(matrix);
    if (sphere.radius * 2 > cfg.maxSizeM) return;
    if (!segmentNear(origin, axis, reach, sphere.center, sphere.radius + cfg.radiusM)) return;
    if (triangles > cfg.maxTriangles) {
      testBox(boundingBox, matrix);
      return;
    }
    probe.geometry = mesh.geometry;
    probe.material = mesh.material;
    probe.matrixWorld.copy(matrix);
    for (const ray of rays) {
      raycaster.set(origin, ray.dir);
      raycaster.far = ray.length;
      hits.length = 0;
      probe.raycast(raycaster, hits);
      for (const hit of hits) note(hit.distance);
    }
  }

  /** Cheap reject per instance from its translation and largest axis scale. */
  function testInstances(mesh: InstancedMesh, triangles: number): void {
    const bounds = mesh.geometry.boundingSphere;
    if (!bounds) return;
    const local = bounds.center.length() + bounds.radius;
    const outer = mesh.matrixWorld.getMaxScaleOnAxis();
    const largest = cfg.maxSizeM / (2 * bounds.radius * outer);
    if (largest < MIN_INSTANCE_SCALE) return;
    const m = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i += 1) {
      const o = i * 16;
      const scale = Math.sqrt(
        Math.max(
          m[o] * m[o] + m[o + 1] * m[o + 1] + m[o + 2] * m[o + 2],
          m[o + 4] * m[o + 4] + m[o + 5] * m[o + 5] + m[o + 6] * m[o + 6],
          m[o + 8] * m[o + 8] + m[o + 9] * m[o + 9] + m[o + 10] * m[o + 10],
        ),
      );
      if (scale > largest) continue;
      point.set(m[o + 12], m[o + 13], m[o + 14]).applyMatrix4(mesh.matrixWorld);
      if (!segmentNear(origin, axis, reach, point, local * scale * outer + cfg.radiusM)) continue;
      instance.fromArray(m, o);
      world.multiplyMatrices(mesh.matrixWorld, instance);
      testPlacement(mesh, world, triangles);
    }
  }

  function visit(object: Object3D): void {
    if (!(object instanceof Mesh)) return;
    const triangles = prepare(object.geometry);
    if (object instanceof InstancedMesh) testInstances(object, triangles);
    else testPlacement(object, object.matrixWorld, triangles);
  }

  return {
    nearestHit(target: Vector3, camera: Vector3): number | null {
      best = null;
      if (!aim(target, camera)) return null;
      for (const root of roots()) root.traverseVisible(visit);
      return best;
    },
  };
}
