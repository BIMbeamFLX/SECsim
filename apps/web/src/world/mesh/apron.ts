/**
 * Armour apron of breakwaters: a rough rubble slope from the outline of a breakwater down into
 * the water, along every outline edge that faces water, like the tetrapod slope on the seaward
 * side of the Pontinha mole. Pure geometry: strips of columns, a render mesh and spots for the
 * loose armour. Render only: nobody walks on the armour, the shore lock keeps people on the
 * crown.
 */
import { valueNoise2 } from '../../util/random';
import type { GroundSampler } from './buildings';
import {
  APRON_EDGE,
  apronFaces,
  outwardNormal,
  type PierArrays,
  type PierPlan,
  pierSurfaceHeight,
} from './piers';

/** Dimensions of the apron, metres. */
export const APRON = {
  /** Horizontal run from the outline to the foot. */
  widthM: 6.5,
  /** Height of the foot relative to the still water level. */
  footM: -2.6,
  /** Spacing of the columns along an outline edge. */
  cellM: 2.4,
  /** Rows of vertices across the slope, outline and foot included. */
  rows: 4,
  /** Random relief of the slope (largest mid-slope). */
  reliefM: 0.55,
  /** An edge gets an apron when its middle is at most this high above the water... */
  edgeMaxM: APRON_EDGE.maxM,
  /** ...and the water 2 m outside it at least this deep (apronFaces in piers.ts). */
  waterDepthM: APRON_EDGE.waterDepthM,
  /** Corners turning more than this get extra columns, radians. */
  cornerStepRad: 0.45,
} as const;

/** One column across the slope: outline point, outward direction and the surface heights. */
export interface ApronColumn {
  x: number;
  z: number;
  nx: number;
  nz: number;
  /** Height of each row, outline first. */
  heights: number[];
}

/** A run of columns along consecutive water-facing edges of one breakwater. */
export interface ApronStrip {
  planId: number;
  seaY: number;
  columns: ApronColumn[];
}

function isBreakwater(plan: PierPlan): boolean {
  return plan.kind === 'breakwater';
}

/** Row heights of a column: the breakwater's own surface at the outline, then down to the foot. */
function columnHeights(
  plan: PierPlan,
  groundAt: GroundSampler,
  x: number,
  z: number,
  nx: number,
  nz: number,
): number[] {
  const top = pierSurfaceHeight(plan, groundAt, x, z);
  const foot = plan.seaY + APRON.footM;
  const heights: number[] = [top];
  for (let row = 1; row < APRON.rows; row += 1) {
    const t = row / (APRON.rows - 1);
    const px = x + nx * APRON.widthM * t;
    const pz = z + nz * APRON.widthM * t;
    const slope = top + (Math.min(foot, top) - top) * t ** 0.9;
    const bulge = 4 * t * (1 - t);
    const relief = (valueNoise2(px * 0.55, pz * 0.55, 37) - 0.5) * 2 * APRON.reliefM * bulge;
    const y = row === APRON.rows - 1 ? slope : slope + relief;
    heights.push(Math.max(y, groundAt(px, pz) + 0.05));
  }
  return heights;
}

/**
 * Plan the aprons of all breakwaters: one strip per run of outline edges that stand at the
 * waterline with water outside them. Edges whose outside lies in another rubble outline (a
 * duplicate or a neighbour) are skipped.
 */
export function planAprons(plans: readonly PierPlan[], groundAt: GroundSampler): ApronStrip[] {
  const strips: ApronStrip[] = [];
  for (const plan of plans.filter(isBreakwater)) {
    const ring = plan.ring;
    const n = ring.length;
    const normals = ring.map((a, i) => outwardNormal(ring, a, ring[(i + 1) % n]));
    const faces = apronFaces(plan, plans, groundAt);
    if (!faces.some(Boolean)) continue;
    // Start a run after an edge without apron, so no run is cut at the ring's first vertex.
    const all = faces.every(Boolean);
    const start = all ? 0 : (faces.findIndex((face, i) => !face && faces[(i + 1) % n]) + 1) % n;
    let columns: ApronColumn[] = [];
    const flush = (): void => {
      if (columns.length >= 2) strips.push({ planId: plan.id, seaY: plan.seaY, columns });
      columns = [];
    };
    const push = (x: number, z: number, nx: number, nz: number): void => {
      columns.push({ x, z, nx, nz, heights: columnHeights(plan, groundAt, x, z, nx, nz) });
    };
    for (let k = 0; k < n; k += 1) {
      const i = (start + k) % n;
      if (!faces[i]) {
        flush();
        continue;
      }
      const a = ring[i];
      const b = ring[(i + 1) % n];
      const { nx, nz } = normals[i];
      const previous = (i - 1 + n) % n;
      if (columns.length === 0) {
        push(a[0], a[1], nx, nz);
      } else if (faces[previous]) {
        // Corner: fan the direction from the previous edge's normal to this one.
        const from = Math.atan2(normals[previous].nx, normals[previous].nz);
        const turn = Math.atan2(Math.sin(Math.atan2(nx, nz) - from),
          Math.cos(Math.atan2(nx, nz) - from));
        const steps = Math.max(1, Math.ceil(Math.abs(turn) / APRON.cornerStepRad));
        columns.pop();
        for (let s = 0; s <= steps; s += 1) {
          const angle = from + (turn * s) / steps;
          push(a[0], a[1], Math.sin(angle), Math.cos(angle));
        }
      }
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const cells = Math.max(1, Math.round(length / APRON.cellM));
      for (let c = 1; c <= cells; c += 1) {
        const t = c / cells;
        push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, nx, nz);
      }
    }
    flush();
  }
  return strips;
}

/** Point of a column at share t (0 outline, 1 foot) across the slope, with its height. */
export function apronPoint(column: ApronColumn, t: number): { x: number; y: number; z: number } {
  const span = (APRON.rows - 1) * Math.min(Math.max(t, 0), 1);
  const row = Math.min(Math.floor(span), APRON.rows - 2);
  const f = span - row;
  const y = column.heights[row] + (column.heights[row + 1] - column.heights[row]) * f;
  const along = APRON.widthM * Math.min(Math.max(t, 0), 1);
  return { x: column.x + column.nx * along, y, z: column.z + column.nz * along };
}

/** Length of a strip along its outline, metres. */
export function stripLength(strip: ApronStrip): number {
  let sum = 0;
  for (let i = 1; i < strip.columns.length; i += 1) {
    const a = strip.columns[i - 1];
    const b = strip.columns[i];
    sum += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return sum;
}

/** Render mesh of the aprons: flat-shaded rock, darker and greener below the tide line. */
export function buildApronMesh(strips: readonly ApronStrip[], tileM: number): PierArrays {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const normals: number[] = [];
  for (const strip of strips) {
    const rows = APRON.rows;
    const base = positions.length / 3;
    let along = 0;
    strip.columns.forEach((column, c) => {
      if (c > 0) {
        const prev = strip.columns[c - 1];
        along += Math.hypot(column.x - prev.x, column.z - prev.z);
      }
      for (let row = 0; row < rows; row += 1) {
        const t = row / (rows - 1);
        const x = column.x + column.nx * APRON.widthM * t;
        const z = column.z + column.nz * APRON.widthM * t;
        const y = column.heights[row];
        positions.push(x, y, z);
        uvs.push(along / tileM, (APRON.widthM * t) / tileM);
        const wet = 1 - Math.min(Math.max((y - strip.seaY - 0.3) / 1.1, 0), 1);
        const shade = (0.78 + 0.4 * valueNoise2(x * 0.9, z * 0.9, 9)) * (1 - 0.35 * wet);
        colors.push((1 - 0.3 * wet) * shade, (1 - 0.24 * wet) * shade, (1 - 0.3 * wet) * shade);
        normals.push(0, 1, 0);
      }
    });
    for (let c = 1; c < strip.columns.length; c += 1) {
      for (let row = 1; row < rows; row += 1) {
        const a = base + (c - 1) * rows + row - 1;
        const b = base + c * rows + row - 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  // Smooth normals from the triangles, then make sure each one points up.
  const n = new Float64Array(normals.length);
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3];
    const ux = positions[b] - positions[a];
    const uy = positions[b + 1] - positions[a + 1];
    const uz = positions[b + 2] - positions[a + 2];
    const wx = positions[c] - positions[a];
    const wy = positions[c + 1] - positions[a + 1];
    const wz = positions[c + 2] - positions[a + 2];
    let nx = uy * wz - uz * wy;
    let ny = uz * wx - ux * wz;
    let nz = ux * wy - uy * wx;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
      [indices[t + 1], indices[t + 2]] = [indices[t + 2], indices[t + 1]];
    }
    for (const o of [a, b, c]) {
      n[o] += nx;
      n[o + 1] += ny;
      n[o + 2] += nz;
    }
  }
  for (let o = 0; o < n.length; o += 3) {
    const length = Math.hypot(n[o], n[o + 1], n[o + 2]) || 1;
    normals[o] = n[o] / length;
    normals[o + 1] = n[o + 1] / length;
    normals[o + 2] = n[o + 2] / length;
  }
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    uvs: Float32Array.from(uvs),
    colors: Float32Array.from(colors),
    indices: Uint32Array.from(indices),
  };
}
