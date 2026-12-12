/**
 * The director: runs the shot list, builds and films the sets and hands control to the player.
 * Two looks (decision 2026-11-26): the grey office is a comic (pages of panels through the
 * comic pass, lettering); every shot after it is real 3D. Real studio shots draw plain through
 * one tone-mapping pass, full screen or as a split screen; real world shots are the game's own
 * picture with no pass of the intro on it. Their texts go through the subtitle box. One shot
 * carries the comic into the real look (ShotSpec.drain). ?comic=0 keeps the v1 grade.
 */
import {
  ACESFilmicToneMapping,
  Group,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { createReels } from './reels';
import { MUSIC_FADES } from '../../audio/theme.data';
import type { ThemePlayer } from '../../audio/theme';
import { CONFIG, type Quality } from '../../config';
import { pixelRatioFor } from '../../render/autoQuality';
import { gpuInfo } from '../../render/gpu';
import { closeHowtoCard, howtoNeeded, howtoOpen, openHowtoCard } from '../../ui/howto';
import { createRng } from '../../util/random';
import { introHowtoDue } from './howto-gate';
import {
  createMinigameHost,
  type MinigameHost,
  type MinigameRegistry,
} from '../minigames/frame';
import type { EndReason } from '../minigames/session';
import { lineCredit, lineText, lineWithCredit, lineWords, variantsOf } from '../script/text';
import { type Ambience, createAmbience } from './audio';
import { applyPose, type CameraPose, evaluateTrack } from './camera';
import { type ComicPass, createComicPass } from './comic';
import { createCore } from './core';
import { SENDER_SEED, sealGlyph, sealSvg } from './glyph';
import { createStudioGrade, type StudioGrade } from './grade';
import { type Circle, createLettering, type LetterInput, type Lettering } from './lettering';
import { createOverlay, type Overlay, type PhoneScreen } from './overlay';
import {
  createPage,
  cropCanvas,
  deviceRect,
  layoutPanels,
  type Page,
  PAGE_PANEL,
  type PanelBox,
  layoutReal,
  lerpRect,
  pageArea,
  type Rect,
  subtitleLift,
} from './page';
import { createPlaceholderScene } from './placeholder';
import { canRunShot, HOLD_START, nextSetToLoad, stepHolds, tierHolds } from './readiness';
import { DEFAULT_RESULTS, loadResults, saveResults } from './results';
import {
  cuesCrossed,
  needsSeek,
  placeholderMusic,
  type ScoreCue,
  scoreAt,
  type TimedCue,
  timeCues,
} from './score';
import { markIntroSeen, type StorageLike } from './storage';
import {
  bleedAt,
  buildTimeline,
  comicAt,
  comicBase,
  cuesAt,
  drainProgress,
  fadeAt,
  filmStepS,
  isComicShot,
  letterboxAt,
  letteredOnReal,
  locate,
  MAX_DT_S,
  SLOW_RUN,
  saturationAt,
  sceneIds,
  shotById,
  slowRun,
  shotsOfScene,
  subtitleAt,
  type Timeline,
  tickDelayS,
  tierPath,
} from './timeline';
import type {
  CinematicContext,
  CinematicControl,
  CinematicScene,
  HandoverHooks,
  HandoverSpec,
  IntroDebugApi,
  IntroState,
  MusicCue,
  PaletteId,
  SceneFactory,
  ShotSpec,
  Stage,
  TimedShot,
  ScoreLogEntry,
  SfxName,
  SfxOptions,
  WarmView,
  WorldHost,
} from './types';

/** Seconds between two samples of the music gain in the score log. */
export const SCORE_SAMPLE_S = 0.25;
/** Longest score log, entries (about 12 minutes of samples). */
const SCORE_LOG_MAX = 3000;

/** Seconds Space must be held to skip. */
export const SKIP_HOLD_S = 0.8;
/** Seconds after the handover during which N is swallowed (in the game N moves the clock). */
export const N_SWALLOW_S = 1;
/** Studio camera range, metres. */
const STUDIO_NEAR_M = 0.05;
const STUDIO_FAR_M = 400;
/** World camera range when a track gives none, metres. */
const WORLD_NEAR_M = 0.3;
const WORLD_FAR_M = 40000;
/** Frames each warm-up view is rendered. */
const WARM_FRAMES = 3;
/** Frames between a gameTier cut and the tier take: two, so its hold picture is painted. */
const TIER_PAINT_FRAMES = 2;
/** Seconds between two warm-up frames drawn behind a playing studio shot. */
const WARM_INTERVAL_S = 0.25;
/** Most live panels drawn per frame (INTRO.md section 6.3). */
export const MAX_LIVE_PANELS = 2;
/** Seconds over which the insets of a real world shot fade out before its cut. */
export const INSET_FADE_S = 0.3;

/**
 * The transition a leaving shot runs: a comic page keeps its own (slide, grow, turn ...); a
 * real shot only cuts or dissolves, except printed pages (the zine, the seat pocket), which
 * still turn.
 */
export function leavingTransition(
  shot: Pick<ShotSpec, 'out' | 'comic' | 'stage' | 'kind'>,
): NonNullable<ShotSpec['out']> {
  const out = shot.out ?? 'cut';
  if (out === 'cut' || isComicShot(shot)) return out;
  return shot.kind === 'page' && out === 'turn' ? 'turn' : 'crossfade';
}

/**
 * True if a shot can run with the minigames loaded or not: their code (four games with views
 * and styles) loads after the first page, so it is not part of the entry bundle (jury: the
 * entry chunk passed 1.5 MB), and a minigame shot waits for it like a set.
 */
export function gamesReadyFor(shot: Pick<ShotSpec, 'minigame'>, loaded: boolean): boolean {
  return loaded || shot.minigame === undefined;
}

/** The music cue in effect at a shot: its own, else the last one before it (after a jump). */
export function musicAt(timeline: Timeline, index: number): MusicCue | null {
  for (let i = Math.min(index, timeline.shots.length - 1); i >= 0; i -= 1) {
    const cue = timeline.shots[i].music;
    if (cue) return cue;
  }
  return null;
}

/** The zine page before a shot of click-advance pages, or null at the first page. */
export function previousPage(timeline: Timeline, index: number): TimedShot | null {
  const before = index > 0 ? timeline.shots[index - 1] : null;
  return before && before.advance === 'click' ? before : null;
}

/** True if a key press of N must be swallowed this long after the handover. */
export function swallowsN(sinceHandoverS: number | null): boolean {
  return sinceHandoverS !== null && sinceHandoverS >= 0 && sinceHandoverS < N_SWALLOW_S;
}

/**
 * Keys the running intro owns: they never reach the game underneath (its HUD moves the clock
 * on N, even while the world still loads) and never press a button that kept the focus. The
 * arrows belong to the intro only on a zine page; everywhere else they walk.
 */
export function introOwnsKey(code: string, zinePage: boolean): boolean {
  if (code === 'ArrowLeft' || code === 'ArrowRight') return zinePage;
  return ['Escape', 'Space', 'Enter', 'NumpadEnter', 'KeyN'].includes(code);
}

/** Settings of createIntro. */
export interface IntroOptions {
  /** Parent of the overlay, usually document.body. */
  container: HTMLElement;
  shots: readonly ShotSpec[];
  handover: HandoverSpec;
  /** Richer handover (trailer, goal); HandoverSpec is the fallback. */
  hooks?: HandoverHooks;
  /**
   * World views rendered once the world is loaded: behind the studio shots, a few frames a
   * second, or behind the hold of the first world shot. A cold shader cache then stalls there
   * and not in the middle of the film.
   */
  warmViews?: readonly WarmView[];
  /** Registered sets by scene id; missing ids get a placeholder. */
  scenes: Readonly<Record<string, SceneFactory>>;
  assetBaseUrl: string;
  quality: Quality;
  storage: StorageLike | null;
  /** Show the "Press any key" screen that unlocks audio; default true. */
  gate?: boolean;
  /** Opt into locally rendered shots when the media pack is present. */
  reels?: boolean;
  /** Start muted. */
  muted?: boolean;
  reducedMotion?: boolean;
  /** Comic pass, pages and lettering on the studio stage; false is the v1 look. Default true. */
  comic?: boolean;
  /** The game's theme player; null or missing: the procedural placeholder beat as before. */
  theme?: ThemePlayer | null;
  /** Cues of the theme on the shots (cinematic/score.ts). */
  score?: readonly ScoreCue[];
}

/** A running intro. */
export interface Intro {
  readonly api: IntroDebugApi;
  /** Resolves once the player has control (natural end or skip). */
  readonly finished: Promise<{ skipped: boolean }>;
  /** Show the start screen, or start at once without one. */
  start(): void;
  /** The game is loaded: world sets build now and the handover becomes possible. */
  attachWorld(host: WorldHost): void;
  dispose(): void;
}

interface SetEntry {
  id: string;
  stage: Stage;
  scene: CinematicScene;
  placeholder: boolean;
  status: 'new' | 'loading' | 'ready';
  root: Group;
  stageScene: Scene | null;
}

/** What was on the studio canvas last, so a hold can keep it and a cut can animate it. */
interface Presented {
  shot: TimedShot;
  film?: boolean;
  studio: boolean;
  comic: boolean;
}

/** Create the intro; nothing is shown before start(). */
export function createIntro(options: IntroOptions): Intro {
  const timeline = buildTimeline(options.shots);
  const reducedMotion = options.reducedMotion ?? false;
  const comicOn = options.comic ?? true;
  const stageRiderS = timeline.shots.find((shot) => shot.stageRider)?.startS ?? null;
  const engineCamera = new PerspectiveCamera(45, 16 / 9, STUDIO_NEAR_M, WORLD_FAR_M);
  const warmCamera = new PerspectiveCamera(45, 16 / 9, WORLD_NEAR_M, WORLD_FAR_M);
  const control: CinematicControl = { camera: null, render: false };
  const placeholders = new Set<string>();
  const pose: CameraPose = {
    position: engineCamera.position.clone(),
    look: engineCamera.position.clone(),
    fov: 45,
    roll: 0,
  };
  const sealMarkup = sealSvg(sealGlyph(SENDER_SEED));
  const lastChapter = timeline.shots[timeline.shots.length - 1].chapter;
  const theme = options.theme ?? null;
  const score: TimedCue[] = theme ? timeCues(timeline, options.score ?? []) : [];
  /** Timeline time the score was last stepped to; null before the first frame of play. */
  let scoreTimeS: number | null = null;
  let scoreCue = -1;
  let scoreLevel = 0;
  let scoreLowpass: number | null = null;
  let scoreFade = 1;
  let scoreSampleS = 0;
  let scoreClockS = 0;
  const scoreLog: ScoreLogEntry[] = [];
  /** A subtitle is on screen this frame (the score ducks under it). */
  let subtitleOn = false;

  let host: WorldHost | null = null;
  let overlay: Overlay | null = null;
  let reels: ReturnType<typeof createReels> | undefined;
  let page: Page | null = null;
  let lettering: Lettering | null = null;
  let minigames: MinigameHost | null = null;
  /** The registry the minigame host reads; filled once the games' code has loaded. */
  const registry: MinigameRegistry = {};
  /** Play shots whose how-to card was asked in this play. */
  const howtoAsked = new Set<string>();
  let gamesLoaded = false;
  /** Panels kept for a later shot (the office pizza in the thought balloon of s13). */
  const keeps = new Map<string, HTMLCanvasElement>();
  /** Why the playhead is about to leave a play shot (set before a jump, read in onShot). */
  let leaving: EndReason | 'seek' | null = null;
  let renderer: WebGLRenderer | null = null;
  let studioPixelBudget: number | null = null;
  let grade: StudioGrade | null = null;
  let comic: ComicPass | null = null;
  let ambience: Ambience | null = null;
  let sets = new Map<string, SetEntry>();
  let running = false;
  let last = 0;
  let riderStaged = false;
  let spaceHeldS: number | null = null;
  let seeked = false;
  let instructionFrameAt: number | null = null;
  let muted = options.muted ?? false;
  let lastFilter = '';
  let saturationNow = 1;
  let presented: Presented | null = null;
  /** Shot whose stills are on the page; a page shown anew captures them again. */
  let stillsOf = '';
  /** Shot whose page is on screen. */
  let pageOf = '';
  let sfxShot = '';
  let sfxLocal = 0;
  let letteringKeys: string[] = [];
  /** The last frame was a black hold (its page and lettering were taken off once). */
  let blackShown = false;
  let handoverAt: number | null = null;
  /** ?comic=0 drew DOM pages this frame: the cinema bars must not cover them. */
  let domOnlyShown = false;
  const studioStats = { calls: 0, triangles: 0, panels: 0, passMs: 0 };
  /** Full-screen passes the intro drew in the last frame (none on world shots). */
  const framePasses = { comic: 0, plain: 0 };
  const warmViews = options.warmViews ?? [];
  let warmFrame = 0;
  let warmWaitS = 0;
  let resolveFinished: (value: { skipped: boolean }) => void = () => {};
  const finished = new Promise<{ skipped: boolean }>((resolve) => {
    resolveFinished = resolve;
  });
  /** The game should take its own tier (set before the host may be there), and has. */
  let tierDue = false;
  let tierTaken = false;
  /**
   * Frames left before a gameTier cut takes the tier: its hold picture (holdArt) is painted
   * first, so the rebuild's long tasks run under a moving picture, not over the last frame.
   */
  let tierPaintFrames = 0;
  /** First shot that waits until loading has been quiet (and every shot after it does too). */
  const quietFrom =
    timeline.shots.find((shot) => shot.waitQuiet)?.index ?? Number.POSITIVE_INFINITY;
  /**
   * Calm and settle counters (readiness.ts): `settled` once loading was quiet and the frames
   * calm after it, so the shots from quietFrom on may run (including chapter jumps).
   * tierSettled tracks the same after rebuilding on the game's own tier. Both latch.
   */
  let holds = HOLD_START;
  /**
   * Views along the world shots from the gameTier cut to the handover, one per film second:
   * drawn one a frame under the hold once the tier is built, so geometry and textures that come
   * into sight on the way upload under the hold, not in the bay (a 1.4 to 3.8 s frame, iGPU).
   */
  const tierViews = tierPath(timeline);
  let tierView = 0;
  /** First shot from which the game gets its own tier ready ahead. */
  const prepareFrom =
    timeline.shots.find((shot) => shot.prepareTier)?.index ?? Number.POSITIVE_INFINITY;
  /** World frames in a row that ran slower than SLOW_FRAME_S (the tier guard). */
  let slowFrames = 0;

  const core = createCore(timeline, {
    isReady(shot: TimedShot): boolean {
      // A chapter jump can start the film while the airport and shaders are still loading.
      if (reels?.ready(shot.id)) return true;
      const world = setsReady('world') && warmFrame >= warmViews.length * WARM_FRAMES;
      if (!gamesReadyFor(shot, gamesLoaded)) return false;
      // The game rebuilds for its tier: world shots hold (on holdArt or black) until it is built
      // and its first frames on the new tier (uploads, late links) ran under the hold.
      const tier = {
        painting: tierPaintFrames > 0,
        busy: host?.busy?.() === true,
        taken: tierTaken,
        settled: holds.tierSettled,
        holding: core.phase === 'holding',
      };
      if (tierHolds(shot, tier)) return false;
      // Every shot from the first waitQuiet one on waits for quiet loading (a seek past it too).
      const waitQuiet = shot.waitQuiet === true || shot.index >= quietFrom;
      return canRunShot({ ...shot, waitQuiet }, {
        host: host !== null,
        studio: setsReady('studio'),
        world,
        own: sets.get(shot.scene)?.status === 'ready',
        quiet: world && holds.settled,
      });
    },
    // A skip hands over only once the world is there and built on the game's tier (its hold
    // picture is painted first, then the rebuild runs).
    worldReady: () => host !== null && tierPaintFrames === 0 && !host.busy?.(),
    onShot(shot: TimedShot, previous: TimedShot | null): void {
      // From the prepareTier shot on (a seek lands past it too), until the cut that takes it.
      if (shot.index >= prepareFrom && !shot.gameTier && !tierTaken) host?.prepareTier?.();
      if (shot.gameTier && !tierTaken) {
        // Paint the hold's picture before the rebuild blocks the main thread.
        if (shot.holdArt && host) tierPaintFrames = TIER_PAINT_FRAMES;
        else takeTier();
      }
      reels?.warm(shot.index);
      if (shot.ambience) ambience?.setBed(shot.ambience);
      ambience?.setMusic(
        placeholderMusic(theme?.available === true, musicAt(timeline, shot.index)),
      );
      // A kept panel is shown once; its bitmap goes when the shot that showed it ends.
      for (const panel of previous?.panels ?? []) if (panel.from) keeps.delete(panel.from);
      if (previous && previous.id !== shot.id && previous.minigame?.role === 'play') {
        // A skip that waited for the world lands here later: still the default result.
        minigames?.leave(previous, leaving ?? (core.skipped ? 'default' : 'timeout'));
      }
      leaving = null;
    },
    onHandover: handOver,
    onFinish(skipped: boolean): void {
      markIntroSeen(options.storage);
      if (minigames) saveResults(options.storage, minigames.results);
      teardown();
      resolveFinished({ skipped });
    },
  });

  /** True when every set of the stage is built; world sets also need the host. */
  function setsReady(stage: Stage): boolean {
    if (stage === 'world' && host === null) return false;
    return [...sets.values()].every((set) => set.stage !== stage || set.status === 'ready');
  }

  /** Build the next set in order; one at a time, so the first shot's set is ready first. */
  function loadNextSets(): void {
    for (;;) {
      const id = nextSetToLoad([...sets.values()], host !== null);
      const entry = id === null ? undefined : sets.get(id);
      if (!entry) return;
      initSet(entry);
      if (entry.status === 'new') return;
    }
  }

  /**
   * Render the next warm-up view in the world: every frame under a hold, or every
   * WARM_INTERVAL_S behind a studio shot on screen (the studio canvas covers the world).
   */
  function warmWorld(dt: number, behindStudio: boolean): boolean {
    if (!host || core.handedOver || !setsReady('world')) return false;
    const total = warmViews.length * WARM_FRAMES;
    if (warmFrame >= total) return false;
    if (core.phase !== 'holding') {
      if (!behindStudio || core.phase !== 'playing') return false;
      warmWaitS -= dt;
      if (warmWaitS > 0) return false;
      warmWaitS = WARM_INTERVAL_S;
    }
    const view = warmViews[Math.floor(warmFrame / WARM_FRAMES)];
    pose.position.set(...view.position);
    pose.look.set(...view.look);
    pose.fov = view.fov;
    pose.roll = 0;
    applyPose(warmCamera, pose, WORLD_NEAR_M, WORLD_FAR_M);
    for (const item of sets.values()) if (item.stage === 'world') item.root.visible = false;
    control.camera = warmCamera;
    control.render = true;
    warmFrame += 1;
    return true;
  }

  function contextFor(entry: SetEntry): CinematicContext | null {
    const world = entry.stage === 'world' ? host : null;
    if (entry.stage === 'world' && !world) return null;
    if (entry.stage === 'studio' && !renderer) return null;
    const stageScene = world ? world.scene : new Scene();
    stageScene.add(entry.root);
    entry.stageScene = stageScene;
    return {
      stage: entry.stage,
      root: entry.root,
      stageScene,
      renderer: world ? world.renderer : (renderer as WebGLRenderer),
      camera: engineCamera,
      world,
      assetBaseUrl: options.assetBaseUrl,
      quality: options.quality,
      reducedMotion,
      shots: shotsOfScene(timeline, entry.id),
      locate: (timeS) => locate(timeline, timeS),
      prompt: () => core.prompt(),
      rng: (seedName) => createRng(`cinematic:${entry.id}:${seedName}`),
      results: () => minigames?.results ?? DEFAULT_RESULTS,
    };
  }

  function usePlaceholder(entry: SetEntry): void {
    entry.scene = createPlaceholderScene(entry.id, entry.stage);
    entry.placeholder = true;
    placeholders.add(entry.id);
  }

  function initSet(entry: SetEntry): void {
    if (entry.status !== 'new') return;
    if (entry.stage === 'studio' && !renderer) {
      usePlaceholder(entry);
      entry.status = 'ready';
      return;
    }
    const ctx = contextFor(entry);
    if (!ctx) return;
    entry.status = 'loading';
    entry.root.visible = false;
    const fallback = (): void => {
      if (sets.get(entry.id) !== entry) return;
      try {
        entry.scene.dispose();
      } catch {
        // A set that failed to build may also fail to clean up; the placeholder replaces it.
      }
      entry.root.clear();
      usePlaceholder(entry);
      void entry.scene.init(ctx).finally(() => {
        entry.status = 'ready';
        loadNextSets();
      });
    };
    entry.scene
      .init(ctx)
      .then(() => sets.get(entry.id) === entry ? warmUp(entry, ctx.renderer) : undefined)
      .then(() => {
        entry.status = 'ready';
      })
      .catch(fallback)
      .finally(loadNextSets);
  }

  /**
   * Link the set's shader programs before its first frame, for the target its frames are drawn
   * into (parallel where the browser can): a synchronous link on first render blocks the main
   * thread for up to seconds on ANGLE. World sets compile only their own root, through the
   * host, with the world's lights.
   */
  async function warmUp(entry: SetEntry, target: WebGLRenderer): Promise<void> {
    const camera = entry.scene.camera ?? engineCamera;
    const world = entry.stage === 'world' ? host : null;
    const drawn = entry.scene.scene ?? entry.stageScene;
    if (!world && !drawn) return;
    entry.root.visible = true;
    let pending: Promise<unknown>;
    try {
      if (world) {
        // The whole world scene, hidden objects included: a world set also adds things outside
        // its root (the airport patch, the real island) and changes what the warm-up views and
        // the pre-warm of s17 draw. Linked here, in parallel, those views no longer block the
        // main thread for seconds on a synchronous link (jury: 4.3 s in s01, 5.2 s on z0).
        pending = world.compile
          ? world.compile(world.scene)
          : target.compileAsync(world.scene, camera, world.scene);
      } else if (comic && drawn) {
        const pass = comic;
        // Then one draw, visible: the shadow programs link under the load's hold, not on the
        // set's first page (313 ms on the office's first frame in s01, iGPU).
        pending = pass.compile(drawn, camera).then(() => {
          if (sets.get(entry.id) !== entry) return;
          entry.root.visible = true;
          try {
            pass.warm(drawn, camera);
          } finally {
            entry.root.visible = false;
          }
        });
      } else if (grade && drawn) {
        pending = grade.compile(drawn, camera);
      } else {
        pending = target.compileAsync(drawn as Scene, camera);
      }
    } finally {
      entry.root.visible = false;
    }
    await pending.catch(() => undefined);
  }

  function buildSets(): void {
    sets = new Map();
    for (const id of sceneIds(timeline)) {
      const stage = timeline.shots.find((shot) => shot.scene === id)?.stage ?? 'studio';
      const root = new Group();
      root.name = `cinematic:${id}`;
      const entry: SetEntry = {
        id,
        stage,
        scene: createPlaceholderScene(id, stage),
        placeholder: true,
        status: 'new',
        root,
        stageScene: null,
      };
      const factory = options.scenes[id];
      try {
        if (factory) {
          entry.scene = factory();
          entry.placeholder = false;
        }
      } catch {
        entry.placeholder = true;
      }
      if (entry.placeholder) placeholders.add(id);
      sets.set(id, entry);
    }
    loadNextSets();
  }

  function disposeSets(): void {
    for (const entry of sets.values()) {
      try {
        if (entry.status !== 'new') entry.scene.dispose();
      } catch {
        // Cleanup of one set must not block the handover.
      }
      entry.root.removeFromParent();
    }
    sets.clear();
  }

  function resize(): void {
    instructionFrameAt = null;
    if (!renderer) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ratioMax = options.quality === 'low' ? 1 : 1.5;
    renderer.setPixelRatio(pixelRatioFor(window.devicePixelRatio, ratioMax, width, height, studioPixelBudget));
    renderer.setSize(width, height, false);
    overlay?.root.style.setProperty('--cin-frame', `${Math.max(2, Math.round(height / 360))}px`);
  }

  function setWorldSaturation(value: number): void {
    if (!host) return;
    const viaGrade = host.setSaturation?.(value) ?? false;
    const filter = viaGrade || value >= 0.999 ? '' : `saturate(${value.toFixed(3)})`;
    if (filter !== lastFilter) {
      host.canvas.style.filter = filter;
      lastFilter = filter;
    }
  }

  function stageRider(): void {
    if (!host || riderStaged) return;
    riderStaged = true;
    if (options.hooks?.stage(host)) return;
    const spot = options.handover;
    host.placeRider(spot.x, spot.z, spot.heading);
    host.setTime(spot.hours);
  }

  /** Advance the hold counters by one frame (readiness.ts, stepHolds). */
  function settle(rawS: number): void {
    holds = stepHolds(holds, {
      rawS,
      quiet: setsReady('world') && warmFrame >= warmViews.length * WARM_FRAMES,
      tierTaken,
      tierPainting: tierPaintFrames > 0,
      busy: host === null || host.busy?.() === true,
      viewsDone: tierView >= tierViews.length,
    });
  }

  /** The game takes its own tier now, or as soon as it attaches (once). */
  function takeTier(): void {
    tierDue = true;
    if (!host || tierTaken) return;
    tierTaken = true;
    host.takeTier?.();
  }

  function handOver(): void {
    handoverAt = performance.now();
    // Normally taken in the tunnel's black or at the skip; a seek past it lands here.
    takeTier();
    if (minigames) saveResults(options.storage, minigames.results);
    minigames?.hide();
    window.addEventListener('keydown', swallowN, true);
    setTimeout(() => window.removeEventListener('keydown', swallowN, true), N_SWALLOW_S * 1000);
    for (const entry of sets.values()) entry.root.visible = false;
    page?.hide();
    page?.setOpacity(1);
    lettering?.clear();
    if (lettering) lettering.root.style.opacity = '';
    if (!host) return;
    stageRider();
    if (!options.hooks?.play(host, core.skipped)) host.setView(options.handover.view);
    setWorldSaturation(1);
    host.setCinematic(null);
    overlay?.setStudioVisible(false);
    overlay?.setControlsVisible(false);
    overlay?.setPrompt(null, false);
  }

  /** N right after the handover would move the game clock; the player meant the intro. */
  function swallowN(event: KeyboardEvent): void {
    if (event.code !== 'KeyN') return;
    const since = handoverAt === null ? null : (performance.now() - handoverAt) / 1000;
    if (!swallowsN(since)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function cameraFor(entry: SetEntry, shot: TimedShot, localS: number): PerspectiveCamera {
    const own = entry.scene.camera;
    if (own) return own;
    const track = entry.scene.track?.(shot.id) ?? shot.camera;
    if (!track) return engineCamera;
    const world = entry.stage === 'world' ? host : null;
    evaluateTrack(
      track,
      localS,
      shot.durationS,
      { groundAt: world ? world.heightAt : undefined, reducedMotion, seed: shot.index },
      pose,
    );
    const near = track.near ?? (world ? WORLD_NEAR_M : STUDIO_NEAR_M);
    const far = track.far ?? (world ? WORLD_FAR_M : STUDIO_FAR_M);
    applyPose(engineCamera, pose, near, far);
    return engineCamera;
  }

  /** Palette of a studio shot: its own, else by its saturation (grey acts are noir). */
  function paletteOf(shot: TimedShot): PaletteId {
    if (shot.palette) return shot.palette;
    const s = typeof shot.saturation === 'number' ? shot.saturation : shot.saturation[1];
    return s < 0.25 ? 'noir' : s < 0.8 ? 'flight' : 'madeira';
  }

  /** Result variant shown by a result shot: from the minigame results, else the first one. */
  function variantOf(shot: TimedShot): string | null {
    return minigames?.variant(shot) ?? variantsOf(shot)[0] ?? null;
  }

  /** Line keys the minigame of a shot shows now (cues marked byGame). */
  function gameKeys(shot: TimedShot): ReadonlySet<string> | null {
    return shot.minigame ? (minigames?.lines(shot) ?? null) : null;
  }

  /** Camera of one panel, posed for the shot and the panel's aspect. */
  function panelCamera(
    entry: SetEntry,
    shot: TimedShot,
    box: PanelBox,
    localS: number,
  ): PerspectiveCamera {
    const aspect = box.rect.width / Math.max(box.rect.height, 1);
    const own = entry.scene.panelCamera?.(shot.id, box.id, localS, aspect) ?? null;
    const camera = own ?? cameraFor(entry, shot, localS);
    if (Math.abs(camera.aspect - aspect) > 1e-4) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    return camera;
  }

  /** Where the colour of a drain starts: the midpoint of the shot's anchors, device pixels. */
  function drainCentre(
    entry: SetEntry,
    shot: TimedShot,
    box: PanelBox,
    localS: number,
    ratio: number,
  ): { x: number; y: number } {
    const spots = (shot.drain?.from ?? [])
      .map((id) => project(entry, shot, id, box, localS))
      .filter((spot) => spot !== null);
    const x = spots.length
      ? spots.reduce((sum, spot) => sum + spot.x, 0) / spots.length
      : box.rect.x + box.rect.width / 2;
    const y = spots.length
      ? spots.reduce((sum, spot) => sum + spot.y, 0) / spots.length
      : box.rect.y + box.rect.height / 2;
    return { x: x * ratio, y: (window.innerHeight - y) * ratio };
  }

  /**
   * Draw one studio frame as a page: live panels, stills, DOM panels. A comic page (the
   * office) lies on paper and goes through the comic pass; a real page is plain 3D on black,
   * one panel over the whole screen or a split screen. A draining comic page loses its filter
   * from the shot's anchors outwards and grows out of its margin to the full screen.
   */
  function drawPage(entry: SetEntry, shot: TimedShot, localS: number, real: boolean): PanelBox[] {
    if (!renderer || !comic || !page) return [];
    const pass = comic;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ratio = renderer.getPixelRatio();
    const viewport = { x: 0, y: 0, width, height };
    const drainK = real ? 0 : drainProgress(shot, localS);
    const bleed = bleedAt(drainK);
    const laid = real ? layoutReal(shot.panels, width, height) : layoutPanels(shot.panels, width, height);
    const boxes =
      bleed > 0 ? laid.map((box) => ({ ...box, rect: lerpRect(box.rect, viewport, bleed) })) : laid;
    const palette = paletteOf(shot);
    page.show(shot.id, boxes, palette, shot.kind === 'play', real);
    page.setOpacity(1);
    page.reveal(localS);
    const drawn = entry.scene.scene ?? entry.stageScene;
    renderer.toneMappingExposure = entry.scene.exposure ?? 1;
    const info = renderer.info;
    info.autoReset = false;
    info.reset();
    pass.begin(real ? null : palette);
    // One shadow pass per frame, not one per panel.
    const autoShadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const params = {
      palette,
      saturation: saturationNow,
      keepOrange: shot.keepOrange === true,
      amount: drainK > 0 ? comicBase(shot) : comicAt(timeline, core.timeS),
    };
    /** Draw one panel: plain on a real page, through the comic pass on a comic page. */
    const draw = (box: PanelBox, at: number, slot: number): void => {
      if (!drawn) return;
      const dev = deviceRect(box.rect, height, ratio);
      const camera = panelCamera(entry, shot, box, at);
      if (real && box.bleed) {
        // The picture runs on past its panel to the edges of the screen: the same camera with
        // the screen as its view, so the panel's own rectangle shows what it always showed.
        const { x, y, width: w, height: h } = box.rect;
        camera.setViewOffset(w, h, -x, -y, width, height);
        pass.renderPlain(drawn, camera, deviceRect(viewport, height, ratio), slot);
        camera.clearViewOffset();
        return;
      }
      if (real) {
        pass.renderPlain(drawn, camera, dev, slot);
        return;
      }
      const drain =
        drainK > 0
          ? {
              progress: drainK,
              radial: !reducedMotion,
              centre: drainCentre(entry, shot, box, at, ratio),
            }
          : null;
      pass.render(drawn, camera, dev, { ...params, round: box.shape === 'round', drain }, slot);
    };
    // A real page of DOM panels only (the seat pocket): the set stands behind it, full screen.
    if (real && drawn && boxes.every((box) => box.content === 'dom')) {
      const camera = cameraFor(entry, shot, localS);
      const aspect = width / Math.max(height, 1);
      if (Math.abs(camera.aspect - aspect) > 1e-4) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      pass.renderPlain(drawn, camera, deviceRect(viewport, height, ratio), 0);
    }
    let slot = 0;
    let live = 0;
    if (pageOf !== shot.id) {
      pageOf = shot.id;
      stillsOf = '';
    }
    const capture = stillsOf !== shot.id;
    /** DOM over a panel: the minigame's view where it draws one, else the set's page. */
    const domFor = (id: string): HTMLElement | null =>
      minigames?.element(shot, id) ?? entry.scene.page?.(shot.id, id, localS) ?? null;
    for (const box of boxes) {
      if (box.content === 'dom') {
        page.setDom(box.id, domFor(box.id));
        continue;
      }
      if (localS < box.appearS && box.content === 'live') continue;
      if (!drawn) continue;
      if (box.content === 'still' && box.from) {
        // A panel kept by an earlier shot; without it (a jump) the set's drawn fallback shows.
        const kept = keeps.get(box.from);
        if (capture) page.setStill(box.id, kept ? cropCanvas(kept, null) : null);
        page.setDom(box.id, kept ? null : domFor(box.id));
        continue;
      }
      if (box.content === 'still') {
        if (capture) {
          entry.scene.update(shot.startS + box.stillAtS, 0);
          renderer.shadowMap.needsUpdate = true;
          draw(box, box.stillAtS, 0);
          if (real && box.bleed) page.setBackdrop(cropCanvas(renderer.domElement, viewport, ratio));
          else page.capture(box.id, renderer.domElement, box.rect, ratio);
          entry.scene.update(core.timeS, 0);
          renderer.shadowMap.needsUpdate = true;
        }
        page.setDom(box.id, domFor(box.id));
        continue;
      }
      if (live >= MAX_LIVE_PANELS) continue;
      draw(box, localS, slot);
      if (box.keep && localS >= (box.keepAtS ?? 0) && !keeps.has(box.keep)) {
        const copy = cropCanvas(renderer.domElement, box.rect, ratio);
        if (copy) keeps.set(box.keep, copy);
      }
      page.setDom(box.id, domFor(box.id));
      slot += 1;
      live += 1;
    }
    if (capture) stillsOf = shot.id;
    renderer.shadowMap.autoUpdate = autoShadows;
    studioStats.calls = info.render.calls;
    studioStats.triangles = info.render.triangles;
    studioStats.panels = live;
    studioStats.passMs = pass.lastMs;
    framePasses.comic = pass.passes.comic;
    framePasses.plain = pass.passes.plain;
    info.autoReset = true;
    return boxes;
  }

  /** Draw a v1 studio frame: one camera over the whole canvas, comic or plain grade. */
  function drawStudioFrame(entry: SetEntry, shot: TimedShot, localS: number): void {
    if (!renderer || !entry.stageScene) return;
    const camera = cameraFor(entry, shot, localS);
    const canvas = renderer.domElement;
    const aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
    if (Math.abs(camera.aspect - aspect) > 1e-4) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    renderer.toneMappingExposure = entry.scene.exposure ?? 1;
    const drawn = entry.scene.scene ?? entry.stageScene;
    const info = renderer.info;
    info.autoReset = false;
    info.reset();
    if (comic) {
      comic.begin(null);
      const size = deviceRect(
        { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight },
        window.innerHeight,
        renderer.getPixelRatio(),
      );
      comic.render(
        drawn,
        camera,
        size,
        {
          palette: paletteOf(shot),
          saturation: saturationNow,
          keepOrange: shot.keepOrange === true,
          amount: comicAt(timeline, core.timeS),
        },
        0,
      );
      studioStats.passMs = comic.lastMs;
      framePasses.comic = comic.passes.comic;
    } else if (grade) {
      framePasses.plain = 1;
      // ?comic=0: the bridge is a plain grey-to-colour ramp.
      const drained = drainProgress(shot, localS);
      grade.render(
        drawn,
        camera,
        saturationNow + (1 - saturationNow) * drained,
        shot.keepOrange === true,
      );
    }
    studioStats.calls = info.render.calls;
    studioStats.triangles = info.render.triangles;
    studioStats.panels = 1;
    info.autoReset = true;
  }

  /** Screen position of an anchor through a panel camera, with its radius in pixels. */
  function project(
    entry: SetEntry,
    shot: TimedShot,
    id: string | null,
    box: PanelBox,
    localS: number,
  ): { x: number; y: number; r: number } | null {
    if (!id || !entry.scene.anchor) return null;
    const anchor = entry.scene.anchor(id, shot.id, box.id);
    if (!anchor) return null;
    const camera = panelCamera(entry, shot, box, localS);
    camera.updateMatrixWorld();
    const p = anchor.position.clone().project(camera);
    const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const edge = anchor.position.clone().addScaledVector(right, anchor.radiusM).project(camera);
    const x = box.rect.x + ((p.x + 1) / 2) * box.rect.width;
    const y = box.rect.y + ((1 - p.y) / 2) * box.rect.height;
    const r = Math.abs(edge.x - p.x) * 0.5 * box.rect.width;
    if (p.z > 1) return null;
    return { x, y, r };
  }

  /** A drawn prop of a set's DOM panel (zine page, inset) in page pixels, or null. */
  function pageAnchorOf(
    entry: SetEntry,
    shot: TimedShot,
    box: PanelBox,
    id: string | null,
  ): { x: number; y: number; r: number } | null {
    if (!id || box.content !== 'dom' || !entry.scene.pageAnchor) return null;
    const spot = entry.scene.pageAnchor(shot.id, box.id, id);
    return spot ? { x: box.rect.x + spot.x, y: box.rect.y + spot.y, r: spot.r } : null;
  }

  /** A drawn prop of a minigame view in page pixels, or null. */
  function viewAnchor(
    shot: TimedShot,
    box: PanelBox,
    id: string | null,
  ): { x: number; y: number; r: number } | null {
    if (!id || !shot.minigame || !minigames) return null;
    const spot = minigames.anchor(shot, box.id, id);
    return spot ? { x: box.rect.x + spot.x, y: box.rect.y + spot.y, r: spot.r } : null;
  }

  /**
   * Letter the texts of a shot into its panels: every text of a comic shot; on a real shot
   * only a minigame's verb and words on drawn pages (letteredOnReal), the rest is the subtitle
   * box. On the
   * world stage the game draws the whole viewport, so anchors project through the set's camera
   * over the viewport.
   */
  function letter(
    entry: SetEntry,
    shot: TimedShot,
    localS: number,
    boxes: PanelBox[],
    world = false,
  ): void {
    if (!lettering) return;
    const real = !isComicShot(shot);
    lettering.root.classList.toggle('cl-real', real);
    const viewport = { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
    const area = world || real ? viewport : pageArea(viewport.width, viewport.height);
    /** The box anchors project through: on the world stage the live picture is the viewport. */
    const projectIn = (box: PanelBox): PanelBox =>
      world && box.content === 'live' ? { ...box, rect: viewport } : box;
    const pageBox: PanelBox = {
      id: PAGE_PANEL,
      rect: area,
      shape: 'rect',
      // On the world stage the page is the live picture: anchors project through its camera.
      content: world ? 'live' : 'dom',
      borderless: true,
      appearS: 0,
      stillAtS: 0,
    };
    const byId = new Map(boxes.map((box) => [box.id, box]));
    /** Framed panels over others (insets, a thought cloud): the balloons of others avoid them. */
    const overlays = boxes.filter((box) => box.content !== 'live' && !box.borderless);
    const inputs: LetterInput[] = [];
    const values = minigames?.values(shot) ?? null;
    for (const cue of cuesAt(shot, localS, variantOf(shot), gameKeys(shot))) {
      if (real && !letteredOnReal(shot, cue)) continue;
      const box =
        cue.panel === PAGE_PANEL ? pageBox : (byId.get(cue.panel ?? '') ?? boxes[0] ?? pageBox);
      if (box !== pageBox && localS < box.appearS) continue;
      const hit =
        viewAnchor(shot, box, cue.anchor) ??
        pageAnchorOf(entry, shot, box, cue.anchor) ??
        (box.content === 'dom' ? null : project(entry, shot, cue.anchor, projectIn(box), localS));
      // A speaker outside the panel: the tail leaves the panel towards them, not across the page.
      const anchored = hit
        ? {
            ...hit,
            x: Math.min(Math.max(hit.x, box.rect.x - 36), box.rect.x + box.rect.width + 36),
            y: Math.min(Math.max(hit.y, box.rect.y - 36), box.rect.y + box.rect.height + 36),
          }
        : null;
      const faces: Circle[] = [];
      for (const face of entry.scene.faces?.(shot.id, box.id) ?? []) {
        // Faces drawn in a DOM panel (the window inset) come from the set's page anchors.
        const spot =
          box.content === 'dom'
            ? pageAnchorOf(entry, shot, box, face)
            : project(entry, shot, face, projectIn(box), localS);
        if (spot) faces.push({ x: spot.x, y: spot.y, r: spot.r });
      }
      // A quote's source goes under its words: quote slots and lines whose slot is filled.
      const credit = lineCredit(cue.key);
      inputs.push({
        key: cue.key,
        type: cue.type,
        text: values ? lineWords(cue.key, values) : credit ? lineWords(cue.key) : cue.text,
        speaker: cue.speaker,
        panel: box.rect as Rect,
        anchor: anchored ? { x: anchored.x, y: anchored.y } : null,
        anchorR: anchored?.r ?? 0,
        faces,
        place: cue.place,
        pos: cue.pos,
        off: cue.offS !== null && localS >= cue.offS,
        credit,
        avoid: overlays
          .filter((other) => other !== box && localS >= other.appearS)
          .map((other) => other.rect),
      });
    }
    letteringKeys = lettering.update(inputs, reducedMotion);
  }

  /** The phone screen of a prompt shot at a local time, texts resolved. */
  function phoneScreen(shot: TimedShot, localS: number): PhoneScreen | null {
    const prompt = shot.prompt;
    if (!prompt) return null;
    return {
      from: lineText(prompt.from),
      text: lineText(prompt.text),
      button: prompt.button ? lineText(prompt.button) : null,
      seal: prompt.seal
        ? { svg: sealMarkup, tag: lineText(prompt.seal), checked: prompt.button === null }
        : null,
      chips:
        localS >= (prompt.chipsAtS ?? 0) ? (prompt.chips ?? []).map((key) => lineText(key)) : [],
    };
  }

  /** Snapshot of the page that is leaving (canvas copy, frames, lettering) for a transition. */
  function snapshot(): HTMLElement | null {
    if (!renderer || !page || !lettering) return null;
    const wrap = document.createElement('div');
    wrap.className = 'cin-snap';
    // A real page lies on black, not on paper.
    if (presented && !isComicShot(presented.shot)) wrap.style.background = '#000';
    const copy = document.createElement('canvas');
    copy.width = renderer.domElement.width;
    copy.height = renderer.domElement.height;
    copy.getContext('2d')?.drawImage(renderer.domElement, 0, 0);
    wrap.append(copy);
    const panels = page.root.querySelector('.cin-page-panels');
    if (panels) {
      const clone = panels.cloneNode(true) as HTMLElement;
      // Stills are canvases: cloneNode copies the element, not its pixels.
      const sources = panels.querySelectorAll('canvas');
      clone.querySelectorAll('canvas').forEach((target, i) => {
        const source = sources[i];
        if (!source) return;
        target.width = source.width;
        target.height = source.height;
        target.getContext('2d')?.drawImage(source, 0, 0);
      });
      wrap.append(clone);
    }
    wrap.append(lettering.snapshot());
    return wrap;
  }

  /**
   * Without the comic pass (?comic=0): only the DOM panels of a shot over the v1 picture (the
   * field guide, the zine, the seat pocket, the insets of the world shots); false if it has
   * none. Minigame shots keep their own layer.
   */
  function drawDomOnly(entry: SetEntry, shot: TimedShot, localS: number): boolean {
    if (!page || shot.minigame?.role === 'play') return false;
    const boxes = layoutPanels(shot.panels, window.innerWidth, window.innerHeight).filter(
      (box) => box.content === 'dom',
    );
    if (boxes.length === 0) return false;
    page.show(shot.id, boxes, paletteOf(shot), false);
    page.reveal(localS);
    pageOf = shot.id;
    domOnlyShown = true;
    for (const box of boxes) {
      const own = minigames?.element(shot, box.id) ?? null;
      page.setDom(box.id, own ?? entry.scene.page?.(shot.id, box.id, localS) ?? null);
    }
    return true;
  }

  /** Take the comic page and its lettering off the screen; its stills are captured anew. */
  function hidePage(): void {
    page?.hide();
    lettering?.clear();
    letteringKeys = [];
    pageOf = '';
  }

  /** A one-shot sound; the theme dips under it. */
  function playSound(name: SfxName, opts?: SfxOptions): void {
    if (!ambience) return;
    ambience.play(name, opts);
    if (!muted) theme?.sfx();
  }

  /** Hand the score's level and filter to the theme (silent while the intro is muted). */
  function claimScore(): void {
    if (!theme) return;
    theme.claim('intro', {
      level: muted ? 0 : scoreLevel,
      lowpassHz: scoreLowpass,
      fadeS: scoreFade,
    });
  }

  /** The intro ends (handover, skip, teardown): the score fades out, the claim goes. */
  function releaseScore(): void {
    if (!theme) return;
    logScore('end');
    theme.claim('intro', null, MUSIC_FADES.introOut);
    theme.setSpeech(false);
  }

  function logScore(kind: ScoreLogEntry['kind'], cue?: TimedCue): void {
    if (!theme || scoreLog.length >= SCORE_LOG_MAX) return;
    const music = theme.debug();
    const { shot } = locate(timeline, core.timeS);
    const round = (value: number, digits: number): number => Number(value.toFixed(digits));
    scoreLog.push({
      kind,
      atS: round(scoreClockS, 3),
      timeS: round(core.timeS, 3),
      shot: shot.id,
      trackS: round(music.positionS, 3),
      gain: round(music.gain, 4),
      lowpassHz: Math.round(music.lowpassHz),
      duck: round(music.duck, 3),
      source: music.source,
      ...(cue ? { cue: cue.index, note: cue.note } : {}),
    });
  }

  /** Take over a cue's level and filter. */
  function useCue(cue: TimedCue, level: number, fadeS: number): void {
    scoreCue = cue.index;
    scoreLevel = level;
    scoreLowpass = cue.lowpassHz ?? null;
    scoreFade = fadeS;
  }

  /** Apply one cue passed in normal play; a play cue seeks when needed (needsSeek). */
  function applyCue(cue: TimedCue): void {
    if (!theme) return;
    useCue(cue, cue.level, cue.fadeS);
    const music = theme.debug();
    const playing = !music.paused && music.level > 0.001;
    if (needsSeek(cue, music.positionS, playing)) theme.seek(cue.trackS as number);
    claimScore();
    logScore('cue', cue);
  }

  /**
   * Step the score with the playhead: cues passed in normal play apply in order; a jump (seek,
   * chapter, page back) places the track where the timeline says. Ducks under texts on screen.
   */
  function stepScore(dt: number): void {
    if (!theme) return;
    theme.update();
    const here = locate(timeline, core.timeS).shot;
    ambience?.setMusic(placeholderMusic(theme.available, musicAt(timeline, here.index)));
    const phase = core.phase;
    if (phase !== 'playing' && phase !== 'holding') return;
    scoreClockS += dt;
    const timeS = core.timeS;
    if (core.skipped || core.handedOver) {
      // Skip intro (or the handover): no cue runs any more, the score fades out.
      if (scoreLevel > 0) {
        scoreLevel = 0;
        scoreFade = MUSIC_FADES.introOut;
        claimScore();
        logScore('end');
      }
      scoreTimeS = timeS;
      theme.setSpeech(false);
      return;
    }
    // Forward by one cue (play, a solved game, a turned page, N) crosses it, so the track runs
    // on; a move back, a start in the middle or a leap over several cues (N across chapters, a
    // debug seek) places the track where the timeline says.
    const crossed = scoreTimeS === null ? [] : cuesCrossed(score, scoreTimeS, timeS);
    const jumped =
      scoreTimeS === null ? timeS > 1 : timeS < scoreTimeS - 1e-6 || crossed.length > 1;
    if (jumped) {
      // The cue in effect now, with the position the story expects there.
      const point = scoreAt(score, timeS, theme.durationS);
      if (point.cue >= 0) {
        useCue(score[point.cue], point.level, Math.min(point.fadeS, 1));
        if (point.trackS !== null) theme.seek(point.trackS);
        logScore('seek', score[point.cue]);
      } else {
        scoreCue = -1;
        scoreLevel = 0;
      }
      claimScore();
    } else {
      const first = scoreTimeS === null ? cuesCrossed(score, -1, timeS) : crossed;
      for (const cue of first) applyCue(cue);
    }
    scoreTimeS = timeS;
    const speaking = phase === 'playing' && (subtitleOn || letteringKeys.length > 0);
    theme.setSpeech(speaking);
    scoreSampleS -= dt;
    if (scoreSampleS <= 0) {
      scoreSampleS = SCORE_SAMPLE_S;
      logScore('sample');
    }
  }

  /** Fire the one-shot sounds of the shot whose times passed since the last frame. */
  function playSfx(shot: TimedShot, localS: number): void {
    if (!ambience) return;
    if (sfxShot !== shot.id || seeked) {
      const entering = sfxShot !== shot.id && !seeked;
      sfxShot = shot.id;
      sfxLocal = entering ? -1e-6 : localS;
    }
    for (const cue of shot.sfx ?? []) {
      const at = cue.at === 'end' ? shot.durationS - 0.05 : cue.at;
      if (at > sfxLocal && at <= localS) {
        playSound(cue.name, { semitones: cue.semitones, gain: cue.gain });
      }
    }
    sfxLocal = localS;
  }

  /**
   * Step and draw the minigame of a shot into its main panel (or, on the world stage and
   * without comic pages, into the frame's own layer). True once a play shot is solved.
   */
  function runGame(
    entry: SetEntry,
    shot: TimedShot,
    localS: number,
    boxes: PanelBox[],
    holdingPlay: boolean,
    layer: boolean,
  ): boolean {
    if (!minigames || !shot.minigame) return false;
    const view = { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
    const main = layer ? null : (boxes.find((box) => box.id === 'main') ?? boxes[0] ?? null);
    const box: PanelBox = main ?? {
      id: 'main',
      rect: view,
      shape: 'rect',
      content: 'live',
      borderless: true,
      appearS: 0,
      stillAtS: 0,
    };
    return minigames.update(shot, localS, {
      holding: holdingPlay,
      layer: main === null,
      width: box.rect.width,
      height: box.rect.height,
      project(id: string) {
        const spot = project(entry, shot, id, box, localS);
        return spot ? { x: spot.x - box.rect.x, y: spot.y - box.rect.y, r: spot.r } : null;
      },
    });
  }

  /**
   * The insets of a world shot (the ship in the spyglass, Gigi's sign, the phone): framed
   * pictures over the game's own frame, which no pass of the intro touches. They fade out
   * before the cut. Returns the panels for the lettering; empty without insets.
   */
  function drawWorldInsets(entry: SetEntry, shot: TimedShot, localS: number): PanelBox[] {
    if (!page) return [];
    const boxes =
      shot.minigame?.role === 'play'
        ? []
        : layoutReal(shot.panels?.filter(panel => panel.until === undefined || localS < panel.until),
            window.innerWidth, window.innerHeight).filter(
            (box) => box.content === 'dom',
          );
    if (boxes.length === 0) {
      // No insets: no frames, but the shot's own lettering stays as it is. A full hidePage()
      // cleared and rebuilt the lettering each frame (jury T-M1).
      page.hide();
      pageOf = '';
      return [];
    }
    page.show(shot.id, boxes, paletteOf(shot), false, true);
    page.setOpacity(Math.min(Math.max((shot.durationS - localS) / INSET_FADE_S, 0), 1));
    page.reveal(localS);
    pageOf = shot.id;
    for (const box of boxes) {
      page.setDom(box.id, entry.scene.page?.(shot.id, box.id, localS) ?? null);
    }
    return boxes;
  }

  /**
   * Draw the opening view of a world shot behind the studio canvas (ShotSpec.prewarm): the
   * world set poses itself for that shot, so its programs and uploads are done before the cut.
   */
  function prewarmWorld(shot: TimedShot, localS: number, dt: number): void {
    const target = shot.prewarm ? shotById(timeline, shot.prewarm) : undefined;
    const world = target ? sets.get(target.scene) : undefined;
    if (!host || !target || !world || world.stage !== 'world' || world.status !== 'ready') return;
    world.root.visible = true;
    try {
      world.scene.update(target.startS, 0);
    } catch {
      return;
    }
    // The studio canvas covers this fixed view. Keep the camera there for streaming;
    // only upload and draw on the same cadence used by the other warm-up views.
    control.render = seeked || localS <= dt ||
      Math.floor(localS / WARM_INTERVAL_S) !== Math.floor((localS - dt) / WARM_INTERVAL_S);
    control.camera = cameraFor(world, target, 0);
  }

  function present(dt: number): void {
    if (!overlay) return;
    domOnlyShown = false;
    const timeS = core.timeS;
    const { shot, localS } = locate(timeline, timeS);
    const entry = sets.get(shot.scene);
    const holding = core.phase === 'holding';
    const gate = core.phase === 'gate';
    const playing = !holding && !gate && !core.handedOver && !core.skipped;
    const film = playing && reels?.show(shot.id, localS, muted, seeked);
    if (!playing) reels?.stop();
    const ready = film || entry?.status === 'ready';
    // A play shot waiting for quiet loading shows its own page, frozen, without input.
    const playHold =
      holding && ready && shot.kind === 'play' && entry?.stage === 'studio' && !core.handedOver;
    // A hold keeps the last studio page on screen, frozen, instead of going black.
    // A timed opening page always leaves on the cut, including skips and cold office loads.
    const frozen =
      holding &&
      !playHold &&
      presented !== null &&
      presented.studio && !presented.film &&
      !presented.shot.realTime && presented.shot.id !== shot.id &&
      !core.handedOver;
    const running = !holding && !gate;
    const drawing = running || playHold;
    // A black hold (a skip waiting for the game, a world shot waiting for its tier) shows only
    // its hold line: the page and balloons of the shot before it go once.
    const blackHold = holding && !frozen && !playHold && !core.handedOver;
    if (blackHold && !blackShown) hidePage();
    blackShown = blackHold;
    if (!shot.minigame || gate || core.handedOver) minigames?.hide();
    if (!core.handedOver && !frozen) {
      for (const item of sets.values()) item.root.visible = item === entry && ready;
    }
    if (entry && ready && running && !film) {
      try {
        entry.scene.update(timeS, seeked ? 0 : dt);
      } catch {
        // One failed frame of a set should not end the intro.
      }
    }
    saturationNow = saturationAt(timeline, timeS);
    framePasses.comic = 0;
    framePasses.plain = 0;
    let studioOnScreen = false;
    let comicPage = false;
    let solved = false;
    let lift = 0;
    if (lettering) lettering.root.style.opacity = '';
    if (film) {
      // The film covers the canvas. Spend those frames preparing the playable island.
      if (!presented?.film || presented.shot !== shot) {
        hidePage();
        if (shot.id !== 'c00' && !tierTaken) host?.prepareTier?.();
      }
      studioOnScreen = true;
      // The office reels already include the comic panels and lettering.
      comicPage = isComicShot(shot);
      overlay.setStudioVisible(false);
      control.render = false;
      control.camera = null;
      presented = { shot, studio: true, comic: comicPage, film: true };
    } else if (frozen) {
      studioOnScreen = true;
      comicPage = presented?.comic === true;
      // Under a frozen studio page draw only the warm-up views of the world.
      control.render = false;
      control.camera = null;
    } else if (entry && ready && !core.handedOver) {
      if (entry.stage === 'studio' || !host) {
        overlay.setStudioVisible(true);
        studioOnScreen = true;
        control.render = false;
        control.camera = null;
        if (presented && presented.shot.id !== shot.id && drawing) {
          const leaving = leavingTransition(presented.shot);
          if (presented.studio && !presented.film && leaving !== 'cut') {
            page?.leave(leaving, reducedMotion, snapshot());
          }
        }
        // A page: the comic office with its panels, or any real shot (plain, full screen).
        const real = !isComicShot(shot);
        const comicShot = comic !== null && (real || shot.panels !== undefined);
        if (drawing) {
          if (comicShot) {
            const boxes = drawPage(entry, shot, localS, real);
            if (real) lift = subtitleLift(boxes, window.innerHeight, localS);
            solved = runGame(entry, shot, localS, boxes, playHold, false);
            letter(entry, shot, localS, boxes);
          } else {
            if (comicOn || !drawDomOnly(entry, shot, localS)) hidePage();
            drawStudioFrame(entry, shot, localS);
            solved = runGame(entry, shot, localS, [], playHold, true);
          }
          presented = { shot, studio: true, comic: comicShot };
          if (shot.prewarm) prewarmWorld(shot, localS, dt);
        }
        comicPage = comicShot;
      } else {
        // A studio page that leaves into the world turns, grows or fades over the world.
        if (presented?.studio && !presented.film && presented.shot.id !== shot.id && running) {
          const out = leavingTransition(presented.shot);
          if (out !== 'cut') page?.leave(out, reducedMotion, snapshot());
        }
        overlay.setStudioVisible(false);
        control.render = true;
        control.camera = cameraFor(entry, shot, localS);
        // Under the tier's hold, once it is built: one view of the way ahead a frame.
        const view = holding && tierTaken && !holds.tierSettled && tierPaintFrames === 0 &&
          !host?.busy?.() ? tierViews[tierView] : undefined;
        if (view) {
          control.camera = cameraFor(entry, view.shot, view.localS);
          tierView += 1;
        }
        setWorldSaturation(saturationNow);
        // The world is the game's own frame: no pass of the intro, only insets and words.
        const boxes = running ? drawWorldInsets(entry, shot, localS) : [];
        if (running) {
          solved = runGame(entry, shot, localS, [], false, true);
          letter(entry, shot, localS, boxes, true);
          presented = { shot, studio: false, comic: false };
        }
      }
    }
    if (running && ready) playSfx(shot, localS);
    // Never schedule a tick beyond the cut, even when a world upload blocks the next frame.
    if (running && ready && shot.ticking && !core.handedOver && !document.hidden) {
      if (seeked) ambience?.setClock(null);
      ambience?.setClock(tickDelayS(localS), shot.durationS - localS);
    } else ambience?.setClock(null);
    seeked = false;
    const warming = warmWorld(dt, studioOnScreen && running);
    // Upload the approach to the playable street behind film, not on the tunnel frame.
    if (film && !warming && host && !host.busy?.() && tierTaken && setsReady('world')) {
      const view = tierViews[tierView];
      const set = view && sets.get(view.shot.scene);
      if (view && set) {
        // The arrival set owns its camera. Pose it at the future cut before rendering.
        tierView += 1;
        try {
          set.scene.update(view.shot.startS + view.localS, 0);
          control.camera = cameraFor(set, view.shot, view.localS);
          control.render = true;
        } catch {
          // A failed speculative view must not interrupt playback.
          control.render = false;
        }
      }
    }
    if (warming && holding && !frozen && !playHold) overlay.setStudioVisible(false);
    const still = frozen || playHold;
    const black = holding && !still;
    const fade = black ? { color: 'black' as const, alpha: 1 } : fadeAt(timeline, timeS);
    overlay.setFade(fade.color, still ? 0 : fade.alpha);
    overlay.setLetterbox(comicPage || domOnlyShown ? 0 : letterboxAt(timeline, timeS));
    overlay.setSubtitleLift(lift);
    const subtitle =
      holding || gate || (film && comicPage)
        ? null
        : subtitleAt(timeline, timeS, comicOn, variantOf(shot), gameKeys(shot));
    subtitleOn = subtitle !== null;
    overlay.setSubtitle(subtitle);
    overlay.setHint(holding || gate || !shot.hint ? null : lineText(shot.hint));
    const waiting = !host && shot.stage === 'world';
    const holdKey = core.skipped
      ? 'ui.hold.island'
      : (shot.hold ?? (waiting ? 'ui.hold.island' : 'ui.hold.loading'));
    const sub = shot.holdSub && !core.skipped ? lineWithCredit(shot.holdSub) : null;
    overlay.setHold(holding ? lineWithCredit(holdKey) : null, holding ? sub : null, still);
    // A skip rides the tunnel too while the game rebuilds for its tier (not plain black).
    const art = shot.holdArt ?? (core.skipped ? 'tunnel' : null);
    overlay.setHoldArt(holding && !still && !core.handedOver ? art : null);
    overlay.setProgress(timeS / timeline.durationS);
    overlay.setPrompt(
      shot.prompt && !holding && !gate ? phoneScreen(shot, localS) : null,
      core.prompt().pressed,
    );
    overlay.setNextVisible(!gate && !core.handedOver && shot.chapter < lastChapter);
    overlay.setSkipGameVisible(!gate && !holding && shot.kind === 'play');
    overlay.setSlate(
      entry?.placeholder && !film && !gate && !core.handedOver
        ? `${shot.id} · ${shot.place} · ${lineText('ui.slate.placeholder')}`
        : null,
    );
    // A solved game ends its play shot now; the result shot follows (like a pressed button).
    if (solved && core.phase === 'playing') {
      leaving = 'solved';
      if (core.complete()) seeked = true;
      leaving = null;
    }
  }

  function frame(now: number): void {
    if (!running) return;
    // Animation and input steps stay capped; the playhead follows the wall clock in a card.
    const raw = (now - last) / 1000;
    const dt = Math.min(Math.max(raw, 0), MAX_DT_S);
    // Start the clock on its first visible frame. The gate and renderer setup are free.
    const timed = core.shot.realTime || reels?.ready(core.shot.id);
    const paused = timed && (document.hidden || presented?.shot !== core.shot);
    const { id, startS, durationS } = core.shot;
    const elapsed = paused || seeked ? undefined
      : reels?.step(id, core.timeS - startS, durationS, dt);
    const filmDt = paused ? 0 : elapsed ?? filmStepS(raw, core.shot, core.timeS);
    last = now;
    if (tierPaintFrames > 0) {
      tierPaintFrames -= 1;
      if (tierPaintFrames === 0) takeTier();
    }
    settle(raw);
    if (core.phase === 'playing' && core.shot.stage === 'world' && host && !tierTaken) {
      slowFrames = slowRun(slowFrames, raw);
      if (slowFrames >= SLOW_RUN) takeTier();
    }
    if (spaceHeldS !== null) {
      spaceHeldS += dt;
      overlay?.setSkipHold(spaceHeldS / SKIP_HOLD_S);
      if (spaceHeldS >= SKIP_HOLD_S) {
        spaceHeldS = null;
        skipAll();
      }
    }
    // A game's how-to card freezes the film clock while it is open (it opens at the start of
    // the play shot, before the first input), so the shot keeps its timing.
    const card = howtoOpen();
    if (running) core.advance(card ? 0 : filmDt);
    if (!running) return;
    if (!card && core.phase === 'playing' && !core.handedOver && !core.skipped) {
      const shot = core.shot;
      const due = introHowtoDue(shot, {
        loaded: (id) => registry[id] !== undefined,
        asked: howtoAsked,
        due: (id) => howtoNeeded(id),
      });
      if (due) {
        howtoAsked.add(shot.id);
        openHowtoCard(due, { container: options.container, intro: true });
      }
    }
    if (host && stageRiderS !== null && core.timeS >= stageRiderS) stageRider();
    // The how-to owns its animated example. Keep the ready scene behind it on the canvas.
    const instructions = howtoOpen();
    if (!instructions || seeked || instructionFrameAt !== core.timeS) {
      present(instructions ? 0 : dt);
      instructionFrameAt = instructions && core.phase === 'playing' &&
        sets.get(core.shot.scene)?.status === 'ready' ? core.timeS : null;
    }
    stepScore(dt);
    ambience?.update(dt);
    requestAnimationFrame(frame);
  }

  /** Start the sound on a user gesture: the theme first, the ambience plays into its output. */
  function unlockAudio(): void {
    theme?.unlock();
    ambience?.unlock();
  }

  function begin(): void {
    howtoAsked.clear();
    unlockAudio();
    overlay?.setGate(false);
    core.start();
    reels?.start(muted);
  }

  function nextChapter(): boolean {
    leaving = 'default';
    const moved = core.nextChapter();
    leaving = null;
    if (moved) seeked = true;
    return moved;
  }

  /** Skip everything (Esc, the button, holding Space): running games keep their defaults. */
  function skipAll(): void {
    if (core.phase === 'idle' || core.phase === 'done') return;
    // The tier first, so the skip holds while the game rebuilds (worldReady). With the world
    // there, the hold's tunnel is painted first (two frames), so the rebuild runs under it.
    if (host && !tierTaken && !core.handedOver) tierPaintFrames = TIER_PAINT_FRAMES;
    else takeTier();
    leaving = 'default';
    core.skip();
    leaving = null;
  }

  /** A button of the overlay the keyboard put the focus on (Tab): Enter presses it. */
  function keyboardFocusedButton(): HTMLButtonElement | null {
    const focused = document.activeElement;
    if (!(focused instanceof HTMLButtonElement) || !overlay?.root.contains(focused)) return null;
    return focused.matches(':focus-visible') ? focused : null;
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // An open how-to card owns the keys (ui/howto.ts takes them first).
    if (howtoOpen()) return;
    const phase = core.phase;
    if (phase === 'gate') {
      // The key that starts the intro is the intro's, not the game's.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.code === 'Escape') {
        overlay?.setGate(false);
        skipAll();
      } else if (!event.repeat) {
        begin();
      }
      return;
    }
    if ((phase !== 'playing' && phase !== 'holding') || core.handedOver) return;
    unlockAudio();
    const enter = event.code === 'Enter' || event.code === 'NumpadEnter';
    if (introOwnsKey(event.code, core.shot.advance === 'click')) {
      event.stopImmediatePropagation();
      // A button reached with Tab keeps its own Enter; any other Enter is the intro's.
      if (!(enter && keyboardFocusedButton())) event.preventDefault();
    }
    if (event.code === 'Escape') {
      skipAll();
    } else if (event.code === 'Space') {
      if (!event.repeat && spaceHeldS === null) spaceHeldS = 0;
    } else if (enter) {
      // A running minigame takes Enter first; then the phone's button, then the zine page.
      if (!event.repeat && !keyboardFocusedButton()) {
        if (!minigames?.enter() && !core.press()) turnPage(1);
      }
    } else if (event.code === 'ArrowRight' || event.code === 'ArrowLeft') {
      // Only the zine pages take the arrows; everywhere else they belong to the game.
      if (core.shot.advance !== 'click') return;
      if (!event.repeat) turnPage(event.code === 'ArrowRight' ? 1 : -1);
    } else if (event.code === 'KeyN') {
      if (!event.repeat) nextChapter();
    } else if (event.code === 'KeyE') {
      // E is the game's interact key: a running minigame that shows "E" takes it like Enter.
      if (!event.repeat && minigames?.enter()) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
  }

  function onKeyUp(event: KeyboardEvent): void {
    if (event.code !== 'Space') return;
    releaseSpace();
  }

  /** Space let go, or the window lost the key (blur, hidden tab): the skip hold starts over. */
  function releaseSpace(): void {
    spaceHeldS = null;
    overlay?.setSkipHold(0);
  }

  function onVisibility(): void {
    if (document.hidden) {
      releaseSpace();
      reels?.pause();
    }
    if (core.shot.realTime) {
      // A suspended tab is not a slow frame. Re-sync the dial and audio on return.
      last = performance.now();
      if (document.hidden) ambience?.setClock(null);
      else seeked = true;
    }
  }

  /** Turn a zine page: on ends it now, back seeks to the page before (or this page's start). */
  function turnPage(direction: 1 | -1): boolean {
    if (core.phase !== 'playing' || core.handedOver) return false;
    const shot = core.shot;
    if (shot.advance !== 'click') return false;
    if (direction > 0) {
      const done = core.complete();
      if (done) seeked = true;
      return done;
    }
    const before = previousPage(timeline, shot.index);
    leaving = 'seek';
    const moved = core.seek(before ? before.startS : shot.startS);
    leaving = null;
    if (moved) seeked = true;
    return moved;
  }

  function onPointer(event: PointerEvent): void {
    unlockAudio();
    if (event.button !== 0 || howtoOpen()) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('.cin-controls, .cin-next, .cin-phone, .mg-hit, .cin-gate')) return;
    if (core.shot.advance === 'click') turnPage(1);
  }

  function setup(): void {
    overlay = createOverlay(options.container, {
      onSkip: () => {
        overlay?.setGate(false);
        skipAll();
      },
      onPress: () => {
        core.press();
      },
      onMute: () => {
        muted = !muted;
        ambience?.setMuted(muted);
        reels?.mute(muted);
        overlay?.setMuted(muted);
        claimScore();
      },
      onGate: begin,
      onNext: () => {
        nextChapter();
      },
      onSkipGame: () => {
        leaving = 'default';
        if (core.complete()) seeked = true;
        leaving = null;
      },
    });
    overlay.setMuted(muted);
    if (options.reels && !reducedMotion) reels = createReels(overlay.stage, timeline.shots);
    // The page layer also serves ?comic=0: its DOM pages and insets carry lessons.
    page = createPage(overlay.stage);
    lettering = comicOn ? createLettering(overlay.stage) : null;
    keeps.clear();
    minigames = createMinigameHost(overlay.stage, registry, {
      reducedMotion,
      play: (name, opts) => playSound(name, opts),
      rng: (name) => createRng(`cinematic:${name}`),
    });
    if (!gamesLoaded) {
      // The games load after the first page; a failed load plays their shots as film.
      void import('../minigames/index')
        .then((module) => Object.assign(registry, module.MINIGAMES))
        .catch(() => undefined)
        .finally(() => {
          gamesLoaded = true;
        });
    }
    try {
      renderer = new WebGLRenderer({
        canvas: overlay.canvas,
        antialias: false,
        preserveDrawingBuffer: comicOn,
      });
      renderer.outputColorSpace = SRGBColorSpace;
      const { gpu } = gpuInfo(renderer.getContext());
      studioPixelBudget = gpu === 'integrated' || gpu === 'software' ? CONFIG.render.integratedMaxPixels : null;
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.autoClear = true;
      resize();
      const low = options.quality === 'low';
      if (comicOn) {
        comic = createComicPass(renderer, {
          msaa: low ? 0 : 4,
          low,
          steps: options.quality === 'high' ? 4 : 3,
        });
        comic.prewarm();
      } else {
        grade = createStudioGrade(renderer, low ? 0 : 4);
      }
    } catch {
      renderer = null;
      grade = null;
      comic = null;
    }
    ambience = createAmbience(muted, theme ? () => theme.output() : undefined);
    scoreTimeS = null;
    scoreCue = -1;
    scoreLevel = 0;
    scoreClockS = 0;
    scoreSampleS = 0;
    scoreLog.length = 0;
    riderStaged = false;
    lastFilter = '';
    warmFrame = 0;
    warmWaitS = 0;
    presented = null;
    stillsOf = '';
    pageOf = '';
    sfxShot = '';
    handoverAt = null;
    buildSets();
    if (host) host.setCinematic(control);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('resize', resize);
    overlay.canvas.addEventListener('webglcontextrestored', resize);
    window.addEventListener('blur', releaseSpace);
    document.addEventListener('visibilitychange', onVisibility);
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function teardown(): void {
    running = false;
    spaceHeldS = null;
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    window.removeEventListener('pointerdown', onPointer, true);
    window.removeEventListener('resize', resize);
    overlay?.canvas.removeEventListener('webglcontextrestored', resize);
    window.removeEventListener('blur', releaseSpace);
    document.removeEventListener('visibilitychange', onVisibility);
    disposeSets();
    grade?.dispose();
    grade = null;
    comic?.dispose();
    comic = null;
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer = null;
    ambience?.dispose();
    ambience = null;
    releaseScore();
    page?.dispose();
    page = null;
    lettering?.dispose();
    lettering = null;
    keeps.clear();
    // A card left open would hold the island still after the intro.
    if (howtoOpen()) closeHowtoCard('close');
    minigames?.dispose();
    minigames = null;
    reels?.dispose();
    reels = undefined;
    overlay?.dispose();
    overlay = null;
    if (host && !core.handedOver) host.setCinematic(null);
    if (host) host.canvas.style.filter = '';
  }

  function state(): IntroState {
    const started = core.phase !== 'idle';
    const { shot, localS } = locate(timeline, core.timeS);
    const holding = core.phase === 'holding';
    return {
      phase: core.phase,
      timeS: core.timeS,
      durationS: timeline.durationS,
      shot: started
        ? {
            id: shot.id,
            nr: shot.nr,
            chapter: shot.chapter,
            scene: shot.scene,
            stage: shot.stage,
            localS,
          }
        : null,
      saturation: saturationAt(timeline, core.timeS),
      subtitle:
        started && !holding ? subtitleAt(timeline, core.timeS, comicOn, variantOf(shot)) : null,
      lettering: [...letteringKeys],
      letterbox: letterboxAt(timeline, core.timeS),
      fade: holding ? { color: 'black', alpha: 1 } : fadeAt(timeline, core.timeS),
      handedOver: core.handedOver,
      skipped: core.skipped,
      worldReady: host !== null,
      holds: {
        settled: holds.settled,
        tierTaken,
        tierSettled: holds.tierSettled,
        tierViews: tierView,
      },
      waitingFor: [...sets.values()]
        .filter((entry) => entry.status !== 'ready')
        .map((entry) => entry.id),
      placeholders: [...placeholders],
      muted,
      music: theme
        ? {
            source: theme.source,
            positionS: theme.positionS(),
            gain: theme.debug().gain,
            cue: scoreCue,
          }
        : null,
      comic: comicOn && comic !== null,
      comicAmount: started && comicOn ? comicAt(timeline, core.timeS) : 0,
      passes: { ...framePasses },
      studio: { ...studioStats },
      game: started ? (minigames?.status(shot) ?? null) : null,
      results: minigames ? { ...minigames.results } : loadResults(options.storage),
    };
  }

  const api: IntroDebugApi = {
    play(): boolean {
      if (core.phase === 'idle' || core.phase === 'gate') {
        if (!running) setup();
        begin();
        return true;
      }
      if (core.phase === 'done') {
        core.reset();
        placeholders.clear();
        setup();
        begin();
        return true;
      }
      seeked = true;
      leaving = 'seek';
      const moved = core.seek(0);
      leaving = null;
      return moved;
    },
    skip(): void {
      overlay?.setGate(false);
      skipAll();
    },
    seek(seconds: number): boolean {
      leaving = 'seek';
      const moved = core.seek(Number(seconds));
      leaving = null;
      if (moved) seeked = true;
      return moved;
    },
    nextChapter,
    shotStart(id: string): number | null {
      return shotById(timeline, id)?.startS ?? null;
    },
    musicLog(): ScoreLogEntry[] {
      return scoreLog.map((entry) => ({ ...entry }));
    },
    zine(): boolean {
      // The viewer's code loads on first use; it opens a moment later.
      void import('../zine/viewer')
        .then((module) => module.openZineViewer(options.container))
        .catch(() => undefined);
      return true;
    },
    state,
  };

  return {
    api,
    finished,
    start(): void {
      if (running || core.phase !== 'idle') return;
      setup();
      if (options.gate === false) begin();
      else {
        core.openGate();
        overlay?.setGate(true);
      }
    },
    attachWorld(world: WorldHost): void {
      if (host) return;
      host = world;
      // A skip asked for the game's tier before the world was there.
      if (tierDue || reels) takeTier();
      if (core.phase === 'done') return;
      world.setTime(options.handover.hours);
      // The game linked its own programs before it attached; the world sets link theirs.
      if (running) {
        world.setCinematic(control);
        loadNextSets();
      }
    },
    dispose(): void {
      if (running) teardown();
    },
  };
}
