/** Spatial index over road centre lines: "is this road?" and "where is the nearest road?". */

/** The part of a road the index needs. */
export interface RoadLine {
  width_m: number;
  tunnel?: boolean;
  points: readonly (readonly [number, number])[];
}

/** Closest point on a road centre line. */
export interface RoadPoint {
  x: number;
  z: number;
  /** Direction of the road at the point, radians; 0 looks towards +z, PI / 2 towards +x. */
  heading: number;
  /** Half the road width, metres. */
  halfWidth: number;
  distance: number;
}

/** Lookup structure built by createRoadIndex. */
export interface RoadIndex {
  /** Whether (x, z) is within the road width plus marginM of a centre line. */
  isRoad(x: number, z: number, marginM?: number): boolean;
  /** Closest centre line point within maxRadiusM, or null. */
  nearest(x: number, z: number, maxRadiusM: number): RoadPoint | null;
}

interface Segment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfWidth: number;
}

const CELL_M = 32;

/** Build the index; tunnels are left out. */
export function createRoadIndex(roads: readonly RoadLine[]): RoadIndex {
  const cells = new Map<string, Segment[]>();
  let widest = 0;
  for (const road of roads) {
    if (road.tunnel) continue;
    const halfWidth = Math.max(road.width_m, 0) / 2;
    widest = Math.max(widest, halfWidth);
    for (let i = 0; i + 1 < road.points.length; i += 1) {
      const [ax, az] = road.points[i];
      const [bx, bz] = road.points[i + 1];
      if (![ax, az, bx, bz].every((value) => Number.isFinite(value))) continue;
      const segment: Segment = { ax, az, bx, bz, halfWidth };
      const minCol = Math.floor(Math.min(ax, bx) / CELL_M);
      const maxCol = Math.floor(Math.max(ax, bx) / CELL_M);
      const minRow = Math.floor(Math.min(az, bz) / CELL_M);
      const maxRow = Math.floor(Math.max(az, bz) / CELL_M);
      for (let row = minRow; row <= maxRow; row += 1) {
        for (let col = minCol; col <= maxCol; col += 1) {
          const key = `${col},${row}`;
          const list = cells.get(key);
          if (list) list.push(segment);
          else cells.set(key, [segment]);
        }
      }
    }
  }

  function closest(x: number, z: number, radius: number): RoadPoint | null {
    let best: RoadPoint | null = null;
    const seen = new Set<Segment>();
    const minCol = Math.floor((x - radius) / CELL_M);
    const maxCol = Math.floor((x + radius) / CELL_M);
    const minRow = Math.floor((z - radius) / CELL_M);
    const maxRow = Math.floor((z + radius) / CELL_M);
    for (let row = minRow; row <= maxRow; row += 1) {
      for (let col = minCol; col <= maxCol; col += 1) {
        for (const segment of cells.get(`${col},${row}`) ?? []) {
          if (seen.has(segment)) continue;
          seen.add(segment);
          const dx = segment.bx - segment.ax;
          const dz = segment.bz - segment.az;
          const lengthSq = dx * dx + dz * dz;
          const t =
            lengthSq > 0
              ? Math.min(Math.max(((x - segment.ax) * dx + (z - segment.az) * dz) / lengthSq, 0), 1)
              : 0;
          const px = segment.ax + dx * t;
          const pz = segment.az + dz * t;
          const distance = Math.hypot(px - x, pz - z);
          if (distance > radius || (best && distance >= best.distance)) continue;
          best = {
            x: px,
            z: pz,
            heading: Math.atan2(dx, dz),
            halfWidth: segment.halfWidth,
            distance,
          };
        }
      }
    }
    return best;
  }

  return {
    isRoad(x: number, z: number, marginM = 0): boolean {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      const reach = widest + marginM;
      const minCol = Math.floor((x - reach) / CELL_M);
      const maxCol = Math.floor((x + reach) / CELL_M);
      const minRow = Math.floor((z - reach) / CELL_M);
      const maxRow = Math.floor((z + reach) / CELL_M);
      for (let row = minRow; row <= maxRow; row += 1) {
        for (let col = minCol; col <= maxCol; col += 1) {
          for (const s of cells.get(`${col},${row}`) ?? []) {
            const dx = s.bx - s.ax;
            const dz = s.bz - s.az;
            const lengthSq = dx * dx + dz * dz;
            const t =
              lengthSq > 0
                ? Math.min(Math.max(((x - s.ax) * dx + (z - s.az) * dz) / lengthSq, 0), 1)
                : 0;
            const distance = Math.hypot(s.ax + dx * t - x, s.az + dz * t - z);
            if (distance <= s.halfWidth + marginM) return true;
          }
        }
      }
      return false;
    },
    nearest(x: number, z: number, maxRadiusM: number): RoadPoint | null {
      if (!Number.isFinite(x) || !Number.isFinite(z) || !(maxRadiusM > 0)) return null;
      return closest(x, z, maxRadiusM);
    },
  };
}
