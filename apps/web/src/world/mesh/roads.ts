import type { Road, Vec2 } from '../format';
import type { GroundSampler } from './buildings';
import type { MeshArrays } from './terrain';

/** Options for draping road ribbons onto the terrain. */
export interface RoadMeshOptions {
  /** Maximum spacing between cross-sections, metres. */
  sampleSpacingM: number;
  /** Maximum width of one strip across the ribbon, metres. */
  stripWidthM: number;
  /** Lift above the ground, metres. */
  liftM: number;
  /** Colour (linear RGB) per road; defaults to a colour by highway class. */
  colourOf?: (road: Road) => readonly [number, number, number];
  /**
   * Drop cross-sections on straight, evenly graded stretches: a run collapses to its ends
   * while every dropped one stays within these bounds of the chord. Off by default.
   */
  straighten?: RibbonTolerance;
}

/** How far a dropped cross-section may lie off the chord of its run. */
export interface RibbonTolerance {
  /** Sideways, metres. */
  planM: number;
  /** The chord may pass this far over the dropped vertex, metres. */
  overM: number;
  /** The chord may pass this far under it, metres; keep it below the lift. */
  underM: number;
  /** Longest run of cross-sections one quad may span. */
  maxRun: number;
}

/**
 * Cross-sections a ribbon keeps: greedy runs whose dropped rows lie within the tolerance of
 * the chord between the kept ends, in plan (centre line) and in height (every vertex of the
 * row). rows holds perRow vertices of 3 floats per cross-section.
 */
export function keptCrossSections(
  line: readonly Vec2[],
  rows: readonly number[],
  perRow: number,
  tolerance: RibbonTolerance,
): number[] {
  const count = line.length;
  const fits = (k: number, j: number): boolean => {
    const dx = line[j][0] - line[k][0];
    const dz = line[j][1] - line[k][1];
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) return false;
    for (let m = k + 1; m < j; m += 1) {
      const ox = line[m][0] - line[k][0];
      const oz = line[m][1] - line[k][1];
      if (Math.abs(ox * dz - oz * dx) / length > tolerance.planM) return false;
      const t = (ox * dx + oz * dz) / (length * length);
      if (t <= 0 || t >= 1) return false;
      for (let v = 0; v < perRow; v += 1) {
        const yk = rows[(k * perRow + v) * 3 + 1];
        const yj = rows[(j * perRow + v) * 3 + 1];
        const above = yk + t * (yj - yk) - rows[(m * perRow + v) * 3 + 1];
        if (above > tolerance.overM || above < -tolerance.underM) return false;
      }
    }
    return true;
  };
  const kept = [0];
  let k = 0;
  while (k < count - 1) {
    let j = k + 1;
    while (j + 1 < count && j + 1 - k <= tolerance.maxRun && fits(k, j + 1)) j += 1;
    kept.push(j);
    k = j;
  }
  return kept;
}

type Rgb = readonly [number, number, number];

const ASPHALT: Rgb = [0.045, 0.045, 0.05];
const PAVING: Rgb = [0.45, 0.43, 0.39];
const FOOTPATH: Rgb = [0.3, 0.27, 0.22];
const TRACK: Rgb = [0.2, 0.15, 0.1];

/** Draw order and colour (linear RGB) per OSM highway value; higher rank lies on top. */
const ROAD_STYLE: Record<string, { rank: number; colour: Rgb }> = {
  motorway: { rank: 6, colour: ASPHALT },
  trunk: { rank: 6, colour: ASPHALT },
  primary: { rank: 5, colour: ASPHALT },
  secondary: { rank: 4, colour: ASPHALT },
  tertiary: { rank: 4, colour: ASPHALT },
  residential: { rank: 3, colour: ASPHALT },
  unclassified: { rank: 3, colour: ASPHALT },
  service: { rank: 2, colour: ASPHALT },
  living_street: { rank: 2, colour: PAVING },
  pedestrian: { rank: 2, colour: PAVING },
  footway: { rank: 1, colour: FOOTPATH },
  steps: { rank: 1, colour: PAVING },
  cycleway: { rank: 1, colour: FOOTPATH },
  path: { rank: 0, colour: TRACK },
  track: { rank: 0, colour: TRACK },
};
const DEFAULT_STYLE = { rank: 2, colour: ASPHALT };

/** Insert points so that no segment is longer than spacing. */
export function resampleLine(points: readonly Vec2[], spacing: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 1e-6) continue;
    const steps = Math.max(1, Math.ceil(length / spacing));
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      out.push([ax + (bx - ax) * t, az + (bz - az) * t]);
    }
  }
  const last = points[points.length - 1];
  if (out.length > 0 && last) out.push([last[0], last[1]]);
  return out;
}

/**
 * Build one merged ribbon mesh for all roads, sampled onto the ground. Tunnels are skipped.
 * The ribbons only touch the terrain at their vertices; the roads layer uses this for the
 * distant level of detail and cuts the close-up surfaces exactly (layers/roads/surface.ts).
 */
export function buildRoadArrays(
  roads: readonly Road[],
  groundAt: GroundSampler,
  options: RoadMeshOptions,
): MeshArrays {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (const road of roads) {
    if (road.tunnel || !(road.width_m > 0)) continue;
    const line = resampleLine(road.points, options.sampleSpacingM);
    if (line.length < 2) continue;
    const style = ROAD_STYLE[road.kind] ?? DEFAULT_STYLE;
    const colour = options.colourOf?.(road) ?? style.colour;
    const lift = options.liftM + style.rank * 0.012;
    const half = road.width_m / 2;
    const strips = Math.max(1, Math.ceil(road.width_m / options.stripWidthM));
    const perRow = strips + 1;
    const base = positions.length / 3;
    const rows: number[] = [];
    const rowNormals: number[] = [];

    for (let i = 0; i < line.length; i += 1) {
      const prev = line[Math.max(i - 1, 0)];
      const next = line[Math.min(i + 1, line.length - 1)];
      const length = Math.hypot(next[0] - prev[0], next[1] - prev[1]) || 1;
      const tx = (next[0] - prev[0]) / length;
      const tz = (next[1] - prev[1]) / length;
      const leftY = groundAt(line[i][0] - tz * half, line[i][1] + tx * half);
      const rightY = groundAt(line[i][0] + tz * half, line[i][1] - tx * half);
      const along = (groundAt(next[0], next[1]) - groundAt(prev[0], prev[1])) / length;
      const across = (rightY - leftY) / road.width_m;
      const nx = -along * tx - across * tz;
      const nz = -along * tz + across * tx;
      const nLength = Math.hypot(nx, 1, nz);
      for (let j = 0; j < perRow; j += 1) {
        const offset = half - (j / strips) * road.width_m;
        const x = line[i][0] - tz * offset;
        const z = line[i][1] + tx * offset;
        rows.push(x, groundAt(x, z) + lift, z);
        rowNormals.push(nx / nLength, 1 / nLength, nz / nLength);
      }
    }
    const kept = options.straighten
      ? keptCrossSections(line, rows, perRow, options.straighten)
      : line.map((_, i) => i);
    for (const row of kept) {
      for (let v = row * perRow * 3; v < (row + 1) * perRow * 3; v += 3) {
        positions.push(rows[v], rows[v + 1], rows[v + 2]);
        normals.push(rowNormals[v], rowNormals[v + 1], rowNormals[v + 2]);
        colors.push(colour[0], colour[1], colour[2]);
      }
    }
    for (let i = 0; i < kept.length - 1; i += 1) {
      for (let j = 0; j < strips; j += 1) {
        const l0 = base + i * perRow + j;
        const r0 = l0 + 1;
        const l1 = l0 + perRow;
        const r1 = l1 + 1;
        indices.push(l0, l1, r0, r0, l1, r1);
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
  };
}
