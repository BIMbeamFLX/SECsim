import { readFileSync } from 'node:fs';
import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { CATCH_LINES, DAY_CARD, SLEEP_TIMING, WAKE } from '../src/flat/lines.data';
import { dayCardLines, paidList, timesWord } from '../src/flat/logic';
import { createDinnerTable } from '../src/flat/table';
import { BEATS, OBJECTIVES } from '../src/objectives/data';
import { createWalletState, dayTally, pay, swap } from '../src/wallet/logic';

/** Words the first two days never say: terms wait for week 1, and Bitcoin is never "crypto". */
const BANNED = /\b(crypto|blockchain|timechain|npub|nsec|seed|private key|self-custody)\b/i;
const EVENING = ['at-door', 'move-in', 'dinner', 'sleep'];

describe('the day card', () => {
  it('counts Sunday: one card use, the bank cut, nothing in sats yet', () => {
    const sunday = swap(createWalletState(), 100, 'sunday', 'kiosk').state;
    const card = dayCardLines('sunday', dayTally(sunday, 'sunday'));
    expect(card).toEqual({
      title: 'Sunday',
      rows: ['Paid by card: once', "The bank's cut: € 2.96", 'Paid in sats: nothing yet'],
    });
  });

  it('counts Monday in sats; the bank cut never grows', () => {
    let state = swap(createWalletState(), 100, 'sunday', 'kiosk').state;
    for (const [what, sats] of [['taxi', 5000], ['e-scooter', 500], ['poncha', 3000],
      ['taxi', 5000]] as const) {
      state = pay(state, what, sats, 'monday').state;
    }
    expect(state.sats).toBe(86_496);
    const card = dayCardLines('monday', dayTally(state, 'monday'));
    expect(card.title).toBe('Monday');
    expect(card.rows).toEqual([
      'Paid by card: never',
      "The bank's cut: € 2.96",
      'Paid in sats: taxi ×2, e-scooter, poncha',
    ]);
  });

  it('says how often in words', () => {
    expect([0, 1, 2, 5].map(timesWord)).toEqual(['never', 'once', 'twice', '5 times']);
    expect(paidList([])).toBe(DAY_CARD.nothing);
    expect(paidList(['bica', 'bica', 'bica'])).toBe('bica ×3');
  });
});

describe('Sunday evening texts', () => {
  const texts = [
    CATCH_LINES.how,
    CATCH_LINES.keys,
    WAKE.line,
    ...Object.values(DAY_CARD).flatMap((value) =>
      typeof value === 'string' ? [value] : Object.values(value),
    ),
    ...BEATS.filter((beat) => EVENING.includes(beat.id)).flatMap((beat) =>
      beat.steps.flatMap((step) => (step.text === undefined ? [] : [step.text])),
    ),
    ...OBJECTIVES.filter((def) => def.day === 'sunday').flatMap((def) => [
      def.text,
      ...(def.usePrompt ? [def.usePrompt] : []),
    ]),
  ];

  it('keeps every line short and free of week 1 terms', () => {
    expect(texts.length).toBeGreaterThan(15);
    for (const text of texts) {
      expect(text.length, text).toBeLessThanOrEqual(100);
      expect(text, text).not.toMatch(BANNED);
    }
  });

  it('has the flatmates of the Old Town flat speak, and never Gigi', () => {
    const speakers = new Set(
      BEATS.filter((beat) => EVENING.includes(beat.id)).flatMap((beat) =>
        beat.steps.flatMap((step) => (step.speaker ? [step.speaker] : [])),
      ),
    );
    expect([...speakers].sort()).toEqual(['BRAINORB', 'FRANCHOVY', 'LGTM']);
  });

  it('wakes on Monday morning after a short card, in time for the kick-off at nine', () => {
    expect(WAKE.hours).toBeCloseTo(8.5);
    expect(WAKE.day).toBe('monday');
    const sleep = BEATS.find((beat) => beat.id === 'sleep');
    expect(sleep?.steps.map((step) => step.action)).toEqual(['sleep', 'wake']);
    // The wake step comes after the day card has been read.
    expect(sleep?.steps.at(-1)?.atS).toBeGreaterThan(SLEEP_TIMING.fadeS + SLEEP_TIMING.dayCardS);
  });

  it('gives every objective a day until Monday is under way', () => {
    const order = OBJECTIVES.map((def) => def.id);
    expect(order.indexOf('sleep-mon')).toBeGreaterThan(order.indexOf('sleep'));
    for (const def of OBJECTIVES.slice(0, order.indexOf('sleep-mon') + 1)) {
      expect(def.day, def.id).toMatch(/^(sunday|monday)$/);
    }
    expect(OBJECTIVES.find((def) => def.id === 'sleep')?.useM).toBeGreaterThan(1);
  });
});

describe('the dinner table', () => {
  it('stands about table height and frees what it built', () => {
    const table = createDinnerTable();
    let top = 0;
    let meshes = 0;
    table.object.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      meshes += 1;
      child.geometry.computeBoundingBox();
      top = Math.max(top, child.geometry.boundingBox!.max.y);
      expect(child.castShadow && child.receiveShadow).toBe(true);
    });
    expect(meshes).toBe(3);
    expect(top).toBeCloseTo(0.93);
    table.dispose();
  });
});

describe('flat hooks in game.ts', () => {
  it('marks every flat hook', () => {
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf-8');
    const lines = game.split('\n').filter((line) => /\bflat\.(update|act|active|debug|dispose)/
      .test(line));
    expect(lines.length).toBeGreaterThanOrEqual(5);
    for (const line of lines) expect(line, line).toContain('// flat hook');
  });
});
