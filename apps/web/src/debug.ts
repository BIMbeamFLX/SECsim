import type { FlxDebugState } from './npc/flx';
import type { IntroDebugApi } from './cinematic';
import { isQuality, type Quality } from './config';
import type { Game, GameState, LayerInfo } from './game';
import type { LockinDebugApi } from './lockin';
import type { MeshDebugApi } from './mesh'; // mesh hook
import type { BenchDebugApi } from './bench'; // bench hook
import type { PingPongDebugApi } from './minigames';
import type { NavigationState } from './navigation';
import { type PasserInfo, passersbyParam } from './npc/passersby';
import type { NpcInfo } from './npc/system';
import type { StoryObjective, StoryState } from './objectives';
import type { FlatDebugApi } from './flat'; // flat hook
import type { QuestsDebugApi } from './quests';
import type { AvatarInfo } from './player/avatar';
import type { OrbitView, PhotoPose } from './player/camera';
import { closeHowtoCard, openHowtoCard, openHowtoId, readHowto, writeHowto } from './ui/howto';
import type { HowtoId } from './ui/howto.data';
import { type HowtoChoice, type HowtoState, isHowtoId, resetHowto } from './ui/howto-state';
import type { TalksDebugApi } from './talks'; // talks hook
import type { TaxiDebugApi } from './taxi'; // flow hook
import type { WalletDebugApi } from './wallet'; // wallet hook
import { isMenuTab, type MenuState, type MenuTab } from './ui/menu';
import type { ScooterDebugApi } from './vehicles';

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
   * Mapsky's talks (talks hook): state(), start('pitch' | 'money'), next(), slide(n), choose(i),
   * skip(), builder(on?), close(), reset(). ?talk=pitch|money opens one after the intro.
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
   * Objectives: state(), complete(id) (e.g. complete('play-match')), objective() and the chip's
   * upcoming() step, use() (E at the bed), ride() (start the Sunday ride to the flat). Over a
   * save that is past the ride, ride() starts nothing: use a fresh profile or quests.newGame()
   * (it reloads) first.
   */
  story: {
    state(): StoryState;
    complete(id: string): boolean;
    objective(): StoryObjective | null;
    upcoming(): StoryObjective | null;
    use(): boolean;
    ride(): void;
  };
  /**
   * The quest log (src/quests): state() (finished, heard, cheated, cursor, week, weeksDone),
   * finishQuest() and jumpToWeek(n) (cheats; the director follows at the next sync), newGame()
   * (moves the save into secsim.backup.v1 and reloads; the log is shut from the call until the
   * page has reloaded). For test scripts: after newGame() the game starts on Sunday. Where the
   * intro plays (a plain address) that is the intro; where it is suppressed (?intro=0, any dev
   * parameter, automation) it is the flat door with the fob as the goal, while a fresh profile
   * on the same address starts on Monday at the cowork.
   */
  quests: QuestsDebugApi;
  /** Sunday evening at the flat (flat hook): state() of CATCH! and the sleep card, press(). */
  flat: FlatDebugApi;
  /**
   * Navigation: state() (route, next manoeuvre, lines said, guide), routeLine(on?) reads or
   * sets the route line, rides(n) sets the rides done with Gigi (the banter stage).
   */
  nav: {
    state(): NavigationState;
    routeLine(on?: boolean): boolean;
    rides(count: number): void;
    /** The route as points every stepM metres. */
    path(stepM?: number): { x: number; z: number }[];
  };
  /** What a layer reports about itself, e.g. layerInfo('props')[0].data.tableTennis. */
  layerInfo(name: string): LayerInfo[];
  /** All NPCs with position and horizontal distance to the player, metres. */
  npcs(): NpcInfo[];
  /** Player figure: model name, dominant clip, loading state and gait figures. */
  avatar(): AvatarInfo;
  /** Walking locals: cast, route, position, clip; empty with ?passersby=0. */
  passersby(): PasserInfo[];
  /** Opening cinematic: play(), skip(), seek(seconds), state(); absent if it did not run. */
  intro?: IntroDebugApi;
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

/** Read quality, layers, time, photo and hud from a URL query string. */
export function parseUrlOptions(search: string): UrlOptions {
  const params = new URLSearchParams(search);
  const quality = params.get('quality');
  const layers = params.get('layers');
  const time = params.get('time');
  const photo = params.get('photo');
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
  };
}

/** Install window.__secsim for the given game, plus the intro controls if it runs. */
export function installDebugApi(game: Game, intro?: IntroDebugApi): DebugApi {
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
    story: {
      state: () => game.story.state(),
      complete: (id) => game.story.complete(String(id)),
      objective: () => game.story.objective(),
      upcoming: () => game.story.upcoming(),
      use: () => game.story.use(),
      ride: () => game.story.arrival.beginRide(false),
    },
    quests: game.quests,
    flat: game.flat, // flat hook
    nav: {
      state: () => game.navigation.state(),
      routeLine(on?: boolean): boolean {
        if (typeof on === 'boolean') game.navigation.routeLine = on;
        return game.navigation.routeLine;
      },
      rides: (count) => game.navigation.setRides(Number(count)),
      path: (stepM) => game.navigation.path(stepM === undefined ? undefined : Number(stepM)),
    },
    layerInfo: (name) => game.layerInfo(String(name)),
    npcs: () => game.npcs(),
    avatar: () => game.avatar(),
    passersby: () => game.passersby(),
  };
  if (intro) api.intro = intro;
  window.__secsim = api;
  return api;
}
