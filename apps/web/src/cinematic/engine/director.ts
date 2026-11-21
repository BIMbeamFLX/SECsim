/**
 * The director: runs the shot list, builds and films the sets, draws the studio stage with its
 * own renderer, steers the game camera on the world stage, and hands control to the player.
 */
import {
  ACESFilmicToneMapping,
  Group,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import type { Quality } from '../../config';
import { createRng } from '../../util/random';
import { type Ambience, createAmbience } from './audio';
import { applyPose, type CameraPose, evaluateTrack } from './camera';
import { createCore } from './core';
import { createStudioGrade, type StudioGrade } from './grade';
import { createOverlay, type Overlay } from './overlay';
import { createPlaceholderScene } from './placeholder';
import { canRunShot, nextSetToLoad } from './readiness';
import { markIntroSeen, type StorageLike } from './storage';
import {
  buildTimeline,
  fadeAt,
  letterboxAt,
  locate,
  saturationAt,
  sceneIds,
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
  SceneFactory,
  ShotSpec,
  Stage,
  TimedShot,
  WarmView,
  WorldHost,
} from './types';

/** Seconds Space must be held to skip. */
export const SKIP_HOLD_S = 0.8;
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
   * second, or behind the black hold of the first world shot. A cold shader cache then stalls
   * there and not in the middle of the film.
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

/** Create the intro; nothing is shown before start(). */
export function createIntro(options: IntroOptions): Intro {
  const timeline = buildTimeline(options.shots);
  const reducedMotion = options.reducedMotion ?? false;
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

  let host: WorldHost | null = null;
  let overlay: Overlay | null = null;
  let renderer: WebGLRenderer | null = null;
  let grade: StudioGrade | null = null;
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
  const studioStats = { calls: 0, triangles: 0 };
  const warmViews = options.warmViews ?? [];
  let warmFrame = 0;
  let warmWaitS = 0;
  let resolveFinished: (value: { skipped: boolean }) => void = () => {};
  const finished = new Promise<{ skipped: boolean }>((resolve) => {
    resolveFinished = resolve;
  });

  const core = createCore(timeline, {
    isReady(shot: TimedShot): boolean {
      return canRunShot(shot, {
        host: host !== null,
        studio: setsReady('studio'),
        world: setsReady('world') && warmFrame >= warmViews.length * WARM_FRAMES,
        own: sets.get(shot.scene)?.status === 'ready',
      });
    },
    worldReady: () => host !== null,
    onShot(shot: TimedShot): void {
      if (shot.ambience) ambience?.setBed(shot.ambience);
    },
    onHandover: handOver,
    onFinish(skipped: boolean): void {
      markIntroSeen(options.storage);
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
   * Render the next warm-up view in the world: every frame under the black hold, or every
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
    for (const entry of sets.values()) entry.root.visible = false;
    if (!host) return;
    stageRider();
    if (!options.hooks?.play(host, core.skipped)) host.setView(options.handover.view);
    setWorldSaturation(1);
    host.setCinematic(null);
    overlay?.setStudioVisible(false);
    overlay?.setControlsVisible(false);
    overlay?.setPrompt(null, false);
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

  function present(dt: number): void {
    if (!overlay) return;
    const timeS = core.timeS;
    const { shot, localS } = locate(timeline, timeS);
    const entry = sets.get(shot.scene);
    const holding = core.phase === 'holding';
    const gate = core.phase === 'gate';
    const ready = entry?.status === 'ready';
    if (!core.handedOver) {
      for (const item of sets.values()) item.root.visible = item === entry && ready;
    }
    if (entry && ready && !holding && !gate) {
      try {
        entry.scene.update(timeS, seeked ? 0 : dt);
      } catch {
        // One failed frame of a set should not end the intro.
      }
      seeked = false;
    }
    saturationNow = saturationAt(timeline, timeS);
    let studioOnScreen = false;
    if (entry && ready && !core.handedOver) {
      const camera = cameraFor(entry, shot, localS);
      if (entry.stage === 'studio' || !host) {
        overlay.setStudioVisible(true);
        studioOnScreen = true;
        control.render = false;
        control.camera = null;
        if (renderer && grade && entry.stageScene && !holding && !gate) {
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
          grade.render(drawn, camera, saturationNow, shot.keepOrange === true);
          studioStats.calls = info.render.calls;
          studioStats.triangles = info.render.triangles;
          info.autoReset = true;
        }
      } else {
        overlay.setStudioVisible(false);
        control.render = true;
        control.camera = camera;
        setWorldSaturation(saturationNow);
      }
    }
    if (warmWorld(dt, studioOnScreen && !holding && !gate) && holding) {
      overlay.setStudioVisible(false);
    }
    const fade = holding ? { color: 'black' as const, alpha: 1 } : fadeAt(timeline, timeS);
    overlay.setFade(fade.color, fade.alpha);
    overlay.setLetterbox(letterboxAt(timeline, timeS));
    overlay.setSubtitle(holding || gate ? null : subtitleAt(timeline, timeS));
    overlay.setHint(holding || gate ? null : (shot.hint ?? null));
    const island = 'Loading the island ...';
    const waiting = !host && shot.stage === 'world';
    const holdText = core.skipped ? island : (shot.hold ?? (waiting ? island : 'Loading ...'));
    overlay.setHold(holding ? holdText : null);
    overlay.setProgress(timeS / timeline.durationS);
    overlay.setPrompt(shot.prompt && !holding && !gate ? shot.prompt : null, core.prompt().pressed);
    overlay.setSlate(
      entry?.placeholder && !gate && !core.handedOver
        ? `${shot.id} · ${shot.place} · placeholder set`
        : null,
    );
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
        core.skip();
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

  function onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const phase = core.phase;
    if (phase === 'gate') {
      event.preventDefault();
      if (event.code === 'Escape') {
        overlay?.setGate(false);
        core.skip();
      } else if (!event.repeat) {
        begin();
      }
      return;
    }
    if ((phase !== 'playing' && phase !== 'holding') || core.handedOver) return;
    ambience?.unlock();
    if (event.code === 'Escape') {
      event.preventDefault();
      core.skip();
    } else if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat && spaceHeldS === null) spaceHeldS = 0;
    } else if (event.code === 'Enter') {
      if (core.press()) event.preventDefault();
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
        core.skip();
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
    });
    overlay.setMuted(muted);
    try {
      renderer = new WebGLRenderer({ canvas: overlay.canvas, antialias: false });
      renderer.outputColorSpace = SRGBColorSpace;
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.autoClear = true;
      resize();
      grade = createStudioGrade(renderer, options.quality === 'low' ? 0 : 4);
    } catch {
      renderer = null;
      grade = null;
    }
    ambience = createAmbience(muted);
    riderStaged = false;
    lastFilter = '';
    warmFrame = 0;
    warmWaitS = 0;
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
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer = null;
    ambience?.dispose();
    ambience = null;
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
        ? { id: shot.id, nr: shot.nr, scene: shot.scene, stage: shot.stage, localS }
        : null,
      saturation: saturationAt(timeline, core.timeS),
      subtitle: started && !holding ? subtitleAt(timeline, core.timeS) : null,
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
      studio: { ...studioStats },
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
      return core.seek(0);
    },
    skip(): void {
      overlay?.setGate(false);
      core.skip();
    },
    seek(seconds: number): boolean {
      const moved = core.seek(Number(seconds));
      if (moved) seeked = true;
      return moved;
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
