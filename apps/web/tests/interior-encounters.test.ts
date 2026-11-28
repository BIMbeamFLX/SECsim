import { describe, expect, it } from 'vitest';
import { NOTICES, checkNotice, createCourier } from '../src/interiors/courier';

describe('indoor encounters', () => {
  it('checks both the signer and the unchanged wording of the paper', () => {
    expect(NOTICES.map(checkNotice)).toEqual([
      expect.stringContaining('matches these words'),
      expect.stringContaining('BrainOrb'), expect.stringContaining('Copied seal'),
    ]);
  });
  it('remembers the satchel across reloads and permits a second trip after a forgery', () => {
    const items = new Map<string, string>();
    const storage = { getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => {items.set(k, v);} };
    const hatch = createCourier(storage);
    expect(hatch.receive()).toContain('empty');
    hatch.collect('cancellation');
    expect(createCourier(storage).receive()).toContain('Wrong seal');
    expect(createCourier(storage).state()).toBe('empty');
    createCourier(storage).collect('invitation');
    expect(createCourier(storage).receive()).toContain('matches');
    expect(createCourier(storage).collect('cancellation')).toContain('already');
  });
});
