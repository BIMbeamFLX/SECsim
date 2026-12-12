/**
 * The story director: runs the objective chain, plays beats and moves the NPCs.
 * Everything it touches comes in through ports, so the whole flow runs in node tests.
 */
import type { W1Flags } from '../week1/flags';
import type { GoalVerb } from '../ui/iconSlots';
import { BEATS, GUARD, GUARD_LINES, ITEMS, OBJECTIVES, STORY } from './data';
import {
  type BeatDef,
  type ChainEvent,
  type Exchange,
  createGuardState,
  createObjectiveChain,
  doorOffset,
  type GroundPoint,
  lineSeconds,
  type ObjectiveChain,
  type ObjectiveDef,
  type ObjectiveTarget,
  parseStoredObjective,
  respawnPoint,
  type ShotSubject,
  stepGuard,
  stepsBetween,
  type WallSpot,
} from './logic';

/** NPC control the director needs. */
export interface StoryNpcs {
  setHidden(id: string, hidden: boolean): boolean;
  /** Move an NPC to the nearest free ground at (x, z); facing in radians, 0 looks +z. */
  moveTo(id: string, x: number, z: number, facing?: number): boolean;
  /** Back to the place its definition gives. */
  home(id: string): boolean;
  position(id: string): GroundPoint | null;
}

/** What a toast announces; it picks the toast's icon (ui/iconSlots.ts). */
export type ToastKind = 'newItem' | 'taxiUnlocked';

/** Screen output of the story. */
export interface StoryUi {
  /** A headless director without a choice surface continues on the neutral path. */
  ask?(speaker: string, text: string, replies: Exchange['replies'],
    evidence?: Exchange['evidence'], recalled?: boolean): void;
  dismiss?(): void;
  say(speaker: string, text: string, seconds: number): void;
  /** A toast; without a kind it shows the plain spark. */
  toast(title: string, note: string, seconds: number, kind?: ToastKind): void;
  /** Compact HUD: one goal line only; quietS hides even that for a moment. */
  setCompact(compact: boolean, quietS: number): void;
}

/** Everything the director acts on. */
export interface StoryPorts {
  npcs: StoryNpcs;
  ui: StoryUi;
  memory?: Pick<W1Flags, 'has' | 'set'>;
  /** Arrival point of a location number (as teleport uses), or null. */
  arrivalOf(nr: number): GroundPoint | null;
  /** Named spot reported by a layer, e.g. "tableTennis"; null until it is loaded. */
  spot(name: string): GroundPoint | null;
  /** Take Gigi out of the trailer; where he can stand, or null without a trailer. */
  dropPassenger(): GroundPoint | null;
  /** Get the player off the scooter (it stays parked); optional. */
  park?(): void;
  /** The flat's door, if a wall for it was found. */
  door: { readonly spot: WallSpot | null; open(): void };
  beacon: { show(def: ObjectiveDef, at: GroundPoint): void; hide(): void };
  /** Hide the place labels of these location numbers while a beacon names the place. */
  suppressLabels(nrs: readonly number[]): void;
  load(): string | null;
  save(id: string): void;
  /**
   * Optional: hand a leash line to the navigation's subtitle queue, where it waits its turn.
   * Without it the line is said at once.
   */
  guardVoice?(speaker: string, text: string): void;
  /** Optional: where "back on track" lands on the route, beforeM short of the goal. */
  respawnAt?(objectiveId: string, beforeM: number): (GroundPoint & { yaw: number }) | null;
  /** Optional: a beat action the game runs itself ("sleep", "wake"); unknown ones are ignored. */
  act?(action: string): void;
  /** Optional: put the player on foot here, the camera at this yaw; a reload at the flat. */
  placePlayer?(x: number, z: number, yaw: number): void;
  /** Optional: set the sky's hour; a reload or a jump to a step with `hours`. */
  setTime?(hours: number): void;
}

/** Player state per frame. */
export interface StoryPlayer extends GroundPoint {
  speed: number;
  riding: boolean;
  /** Throttle or forward input, -1..1; the guard reads it to tell a stuck scooter. */
  throttle?: number;
}

/** State of the story for the debug API and tests. */
export interface StoryState {
  phase: ObjectiveChain['phase'];
  objective: string | null;
  beat: string | null;
  flags: string[];
  gigiInTrailer: boolean;
  /** Subject the camera frames during a beat, or null while the player owns the view. */
  shot: ShotSubject | null;
  /** The objective that follows the playing beat, or null (no beat, or none follows). */
  next: string | null;
  /** Story day ("sunday", "monday"), or "" before the first dated objective. */
  day: string;
}

/** The active objective as the HUD, the navigation and the taxi see it. */
export interface StoryObjective {
  id: string;
  /** Name plate of the goal, e.g. "Your flat". */
  label: string;
  text: string;
  /** Straight-line distance to the target, metres; NaN while it is unknown. */
  distanceM: number;
  x?: number;
  z?: number;
  /** True while the taxi is the step (ObjectiveDef.taxi): the text names it, no way on foot. */
  byTaxi?: boolean;
  /** 'beacon': someone leads the way (ObjectiveDef.guide): no route line, chevron or turns. */
  guide?: 'beacon';
  /** What the player does there: the goal chip's icon (ObjectiveDef.verb). */
  verb?: GoalVerb;
}

/** The running story. */
export interface StoryDirector {
  /**
   * The intro handover set the first goal, the ride to the flat; flatmates are inside. On the
   * Sunday arrival the player rides alone (withGigi false); Gigi in the trailer is for later.
   */
  beginRide(withGigi?: boolean): void;
  /** Control is handed over: the HUD starts compact. */
  beginPlay(): void;
  /** Show a hint line (e.g. the controls) for a few seconds. */
  hint(text: string, seconds?: number): void;
  say(speaker: string, text: string): void;
  /**
   * One frame. `muted` (an outing runs) silences what guides, the leash line, its camera turn
   * and "back on track"; unlike `cinematic` it leaves reach, beats and hints running.
   */
  update(dt: number, player: StoryPlayer, cinematic: boolean, muted?: boolean): void;
  /** Active objective with its distance, for the HUD; null if none. */
  objective(): StoryObjective | null;
  /**
   * The goal chip's next step while a beat plays (the objective after it, no distance), so the
   * chip is never empty; null when an objective is active or nothing follows.
   */
  upcoming(): StoryObjective | null;
  /** E pressed: ends a "use" objective (the bed) in range; false if nothing took it. */
  use(): boolean;
  /** What E does at a "use" objective in range ("E: go to bed"), or null. */
  usePrompt(): string | null;
  /** Story day ("sunday", "monday"), or "" before the first dated objective. */
  day(): string;
  /** A scene outside the chain moved the calendar (the lock-in's show plays on Friday). */
  setDay(day: string): void;
  /** True once the objective id has been reached (or a later one runs). */
  passed(id: string): boolean;
  /** Skip the rest of a playing beat: its actions run, its lines are dropped. */
  skipBeat(): boolean;
  reply(index: 0 | 1): boolean;
  /** Move to the next line, keeping any intervening actions in order. */
  nextLine(): boolean;
  canAdvance(): boolean;
  /** A leash line asked the camera to look at this point; null once read. */
  takeTurn(): GroundPoint | null;
  /** "Back on track" is on offer: where it would put the player, facing the goal. */
  lost(): (GroundPoint & { yaw: number }) | null;
  /** The player took "back on track": the leash restarts from there. */
  respawned(): void;
  /** Hint line for the HUD prompt slot, or null. */
  prompt(): string | null;
  /** Subject the camera should frame now, or null: the player owns the view. */
  shot(): ShotSubject | null;
  /** True while a beat plays: the cast speaks, so nobody offers a talk. */
  scripted(): boolean;
  /** End an objective from outside, e.g. after a match; false if it is not active. */
  complete(id: string): boolean;
  /** Start a later objective from outside (a cheat, a migrated week); false if refused. */
  jump(id: string): boolean;
  /**
   * Call back each time an objective starts, right after its id is saved; any number of
   * listeners (the quest log, the parts of week 1), in the order they subscribed. Returns the
   * unsubscribe. A listener must not move the story.
   */
  onStart(listener: (id: string) => void): () => void;
  state(): StoryState;
}

/** Content of a story, replaceable in tests. */
export interface StoryContent {
  objectives: readonly ObjectiveDef[];
  beats: readonly BeatDef[];
}

const DEFAULT_CONTENT: StoryContent = {
  objectives: OBJECTIVES,
  beats: BEATS,
};
const FLATMATES = ['brainorb', 'franchovy'] as const;
const DONE = 'done';

/** Create the director; flatmates are placed at the flat's door right away. */
export function createStoryDirector(
  ports: StoryPorts,
  content: StoryContent = DEFAULT_CONTENT,
): StoryDirector {
  const chain = createObjectiveChain(content.objectives);
  const beats = new Map(content.beats.map((beat) => [beat.id, beat]));
  const flags = new Set<string>();
  const player: StoryPlayer = { x: Number.NaN, z: Number.NaN, speed: 0, riding: false };
  let begun = false;
  let calmS = 0;
  let hintText: string | null = null;
  let hintS = 0;
  let beatT = 0;
  let question: Exchange | null = null;
  let reactionS = 0;
  let gigiInTrailer = false;
  let beaconAt: GroundPoint | null = null;
  let beaconFor: string | null = null;
  let shot: ShotSubject | null = null;
  let guard = createGuardState();
  let lostAt: (GroundPoint & { yaw: number }) | null = null;
  let turnTo: GroundPoint | null = null;
  const order = content.objectives.map((def) => def.id);
  let reachedIndex = -1;
  let day = '';
  const listeners = new Set<(id: string) => void>();
  const defs = new Map(content.objectives.map((def) => [def.id, def]));

  placeFlatmates();

  function placeFlatmates(): void {
    const door = ports.door.spot;
    if (!door) return;
    const fx = Math.sin(door.yaw);
    const fz = Math.cos(door.yaw);
    FLATMATES.forEach((id, i) => {
      const side = (i === 0 ? -0.5 : 0.5) * STORY.flatmateApartM;
      const x = door.x + fx * STORY.flatmateFrontM - fz * side;
      const z = door.z + fz * STORY.flatmateFrontM + fx * side;
      ports.npcs.moveTo(id, x, z, door.yaw);
    });
  }

  function resolve(target: ObjectiveTarget): GroundPoint | null {
    if (target.kind === 'location') return ports.arrivalOf(target.nr);
    if (target.kind === 'spot') return ports.spot(target.name);
    if (target.kind === 'point') return { x: target.x, z: target.z };
    if (target.kind === 'door') {
      const door = ports.door.spot;
      return door ? doorOffset(door, target.frontM, target.sideM) : null;
    }
    if (target.kind === 'none') return null;
    return ports.npcs.position(target.id);
  }

  function say(speaker: string, text: string): void {
    ports.ui.say(speaker, text, lineSeconds(text));
  }

  function handle(events: readonly ChainEvent[]): void {
    // Every change of objective or beat hands the camera back first.
    if (events.length > 0) shot = null;
    for (const event of events) {
      if (event.type === 'start') {
        const def = chain.active;
        guard = createGuardState();
        lostAt = null;
        turnTo = null;
        reachedIndex = Math.max(reachedIndex, order.indexOf(event.id) - 1);
        if (def?.day !== undefined) day = def.day;
        // The bakery and workshop can finish live, via a shortcut, or on a reload.
        // All three paths must enter the kick-off, match and demo at their scheduled hour.
        if (def?.hours !== undefined &&
          ['hear-kickoff', 'play-match', 'demo-w1'].includes(event.id)) {
          ports.setTime?.(def.hours);
        }
        // A step without a beat starts the next one at once: the old ring and label go first,
        // or "Lock-in" stays on the annex door after the brew (repair round 1).
        ports.beacon.hide();
        beaconAt = null;
        beaconFor = null;
        ports.save(event.id);
        ports.suppressLabels(def?.target.kind === 'location' ? [def.target.nr] : []);
        for (const listener of [...listeners]) listener(event.id);
      } else if (event.type === 'reach') {
        reachedIndex = Math.max(reachedIndex, order.indexOf(event.id));
        lostAt = null;
      } else if (event.type === 'beat') {
        beatT = 0;
        ports.beacon.hide();
        ports.suppressLabels([]);
        beaconFor = null;
      } else if (event.type === 'done') {
        ports.beacon.hide();
        ports.suppressLabels([]);
        ports.save(DONE);
      }
    }
  }

  function startAt(id: string): void {
    begun = true;
    handle(chain.start(id));
  }

  /**
   * A step started out of order (a reload, a jump): its sky hour, and the player where it
   * starts: at its startAt, or in front of the flat's door, facing it.
   */
  function settle(id: string): void {
    const def = defs.get(id);
    if (def?.hours !== undefined) ports.setTime?.(def.hours);
    const door = ports.door.spot;
    if (def?.startAt) {
      ports.placePlayer?.(def.startAt.x, def.startAt.z, def.startAt.yaw);
    } else if (def?.resumeAtDoor && door) {
      const at = doorOffset(door, STORY.resumeFrontM);
      ports.placePlayer?.(at.x, at.z, door.yaw);
    }
  }

  /** A reload: the step starts where it starts; at the flat the flatmates are home. */
  function resumeAt(id: string): void {
    // As with jump(), let the incoming scene decide which flatmates it needs.
    showDoorHosts(id === 'catch-key');
    startAt(id);
    settle(id);
  }

  /** Only the fob handover uses the street figures. Dinner has its own indoor cast. */
  function showDoorHosts(visible: boolean): void {
    for (const mate of FLATMATES) ports.npcs.setHidden(mate, !visible);
  }

  /** Distance from the player to the active objective's target, metres; NaN without one. */
  function toTarget(): number {
    const def = chain.active;
    const target = def ? resolve(def.target) : null;
    return target ? Math.hypot(player.x - target.x, player.z - target.z) : Number.NaN;
  }

  function beside(point: GroundPoint): GroundPoint {
    return { x: point.x + STORY.gigiSideM, z: point.z };
  }

  function runAction(action: string): void {
    if (action === 'gigi-off') {
      const spot = ports.dropPassenger() ?? beside(player);
      const facing = Math.atan2(player.x - spot.x, player.z - spot.z);
      ports.npcs.moveTo('gigi', spot.x, spot.z, Number.isFinite(facing) ? facing : 0);
      ports.npcs.setHidden('gigi', false);
      gigiInTrailer = false;
      flags.add('gigi-dropped');
      flags.add('gigi-away');
    } else if (action === 'park') {
      ports.park?.();
    } else if (action === 'door-open') {
      ports.door.open();
      showDoorHosts(true);
    } else if (action === 'details-on') {
      ports.ui.setCompact(false, 0);
    } else if (action === 'to-table') {
      showDoorHosts(false);
    } else {
      // An item shows its toast, and the game still hears the action (a part sets its flag).
      const item = ITEMS[action];
      if (item) ports.ui.toast(item.title, item.note, STORY.toastS, 'newItem');
      ports.act?.(action);
    }
  }

  function reply(index: 0 | 1): boolean {
    if (!question) return false;
    const answer = question.replies[index];
    question = null;
    if (answer.remember) ports.memory?.set(answer.remember);
    ports.ui.dismiss?.();
    reactionS = lineSeconds(answer.text);
    say(answer.speaker, answer.text);
    return true;
  }

  function nextCue(): number | undefined {
    if (question || !chain.beat) return;
    const beat = beats.get(chain.beat);
    if (!beat?.steps.some((step) => step.exchange)) return;
    return beat.steps.find((step) => step.atS >= beatT && (step.text || step.exchange) &&
      (!step.ifFlag || flags.has(step.ifFlag)))?.atS;
  }

  function playBeat(dt: number): void {
    if (question) return;
    if (reactionS > 0) {
      reactionS = Math.max(0, reactionS - dt);
      if (reactionS > 0) return;
    }
    const beat = chain.beat === null ? undefined : beats.get(chain.beat);
    if (!beat) {
      handle(chain.beatDone());
      return;
    }
    const from = beatT;
    beatT += dt;
    for (const step of stepsBetween(beat, from, beatT, flags)) {
      if (step.look !== undefined) shot = step.look === 'free' ? null : step.look;
      if (step.action !== undefined) runAction(step.action);
      if (step.exchange && ports.ui.ask) {
        question = step.exchange;
        const { speaker, text, recall, replies } = question;
        const recalled = recall && ports.memory?.has(recall.flag);
        const prompt = recalled ? recall.text : text;
        // Resuming uses the same half-open interval as skip. Even a long frame cannot
        // lose a later action or repeat the question.
        beatT = step.atS + 1e-6;
        ports.ui.ask(speaker, prompt, replies, question.evidence, recalled);
        return;
      }
      if (step.speaker !== undefined && step.text !== undefined) say(step.speaker, step.text);
    }
    if (beatT >= beat.endS) handle(chain.beatDone());
  }

  /** Leash line, camera turn and "back on track" for the active objective. */
  function updateGuard(dt: number, def: ObjectiveDef, target: GroundPoint | null, at: StoryPlayer):
    void {
    if (!def.leash || !target) {
      lostAt = null;
      return;
    }
    // The straight line, not the route left: a replan (a U-turn avoided on the spot) makes the
    // route longer without the player going anywhere, and the leash must not take that for
    // wandering off. The navigation's own lines cover the route.
    const distanceM = Math.hypot(at.x - target.x, at.z - target.z);
    const step = stepGuard(guard, GUARD, dt, {
      distanceM,
      speed: at.speed,
      throttle: at.throttle ?? 0,
      riding: at.riding,
    });
    if (step.line) {
      const pool = GUARD_LINES[def.leash] ?? [];
      const line = pool[(guard.lines - 1) % Math.max(pool.length, 1)];
      // The navigation's subtitle queue: the leash waits its turn, never talks over a line.
      if (line) {
        if (ports.guardVoice) ports.guardVoice(line.speaker, line.text);
        else say(line.speaker, line.text);
      }
      turnTo = { x: target.x, z: target.z };
    }
    // On the route where there is one (a road, not a roof or the sea), else on the straight line.
    lostAt = step.lost
      ? (ports.respawnAt?.(def.id, GUARD.respawnBeforeM) ??
        respawnPoint(target, at, GUARD.respawnBeforeM))
      : null;
  }

  function updateBeacon(def: ObjectiveDef, target: GroundPoint | null): void {
    if (!target) return;
    const moved = !beaconAt || Math.hypot(target.x - beaconAt.x, target.z - beaconAt.z) > 0.5;
    if (beaconFor === def.id && !moved) return;
    ports.beacon.show(def, target);
    beaconAt = { x: target.x, z: target.z };
    beaconFor = def.id;
  }

  function sendGigiHome(): void {
    if (!flags.has('gigi-away')) return;
    const gigi = ports.npcs.position('gigi');
    if (gigi && Math.hypot(player.x - gigi.x, player.z - gigi.z) <= STORY.gigiLeavesM) return;
    ports.npcs.home('gigi');
    flags.delete('gigi-away');
  }

  return {
    beginRide(withGigi = false): void {
      flags.clear();
      gigiInTrailer = withGigi;
      showDoorHosts(false);
      startAt('ride-to-flat');
    },
    beginPlay(): void {
      ports.ui.setCompact(true, STORY.handoverQuietS);
    },
    hint(text: string, seconds = 5): void {
      hintText = text;
      hintS = seconds;
    },
    say,
    update(dt: number, at: StoryPlayer, cinematic: boolean, muted = false): void {
      player.x = at.x;
      player.z = at.z;
      player.speed = at.speed;
      player.riding = at.riding;
      if (hintS > 0) {
        hintS -= dt;
        if (hintS <= 0) hintText = null;
      }
      if (!begun) {
        calmS = cinematic ? 0 : calmS + dt;
        if (calmS < STORY.autoStartS) return;
        const known = [...STORY.resumable, ...Object.keys(STORY.resumeAs), DONE];
        const stored = parseStoredObjective(ports.load(), known);
        const id = stored === null ? null : (STORY.resumeAs[stored] ?? stored);
        // The chain never ends empty: an old "done" resumes in free time.
        resumeAt(id === DONE ? STORY.last : (id ?? STORY.resumeDefault));
        // The resume may have placed the player (its startAt, the flat door), but `at` is where
        // he stood before. The step sees him from the next frame on: the spawn lies inside the
        // cowork's reach and would end Monday's way to the cowork at once.
        return;
      }
      if (cinematic) return;
      sendGigiHome();
      const def = chain.active;
      if (chain.phase === 'active' && def) {
        const target = resolve(def.target);
        updateBeacon(def, target);
        if (muted) {
          // The leash starts over from where the player stands once the mute ends.
          guard = createGuardState();
          lostAt = null;
          turnTo = null;
        } else {
          updateGuard(dt, def, target, at);
        }
        handle(chain.update(player, target));
      }
      if (chain.phase === 'beat') playBeat(dt);
    },
    objective(): StoryObjective | null {
      const def = chain.active;
      if (chain.phase !== 'active' || !def) return null;
      const target = resolve(def.target);
      const distanceM = target ? Math.hypot(player.x - target.x, player.z - target.z) : NaN;
      // A goal the taxi drives to: on foot and far away the taxi is the step, no way on foot.
      const taxi = def.taxi && !player.riding && distanceM > def.taxi.beyondM;
      return { id: def.id, label: def.label, text: def.text, distanceM,
        x: target?.x, z: target?.z, ...(taxi ? { byTaxi: true } : {}),
        ...(def.guide ? { guide: def.guide } : {}),
        ...(def.verb ? { verb: def.verb } : {}) };
    },
    upcoming(): StoryObjective | null {
      const beat = chain.beat === null ? undefined : beats.get(chain.beat);
      const held = beat?.chipHoldS !== undefined && beatT < beat.chipHoldS
        ? content.objectives.find((def) => def.beat === beat.id && def.next === chain.next)
        : undefined;
      const next = held ?? (chain.next === null ? undefined : defs.get(chain.next));
      if (!next) return null;
      return { id: next.id, label: next.label, text: next.text, distanceM: Number.NaN,
        ...(next.verb ? { verb: next.verb } : {}) };
    },
    use(): boolean {
      const def = chain.active;
      if (chain.phase !== 'active' || def?.useM === undefined) return false;
      if (!(toTarget() <= def.useM)) return false;
      handle(chain.complete(def.id));
      return true;
    },
    day: () => day,
    setDay(next: string): void {
      day = next;
    },
    passed: (id) => {
      const index = order.indexOf(id);
      return index >= 0 && index <= reachedIndex;
    },
    reply,
    canAdvance: () => reactionS > 0 || nextCue() !== undefined,
    nextLine(): boolean {
      const at = nextCue();
      if (at === undefined && reactionS <= 0) return false;
      reactionS = 0;
      if (at === undefined) ports.ui.dismiss?.();
      else playBeat(at - beatT + 1e-6);
      return true;
    },
    skipBeat(): boolean {
      const beat = chain.beat === null ? undefined : beats.get(chain.beat);
      if (chain.phase !== 'beat' || !beat) return false;
      question = null;
      reactionS = 0;
      ports.ui.dismiss?.();
      for (const step of stepsBetween(beat, beatT, Infinity, flags)) {
        if (step.action !== undefined) runAction(step.action);
      }
      handle(chain.beatDone());
      return true;
    },
    takeTurn(): GroundPoint | null {
      const at = turnTo;
      turnTo = null;
      return at;
    },
    lost: () => lostAt,
    respawned(): void {
      guard = createGuardState();
      lostAt = null;
    },
    prompt: () => hintText ?? (lostAt ? GUARD.respawnPrompt : null),
    usePrompt(): string | null {
      const def = chain.active;
      const near = chain.phase === 'active' && def?.useM !== undefined && toTarget() <= def.useM;
      return near ? (def?.usePrompt ?? null) : null;
    },
    shot: () => shot,
    scripted: () => chain.phase === 'beat',
    complete(id: string): boolean {
      const events = chain.complete(id);
      handle(events);
      return events.length > 0;
    },
    jump(id: string): boolean {
      const to = order.indexOf(id);
      const from = chain.active ? order.indexOf(chain.active.id) : -1;
      // Nothing jumps before the start, in a beat or backwards; an unknown id never starts.
      if (to < 0 || !begun || chain.phase !== 'active' || to <= from) return false;
      ports.beacon.hide();
      // What the skipped steps would have set, as a resume sets it: the flatmates are home,
      // nobody rides in the trailer, and it is the day of the last step that names one.
      showDoorHosts(id === 'catch-key');
      if (gigiInTrailer) {
        gigiInTrailer = false;
        ports.dropPassenger();
        ports.npcs.setHidden('gigi', false);
        ports.npcs.home('gigi');
      }
      for (const def of content.objectives.slice(0, to + 1)) day = def.day ?? day;
      startAt(id);
      settle(id);
      return true;
    },
    onStart(listener: (id: string) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    state(): StoryState {
      return {
        phase: chain.phase,
        objective: chain.active?.id ?? null,
        beat: chain.beat,
        flags: [...flags],
        gigiInTrailer,
        shot,
        next: chain.next,
        day,
      };
    },
  };
}
