/**
 * The navigator: keeps a route to the goal, follows the player along it, reroutes with
 * hysteresis when the player leaves it, and reports what the guide and Gigi need (next
 * manoeuvre and its distance, turn calls, missed turns, wrong way, arrival). Pure, no three.js.
 */
import type { RoadGraph, TravelMode } from './graph';
import { findRoute, type Manoeuvre, type NavPoint, pointAt, type Route } from './route';

/** Tunables of the navigator. */
export const NAV = {
  /** Off the route beyond this distance for offHoldS seconds: reroute. Metres per mode. */
  offM: { ride: 16, foot: 10 } as Readonly<Record<TravelMode, number>>,
  /** Off the route beyond this distance: reroute at once, metres. */
  hardOffM: 45,
  offHoldS: 1.2,
  /** Two reroutes are at least this far apart, seconds. */
  rerouteGapS: 2.5,
  /** A goal that moved farther than this gets a new route, metres. */
  goalMovedM: 15,
  /** The follower looks this far ahead of its last progress for the nearest stretch, metres. */
  searchAheadM: 90,
  /** Turn calls come this many seconds ahead, within callMinM .. callMaxM before the turn. */
  callLeadS: 7,
  callMinM: 60,
  callMaxM: 120,
  /** A call is still made this close to the turn (after a reroute, say), metres. */
  callLateM: 22,
  /** Two manoeuvres this close are called together, metres. */
  comboM: 45,
  /** Leaving the route this close around a manoeuvre is a missed turn, metres. */
  missedM: 40,
  /** Riding against the route faster than this for wrongWayS seconds is the wrong way. */
  wrongWayMps: 2.5,
  wrongWayS: 2.2,
  /** Heading against the route this much (cosine) means the player must turn around. */
  turnAroundCos: -0.35,
  /** Heading back along the route this much (cosine) ends the turn-around. */
  turnedCos: 0.2,
  /** Arrival line once this little of the route is left, metres. */
  arriveM: 45,
  /** Players closer than this to the goal get no route or arrow, metres. */
  doneM: 12,
} as const;

/** Player state per tick. */
export interface NavPlayer extends NavPoint {
  /** Heading, radians, 0 looks +z (as the controller and scooter report it). */
  heading: number;
  /** Ground speed, m/s. */
  speed: number;
  mode: TravelMode;
}

/** What happened in one tick. */
export type NavEvent =
  | { type: 'route'; reason: 'new' | 'goal' | 'mode' | 'better' }
  | { type: 'recalc' }
  | { type: 'missed'; manoeuvre: Manoeuvre }
  | { type: 'call'; manoeuvre: Manoeuvre; distanceM: number; then?: Manoeuvre }
  | { type: 'wrong-way' }
  /** A new route starts behind the player on the scooter: turn around first. */
  | { type: 'turn-around' }
  | { type: 'arrive' };

/** The guidance at this moment. */
export interface Guidance {
  route: Route | null;
  /** Distance travelled along the route, metres. */
  progressM: number;
  /** Distance of the player from the route line, metres. */
  offsetM: number;
  /** Route length left, metres. */
  remainingM: number;
  next: Manoeuvre | null;
  /** Distance to the next manoeuvre, metres. */
  nextM: number;
  /** On the scooter the route lies behind the player: the first thing to do is a U-turn. */
  turnAround: boolean;
  /** Counts the routes planned; a line about an old route is stale once this changes. */
  version: number;
}

/** The navigator for one goal at a time. */
export interface Navigator {
  /** Advance by dt seconds; goal null clears the route. */
  update(dt: number, player: NavPlayer, goal: NavPoint | null): NavEvent[];
  guidance(): Guidance;
  /** Reset the per-goal memory (calls made, arrival said); the next update routes afresh. */
  reset(): void;
  /** Plan again on the next update, quietly (the costs changed: a street turned out blocked). */
  replan(): void;
}

/** Nearest point of the route to (x, z), searched from index `from` to `untilS`. */
export function locateOnRoute(
  route: Pick<Route, 'points' | 's'>,
  x: number,
  z: number,
  from: number,
  untilS: number,
): { index: number; s: number; offset: number } {
  let best = { index: from, s: route.s[from] ?? 0, offset: Infinity };
  const { points } = route;
  for (let i = Math.max(from, 0); i + 1 < points.length; i += 1) {
    if (route.s[i] > untilS) break;
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq > 0 ? Math.min(Math.max(((x - a.x) * dx + (z - a.z) * dz) / lengthSq, 0), 1) : 0;
    const offset = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
    if (offset < best.offset) best = { index: i, s: route.s[i] + Math.sqrt(lengthSq) * t, offset };
  }
  return best;
}

/** Distance before a turn at which it is called, for a speed in m/s. */
export function callDistanceM(speedMps: number): number {
  return Math.min(Math.max(Math.abs(speedMps) * NAV.callLeadS, NAV.callMinM), NAV.callMaxM);
}

/** Create a navigator over the graph. */
export function createNavigator(graph: RoadGraph): Navigator {
  let route: Route | null = null;
  let goalAt: NavPoint | null = null;
  let index = 0;
  let progress = 0;
  let offset = 0;
  let offS = 0;
  let wrongS = 0;
  let wrongSaid = false;
  let sinceRouteS = Infinity;
  let arrived = false;
  let called = new Set<number>();
  let fresh = true;
  let turnAround = false;
  let version = 0;
  let better = false;

  /** Cosine between the heading and the route direction at the current progress. */
  function alongRoute(r: Route, player: NavPlayer): number {
    const ahead = pointAt(r, progress + 6);
    const behind = pointAt(r, progress - 2);
    const dirX = ahead.x - behind.x;
    const dirZ = ahead.z - behind.z;
    return (Math.sin(player.heading) * dirX + Math.cos(player.heading) * dirZ) /
      Math.max(Math.hypot(dirX, dirZ), 1e-6);
  }

  function plan(player: NavPlayer, goal: NavPoint): Route | null {
    const next = findRoute(graph, { from: player, to: goal, mode: player.mode,
      heading: player.heading, speed: player.speed });
    version += 1;
    route = next;
    goalAt = { x: goal.x, z: goal.z };
    index = 0;
    progress = 0;
    offset = 0;
    offS = 0;
    wrongS = 0;
    sinceRouteS = 0;
    called = new Set();
    turnAround = false;
    if (next && player.mode === 'ride') {
      // Where does the new route lead from here: ahead of the scooter, or back behind it?
      const hit = locateOnRoute(next, player.x, player.z, 0, NAV.searchAheadM);
      progress = hit.s;
      index = hit.index;
      const ahead = pointAt(next, progress + 15);
      const dx = ahead.x - player.x;
      const dz = ahead.z - player.z;
      const cos = (Math.sin(player.heading) * dx + Math.cos(player.heading) * dz) /
        Math.max(Math.hypot(dx, dz), 1e-6);
      turnAround = cos < NAV.turnAroundCos;
    }
    return next;
  }

  function nextManoeuvre(): Manoeuvre | null {
    if (!route) return null;
    return route.manoeuvres.find((m) => m.s > progress + 0.5) ?? null;
  }

  function guidance(): Guidance {
    const next = nextManoeuvre();
    return {
      route,
      progressM: progress,
      offsetM: offset,
      remainingM: route ? Math.max(route.length - progress, 0) : 0,
      next,
      nextM: next ? Math.max(next.s - progress, 0) : 0,
      turnAround: route !== null && turnAround,
      version,
    };
  }

  return {
    update(dt: number, player: NavPlayer, goal: NavPoint | null): NavEvent[] {
      const events: NavEvent[] = [];
      sinceRouteS += dt;
      if (!goal) {
        route = null;
        goalAt = null;
        return events;
      }
      if (Math.hypot(player.x - goal.x, player.z - goal.z) < NAV.doneM) {
        if (route) route = null;
        return events;
      }
      const goalMoved = goalAt !== null &&
        Math.hypot(goal.x - goalAt.x, goal.z - goalAt.z) > NAV.goalMovedM;
      if (!route || goalMoved || route.mode !== player.mode || better) {
        const reason = fresh || !goalAt ? 'new' : goalMoved ? 'goal'
          : route && route.mode === player.mode ? 'better' : 'mode';
        better = false;
        if (goalMoved) arrived = false;
        // Without a road near, retry only after the gap; the chip keeps the straight line.
        if (route || sinceRouteS >= NAV.rerouteGapS || fresh || goalMoved) {
          if (plan(player, goal)) {
            events.push({ type: 'route', reason });
            if (turnAround) events.push({ type: 'turn-around' });
          }
          fresh = false;
        }
        if (!route) return events;
      }
      const r = route;
      const hit = locateOnRoute(r, player.x, player.z, Math.max(index - 2, 0),
        progress + NAV.searchAheadM);
      index = hit.index;
      progress = Math.max(hit.s, Math.min(progress, hit.s + 2));
      offset = hit.offset;

      // Leaving the route: a missed turn when it happens around a manoeuvre, else a recalc.
      offS = offset > NAV.offM[player.mode] ? offS + dt : 0;
      if ((offS >= NAV.offHoldS || offset > NAV.hardOffM) && sinceRouteS >= NAV.rerouteGapS) {
        // Riding on instead of turning round is a recalc, not another missed turn.
        const near = turnAround ? undefined : r.manoeuvres.find(
          (m) => m.kind !== 'arrive' && Math.abs(m.s - progress) < NAV.missedM,
        );
        plan(player, goal);
        events.push(near ? { type: 'missed', manoeuvre: near } : { type: 'recalc' });
        if (turnAround) events.push({ type: 'turn-around' });
        return events;
      }

      // Riding against the route.
      const along = alongRoute(r, player);
      const against = player.mode === 'ride' && along < -0.6 &&
        Math.abs(player.speed) > NAV.wrongWayMps;
      // Capped, so a long wrong-way ride does not keep the state for seconds after turning.
      wrongS = against ? Math.min(wrongS + dt, NAV.wrongWayS * 1.5)
        : Math.max(wrongS - dt * 2, 0);
      if (wrongS >= NAV.wrongWayS && !wrongSaid) {
        wrongSaid = true;
        events.push({ type: 'wrong-way' });
      }
      if (wrongS === 0) wrongSaid = false;
      // The chip and the chevron say "turn around" until the scooter faces the route again.
      if (player.mode !== 'ride') turnAround = false;
      else if (turnAround && along > NAV.turnedCos) turnAround = false;
      else if (!turnAround && against && wrongS >= NAV.wrongWayS) turnAround = true;

      // No turn calls while the route lies behind: they would be wrong until the U-turn.
      if (turnAround) return events;

      // Turn calls, one per manoeuvre.
      const callM = callDistanceM(player.speed);
      for (let i = 0; i < r.manoeuvres.length; i += 1) {
        const m = r.manoeuvres[i];
        if (m.kind === 'arrive' || called.has(i)) continue;
        const distance = m.s - progress;
        if (distance < NAV.callLateM) {
          if (distance < 0) called.add(i);
          continue;
        }
        if (distance > callM) break;
        called.add(i);
        const then = r.manoeuvres[i + 1];
        const combo = then && then.kind !== 'arrive' && then.s - m.s < NAV.comboM;
        if (combo) called.add(i + 1);
        events.push({ type: 'call', manoeuvre: m, distanceM: distance,
          ...(combo ? { then } : {}) });
        break;
      }

      if (!arrived && r.length - progress < NAV.arriveM) {
        arrived = true;
        events.push({ type: 'arrive' });
      }
      return events;
    },
    guidance,
    replan(): void {
      if (route) better = true;
    },
    reset(): void {
      better = false;
      route = null;
      turnAround = false;
      goalAt = null;
      arrived = false;
      wrongSaid = false;
      fresh = true;
      sinceRouteS = Infinity;
    },
  };
}
