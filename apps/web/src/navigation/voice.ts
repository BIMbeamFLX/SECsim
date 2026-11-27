/**
 * Who says what when on a ride: line selection without repeats in a row, the landmark at a turn,
 * a priority queue for the subtitle box (turn calls win, banter waits) and the banter clock.
 * Pure, no DOM; tested in node.
 */
import {
  ARRIVE,
  BANTER,
  CALLS,
  COMBO_CALLS,
  type Exchange,
  LANDMARK_KINDS,
  LANDMARK_M,
  LANDMARK_PLACE_M,
  LANDMARK_PLACES,
  type LineDef,
  MISSED,
  RECALC,
  TURN_AROUND,
  TURN_WORDS,
  VOICE,
  WRONG_WAY,
} from './lines.data';
import type { Manoeuvre, NavPoint } from './route';

/** Random numbers in [0, 1). */
export type Random = () => number;

/** Values for the placeholders of a line. */
export type LineVars = Partial<Record<'turn' | 'Turn' | 'dir' | 'm' | 'landmark' | 'street'
  | 'then' | 'place', string>>;

/** Fill the placeholders; null if one of them has no value. */
export function fillLine(text: string, vars: LineVars): string | null {
  let missing = false;
  const out = text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = vars[name as keyof LineVars];
    if (value === undefined || value === '') missing = true;
    return value ?? '';
  });
  return missing ? null : out;
}

/** What a pool remembers: the line said last and the lines said on this ride. */
export interface LineMemory {
  last: string | null;
  used: Set<string>;
}

export function createLineMemory(): LineMemory {
  return { last: null, used: new Set() };
}

/**
 * Pick a line whose placeholders all fill and that passes `accept`: never the one said last,
 * unused ones first (the pool starts over once all were said). Null if nothing fits.
 */
export function pickLine(
  pool: readonly LineDef[],
  vars: LineVars,
  memory: LineMemory,
  random: Random,
  accept: (line: LineDef) => boolean = () => true,
): { line: LineDef; text: string } | null {
  const fitting = pool
    .filter(accept)
    .map((line) => ({ line, text: fillLine(line.text, vars) }))
    .filter((item): item is { line: LineDef; text: string } => item.text !== null);
  if (fitting.length === 0) return null;
  const notLast = fitting.filter((item) => item.line.id !== memory.last);
  const choices = notLast.length > 0 ? notLast : fitting;
  let fresh = choices.filter((item) => !memory.used.has(item.line.id));
  if (fresh.length === 0) {
    for (const item of choices) memory.used.delete(item.line.id);
    fresh = choices;
  }
  const pick = fresh[Math.min(Math.floor(random() * fresh.length), fresh.length - 1)];
  memory.last = pick.line.id;
  memory.used.add(pick.line.id);
  return pick;
}

/** Distance as said in a call: rounded to 10 m. */
export function spokenDistance(metres: number): string {
  return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A named thing Gigi can point at. */
export interface Landmark extends NavPoint {
  name: string;
  /** Places of the world are better known than OSM features. */
  place: boolean;
}

/** World places and OSM features that make landmarks (see LANDMARK_PLACES and LANDMARK_KINDS). */
export function collectLandmarks(
  places: readonly { nr: number; x: number; z: number }[],
  pois: readonly { kind: string; x: number; z: number }[],
): Landmark[] {
  const out: Landmark[] = [];
  for (const place of places) {
    const name = LANDMARK_PLACES[place.nr];
    if (name) out.push({ name, x: place.x, z: place.z, place: true });
  }
  for (const poi of pois) {
    const name = LANDMARK_KINDS[poi.kind];
    if (name) out.push({ name, x: poi.x, z: poi.z, place: false });
  }
  return out;
}

/** The landmark Gigi names at a point: the nearest place, else the nearest feature; or null. */
export function landmarkAt(landmarks: readonly Landmark[], at: NavPoint): Landmark | null {
  let place: { item: Landmark; d: number } | null = null;
  let feature: { item: Landmark; d: number } | null = null;
  for (const item of landmarks) {
    const d = Math.hypot(item.x - at.x, item.z - at.z);
    if (item.place) {
      if (d <= LANDMARK_PLACE_M && (!place || d < place.d)) place = { item, d };
    } else if (d <= LANDMARK_M && (!feature || d < feature.d)) feature = { item, d };
  }
  return place?.item ?? feature?.item ?? null;
}

/** Text of a turn call; landmark lines first, then street lines, then the rest. */
export function callLine(
  manoeuvre: Manoeuvre,
  distanceM: number,
  landmark: string | null,
  then: Manoeuvre | undefined,
  memory: LineMemory,
  random: Random,
): string | null {
  return callLineParts(manoeuvre, distanceM, landmark, then, memory, random)?.text ?? null;
}

/** A call line said later: its text with the distance as it is then. */
export function refillCall(parts: { template: string; vars: LineVars }, distanceM: number): string {
  return fillLine(parts.template, { ...parts.vars, m: spokenDistance(distanceM) }) ?? '';
}

/** callLine with its template and values, so a call that waited can say the new distance. */
export function callLineParts(
  manoeuvre: Manoeuvre,
  distanceM: number,
  landmark: string | null,
  then: Manoeuvre | undefined,
  memory: LineMemory,
  random: Random,
): { text: string; template: string; vars: LineVars } | null {
  const words = TURN_WORDS[manoeuvre.kind];
  if (!words) return null;
  const vars: LineVars = {
    turn: words.turn,
    Turn: capitalise(words.turn),
    dir: words.dir,
    m: spokenDistance(distanceM),
    ...(landmark ? { landmark } : {}),
    ...(manoeuvre.street ? { street: manoeuvre.street } : {}),
  };
  if (then) {
    const second = TURN_WORDS[then.kind];
    if (second) {
      const comboVars = { ...vars, then: second.turn };
      const combo = pickLine(COMBO_CALLS, comboVars, memory, random);
      if (combo) return { text: combo.text, template: combo.line.text, vars: comboVars };
    }
  }
  const kindFits = (line: LineDef): boolean =>
    line.kinds === undefined || line.kinds.includes(manoeuvre.kind);
  // Special lines for hairpins and gentle bends come first when they exist.
  const special = (line: LineDef): boolean => line.kinds !== undefined && kindFits(line);
  const tiers: ((line: LineDef) => boolean)[] = [
    special,
    (line) => kindFits(line) && line.text.includes('{landmark}'),
    (line) => kindFits(line) && line.text.includes('{street}'),
    (line) => kindFits(line) && line.kinds === undefined,
  ];
  for (const accept of tiers) {
    // A special line only for some of the hairpins, so they do not all sound alike.
    if (accept === special && random() < 0.5) continue;
    const pick = pickLine(CALLS, vars, memory, random, accept);
    if (pick) return { text: pick.text, template: pick.line.text, vars };
  }
  return null;
}

/** Event lines by event type. */
export const EVENT_POOLS = {
  missed: MISSED,
  'wrong-way': WRONG_WAY,
  'turn-around': TURN_AROUND,
  recalc: RECALC,
  arrive: ARRIVE,
} as const;

/**
 * Text of an event line; arrive lines for the goal first. A line with `kinds` is only said
 * for those manoeuvres ("Left means left" only after a missed left).
 */
export function eventLine(
  type: keyof typeof EVENT_POOLS,
  goal: { id: string | null; label: string | null },
  memory: LineMemory,
  random: Random,
  kind?: string,
): string | null {
  const vars: LineVars = goal.label ? { place: goal.label } : {};
  const pool = EVENT_POOLS[type];
  const kindFits = (line: LineDef): boolean =>
    line.kinds === undefined || (kind !== undefined && line.kinds.includes(kind));
  if (type === 'arrive' && goal.id) {
    const own = pickLine(pool, vars, memory, random,
      (line) => line.goal === goal.id && kindFits(line));
    if (own) return own.text;
  }
  return pickLine(pool, vars, memory, random,
    (line) => line.goal === undefined && kindFits(line))?.text ?? null;
}

/**
 * Which landmarks a ride has named: one name at most VOICE.landmarkMaxPerRide times and not
 * within the last VOICE.landmarkRecentCalls calls ("the museum" is half of Funchal).
 */
export interface LandmarkMemory {
  /** The landmark name to say for a call, or null (the call names the street instead). */
  pick(found: string | null): string | null;
  reset(): void;
}

export function createLandmarkMemory(): LandmarkMemory {
  const counts = new Map<string, number>();
  let recent: (string | null)[] = [];
  return {
    pick(found: string | null): string | null {
      const ok = found !== null && !recent.includes(found) &&
        (counts.get(found) ?? 0) < VOICE.landmarkMaxPerRide;
      const said = ok ? found : null;
      if (said) counts.set(said, (counts.get(said) ?? 0) + 1);
      recent.push(said);
      recent = recent.slice(-VOICE.landmarkRecentCalls);
      return said;
    },
    reset(): void {
      counts.clear();
      recent = [];
    },
  };
}

/** The banter stage of the nth ride with Gigi. */
export function banterStage(ridesDone: number): 0 | 1 | 2 {
  const table = VOICE.stageByRide;
  return table[Math.min(Math.max(Math.floor(ridesDone), 0), table.length - 1)];
}

/**
 * Banter of one ride: exchanges of the stage in random order, never one twice; once the stage
 * runs out, the nearest other stage. Null when every exchange was played.
 */
export function createBanterDeck(
  stage: 0 | 1 | 2,
  random: Random,
  pool: readonly Exchange[] = BANTER,
): BanterDeck {
  const played = new Set<string>();
  const order = [stage, ...[0, 1, 2].filter((s) => s !== stage)
    .sort((a, b) => Math.abs(a - stage) - Math.abs(b - stage))];
  return {
    draw(): Exchange | null {
      for (const s of order) {
        const open = pool.filter((item) => item.stage === s && !played.has(item.id));
        if (open.length === 0) continue;
        return open[Math.min(Math.floor(random() * open.length), open.length - 1)];
      }
      return null;
    },
    mark(id: string): void {
      played.add(id);
    },
    played,
  };
}

/** The banter of one ride. */
export interface BanterDeck {
  /** An exchange not played on this ride (its stage first), or null; not marked yet. */
  draw(): Exchange | null;
  /** The exchange was played. */
  mark(id: string): void;
  readonly played: ReadonlySet<string>;
}

/** Seconds a subtitle stays (same rule as the story's lines). */
export type Duration = (text: string) => number;

/** One line in the queue. */
export interface QueuedLine {
  speaker: string;
  text: string;
  /** Higher wins: call 3, event 2, story line 1.5, banter 1. */
  priority: number;
  /** Lines of one exchange share a group: cut the question and the answer goes too. */
  group?: string;
  /** Dropped when it waited longer than this, seconds. */
  maxWaitS?: number;
  /** What kind of line it is (call, banter, ...), passed on to `say`. */
  tag?: string;
  /** Asked right before the line shows: false drops it (a call for a turn of an old route). */
  valid?: () => boolean;
  /**
   * A call that can let a running exchange finish (question and answer) until this says it
   * must be said now; without it, a call or event cuts banter at once.
   */
  urgent?: () => boolean;
  /** The text as it is right when the line shows (a call's distance after it waited). */
  refresh?: () => string;
}

/** The subtitle queue of the navigation. */
export interface VoiceQueue {
  push(line: QueuedLine): void;
  update(dt: number): void;
  /** Drop waiting lines (not the one showing) that match. */
  drop(match: (line: QueuedLine) => boolean): void;
  /** True while a line shows or waits. */
  readonly busy: boolean;
  /** Seconds until the queue is quiet, roughly. */
  busyS(): number;
  clear(): void;
}

/**
 * Create the queue. `say` shows a line for its seconds; `externalS` reports the seconds left of
 * a line someone else (the story) put up, which the queue waits for unless it outranks banter.
 */
export function createVoiceQueue(
  say: (speaker: string, text: string, seconds: number, tag?: string) => void,
  duration: Duration,
  externalS: () => number = () => 0,
): VoiceQueue {
  let current: (QueuedLine & { leftS: number }) | null = null;
  let gapS = 0;
  let queue: (QueuedLine & { waitedS: number; order: number; base: number })[] = [];
  let order = 0;
  /** Group of the exchange under way (its answer may still wait). */
  let openGroup: string | undefined;

  function show(line: QueuedLine): void {
    const text = line.refresh ? line.refresh() : line.text;
    const seconds = duration(text);
    say(line.speaker, text, seconds, line.tag);
    current = { ...line, text, leftS: seconds };
    gapS = VOICE.gapS;
    openGroup = line.group;
    // The rest of an exchange follows right away or not at all: only a turn call goes first.
    if (line.group !== undefined) {
      for (const item of queue) {
        if (item.group !== line.group) continue;
        item.priority = Math.max(item.priority, VOICE.replyPriority);
        item.maxWaitS = item.waitedS + seconds + VOICE.gapS + VOICE.replyGapMaxS;
      }
    }
  }

  /** A waiting call that may still let the exchange finish. */
  const patient = (item: QueuedLine): boolean => item.urgent !== undefined && !item.urgent();

  function nextQueued(): (typeof queue)[number] | undefined {
    queue.sort((a, b) => b.priority - a.priority || a.order - b.order);
    // The answer of the exchange under way goes first while the calls before it can wait.
    if (openGroup !== undefined) {
      const answer = queue.findIndex((item) => item.group === openGroup);
      if (answer > 0 && queue.slice(0, answer).every(patient)) {
        return queue.splice(answer, 1)[0];
      }
    }
    return queue.shift();
  }

  /** Cut the line showing for this one; a cut question takes its answer along. */
  function cutFor(line: QueuedLine): void {
    const cut = current?.group;
    if (cut !== undefined) queue = queue.filter((item) => item.group !== cut);
    openGroup = undefined;
    show(line);
  }

  /** Drop a line and the rest of its exchange. */
  function dropWithGroup(item: QueuedLine): void {
    queue = queue.filter((other) => other !== item &&
      (item.group === undefined || other.group !== item.group));
  }

  return {
    push(line: QueuedLine): void {
      // Only a call or an event cuts a line short; a story line waits like everyone else. A
      // call that is not urgent yet lets a running exchange or story line finish first.
      if (current && line.priority > current.priority && line.priority >= 2 &&
        !(current.priority < 2 && patient(line))) {
        cutFor(line);
        return;
      }
      queue.push({ ...line, waitedS: 0, order: order++, base: line.priority });
    },
    drop(match: (line: QueuedLine) => boolean): void {
      queue = queue.filter((item) => !match(item));
    },
    update(dt: number): void {
      for (const item of queue) item.waitedS += dt;
      const expired = new Set(
        queue.filter((item) => item.waitedS > (item.maxWaitS ?? Infinity))
          .map((item) => item.group ?? item),
      );
      queue = queue.filter((item) => !expired.has(item.group ?? item));
      // A waiting call became urgent while banter or a story line runs: cut it now.
      if (current && current.priority < 2) {
        const urgent = queue
          .filter((item) => item.urgent?.() === true && item.priority > (current?.priority ?? 0))
          .sort((a, b) => b.priority - a.priority || a.order - b.order)[0];
        if (urgent) {
          queue = queue.filter((item) => item !== urgent);
          if (!urgent.valid || urgent.valid()) {
            cutFor(urgent);
            return;
          }
        }
      }
      if (current) {
        current.leftS -= dt;
        if (current.leftS > 0) return;
        current = null;
      }
      if (gapS > 0) {
        gapS -= dt;
        return;
      }
      for (;;) {
        if (queue.length === 0) return;
        const top = queue.reduce((a, b) => (b.priority > a.priority ? b : a));
        // Someone else speaks: only a turn call or an event talks over a story line.
        if (externalS() > 0 && top.base < 2) return;
        const next = nextQueued();
        if (!next) return;
        if (next.valid && !next.valid()) {
          dropWithGroup(next);
          continue;
        }
        show(next);
        return;
      }
    },
    get busy(): boolean {
      return current !== null || queue.length > 0;
    },
    busyS(): number {
      const waiting = queue.reduce((sum, item) => sum + duration(item.text) + VOICE.gapS, 0);
      return (current?.leftS ?? 0) + waiting;
    },
    clear(): void {
      current = null;
      queue = [];
      gapS = 0;
      openGroup = undefined;
    },
  };
}

/** When the next exchange is due: seconds of riding between exchanges. */
export interface BanterClock {
  /** Count riding time; true once an exchange is due. */
  tick(dt: number, moving: boolean): boolean;
  /** An exchange started: wait the next gap. */
  played(): void;
  reset(): void;
}

export function createBanterClock(random: Random): BanterClock {
  const [lo, hi] = VOICE.banterGapS;
  let waitS: number = VOICE.banterFirstS;
  return {
    tick(dt: number, moving: boolean): boolean {
      if (moving) waitS -= dt;
      return waitS <= 0;
    },
    played(): void {
      waitS = lo + (hi - lo) * random();
    },
    reset(): void {
      waitS = VOICE.banterFirstS;
    },
  };
}
