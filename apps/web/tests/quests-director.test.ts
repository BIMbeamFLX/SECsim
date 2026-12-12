/**
 * The quest log and the story director together (src/quests/index.ts): the real director over
 * fake ports, the real store and the real sync. The log follows the director step by step, a
 * reload never skips or repeats more than before the log existed, and a cheat moves the director.
 */
import { describe, expect, it } from 'vitest';
import { STORY } from '../src/objectives/data';
import { stamp } from '../src/quests/log';
import { logbookModel } from '../src/quests/logbook';
import { COUNTER_KEY, QUESTS_KEY } from '../src/quests/saves.data';
import type { QuestState } from '../src/quests/types';
import {
  AT,
  finishByPart,
  memory,
  type Memory,
  STAGES,
  savedAt,
  startGame,
  type TestGame,
  W1,
} from './quests-world';

/** A game the intro handed over: the ride to the flat runs. */
function afterIntro(storage: Memory): TestGame {
  const game = startGame(storage);
  game.director.beginRide();
  game.play(1, AT.nowhere);
  return game;
}

/** The current step of the log is the objective the director runs. */
function expectInStep(game: TestGame, step: string): void {
  expect(game.director.state()).toMatchObject({ phase: 'active', objective: step });
  expect(game.store.cursor()?.step).toBe(step);
}

describe('the quest log with the story director', () => {
  it('follows the story from the ride to free time and ends week 1 with the end card', () => {
    const storage = memory();
    const game = afterIntro(storage);
    expect(game.store.state.finished).toEqual([]);
    STAGES.forEach((stage, index) => {
      expectInStep(game, stage.step);
      stage.reach(game);
      expect(game.director.state().beat).toBe(stage.beat);
      // While the beat plays the log still holds the step: a reload would replay it.
      game.play(0.6, stage.at);
      expect(game.store.cursor()?.step).toBe(stage.step);
      expect(storage.getItem(STORY.storageKey)).toBe(stage.step);
      game.endBeat(stage.at);
      expect(game.store.state.finished).toEqual(W1.slice(0, index + 1));
    });

    /** Sleep at the flat door: the night's beat plays, the next morning starts. */
    const sleep = (step: string): void => {
      expectInStep(game, step);
      game.play(0.6, AT.bed);
      game.director.use();
      expect(game.director.state().beat).toBe('sleep');
      game.endBeat(AT.bed);
    };
    /** A step its part ends (a talk, the rental, a room). */
    const part = (step: string): void => {
      expectInStep(game, step);
      finishByPart(game, step);
    };
    // Monday afternoon: E at Gigi, the rental, the rabbit, the smoke, the poncha, home, bed.
    expectInStep(game, 'to-lido');
    game.play(0.6, AT.npc);
    game.director.use();
    expect(game.director.state().beat).toBe('lido');
    game.endBeat(AT.npc);
    part('rent-kick');
    part('follow-rabbit');
    expectInStep(game, 'follow-smoke');
    game.play(0.2, AT.npc);
    expect(game.director.state().beat).toBe('slip');
    game.endBeat(AT.npc);
    part('pay-poncha');
    expectInStep(game, 'taxi-home');
    game.play(0.2, AT.flat);
    expect(game.director.state().beat).toBe('home');
    game.endBeat(AT.flat);
    sleep('sleep-mon');
    // Tuesday to Thursday: one stop a day, then bed.
    part('market-coffee');
    sleep('sleep-tue');
    part('notices-0600');
    part('harbour-crate');
    sleep('sleep-wed');
    part('bank-ticket');
    sleep('sleep-thu');
    // Friday: the lock-in's brew, the match, the show, the barbecue, the messages, the end card.
    expectInStep(game, 'lock-in');
    game.facts.owned.push('bitcoin-node');
    game.play(1.2, AT.cowork);
    expectInStep(game, 'play-match');
    game.facts.tableOpen = true;
    game.facts.owned.push('meshtastic');
    game.play(1.2, AT.cowork);
    expectInStep(game, 'play-match');
    game.facts.tableOpen = false;
    game.play(0.6, AT.cowork);
    expect(game.director.state().beat).toBe('won');
    game.endBeat(AT.cowork);
    expectInStep(game, 'demo-w1');
    game.play(1.2, AT.cowork);
    expectInStep(game, 'demo-w1');
    game.facts.shows = 1;
    game.play(1.2, AT.cowork);
    part('bbq-friday');
    expect(game.store.weeksDone()).toBe(0);
    part('bedside-notes');
    part('week-end');
    expect(game.director.state().objective).toBe('free-time');
    expect(game.store.state).toEqual({ finished: W1, heard: [], cheated: [] });
    expect(stamp(game.store.state, 'kickoff')).toBe('played');
    expect(stamp(game.store.state, 'welcome-match')).toBe('played');
    expect(stamp(game.store.state, 'demo-w1')).toBe('played');
    expect(game.store.weeksDone()).toBe(1);
    expect(game.store.cursor()?.step).toBe('demo-w2');
    expect(game.store.resumeId()).toBe('done');
    expect(storage.getItem(COUNTER_KEY)).toBe('1');
    expect(game.quests.venueNr()).toBe(9);
  });

  it('logs a match LGTM won as heard', () => {
    const game = startGame(savedAt('play-match'));
    game.play(1.2, AT.cowork);
    expectInStep(game, 'play-match');
    game.facts.losses = 3;
    game.facts.lgtmWon = true;
    game.facts.owned.push('meshtastic');
    game.play(0.6, AT.cowork);
    game.endBeat(AT.cowork);
    expectInStep(game, 'demo-w1');
    expect(stamp(game.store.state, 'welcome-match')).toBe('heard');
    expect(game.store.state.heard).toEqual(['play-match']);
    expect(game.store.state.shortcut).toEqual(['play-match']);
    const line = (state: QuestState): string | null =>
      logbookModel(state, true).log.find((row) => row.id === 'welcome-match')?.shortcut ?? null;
    expect(line(game.store.state)).toMatch(/LGTM won it/);
    // The line survives a reload.
    expect(line(startGame(game.storage).store.state)).toMatch(/LGTM won it/);

    // A cheat ends the match without LGTM, even after three losses: no line.
    const cheat = startGame(savedAt('play-match'));
    cheat.play(1.2, AT.cowork);
    cheat.facts.losses = 3;
    cheat.quests.debug.finishQuest();
    cheat.play(0.6, AT.cowork);
    expect(stamp(cheat.store.state, 'welcome-match')).toBe('heard');
    expect(line(cheat.store.state)).toBeNull();
    // Nor does a click-through save that never played it.
    const old = startGame(memory({ [STORY.storageKey]: 'play-match', [COUNTER_KEY]: '3' }));
    old.facts.losses = 3;
    old.play(1.2, AT.cowork);
    expect(stamp(old.store.state, 'welcome-match')).toBe('heard');
    expect(line(old.store.state)).toBeNull();
    // Three stored losses alone are no proof: a win LGTM did not play is the player's own.
    const own = startGame(savedAt('play-match'));
    own.play(1.2, AT.cowork);
    own.facts.losses = 3;
    own.facts.owned.push('meshtastic');
    own.play(0.6, AT.cowork);
    own.endBeat(AT.cowork);
    expect(stamp(own.store.state, 'welcome-match')).toBe('played');
    expect(line(own.store.state)).toBeNull();
  });

  it('hands out the reward of a quest a cheat finished', () => {
    const game = startGame(savedAt('to-lido'));
    game.play(1.2, AT.cowork);
    for (const quest of ['walk', 'barbecue', 'heist-coffee', 'heist-crate', 'heist-ticket']) {
      expect(game.store.cursor()?.quest.id).toBe(quest);
      game.quests.debug.finishQuest();
      game.play(0.6, AT.cowork);
      expect(game.facts.owned, quest).toEqual([]);
    }
    game.quests.debug.finishQuest();
    game.play(1.2, AT.cowork);
    expect(game.facts.owned).toEqual(['bitcoin-node']);
    game.quests.debug.finishQuest();
    game.play(1.2, AT.cowork);
    expect(game.facts.owned).toEqual(['bitcoin-node', 'meshtastic']);
  });

  it('resumes inside each of the six opening beats at the step the story saved', () => {
    STAGES.forEach((stage, index) => {
      const storage = memory();
      const game = afterIntro(storage);
      for (const earlier of STAGES.slice(0, index)) {
        earlier.reach(game);
        game.endBeat(earlier.at);
      }
      stage.reach(game);
      game.play(0.6, stage.at);
      expect(game.director.state().beat, stage.step).toBe(stage.beat);
      const saved = storage.getItem(STORY.storageKey);
      expect(saved, stage.step).toBe(stage.step);
      const log = storage.getItem(QUESTS_KEY);

      // The reload: a new store and a new director over what the game wrote.
      const again = startGame(storage);
      const before = startGame(memory({ [STORY.storageKey]: stage.step }), false);
      again.play(1.2, AT.nowhere);
      before.play(1.2, AT.nowhere);
      const resumed = again.director.state().objective;
      expect(resumed, stage.step).toBe(STORY.resumeAs[stage.step] ?? stage.step);
      expect(resumed, stage.step).toBe(before.director.state().objective);
      // The reload itself loses nothing and ends nothing but the ride it cannot replay.
      const finished = again.store.state.finished;
      expect(finished, stage.step).toEqual(W1.slice(0, W1.indexOf(resumed ?? '')));
      const logged: unknown = log === null ? [] : JSON.parse(log).finished;
      expect(logged, stage.step).toEqual(W1.slice(0, index));
      expect(again.store.cursor()?.step, stage.step).toBe(resumed);
    });
  });

  it('takes a step the moment the story saves the next one: a reload right then', () => {
    const storage = memory();
    const game = afterIntro(storage);
    for (const stage of STAGES.slice(0, 2)) {
      stage.reach(game);
      game.endBeat(stage.at);
    }
    // Dinner ends and the bed is the goal; no sync has run since.
    STAGES[2].reach(game);
    while (game.director.state().phase === 'beat') {
      game.director.update(0.1, { ...AT.entry, speed: 0, riding: false }, false);
    }
    expect(game.director.state().objective).toBe('sleep');
    expect(storage.getItem(STORY.storageKey)).toBe('sleep');
    // The log took dinner in the same tick, as played.
    expect(game.store.cursor()?.step).toBe('sleep');
    expect(JSON.parse(storage.getItem(QUESTS_KEY) ?? '')).toMatchObject({
      finished: W1.slice(0, 3),
      heard: [],
    });
    const again = startGame(storage);
    again.play(1.2, AT.nowhere);
    expectInStep(again, 'sleep');
    expect(again.store.state.heard).toEqual([]);
    expect(stamp(again.store.state, 'sunday')).toBeNull();
  });

  it('shows the logbook the won match as done while its beat still plays', () => {
    const game = startGame(savedAt('play-match'));
    game.play(1.2, AT.cowork);
    game.facts.owned.push('meshtastic');
    game.play(0.6, AT.cowork);
    expect(game.director.state().beat).toBe('won');
    // The log holds the match until the beat ends; the logbook already moves on, as the chip.
    expect(game.store.cursor()?.step).toBe('play-match');
    const page = logbookModel(game.quests.shown(), true);
    expect(page.chain[0]).toMatchObject({ status: 'now', title: 'Demo Day' });
    expect(page.log[page.log.length - 1]).toMatchObject({ id: 'welcome-match', stamp: 'played' });
    expect(game.store.cursor()?.step).toBe('play-match');
    game.endBeat(AT.cowork);
    expect(game.quests.shown()).toBe(game.store.state);
    expect(game.store.cursor()?.step).toBe('demo-w1');
  });

  it('keeps the stamp of a won match through a reload right after the win', () => {
    const storage = savedAt('play-match');
    const game = startGame(storage);
    game.play(1.2, AT.cowork);
    expectInStep(game, 'play-match');
    game.facts.owned.push('meshtastic');
    game.play(0.6, AT.cowork);
    expect(game.director.state().beat).toBe('won');
    // The beat ends and the show is saved; the page reloads before the next sync.
    const frame = { ...AT.cowork, speed: 0, riding: false };
    while (game.director.state().phase === 'beat') game.director.update(0.1, frame, false);
    expect(storage.getItem(STORY.storageKey)).toBe('demo-w1');
    const again = startGame(storage);
    again.play(1.2, AT.cowork);
    expectInStep(again, 'demo-w1');
    expect(stamp(again.store.state, 'welcome-match')).toBe('played');
  });

  it("never resumes before the story's own save, and logs what it then skips as heard", () => {
    // A log that is behind the story's id: its last write was lost, or an older build played on.
    const storage = memory({
      [QUESTS_KEY]: JSON.stringify({ v: 1, finished: W1.slice(0, 2), heard: [], cheated: [] }),
      [STORY.storageKey]: 'sleep',
    });
    const game = startGame(storage);
    expect(game.store.cursor()?.step).toBe('dinner');
    game.play(1.2, AT.nowhere);
    expectInStep(game, 'sleep');
    // Nobody saw dinner in this session.
    expect(game.store.state.heard).toEqual(['dinner']);
  });

  it('counts a step as played that came and went between two syncs', () => {
    const game = afterIntro(memory());
    STAGES[0].reach(game);
    game.endBeat(AT.flat);
    STAGES[1].reach(game);
    // The player waits at the door while the move-in plays.
    game.play(0.6, AT.entry);
    const frame = { ...AT.entry, speed: 0, riding: false };
    while (game.director.state().beat === 'move-in') game.director.update(0.1, frame, false);
    // Dinner is reached on the spot and its beat skipped (Space): the sync saw neither.
    game.director.update(0.1, frame, false);
    expect(game.director.state().beat).toBe('dinner');
    expect(game.director.skipBeat()).toBe(true);
    expect(game.director.state().objective).toBe('sleep');
    game.play(0.6, AT.entry);
    expect(game.store.state).toEqual({ finished: W1.slice(0, 3), heard: [], cheated: [] });
  });

  it('starts at the cowork without a save, with Sunday logged as heard', () => {
    const storage = memory();
    const game = startGame(storage);
    expect(game.store.resumeId()).toBeNull();
    game.play(1.2, AT.nowhere);
    expectInStep(game, 'go-to-cowork');
    const skipped = W1.slice(0, 4);
    expect(game.store.state).toEqual({ finished: skipped, heard: skipped, cheated: [] });
    // Jin's word at the annex counts as played although it starts within one sync.
    const near = startGame(memory());
    near.play(0.7, AT.cowork);
    expect(near.director.state().beat).toBe('annex');
    near.endBeat(AT.cowork);
    expectInStep(near, 'hear-kickoff');
    expect(near.store.state.heard).toEqual(skipped);
    expect(near.store.state.finished).toEqual(W1.slice(0, 5));
  });

  it('holds the kick-off while its skip card is open, and ends it once the card closes', () => {
    const game = startGame(memory());
    game.play(0.7, AT.cowork);
    game.endBeat(AT.cowork);
    expectInStep(game, 'hear-kickoff');
    // S: the talk saves "skipped" at once and keeps its card up while the best lines speak.
    game.facts.kickoff = 'skipped';
    game.facts.talkOpen = true;
    game.play(10, AT.cowork);
    expectInStep(game, 'hear-kickoff');
    // The card closes: the next sync ends the step, and Pablo's beat plays in the open.
    game.facts.talkOpen = false;
    game.play(0.6, AT.cowork);
    expect(game.director.state()).toMatchObject({ phase: 'beat', beat: 'pablo' });
    game.endBeat(AT.cowork);
    expectInStep(game, 'to-lido');
    expect(game.store.state.heard).toContain('hear-kickoff');
  });

  it('reloads the rabbit ride at the kick scooter, and the log leaves it there', () => {
    // The ride needs its start (STORY.resumeAs). The log has taken the rental already: it is
    // ahead, but it moves the director only to the step that starts the ride.
    const game = startGame(savedAt('follow-rabbit'));
    game.play(1.2, AT.nowhere);
    game.play(5, AT.nowhere);
    expect(game.director.state()).toMatchObject({ phase: 'active', objective: 'rent-kick' });
    expect(game.store.state.finished).toContain('rent-kick');
    expect(game.store.cursor()?.step).toBe('follow-rabbit');
  });

  it('moves the director to free time when a cheat jumps to week 3', () => {
    const storage = savedAt('go-to-cowork');
    const game = startGame(storage);
    game.play(1.2, AT.nowhere);
    expectInStep(game, 'go-to-cowork');
    expect(game.beacon).toBe('Cowork');
    const state = game.quests.debug.jumpToWeek(3);
    expect(state.cursor).toEqual({ quest: 'demo-w3', step: 'demo-w3', director: false });
    expect(state).toMatchObject({ week: 3, weeksDone: 2, cheated: [1, 2], venueNr: 4 });
    game.play(0.6, AT.nowhere);
    expect(game.director.state()).toMatchObject({ phase: 'active', objective: 'free-time' });
    expect(game.beacon).toBeNull();
    expect(storage.getItem(STORY.storageKey)).toBe('free-time');
    expect(storage.getItem(COUNTER_KEY)).toBe('2');
    // The steps the jump skipped are heard, the way to it played.
    expect(game.store.state.heard).toEqual([...W1.slice(W1.indexOf('go-to-cowork')), 'demo-w2']);
    // After a reload both still agree.
    const again = startGame(storage);
    again.play(1.2, AT.nowhere);
    expect(again.director.state().objective).toBe('free-time');
    expect(again.store.cursor()?.step).toBe('demo-w3');
  });

  it('keeps the log empty after New game while the old game still runs', () => {
    const storage = savedAt('to-lido');
    const game = startGame(storage);
    game.play(1.2, AT.cowork);
    expectInStep(game, 'to-lido');
    expect(game.quests.debug.newGame()).toBe(true);
    const empty = storage.getItem(QUESTS_KEY);
    expect(JSON.parse(empty ?? '')).toMatchObject({ finished: [] });
    // The page has not unloaded yet: the director still runs the Walk, the sync still beats.
    game.play(0.6, AT.cowork);
    expect(storage.getItem(QUESTS_KEY)).toBe(empty);
    expect(storage.getItem(COUNTER_KEY)).toBeNull();
    // The reload starts on Sunday, at the flat door.
    const again = startGame(storage);
    again.play(1.2, AT.nowhere);
    expectInStep(again, 'catch-key');
  });

  it('lets the director follow a cheated quest, also inside a beat', () => {
    const game = startGame(savedAt('to-lido'));
    game.play(1.2, AT.cowork);
    expectInStep(game, 'to-lido');
    expect(game.quests.debug.finishQuest().cursor?.step).toBe('follow-smoke');
    game.play(0.6, AT.cowork);
    expectInStep(game, 'follow-smoke');
    expect(game.beacon).toBe('Barbecue');
    expect(stamp(game.store.state, 'walk')).toBe('heard');

    // In a beat nothing jumps; the director follows once the next objective runs.
    const beat = startGame(savedAt('go-to-cowork'));
    beat.play(0.7, AT.cowork);
    expect(beat.director.state().beat).toBe('annex');
    beat.quests.debug.jumpToWeek(2);
    beat.play(1.2, AT.cowork);
    expect(beat.director.state().beat).toBe('annex');
    beat.endBeat(AT.cowork);
    expect(beat.director.state().objective).toBe('free-time');
    expect(beat.store.cursor()?.step).toBe('demo-w2');
  });
});
