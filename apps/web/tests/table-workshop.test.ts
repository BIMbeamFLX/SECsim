import { describe, expect, it } from 'vitest';
import { keepTable, SLOTS, tableLink, tableSlot } from '../src/table/model';
import { createW1Flags } from '../src/week1/flags';
import { endCardRows } from '../src/week1/friday/endcard';
import { emptySave, parseLockinSave } from '../src/lockin';

describe('Legacy table saves', () => {
  it.each(SLOTS)('keeps a %s save without changing Friday’s coffee receipt', (slot) => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
    };
    const flags = createW1Flags(storage);
    flags.set('coffee-box');
    keepTable(flags, slot);
    keepTable(flags, 'right');
    const loaded = createW1Flags(storage);
    expect(loaded.list()).toEqual(['coffee-box', 'table-' + slot]);
    expect(tableSlot(loaded)).toBe(slot);
    expect(endCardRows(null, loaded).at(-1)).toContain('Proof of Coffee');
    loaded.reset();
    expect(tableSlot(createW1Flags(storage))).toBeUndefined();
    expect(endCardRows(null, loaded).at(-1)).toContain('Proof of Coffee');
  });

  it('preserves a coffee show count without a tape choice', () => {
    const save = { ...emptySave(), shows: 1 };
    expect(parseLockinSave(JSON.stringify(save)).shows).toBe(1);
  });

  it('keeps the deployment prefix and drops debug state and credentials', () => {
    expect(tableLink('https://host:password@example.org/w1/?step=lock-in#debug', 'right'))
      .toBe('https://example.org/w1/table/right.html?theme=local');
  });
});
