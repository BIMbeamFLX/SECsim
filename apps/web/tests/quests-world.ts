/**
 * A small game for the quest tests: the real story director over fake ports, the real quest
 * store over a storage in memory and the real sync, with the facts of the game as plain values.
 * The director's save port is wired as src/objectives/index.ts wires it: it resumes from the
 * later of the log's step and its own stored id. A save is upgraded to the week 1 calendar at
 * the start, as game.ts does it.
 */
import { BEATS, OBJECTIVES, STORY } from '../src/objectives/data';
import {
  createStoryDirector,
  type StoryDirector,
  type StoryPorts,
} from '../src/objectives/director';
import { doorOffset, type GroundPoint, laterStored, type WallSpot } from '../src/objectives/logic';
import { createQuests, createQuestStore, type Quests, type QuestStore } from '../src/quests';
import type { QuestStorage } from '../src/quests/store';
import { W1_CHAIN, W1_KEY } from '../src/week1/flags';
import { upgradeW1Save } from '../src/week1/upgrade';

/** A storage in memory. */
export interface Memory extends QuestStorage {
  data: Map<string, string>;
}

/** A storage in memory with these values. */
export function memory(seed: Record<string, string> = {}): Memory {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

/** The objective ids in story order. */
export const IDS: readonly string[] = OBJECTIVES.map((def) => def.id);

/** The steps of week 1 the director runs, Sunday to Friday night: the chain without free time. */
export const W1: readonly string[] = IDS.filter((id) => id !== STORY.last);

/** The week 1 save of this build: a story id stored next to it is one of this chain. */
export const ON_CHAIN: Readonly<Record<string, string>> = {
  [W1_KEY]: JSON.stringify({ v: 1, chain: W1_CHAIN, flags: [] }),
};

/** A storage of this build whose story stored `story` (no log yet). */
export function savedAt(story: string, seed: Record<string, string> = {}): Memory {
  return memory({ ...ON_CHAIN, [STORY.storageKey]: story, ...seed });
}

const DOOR: WallSpot = { x: 1, z: 885, yaw: Math.PI, distance: 5 };
/** Where the player stands to reach each goal of the fake world. */
export const AT = {
  /** Far from every goal. */
  nowhere: { x: 1000, z: 1000 },
  flat: { x: 5, z: 892 },
  entry: doorOffset(DOOR, 1.55),
  bed: doorOffset(DOOR, 1.2),
  lido: { x: 300, z: 700 },
  cowork: { x: 174, z: 736 },
  /** Beside every figure of the fake world (they all stand at one spot). */
  npc: { x: 175, z: 726.5 },
} as const satisfies Record<string, GroundPoint>;

/** What the game's systems report, set by the test. */
export interface WorldFacts {
  owned: string[];
  /** Gigi's kick-off talk. */
  kickoff: 'seen' | 'skipped' | null;
  /** The kick-off is on screen: the talk, or its skip card after S. */
  talkOpen: boolean;
  tableOpen: boolean;
  /** Welcome matches lost. */
  losses: number;
  /** LGTM played a welcome match and won it in this session. */
  lgtmWon: boolean;
  /** Shows of the lock-in. */
  shows: number;
}

/** One running game over a storage. */
export interface TestGame {
  storage: Memory;
  store: QuestStore;
  director: StoryDirector;
  quests: Quests;
  facts: WorldFacts;
  /** Label of the beacon on show, or null. */
  readonly beacon: string | null;
  /** Run the game on foot at a point: the director every 0.1 s, the sync every 0.5 s. */
  play(seconds: number, at: GroundPoint, speed?: number): void;
  /** Play the running beat to its end and on to the next objective's first sync. */
  endBeat(at: GroundPoint): void;
}

/**
 * Start a game over the storage, as a page load does: the store migrates, the save is upgraded
 * to the week 1 calendar, the director waits for its first calm moment. `withLog` false wires
 * the director as before the log existed (no upgrade either).
 */
export function startGame(storage: Memory, withLog = true): TestGame {
  const store = createQuestStore(storage, () => {});
  if (withLog) upgradeW1Save(storage, store);
  let beacon: string | null = null;
  const ports: StoryPorts = {
    npcs: {
      setHidden: () => true,
      moveTo: () => true,
      home: () => true,
      position: (id) => (id === 'mapsky' ? { x: 161.5, z: 739.4 } : { x: 175, z: 725 }),
    },
    ui: { say: () => {}, toast: () => {}, setCompact: () => {} },
    arrivalOf: (nr) =>
      nr === 2 ? { x: 174, z: 733 } : nr === 3 ? { x: 0, z: 890 } : nr === 9 ? AT.lido : null,
    spot: (name) => (name === 'tableTennis' ? { x: 178, z: 728 } : null),
    dropPassenger: () => null,
    door: { spot: DOOR, open: () => {} },
    beacon: {
      show: (def) => {
        beacon = def.label;
      },
      hide: () => {
        beacon = null;
      },
    },
    suppressLabels: () => {},
    load: () => {
      const own = storage.getItem(STORY.storageKey);
      return withLog ? laterStored(store.resumeId(), own, IDS) : own;
    },
    save: (id) => storage.setItem(STORY.storageKey, id),
  };
  const director = createStoryDirector(ports);
  const facts: WorldFacts = {
    owned: [],
    kickoff: null,
    talkOpen: false,
    tableOpen: false,
    losses: 0,
    lgtmWon: false,
    shows: 0,
  };
  const quests = createQuests({
    store,
    story: director,
    shelf: {
      owned: () => facts.owned,
      award: (id) => {
        if (facts.owned.includes(id)) return false;
        facts.owned.push(id);
        return true;
      },
    },
    talks: {
      debug: {
        state: () => ({
          open: facts.talkOpen,
          talk: facts.talkOpen ? 'kickoff' : null,
          save: {
            seen: { kickoff: facts.kickoff === 'seen', pitch: false, money: false },
            skipped: { kickoff: facts.kickoff === 'skipped', pitch: false, money: false },
          },
        }),
      },
    },
    minigames: {
      get active() {
        return facts.tableOpen;
      },
      debug: { state: () => ({ welcome: { lgtmWon: facts.lgtmWon } }) },
    },
    lockin: { debug: { state: () => ({ shows: facts.shows }) } },
    venue: () => null,
  });
  let sinceSync = 0;
  function play(seconds: number, at: GroundPoint, speed = 0): void {
    for (let t = 0; t < seconds - 1e-9; t += 0.1) {
      director.update(0.1, { ...at, speed, riding: false }, false);
      sinceSync += 0.1;
      if (sinceSync >= 0.5 - 1e-9) {
        if (withLog) quests.sync();
        sinceSync = 0;
      }
    }
  }
  return {
    storage,
    store,
    director,
    quests,
    facts,
    get beacon() {
      return beacon;
    },
    play,
    endBeat(at: GroundPoint): void {
      const beat = BEATS.find((entry) => entry.id === director.state().beat);
      if (!beat) throw new Error('no beat is playing');
      play(beat.endS + 1.2, at);
    },
  };
}

/** One stage of the story: how the player ends the step, which then plays this beat. */
export interface Stage {
  step: string;
  beat: string;
  /** Where the player stands while the beat plays. */
  at: GroundPoint;
  /** End the step: the beat starts. */
  reach(game: TestGame): void;
}

/** The six steps of Sunday and Monday morning that end in a beat, in story order. */
export const STAGES: readonly Stage[] = [
  {
    step: 'ride-to-flat',
    beat: 'at-door',
    at: AT.flat,
    reach: (game) => game.play(0.3, AT.flat),
  },
  {
    // CATCH! (src/flat) ends it.
    step: 'catch-key',
    beat: 'move-in',
    at: AT.flat,
    reach: (game) => {
      game.director.complete('catch-key');
    },
  },
  { step: 'dinner', beat: 'dinner', at: AT.entry, reach: (game) => game.play(0.2, AT.entry) },
  {
    step: 'sleep',
    beat: 'sleep',
    at: AT.bed,
    reach: (game) => {
      game.play(0.6, AT.bed);
      game.director.use();
    },
  },
  {
    step: 'go-to-cowork',
    beat: 'annex',
    at: AT.cowork,
    reach: (game) => game.play(0.2, AT.cowork),
  },
  {
    // The kick-off talk ends it: seen, or skipped.
    step: 'hear-kickoff',
    beat: 'pablo',
    at: AT.cowork,
    reach: (game) => {
      game.facts.kickoff = 'seen';
      game.play(0.6, AT.cowork);
    },
  },
];

/**
 * End the step the director runs as its part would (a talk, a minigame, a room, the end card)
 * and play its beat out; the step must be the current one.
 */
export function finishByPart(game: TestGame, step: string, at: GroundPoint = AT.nowhere): void {
  if (game.director.state().objective !== step) {
    throw new Error(`${step} is not the current objective`);
  }
  game.director.complete(step);
  if (game.director.state().phase === 'beat') game.endBeat(at);
  else game.play(0.6, at);
}
