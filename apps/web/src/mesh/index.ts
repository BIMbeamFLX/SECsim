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
  placeCount,
  reactions,
  sentenceOf,
  signOf,
  whyOf,
} from './explain';
import { FEEL, MESH_NUMBERS_KEY, MESH_SAVE_KEY } from './feel.data';
import { type CardModel, chipText, createMeshHud } from './hud';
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
import { emptySave, parseSave, restoreNodes, type Saved, savedNodes, type Sticker } from './store';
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
  /** True while the world shows a cinematic: the mesh objects hide. */
  hidden?(): boolean;
  /** Where the camera looks, flat unit vector; a stake goes in that way, off the camera. */
  viewForward?(): { x: number; z: number };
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
}

/** The mesh gameplay of the running game. */
export interface Mesh {
  /** One frame; call next to the minigames' update. */
  update(dt: number, subject: MeshSubject): void;
  /** HUD hint, or null; the last term of the game's prompt chain. */
  prompt(): string | null;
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
  debug: {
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
    view.setNodes(
      state.nodes.map((node) => ({
        tip: { x: node.x, y: node.y, z: node.z },
        baseY: node.groundY,
        status: node.status,
        flipped: node.flipped,
        onPerch: node.perchId !== null || node.seed,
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
    const beacon = !done && state.planted === 0 && hands.stock() === 0;
    view.setCrates([{ at: coworkAt, stock: cowork.stock(), beacon }]);
    hud.setChip(chipText(state, done), nextStep(state), done, hands.stock() > 0);
    promptDirty = true;
    scanAt = null;
  }

  /** The next step under the chip, in a few words. */
  function nextStep(state: NetState): string {
    const next = LINES.chip.next;
    if (done) return next.free;
    if (hands.stock() > 0) return next.aim;
    if (state.planted === 0) return next.crate;
    return fill(next.places, { places: placeCount(state.targets.length - state.placesOnAir) });
  }

  function signFor(why: WhyId, at: Vec3): SignDraw | null {
    const text = signOf(why);
    const kind = SIGN_KINDS[why];
    return text && kind ? { at, text, kind } : null;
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
      if (shown) hud.stamp(shown.name, shown.note);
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
    if (why) {
      const above = { x: tip.x, y: tip.y + 0.4, z: tip.z };
      const blockedAt = result.why && (why === 'hill' || why === 'roof' || why === 'far') ? result.why.blockAt : above;
      const sign = signFor(why, blockedAt);
      if (sign) postSigns.push(sign);
      // The broken string stays visible as long as its sign.
      if (result.why && sign && blockedAt !== above) {
        view.setPreview(null, [{ from: tip, to: result.why.blockAt, state: 'none' }]);
      }
    }
    postSignsLeft = postSigns.length > 0 ? FEEL.signS : 0;
    view.setSigns(postSigns);
    if (result.completed && !done) payoff();
    refreshView();
    persist();
    return summary(result, sentence);
  }

  /** Name and note of the sticker for a finished hole with this many antennas. */
  function stickerText(planted: number): { name: string; note: string } | null {
    if (!sticker) return null;
    const s = LINES.stickers;
    if (sticker === 'under') return { name: s.under, note: fill(s.underNote, { under: Math.max(hole.par - planted, 1) }) };
    if (sticker === 'par') return { name: s.par, note: s.parNote };
    return { name: s.over, note: fill(s.overNote, { over: Math.max(planted - hole.par, 1) }) };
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
    return afterChange(result, false);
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
    const ahead = ports.viewForward?.() ?? { x: Math.sin(pose.heading), z: Math.cos(pose.heading) };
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
    const drawn: StringDraw[] = [...working, ...failed].map((item) => ({
      from: tip,
      to: item.sight.state === 'none' && item.sight.blockAt ? item.sight.blockAt : item.toTip,
      state: item.sight.state,
    }));
    previewSigns = [];
    for (const item of failed) {
      const cause = item.sight.cause;
      if (cause !== 'hill' && cause !== 'roof' && cause !== 'far') continue;
      const sign = signFor(cause, item.sight.blockAt as Vec3);
      if (sign) previewSigns.push(sign);
    }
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

  function startAim(): void {
    if (aiming) return;
    aiming = true;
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
    audio.aim(false);
    previewSigns = [];
    view.setPreview(null, []);
    view.setSigns([]);
    promptDirty = true;
    if (!plant || hands.stock() === 0 || !hands.canRelease()) return;
    const { point, perch } = aimPoint();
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
    if (aiming) {
      if (hands.stock() === 0) return p.surveying;
      const perch = near.perch && !perchTaken(near.perch) ? near.perch : null;
      if (perch) return fill(p.aimingPerch, { perch: perchName(perch) });
      return fill(p.aiming, { sections, max: RULES['mount.maxSections'].value });
    }
    if (near.crate && ports.scooterM() > FEEL.scooterKeepM) {
      if (hands.stock() > 0) return p.handsFull;
      if (near.crate.stock() <= 0) return p.crateEmpty;
      const template = near.crate.id === 'trailer' ? p.takeTrailer : p.take;
      return fill(template, { left: near.crate.stock() });
    }
    if (near.node?.flipped) return fill(p.turn, { node: nodeLabel });
    if (hands.stock() > 0) {
      if (near.perch && !perchTaken(near.perch)) return fill(p.aimPerch, { perch: perchName(near.perch) });
      return p.aim;
    }
    if (near.node) return fill(p.pickup, { node: nodeLabel });
    if (near.perch && !perchTaken(near.perch)) return p.survey;
    // Until the player has opened the survey card once, the free prompt line points to it.
    if (!memory.fired.includes('card-opened')) return p.card;
    return null;
  }

  // --- keys -----------------------------------------------------------------------------

  const playing = (): boolean => hasPose && !ports.blocked() && onFoot();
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
        if (!aiming && near.node) {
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
        // The brief waits for the first steps of the player's own, so a greeting does not
        // swallow it.
        if (!introSaid) {
          introFrom ??= { x: pose.x, z: pose.z };
          if (Math.hypot(pose.x - introFrom.x, pose.z - introFrom.z) > FEEL.introAfterM) {
            introSaid = true;
            if (firstTime('intro')) {
              say({ who: null, hops: null, text: LINES.hole['first-light'].intro });
              persist();
            }
          }
        }
        // Idle cost: this one distance check.
        if (!scanAt || Math.hypot(pose.x - scanAt.x, pose.z - scanAt.z) > 0.5) scan();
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
    },
    prompt: () => promptText,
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
        };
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
        refreshView();
        persist();
      },
    },
    dispose(): void {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
      audio.dispose();
      hud.dispose();
      view.dispose();
    },
  };
  return api;
}
