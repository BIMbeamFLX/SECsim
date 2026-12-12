/**
 * A short run of subtitles, one after another, each for its reading time (lineSeconds); an
 * answer to the player's own move shows at once. A line may name the speaker's face, which shows
 * beside it (badge.ts). A step at the end runs once the last line had its time: the heist ends
 * its story step there, so the beat's own lines never cut a vendor or Shadrach off.
 */
import type { Art2dKey } from '../../art2d';
import { lineSeconds } from '../../objectives/logic';

/** A line to show (with the speaker's face, if any), or a step to run when the queue gets there. */
type Entry = { speaker: string; text: string; face?: Art2dKey } | { run: () => void };

/** Shows a line as it starts: who, the words, and the face beside them if there is one. */
export type ShowLine = (speaker: string, text: string, face?: Art2dKey) => void;

/** The queue as a part drives it. */
export interface LineQueue {
  /** True while a line shows or waits, or a step waits. */
  readonly busy: boolean;
  say(speaker: string, text: string, face?: Art2dKey): void;
  /** An answer to what the player just did: it cuts the line on screen short and shows now. */
  now(speaker: string, text: string, face?: Art2dKey): void;
  /** Run this once every line queued before it had its time. */
  then(run: () => void): void;
  /** Advance by dt seconds. */
  update(dt: number): void;
  /** Drop everything queued; a line on screen stays until it fades. */
  clear(): void;
}

/** A queue that shows its lines through show. */
export function createLineQueue(show: ShowLine): LineQueue {
  const entries: Entry[] = [];
  /** Seconds the line on screen still holds the queue. */
  let leftS = 0;

  function advance(): void {
    while (leftS <= 0 && entries.length > 0) {
      const entry = entries.shift() as Entry;
      if ('run' in entry) {
        entry.run();
      } else {
        show(entry.speaker, entry.text, entry.face);
        leftS = lineSeconds(entry.text);
      }
    }
  }

  return {
    get busy(): boolean {
      return leftS > 0 || entries.length > 0;
    },
    say(speaker: string, text: string, face?: Art2dKey): void {
      entries.push({ speaker, text, face });
      advance();
    },
    now(speaker: string, text: string, face?: Art2dKey): void {
      leftS = 0;
      entries.unshift({ speaker, text, face });
      advance();
    },
    then(run: () => void): void {
      entries.push({ run });
      advance();
    },
    update(dt: number): void {
      if (leftS > 0) leftS -= Math.max(dt, 0);
      advance();
    },
    clear(): void {
      entries.length = 0;
      leftS = 0;
    },
  };
}
