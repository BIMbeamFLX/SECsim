import { describe, expect, it } from 'vitest';
import { createRng } from '../src/util/random';
import {
  DEFAULT_RESULTS,
  loadResults,
  parseResults,
  RESULTS_STORAGE_KEY,
  saveResults,
  withPlayed,
} from '../src/cinematic/engine/results';
import { buildTimeline, cuesAt, subtitleAt } from '../src/cinematic/engine/timeline';
import type { TimedShot } from '../src/cinematic/engine/types';
import {
  DECLINE_CARDS,
  DECLINE_RULES,
  DECLINE_START_MIN,
  type DeclineState,
  declineClock,
  LUNCH_CARD,
} from '../src/cinematic/minigames/decline';
import { createSession, runSession } from '../src/cinematic/minigames/session';
import type {
  GameStateBase,
  MinigameInput,
  MinigameRules,
} from '../src/cinematic/minigames/types';
import { line } from '../src/cinematic/script/lines';
import { readingShare } from '../src/cinematic/script/reading';
import { lineText, preRollS } from '../src/cinematic/script/text';
import { INTRO_SHOTS } from '../src/cinematic/shots';

const timeline = buildTimeline(INTRO_SHOTS);
const shotOf = (id: string): TimedShot => {
  const found = timeline.shots.find((shot) => shot.id === id);
  if (!found) throw new Error(`no shot ${id}`);
  return found;
};

const press = (target: string): MinigameInput => ({ kind: 'press', target });
const hover = (target: string): MinigameInput => ({ kind: 'hover', target });

/** Run a game of a play shot from its start with inputs at shot seconds. */
function play<S extends GameStateBase, R>(
  rules: MinigameRules<S, R>,
  shotId: string,
  script: { atS: number; input: MinigameInput }[] = [],
  options: { reducedMotion?: boolean; fps?: number; seed?: string } = {},
) {
  const shot = shotOf(shotId);
  return runSession(rules, createRng(options.seed ?? `test:${shotId}`), {
    reducedMotion: options.reducedMotion,
    preRollS: preRollS(shot),
    untilS: shot.durationS,
    fps: options.fps,
    script,
  });
}

/** Keys of events in order, for comparing two runs. */
const trace = (state: GameStateBase): string[] =>
  state.events.map((event) => `${event.kind}:${event.target ?? ''}@${event.at.toFixed(3)}`);

describe('minigame results store', () => {
  it('falls back to the defaults for missing, broken or out-of-range values', () => {
    expect(parseResults(null)).toEqual(DEFAULT_RESULTS);
    expect(parseResults('not json')).toEqual(DEFAULT_RESULTS);
    expect(parseResults('[1,2]')).toEqual(DEFAULT_RESULTS);
    const odd = parseResults(
      JSON.stringify({ declined: 99, towerHeight: 0, glyphSeed: '', caught: 'yes', played: ['x'] }),
    );
    expect(odd).toEqual(DEFAULT_RESULTS);
    const good = parseResults(
      JSON.stringify({
        declined: 3,
        towerHeight: 7,
        glyphSeed: 'secsim:intro:player:42',
        gmDelivered: true,
        caught: false,
        played: ['stack', 'decline'],
      }),
    );
    expect(good.declined).toBe(3);
    expect(good.towerHeight).toBe(7);
    expect(good.caught).toBe(false);
    expect(good.played).toEqual(['decline', 'stack']);
  });

  it('survives storage that is missing or throws, and round-trips through its own key', () => {
    expect(loadResults(null)).toEqual(DEFAULT_RESULTS);
    expect(saveResults(null, DEFAULT_RESULTS)).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadResults(broken)).toEqual(DEFAULT_RESULTS);
    expect(saveResults(broken, DEFAULT_RESULTS)).toBe(false);
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
    const results = withPlayed({ ...DEFAULT_RESULTS, declined: 5 }, 'decline');
    expect(saveResults(storage, results)).toBe(true);
    expect([...data.keys()]).toEqual([RESULTS_STORAGE_KEY]);
    expect(loadResults(storage)).toEqual(results);
    expect(withPlayed(results, 'decline')).toBe(results);
  });
});

describe('minigame session', () => {
  it('drops input in the pre-roll, plays after it and ends with the default on a skip', () => {
    const session = createSession(DECLINE_RULES, createRng('s'), false, 1);
    expect(session.phase).toBe('pre');
    expect(session.advance(0.5, [press('enter')])).toBe(0);
    expect(session.state.inputs).toBe(0);
    session.advance(1.1, []);
    expect(session.phase).toBe('play');
    // The first card has arrived at play second 0; Enter declines it.
    session.advance(1.2, [press('enter')]);
    expect(session.state.inputs).toBe(1);
    expect(session.end('default')).toEqual(DECLINE_RULES.defaultResult);
    expect(session.outcome).toBe('default');
    expect(session.end('timeout')).toEqual(DECLINE_RULES.defaultResult);
  });

  it('resolves itself at the timeout along the automatic path', () => {
    const session = createSession(DECLINE_RULES, createRng('s'), false, 0);
    session.advance(3, []);
    const result = session.end('timeout');
    expect(result.declined).toBe(0);
    expect(DECLINE_RULES.done(session.state)).toBe(true);
  });
});

describe('DECLINE! (mg1)', () => {
  const shot = shotOf('mg1');

  it('resolves all eight cards by itself before the timeout, accepting all of them', () => {
    const session = play(DECLINE_RULES, 'mg1');
    expect(session.phase).toBe('done');
    const state = session.state as DeclineState;
    expect(state.t).toBeLessThan(shot.durationS - preRollS(shot) - 0.2);
    expect(state.cards.every((card) => card.decided === 'accept')).toBe(true);
    expect(DECLINE_RULES.result(state)).toEqual({ declined: 0 });
    expect(declineClock(state)).toBe(16 * 60 + 40);
  });

  it('declines a card per click on its cross; the lunch cross dodges once first', () => {
    const script: { atS: number; input: MinigameInput }[] = [
      { atS: 0.4, input: hover(`x:${LUNCH_CARD}`) },
      // Right after the hop the click lands where the cross was: nothing happens.
      { atS: 0.45, input: press(`x:${LUNCH_CARD}`) },
      { atS: 0.8, input: press(`x:${LUNCH_CARD}`) },
    ];
    for (let i = 1; i < DECLINE_CARDS; i += 1) {
      script.push({ atS: 0.9 + i * 0.6, input: press(`x:${i}`) });
    }
    const session = play(DECLINE_RULES, 'mg1', script);
    const state = session.state as DeclineState;
    const kinds = state.events.map((event) => event.kind);
    expect(kinds.filter((kind) => kind === 'dodge')).toHaveLength(1);
    expect(DECLINE_RULES.result(state).declined).toBe(DECLINE_CARDS);
    expect(session.phase).toBe('done');
    // Saying no is faster: the cards come sooner and the game ends well before its timeout.
    expect(state.t).toBeLessThan(8);
    expect(kinds.filter((kind) => kind === 'flower')).toHaveLength(DECLINE_CARDS);
    // Kept half hours run on smoothly instead of jumping; the afternoon still ends at 16:40.
    expect(declineClock(state)).toBeGreaterThan(DECLINE_START_MIN + 200);
    expect(declineClock(state)).toBeLessThanOrEqual(DECLINE_START_MIN + 250);
  });

  it('is playable with Enter only: Enter declines the oldest open card', () => {
    const script = Array.from({ length: 10 }, (_, i) => ({
      atS: 0.3 + i * 0.7,
      input: press('enter'),
    }));
    const state = play(DECLINE_RULES, 'mg1', script).state as DeclineState;
    expect(DECLINE_RULES.result(state).declined).toBe(DECLINE_CARDS);
    expect(state.events.some((event) => event.kind === 'dodge')).toBe(false);
  });

  it('stamps MANDATORY instead of the dodge under reduced motion; the second click declines', () => {
    const script = [
      { atS: 0.3, input: hover(`x:${LUNCH_CARD}`) },
      { atS: 0.5, input: press(`x:${LUNCH_CARD}`) },
      { atS: 0.8, input: press(`x:${LUNCH_CARD}`) },
    ];
    const state = play(DECLINE_RULES, 'mg1', script, { reducedMotion: true }).state as DeclineState;
    const kinds = state.events.map((event) => event.kind);
    expect(kinds).not.toContain('dodge');
    expect(kinds).toContain('mandatory');
    expect(state.cards[LUNCH_CARD].decided).toBe('decline');
  });

  it('ignores Space, arrows and clicks on cards that are gone or not there yet', () => {
    const script = [
      { atS: 0.3, input: press('space') },
      { atS: 0.35, input: press('ArrowLeft') },
      { atS: 0.4, input: press('x:7') },
      { atS: 0.45, input: press('accept:6') },
    ];
    const state = play(DECLINE_RULES, 'mg1', script).state as DeclineState;
    expect(state.inputs).toBe(0);
    expect(DECLINE_RULES.result(state).declined).toBe(0);
  });

  it('runs the same with the same seed and inputs, at any frame rate', () => {
    const script = [0.5, 1.4, 2.8, 4.1].map((atS) => ({ atS, input: press('enter') }));
    const a = play(DECLINE_RULES, 'mg1', script, { fps: 60 }).state;
    const b = play(DECLINE_RULES, 'mg1', script, { fps: 60 }).state;
    const c = play(DECLINE_RULES, 'mg1', script, { fps: 24 }).state;
    expect(trace(a)).toEqual(trace(b));
    expect(DECLINE_RULES.result(a as DeclineState)).toEqual(
      DECLINE_RULES.result(c as DeclineState),
    );
  });

  it('shows the result variant from the count: none, or the kept minutes', () => {
    const result = shotOf('mg1r');
    expect(cuesAt(result, 1, 'none').map((cue) => cue.key)).toEqual(['mg1.result.none']);
    expect(cuesAt(result, 1, 'some').map((cue) => cue.key)).toEqual(['mg1.result.some']);
    expect(lineText('mg1.result.some', { minutes: '90' })).toBe(
      '90 minutes kept. The bank sends a survey.',
    );
  });
});

describe('minigame shots', () => {
  const plays = timeline.shots.filter((shot) => shot.kind === 'play');

  it('pairs every play shot with its game and a result shot right after it', () => {
    expect(plays.length).toBeGreaterThan(0);
    for (const shot of plays) {
      expect(shot.minigame?.role, shot.id).toBe('play');
      const next = timeline.shots[shot.index + 1];
      expect(next.minigame, shot.id).toEqual({ id: shot.minigame?.id, role: 'result' });
      expect(next.kind, next.id).toBe('result');
      expect(shot.panels !== undefined || shot.stage === 'world', shot.id).toBe(true);
    }
  });

  it('keeps reading below 45 % of each play window (rule 1.10)', () => {
    for (const shot of plays) {
      const texts = shot.cues
        .filter((cue) => cue.phase === 'play' && line(cue.key).type !== 'sfx')
        .map((cue) => cue.text);
      const window = shot.durationS - preRollS(shot);
      expect(readingShare(texts, window), shot.id).toBeLessThanOrEqual(0.45);
    }
  });

  it('shows byGame lines only while the game names them, also as a subtitle', () => {
    const shot: TimedShot = {
      ...shotOf('mg1'),
      cues: [
        ...shotOf('mg1').cues,
        {
          ...shotOf('mg1').cues[0],
          key: 'mg2.cap.keys',
          type: 'caption',
          text: lineText('mg2.cap.keys'),
          byGame: true,
          glance: true,
        },
      ],
    };
    expect(cuesAt(shot, 1, null).map((cue) => cue.key)).not.toContain('mg2.cap.keys');
    expect(cuesAt(shot, 1, null, new Set(['mg2.cap.keys'])).map((cue) => cue.key)).toContain(
      'mg2.cap.keys',
    );
    const single = buildTimeline([{ ...INTRO_SHOTS[0], textStyle: 'subtitle', id: 'x' }]);
    const fake: TimedShot = { ...single.shots[0], cues: shot.cues };
    const lone = { ...single, shots: [fake] };
    expect(subtitleAt(lone, 1, false, null, new Set(['mg2.cap.keys']))?.text).toBe(
      lineText('mg2.cap.keys'),
    );
  });
});
