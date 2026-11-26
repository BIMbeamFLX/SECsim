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
import { type NavPoint, pointAt } from './route';
import {
  banterStage,
  callLine,
  collectLandmarks,
  createBanterClock,
  createBanterDeck,
  createLineMemory,
  createVoiceQueue,
  eventLine,
  type Landmark,
  landmarkAt,
  type Random,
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
}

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
  guide: { arrow: boolean; lineVertices: number; heading: number };
  events: string[];
}

/** The navigation as the game sees it. */
export interface Navigation {
  update(dt: number, frame: NavigationFrame): void;
  chip(): NavigationChip | null;
  /** A story ride line (Gigi from the trailer) waits its turn behind calls; true when queued. */
  rideLine(speaker: string, text: string): boolean;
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
  let routeLine = readKey(storage, VOICE.routeLineKey) !== '0';
  let mode: TravelMode = 'ride';
  let goalId: string | null = null;
  let goalLabel: string | null = null;
  let lastGuidance: Guidance = navigator.guidance();
  let lastLandmark: string | null = null;

  function speak(kind: string, text: string | null, priority: number, group?: string,
    speaker: string = SPEAKERS.gigi, maxWaitS?: number): void {
    if (!text) return;
    voice.push({ speaker, text, priority, group, maxWaitS, tag: kind });
  }

  function onEvent(event: NavEvent, frame: NavigationFrame): void {
    eventLog.push(event.type);
    if (eventLog.length > 20) eventLog.shift();
    const talking = frame.gigiAboard && frame.riding;
    if (!talking) return;
    if (event.type === 'call') {
      // The same landmark twice in a row sounds lost: the second call names the street instead.
      const found = landmarkAt(landmarks, event.manoeuvre)?.name ?? null;
      const landmark = found !== null && found === lastLandmark ? null : found;
      lastLandmark = found;
      speak('call', callLine(event.manoeuvre, event.distanceM, landmark, event.then,
        callMemory, random), 3);
    } else if (event.type === 'missed' || event.type === 'wrong-way' || event.type === 'recalc'
      || event.type === 'arrive') {
      speak(event.type, eventLine(event.type, { id: goalId, label: goalLabel }, eventMemory,
        random), 2, undefined, SPEAKERS.gigi, 6);
    }
  }

  function startRide(): void {
    stage = banterStage(ridesDone);
    deck = createBanterDeck(stage, random);
    banterClock.reset();
  }

  function endRide(): void {
    ridesDone += 1;
    writeKey(storage, VOICE.ridesKey, String(ridesDone));
  }

  /** Start an exchange if one is due and no turn call comes before it ends. */
  function maybeBanter(dt: number, frame: NavigationFrame): void {
    const moving = Math.abs(frame.speed) > VOICE.banterMinMps;
    if (!banterClock.tick(dt, moving)) return;
    if (voice.busy || options.speakingS() > 0) return;
    const g = lastGuidance;
    const speed = Math.max(Math.abs(frame.speed), 3);
    const exchange = deck.draw();
    if (!exchange) return;
    const lengthS = lineSeconds(exchange.gigi) + lineSeconds(exchange.builder) + VOICE.gapS * 2;
    if (g.route && g.next) {
      const toCallM = g.next.kind === 'arrive'
        ? g.nextM - 60
        : g.nextM - callDistanceM(frame.speed);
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
      }
      goalId = frame.goal?.id ?? null;
      goalLabel = frame.goal?.label ?? null;
      const nowAboard = frame.gigiAboard && frame.riding;
      if (frame.gigiAboard && !gigiWas) startRide();
      // Gigi gets off (the story drops him at the flat): one more ride done, and he is quiet.
      if (!frame.gigiAboard && gigiWas) {
        endRide();
        voice.clear();
      }
      gigiWas = frame.gigiAboard;

      const events = navigator.update(dt, { x: frame.x, z: frame.z, heading: frame.heading,
        speed: frame.speed, mode }, frame.goal);
      lastGuidance = navigator.guidance();
      for (const event of events) onEvent(event, frame);
      if (nowAboard && frame.visible) maybeBanter(dt, frame);
      voice.update(dt);
      guide.update(dt, {
        route: lastGuidance.route,
        progressM: lastGuidance.progressM,
        mode,
        y: frame.y,
        visible: frame.visible,
        line: routeLine,
        daylight: frame.daylight,
      });
    },
    chip(): NavigationChip | null {
      const g = lastGuidance;
      if (!g.route) return null;
      return {
        next: g.next ? chipLine(g.next.kind, g.nextM) : null,
        kind: g.next?.kind ?? null,
        remainingM: g.remainingM,
        aim: pointAt(g.route, g.progressM + 25),
      };
    },
    rideLine(speaker: string, text: string): boolean {
      if (voice.busy) return false;
      speak('story', text, 1.5, undefined, speaker, 8);
      return true;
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
