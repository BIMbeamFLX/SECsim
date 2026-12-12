import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { DAYS } from '../src/calendar/days';
import { LINE_AT, NIGHTS, PONCHA } from '../src/flat/evening';
import { createPoncha } from '../src/flat/poncha';
import { OBJECTIVES } from '../src/objectives/data';

describe('Old Town kitchen', () => {
  it('puts one short round before every sleep and the Friday messages', () => {
    const nights = OBJECTIVES.filter(o => o.verb === 'sleep' || o.id === 'bedside-notes');
    expect(nights.map(o => [o.id, o.day])).toEqual([...NIGHTS]);
    expect([...NIGHTS.values()]).toEqual(DAYS);
    expect(LINE_AT.at(-1)!).toBeLessThan(12);
    expect(new Set(DAYS.map(day => PONCHA[day][4])).size).toBe(DAYS.length);
    for (const day of DAYS) {
      expect(PONCHA[day]).toHaveLength(LINE_AT.length + 1);
      expect(PONCHA[day].every(line => line.length < 85)).toBe(true);
    }
  });

  const targets = [[-1], [1], [0], [-1, 1], [1, -1], [-1, 1, 0]];
  for (const [i, day] of DAYS.entries()) {
    it(day + ' lands on the intended glass or whisk even after skipping ahead', () => {
      const table = new Group();
      const round = createPoncha(table, day);
      const lime = table.getObjectByName('poncha-lime')!;
      const start = lime.position.clone();
      expect(round.hits).toHaveLength(targets[i].length);
      round.hits.forEach((time, j) => {
        round.step(time);
        expect(lime.position.x).toBeCloseTo(targets[i][j] * .4);
        expect(lime.position.y).toBeCloseTo(targets[i][j] ? .946 : 1.307);
      });
      round.step(LINE_AT[3]);
      expect(lime.position.x).toBeCloseTo(targets[i].at(-1)! * .4);
      expect(table.getObjectByName('poncha-splash')!.visible).toBe(false);
      round.step(-1);
      expect(lime.position.toArray()).toEqual(start.toArray());
      round.dispose();
      expect(table.children).toHaveLength(0);
    });
  }
});
