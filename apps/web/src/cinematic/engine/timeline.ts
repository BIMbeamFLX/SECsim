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

/**
 * Strength of the comic look at a time: the studio pass, or the comic-lite layer over the
 * world. Studio shots default to 1, world shots to 0; a shot with dissolveS fades to 0 over
 * its last seconds, so the comic is gone exactly when the next shot starts.
 */
export function comicAt(timeline: Timeline, timeS: number): number {
  const { shot, localS, progress } = locate(timeline, timeS);
  const value = shot.comic ?? (shot.stage === 'studio' ? 1 : 0);
  let amount =
    typeof value === 'number' ? value : lerp(value[0], value[1], ease('smooth', progress));
  const dissolve = shot.dissolveS ?? 0;
  if (dissolve > 0) {
    const k = clamp01((localS - (shot.durationS - dissolve)) / dissolve);
    amount *= 1 - ease('smooth', k);
  }
  return clamp01(amount);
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

/** True if a shot letters its texts in its panels (comic), not as the v1 subtitle line. */
export function isComicText(shot: Pick<ShotSpec, 'textStyle' | 'panels'>): boolean {
  return (shot.textStyle ?? (shot.panels ? 'comic' : 'subtitle')) === 'comic';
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

/** Types their own pages show (the phone, the zine): never doubled as a subtitle. */
export const PAGE_DRAWN: ReadonlySet<string> = new Set(['phone', 'zine', 'card']);

/**
 * The subtitle on screen at a time, or null: lines of subtitle shots, and with comic = false
 * also the timed lines of comic shots, each for its reading time. Lines shown together (a
 * block, or a line timed by hand next to another) are joined into one subtitle, the speaker
 * named where it changes (jury: ?comic=0 lost "gm!", the ring label and the 1992 line). A
 * minigame line (byGame) is the subtitle while its game names it and it is not a sign or
 * sound word. Phone and zine lines stay on their own pages, which ?comic=0 shows too.
 */
export function subtitleAt(
  timeline: Timeline,
  timeS: number,
  comic = true,
  variant: string | null = null,
  gameKeys: ReadonlySet<string> | null = null,
): { speaker: string | null; text: string } | null {
  const { shot, localS } = locate(timeline, timeS);
  if (comic && isComicText(shot)) return null;
  const shown: ResolvedCue[] = [];
  for (const cue of shot.cues) {
    if (cue.prop || cue.type === 'hold' || cue.type === 'hint') continue;
    if (!comic && PAGE_DRAWN.has(cue.type)) continue;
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
