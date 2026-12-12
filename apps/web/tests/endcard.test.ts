/**
 * Week 1's end card (docs/W1-DEMO-SPEC.md section 4, src/week1/friday/endcard): the receipt rows
 * from a wallet save and the week 1 flags, the card's keys, Stay and E at the flat door, the
 * beta build without Continue (VITE_DEMO_END=w1), and Continue over the real story director and
 * quest log: week 1 counts and the cursor moves to week 2's Demo Day. The DOM card stays out: a
 * stand-in view keeps what the card would draw.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { demoEndsAfterWeek1 } from '../src/buildFlags';
import { STORY } from '../src/objectives/data';
import { objectives } from '../src/objectives/week1/friday.data';
import { PROGRESS_KEYS, QUESTS_KEY } from '../src/quests/saves.data';
import {
  createWalletState,
  pay,
  payByCard,
  swap,
  type WalletState,
} from '../src/wallet/logic';
import { createW1Flags, type W1Flag, type W1Flags } from '../src/week1/flags';
import {
  CALM_S,
  createEndCard,
  END_STEP,
  type EndCard,
  type EndCardContext,
  endCardFooter,
  endCardRows,
  haulOf,
  MORNING_HOURS,
  TOAST_S,
  WALLET_KEY,
  weekTally,
} from '../src/week1/friday/endcard';
import { END_CARD } from '../src/week1/friday/endcard/lines.data';
import type { EndCardActions, EndCardModel, EndCardView } from '../src/week1/friday/endcard/view';
import { CARD_REACH_M } from '../src/week1/friday/notes';
import { AT, savedAt, startGame, W1 } from './quests-world';

/** The week as the demo plays it: the arrival's swap, then the kick, poncha, taxi and coffee. */
function fullWeek(): WalletState {
  let state = swap(createWalletState(), 100, 'sunday').state;
  const paid = [
    ['kick', 500, 'monday'],
    ['poncha', 3000, 'monday'],
    ['taxi', 5000, 'monday'],
    ['coffee', 10000, 'tuesday'],
  ] as const;
  for (const [what, sats, day] of paid) state = pay(state, what, sats, day).state;
  return state;
}

/** Week 1 flags with these set. */
function flagsOf(...set: W1Flag[]): W1Flags {
  const flags = createW1Flags(null);
  for (const flag of set) flags.set(flag);
  return flags;
}

/** Every flag of a heist that fetched it all and checked every seal. */
const ALL: W1Flag[] = [
  'photo',
  'coffee',
  'coffee-box',
  'notice',
  'adapters',
  'ticket',
  'ticket-photo',
  'seal-valid',
];

describe('the rows of the end card', () => {
  it('sum the day tallies, Sunday to Friday, and take the bank cut of the last day', () => {
    const week = fullWeek();
    expect(week.sats).toBe(81_496);
    expect(weekTally(week)).toEqual({ satsSpent: 18_504, cardUses: 1, bankCutCents: 296 });
    // A second card use on Wednesday: its fee joins the cut once, not once a day.
    const bica = payByCard(week, 'bica', 150, 'wednesday').state;
    const fee = bica.log.at(-1);
    expect(fee?.kind).toBe('card');
    const cut = 296 + (fee?.kind === 'card' ? fee.feeCents : 0);
    expect(weekTally(bica)).toEqual({ satsSpent: 18_504, cardUses: 2, bankCutCents: cut });
    expect(weekTally(null)).toEqual({ satsSpent: 0, cardUses: 0, bankCutCents: 0 });
  });

  it('name what the heist fetched and the stand-ins as borrowed, as the lock-in reads it', () => {
    expect(haulOf(flagsOf(...ALL))).toEqual({ coffee: 'box', adapters: true, ticket: true });
    expect(haulOf(flagsOf('coffee-nephew'))).toMatchObject({ coffee: 'nephew' });
    expect(haulOf(flagsOf('coffee'))).toMatchObject({ coffee: 'box' });
    expect(haulOf(flagsOf())).toEqual({ coffee: null, adapters: false, ticket: false });
  });

  it('read the whole week from a wallet and the flags', () => {
    expect(endCardRows(fullWeek(), flagsOf(...ALL))).toEqual([
      "Paid in sats: 18,504 · Paid by card: once · The bank's cut: € 2.96",
      'For the demo: market coffee, crate adapters, ticket 9999',
      "Seals checked: BrainOrb's notice, two messages.",
      'Photographed by the bank: once. On file since Monday.',
      'Demo: Proof of Coffee. Shown, tasted, verified.',
    ]);
  });

  it('show only what was checked, and a week that skipped it all', () => {
    expect(endCardRows(null, flagsOf())).toEqual([
      "Paid in sats: 0 · Paid by card: never · The bank's cut: € 0.00",
      'For the demo: borrowed coffee, borrowed adapters, borrowed ticket',
      END_CARD.noSeals,
      END_CARD.demo,
    ]);
    const lgtm = endCardRows(null, flagsOf('coffee-nephew', 'notice-lgtm', 'photo'));
    expect(lgtm.slice(1, 4)).toEqual([
      'For the demo: market coffee via the nephew, borrowed adapters, borrowed ticket',
      "Seals checked: BrainOrb's notice (LGTM did it).",
      END_CARD.photo,
    ]);
    expect(endCardRows(null, flagsOf('seal-valid'))[2]).toBe('Seals checked: two messages.');
  });

  it('end on the footer, and in a beta build on the end of the beta', () => {
    expect(endCardFooter(false)).toEqual([END_CARD.footer]);
    expect(endCardFooter(true)).toEqual([END_CARD.footer, END_CARD.beta]);
  });

  it("read the wallet's own save key", () => {
    expect(PROGRESS_KEYS).toContain(WALLET_KEY);
    const wallet = readFileSync(new URL('../src/wallet/index.ts', import.meta.url), 'utf8');
    expect(wallet).toContain(`SAVE_KEY = '${WALLET_KEY}'`);
  });
});

/** In front of the flat's door, looking at it: where a cut lands (STORY.resumeFrontM out). */
const DOOR_SPOT = { x: 20, z: 40, yaw: Math.PI / 2 };
/** The door itself. */
const DOOR_AT = {
  x: DOOR_SPOT.x - Math.sin(DOOR_SPOT.yaw) * STORY.resumeFrontM,
  z: DOOR_SPOT.z - Math.cos(DOOR_SPOT.yaw) * STORY.resumeFrontM,
};

/** A key press as the window would send it. */
function keydown(code: string, extra: Partial<KeyboardEvent> = {}): Event {
  return Object.assign(new Event('keydown', { cancelable: true }), { code, repeat: false }, extra);
}

const cards: EndCard[] = [];

afterEach(() => {
  for (const card of cards.splice(0)) card.dispose();
});

/**
 * The card over a recording game: the story is a step id whose complete() starts free time, the
 * view a stand-in that keeps the models and toasts, the clock and the keys the test's.
 */
function world(options: { beta?: boolean; door?: boolean; flags?: W1Flag[] } = {}) {
  const listeners = new Set<(id: string) => void>();
  const story = { objective: null as string | null, completed: [] as string[] };
  const me = { x: -500, z: -500, riding: false };
  const hours: number[] = [];
  const keys = new EventTarget();
  const flags = flagsOf(...(options.flags ?? []));
  const drawn = {
    shown: [] as EndCardModel[],
    hidden: 0,
    toasts: [] as string[],
    actions: null as EndCardActions | null,
  };
  const view: EndCardView = {
    show(model, actions) {
      drawn.shown.push(model);
      drawn.actions = actions;
    },
    hide() {
      drawn.hidden += 1;
    },
    toast(title, note, seconds) {
      drawn.toasts.push(`${title} ${note} ${seconds}`);
    },
    update() {},
    dispose() {},
  };
  let ms = 0;
  const start = (id: string): void => {
    story.objective = id;
    for (const listener of [...listeners]) listener(id);
  };
  const ctx: EndCardContext = {
    container: {} as HTMLElement,
    story: {
      objective: () => story.objective,
      complete(id: string): boolean {
        if (story.objective !== id) return false;
        story.completed.push(id);
        start(STORY.last);
        return true;
      },
      passed: (id) => story.completed.includes(id),
      day: () => 'friday',
      onStart(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    flags,
    player: () => me,
    flatDoor: () => (options.door === false ? null : DOOR_SPOT),
    setTime: (value) => {
      hours.push(value);
    },
  };
  const card = createEndCard(ctx, {
    keys,
    now: () => ms,
    view,
    wallet: fullWeek,
    ...(options.beta === undefined ? {} : { beta: options.beta }),
  });
  cards.push(card);
  return {
    card,
    story,
    me,
    hours,
    keys,
    flags,
    drawn,
    start,
    /** Let `s` seconds pass on the clock. */
    wait(s: number): void {
      ms += s * 1000;
    },
    /** Press a key on the window; returns the event as the card left it. */
    press(code: string, extra: Partial<KeyboardEvent> = {}): Event {
      const event = keydown(code, extra);
      keys.dispatchEvent(event);
      return event;
    },
    /** One frame; `e` is a fresh E. */
    frame(e = false): boolean {
      return card.update(0.016, e);
    },
    standAt(at: { x: number; z: number }, dx = 0): void {
      me.x = at.x + dx;
      me.z = at.z;
    },
  };
}

describe('the end card on Friday night', () => {
  it('opens by itself when week-end starts, once, over the receipt', () => {
    const night = world({ flags: ALL });
    expect(night.card.state()).toBeNull();
    night.start('bedside-notes');
    night.frame();
    expect(night.drawn.shown).toEqual([]);
    night.start(END_STEP);
    // In the part's next frame, after what the hub books first (the arrival's swap).
    expect(night.drawn.shown).toEqual([]);
    expect(night.frame()).toBe(true);
    const rows = endCardRows(fullWeek(), flagsOf(...ALL));
    expect(night.drawn.shown).toEqual([
      { title: END_CARD.title, rows, footer: [END_CARD.footer], beta: false },
    ]);
    expect(night.card.state()).toEqual({ open: true, rows: [...rows, END_CARD.footer] });
    expect(night.flags.has('end-card')).toBe(true);
    // Shown once: on the step again (a reload) the card waits behind the door.
    expect(night.card.stay()).toBe(true);
    night.start(END_STEP);
    night.frame();
    expect(night.card.state()?.open).toBe(false);
    expect(night.drawn.shown).toHaveLength(1);
    // A step that starts and ends before the next frame never shows it.
    const quick = world();
    quick.start(END_STEP);
    quick.start(STORY.last);
    quick.frame();
    expect([quick.drawn.shown, quick.flags.has('end-card')]).toEqual([[], false]);
  });

  it('Stay closes it and keeps the step; E at the flat door opens it again', () => {
    const night = world();
    night.start(END_STEP);
    night.frame();
    expect(night.card.stay()).toBe(true);
    expect(night.card.stay()).toBe(false);
    expect(night.drawn.hidden).toBe(1);
    expect(night.story).toEqual({ objective: END_STEP, completed: [] });
    expect(night.frame(true)).toBe(false);
    expect(night.card.prompt()).toBeNull();
    night.standAt(DOOR_AT, CARD_REACH_M + 0.2);
    night.frame();
    expect(night.card.prompt()).toBeNull();
    night.standAt(DOOR_AT, CARD_REACH_M - 0.2);
    night.me.riding = true;
    night.frame();
    expect(night.card.prompt()).toBeNull();
    night.me.riding = false;
    // The spot where Stay and a cut leave the player, 4 m out, offers the card: the taxi rank's
    // E reaches it as well, but game.ts gives the taxi no E while a week 1 prompt shows.
    night.standAt(DOOR_SPOT);
    expect(night.frame()).toBe(false);
    expect(night.card.prompt()).toBe(END_CARD.door);
    night.standAt(DOOR_AT, CARD_REACH_M - 0.2);
    expect(night.frame()).toBe(false);
    expect(night.card.prompt()).toBe(END_CARD.door);
    expect(night.frame(true)).toBe(true);
    expect(night.card.state()?.open).toBe(true);
    expect(night.card.prompt()).toBeNull();
    expect(night.drawn.shown).toHaveLength(2);
    // While open, every frame holds the input.
    expect(night.frame()).toBe(true);
    // Off the step the door offers nothing.
    night.card.stay();
    night.start('free-time');
    night.frame();
    expect([night.card.prompt(), night.card.state()]).toEqual([null, null]);
    // Nor in a world without the flat.
    const nowhere = world({ door: false });
    nowhere.start(END_STEP);
    nowhere.frame();
    nowhere.card.stay();
    nowhere.standAt(DOOR_SPOT);
    expect([nowhere.frame(true), nowhere.card.prompt()]).toEqual([false, null]);
  });

  it('holds every key while open; Esc stays, E or Enter continues after the calm', () => {
    const night = world();
    night.start(END_STEP);
    night.frame();
    // The listener behind the card (the HUD's Esc, the walk) hears nothing.
    const behind: string[] = [];
    night.keys.addEventListener('keydown', (event) => {
      behind.push((event as KeyboardEvent).code);
    });
    expect(night.press('KeyW').defaultPrevented).toBe(true);
    // The E that opened it, or one held down, does nothing.
    night.press('KeyE');
    night.wait(CALM_S);
    night.press('Enter', { repeat: true });
    expect(night.story.completed).toEqual([]);
    // A browser shortcut passes.
    expect(night.press('KeyE', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(night.press('Escape').defaultPrevented).toBe(true);
    expect(night.card.state()?.open).toBe(false);
    expect(night.story.completed).toEqual([]);
    expect(behind).toEqual(['KeyE']);
    // Closed, the card lets keys by.
    expect(night.press('KeyW').defaultPrevented).toBe(false);
    night.standAt(DOOR_AT, CARD_REACH_M - 0.2);
    night.frame();
    night.frame(true);
    night.wait(CALM_S);
    night.press('Enter');
    expect(night.story.completed).toEqual([END_STEP]);
    expect(night.hours).toEqual([MORNING_HOURS]);
  });

  it('Continue ends the step, then 09:00 and the toast "Week 2 begins."', () => {
    const night = world();
    expect(night.card.advance()).toBe(false);
    night.start(END_STEP);
    night.frame();
    night.drawn.actions?.onContinue();
    expect(night.story).toEqual({ objective: STORY.last, completed: [END_STEP] });
    expect(night.hours).toEqual([MORNING_HOURS]);
    expect(night.drawn.toasts).toEqual([`Week 2 begins. ${END_CARD.toast.note} ${TOAST_S}`]);
    expect(night.card.state()).toBeNull();
    expect(night.card.advance()).toBe(false);
    // The step ended elsewhere (a jump, the QA): the card closes, the clock stays.
    const other = world();
    other.start(END_STEP);
    other.frame();
    other.start(STORY.last);
    expect(other.card.state()).toBeNull();
    expect([other.drawn.hidden, other.hours, other.drawn.toasts]).toEqual([1, [], []]);
  });

  it('has no Continue in a beta build (VITE_DEMO_END=w1): E and Esc stay on Friday', () => {
    const beta = world({ beta: true });
    beta.start(END_STEP);
    beta.frame();
    expect(beta.drawn.shown[0]).toMatchObject({
      beta: true,
      footer: [END_CARD.footer, END_CARD.beta],
    });
    expect(beta.card.state()?.rows.at(-1)).toBe(END_CARD.beta);
    expect(beta.card.advance()).toBe(false);
    beta.wait(CALM_S);
    beta.press('KeyE');
    expect(beta.card.state()?.open).toBe(false);
    expect(beta.story.completed).toEqual([]);
    // Without the flag (tests run without it) Continue works.
    const build = world();
    build.start(END_STEP);
    build.frame();
    expect(build.drawn.shown[0]?.beta).toBe(false);
    expect(build.card.advance()).toBe(true);
  });
});

describe('the end card with the story and the quest log', () => {
  it('holds the week on Stay; Continue counts week 1 and moves the cursor to demo-w2', () => {
    const log = JSON.stringify({ v: 1, finished: W1.slice(0, -1), heard: [], cheated: [] });
    const game = startGame(savedAt(END_STEP, { [QUESTS_KEY]: log }));
    const hours: number[] = [];
    const card = createEndCard(
      {
        container: {} as HTMLElement,
        story: {
          objective: () => game.director.objective()?.id ?? null,
          complete: (id) => game.director.complete(id),
          passed: (id) => game.director.passed(id),
          day: () => game.director.day(),
          onStart: (listener) => game.director.onStart(listener),
        },
        flags: flagsOf(),
        player: () => ({ ...AT.flat, riding: false }),
        flatDoor: () => null,
        setTime: (value) => {
          hours.push(value);
        },
      },
      { keys: null, now: () => 0, view: null, wallet: () => null },
    );
    cards.push(card);
    // The save resumes Friday night at the end card; it opens in the part's next frame.
    game.play(1.2, AT.flat);
    expect(game.director.state()).toMatchObject({ phase: 'active', objective: END_STEP });
    expect(card.update(0.1, false)).toBe(true);
    expect(card.state()?.open).toBe(true);
    expect(game.store.weeksDone()).toBe(0);
    expect(game.store.cursor()).toMatchObject({ step: END_STEP, quest: { id: 'friday-night' } });
    // Stay: the hold. Week 2's doors stay shut.
    expect(card.stay()).toBe(true);
    game.play(1.2, AT.flat);
    expect(game.director.state().objective).toBe(END_STEP);
    expect(game.store.weeksDone()).toBe(0);
    expect(game.store.cursor()?.step).toBe(END_STEP);
    // Continue.
    expect(card.advance()).toBe(true);
    game.play(0.6, AT.flat);
    expect(game.director.state().objective).toBe(STORY.last);
    expect(game.store.weeksDone()).toBe(1);
    expect(game.store.cursor()?.step).toBe('demo-w2');
    expect(hours).toEqual([MORNING_HOURS]);
  });
});

describe('the build that ends after week 1', () => {
  it('ends only with VITE_DEMO_END=w1', () => {
    expect(demoEndsAfterWeek1({ VITE_DEMO_END: 'w1' })).toBe(true);
    expect(demoEndsAfterWeek1({ DEV: true, VITE_DEMO_END: 'w1' })).toBe(true);
    for (const value of [undefined, '', '0', '1', 'true', 'W1', 'w2', ' w1']) {
      expect(demoEndsAfterWeek1({ VITE_DEMO_END: value }), String(value)).toBe(false);
    }
    expect(demoEndsAfterWeek1({ DEV: true })).toBe(false);
  });

  it('reads the env of the running build by default', () => {
    expect(demoEndsAfterWeek1()).toBe(import.meta.env.VITE_DEMO_END === 'w1');
  });
});

/** The files of the end card. */
const FILES = [
  '../src/week1/friday/endcard/index.ts',
  '../src/week1/friday/endcard/view.ts',
  '../src/week1/friday/endcard/lines.data.ts',
  '../src/week1/friday/endcard/endcard.css',
];

describe('the words of the end card', () => {
  /** Every line the card can show, the longest numbers of a full week included. */
  const lines = [
    ...endCardRows(fullWeek(), flagsOf(...ALL)),
    ...endCardRows(null, flagsOf()),
    ...endCardRows(null, flagsOf('coffee-nephew', 'notice-lgtm', 'seal-valid', 'photo')),
    ...endCardFooter(true),
    END_CARD.title,
    END_CARD.continue,
    END_CARD.stay,
    END_CARD.door,
    END_CARD.toast.title,
    END_CARD.toast.note,
  ];

  it('are short, in the house terms and free of week 6 and of real people', () => {
    for (const line of lines) {
      expect(line.length, line).toBeLessThanOrEqual(100);
      expect(line, line).not.toMatch(/\[|\{|placeholder|blockchain|crypto|NIP-?\d|BOLT ?\d/i);
      expect(line, line).not.toMatch(/rudi|submarine|balloon|week 6/i);
      // A receipt, nobody's words: no host speaks on the card.
      expect(line, line).not.toMatch(/gigi|pablo|jin\b/i);
    }
  });

  it("keeps the step's help line true in a beta build too", () => {
    const help = objectives.find((def) => def.id === END_STEP)?.help;
    expect(help?.by).toBe('LGTM');
    expect(help?.line).not.toMatch(/continue|week 2|week two/i);
  });

  it('keep week 6 out of the files and their lines at 100 characters', () => {
    for (const path of FILES) {
      const source = readFileSync(new URL(path, import.meta.url), 'utf8');
      expect(source, path).not.toMatch(/rudi|submarine|balloon/i);
    }
    for (const path of [...FILES, './endcard.test.ts']) {
      readFileSync(new URL(path, import.meta.url), 'utf8')
        .split(/\r?\n/)
        .forEach((line, i) => expect(line.length, `${path}:${i + 1}`).toBeLessThanOrEqual(100));
    }
  });
});
