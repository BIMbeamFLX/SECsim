/**
 * The flags of week 1 (docs/W1-DEMO-SPEC.md 3.1): what the player did on one day, for a later
 * day to read. Stored under secsim.w1.v1 as { v: 1, chain, flags }, where `chain` says which
 * story chain the save was upgraded to (upgrade.ts). The list only grows, except through reset;
 * every write merges with what is stored, so a second tab never shrinks it.
 */
import { readStored, type StorageLike, writeStored } from '../collectibles/store';

/** The storage key of the week 1 save. */
export const W1_KEY = 'secsim.w1.v1';

/** 1 was Monday-only, 2 had a Monday match, 3 plays it on Friday. */
export const W1_CHAIN = 3;

/** Every flag of week 1, in the order of the week. */
export const W1_FLAGS = [
  'bolo-retry',
  'coffee-invite-bot',
  'kick',
  'slip',
  'photo',
  'poncha',
  'poncha-story',
  'coffee',
  'coffee-box',
  'coffee-nephew',
  'ofen',
  'notice',
  'notice-lgtm',
  'shipping',
  'adapters',
  'adapters-code',
  'adapters-bica',
  'adapters-lgtm',
  'ticket',
  'ticket-photo',
  'bank-swap',
  'table-left',
  'table-centre',
  'table-right',
  'seal-valid',
  'end-card',
] as const;

export type W1Flag = (typeof W1_FLAGS)[number];

/** The week 1 save as read: junk counts as chain 0 without flags. */
export interface W1Save {
  chain: number;
  flags: W1Flag[];
}

/** True for a known flag name. */
export function isW1Flag(value: unknown): value is W1Flag {
  return typeof value === 'string' && (W1_FLAGS as readonly string[]).includes(value);
}

/** Read the stored week 1 save defensively. */
export function readW1(storage: StorageLike | null): W1Save {
  const text = readStored(W1_KEY, storage);
  if (text === null) return { chain: 0, flags: [] };
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== 'object' || value === null) return { chain: 0, flags: [] };
    const { chain, flags } = value as Record<string, unknown>;
    return {
      chain: typeof chain === 'number' && Number.isInteger(chain) ? chain : 0,
      flags: Array.isArray(flags) ? [...new Set(flags.filter(isW1Flag))] : [],
    };
  } catch {
    return { chain: 0, flags: [] };
  }
}

/** Write the week 1 save; false where the storage refused it. */
export function writeW1(storage: StorageLike | null, save: W1Save): boolean {
  return writeStored(W1_KEY, JSON.stringify({ v: 1, ...save }), storage);
}

/** True once the save was upgraded to this build's chain. */
export function onCurrentChain(storage: StorageLike | null): boolean {
  return readW1(storage).chain >= W1_CHAIN;
}

/** The flags of week 1 in this browser. */
export interface W1Flags {
  has(flag: W1Flag): boolean;
  /** Set a flag; true if it was not set before. */
  set(flag: W1Flag): boolean;
  /** Clear one flag (debug and QA only: the game itself never takes one back). */
  clear(flag: W1Flag): void;
  /** The flags set, in the order they were set. */
  list(): readonly W1Flag[];
  /** Clear every flag (New game, debug). */
  reset(): void;
}

/** Load the flags; without a storage they live in memory for this session. */
export function createW1Flags(storage: StorageLike | null): W1Flags {
  let flags: W1Flag[] = readW1(storage).flags;

  /** Merge with what another tab stored, drop `without`, keep the chain, then write. */
  function write(next: readonly W1Flag[], merge: boolean, without?: W1Flag): void {
    const stored = readW1(storage);
    const all = merge ? [...new Set([...stored.flags, ...next])] : [...next];
    flags = all.filter((entry) => entry !== without);
    writeW1(storage, { chain: stored.chain, flags });
  }

  return {
    has: (flag) => flags.includes(flag),
    set(flag): boolean {
      if (flags.includes(flag)) return false;
      write([...flags, flag], true);
      return true;
    },
    clear(flag): void {
      write(flags, true, flag);
    },
    list: () => flags,
    reset(): void {
      write([], false);
    },
  };
}
