/**
 * Rasters that answer "what is here?" for scattering: roads, paths and buildings at 2 m,
 * mapped areas (parks, pitches, orchards) at 4 m and the nearest road at 8 m. Pure, no three.
 */
import type { Building, FeatureArea, Road, Vec2, WorldData } from '../../format';
import { HOP } from '../../../vehicles/roofHop';

/** Bit flags of the occupancy raster. */
export const Occ = {
  /** Carriageway of a road for vehicles. */
  Road: 1,
  /** Footway, steps, path or pedestrian street. */
  Path: 2,
  Building: 4,
} as const;

/** Classes of the area raster. */
export const Zone = {
  None: 0,
  Park: 1,
  Flowerbed: 2,
  /** Pitches, plazas, construction sites, harbour: nothing grows here. */
  Bare: 3,
  Orchard: 4,
  Vineyard: 5,
  Forest: 6,
  Scrub: 7,
  Grass: 8,
  Cemetery: 9,
  /** Mapped outdoor seating of a cafe or restaurant. */
  Seating: 10,
} as const;

const ZONE_OF_KIND: Record<string, number> = {
  park: Zone.Park,
  garden: Zone.Park,
  recreation_ground: Zone.Park,
  flowerbed: Zone.Flowerbed,
  pitch: Zone.Bare,
  stadium: Zone.Bare,
  track: Zone.Bare,
  bleachers: Zone.Bare,
  construction: Zone.Bare,
  harbour: Zone.Bare,
  marina: Zone.Bare,
  beach_resort: Zone.Bare,
  pedestrian: Zone.Bare,
  footway: Zone.Bare,
  shingle: Zone.Bare,
  rock: Zone.Bare,
  bare_rock: Zone.Bare,
  landfill: Zone.Bare,
  playground: Zone.Bare,
  greenhouse_horticulture: Zone.Bare,
  orchard: Zone.Orchard,
  farmland: Zone.Orchard,
  allotments: Zone.Orchard,
  plant_nursery: Zone.Orchard,
  vineyard: Zone.Vineyard,
  forest: Zone.Forest,
  wood: Zone.Forest,
  scrub: Zone.Scrub,
  heath: Zone.Scrub,
  grass: Zone.Grass,
  grassland: Zone.Grass,
  greenfield: Zone.Grass,
  golf_course: Zone.Grass,
  cemetery: Zone.Cemetery,
  outdoor_seating: Zone.Seating,
};

/** Later entries overwrite earlier ones where areas overlap. */
const ZONE_ORDER: readonly number[] = [
  Zone.Grass,
  Zone.Scrub,
  Zone.Forest,
  Zone.Orchard,
  Zone.Vineyard,
  Zone.Cemetery,
  Zone.Park,
  Zone.Flowerbed,
  Zone.Bare,
  Zone.Seating,
];

const VEHICLE_KINDS = new Set([
  'trunk',
  'trunk_link',
  'primary',
  'primary_link',
  'secondary',
  'secondary_link',
  'tertiary',
  'tertiary_link',
  'residential',
  'living_street',
  'unclassified',
  'service',
  'emergency_bay',
]);

/** Whether an OSM highway value carries vehicles. */
export function isVehicleRoad(kind: string): boolean {
  return VEHICLE_KINDS.has(kind);
}

/** Byte raster over the world rectangle; cell (0, 0) is the north-west corner. */
export class Raster {
  readonly cols: number;
  readonly rows: number;
  readonly data: Uint8Array;

  constructor(
    readonly minX: number,
    readonly minZ: number,
    sizeX: number,
    sizeZ: number,
    readonly cell: number,
  ) {
    this.cols = Math.max(1, Math.ceil(sizeX / cell));
    this.rows = Math.max(1, Math.ceil(sizeZ / cell));
    this.data = new Uint8Array(this.cols * this.rows);
  }

  /** Value of the cell containing (x, z); 0 outside the raster. */
  at(x: number, z: number): number {
    const col = Math.floor((x - this.minX) / this.cell);
    const row = Math.floor((z - this.minZ) / this.cell);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return 0;
    return this.data[row * this.cols + col];
  }

  /** OR (or overwrite) value into all cells whose centre is within radius of (x, z). */
  stamp(x: number, z: number, radius: number, value: number, overwrite = false): void {
    const c0 = Math.max(0, Math.floor((x - radius - this.minX) / this.cell));
    const c1 = Math.min(this.cols - 1, Math.floor((x + radius - this.minX) / this.cell));
    const r0 = Math.max(0, Math.floor((z - radius - this.minZ) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.floor((z + radius - this.minZ) / this.cell));
    const reach = radius + this.cell * 0.5;
    for (let row = r0; row <= r1; row += 1) {
      const dz = this.minZ + (row + 0.5) * this.cell - z;
      for (let col = c0; col <= c1; col += 1) {
        const dx = this.minX + (col + 0.5) * this.cell - x;
        if (dx * dx + dz * dz > reach * reach) continue;
        const i = row * this.cols + col;
        this.data[i] = overwrite ? value : this.data[i] | value;
      }
    }
  }

  /** Scanline fill of a polygon: OR (or overwrite) value into cells whose centre is inside. */
  fill(ring: readonly Vec2[], value: number, overwrite = false): void {
    if (ring.length < 3) return;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [, z] of ring) {
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const r0 = Math.max(0, Math.floor((minZ - this.minZ) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.floor((maxZ - this.minZ) / this.cell));
    const crossings: number[] = [];
    for (let row = r0; row <= r1; row += 1) {
      const z = this.minZ + (row + 0.5) * this.cell;
      crossings.length = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
        const [xi, zi] = ring[i];
        const [xj, zj] = ring[j];
        if (zi > z !== zj > z) crossings.push(xi + ((z - zi) / (zj - zi)) * (xj - xi));
      }
      crossings.sort((a, b) => a - b);
      for (let k = 0; k + 1 < crossings.length; k += 2) {
        const c0 = Math.max(0, Math.ceil((crossings[k] - this.minX) / this.cell - 0.5));
        const c1 = Math.min(
          this.cols - 1,
          Math.floor((crossings[k + 1] - this.minX) / this.cell - 0.5),
        );
        for (let col = c0; col <= c1; col += 1) {
          const i = row * this.cols + col;
          this.data[i] = overwrite ? value : this.data[i] | value;
        }
      }
    }
  }
}

/** Nearest wall seen from a point: unit vector away from it and the distance, metres. */
export interface WallHit {
  x: number;
  z: number;
  distance: number;
}

/** Everything the scatter code needs to know about what occupies the ground. */
export interface Occupancy {
  /** Occ flags at 2 m. */
  ground: Raster;
  /** Zone class at 4 m. */
  zones: Raster;
  /** Occ flags at (x, z). */
  at(x: number, z: number): number;
  /** Zone class at (x, z). */
  zoneAt(x: number, z: number): number;
  /** True if any cell within radius of (x, z) carries one of the mask bits. */
  blocked(x: number, z: number, mask: number, radius: number): boolean;
  /** Index into the road list of a vehicle or pedestrian road within about 10 m, else -1. */
  roadNear(x: number, z: number): number;
  /** Unit vector pointing away from a building within reach of (x, z), null if none. */
  wallNormal(x: number, z: number, reach: number): WallHit | null;
}

/** Input of buildOccupancy: the world rectangle and what stands on it. */
export interface OccupancyInput {
  sizeX: number;
  sizeZ: number;
  roads: readonly Road[];
  buildings: readonly Building[];
  areas: readonly FeatureArea[];
}

/** Unit directions of a probe circle with n samples (cos, sin interleaved), cached. */
const CIRCLES = new Map<number, Float64Array>();

/** Directions at angles i / n of a full turn, i = 0 .. n - 1: x at 2i, z at 2i + 1. */
export function circleDirections(n: number): Float64Array {
  let directions = CIRCLES.get(n);
  if (!directions) {
    directions = new Float64Array(n * 2);
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      directions[i * 2] = Math.cos(a);
      directions[i * 2 + 1] = Math.sin(a);
    }
    CIRCLES.set(n, directions);
  }
  return directions;
}

/** Rasterise roads, buildings and mapped areas of a world rectangle centred on the origin. */
export function buildOccupancy(input: OccupancyInput): Occupancy {
  const minX = -input.sizeX / 2;
  const minZ = -input.sizeZ / 2;
  const ground = new Raster(minX, minZ, input.sizeX, input.sizeZ, 2);
  const zones = new Raster(minX, minZ, input.sizeX, input.sizeZ, 4);
  const roadCell = 8;
  const roadCols = Math.max(1, Math.ceil(input.sizeX / roadCell));
  const roadRows = Math.max(1, Math.ceil(input.sizeZ / roadCell));
  const roadIds = new Int32Array(roadCols * roadRows).fill(-1);

  input.roads.forEach((road, index) => {
    if (road.tunnel) return;
    const vehicle = isVehicleRoad(road.kind);
    const flag = vehicle ? Occ.Road : Occ.Path;
    const radius = Math.max(road.width_m, 1) / 2 + 0.4;
    const named = vehicle || road.kind === 'pedestrian';
    for (let i = 0; i + 1 < road.points.length; i += 1) {
      const [x0, z0] = road.points[i];
      const [x1, z1] = road.points[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0)));
      for (let s = 0; s <= steps; s += 1) {
        const x = x0 + ((x1 - x0) * s) / steps;
        const z = z0 + ((z1 - z0) * s) / steps;
        ground.stamp(x, z, radius, flag);
        if (!named || s % 4 !== 0) continue;
        const c0 = Math.max(0, Math.floor((x - 10 - minX) / roadCell));
        const c1 = Math.min(roadCols - 1, Math.floor((x + 10 - minX) / roadCell));
        const r0 = Math.max(0, Math.floor((z - 10 - minZ) / roadCell));
        const r1 = Math.min(roadRows - 1, Math.floor((z + 10 - minZ) / roadCell));
        for (let row = r0; row <= r1; row += 1) {
          for (let col = c0; col <= c1; col += 1) {
            const cell = row * roadCols + col;
            if (roadIds[cell] < 0) roadIds[cell] = index;
          }
        }
      }
    }
  });

  for (const building of input.buildings) {
    // Keep tufts and street dressing out of the launch deck beside the Beco da Levada.
    if (building.id === HOP.house) {
      for (let x = HOP.lipX; x <= HOP.entryX; x++) ground.stamp(x, HOP.z, HOP.halfWidthM, Occ.Path);
    }
    ground.fill(building.ring, Occ.Building);
    for (let i = 0; i < building.ring.length; i += 1) {
      const [x0, z0] = building.ring[i];
      const [x1, z1] = building.ring[(i + 1) % building.ring.length];
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5));
      for (let s = 0; s <= steps; s += 1) {
        ground.stamp(x0 + ((x1 - x0) * s) / steps, z0 + ((z1 - z0) * s) / steps, 0, Occ.Building);
      }
    }
  }

  for (const zone of ZONE_ORDER) {
    for (const area of input.areas) {
      if (ZONE_OF_KIND[area.kind] === zone) zones.fill(area.ring, zone, true);
    }
  }

  function blocked(x: number, z: number, mask: number, radius: number): boolean {
    if (ground.at(x, z) & mask) return true;
    if (radius <= 0) return false;
    const rings = Math.max(1, Math.ceil(radius / ground.cell));
    for (let ring = 1; ring <= rings; ring += 1) {
      const r = (radius * ring) / rings;
      const samples = 6 + ring * 2;
      const directions = circleDirections(samples);
      for (let i = 0; i < samples; i += 1) {
        if (ground.at(x + directions[i * 2] * r, z + directions[i * 2 + 1] * r) & mask) {
          return true;
        }
      }
    }
    return false;
  }

  return {
    ground,
    zones,
    at: (x, z) => ground.at(x, z),
    zoneAt: (x, z) => zones.at(x, z),
    blocked,
    roadNear(x, z) {
      const col = Math.floor((x - minX) / roadCell);
      const row = Math.floor((z - minZ) / roadCell);
      if (col < 0 || row < 0 || col >= roadCols || row >= roadRows) return -1;
      return roadIds[row * roadCols + col];
    },
    wallNormal(x, z, reach) {
      let best: WallHit | null = null;
      const directions = circleDirections(12);
      for (let i = 0; i < 12; i += 1) {
        const dx = directions[i * 2];
        const dz = directions[i * 2 + 1];
        for (let d = 1; d <= reach; d += 1) {
          if (!(ground.at(x + dx * d, z + dz * d) & Occ.Building)) continue;
          if (!best || d < best.distance) best = { x: -dx, z: -dz, distance: d };
          break;
        }
      }
      return best;
    },
  };
}

const CACHE = new WeakMap<WorldData, Occupancy>();

/** Occupancy of a loaded world, built once and shared between layers. */
export function occupancyOf(data: WorldData): Occupancy {
  let occupancy = CACHE.get(data);
  if (!occupancy) {
    occupancy = buildOccupancy({
      sizeX: data.meta.size_m.x,
      sizeZ: data.meta.size_m.z,
      roads: data.roads,
      buildings: data.buildings,
      areas: [...data.features.areas, ...data.features.piers.flatMap(pier =>
        pier.ring ? [{ kind: 'harbour', ring: pier.ring }] : [])],
    });
    CACHE.set(data, occupancy);
  }
  return occupancy;
}
