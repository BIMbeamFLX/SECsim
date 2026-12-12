/**
 * The Walk route (TECH-WALK section 2, W1-DEMO-SPEC row 10): the Monday ride from the Lido gate
 * west along the Passeio Público Marítimo to the bay world's west edge, where the portal ("the
 * rabbit hole") stands. Pure: no three.js, no fetch. x east, z south, metres; headings are
 * radians, 0 looks +z, as the player, the scooter and the NPCs report them.
 *
 * The 106 points are baked from the measured polyline ride-path.json of the TECH-WALK study
 * (2026-12-09, bay world at b3493ec): the shortest rideable path without steps over roads.json,
 * Passeio ways preferred, with the Lido climb inland. 997.4 m including the old approach.
 */
import { LIDO_BEND, LIDO_EXIT, LIDO_LANDING } from './lidoRamp';
import { locateOnRoute } from '../navigation/navigator';
import { type NavPoint, pointAt, type Route } from '../navigation/route';

/** A route with its distances: the shape navigation's pointAt and locateOnRoute read. */
export interface WalkRoute extends Pick<Route, 'points' | 's'> {
  /** Total length, metres. */
  readonly length: number;
}

/** Where a point lies relative to the route. */
export interface RouteFix {
  /** Distance along the route of the nearest route point, metres. */
  alongM: number;
  /** Distance from the route line, metres. */
  offsetM: number;
}

/** The measured Walk, [x, z] in metres, from the Lido gate to the west edge. */
const RIDE_PATH: readonly (readonly [number, number])[] = [
  [-1657.5, 2349.5], [-1658.5, 2348.5], [-1660.5, 2348], [-1661, 2346.5], [-1678, 2348.5],
  [-1678, 2346.5], [-1664, 2345], [-1661.5, 2344], [-1662.5, 2342], [-1664.5, 2342.5],
  [-1665, 2328], [-1674, 2328], [-1686, 2326], [-1697, 2323], [-1706.5, 2320], [-1730, 2311.5],
  [-1735.5, 2309.5], [-1742, 2308], [-1748.5, 2306.5], [-1755, 2306], [-1759, 2306],
  [-1769.5, 2305.5], [-1778, 2304.5], [-1782, 2303.5], [-1786.5, 2304], [-1791, 2304],
  [-1795, 2302], [-1798.5, 2299.5], [-1801.5, 2295.5], [-1802.5, 2291.5], [-1807.5, 2292],
  LIDO_BEND, LIDO_LANDING, LIDO_EXIT, [-1814, 2253.5], [-1816, 2251.5], [-1818, 2247],
  [-1819.5, 2241], [-1820, 2236], [-1820, 2232.5], [-1826, 2231], [-1833.5, 2227.5],
  [-1848, 2216.5], [-1848.5, 2215.5], [-1855.5, 2224.5], [-1856.5, 2224], [-1860.5, 2228.5],
  [-1882, 2226], [-1890, 2211], [-1891.5, 2211.5], [-1898, 2212], [-1960.5, 2220.5], [-1965, 2221],
  [-1975, 2222.5], [-1986, 2226], [-2062, 2248.5], [-2071, 2251], [-2078.5, 2258.5],
  [-2100.5, 2262.5], [-2154, 2272.5], [-2160.5, 2274.5], [-2168, 2276.5], [-2206, 2288],
  [-2223.5, 2290], [-2225, 2293], [-2228, 2296], [-2231, 2298.5], [-2235, 2300], [-2239.5, 2300],
  [-2243.5, 2298.5], [-2249.5, 2297], [-2252.5, 2297.5], [-2255, 2298.5], [-2258, 2300.5],
  [-2281.5, 2341], [-2287.5, 2351.5], [-2289.5, 2359], [-2290, 2375], [-2291.5, 2384.5],
  [-2294, 2391.5], [-2296.5, 2397.5], [-2299, 2401.5], [-2302.5, 2405], [-2307, 2408.5],
  [-2312, 2411.5], [-2316.5, 2413.5], [-2320, 2414.5], [-2319, 2419], [-2318.5, 2421.5],
  [-2317, 2427], [-2315, 2432.5], [-2313, 2436], [-2309.5, 2440], [-2306.5, 2444], [-2301.5, 2451],
  [-2300, 2459], [-2301, 2461], [-2302, 2464], [-2305, 2466.5], [-2308, 2468], [-2313.5, 2470],
  [-2320, 2470], [-2329, 2467.5], [-2333, 2464], [-2338, 2461.5], [-2343, 2459.5],
];

/**
 * Width of the way under the route, from the same roads.json (`width_m`, also the drawn width):
 * [from metres along, width in metres]. The ramp at the gate, part of the switchback climb and
 * the descent to the edge run on 2 m footways.
 */
const WALK_WIDTHS: readonly (readonly [number, number])[] = [
  [0, 2], [59.8, 5], [207.1, 2], [284.8, 5], [461.5, 4], [561.7, 5], [721, 2], [897, 5],
  [992.1, 2.5],
];

/** Build a route from [x, z] points; never mutate the result. */
export function makeWalkRoute(path: readonly (readonly [number, number])[]): WalkRoute {
  const points = path.map(([x, z]) => ({ x, z }));
  const s = [0];
  for (let i = 1; i < points.length; i += 1) {
    s.push(s[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  return { points, s, length: s[s.length - 1] };
}

/** The Monday Walk. */
export const WALK_ROUTE: WalkRoute = makeWalkRoute(RIDE_PATH);
/** Its length, metres: the Lido gate to the west edge. */
export const WALK_ROUTE_LENGTH_M = WALK_ROUTE.length;
/** The original Lido gate, still reachable in the open world. */
export const WALK_START: NavPoint = { ...WALK_ROUTE.points[0] };
/** The bay world's west edge, inside the portal's bore. */
export const WALK_END: NavPoint = { ...WALK_ROUTE.points[WALK_ROUTE.points.length - 1] };

/** The cruise herd blocks the flat, straight cliff top here, metres along. */
export const HERD_AT_M = 450;
/** The story joins the promenade here, on the straight just before the tour group. */
export const PICKUP_M = HERD_AT_M - 43;
export const PICKUP = routePoint(PICKUP_M);
/** The selfie-stick gag, metres along. */
export const SELFIE_AT_M = 560;
/** The sunburn gag, metres along. */
export const SUNBURN_AT_M = 650;
/** The tunnel cut starts here, 8 m before the mouth, metres along. */
export const CUT_AT_M = 981;
/** The portal's mouth, inside the 4 m walkable margin of the edge, metres along. */
export const PORTAL_MOUTH_M = 989;
/**
 * The last sharp bend (about 100 degrees at 895 m, 2 m wide, a house wall on its outside and
 * the steps down to the beach beyond). The kick slows here so a rider can make the turn.
 */
export const SLOW_ZONE = { fromM: 860, toM: 903, kickMps: 6 } as const;

/** Brake before the gate hairpin and the two sharp turns on the upper promenade. */
export function rentalLimit(alongM: number): number | null {
  if (alongM < 48 || (alongM >= 182 && alongM < 248) || (alongM >= 260 && alongM < 289)) {
    return 3.5;
  }
  return alongM >= SLOW_ZONE.fromM && alongM < SLOW_ZONE.toM ? SLOW_ZONE.kickMps : null;
}

/** Index of the segment that holds a distance along the route. */
function segmentAt(route: WalkRoute, alongM: number): number {
  let lo = 0;
  let hi = route.s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (route.s[mid] <= alongM) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Point at a distance along the route, clamped to its ends. */
export function routePoint(alongM: number, route: WalkRoute = WALK_ROUTE): NavPoint {
  return pointAt(route, alongM);
}

/** Heading of the route at a distance (radians, 0 looks +z): the chord spanM either side. */
export function routeHeading(alongM: number, route: WalkRoute = WALK_ROUTE, spanM = 2): number {
  const from = Math.min(Math.max(alongM - spanM, 0), Math.max(route.length - 2 * spanM, 0));
  const a = pointAt(route, from);
  const b = pointAt(route, from + 2 * spanM);
  return Math.atan2(b.x - a.x, b.z - a.z);
}

/** Point sideM to the right of travel (negative: left) at a distance along the route. */
export function routeSide(alongM: number, sideM: number, route: WalkRoute = WALK_ROUTE): NavPoint {
  const at = pointAt(route, alongM);
  const yaw = routeHeading(alongM, route);
  return { x: at.x - Math.cos(yaw) * sideM, z: at.z + Math.sin(yaw) * sideM };
}

/**
 * Nearest route point to (x, z), searched from fromM to untilM. A window around the last fix
 * keeps the two legs of a hairpin apart (the ramp at the gate runs back 2 m beside itself).
 */
export function routeLocate(
  x: number,
  z: number,
  route: WalkRoute = WALK_ROUTE,
  fromM = 0,
  untilM = route.length,
): RouteFix {
  const fix = locateOnRoute(route, x, z, segmentAt(route, fromM), untilM);
  return { alongM: fix.s, offsetM: fix.offset };
}

/** Width of the way under the Walk at a distance along it, metres. */
export function walkWidth(alongM: number): number {
  let width = WALK_WIDTHS[0][1];
  for (const [fromM, widthM] of WALK_WIDTHS) {
    if (alongM >= fromM) width = widthM;
  }
  return width;
}

const MOUTH = routePoint(PORTAL_MOUTH_M);

/**
 * The portal: its mouth on the route and the way its opening faces, back down the route from
 * the bore (east-south-east). yaw in radians, 0 looks +z.
 */
export const PORTAL = {
  x: MOUTH.x,
  z: MOUTH.z,
  alongM: PORTAL_MOUTH_M,
  yaw: Math.atan2(MOUTH.x - WALK_END.x, MOUTH.z - WALK_END.z),
} as const;
