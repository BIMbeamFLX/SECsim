/**
 * Soft occluders: foliage, hulls and props that have no physics collider. The orbit uses their first hit
 * to keep the camera on the player side of the obstruction.
 */
import {
  BackSide,
  Box3,
  DoubleSide,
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
   * The rays fan out from target to camera and to a ring of points radiusM around it.
   */
  nearestHit(target: Vector3, camera: Vector3): number | null;
}

/** Ray directions from the target to the eye and the surrounding clearance ring. */
const FAN: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [Math.SQRT1_2, Math.SQRT1_2],
  [Math.SQRT1_2, -Math.SQRT1_2],
  [-Math.SQRT1_2, Math.SQRT1_2],
  [-Math.SQRT1_2, -Math.SQRT1_2],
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

  // A tree's overall bounds contain the empty space below its crown. Group whole
  // triangles by their lowest vertex so long trunk faces remain covered end to end.
  function buildBands(geometry: BufferGeometry) {
    const bounds = geometry.boundingBox!;
    const positions = geometry.getAttribute('position'), index = geometry.index;
    const scale = 8 / (bounds.max.y - bounds.min.y || 1);
    const centre = bounds.getCenter(new Vector3());
    const bands = Array.from({ length: 32 }, () => ({ box: new Box3(), indices: [] as number[] }));
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    const count = index?.count ?? positions.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const ia = index ? index.getX(i) : i;
      const ib = index ? index.getX(i + 1) : i + 1;
      const ic = index ? index.getX(i + 2) : i + 2;
      a.fromBufferAttribute(positions, ia);
      b.fromBufferAttribute(positions, ib);
      c.fromBufferAttribute(positions, ic);
      const lowest = Math.min(a.y, b.y, c.y);
      const band = Math.max(0, Math.min(7, Math.floor((lowest - bounds.min.y) * scale)));
      // Split the canopy horizontally as well. Faces crossing a quadrant boundary are
      // still enclosed in full by their bucket's box.
      const east = a.x + b.x + c.x >= 3 * centre.x;
      const south = a.z + b.z + c.z >= 3 * centre.z;
      const bucket = bands[4 * band + Number(east) + 2 * Number(south)];
      bucket.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
      bucket.indices.push(ia, ib, ic);
    }
    return bands.filter(band => band.indices.length).map(({ box, indices }) =>
      ({ box, indices: new Uint32Array(indices) }));
  }
  const bandCache = new WeakMap<BufferGeometry, ReturnType<typeof buildBands>>();
  const a = new Vector3(), b = new Vector3(), c = new Vector3();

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
    const geometry = mesh.geometry;
    if (mesh instanceof InstancedMesh && triangles >= 1000 && mesh.userData.staticCameraBounds &&
        !Array.isArray(mesh.material) && !geometry.morphAttributes.position &&
        geometry.drawRange.start === 0 && geometry.drawRange.count >= triangles * 3) {
      let bands = bandCache.get(geometry);
      if (!bands) {
        bands = buildBands(geometry);
        bandCache.set(geometry, bands);
      }
      inverse.copy(matrix).invert();
      const positions = geometry.getAttribute('position'), side = mesh.material.side;
      for (const ray of rays) {
        localRay.set(origin, ray.dir).applyMatrix4(inverse);
        for (const { box, indices } of bands) {
          if (!localRay.intersectsBox(box)) continue;
          for (let i = 0; i < indices.length; i += 3) {
            a.fromBufferAttribute(positions, indices[i]);
            b.fromBufferAttribute(positions, indices[i + 1]);
            c.fromBufferAttribute(positions, indices[i + 2]);
            if (!localRay.intersectTriangle(side === BackSide ? c : a, b,
              side === BackSide ? a : c, side !== DoubleSide, point)) continue;
            const distance = point.applyMatrix4(matrix).distanceTo(origin);
            if (distance <= ray.length) note(distance);
          }
        }
      }
      return;
    }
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
    if (!(object instanceof Mesh) || !object.layers.isEnabled(0)) return;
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

/** Space above a building's walls that its roof may fill: eaves, slopes, ridge. */
export interface RoofVolume {
  ring: readonly (readonly [number, number])[];
  /** Courtyards: open to the sky, roofed only along their edge. */
  holes: readonly (readonly (readonly [number, number])[])[];
  /** Lowest point of the eaves, metres. */
  bottomY: number;
  /** Highest point the roof can reach, metres. */
  topY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** A building as the roof estimate needs it: outline, wall top and tags. */
export interface RoofFootprint {
  ring: readonly (readonly [number, number])[];
  holes?: readonly (readonly (readonly [number, number])[])[];
  /** Height of the wall top (the eave line), metres. */
  wallTopY: number;
  heightM: number;
  levels?: number;
  roofShape?: string;
}

/** Roof shape limits of the buildings layer (buildings/style.ts and roof.ts). */
export const ROOF_LIMITS = {
  /** Largest eave overhang beyond the wall, metres. */
  overhangM: 0.55,
  /** Steepest pitch, rise over run (churches). */
  pitchTan: 0.62,
  /** Largest rise of a pitched roof above its eave, metres. */
  maxRiseM: 4.5,
  /** Drop of the eave edge below the wall top, metres. */
  eaveDropM: 0.4,
  /** Parapets and roof structures on a flat roof, metres. */
  flatTopM: 1.2,
  /** Buildings this tall, or with this many levels, always get a flat roof. */
  flatHeightM: 19,
  flatLevels: 6,
  /** Footprints smaller than this always get a flat roof, square metres. */
  flatAreaM2: 14,
} as const;

/** Area and half the smaller side of the smallest edge-aligned box around a ring, metres. */
export function ringBox(ring: readonly (readonly [number, number])[]): {
  area: number;
  halfW: number;
} {
  let area = Infinity;
  let halfW = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 1e-6) continue;
    const ux = (bx - ax) / length;
    const uz = (bz - az) / length;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const [x, z] of ring) {
      const u = (x - ax) * ux + (z - az) * uz;
      const v = (z - az) * ux - (x - ax) * uz;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    const boxArea = (maxU - minU) * (maxV - minV);
    if (boxArea < area) {
      area = boxArea;
      halfW = Math.min(maxU - minU, maxV - minV) / 2;
    }
  }
  return { area: Number.isFinite(area) ? area : 0, halfW };
}

/**
 * The space a building's roof may fill above its walls. Colliders end at the wall top, so the
 * camera uses this to stay out of eaves and pitched roofs. Flat roofs get only a parapet.
 */
export function roofVolume(building: RoofFootprint): RoofVolume | null {
  const { ring } = building;
  if (ring.length < 3 || !Number.isFinite(building.wallTopY)) return null;
  const L = ROOF_LIMITS;
  const box = ringBox(ring);
  const flat =
    building.roofShape === 'flat' ||
    building.heightM >= L.flatHeightM ||
    (building.levels ?? 0) >= L.flatLevels ||
    box.area < L.flatAreaM2;
  const rise = flat
    ? L.flatTopM
    : Math.min(L.maxRiseM, (box.halfW + L.overhangM) * L.pitchTan) + 0.3;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of ring) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const o = L.overhangM;
  return {
    ring,
    holes: building.holes ?? [],
    bottomY: building.wallTopY - L.eaveDropM,
    topY: building.wallTopY + rise,
    minX: minX - o,
    maxX: maxX + o,
    minZ: minZ - o,
    maxZ: maxZ + o,
  };
}

function inRing(ring: readonly (readonly [number, number])[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Horizontal distance from (x, z) to the nearest edge of a ring, metres. */
function ringGap(ring: readonly (readonly [number, number])[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [ax, az] = ring[j];
    const [bx, bz] = ring[i];
    const dx = bx - ax;
    const dz = bz - az;
    const lengthSq = dx * dx + dz * dz;
    const along = lengthSq > 0 ? ((x - ax) * dx + (z - az) * dz) / lengthSq : 0;
    const t = Math.min(Math.max(along, 0), 1);
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

function nearRing(
  ring: readonly (readonly [number, number])[],
  x: number,
  z: number,
  reach: number,
): boolean {
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [ax, az] = ring[j];
    const [bx, bz] = ring[i];
    const dx = bx - ax;
    const dz = bz - az;
    const lengthSq = dx * dx + dz * dz;
    const along = lengthSq > 0 ? ((x - ax) * dx + (z - az) * dz) / lengthSq : 0;
    const t = Math.min(Math.max(along, 0), 1);
    const ex = ax + dx * t - x;
    const ez = az + dz * t - z;
    if (ex * ex + ez * ez <= reach * reach) return true;
  }
  return false;
}

/** Whether (x, z) lies under the roof: inside the outline but not in a courtyard, or by an eave. */
export function underRoof(volume: RoofVolume, x: number, z: number, reach: number): boolean {
  if (nearRing(volume.ring, x, z, reach)) return true;
  if (!inRing(volume.ring, x, z)) return false;
  for (const hole of volume.holes) {
    if (inRing(hole, x, z)) return nearRing(hole, x, z, reach);
  }
  return true;
}

/** Finds where a ray first enters a roof volume. */
export interface RoofProbe {
  /** Distance along the unit direction to a roof, allowing for the camera's optional radius. */
  firstHit(
    origin: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    length: number,
    radius?: number,
  ): number | null;
  /** Horizontal distance from (x, z) to the nearest facade; exact up to FACADE_SEARCH_M. */
  facadeGap(x: number, z: number): number;
}

/** Walls within this distance of a point are always found by facadeGap, metres. */
export const FACADE_SEARCH_M = 1.5;

/** Index roof volumes on a grid; the probe marches rays in stepM steps. */
export function createRoofProbe(volumes: readonly RoofVolume[], cellM = 16, stepM = 0.2):
  RoofProbe {
  const cells = new Map<number, RoofVolume[]>();
  const key = (cx: number, cz: number): number => (cx + 32768) * 65536 + (cz + 32768);
  // Cells get each building with a margin, so facadeGap sees walls just across a cell edge.
  const cell = (value: number): number => Math.floor(value / cellM);
  let margin = FACADE_SEARCH_M;
  function indexVolumes(): void {
    cells.clear();
    for (const volume of volumes) {
      for (let cx = cell(volume.minX - margin); cx <= cell(volume.maxX + margin); cx++) {
        for (let cz = cell(volume.minZ - margin); cz <= cell(volume.maxZ + margin); cz++) {
          const list = cells.get(key(cx, cz));
          if (list) list.push(volume);
          else cells.set(key(cx, cz), [volume]);
        }
      }
    }
  }
  indexVolumes();
  return {
    firstHit(origin, dir, length, radius = 0): number | null {
      if (radius > margin) {
        margin = Math.ceil(radius);
        indexVolumes();
      }
      const reach = ROOF_LIMITS.overhangM + radius;
      for (let s = 0; s <= length; s += stepM) {
        const x = origin.x + dir.x * s;
        const y = origin.y + dir.y * s;
        const z = origin.z + dir.z * s;
        const list = cells.get(key(Math.floor(x / cellM), Math.floor(z / cellM)));
        if (!list) continue;
        for (const v of list) {
          if (y < v.bottomY - radius || y > v.topY + radius) continue;
          if (x < v.minX - radius || x > v.maxX + radius ||
              z < v.minZ - radius || z > v.maxZ + radius) continue;
          if (underRoof(v, x, z, reach)) return s;
        }
      }
      return null;
    },
    facadeGap(x: number, z: number): number {
      let best = Infinity;
      for (const v of cells.get(key(Math.floor(x / cellM), Math.floor(z / cellM))) ?? []) {
        const reach = Math.min(best, cellM);
        if (x < v.minX - reach || x > v.maxX + reach || z < v.minZ - reach || z > v.maxZ + reach) {
          continue;
        }
        best = Math.min(best, ringGap(v.ring, x, z));
        for (const hole of v.holes) best = Math.min(best, ringGap(hole, x, z));
      }
      return best;
    },
  };
}
