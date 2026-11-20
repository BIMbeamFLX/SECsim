/**
 * Apron: a strip around the bay that starts exactly on the edge vertices of the detailed
 * terrain and widens outwards onto the coarse backdrop. It closes the seam between an 8 m and
 * an 80 m raster; the backdrop mesh dips below it (see surface.ts).
 */
import type { BackdropGrid } from './format';
import { blendedHeight, type Bay } from './surface';

/** Rings of the apron: distance from the bay edge and vertex spacing along it, metres. */
export const APRON_RINGS = [
  { distanceM: 24, spacingM: 16 },
  { distanceM: 80, spacingM: 32 },
  { distanceM: 200, spacingM: 64 },
  { distanceM: 330, spacingM: 64 },
] as const;
/** The outermost ring ends this far below the backdrop surface, metres. */
const OUTER_SINK_M = 12;
/** Nominal length of a corner in the ring parameter, metres. */
const CORNER_U = 200;
const CORNER_STEPS = 3;

/** Plain arrays of the apron mesh. */
export interface ApronMesh {
  positions: Float32Array;
  indices: Uint32Array;
}

interface RingVertex {
  /** Position along the perimeter shared by all rings. */
  u: number;
  x: number;
  y: number;
  z: number;
}

/** Evenly spaced values from start to end, without the end. */
function spaced(start: number, end: number, spacing: number): number[] {
  const steps = Math.max(1, Math.round(Math.abs(end - start) / spacing));
  return Array.from({ length: steps }, (_, i) => start + ((end - start) * i) / steps);
}

/**
 * One closed ring. Sides run north (west to east), east, south, west; each is followed by its
 * corner, where the vertices fan around the corner point. along gives the coordinates along
 * the two axes (x for north and south, z for east and west), ascending, without duplicates.
 */
function buildRing(
  bay: Bay,
  distance: number,
  alongX: readonly number[],
  alongZ: readonly number[],
  cornerSteps: number,
  heightOf: (x: number, z: number, anchorX: number, anchorZ: number) => number,
): RingVertex[] {
  const { halfX, halfZ } = bay;
  const sides = [
    { axis: alongX, fixed: -halfZ, horizontal: true, nx: 0, nz: -1 },
    { axis: alongZ, fixed: halfX, horizontal: false, nx: 1, nz: 0 },
    { axis: [...alongX].reverse(), fixed: halfZ, horizontal: true, nx: 0, nz: 1 },
    { axis: [...alongZ].reverse(), fixed: -halfX, horizontal: false, nx: -1, nz: 0 },
  ];
  const ring: RingVertex[] = [];
  let offset = 0;
  sides.forEach((side, k) => {
    const first = side.axis[0];
    const last = side.axis[side.axis.length - 1];
    for (const value of side.axis.slice(0, -1)) {
      const ax = side.horizontal ? value : side.fixed;
      const az = side.horizontal ? side.fixed : value;
      const x = ax + side.nx * distance;
      const z = az + side.nz * distance;
      ring.push({ u: offset + Math.abs(value - first), x, y: heightOf(x, z, ax, az), z });
    }
    offset += Math.abs(last - first);
    const next = sides[(k + 1) % 4];
    const cx = side.horizontal ? last : side.fixed;
    const cz = side.horizontal ? side.fixed : last;
    for (let i = 0; i < cornerSteps; i += 1) {
      const angle = (i / cornerSteps) * (Math.PI / 2);
      const nx = side.nx * Math.cos(angle) + next.nx * Math.sin(angle);
      const nz = side.nz * Math.cos(angle) + next.nz * Math.sin(angle);
      const x = cx + nx * distance;
      const z = cz + nz * distance;
      ring.push({ u: offset + (CORNER_U * i) / cornerSteps, x, y: heightOf(x, z, cx, cz), z });
    }
    offset += CORNER_U;
  });
  return ring;
}

/**
 * Build the apron. edgeX and edgeZ are the coordinates of the detailed terrain's vertices
 * along its north/south and west/east edges, ascending and including both corners.
 */
export function buildApron(
  grid: BackdropGrid,
  bay: Bay,
  edgeX: readonly number[],
  edgeZ: readonly number[],
): ApronMesh {
  const rings: RingVertex[][] = [
    buildRing(bay, 0, edgeX, edgeZ, 1, (_x, _z, ax, az) => bay.heightAt(ax, az)),
  ];
  APRON_RINGS.forEach((spec, index) => {
    const sink = index === APRON_RINGS.length - 1 ? OUTER_SINK_M : 0;
    const alongX = [...spaced(-bay.halfX, bay.halfX, spec.spacingM), bay.halfX];
    const alongZ = [...spaced(-bay.halfZ, bay.halfZ, spec.spacingM), bay.halfZ];
    rings.push(
      buildRing(bay, spec.distanceM, alongX, alongZ, CORNER_STEPS, (x, z) => {
        return blendedHeight(grid, bay, x, z) - sink;
      }),
    );
  });

  const positions: number[] = [];
  const starts: number[] = [];
  for (const ring of rings) {
    starts.push(positions.length / 3);
    for (const v of ring) positions.push(v.x, v.y, v.z);
  }
  const total = rings[0][rings[0].length - 1].u + CORNER_U;
  const underwater = grid.seaLevel - 0.5;
  const indices: number[] = [];
  const emit = (a: number, b: number, c: number): void => {
    const ay = positions[a * 3 + 1];
    const by = positions[b * 3 + 1];
    const cy = positions[c * 3 + 1];
    if (ay < underwater && by < underwater && cy < underwater) return;
    const abx = positions[b * 3] - positions[a * 3];
    const abz = positions[b * 3 + 2] - positions[a * 3 + 2];
    const acx = positions[c * 3] - positions[a * 3];
    const acz = positions[c * 3 + 2] - positions[a * 3 + 2];
    const up = abz * acx - abx * acz;
    if (Math.abs(up) < 1e-6) return;
    if (up > 0) indices.push(a, b, c);
    else indices.push(a, c, b);
  };
  for (let r = 0; r < rings.length - 1; r += 1) {
    const inner = rings[r];
    const outer = rings[r + 1];
    const uOf = (ring: RingVertex[], i: number): number => (i < ring.length ? ring[i].u : total);
    const at = (ring: RingVertex[], start: number, i: number): number => start + (i % ring.length);
    let i = 0;
    let j = 0;
    while (i < inner.length || j < outer.length) {
      const a = at(inner, starts[r], i);
      const b = at(outer, starts[r + 1], j);
      const advanceInner =
        j >= outer.length || (i < inner.length && uOf(inner, i + 1) <= uOf(outer, j + 1));
      if (advanceInner) {
        emit(a, b, at(inner, starts[r], i + 1));
        i += 1;
      } else {
        emit(a, b, at(outer, starts[r + 1], j + 1));
        j += 1;
      }
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}
