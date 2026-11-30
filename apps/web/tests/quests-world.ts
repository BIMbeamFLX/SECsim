/**
 * A small game for the quest tests: the real story director over fake ports, the real quest
 * store over a storage in memory and the real sync, with the facts of the game as plain values.
 * The director's save port is wired as src/objectives/index.ts wires it: it resumes from the
 * later of the log's step and its own stored id.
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

const DOOR: WallSpot = { x: 1, z: 885, yaw: Math.PI, distance: 5 };
/** Where the player stands to reach each goal of the fake world. */
export const AT = {
  /** Far from every goal. */
  nowhere: { x: 1000, z: 1000 },
  flat: { x: 5, z: 892 },
  table: doorOffset(DOOR, STORY.tableFrontM, STORY.tableSideM),
  bed: doorOffset(DOOR, 1.2),
  lido: { x: 300, z: 700 },
  cowork: { x: 174, z: 736 },
} as const satisfies Record<string, GroundPoint>;

/** What the game's systems report, set by the test. */
export interface WorldFacts {
  owned: string[];
  pitch: 'seen' | 'skipped' | null;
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
 * Start a game over the storage, as a page load does: the store migrates, the director waits
 * for its first calm moment. `withLog` false wires the director as before the log existed.
 */
export function startGame(storage: Memory, withLog = true): TestGame {
  const store = createQuestStore(storage, () => {});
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
    pitch: null,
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
          save: {
            seen: { pitch: facts.pitch === 'seen', money: false },
            skipped: { pitch: facts.pitch === 'skipped', money: false },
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

/** The seven steps that end in a beat, in story order. */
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
  { step: 'dinner', beat: 'dinner', at: AT.table, reach: (game) => game.play(0.2, AT.table) },
  {
    step: 'sleep',
    beat: 'sleep',
    at: AT.bed,
    reach: (game) => {
      game.play(0.6, AT.bed);
      game.director.use();
    },
  },
  { step: 'walk-lido', beat: 'lido-early', at: AT.lido, reach: (game) => game.play(0.2, AT.lido) },
  {
    step: 'go-to-cowork',
    beat: 'pablo',
    at: AT.cowork,
    reach: (game) => game.play(0.2, AT.cowork),
  },
  {
    // A won welcome match: the radio is on the shelf and the table is closed.
    step: 'play-match',
    beat: 'won',
    at: AT.cowork,
    reach: (game) => {
      game.facts.owned.push('meshtastic');
      game.play(0.6, AT.cowork);
    },
  },
];
