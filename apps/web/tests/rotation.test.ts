/**
 * WEB5 FM's running order (src/audio/rotation.ts): the theme opens every ride and comes back
 * after every fourth pick, a seeded shuffle bag plays each track of the week's playlist once
 * before repeats (at night only the night tracks), a pair plays as one pick, never one track
 * twice in a row, and the bag's position lives in the music storage. Held tracks never come up.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROTATION } from '../src/audio/radio.data';
import {
  createRotation,
  draw,
  nextSeed,
  playlist,
  putBack,
  type RadioTime,
  type Rotation,
  type RotationTrack,
  readRotation,
  shuffleBag,
  validRotation,
} from '../src/audio/rotation';
import { SOUNDTRACK } from '../src/audio/soundtrack.data';
import type { MusicStorage } from '../src/audio/theme';
import { MUSIC_KEYS, THEME } from '../src/audio/theme.data';

/** The bag holds every on-air track but the theme, which opens rides and comes back. */
const IDS = SOUNDTRACK.map((track) => track.id).filter((id) => id !== THEME.id);
const HELD = (
  JSON.parse(readFileSync(join(__dirname, '../../../tools/assets/music.json'), 'utf8')) as {
    asset: string;
    on_air: boolean;
  }[]
)
  .filter((entry) => !entry.on_air)
  .map((entry) => entry.asset);
const W1_DAY: RadioTime = { week: 1, night: false };
const W1_NIGHT: RadioTime = { week: 1, night: true };
const W6_DAY: RadioTime = { week: 6, night: false };
/** The radio plan of 2026-12-10 (SOUNDTRACK-LORE.md §5.2): week 1 by day, the theme included. */
const W1_DAY_SET = [
  'webfivefourthreetwoone',
  'neo-morality',
  'hootcoiner',
  'architects-of-tomorrow',
  'stacks-or-shackles',
  'its-the-only-way-through',
  'smri',
  'max-says-build',
  'chaos-reigns',
  'the-path',
  'proof-of-fear',
];
const W1_NIGHT_SET = [
  'webfivefourthreetwoone',
  'neo-morality',
  'smri',
  'the-path',
  'proof-of-fear',
];

function memory(values: Record<string, string> = {}): {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  values: Record<string, string>;
} {
  return {
    values,
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value;
    },
  };
}

/** A rotation over the soundtrack with the station's rules. */
function station(
  seed: number,
  storage: MusicStorage | null = memory(),
  tracks: readonly RotationTrack[] = SOUNDTRACK,
): Rotation {
  return createRotation(tracks, THEME.id, ROTATION, storage, seed);
}

/** The next n tracks of a rotation at this time. */
function play(rotation: Rotation, n: number, time: RadioTime = W1_DAY): string[] {
  return Array.from({ length: n }, () => rotation.next(time));
}

/** The runs of tracks between two plays of the theme. */
function between(plays: readonly string[]): string[][] {
  const runs: string[][] = [[]];
  for (const id of plays) {
    if (id === THEME.id) runs.push([]);
    else runs[runs.length - 1].push(id);
  }
  return runs;
}

describe('playlists', () => {
  it('play the 11 tracks of week 1 by day and its 5 night tracks at night', () => {
    expect([...playlist(SOUNDTRACK, W1_DAY)].sort()).toEqual([...W1_DAY_SET].sort());
    expect([...playlist(SOUNDTRACK, W1_NIGHT)].sort()).toEqual([...W1_NIGHT_SET].sort());
  });

  it('follow the plan in every week, the theme always in, never a held track', () => {
    const count = (night: boolean): number[] =>
      [1, 2, 3, 4, 5, 6].map((week) => playlist(SOUNDTRACK, { week, night }).length);
    expect(count(false)).toEqual([11, 11, 9, 12, 8, 17]);
    expect(count(true)).toEqual([5, 7, 5, 7, 6, 9]);
    for (const week of [1, 2, 3, 4, 5, 6]) {
      for (const night of [false, true]) {
        const ids = playlist(SOUNDTRACK, { week, night });
        expect(ids).toContain(THEME.id);
        for (const id of HELD) expect(ids).not.toContain(id);
      }
    }
  });
});

describe('shuffle bag', () => {
  it('is a seeded permutation of the tracks', () => {
    const bag = shuffleBag(IDS, 7);
    expect([...bag].sort()).toEqual([...IDS].sort());
    expect(shuffleBag(IDS, 7)).toEqual(bag);
    expect(shuffleBag(IDS, 8)).not.toEqual(bag);
  });

  it('never starts a new bag with the track just played', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const state = { bag: shuffleBag(IDS, seed), next: IDS.length, seed };
      const first = shuffleBag(IDS, nextSeed(seed))[0];
      const step = draw(state, IDS, first);
      expect(step?.id).not.toBe(first);
      expect(step?.state.next).toBe(1);
      expect(step?.state.seed).toBe(nextSeed(seed));
    }
  });

  it('passes over tracks that may not play now; they keep their order for later', () => {
    const state = { bag: ['a', 'b', 'c', 'd'], next: 0, seed: 1 };
    const step = draw(state, ['a', 'b', 'c', 'd'], 'x', (id) => id === 'c');
    expect(step).toEqual({ id: 'c', state: { bag: ['c', 'b', 'a', 'd'], next: 1, seed: 1 } });
    expect(draw(state, ['a', 'b', 'c', 'd'], 'c', (id) => id === 'c')).toBeNull();
  });
});

describe('rotation', () => {
  it('opens with the theme, then plays each track of the week once before any repeats', () => {
    const rotation = station(42);
    expect(rotation.current).toBe(THEME.id);
    const plays = play(rotation, 60).filter((id) => id !== THEME.id);
    const week = W1_DAY_SET.filter((id) => id !== THEME.id);
    expect(new Set(plays.slice(0, week.length))).toEqual(new Set(week));
    expect(new Set(plays.slice(week.length, week.length * 2))).toEqual(new Set(week));
    for (const id of plays) expect(W1_DAY_SET).toContain(id);
  });

  it('brings the theme back after every fourth pick', () => {
    for (const seed of [1, 2, 3, 99, 2026]) {
      const rotation = station(seed);
      const plays = play(rotation, 50);
      const runs = between(plays);
      // Every run between two themes holds four picks (no pair is on air).
      for (const run of runs.slice(0, -1)) expect(run).toHaveLength(ROTATION.themeAfter);
      expect(plays[ROTATION.themeAfter]).toBe(THEME.id);
      expect(rotation.picks).toBe(runs.at(-1)?.length);
    }
  });

  it('opens every ride with the theme and counts the four picks again from there', () => {
    const rotation = station(5);
    play(rotation, 3);
    rotation.open();
    expect(rotation.current).toBe(THEME.id);
    expect(rotation.picks).toBe(0);
    const plays = play(rotation, ROTATION.themeAfter + 1);
    expect(plays.slice(0, -1)).not.toContain(THEME.id);
    expect(plays.at(-1)).toBe(THEME.id);
  });

  it('never plays the same track twice in a row, across seeds, weeks, day and night', () => {
    for (const seed of [1, 2, 3, 99, 2026]) {
      const rotation = station(seed);
      let last = rotation.current;
      for (const week of [1, 2, 3, 4, 5, 6]) {
        for (const night of [false, true, false]) {
          for (const id of play(rotation, 30, { week, night })) {
            expect(id).not.toBe(last);
            last = id;
          }
        }
      }
    }
  });

  it('plays only night tracks at night, and the day set again in the morning', () => {
    const rotation = station(17);
    const day = play(rotation, 7, W1_DAY);
    const night = play(rotation, 40, W1_NIGHT);
    const morning = play(rotation, 20, W1_DAY);
    for (const id of [...day, ...morning]) expect(W1_DAY_SET).toContain(id);
    for (const id of night) expect(W1_NIGHT_SET).toContain(id);
    // All four night tracks besides the theme come up at night.
    expect(new Set(night)).toEqual(new Set(W1_NIGHT_SET));
  });

  it('never plays a held track', () => {
    expect(HELD.length).toBe(11);
    expect(HELD).toContain('caveat-emptor');
    const rotation = station(11);
    const played = new Set([rotation.current, ...play(rotation, IDS.length * 6, W6_DAY)]);
    for (const id of HELD) expect(played.has(id)).toBe(false);
    expect([...played].sort()).toEqual(SOUNDTRACK.map((track) => track.id).sort());
  });

  it('plays a pair as one pick: 110 straight after Stacks or Shackles, never alone', () => {
    // A fake 110 on air: the pair is data in ROTATION and sleeps while the real 110 is held.
    expect(ROTATION.pairs).toContainEqual({ first: 'stacks-or-shackles', then: '110' });
    expect(SOUNDTRACK.some((track) => track.id === '110')).toBe(false);
    const fake: RotationTrack = { id: '110', weeks: [1, 2, 6], night: false };
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const rotation = station(seed, memory(), [...SOUNDTRACK, fake]);
      const plays = play(rotation, 120);
      let pairs = 0;
      for (const [i, id] of plays.entries()) {
        if (id === 'stacks-or-shackles') {
          expect(plays[i + 1] ?? '110').toBe('110');
          pairs += 1;
        }
        if (id === '110') expect(plays[i - 1]).toBe('stacks-or-shackles');
      }
      expect(pairs).toBeGreaterThan(0);
      // The pair counts as one pick: a run between two themes holds four picks.
      for (const run of between(plays).slice(1, -1)) {
        const picks = run.filter((id) => id !== '110');
        expect(picks).toHaveLength(ROTATION.themeAfter);
      }
      // The fake 110 is not in week 4's playlist: the pair sleeps, Stacks or Shackles plays alone.
      const week4 = play(rotation, 60, { week: 4, night: false });
      expect(week4).not.toContain('110');
      expect(week4).toContain('stacks-or-shackles');
    }
  });

  it('never plays 110 alone after its first failed, nor twice in one bag', () => {
    // The radio puts a track that could not play (no stream, no copy) back into the bag and
    // draws again. Here the first Stacks or Shackles of every bag fails.
    const fake: RotationTrack = { id: '110', weeks: [1, 2, 6], night: false };
    let pairs = 0;
    for (let seed = 1; seed <= 40; seed += 1) {
      const rotation = station(seed, memory(), [...SOUNDTRACK, fake]);
      const played: { id: string; bag: number }[] = [];
      const failed = new Set<number>();
      for (let i = 0; i < 160; i += 1) {
        const id = rotation.next(W1_DAY);
        const bag = rotation.state().seed;
        if (id === 'stacks-or-shackles' && !failed.has(bag)) {
          failed.add(bag);
          rotation.putBack(id);
          continue;
        }
        played.push({ id, bag });
      }
      for (const [i, { id, bag }] of played.entries()) {
        if (id === '110') {
          expect(played[i - 1]?.id, `seed ${seed}`).toBe('stacks-or-shackles');
          pairs += 1;
        }
        if (id === THEME.id) continue;
        const again = played.filter((item) => item.id === id && item.bag === bag);
        expect(again, `seed ${seed}: ${id}`).toHaveLength(1);
      }
    }
    // The pair still plays: its first gets through later in the bag.
    expect(pairs).toBeGreaterThan(20);
  });

  it('never brings a second twice in one bag after it played while its first slept', () => {
    // A night 110: at night Stacks or Shackles is out of the playlist, the pair sleeps and 110
    // may play on its own; by day the pair wakes, and 110 must not follow its first again.
    const fake: RotationTrack = { id: '110', weeks: [1, 2, 6], night: true };
    for (let seed = 1; seed <= 40; seed += 1) {
      const rotation = station(seed, memory(), [...SOUNDTRACK, fake]);
      const played: { id: string; bag: number }[] = [];
      for (let i = 0; i < 160; i += 1) {
        const id = rotation.next(i % 20 < 8 ? W1_NIGHT : W1_DAY);
        played.push({ id, bag: rotation.state().seed });
      }
      for (const { id, bag } of played) {
        if (id === THEME.id) continue;
        const again = played.filter((item) => item.id === id && item.bag === bag);
        expect(again, `seed ${seed}: ${id}`).toHaveLength(1);
      }
    }
  });

  it('lets the pair sleep while 110 is held: Stacks or Shackles plays on its own', () => {
    const plays = play(station(3), 80);
    expect(plays).toContain('stacks-or-shackles');
    expect(plays).not.toContain('110');
  });

  it('remembers the bag and its position for the next session', () => {
    const storage = memory();
    const rotation = station(5, storage);
    play(rotation, 4);
    const stored = readRotation(storage, IDS);
    expect(stored).toEqual(rotation.state());
    const ahead = station(999, memory({ ...storage.values }));
    const again = station(999, storage);
    // The theme opens again; the bag goes on where it stopped, whatever the new seed.
    expect(again.current).toBe(THEME.id);
    expect(play(again, 6)).toEqual(play(ahead, 6));
    expect(again.state().seed).toBe(5);
  });

  it('puts a track that could not play back at the end of the bag, and stores it', () => {
    const storage = memory();
    const rotation = station(5, storage);
    const dead = play(rotation, 2, W6_DAY)[1];
    const before = rotation.state();
    rotation.putBack(dead);
    const after = rotation.state();
    expect(after.next).toBe(before.next - 1);
    expect(after.bag.at(-1)).toBe(dead);
    expect(after.bag.filter((id) => id !== dead)).toEqual(before.bag.filter((id) => id !== dead));
    expect(readRotation(storage, IDS)).toEqual(after);
    // In week 6 every track may play: the track after it comes next.
    expect(rotation.next(W6_DAY)).toBe(before.bag[before.next]);
  });

  it('puts back only the track just drawn, and never the last one of a bag', () => {
    const state = { bag: ['a', 'b', 'c'], next: 2, seed: 1 };
    expect(putBack(state, 'b')).toEqual({ bag: ['a', 'c', 'b'], next: 1, seed: 1 });
    expect(putBack(state, 'a')).toBe(state);
    const fresh = { ...state, next: 0 };
    expect(putBack(fresh, 'a')).toBe(fresh);
    const last = { ...state, next: 3 };
    expect(putBack(last, 'c')).toBe(last);
  });

  it('starts a new bag when the stored one is broken, for other tracks or with the theme', () => {
    const broken = memory({ [MUSIC_KEYS.rotation]: '{not json' });
    expect(readRotation(broken, IDS)).toBeNull();
    const withHeld = memory({
      [MUSIC_KEYS.rotation]: JSON.stringify({ bag: [...IDS.slice(1), HELD[0]], next: 0, seed: 1 }),
    });
    expect(readRotation(withHeld, IDS)).toBeNull();
    const rotation = station(3, withHeld);
    expect(rotation.state().bag).not.toContain(HELD[0]);
    // A bag stored before the theme left it (the station of 2026-12-09) is shuffled anew.
    const old = { bag: [THEME.id, ...IDS], next: 1, seed: 1 };
    expect(readRotation(memory({ [MUSIC_KEYS.rotation]: JSON.stringify(old) }), IDS)).toBeNull();
    expect(validRotation({ bag: IDS, next: IDS.length + 1, seed: 1 }, IDS)).toBe(false);
    expect(validRotation({ bag: IDS, next: 0, seed: -1 }, IDS)).toBe(false);
  });

  it('works without storage, with only the theme, and with one other track', () => {
    expect(play(station(1, null), 3)).toHaveLength(3);
    const theme = SOUNDTRACK.filter((track) => track.id === THEME.id);
    const lonely = station(1, memory(), theme);
    expect(play(lonely, 3)).toEqual([THEME.id, THEME.id, THEME.id]);
    const two = station(1, memory(), [...theme, SOUNDTRACK[5]]);
    expect(play(two, 4)).toEqual([SOUNDTRACK[5].id, THEME.id, SOUNDTRACK[5].id, THEME.id]);
  });
});
