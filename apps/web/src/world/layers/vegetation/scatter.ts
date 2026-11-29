/**
 * Instanced scatter renderer: many items of a few models, each model with up to three detail
 * levels. Visibility and detail are chosen per item each frame. Only slots whose item changed
 * need a new transform and colour.
 */
import {
  DynamicDrawUsage,
  Frustum,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Material,
  type Matrix4,
} from 'three';
import { SUN_CASTER_LAYER } from '../../../render/shadows';

/** Items to scatter, as parallel arrays. */
export interface ScatterItems {
  count: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  model: Uint16Array;
  scale: Float32Array;
  scaleY: Float32Array;
  rot: Float32Array;
  /** Complete static poses for items that also pitch and roll. */
  poses?: Matrix4[];
  /** Colour multiplier, 3 floats per item. */
  tint: Float32Array;
}

/** One model of a Scatter. */
export interface ScatterModel {
  /** Detail levels, most detailed first; one to three, none if no item uses the model. */
  lods: BufferGeometry[];
  /** Items closer than this use level 0, metres. */
  nearM: number;
  /** With three levels: items closer than this use level 1, metres. */
  midM?: number;
  /** Material of this model instead of the shared one. */
  material?: Material;
  /** Number of levels that cast shadows, from the nearest; default 1. */
  shadowLods?: number;
  /** Optional cheaper caster for the closest visible detail level. */
  nearShadowGeometry?: BufferGeometry;
  /** Items beyond this are not drawn, metres. */
  farM: number;
}

/** Items sorted into square cells for fast range queries. */
export interface CellIndex {
  cellSize: number;
  minX: number;
  minZ: number;
  cols: number;
  rows: number;
  /** First item of each cell, plus one closing entry. */
  start: Uint32Array;
  /** Lowest and highest item y per cell. */
  minY: Float32Array;
  maxY: Float32Array;
}

/** Sort items by cell (stable) and return the reordered copy with its index. */
export function sortIntoCells(
  items: ScatterItems,
  cellSize: number,
): { items: ScatterItems; index: CellIndex } {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < items.count; i += 1) {
    minX = Math.min(minX, items.x[i]);
    maxX = Math.max(maxX, items.x[i]);
    minZ = Math.min(minZ, items.z[i]);
    maxZ = Math.max(maxZ, items.z[i]);
  }
  if (items.count === 0) {
    minX = 0;
    minZ = 0;
    maxX = 0;
    maxZ = 0;
  }
  const cols = Math.floor((maxX - minX) / cellSize) + 1;
  const rows = Math.floor((maxZ - minZ) / cellSize) + 1;
  const cellOf = new Uint32Array(items.count);
  const start = new Uint32Array(cols * rows + 1);
  for (let i = 0; i < items.count; i += 1) {
    const col = Math.floor((items.x[i] - minX) / cellSize);
    const row = Math.floor((items.z[i] - minZ) / cellSize);
    cellOf[i] = row * cols + col;
    start[cellOf[i] + 1] += 1;
  }
  for (let c = 0; c < cols * rows; c += 1) start[c + 1] += start[c];
  const cursor = start.slice(0, cols * rows);
  const order = new Uint32Array(items.count);
  for (let i = 0; i < items.count; i += 1) {
    order[cursor[cellOf[i]]] = i;
    cursor[cellOf[i]] += 1;
  }
  const sorted: ScatterItems = {
    count: items.count,
    x: new Float32Array(items.count),
    y: new Float32Array(items.count),
    z: new Float32Array(items.count),
    model: new Uint16Array(items.count),
    scale: new Float32Array(items.count),
    scaleY: new Float32Array(items.count),
    rot: new Float32Array(items.count),
    poses: items.poses ? new Array<Matrix4>(items.count) : undefined,
    tint: new Float32Array(items.count * 3),
  };
  const minY = new Float32Array(cols * rows).fill(Infinity);
  const maxY = new Float32Array(cols * rows).fill(-Infinity);
  for (let n = 0; n < items.count; n += 1) {
    const i = order[n];
    sorted.x[n] = items.x[i];
    sorted.y[n] = items.y[i];
    sorted.z[n] = items.z[i];
    sorted.model[n] = items.model[i];
    sorted.scale[n] = items.scale[i];
    sorted.scaleY[n] = items.scaleY[i];
    sorted.rot[n] = items.rot[i];
    if (sorted.poses && items.poses) sorted.poses[n] = items.poses[i];
    sorted.tint.set(items.tint.subarray(i * 3, i * 3 + 3), n * 3);
    const cell = cellOf[i];
    minY[cell] = Math.min(minY[cell], items.y[i]);
    maxY[cell] = Math.max(maxY[cell], items.y[i]);
  }
  return { items: sorted, index: { cellSize, minX, minZ, cols, rows, start, minY, maxY } };
}

/** Levels of detail a model may have. */
export const MAX_LODS = 3;

/** Detail level for a squared distance: 0, 1, 2 or -1 (not drawn). */
export function pickLod(
  distanceSq: number,
  nearM: number,
  farM: number,
  levels: number,
  midM = (nearM + farM) / 2,
): number {
  if (distanceSq >= farM * farM) return -1;
  if (levels < 2 || distanceSq < nearM * nearM) return 0;
  if (levels < 3 || distanceSq < midM * midM) return 1;
  return 2;
}

/** Options of Scatter. */
export interface ScatterOptions {
  name: string;
  /** Edge length of the lookup cells, metres. */
  cellSize: number;
  /** Largest number of instances per model and detail level; the last entry repeats. */
  capacity: readonly number[];
  /** Whether level 0 casts shadows. */
  castShadow: boolean;
  /** Extra radius around a cell for the view test: the size of the largest item, metres. */
  marginM: number;
}

/** Per frame parameters of Scatter.update. */
export interface ScatterView {
  camera: Vector3;
  frustum: Frustum;
  /** Centre of the shadow area; items around it are kept even when out of view. */
  focus: Vector3;
  shadowRadiusM: number;
  /** Factor on all model distances, lowered to stay inside a triangle budget. */
  lodScale: number;
}

interface Pool {
  mesh: InstancedMesh;
  caster?: InstancedMesh;
  /** Rotation-independent horizontal offset folded into the sphere radius. */
  radius: number;
  centreY: number;
  matrices: Float32Array;
  colours: Float32Array;
  capacity: number;
  triangles: number;
  used: number;
  /** Sorted item at each packed GPU slot; -1 means the slot has never been written. */
  members: Int32Array;
  firstChanged: number;
  lastChanged: number;
}

/** Keep outstanding writes when more than one update runs before the renderer consumes them. */
export function markChanged(attribute: InstancedBufferAttribute, first: number, last: number): void {
  const start = first * attribute.itemSize;
  const end = (last + 1) * attribute.itemSize;
  const pending = attribute.updateRanges[0];
  if (pending) {
    const previousEnd = pending.start + pending.count;
    pending.start = Math.min(pending.start, start);
    pending.count = Math.max(previousEnd, end) - pending.start;
  } else {
    attribute.addUpdateRange(start, end - start);
  }
  attribute.needsUpdate = true;
}

/** Scene node that draws scattered items with per item level of detail. */
export class Scatter {
  /** Add this to the scene. */
  readonly object = new Group();
  private readonly items: ScatterItems;
  private readonly index: CellIndex;
  private readonly pools: (Pool | null)[] = [];
  private readonly cos: Float32Array;
  private readonly sin: Float32Array;
  private readonly sphere = new Sphere();
  private readonly lastCamera = new Vector3();
  private readonly lastFocus = new Vector3();
  private readonly lastFrustum = new Frustum();
  private lastLodScale = NaN;
  private lastShadowRadius = NaN;
  /** Triangles submitted by the last update. */
  triangles = 0;
  /** Instances submitted by the last update: nearest level, all simplified levels. */
  readonly instances: [number, number] = [0, 0];

  constructor(
    items: ScatterItems,
    private readonly models: readonly ScatterModel[],
    material: Material,
    private readonly options: ScatterOptions,
  ) {
    const sorted = sortIntoCells(items, options.cellSize);
    this.items = sorted.items;
    this.index = sorted.index;
    this.object.name = options.name;
    this.cos = new Float32Array(items.count);
    this.sin = new Float32Array(items.count);
    const perModel = new Uint32Array(models.length);
    for (let i = 0; i < items.count; i += 1) {
      this.cos[i] = Math.cos(this.items.rot[i]);
      this.sin[i] = Math.sin(this.items.rot[i]);
      perModel[this.items.model[i]] += 1;
    }
    models.forEach((model, m) => {
      for (let lod = 0; lod < MAX_LODS; lod += 1) {
        const geometry = model.lods[lod];
        const limit = options.capacity[Math.min(lod, options.capacity.length - 1)];
        const capacity = Math.min(perModel[m], limit);
        if (!geometry || capacity === 0) {
          this.pools.push(null);
          continue;
        }
        const mesh = new InstancedMesh(geometry, model.material ?? material, capacity);
        mesh.name = `${options.name}-${m}-lod${lod}`;
        // Scatter updates instance transforms only; the source triangles stay fixed.
        mesh.userData.staticCameraBounds = true;
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        const colours = new Float32Array(capacity * 3);
        mesh.instanceColor = new InstancedBufferAttribute(colours, 3);
        mesh.instanceColor.setUsage(DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.castShadow = options.castShadow && lod < (model.shadowLods ?? 1);
        let caster: InstancedMesh | undefined;
        if (mesh.castShadow && lod === 0 && model.nearShadowGeometry) {
          caster = new InstancedMesh(model.nearShadowGeometry, mesh.material, 0);
          caster.instanceMatrix = mesh.instanceMatrix;
          caster.layers.set(SUN_CASTER_LAYER);
          caster.castShadow = true;
          caster.frustumCulled = false;
          caster.matrixAutoUpdate = false;
          mesh.castShadow = false;
          mesh.add(caster);
        }
        mesh.receiveShadow = true;
        mesh.count = 0;
        mesh.visible = false;
        this.object.add(mesh);
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        const bounds = geometry.boundingSphere!;
        this.pools.push({
          mesh,
          caster,
          radius: bounds.radius + Math.hypot(bounds.center.x, bounds.center.z),
          centreY: bounds.center.y,
          matrices: mesh.instanceMatrix.array as Float32Array,
          colours,
          capacity,
          triangles: (geometry.index?.count ?? geometry.attributes.position.count) / 3,
          used: 0,
          members: new Int32Array(capacity).fill(-1),
          firstChanged: capacity,
          lastChanged: -1,
        });
      }
    });
  }

  /** Refill the instance buffers for a view. Returns the triangles submitted. */
  update(view: ScatterView): number {
    if (this.lastCamera.equals(view.camera) && this.lastFocus.equals(view.focus) &&
      this.lastLodScale === view.lodScale && this.lastShadowRadius === view.shadowRadiusM &&
      this.lastFrustum.planes.every((plane, i) => plane.equals(view.frustum.planes[i]))) {
      return this.triangles;
    }
    this.lastCamera.copy(view.camera);
    this.lastFocus.copy(view.focus);
    this.lastFrustum.copy(view.frustum);
    this.lastLodScale = view.lodScale;
    this.lastShadowRadius = view.shadowRadiusM;
    const { items, index, models, pools } = this;
    for (const pool of pools) {
      if (!pool) continue;
      pool.used = 0;
      pool.firstChanged = pool.capacity;
      pool.lastChanged = -1;
    }
    let farMax = 0;
    for (const model of models) farMax = Math.max(farMax, model.farM);
    farMax *= view.lodScale;
    const cx = view.camera.x;
    const cy = view.camera.y;
    const cz = view.camera.z;
    const fx = view.focus.x;
    const fz = view.focus.z;
    const size = index.cellSize;
    const half = size * Math.SQRT1_2;
    const c0 = Math.max(0, Math.floor((cx - farMax - index.minX) / size));
    const c1 = Math.min(index.cols - 1, Math.floor((cx + farMax - index.minX) / size));
    const r0 = Math.max(0, Math.floor((cz - farMax - index.minZ) / size));
    const r1 = Math.min(index.rows - 1, Math.floor((cz + farMax - index.minZ) / size));
    const shadowSq = view.shadowRadiusM * view.shadowRadiusM;
    for (let row = r0; row <= r1; row += 1) {
      for (let col = c0; col <= c1; col += 1) {
        const cell = row * index.cols + col;
        const from = index.start[cell];
        const to = index.start[cell + 1];
        if (from === to) continue;
        const midX = index.minX + (col + 0.5) * size;
        const midZ = index.minZ + (row + 0.5) * size;
        const midY = (index.minY[cell] + index.maxY[cell]) / 2;
        const radius =
          Math.hypot(half, (index.maxY[cell] - index.minY[cell]) / 2) + this.options.marginM;
        const reach = farMax + radius;
        const dx = midX - cx;
        const dy = midY - cy;
        const dz = midZ - cz;
        if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
        this.sphere.center.set(midX, midY + this.options.marginM * 0.5, midZ);
        let inView = true;
        let atEdge = false;
        for (const plane of view.frustum.planes) {
          const distance = plane.distanceToPoint(this.sphere.center);
          if (distance < -radius) {
            inView = false;
            break;
          }
          if (distance < radius) atEdge = true;
        }
        const nearFocus = Math.hypot(midX - fx, midZ - fz) < view.shadowRadiusM + half;
        if (!inView && !nearFocus) continue;
        for (let i = from; i < to; i += 1) {
          const ix = items.x[i] - cx;
          const iy = items.y[i] - cy;
          const iz = items.z[i] - cz;
          const distanceSq = ix * ix + iy * iy + iz * iz;
          const model = models[items.model[i]];
          const lod = pickLod(
            distanceSq,
            model.nearM * view.lodScale,
            model.farM * view.lodScale,
            model.lods.length,
            model.midM === undefined ? undefined : model.midM * view.lodScale,
          );
          if (lod < 0) continue;
          const pool = pools[items.model[i] * MAX_LODS + lod];
          if (!pool || pool.used >= pool.capacity) continue;
          let visible = inView;
          if (inView && atEdge) {
            this.sphere.center.set(items.x[i], items.y[i] + pool.centreY * items.scaleY[i], items.z[i]);
            // Keep the same extra allowance for swaying crowns as the cell test.
            this.sphere.radius = pool.radius * Math.max(Math.abs(items.scale[i]), Math.abs(items.scaleY[i]))
              + this.options.marginM;
            visible = view.frustum.intersectsSphere(this.sphere);
          }
          if (!visible) {
            const sx = items.x[i] - fx;
            const sz = items.z[i] - fz;
            if ((!pool.mesh.castShadow && !pool.caster) || sx * sx + sz * sz > shadowSq) continue;
          }
          const slot = pool.used++;
          if (pool.members[slot] === i) continue;
          pool.members[slot] = i;
          pool.firstChanged = Math.min(pool.firstChanged, slot);
          pool.lastChanged = slot;
          const o = slot * 16;
          const m = pool.matrices;
          if (items.poses) {
            items.poses[i].toArray(m, o);
          } else {
            const s = items.scale[i];
            m[o] = s * this.cos[i];
            m[o + 1] = 0;
            m[o + 2] = -s * this.sin[i];
            m[o + 3] = 0;
            m[o + 4] = 0;
            m[o + 5] = items.scaleY[i];
            m[o + 6] = 0;
            m[o + 7] = 0;
            m[o + 8] = s * this.sin[i];
            m[o + 9] = 0;
            m[o + 10] = s * this.cos[i];
            m[o + 11] = 0;
            m[o + 12] = items.x[i];
            m[o + 13] = items.y[i];
            m[o + 14] = items.z[i];
            m[o + 15] = 1;
          }
          const c = slot * 3;
          pool.colours[c] = items.tint[i * 3];
          pool.colours[c + 1] = items.tint[i * 3 + 1];
          pool.colours[c + 2] = items.tint[i * 3 + 2];
        }
      }
    }
    this.triangles = 0;
    this.instances[0] = 0;
    this.instances[1] = 0;
    pools.forEach((pool, slot) => {
      if (!pool) return;
      const mesh = pool.mesh;
      mesh.count = pool.used;
      if (pool.caster) pool.caster.count = pool.used;
      mesh.visible = pool.used > 0;
      if (pool.used === 0) return;
      if (pool.lastChanged >= 0) {
        markChanged(mesh.instanceMatrix, pool.firstChanged, pool.lastChanged);
        if (mesh.instanceColor) markChanged(mesh.instanceColor, pool.firstChanged, pool.lastChanged);
      }
      this.triangles += pool.used * pool.triangles;
      this.instances[slot % MAX_LODS === 0 ? 0 : 1] += pool.used;
    });
    return this.triangles;
  }

  /** Remove from the scene and free the instance buffers; geometries stay with their owner. */
  dispose(): void {
    for (const pool of this.pools) {
      pool?.caster?.dispose();
      pool?.mesh.dispose();
    }
    this.object.removeFromParent();
    this.object.clear();
    this.pools.length = 0;
  }
}
