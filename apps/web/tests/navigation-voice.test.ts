import { describe, expect, it } from 'vitest';
import {
  ARRIVE,
  BANTER,
  CALLS,
  COMBO_CALLS,
  MISSED,
  QUOTES,
  RECALC,
  SPEAKERS,
  VOICE,
  WRONG_WAY,
} from '../src/navigation/lines.data';
import type { Manoeuvre } from '../src/navigation/route';
import {
  banterStage,
  callLine,
  collectLandmarks,
  createBanterClock,
  createBanterDeck,
  createLineMemory,
  createVoiceQueue,
  eventLine,
  fillLine,
  landmarkAt,
  pickLine,
  spokenDistance,
} from '../src/navigation/voice';
import { createRng } from '../src/util/random';

const rng = (seed: string): (() => number) => {
  const r = createRng(seed);
  return () => r.next();
};

const turn = (kind: Manoeuvre['kind'], street?: string): Manoeuvre => ({
  kind, s: 100, x: 0, z: 0, angleDeg: kind.includes('left') ? -90 : 90, ...(street ? { street } : {}),
});

describe('line data', () => {
  const all = [...CALLS, ...COMBO_CALLS, ...MISSED, ...WRONG_WAY, ...RECALC, ...ARRIVE];

  it('has unique ids in every pool and the banter', () => {
    const ids = all.map((line) => line.id);
    expect(new Set(ids).size).toBe(ids.length);
    const banter = BANTER.map((item) => item.id);
    expect(new Set(banter).size).toBe(banter.length);
  });

  it('holds at least 25 first-ride exchanges, Gigi first and the builder second', () => {
    expect(BANTER.filter((item) => item.stage === 0).length).toBeGreaterThanOrEqual(25);
    for (const stage of [1, 2] as const) {
      expect(BANTER.filter((item) => item.stage === stage).length).toBeGreaterThanOrEqual(6);
    }
    for (const item of BANTER) {
      expect(item.gigi.length).toBeGreaterThan(8);
      expect(item.builder.length).toBeGreaterThan(8);
      // Short enough for the subtitle box at speed.
      expect(item.gigi.length).toBeLessThanOrEqual(100);
      expect(item.builder.length).toBeLessThanOrEqual(105);
    }
  });

  it('uses at most four short quotes of Gigi, each credited and actually used', () => {
    const ids = Object.keys(QUOTES);
    expect(ids.length).toBeLessThanOrEqual(4);
    for (const [id, quote] of Object.entries(QUOTES)) {
      expect(quote.text.split(/\s+/).length).toBeLessThan(15);
      expect(quote.url).toMatch(/^https:\/\/dergigi\.com\//);
      const users = [...BANTER, ...all].filter((line) => line.quote === id);
      expect(users.length).toBeGreaterThan(0);
      for (const line of users) {
        const text = 'gigi' in line ? line.gigi : line.text;
        expect(text.toLowerCase()).toContain(quote.text.toLowerCase());
      }
    }
  });

  it('never has Gigi say "crypto" or the b-word except to name the jar rule', () => {
    for (const item of BANTER) {
      expect(item.gigi.toLowerCase()).not.toMatch(/\bcrypto\b/);
      if (item.id !== 'jar') expect(item.gigi.toLowerCase()).not.toContain('blockchain');
    }
    for (const line of all) expect(line.text.toLowerCase()).not.toMatch(/blockchain|\bcrypto\b/);
  });

  it('names no real exchange or bank', () => {
    const text = [...BANTER.flatMap((item) => [item.gigi, item.builder]), ...all.map((l) => l.text)]
      .join(' ').toLowerCase();
    for (const name of ['coinbase', 'binance', 'kraken', 'santander', 'millennium', 'revolut']) {
      expect(text).not.toContain(name);
    }
  });
});

describe('line selection', () => {
  it('fills placeholders and refuses lines with a missing value', () => {
    expect(fillLine('{Turn} at {landmark}.', { Turn: 'Left', landmark: 'the church' }))
      .toBe('Left at the church.');
    expect(fillLine('{Turn} at {landmark}.', { Turn: 'Left' })).toBeNull();
  });

  it('never repeats a line twice in a row and uses fresh lines first', () => {
    const memory = createLineMemory();
    const random = rng('repeat');
    const seen: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      const pick = pickLine(RECALC, {}, memory, random);
      seen.push(pick!.line.id);
    }
    for (let i = 1; i < seen.length; i += 1) expect(seen[i]).not.toBe(seen[i - 1]);
    // The first round through the pool has no repeats at all.
    expect(new Set(seen.slice(0, RECALC.length)).size).toBe(RECALC.length);
  });

  it('calls a turn by its landmark first, then its street, then plainly', () => {
    const random = () => 0.9;
    const withLandmark = callLine(turn('left', 'Rua X'), 84, 'the market hall', undefined,
      createLineMemory(), random);
    expect(withLandmark).toContain('the market hall');
    expect(withLandmark).toMatch(/left/i);
    const withStreet = callLine(turn('right', 'Rua de Santa Maria'), 84, null, undefined,
      createLineMemory(), random);
    expect(withStreet).toContain('Rua de Santa Maria');
    const plain = callLine(turn('right'), 84, null, undefined, createLineMemory(), random);
    expect(plain).toMatch(/right/i);
    expect(plain).not.toMatch(/\{|\}/);
  });

  it('says two close turns as one', () => {
    const line = callLine(turn('left'), 80, null, turn('right'), createLineMemory(), rng('c'));
    expect(line).toMatch(/left/i);
    expect(line).toMatch(/right/i);
  });

  it('rounds the spoken distance to 10 m', () => {
    expect(spokenDistance(84)).toBe('80 m');
    expect(spokenDistance(3)).toBe('10 m');
  });

  it('arrives with the goal\'s own line first', () => {
    const flat = eventLine('arrive', { id: 'ride-to-flat', label: 'Your flat' }, createLineMemory(),
      rng('a'));
    expect(ARRIVE.filter((l) => l.goal === 'ride-to-flat').map((l) => l.text)).toContain(flat);
    const other = eventLine('arrive', { id: 'somewhere', label: 'Lido' }, createLineMemory(),
      rng('b'));
    expect(other).not.toContain('{place}');
  });

  it('finds the landmark at a junction: places before features', () => {
    const marks = collectLandmarks(
      [{ nr: 6, x: 60, z: 0 }, { nr: 3, x: 0, z: 0 }],
      [{ kind: 'place_of_worship', x: 10, z: 0 }, { kind: 'bench', x: 1, z: 0 }],
    );
    expect(marks.map((m) => m.name).sort()).toEqual(['the church', 'the market hall']);
    expect(landmarkAt(marks, { x: 0, z: 0 })?.name).toBe('the market hall');
    expect(landmarkAt(marks.filter((m) => !m.place), { x: 0, z: 0 })?.name).toBe('the church');
    expect(landmarkAt(marks, { x: 500, z: 0 })).toBeNull();
  });
});

describe('banter', () => {
  it('plays every first-ride exchange once before any repeats', () => {
    const deck = createBanterDeck(0, rng('deck'));
    const ids: string[] = [];
    for (let i = 0; i < 25; i += 1) {
      const item = deck.draw();
      expect(item).not.toBeNull();
      deck.mark(item!.id);
      ids.push(item!.id);
    }
    expect(new Set(ids).size).toBe(25);
    expect(BANTER.filter((b) => ids.includes(b.id)).every((b) => b.stage === 0)).toBe(true);
  });

  it('runs out after the whole pool, nearest stage next', () => {
    const deck = createBanterDeck(2, rng('all'));
    const stages: number[] = [];
    for (let item = deck.draw(); item; item = deck.draw()) {
      deck.mark(item.id);
      stages.push(item.stage);
    }
    expect(stages.length).toBe(BANTER.length);
    expect(stages[0]).toBe(2);
    expect(stages.indexOf(0)).toBeGreaterThan(stages.lastIndexOf(1));
  });

  it('gets less noob with each ride', () => {
    expect(banterStage(0)).toBe(0);
    expect(banterStage(1)).toBe(1);
    expect(banterStage(3)).toBe(2);
    expect(banterStage(99)).toBe(VOICE.stageByRide.at(-1));
  });

  it('waits 20 to 30 s of riding between exchanges', () => {
    const clock = createBanterClock(() => 0.5);
    let t = 0;
    while (!clock.tick(0.1, true)) t += 0.1;
    expect(t).toBeCloseTo(VOICE.banterFirstS, 0);
    clock.played();
    // Standing still does not count.
    for (let i = 0; i < 400; i += 1) expect(clock.tick(0.1, false)).toBe(false);
    t = 0;
    while (!clock.tick(0.1, true)) t += 0.1;
    expect(t).toBeGreaterThanOrEqual(VOICE.banterGapS[0] - 0.2);
    expect(t).toBeLessThanOrEqual(VOICE.banterGapS[1]);
  });
});

describe('voice queue', () => {
  function run() {
    const shown: { speaker: string; text: string; at: number }[] = [];
    let now = 0;
    let external = 0;
    const queue = createVoiceQueue(
      (speaker, text) => shown.push({ speaker, text, at: now }),
      () => 2,
      () => external,
    );
    const step = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 0.1) {
        now += 0.1;
        external = Math.max(external - 0.1, 0);
        queue.update(0.1);
      }
    };
    return { shown, queue, step, setExternal: (s: number) => { external = s; } };
  }

  it('says the builder\'s answer after Gigi\'s line', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: SPEAKERS.gigi, text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: SPEAKERS.builder, text: 'A', priority: 1, group: 'x' });
    step(6);
    expect(shown.map((s) => `${s.speaker}:${s.text}`)).toEqual(['GIGI:Q', 'YOU:A']);
    expect(shown[1].at - shown[0].at).toBeGreaterThanOrEqual(2);
  });

  it('a turn call cuts banter short and drops the answer', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: 'GIGI', text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: 'YOU', text: 'A', priority: 1, group: 'x' });
    step(0.5);
    queue.push({ speaker: 'GIGI', text: 'Left in 80 m.', priority: 3 });
    step(6);
    expect(shown.map((s) => s.text)).toEqual(['Q', 'Left in 80 m.']);
  });

  it('banter waits for a story line, a call does not', () => {
    const { shown, queue, step, setExternal } = run();
    setExternal(3);
    queue.push({ speaker: 'GIGI', text: 'chat', priority: 1 });
    step(1);
    expect(shown).toHaveLength(0);
    queue.push({ speaker: 'GIGI', text: 'call', priority: 3 });
    step(0.2);
    expect(shown.map((s) => s.text)).toEqual(['call']);
    step(6);
    expect(shown.map((s) => s.text)).toEqual(['call', 'chat']);
  });

  it('drops a line that waited too long', () => {
    const { shown, queue, step, setExternal } = run();
    setExternal(20);
    queue.push({ speaker: 'GIGI', text: 'old', priority: 1, maxWaitS: 5 });
    step(25);
    expect(shown).toHaveLength(0);
    expect(queue.busy).toBe(false);
  });
});

describe('stage 0 banter primes, never defines (terms wait for week 1)', () => {
  it('names a term at most as a hook, never says what it is', () => {
    const term = /\b(seed|timechain|keys?|miners?|nostr|zaps?|lightning|self-custody|wallet|node|blocks?|protocol)\b/i;
    const defines = /\b(is|are|means|holds|carr(y|ies)|make|get paid|do)\b/i;
    for (const exchange of BANTER.filter((item) => item.stage === 0)) {
      for (const sentence of exchange.gigi.split(/[.?!:]/)) {
        const hit = sentence.match(term);
        if (!hit || hit.index === undefined) continue;
        // A definition puts the term first and a defining verb after it ("A node is ...").
        const after = sentence.slice(hit.index + hit[0].length);
        expect(defines.test(after), `${exchange.id}: ${sentence}`).toBe(false);
      }
    }
  });
});
