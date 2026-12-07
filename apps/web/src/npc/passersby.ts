import type { Scene } from 'three';
import type { Quality } from '../config';
import { type CharacterAvatar, createCharacterAvatar } from '../player/avatar';
import type { Road } from '../world/format';
import { CAST, type CastId } from './cast';

/**
 * Passers-by: a few Funchal locals walking to and fro on pedestrian streets (the promenade,
 * the Old Town by the market, the streets by the cathedral). Pure scenery: no collider, no
 * name tag, no talk. The number of figures follows the quality tier; ?passersby=0 turns the
 * layer off.
 */

/** A street the figures walk, by OSM way id; ways missing from the world data are skipped. */
export interface PasserRoute {
  id: string;
  /** OSM way id as in roads.json, e.g. "w117194818". */
  way: string;
}

/** One walking figure. */
export interface PasserDef {
  cast: CastId;
  route: string;
  speedMps: number;
  /** Start distance along the route as a share of its length, 0 to 1. */
  start: number;
  /** Sideways offset from the route, metres; positive keeps to the right of the way walked. */
  offsetM: number;
}

/** A passer-by for the debug API. */
export interface PasserInfo {
  cast: string;
  route: string;
  x: number;
  y: number;
  z: number;
  /** Dominant clip: idle, walk or run; "none" until loaded. */
  clip: string;
  rate: number;
  loaded: boolean;
  visible: boolean;
}

/** Point on a route: local metres and walking direction (0 looks towards +z). */
export interface RoutePose {
  x: number;
  z: number;
  heading: number;
}

type Point = readonly [number, number];

/** Tunables of the layer. */
export const PASSERSBY = {
  /** Figures per quality tier: the first n of PASSERS walk. */
  count: { low: 4, medium: 8, high: 12 } satisfies Record<Quality, number>,
  /** Route parts shorter than this after cutting out blocked ground are dropped, metres. */
  minRouteM: 20,
  /** Spacing of the walkability check along a route, metres. */
  checkStepM: 1,
} as const;

/** Pedestrian streets near the promenade, the market and the cathedral. */
export const PASSER_ROUTES: readonly PasserRoute[] = [
  { id: 'promenade', way: 'w117194818' }, // Promenade do Funchal
  { id: 'old-town', way: 'w76825754' }, // Rua de Santa Maria, by the market
  { id: 'cathedral', way: 'w81861821' }, // Rua João Tavira, by the Sé
  { id: 'market', way: 'w172368927' }, // Rua da Boa Viagem, by the market
];

/** Walking figures, in the order the tiers add them (each tier fills every route first). */
export const PASSERS: readonly PasserDef[] = [
  { cast: 'fisherman', route: 'promenade', speedMps: 1.1, start: 0.1, offsetM: 0.8 },
  { cast: 'market_woman', route: 'old-town', speedMps: 1.0, start: 0.3, offsetM: 0.6 },
  { cast: 'elder_black', route: 'cathedral', speedMps: 0.75, start: 0.5, offsetM: 0.6 },
  { cast: 'jogger', route: 'promenade', speedMps: 2.9, start: 0.6, offsetM: -0.9 },
  { cast: 'tourist', route: 'market', speedMps: 1.0, start: 0.2, offsetM: 0.6 },
  { cast: 'waiter', route: 'cathedral', speedMps: 1.3, start: 0.05, offsetM: -0.6 },
  { cast: 'office_blazer', route: 'promenade', speedMps: 1.3, start: 0.85, offsetM: -0.7 },
  { cast: 'tourist', route: 'old-town', speedMps: 1.05, start: 0.8, offsetM: -0.6 },
  { cast: 'market_woman', route: 'promenade', speedMps: 1.0, start: 0.4, offsetM: 0.7 },
  { cast: 'office_shirt', route: 'cathedral', speedMps: 1.35, start: 0.75, offsetM: 0.7 },
  { cast: 'fisherman', route: 'market', speedMps: 1.1, start: 0.7, offsetM: -0.6 },
  { cast: 'elder_black', route: 'promenade', speedMps: 0.75, start: 0.25, offsetM: -0.7 },
];

/** False for ?passersby=0; every other value keeps the layer on. */
export function passersbyParam(search: string): boolean {
  return new URLSearchParams(search).get('passersby') !== '0';
}

/** Length of a polyline, metres. */
export function routeLength(route: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < route.length; i += 1) {
    total += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
  }
  return total;
}

/**
 * The longest stretch of a polyline whose points, checked every stepM, are all free; null if
 * none is at least minM long. Keeps passers-by out of buildings where a way runs under one.
 */
export function clearStretch(
  route: readonly Point[],
  blocked: (x: number, z: number) => boolean,
  stepM: number,
  minM: number,
): Point[] | null {
  const samples: Point[] = [];
  for (let i = 1; i < route.length; i += 1) {
    const [ax, az] = route[i - 1];
    const [bx, bz] = route[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / stepM));
    for (let k = i === 1 ? 0 : 1; k <= n; k += 1) {
      samples.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
  }
  let best: Point[] = [];
  let bestM = 0;
  let run: Point[] = [];
  let runM = 0;
  for (const point of samples) {
    if (blocked(point[0], point[1])) {
      run = [];
      runM = 0;
      continue;
    }
    const last = run[run.length - 1];
    if (last) runM += Math.hypot(point[0] - last[0], point[1] - last[1]);
    run.push(point);
    if (runM > bestM) {
      best = run;
      bestM = runM;
    }
  }
  return best.length >= 2 && bestM >= minM ? best : null;
}

/**
 * Where a walker is after walking a distance along the route, there and back again; the offset
 * keeps it to the right of the direction it walks, so the two ways do not meet head-on.
 */
export function routePose(route: readonly Point[], distance: number, offsetM = 0): RoutePose {
  const length = routeLength(route);
  if (route.length < 2 || length <= 0) {
    return { x: route[0]?.[0] ?? 0, z: route[0]?.[1] ?? 0, heading: 0 };
  }
  const cycle = ((distance % (2 * length)) + 2 * length) % (2 * length);
  const back = cycle > length;
  let rest = back ? 2 * length - cycle : cycle;
  for (let i = 1; i < route.length; i += 1) {
    const [ax, az] = route[i - 1];
    const [bx, bz] = route[i];
    const segment = Math.hypot(bx - ax, bz - az);
    if (rest <= segment || i === route.length - 1) {
      const t = segment > 0 ? Math.min(rest / segment, 1) : 0;
      const dx = (bx - ax) / (segment || 1);
      const dz = (bz - az) / (segment || 1);
      const sign = back ? -1 : 1;
      const heading = Math.atan2(dx * sign, dz * sign);
      // Right of the walking direction (x, z) is (-dz, dx) for a figure facing +z.
      return {
        x: ax + (bx - ax) * t - Math.cos(heading) * offsetM,
        z: az + (bz - az) * t + Math.sin(heading) * offsetM,
        heading,
      };
    }
    rest -= segment;
  }
  return { x: route[0][0], z: route[0][1], heading: 0 };
}

/** What the passers-by need from the game. */
export interface PassersbyOptions {
  scene: Scene;
  /** Asset base URL; cast files are paths below it. */
  baseUrl: string;
  roads: readonly Road[];
  quality: Quality;
  /** Height of the walkable surface at (x, z), near yHint if given (decks, quays). */
  groundAt(x: number, z: number, yHint?: number): number;
  /** True where a figure may not stand, e.g. inside a building. */
  isBlocked(x: number, z: number): boolean;
  defs?: readonly PasserDef[];
  routes?: readonly PasserRoute[];
  onError?: (message: string) => void;
}

/** The passers-by layer. */
export interface Passersby {
  update(dt: number): void;
  /** Show as many figures as the tier allows; new ones load on first use. */
  setQuality(quality: Quality): void;
  list(): PasserInfo[];
  dispose(): void;
}

interface Walker {
  def: PasserDef;
  route: Point[];
  length: number;
  figure: CharacterAvatar | null;
  distance: number;
  x: number;
  y: number;
  z: number;
}

/** Create the passers-by of the routes found in the world data. */
export function createPassersby(options: PassersbyOptions): Passersby {
  const byWay = new Map(options.roads.map((road) => [String(road.id), road]));
  const routes = new Map<string, Point[]>();
  for (const route of options.routes ?? PASSER_ROUTES) {
    const road = byWay.get(route.way);
    if (!road) continue;
    const stretch = clearStretch(
      road.points,
      options.isBlocked,
      PASSERSBY.checkStepM,
      PASSERSBY.minRouteM,
    );
    if (stretch) routes.set(route.id, stretch);
  }
  const walkers: Walker[] = [];
  for (const def of options.defs ?? PASSERS) {
    const route = routes.get(def.route);
    if (!route) continue;
    const length = routeLength(route);
    walkers.push({
      def,
      route,
      length,
      figure: null,
      distance: def.start * length,
      x: Number.NaN,
      y: Number.NaN,
      z: Number.NaN,
    });
  }
  let active = 0;

  function setQuality(quality: Quality): void {
    active = Math.min(PASSERSBY.count[quality], walkers.length);
    walkers.forEach((walker, i) => {
      if (i < active && !walker.figure) {
        const member = CAST[walker.def.cast];
        walker.figure = createCharacterAvatar({
          constantWalk: true,
          name: member.id,
          url: `${options.baseUrl}${member.file}`,
          heightM: member.heightM,
          onError: options.onError,
        });
        walker.figure.object.name = `passer:${member.id}`;
        options.scene.add(walker.figure.object);
      }
      if (walker.figure) walker.figure.object.visible = i < active;
    });
  }
  setQuality(options.quality);

  return {
    update(dt: number): void {
      for (let i = 0; i < active; i += 1) {
        const walker = walkers[i];
        if (!walker.figure) continue;
        walker.distance = (walker.distance + walker.def.speedMps * dt) % (2 * walker.length);
        const pose = routePose(walker.route, walker.distance, walker.def.offsetM);
        const hint = Number.isFinite(walker.y) ? walker.y + 0.5 : undefined;
        walker.x = pose.x;
        walker.z = pose.z;
        walker.y = options.groundAt(pose.x, pose.z, hint);
        walker.figure.update(dt, {
          x: pose.x,
          y: walker.y,
          z: pose.z,
          speed: walker.def.speedMps,
          heading: pose.heading,
          onGround: true,
        });
      }
    },
    setQuality,
    list(): PasserInfo[] {
      return walkers.map((walker, i) => {
        const info = walker.figure?.info();
        return {
          cast: walker.def.cast,
          route: walker.def.route,
          x: walker.x,
          y: walker.y,
          z: walker.z,
          clip: info?.clip ?? 'none',
          rate: info?.rate ?? 1,
          loaded: info?.loaded ?? false,
          visible: i < active,
        };
      });
    },
    dispose(): void {
      for (const walker of walkers) walker.figure?.dispose();
      walkers.length = 0;
      active = 0;
    },
  };
}
