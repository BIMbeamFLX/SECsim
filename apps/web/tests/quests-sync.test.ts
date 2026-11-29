/**
 * What one sync of the quest log decides (src/quests/index.ts, decide): which objective a signal
 * ends, which steps the log takes over from the director, and when the log moves the director.
 * Pure: fake facts in, a list of actions out.
 */
import { describe, expect, it } from 'vitest';
import { VENUES } from '../src/missions/progress';
import { type Action, decide, type DirectorAt, type Facts, venueNr } from '../src/quests';
import { EMPTY_LOG } from '../src/quests/log';
import { migrate, STORY_STEPS } from '../src/quests/migrate';
import type { QuestState } from '../src/quests/types';

/** A log whose cursor stands at this step: a story step, or the Demo Day of a week. */
function logAt(step: string): QuestState {
  const demo = /^demo-w(\d)$/.exec(step);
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
    // The way to the cowork is the quest's first step: the radio does not end it.
    expect(decide(logAt('go-to-cowork'), radio, active('go-to-cowork'), seenAll)).toEqual([]);
    // Not while its beat plays, and not before the story runs.
    expect(decide(logAt('play-match'), radio, { phase: 'beat', objective: null }, seenAll))
      .toEqual([]);
    expect(decide(logAt('play-match'), radio, { phase: 'idle', objective: null }, seenAll))
      .toEqual([]);

    const pitch = facts({ talk: (id) => (id === 'pitch' ? 'played' : null) });
    expect(decide(logAt('hear-pitch'), pitch, active('hear-pitch'), seenAll)).toEqual<Action[]>([
      { type: 'complete', id: 'hear-pitch' },
    ]);
    expect(decide(logAt('hear-pitch'), facts(), active('hear-pitch'), seenAll)).toEqual([]);
    // The money talk is no signal of the pitch.
    const money = facts({ talk: (id) => (id === 'money' ? 'played' : null) });
    expect(decide(logAt('hear-pitch'), money, active('hear-pitch'), seenAll)).toEqual([]);

    const node = facts({ owned: () => ['meshtastic', 'bitcoin-node'] });
    expect(decide(logAt('lock-in'), node, active('lock-in'), seenAll)).toEqual<Action[]>([
      { type: 'complete', id: 'lock-in' },
    ]);
    expect(decide(logAt('lock-in'), radio, active('lock-in'), seenAll)).toEqual([]);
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

  it('logs a skipped pitch and a match LGTM won as heard', () => {
    const skipped = facts({ talk: () => 'heard' });
    expect(decide(logAt('hear-pitch'), skipped, active('lock-in'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'hear-pitch', how: 'heard' },
    ]);
    const watched = facts({ talk: () => 'played' });
    expect(decide(logAt('hear-pitch'), watched, active('lock-in'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'hear-pitch', how: 'played' },
    ]);
    const lgtm = facts({ shortcut: (quest) => quest.id === 'welcome-match' });
    expect(decide(logAt('play-match'), lgtm, active('hear-pitch'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'play-match', how: 'heard' },
    ]);
    // LGTM plays the match, not the way to the cowork.
    expect(decide(logAt('go-to-cowork'), lgtm, active('play-match'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'go-to-cowork', how: 'played' },
    ]);
    expect(decide(logAt('play-match'), facts(), active('hear-pitch'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'play-match', how: 'played' },
    ]);
  });

  it('logs a step the director never ran in this session as heard', () => {
    // The default start at the cowork: Sunday and the Walk were skipped.
    const seen = new Set(['go-to-cowork']);
    expect(decide(EMPTY_LOG, facts(), active('go-to-cowork'), seen)).toEqual<Action[]>(
      ['ride-to-flat', 'catch-key', 'dinner', 'sleep', 'walk-lido'].map((step) => ({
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
    // The log is past the story: free time.
    expect(decide(logAt('demo-w1'), facts(), active('hear-pitch'), seenAll)).toEqual<Action[]>([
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
    // The director ahead of the log is no reason to jump: the log catches up instead.
    const back = decide(logAt('hear-pitch'), facts(), active('free-time'), seenAll);
    expect(back.map((action) => action.type)).toEqual(['finish', 'finish']);
    expect(decide(logAt('demo-w2'), facts(), active('free-time'), seenAll)).toEqual([]);
  });
});

describe('the show of the lock-in', () => {
  it('ends the week 1 Demo Day once a show was played, whatever the story does', () => {
    const shown = facts({ shows: () => 1 });
    const finish: Action[] = [{ type: 'finish', step: 'demo-w1', how: 'played' }];
    expect(decide(logAt('demo-w1'), shown, active('free-time'), seenAll)).toEqual(finish);
    expect(decide(logAt('demo-w1'), shown, { phase: 'idle', objective: null }, seenAll))
      .toEqual(finish);
    expect(decide(logAt('demo-w1'), facts(), active('free-time'), seenAll)).toEqual([]);
    // The lock-in and its show can end in the same sync.
    expect(decide(logAt('lock-in'), shown, active('free-time'), seenAll)).toEqual<Action[]>([
      { type: 'finish', step: 'lock-in', how: 'played' },
      ...finish,
    ]);
    // A show does not end a later week.
    expect(decide(logAt('demo-w2'), shown, active('free-time'), seenAll)).toEqual([]);
  });

  it('reads the room only while the Demo Day of week 1 is the current step', () => {
    for (const step of [...STORY_STEPS, 'demo-w2', 'demo-w6']) {
      const game = facts();
      decide(logAt(step), game, active(step.startsWith('demo') ? 'free-time' : step), seenAll);
      expect(game.roomReads, step).toBe(0);
    }
    const game = facts();
    decide(logAt('demo-w1'), game, active('free-time'), seenAll);
    expect(game.roomReads).toBe(1);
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
});
