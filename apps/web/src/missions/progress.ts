import { readStored, writeStored, safeStorage, type StorageLike } from '../collectibles/store';
import { MISSIONS } from './rules';

const KEY = 'secsim.weekly-missions.v1';
/** The W1 terrace simulation runs on the phone at the cowork, within the playable bay. */
export const VENUES = [2, 9, 4, 4, 4, 2] as const;

export function createMissionProgress(storage: StorageLike | null = safeStorage()) {
  function read(): number {
    const value = Number(readStored(KEY, storage));
    return Number.isInteger(value) && value >= 0 && value <= MISSIONS.length ? value : 0;
  }
  let done = read();
  let tracked: number | null = null;
  return {
    get done() {
      return done;
    },
    get hasReplacementPhone() {
      return done >= 4;
    },
    get tracked() {
      return tracked;
    },
    track(index: number | null) {
      tracked = index;
    },
    finish(index: number) {
      done = Math.max(done, read());
      if (index === done && done < MISSIONS.length) {
        done++;
        writeStored(KEY, String(done), storage);
      }
      if (tracked === index) tracked = null;
    },
  };
}
export type MissionProgress = ReturnType<typeof createMissionProgress>;
