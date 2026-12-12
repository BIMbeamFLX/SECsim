/**
 * The flags of week 1 (src/week1/flags.ts): one key, { v: 1, chain, flags }, read defensively,
 * merged on every write so a second tab never shrinks it, and kept by the upgrade.
 */
import { describe, expect, it } from 'vitest';
import { PROGRESS_KEYS } from '../src/quests/saves.data';
import {
  createW1Flags,
  isW1Flag,
  onCurrentChain,
  readW1,
  W1_CHAIN,
  W1_FLAGS,
  W1_KEY,
  writeW1,
} from '../src/week1/flags';
import { memory } from './quests-world';

/** The stored value as an object. */
const stored = (data: Map<string, string>): unknown => JSON.parse(data.get(W1_KEY) ?? 'null');

describe('the week 1 save', () => {
  it('is a progress key, so New game moves it to the backup with the rest', () => {
    expect(PROGRESS_KEYS).toContain(W1_KEY);
    expect(W1_KEY).toBe('secsim.w1.v1');
    expect(W1_CHAIN).toBe(3);
  });

  it('names each flag once, in kebab case', () => {
    expect(new Set(W1_FLAGS).size).toBe(W1_FLAGS.length);
    for (const flag of W1_FLAGS) expect(flag).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(isW1Flag('kick')).toBe(true);
    expect(isW1Flag('Kick')).toBe(false);
    expect(isW1Flag(1)).toBe(false);
  });

  it('reads junk as chain 0 without flags, and drops unknown and repeated flags', () => {
    for (const junk of [null, '', 'junk', '[]', 'null', '42', '"text"']) {
      const storage = memory(junk === null ? {} : { [W1_KEY]: junk });
      expect(readW1(storage), String(junk)).toEqual({ chain: 0, flags: [] });
    }
    const odd = memory({ [W1_KEY]: '{"v":1,"chain":2.5,"flags":["slip","x","slip",3,"kick"]}' });
    expect(readW1(odd)).toEqual({ chain: 0, flags: ['slip', 'kick'] });
    expect(readW1(memory({ [W1_KEY]: '{"chain":2,"flags":"kick"}' }))).toEqual({
      chain: 2,
      flags: [],
    });
    expect(readW1(null)).toEqual({ chain: 0, flags: [] });
  });

  it('knows a save of this chain', () => {
    const storage = memory();
    expect(onCurrentChain(storage)).toBe(false);
    expect(writeW1(storage, { chain: 1, flags: [] })).toBe(true);
    expect(onCurrentChain(storage)).toBe(false);
    writeW1(storage, { chain: W1_CHAIN, flags: ['kick'] });
    expect(onCurrentChain(storage)).toBe(true);
    expect(stored(storage.data)).toEqual({ v: 1, chain: 3, flags: ['kick'] });
    expect(onCurrentChain(null)).toBe(false);
    expect(writeW1(null, { chain: 2, flags: [] })).toBe(false);
  });
});

describe('the flags', () => {
  it('sets a flag once and keeps the chain it found', () => {
    const storage = memory({ [W1_KEY]: JSON.stringify({ v: 1, chain: 2, flags: [] }) });
    const flags = createW1Flags(storage);
    expect(flags.list()).toEqual([]);
    expect(flags.has('kick')).toBe(false);
    expect(flags.set('kick')).toBe(true);
    expect(flags.set('kick')).toBe(false);
    expect(flags.set('slip')).toBe(true);
    expect(flags.has('kick')).toBe(true);
    expect(flags.list()).toEqual(['kick', 'slip']);
    expect(stored(storage.data)).toEqual({ v: 1, chain: 2, flags: ['kick', 'slip'] });
    // A reload reads them back.
    expect(createW1Flags(storage).list()).toEqual(['kick', 'slip']);
  });

  it('merges with a second tab on every write, so neither tab drops the other flags', () => {
    const storage = memory();
    const one = createW1Flags(storage);
    const two = createW1Flags(storage);
    one.set('kick');
    two.set('slip');
    expect(readW1(storage).flags).toEqual(['kick', 'slip']);
    expect(two.list()).toEqual(['kick', 'slip']);
    one.set('photo');
    expect(readW1(storage).flags).toEqual(['kick', 'slip', 'photo']);
    expect(one.has('slip')).toBe(true);
  });

  it('clears one flag for debug, and resets them all for a new game', () => {
    const storage = memory({ [W1_KEY]: JSON.stringify({ v: 1, chain: 2, flags: ['kick'] }) });
    const flags = createW1Flags(storage);
    flags.set('slip');
    flags.clear('kick');
    expect(flags.list()).toEqual(['slip']);
    expect(readW1(storage)).toEqual({ chain: 2, flags: ['slip'] });
    flags.reset();
    expect(flags.list()).toEqual([]);
    expect(readW1(storage)).toEqual({ chain: 2, flags: [] });
  });

  it('lives in memory where the browser keeps nothing', () => {
    const blocked = {
      getItem: (): string | null => {
        throw new Error('blocked');
      },
      setItem: (): void => {
        throw new Error('blocked');
      },
    };
    for (const storage of [null, blocked]) {
      const flags = createW1Flags(storage);
      expect(flags.set('coffee')).toBe(true);
      expect(flags.has('coffee')).toBe(true);
      expect(flags.set('coffee')).toBe(false);
      flags.reset();
      expect(flags.list()).toEqual([]);
    }
  });
});
