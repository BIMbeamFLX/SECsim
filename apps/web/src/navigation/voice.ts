/**
 * The subtitle queue of the navigation: lines wait their turn by priority, a line of a group (a
 * question and its answer) follows its first right away or not at all, and a line that waited too
 * long or is no longer valid is dropped. Pure, no DOM; tested in node.
 *
 * Only the story's leash lines use it (`storyLine` in navigation/index.ts: priority, maxWaitS,
 * tag; then update and clear). Since compliance F11 cut Gigi's turn calls and ride banter
 * (2026-12-10), `group`, `urgent`, `refresh`, `valid`, `drop`, `busy` and `busyS` have no caller
 * in the game, and VOICE.replyGapMaxS and replyPriority serve only `group`. They stay for an
 * exchange a later ride may bring (WRITING-GUIDE 9.3); tests/navigation-voice.test.ts and
 * tests/navigation-ride.test.ts cover all of them but `busyS`.
 */
import { VOICE } from './lines.data';

/** Seconds a subtitle stays (same rule as the story's lines). */
export type Duration = (text: string) => number;

/** One line in the queue. */
export interface QueuedLine {
  speaker: string;
  text: string;
  /** Higher wins; 2 and up may cut a lower line short (the leash's lines are 1.6). */
  priority: number;
  /** Lines of one group (a question, its answer): cut the first and the rest goes too. */
  group?: string;
  /** Dropped when it waited longer than this, seconds. */
  maxWaitS?: number;
  /** What kind of line it is ('guard', ...), passed on to `say`. */
  tag?: string;
  /** Asked right before the line shows: false drops it (it no longer fits). */
  valid?: () => boolean;
  /**
   * A line of priority 2 and up that can let a running group finish until this says it must
   * show now; without it, such a line cuts a lower one at once.
   */
  urgent?: () => boolean;
  /** The text as it is right when the line shows (a distance after it waited). */
  refresh?: () => string;
}

/** The subtitle queue of the navigation. */
export interface VoiceQueue {
  push(line: QueuedLine): void;
  update(dt: number): void;
  /** Drop waiting lines (not the one showing) that match. */
  drop(match: (line: QueuedLine) => boolean): void;
  /** True while a line shows or waits. */
  readonly busy: boolean;
  /** Seconds until the queue is quiet, roughly. */
  busyS(): number;
  clear(): void;
}

/**
 * Create the queue. `say` shows a line for its seconds; `externalS` reports the seconds left of
 * a line someone else (the story) put up, which only a line of priority 2 and up talks over.
 */
export function createVoiceQueue(
  say: (speaker: string, text: string, seconds: number, tag?: string) => void,
  duration: Duration,
  externalS: () => number = () => 0,
): VoiceQueue {
  let current: (QueuedLine & { leftS: number }) | null = null;
  let gapS = 0;
  let queue: (QueuedLine & { waitedS: number; order: number; base: number })[] = [];
  let order = 0;
  /** Group under way (its answer may still wait). */
  let openGroup: string | undefined;

  function show(line: QueuedLine): void {
    const text = line.refresh ? line.refresh() : line.text;
    const seconds = duration(text);
    say(line.speaker, text, seconds, line.tag);
    current = { ...line, text, leftS: seconds };
    gapS = VOICE.gapS;
    openGroup = line.group;
    // The rest of a group follows right away or not at all: only an urgent line goes first.
    if (line.group !== undefined) {
      for (const item of queue) {
        if (item.group !== line.group) continue;
        item.priority = Math.max(item.priority, VOICE.replyPriority);
        item.maxWaitS = item.waitedS + seconds + VOICE.gapS + VOICE.replyGapMaxS;
      }
    }
  }

  /** A waiting line that may still let the group finish. */
  const patient = (item: QueuedLine): boolean => item.urgent !== undefined && !item.urgent();

  function nextQueued(): (typeof queue)[number] | undefined {
    queue.sort((a, b) => b.priority - a.priority || a.order - b.order);
    // The answer of the group under way goes first while the lines before it can wait.
    if (openGroup !== undefined) {
      const answer = queue.findIndex((item) => item.group === openGroup);
      if (answer > 0 && queue.slice(0, answer).every(patient)) {
        return queue.splice(answer, 1)[0];
      }
    }
    return queue.shift();
  }

  /** Cut the line showing for this one; a cut question takes its answer along. */
  function cutFor(line: QueuedLine): void {
    const cut = current?.group;
    if (cut !== undefined) queue = queue.filter((item) => item.group !== cut);
    openGroup = undefined;
    show(line);
  }

  /** Drop a line and the rest of its group. */
  function dropWithGroup(item: QueuedLine): void {
    queue = queue.filter((other) => other !== item &&
      (item.group === undefined || other.group !== item.group));
  }

  return {
    push(line: QueuedLine): void {
      // Only a line of priority 2 and up cuts a lower one short; one that is not urgent yet
      // lets a running line below 2 finish first.
      if (current && line.priority > current.priority && line.priority >= 2 &&
        !(current.priority < 2 && patient(line))) {
        cutFor(line);
        return;
      }
      queue.push({ ...line, waitedS: 0, order: order++, base: line.priority });
    },
    drop(match: (line: QueuedLine) => boolean): void {
      queue = queue.filter((item) => !match(item));
    },
    update(dt: number): void {
      for (const item of queue) item.waitedS += dt;
      const expired = new Set(
        queue.filter((item) => item.waitedS > (item.maxWaitS ?? Infinity))
          .map((item) => item.group ?? item),
      );
      queue = queue.filter((item) => !expired.has(item.group ?? item));
      // A waiting line became urgent while a line below 2 runs: cut it now.
      if (current && current.priority < 2) {
        const urgent = queue
          .filter((item) => item.urgent?.() === true && item.priority > (current?.priority ?? 0))
          .sort((a, b) => b.priority - a.priority || a.order - b.order)[0];
        if (urgent) {
          queue = queue.filter((item) => item !== urgent);
          if (!urgent.valid || urgent.valid()) {
            cutFor(urgent);
            return;
          }
        }
      }
      if (current) {
        current.leftS -= dt;
        if (current.leftS > 0) return;
        current = null;
      }
      if (gapS > 0) {
        gapS -= dt;
        return;
      }
      for (;;) {
        if (queue.length === 0) return;
        const top = queue.reduce((a, b) => (b.priority > a.priority ? b : a));
        // Someone else speaks: only a line of priority 2 and up talks over them.
        if (externalS() > 0 && top.base < 2) return;
        const next = nextQueued();
        if (!next) return;
        if (next.valid && !next.valid()) {
          dropWithGroup(next);
          continue;
        }
        show(next);
        return;
      }
    },
    get busy(): boolean {
      return current !== null || queue.length > 0;
    },
    busyS(): number {
      const waiting = queue.reduce((sum, item) => sum + duration(item.text) + VOICE.gapS, 0);
      return (current?.leftS ?? 0) + waiting;
    },
    clear(): void {
      current = null;
      queue = [];
      gapS = 0;
      openGroup = undefined;
    },
  };
}
