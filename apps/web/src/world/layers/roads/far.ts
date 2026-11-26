/**
 * Coarse geometry that stays visible at any distance: simple road ribbons for the far level of
 * detail, and the bridges and tunnel portals. Pure functions, grouped into large tiles.
 */
import type { Road } from '../../format';
import { buildRoadArrays, type RibbonTolerance } from '../../mesh/roads';
import type { MeshArrays } from '../../mesh/terrain';
import { buildBridge, createPierBlocker } from './bridges';
import { MeshBuilder } from './builder';
import { visibleRuns, type GroundAt, type RoadPlan } from './network';
import { pointAt } from './path';
import type { SurfaceId } from './style';
import { buildPortal } from './tunnels';

/** A footpath portal this close to a road portal uses the same bore and is not built. */
const SHARED_PORTAL_M = 14;

/** Edge length of a far tile, metres. */
export const FAR_TILE_M = 1024;

/** Geometry of one far tile. */
export interface FarTile {
  key: string;
  arrays: MeshArrays;
}

/** Sampling of the distant ribbons. */
export interface FarOptions {
  sampleSpacingM: number;
  stripWidthM: number;
  liftM: number;
  /** Straight, evenly graded stretches collapse to long quads within this tolerance. */
  straighten?: RibbonTolerance;
}

function tileKey(plan: RoadPlan): string {
  const cx = Math.floor((plan.minX + plan.maxX) / 2 / FAR_TILE_M);
  const cz = Math.floor((plan.minZ + plan.maxZ) / 2 / FAR_TILE_M);
  return `${cx},${cz}`;
}

function groupByTile(plans: readonly RoadPlan[]): Map<string, RoadPlan[]> {
  const tiles = new Map<string, RoadPlan[]>();
  for (const plan of plans) {
    const key = tileKey(plan);
    const list = tiles.get(key);
    if (list) list.push(plan);
    else tiles.set(key, [plan]);
  }
  return tiles;
}

/** Distance class of a plan's far ribbon; stairs stay as a minor band so no slope opens up. */
export function farClassOf(plan: RoadPlan): 'major' | 'minor' | null {
  if (plan.mode === 'steps') return 'minor';
  return plan.mode === 'surface' || plan.mode === 'tunnel' ? plan.style.far : null;
}

/** Simple ribbons of all ground-level roads of one distance class, one mesh per far tile. */
export function buildFarRibbons(
  plans: readonly RoadPlan[],
  distanceClass: 'major' | 'minor',
  groundAt: GroundAt,
  colours: Record<SurfaceId, readonly [number, number, number]>,
  options: FarOptions,
): FarTile[] {
  const wanted = plans.filter((p) => farClassOf(p) === distanceClass);
  const out: FarTile[] = [];
  for (const [key, members] of groupByTile(wanted)) {
    const surfaceOf = new Map<Road, SurfaceId>();
    const roads: Road[] = [];
    for (const plan of members) {
      for (const points of visibleRuns(plan)) {
        const road: Road = { ...plan.road, tunnel: false, points, width_m: plan.style.widthM };
        surfaceOf.set(road, plan.style.surface);
        roads.push(road);
      }
    }
    const arrays = buildRoadArrays(roads, groundAt, {
      ...options,
      colourOf: (road) => colours[surfaceOf.get(road) ?? 'asphalt'],
    });
    if (arrays.indices.length > 0) out.push({ key, arrays });
  }
  return out;
}

/** Bridges and tunnel portals, one mesh per far tile. */
export function buildLandmarks(plans: readonly RoadPlan[], groundAt: GroundAt): FarTile[] {
  const blocked = createPierBlocker(plans);
  const wanted = plans.filter((p) => p.mode === 'bridge' || p.mode === 'tunnel');
  const mouths: { x: number; z: number }[] = [];
  for (const plan of wanted) {
    if (!plan.style.vehicle) continue;
    for (const portal of plan.portals) mouths.push(pointAt(plan.line, plan.cum, portal.at));
  }
  const shared = (plan: RoadPlan, at: number): boolean => {
    if (plan.style.vehicle) return false;
    const p = pointAt(plan.line, plan.cum, at);
    return mouths.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < SHARED_PORTAL_M);
  };
  const out: FarTile[] = [];
  for (const [key, members] of groupByTile(wanted)) {
    const builder = new MeshBuilder();
    for (const plan of members) {
      if (plan.mode === 'bridge') {
        buildBridge(plan, groundAt, builder, blocked);
        continue;
      }
      for (const portal of plan.portals) {
        if (!shared(plan, portal.at)) buildPortal(plan, portal, groundAt, builder);
      }
    }
    if (builder.triangleCount > 0) out.push({ key, arrays: builder.toArrays() });
  }
  return out;
}
