/** Pure timeline maths: where the playhead is and what the frame looks like at a time. */
import { clamp01, ease, lerp } from './easing';
import type { FadeColor, ShotPosition, ShotSpec, TimedShot } from './types';

/** Shots laid end to end. */
export interface Timeline {
  readonly shots: readonly TimedShot[];
  readonly durationS: number;
  /** Start of the handover shot, or null if there is none. */
  readonly handoverS: number | null;
}

/** Seconds over which the cinema bars slide in or out at a shot change. */
export const LETTERBOX_SLIDE_S = 0.6;

/** Lay shots end to end; throws on an empty list, a bad duration or a duplicate id. */
export function buildTimeline(specs: readonly ShotSpec[]): Timeline {
  if (specs.length === 0) throw new Error('A timeline needs at least one shot');
  const ids = new Set<string>();
  const shots: TimedShot[] = [];
  let start = 0;
  let handoverS: number | null = null;
  for (const [index, spec] of specs.entries()) {
    if (!(spec.durationS > 0) || !Number.isFinite(spec.durationS)) {
      throw new Error(`Shot ${spec.id}: duration must be positive`);
    }
    if (ids.has(spec.id)) throw new Error(`Shot ${spec.id}: duplicate id`);
    ids.add(spec.id);
    if (spec.handover) {
      if (handoverS !== null) throw new Error(`Shot ${spec.id}: second handover`);
      handoverS = start;
    }
    const end = start + spec.durationS;
    shots.push({ ...spec, index, startS: start, endS: end });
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

/** Saturation of the frame; a ramp follows a smooth curve over its shot. */
export function saturationAt(timeline: Timeline, timeS: number): number {
  const { shot, progress } = locate(timeline, timeS);
  const value = shot.saturation;
  if (typeof value === 'number') return clamp01(value);
  return clamp01(lerp(value[0], value[1], ease('smooth', progress)));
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

/** The subtitle on screen at a time, or null. */
export function subtitleAt(
  timeline: Timeline,
  timeS: number,
): { speaker: string | null; text: string } | null {
  const { shot, localS } = locate(timeline, timeS);
  for (const line of shot.lines ?? []) {
    if (localS >= line.at && localS < line.at + line.duration) {
      return { speaker: line.speaker, text: line.text };
    }
  }
  return null;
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
