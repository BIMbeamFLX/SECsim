/**
 * Friday of week 1 (docs/W1-DEMO-SPEC.md rows 22 to 25, 2.7, 3.2): the lock-in names what the
 * heist brought, the brew card goes to the stage, an unbrewed room on Demo Day goes straight to
 * the show, and the show's end cuts to the barbecue at 18:30. There Zé, Pablo and Gigi stand at
 * the grill; E at Zé (or 2, the poncha) ends it, and the cut takes the night to the flat door at
 * 23:00, where the two messages wait. The lock-in's overlay is DOM and stays out: a stand-in view
 * keeps what the room would draw.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BBQ_HOURS,
  BREW_CHOICES,
  createLockin,
  dripSeconds,
  LOCKIN_PROMPT,
  type Lockin,
  type LockinOptions,
  nearAnnexWall,
  openingLines,
  REOPEN_S,
  SHOW_HOURS,
} from '../src/lockin/index';
import { type Line, SHOW, T } from '../src/lockin/rooms/w1';
import { HEIST_LINES, type HeistHaul, heistLines } from '../src/lockin/rooms/w1.heist';
import { advanceShow, createShow, type ShowState, showLines } from '../src/lockin/show';
import type { ViewModel } from '../src/lockin/view';
import { OBJECTIVES, STORY } from '../src/objectives/data';
import { holdsAtFlat } from '../src/objectives/logic';
import { COURTYARD_GRILL, objectives } from '../src/objectives/week1/friday.data';
import { PRICES } from '../src/wallet/prices.data';
import { w1Events } from '../src/week1/events';
import { createW1Flags } from '../src/week1/flags';
import { createFriday } from '../src/week1/friday';
import { ARRIVE_M, BBQ_PLACES, BBQ_STEP, ZE_REACH_M } from '../src/week1/friday/bbq';
import { END_STEP, endCardRows, MORNING_HOURS } from '../src/week1/friday/endcard';
import { END_CARD } from '../src/week1/friday/endcard/lines.data';
import { createKeyLatch, LIVE_GAP_MS } from '../src/week1/friday/keys';
import { FRIDAY_LINES } from '../src/week1/friday/lines.data';
import { CARD_REACH_M, DOOR_REACH_M, NOTES_STEP, SLEEP_ON_IT_S } from '../src/week1/friday/notes';
import type { Week1Context, Week1Cut } from '../src/week1/types';
import { stageNpcs } from './stage-npcs';

const view = vi.hoisted(() => ({ drawn: [] as ViewModel[] }));

vi.mock('../src/lockin/view', () => ({
  PANELS: new Set(['board', 'checker', 'drawer', 'glass', 'book', 'keywall', 'machine']),
  createLockinView: () => ({
    root: { contains: () => false, querySelectorAll: () => [] },
    render: (model: ViewModel) => {
      view.drawn.push(model);
    },
    spin: () => false,
    dispose() {},
  }),
}));

const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  view.drawn.length = 0;
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  });
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('document', { pointerLockElement: null, exitPointerLock() {} });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** What the lock-in asked of the game. */
interface Calls {
  hours: number[];
  days: string[];
  awards: string[];
}

/** A lock-in over a recording game; options override the defaults. */
function boot(options: Partial<LockinOptions> = {}): { lockin: Lockin; calls: Calls } {
  const calls: Calls = { hours: [], days: [], awards: [] };
  const lockin = createLockin({
    container: {} as HTMLElement,
    award: (id) => {
      calls.awards.push(id);
      return true;
    },
    setTime: (hours) => {
      calls.hours.push(hours);
    },
    setDay: (day) => {
      calls.days.push(day);
    },
    ...options,
  });
  return { lockin, calls };
}

const say = (line: Line): string => (line.speaker ? `${line.speaker}: ${line.text}` : line.text);
const lastDrawn = (): ViewModel => view.drawn[view.drawn.length - 1];
const ALL: HeistHaul = { coffee: 'box', adapters: true, ticket: true };
const NONE: HeistHaul = { coffee: null, adapters: false, ticket: false };
const WALL = { x: 148.5, z: 736 };

describe('the lock-in on Friday morning', () => {
  it('names each item the heist brought on the first open, or its stand-in', () => {
    expect(heistLines(ALL)).toEqual([
      HEIST_LINES.coffee.box,
      HEIST_LINES.adapters.fetched,
      HEIST_LINES.ticket.fetched,
    ]);
    expect(heistLines({ ...ALL, coffee: 'nephew' })[0]).toEqual(HEIST_LINES.coffee.nephew);
    expect(heistLines(NONE)).toEqual([
      HEIST_LINES.coffee.missing,
      HEIST_LINES.adapters.missing,
      HEIST_LINES.ticket.missing,
    ]);
    for (const haul of [ALL, NONE, { coffee: 'box', adapters: false, ticket: false } as const]) {
      const { lockin } = boot({ heist: () => haul });
      expect(lockin.debug.open()).toBe(true);
      const lines = lockin.debug.state().lines;
      for (const line of heistLines(haul)) expect(lines).toContain(say(line));
      // The QA script's words: one line each on the coffee, the adapters and the ticket.
      for (const word of ['coffee', 'adapter', 'ticket']) {
        expect(lines.some((line) => line.toLowerCase().includes(word)), word).toBe(true);
      }
      lockin.dispose();
      stored.clear();
    }
    const fetched = boot({ heist: () => ALL }).lockin;
    fetched.debug.open();
    expect(fetched.debug.state().lines.some((line) => line.includes('cargo box'))).toBe(true);
  });

  it('says the items once: a later open says welcome back, without the heist only T.open', () => {
    const { lockin } = boot({ heist: () => ALL });
    lockin.debug.open();
    for (let t = 0; t < 40; t += 0.25) lockin.update(0.25, WALL, false, false);
    lockin.debug.bank();
    lockin.debug.close();
    lockin.debug.open();
    expect(lockin.debug.state().lines).toEqual([say(T.back)]);
    stored.clear();
    // Away before the opening was out: the rest of it follows the welcome back, never lost.
    const early = boot({ heist: () => ALL }).lockin;
    early.debug.open();
    early.debug.bank();
    early.debug.close();
    early.debug.open();
    const rest = openingLines(ALL, null).slice(1).map(say);
    expect(early.debug.state().lines).toEqual([say(T.back), ...rest]);
    stored.clear();
    const bare = boot().lockin;
    bare.debug.open();
    expect(bare.debug.state().lines).toEqual(T.open.map(say));
  });

  it('keeps the room instruction last, after the items and the workshop partner', () => {
    const lines = openingLines(ALL, 'pablo');
    expect(lines).toHaveLength(T.open.length + 4);
    expect(lines.slice(0, T.open.length - 1)).toEqual(T.open.slice(0, -1));
    expect(lines.slice(T.open.length - 1, T.open.length + 2)).toEqual(heistLines(ALL));
    expect(lines[lines.length - 2].text).toContain('Pablo');
    expect(lines[lines.length - 1]).toEqual(T.open[T.open.length - 1]);
    expect(openingLines(null, null)).toEqual([...T.open]);
  });

  it('drips the opening in one line at a time under its instruction, shown from the start', () => {
    const { lockin } = boot({ heist: () => ALL });
    lockin.debug.open();
    const opening = openingLines(ALL, null);
    const instruction = opening[opening.length - 1];
    expect(lastDrawn().lines).toEqual([opening[0], instruction]);
    expect(lastDrawn().pinned).toBe(true);
    for (let t = 0; t < 40; t += 0.25) lockin.update(0.25, WALL, false, false);
    for (const model of view.drawn) {
      expect(model.lines.length).toBeLessThanOrEqual(3);
      // The next step from the first frame on.
      expect(model.lines[model.lines.length - 1]).toEqual(instruction);
    }
    // Every other line stood right above it once, so even a one-line window showed it.
    const above = view.drawn.filter((m) => m.pinned).map((m) => m.lines[m.lines.length - 2]);
    for (const line of opening.slice(0, -1)) expect(above).toContainEqual(line);
    expect(lastDrawn().lines).toEqual(opening.slice(-3));
    expect(lastDrawn().pinned).toBe(false);
    for (const line of opening) {
      expect(dripSeconds(line)).toBeGreaterThanOrEqual(1.5);
      expect(dripSeconds(line)).toBeLessThanOrEqual(3.2);
    }
  });

  it('answers an action at once; the rest of the opening still drips in after it', () => {
    const { lockin } = boot({ heist: () => ALL });
    lockin.debug.open();
    const opening = openingLines(ALL, null);
    const instruction = opening[opening.length - 1];
    for (let t = 0; t < 2; t += 0.25) lockin.update(0.25, WALL, false, false);
    const from = view.drawn.length;
    const said = lockin.debug.examine('clock');
    expect(said.length).toBeGreaterThan(0);
    expect(lastDrawn().lines.map(say)).toEqual(said.slice(-3));
    for (let t = 0; t < 60; t += 0.25) lockin.update(0.25, WALL, false, false);
    const after = view.drawn.slice(from);
    // All three items still came, each the newest line once; the instruction is last again.
    const newest = after.map((m) => m.lines[m.lines.length - (m.pinned ? 2 : 1)]);
    for (const line of heistLines(ALL)) expect(newest).toContainEqual(line);
    expect(after.some((m) => m.pinned)).toBe(true);
    expect(lastDrawn().lines.at(-1)).toEqual(instruction);
    expect(lockin.debug.state().lines).toEqual([...said, ...opening.slice(1).map(say)]);
  });

  it('keeps the line above the pinned instruction on a one-line window', async () => {
    const real = await vi.importActual<typeof import('../src/lockin/view')>('../src/lockin/view');
    const lines = T.open.slice(-3);
    const kept = (pinned: boolean): boolean[] =>
      real
        .roomLines({ lines, pinned, confirm: null })
        .split('</div>')
        .filter(Boolean)
        .map((bubble) => bubble.includes('data-keep'));
    expect(kept(true)).toEqual([false, true, false]);
    expect(kept(false)).toEqual([false, false, false]);
    const css = readFileSync(new URL('../src/lockin/lockin.css', import.meta.url), 'utf8');
    const tiny = css.slice(css.indexOf('@media (max-height: 680px)'));
    const hide = tiny.indexOf('.li-lines[data-room] > :not(:last-child) {');
    const keep = tiny.indexOf('.li-lines[data-room] > [data-keep] {');
    expect(hide).toBeGreaterThan(0);
    expect(keep).toBeGreaterThan(hide);
    expect(tiny.slice(keep, keep + 60)).toContain('display: block;');
  });

  it('offers the stage at two on the brew card and leaves the day to the story', () => {
    expect(BREW_CHOICES).toEqual(['To the stage · 14:00', 'Stay a bit']);
    const { lockin, calls } = boot();
    lockin.debug.open();
    lockin.debug.bank();
    expect(lockin.debug.ship()).toBe(true);
    const card = view.drawn.find((model) => model.confirm !== null)?.confirm;
    expect(card?.choices).toEqual(['To the stage · 14:00', 'Stay a bit']);
    expect(card?.lines.map((line) => line.text)).toContain('A Bitcoin node joins your tech stack.');
    expect(calls.awards).toEqual(['bitcoin-node']);
    expect(lockin.debug.state().mode).toBe('show');
    expect(calls.hours).toEqual([SHOW_HOURS]);
    expect(calls.days).toEqual([]);
  });

  it('goes straight to the show on Demo Day with an unbrewed room, never stuck', () => {
    let due = true;
    const { lockin, calls } = boot({ allowed: () => true, demoDue: () => due });
    // E at the wall: no title card, no room, the stage at two.
    expect(lockin.update(0.1, WALL, true, false)).toBe(true);
    const state = lockin.debug.state();
    expect(state.mode).toBe('show');
    expect(state.room.brewed).toBe(false);
    expect(state.show?.step).toBe('order');
    expect(calls.hours).toEqual([SHOW_HOURS]);
    expect(calls.days).toEqual([]);
    // Every lamp is unlit, so every beat is the bank's; the show still runs to its end.
    const lines: string[] = [];
    for (let i = 0; i < 40 && lockin.debug.state().show?.step !== 'result'; i += 1) {
      lines.push(...(lockin.debug.show(0)?.lines ?? []));
    }
    expect(lockin.debug.state().show?.step).toBe('result');
    expect(lines).toContain(say(SHOW.bankBeat));
    lockin.debug.close();
    // Not due (before Demo Day or after it): the room opens as a room.
    due = false;
    lockin.debug.open();
    expect(lockin.debug.state().mode).toBe('room');
  });

  it('ends the show at the barbecue at 18:30 and counts it', () => {
    expect(SHOW_HOURS).toBe(14);
    expect(BBQ_HOURS).toBe(18.5);
    const { lockin, calls } = boot({ demoDue: () => true });
    lockin.debug.open();
    for (let i = 0; i < 40 && lockin.debug.state().show?.step !== 'result'; i += 1) {
      lockin.debug.show(0);
    }
    expect(lockin.debug.state().show?.choices).toEqual([SHOW.again, SHOW.bbq]);
    lockin.debug.show(1);
    const state = lockin.debug.state();
    expect(state.mode).toBe('closed');
    expect(state.shows).toBe(1);
    expect(calls.hours).toEqual([SHOW_HOURS, BBQ_HOURS]);
  });

  it('ignores a mashed E after a close, and the wall the show sent to the grill', () => {
    const { lockin } = boot({ allowed: () => true });
    expect(lockin.update(0.1, WALL, true, false)).toBe(true);
    lockin.debug.close();
    expect(lockin.update(REOPEN_S - 0.1, WALL, true, false)).toBe(false);
    expect([lockin.debug.state().open, lockin.prompt()]).toEqual([false, null]);
    lockin.update(0.2, WALL, false, false);
    expect(lockin.prompt()).toBe(LOCKIN_PROMPT);
    lockin.dispose();
    // "To the BBQ" leaves the player at the wall until the barbecue's cut: no show replayed.
    const { lockin: show } = boot({ allowed: () => true, demoDue: () => true });
    expect(show.update(0.1, WALL, true, false)).toBe(true);
    for (let i = 0; i < 40 && show.debug.state().show?.step !== 'result'; i += 1) {
      show.debug.show(0);
    }
    show.debug.show(1);
    expect(show.debug.state().mode).toBe('closed');
    show.update(2, WALL, false, false);
    expect(show.update(0.1, WALL, true, false)).toBe(false);
    expect([show.debug.state().shows, show.prompt()]).toEqual([1, null]);
    // Off the wall once, and it is a wall again.
    show.update(0.1, { x: WALL.x + 8, z: WALL.z }, false, false);
    show.update(0.1, WALL, false, false);
    expect(show.prompt()).toBe(LOCKIN_PROMPT);
  });

  it('runs READY smooth on the crate adapters, the drawer first', () => {
    const solved = { boxes: 'self', key: 'self', ledger: 'self', coins: 'self' } as const;
    const ready = (input: { drawer: boolean; adapters?: boolean }): ShowState => {
      const order = createShow({ solved, clanker: null, seed: 'w1', ...input });
      return advanceShow(order, 0);
    };
    expect(showLines(ready({ drawer: false }))).toEqual([SHOW.go, SHOW.zoom]);
    expect(showLines(ready({ drawer: false, adapters: true }))).toEqual([SHOW.go, SHOW.crate]);
    expect(showLines(ready({ drawer: true, adapters: true }))).toEqual([SHOW.go, SHOW.adapter]);
    const glitches = (input: { drawer: boolean; adapters?: boolean }): number =>
      advanceShow(ready(input), 0).glitches;
    expect(glitches({ drawer: false })).toBe(1);
    expect(glitches({ drawer: false, adapters: true })).toBe(0);
  });
});

/** A key press as the window hears it. */
function keydown(code: string, extra: Partial<KeyboardEvent> = {}): Event {
  return Object.assign(new Event('keydown', { cancelable: true }), { code, repeat: false }, extra);
}

/** In front of the flat's door, looking at it: where the cut lands (STORY.resumeFrontM out). */
const DOOR_SPOT = { x: 20, z: 40, yaw: Math.PI / 2 };
/** The door itself, STORY.resumeFrontM behind that spot. */
const DOOR_AT = {
  x: DOOR_SPOT.x - Math.sin(DOOR_SPOT.yaw) * STORY.resumeFrontM,
  z: DOOR_SPOT.z - Math.cos(DOOR_SPOT.yaw) * STORY.resumeFrontM,
};
const CAST = ['ze', 'pablo', 'gigi', 'sandwich'];
const nightHours = objectives.find((def) => def.id === NOTES_STEP)?.hours;
const bbqDef = objectives.find((def) => def.id === BBQ_STEP);
/** Where the barbecue starts, in front of the grill: where a jump to it puts the player. */
const BBQ_START = bbqDef?.startAt ?? { x: 0, z: 0, yaw: 0 };
/** Where the show's "To the BBQ" left the player in the review: the annex wall. */
const AT_WALL = { x: 149.9, z: 735.6 };

/**
 * Friday's part over a recording game: the story is a step id that complete() ends, the NPCs
 * are the staging stand-in, the clock and the keys are the test's, a cut waits for clear().
 * The player stands far off unless a test puts him somewhere.
 */
function friday(options: { door?: boolean } = {}) {
  const npcs = stageNpcs(CAST);
  const listeners = new Set<(id: string) => void>();
  const story = { objective: null as string | null, completed: [] as string[] };
  const me = { x: -500, z: -500, riding: false };
  const paid: string[] = [];
  const entered: string[][] = [];
  const cuts: Week1Cut[] = [];
  /** The running cuts' ends, oldest first. */
  const blacks: (() => void)[] = [];
  const hours: number[] = [];
  const keys = new EventTarget();
  const flags = createW1Flags(null);
  let ms = 0;
  const ctx = {
    npcs: npcs.npcs,
    story: {
      objective: () => story.objective,
      complete(id: string): boolean {
        if (story.objective !== id) return false;
        story.objective = null;
        story.completed.push(id);
        return true;
      },
      passed: (id: string) => story.completed.includes(id),
      day: () => 'friday',
      onStart(listener: (id: string) => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    flags,
    wallet: { pay: (what: string, sats: number) => (paid.push(`${what} ${sats}`), 'paid') },
    player: () => me,
    setTime: (value: number) => hours.push(value),
    enterInterior(entrance: { ids: readonly string[] }): boolean {
      entered.push([...entrance.ids]);
      return true;
    },
    cut(shot: Week1Cut): Promise<void> {
      cuts.push(shot);
      return new Promise((resolve) => {
        blacks.push(resolve);
      });
    },
    events: w1Events,
    flatDoor: () => (options.door === false ? null : DOOR_SPOT),
  } as unknown as Week1Context;
  // The end card draws nothing here and has no wallet (tests/endcard.test.ts covers it).
  const part = createFriday(ctx, {
    keys,
    now: () => ms,
    endCard: { view: null, wallet: () => null, beta: false },
  });
  parts.push(part);
  return {
    part,
    npcs,
    story,
    me,
    paid,
    entered,
    cuts,
    hours,
    flags,
    start(id: string): void {
      story.objective = id;
      for (const listener of [...listeners]) listener(id);
    },
    /** One frame of `s` seconds; `e` is a fresh E. */
    frame(s = 0.016, e = false): boolean {
      ms += s * 1000;
      return part.update(s, e);
    },
    press(code = 'Digit2', extra: Partial<KeyboardEvent> = {}): void {
      keys.dispatchEvent(keydown(code, extra));
    },
    standAt(at: { x: number; z: number }, dx = 0): void {
      me.x = at.x + dx;
      me.z = at.z;
    },
    /** The oldest running cut's black lifts. */
    async clear(): Promise<void> {
      blacks.shift()?.();
      await Promise.resolve();
    },
  };
}

const parts: { dispose(): void }[] = [];

afterEach(() => {
  for (const part of parts.splice(0)) part.dispose();
});

describe("Friday's barbecue and the messages", () => {
  it('keeps the Napfather at the match through the result and clears him for the annex', () => {
    const world = friday();
    world.start('play-match');
    expect(world.npcs.at('sandwich').visible).toBe(true);
    world.start('demo-w1');
    expect(world.npcs.at('sandwich').visible).toBe(false);
    world.start(BBQ_STEP);
    expect(world.npcs.at('sandwich').visible).toBe(true);
    world.start(NOTES_STEP);
    expect(world.npcs.at('sandwich').visible).toBe(false);
  });

  it('stages all four grill guests and restores only the figures it still holds', () => {
    const world = friday();
    const before = CAST.map(world.npcs.at);
    world.start(BBQ_STEP);
    expect(world.part.debug).toBeDefined();
    expect(world.npcs.at('ze').visible).toBe(true);
    for (const place of BBQ_PLACES) {
      expect(world.npcs.at(place.id)).toEqual({ ...place, visible: true, seat: null });
    }
    // Every host clear of the lock-in strip at the annex wall (x 146.5 to 150.5 from z 729.5).
    for (const place of BBQ_PLACES) {
      expect(place.x > 150.5 || place.z < 729.5, place.id).toBe(true);
      const grill = Math.hypot(place.x - COURTYARD_GRILL.x, place.z - COURTYARD_GRILL.z);
      expect(grill, place.id).toBeLessThan(3);
    }
    // A repeat start keeps the state from before the first one.
    world.start(BBQ_STEP);
    // Someone else takes Gigi away: she is theirs now.
    world.npcs.npcs.moveTo('gigi', 1, 2, 0.5);
    world.start(NOTES_STEP);
    expect(world.npcs.at('ze')).toEqual(before[0]);
    expect(world.npcs.at('pablo')).toEqual(before[1]);
    expect(world.npcs.at('gigi')).toMatchObject({ x: 1, z: 2, visible: true });
    world.npcs.calls.length = 0;
    world.start('week-end');
    expect(world.npcs.calls).toEqual([]);
  });

  it('takes the skewer on E at Zé and the poncha on 2; either ends the barbecue', () => {
    const world = friday();
    world.standAt(BBQ_START);
    world.start(BBQ_STEP);
    const ze = world.npcs.at('ze');
    expect(world.frame(0.016, true)).toBe(false);
    expect(world.part.prompt()).toBeNull();
    world.standAt(ze, ZE_REACH_M + 0.2);
    world.frame();
    expect(world.part.prompt()).toBeNull();
    world.standAt(ze, ZE_REACH_M - 0.2);
    world.me.riding = true;
    world.frame();
    expect(world.part.prompt()).toBeNull();
    world.me.riding = false;
    world.frame();
    const prompt = `${FRIDAY_LINES.skewer}   ${FRIDAY_LINES.poncha}`;
    expect(world.part.prompt()).toBe(prompt);
    expect(FRIDAY_LINES.poncha).toBe('2 · Poncha · 3,000 sats');
    expect(world.frame(0.016, true)).toBe(true);
    expect(world.story.completed).toEqual([BBQ_STEP]);
    expect(world.paid).toEqual([]);
    expect(world.part.prompt()).toBeNull();

    const poncha = friday();
    poncha.standAt(BBQ_START);
    poncha.start(BBQ_STEP);
    poncha.standAt(poncha.npcs.at('ze'), 1);
    poncha.frame();
    poncha.press();
    expect(poncha.frame()).toBe(true);
    expect(poncha.story.completed).toEqual([BBQ_STEP]);
    expect(poncha.paid).toEqual([`poncha ${PRICES.poncha.value}`]);
  });

  it('counts a 2 only where it is offered, never later', () => {
    const world = friday();
    world.standAt(BBQ_START);
    world.start(BBQ_STEP);
    world.frame();
    world.press();
    world.frame();
    world.standAt(world.npcs.at('ze'));
    world.frame();
    world.frame();
    expect(world.story.completed).toEqual([]);
    expect(world.part.debug.bbq('poncha')).toBe(true);
    expect(world.paid).toEqual([`poncha ${PRICES.poncha.value}`]);
    expect(world.part.debug.bbq('skewer')).toBe(false);
  });

  it('cuts to the flat door at 23:00, puts the hosts back once the screen is clear', async () => {
    expect(nightHours).toBe(23);
    const world = friday();
    const before = CAST.map(world.npcs.at);
    world.start(BBQ_STEP);
    expect(world.part.act('day-cut')).toBe(false);
    expect(world.part.act('friday-cut')).toBe(true);
    expect(world.cuts).toEqual([{ caption: 'Friday · late', hours: 23, ...DOOR_SPOT }]);
    // The beat ends inside the cut: the hosts wait for the black to lift.
    world.start(NOTES_STEP);
    for (const place of BBQ_PLACES) expect(world.npcs.at(place.id)).toMatchObject(place);
    await world.clear();
    expect(CAST.map(world.npcs.at)).toEqual(before);

    const bare = friday({ door: false });
    expect(bare.part.act('friday-cut')).toBe(true);
    expect([bare.cuts, bare.hours]).toEqual([[], [23]]);
  });

  it('cuts from the show at the annex wall to the grill at 18:30; from a jump it does not', () => {
    expect(bbqDef?.hours).toBe(BBQ_HOURS);
    // The whole lock-in strip at the annex wall is off the start: the show's end always cuts.
    for (let x = 146; x <= 151; x += 0.25) {
      for (let z = 729; z <= 743.5; z += 0.25) {
        if (!nearAnnexWall(x, z)) continue;
        expect(Math.hypot(x - BBQ_START.x, z - BBQ_START.z)).toBeGreaterThan(ARRIVE_M);
      }
    }
    const world = friday();
    world.standAt(AT_WALL);
    world.start(BBQ_STEP);
    // A mashed E goes to the cut, not to Zé or the wall.
    expect(world.frame(0.016, true)).toBe(true);
    const caption = FRIDAY_LINES.bbqCaption;
    expect(world.cuts).toEqual([{ caption, hours: BBQ_HOURS, ...BBQ_START }]);
    expect(world.part.prompt()).toBeNull();
    world.frame();
    expect([world.cuts.length, world.story.completed]).toEqual([1, []]);
    // A jump, ?step= or a reload has put the player at the start already.
    const jumped = friday();
    jumped.standAt(BBQ_START);
    jumped.start(BBQ_STEP);
    expect(jumped.frame()).toBe(false);
    expect(jumped.cuts).toEqual([]);
  });

  it('puts the hosts back only once the last running cut is clear', async () => {
    const world = friday();
    const before = CAST.map(world.npcs.at);
    world.standAt(AT_WALL);
    world.start(BBQ_STEP);
    world.frame();
    // The step ends while the arrival still cuts (the debug skewer), and the night cuts on.
    expect(world.part.debug.bbq('skewer')).toBe(true);
    expect(world.part.act('friday-cut')).toBe(true);
    world.start(NOTES_STEP);
    const captions = world.cuts.map((shot) => shot.caption);
    expect(captions).toEqual([FRIDAY_LINES.bbqCaption, FRIDAY_LINES.cutCaption]);
    await world.clear();
    for (const place of BBQ_PLACES) expect(world.npcs.at(place.id)).toMatchObject(place);
    await world.clear();
    expect(CAST.map(world.npcs.at)).toEqual(before);
  });

  it('offers the messages at the flat door at night; E opens the bedroom', () => {
    const world = friday();
    world.standAt(DOOR_SPOT);
    world.frame();
    expect(world.part.prompt()).toBeNull();
    world.start(NOTES_STEP);
    world.frame();
    expect(world.part.prompt()).toBe(FRIDAY_LINES.read);
    expect(FRIDAY_LINES.read).toBe('E · Read the messages');
    expect(world.frame(0.016, true)).toBe(true);
    expect(world.entered).toEqual([['friday-bedroom']]);
    expect(world.story.completed).toEqual([]);
    world.standAt(DOOR_AT, DOOR_REACH_M + 0.1);
    world.frame();
    expect(world.part.prompt()).toBeNull();
  });

  it('ends on both seals, sets seal-valid for the one that fits, and ends on notes-done', () => {
    const world = friday();
    w1Events.emit('seal-checked', { i: 1, valid: true });
    expect(world.flags.list()).toEqual([]);
    world.start(NOTES_STEP);
    w1Events.emit('seal-checked', { i: '0', valid: false });
    w1Events.emit('seal-checked', { i: 0, valid: false });
    w1Events.emit('seal-checked', { i: 0, valid: false });
    expect(world.story.completed).toEqual([]);
    expect(world.flags.list()).toEqual([]);
    w1Events.emit('seal-checked', { i: 1, valid: true });
    expect(world.story.completed).toEqual([NOTES_STEP]);
    expect(world.flags.list()).toEqual(['seal-valid']);

    const done = friday();
    done.start(NOTES_STEP);
    w1Events.emit('notes-done');
    expect(done.story.completed).toEqual([NOTES_STEP]);

    const debug = friday();
    expect(debug.part.debug.seal(0)).toBe(false);
    debug.start(NOTES_STEP);
    expect([debug.part.debug.seal(0), debug.part.debug.seal(1)]).toEqual([true, true]);
    expect(debug.story.completed).toEqual([NOTES_STEP]);
    expect(debug.flags.list()).toEqual(['seal-valid']);
  });

  it("reads the merged bedroom as it tells: P4's seals in their order, then notes-done", () => {
    // interiors/encounters.ts on feature/w1-demo: message 1 (i 0) does not fit, message 2 does;
    // each seal is told once a visit, both seen it adds notes-done { slept: false }.
    const world = friday();
    world.start(NOTES_STEP);
    w1Events.emit('seal-checked', { i: 1, valid: true });
    w1Events.emit('seal-checked', { i: 0, valid: false });
    w1Events.emit('notes-done', { slept: false });
    expect(world.story.completed).toEqual([NOTES_STEP]);
    expect(world.flags.list()).toEqual(['seal-valid']);
    const seals = endCardRows(null, world.flags).find((row) => row.startsWith('Seals checked'));
    expect(seals).toBe('Seals checked: two messages.');
    world.flags.set('notice');
    expect(endCardRows(null, world.flags)).toContain(
      "Seals checked: BrainOrb's notice, two messages.",
    );
    // "Sleep on it" in the room: the step ends, no seal is claimed.
    const slept = friday();
    slept.start(NOTES_STEP);
    w1Events.emit('notes-done', { slept: true });
    expect([slept.story.completed, slept.flags.list()]).toEqual([[NOTES_STEP], []]);
  });

  it('leaves the messages to LGTM, not the flat; after them the night is free', () => {
    const def = (id: string) => objectives.find((entry) => entry.id === id);
    // The Old Town rank's E reaches the spot a reload resumes at; game.ts gives the taxi no E
    // while the door's prompt shows, so no flat hold (and no Sunday dinner lines) is needed.
    expect(def(NOTES_STEP)?.leash).toBe('lgtm');
    expect(holdsAtFlat(OBJECTIVES, NOTES_STEP)).toBe(false);
    // After them nothing calls the player back: the beta card's promise holds.
    expect(def(END_STEP)?.leash).toBeUndefined();
    for (const id of [BBQ_STEP, END_STEP]) expect(holdsAtFlat(OBJECTIVES, id), id).toBe(false);
    expect(END_CARD.beta).toContain('Friday night is yours');
    // E at the door: the messages' and the card's reach take in the spot the cut lands at and
    // Stay leaves the player at; the door wins E there over the Old Town rank (game.ts).
    expect(CARD_REACH_M).toBe(DOOR_REACH_M);
    expect(STORY.resumeFrontM).toBeLessThan(CARD_REACH_M);
  });

  it('offers 2 · Sleep on it at the door after 30 s; it ends the step', () => {
    const world = friday();
    world.start(NOTES_STEP);
    world.standAt(DOOR_SPOT);
    world.frame(SLEEP_ON_IT_S - 1);
    expect(world.part.prompt()).toBe(FRIDAY_LINES.read);
    world.press();
    world.frame();
    expect(world.story.completed).toEqual([]);
    world.frame(1);
    world.frame();
    expect(world.part.prompt()).toBe(`${FRIDAY_LINES.read}   ${FRIDAY_LINES.sleepOnIt}`);
    world.press();
    expect(world.frame()).toBe(true);
    expect(world.story.completed).toEqual([NOTES_STEP]);
    expect(world.entered).toEqual([]);

    const early = friday();
    expect(early.part.debug.sleepOnIt()).toBe(false);
    early.start(NOTES_STEP);
    expect(early.part.debug.sleepOnIt()).toBe(true);
    expect(early.story.completed).toEqual([NOTES_STEP]);
  });

  it('ends on the end card: no placeholder left, its debug calls reach the card', () => {
    const world = friday();
    expect(world.part.stubs).toBeUndefined();
    const { endCard, stay } = world.part.debug;
    expect([endCard(), world.part.debug.continue(), stay()]).toEqual([null, false, false]);
    world.start(END_STEP);
    // It opens in the next frame and holds the input; closed, it waits behind the flat door.
    expect(world.frame()).toBe(true);
    expect(endCard()?.open).toBe(true);
    expect(world.frame()).toBe(true);
    expect(stay()).toBe(true);
    world.standAt(DOOR_AT, CARD_REACH_M - 0.2);
    expect(world.frame()).toBe(false);
    expect(world.part.prompt()).toBe(END_CARD.door);
    expect(world.part.debug.continue()).toBe(true);
    expect(world.story.completed).toEqual([END_STEP]);
    expect(world.hours).toEqual([MORNING_HOURS]);
    expect(world.part.chip?.()).toBeNull();
  });
});

describe('the second key of Friday', () => {
  it('counts a press once, in the next running frame', () => {
    let ms = 0;
    const keys = new EventTarget();
    const latch = createKeyLatch('Digit2', keys, () => ms);
    const press = (extra: Partial<KeyboardEvent> = {}, code = 'Digit2'): void => {
      keys.dispatchEvent(keydown(code, extra));
    };
    const take = (gap = 16): boolean => {
      ms += gap;
      return latch.take();
    };
    // A press before the first frame waits for no frame: dropped.
    press();
    expect(take()).toBe(false);
    press();
    expect([take(), take()]).toEqual([true, false]);
    // While the island stands still (the menu, a card, a cut), a press is dropped.
    press();
    expect(take(LIVE_GAP_MS + 1)).toBe(false);
    for (const extra of [{ repeat: true }, { ctrlKey: true }, { altKey: true }]) {
      press(extra);
      expect(take(), JSON.stringify(extra)).toBe(false);
    }
    press({}, 'Digit1');
    expect(take()).toBe(false);
    // A key something else already used is not ours.
    const used = keydown('Digit2');
    used.preventDefault();
    keys.dispatchEvent(used);
    expect(take()).toBe(false);
    latch.dispose();
    press();
    expect(take()).toBe(false);
  });
});

/** The files of Friday's part and its lock-in lines. */
const FRIDAY_FILES = [
  '../src/lockin/rooms/w1.heist.ts',
  '../src/week1/friday/index.ts',
  '../src/week1/friday/bbq.ts',
  '../src/week1/friday/notes.ts',
  '../src/week1/friday/keys.ts',
  '../src/week1/friday/lines.data.ts',
  '../src/objectives/week1/friday.data.ts',
];

describe('the words of Friday', () => {
  const lines: Line[] = [
    ...Object.values(HEIST_LINES).flatMap((item) => Object.values(item)),
    ...openingLines(ALL, 'pablo').slice(-2, -1),
    ...openingLines(ALL, 'jin').slice(-2, -1),
    SHOW.crate,
  ];

  it('are short, in the house words and free of week 6', () => {
    const banned = /\[|placeholder|blockchain|crypto|NIP-?\d|BOLT ?\d/i;
    const offTone =
      /\b(escape|trapped|prison|jail|cell|kill|weapon|gun|shoot|fight|attack|bomb|blood)/i;
    expect(lines).toHaveLength(10);
    for (const line of lines) {
      expect(line.text.length, line.text).toBeLessThanOrEqual(90);
      expect(line.text, line.text).not.toMatch(banned);
      expect(line.text, line.text).not.toMatch(offTone);
      expect(line.text, line.text).not.toMatch(/rudi|submarine|balloon/i);
    }
  });

  it('name the keys and the price in the prompts, the night in the caption', () => {
    expect(FRIDAY_LINES).toEqual({
      skewer: 'E · Grab a skewer',
      poncha: '2 · Poncha · 3,000 sats',
      read: 'E · Read the messages',
      sleepOnIt: '2 · Sleep on it',
      bbqCaption: "Friday · 18:30 · grill o'clock",
      cutCaption: 'Friday · late',
    });
  });

  it('keep week 6 out of the Friday code', () => {
    for (const path of FRIDAY_FILES) {
      const source = readFileSync(new URL(path, import.meta.url), 'utf8');
      expect(source, path).not.toMatch(/rudi|submarine|balloon/i);
    }
  });

  it('keep source lines at 100 characters', () => {
    for (const path of [...FRIDAY_FILES, './friday.test.ts']) {
      readFileSync(new URL(path, import.meta.url), 'utf8')
        .split(/\r?\n/)
        .forEach((line, i) => expect(line.length, `${path}:${i + 1}`).toBeLessThanOrEqual(100));
    }
  });
});
