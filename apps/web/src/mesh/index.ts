/**
 * Mesh gameplay, first playable slice "First Light" (docs/MESH-GAMEPLAY.md): take an antenna
 * from a crate, hold Q to see what it would hear, release to plant, and bring four places of
 * the bay on the channel. Stage 1 of four delivery stages: scooter, trailer and feet.
 *
 * The module owns its keys (E at a crate, Q, R, X, B, Tab), its scene objects, its HUD parts
 * and its save. ?mesh=0 switches it off completely. Line-of-sight maths runs on events and on
 * the 5 Hz preview tick only; a frame without input costs one distance check.
 */
import type { Scene } from 'three';
import { readStored, writeStored } from '../collectibles/store';
import type { Building } from '../world/format';
import { type HeightGrid, heightBilinearAt } from '../world/heightfield';
import { arpeggioNotes, createMeshAudio } from './audio';
import { createCrate, createHands, type PlacementSource, type StockCarrier } from './carry';
import {
  createMemory,
  type FeedEntry,
  firstBreak,
  formatFeed,
  freshSentence,
  gmLine,
  nodeName,
  reactions,
  sentenceOf,
  signOf,
  whyOf,
} from './explain';
import { FEEL, MESH_NUMBERS_KEY, MESH_SAVE_KEY } from './feel.data';
import {
  type CardModel,
  chipNextText,
  chipText,
  createMeshHud,
  type NextContext,
  type NextShow,
} from './hud';
import { type CoachModel, createCoach, howtoGate, howtoNeeded, howtoOpen } from '../ui/howto';
import { GUIDE_NEXT, GUIDE_UI, MESH_GUIDE } from '../ui/howto.data';
import {
  crateBeacon,
  nodeGlows,
  reduceTutor,
  startTutor,
  type TutorEvent,
  type TutorState,
  type TutorStep,
  TUTOR_READ_S,
  TUTOR_STEPS,
  tutorActive,
  tutorAllowsPickup,
  tutorNext,
  tutorNumber,
  tutorShown,
  tutorTarget,
} from './tutorial';
import { fill, LINES, type WhyId } from './lines.data';
import { linkRules, realismFromSearch } from './link';
import {
  createNetwork,
  type MeshNode,
  type NetState,
  type PlantPoint,
  type PlantResult,
  type PreviewString,
} from './network';
import { FIRST_LIGHT, type Perch } from './puzzles.data';
import { createRoofIndex } from './roofs';
import { type RealismId, RULES } from './rules.data';
import { type SightCause, sightRules, type Vec3 } from './sight';
import { emptySave, hasProgress, parseSave, restoreNodes, type Saved, savedNodes, type Sticker } from './store';
import { createMeshView, type MeshViewStats, type SignDraw, type StringDraw } from './view';

/** Where the figure the camera follows is, as the game reports it. */
export interface MeshSubject {
  x: number;
  y: number;
  z: number;
  /** Horizontal speed, m/s. */
  speed: number;
  /** Heading, radians; 0 looks towards +z. */
  heading: number;
}

/** What the mesh needs from the game. Everything is read-only. */
export interface MeshPorts {
  grid: HeightGrid;
  buildings: readonly Building[];
  scene: Scene;
  /** HUD container with the slots of ui/slots.ts. */
  container: HTMLElement;
  /** True while the player sits on the scooter. */
  riding(): boolean;
  /** Distance from the walking figure to the nearest scooter, metres. */
  scooterM(): number;
  /** Tow pose of the vehicles with the trailer axle; null while there is no trailer. */
  trailerPose(): { y: number; trailer: { x: number; z: number; yaw: number } } | null;
  /** The game's sound effect mute switch. */
  muted(): boolean;
  /** True while a cinematic, a minigame, the lock-in or the menu has the keys. */
  blocked(): boolean;
  /**
   * True while the week gate holds First Light (a fresh save before week 4): the crate shows
   * no goal beam and the guided run's ground spot stays dark. Default false.
   */
  held?(): boolean;
  /** True while the world shows a cinematic: the mesh objects hide. */
  hidden?(): boolean;
  /** Where the camera looks, flat unit vector; a stake goes in that way, off the camera. */
  viewForward?(): { x: number; z: number };
  /** False while a story beat speaks: the how-to card waits for quiet. Default true. */
  quiet?(): boolean;
  /**
   * Which "Next:" lines the chip shows under its status: 'none' while the game is held, 'play'
   * while the goal chip names another goal, else 'all' (the default). The survey card keeps all.
   */
  next?(): NextShow;
  /**
   * Ask the camera for a shot (eye and look-at point) while the player aims, so the preview line
   * is on screen; null hands the view back. Moving or looking around breaks it at once.
   */
  frame?(pose: { eye: Vec3; look: Vec3 } | null): void;
  /** Query string; default the page's. */
  search?: string;
  /**
   * flx600 hook: a moment of the hole (a why-not, the first message, a long link, a place on
   * air, a perch). The game asks FLX600 and puts his line and its answer in the feed via sayAt;
   * the entries of one call land together, so no system line splits a quip from its answer.
   */
  onMoment?(id: string, sayAt: (delayS: number, entries: readonly FeedEntry[]) => void): void;
}

/** Result of a debug plant. */
export interface DebugPlant {
  id: string;
  status: string;
  links: number;
  why: { cause: SightCause; sign: string | null; blockAt: Vec3; distanceM: number } | null;
  sentence: string | null;
  newPlaces: string[];
  completed: boolean;
}

/** Snapshot of the mesh for tests. */
export interface MeshDebugState extends NetState {
  enabled: true;
  hands: number;
  crates: Record<string, number>;
  aiming: boolean;
  sections: number;
  done: boolean;
  sticker: Sticker | null;
  chip: string;
  prompt: string | null;
  feed: string[];
  lastWhy: string | null;
  cardOpen: boolean;
  numbers: boolean;
  /** Realism preset of the mesh. */
  preset: RealismId;
  view: MeshViewStats;
  /** The line under the chip. */
  next: string;
  /** Step of the guided first run, or null when it does not run. */
  tour: TutorStep | null;
  /** What the coach says now, or null. */
  coach: string | null;
}

/** Debug and test access, window.__secsim.mesh. */
export interface MeshDebugApi {
  /** Put an antenna on the player's back; returns the state. */
  start(): MeshDebugState | { enabled: false };
  /** Plant a stake at (x, z) with 0 to 3 mast sections; flipped plants it upside down. */
  plant(x: number, z: number, sections?: number, flipped?: boolean): DebugPlant | null;
  /** Plant on a perch of the hole. */
  plantAt(perchId: string): DebugPlant | null;
  pickUp(id: string): boolean;
  /** Turn a flipped node the right way up. */
  turn(id: string): DebugPlant | null;
  /** Broadcast gm from a node (default: the nearest). */
  send(from?: string): { reached: number; total: number; text: string } | null;
  /** What a stake at (x, z) would hear, without planting. */
  why(x: number, z: number, sections?: number): { to: string; state: string; cause: string; blockAt: Vec3 | null; distanceM: number }[];
  /** Open or close the survey card. */
  card(open?: boolean): boolean;
  numbers(on?: boolean): boolean;
  state(): MeshDebugState | { enabled: false };
  /** Remove every node, forget the save. */
  reset(): void;
  /** The guided first run: start it, skip it, Enter on a read step; returns where it stands. */
  tour(action?: 'start' | 'skip' | 'next'): TutorState | null;
}

/** The mesh gameplay of the running game. */
export interface Mesh {
  /** One frame; call next to the minigames' update. */
  update(dt: number, subject: MeshSubject): void;
  /** HUD hint, or null; the last term of the game's prompt chain. */
  prompt(): string | null;
  /** Target of the guided run's step for the goal chip, or null. */
  objective(): { text: string; distanceM: number; x: number; z: number } | null;
  /** Start the guided first run again (the menu's Games tab). */
  guide(): void;
  /**
   * A new week leads with its own goal: the guided run steps back (no chip, coach or beam)
   * until the player picks First Light again, E at a crate or the Games tab (repair round 1).
   */
  release(): void;
  /** True if the save held progress when the game loaded (week gates, quests/gates.ts). */
  readonly started: boolean;
  readonly debug: MeshDebugApi;
  dispose(): void;
}

/** False for ?mesh=0. */
export function meshEnabled(search: string): boolean {
  return new URLSearchParams(search).get('mesh') !== '0';
}

const DISABLED: Mesh = {
  update: () => undefined,
  prompt: () => null,
  objective: () => null,
  guide: () => undefined,
  release: () => undefined,
  started: false,
  debug: {
    tour: () => null,
    start: () => ({ enabled: false }),
    plant: () => null,
    plantAt: () => null,
    pickUp: () => false,
    turn: () => null,
    send: () => null,
    why: () => [],
    card: () => false,
    numbers: () => false,
    state: () => ({ enabled: false }),
    reset: () => undefined,
  },
  dispose: () => undefined,
};

/** Storage key of the guided first run's step; empty when it does not run. */
export const MESH_TOUR_KEY = 'secsim.mesh.tour.v1';

/** A stored step of the guided run, resumed at its start; null for none. */
export function parseTour(text: string | null): TutorState | null {
  const steps: readonly string[] = TUTOR_STEPS.filter((step) => step !== 'done');
  if (!text || !steps.includes(text)) return null;
  return { ...startTutor(), step: text as TutorStep };
}

const SIGN_KINDS: Partial<Record<WhyId, SignDraw['kind']>> = {
  hill: 'hill',
  roof: 'roof',
  far: 'far',
  low: 'low',
  flipped: 'flipped',
};

/** Create the mesh gameplay; a no-op object with ?mesh=0. */
export function createMesh(ports: MeshPorts): Mesh {
  const search = ports.search ?? (typeof window === 'undefined' ? '' : window.location.search);
  if (!meshEnabled(search)) return DISABLED;

  const hole = FIRST_LIGHT;
  const roofs = createRoofIndex(ports.buildings);
  const groundAt = (x: number, z: number): number => heightBilinearAt(ports.grid, x, z);
  const realism = realismFromSearch(search);
  const preset: RealismId = realism.id;
  const net = createNetwork(
    hole,
    { groundAt, seaLevelM: ports.grid.seaLevel, roofsAlong: roofs.roofsAlong },
    sightRules(),
    RULES['hops.budget'].value,
    linkRules(),
    realism,
  );
  const view = createMeshView(ports.scene);
  const audio = createMeshAudio(ports.muted);
  let numbers = readStored(MESH_NUMBERS_KEY) === '1';
  const hud = createMeshHud(ports.container, (on) => setNumbers(on));
  hud.onChip(() => {
    if (!ports.blocked()) toggleCard();
  });

  const saved: Saved = parseSave(readStored(MESH_SAVE_KEY), hole.id);
  restoreNodes(net, saved.nodes);
  let done = saved.done;
  let sticker: Sticker | null = saved.sticker;
  const memory = createMemory(saved.fired);

  // The guided first run: its step survives a reload, the coach says one line per step.
  const coach = createCoach(ports.container);
  let tour: TutorState | null = parseTour(readStored(MESH_TOUR_KEY));
  /** A running guided run counts as progress too. */
  const started = hasProgress(saved) || tour !== null;
  /** The how-to card shows once, before the first antenna of a new player (not an old save's). */
  let cardDue = !saved.done && saved.nodes.length === 0 && howtoNeeded('mesh', search);
  /** True once the player picked the game this session: E at a crate or the Games tab. */
  let chosen = false;
  /** The held state the crate beam was last drawn for; a change redraws it. */
  let heldShown = false;
  /** The card, coach, goal chip and "Next:" line of the guided run may show now. */
  const tourShown = (): boolean => tutorShown(ports.next?.() ?? 'all', chosen);
  let previewBest: 'good' | 'shaky' | 'none' | null = null;
  /** The antenna of the tour's on-air step and the red one of its failure, for the goal chip. */
  let tourOnAir: string | null = null;
  let tourFailed: { id: string; sign: string | null } | null = null;
  /** True while the aim shot holds the camera. */
  let framed = false;
  /** Where the camera looked when Q went down; the stake goes that way. */
  let aimForward: { x: number; z: number } | null = null;
  function storeTour(): void {
    writeStored(MESH_TOUR_KEY, tour && tutorActive(tour) ? tour.step : '');
  }
  function tourEvent(event: TutorEvent): void {
    if (!tour || !tutorActive(tour)) return;
    const before = tour.step;
    const beforeNote = tour.note;
    tour = reduceTutor(tour, event);
    if (tour.step === before && tour.note === beforeNote) return;
    // The red antenna of the deliberate failure: the camera steps back so its broken string
    // and its sign are in the picture; the next step hands the view back.
    if (tour.step === 'pickup' && before !== 'pickup') frameFailure();
    else if (before === 'pickup' && !aiming) unframe();
    if (!tutorActive(tour)) {
      coach.farewell(tour.skipped ? GUIDE_UI.skipped : GUIDE_UI.done);
      tour = null;
    }
    storeTour();
    refreshView();
  }
  function startTour(): void {
    tour = startTutor();
    tourOnAir = null;
    tourFailed = null;
    storeTour();
    refreshView();
  }

  const pose: MeshSubject = { x: hole.crateAt.x, y: 0, z: hole.crateAt.z, speed: 0, heading: 0 };
  let hasPose = false;
  const source: PlacementSource = {
    id: 'foot',
    origin: () => ({ x: pose.x, y: pose.y, z: pose.z }),
    speed: () => pose.speed,
  };
  const onFoot = (): boolean => !ports.riding();
  const hands = createHands(() => source.origin(), onFoot, saved.hands);
  const coworkAt: Vec3 = { x: hole.crateAt.x, y: groundAt(hole.crateAt.x, hole.crateAt.z), z: hole.crateAt.z };
  const cowork = createCrate('cowork', hole.crate, () => coworkAt, {
    endless: true,
    start: saved.stock.cowork,
    onRefill: () => say({ who: null, hops: null, text: LINES.feed.refilled }),
  });
  function trailerRear(): Vec3 | null {
    const tow = ports.trailerPose();
    if (!tow) return null;
    const { x, z, yaw } = tow.trailer;
    return { x: x - Math.sin(yaw) * FEEL.trailerRearM, y: tow.y, z: z - Math.cos(yaw) * FEEL.trailerRearM };
  }
  const trailer = createCrate('trailer', hole.crate, trailerRear, { start: saved.stock.trailer });
  const crates: StockCarrier[] = [cowork, trailer];

  let elapsed = 0;
  let introSaid = memory.fired.includes('intro');
  let introFrom: { x: number; z: number } | null = null;
  let aiming = false;
  let sections = 0;
  let previewAt: { x: number; z: number; sections: number; perch: string | null } | null = null;
  let previewClock = 0;
  let previewTold: string | null = null;
  let previewSigns: SignDraw[] = [];
  let postSigns: SignDraw[] = [];
  let postSignsLeft = 0;
  let holdS = -1;
  let lastWhy: string | null = null;
  let recentPlants: number[] = [];
  let near: { crate: StockCarrier | null; perch: Perch | null; node: MeshNode | null } = {
    crate: null,
    perch: null,
    node: null,
  };
  let scanAt: { x: number; z: number } | null = null;
  let promptText: string | null = null;
  let promptDirty = true;
  let gm: { order: { id: string; hop: number; from: string | null }[]; t: number; line: string; last: number } | null = null;
  const timers: { at: number; run: () => void }[] = [];
  const later = (seconds: number, run: () => void): void => {
    timers.push({ at: elapsed + seconds, run });
    timers.sort((p, q) => p.at - q.at);
  };

  function say(entry: FeedEntry): void {
    hud.feed(formatFeed(entry), entry.who !== null);
  }

  /** True the first time an id is asked for, in this save. */
  function firstTime(id: string): boolean {
    if (memory.fired.includes(id)) return false;
    memory.fired.push(id);
    return true;
  }

  /** flx600 hook: report a moment; FLX600's entries land in the feed together after the delay. */
  function moment(id: string): void {
    ports.onMoment?.(id, (delayS, entries) =>
      later(delayS, () => {
        for (const entry of entries) say(entry);
      }),
    );
  }

  function persist(): void {
    const save: Saved = {
      ...emptySave(hole.id),
      nodes: savedNodes(net),
      done,
      sticker,
      fired: [...memory.fired],
      hands: hands.stock(),
      stock: { cowork: cowork.stock(), trailer: trailer.stock() },
    };
    writeStored(MESH_SAVE_KEY, JSON.stringify(save));
  }

  function perchTaken(perch: Perch): boolean {
    return net.nodes.some((node) => node.perchId === perch.id);
  }

  function refreshView(): void {
    const state = net.state();
    // While the week gate holds the game the crate is scenery: no beam (newcomer check 2).
    // The seed gateway on the cowork roof keeps its mast but loses halo and beam too.
    heldShown = ports.held?.() === true;
    view.setNodes(
      state.nodes.map((node) => ({
        tip: { x: node.x, y: node.y, z: node.z },
        baseY: node.groundY,
        status: node.status,
        flipped: node.flipped,
        onPerch: node.perchId !== null || node.seed,
        glow: nodeGlows(node.status, heldShown),
      })),
    );
    view.setStrings(
      state.links.map((link) => ({
        from: net.tipOf(link.a) as Vec3,
        to: net.tipOf(link.b) as Vec3,
        state: link.state,
      })),
    );
    view.setPerches(
      hole.perches
        .filter((perch) => !perchTaken(perch))
        .map((perch) => ({
          tip: { x: perch.x, y: groundAt(perch.x, perch.z) + perch.tipM, z: perch.z },
          trap: perch.trap === true,
        })),
    );
    // The crate glows until the first antenna stands: that is where the loop starts.
    // The guided run lights it again whenever its step is "get an antenna".
    const tourCrate =
      tour !== null && tourShown() && tutorTarget(tour, hands.stock() > 0) === 'crate';
    const beacon = crateBeacon({
      held: heldShown,
      done,
      planted: state.planted,
      carrying: hands.stock() > 0,
      tourCrate,
    });
    view.setCrates([{ at: coworkAt, stock: cowork.stock(), beacon }]);
    // The guided run's next stop on the ground gets a beam: the roof's foot, the failure lane.
    const touring = !heldShown && tour !== null && tutorActive(tour) && tourShown();
    const stop = touring && tour ? tutorTarget(tour, hands.stock() > 0) : null;
    const stopAt = stop === 'roof' || stop === 'lane' ? tourSpot() : null;
    view.setSpot(stopAt ? { x: stopAt.x, y: groundAt(stopAt.x, stopAt.z), z: stopAt.z } : null);
    updateChip(state);
    promptDirty = true;
    scanAt = null;
  }

  function updateChip(state: NetState = net.state()): void {
    const next = nextStep(state, ports.next?.() ?? 'all');
    hud.setChip(chipText(state, done), next, done, hands.stock() > 0);
  }

  /** The next step in plain words for this moment: all of it on the card, `show` on the chip. */
  function nextStep(state: NetState, show: NextShow = 'all'): string {
    const guided = tour && !aiming ? tutorNext(tour, hands.stock() > 0) : null;
    if (guided) return show === 'none' || !tutorShown(show, chosen) ? '' : GUIDE_NEXT[guided];
    const perch = near.perch && !perchTaken(near.perch) ? perchName(near.perch) : null;
    const context: NextContext = {
      done,
      carrying: hands.stock() > 0,
      planted: state.planted,
      placesLeft: state.targets.length - state.placesOnAir,
      aiming,
      preview: aiming ? previewBest : null,
      atCrate: near.crate !== null && near.crate.stock() > 0 && hands.stock() === 0,
      perch,
      flipped: near.node?.flipped === true,
    };
    return chipNextText(context, show);
  }

  function signFor(why: WhyId, at: Vec3): SignDraw | null {
    const text = signOf(why);
    const kind = SIGN_KINDS[why];
    return text && kind ? { at, text, kind } : null;
  }

  /**
   * Where the sign of a break stands: at the break when it is far enough to read on its own,
   * over the antenna when the wall is right next to it (a sign inside that wall says nothing).
   */
  function signSpot(tip: Vec3, blockAt: Vec3): Vec3 {
    if (Math.hypot(blockAt.x - tip.x, blockAt.z - tip.z) >= FEEL.signNearM) return blockAt;
    return { x: tip.x, y: tip.y + FEEL.signOverM, z: tip.z };
  }

  function summary(result: PlantResult, sentence: string | null): DebugPlant {
    const why = whyOf(result);
    return {
      id: result.node.id,
      status: result.status,
      links: result.links.length,
      why: result.why
        ? {
            cause: result.why.cause,
            sign: why ? signOf(why) : null,
            blockAt: result.why.blockAt,
            distanceM: result.why.distanceM,
          }
        : null,
      sentence,
      newPlaces: result.newPlaces,
      completed: result.completed,
    };
  }

  /** Strings of the whole network in hop order from the gateway, the longest last. */
  function stringsInHopOrder(): number[] {
    const hop = (id: string): number => net.hopsOf(id) ?? 99;
    const ordered = [...net.links].sort(
      (p, q) => Math.max(hop(p.a), hop(p.b)) - Math.max(hop(q.a), hop(q.b)) || p.distanceM - q.distanceM,
    );
    return ordered.map((link) => link.distanceM);
  }

  function payoff(): void {
    done = true;
    const state = net.state();
    sticker = state.planted < hole.par ? 'under' : state.planted === hole.par ? 'par' : 'over';
    const gateway = net.tipOf(hole.gateway.id) as Vec3;
    view.ring(gateway, FEEL.payoffRingM, FEEL.payoffRingS);
    // Every string once, in hop order, ending on the longest and lowest.
    const lengths = stringsInHopOrder().sort((p, q) => p - q);
    const tail = audio.arpeggio(lengths, 0.11);
    later(tail + 0.2, () => audio.bell());
    later(0.6, () => send(hole.gateway.id));
    later(1.2, () => {
      say({ who: null, hops: null, text: LINES.payoff.done });
      const shown = stickerText(state.planted);
      if (shown) hud.stamp(shown.name, shown.note, shown.kind);
    });
    // The punchline belongs to someone the player has met: Avó Lurdes if her balcony carried
    // the channel, otherwise the flatmates' over-eager agent.
    const lurdes = memory.fired.includes('lurdes-join');
    const punch = lurdes ? LINES.npc.lurdes : LINES.npc.lgtm;
    later(3.2, () => say({ who: punch.name, hops: null, text: punch.done }));
    later(6.5, () => say({ who: null, hops: null, text: LINES.payoff.freeBuild }));
  }

  /** Everything that follows a planted or turned node: looks, sounds, words, save. */
  function afterChange(result: PlantResult, turned: boolean): DebugPlant {
    const tip = { x: result.node.x, y: result.node.y, z: result.node.z };
    const why = whyOf(result);
    recentPlants = [...recentPlants.filter((at) => elapsed - at < 60), elapsed];
    audio.thunk();
    view.ring(tip, FEEL.ringM, FEEL.ringS);
    if (result.links.length > 0) {
      const mine = [...result.links].sort((p, q) => q.distanceM - p.distanceM);
      mine.forEach((link, i) => audio.pluck(link.distanceM, 0.12 + i * 0.09));
      const all = stringsInHopOrder();
      const notes = arpeggioNotes(all.length, recentPlants.length);
      if (!result.completed && all.length > mine.length) {
        later(0.25 + mine.length * 0.09, () => audio.arpeggio(all.slice(0, notes)));
      }
    } else {
      audio.boing(memory.told[why ?? 'alone'] ?? 0);
    }
    const lines = reactions(result, memory, net.hopsOf(result.node.id));
    if (turned) say({ who: null, hops: null, text: fill(LINES.feed.turned, { node: nodeName(result.node) }) });
    for (const line of lines) say(line);
    // flx600 hook: one moment per plant, the most specific first; flx.ts drops what it skips.
    if (why === 'low' || why === 'hill') moment('mesh-why-height');
    else if (why === 'cloud' || why === 'ship') moment(`mesh-why-${why}`);
    if (result.status === 'onAir' && net.hopsOf(result.node.id) === 1) moment('mesh-first-msg');
    for (const place of result.newPlaces) moment(`mesh-join-${place}`);
    if (result.links.some((link) => link.distanceM > 1000)) moment('mesh-long-link');
    const sentence = why ? lines[0]?.text ?? sentenceOf(why) : null;
    if (sentence) lastWhy = sentence;
    if (numbers && result.links.length > 0) {
      const best = [...result.links].sort((p, q) => p.distanceM - q.distanceM)[0];
      say({ who: null, hops: null, text: numberLine(nodeName(result.node), best.distanceM, best.clearance) });
    }
    postSigns = [];
    const perch = result.node.perchId ? hole.perches.find((item) => item.id === result.node.perchId) : null;
    if (result.links.length > 0) {
      // Seen from the street a roof antenna is out of sight: its new strings show through
      // the houses for a moment, with a dotted riser from the feet up to it and a sign
      // over the planter's head.
      const flashed: StringDraw[] = result.links.map((link) => {
        const other = link.a === result.node.id ? link.b : link.a;
        return { from: tip, to: net.tipOf(other) as Vec3, state: link.state };
      });
      let signAt: Vec3 = { x: tip.x, y: tip.y + 0.4, z: tip.z };
      if (perch) {
        const footY = groundAt(perch.foot.x, perch.foot.z);
        const foot = { x: perch.foot.x, y: footY + 1.4, z: perch.foot.z };
        flashed.push({ from: foot, to: { ...tip, y: tip.y - FEEL.headM * 0.5 }, state: 'riser' });
        signAt = { x: perch.foot.x, y: footY + FEEL.perchSignM, z: perch.foot.z };
      }
      view.flash(flashed, FEEL.flashS);
      const word = LINES.signs[result.status as keyof typeof LINES.signs];
      if (word) postSigns.push({ at: signAt, text: word, kind: 'note' });
    }
    let signText: string | null = null;
    if (why) {
      const above = { x: tip.x, y: tip.y + FEEL.signOverM, z: tip.z };
      const broke = result.why && (why === 'hill' || why === 'roof' || why === 'far') ? result.why : null;
      const sign = signFor(why, broke ? signSpot(tip, broke.blockAt) : above);
      if (sign) {
        postSigns.push(sign);
        signText = sign.text;
      }
      // The broken string stays visible as long as its sign: red up to the break, dashed on
      // to the antenna it wanted to reach.
      if (broke && sign) {
        const wanted = net.tipOf(broke.to);
        view.setPreview(null, [
          { from: tip, to: broke.blockAt, state: 'none' },
          ...(wanted ? [{ from: broke.blockAt, to: wanted as Vec3, state: 'cut' as const }] : []),
        ]);
      }
    }
    if (tour && tutorActive(tour)) {
      if (result.status === 'onAir' && tourOnAir === null) tourOnAir = result.node.id;
      if (tour.step === 'fail' && result.status !== 'onAir') tourFailed = { id: result.node.id, sign: signText };
    }
    postSignsLeft = postSigns.length > 0 ? FEEL.signS : 0;
    view.setSigns(postSigns);
    if (result.completed && !done) payoff();
    refreshView();
    persist();
    return summary(result, sentence);
  }

  /** Name and note of the sticker for a finished hole with this many antennas. */
  function stickerText(planted: number): { kind: Sticker; name: string; note: string } | null {
    if (!sticker) return null;
    const s = LINES.stickers;
    if (sticker === 'under') {
      return { kind: sticker, name: s.under, note: fill(s.underNote, { under: Math.max(hole.par - planted, 1) }) };
    }
    if (sticker === 'par') return { kind: sticker, name: s.par, note: s.parNote };
    return { kind: sticker, name: s.over, note: fill(s.overNote, { over: Math.max(planted - hole.par, 1) }) };
  }

  function numberLine(name: string, distanceM: number, clearance: number): string {
    const shown = Number.isFinite(clearance) ? `${Math.min(clearance, 99).toFixed(1)}x` : '99x';
    return fill(LINES.feed.numbers, { node: name, distance: Math.round(distanceM), clearance: shown });
  }

  /** The one way a node enters the world, whoever carries it. */
  function plantNode(point: PlantPoint, count: number, carrier: StockCarrier | null, flipped = false): DebugPlant | null {
    if (carrier && carrier.stock() <= 0) return null;
    const result = net.plantNode(point, count, carrier?.id ?? 'debug', { flipped });
    if (!result) {
      say({ who: null, hops: null, text: LINES.feed.capped });
      return null;
    }
    carrier?.take();
    const summary = afterChange(result, false);
    tourEvent({ type: 'plant', onAir: result.status === 'onAir' });
    return summary;
  }

  function pickUp(id: string): boolean {
    const node = net.nodes.find((item) => item.id === id);
    if (!node || node.seed) return false;
    const before = net.state().targets.filter((target) => target.onAir).map((target) => target.id);
    const name = nodeName(node, net.statusOf(id) === 'bakery');
    if (!net.pickUp(id)) return false;
    if (hands.put(1) === 0) cowork.put(1);
    audio.rattle();
    say({ who: null, hops: null, text: fill(LINES.feed.pickedUp, { node: name }) });
    const after = net.state().targets.filter((target) => target.onAir).map((target) => target.id);
    for (const place of before.filter((item) => !after.includes(item))) {
      const label = LINES.targets[place as keyof typeof LINES.targets] ?? place;
      say({ who: null, hops: null, text: fill(LINES.feed.placeLost, { place: label }) });
    }
    postSigns = [];
    view.setSigns(postSigns);
    view.setPreview(null, []);
    refreshView();
    persist();
    tourEvent({ type: 'pickup' });
    return true;
  }

  function turn(id: string): DebugPlant | null {
    const result = net.turn(id);
    return result ? afterChange(result, true) : null;
  }

  function nearestNodeId(): string {
    let best = hole.gateway.id;
    let bestD = Infinity;
    for (const node of net.nodes) {
      const d = Math.hypot(node.x - pose.x, node.z - pose.z);
      if (d < bestD) {
        bestD = d;
        best = node.id;
      }
    }
    return best;
  }

  function send(from?: string): { reached: number; total: number; text: string } | null {
    const origin = from && net.tipOf(from) ? from : nearestNodeId();
    const tip = net.tipOf(origin);
    if (!tip) return null;
    const node = net.nodes.find((item) => item.id === origin);
    const flood = node?.flipped ? { order: [{ id: origin, hop: 0, from: null }], total: net.nodes.length } : net.flood(origin);
    const reached = flood.order.length;
    const island = net.state().islands.find((group) => group.includes(origin)) ?? [origin];
    const fails = net.nodes.flatMap((item) => net.failsOf(item.id));
    const broke = firstBreak(flood.order, fails);
    const after = broke ? net.nodes.find((item) => item.id === broke.after) : undefined;
    const line = gmLine(reached, flood.total, island.length > reached, after ? nodeName(after) : undefined);
    const last = Math.max(...flood.order.map((step) => step.hop));
    gm = { order: flood.order, t: 0, line, last };
    view.ring(tip, FEEL.ringM, FEEL.ringS);
    audio.tick();
    return { reached, total: flood.total, text: line };
  }

  function setNumbers(on: boolean): void {
    numbers = on;
    writeStored(MESH_NUMBERS_KEY, on ? '1' : '0');
    if (hud.cardOpen) hud.openCard(cardModel());
  }

  function cardModel(): CardModel {
    const state = net.state();
    const name = (id: string): string => {
      const node = net.nodes.find((item) => item.id === id);
      return node ? nodeName(node) : id;
    };
    return {
      holeId: hole.id as CardModel['holeId'],
      state,
      next: nextStep(state),
      lastWhy,
      sticker: stickerText(state.planted),
      numbers,
      preset,
      linkLines: state.links.map((link) => numberLine(`${name(link.a)} - ${name(link.b)}`, link.distanceM, link.clearance)),
    };
  }

  function toggleCard(open = !hud.cardOpen): boolean {
    if (open && firstTime('card-opened')) {
      promptDirty = true;
      persist();
    }
    if (open) hud.openCard(cardModel());
    else hud.closeCard();
    return hud.cardOpen;
  }

  // --- aiming ---------------------------------------------------------------------------

  function aimPoint(): { point: PlantPoint; perch: Perch | null } {
    const perch = near.perch && !perchTaken(near.perch) ? near.perch : null;
    if (perch) return { point: { x: perch.x, z: perch.z, perchId: perch.id }, perch };
    // A stake goes in a step ahead, the way the camera looks, so it never stands between the
    // camera and the figure; against a wall or a step it stays at the feet.
    // The view of the moment Q went down: the aim shot turns the camera, not the stake.
    const ahead = aimForward ?? ports.viewForward?.() ?? { x: Math.sin(pose.heading), z: Math.cos(pose.heading) };
    const x = pose.x + ahead.x * FEEL.stakeAheadM;
    const z = pose.z + ahead.z * FEEL.stakeAheadM;
    const onTerrain = Math.abs(pose.y - groundAt(pose.x, pose.z)) < FEEL.onTerrainM;
    if (roofs.roofAt(x, z) || (onTerrain && Math.abs(groundAt(x, z) - pose.y) > FEEL.stakeStepM)) {
      return { point: { x: pose.x, z: pose.z, groundY: pose.y }, perch: null };
    }
    return { point: { x, z, groundY: onTerrain ? groundAt(x, z) : pose.y }, perch: null };
  }

  function previewNow(): void {
    const { point, perch } = aimPoint();
    const count = perch ? 0 : sections;
    const mount = net.mountAt(point, count);
    const tip = { x: mount.x, y: mount.y, z: mount.z };
    const strings: PreviewString[] = net.preview(point, count);
    const working = strings.filter((item) => item.sight.state !== 'none');
    const broken = strings.filter((item) => item.sight.state === 'none' && item.sight.blockAt);
    // With a string that works, only a break close by is worth a line: something the player
    // could step around. Without one, the nearest breaks are the answer.
    const failed =
      working.length === 0
        ? broken.slice(0, FEEL.signCap - 1)
        : broken
            .filter((item) => {
              const at = item.sight.blockAt as Vec3;
              return Math.hypot(at.x - tip.x, at.z - tip.z) <= FEEL.previewBreakM;
            })
            .slice(0, 1);
    const drawn: StringDraw[] = [...working, ...failed].flatMap((item): StringDraw[] => {
      if (item.sight.state === 'none' && item.sight.blockAt) {
        return [
          { from: tip, to: item.sight.blockAt, state: 'none' },
          { from: item.sight.blockAt, to: item.toTip, state: 'cut' },
        ];
      }
      return [{ from: tip, to: item.toTip, state: item.sight.state }];
    });
    previewSigns = [];
    for (const item of failed) {
      const cause = item.sight.cause;
      if (cause !== 'hill' && cause !== 'roof' && cause !== 'far') continue;
      const sign = signFor(cause, signSpot(tip, item.sight.blockAt as Vec3));
      if (sign) previewSigns.push(sign);
    }
    frameAim(tip, perch !== null, working[0]?.toTip ?? failed[0]?.toTip ?? null);
    view.setPreview(
      { tip, baseY: mount.groundY, foot: perch ? source.origin() : null, empty: hands.stock() === 0 },
      drawn,
    );
    view.setSigns(previewSigns);
    const best = strings.some((item) => item.sight.state === 'good')
      ? 1
      : strings.some((item) => item.sight.state === 'shaky')
        ? 0.5
        : 0;
    audio.aim(true, best);
    previewBest = best === 1 ? 'good' : best === 0.5 ? 'shaky' : 'none';
    updateChip();
    // One everyday sentence when the answer changes, not one per tick.
    const cause = best === 0 ? (broken[0]?.sight.cause ?? null) : null;
    const told = cause === 'hill' || cause === 'roof' || cause === 'far' ? cause : null;
    if (told && told !== previewTold) {
      const repeat = memory.told[told] ?? 0;
      memory.told[told] = repeat + 1;
      const text = freshSentence(told, repeat);
      if (text) say({ who: null, hops: null, text });
    }
    previewTold = told ?? previewTold;
    previewAt = { x: pose.x, z: pose.z, sections: count, perch: perch?.id ?? null };
    previewClock = 0;
  }

  /**
   * While aiming at a perch or in the guided run, the camera steps to the side and looks at the
   * new antenna and its best string, so the line is on screen (Felix got lost: from the follow
   * camera under a roof nothing orange shows). Other aims keep the player's own view.
   */
  function frameAim(tip: Vec3, onPerch: boolean, other: Vec3 | null): void {
    if (!ports.frame || (!onPerch && !(tour && tutorActive(tour)))) return;
    const toward = other ?? tip;
    const ahead = ports.viewForward?.() ?? { x: Math.sin(pose.heading), z: Math.cos(pose.heading) };
    let dx = toward.x - tip.x;
    let dz = toward.z - tip.z;
    const length = Math.hypot(dx, dz);
    const reach = Math.min(length, FEEL.aimShotReachM);
    if (length > 1e-3) {
      dx /= length;
      dz /= length;
    } else {
      dx = ahead.x;
      dz = ahead.z;
    }
    const rise = length > 1e-3 ? ((toward.y - tip.y) * reach) / length : 0;
    const end = { x: tip.x + dx * reach, y: tip.y + rise, z: tip.z + dz * reach };
    const look = { x: (tip.x + end.x) / 2, y: (tip.y + end.y) / 2, z: (tip.z + end.z) / 2 };
    // Across the string, on the side the camera already is: behind the player.
    let nx = -dz;
    let nz = dx;
    if (nx * -ahead.x + nz * -ahead.z < 0) {
      nx = -nx;
      nz = -nz;
    }
    const away = Math.max(FEEL.aimShotM, reach * 0.9);
    const eye = {
      x: look.x + nx * away,
      y: pose.y + FEEL.aimShotUpM + (look.y - pose.y) * 0.35,
      z: look.z + nz * away,
    };
    ports.frame({ eye, look });
    framed = true;
  }

  /** Frame the red antenna of the tour's failure and the string it wanted. */
  function frameFailure(): void {
    const node = tourFailed ? net.nodes.find((item) => item.id === tourFailed?.id) : undefined;
    if (!node) return;
    const tip = { x: node.x, y: node.y, z: node.z };
    const fail = net.failsOf(node.id)[0];
    frameAim(tip, true, fail ? (net.tipOf(fail.to) as Vec3 | null) : null);
  }

  function unframe(): void {
    if (!framed) return;
    framed = false;
    ports.frame?.(null);
  }

  function startAim(): void {
    if (aiming) return;
    aiming = true;
    aimForward = ports.viewForward?.() ?? null;
    previewTold = null;
    postSigns = [];
    postSignsLeft = 0;
    scan();
    previewNow();
    promptDirty = true;
  }

  function endAim(plant: boolean): void {
    if (!aiming) return;
    aiming = false;
    const forward = aimForward;
    aimForward = null;
    previewBest = null;
    audio.aim(false);
    unframe();
    previewSigns = [];
    view.setPreview(null, []);
    view.setSigns([]);
    promptDirty = true;
    updateChip();
    if (!plant || hands.stock() === 0 || !hands.canRelease()) return;
    aimForward = forward;
    const { point, perch } = aimPoint();
    aimForward = null;
    plantNode(point, perch ? 0 : sections, hands, source.speed() > FEEL.flipSpeedMps);
  }

  // --- proximity and prompt -------------------------------------------------------------

  function scan(): void {
    scanAt = { x: pose.x, z: pose.z };
    const flat = (x: number, z: number): number => Math.hypot(x - pose.x, z - pose.z);
    let crate: StockCarrier | null = null;
    for (const item of crates) {
      const at = item.pose();
      if (at && flat(at.x, at.z) <= FEEL.crateReachM) crate = item;
    }
    let perch: Perch | null = null;
    let perchD: number = FEEL.perchReachM;
    for (const item of hole.perches) {
      const d = flat(item.foot.x, item.foot.z);
      if (d <= perchD) {
        perchD = d;
        perch = item;
      }
    }
    let node: MeshNode | null = null;
    let nodeD = Infinity;
    for (const item of net.nodes) {
      if (item.seed) continue;
      const host = item.perchId ? hole.perches.find((p) => p.id === item.perchId) : null;
      const d = host ? flat(host.foot.x, host.foot.z) : flat(item.x, item.z);
      if (d <= (host ? FEEL.perchReachM : FEEL.nodeReachM) && d < nodeD) {
        nodeD = d;
        node = item;
      }
    }
    // The trailer crate fills up again next to the cowork crate.
    const rear = trailer.pose();
    if (rear && trailer.stock() < trailer.capacity) {
      if (Math.hypot(rear.x - coworkAt.x, rear.z - coworkAt.z) <= FEEL.refillReachM) {
        trailer.refill();
        say({ who: null, hops: null, text: LINES.feed.trailerRefilled });
        persist();
      }
    }
    near = { crate, perch, node };
    promptDirty = true;
    updateChip();
    // The first visit to a perch asks its host; the host always says yes, in their own way.
    if (perch && firstTime(`host:${perch.id}`)) {
      const ask = LINES.perches[perch.id as keyof typeof LINES.perches]?.ask;
      if (ask) say({ who: null, hops: null, text: ask });
      if (perch.id === 'lurdes-balcony') moment('mesh-perch-lurdes'); // flx600 hook
      persist();
    }
  }

  const perchName = (perch: Perch): string =>
    LINES.perches[perch.id as keyof typeof LINES.perches]?.name ?? perch.id;

  function buildPrompt(): string | null {
    if (!hasPose || ports.blocked() || !onFoot()) return null;
    const p = LINES.prompt;
    const nodeLabel = near.node ? nodeName(near.node, net.statusOf(near.node.id) === 'bakery') : '';
    if (holdS >= 0 && near.node) return fill(p.pickupHold, { node: nodeLabel });
    const pickable = tutorAllowsPickup(tour);
    if (aiming) {
      if (hands.stock() === 0) return p.surveying;
      const perch = near.perch && !perchTaken(near.perch) ? near.perch : null;
      if (perch) return fill(p.aimingPerch, { perch: perchName(perch) });
      return fill(p.aiming, { sections, max: RULES['mount.maxSections'].value });
    }
    // The guided run's roof step: the way to the beam, not a key the coach has not asked for.
    const toRoof = tour !== null && tutorActive(tour) && tourShown() && hands.stock() > 0 &&
      tutorTarget(tour, true) === 'roof';
    if (toRoof && !(near.perch && !perchTaken(near.perch))) return p.toBeam;
    if (near.crate && ports.scooterM() > FEEL.scooterKeepM) {
      if (hands.stock() > 0) return p.handsFull;
      if (near.crate.stock() <= 0) return p.crateEmpty;
      const template = near.crate.id === 'trailer' ? p.takeTrailer : p.take;
      return fill(template, { left: near.crate.stock() });
    }
    if (near.node?.flipped && pickable) return fill(p.turn, { node: nodeLabel });
    if (hands.stock() > 0) {
      if (near.perch && !perchTaken(near.perch)) return fill(p.aimPerch, { perch: perchName(near.perch) });
      return p.aim;
    }
    if (near.node && pickable) return fill(p.pickup, { node: nodeLabel });
    if (near.perch && !perchTaken(near.perch)) return p.survey;
    // The survey card's key is the HUD's one Tab hint ("Tab antennas"), not a second one here.
    return null;
  }

  // --- keys -----------------------------------------------------------------------------

  const playing = (): boolean => hasPose && !ports.blocked() && !howtoOpen() && onFoot();

  /** The coach's line of the guided run's step, or null. */
  function coachModel(): CoachModel | null {
    if (!tour || !tutorActive(tour) || !tourShown()) return null;
    const line = MESH_GUIDE[tour.step as keyof typeof MESH_GUIDE];
    if (!line) return null;
    const { n, total } = tutorNumber(tour.step);
    const sign = tour.step === 'pickup' && tourFailed?.sign ? fill(GUIDE_UI.signSays, { sign: tourFailed.sign }) : null;
    return {
      who: line.who,
      text: fill(line.text, { places: hole.targets.length, par: hole.par, names: placeNames() }),
      keys: line.keys,
      step: n,
      total,
      note: tour.note ? GUIDE_UI[tour.note] : sign,
      next: TUTOR_READ_S[tour.step] !== undefined,
    };
  }

  /** The four places, named: "Cathedral, Market Hall, Barreirinha and Monte". */
  function placeNames(): string {
    const names = hole.targets.map((target) => LINES.targets[target.id as keyof typeof LINES.targets] ?? target.id);
    if (names.length < 2) return names[0] ?? '';
    return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }

  /** Where the step of the guided run happens, with the goal chip's words; null outside it. */
  function tourSpot(): { text: string; x: number; z: number } | null {
    if (!tour || !tutorActive(tour)) return null;
    const target = tutorTarget(tour, hands.stock() > 0);
    const roof = hole.perches.find((perch) => perch.id === 'cowork-roof');
    const nodeAt = (id: string | null): { x: number; z: number } | null => {
      const node = id ? net.nodes.find((item) => item.id === id) : undefined;
      if (!node) return null;
      const host = node.perchId ? hole.perches.find((perch) => perch.id === node.perchId) : null;
      return host ? host.foot : { x: node.x, z: node.z };
    };
    switch (target) {
      case 'crate':
        return { text: GUIDE_UI.crateTarget, ...hole.crateAt };
      case 'roof':
        return roof ? { text: GUIDE_UI.roofTarget, ...roof.foot } : null;
      case 'lane':
        return { text: GUIDE_UI.laneTarget, ...(hole.probes.tourFail ?? hole.crateAt) };
      case 'onair': {
        const at = nodeAt(tourOnAir) ?? roof?.foot ?? null;
        return at ? { text: GUIDE_UI.onAirTarget, x: at.x, z: at.z } : null;
      }
      case 'stake': {
        const at = nodeAt(tourFailed?.id ?? null) ?? hole.probes.tourFail ?? null;
        return at ? { text: GUIDE_UI.stakeTarget, x: at.x, z: at.z } : null;
      }
      case 'place': {
        const dark = net.state().targets.filter((item) => !item.onAir).map((item) => item.id);
        let best: { id: string; x: number; z: number } | null = null;
        let bestD = Infinity;
        for (const item of hole.targets) {
          const d = Math.hypot(item.x - pose.x, item.z - pose.z);
          if (dark.includes(item.id) && d < bestD) {
            best = item;
            bestD = d;
          }
        }
        if (!best) return null;
        return { text: LINES.targets[best.id as keyof typeof LINES.targets] ?? best.id, x: best.x, z: best.z };
      }
      default:
        return null;
    }
  }

  /** The goal chip during the guided run: where the step happens. */
  function tourObjective(): { text: string; distanceM: number; x: number; z: number } | null {
    if (!hasPose || !tourShown()) return null;
    const spot = tourSpot();
    if (!spot) return null;
    return { text: spot.text, distanceM: Math.hypot(spot.x - pose.x, spot.z - pose.z), x: spot.x, z: spot.z };
  }
  const typing = (event: KeyboardEvent): boolean => {
    const target = event.target as HTMLElement | null;
    return target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
  };
  const swallow = (event: KeyboardEvent): void => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  function onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || typing(event)) return;
    if (event.code === 'Escape') {
      if (aiming) {
        endAim(false);
        swallow(event);
      } else if (hud.cardOpen) {
        hud.closeCard();
        swallow(event);
      }
      return;
    }
    // The tour's keys work on the scooter too: the coach shows "K: skip the tour" there.
    const tourKeys = tour && tutorActive(tour) && !event.repeat && tourShown();
    if (hasPose && !ports.blocked() && !howtoOpen() && tour && tourKeys) {
      if (event.code === 'KeyK') {
        tourEvent({ type: 'skip' });
        swallow(event);
        return;
      }
      const enter = event.code === 'Enter' || event.code === 'NumpadEnter';
      if (enter && TUTOR_READ_S[tour.step] !== undefined) {
        tourEvent({ type: 'next' });
        swallow(event);
        return;
      }
    }
    if (!playing()) return;
    if (event.code === 'Tab') {
      toggleCard();
      swallow(event);
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case 'KeyE': {
        const crate = near.crate;
        if (!crate || aiming || ports.scooterM() <= FEEL.scooterKeepM) return;
        // The crate has the key: nothing else reacts to this press.
        swallow(event);
        if (hands.stock() > 0 || !crate.take()) return;
        chosen = true;
        hands.put(1);
        audio.rattle();
        say({ who: null, hops: null, text: LINES.feed.taken });
        refreshView();
        persist();
        return;
      }
      case 'KeyQ':
        startAim();
        return;
      case 'KeyR':
        if (aiming) {
          if (near.perch && !perchTaken(near.perch)) return;
          sections = (sections + 1) % (RULES['mount.maxSections'].value + 1);
          audio.tick();
          previewNow();
          promptDirty = true;
        } else if (near.node?.flipped) {
          turn(near.node.id);
        }
        return;
      case 'KeyX':
        if (!aiming && near.node && tutorAllowsPickup(tour)) {
          holdS = 0;
          promptDirty = true;
        }
        return;
      case 'KeyB':
        send();
        return;
      default:
    }
  }

  function onKeyUp(event: KeyboardEvent): void {
    if (event.code === 'KeyQ') endAim(playing());
    if (event.code === 'KeyX' && holdS >= 0) {
      holdS = -1;
      promptDirty = true;
    }
  }

  function onBlur(): void {
    endAim(false);
    holdS = -1;
  }

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', onBlur);

  refreshView();

  // --- frame ----------------------------------------------------------------------------

  function updateGm(dt: number): void {
    if (!gm) return;
    const before = Math.floor(gm.t / FEEL.gmHopS);
    gm.t += dt;
    const hopNow = Math.floor(gm.t / FEEL.gmHopS);
    if (hopNow > before && hopNow <= gm.last) audio.tick();
    const frac = gm.t / FEEL.gmHopS - hopNow;
    const dots: Vec3[] = [];
    for (const step of gm.order) {
      if (step.hop !== hopNow + 1 || !step.from) continue;
      const a = net.tipOf(step.from);
      const b = net.tipOf(step.id);
      if (!a || !b) continue;
      dots.push({ x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac + 0.6, z: a.z + (b.z - a.z) * frac });
    }
    view.setDots(dots);
    if (gm.t >= gm.last * FEEL.gmHopS) {
      say({ who: null, hops: null, text: gm.line });
      audio.bell();
      view.setDots([]);
      gm = null;
    }
  }

  const api: Mesh = {
    update(dt, subject): void {
      pose.x = subject.x;
      pose.y = subject.y;
      pose.z = subject.z;
      pose.speed = subject.speed;
      pose.heading = subject.heading;
      hasPose = true;
      elapsed += dt;
      view.setVisible(ports.hidden?.() !== true);
      if ((ports.held?.() === true) !== heldShown) refreshView(); // the week gate opened or shut
      view.update(dt, { width: window.innerWidth, height: window.innerHeight });
      hud.update(dt);
      updateGm(dt);
      while (timers.length > 0 && timers[0].at <= elapsed) timers.shift()?.run();
      if (postSignsLeft > 0) {
        postSignsLeft -= dt;
        if (postSignsLeft <= 0 && !aiming) {
          postSigns = [];
          view.setSigns([]);
          view.setPreview(null, []);
        }
      }
      // While aiming the antenna is the ghost out there, not the one on the back.
      if (hands.stock() > 0 && !aiming) {
        const sway = Math.sin(elapsed * 9) * 0.07 * Math.min(pose.speed / 4, 1.6) + Math.sin(elapsed * 2.3) * 0.02;
        view.setCarried(source.origin(), pose.heading, sway);
      } else {
        view.setCarried(null);
      }
      if (!playing()) {
        if (aiming) endAim(false);
        if (holdS >= 0) holdS = -1;
        if (promptText !== null) promptDirty = true;
      } else {
        // The how-to card and the brief wait for the first steps of the player's own, so a
        // greeting does not swallow them; the card also waits for a quiet moment of the story.
        if (!introSaid || cardDue) {
          introFrom ??= { x: pose.x, z: pose.z };
          if (Math.hypot(pose.x - introFrom.x, pose.z - introFrom.z) > FEEL.introAfterM) {
            if (cardDue && (ports.quiet?.() ?? true) && tourShown()) {
              cardDue = false;
              // Got it or Esc: the guided run starts (K skips it at any step). Only "Skip all
              // cards (OG)" leaves it out.
              const shown = howtoGate('mesh', ports.container, (choice) => {
                if (choice === 'play' || choice === 'close') startTour();
              });
              // Cards turned off (an OG skip in the intro, say): one line says where the run is.
              if (!shown && !tour && firstTime('tour-off-hint')) {
                coach.farewell(GUIDE_UI.offHint);
                persist();
              }
            }
            // A card held for a story quest still lets the intro line announce the game.
            if (!introSaid && (!cardDue || !tourShown())) {
              introSaid = true;
              if (firstTime('intro')) {
                say({ who: null, hops: null, text: LINES.hole['first-light'].intro });
                persist();
              }
            }
          }
        }
        // Idle cost: this one distance check.
        if (!scanAt || Math.hypot(pose.x - scanAt.x, pose.z - scanAt.z) > 0.5) scan();
        if (tour) {
          tourEvent({
            type: 'tick',
            dt,
            facts: {
              nearCrate: near.crate !== null && near.crate.stock() > 0,
              carrying: hands.stock() > 0,
              nearRoof: near.perch?.id === 'cowork-roof',
              aiming,
            },
          });
        }
        if (aiming) {
          previewClock += dt;
          const moved = previewAt ? Math.hypot(pose.x - previewAt.x, pose.z - previewAt.z) : Infinity;
          const perch = near.perch && !perchTaken(near.perch) ? near.perch.id : null;
          const changed = perch !== (previewAt?.perch ?? null);
          if (previewClock >= 1 / FEEL.previewHz && (moved >= FEEL.previewMoveM || changed)) previewNow();
        }
        if (holdS >= 0) {
          holdS += dt;
          if (!near.node) holdS = -1;
          else if (holdS >= FEEL.pickupHoldS) {
            holdS = -1;
            pickUp(near.node.id);
          }
        }
      }
      if (promptDirty) {
        promptText = buildPrompt();
        promptDirty = false;
      }
      coach.update(dt);
      coach.show(hasPose && !ports.blocked() && !howtoOpen() && ports.hidden?.() !== true ? coachModel() : null);
    },
    prompt: () => promptText,
    objective: () => tourObjective(),
    guide(): void {
      chosen = true;
      startTour();
    },
    release(): void {
      if (!chosen) return;
      chosen = false;
      promptDirty = true;
      refreshView();
    },
    started,
    debug: {
      start(): MeshDebugState {
        if (hands.stock() === 0) hands.put(1);
        refreshView();
        return api.debug.state() as MeshDebugState;
      },
      plant: (x, z, count = 0, flipped = false) =>
        plantNode({ x: Number(x), z: Number(z) }, Number(count) || 0, null, flipped === true),
      plantAt(perchId): DebugPlant | null {
        const perch = hole.perches.find((item) => item.id === perchId);
        return perch ? plantNode({ x: perch.x, z: perch.z, perchId: perch.id }, 0, null) : null;
      },
      pickUp: (id) => pickUp(String(id)),
      turn: (id) => turn(String(id)),
      send: (from) => send(from),
      why: (x, z, count = 0) =>
        net.preview({ x: Number(x), z: Number(z) }, Number(count) || 0, 64).map((item) => ({
          to: item.to,
          state: item.sight.state,
          cause: item.sight.cause,
          blockAt: item.sight.blockAt,
          distanceM: item.sight.distanceM,
        })),
      card: (open) => toggleCard(open),
      numbers(on): boolean {
        if (on !== undefined) setNumbers(on === true);
        return numbers;
      },
      state(): MeshDebugState {
        return {
          ...net.state(),
          enabled: true,
          hands: hands.stock(),
          crates: { cowork: cowork.stock(), trailer: trailer.stock() },
          aiming,
          sections,
          done,
          sticker,
          chip: chipText(net.state(), done),
          prompt: promptText,
          feed: hud.feedLog(),
          lastWhy,
          cardOpen: hud.cardOpen,
          numbers,
          preset,
          view: view.stats(),
          next: nextStep(net.state()),
          tour: tour && tutorActive(tour) ? tour.step : null,
          coach: coach.text,
        };
      },
      tour(action): TutorState | null {
        if (action === 'start') startTour();
        else if (action === 'skip') tourEvent({ type: 'skip' });
        else if (action === 'next') tourEvent({ type: 'next' });
        return tour ? { ...tour } : null;
      },
      reset(): void {
        net.reset();
        done = false;
        sticker = null;
        memory.fired.length = 0;
        memory.streetRun = 0;
        memory.told = {};
        lastWhy = null;
        hands.set(0);
        cowork.refill();
        trailer.refill();
        gm = null;
        timers.length = 0;
        postSigns = [];
        view.setSigns([]);
        view.setPreview(null, []);
        view.setDots([]);
        tour = null;
        storeTour();
        refreshView();
        persist();
      },
    },
    dispose(): void {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
      audio.dispose();
      coach.dispose();
      hud.dispose();
      view.dispose();
    },
  };
  return api;
}
