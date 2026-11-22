/**
 * The playhead as a small state machine without DOM or WebGL, so it can be tested in Node:
 * start screen, playing, holding for a set or the world, the story button, handover, skip.
 */
import { locate, nextChapterS, shotIndexAt, type Timeline } from './timeline';
import type { IntroPhase, TimedShot } from './types';

/** What the core asks of and tells the director. */
export interface CoreHooks {
  /** True when the shot can run: its set is built (and the world is there for world shots). */
  isReady(shot: TimedShot): boolean;
  /** True when the game world can take the player (needed by a skip). */
  worldReady(): boolean;
  onShot?(shot: TimedShot, previous: TimedShot | null): void;
  /** The story button was pressed, by the player (auto false) or by the story. */
  onPrompt?(auto: boolean): void;
  /** Control passes to the player; called once per play. */
  onHandover?(): void;
  /** The playhead jumped to the next chapter (N) or ended a shot early (complete). */
  onJump?(from: TimedShot, to: TimedShot, reason: 'chapter' | 'complete'): void;
  onFinish?(skipped: boolean): void;
}

/** Playhead of one play-through. */
export interface Core {
  readonly timeline: Timeline;
  readonly phase: IntroPhase;
  readonly timeS: number;
  readonly handedOver: boolean;
  readonly skipped: boolean;
  /** Current shot; the first before start. */
  readonly shot: TimedShot;
  /** State of the story button of the current shot. */
  prompt(): { pressed: boolean; auto: boolean };
  /** Show the start screen (idle -> gate). */
  openGate(): void;
  /** Start at 0 (idle or gate -> playing). */
  start(): void;
  /** Move on by dt seconds; holds while a set or the world is missing. */
  advance(dt: number): void;
  /** Jump; false before start, after the handover or when done. */
  seek(timeS: number): boolean;
  /** Go to the end state; waits for the world if it is not there yet. */
  skip(): void;
  /** Press the story button of the current shot; false if it has none or was pressed. */
  press(): boolean;
  /** Jump to the first shot of the next chapter; false before start, after the handover. */
  nextChapter(): boolean;
  /** End the current shot now (a solved or skipped minigame); false if not playing. */
  complete(): boolean;
  /** Back to idle, for a replay. */
  reset(): void;
}

/** Create the playhead for a timeline. */
export function createCore(timeline: Timeline, hooks: CoreHooks): Core {
  let phase: IntroPhase = 'idle';
  let timeS = 0;
  let lastIndex = -1;
  let handedOver = false;
  let skipped = false;
  let pendingSkip = false;
  let pressed: { shotId: string; auto: boolean } | null = null;

  const current = (): TimedShot => timeline.shots[shotIndexAt(timeline, timeS)];

  function setTime(value: number): void {
    timeS = value;
    const index = shotIndexAt(timeline, timeS);
    if (index === lastIndex) return;
    const previous = lastIndex >= 0 ? timeline.shots[lastIndex] : null;
    lastIndex = index;
    hooks.onShot?.(timeline.shots[index], previous);
  }

  function finish(bySkip: boolean): void {
    if (phase === 'done') return;
    phase = 'done';
    pendingSkip = false;
    hooks.onFinish?.(bySkip);
  }

  function handOver(): void {
    if (handedOver) return;
    handedOver = true;
    hooks.onHandover?.();
  }

  function moveTo(value: number): void {
    let target = Math.min(Math.max(value, 0), timeline.durationS);
    const shot = timeline.shots[shotIndexAt(timeline, target)];
    const ready = hooks.isReady(shot);
    if (!ready) target = shot.startS;
    setTime(target);
    if (!ready) {
      phase = 'holding';
      return;
    }
    phase = 'playing';
    if (timeline.handoverS !== null && timeS >= timeline.handoverS) handOver();
    if (timeS >= timeline.durationS) finish(false);
  }

  function autoPress(): void {
    if (phase !== 'playing') return;
    const { shot, localS } = locate(timeline, timeS);
    if (!shot.prompt?.button || pressed?.shotId === shot.id) return;
    if (localS < shot.prompt.autoAfterS) return;
    pressed = { shotId: shot.id, auto: true };
    hooks.onPrompt?.(true);
  }

  function trySkip(): void {
    if (!hooks.worldReady()) {
      phase = 'holding';
      return;
    }
    setTime(timeline.durationS);
    handOver();
    finish(true);
  }

  return {
    timeline,
    get phase(): IntroPhase {
      return phase;
    },
    get timeS(): number {
      return timeS;
    },
    get handedOver(): boolean {
      return handedOver;
    },
    get skipped(): boolean {
      return skipped;
    },
    get shot(): TimedShot {
      return current();
    },
    prompt(): { pressed: boolean; auto: boolean } {
      const shot = current();
      if (!pressed || pressed.shotId !== shot.id) return { pressed: false, auto: false };
      return { pressed: true, auto: pressed.auto };
    },
    openGate(): void {
      if (phase === 'idle') phase = 'gate';
    },
    start(): void {
      if (phase !== 'idle' && phase !== 'gate') return;
      phase = 'playing';
      moveTo(0);
    },
    advance(dt: number): void {
      if (phase !== 'playing' && phase !== 'holding') return;
      if (pendingSkip) {
        trySkip();
        return;
      }
      const step = phase === 'playing' && dt > 0 && Number.isFinite(dt) ? dt : 0;
      moveTo(timeS + step);
      autoPress();
    },
    seek(value: number): boolean {
      if (!Number.isFinite(value) || handedOver || pendingSkip) return false;
      if (phase === 'idle' || phase === 'done') return false;
      if (phase === 'gate') phase = 'playing';
      if (pressed) {
        const shot = timeline.shots.find((item) => item.id === pressed?.shotId);
        if (shot?.prompt && value < shot.startS + shot.prompt.autoAfterS) pressed = null;
      }
      moveTo(value);
      autoPress();
      return true;
    },
    skip(): void {
      if (phase === 'done' || phase === 'idle') return;
      skipped = true;
      if (handedOver) {
        setTime(timeline.durationS);
        finish(true);
        return;
      }
      pendingSkip = true;
      trySkip();
    },
    press(): boolean {
      if (phase !== 'playing') return false;
      const shot = current();
      if (!shot.prompt?.button || pressed?.shotId === shot.id) return false;
      pressed = { shotId: shot.id, auto: false };
      hooks.onPrompt?.(false);
      moveTo(shot.endS);
      return true;
    },
    nextChapter(): boolean {
      if (handedOver || pendingSkip) return false;
      if (phase !== 'playing' && phase !== 'holding') return false;
      const from = current();
      const target = nextChapterS(timeline, timeS);
      if (target === null) return false;
      moveTo(target);
      hooks.onJump?.(from, current(), 'chapter');
      return true;
    },
    complete(): boolean {
      if (phase !== 'playing' || handedOver) return false;
      const from = current();
      if (from.handover) return false;
      moveTo(from.endS);
      hooks.onJump?.(from, current(), 'complete');
      return true;
    },
    reset(): void {
      phase = 'idle';
      timeS = 0;
      lastIndex = -1;
      handedOver = false;
      skipped = false;
      pendingSkip = false;
      pressed = null;
    },
  };
}
