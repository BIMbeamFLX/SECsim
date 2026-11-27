/**
 * The story director: runs the objective chain, plays beats and ride lines and moves the NPCs.
 * Everything it touches comes in through ports, so the whole flow runs in node tests.
 */
import { BEATS, GUARD, GUARD_LINES, ITEMS, OBJECTIVES, RIDE_LINES, STORY } from './data';
import {
  type BeatDef,
  type ChainEvent,
  createGuardState,
  createObjectiveChain,
  dueRideLines,
  type GroundPoint,
  lineSeconds,
  type ObjectiveChain,
  type ObjectiveDef,
  type ObjectiveTarget,
  parseStoredObjective,
  respawnPoint,
  type RideLine,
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

/** Screen output of the story. */
export interface StoryUi {
  say(speaker: string, text: string, seconds: number): void;
  toast(title: string, note: string, seconds: number): void;
  /** Compact HUD: one goal line only; quietS hides even that for a moment. */
  setCompact(compact: boolean, quietS: number): void;
}

/** Everything the director acts on. */
export interface StoryPorts {
  npcs: StoryNpcs;
  ui: StoryUi;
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
}

/** Player state per frame. */
export interface StoryPlayer extends GroundPoint {
  speed: number;
  riding: boolean;
  /** Throttle or forward input, -1..1; the guard reads it to tell a stuck scooter. */
  throttle?: number;
}

/** Active objective as the HUD and the taxi see it. */
export interface StoryObjective {
  id: string;
  text: string;
  /** Name plate of the goal, e.g. "Cowork". */
  label: string;
  distanceM: number;
  x?: number;
  z?: number;
}

/** State of the story for the debug API and tests. */
export interface StoryState {
  phase: ObjectiveChain['phase'];
  objective: string | null;
  beat: string | null;
  flags: string[];
  /** Metres travelled during the active objective. */
  travelledM: number;
  gigiInTrailer: boolean;
  /** Subject the camera frames during a beat, or null while the player owns the view. */
  shot: ShotSubject | null;
}

/** The running story. */
export interface StoryDirector {
  /** The intro handover set the first goal: Gigi rides in the trailer, flatmates are inside. */
  beginRide(): void;
  /** Control is handed over: the HUD starts compact. */
  beginPlay(): void;
  /** Show a hint line (e.g. the controls) for a few seconds. */
  hint(text: string, seconds?: number): void;
  say(speaker: string, text: string): void;
  /** Gigi stands beside the scooter instead of riding in the trailer. */
  standGigi(spot: GroundPoint & { facing: number }): void;
  update(dt: number, player: StoryPlayer, cinematic: boolean): void;
  /** Active objective with its distance, for the HUD; null if none. */
  objective(): StoryObjective | null;
  /** True once the objective id has been reached (or a later one runs). */
  passed(id: string): boolean;
  /** Skip the rest of a playing beat: its actions run, its lines are dropped. */
  skipBeat(): boolean;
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
  state(): StoryState;
}

/** Content of a story, replaceable in tests. */
export interface StoryContent {
  objectives: readonly ObjectiveDef[];
  beats: readonly BeatDef[];
  rideLines: readonly RideLine[];
}

const DEFAULT_CONTENT: StoryContent = {
  objectives: OBJECTIVES,
  beats: BEATS,
  rideLines: RIDE_LINES,
};
const FLATMATES = ['brainorb', 'franchovy'] as const;
/** Steps longer than this between frames are teleports, not travel, metres. */
const TELEPORT_M = 60;
const DONE = 'done';

/** Create the director; flatmates are placed at the flat's door right away. */
export function createStoryDirector(
  ports: StoryPorts,
  content: StoryContent = DEFAULT_CONTENT,
): StoryDirector {
  const chain = createObjectiveChain(content.objectives);
  const beats = new Map(content.beats.map((beat) => [beat.id, beat]));
  const flags = new Set<string>();
  const played = new Set<string>();
  const player: StoryPlayer = { x: Number.NaN, z: Number.NaN, speed: 0, riding: false };
  let begun = false;
  let calmS = 0;
  let hintText: string | null = null;
  let hintS = 0;
  let lineGapS = 0;
  let travelledM = 0;
  let lastX = Number.NaN;
  let lastZ = Number.NaN;
  let beatT = 0;
  let gigiInTrailer = false;
  let beaconAt: GroundPoint | null = null;
  let beaconFor: string | null = null;
  let shot: ShotSubject | null = null;
  let guard = createGuardState();
  let lostAt: (GroundPoint & { yaw: number }) | null = null;
  let turnTo: GroundPoint | null = null;
  const order = content.objectives.map((def) => def.id);
  let reachedIndex = -1;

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
        travelledM = 0;
        guard = createGuardState();
        lostAt = null;
        turnTo = null;
        reachedIndex = Math.max(reachedIndex, order.indexOf(event.id) - 1);
        beaconAt = null;
        beaconFor = null;
        ports.save(event.id);
        ports.suppressLabels(def?.target.kind === 'location' ? [def.target.nr] : []);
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
      for (const id of FLATMATES) ports.npcs.setHidden(id, false);
    } else if (action === 'details-on') {
      ports.ui.setCompact(false, 0);
    } else {
      const item = ITEMS[action];
      if (item) ports.ui.toast(item.title, item.note, STORY.toastS);
    }
  }

  function playBeat(dt: number): void {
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
      if (line) say(line.speaker, line.text);
      turnTo = { x: target.x, z: target.z };
    }
    lostAt = step.lost ? respawnPoint(target, at, GUARD.respawnBeforeM) : null;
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
    beginRide(): void {
      flags.clear();
      played.clear();
      gigiInTrailer = true;
      for (const id of FLATMATES) ports.npcs.setHidden(id, true);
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
    standGigi(spot): void {
      ports.npcs.moveTo('gigi', spot.x, spot.z, spot.facing);
      ports.npcs.setHidden('gigi', false);
      gigiInTrailer = false;
      flags.add('gigi-away');
    },
    update(dt: number, at: StoryPlayer, cinematic: boolean): void {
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
        const stored = parseStoredObjective(ports.load(), [...STORY.resumable, DONE]);
        // The chain never ends empty: an old "done" resumes in free time.
        startAt(stored === DONE ? STORY.last : (stored ?? STORY.resumeDefault));
      }
      const step = Math.hypot(at.x - lastX, at.z - lastZ);
      if (Number.isFinite(step) && step < TELEPORT_M) travelledM += step;
      lastX = at.x;
      lastZ = at.z;
      lineGapS = Math.max(lineGapS - dt, 0);
      if (cinematic) return;
      sendGigiHome();
      const def = chain.active;
      if (chain.phase === 'active' && def) {
        const target = resolve(def.target);
        updateBeacon(def, target);
        if (gigiInTrailer && at.riding && lineGapS <= 0 && target) {
          const toTargetM = Math.hypot(at.x - target.x, at.z - target.z);
          const due = dueRideLines(content.rideLines, def.id, played, { travelledM, toTargetM });
          if (due.length > 0) {
            played.add(due[0].id);
            say(due[0].speaker, due[0].text);
            lineGapS = STORY.rideLineGapS;
          }
        }
        updateGuard(dt, def, target, at);
        handle(chain.update(player, target));
      }
      if (chain.phase === 'beat') playBeat(dt);
    },
    objective(): StoryObjective | null {
      const def = chain.active;
      if (chain.phase !== 'active' || !def) return null;
      const target = resolve(def.target);
      const distanceM = target ? Math.hypot(player.x - target.x, player.z - target.z) : NaN;
      return { id: def.id, text: def.text, label: def.label, distanceM, x: target?.x,
        z: target?.z };
    },
    passed: (id) => {
      const index = order.indexOf(id);
      return index >= 0 && index <= reachedIndex;
    },
    skipBeat(): boolean {
      const beat = chain.beat === null ? undefined : beats.get(chain.beat);
      if (chain.phase !== 'beat' || !beat) return false;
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
    shot: () => shot,
    scripted: () => chain.phase === 'beat',
    complete(id: string): boolean {
      const events = chain.complete(id);
      handle(events);
      return events.length > 0;
    },
    state(): StoryState {
      return {
        phase: chain.phase,
        objective: chain.active?.id ?? null,
        beat: chain.beat,
        flags: [...flags],
        travelledM,
        gigiInTrailer,
        shot,
      };
    },
  };
}
