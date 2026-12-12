/** Pure timeline maths: where the playhead is and what the frame looks like at a time. */
import { resolveCues, shotNeedS } from '../script/text';
import { clamp01, ease, lerp } from './easing';
import type { FadeColor, ResolvedCue, ShotPosition, ShotSpec, TimedShot } from './types';

/** Shots laid end to end. */
export interface Timeline {
  readonly shots: readonly TimedShot[];
  readonly durationS: number;
  /** Start of the handover shot, or null if there is none. */
  readonly handoverS: number | null;
}

/** Seconds over which the cinema bars slide in or out at a shot change. */
export const LETTERBOX_SLIDE_S = 0.6;

/** Longest animation step of a frame, seconds (scene updates, input). */
export const MAX_DT_S = 0.1;
/**
 * Longest frame step of the playhead, seconds: a frame up to this long moves the film by its
 * real time, so a slow GPU (frames of 100 to 250 ms) keeps the film on the wall clock and the
 * score in step; only a real stall slows the film down. Play shots keep MAX_DT_S.
 */
export const FILM_MAX_DT_S = 0.25;
/** Longest frame step in a realTime shot, seconds (a hidden tab must not run the card out). */
export const REAL_TIME_MAX_DT_S = 5;

/**
 * Film seconds one frame moves the playhead: the frame time capped at FILM_MAX_DT_S (MAX_DT_S
 * in a play shot), but in a realTime shot the wall clock up to the shot's end, so stalled frames
 * do not stretch it and the next shot still starts at its beginning. The shot's clock starts at
 * its first frame: the step that shows it is capped, so a stall before it (the start's setup)
 * is not taken off it.
 */
export function filmStepS(rawS: number, shot: TimedShot, timeS: number): number {
  const raw = Math.max(rawS, 0);
  const cap = shot.kind === 'play' ? MAX_DT_S : FILM_MAX_DT_S;
  if (!shot.realTime || timeS <= shot.startS) return Math.min(raw, cap);
  const left = Math.max(shot.endS - timeS, 0);
  return Math.min(raw, Math.max(cap, Math.min(REAL_TIME_MAX_DT_S, left)));
}

/**
 * Views of the world shots from the gameTier cut up to the handover, one per film second and
 * one at each shot's end: the way the camera goes right after the game takes its tier.
 */
export function tierPath(timeline: Timeline): { shot: TimedShot; localS: number }[] {
  const from = timeline.shots.find((shot) => shot.gameTier);
  if (!from) return [];
  const views: { shot: TimedShot; localS: number }[] = [];
  for (const shot of timeline.shots.slice(from.index)) {
    if (shot.stage !== 'world' || shot.handover) break;
    for (let t = 0; t < shot.durationS; t += 1) views.push({ shot, localS: t });
    views.push({ shot, localS: shot.durationS });
  }
  return views;
}

/** Shot time of the first tick of a ticking shot, seconds; one tick a second after it. */
export const TICK_PHASE_S = 0.5;

/**
 * Seconds from a ticking shot's local time to its next tick (0.5 s, 1.5 s ... of the shot),
 * so a clock started at any frame keeps the shot's beat. Always in [0, 1).
 */
export function tickDelayS(localS: number): number {
  const into = (((localS - TICK_PHASE_S) % 1) + 1) % 1;
  return into === 0 ? 0 : 1 - into;
}

/** A world frame slower than this counts towards the intro's tier guard, seconds. */
export const SLOW_FRAME_S = 0.1;
/** World frames in a row slower than SLOW_FRAME_S after which the game takes its tier early. */
export const SLOW_RUN = 20;

/**
 * Slow world frames in a row after this one. A device that cannot hold the intro's high tier
 * drops to its own tier (the intro holds on the black while it rebuilds) instead of crawling
 * through the approach. One stalled frame (a set being linked) does not trigger it.
 */
export function slowRun(count: number, rawS: number): number {
  return rawS > SLOW_FRAME_S ? count + 1 : 0;
}

/** Length of a shot on the timeline: planned, or longer if its text needs it (not play). */
export function shotLengthS(spec: ShotSpec): number {
  if (spec.kind === 'play') return spec.durationS;
  return Math.max(spec.durationS, shotNeedS(spec));
}

/**
 * Lay shots end to end; throws on an empty list, a bad duration, a duplicate id or chapters
 * out of order. Texts are timed here, so a longer text makes its shot longer.
 */
export function buildTimeline(specs: readonly ShotSpec[]): Timeline {
  if (specs.length === 0) throw new Error('A timeline needs at least one shot');
  const ids = new Set<string>();
  const shots: TimedShot[] = [];
  let start = 0;
  let handoverS: number | null = null;
  let chapter = 0;
  for (const [index, spec] of specs.entries()) {
    if (!(spec.durationS > 0) || !Number.isFinite(spec.durationS)) {
      throw new Error(`Shot ${spec.id}: duration must be positive`);
    }
    if (ids.has(spec.id)) throw new Error(`Shot ${spec.id}: duplicate id`);
    if (!(spec.chapter >= chapter)) throw new Error(`Shot ${spec.id}: chapter out of order`);
    chapter = spec.chapter;
    ids.add(spec.id);
    if (spec.handover) {
      if (handoverS !== null) throw new Error(`Shot ${spec.id}: second handover`);
      handoverS = start;
    }
    const durationS = shotLengthS(spec);
    const cues = resolveCues(spec, durationS);
    const end = start + durationS;
    const needS = shotNeedS(spec);
    shots.push({ ...spec, durationS, index, startS: start, endS: end, cues, needS });
    start = end;
  }
  return { shots, durationS: start, handoverS };
}

/** Index of the shot that runs at a time; times outside the timeline clamp to the ends. */
export function shotIndexAt(timeline: Timeline, timeS: number): number {
  const shots = timeline.shots;
  if (!(timeS > 0)) return 0;
  let low = 0;
  let high = shots.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (shots[mid].startS <= timeS) low = mid;
    else high = mid - 1;
  }
  return low;
}

/** Shot, local time and progress at a time. */
export function locate(timeline: Timeline, timeS: number): ShotPosition {
  const shot = timeline.shots[shotIndexAt(timeline, timeS)];
  const localS = Math.min(Math.max(timeS - shot.startS, 0), shot.durationS);
  return { shot, localS, progress: localS / shot.durationS };
}

/** The shot with an id, or undefined. */
export function shotById(timeline: Timeline, id: string): TimedShot | undefined {
  return timeline.shots.find((shot) => shot.id === id);
}

/** Start of the first shot of every chapter, in order. */
export function chapterStarts(timeline: Timeline): { chapter: number; startS: number }[] {
  const starts: { chapter: number; startS: number }[] = [];
  for (const shot of timeline.shots) {
    if (starts.length === 0 || starts[starts.length - 1].chapter !== shot.chapter) {
      starts.push({ chapter: shot.chapter, startS: shot.startS });
    }
  }
  return starts;
}

/** Start of the next chapter after the one running at timeS, or null in the last chapter. */
export function nextChapterS(timeline: Timeline, timeS: number): number | null {
  const current = locate(timeline, timeS).shot.chapter;
  return chapterStarts(timeline).find((item) => item.chapter > current)?.startS ?? null;
}

/** Saturation of the frame; a ramp follows a smooth curve over its shot. */
export function saturationAt(timeline: Timeline, timeS: number): number {
  const { shot, progress } = locate(timeline, timeS);
  const value = shot.saturation;
  if (typeof value === 'number') return clamp01(value);
  return clamp01(lerp(value[0], value[1], ease('smooth', progress)));
}

/** Strongest comic amount a shot asks for: 1 on the studio stage by default, 0 in the world. */
export function comicBase(shot: Pick<ShotSpec, 'comic' | 'stage'>): number {
  const value = shot.comic ?? (shot.stage === 'studio' ? 1 : 0);
  return clamp01(typeof value === 'number' ? value : Math.max(value[0], value[1]));
}

/** True if a shot is drawn as a comic (the grey office); false is the real look. */
export function isComicShot(shot: Pick<ShotSpec, 'comic' | 'stage'>): boolean {
  return comicBase(shot) > 0;
}

/**
 * How far the comic has drained into the real look at a local time of a shot, 0..1 (0 without
 * a drain): smooth from `atS` over `forS` seconds, so it is 0 before and exactly 1 after.
 */
export function drainProgress(shot: Pick<ShotSpec, 'drain'>, localS: number): number {
  const drain = shot.drain;
  if (!drain || !(drain.forS > 0)) return 0;
  return ease('smooth', clamp01((localS - drain.atS) / drain.forS));
}

/** The drain at a time on the timeline. */
export function drainAt(timeline: Timeline, timeS: number): number {
  const { shot, localS } = locate(timeline, timeS);
  return drainProgress(shot, localS);
}

/** Share of the drain after which the panel starts to grow out of its page margin. */
export const BLEED_FROM = 0.45;

/** How far the panel has grown from its page rect to the full screen for a drain, 0..1. */
export function bleedAt(drain: number): number {
  return ease('smooth', clamp01((drain - BLEED_FROM) / (1 - BLEED_FROM)));
}

/**
 * Strength of the comic look at a time, 0..1: the shot's own amount (a ramp follows a smooth
 * curve), taken to 0 by its drain. 0 on every real shot, so no comic pass runs there.
 */
export function comicAt(timeline: Timeline, timeS: number): number {
  const { shot, localS, progress } = locate(timeline, timeS);
  const value = shot.comic ?? (shot.stage === 'studio' ? 1 : 0);
  const amount =
    typeof value === 'number' ? value : lerp(value[0], value[1], ease('smooth', progress));
  return clamp01(amount * (1 - drainProgress(shot, localS)));
}

/** Colour and opacity of the fade layer; 0 = clear. */
export function fadeAt(timeline: Timeline, timeS: number): { color: FadeColor; alpha: number } {
  const { shot, localS } = locate(timeline, timeS);
  let color: FadeColor = 'black';
  let alpha = 0;
  if (shot.fadeIn && shot.fadeIn.seconds > 0) {
    const a = 1 - clamp01(localS / shot.fadeIn.seconds);
    if (a > alpha) {
      alpha = a;
      color = shot.fadeIn.color;
    }
  }
  if (shot.fadeOut && shot.fadeOut.seconds > 0) {
    const a = clamp01((localS - (shot.durationS - shot.fadeOut.seconds)) / shot.fadeOut.seconds);
    if (a > alpha) {
      alpha = a;
      color = shot.fadeOut.color;
    }
  }
  return { color, alpha };
}

/** Height of the cinema bars, 0..1; they slide when a shot changes the setting. */
export function letterboxAt(timeline: Timeline, timeS: number): number {
  const { shot, localS } = locate(timeline, timeS);
  const target = shot.letterbox === false ? 0 : 1;
  const previous = shot.index > 0 ? timeline.shots[shot.index - 1] : null;
  const from = previous ? (previous.letterbox === false ? 0 : 1) : target;
  return lerp(from, target, ease('inOutSine', localS / LETTERBOX_SLIDE_S));
}

/**
 * True if a shot letters its texts in its panels (the comic office), not in the subtitle box:
 * a comic shot with panels, unless the shot says otherwise.
 */
export function isComicText(
  shot: Pick<ShotSpec, 'textStyle' | 'panels' | 'comic' | 'stage'>,
): boolean {
  return (shot.textStyle ?? (shot.panels && isComicShot(shot) ? 'comic' : 'subtitle')) === 'comic';
}

/** Line types the lettering layer keeps on a real shot: the verb of a minigame. */
export const REAL_LETTERED: ReadonlySet<string> = new Set(['verb']);

/**
 * True if the lettering layer draws a text of a real shot: a minigame's verb in the display
 * face, and words printed on a page of paper (the pumpkin's balloon in the zine). Everything
 * else a real shot says goes through the subtitle box.
 */
export function letteredOnReal(
  shot: Pick<ShotSpec, 'panels' | 'kind'>,
  cue: Pick<ResolvedCue, 'type' | 'panel'>,
): boolean {
  if (REAL_LETTERED.has(cue.type)) return true;
  if (shot.kind !== 'page') return false;
  return shot.panels?.find((panel) => panel.id === cue.panel)?.content === 'dom';
}

/**
 * Texts of the shot on screen at a local time (lettering), for one result variant. Cues marked
 * byGame show only while the shot's minigame names their key in `gameKeys`.
 */
export function cuesAt(
  shot: TimedShot,
  localS: number,
  variant: string | null,
  gameKeys: ReadonlySet<string> | null = null,
): ResolvedCue[] {
  return shot.cues.filter(
    (cue) =>
      !cue.prop &&
      (cue.byGame
        ? gameKeys?.has(cue.key) === true
        : localS >= cue.atS && localS < cue.untilS) &&
      (cue.variant === null || cue.variant === variant),
  );
}

/**
 * What the subtitle box shows. Lines of several speakers at once (a spoken line and the
 * thought that answers it) come as `parts`: one row each with its own name tag; `text` is the
 * same joined into one line for readers of the state.
 */
export interface Subtitle {
  speaker: string | null;
  text: string;
  parts?: readonly { speaker: string | null; text: string }[];
}

/** Types their own pages show (the phone, the zine): never doubled as a subtitle. */
export const PAGE_DRAWN: ReadonlySet<string> = new Set(['phone', 'zine', 'card']);

/**
 * The subtitle on screen at a time, or null: lines of subtitle shots (every real shot), and with
 * comic = false (?comic=0) also the timed lines of comic shots, each for its reading time. Lines shown together (a
 * block, or a line timed by hand next to another) are joined into one subtitle; lines of
 * different speakers come as rows with a name tag each (Subtitle.parts) (jury: ?comic=0 lost "gm!", the stone label and the 1992 line). A
 * minigame line (byGame) is the subtitle while its game names it and it is not a sign or
 * sound word. Phone and zine lines stay on their own pages, which ?comic=0 shows too.
 */
export function subtitleAt(
  timeline: Timeline,
  timeS: number,
  comic = true,
  variant: string | null = null,
  gameKeys: ReadonlySet<string> | null = null,
): Subtitle | null {
  const { shot, localS } = locate(timeline, timeS);
  if (comic && isComicText(shot)) return null;
  const shown: ResolvedCue[] = [];
  for (const cue of shot.cues) {
    if (cue.prop || cue.type === 'hold' || cue.type === 'hint') continue;
    if (PAGE_DRAWN.has(cue.type)) continue;
    if (comic && letteredOnReal(shot, cue)) continue;
    if (cue.variant !== null && cue.variant !== variant) continue;
    if (cue.byGame) {
      const quiet = cue.type === 'sfx' || cue.type === 'sign' || cue.type === 'verb';
      if (!quiet && gameKeys?.has(cue.key)) shown.push(cue);
      continue;
    }
    if (cue.glance) continue;
    if (localS >= cue.atS && localS < cue.atS + cue.durationS) shown.push(cue);
  }
  if (shown.length === 0) return null;
  if (shown.length === 1) return { speaker: shown[0].speaker, text: shown[0].text };
  const speakers = new Set(shown.map((cue) => cue.speaker));
  if (speakers.size === 1) {
    return { speaker: shown[0].speaker, text: shown.map((cue) => cue.text).join(' ') };
  }
  return {
    speaker: null,
    text: shown.map((cue) => (cue.speaker ? `${cue.speaker}: ${cue.text}` : cue.text)).join('  '),
    parts: shown.map((cue) => ({ speaker: cue.speaker, text: cue.text })),
  };
}

/** Shots that show a set, in timeline order. */
export function shotsOfScene(timeline: Timeline, sceneId: string): TimedShot[] {
  return timeline.shots.filter((shot) => shot.scene === sceneId);
}

/** Scene ids in order of first appearance. */
export function sceneIds(timeline: Timeline): string[] {
  return [...new Set(timeline.shots.map((shot) => shot.scene))];
}

/** Format seconds as m:ss, as in the storyboard. */
export function formatTime(seconds: number): string {
  const whole = Math.max(Math.round(seconds), 0);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
