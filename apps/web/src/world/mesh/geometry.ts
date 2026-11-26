import { BufferAttribute, BufferGeometry } from 'three';
import type { MeshArrays } from './terrain';

/** Wrap plain mesh arrays into an indexed BufferGeometry with vertex colours. */
export function geometryFromArrays(arrays: MeshArrays): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(arrays.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(arrays.normals, 3));
  geometry.setAttribute('color', new BufferAttribute(arrays.colors, 3));
  geometry.setIndex(new BufferAttribute(arrays.indices, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

/** An index list sorted into compass sectors around the origin and stored twice in a row. */
export interface RingIndex {
  /** The triangles sector by sector, then all of them once more. */
  indices: Uint32Array;
  /** Start of each sector in both copies, and the end: 2 * sectors + 1 entries. */
  offsets: number[];
  /** Bounds of each sector: min x, y, z and max x, y, z; null for an empty sector. */
  boxes: (readonly [number, number, number, number, number, number] | null)[];
}

/**
 * Sort the triangles of a large static mesh by the compass direction of their centre seen
 * from the origin. Any run of neighbouring sectors, also across north, is then one unbroken
 * range of the doubled index: the mesh can leave out what is out of view and stay one draw
 * call (ringRange).
 */
export function ringIndex(
  positions: Float32Array,
  indices: Uint32Array,
  sectors: number,
): RingIndex {
  const count = Math.floor(indices.length / 3);
  const sectorOf = new Uint16Array(count);
  const sizes = new Array<number>(sectors).fill(0);
  const bounds = Array.from({ length: sectors }, () => [
    Infinity,
    Infinity,
    Infinity,
    -Infinity,
    -Infinity,
    -Infinity,
  ]);
  for (let t = 0; t < count; t += 1) {
    let x = 0;
    let z = 0;
    for (let k = 0; k < 3; k += 1) {
      x += positions[indices[t * 3 + k] * 3];
      z += positions[indices[t * 3 + k] * 3 + 2];
    }
    const turn = (Math.atan2(z, x) / (2 * Math.PI) + 1) % 1;
    const sector = Math.min(sectors - 1, Math.floor(turn * sectors));
    sectorOf[t] = sector;
    sizes[sector] += 3;
    const box = bounds[sector];
    for (let k = 0; k < 3; k += 1) {
      const v = indices[t * 3 + k] * 3;
      for (let axis = 0; axis < 3; axis += 1) {
        box[axis] = Math.min(box[axis], positions[v + axis]);
        box[axis + 3] = Math.max(box[axis + 3], positions[v + axis]);
      }
    }
  }
  const offsets: number[] = [];
  let total = 0;
  for (let copy = 0; copy < 2; copy += 1) {
    for (let sector = 0; sector < sectors; sector += 1) {
      offsets.push(total);
      total += sizes[sector];
    }
  }
  offsets.push(total);
  const out = new Uint32Array(total);
  const cursors = offsets.slice(0, sectors);
  const half = total / 2;
  for (let t = 0; t < count; t += 1) {
    const at = cursors[sectorOf[t]];
    for (let k = 0; k < 3; k += 1) {
      out[at + k] = indices[t * 3 + k];
      out[at + k + half] = indices[t * 3 + k];
    }
    cursors[sectorOf[t]] += 3;
  }
  return {
    indices: out,
    offsets,
    boxes: bounds.map((box, sector) =>
      sizes[sector] > 0 ? (box as [number, number, number, number, number, number]) : null,
    ),
  };
}

/**
 * The shortest range of a ring index that holds every visible sector: everything except the
 * longest run of sectors out of view. Null if no sector is visible.
 */
export function ringRange(
  offsets: readonly number[],
  visible: readonly boolean[],
): { start: number; count: number } | null {
  const sectors = visible.length;
  if (!visible.some((value) => value)) return null;
  let bestStart = 0;
  let bestLength = 0;
  for (let from = 0; from < sectors; from += 1) {
    if (visible[from] || !visible[(from + sectors - 1) % sectors]) continue;
    let length = 0;
    while (length < sectors && !visible[(from + length) % sectors]) length += 1;
    if (length > bestLength) {
      bestLength = length;
      bestStart = from;
    }
  }
  if (bestLength === 0) return { start: 0, count: offsets[sectors] };
  const first = (bestStart + bestLength) % sectors;
  const last = first + (sectors - bestLength);
  return { start: offsets[first], count: offsets[last] - offsets[first] };
}
