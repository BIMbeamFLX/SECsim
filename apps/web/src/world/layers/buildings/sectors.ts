/**
 * Walls of far massing sorted by the compass direction they face, so a block of buildings
 * draws only the walls that can face the camera. A wall seen from behind is culled by the
 * graphics card anyway, but only after its vertices were processed; leaving it out of the draw
 * range changes no pixel and saves that work. Pure functions, no three.
 */

/** Compass sectors the walls are sorted into. */
export const WALL_SECTORS = 16;

/** Marks the part of the index that is always drawn: roofs and every face that is not upright. */
export const ROOF_SEGMENT = -1;

/**
 * Order of the index: the wall sectors with the roofs in between, and the first half once
 * more. Every run of neighbouring sectors (around the compass) together with the roofs is
 * then one unbroken range, so a block stays one draw call.
 */
export const SEGMENT_ORDER: readonly number[] = (() => {
  const half = WALL_SECTORS / 2;
  const first = Array.from({ length: half }, (_, k) => k);
  const second = first.map((k) => k + half);
  return [...first, ROOF_SEGMENT, ...second, ROOF_SEGMENT, ...first, ROOF_SEGMENT];
})();

/** A face counts as upright below this share of its normal pointing up or down. */
const UPRIGHT_EPS = 1e-3;
/** Cosine margin of the facing test: a wall this close to edge-on is still drawn. */
const FACING_MARGIN = 0.02;
const SECTOR_STEP = (2 * Math.PI) / WALL_SECTORS;
const FACING_ARC = Math.acos(-FACING_MARGIN);
const ALL_WALLS = (1 << WALL_SECTORS) - 1;

/** An index sorted by wall sector. */
export interface SectorIndex {
  indices: Uint32Array;
  /** Start of each segment of SEGMENT_ORDER in the index, and the end as last entry. */
  offsets: number[];
  /** Triangles of the mesh without the repeats. */
  triangles: number;
}

/** Ground rectangle of a block of buildings. */
export interface GroundRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Sector of a horizontal direction. */
export function sectorOf(nx: number, nz: number): number {
  const turn = (Math.atan2(nz, nx) / (2 * Math.PI) + 1) % 1;
  return Math.min(WALL_SECTORS - 1, Math.floor(turn * WALL_SECTORS));
}

/** Sort the triangles of a mesh by wall sector, in SEGMENT_ORDER. */
export function sectorIndex(positions: Float32Array, indices: Uint32Array): SectorIndex {
  const count = Math.floor(indices.length / 3);
  const segmentOf = new Int8Array(count);
  const sizes = new Array<number>(WALL_SECTORS + 1).fill(0);
  for (let t = 0; t < count; t += 1) {
    const a = indices[t * 3] * 3;
    const b = indices[t * 3 + 1] * 3;
    const c = indices[t * 3 + 2] * 3;
    const ux = positions[b] - positions[a];
    const uy = positions[b + 1] - positions[a + 1];
    const uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a];
    const vy = positions[c + 1] - positions[a + 1];
    const vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    const upright = length > 0 && Math.abs(ny) <= UPRIGHT_EPS * length;
    const segment = upright ? sectorOf(nx, nz) : ROOF_SEGMENT;
    segmentOf[t] = segment;
    sizes[segment === ROOF_SEGMENT ? WALL_SECTORS : segment] += 3;
  }
  const offsets: number[] = [];
  let total = 0;
  for (const segment of SEGMENT_ORDER) {
    offsets.push(total);
    total += sizes[segment === ROOF_SEGMENT ? WALL_SECTORS : segment];
  }
  offsets.push(total);
  const out = new Uint32Array(total);
  const cursors = offsets.slice(0, SEGMENT_ORDER.length);
  for (let t = 0; t < count; t += 1) {
    for (let s = 0; s < SEGMENT_ORDER.length; s += 1) {
      if (SEGMENT_ORDER[s] !== segmentOf[t]) continue;
      out[cursors[s]] = indices[t * 3];
      out[cursors[s] + 1] = indices[t * 3 + 1];
      out[cursors[s] + 2] = indices[t * 3 + 2];
      cursors[s] += 3;
    }
  }
  return { indices: out, offsets, triangles: count };
}

/**
 * Bit mask of the wall sectors that can face a camera at (x, z) somewhere inside the
 * rectangle: bit k is set if a wall of sector k standing anywhere in it shows its front.
 * Upright walls only, so the camera height does not matter.
 */
export function facingSectors(rect: GroundRect, x: number, z: number): number {
  if (x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ) return ALL_WALLS;
  let mask = 0;
  for (const px of [rect.minX, rect.maxX]) {
    for (const pz of [rect.minZ, rect.maxZ]) {
      // Every normal that can face this corner lies on one continuous arc.
      // Start on a positive turn so the sector run only needs wrapping at its upper end.
      const towards = Math.atan2(z - pz, x - px) + 2 * Math.PI;
      const first = Math.floor((towards - FACING_ARC) / SECTOR_STEP);
      const end = Math.ceil((towards + FACING_ARC) / SECTOR_STEP);
      const run = ((1 << (end - first)) - 1) << (first % WALL_SECTORS);
      mask |= (run | (run >>> WALL_SECTORS)) & ALL_WALLS;
    }
  }
  return mask;
}

/**
 * Shortest range of the index that holds the roofs and all sectors of the mask: start and
 * count for the draw range.
 */
export function sectorRange(index: SectorIndex, mask: number): { start: number; count: number } {
  let best = { start: 0, count: Infinity };
  const segments = SEGMENT_ORDER.length;
  for (let from = 0; from < segments; from += 1) {
    let seen = 0;
    let roofs = false;
    for (let to = from; to < segments; to += 1) {
      const segment = SEGMENT_ORDER[to];
      if (segment === ROOF_SEGMENT) roofs = true;
      else seen |= 1 << segment;
      if (!roofs || (seen & mask) !== mask) continue;
      const count = index.offsets[to + 1] - index.offsets[from];
      if (count < best.count) best = { start: index.offsets[from], count };
      break;
    }
  }
  return Number.isFinite(best.count) ? best : { start: 0, count: index.offsets[WALL_SECTORS + 1] };
}
