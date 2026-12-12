import type { FlxDebugState } from './npc/flx';
import type { IntroDebugApi } from './cinematic';
import { isQuality, type Quality } from './config';
import type { Game, GameState, LayerInfo } from './game';
import type { LockinDebugApi } from './lockin';
import type { MeshDebugApi } from './mesh'; // mesh hook
import type { RadioDebugApi } from './audio/radio';
import type { BenchDebugApi } from './bench'; // bench hook
import type { PingPongDebugApi } from './minigames';
import type { NavigationState } from './navigation';
import { type PasserInfo, passersbyParam } from './npc/passersby';
import type { NpcInfo } from './npc/system';
import type { SeatsDebugApi } from './npc/seatsDebug'; // seat hook
import type { StoryObjective, StoryState } from './objectives';
import type { FlatDebugApi } from './flat'; // flat hook
import type { QuestsDebugApi } from './quests';
import type { AvatarInfo } from './player/avatar';
import type { OrbitView, PhotoPose } from './player/camera';
import { closeHowtoCard, openHowtoCard, openHowtoId, readHowto, writeHowto } from './ui/howto';
import type { HowtoId } from './ui/howto.data';
import { type HowtoChoice, type HowtoState, isHowtoId, resetHowto } from './ui/howto-state';
import { type TalksDebugApi, talkParam } from './talks'; // talks hook
import type { TaxiDebugApi } from './taxi'; // flow hook
import type { WalletDebugApi } from './wallet'; // wallet hook
import { isMenuTab, type MenuState, type MenuTab } from './ui/menu';
import type { ScooterDebugApi } from './vehicles';
import type { Week1DebugApi } from './week1'; // calendar hook
import { type BuildEnv, cheatsEnabled } from './buildFlags';
import { QUESTS } from './quests/quests.data';
import type { TalkId } from './talks/types';

/** Stable automation interface exposed as window.__secsim. */
export interface DebugApi {
  /** Player, frame statistics, camera and per-layer triangles and draw calls. */
  getState(): GameState;
  /**
   * Triangles and draw calls per layer by distance band (default 50, 150, 400, 1000 m);
   * objects > 0 adds that many heaviest drawables per layer by name.
   */
  distanceStats(bandsM?: readonly number[], objects?: number): ReturnType<Game['distanceStats']>;
  /** Teleport to a location by number or name; false if unknown. */
  teleport(nameOrNr: string | number): boolean;
  /** Teleport to the walkable point nearest to local (x, z); false if none. */
  teleportTo(x: number, z: number): boolean;
  /** Set the time of day in hours, 0..24. */
  setTime(hours: number): void;
  /**
   * Switch quality by hand, or 'auto' to let the game pick tier and render scale again;
   * resolves to false for an unknown tier. getState().render tells what runs.
   */
  setQuality(quality: Quality | 'auto'): Promise<boolean>;
  /** Get a tier ready ahead (what a settings menu does when it opens); false if unknown. */
  prepareQuality(quality: Quality): Promise<boolean>;
  /** Set the follow camera: yaw and pitch in radians (yaw 0 looks north), distance in metres. */
  setView(view: OrbitView): void;
  /** Detach the camera to a pose in local metres; photo(null) follows the player again. */
  photo(pose: PhotoPose | null): boolean;
  /** Hide or show the HUD. */
  hideHud(hidden?: boolean): void;
  /**
   * Pause menu: open(tab?) with 'controls', 'settings' or 'credits' (false while blocked or
   * for an unknown page), close(), state().
   */
  menu: { open(tab?: MenuTab): boolean; close(): void; state(): MenuState };
  /**
   * Scooter: mount(), dismount(), getState(), teleportTo(x, z, heading?), drive(input | null),
   * trailer(), toggleTrailer().
   */
  scooter: ScooterDebugApi;
  /** Table tennis: state(), open(), start(difficulty?), autoplay(on?), finish(winner), close(). */
  pingpong: PingPongDebugApi;
  /** Lock-in W1: state(), open(), examine, use, combine, dial, press, hint, bitblitboi,
   * clanker, bank, ship(), show(choice?), close(), reset(). */
  lockin: LockinDebugApi;
  /**
   * Mesh gameplay (mesh hook): start(), plant(x, z, sections?, flipped?), plantAt(perchId),
   * pickUp(id), turn(id), send(from?), why(x, z, sections?), card(open?), numbers(on?),
   * state(), reset(). With ?mesh=0 state() is { enabled: false }.
   */
  mesh: MeshDebugApi;
  /**
   * How-to cards: open(id) shows a card as before a first play, close(choice?), state() (the
   * open card and what is stored), reset() (every card due again).
   */
  howto: {
    open(id: HowtoId): boolean;
    close(choice?: HowtoChoice): void;
    state(): { open: HowtoId | null; stored: HowtoState };
    reset(): void;
  };
  /**
   * The slide talks (talks hook): state(), start(id), next(), slide(n), choose(i), skip(),
   * builder(on?), close(), reset(). ?talk=<id> opens one after the intro (ids: TALK_ORDER).
   */
  talks: TalksDebugApi;
  /** The taxi (flow hook): state(), call(), choose(i), skip(), know(nr). */
  taxi: TaxiDebugApi;
  /** The wallet (wallet hook): state(), show(on?), openSwap(via), press(), skip(), pay(), reset(). */
  wallet: WalletDebugApi;
  /**
   * FLX600 (flx600 hook): state(), eager(on) skips chance, cooldown and caps, reset() forgets
   * fired quips, muted(), setMuted(on).
   */
  flx: {
    state(): FlxDebugState;
    eager(on: boolean): void;
    reset(): void;
    muted(): boolean;
    setMuted(on: boolean): void;
  };
  /**
   * Bench Day (bench hook): start(), step(n), skipCrawl(), lane('link' | 'chat', lane), mute(n),
   * gate(seed?, bot?), claim(row, sticker), act(id), state(), reset(). ?bench=0: { enabled: false }.
   */
  bench: BenchDebugApi;
  /**
   * WEB5 FM, the scooter radio: state() (track on air, deck, off air, next, the tracks played
   * this session, week, night, the playlist that may play now, picks since the theme, rotation,
   * chip), skipToEnd(leftS?) jumps near the end of the track on air, next() plays the next
   * track. setTime(h) sets the clock, so night (the lamps' window) changes the playlist. null
   * without the theme player.
   */
  radio: RadioDebugApi | null;
  /**
   * Objectives: state(), complete(id) (e.g. complete('play-match')), objective() and the chip's
   * upcoming() step, use() (E at the bed), ride() (start the Sunday ride to the flat). Over a
   * save that is past the ride, ride() starts nothing: use a fresh profile or quests.newGame()
   * (it reloads) first. calendar hook: jump(id) (forward only, never in a beat), day(), skip()
   * (ends the beat that plays) and chip() (the goal chip's text as the HUD shows it, with the
   * weekday, without the distance).
   */
  story: {
    state(): StoryState;
    complete(id: string): boolean;
    objective(): StoryObjective | null;
    upcoming(): StoryObjective | null;
    use(): boolean;
    ride(): void;
    jump(id: string): boolean;
    day(): string;
    skip(): boolean;
    chip(): string;
  };
  /**
   * Week 1 (calendar hook, src/week1): state(), flags(), set(f), clear(f), reset(), and one
   * branch per part: monday, heist, friday. A part that is still P1's placeholder answers false
   * or null and is listed in state().stubs.
   */
  w1: Week1DebugApi;
  /**
   * Street doors of the rooms (calendar hook): doors() lists each door's name, room ids and
   * where E opens it; entrance() is what the door at the player offers now, or null.
   */
  rooms: {
    doors(): RoomDoorInfo[];
    entrance(): { name: string; ids: readonly string[] } | null;
  };
  /**
   * The quest log (src/quests): state() (finished, heard, cheated, cursor, week, weeksDone),
   * finishQuest() and jumpToWeek(n) (cheats; the director follows at the next sync), newGame()
   * (moves the save into secsim.backup.v1 and reloads; the log is shut from the call until the
   * page has reloaded). For test scripts: after newGame() the game starts on Sunday. Where the
   * intro plays (a plain address) that is the intro; where it is suppressed (?intro=0, any dev
   * parameter, automation) it is the flat door with the fob as the goal, while a fresh profile
   * on the same address starts on Monday at the flat door, on the way to the cowork.
   */
  quests: QuestsDebugApi;
  /** Sunday evening at the flat (flat hook): state() of CATCH! and the sleep card, press(). */
  flat: FlatDebugApi;
  /**
   * Navigation: state() (route, next manoeuvre, lines said, guide), routeLine(on?) reads or
   * sets the route line.
   */
  nav: {
    state(): NavigationState;
    routeLine(on?: boolean): boolean;
    /** The route as points every stepM metres. */
    path(stepM?: number): { x: number; z: number }[];
  };
  /** What a layer reports about itself, e.g. layerInfo('props')[0].data.tableTennis. */
  layerInfo(name: string): LayerInfo[];
  /** All NPCs with position and horizontal distance to the player, metres. */
  npcs(): NpcInfo[];
  /**
   * Seats (seat hook): sit(id, seatId?) on a kick-off seat (its own by default), stand(id),
   * seated(id), move(id, x, z, facing?) (moveTo, standing up first), kickoff(on?) seats or
   * stands the whole kick-off audience, seats().
   */
  seats: SeatsDebugApi;
  /** Player figure: model name, dominant clip, loading state and gait figures. */
  avatar(): AvatarInfo;
  /** Walking locals: cast, route, position, clip; empty with ?passersby=0. */
  passersby(): PasserInfo[];
  /** Opening cinematic: play(), skip(), seek(seconds), state(); absent if it did not run. */
  intro?: IntroDebugApi;
}

/** A street door of the rooms, for the debug API. */
export interface RoomDoorInfo {
  name: string;
  ids: readonly string[];
  /** Where E opens the door, metres. */
  x: number;
  z: number;
}

/** Start-up options read from the page URL. */
export interface UrlOptions {
  quality: Quality | null;
  /** True for ?quality=auto: the game picks, whatever the menu remembers. */
  autoQuality: boolean;
  /** Fixed render scale from ?scale=0.75 (0.5..1) for a tier chosen by hand; null = 1. */
  renderScale: number | null;
  /** Layer names from ?layers=a,b,c; null loads all. */
  layers: string[] | null;
  /** Time of day from ?time=15.5, hours; null keeps the default. */
  hours: number | null;
  /** Detached camera from ?photo=x,y,z,lookX,lookY,lookZ[,fov]; null follows the player. */
  photo: PhotoPose | null;
  /** True for ?hud=0. */
  hideHud: boolean;
  /** False for ?post=0: render directly, without post-processing. */
  post: boolean;
  /** False for ?passersby=0: no walking locals. */
  passersby: boolean;
  /** True for ?debug=1: FPS and altitude in the HUD. */
  stats: boolean;
  /**
   * Story step to start at from ?step=hear-kickoff (calendar hook); null without one. Without
   * cheats only a step of week 1's quests (WEEK1_STEPS).
   */
  step: string | null;
  /** Week 1 flags to set at boot from ?flags=a,b (QA only); empty without, or without cheats. */
  flags: string[];
}

declare global {
  interface Window {
    __secsim?: DebugApi;
  }
}

function optionalNumber(value: unknown): number | undefined {
  return value === undefined || value === null ? undefined : Number(value);
}

/** Parse "x,y,z,lookX,lookY,lookZ[,fov]" into a photo pose; null if malformed. */
export function parsePhoto(text: string): PhotoPose | null {
  const parts = text.split(',').map((part) => part.trim());
  if (parts.length < 6 || parts.length > 7 || parts.some((part) => part === '')) return null;
  const numbers = parts.map(Number);
  if (!numbers.every((value) => Number.isFinite(value))) return null;
  const [x, y, z, lookX, lookY, lookZ, fov] = numbers;
  if (Math.hypot(lookX - x, lookY - y, lookZ - z) <= 1e-6) return null;
  const pose: PhotoPose = { x, y, z, lookX, lookY, lookZ };
  if (fov !== undefined) pose.fov = fov;
  return pose;
}

/**
 * The steps ?step= may start at in a build without cheats (compliance F14): the steps of week
 * 1's quests. Free time, past the end of the chain and no step itself, would have the quest log
 * finish all of week 1 at its next sync and open week 2.
 */
const WEEK1_STEPS: ReadonlySet<string> = new Set(
  QUESTS.filter((quest) => quest.week === 1).flatMap((quest) => quest.steps),
);

/** Read quality, layers, time, photo, hud, step and flags from a URL query string. */
export function parseUrlOptions(search: string, env: BuildEnv = import.meta.env): UrlOptions {
  const params = new URLSearchParams(search);
  const quality = params.get('quality');
  const layers = params.get('layers');
  const time = params.get('time');
  const photo = params.get('photo');
  const step = params.get('step')?.trim() ?? '';
  const hours = time === null || time.trim() === '' ? NaN : Number(time);
  const scale = Number(params.get('scale') ?? NaN);
  return {
    quality: isQuality(quality) ? quality : null,
    autoQuality: quality === 'auto',
    renderScale: Number.isFinite(scale) ? Math.min(Math.max(scale, 0.5), 1) : null,
    layers:
      layers === null
        ? null
        : layers
            .split(',')
            .map((name) => name.trim().toLowerCase())
            .filter((name) => name !== ''),
    hours: Number.isFinite(hours) ? ((hours % 24) + 24) % 24 : null,
    photo: photo === null ? null : parsePhoto(photo),
    hideHud: params.get('hud') === '0',
    post: params.get('post') !== '0',
    passersby: passersbyParam(search),
    stats: params.get('debug') === '1',
    step: step !== '' && (cheatsEnabled(env) || WEEK1_STEPS.has(step)) ? step : null,
    flags: cheatsEnabled(env)
      ? (params.get('flags') ?? '')
          .split(',')
          .map((name) => name.trim())
          .filter((name) => name !== '')
      : [],
  };
}

/**
 * ?talk=<id>: the talk game.ts opens on the first free frame, past the talks' gates
 * (talks/gates.ts), Mapsky's week 2 talks among them. Read only in a build with cheats (a dev
 * build or VITE_CHEATS=1, compliance F14); null elsewhere. ?talk=1 is the taxi's week 1 talk.
 */
export function urlTalk(search: string, env: BuildEnv = import.meta.env): TalkId | null {
  return cheatsEnabled(env) ? talkParam(search) : null;
}

/**
 * ?talk=1: true when game.ts opens the taxi's CONVINCE! talk on the first free frame. Cheats
 * only, like urlTalk (compliance F14); false in every other build.
 */
export function urlConvince(search: string, env: BuildEnv = import.meta.env): boolean {
  return cheatsEnabled(env) && new URLSearchParams(search).get('talk') === '1';
}

/**
 * Install window.__secsim for the given game, plus the intro controls if it runs. Only in a
 * build with cheats (compliance F14): the API jumps weeks (quests.jumpToWeek), ends quests and
 * opens any talk. Elsewhere it installs nothing and returns null.
 */
export function installDebugApi(
  game: Game,
  intro?: IntroDebugApi,
  env: BuildEnv = import.meta.env,
): DebugApi | null {
  if (!cheatsEnabled(env)) return null;
  const api: DebugApi = {
    getState: () => game.getState(),
    distanceStats: (bandsM, objects) => game.distanceStats(bandsM, objects),
    teleport: (nameOrNr) => game.teleport(nameOrNr),
    teleportTo: (x, z) => game.teleportTo(Number(x), Number(z)),
    setTime: (hours) => game.setTime(Number(hours)),
    setQuality: async (quality) => {
      if (quality === 'auto') {
        game.setAutoQuality(true);
        return true;
      }
      if (!isQuality(quality)) return false;
      await game.setQuality(quality);
      return true;
    },
    prepareQuality: async (quality) => {
      if (!isQuality(quality)) return false;
      await game.prepareQuality(quality);
      return true;
    },
    setView: (view) => {
      game.setView({
        yaw: optionalNumber(view?.yaw),
        pitch: optionalNumber(view?.pitch),
        distance: optionalNumber(view?.distance),
      });
    },
    photo: (pose) => {
      if (pose === null || pose === undefined) return game.photo(null);
      return game.photo({
        x: Number(pose.x),
        y: Number(pose.y),
        z: Number(pose.z),
        lookX: Number(pose.lookX),
        lookY: Number(pose.lookY),
        lookZ: Number(pose.lookZ),
        fov: optionalNumber(pose.fov),
      });
    },
    hideHud: (hidden = true) => game.hideHud(Boolean(hidden)),
    menu: {
      open: (tab) => (tab === undefined || isMenuTab(tab)) && game.menu.open(tab),
      close: () => game.menu.close(),
      state: () => game.menu.state(),
    },
    scooter: {
      mount: () => game.scooter.mount(),
      dismount: () => game.scooter.dismount(),
      getState: () => game.scooter.getState(),
      teleportTo: (x, z, heading) =>
        game.scooter.teleportTo(Number(x), Number(z), optionalNumber(heading)),
      drive: (input) => game.scooter.drive(input ?? null),
      trailer: () => game.scooter.trailer?.() ?? null,
      toggleTrailer: () => game.scooter.toggleTrailer?.() ?? false,
    },
    pingpong: game.pingpong,
    lockin: game.lockin,
    mesh: game.mesh, // mesh hook
    howto: {
      open: (id) =>
        isHowtoId(id) &&
        openHowtoCard(id, { container: document.getElementById('hud') ?? document.body }),
      close: (choice) => closeHowtoCard(choice ?? 'close'),
      state: () => ({ open: openHowtoId(), stored: readHowto() }),
      reset: () => writeHowto(resetHowto()),
    },
    talks: game.talks, // talks hook
    taxi: game.taxi, // flow hook
    wallet: game.wallet, // wallet hook
    flx: {
      state: () => game.flx.debug.state(),
      eager: (on) => game.flx.debug.eager(on !== false),
      reset: () => game.flx.debug.reset(),
      muted: () => game.flx.muted,
      setMuted: (on) => game.flx.setMuted(on !== false),
    },
    bench: game.bench, // bench hook
    radio: game.radio,
    story: {
      state: () => game.story.state(),
      complete: (id) => game.story.complete(String(id)),
      objective: () => game.story.objective(),
      upcoming: () => game.story.upcoming(),
      use: () => game.story.use(),
      ride: () => game.story.arrival.beginRide(false),
      jump: (id) => game.story.jump(String(id)),
      day: () => game.story.day(),
      skip: () => game.story.skipBeat(),
      chip: () => game.chip(),
    },
    w1: game.w1, // calendar hook
    rooms: {
      doors: () => game.roomDoors(),
      entrance: () => game.entrance(),
    },
    quests: game.quests,
    flat: game.flat, // flat hook
    nav: {
      state: () => game.navigation.state(),
      routeLine(on?: boolean): boolean {
        if (typeof on === 'boolean') game.navigation.routeLine = on;
        return game.navigation.routeLine;
      },
      path: (stepM) => game.navigation.path(stepM === undefined ? undefined : Number(stepM)),
    },
    layerInfo: (name) => game.layerInfo(String(name)),
    npcs: () => game.npcs(),
    seats: game.seats, // seat hook
    avatar: () => game.avatar(),
    passersby: () => game.passersby(),
  };
  if (intro) api.intro = intro;
  window.__secsim = api;
  return api;
}
