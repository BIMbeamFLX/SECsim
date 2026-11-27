/**
 * The theme as the intro's score: cues on shots (cinematic/score.ts) say where the track plays
 * from, how loud and how muffled. Pure functions here, the director applies them to the player.
 *
 * Between cues the track runs on its own clock, so a hold (loading, a slow reader) only delays
 * the story, not the music. Sync cues (the drop on the bridge, the island, the touchdown) seek
 * the track back onto the story when it drifted. A jump (chapter, seek) places the track where
 * the timeline says; past the end of a play, or before the first, the score is silent.
 */
import type { Timeline } from './timeline';

/** One cue of the score, on a shot. */
export interface ScoreCue {
  /** Shot id. */
  shot: string;
  /** Seconds into the shot; default 0. */
  atS?: number;
  /** Play from this track position (seconds); omitted keeps the track running. */
  trackS?: number;
  /** Level 0..1 from here. */
  level: number;
  /** Low-pass cut-off in Hz (the grey office); omitted is an open filter. */
  lowpassHz?: number;
  /** Seconds the level and the filter take to get there. */
  fadeS: number;
  /** Seek the track onto trackS when it drifted more than SYNC_TOLERANCE_S. */
  sync?: boolean;
  /** Why the cue is there, for the docs and the log. */
  note: string;
}

/** A cue with its time on the timeline. */
export interface TimedCue extends ScoreCue {
  index: number;
  timeS: number;
}

/** What the score asks for at a timeline time. */
export interface ScorePoint {
  /** Index of the cue in effect; -1 before the first. */
  cue: number;
  /** Track position the story expects now; null: silent (before the first play, past its end). */
  trackS: number | null;
  level: number;
  lowpassHz: number | null;
  fadeS: number;
}

/** Drift a sync cue tolerates before it seeks, seconds. */
export const SYNC_TOLERANCE_S = 1.2;
/** Seconds before the end of the track that count as its end. */
export const END_MARGIN_S = 0.6;

/** Cues with their timeline times, in order; unknown shots are an error. */
export function timeCues(timeline: Timeline, cues: readonly ScoreCue[]): TimedCue[] {
  const timed = cues.map((cue, index) => {
    const shot = timeline.shots.find((item) => item.id === cue.shot);
    if (!shot) throw new Error(`score cue on unknown shot ${cue.shot}`);
    return { ...cue, index, timeS: shot.startS + (cue.atS ?? 0) };
  });
  for (let i = 1; i < timed.length; i += 1) {
    if (timed[i].timeS < timed[i - 1].timeS) throw new Error(`score cue ${i} out of order`);
  }
  return timed;
}

/** Index of the cue in effect at a time; -1 before the first. */
export function cueIndexAt(cues: readonly TimedCue[], timeS: number): number {
  let found = -1;
  for (const cue of cues) {
    if (cue.timeS <= timeS + 1e-6) found = cue.index;
    else break;
  }
  return found;
}

/** The score at a timeline time, as if the story had run without holds. */
export function scoreAt(cues: readonly TimedCue[], timeS: number, durationS: number): ScorePoint {
  const index = cueIndexAt(cues, timeS);
  if (index < 0) return { cue: -1, trackS: null, level: 0, lowpassHz: null, fadeS: 0.5 };
  const cue = cues[index];
  let play: TimedCue | null = null;
  for (let i = index; i >= 0; i -= 1) {
    if (cues[i].trackS !== undefined) {
      play = cues[i];
      break;
    }
  }
  const trackS = play ? (play.trackS as number) + (timeS - play.timeS) : null;
  const ended = trackS === null || trackS >= durationS - END_MARGIN_S;
  return {
    cue: index,
    trackS: ended ? null : trackS,
    level: ended ? 0 : cue.level,
    lowpassHz: cue.lowpassHz ?? null,
    fadeS: cue.fadeS,
  };
}

/** The cues passed when the playhead moves forward from one time to the next (normal play). */
export function cuesCrossed(
  cues: readonly TimedCue[],
  fromS: number,
  toS: number,
): TimedCue[] {
  return cues.filter((cue) => cue.timeS > fromS + 1e-6 && cue.timeS <= toS + 1e-6);
}

/** True if a play cue must seek: no music yet, not a sync cue's tolerance, or the track ended. */
export function needsSeek(cue: ScoreCue, positionS: number, playing: boolean): boolean {
  if (cue.trackS === undefined) return false;
  if (!playing) return true;
  if (!cue.sync) return false;
  return Math.abs(positionS - cue.trackS) > SYNC_TOLERANCE_S;
}

/** Placeholder cue of the procedural beat: only while the theme cannot play. */
export function placeholderMusic<T>(themeAvailable: boolean, cue: T | null): T | null {
  return themeAvailable ? null : cue;
}
