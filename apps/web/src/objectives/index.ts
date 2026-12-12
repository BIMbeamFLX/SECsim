/**
 * The objective system in the game: the director with its ports wired to the NPCs, the HUD,
 * the beacon, the flat's door and the place labels. The game builds it once before the shader
 * warm-up (so the door's materials are linked) and calls update() every frame.
 */
import { gameStorage } from '../util/gameStorage';
import type { PerspectiveCamera, Scene } from 'three';
import { createKit, type Kit } from '../cinematic/scenes/arrival/kit';
import { type Beacon, createBeacon, plateStrength } from '../cinematic/scenes/arrival/props';
import type { NpcSystem } from '../npc/system';
import type { AnchorLayer, AnchorTag } from '../ui/anchors';
import { iconSvg } from '../ui/icons';
import { BEACON_ICON } from '../ui/iconSlots';
import type { W1Flags } from '../week1/flags';
import type { WorldData } from '../world/format';
import { setSuppressedMarkerLabels } from '../world/layers/markers';
import { OBJECTIVES, SHOT, STORY } from './data';
import {
  createStoryDirector,
  type StoryDirector,
  type StoryObjective,
  type StoryState,
  type ToastKind,
} from './director';
import { createFlatDoor } from './door';
import {
  type GroundPoint,
  laterStored,
  nearestWallSpot,
  parseStoredObjective,
  type Point3,
  type ShotPose,
  type ShotStage,
  STORED_DONE,
  storyShot,
  type WallSpot,
} from './logic';
import { type CompactHud, createStoryView } from './view';

export type { StoryObjective, StoryState } from './director';
export type { ShotPose } from './logic';

/** What the story needs from the game. */
export interface StoryOptions {
  onLine?(speaker: string): void;
  indoorLine?(by: string, text: string): boolean;
  memory?: W1Flags;
  inputBlocked?(): boolean;
  scene: Scene;
  camera: PerspectiveCamera;
  hudContainer: HTMLElement;
  data: WorldData;
  heightAt(x: number, z: number): number;
  /** Arrival point of a location number, as teleport uses; null if unknown. */
  arrivalOf(nr: number): GroundPoint | null;
  npcs: NpcSystem;
  hud: CompactHud;
  /** Named spot of a layer, e.g. the table tennis table; null until loaded. */
  spot(name: string): GroundPoint | null;
  /** Take Gigi out of the trailer; where he can stand, or null without a trailer. */
  dropPassenger(): GroundPoint | null;
  /** Get the player off the scooter at the flat (it stays parked there). */
  park?(): void;
  /** Default window.localStorage; null keeps no progress. */
  storage?: Storage | null;
  /** Hand a story shot to the camera, or null to give the view back to the player. */
  guide?(pose: ShotPose | null): void;
  /** Turn a stationary avatar towards the person in the shot without steering movement. */
  face?(heading: number, dt: number): void;
  /**
   * The HUD's screen anchors: the goal plate is a 2D tag there, never hidden by a building
   * (Felix, 2026-12-11). Without it (node tests) no plate shows.
   */
  anchors?: AnchorLayer;
  /** True while the HUD is hidden: the goal plate hides with the other labels. */
  labelsHidden?(): boolean;
  /** Leash lines into the navigation's subtitle queue (see StoryPorts.guardVoice). */
  guardVoice?(speaker: string, text: string): void;
  /** "Back on track" on the route (see StoryPorts.respawnAt). */
  respawnAt?(objectiveId: string, beforeM: number): (GroundPoint & { yaw: number }) | null;
  /** Beat actions the game runs itself, e.g. the sleep card (see StoryPorts.act). */
  act?(action: string): void;
  /** Put the player on foot at the flat after a reload (see StoryPorts.placePlayer). */
  placePlayer?(x: number, z: number, yaw: number): void;
  /** Set the sky's hour for a reloaded or jumped-to step (see StoryPorts.setTime). */
  setTime?(hours: number): void;
  /**
   * The step the quest log is at (src/quests, resumeId): an objective id, 'done' past the
   * story, null without a save. The director resumes from the later of this and its own save.
   */
  resume?(): string | null;
}

/** Player state the game passes each frame. */
export interface StoryFrame extends GroundPoint {
  speed: number;
  riding: boolean;
  /** Forward input, -1..1, for the stuck test of the guard. */
  throttle?: number;
  /** True while a cinematic owns the view. */
  cinematic: boolean;
  /** True while an outing runs: the leash is silent, reach and beats go on. */
  muted?: boolean;
  /** Hide the in-world waypoint when composing a photograph or capturing without the HUD. */
  hideWaypoint?: boolean;
}

/** The story as the game and the intro handover see it. */
export interface Story {
  /** Hooks of the arrival handover (src/cinematic/scenes/arrival/target.ts). */
  readonly arrival: Pick<StoryDirector, 'beginRide' | 'beginPlay' | 'hint' | 'say'>;
  update(dt: number, frame: StoryFrame): void;
  /** Active objective for the HUD and the navigation, or null. */
  objective(): StoryObjective | null;
  /** The next step while a beat plays, for the goal chip only (no distance), or null. */
  upcoming(): StoryObjective | null;
  /** E pressed: ends a "use" objective in range (the bed); false if nothing took it. */
  use(): boolean;
  /** What E does at a "use" objective in range, or null. */
  usePrompt(): string | null;
  /** Story day ("sunday", "monday"), or "". */
  day(): string;
  /** A scene outside the chain moved the calendar (the lock-in's show plays on Friday). */
  setDay(day: string): void;
  /** The flat's door on its wall, or null when no wall was found. */
  readonly door: WallSpot | null;
  /** Show a line in the subtitle box for these seconds (the navigation's voice). */
  sayFor(speaker: string, text: string, seconds: number): void;
  /** Seconds the subtitle box still shows its line; 0 when empty. */
  speakingS(): number;
  /** Show an item toast from outside the story, e.g. "Unlocked: taxi (P)" after the first ride. */
  toast(title: string, note: string, kind?: ToastKind): void;
  /** True once the objective id has been reached (or a later one runs). */
  passed(id: string): boolean;
  /** A leash line asked the camera to look at this point; null once read. */
  takeTurn(): GroundPoint | null;
  /** "Back on track" is on offer: the spot, facing the goal; null otherwise. */
  lost(): (GroundPoint & { yaw: number }) | null;
  /** The player took "back on track". */
  respawned(): void;
  /** Skip the rest of a playing beat (Space). */
  skipBeat(): boolean;
  /** Hint line for the HUD prompt slot, or null. */
  prompt(): string | null;
  /** Talk hint to show next to the prompt: none while a beat plays (the cast speaks). */
  talkHint(hint: string | null): string | null;
  /** True while a beat plays: the cast speaks, so the talk key does nothing. */
  scripted(): boolean;
  /** End an objective from outside, e.g. "play-match" after the match; false if not active. */
  complete(id: string): boolean;
  /** Start a later objective from outside (the quest log is ahead); false if refused. */
  jump(id: string): boolean;
  /**
   * Call back each time an objective starts, right after its id is saved: the quest log and
   * the parts of week 1, each with its own listener. Returns the unsubscribe.
   */
  onStart(listener: (id: string) => void): () => void;
  state(): StoryState;
  dispose(): void;
}

function defaultStorage(): Storage | null {
  return gameStorage();
}

/** Build the story; nothing starts until the handover or a calm moment without the intro. */
export function createStory(options: StoryOptions): Story {
  const { scene, camera } = options;
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const view = createStoryView(options.hudContainer, options.hud, (index) => {
    if (!options.inputBlocked?.()) director.reply(index);
  });

  const flat = options.arrivalOf(3);
  const rings = options.data.buildings.map((building) => building.ring);
  const doorSpot = flat ? nearestWallSpot(rings, flat.x, flat.z, STORY.doorSearchM) : null;
  const door = createFlatDoor(STORY.doorOpenS);
  if (doorSpot) {
    const out = 0.03;
    const x = doorSpot.x + Math.sin(doorSpot.yaw) * out;
    const z = doorSpot.z + Math.cos(doorSpot.yaw) * out;
    const ground = options.heightAt(x + Math.sin(doorSpot.yaw) * 0.5,
      z + Math.cos(doorSpot.yaw) * 0.5);
    door.object.position.set(x, ground - 0.04, z);
    door.object.rotation.y = doorSpot.yaw;
    scene.add(door.object);
  }

  const doorAt = doorSpot ? { ...doorSpot, y: door.object.position.y } : null;
  const stage: ShotStage = {
    figure(id: string): Point3 | null {
      if (id === 'photographer') {
        const extra = scene.children.find((item) => item.name === 'stage:grey-gentleman');
        return extra?.visible ? extra.position : null;
      }
      const npc = options.npcs.list().find((item) => item.id === id);
      return npc?.visible ? { x: npc.x, y: npc.y, z: npc.z } : null;
    },
    door: doorAt,
    player: { x: 0, z: 0 },
  };
  let guiding = false;
  let lastSubject: ReturnType<StoryDirector['shot']> = null;
  let shotS = 0;
  const reduceMotion = typeof window !== 'undefined'
    ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;
  /** Pass the director's shot to the camera; nothing is guided while a cinematic runs. */
  function guide(frame: StoryFrame, dt: number): void {
    if (!options.guide) return;
    const subject = frame.cinematic ? null : director.shot();
    stage.player.x = frame.x;
    stage.player.z = frame.z;
    const pose = subject ? storyShot(subject, stage, SHOT) : null;
    shotS = subject === lastSubject ? shotS + dt : 0;
    lastSubject = subject;
    if (!pose && !guiding) return;
    if (pose && subject && subject !== 'door') {
      const dx = pose.look.x - frame.x;
      const dz = pose.look.z - frame.z;
      const distance = Math.hypot(dx, dz);
      if (!frame.riding && frame.speed < 0.1 && distance > 0.15 && distance < 8) {
        options.face?.(Math.atan2(dx, dz), dt);
      }
      // Start just outside the composed frame. The rig still handles walls and manual look.
      if (!reduceMotion?.matches && (subject === 'photographer' || subject === 'ze' ||
        subject === 'franchovy' || subject === 'brainorb')) {
        const push = subject === 'photographer' ? 0.38 : 0.1;
        const duration = subject === 'photographer' ? 1.35 : 2.8;
        const t = Math.min(shotS / duration, 1);
        const extra = push * (1 - t * t * (3 - 2 * t));
        pose.eye.x += (pose.eye.x - pose.look.x) * extra;
        pose.eye.z += (pose.eye.z - pose.look.z) * extra;
      }
    }
    options.guide(pose);
    guiding = pose !== null;
  }

  let beacon: Beacon | null = null;
  let beaconKit: Kit | null = null;
  /** The shown beacon's column height and ring radius, metres. */
  let beaconSize = { heightM: 0, ringM: 0 };
  /** The goal plate: the ship's wheel and the goal's name, pinned to the edge when off screen. */
  const plate: AnchorTag | null = options.anchors?.tag('anchor-goal', { edge: true }) ?? null;
  /** The plate's point, moved each frame (no new object per frame). */
  const platePoint = { x: 0, y: 0, z: 0 };
  let elapsed = 0;
  function hideBeacon(): void {
    beacon?.object.removeFromParent();
    beaconKit?.dispose();
    beacon = null;
    beaconKit = null;
    plate?.set(null);
  }

  const ids = OBJECTIVES.map((def) => def.id);
  /** The stored step to resume from: the later of the quest log's and the story's own save. */
  function load(): string | null {
    let own: string | null = null;
    try {
      own = storage?.getItem(STORY.storageKey) ?? null;
    } catch {
      // Blocked storage: only the quest log can say where the story stands.
    }
    return laterStored(options.resume?.() ?? null, own, ids);
  }

  const director = createStoryDirector({
    memory: options.memory,
    npcs: {
      setHidden: (id, hidden) => options.npcs.setHidden(id, hidden),
      moveTo: (id, x, z, facing) => options.npcs.moveTo(id, x, z, facing),
      home: (id) => options.npcs.home(id),
      position: (id) => {
        const npc = options.npcs.list().find((item) => item.id === id);
        return npc ? { x: npc.x, z: npc.z } : null;
      },
    },
    ui: {
      ...view,
      ask(by, text, replies, evidence, recalled) {
        options.onLine?.(by);
        options.npcs.gesture?.(by);
        view.ask?.(by, text, replies, evidence, recalled);
      },
      say(by, text, seconds) {
        options.onLine?.(by);
        if (!options.indoorLine?.(by, text)) {
          options.npcs.gesture?.(by);
          view.say(by, text, seconds);
        }
      },
    },
    arrivalOf: options.arrivalOf,
    spot: options.spot,
    dropPassenger: options.dropPassenger,
    park: options.park,
    door: { spot: doorSpot, open: () => door.open() },
    beacon: {
      show(def, at): void {
        hideBeacon();
        beaconKit = createKit();
        const ground = options.heightAt(at.x, at.z);
        beacon = createBeacon(beaconKit, def.beaconM, def.ringM,
          (x, z) => options.heightAt(at.x + x, at.z + z) - ground);
        beacon.object.position.set(at.x, ground, at.z);
        beaconSize = { heightM: def.beaconM, ringM: def.ringM };
        if (plate) {
          plate.body.innerHTML = iconSvg(BEACON_ICON, { size: 's' });
          plate.body.append(def.label);
        }
        scene.add(beacon.object);
      },
      hide: hideBeacon,
    },
    suppressLabels: (nrs) => setSuppressedMarkerLabels(scene, nrs),
    ...(options.guardVoice ? { guardVoice: options.guardVoice } : {}),
    ...(options.respawnAt ? { respawnAt: options.respawnAt } : {}),
    ...(options.act ? { act: options.act } : {}),
    ...(options.placePlayer ? { placePlayer: options.placePlayer } : {}),
    ...(options.setTime ? { setTime: options.setTime } : {}),
    load,
    save(id: string): void {
      try {
        storage?.setItem(STORY.storageKey, id);
      } catch {
        // Private windows may refuse storage; progress then lasts for this visit only.
      }
    },
  });

  // Consume an answer before world shortcuts see it. Space still reaches the day cut.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!director.scripted() || event.repeat || event.defaultPrevented || options.inputBlocked?.()) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Space') {
      if (director.skipBeat()) event.preventDefault();
      return;
    }
    const handled = event.code === 'KeyE' ? director.nextLine()
      : event.code === 'Digit1' || event.code === 'Numpad1' ? director.reply(0)
      : event.code === 'Digit2' || event.code === 'Numpad2' ? director.reply(1) : false;
    if (!handled) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeyDown, true);

  /**
   * The intro's ride starts the story only where no save is past it: over a later save
   * (?intro=1, the debug call) nothing restarts and the director resumes the saved step.
   */
  function beginRide(withGigi?: boolean): void {
    const saved = parseStoredObjective(load(), [...ids, STORED_DONE]);
    if (saved !== null && saved !== ids[0]) return;
    director.beginRide(withGigi);
  }

  return {
    arrival: { ...director, beginRide },
    update(dt: number, frame: StoryFrame): void {
      elapsed += dt;
      director.update(dt, frame, frame.cinematic, frame.muted === true);
      guide(frame, dt);
      view.update(dt, director.canAdvance());
      door.update(dt);
      if (beacon) {
        beacon.object.visible = !frame.hideWaypoint;
        if (!beacon.object.visible) {
          plate?.set(null);
          return;
        }
        const { x, y, z } = beacon.object.position;
        const cameraM = Math.hypot(camera.position.x - x, camera.position.z - z);
        beacon.update(elapsed, cameraM);
        platePoint.x = x;
        platePoint.y = y + beacon.plateHeightM;
        platePoint.z = z;
        plate?.set(
          platePoint,
          frame.cinematic || options.labelsHidden?.()
            ? 0
            : plateStrength(cameraM, Math.hypot(frame.x - x, frame.z - z), beaconSize),
        );
      }
    },
    objective: () => director.objective(),
    upcoming: () => director.upcoming(),
    use: () => director.use(),
    usePrompt: () => director.usePrompt(),
    day: () => director.day(),
    setDay: (day) => director.setDay(day),
    door: doorSpot,
    sayFor(speaker, text, seconds) {
      options.onLine?.(speaker);
      view.say(speaker, text, seconds);
    },
    speakingS: () => view.speakingS(),
    toast: (title, note, kind) => view.toast(title, note, STORY.toastS, kind),
    passed: (id) => director.passed(id),
    takeTurn: () => director.takeTurn(),
    lost: () => director.lost(),
    respawned: () => director.respawned(),
    skipBeat: () => director.skipBeat(),
    prompt: () => director.prompt(),
    talkHint: (hint) => (director.scripted() ? null : hint),
    scripted: () => director.scripted(),
    complete: (id) => director.complete(id),
    jump: (id) => director.jump(id),
    onStart: (listener) => director.onStart(listener),
    state: () => director.state(),
    dispose(): void {
      if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeyDown, true);
      if (guiding) options.guide?.(null);
      hideBeacon();
      plate?.remove();
      setSuppressedMarkerLabels(scene, []);
      door.dispose();
      view.dispose();
    },
  };
}
