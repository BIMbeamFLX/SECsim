/**
 * Data and contracts of the cinematic engine. Shots are plain data (see ../shots.ts); sets are
 * CinematicScene objects built by other modules and filmed by the director.
 */
import type { Object3D, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Quality } from '../../config';
import type { Rng } from '../../util/random';

/** A point in metres: the set's own frame (studio) or the local world frame (world). */
export type Vec3 = readonly [number, number, number];

/** Names of the easing curves in easing.ts. */
export type EaseName =
  | 'linear'
  | 'step'
  | 'smooth'
  | 'inQuad'
  | 'outQuad'
  | 'inOutQuad'
  | 'inCubic'
  | 'outCubic'
  | 'inOutCubic'
  | 'inOutSine';

/** Where a set is drawn: its own small scene, or the loaded game world. */
export type Stage = 'studio' | 'world';

/** Colour of a fade. */
export type FadeColor = 'black' | 'white';

/** A fade at the start (from the colour) or the end (to the colour) of a shot. */
export interface Fade {
  color: FadeColor;
  seconds: number;
}

/** Procedural background sound of a shot. */
export type AmbienceName = 'none' | 'office' | 'cabin' | 'island';

/** Placeholder music cues from docs/INTRO.md; the rap cue comes later. */
export type MusicCue = 'INTRO_GREY' | 'INTRO_LIFT' | 'INTRO_ISLAND';

/** Options shared by both kinds of camera track. */
export interface TrackBase {
  /** 'ground': y is metres above the terrain at that x, z (world stage only). */
  heights?: 'absolute' | 'ground';
  /** Handheld shake amplitude, metres; off with reduced motion. */
  shake?: number;
  near?: number;
  far?: number;
}

/** Camera on a Catmull-Rom curve across the whole shot. */
export interface SplineTrack extends TrackBase {
  kind: 'spline';
  /** At least one point; one point is a locked-off camera. */
  path: readonly Vec3[];
  /** One fixed target, or a second curve the target follows. */
  look: Vec3 | readonly Vec3[];
  /** Vertical field of view in degrees, fixed or from -> to. */
  fov: number | readonly [number, number];
  /** Easing of the curve parameter over the shot; default inOutSine. */
  ease?: EaseName;
  /** Roll in radians, fixed. */
  roll?: number;
}

/** One camera keyframe. */
export interface CameraKey {
  /** Seconds from the start of the shot. */
  at: number;
  position: Vec3;
  look: Vec3;
  fov?: number;
  roll?: number;
  /** Easing of the segment that ends at this key; default inOutSine. */
  ease?: EaseName;
}

/** Camera between keyframes. */
export interface KeyTrack extends TrackBase {
  kind: 'keys';
  keys: readonly CameraKey[];
}

/** How the engine camera moves through a shot. */
export type CameraTrack = SplineTrack | KeyTrack;

/** One subtitle, times relative to the start of its shot. */
export interface SubtitleLine {
  /** Shown in capitals before the text; null for captions. */
  speaker: string | null;
  text: string;
  at: number;
  duration: number;
}

/** The single interaction of the intro: a button the story presses if the player does not. */
export interface PromptSpec {
  from: string;
  text: string;
  button: string;
  /** Seconds into the shot at which the story presses the button itself. */
  autoAfterS: number;
}

/** One shot of the intro as data. */
export interface ShotSpec {
  /** Unique, e.g. "s08" or "s25b". */
  id: string;
  /** Number in the storyboard table. */
  nr: number;
  durationS: number;
  /** Id of the CinematicScene that is filmed. */
  scene: string;
  stage: Stage;
  /** Short label for debugging and the placeholder slate. */
  place: string;
  /** Engine camera; null means the gameplay camera (after the handover). */
  camera: CameraTrack | null;
  /** Saturation of the frame, fixed or from -> to over the shot; 0 grey, 1 full colour. */
  saturation: number | readonly [number, number];
  /** Keep warm orange in colour while the rest is grey (the phone in act 1). */
  keepOrange?: boolean;
  fadeIn?: Fade;
  fadeOut?: Fade;
  /** Cinema bars; default true. */
  letterbox?: boolean;
  lines?: readonly SubtitleLine[];
  ambience?: AmbienceName;
  music?: MusicCue;
  prompt?: PromptSpec;
  /** Put the player on the scooter at the handover spot when this shot starts. */
  stageRider?: boolean;
  /** Control passes to the player when this shot starts. At most one shot. */
  handover?: boolean;
  /** One short gameplay hint shown during the shot. */
  hint?: string;
  /** Text while the shot waits for its set or the world, e.g. "Long tunnel." */
  hold?: string;
  /**
   * Hold this shot until every studio set is built, so the studio shots after it run without
   * a set loading in the middle. The world loads behind them; the first world shot waits for
   * the world, its sets and the warm-up views (engine/readiness.ts).
   */
  waitAll?: boolean;
}

/** A world view rendered once, hidden, before the first shot (links programs, uploads). */
export interface WarmView {
  position: Vec3;
  look: Vec3;
  fov: number;
}

/** Where the player takes over; also the target of a skip. */
export interface HandoverSpec {
  x: number;
  z: number;
  /** Scooter heading, radians; 0 faces south (+z), -PI/2 faces west. */
  heading: number;
  /** Time of day, hours. */
  hours: number;
  /** Follow camera: yaw 0 looks north, positive west; radians and metres. */
  view: { yaw: number; pitch: number; distance: number };
}

/** What the game lends the intro while it plays; implemented by Game.cinematicHost(). */
export interface WorldHost {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly renderer: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  heightAt(x: number, z: number): number;
  /** While set: input ignored, HUD hidden, the view copies control.camera; null hands back. */
  setCinematic(control: CinematicControl | null): void;
  /** Put the figure on a scooter at (x, z); heading is optional for older games. */
  placeRider(x: number, z: number, heading?: number): boolean;
  setTime(hours: number): void;
  setView(view: { yaw?: number; pitch?: number; distance?: number }): void;
  /** Grade saturation of the main pass; false if the tier has no grade (CSS is used then). */
  setSaturation?(value: number): boolean;
  /** Link the programs under object for the game's own frame (post target, scene lights). */
  compile?(object: Object3D): Promise<void>;
}

/**
 * Optional richer handover than placeRider/setView (the arrival set: trailer, Gigi, goal).
 * Each returns false if it could not run; the director then falls back to HandoverSpec.
 */
export interface HandoverHooks {
  /** World state of the end: rider, trailer, goal (shot 26 start, or a skip). */
  stage(host: WorldHost): boolean;
  /** Control passes; skipped is true when the intro overlay is already gone. */
  play(host: WorldHost, skipped: boolean): boolean;
}

/** The game's view while a cinematic plays in the world. */
export interface CinematicControl {
  /** Camera whose world pose, fov, near and far the game copies; null keeps the game's. */
  camera: PerspectiveCamera | null;
  /** False skips the game's render (while a studio set is on screen). */
  render: boolean;
}

/** Position of the playhead inside the shot list. */
export interface ShotPosition {
  shot: TimedShot;
  /** Seconds since the shot started. */
  localS: number;
  /** 0..1 through the shot. */
  progress: number;
}

/** A shot with its place on the timeline. */
export interface TimedShot extends ShotSpec {
  index: number;
  startS: number;
  endS: number;
}

/** What a set gets from the engine. */
export interface CinematicContext {
  readonly stage: Stage;
  /** Add everything here. The engine shows it only while one of the set's shots runs. */
  readonly root: Object3D;
  /** The scene that is drawn: the set's own (studio: background, fog are yours) or the world. */
  readonly stageScene: Scene;
  /** Renderer that draws this set. */
  readonly renderer: WebGLRenderer;
  /** The engine camera, used when the set's own camera is null. */
  readonly camera: PerspectiveCamera;
  /** The game, on the world stage; null on the studio stage. */
  readonly world: WorldHost | null;
  readonly assetBaseUrl: string;
  readonly quality: Quality;
  /** True if the viewer asked for less motion: no shake, no whip pans. */
  readonly reducedMotion: boolean;
  /** Shots of this set, in order. */
  readonly shots: readonly TimedShot[];
  /** Where the playhead is, for sets that span several shots. */
  locate(timeS: number): ShotPosition;
  /** True once the story button of the shot was pressed; auto tells who pressed it. */
  prompt(): { pressed: boolean; auto: boolean };
  /** Deterministic randomness; never Math.random. */
  rng(seedName: string): Rng;
}

/** A set of the intro (office, packing, cabin, approach, arrival). */
export interface CinematicScene {
  /** Matches ShotSpec.scene. */
  readonly id: string;
  /** Build the set under ctx.root. The engine holds the shot until this resolves. */
  init(ctx: CinematicContext): Promise<void>;
  /** Animate; timeS is intro seconds since shot 1, dt the frame time (0 after a seek). */
  update(timeS: number, dt: number): void;
  /** The set's own camera; null lets the engine move ctx.camera along the shot's track. */
  readonly camera: PerspectiveCamera | null;
  /** Optional, studio stage: draw this scene instead of ctx.stageScene. */
  readonly scene?: Scene | null;
  /** Optional, studio stage: tone mapping exposure the set is lit for; default 1. */
  readonly exposure?: number;
  /** Optional: a track for one of the set's shots that replaces the one in shots.ts. */
  track?(shotId: string): CameraTrack | null;
  /** Remove and free everything init created. */
  dispose(): void;
}

/** Builds a fresh set; called once per play. */
export type SceneFactory = () => CinematicScene;

/** Phases of a play-through. */
export type IntroPhase = 'idle' | 'gate' | 'playing' | 'holding' | 'done';

/** Snapshot for tests and window.__secsim.intro.state(). */
export interface IntroState {
  phase: IntroPhase;
  timeS: number;
  durationS: number;
  shot: { id: string; nr: number; scene: string; stage: Stage; localS: number } | null;
  saturation: number;
  subtitle: { speaker: string | null; text: string } | null;
  letterbox: number;
  fade: { color: FadeColor; alpha: number };
  handedOver: boolean;
  skipped: boolean;
  worldReady: boolean;
  /** Ids of sets that are still loading. */
  waitingFor: string[];
  /** Ids of sets replaced by a placeholder (none registered or init failed). */
  placeholders: string[];
  muted: boolean;
  /** Draw calls and triangles of the last studio frame (world frames: see the game state). */
  studio?: { calls: number; triangles: number };
}

/** window.__secsim.intro */
export interface IntroDebugApi {
  /** Start now (skips the start screen); restarts if already played. */
  play(): boolean;
  /** Jump to the end state, as Esc does. */
  skip(): void;
  /** Move the playhead; false after the handover or before play. */
  seek(seconds: number): boolean;
  state(): IntroState;
}
