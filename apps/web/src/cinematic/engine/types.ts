/**
 * Data and contracts of the cinematic engine. Shots are plain data (see ../shots.ts); sets are
 * CinematicScene objects built by other modules and filmed by the director. Every text a shot
 * shows is a key into ../script/lines.ts.
 */
import type { Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { Quality } from '../../config';
import type { Rng } from '../../util/random';
import type { LineType } from '../script/lines';
import type { IntroResults } from './results';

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

/** Procedural one-shot sounds (engine/audio.ts), scheduled per shot. */
export type SfxName =
  | 'tick'
  | 'buzz'
  | 'chime'
  | 'pop'
  | 'click'
  | 'chunk'
  | 'printer'
  | 'beep'
  | 'klonk'
  | 'whirr'
  | 'cough'
  | 'ding'
  | 'phone'
  | 'rattle'
  | 'flip'
  | 'fwip'
  | 'plink'
  | 'tok'
  | 'sproing'
  | 'boing'
  | 'bonk'
  | 'slap'
  | 'stamp'
  | 'krrk'
  | 'whoosh'
  | 'snap'
  | 'crunch'
  | 'rip'
  | 'nope'
  | 'engine'
  | 'screech'
  | 'applause'
  | 'doors'
  | 'kling'
  | 'clatter';

/** Ids of the intro minigames (INTRO.md section 5). */
export type MinigameId = 'decline' | 'seal' | 'catch' | 'swap';

/**
 * The minigame a shot belongs to: 'play' takes input and ends early once solved, 'result' shows
 * how it went (fixed length), 'setup' draws the game's props before it starts (no input).
 */
export interface MinigameShot {
  id: MinigameId;
  role: 'setup' | 'play' | 'result';
}

/** A one-shot sound at a time of its shot. */
export interface SfxCue {
  /** Seconds into the shot, or 'end' for the shot's last frame. */
  at: number | 'end';
  name: SfxName;
  /** Pitch shift in semitones; 0 by default. */
  semitones?: number;
  /** Gain factor; 1 by default. */
  gain?: number;
}

/** Pitch and level of a one-shot sound. */
export interface SfxOptions {
  semitones?: number;
  gain?: number;
}

/** Colour scheme of the comic pass per act (INTRO.md section 6.2). */
export type PaletteId = 'card' | 'noir' | 'pack' | 'gate' | 'zine' | 'flight' | 'madeira';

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

/** Where a box sits in its panel when it has no anchor. */
export type TextPlace =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'top'
  | 'bottom'
  | 'center';

/** One text of a shot with its placement; `key` names a line of script/lines.ts. */
export interface TextCueSpec {
  key: string;
  /** Seconds into the shot; omitted: the reading chain decides (glance items: at 0). */
  at?: number;
  /** Seconds on screen as a subtitle (v1 shots); default the reading time. */
  for?: number;
  /** Seconds into the shot when it goes; default the end of the shot. */
  until?: number;
  /** Anchor id of the set; default the line's speaker. */
  anchor?: string;
  /** Id of the panel the text belongs to; default the first panel. */
  panel?: string;
  /** Box position when there is no anchor. */
  place?: TextPlace;
  /** Position in the panel, 0..1 from its top left (sound words, signs without anchor). */
  pos?: readonly [number, number];
  /** Seconds into the shot when a balloon switches off: grey and empty. */
  off?: number;
  /** Drawn by the set on a prop: listed for the record, no lettering. */
  prop?: boolean;
  /** Shown only while the shot's minigame says so (a miss, the dare, the verb of one beat). */
  byGame?: boolean;
  /** Template values, e.g. { minutes: '240' }. */
  values?: Readonly<Record<string, string>>;
}

/** A text of a shot (a line key or a cue with placement), or a timed beat without text. */
export type TextCue = string | TextCueSpec | { pause: number };

/** A text with its resolved times, for lettering and subtitles. */
export interface ResolvedCue {
  key: string;
  type: LineType;
  speaker: string | null;
  /** The words shown (quote slots and templates resolved). */
  text: string;
  /** Seconds into the shot it appears. */
  atS: number;
  /** Reading time (or the subtitle length); 0 for glance items. */
  durationS: number;
  /** Seconds into the shot it goes. */
  untilS: number;
  /** Seconds into the shot it switches off, or null. */
  offS: number | null;
  anchor: string | null;
  panel: string | null;
  place: TextPlace | null;
  pos: readonly [number, number] | null;
  /** No reading time (signs, sound words, tags). */
  glance: boolean;
  /** Drawn by the set on a prop, no lettering. */
  prop: boolean;
  /** Shown only while the minigame of the shot names it (TextCueSpec.byGame). */
  byGame: boolean;
  /** Result variant the line belongs to ('none', 'some'), or null for every variant. */
  variant: string | null;
  /** Part of the pre-roll of a minigame ('pre') or shown during play ('play'). */
  phase: 'film' | 'pre' | 'play';
}

/** Shape of a panel frame. */
export type PanelShape = 'rect' | 'round';

/** What fills a panel: a live render, a still captured once, or DOM only. */
export type PanelContent = 'live' | 'still' | 'dom';

/** One panel of a page, in page units (0..1 of the page area, top left origin). */
export interface PanelSpec {
  /** Id within the shot; the set's panel camera and text cues refer to it. */
  id: string;
  /** [x, y, width, height]; 'wide' fits a 2.39:1 band across the page. */
  rect: readonly [number, number, number, number] | 'full' | 'wide' | 'splash';
  shape?: PanelShape;
  content?: PanelContent;
  /** Seconds into the shot when the panel appears (a strip reveals left to right). */
  appear?: number;
  /** World inset cut point, in seconds from the start of the shot. */
  until?: number;
  /** Still panels: seconds into the shot of the moment that is captured; default 0. */
  stillAt?: number;
  /** No ink frame (splash pages). */
  borderless?: boolean;
  /** Look of the frame: 'soft' blurs a backdrop panel, 'thought' draws it as a thought cloud. */
  look?: PanelLook;
  /** Keep a copy of this live panel under a name at `keepAt` seconds, for a later shot. */
  keep?: string;
  /** Seconds into the shot when `keep` copies the panel; default 0. */
  keepAt?: number;
  /** A still panel showing the copy an earlier shot kept by this name (else its DOM page). */
  from?: string;
}

/** Look of a panel frame. */
export type PanelLook = 'soft' | 'thought';

/** Transition out of a shot into the next (INTRO.md section 6.3). */
export type Transition =
  | 'cut'
  | 'slide'
  | 'grow'
  | 'break'
  | 'match'
  | 'turn'
  | 'iris'
  | 'open'
  | 'crossfade';

/** What kind of shot: film (default), the phone prompt, a play or result shot, a DOM page. */
export type ShotKind = 'film' | 'prompt' | 'play' | 'result' | 'page';

/** One subtitle, times relative to the start of its shot. */
export interface SubtitleLine {
  /** Shown in capitals before the text; null for captions. */
  speaker: string | null;
  text: string;
  at: number;
  duration: number;
}

/** A phone screen: texts by line key; the one with a button is the story prompt. */
export interface PromptSpec {
  /** Line key of the sender line. */
  from: string;
  /** Line key of the note. */
  text: string;
  /** Line key of the button; null: a screen without a button (no press, no wait). */
  button: string | null;
  /** Line key of the seal tag under the sender, if any. */
  seal?: string;
  /** Line keys of attachment chips. */
  chips?: readonly string[];
  /** Seconds into the shot when the chips appear; default at once. */
  chipsAtS?: number;
  /** Seconds into the shot at which the story presses the button itself. */
  autoAfterS: number;
}

/** The drain of the comic into the real look inside one shot (ShotSpec.drain). */
export interface DrainSpec {
  /** Seconds into the shot when the drain starts. */
  atS: number;
  /** Seconds the drain takes. */
  forS: number;
  /** Anchor ids of the set whose midpoint the colour spreads from; default the panel centre. */
  from?: readonly string[];
}

/** One shot of the intro as data. */
export interface ShotSpec {
  /** Unique, e.g. "s08" or "s25b". */
  id: string;
  /** Number in the v1 storyboard table; v1 sets pose themselves by it. */
  nr: number;
  /** Chapter 1..7 (INTRO.md section 4); N jumps to the first shot of the next chapter. */
  chapter: number;
  /** Planned length; a shot whose text needs longer grows to its reading chain. */
  durationS: number;
  /** Id of the CinematicScene that is filmed. */
  scene: string;
  stage: Stage;
  /** Short label for debugging and the placeholder slate. */
  place: string;
  kind?: ShotKind;
  /** Engine camera; null means the gameplay camera (after the handover). */
  camera: CameraTrack | null;
  /** Saturation of the frame, fixed or from -> to over the shot; 0 grey, 1 full colour. */
  saturation: number | readonly [number, number];
  /** Keep warm orange in colour while the rest is grey (the phone in act 1). */
  keepOrange?: boolean;
  fadeIn?: Fade;
  fadeOut?: Fade;
  /** Cinema bars (v1 look and ?comic=0); default true. */
  letterbox?: boolean;
  /** Texts in reading order (keys of script/lines.ts). */
  text?: readonly TextCue[];
  /** Seconds into the shot of the first timed text; default 0.3. */
  textAt?: number;
  /**
   * 'comic': lettering in the panels; 'subtitle': the game's subtitle box. Default: comic on a
   * comic shot with panels, subtitle everywhere else (every shot after the office).
   */
  textStyle?: 'comic' | 'subtitle';
  /** Panels of the page; default one panel over the whole stage (v1 look). */
  panels?: readonly PanelSpec[];
  /** Palette of the comic pass; default by stage and act. */
  palette?: PaletteId;
  /**
   * Strength of the comic pass, fixed or from -> to; default 1 on the studio stage, 0 in the
   * world. 0 is the real look: plain 3D in the game look, full screen, texts in the subtitle
   * box. Only the grey office is a comic (decision 2026-11-26).
   */
  comic?: number | readonly [number, number];
  /**
   * The comic drains into the real look inside this shot (the bridge out of the office): from
   * `atS` over `forS` seconds colour spreads from the set's anchor `from` across the picture,
   * ink, tones and paper go, and the panel grows to the full screen.
   */
  drain?: DrainSpec;
  /** Transition into the next shot; default cut. */
  out?: Transition;
  sfx?: readonly SfxCue[];
  ambience?: AmbienceName;
  music?: MusicCue;
  prompt?: PromptSpec;
  /** The minigame this shot plays, sets up or resolves (INTRO.md section 5). */
  minigame?: MinigameShot;
  /** Put the player on the scooter at the handover spot when this shot starts. */
  stageRider?: boolean;
  /**
   * The playhead follows the wall clock in this shot (a DOM card without 3D), so a frame
   * stalled by the world load does not stretch it the way the frame-step cap would.
   */
  realTime?: boolean;
  /**
   * The loading screen in disguise (the riddle card): a hold after this shot, or a skip
   * during it, keeps its page on screen with a quiet hint instead of going black.
   */
  loadingCard?: boolean;
  /**
   * A clock ticks once a second from the shot's start (at 0.5 s, 1.5 s ...), scheduled on the
   * audio clock so a stalled frame does not bunch the ticks; it keeps ticking through a hold
   * that keeps this shot's page.
   */
  ticking?: boolean;
  /**
   * A living picture for this shot's hold, drawn by CSS on the compositor so it moves while
   * the main thread is busy: 'tunnel' rides on under passing tunnel lamps.
   */
  holdArt?: 'tunnel';
  /**
   * The game gets its own tier ready ahead from this shot on (WorldHost.prepareTier), so the
   * rebuild at the gameTier shot mostly swaps. At most one shot.
   */
  prepareTier?: boolean;
  /**
   * The game takes its own tier on the cut into this shot (the intro plays on high); the
   * playhead holds at the shot's start while the game rebuilds (under holdArt, if any).
   */
  gameTier?: boolean;
  /** Control passes to the player when this shot starts. At most one shot. */
  handover?: boolean;
  /** Line key of one short gameplay hint shown during the shot. */
  hint?: string;
  /** Line key of the text while the shot waits for its set or the world, e.g. 'hold.tunnel'. */
  hold?: string;
  /** Line key of a second, smaller hold line. */
  holdSub?: string;
  /**
   * Zine pages: a click, the right arrow or Enter ends the page early; the left arrow goes back.
   */
  advance?: 'click';
  /**
   * Studio shot: draw the opening view of this world shot behind the studio canvas, so its
   * programs and uploads are done before the cut (z0 and s16 before s17).
   */
  prewarm?: string;
  /**
   * Hold this shot until every studio set is built, so the studio shots after it run without
   * a set loading in the middle. The world loads behind them; the first world shot waits for
   * the world, its sets and the warm-up views (engine/readiness.ts).
   */
  waitAll?: boolean;
  /**
   * Hold this shot until loading is quiet: the world is attached, its sets are built and the
   * warm-up views are drawn. The world's build runs long tasks of seconds; behind this hold
   * they stall the riddle card (a loadingCard), never a playing shot.
   */
  waitQuiet?: boolean;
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
  /** True while the game rebuilds its layers for another tier: world shots and a skip hold. */
  busy?(): boolean;
  /** Get the game's own tier ready ahead while the intro's keeps rendering. */
  prepareTier?(): void;
  /** Move the game to its own tier now; busy() is true at once until it is built. */
  takeTier?(): void;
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

/** A shot with its place on the timeline and its texts timed. */
export interface TimedShot extends ShotSpec {
  index: number;
  startS: number;
  endS: number;
  /** Texts with their times. */
  cues: readonly ResolvedCue[];
  /** Seconds the texts need (reading chain plus tail); 0 without timed text. */
  needS: number;
}

/** A head or prop position of a set, for balloon tails and the faces balloons keep free. */
export interface Anchor {
  /** In the coordinates of the panel camera's scene. */
  position: Vector3;
  /** Radius of the head or prop, metres; balloons keep this circle free. */
  radiusM: number;
  /** True for faces: no balloon may cover them. */
  face?: boolean;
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
  /** Minigame results of this play so far (defaults until a game ends). */
  results(): Readonly<IntroResults>;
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
  /**
   * Optional: the camera of one panel of a page (studio stage), posed for the shot at
   * localS with the panel's aspect. Null: the set's main camera.
   */
  panelCamera?(
    shotId: string,
    panelId: string,
    localS: number,
    aspect: number,
  ): PerspectiveCamera | null;
  /** Optional: a head or prop position for lettering; null if the set has none by that id. */
  anchor?(id: string, shotId: string, panelId: string): Anchor | null;
  /** Optional: ids of the faces a panel must keep free of balloons. */
  faces?(shotId: string, panelId: string): readonly string[];
  /** Optional: DOM content of a 'dom' panel (card, zine page, drawn strips, world insets). */
  page?(shotId: string, panelId: string, localS: number): HTMLElement | null;
  /** Optional: a drawn prop of a DOM panel in panel pixels, for balloon tails on pages. */
  pageAnchor?(
    shotId: string,
    panelId: string,
    id: string,
  ): { x: number; y: number; r: number } | null;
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
  shot: {
    id: string;
    nr: number;
    chapter: number;
    scene: string;
    stage: Stage;
    localS: number;
  } | null;
  saturation: number;
  subtitle: { speaker: string | null; text: string } | null;
  /** Keys of the comic texts on screen. */
  lettering: string[];
  letterbox: number;
  fade: { color: FadeColor; alpha: number };
  handedOver: boolean;
  skipped: boolean;
  worldReady: boolean;
  /**
   * The load hold settled (s01 may run); the game took its tier, the tier hold settled and the
   * views along the way ahead drawn so far (QA: memory and timing around the tier swap).
   */
  holds: { settled: boolean; tierTaken: boolean; tierSettled: boolean; tierViews: number };
  /** Ids of sets that are still loading. */
  waitingFor: string[];
  /** Ids of sets replaced by a placeholder (none registered or init failed). */
  placeholders: string[];
  muted: boolean;
  /** The theme: where it plays from, its position and gain; null without a player. */
  music: { source: string | null; positionS: number; gain: number; cue: number } | null;
  /** True while the comic pass draws the studio stage (false with ?comic=0). */
  comic: boolean;
  /** Strength of the comic look now: the studio comic pass (0 on every real shot). */
  comicAmount?: number;
  /** Full-screen filter passes of the last frame the intro drew (0 on world shots). */
  passes?: { comic: number; plain: number };
  /** Draw calls and triangles of the last studio frame (world frames: see the game state). */
  studio?: { calls: number; triangles: number; panels: number; passMs: number };
  /** The minigame of the current shot, for QA; null outside minigame shots. */
  game?: GameStatus | null;
  /** Minigame results so far; before and after a play, the stored ones. */
  results?: IntroResults;
}

/** State of a running minigame as QA sees it. */
export interface GameStatus {
  id: MinigameId;
  /** 'hold' (waiting for quiet), 'pre' (pre-roll), 'play', 'done', or 'result'. */
  phase: 'hold' | 'pre' | 'play' | 'done' | 'result';
  /** Seconds of play (input open). */
  playS: number;
  /** Inputs the game took. */
  inputs: number;
  /** Event kinds so far, in order. */
  events: string[];
  /** Milliseconds from the last input to the frame that drew its feedback. */
  latencyMs: number | null;
  /** Line keys the game shows now. */
  lines: string[];
  /** Named hit boxes of the view in CSS pixels, for automated play. */
  targets: Record<string, { x: number; y: number; width: number; height: number }>;
}

/** window.__secsim.intro */
/** One line of the score log (IntroDebugApi.musicLog). */
export interface ScoreLogEntry {
  kind: 'cue' | 'seek' | 'sample' | 'end';
  /** Seconds since the intro started (wall clock). */
  atS: number;
  /** Timeline time and shot. */
  timeS: number;
  shot: string;
  /** Track position, seconds. */
  trackS: number;
  /** Effective music gain at the output. */
  gain: number;
  lowpassHz: number;
  duck: number;
  source: string | null;
  /** Cue number and note, for kind 'cue'. */
  cue?: number;
  note?: string;
}

export interface IntroDebugApi {
  /** Start now (skips the start screen); restarts if already played. */
  play(): boolean;
  /** Jump to the end state, as Esc does. */
  skip(): void;
  /** Move the playhead; false after the handover or before play. */
  seek(seconds: number): boolean;
  /** Jump to the first shot of the next chapter, as N does; false if there is none. */
  nextChapter(): boolean;
  /** Start of a shot on the timeline in seconds, or null for an unknown id. */
  shotStart(id: string): number | null;
  /**
   * The score log of this run: every cue applied (with the track position before and after) and
   * the music gain sampled each SCORE_SAMPLE_S, with shot and timeline time. Empty without theme.
   */
  musicLog(): ScoreLogEntry[];
  /** Open the zine of the gate (all pages, the field guide last) as a viewer; false without DOM. */
  zine(): boolean;
  state(): IntroState;
}
