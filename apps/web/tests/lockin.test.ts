import { annexOpen } from '../src/quests/gates';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLLECTIBLES, collectible } from '../src/collectibles/data';
import {
  type Action,
  activePuzzle,
  brewLines,
  candidateActions,
  createRoom,
  helpOffer,
  INVENTORY_SLOTS,
  type Lamp,
  LAMPS,
  nextStep,
  pageOf,
  pagePrint,
  printedText,
  type Puzzle,
  PUZZLES,
  reduce,
  replay,
  type RoomState,
  type Solver,
  stateKey,
  USES,
  usesOf,
  WALL_ORDER,
} from '../src/lockin/engine';
import {
  capturesKey,
  createLockin,
  emptySave,
  LOCKIN_PROMPT,
  LOCKIN_REWARD,
  nearAnnexWall,
  parseLockinSave,
} from '../src/lockin/index';
import * as W1 from '../src/lockin/rooms/w1';
import {
  BANK_PAGE,
  HELP,
  KEYS,
  PAGES,
  PRESS_EXAMPLES,
  PRINTED_PAGE,
  SHOW,
  T,
  WALLS,
} from '../src/lockin/rooms/w1';
import { printOf, sha256Hex } from '../src/lockin/sha256';
import {
  advanceShow,
  createShow,
  type ShowInput,
  showChoices,
  showIcons,
  showLines,
  showResult,
  type ShowState,
} from '../src/lockin/show';

/** Examines that can change what the rules read; the rest only talk (checked below). */
const ACTIVE_EXAMINES = new Set(['note-m', 'note-b', 'note-c', 'note-d', 'shadrach', 'printer']);

function actions(state: RoomState, helpers: boolean): Action[] {
  return candidateActions(state, helpers).filter(
    (a) => a.type !== 'examine' || ACTIVE_EXAMINES.has(a.target),
  );
}

interface Search {
  states: RoomState[];
  shortest: number;
  /** Lamps that lit, with the action that lit them. */
  lit: { lamp: Lamp; action: Action }[];
  maxHeld: number;
}

/** Breadth-first search over the real reducer; states differing only in help text are one. */
function search(helpers: boolean): Search {
  const start = createRoom();
  const seen = new Set([stateKey(start)]);
  const states = [start];
  const lit: Search['lit'] = [];
  const litKinds = new Set<string>();
  let frontier = [start];
  let depth = 0;
  let shortest = -1;
  let maxHeld = 0;
  while (frontier.length > 0) {
    const next: RoomState[] = [];
    for (const state of frontier) {
      if (state.brewed && shortest < 0) shortest = depth;
      for (const action of actions(state, helpers)) {
        const step = reduce(state, action);
        if (!step.changed) continue;
        for (const lamp of LAMPS) {
          if (state.solved[lamp] === null && step.state.solved[lamp] !== null) {
            const kind = `${lamp}:${JSON.stringify(action)}`;
            if (!litKinds.has(kind)) {
              litKinds.add(kind);
              lit.push({ lamp, action });
            }
          }
        }
        const key = stateKey(step.state);
        if (seen.has(key)) continue;
        seen.add(key);
        maxHeld = Math.max(maxHeld, step.state.held.length);
        states.push(step.state);
        next.push(step.state);
      }
    }
    frontier = next;
    depth += 1;
  }
  return { states, shortest, lit, maxHeld };
}

/** A player alone, no hints, no BitBlitBoi, no shortcut: the next sensible action, or null. */
function aloneNext(s: RoomState): Action | null {
  if (s.brewed) return null;
  if (!s.box) return { type: 'use', item: 'fob', target: 'box-you' };
  if (!s.solved.key) {
    if (s.clip !== 'd') {
      if (!s.held.includes('note-d')) return { type: 'examine', target: 'note-d' };
      return { type: 'combine', a: 'note-d', b: 'slip' };
    }
    if (s.receipt?.against !== 'captain') {
      if (s.wheel !== 'captain') return { type: 'dial', lock: 'checker', code: 'captain' };
      return { type: 'use', item: 'slip', target: 'checker' };
    }
    if (s.stamp !== 'you') return { type: 'combine', a: 'fob', b: 'slip' };
    return { type: 'use', item: 'slip', target: 'machine' };
  }
  if (!s.solved.ledger) {
    if (s.held.includes('shadrach-page')) {
      return { type: 'use', item: 'shadrach-page', target: 'book' };
    }
    if (!s.pressed.includes(3)) return { type: 'press', page: 3 };
    return { type: 'examine', target: 'shadrach' };
  }
  if (!s.solved.coins) {
    if (s.card === 'bank') {
      if (s.held.includes('real-card'))
        return { type: 'use', item: 'real-card', target: 'machine' };
      return { type: 'dial', lock: 'glass', code: W1.CODES.glass };
    }
    if (!s.held.includes('printed')) return { type: 'examine', target: 'printer' };
    return { type: 'use', item: 'printed', target: 'machine' };
  }
  return { type: 'brew' };
}

function finishAlone(start: RoomState): RoomState {
  let s = start;
  for (let i = 0; i < 30; i += 1) {
    const action = aloneNext(s);
    if (!action) return s;
    s = reduce(s, action).state;
  }
  return s;
}

const PRINCIPLE: Record<Lamp, (a: Action) => boolean> = {
  key: (a) => a.type === 'use' && a.item === 'slip' && a.target === 'machine',
  ledger: (a) => a.type === 'use' && a.item === 'shadrach-page' && a.target === 'book',
  coins: (a) => a.type === 'use' && a.item === 'printed' && a.target === 'machine',
};
const SHORTCUTS = new Set(['bitblitboi', 'clanker', 'bank']);

describe('lock-in room: solvability', () => {
  const alone = search(false);
  const all = search(true);

  it('reaches the brew alone and with every help', () => {
    // Recorded 2026-11-22: alone about 33,000 states, all ways about 220,000.
    expect(alone.shortest).toBeGreaterThanOrEqual(12);
    expect(alone.shortest).toBeLessThanOrEqual(18);
    expect(all.shortest).toBe(2); // the bank's card, then brew
    expect(all.states.length).toBeGreaterThan(alone.states.length);
  });

  it('leaves no reachable state the player cannot finish alone', () => {
    for (const state of all.states) {
      const end = finishAlone(state);
      expect(end.brewed, stateKey(state)).toBe(true);
    }
  });

  it('lights each lamp only through its principle action or a shortcut', () => {
    for (const { lamp, action } of all.lit) {
      const ok = PRINCIPLE[lamp](action) || SHORTCUTS.has(action.type);
      expect(ok, `${lamp} by ${JSON.stringify(action)}`).toBe(true);
    }
    for (const { action } of alone.lit) expect(SHORTCUTS.has(action.type)).toBe(false);
  });

  it('never needs more than the six inventory slots', () => {
    expect(all.maxHeld).toBeLessThanOrEqual(INVENTORY_SLOTS);
    // The straight way through needs five at most (§6); holding more is allowed.
    let s = createRoom();
    let most = s.held.length;
    for (let i = 0; i < 30 && !s.brewed; i += 1) {
      const action = aloneNext(s);
      if (!action) break;
      s = reduce(s, action).state;
      most = Math.max(most, s.held.length);
    }
    expect(s.brewed).toBe(true);
    expect(most).toBeLessThanOrEqual(5);
  });

  it('only talks for items on hotspots outside USES and for passive examines', () => {
    const sample = all.states.filter((_, i) => i % 997 === 0);
    const targets = WALL_ORDER.flatMap((wall) => WALLS[wall].map(([id]) => id));
    for (const state of sample) {
      for (const target of targets) {
        const examine = reduce(state, { type: 'examine', target });
        if (!ACTIVE_EXAMINES.has(target)) {
          expect(stateKey(examine.state), target).toBe(stateKey(state));
        }
        for (const item of state.held) {
          if (usesOf(item).includes(target)) continue;
          const step = reduce(state, { type: 'use', item, target });
          expect(stateKey(step.state), `${item} on ${target}`).toBe(stateKey(state));
        }
      }
    }
    expect(Object.keys(USES)).toContain('note');
  });
});

describe('lock-in room: rules', () => {
  const run = (actions: Action[], from = createRoom()): RoomState =>
    actions.reduce((s, a) => reduce(s, a).state, from);

  it('slot says why, never what', () => {
    const open = run([{ type: 'use', item: 'fob', target: 'box-you' }]);
    const slot = (s: RoomState): string =>
      reduce(s, { type: 'use', item: 'slip', target: 'machine' }).lines[0].text;
    const withC = run(
      [
        { type: 'examine', target: 'note-c' },
        { type: 'combine', a: 'note-c', b: 'slip' },
      ],
      open,
    );
    expect(slot(withC)).toBe(T.slot.unchecked.text);
    const printedOnly = run([{ type: 'use', item: 'slip', target: 'checker' }], withC);
    expect(slot(printedOnly)).toBe(T.slot.printed.text);
    const red = run(
      [
        { type: 'dial', lock: 'checker', code: 'captain' },
        { type: 'use', item: 'slip', target: 'checker' },
      ],
      withC,
    );
    expect(slot(red)).toBe(T.slot.red.text);
    const withD = run(
      [
        { type: 'examine', target: 'note-d' },
        { type: 'combine', a: 'note-d', b: 'slip' },
        { type: 'dial', lock: 'checker', code: 'captain' },
        { type: 'use', item: 'slip', target: 'checker' },
      ],
      open,
    );
    expect(slot(withD)).toBe(T.slot.noStamp.text);
    const brainorbStamp = run([{ type: 'use', item: 'slip', target: 'brainorb' }], withD);
    expect(slot(brainorbStamp)).toBe(T.slot.brainorbStamp.text);
    const done = run(
      [
        { type: 'combine', a: 'fob', b: 'slip' },
        { type: 'use', item: 'slip', target: 'machine' },
      ],
      brainorbStamp,
    );
    expect(done.solved.key).toBe('self');
  });

  it('the drawer wants D, the glass wants 21, the bank page breaks the chain', () => {
    const s = createRoom();
    expect(reduce(s, { type: 'dial', lock: 'drawer', code: '0606' }).lines[0]).toBe(T.drawerDecoy);
    expect(reduce(s, { type: 'dial', lock: 'drawer', code: '2114' }).state.drawer).toBe(true);
    expect(reduce(s, { type: 'dial', lock: 'glass', code: '18' }).lines[0]).toBe(T.glassWrong);
    expect(pagePrint(s, 3)).toBe(BANK_PAGE.print);
    expect(pageOf(s, 4).prev).not.toBe(pagePrint(s, 3));
    const pressed = reduce(s, { type: 'press', page: 3 });
    expect(pressed.lines.map((l) => l.text).join(' ')).toContain('No match');
    const early = reduce(createRoom(), { type: 'examine', target: 'shadrach' });
    expect(early.state.held).not.toContain('shadrach-page');
    const shadrach = reduce(pressed.state, { type: 'examine', target: 'shadrach' });
    expect(shadrach.state.held).toContain('shadrach-page');
    const swap: Action = { type: 'use', item: 'shadrach-page', target: 'book' };
    const fixed = reduce(shadrach.state, swap).state;
    expect(pagePrint(fixed, 3)).toBe(pageOf(fixed, 4).prev);
    expect(fixed.solved.ledger).toBe('self');
  });

  it('printed money fools only the machine with the bank rules', () => {
    let s = reduce(createRoom(), { type: 'examine', target: 'printer' }).state;
    const fed = reduce(s, { type: 'use', item: 'printed', target: 'node-bitblitboi' });
    expect(fed.lines[0]).toBe(T.ptooey);
    const fooled = reduce(s, { type: 'use', item: 'printed', target: 'machine' });
    expect(fooled.state.solved.coins).toBeNull();
    s = run(
      [
        { type: 'dial', lock: 'glass', code: '21' },
        { type: 'use', item: 'real-card', target: 'machine' },
        { type: 'use', item: 'printed', target: 'machine' },
      ],
      s,
    );
    expect(s.solved.coins).toBe('self');
  });
});

describe('lock-in help', () => {
  it('has three hint tiers and a BitBlitBoi line per puzzle, one clanker in W1', () => {
    for (const puzzle of PUZZLES) {
      const help = HELP[puzzle];
      expect(help.hints).toHaveLength(3);
      expect(help.hints.map((l) => l.speaker)).toEqual(['SHADRACH', 'BITBLITBOI', 'COHORT']);
      expect(help.bitblitboi.speaker).toBe('BITBLITBOI');
    }
    const clankers = PUZZLES.filter((p) => HELP[p].clanker !== null);
    expect(clankers).toEqual(['ledger']);
  });

  it('hints walk the tiers of the open puzzle and stop at the last', () => {
    let s = createRoom();
    const said: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const step = reduce(s, { type: 'hint' });
      said.push(step.lines[0].text);
      s = step.state;
    }
    expect(said.slice(0, 3)).toEqual(HELP.boxes.hints.map((l) => l.text));
    expect(said[4]).toBe(HELP.boxes.hints[2].text);
    s = reduce(s, { type: 'examine', target: 'book' }).state;
    expect(activePuzzle(s)).toBe('ledger');
    expect(reduce(s, { type: 'hint' }).lines[0]).toBe(HELP.ledger.hints[0]);
    expect(helpOffer(s)).toEqual({ bitblitboi: true, clanker: true });
    s = reduce(s, { type: 'examine', target: 'glass' }).state;
    expect(helpOffer(s)).toEqual({ bitblitboi: true, clanker: false });
  });

  it('BitBlitBoi solves with shared credit, stamping stays yours', () => {
    let s = reduce(createRoom(), { type: 'bitblitboi', puzzle: 'key' }).state;
    expect(s.solved.boxes).toBe('bitblitboi');
    expect(s.solved.key).toBeNull();
    expect(s.clip).toBe('d');
    s = reduce(s, { type: 'combine', a: 'fob', b: 'slip' }).state;
    s = reduce(s, { type: 'use', item: 'slip', target: 'machine' }).state;
    expect(s.solved.key).toBe('bitblitboi');
    const coins = reduce(s, { type: 'bitblitboi', puzzle: 'coins' }).state;
    expect(coins.solved.coins).toBe('bitblitboi');
  });

  it('the clanker lights LEDGER with a side effect for Friday; the bank does it all, grey', () => {
    const clanked = reduce(createRoom(), { type: 'clanker', puzzle: 'ledger' });
    expect(clanked.state.solved.ledger).toBe('clanker');
    expect(clanked.state.clanker).toBe('ledger');
    expect(clanked.state.page3).toBe('bank');
    expect(reduce(createRoom(), { type: 'clanker', puzzle: 'key' }).changed).toBe(false);
    const banked = reduce(createRoom(), { type: 'bank' }).state;
    expect(PUZZLES.map((p) => banked.solved[p])).toEqual(['bank', 'bank', 'bank', 'bank']);
    expect(reduce(banked, { type: 'brew' }).state.brewed).toBe(true);
  });
});

describe('lock-in prints', () => {
  it('match node:crypto SHA-256', () => {
    for (const text of ['', 'Hello', 'Cello', 'café ☕', 'x'.repeat(200), printedText()]) {
      expect(sha256Hex(text)).toBe(createHash('sha256').update(text).digest('hex'));
    }
  });

  it('come from the texts and seals in the room data', () => {
    for (const who of ['you', 'brainorb', 'captain', 'shadrach'] as const) {
      expect(printOf(`Key of ${KEYS[who].who}. Salt: ${KEYS[who].salt}`)).toBe(KEYS[who].print);
    }
    for (const example of PRESS_EXAMPLES) expect(printOf(example.text)).toBe(example.print);
    const fixed = { ...createRoom(), page3: 'shadrach' as const };
    PAGES.forEach((page, i) => expect(pagePrint(fixed, i + 1)).toBe(page.print));
    expect(pagePrint(createRoom(), 3)).toBe(BANK_PAGE.print);
    expect(printOf(printedText())).toBe(PRINTED_PAGE.print);
    // The design's fixed prints (§4.7).
    const icons = (print: string): string => [...print].map((d) => W1.ICONS[Number(d)]).join(' ');
    expect(icons(KEYS.you.print)).toBe('cup star cup star');
    expect(icons(KEYS.brainorb.print)).toBe('cup cup star banana');
    expect(icons(KEYS.captain.print)).toBe('fish fish wave cup');
    expect(icons(PAGES[2].print)).toBe('banana octopus star star');
    expect(icons(BANK_PAGE.print)).toBe('parrot fish fish fish');
    expect(icons('0605')).toBe('anchor star anchor parrot');
    expect(icons('1500')).toBe('banana parrot anchor anchor');
  });

  it('keep any two visible prints 3 apart with no shared run of three', () => {
    const prints = [
      ...Object.values(KEYS).map((k) => k.print),
      ...PRESS_EXAMPLES.map((e) => e.print),
      ...PAGES.map((p) => p.print),
      BANK_PAGE.print,
      PRINTED_PAGE.print,
    ];
    expect(prints).toHaveLength(14);
    const runs = (p: string): string[] => [p.slice(0, 3), p.slice(1, 4)];
    for (let i = 0; i < prints.length; i += 1) {
      for (let j = i + 1; j < prints.length; j += 1) {
        const a = prints[i];
        const b = prints[j];
        const diff = [...a].filter((c, k) => c !== b[k]).length;
        expect(diff, `${a} ${b}`).toBeGreaterThanOrEqual(3);
        for (const run of runs(a)) expect(runs(b)).not.toContain(run);
      }
    }
  });

  it('keep distances under a reshuffled icon set for "Show it again"', () => {
    expect(showIcons('w1')).toEqual(W1.ICONS);
    const other = showIcons('w1-1');
    expect([...other].sort()).toEqual([...W1.ICONS].sort());
    expect(other).not.toEqual(W1.ICONS);
  });
});

/** Every string in the room data, functions called with sample arguments. */
function allTexts(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (typeof value === 'function') {
    allTexts((value as (...args: unknown[]) => unknown)(3, 'cup star cup star'), out);
  } else if (Array.isArray(value)) for (const item of value) allTexts(item, out);
  else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) allTexts(item, out);
  }
  return out;
}

describe('lock-in texts', () => {
  const texts = allTexts({ T, HELP, SHOW, NOTES: W1.NOTES, WALLS }).filter(
    (text) => !/^[A-Z/0-9 .,]*$/.test(text) || text.length > 30,
  );

  it('are short and free of banned and off-tone words', () => {
    expect(texts.length).toBeGreaterThan(120);
    const banned = /\[|placeholder|blockchain|crypto|NIP-?\d|BOLT ?\d/i;
    const offTone =
      /\b(escape|trapped|prison|jail|cell|kill|weapon|gun|shoot|fight|attack|bomb|blood)/i;
    for (const text of texts) {
      expect(text.trim(), text).not.toBe('');
      expect(text.length, text).toBeLessThanOrEqual(90);
      expect(banned.test(text), text).toBe(false);
      expect(offTone.test(text), text).toBe(false);
    }
  });

  it('keep source lines at 100 characters', () => {
    const dir = new URL('../src/lockin/', import.meta.url);
    const files = [
      ...readdirSync(dir)
        .filter((f) => /\.(ts|css)$/.test(f))
        .map((f) => new URL(f, dir)),
      new URL('rooms/w1.ts', dir),
      new URL('./lockin.test.ts', import.meta.url),
    ];
    for (const file of files) {
      readFileSync(file, 'utf8')
        .split(/\r?\n/)
        .forEach((line, i) => {
          expect(line.length, `${file.pathname.split('/').pop()}:${i + 1}`).toBeLessThanOrEqual(
            100,
          );
        });
    }
  });

  it('give the node collectible with an official link', () => {
    expect(collectible(LOCKIN_REWARD)?.url).toBe('https://bitcoincore.org');
    expect(COLLECTIBLES.map((c) => c.id)).toContain(LOCKIN_REWARD);
  });
});

const SOLVERS: Solver[] = ['self', 'bitblitboi', 'clanker', 'bank'];

function inputs(): ShowInput[] {
  const out: ShowInput[] = [];
  for (const key of SOLVERS.filter((s) => s !== 'clanker')) {
    for (const ledger of SOLVERS) {
      for (const coins of SOLVERS.filter((s) => s !== 'clanker')) {
        for (const drawer of [false, true]) {
          const solved: Record<Puzzle, Solver> = { boxes: 'self', key, ledger, coins };
          out.push({
            solved,
            drawer,
            clanker: ledger === 'clanker' ? 'ledger' : null,
            seed: 'w1-0',
          });
        }
      }
    }
  }
  return out;
}

function play(input: ShowInput, choices: number[]): { trail: string[]; end: ShowState } {
  let s = createShow(input);
  const trail: string[] = [];
  for (let i = 0; i < 40 && s.done === null; i += 1) {
    expect(showChoices(s).length).toBeLessThanOrEqual(4);
    trail.push(s.step, ...showLines(s).map((l) => l.text), ...s.said.map((l) => l.text));
    s = advanceShow(s, choices[i % choices.length]);
  }
  return { trail, end: s };
}

describe('lock-in show', () => {
  it('is deterministic, offers at most four buttons and stages at most two glitches', () => {
    for (const input of inputs()) {
      for (const choices of [[0], [1, 1, 0], [2, 0], [3, 0], [1, 0, 2, 1]]) {
        const a = play(input, [...choices, 1]);
        const b = play(input, [...choices, 1]);
        expect(a.trail).toEqual(b.trail);
        expect(a.end.glitches).toBeLessThanOrEqual(2);
        expect(a.end.glitches).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('stamps smooth, wobbly or glorious failure, never a grade', () => {
    const base: ShowInput = {
      solved: { boxes: 'self', key: 'self', ledger: 'self', coins: 'self' },
      drawer: true,
      clanker: null,
      seed: 'w1-0',
    };
    const toResult = (input: ShowInput, glitch: 'fix' | number): ShowState => {
      let s = createShow(input);
      while (s.step !== 'result') {
        const pick = glitch === 'fix' ? s.fixAt : glitch;
        s = advanceShow(s, s.step === 'glitch' ? pick : 0);
      }
      return s;
    };
    expect(showResult(toResult(base, 'fix'))?.stamp).toBe('smooth');
    expect(showResult(toResult(base, 2))?.stamp).toBe('wobbly');
    expect(showResult(toResult(base, 3))?.stamp).toBe('glorious');
    const banked = { ...base, solved: { ...base.solved, coins: 'bank' as const } };
    expect(showResult(toResult(banked, 'fix'))?.stamp).toBe('glorious');
    // The lesson glitch hits a lamp you lit yourself.
    const mixed = {
      ...base,
      solved: { ...base.solved, key: 'bitblitboi' as const, coins: 'bitblitboi' as const },
    };
    expect(createShow(mixed).lesson).toBe('ledger');
    expect(createShow({ ...base, clanker: 'ledger' }).question).toBe('clanker');
  });

  it('two wrong fixes bring BitBlitBoi in, and the result card offers again or the BBQ', () => {
    const input = inputs()[0];
    let s = createShow(input);
    while (s.step !== 'glitch') s = advanceShow(s, 0);
    const wrong = 1 - s.fixAt;
    s = advanceShow(s, wrong);
    expect(s.step).toBe('glitch');
    expect(showLines(s)).toEqual([SHOW.glitch[s.lesson].setup]);
    s = advanceShow(s, wrong);
    expect(s.outcome).toBe('bitblitboi');
    while (s.step !== 'result') s = advanceShow(s, 0);
    expect(showChoices(s)).toEqual([SHOW.again, SHOW.bbq]);
    expect(advanceShow(s, 0).done).toBe('again');
    expect(advanceShow(s, 1).done).toBe('bbq');
  });
});

describe('lock-in show: fairness', () => {
  const at = (input: ShowInput, step: ShowState['step']): ShowState => {
    let s = createShow(input);
    while (s.step !== step) s = advanceShow(s, 0);
    return s;
  };

  it('puts the principle fix on either button, and keys without a button do nothing', () => {
    const seeds = Array.from({ length: 12 }, (_, i) => `w1-${i}`);
    const spots = new Set(seeds.map((seed) => createShow({ ...inputs()[0], seed }).fixAt));
    expect([...spots].sort()).toEqual([0, 1]);
    const glitch = at(inputs()[0], 'glitch');
    expect(showChoices(glitch)[glitch.fixAt]).toBe(SHOW.glitch[glitch.lesson].fix.label);
    expect(advanceShow(glitch, 7)).toMatchObject({ step: 'glitch', outcome: null, wrongs: 0 });
  });

  it('lets BitBlitBoi say who lit the lamp, and says the brew only after Brew', () => {
    const base = inputs()[0];
    const reply = (solver: Solver): string => {
      const solved = { boxes: 'self', key: solver, ledger: solver, coins: solver } as const;
      const s = at({ ...base, solved, clanker: null }, 'glitch');
      return advanceShow(s, 2).said[0].text;
    };
    expect(reply('self')).toBe(SHOW.askBit.self.text);
    expect(reply('bitblitboi')).toBe(SHOW.askBit.reply.text);
    expect(reply('bank')).toBe(SHOW.askBit.other.text);
    const brew = at(base, 'brew');
    expect(showLines(brew)).toEqual([SHOW.brewAsk]);
    expect(advanceShow(brew, 0).said).toEqual([...SHOW.brew]);
  });
});

describe('lock-in help from the state', () => {
  const run = (actions: Action[], from = createRoom()): RoomState =>
    actions.reduce((s, a) => reduce(s, a).state, from);
  const hintAt = (s: RoomState, puzzle: Puzzle): string => {
    const tired = { ...s, hints: { ...s.hints, [puzzle]: 3 } };
    return reduce(tired, { type: 'hint', puzzle }).lines[0].text;
  };
  const checkedD = (): RoomState =>
    run([
      { type: 'use', item: 'fob', target: 'box-you' },
      { type: 'examine', target: 'note-d' },
      { type: 'combine', a: 'note-d', b: 'slip' },
      { type: 'dial', lock: 'checker', code: 'captain' },
      { type: 'use', item: 'slip', target: 'checker' },
    ]);

  it('names the stamp, the slot, Shadrach, the card and the feed after the written tier', () => {
    const d = checkedD();
    expect(hintAt(d, 'key')).toBe(T.steps.keyStamp.text);
    const stamped = run([{ type: 'combine', a: 'fob', b: 'slip' }], d);
    expect(hintAt(stamped, 'key')).toBe(T.steps.keySlot.text);
    const pressed = run([{ type: 'press', page: 3 }]);
    expect(hintAt(pressed, 'ledger')).toBe(T.steps.ledgerShadrach.text);
    const page = run([{ type: 'examine', target: 'shadrach' }], pressed);
    expect(hintAt(page, 'ledger')).toBe(T.steps.ledgerSwap.text);
    const card = run([{ type: 'dial', lock: 'glass', code: '21' }]);
    expect(hintAt(card, 'coins')).toBe(T.steps.coinsCard.text);
    const swapped = run([{ type: 'use', item: 'real-card', target: 'machine' }], card);
    expect(hintAt(swapped, 'coins')).toBe(T.steps.coinsPrint.text);
    expect(nextStep(createRoom(), 'key')).toBeNull();
    expect(hintAt(createRoom(), 'ledger')).toBe(HELP.ledger.hints[2].text);
  });

  it('following the exact step always moves the room on', () => {
    const d = checkedD();
    const stamped = run([{ type: 'combine', a: 'fob', b: 'slip' }], d);
    expect(reduce(stamped, { type: 'use', item: 'slip', target: 'machine' }).state.solved.key).toBe(
      'self',
    );
  });

  it('lets BitBlitBoi push your own stamped slip without taking the credit', () => {
    const stamped = run([{ type: 'combine', a: 'fob', b: 'slip' }], checkedD());
    const pushed = reduce(stamped, { type: 'bitblitboi', puzzle: 'key' });
    expect(pushed.state.solved.key).toBe('self');
    expect(pushed.state.bitHelped.key).toBe(false);
    const unstamped = reduce(checkedD(), { type: 'bitblitboi', puzzle: 'key' });
    expect(unstamped.lines[0]).toBe(HELP.key.bitStamp);
    // The same line follows his own check, so it never says the player checked D.
    expect(HELP.key.bitStamp.text).not.toMatch(/yourself/);
    expect(unstamped.state.bitHelped.key).toBe(false);
    expect(unstamped.state.clip).toBe('d');
  });

  it('never credits the player for what BitBlitBoi did himself (newcomer check 2)', () => {
    const own = [
      ...PUZZLES.map((p) => HELP[p].bitblitboi.text),
      HELP.key.bitStamp.text,
      HELP.key.bitPush.text,
    ];
    const credit = /\byou pressed\b|\byours\b|yourself|your box/i;
    for (const text of own) expect(text).not.toMatch(credit);
  });

  it('shows the clanker book whole but alone, and lets the bank brew its own way', () => {
    const clanked = reduce(createRoom(), { type: 'clanker', puzzle: 'ledger' }).state;
    for (let n = 3; n < 6; n += 1) expect(pageOf(clanked, n + 1).prev).toBe(pagePrint(clanked, n));
    expect(pagePrint(clanked, 3)).toBe(BANK_PAGE.print);
    const node = reduce(clanked, { type: 'examine', target: 'node-shadrach' }).lines;
    expect(node).toEqual([...T.chainAlone]);
    const banked = reduce(createRoom(), { type: 'bank' }).state;
    expect(brewLines(banked)).toBe(T.brewBank);
    expect(brewLines(finishAlone(createRoom()))).toBe(T.brew);
  });
});

describe('lock-in session', () => {
  it('saves the log, replays it and falls back on garbage', () => {
    expect(parseLockinSave(null)).toEqual(emptySave());
    for (const junk of [
      '{',
      '[]',
      '{"v":2,"week":1,"log":[]}',
      '{"v":1,"week":1,"log":7}',
      'null',
    ]) {
      expect(parseLockinSave(junk)).toEqual(emptySave());
    }
    const log: Action[] = [
      { type: 'use', item: 'fob', target: 'box-you' },
      { type: 'dial', lock: 'drawer', code: '2114' },
    ];
    const text = JSON.stringify({
      v: 1,
      week: 1,
      log: [...log, 42, { nope: 1 }],
      seed: 'w1',
      shows: 2,
    });
    const save = parseLockinSave(text);
    expect(save.log).toEqual(log);
    expect(save.solved.boxes).toBe('self');
    expect(save.drawer).toBe(true);
    expect(save.shows).toBe(2);
    expect(parseLockinSave(JSON.stringify(save))).toEqual(save);
    expect(replay(save.log).state.box).toBe(true);
  });

  it('renames the old flatmate ids of an earlier save to the roster', () => {
    const old = [
      { type: 'kai', puzzle: 'boxes' },
      { type: 'use', item: 'fob', target: 'box-kai' },
      { type: 'examine', target: 'mira' },
      { type: 'examine', target: 'toString' },
    ];
    const save = parseLockinSave(JSON.stringify({ v: 1, week: 1, log: old }));
    expect(save.solved.boxes).toBe('bitblitboi');
    expect(save.log).toContainEqual({ type: 'use', item: 'fob', target: 'box-brainorb' });
    expect(save.log).toContainEqual({ type: 'examine', target: 'shadrach' });
  });

  it('captures every key but modifier combinations', () => {
    const plain = { ctrlKey: false, metaKey: false, altKey: false };
    for (const code of ['KeyN', 'KeyH', 'KeyT', 'KeyC', 'KeyE', 'Tab', 'Escape', 'Space', 'KeyL']) {
      expect(capturesKey({ ...plain }), code).toBe(true);
    }
    expect(capturesKey({ ...plain, ctrlKey: true })).toBe(false);
    expect(capturesKey({ ...plain, metaKey: true })).toBe(false);
    expect(capturesKey({ ...plain, altKey: true })).toBe(false);
  });

  it('opens at the courtyard wall of the annex only', () => {
    expect(nearAnnexWall(148.5, 736)).toBe(true);
    expect(nearAnnexWall(160, 736)).toBe(false);
    expect(nearAnnexWall(148.5, 750)).toBe(false);
  });

  it('offers the room at the wall only on its day (the calendar gate)', () => {
    let open = false;
    const lockin = createLockin({
      container: {} as HTMLElement,
      award: () => false,
      setTime: () => {},
      allowed: () => open,
    });
    const wall = { x: 148.5, z: 736 };
    expect(lockin.update(0.1, wall, false, false)).toBe(false);
    expect(lockin.prompt()).toBeNull();
    open = true;
    lockin.update(0.1, wall, false, false);
    expect(lockin.prompt()).toBe(LOCKIN_PROMPT);
    expect(lockin.update(0.1, wall, false, true) || lockin.prompt()).toBeNull();
    // Without the gate the wall offers it as before; the game passes the Friday gate.
    const always = createLockin({ container: {} as HTMLElement, award: () => false,
      setTime: () => {} });
    always.update(0.1, wall, false, false);
    expect(always.prompt()).toBe(LOCKIN_PROMPT);
    expect(annexOpen('sleep-thu', false)).toBe(false);
    expect(annexOpen('lock-in', false)).toBe(true);
    expect(annexOpen('play-match', true)).toBe(false);
    expect(annexOpen('demo-w1', true)).toBe(true);
  });
});

describe('lock-in calendar (Friday flow, W1-DEMO-SPEC 2.7)', () => {
  it('leaves the day to the story step: the show sets only the sky hour', () => {
    const source = readFileSync(new URL('../src/lockin/index.ts', import.meta.url), 'utf8');
    const start = source.slice(source.indexOf('function startShow(): void {'));
    const body = start.slice(0, start.indexOf('function choose('));
    expect(body).toContain('options.setTime(SHOW_HOURS);');
    expect(body).not.toContain('setDay');
    // The option stays declared, so the game's wiring of it still compiles.
    expect(source).toContain('setDay?(day: string): void;');
  });
});

describe('lock-in lines on a short window (repair round 1)', () => {
  it('keeps the newest two room lines under 800 px height, so the wall stays readable', () => {
    const css = readFileSync(new URL('../src/lockin/lockin.css', import.meta.url), 'utf8');
    const small = css.slice(css.indexOf('@media (max-height: 800px)'));
    expect(small.slice(0, 120)).toContain('.li-lines[data-room] > :nth-last-child(n + 3) {');
    const view = readFileSync(new URL('../src/lockin/view.ts', import.meta.url), 'utf8');
    expect(view).toContain('<div class="li-lines" data-room="1" ${LIVE}>');
  });
});
