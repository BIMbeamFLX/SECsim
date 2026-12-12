/**
 * Where the player is on the Walk (TECH-WALK section 2): the distance along WALK_ROUTE and the
 * distance beside it, found in a window around the last fix, so the ramp's two legs at the gate
 * (2 m apart, side by side for 17 m) never swap. Off the route the whole route is searched.
 * Pure: no three.js.
 */
import { routeLocate, type RouteFix, WALK_ROUTE } from './route';

/**
 * The window behind and ahead of the last fix, metres: narrow enough that the ramp's legs never
 * share it at their middles, wide enough for a frame at full speed.
 */
export const LOCATE = {
  backM: 10,
  aheadM: 15,
  /** Farther than this from the route in the window, the whole route is searched. */
  wideM: 12,
} as const;

/** Where (x, z) lies on the Walk: near the last fix, or anywhere once far off the route. */
export function locateWalk(x: number, z: number, fixM: number): RouteFix {
  const from = Math.max(fixM - LOCATE.backM, 0);
  const near = routeLocate(x, z, WALK_ROUTE, from, fixM + LOCATE.aheadM);
  if (near.offsetM <= LOCATE.wideM) return near;
  const anywhere = routeLocate(x, z, WALK_ROUTE);
  return anywhere.offsetM < near.offsetM ? anywhere : near;
}
