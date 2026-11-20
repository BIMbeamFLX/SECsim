/** How a road looks: surface, width, markings, pavements and level of detail. Pure functions. */
import type { Road } from '../../format';

/** Ground surfaces in draw order: later ones lie on top of earlier ones. */
export const SURFACES = ['soil', 'concrete', 'calcada', 'cobble', 'asphalt'] as const;

/** Name of a ground surface. */
export type SurfaceId = (typeof SURFACES)[number];

/** Circle on the ground plane, metres. */
export interface Zone {
  x: number;
  z: number;
  radius: number;
}

/** Resolved appearance of one road. */
export interface RoadStyle {
  surface: SurfaceId;
  /** Width of the carriageway or path, metres. */
  widthM: number;
  /** Lanes with painted markings; 0 means no paint. */
  lanes: number;
  /** Width of the pavement on each side, metres; 0 for none. */
  sidewalkM: number;
  /** Class priority 0..3; the higher class wins where two roads of one surface overlap. */
  rank: number;
  /** Whether cars use it; only these roads interrupt the markings of others. */
  vehicle: boolean;
  /** Corner radius used to round the centre line, metres. */
  filletM: number;
  /** Visibility in the distance: major roads to the horizon, minor ones to mid range. */
  far: 'major' | 'minor' | null;
  /** Detail roads are only drawn close to the camera. */
  detail: boolean;
}

interface KindStyle {
  surface: SurfaceId;
  rank: number;
  vehicle: boolean;
  filletM: number;
  far: 'major' | 'minor' | null;
  minWidthM: number;
  maxWidthM: number;
  marked: boolean;
  sidewalkM: number;
}

function kind(
  surface: SurfaceId,
  rank: number,
  vehicle: boolean,
  filletM: number,
  far: 'major' | 'minor' | null,
  minWidthM: number,
  maxWidthM: number,
  marked = false,
  sidewalkM = 0,
): KindStyle {
  return { surface, rank, vehicle, filletM, far, minWidthM, maxWidthM, marked, sidewalkM };
}

const KINDS: Record<string, KindStyle> = {
  motorway: kind('asphalt', 3, true, 25, 'major', 6, 16, true),
  trunk: kind('asphalt', 3, true, 25, 'major', 6, 16, true),
  motorway_link: kind('asphalt', 0, true, 15, 'major', 3.5, 9, true),
  trunk_link: kind('asphalt', 0, true, 15, 'major', 3.5, 9, true),
  primary: kind('asphalt', 2, true, 9, 'major', 5.5, 14, true, 2),
  primary_link: kind('asphalt', 0, true, 7, 'major', 3.2, 8, true),
  secondary: kind('asphalt', 2, true, 9, 'major', 3.2, 14, true, 2),
  secondary_link: kind('asphalt', 0, true, 7, 'major', 3.2, 8, true),
  tertiary: kind('asphalt', 1, true, 7, 'major', 3.2, 14, true, 1.6),
  tertiary_link: kind('asphalt', 0, true, 6, 'major', 2.8, 8, true),
  residential: kind('asphalt', 1, true, 4.5, 'minor', 2.6, 10, false, 1.5),
  unclassified: kind('asphalt', 1, true, 4.5, 'minor', 2.6, 10, false, 1.5),
  living_street: kind('cobble', 0, true, 3, 'minor', 2.6, 8),
  service: kind('concrete', 0, true, 3, null, 2.4, 7),
  emergency_bay: kind('asphalt', 0, true, 3, null, 2.4, 7),
  pedestrian: kind('calcada', 0, false, 2.5, 'minor', 2.5, 9),
  footway: kind('concrete', 0, false, 1.5, null, 1.4, 4),
  cycleway: kind('asphalt', 0, false, 2, null, 1.6, 3),
  steps: kind('cobble', 0, false, 0, null, 1.2, 6),
  path: kind('soil', 0, false, 2, null, 0.9, 2),
  track: kind('soil', 0, true, 3, null, 2.2, 4),
};
const DEFAULT_KIND = kind('asphalt', 0, true, 3, null, 2.4, 8);

const SURFACE_TAGS: Record<string, SurfaceId> = {
  asphalt: 'asphalt',
  sett: 'cobble',
  cobblestone: 'cobble',
  unhewn_cobblestone: 'cobble',
  pebblestone: 'cobble',
  stone: 'cobble',
  paving_stones: 'calcada',
  'concrete;paving_stones': 'calcada',
  concrete: 'concrete',
  'concrete:plates': 'concrete',
  paved: 'concrete',
  wood: 'concrete',
  metal: 'concrete',
  dirt: 'soil',
  ground: 'soil',
  earth: 'soil',
  gravel: 'soil',
  fine_gravel: 'soil',
  compacted: 'soil',
  grass: 'soil',
  grass_paver: 'soil',
  rock: 'soil',
  stones: 'soil',
  stepping_stones: 'soil',
};

/** Width of one marked lane, metres. */
export const LANE_WIDTH_M = 3.2;

/** Whether a point lies in one of the zones. */
export function inZones(zones: readonly Zone[], x: number, z: number): boolean {
  for (const zone of zones) {
    if (Math.hypot(x - zone.x, z - zone.z) <= zone.radius) return true;
  }
  return false;
}

/** Resolve the appearance of a road; oldTown marks where footways are paved with calçada. */
export function roadStyle(road: Road, oldTown: readonly Zone[] = []): RoadStyle {
  const base = KINDS[road.kind] ?? DEFAULT_KIND;
  const widthM = Math.min(Math.max(road.width_m, base.minWidthM), base.maxWidthM);
  let surface = (road.surface && SURFACE_TAGS[road.surface]) || base.surface;
  if (!road.surface && road.kind === 'footway' && road.points.length > 0) {
    const mid = road.points[road.points.length >> 1];
    if (inZones(oldTown, mid[0], mid[1])) surface = 'calcada';
  }
  const marked = base.marked && surface === 'asphalt';
  const lanes = marked ? Math.max(1, Math.round(widthM / LANE_WIDTH_M)) : 0;
  const hasSidewalk = base.sidewalkM > 0 && widthM >= 5 && !road.bridge && !road.tunnel;
  return {
    surface,
    widthM,
    lanes,
    sidewalkM: hasSidewalk ? base.sidewalkM : 0,
    rank: base.rank,
    vehicle: base.vehicle,
    filletM: Math.max(base.filletM, base.filletM > 0 ? widthM * 0.75 : 0),
    far: base.far && widthM >= 4 ? base.far : null,
    detail: !base.vehicle && road.kind !== 'pedestrian' ? true : widthM < 3 && base.far === null,
  };
}
