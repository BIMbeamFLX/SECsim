/**
 * The director: runs the shot list, builds and films the sets, draws the studio stage with its
 * own renderer through the comic pass (pages of panels, lettering) or the v1 grade
 * (?comic=0), steers the game camera on the world stage, and hands control to the player.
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
import type { Quality } from '../../config';
import { createRng } from '../../util/random';
import { createMinigameHost, type MinigameHost } from '../minigames/frame';
import { MINIGAMES } from '../minigames/index';
import type { EndReason } from '../minigames/session';
import { isQuoteSlot, quoteCredit, quoteText } from '../script/quotes';
import { lineText, variantsOf } from '../script/text';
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
  deviceRect,
  layoutPanels,
  type Page,
  PAGE_PANEL,
  type PanelBox,
  pageArea,
  type Rect,
} from './page';
import { createPlaceholderScene } from './placeholder';
import { canRunShot, nextSetToLoad } from './readiness';
import { DEFAULT_RESULTS, loadResults, saveResults } from './results';
import { markIntroSeen, type StorageLike } from './storage';
import {
  buildTimeline,
  comicAt,
  cuesAt,
  fadeAt,
  isComicText,
  letterboxAt,
  locate,
  saturationAt,
  sceneIds,
  shotById,
  shotsOfScene,
  subtitleAt,
} from './timeline';
import type {
  CinematicContext,
  CinematicControl,
  CinematicScene,
  HandoverHooks,
  HandoverSpec,
  IntroDebugApi,
  IntroState,
  PaletteId,
  SceneFactory,
  ShotSpec,
  Stage,
  TimedShot,
  WarmView,
  WorldHost,
} from './types';

/** Seconds Space must be held to skip. */
export const SKIP_HOLD_S = 0.8;
/** Seconds after the handover during which N is swallowed (in the game N moves the clock). */
export const N_SWALLOW_S = 1;
/** Longest frame step of the playhead, seconds. */
const MAX_DT_S = 0.1;
/** Studio camera range, metres. */
const STUDIO_NEAR_M = 0.05;
const STUDIO_FAR_M = 400;
/** World camera range when a track gives none, metres. */
const WORLD_NEAR_M = 0.3;
const WORLD_FAR_M = 40000;
/** Frames each warm-up view is rendered. */
const WARM_FRAMES = 3;
/** Seconds between two warm-up frames drawn behind a playing studio shot. */
const WARM_INTERVAL_S = 0.25;
/** Most live panels drawn per frame (INTRO.md section 6.3). */
export const MAX_LIVE_PANELS = 2;

/** True if a key press of N must be swallowed this long after the handover. */
export function swallowsN(sinceHandoverS: number | null): boolean {
  return sinceHandoverS !== null && sinceHandoverS >= 0 && sinceHandoverS < N_SWALLOW_S;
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
  /** Start muted. */
  muted?: boolean;
  reducedMotion?: boolean;
  /** Comic pass, pages and lettering on the studio stage; false is the v1 look. Default true. */
  comic?: boolean;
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

  let host: WorldHost | null = null;
  let overlay: Overlay | null = null;
  let page: Page | null = null;
  let lettering: Lettering | null = null;
  let minigames: MinigameHost | null = null;
  /** Why the playhead is about to leave a play shot (set before a jump, read in onShot). */
  let leaving: EndReason | 'seek' | null = null;
  let renderer: WebGLRenderer | null = null;
  let grade: StudioGrade | null = null;
  let comic: ComicPass | null = null;
  let ambience: Ambience | null = null;
  let sets = new Map<string, SetEntry>();
  let running = false;
  let last = 0;
  let riderStaged = false;
  let spaceHeldS: number | null = null;
  let seeked = false;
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
  let handoverAt: number | null = null;
  const studioStats = { calls: 0, triangles: 0, panels: 0, passMs: 0 };
  const warmViews = options.warmViews ?? [];
  let warmFrame = 0;
  let warmWaitS = 0;
  let resolveFinished: (value: { skipped: boolean }) => void = () => {};
  const finished = new Promise<{ skipped: boolean }>((resolve) => {
    resolveFinished = resolve;
  });

  const core = createCore(timeline, {
    isReady(shot: TimedShot): boolean {
      const world = setsReady('world') && warmFrame >= warmViews.length * WARM_FRAMES;
      return canRunShot(shot, {
        host: host !== null,
        studio: setsReady('studio'),
        world,
        own: sets.get(shot.scene)?.status === 'ready',
        quiet: world,
      });
    },
    worldReady: () => host !== null,
    onShot(shot: TimedShot, previous: TimedShot | null): void {
      if (shot.ambience) ambience?.setBed(shot.ambience);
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
      .then(() => warmUp(entry, ctx.renderer))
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
        pending = world.compile
          ? world.compile(entry.root)
          : target.compileAsync(entry.root, camera, world.scene);
      } else if (comic && drawn) {
        pending = comic.compile(drawn, camera);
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
    if (!renderer) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ratioMax = options.quality === 'low' ? 1 : 1.5;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratioMax));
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

  function handOver(): void {
    handoverAt = performance.now();
    if (minigames) saveResults(options.storage, minigames.results);
    minigames?.hide();
    window.addEventListener('keydown', swallowN, true);
    setTimeout(() => window.removeEventListener('keydown', swallowN, true), N_SWALLOW_S * 1000);
    for (const entry of sets.values()) entry.root.visible = false;
    page?.hide();
    lettering?.clear();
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

  /** Draw one studio frame of a comic page: paper, live panels, stills, DOM panels. */
  function drawComicPage(entry: SetEntry, shot: TimedShot, localS: number): PanelBox[] {
    if (!renderer || !comic || !page) return [];
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ratio = renderer.getPixelRatio();
    const boxes = layoutPanels(shot.panels, width, height);
    const palette = paletteOf(shot);
    page.show(shot.id, boxes, palette, shot.kind === 'play');
    page.reveal(localS);
    const drawn = entry.scene.scene ?? entry.stageScene;
    renderer.toneMappingExposure = entry.scene.exposure ?? 1;
    const info = renderer.info;
    info.autoReset = false;
    info.reset();
    comic.paper(palette);
    // One shadow pass per frame, not one per panel.
    const autoShadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const params = {
      palette,
      saturation: saturationNow,
      keepOrange: shot.keepOrange === true,
      amount: comicAt(timeline, core.timeS),
    };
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
      const dev = deviceRect(box.rect, height, ratio);
      if (box.content === 'still') {
        if (capture) {
          entry.scene.update(shot.startS + box.stillAtS, 0);
          renderer.shadowMap.needsUpdate = true;
          const camera = panelCamera(entry, shot, box, box.stillAtS);
          comic.render(drawn, camera, dev, { ...params, round: box.shape === 'round' }, 0);
          page.capture(box.id, renderer.domElement, box.rect, ratio);
          entry.scene.update(core.timeS, 0);
          renderer.shadowMap.needsUpdate = true;
        }
        page.setDom(box.id, domFor(box.id));
        continue;
      }
      if (live >= MAX_LIVE_PANELS) continue;
      const camera = panelCamera(entry, shot, box, localS);
      comic.render(drawn, camera, dev, { ...params, round: box.shape === 'round' }, slot);
      page.setDom(box.id, domFor(box.id));
      slot += 1;
      live += 1;
    }
    if (capture) stillsOf = shot.id;
    renderer.shadowMap.autoUpdate = autoShadows;
    studioStats.calls = info.render.calls;
    studioStats.triangles = info.render.triangles;
    studioStats.panels = live;
    studioStats.passMs = comic.lastMs;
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
    } else if (grade) {
      grade.render(drawn, camera, saturationNow, shot.keepOrange === true);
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
   * Letter the comic texts of a shot into its panels. On the world stage (no panels) the page
   * is the whole viewport, so anchors project through the set's own camera unchanged.
   */
  function letter(
    entry: SetEntry,
    shot: TimedShot,
    localS: number,
    boxes: PanelBox[],
    world = false,
  ): void {
    if (!lettering) return;
    const area = world
      ? { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }
      : pageArea(window.innerWidth, window.innerHeight);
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
    const inputs: LetterInput[] = [];
    const values = minigames?.values(shot) ?? null;
    for (const cue of cuesAt(shot, localS, variantOf(shot), gameKeys(shot))) {
      const box =
        cue.panel === PAGE_PANEL ? pageBox : (byId.get(cue.panel ?? '') ?? boxes[0] ?? pageBox);
      if (box !== pageBox && localS < box.appearS) continue;
      const hit =
        viewAnchor(shot, box, cue.anchor) ??
        (box.content === 'dom' ? null : project(entry, shot, cue.anchor, box, localS));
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
        const spot = box.content === 'dom' ? null : project(entry, shot, face, box, localS);
        if (spot) faces.push({ x: spot.x, y: spot.y, r: spot.r });
      }
      const slot = isQuoteSlot(cue.key) ? cue.key : null;
      inputs.push({
        key: cue.key,
        type: cue.type,
        text: slot ? (quoteText(slot) ?? '') : values ? lineText(cue.key, values) : cue.text,
        speaker: cue.speaker,
        panel: box.rect as Rect,
        anchor: anchored ? { x: anchored.x, y: anchored.y } : null,
        anchorR: anchored?.r ?? 0,
        faces,
        place: cue.place,
        pos: cue.pos,
        off: cue.offS !== null && localS >= cue.offS,
        credit: slot ? quoteCredit(slot) : null,
      });
    }
    letteringKeys = lettering.update(inputs, reducedMotion);
  }

  /** The phone screen of a prompt shot, texts resolved. */
  function phoneScreen(shot: TimedShot): PhoneScreen | null {
    const prompt = shot.prompt;
    if (!prompt) return null;
    return {
      from: lineText(prompt.from),
      text: lineText(prompt.text),
      button: prompt.button ? lineText(prompt.button) : null,
      seal: prompt.seal
        ? { svg: sealMarkup, tag: lineText(prompt.seal), checked: prompt.button === null }
        : null,
      chips: (prompt.chips ?? []).map((key) => lineText(key)),
    };
  }

  /** Snapshot of the page that is leaving (canvas copy, frames, lettering) for a transition. */
  function snapshot(): HTMLElement | null {
    if (!renderer || !page || !lettering) return null;
    const wrap = document.createElement('div');
    wrap.className = 'cin-snap';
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

  /** Take the comic page and its lettering off the screen; its stills are captured anew. */
  function hidePage(): void {
    page?.hide();
    lettering?.clear();
    letteringKeys = [];
    pageOf = '';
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
      if (at > sfxLocal && at <= localS) ambience.play(cue.name);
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

  function present(dt: number): void {
    if (!overlay) return;
    const timeS = core.timeS;
    const { shot, localS } = locate(timeline, timeS);
    const entry = sets.get(shot.scene);
    const holding = core.phase === 'holding';
    const gate = core.phase === 'gate';
    const ready = entry?.status === 'ready';
    // A play shot waiting for quiet loading shows its own page, frozen, without input.
    const playHold =
      holding && ready && shot.kind === 'play' && entry?.stage === 'studio' && !core.handedOver;
    // A hold keeps the last studio page on screen, frozen, instead of going black.
    const frozen =
      holding &&
      !playHold &&
      presented !== null &&
      presented.studio &&
      presented.shot.id !== shot.id &&
      !core.handedOver;
    const running = !holding && !gate;
    const drawing = running || playHold;
    if (!shot.minigame || gate || core.handedOver) minigames?.hide();
    if (!core.handedOver && !frozen) {
      for (const item of sets.values()) item.root.visible = item === entry && ready;
    }
    if (entry && ready && running) {
      try {
        entry.scene.update(timeS, seeked ? 0 : dt);
      } catch {
        // One failed frame of a set should not end the intro.
      }
    }
    saturationNow = saturationAt(timeline, timeS);
    let studioOnScreen = false;
    let comicPage = false;
    let solved = false;
    if (frozen) {
      studioOnScreen = true;
      comicPage = presented?.comic === true;
    } else if (entry && ready && !core.handedOver) {
      if (entry.stage === 'studio' || !host) {
        overlay.setStudioVisible(true);
        studioOnScreen = true;
        control.render = false;
        control.camera = null;
        if (presented && presented.shot.id !== shot.id && drawing) {
          const leaving = presented.shot.out;
          if (presented.studio && leaving && leaving !== 'cut') {
            page?.leave(leaving, reducedMotion, snapshot());
          }
        }
        const comicShot = comic !== null && shot.panels !== undefined;
        if (drawing) {
          if (comicShot) {
            const boxes = drawComicPage(entry, shot, localS);
            solved = runGame(entry, shot, localS, boxes, playHold, false);
            letter(entry, shot, localS, boxes);
          } else {
            hidePage();
            drawStudioFrame(entry, shot, localS);
            solved = runGame(entry, shot, localS, [], playHold, true);
          }
          presented = { shot, studio: true, comic: comicShot };
        }
        comicPage = comicShot;
      } else {
        hidePage();
        overlay.setStudioVisible(false);
        control.render = true;
        control.camera = cameraFor(entry, shot, localS);
        setWorldSaturation(saturationNow);
        if (running) {
          solved = runGame(entry, shot, localS, [], false, true);
          if (comic && isComicText(shot)) letter(entry, shot, localS, [], true);
          presented = { shot, studio: false, comic: false };
        }
      }
    }
    if (running && ready) playSfx(shot, localS);
    seeked = false;
    const warming = warmWorld(dt, studioOnScreen && running);
    if (warming && holding && !frozen && !playHold) overlay.setStudioVisible(false);
    const still = frozen || playHold;
    const black = holding && !still;
    const fade = black ? { color: 'black' as const, alpha: 1 } : fadeAt(timeline, timeS);
    overlay.setFade(fade.color, still ? 0 : fade.alpha);
    overlay.setLetterbox(comicPage ? 0 : letterboxAt(timeline, timeS));
    overlay.setSubtitle(
      holding || gate
        ? null
        : subtitleAt(timeline, timeS, comicOn, variantOf(shot), gameKeys(shot)),
    );
    overlay.setHint(holding || gate || !shot.hint ? null : lineText(shot.hint));
    const waiting = !host && shot.stage === 'world';
    const holdKey = core.skipped
      ? 'ui.hold.island'
      : (shot.hold ?? (waiting ? 'ui.hold.island' : 'ui.hold.loading'));
    const sub = shot.holdSub && !core.skipped ? lineText(shot.holdSub) : null;
    overlay.setHold(holding ? lineText(holdKey) : null, holding ? sub : null, still);
    overlay.setProgress(timeS / timeline.durationS);
    overlay.setPrompt(
      shot.prompt && !holding && !gate ? phoneScreen(shot) : null,
      core.prompt().pressed,
    );
    overlay.setNextVisible(!gate && !core.handedOver && shot.chapter < lastChapter);
    overlay.setSkipGameVisible(!gate && !holding && shot.kind === 'play');
    overlay.setSlate(
      entry?.placeholder && !gate && !core.handedOver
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
    const dt = Math.min(Math.max((now - last) / 1000, 0), MAX_DT_S);
    last = now;
    if (spaceHeldS !== null) {
      spaceHeldS += dt;
      overlay?.setSkipHold(spaceHeldS / SKIP_HOLD_S);
      if (spaceHeldS >= SKIP_HOLD_S) {
        spaceHeldS = null;
        skipAll();
      }
    }
    if (running) core.advance(dt);
    if (!running) return;
    if (host && stageRiderS !== null && core.timeS >= stageRiderS) stageRider();
    present(dt);
    ambience?.update(dt);
    requestAnimationFrame(frame);
  }

  function begin(): void {
    ambience?.unlock();
    overlay?.setGate(false);
    core.start();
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
    leaving = 'default';
    core.skip();
    leaving = null;
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const phase = core.phase;
    if (phase === 'gate') {
      event.preventDefault();
      if (event.code === 'Escape') {
        overlay?.setGate(false);
        skipAll();
      } else if (!event.repeat) {
        begin();
      }
      return;
    }
    if ((phase !== 'playing' && phase !== 'holding') || core.handedOver) return;
    ambience?.unlock();
    if (event.code === 'Escape') {
      event.preventDefault();
      skipAll();
    } else if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat && spaceHeldS === null) spaceHeldS = 0;
    } else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      // A running minigame takes Enter first; otherwise it presses the phone's button.
      if (event.repeat) event.preventDefault();
      else if (minigames?.enter() || core.press()) event.preventDefault();
    } else if (event.code === 'KeyN') {
      event.preventDefault();
      if (!event.repeat) nextChapter();
    }
  }

  function onKeyUp(event: KeyboardEvent): void {
    if (event.code !== 'Space') return;
    spaceHeldS = null;
    overlay?.setSkipHold(0);
  }

  function onPointer(): void {
    ambience?.unlock();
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
        overlay?.setMuted(muted);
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
    page = comicOn ? createPage(overlay.stage) : null;
    lettering = comicOn ? createLettering(overlay.stage) : null;
    minigames = createMinigameHost(overlay.stage, MINIGAMES, {
      reducedMotion,
      play: (name) => ambience?.play(name),
      rng: (name) => createRng(`cinematic:${name}`),
    });
    try {
      renderer = new WebGLRenderer({
        canvas: overlay.canvas,
        antialias: false,
        preserveDrawingBuffer: comicOn,
      });
      renderer.outputColorSpace = SRGBColorSpace;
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
    ambience = createAmbience(muted);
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
    page?.dispose();
    page = null;
    lettering?.dispose();
    lettering = null;
    minigames?.dispose();
    minigames = null;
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
      waitingFor: [...sets.values()]
        .filter((entry) => entry.status !== 'ready')
        .map((entry) => entry.id),
      placeholders: [...placeholders],
      muted,
      comic: comicOn && comic !== null,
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
