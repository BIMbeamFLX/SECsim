/**
 * Square world chunks: bucket objects by position, then show, hide and swap detail levels by
 * camera distance. The pure helpers at the top have no three dependency in their logic.
 */
import {
  Box3,
  Group,
  Object3D,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Frustum,
  type InstancedMesh,
  type Material,
  type Mesh,
} from 'three';
import { batchMeshes, type MeshBatches } from '../render/batch';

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

type LevelDistances = readonly number[] | readonly ChunkLevel[];

function maxDistanceAt(levels: LevelDistances, index: number, overrides?: readonly number[]): number {
  const level = levels[index];
  return overrides?.[index] ?? (typeof level === 'number' ? level : level.maxDistance);
}

/**
 * Pick a level for a distance: the first level whose maxDistance exceeds it, -1 beyond the last.
 * A level that is already active is kept within the hysteresis band to avoid flicker.
 */
export function selectLevel(
  distance: number,
  maxDistances: LevelDistances,
  current = -1,
  hysteresis = 0,
  scale = 1,
  overrides?: readonly number[],
): number {
  let wanted = -1;
  for (let i = 0; i < maxDistances.length; i += 1) {
    if (distance < maxDistanceAt(maxDistances, i, overrides) * scale) {
      wanted = i;
      break;
    }
  }
  if (wanted === current || hysteresis <= 0) return wanted;
  if (current >= 0 && current < maxDistances.length) {
    const upper = maxDistanceAt(maxDistances, current, overrides) * scale * (1 + hysteresis);
    const lower = current > 0
      ? maxDistanceAt(maxDistances, current - 1, overrides) * scale * (1 - hysteresis)
      : 0;
    if (distance < upper && distance >= lower) return current;
  } else if (current === -1 && maxDistances.length > 0) {
    const last = maxDistances.length - 1;
    if (distance >= maxDistanceAt(maxDistances, last, overrides) * scale * (1 - hysteresis)) return -1;
  }
  return wanted;
}

/** True if node and its parents up to (excluding) root are visible. */
function shownWithin(node: Object3D, root: Object3D): boolean {
  for (let current: Object3D | null = node; current && current !== root; current = current.parent) {
    if (!current.visible) return false;
  }
  return true;
}

/** Hidden LOD trees keep their scene membership for queries and resource disposal.
 * Recompute their world transform on the first render after they become visible. */
class ChunkRoot extends Group {
  override updateMatrixWorld(force = false): void {
    const propagate = force || this.matrixAutoUpdate || this.matrixWorldNeedsUpdate;
    this.updateWorldMatrix(false, false, force);
    for (const child of this.children) {
      if (child.visible) child.updateMatrixWorld(propagate);
      else if (propagate) child.matrixWorldNeedsUpdate = true;
    }
  }
}

/** Scene graph node that owns chunks and switches their detail levels by camera distance. */
export class ChunkGroup {
  /** Add this to the scene. */
  readonly object = new ChunkRoot();
  readonly chunks: Chunk[] = [];
  private readonly hysteresis: number;
  private readonly cullMarginM: number;
  private overrides?: number[];
  private distanceScale = 1;
  private readonly closest = new Vector3();
  private readonly cullBox = new Box3();
  /** Batches made by batch(), and the batched meshes of each level object. */
  private readonly batchSets: MeshBatches[] = [];
  private readonly levelMeshes = new Map<Object3D, { set: MeshBatches; meshes: Mesh[] }>();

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
    (this.overrides ??= [])[level] = distance;
  }

  /** Scale all level distances, e.g. by quality tier. */
  setLodScale(scale: number): void {
    this.distanceScale = scale;
  }

  /**
   * Show the right level of every chunk for a camera position. With a frustum, chunks whose
   * box (plus the cull margin) lies outside it are hidden as a whole: the box, not the sphere
   * around it, which for a flat tile far away reaches many degrees past the edge of the view.
   * Call once per frame from Layer.update.
   */
  update(cameraPosition: Vector3, frustum?: Frustum): void {
    for (const chunk of this.chunks) {
      chunk.box.clampPoint(cameraPosition, this.closest);
      chunk.distance = this.closest.distanceTo(cameraPosition);
      let level = selectLevel(chunk.distance, chunk.levels, chunk.active, this.hysteresis,
        this.distanceScale, this.overrides);
      if (level >= 0 && frustum) {
        this.cullBox.copy(chunk.box).expandByScalar(this.cullMarginM);
        if (!frustum.intersectsBox(this.cullBox)) level = -1;
      }
      if (level === chunk.active) continue;
      if (chunk.active >= 0) this.showLevel(chunk.levels[chunk.active], false);
      if (level >= 0) this.showLevel(chunk.levels[level], true);
      chunk.active = level;
    }
  }

  /** Hide a chunk until the next update picks a level for it again. */
  hideChunk(chunk: Chunk): void {
    if (chunk.active >= 0) this.showLevel(chunk.levels[chunk.active], false);
    chunk.active = -1;
  }

  /**
   * Merge the static meshes of the levels into BatchedMeshes, one per material and shadow
   * setup: the whole group then costs one draw call per pass and material. accept picks the
   * meshes (level index from most detailed); meshes added to a level later stay ordinary
   * children. A level that was a mesh itself is replaced by an empty placeholder. Source
   * geometries no other mesh of the group uses are disposed.
   */
  batch(accept: (mesh: Mesh, level: number) => boolean = () => true): MeshBatches {
    const owner = new Map<Mesh, Object3D>();
    for (const chunk of this.chunks) {
      chunk.levels.forEach((level, index) => {
        level.object.traverse((node) => {
          const mesh = node as Mesh;
          if (!mesh.isMesh || !shownWithin(mesh, level.object)) return;
          if (accept(mesh, index)) owner.set(mesh, level.object);
        });
      });
    }
    const set = batchMeshes(owner.keys(), this.object, this.object.name);
    this.batchSets.push(set);
    for (const mesh of set.batched) {
      const levelObject = owner.get(mesh);
      if (!levelObject) continue;
      let entry = this.levelMeshes.get(levelObject);
      if (!entry) {
        entry = { set, meshes: [] };
        this.levelMeshes.set(levelObject, entry);
      }
      entry.meshes.push(mesh);
    }
    for (const chunk of this.chunks) {
      chunk.levels.forEach((level, index) => {
        const mesh = level.object as Mesh;
        if (set.batched.has(mesh)) {
          const placeholder = new Object3D();
          placeholder.name = mesh.name;
          placeholder.visible = mesh.visible;
          const entry = this.levelMeshes.get(mesh);
          this.levelMeshes.delete(mesh);
          if (entry) this.levelMeshes.set(placeholder, entry);
          level.object = placeholder;
        }
        this.showLevel(level, chunk.active === index);
      });
    }
    const kept = new Set<BufferGeometry>();
    this.object.traverse((node) => {
      const mesh = node as Mesh & { isBatchedMesh?: boolean };
      if (mesh.isMesh && !mesh.isBatchedMesh) kept.add(mesh.geometry);
    });
    for (const mesh of set.batched) if (!kept.has(mesh.geometry)) mesh.geometry.dispose();
    return set;
  }

  /** Show or hide one level: its object and the instances that replaced its meshes. */
  private showLevel(level: ChunkLevel, visible: boolean): void {
    level.object.visible = visible;
    const entry = this.levelMeshes.get(level.object);
    if (entry) for (const mesh of entry.meshes) entry.set.setVisible(mesh, visible);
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
    const materials = new Set<Material>();
    for (const set of this.batchSets) {
      for (const batch of set.batches) materials.add(batch.material as Material);
      set.dispose();
    }
    this.batchSets.length = 0;
    this.levelMeshes.clear();
    const geometries = new Set<BufferGeometry>();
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
