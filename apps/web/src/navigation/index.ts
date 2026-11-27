/**
 * Navigation in the game: a route along the real streets to the story's goal, the chevron and
 * route line in the world, the next manoeuvre for the HUD chip, and Gigi in the trailer calling
 * the turns and chatting between them (the builder answers). On foot the guide stays, Gigi is
 * quiet. Built once by the game; update() every frame.
 */
import type { Scene } from 'three';
import { lineSeconds } from '../objectives/logic';
import { buildRoadGraph, type NavRoad, type RoadGraph, type TravelMode } from './graph';
import { createGuide, type GroundAt, type Guide } from './guide';
import { CHIP_WORDS, SPEAKERS, VOICE } from './lines.data';
import { callDistanceM, createNavigator, type Guidance, type NavEvent } from './navigator';
import { type NavPoint, pointAt, type Route } from './route';
import {
  banterStage,
  callLineParts,
  collectLandmarks,
  createBanterClock,
  createBanterDeck,
  createLandmarkMemory,
  createLineMemory,
  createVoiceQueue,
  eventLine,
  type Landmark,
  landmarkAt,
  type Random,
  refillCall,
} from './voice';

export type { TravelMode } from './graph';

/** What navigation needs from the game. */
export interface NavigationOptions {
  scene: Scene;
  roads: readonly NavRoad[];
  places: readonly { nr: number; x: number; z: number }[];
  pois: readonly { kind: string; x: number; z: number }[];
  groundAt: GroundAt;
  /** Put a line in the subtitle box for its seconds. */
  say(speaker: string, text: string, seconds: number): void;
  /** Seconds left of the line in the subtitle box (anyone's). */
  speakingS(): number;
  random: Random;
  /** Default window.localStorage; null keeps nothing. */
  storage?: Storage | null;
  /**
   * Whether a prop (cafe terrace, parked motorbike, bin) stands on the road centre at (x, z),
   * where the scooter would hit it. The route's streets are checked a few at a time; blocked
   * ones cost more, so the route goes round them where it can. Absent: no check.
   */
  obstacleAt?: (x: number, z: number) => boolean;
}

/** The check of the route for props on the centre line. */
export const PROBE = {
  /** Samples along a street, metres apart; none this close to a junction (kerb props). */
  stepM: 2.5,
  endM: 2,
  /** Samples per frame (each is one physics query). */
  perFrame: 120,
  /** Extra cost of a street with something on its centre line, on the scooter, metres. */
  extraM: 400,
} as const;

/** Player and story state per frame. */
export interface NavigationFrame extends NavPoint {
  y: number;
  heading: number;
  speed: number;
  riding: boolean;
  /** The active goal, or null (no route, no guide). */
  goal: (NavPoint & { id: string; label: string }) | null;
  /** Gigi sits in the trailer behind the ridden scooter. */
  gigiAboard: boolean;
  /** Guide may show: no cinematic, no beat, HUD not hidden. */
  visible: boolean;
  /** 0 at night, 1 by day (dims the guide at night). */
  daylight?: number;
}

/** What the HUD chip shows from the route. */
export interface NavigationChip {
  /** "Left in 80 m", or null before the first manoeuvre is known. */
  next: string | null;
  kind: string | null;
  /** Route length left, metres. */
  remainingM: number;
  /** A point on the route ahead: where the compass needle points. */
  aim: NavPoint;
}

/** State for the debug API and the QA runs. */
export interface NavigationState {
  mode: TravelMode;
  hasRoute: boolean;
  routeM: number;
  progressM: number;
  offsetM: number;
  next: { kind: string; inM: number; street?: string; x: number; z: number } | null;
  manoeuvres: { kind: string; s: number; x: number; z: number; street?: string }[];
  routeLine: boolean;
  stage: 0 | 1 | 2;
  ridesDone: number;
  banterPlayed: string[];
  /** Last lines said by the navigation, newest last (at most 12). */
  said: { speaker: string; text: string; kind: string }[];
  turnAround: boolean;
  /** Streets checked for props on the centre line, and how many were blocked. */
  probe: { checked: number; blocked: number; pending: number; at: NavPoint[] };
  guide: { arrow: boolean; lineVertices: number; heading: number };
  events: string[];
}

/** Seconds after Gigi boards in which a "turn round" line is not said (the pose settles). */
export const SETTLE_S = 1.5;

/** The navigation as the game sees it. */
export interface Navigation {
  update(dt: number, frame: NavigationFrame): void;
  chip(): NavigationChip | null;
  /** A story ride line (Gigi from the trailer) waits its turn behind calls; true when queued. */
  rideLine(speaker: string, text: string): boolean;
  /**
   * A story line that is not a ride line (the guard's leash, docs/FIRST-HOUR.md 4.4) joins the
   * same queue, on foot too; false when Gigi just said the same thing (turn round, wrong way).
   */
  storyLine(speaker: string, text: string): boolean;
  /** Route length left to this goal, metres; null while there is no route for it. */
  remainingM(goalId: string): number | null;
  /**
   * The point beforeM short of the goal on its route, with the camera yaw that looks along the
   * route towards the goal; null without a route for it. "Back on track" lands there.
   */
  pointBefore(goalId: string, beforeM: number): (NavPoint & { yaw: number }) | null;
  /** The player was moved (back on track, taxi): plan afresh, quietly, from the new spot. */
  jumped(): void;
  routeLine: boolean;
  setRides(count: number): void;
  /** The route as points every stepM metres (debug and QA autopilot); empty without a route. */
  path(stepM?: number): NavPoint[];
  readonly graph: RoadGraph;
  state(): NavigationState;
  dispose(): void;
}

function defaultStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readKey(storage: Storage | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeKey(storage: Storage | null, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // Private windows may refuse storage; the setting then lasts for this visit.
  }
}

/** Distance for the chip: metres, rounded to 10 m above 100 m, then kilometres. */
export function chipDistance(metres: number): string {
  if (metres >= 1000) return `${(metres / 1000).toFixed(1)} km`;
  if (metres >= 100) return `${Math.round(metres / 10) * 10} m`;
  return `${Math.max(Math.round(metres / 5) * 5, 5)} m`;
}

/** The chip line of the next manoeuvre. */
export function chipLine(kind: string, metres: number): string {
  return `${CHIP_WORDS[kind] ?? kind} in ${chipDistance(metres)}`;
}

/** Build the navigation: graph, guide meshes (empty until a route exists), voice. */
export function createNavigation(options: NavigationOptions): Navigation {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const graph = buildRoadGraph(options.roads);
  // Both networks now, at load, so the first route on foot does not stall a frame.
  graph.adjacency('ride');
  graph.adjacency('foot');
  graph.mainNetwork('ride');
  graph.mainNetwork('foot');
  const navigator = createNavigator(graph);
  const guide: Guide = createGuide(options.scene, options.groundAt);
  const landmarks: Landmark[] = collectLandmarks(options.places, options.pois);
  const random = options.random;
  const said: NavigationState['said'] = [];
  const eventLog: string[] = [];
  const voice = createVoiceQueue(
    (speaker, text, seconds, tag) => {
      options.say(speaker, text, seconds);
      said.push({ speaker, text, kind: tag ?? '' });
      if (said.length > 12) said.shift();
    },
    lineSeconds,
    options.speakingS,
  );
  const callMemory = createLineMemory();
  const eventMemory = createLineMemory();
  const banterClock = createBanterClock(random);
  let ridesDone = Number.parseInt(readKey(storage, VOICE.ridesKey) ?? '0', 10) || 0;
  let stage = banterStage(ridesDone);
  let deck = createBanterDeck(stage, random);
  /** Gigi sat in the trailer last frame. */
  let gigiWas = false;
  /** Gigi sits in the hitched trailer of the ridden scooter (last frame). */
  let aboard = false;
  let routeLine = readKey(storage, VOICE.routeLineKey) !== '0';
  let mode: TravelMode = 'ride';
  let goalId: string | null = null;
  let goalLabel: string | null = null;
  let lastGuidance: Guidance = navigator.guidance();
  const landmarkMemory = createLandmarkMemory();
  /** Seconds since the last turn-around line. */
  let sinceTurnS = Infinity;
  /**
   * Seconds since Gigi got aboard. The handover stages rider and scooter over a frame or two,
   * and a route planned from that pose may seem to start behind: no "turn round" line then.
   */
  let sinceBoardS = Infinity;
  /** Where the scooter was, sampled, for "really going somewhere" (no banter while stuck). */
  const trail: { x: number; z: number; t: number }[] = [];
  let clock = 0;
  /** Peak speed of the last seconds: the banter assumes the scooter may get that fast again. */
  let peakMps = 0;
  /** Speed of the last frame, m/s. */
  let speedNow = 0;
  /** The guide could show last frame (no beat running). */
  let visibleWas = true;
  /** Goal whose arrive line was said: no banter after it, the goal is the next thing. */
  let arrivedFor: string | null = null;

  // Props on the route: segments checked (true: blocked), the queue of segments to check.
  const probed = new Map<number, boolean>();
  let probeQueue: number[] = [];
  let probeAt = { segment: -1, s: 0 };
  let probeRoute: Route | null = null;
  let probeFound = false;
  let blockedCount = 0;
  const blockedPoints: NavPoint[] = [];

  /** Segment of every stretch of the route between two graph nodes. */
  function routeSegments(route: Route): number[] {
    const out: number[] = [];
    const adjacency = graph.adjacency('ride', true);
    for (let i = 0; i + 1 < route.nodes.length; i += 1) {
      const a = route.nodes[i];
      const b = route.nodes[i + 1];
      if (a < 0 || b < 0) continue;
      for (let arc = adjacency.start[a]; arc < adjacency.start[a + 1]; arc += 1) {
        if (adjacency.to[arc] === b) {
          out.push(adjacency.segment[arc]);
          break;
        }
      }
    }
    return out;
  }

  /** Check a few samples of the queued streets; a blocked street on the route reroutes. */
  function probeStep(): void {
    const obstacleAt = options.obstacleAt;
    if (!obstacleAt) return;
    let budget: number = PROBE.perFrame;
    while (budget > 0) {
      if (probeAt.segment < 0) {
        const next = probeQueue.shift();
        if (next === undefined) break;
        if (probed.has(next)) continue;
        probeAt = { segment: next, s: PROBE.endM };
      }
      const seg = probeAt.segment;
      const length = graph.segLength[seg];
      const ax = graph.x[graph.segA[seg]];
      const az = graph.z[graph.segA[seg]];
      const bx = graph.x[graph.segB[seg]];
      const bz = graph.z[graph.segB[seg]];
      let blocked = false;
      while (budget > 0 && probeAt.s <= length - PROBE.endM) {
        const t = probeAt.s / length;
        budget -= 1;
        probeAt.s += PROBE.stepM;
        if (obstacleAt(ax + (bx - ax) * t, az + (bz - az) * t)) {
          blocked = true;
          break;
        }
      }
      if (blocked || probeAt.s > length - PROBE.endM) {
        probed.set(seg, blocked);
        if (blocked) {
          blockedCount += 1;
          graph.penaliseRide([seg], PROBE.extraM);
          if (blockedPoints.length < 40) {
            blockedPoints.push({ x: Math.round(ax + (bx - ax) * (probeAt.s - PROBE.stepM) / length),
              z: Math.round(az + (bz - az) * (probeAt.s - PROBE.stepM) / length) });
          }
          probeFound = true;
        }
        probeAt = { segment: -1, s: 0 };
      }
    }
    // The whole route is checked: if a street of it was blocked, plan round it once.
    if (probeQueue.length === 0 && probeAt.segment < 0 && probeFound && probeRoute) {
      probeFound = false;
      if (lastGuidance.route === probeRoute) navigator.replan();
    }
  }

  function speak(kind: string, text: string | null, priority: number, group?: string,
    speaker: string = SPEAKERS.gigi, maxWaitS?: number, valid?: () => boolean): void {
    if (!text) return;
    voice.push({ speaker, text, priority, group, maxWaitS, tag: kind, valid });
  }

  /** Lines about the route that go stale when the route changes. */
  const ROUTE_TAGS = new Set(['call', 'missed', 'wrong-way', 'recalc', 'turn-around']);

  function onEvent(event: NavEvent, frame: NavigationFrame, batch: readonly NavEvent[]): void {
    eventLog.push(event.type);
    if (eventLog.length > 20) eventLog.shift();
    const talking = frame.gigiAboard && frame.riding;
    if (!talking) return;
    const version = navigator.guidance().version;
    const sameRoute = (): boolean => navigator.guidance().version === version;
    if (event.type === 'route' || event.type === 'missed' || event.type === 'recalc') {
      // A new route: whatever waits about the old one is stale ("riding away" on the new one).
      voice.drop((line) => ROUTE_TAGS.has(line.tag ?? ''));
    }
    if (event.type === 'call') {
      // A landmark is named at most twice a ride, never in calls close together.
      const found = landmarkAt(landmarks, event.manoeuvre)?.name ?? null;
      const landmark = landmarkMemory.pick(found);
      const at = event.manoeuvre.s;
      const parts = callLineParts(event.manoeuvre, event.distanceM, landmark, event.then,
        callMemory, random);
      if (!parts) return;
      const leftM = (): number => at - navigator.guidance().progressM;
      voice.push({
        speaker: SPEAKERS.gigi,
        text: parts.text,
        priority: 3,
        tag: 'call',
        valid: () => sameRoute() && !navigator.guidance().turnAround && leftM() > 8,
        // It lets a running exchange finish while there is time: about 4 s or 40 m.
        urgent: () => leftM() < Math.max(VOICE.callUrgentM, Math.abs(speedNow) * VOICE.callUrgentS),
        // Said later, it says the distance as it is then.
        refresh: () => refillCall(parts, Math.max(leftM(), 10)),
      });
    } else if (event.type === 'turn-around') {
      if (sinceBoardS < SETTLE_S) return;
      sinceTurnS = 0;
      speak('turn-around', eventLine('turn-around', { id: goalId, label: goalLabel }, eventMemory,
        random), 3, undefined, SPEAKERS.gigi, VOICE.eventWaitS,
      () => sameRoute() && navigator.guidance().turnAround);
    } else if (event.type === 'wrong-way') {
      if (sinceTurnS < VOICE.wrongAfterTurnS) return;
      sinceTurnS = 0;
      speak('wrong-way', eventLine('wrong-way', { id: goalId, label: goalLabel }, eventMemory,
        random), 2, undefined, SPEAKERS.gigi, VOICE.eventWaitS,
      () => sameRoute() && navigator.guidance().turnAround);
    } else if (event.type === 'missed' || event.type === 'recalc') {
      // A reroute that starts with a U-turn says so in its own line instead.
      if (batch.some((other) => other.type === 'turn-around')) return;
      const kind = event.type === 'missed' ? event.manoeuvre.kind : undefined;
      speak(event.type, eventLine(event.type, { id: goalId, label: goalLabel }, eventMemory,
        random, kind), 2, undefined, SPEAKERS.gigi, VOICE.eventWaitS, sameRoute);
    } else if (event.type === 'arrive') {
      // The goal is here: an exchange still waiting would only run into the story beat.
      arrivedFor = goalId;
      voice.drop((line) => line.tag === 'banter');
      speak('arrive', eventLine('arrive', { id: goalId, label: goalLabel }, eventMemory,
        random), 2, undefined, SPEAKERS.gigi, 6);
    }
  }

  function startRide(): void {
    stage = banterStage(ridesDone);
    deck = createBanterDeck(stage, random);
    banterClock.reset();
    landmarkMemory.reset();
  }

  /** Metres moved over the last banter window (0 until the window is full). */
  function movedM(): number {
    const first = trail[0];
    const last = trail[trail.length - 1];
    if (!first || !last || last.t - first.t < VOICE.banterWindowS * 0.9) return 0;
    return Math.hypot(last.x - first.x, last.z - first.z);
  }

  function endRide(): void {
    ridesDone += 1;
    writeKey(storage, VOICE.ridesKey, String(ridesDone));
  }

  /** Start an exchange if one is due and no turn call comes before it ends. */
  function maybeBanter(dt: number, frame: NavigationFrame): void {
    // Forward and really getting somewhere: rocking against a cafe table is not riding.
    const moving = frame.speed > VOICE.banterMinMps && movedM() >= VOICE.banterMovedM;
    if (!banterClock.tick(dt, moving)) return;
    if (!moving || voice.busy || options.speakingS() > 0) return;
    const g = lastGuidance;
    if (g.turnAround || (goalId !== null && arrivedFor === goalId)) return;
    // The scooter may speed up during the exchange: assume the recent peak, at least a floor.
    const speed = Math.max(Math.abs(frame.speed), peakMps, VOICE.banterSpeedFloorMps);
    const exchange = deck.draw();
    if (!exchange) return;
    const lengthS = lineSeconds(exchange.gigi) + lineSeconds(exchange.builder) + VOICE.gapS * 2;
    if (g.route && g.next) {
      const toCallM = g.next.kind === 'arrive'
        ? g.nextM - 60
        : g.nextM - callDistanceM(speed);
      // A turn call would cut it: wait, the clock stays due and tries again next frame.
      if (toCallM / speed < lengthS + VOICE.banterClearS) return;
    }
    deck.mark(exchange.id);
    banterClock.played();
    const group = `banter:${exchange.id}`;
    speak('banter', exchange.gigi, 1, group, SPEAKERS.gigi, VOICE.replyWaitS);
    speak('banter', exchange.builder, 1, group, SPEAKERS.builder, VOICE.replyWaitS);
  }

  const navigation: Navigation = {
    graph,
    update(dt: number, frame: NavigationFrame): void {
      mode = frame.riding ? 'ride' : 'foot';
      if (frame.goal?.id !== goalId) {
        navigator.reset();
        eventMemory.last = null;
        arrivedFor = null;
      }
      // A story beat starts (the guide hides): whatever waits in the voice queue would talk
      // over it or come after it out of place, so it goes.
      if (visibleWas && !frame.visible) voice.clear();
      visibleWas = frame.visible;
      goalId = frame.goal?.id ?? null;
      goalLabel = frame.goal?.label ?? null;
      const nowAboard = frame.gigiAboard && frame.riding;
      aboard = nowAboard;
      if (frame.gigiAboard && !gigiWas) {
        startRide();
        sinceBoardS = 0;
      }
      // Gigi gets off (the story drops him at the flat): one more ride done, and he is quiet.
      if (!frame.gigiAboard && gigiWas) {
        endRide();
        voice.clear();
      }
      gigiWas = frame.gigiAboard;
      clock += dt;
      sinceTurnS += dt;
      sinceBoardS += dt;
      trail.push({ x: frame.x, z: frame.z, t: clock });
      while (trail.length > 2 && clock - trail[1].t >= VOICE.banterWindowS) trail.shift();
      peakMps = Math.max(Math.abs(frame.speed), peakMps - dt * 0.5);
      speedNow = frame.speed;

      const events = navigator.update(dt, { x: frame.x, z: frame.z, heading: frame.heading,
        speed: frame.speed, mode }, frame.goal);
      lastGuidance = navigator.guidance();
      for (const event of events) onEvent(event, frame, events);
      // A new scooter route: check its streets for props on the centre line.
      if (lastGuidance.route && lastGuidance.route !== probeRoute && mode === 'ride') {
        probeRoute = lastGuidance.route;
        probeFound = false;
        probeQueue = routeSegments(probeRoute).filter((seg) => !probed.has(seg));
      }
      probeStep();
      if (nowAboard && frame.visible) maybeBanter(dt, frame);
      voice.update(dt);
      guide.update(dt, {
        route: lastGuidance.route,
        progressM: lastGuidance.progressM,
        mode,
        x: frame.x,
        y: frame.y,
        z: frame.z,
        heading: frame.heading,
        speed: frame.speed,
        turnAround: lastGuidance.turnAround,
        next: lastGuidance.next,
        visible: frame.visible,
        line: routeLine,
        daylight: frame.daylight,
      });
    },
    chip(): NavigationChip | null {
      const g = lastGuidance;
      if (!g.route) return null;
      if (g.turnAround) {
        return { next: CHIP_WORDS['u-turn'], kind: 'u-turn', remainingM: g.remainingM,
          aim: pointAt(g.route, g.progressM + 25) };
      }
      return {
        next: g.next ? chipLine(g.next.kind, g.nextM) : null,
        kind: g.next?.kind ?? null,
        remainingM: g.remainingM,
        aim: pointAt(g.route, g.progressM + 25),
      };
    },
    rideLine(speaker: string, text: string): boolean {
      // Gigi's story lines come from the trailer too: none while it is unhitched (they wait).
      if (voice.busy || !aboard) return false;
      // Nor right before a turn: the story waits until the turn is called and taken.
      const g = lastGuidance;
      if (g.next && g.next.kind !== 'arrive' && g.nextM < VOICE.storyClearM) return false;
      speak('story', text, 1.5, undefined, speaker, 8);
      return true;
    },
    storyLine(speaker: string, text: string): boolean {
      // Gigi has just said it from the trailer: the leash would only repeat him.
      if (aboard && sinceTurnS < VOICE.wrongAfterTurnS) return false;
      speak('guard', text, 1.6, undefined, speaker, 6);
      return true;
    },
    remainingM(id: string): number | null {
      const g = lastGuidance;
      return g.route && goalId === id ? g.remainingM : null;
    },
    pointBefore(id: string, beforeM: number): (NavPoint & { yaw: number }) | null {
      const route = lastGuidance.route;
      if (!route || goalId !== id) return null;
      const s = Math.max(route.length - Math.max(beforeM, 0), 0);
      const at = pointAt(route, s);
      const ahead = pointAt(route, Math.min(s + 3, route.length));
      const dx = ahead.x - at.x;
      const dz = ahead.z - at.z;
      // Camera yaw whose forward is (dx, dz): forward = (-sin yaw, -cos yaw).
      const yaw = Math.hypot(dx, dz) > 1e-6 ? Math.atan2(-dx, -dz) : 0;
      return { x: at.x, z: at.z, yaw };
    },
    jumped(): void {
      navigator.reset();
      voice.drop((line) => ROUTE_TAGS.has(line.tag ?? ''));
      trail.length = 0;
      lastGuidance = navigator.guidance();
    },
    get routeLine(): boolean {
      return routeLine;
    },
    set routeLine(on: boolean) {
      routeLine = on;
      writeKey(storage, VOICE.routeLineKey, on ? '1' : '0');
    },
    path(stepM = 4): NavPoint[] {
      const route = lastGuidance.route;
      if (!route) return [];
      const step = Math.max(stepM, 0.5);
      const out: NavPoint[] = [];
      for (let s = 0; s < route.length; s += step) out.push(pointAt(route, s));
      out.push(pointAt(route, route.length));
      return out;
    },
    setRides(count: number): void {
      ridesDone = Math.max(0, Math.floor(count));
      writeKey(storage, VOICE.ridesKey, String(ridesDone));
      startRide();
    },
    state(): NavigationState {
      const g = lastGuidance;
      return {
        mode,
        hasRoute: g.route !== null,
        routeM: g.route?.length ?? 0,
        progressM: g.progressM,
        offsetM: g.offsetM,
        next: g.next
          ? { kind: g.next.kind, inM: g.nextM, street: g.next.street, x: g.next.x, z: g.next.z }
          : null,
        manoeuvres: (g.route?.manoeuvres ?? []).map((m) => ({ kind: m.kind, s: m.s, x: m.x,
          z: m.z, street: m.street })),
        routeLine,
        stage,
        ridesDone,
        banterPlayed: [...deck.played],
        said: [...said],
        turnAround: g.turnAround,
        probe: { checked: probed.size, blocked: blockedCount,
          pending: probeQueue.length + (probeAt.segment >= 0 ? 1 : 0), at: [...blockedPoints] },
        guide: guide.state(),
        events: [...eventLog],
      };
    },
    dispose(): void {
      guide.dispose();
      voice.clear();
    },
  };
  return navigation;
}
