/**
 * What one sync of the quest log decides (src/quests/index.ts, decide): which objective a signal
 * ends, which steps the log takes over from the director, and when the log moves the director;
 * and what the goal chip shows (goalChip). Pure: fake facts in, actions or a chip out.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FOUND_GIVEN } from '../src/collectibles/data';
import { VENUES } from '../src/missions/progress';
import {
  type Action,
  type ChipAt,
  decide,
  type DirectorAt,
  type Facts,
  type GoalChip,
  goalChip,
  owedRewards,
  shownLog,
  venueGoal,
  venueNr,
} from '../src/quests';
import { EMPTY_LOG, rewardHeard } from '../src/quests/log';
import { QUESTS } from '../src/quests/quests.data';
import { migrate, STORY_STEPS } from '../src/quests/migrate';
import type { QuestState, Week } from '../src/quests/types';

/** A log whose cursor stands at this step: a story step, or the phone's Demo Day of a week. */
function logAt(step: string): QuestState {
  const demo = /^demo-w([2-6])$/.exec(step);
  const state = demo ? migrate('free-time', Number(demo[1]) - 1) : migrate(step, 0);
  if (!state) throw new Error(`no log for ${step}`);
  return state;
}

/** Facts of a game in which nothing has happened, with the reads of the room counted. */
function facts(over: Partial<Facts> = {}): Facts & { roomReads: number } {
  const base: Facts & { roomReads: number } = {
    roomReads: 0,
    owned: () => [],
    talk: () => null,
    tableOpen: () => false,
    shortcut: () => false,
    shows(): number {
      base.roomReads += 1;
      return 0;
    },
    ...over,
  };
  return base;
}

const active = (objective: string): DirectorAt => ({ phase: 'active', objective });
const seenAll: ReadonlySet<string> = new Set([...STORY_STEPS, 'free-time']);

describe('signals to the director', () => {
  it('ends an objective only when it is active and the last step of its quest', () => {
    const radio = facts({ owned: () => ['meshtastic'] });
    expect(decide(logAt('play-match'), radio, active('play-match'), seenAll)).toEqual<Action[]>([
      { type: 'complete', id: 'play-match' },
    ]);
    expect(decide(logAt('play-match'), facts(), active('play-match'), seenAll)).toEqual([]);
    // The way to the cowork is the kick-off's first step: the talk does not end it.
    const kickoff = facts({ talk: (id) => (id === 'kickoff' ? 'played' : null) });
    expect(decide(logAt('go-to-cowork'), kickoff, active('go-to-cowork'), seenAll)).toEqual([]);
    // Not while its beat plays, and not before the story runs.
    expect(decide(logAt('play-match'), radio, { phase: 'beat', objective: null }, seenAll))
      .toEqual([]);
    expect(decide(logAt('play-match'), radio, { phase: 'idle', objective: null }, seenAll))
      .toEqual([]);

    expect(decide(logAt('hear-kickoff'), kickoff, active('hear-kickoff'), seenAll)).toEqual<
      Action[]
    >([{ type: 'complete', id: 'hear-kickoff' }]);
    expect(decide(logAt('hear-kickoff'), facts(), active('hear-kickoff'), seenAll)).toEqual([]);
    // Mapsky's pitch is no signal of the kick-off.
    const pitch = facts({ talk: (id) => (id === 'pitch' ? 'played' : null) });
    expect(decide(logAt('hear-kickoff'), pitch, active('hear-kickoff'), seenAll)).toEqual([]);

    const node = facts({ owned: () => ['meshtastic', 'bitcoin-node'] });
    expect(decide(logAt('lock-in'), node, active('lock-in'), seenAll)).toEqual<Action[]>([
      { type: 'complete', id: 'lock-in' },
    ]);
    expect(decide(logAt('lock-in'), radio, active('lock-in'), seenAll)).toEqual([]);
    // The first show of the lock-in ends week 1's Demo Day, a director step.
    const shown = facts({ shows: () => 1 });
    expect(decide(logAt('demo-w1'), shown, active('demo-w1'), seenAll)).toEqual<Action[]>([
      { type: 'complete', id: 'demo-w1' },
    ]);
    expect(decide(logAt('demo-w1'), facts(), active('demo-w1'), seenAll)).toEqual([]);
    // Sunday's steps end by reaching them, never by a signal.
    expect(decide(logAt('dinner'), node, active('dinner'), seenAll)).toEqual([]);
  });

  it('waits for the closed table before the match counts', () => {
    const open = facts({ owned: () => ['meshtastic'], tableOpen: () => true });
    expect(decide(logAt('play-match'), open, active('play-match'), seenAll)).toEqual([]);
    // The lock-in's reward does not wait for the table.
    const node = facts({ owned: () => ['bitcoin-node'], tableOpen: () => true });
    expect(decide(logAt('lock-in'), node, active('lock-in'), seenAll)).toHaveLength(1);
  });
});

describe('the director to the log', () => {
  it('finishes the steps before the active objective, in order', () => {
    expect(decide(EMPTY_LOG, facts(), active('dinner'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'ride-to-flat', how: 'played' },
      { type: 'finish', step: 'catch-key', how: 'played' },
    ]);
    expect(decide(logAt('dinner'), facts(), active('dinner'), seenAll)).toEqual([]);
  });

  it('logs a skipped kick-off and a match LGTM won as heard', () => {
    const skipped = facts({ talk: () => 'heard' });
    const kickoff = logAt('hear-kickoff');
    expect(decide(kickoff, skipped, active('to-lido'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'hear-kickoff', how: 'heard' },
    ]);
    const watched = facts({ talk: () => 'played' });
    expect(decide(kickoff, watched, active('to-lido'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'hear-kickoff', how: 'played' },
    ]);
    const lgtm = facts({ shortcut: (quest) => quest.id === 'welcome-match' });
    expect(decide(logAt('play-match'), lgtm, active('demo-w1'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'play-match', how: 'shortcut' },
    ]);
    // A match the director never ran in this session is heard, whatever the losses say.
    const resumed = new Set(['demo-w1']);
    expect(decide(logAt('play-match'), lgtm, active('demo-w1'), resumed)).toEqual<Action[]>([
      { type: 'finish', step: 'play-match', how: 'heard' },
    ]);
    // LGTM plays the match, not the way to the cowork.
    expect(decide(logAt('go-to-cowork'), lgtm, active('hear-kickoff'), seenAll)).toEqual<
      Action[]
    >([{ type: 'finish', step: 'go-to-cowork', how: 'played' }]);
    expect(decide(logAt('play-match'), facts(), active('demo-w1'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'play-match', how: 'played' },
    ]);
  });

  it('logs a step the director never ran in this session as heard', () => {
    // The default start at the cowork: Sunday was skipped.
    const seen = new Set(['go-to-cowork']);
    expect(decide(EMPTY_LOG, facts(), active('go-to-cowork'), seen)).toEqual<Action[]>(
      ['ride-to-flat', 'catch-key', 'dinner', 'sleep'].map((step) => ({
        type: 'finish',
        step,
        how: 'heard',
      })),
    );
    // A reload during the ride resumes at the door: only the ride is heard.
    const door = new Set(['catch-key', 'dinner']);
    expect(decide(EMPTY_LOG, facts(), active('dinner'), door)).toEqual<Action[]>([
      { type: 'finish', step: 'ride-to-flat', how: 'heard' },
      { type: 'finish', step: 'catch-key', how: 'played' },
    ]);
  });

  it('finishes nothing and jumps nowhere while the story is idle or in a beat', () => {
    const everything = facts({
      owned: () => ['meshtastic', 'bitcoin-node'],
      talk: () => 'played',
    });
    for (const phase of ['idle', 'beat', 'done'] as const) {
      const director: DirectorAt = { phase, objective: null };
      for (const step of [...STORY_STEPS, 'demo-w1', 'demo-w4']) {
        expect(decide(logAt(step), everything, director, seenAll), `${phase} ${step}`).toEqual([]);
      }
    }
  });
});

describe('the log to the director', () => {
  it('jumps the director to the step the log is at, never back', () => {
    // A cheat ended the quest: the log is ahead.
    expect(decide(logAt('lock-in'), facts(), active('go-to-cowork'), seenAll)).toEqual<Action[]>([
      { type: 'jump', id: 'lock-in' },
    ]);
    expect(decide(logAt('demo-w1'), facts(), active('to-lido'), seenAll)).toEqual<Action[]>([
      { type: 'jump', id: 'demo-w1' },
    ]);
    // The log is past the story: free time.
    expect(decide(logAt('demo-w2'), facts(), active('to-lido'), seenAll)).toEqual<Action[]>([
      { type: 'jump', id: 'free-time' },
    ]);
    expect(decide(logAt('demo-w4'), facts(), active('sleep'), seenAll)).toEqual<Action[]>([
      { type: 'jump', id: 'free-time' },
    ]);
    const all = migrate('free-time', 6);
    if (!all) throw new Error('no log');
    expect(decide(all, facts(), active('lock-in'), seenAll)).toEqual<Action[]>([
      { type: 'jump', id: 'free-time' },
    ]);
    expect(decide(all, facts(), active('free-time'), seenAll)).toEqual([]);
    // A ride needs its start: the log moves the director to the step that starts it, as a
    // reload does (STORY.resumeAs), and no further while that step runs.
    expect(decide(logAt('follow-rabbit'), facts(), active('to-lido'), seenAll)).toEqual<
      Action[]
    >([{ type: 'jump', id: 'rent-kick' }]);
    expect(decide(logAt('follow-rabbit'), facts(), active('rent-kick'), seenAll)).toEqual([]);
    // The director ahead of the log is no reason to jump: the log catches up instead.
    const back = decide(logAt('bedside-notes'), facts(), active('free-time'), seenAll);
    expect(back.map((action) => action.type)).toEqual(['finish', 'finish']);
    expect(decide(logAt('demo-w2'), facts(), active('free-time'), seenAll)).toEqual([]);
  });
});

describe('the show of the lock-in', () => {
  it('ends the week 1 Demo Day only while the director runs it', () => {
    const shown = facts({ shows: () => 1, owned: () => ['meshtastic', 'bitcoin-node'] });
    const demo = logAt('demo-w1');
    expect(decide(demo, shown, active('demo-w1'), seenAll)).toEqual<Action[]>([
      { type: 'complete', id: 'demo-w1' },
    ]);
    // Not in a beat, not while idle: the director follows the log instead.
    expect(decide(demo, shown, { phase: 'idle', objective: null }, seenAll)).toEqual([]);
    expect(decide(demo, shown, { phase: 'beat', objective: null }, seenAll)).toEqual([]);
    // The brew ends the lock-in alone; the show counts at the next step.
    expect(decide(logAt('lock-in'), shown, active('lock-in'), seenAll)).toEqual<Action[]>([
      { type: 'complete', id: 'lock-in' },
    ]);
    // Once the director has moved on, the log takes the Demo Day as played.
    expect(decide(demo, shown, active('bbq-friday'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'demo-w1', how: 'played' },
    ]);
    // A show does not end a later week.
    expect(decide(logAt('demo-w2'), shown, active('free-time'), seenAll)).toEqual([]);
  });

  it('reads the room only while the Demo Day of week 1 is the current step', () => {
    for (const step of [...STORY_STEPS, 'demo-w2', 'demo-w6']) {
      if (step === 'demo-w1') continue;
      const game = facts();
      decide(logAt(step), game, active(/^demo-w[2-6]$/.test(step) ? 'free-time' : step), seenAll);
      expect(game.roomReads, step).toBe(0);
    }
    const game = facts();
    decide(logAt('demo-w1'), game, active('demo-w1'), seenAll);
    expect(game.roomReads).toBe(1);
  });
});

describe('the log the logbook draws', () => {
  const beat = (id: string | null): DirectorAt & { beat: string | null } => ({
    phase: 'beat',
    objective: null,
    beat: id,
  });

  it('shows the step a running beat ends as done, without changing the log', () => {
    const state = logAt('play-match');
    const shown = shownLog(state, facts(), beat('won'), seenAll);
    expect(shown.finished).toEqual([...state.finished, 'play-match']);
    expect(shown.heard).toEqual([]);
    expect(state.finished).not.toContain('play-match');
    // It is stamped as the log will stamp it: LGTM's win is heard, with its line.
    const lgtm = facts({ shortcut: (quest) => quest.id === 'welcome-match' });
    expect(shownLog(state, lgtm, beat('won'), seenAll)).toMatchObject({
      heard: ['play-match'],
      shortcut: ['play-match'],
    });
  });

  it('is the log itself outside a beat and where the beat is not the current step', () => {
    const state = logAt('play-match');
    expect(shownLog(state, facts(), { ...active('play-match'), beat: null }, seenAll)).toBe(state);
    expect(shownLog(state, facts(), { phase: 'idle', objective: null, beat: null }, seenAll))
      .toBe(state);
    // A beat of another step (the log is behind or ahead) shows nothing early.
    expect(shownLog(state, facts(), beat('pablo'), seenAll)).toBe(state);
    expect(shownLog(state, facts(), beat('no-such-beat'), seenAll)).toBe(state);
    expect(shownLog(logAt('demo-w2'), facts(), beat('won'), seenAll)).toEqual(logAt('demo-w2'));
  });
});

describe('the venue of the current Demo Day', () => {
  it('names the place of weeks 2 to 6 and none in week 1 or at the end', () => {
    for (const step of [...STORY_STEPS, 'demo-w1']) expect(venueNr(logAt(step)), step).toBeNull();
    for (let week = 2; week <= 6; week += 1) {
      expect(venueNr(logAt(`demo-w${week}`))).toBe(VENUES[week - 1]);
    }
    expect(venueNr(logAt('demo-w2'))).toBe(9);
    expect(venueNr(migrate('free-time', 6) ?? EMPTY_LOG)).toBeNull();
  });

  it('gives the taxi the venue itself as its goal, also off the road and in week 1', () => {
    const bank = { x: 574.6, z: 1104.35 };
    const bar = { x: 320, z: 1268.6 };
    const city = (week: Week): { x: number; z: number } | null =>
      week === 3 ? bank : week === 4 ? bar : null;
    const third = { nr: 4, name: 'W3 · The bank run', ...bank };
    expect(venueGoal(logAt('demo-w3'), city)).toEqual(third);
    expect(venueGoal(logAt('demo-w4'), city)).toEqual({ nr: 4, name: 'W4 · Bank shot', ...bar });
    // No place in this world and the end: the taxi has no goal of the log's.
    expect(venueGoal(logAt('demo-w5'), city)).toBeNull();
    // Week 1: the show of the lock-in, at the cowork (location 2), carries the goal tag too.
    const cowork = { x: 150, z: 740 };
    expect(venueGoal(logAt('demo-w1'), (week) => (week === 1 ? cowork : null)))
      .toEqual({ nr: VENUES[0], name: 'W1 · Demo Day', ...cowork });
    expect(venueGoal(logAt('demo-w1'), () => null)).toBeNull();
    expect(venueGoal(logAt('play-match'), () => bank)).toBeNull();
    expect(venueGoal(migrate('free-time', 6) ?? EMPTY_LOG, () => bank)).toBeNull();
  });
});

describe('the goal chip', () => {
  /** The story's objective with its route, as the HUD got it before the log existed. */
  const routed: GoalChip = {
    text: 'Beat Pablo once',
    distanceM: 40,
    x: 150,
    z: 730,
    next: 'Left in 20 m',
    nextKind: 'left',
    aim: { x: 151, z: 731 },
  };
  /** The director's last objective has no target. */
  const freeTime: GoalChip = { text: 'Free time', distanceM: Number.NaN };
  const street: GoalChip = { text: 'Walk to the street', distanceM: 14, x: 10, z: 20 };
  const lido = { x: -1671, z: 2353.6 };
  /** A world that has the Lido and no other venue. */
  const venue = (week: Week): { x: number; z: number } | null => (week === 2 ? lido : null);
  const allDone = migrate('free-time', 6) ?? EMPTY_LOG;

  /** The chip for a log, with the player at the origin unless said otherwise. */
  function chip(state: QuestState, over: Partial<ChipAt>): GoalChip | null {
    const where: ChipAt = {
      routed: null,
      objective: null,
      at: { x: 0, z: 0 },
      muted: false,
      street: false,
      ...over,
    };
    return goalChip(state, where, venue);
  }

  it('0: leads to the street first after a refused taxi call', () => {
    const where = { routed: street, objective: 'free-time', street: true };
    expect(chip(logAt('demo-w2'), where)).toEqual(street);
    expect(chip(logAt('demo-w1'), where)).toEqual(street);
    expect(chip(allDone, where)).toEqual(street);
  });

  it('1: shows the routed story objective while the story chain runs', () => {
    expect(chip(logAt('play-match'), { routed, objective: 'play-match' })).toEqual(routed);
    // In a beat and before the story starts the game falls back to its own line.
    expect(chip(logAt('play-match'), { routed: null, objective: null })).toBeNull();
    expect(chip(logAt('demo-w2'), { routed: null, objective: null })).toBeNull();
    // A log that is ahead waits for the director's jump: the chip stays with the director.
    expect(chip(logAt('demo-w2'), { routed, objective: 'lock-in' })).toEqual(routed);
  });

  it('2: names the Demo Day once the story chain has ended, with the way to its place', () => {
    const where = { routed: freeTime, objective: 'free-time' };
    expect(chip(logAt('demo-w1'), { ...where, at: { x: 148.6, z: 726 } })).toEqual({
      text: 'W1 · Demo Day',
      distanceM: 10,
      x: 148.6,
      z: 736,
    });
    const second = chip(logAt('demo-w2'), where);
    expect(second).toMatchObject({ text: 'W2 · The Lido ban', ...lido });
    expect(second?.distanceM).toBeCloseTo(Math.hypot(lido.x, lido.z), 6);
    // No turn hints: the chip shows the straight distance, not a route.
    expect(second).not.toHaveProperty('next');
    expect(second).not.toHaveProperty('aim');
  });

  it('2: is text only where the world has no place for the Demo Day', () => {
    const third = chip(logAt('demo-w3'), { routed: freeTime, objective: 'free-time' });
    expect(third).toEqual({ text: 'W3 · The bank run', distanceM: Number.NaN });
  });

  it('3: shows the free-time line once all six weeks are done', () => {
    expect(chip(allDone, { routed: freeTime, objective: 'free-time' })).toEqual(freeTime);
  });

  it('keeps its text and loses distance and needle while muted', () => {
    const quiet = { muted: true };
    expect(chip(logAt('play-match'), { ...quiet, routed, objective: 'play-match' })).toEqual({
      text: routed.text,
      distanceM: Number.NaN,
    });
    const ended = { ...quiet, routed: freeTime, objective: 'free-time' };
    expect(chip(logAt('demo-w2'), ended)).toEqual({
      text: 'W2 · The Lido ban',
      distanceM: Number.NaN,
    });
    expect(chip(logAt('demo-w2'), { ...ended, routed: street, street: true })).toEqual({
      text: street.text,
      distanceM: Number.NaN,
    });
    expect(chip(logAt('play-match'), { ...quiet, routed: null, objective: null })).toBeNull();
  });
});

describe('owed rewards', () => {
  it('lists the rewards of finished quests that are not on the shelf, once each', () => {
    expect(owedRewards(EMPTY_LOG, [])).toEqual([]);
    expect(owedRewards(logAt('to-lido'), [])).toEqual([]);
    expect(owedRewards(logAt('demo-w1'), ['meshtastic', 'bitcoin-node'])).toEqual([]);
    expect(owedRewards(logAt('demo-w1'), [])).toEqual(['bitcoin-node', 'meshtastic']);
    // A quest still open owes nothing: the radio comes with the won match, not before.
    expect(owedRewards(logAt('play-match'), [])).toEqual(['bitcoin-node']);
  });
});

describe('the card of a handed-out reward', () => {
  it('says the crew handed it over when its quest ended heard, not played', () => {
    for (const id of ['meshtastic', 'bitcoin-node']) {
      const quest = QUESTS.find((item) => item.reward === id);
      if (!quest) throw new Error(`no quest gives ${id}`);
      const played: QuestState = { ...EMPTY_LOG, finished: [...quest.steps] };
      const cheated: QuestState = { ...played, heard: [...quest.steps] };
      expect(rewardHeard(played, id)).toBe(false);
      expect(rewardHeard(cheated, id)).toBe(true);
      expect(rewardHeard(EMPTY_LOG, id)).toBe(false);
    }
    expect(FOUND_GIVEN).not.toMatch(/won|brewed/i);
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(game).toContain('rewardHeard(questStore.state, item.id) ? FOUND_GIVEN : item.foundAt');
  });
});
