/**
 * Pure parts of the taxi: which places a ride can go to, what the player knows, and the ride
 * itself as a small state machine (call, wait, fade, ride, arrive, leave). No three.js, no DOM.
 */

/** A point on the ground plane, local metres. */
export interface TaxiPoint {
  x: number;
  z: number;
}

/** A place the taxi can drive to. */
export interface TaxiPlace extends TaxiPoint {
  /** Location number, or null for the story goal without one. */
  nr: number | null;
  name: string;
}

/** One line of the destination list. */
export interface Destination extends TaxiPlace {
  tag: 'goal' | 'home' | null;
}

/** What the destination list is built from. */
export interface DestinationInput {
  /** The story's current goal, if it has a point. */
  goal: TaxiPlace | null;
  /** Places the player knows, in the order they became known. */
  known: readonly TaxiPlace[];
  /** The flat, once known. */
  home: TaxiPlace | null;
  /** Where the player stands. */
  here: TaxiPoint;
  /** Places nearer than this are left out, metres. */
  hereM: number;
  max: number;
  /**
   * Picker names by location number, over the world's own names (locations.json "Coworking"
   * reads "Cowork" in every list, as the story calls it). Default none.
   */
  names?: Readonly<Record<number, string>>;
}

function far(place: TaxiPoint, here: TaxiPoint, hereM: number): boolean {
  return Math.hypot(place.x - here.x, place.z - here.z) > hereM;
}

/**
 * Destinations: the goal first, then known places (nearest first), then home; each place once,
 * none within hereM of the player, at most max.
 */
export function taxiDestinations(input: DestinationInput): Destination[] {
  const out: Destination[] = [];
  const seen = new Set<string>();
  const key = (place: TaxiPlace): string =>
    place.nr !== null ? `nr${place.nr}` : `${Math.round(place.x)},${Math.round(place.z)}`;
  const push = (place: TaxiPlace, tag: Destination['tag']): void => {
    const k = key(place);
    if (seen.has(k) || !far(place, input.here, input.hereM)) return;
    seen.add(k);
    const name = (place.nr !== null ? input.names?.[place.nr] : undefined) ?? place.name;
    out.push({ ...place, name, tag });
  };
  if (input.goal) push(input.goal, 'goal');
  const homeNr = input.home?.nr ?? null;
  const rest = input.known
    .filter((place) => homeNr === null || place.nr !== homeNr)
    .map((place) => ({ place, d: Math.hypot(place.x - input.here.x, place.z - input.here.z) }))
    .sort((a, b) => a.d - b.d);
  // Home keeps a seat: the list never fills up without it.
  const room = Math.max(input.max - (input.home ? 1 : 0), 0);
  for (const { place } of rest) {
    if (out.length >= room) break;
    push(place, null);
  }
  if (input.home && out.length < input.max) push(input.home, 'home');
  return out.slice(0, input.max);
}

/** What the taxi remembers between visits. */
export interface TaxiSave {
  /** Known location numbers, in the order they became known. */
  known: number[];
  /** Rides taken. */
  rides: number;
  /** True once Senhor Tó said yes to sats (CONVINCE!); until then a call starts the talk. */
  talked: boolean;
  /** Rides paid in sats. */
  paid: number;
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

/** Parse the save; an empty one for anything unreadable. */
export function parseTaxiSave(text: string | null): TaxiSave {
  const empty: TaxiSave = { known: [], rides: 0, talked: false, paid: 0 };
  if (!text) return empty;
  try {
    const value = JSON.parse(text) as Partial<Record<keyof TaxiSave, unknown>>;
    const known = Array.isArray(value.known)
      ? [...new Set(value.known.filter((n): n is number => Number.isInteger(n)))]
      : [];
    return {
      known,
      rides: count(value.rides),
      talked: value.talked === true,
      paid: count(value.paid),
    };
  } catch {
    return empty;
  }
}

/** Add newly visited places: every place whose point lies within visitM of the player. */
export function visit(
  save: TaxiSave,
  places: readonly TaxiPlace[],
  at: TaxiPoint,
  visitM: number,
): boolean {
  let changed = false;
  for (const place of places) {
    if (place.nr === null || save.known.includes(place.nr)) continue;
    if (Math.hypot(place.x - at.x, place.z - at.z) <= visitM) {
      save.known.push(place.nr);
      changed = true;
    }
  }
  return changed;
}

/** Phase of a ride. */
export type RidePhase = 'idle' | 'picking' | 'waiting' | 'out' | 'ride' | 'in' | 'leaving';

/** Timing of a ride, seconds. */
export interface RideTiming {
  waitS: number;
  fadeS: number;
  rideS: number;
  leaveS: number;
}

/** What happened in one step of a ride. */
export type RideEvent =
  | { type: 'pulled-up' }
  | { type: 'black' }
  | { type: 'drop' }
  | { type: 'clear' }
  | { type: 'gone' };

/** The ride as a state machine. */
export interface Ride {
  readonly phase: RidePhase;
  /** Seconds in the current phase. */
  readonly phaseS: number;
  readonly destination: Destination | null;
  /** 0 clear .. 1 black. */
  readonly black: number;
  /** Open the picker; false while a ride runs. */
  pick(): boolean;
  /** Cancel the picker. */
  cancel(): void;
  /** Choose a destination: the taxi is on its way. */
  choose(destination: Destination): boolean;
  /** Space: skip the ride cut (and the rest of the wait). */
  skip(): void;
  step(dt: number): RideEvent[];
}

/** A new ride; idle until pick(). */
export function createRide(timing: RideTiming): Ride {
  let phase: RidePhase = 'idle';
  let phaseS = 0;
  let destination: Destination | null = null;

  function enter(next: RidePhase): void {
    phase = next;
    phaseS = 0;
  }

  return {
    get phase(): RidePhase {
      return phase;
    },
    get phaseS(): number {
      return phaseS;
    },
    get destination(): Destination | null {
      return destination;
    },
    get black(): number {
      const fade = Math.max(timing.fadeS, 1e-3);
      if (phase === 'out') return Math.min(phaseS / fade, 1);
      if (phase === 'ride') return 1;
      if (phase === 'in') return Math.max(1 - phaseS / fade, 0);
      return 0;
    },
    pick(): boolean {
      if (phase !== 'idle') return false;
      enter('picking');
      return true;
    },
    cancel(): void {
      if (phase === 'picking') enter('idle');
    },
    choose(next: Destination): boolean {
      if (phase !== 'picking') return false;
      destination = next;
      enter('waiting');
      return true;
    },
    skip(): void {
      if (phase === 'ride') phaseS = timing.rideS;
    },
    step(dt: number): RideEvent[] {
      if (!(dt > 0) || phase === 'idle' || phase === 'picking') return [];
      phaseS += dt;
      const events: RideEvent[] = [];
      if (phase === 'waiting' && phaseS >= timing.waitS) {
        events.push({ type: 'pulled-up' });
        enter('out');
      } else if (phase === 'out' && phaseS >= timing.fadeS) {
        events.push({ type: 'black' });
        enter('ride');
      } else if (phase === 'ride' && phaseS >= timing.rideS) {
        events.push({ type: 'drop' });
        enter('in');
      } else if (phase === 'in' && phaseS >= timing.fadeS) {
        events.push({ type: 'clear' });
        enter('leaving');
      } else if (phase === 'leaving' && phaseS >= timing.leaveS) {
        events.push({ type: 'gone' });
        destination = null;
        enter('idle');
      }
      return events;
    },
  };
}

/** Why the taxi cannot come, or null if it can. */
export type TaxiRefusal = 'locked' | 'riding' | 'busy' | 'noRoad' | 'nowhere';

/** Decide whether a call is answered. */
export function refusal(state: {
  unlocked: boolean;
  riding: boolean;
  busy: boolean;
  roadNear: boolean;
  destinations: number;
}): TaxiRefusal | null {
  if (!state.unlocked) return 'locked';
  if (state.busy) return 'busy';
  if (state.riding) return 'riding';
  if (!state.roadNear) return 'noRoad';
  if (state.destinations === 0) return 'nowhere';
  return null;
}

/**
 * True when the rank offers its call: idle at a rank on foot, and nothing else holds the player.
 * A story beat or a dialogue (the move-in at the flat door, a talk, a card) is `held`, so the
 * prompt line keeps its one next step instead of offering a ride nobody asked for.
 */
export function rankCallOffered(state: {
  idle: boolean;
  nearRank: boolean;
  riding: boolean;
  held: boolean;
}): boolean {
  return state.idle && state.nearRank && !state.riding && !state.held;
}

/** True where the taxi last set the player down: it found the way in once, so it comes again. */
export function atLastDrop(at: TaxiPoint, drop: TaxiPoint | null, withinM: number): boolean {
  return drop !== null && Math.hypot(at.x - drop.x, at.z - drop.z) <= withinM;
}

/** Where a taxi stops: the point and the way along its road or lane (unit vector). */
export interface TaxiStop extends TaxiPoint {
  dx: number;
  dz: number;
  /** On a staged lane off the street graph (the Câmara deck): no streets lead there. */
  staged?: boolean;
}

/** What a pickup can stop on, nearest first. */
export interface PickupInput {
  at: TaxiPoint;
  /** A staged lane that serves a call from here (world/stage taxiStop), or null. */
  lane: TaxiStop | null;
  /** A taxi road within pickup reach, or null. */
  road: TaxiStop | null;
  /** Where the taxi last set the player down; a call within dropM of it is answered there. */
  lastDrop: TaxiPoint | null;
  dropM: number;
  /** The taxi road at a point, for the last drop-off. */
  roadAt(at: TaxiPoint): TaxiStop | null;
}

/**
 * Where the taxi stops for a call: a staged lane first, then a road in reach, then the road at
 * the last drop-off while the player still stands there (the Lido); null if no taxi can come.
 */
export function pickupStop(input: PickupInput): TaxiStop | null {
  if (input.lane) return { ...input.lane, staged: true };
  if (input.road || !atLastDrop(input.at, input.lastDrop, input.dropM)) return input.road;
  return input.lastDrop ? input.roadAt(input.lastDrop) : null;
}

/**
 * How the taxi pulls up: the last m metres of the streets if they lead to the stop, else
 * straight in along its road or lane from m metres behind. A staged lane never takes the
 * streets: they end at the bay, far from the lane.
 */
export function approachPath(
  stop: TaxiStop,
  streets: readonly TaxiPoint[] | null,
  m: number,
): TaxiPoint[] {
  if (!stop.staged && streets && usablePath(streets, m)) return pathEnd(streets, m);
  return [along(stop, { x: -stop.dx, z: -stop.dz }, m), { x: stop.x, z: stop.z }];
}

/** A spot a taxi can stop at; a call is answered within reachM of it, metres. */
export interface PickupSpot extends TaxiPoint {
  reachM: number;
}

/**
 * Where to walk after "no road here": the nearer of the nearest taxi road and the last
 * drop-off, each with the distance from which a call works; null when neither is known.
 */
export function nearestPickup(
  at: TaxiPoint,
  road: TaxiPoint | null,
  drop: TaxiPoint | null,
  reach: { roadM: number; dropM: number },
): PickupSpot | null {
  const spots: PickupSpot[] = [];
  if (road) spots.push({ x: road.x, z: road.z, reachM: reach.roadM });
  if (drop) spots.push({ x: drop.x, z: drop.z, reachM: reach.dropM });
  const away = (spot: PickupSpot): number => Math.hypot(spot.x - at.x, spot.z - at.z) - spot.reachM;
  return spots.sort((a, b) => away(a) - away(b))[0] ?? null;
}

/** Point a length along a road from p in the direction (dx, dz), metres. */
export function along(p: TaxiPoint, dir: TaxiPoint, m: number): TaxiPoint {
  return { x: p.x + dir.x * m, z: p.z + dir.z * m };
}

/** Length of a polyline, metres. */
function pathLength(points: readonly TaxiPoint[]): number {
  let m = 0;
  for (let i = 1; i < points.length; i += 1) {
    m += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return m;
}

/** The first m metres of a polyline (the last point cut in between). */
export function pathStart(points: readonly TaxiPoint[], m: number): TaxiPoint[] {
  if (points.length === 0) return [];
  const out: TaxiPoint[] = [{ ...points[0] }];
  let left = Math.max(m, 0);
  for (let i = 1; i < points.length && left > 0; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const step = Math.hypot(b.x - a.x, b.z - a.z);
    if (step >= left) {
      const k = step > 0 ? left / step : 0;
      out.push({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
      return out;
    }
    out.push({ ...b });
    left -= step;
  }
  return out;
}

/** The last m metres of a polyline, in its own direction. */
export function pathEnd(points: readonly TaxiPoint[], m: number): TaxiPoint[] {
  return pathStart([...points].reverse(), m).reverse();
}

/** Where a car is at share t (0..1) of a polyline, heading along it (atan2(dx, dz)). */
export function poseOnPath(
  points: readonly TaxiPoint[],
  t: number,
): (TaxiPoint & { heading: number }) | null {
  if (points.length === 0) return null;
  if (points.length === 1) return { ...points[0], heading: 0 };
  const total = pathLength(points);
  let left = Math.min(Math.max(t, 0), 1) * total;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const step = Math.hypot(b.x - a.x, b.z - a.z);
    if (step <= 1e-6) continue;
    if (left <= step || i === points.length - 1) {
      const k = Math.min(left / step, 1);
      return {
        x: a.x + (b.x - a.x) * k,
        z: a.z + (b.z - a.z) * k,
        heading: Math.atan2(b.x - a.x, b.z - a.z),
      };
    }
    left -= step;
  }
  const last = points[points.length - 1];
  return { ...last, heading: 0 };
}

/** True when a road route is a sensible drive for a stretch of about m metres. */
export function usablePath(points: readonly TaxiPoint[] | null, m: number): boolean {
  return points !== null && points.length >= 2 && pathLength(points) >= m * 0.8;
}

/** The number keys of a picker with count places: "1", "1–3"; empty without places. */
export function pickerKeys(count: number): string {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return '';
  return n === 1 ? '1' : `1–${n}`;
}
