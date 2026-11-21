/**
 * Square world chunks: bucket objects by position, then show, hide and swap detail levels by
 * camera distance. The pure helpers at the top have no three dependency in their logic.
 */
import {
  Box3,
  Group,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Frustum,
  type InstancedMesh,
  type Material,
  type Object3D,
} from 'three';

/** Default edge length of a chunk, metres. */
export const CHUNK_SIZE_M = 256;

/** Integer chunk coordinates; chunk (0, 0) spans [0, size) on x and z. */
export interface ChunkCoord {
  cx: number;
  cz: number;
}

/** Items that fall into one chunk. */
export interface ChunkBucket<T> extends ChunkCoord {
  key: string;
  items: T[];
}

/** One detail level of a chunk. */
export interface ChunkLevel {
  object: Object3D;
  /** The level is shown while the camera is closer than this, metres. */
  maxDistance: number;
}

/** One registered chunk of a ChunkGroup. */
export interface Chunk {
  key: string;
  box: Box3;
  sphere: Sphere;
  /** Levels from most to least detailed. */
  levels: ChunkLevel[];
  /** Index of the level shown now, -1 if hidden. */
  active: number;
  /** Distance from the camera to the chunk box at the last update, metres. */
  distance: number;
}

/** Options of ChunkGroup. */
export interface ChunkGroupOptions {
  name?: string;
  /** Relative band around a threshold in which the level does not switch, default 0.06. */
  hysteresis?: number;
  /**
   * Extra radius for the optional frustum test, metres. Keep it at least as large as the
   * longest shadow, otherwise casters just outside the view lose their shadows. Default 80.
   */
  cullMarginM?: number;
}

/** Chunk coordinates of a point. */
export function chunkCoord(x: number, z: number, size = CHUNK_SIZE_M): ChunkCoord {
  return { cx: Math.floor(x / size), cz: Math.floor(z / size) };
}

/** Stable map key of a chunk. */
export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

/** Corners of a chunk on the ground plane. */
export function chunkRect(
  cx: number,
  cz: number,
  size = CHUNK_SIZE_M,
): { minX: number; minZ: number; maxX: number; maxZ: number } {
  return { minX: cx * size, minZ: cz * size, maxX: (cx + 1) * size, maxZ: (cz + 1) * size };
}

/** Bucket items by the chunk their position falls into; bucket order is deterministic. */
export function groupByChunk<T>(
  items: readonly T[],
  position: (item: T) => { x: number; z: number },
  size = CHUNK_SIZE_M,
): ChunkBucket<T>[] {
  const buckets = new Map<string, ChunkBucket<T>>();
  for (const item of items) {
    const { x, z } = position(item);
    const { cx, cz } = chunkCoord(x, z, size);
    const key = chunkKey(cx, cz);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { key, cx, cz, items: [] };
      buckets.set(key, bucket);
    }
    bucket.items.push(item);
  }
  return [...buckets.values()].sort((a, b) => a.cz - b.cz || a.cx - b.cx);
}

/** All chunks that overlap a rectangle, row by row from north-west. */
export function chunksInRect(
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
  size = CHUNK_SIZE_M,
): ChunkCoord[] {
  const out: ChunkCoord[] = [];
  const a = chunkCoord(minX, minZ, size);
  const b = chunkCoord(maxX, maxZ, size);
  for (let cz = a.cz; cz <= b.cz; cz += 1) {
    for (let cx = a.cx; cx <= b.cx; cx += 1) out.push({ cx, cz });
  }
  return out;
}

/**
 * Pick a level for a distance: the first level whose maxDistance exceeds it, -1 beyond the last.
 * A level that is already active is kept within the hysteresis band to avoid flicker.
 */
export function selectLevel(
  distance: number,
  maxDistances: readonly number[],
  current = -1,
  hysteresis = 0,
): number {
  let wanted = -1;
  for (let i = 0; i < maxDistances.length; i += 1) {
    if (distance < maxDistances[i]) {
      wanted = i;
      break;
    }
  }
  if (wanted === current || hysteresis <= 0) return wanted;
  if (current >= 0 && current < maxDistances.length) {
    const upper = maxDistances[current] * (1 + hysteresis);
    const lower = current > 0 ? maxDistances[current - 1] * (1 - hysteresis) : 0;
    if (distance < upper && distance >= lower) return current;
  } else if (current === -1 && maxDistances.length > 0) {
    const last = maxDistances.length - 1;
    if (distance >= maxDistances[last] * (1 - hysteresis)) return -1;
  }
  return wanted;
}

/** Scene graph node that owns chunks and switches their detail levels by camera distance. */
export class ChunkGroup {
  /** Add this to the scene. */
  readonly object = new Group();
  readonly chunks: Chunk[] = [];
  private readonly hysteresis: number;
  private readonly cullMarginM: number;
  private readonly overrides = new Map<number, number>();
  private distanceScale = 1;
  private readonly closest = new Vector3();
  private readonly cullSphere = new Sphere();

  constructor(options: ChunkGroupOptions = {}) {
    this.object.name = options.name ?? 'chunks';
    this.hysteresis = options.hysteresis ?? 0.06;
    this.cullMarginM = options.cullMarginM ?? 80;
  }

  /**
   * Register a chunk. levels is one object (always that detail, hidden beyond maxDistance) or a
   * list from most to least detailed. bounds defaults to the box around all level objects.
   */
  add(
    key: string,
    levels: Object3D | ChunkLevel[],
    options: { bounds?: Box3; maxDistance?: number } = {},
  ): Chunk {
    const list: ChunkLevel[] = Array.isArray(levels)
      ? levels
      : [{ object: levels, maxDistance: options.maxDistance ?? Infinity }];
    const box = options.bounds?.clone() ?? new Box3();
    for (const level of list) {
      this.object.add(level.object);
      if (!options.bounds) {
        level.object.updateWorldMatrix(true, true);
        box.expandByObject(level.object);
      }
      level.object.visible = false;
    }
    const chunk: Chunk = {
      key,
      box,
      sphere: box.getBoundingSphere(new Sphere()),
      levels: list,
      active: -1,
      distance: Infinity,
    };
    this.chunks.push(chunk);
    return chunk;
  }

  /** Override the maxDistance of one level index for all chunks, metres. */
  setLodDistance(level: number, distance: number): void {
    this.overrides.set(level, distance);
  }

  /** Scale all level distances, e.g. by quality tier. */
  setLodScale(scale: number): void {
    this.distanceScale = scale;
  }

  /**
   * Show the right level of every chunk for a camera position. With a frustum, chunks outside
   * it (plus the cull margin) are hidden as a whole. Call once per frame from Layer.update.
   */
  update(cameraPosition: Vector3, frustum?: Frustum): void {
    const distances: number[] = [];
    for (const chunk of this.chunks) {
      chunk.box.clampPoint(cameraPosition, this.closest);
      chunk.distance = this.closest.distanceTo(cameraPosition);
      distances.length = 0;
      for (let i = 0; i < chunk.levels.length; i += 1) {
        const base = this.overrides.get(i) ?? chunk.levels[i].maxDistance;
        distances.push(base * this.distanceScale);
      }
      let level = selectLevel(chunk.distance, distances, chunk.active, this.hysteresis);
      if (level >= 0 && frustum) {
        this.cullSphere.copy(chunk.sphere);
        this.cullSphere.radius += this.cullMarginM;
        if (!frustum.intersectsSphere(this.cullSphere)) level = -1;
      }
      if (level === chunk.active) continue;
      if (chunk.active >= 0) chunk.levels[chunk.active].object.visible = false;
      if (level >= 0) chunk.levels[level].object.visible = true;
      chunk.active = level;
    }
  }

  /** Number of chunks that currently show a level. */
  visibleCount(): number {
    let count = 0;
    for (const chunk of this.chunks) if (chunk.active >= 0) count += 1;
    return count;
  }

  /**
   * Remove the group from its parent and free geometries, materials and instance buffers of
   * all levels. Textures are not touched: they belong to the texture registry.
   */
  dispose(): void {
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    const instanced: InstancedMesh[] = [];
    this.object.traverse((node) => {
      const mesh = node as Object3D & {
        geometry?: BufferGeometry;
        material?: Material | Material[];
      };
      if (mesh.geometry) geometries.add(mesh.geometry);
      if (Array.isArray(mesh.material)) for (const m of mesh.material) materials.add(m);
      else if (mesh.material) materials.add(mesh.material);
      if ((node as InstancedMesh).isInstancedMesh) instanced.push(node as InstancedMesh);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const mesh of instanced) mesh.dispose();
    this.object.removeFromParent();
    this.object.clear();
    this.chunks.length = 0;
  }
}
