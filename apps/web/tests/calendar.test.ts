/** The week 1 calendar (src/calendar): day ids, the mornings, the weekday chip and the cut. */
import { describe, expect, it } from 'vitest';
import { chipDay, chipWithDay } from '../src/calendar/chip';
import { createDayCut, CUT, cutFrame } from '../src/calendar/cut';
import {
  DAY_NAME,
  DAY_SHORT,
  DAYS,
  EVENING,
  hoursOf,
  isDay,
  wakeAfter,
  WAKES,
} from '../src/calendar/days';

describe('the days of week 1', () => {
  it('run from Sunday to Friday with a name and a short name each', () => {
    expect(DAYS).toEqual(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday']);
    expect(DAYS.map((day) => DAY_SHORT[day])).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    for (const day of DAYS) expect(DAY_SHORT[day]).toBe(DAY_NAME[day].slice(0, 3));
    expect(isDay('monday')).toBe(true);
    expect(isDay('saturday')).toBe(false);
    expect(isDay('')).toBe(false);
    expect(isDay(undefined)).toBe(false);
  });

  it('reads clock times as sky hours', () => {
    expect(hoursOf('08:30')).toBe(8.5);
    expect(hoursOf('6:00')).toBe(6);
    expect(hoursOf('19:10')).toBeCloseTo(19 + 10 / 60);
    for (const junk of ['', '8.5', '24:00', '12:60', 'noon']) {
      expect(Number.isNaN(hoursOf(junk)), junk).toBe(true);
    }
  });

  it('chains the mornings: each night wakes on the next day, Friday has none', () => {
    const nights = DAYS.slice(0, -1) as (keyof typeof WAKES)[];
    expect(Object.keys(WAKES)).toEqual(nights);
    nights.forEach((night, index) => {
      const morning = WAKES[night];
      expect(morning.day).toBe(DAYS[index + 1]);
      expect(morning.hours).toBeCloseTo(hoursOf(morning.clock));
      expect(morning.line.length).toBeGreaterThan(0);
      expect(morning.line.length).toBeLessThanOrEqual(100);
      expect(morning.line).not.toMatch(/blockchain|crypto|rudi|submarine|balloon/i);
      expect(wakeAfter(night)).toBe(morning);
    });
    expect(WAKES.sunday).toMatchObject({ day: 'monday', clock: '08:30', hours: 8.5 });
    expect(WAKES.tuesday).toMatchObject({ day: 'wednesday', clock: '06:00', hours: 6 });
    expect(wakeAfter('friday')).toBeNull();
    expect(wakeAfter('')).toBeNull();
  });

  it('cuts a heist day to the evening', () => {
    expect(EVENING.hours).toBe(19.5);
    expect(EVENING.caption('tuesday')).toBe('Tuesday · workshops till seven');
  });
});

describe('the weekday on the HUD chip', () => {
  it('leads the chip in week 1 only', () => {
    expect(chipWithDay('Go to the cowork', 'monday', 0)).toBe('Mon · Go to the cowork');
    expect(chipWithDay('Lock-in: your demo', 'friday', 0)).toBe('Fri · Lock-in: your demo');
    expect(chipWithDay('Go to the cowork', 'monday', 1)).toBe('Go to the cowork');
    expect(chipWithDay('Free time', '', 0)).toBe('Free time');
    expect(chipWithDay('Free time', 'someday', 0)).toBe('Free time');
  });

  it('names the day of the step the chip names: the next one while a beat plays', () => {
    const days: Readonly<Record<string, string>> = { 'market-coffee': 'tuesday' };
    const dayOf = (id: string): string | undefined => days[id];
    // Monday's night card plays; the chip already names Tuesday's coffee.
    const night = { phase: 'beat', next: 'market-coffee', day: 'monday' };
    expect(chipDay(night, dayOf)).toBe('tuesday');
    expect(chipWithDay('Market Hall', chipDay(night, dayOf), 0)).toBe('Tue · Market Hall');
    // No beat, no next step, or a next step without a day: the running step's day.
    expect(chipDay({ phase: 'active', next: 'market-coffee', day: 'monday' }, dayOf)).toBe(
      'monday',
    );
    expect(chipDay({ phase: 'beat', next: null, day: 'friday' }, dayOf)).toBe('friday');
    expect(chipDay({ phase: 'beat', next: 'free', day: 'friday' }, dayOf)).toBe('friday');
  });
});

describe('the day cut', () => {
  it('fades out, holds the caption, fades in', () => {
    expect(cutFrame(0)).toEqual({ phase: 'out', black: 0, caption: false });
    expect(cutFrame(CUT.fadeS / 2)?.black).toBeCloseTo(0.5);
    expect(cutFrame(CUT.fadeS + 0.1)).toEqual({ phase: 'hold', black: 1, caption: true });
    expect(cutFrame(CUT.fadeS + CUT.holdS + CUT.fadeS / 2)?.black).toBeCloseTo(0.5);
    expect(cutFrame(2 * CUT.fadeS + CUT.holdS)).toBeNull();
    expect(cutFrame(CUT.fadeS + 2.5, 3)?.phase).toBe('hold');
  });

  it('sets the clock and the place once, in the black, and resolves when clear', async () => {
    const log: string[] = [];
    let black = 0;
    let caption: string | null = null;
    const cut = createDayCut({
      screen: {
        setBlack: (value) => {
          black = value;
        },
        setCaption: (title) => {
          caption = title;
        },
      },
      setTime: (hours) => log.push(`time ${hours}`),
      placePlayer: (x, z, yaw) => log.push(`place ${x} ${z} ${yaw}`),
    });
    expect(cut.update(0.1, false)).toBe(false);
    let resolved = false;
    void cut
      .run({ caption: 'Tuesday · workshops till seven', hours: 19.5, x: 1, z: 2, yaw: 0 })
      .then(() => {
        resolved = true;
      });
    expect(cut.active).toBe(true);
    expect(cut.update(0.2, false)).toBe(true);
    expect(log).toEqual([]);
    expect(black).toBeGreaterThan(0);
    cut.update(0.4, false);
    expect(black).toBe(1);
    expect(caption).toBe('Tuesday · workshops till seven');
    expect(log).toEqual(['time 19.5', 'place 1 2 0']);
    for (let t = 0; t < 3; t += 0.1) cut.update(0.1, false);
    expect(cut.active).toBe(false);
    expect(black).toBe(0);
    expect(caption).toBeNull();
    expect(log).toHaveLength(2);
    await Promise.resolve();
    expect(resolved).toBe(true);
  });

  it('ends at once on Space, still setting the clock and the place', () => {
    const log: string[] = [];
    const cut = createDayCut({
      screen: { setBlack: () => {}, setCaption: () => {} },
      setTime: (hours) => log.push(`time ${hours}`),
      placePlayer: () => log.push('place'),
    });
    void cut.run({ caption: '16:30 · Lido', hours: 16.5, x: 0, z: 0, yaw: 0 });
    cut.update(0.1, false);
    expect(cut.update(0.1, true)).toBe(true);
    expect(cut.active).toBe(false);
    expect(log).toEqual(['time 16.5', 'place']);
  });

  it('ignores a Space from before its first frame: the press that skipped the beat', () => {
    const blacks: number[] = [];
    const cut = createDayCut({
      screen: { setBlack: (value) => blacks.push(value), setCaption: () => {} },
      setTime: () => {},
      placePlayer: () => {},
    });
    void cut.run({ caption: 'Tuesday · workshops till seven', hours: 19.5, x: 0, z: 0, yaw: 0 });
    expect(cut.skippable).toBe(false);
    expect(cut.update(0.1, true)).toBe(true);
    expect(cut.active).toBe(true);
    expect(blacks.at(-1)).toBeGreaterThan(0);
    expect(cut.skippable).toBe(true);
    // A new cut starts unskippable again.
    void cut.run({ caption: '16:30 · Lido', hours: 16.5, x: 0, z: 0, yaw: 0 });
    expect(cut.skippable).toBe(false);
    cut.update(0.1, false);
    expect(cut.update(0.1, true)).toBe(true);
    expect(cut.active).toBe(false);
    expect(cut.skippable).toBe(false);
  });
});
