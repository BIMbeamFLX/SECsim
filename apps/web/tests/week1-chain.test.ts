/**
 * The chain of week 1 (docs/W1-DEMO-SPEC.md, section 1): the director's steps from the Sunday
 * arrival to Friday night, composed from src/objectives/week1, with their days, sky hours and
 * help lines, their quests, and the director mechanics the week's parts rely on.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Day, DAYS, EVENING, hoursOf, wakeAfter, WAKES } from '../src/calendar/days';
import { BEATS, GUARD_LINES, ITEMS, OBJECTIVES, STORY } from '../src/objectives/data';
import { createStoryDirector, type StoryPorts } from '../src/objectives/director';
import type { GroundPoint } from '../src/objectives/logic';
import { QUESTS } from '../src/quests/quests.data';
import { WEEK1_QUESTS } from '../src/quests/week1.data';
import { W1_FLAGS } from '../src/week1/flags';
import { AT, memory, startGame } from './quests-world';

/** Section 1 of the spec: id, quest, day and clock of every step, in order. */
const TABLE: readonly (readonly [string, string, Day, string])[] = [
  ['ride-to-flat', 'sunday', 'sunday', '19:10'],
  ['catch-key', 'sunday', 'sunday', '19:20'],
  ['dinner', 'sunday', 'sunday', '19:30'],
  ['sleep', 'sunday', 'sunday', '22:00'],
  ['go-to-cowork', 'kickoff', 'monday', '08:30'],
  ['hear-kickoff', 'kickoff', 'monday', '09:00'],
  ['to-lido', 'walk', 'monday', '10:45'],
  ['rent-kick', 'walk', 'monday', '16:30'],
  ['follow-rabbit', 'walk', 'monday', '16:35'],
  ['follow-smoke', 'barbecue', 'monday', '17:30'],
  ['pay-poncha', 'barbecue', 'monday', '17:40'],
  ['taxi-home', 'barbecue', 'monday', '20:00'],
  ['sleep-mon', 'barbecue', 'monday', '20:30'],
  ['market-coffee', 'heist-coffee', 'tuesday', '08:30'],
  ['sleep-tue', 'heist-coffee', 'tuesday', '19:30'],
  ['notices-0600', 'heist-crate', 'wednesday', '06:00'],
  ['harbour-crate', 'heist-crate', 'wednesday', '07:00'],
  ['sleep-wed', 'heist-crate', 'wednesday', '19:30'],
  ['bank-ticket', 'heist-ticket', 'thursday', '08:30'],
  ['sleep-thu', 'heist-ticket', 'thursday', '19:30'],
  ['lock-in', 'lock-in', 'friday', '08:30'],
  ['play-match', 'welcome-match', 'friday', '13:00'],
  ['demo-w1', 'demo-w1', 'friday', '14:00'],
  ['bbq-friday', 'friday-night', 'friday', '18:30'],
  ['bedside-notes', 'friday-night', 'friday', '23:00'],
  ['week-end', 'friday-night', 'friday', '23:30'],
];
const W1 = TABLE.map(([id]) => id);
const def = (id: string) => OBJECTIVES.find((entry) => entry.id === id);

/** A small world for the director alone, with the ports the week's parts use. */
function world(): { ports: StoryPorts; log: string[]; times: number[]; placed: GroundPoint[] } {
  const log: string[] = [];
  const times: number[] = [];
  const placed: GroundPoint[] = [];
  const ports: StoryPorts = {
    npcs: {
      setHidden: () => true,
      moveTo: () => true,
      home: () => true,
      position: () => ({ x: 175, z: 725 }),
    },
    ui: {
      say: (speaker, text) => log.push(`say ${speaker}: ${text}`),
      toast: (title) => log.push(`toast ${title}`),
      setCompact: () => {},
    },
    arrivalOf: (nr) => (nr === 2 ? { x: 174, z: 733 } : nr === 3 ? { x: 0, z: 890 } : null),
    spot: () => ({ x: 178, z: 728 }),
    dropPassenger: () => null,
    door: { spot: { x: 1, z: 885, yaw: Math.PI, distance: 5 }, open: () => {} },
    beacon: { show: () => {}, hide: () => {} },
    suppressLabels: () => {},
    load: () => 'go-to-cowork',
    save: () => {},
    act: (action) => log.push(`act ${action}`),
    placePlayer: (x, z) => placed.push({ x, z }),
    setTime: (hours) => times.push(hours),
  };
  return { ports, log, times, placed };
}

/** Run the director for seconds, standing still at a point. */
function run(story: ReturnType<typeof createStoryDirector>, seconds: number, at = AT.nowhere) {
  for (let t = 0; t < seconds - 1e-9; t += 0.1) {
    story.update(0.1, { ...at, speed: 0, riding: false }, false);
  }
}

describe('the chain of week 1', () => {
  it('runs the steps of the table in order, then free time', () => {
    expect(OBJECTIVES.map((entry) => entry.id)).toEqual([...W1, STORY.last]);
    OBJECTIVES.forEach((entry, index) => {
      expect(entry.next, entry.id).toBe(OBJECTIVES[index + 1]?.id);
    });
  });

  it('gives every step the day of the table, its sky hour and a helper line', () => {
    for (const [id, , day, clock] of TABLE) {
      const step = def(id);
      expect(step?.day, id).toBe(day);
      expect(step?.hours, id).toBe(hoursOf(clock));
      // Rule 0.1: help on every step, not only on the lessons.
      expect(step?.help?.by.length, id).toBeGreaterThan(0);
      expect(step?.help?.line.length, id).toBeGreaterThan(0);
    }
    // Hours never run backwards within a day.
    for (const day of DAYS) {
      const hours = TABLE.filter((row) => row[2] === day).map((row) => hoursOf(row[3]));
      expect(hours, day).toEqual([...hours].sort((a, b) => a - b));
    }
    expect(def(STORY.last)?.day).toBeUndefined();
  });

  it('puts every director step into exactly one quest, the quest of the table', () => {
    for (const [id, quest] of TABLE) {
      const holders = QUESTS.filter((entry) => entry.steps.includes(id));
      expect(holders.map((entry) => entry.id), id).toEqual([quest]);
    }
    expect(WEEK1_QUESTS.flatMap((entry) => entry.steps)).toEqual(W1);
    expect(QUESTS.slice(0, WEEK1_QUESTS.length)).toEqual(WEEK1_QUESTS);
  });

  it('has one sleep step per evening, each waking into the next morning', () => {
    const sleeps = OBJECTIVES.filter((entry) => entry.verb === 'sleep');
    expect(sleeps.map((entry) => entry.day)).toEqual(DAYS.slice(0, 5));
    for (const step of sleeps) {
      expect(step.beat, step.id).toBe('sleep');
      expect(step.target, step.id).toEqual({ kind: 'door', frontM: 0.9 });
      expect(step.leash, step.id).toBe('flat');
      const wake = wakeAfter(step.day);
      expect(wake, step.id).not.toBeNull();
      const next = def(step.next ?? '');
      // The morning card names the day and the clock the next step starts at.
      expect(next?.day, step.id).toBe(wake?.day);
      expect(next?.hours, step.id).toBe(wake?.hours);
    }
    // One sleep beat for all five nights: the card, then the wake.
    expect(BEATS.filter((beat) => beat.id === 'sleep')).toHaveLength(1);
    // Every beat once: the director keys the beats by id, so a second one would replace the first.
    const ids = BEATS.map((beat) => beat.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    expect(EVENING.caption('tuesday')).toBe('Tuesday · workshops till seven');
  });

  it('resumes every step but the two rides that need their start', () => {
    const resumable: readonly string[] = STORY.resumable;
    for (const id of W1) {
      expect(resumable.includes(id) || id in STORY.resumeAs, id).toBe(true);
    }
    expect(STORY.resumeAs).toEqual({ 'ride-to-flat': 'catch-key', 'follow-rabbit': 'rent-kick' });
    // A step resumed away from its place starts at the flat door or at its own spot.
    const mornings = ['go-to-cowork', 'market-coffee', 'notices-0600', 'bank-ticket', 'lock-in'];
    for (const id of [...mornings, 'week-end']) {
      expect(def(id)?.resumeAtDoor, id).toBe(true);
    }
    for (const id of ['hear-kickoff', 'to-lido', 'rent-kick', 'harbour-crate', 'demo-w1']) {
      expect(def(id)?.startAt, id).toBeDefined();
    }
  });
});

describe('the director for the week', () => {
  it('sets the day and the sky hour of a step it jumps to', () => {
    const { ports, times, placed } = world();
    const story = createStoryDirector(ports);
    run(story, 1);
    expect(story.state().objective).toBe('go-to-cowork');
    expect(story.jump('market-coffee')).toBe(true);
    expect(story.day()).toBe('tuesday');
    expect(times.at(-1)).toBe(8.5);
    // Tuesday starts at the flat door.
    expect(placed.length).toBeGreaterThan(0);
    expect(story.jump('notices-0600')).toBe(true);
    expect(story.day()).toBe('wednesday');
    expect(times.at(-1)).toBe(6);
    expect(story.jump('demo-w1')).toBe(true);
    expect(story.day()).toBe('friday');
    expect(times.at(-1)).toBe(14);
    // Its own start position: inside the E strip of the annex wall.
    expect(placed.at(-1)).toEqual({ x: 149.6, z: 736 });
  });

  it('lets a second listener follow the story without replacing the quest log', () => {
    const game = startGame(memory());
    const seen: string[] = [];
    const stop = game.director.onStart((id) => seen.push(id));
    game.play(1.2, AT.nowhere);
    expect(seen).toEqual(['go-to-cowork']);
    game.play(0.2, AT.cowork);
    game.endBeat(AT.cowork);
    expect(seen).toEqual(['go-to-cowork', 'hear-kickoff']);
    // The quest log took the step in the same tick, as with one listener.
    expect(game.store.state.finished).toContain('go-to-cowork');
    stop();
    game.facts.kickoff = 'skipped';
    game.play(0.6, AT.cowork);
    game.endBeat(AT.cowork);
    expect(game.director.state().objective).toBe('to-lido');
    expect(seen).toEqual(['go-to-cowork', 'hear-kickoff']);
    expect(game.store.state.heard).toContain('hear-kickoff');
  });

  it('lets the rabbit and the smoke lead the way: the beacon stays, no route', () => {
    const { ports } = world();
    const story = createStoryDirector(ports);
    run(story, 1);
    for (const id of ['follow-rabbit', 'follow-smoke']) {
      expect(story.jump(id)).toBe(true);
      expect(story.objective(), id).toMatchObject({ id, guide: 'beacon' });
    }
    expect(OBJECTIVES.filter((entry) => entry.guide).map((entry) => entry.id)).toEqual([
      'follow-rabbit',
      'follow-smoke',
    ]);
    // game.ts folds it into the guide: no route line, no chevron, no turns on the chip.
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(game).toContain("(goal?.byTaxi !== true && goal?.guide !== 'beacon')");
    expect(game).toContain("(goal?.byTaxi || goal?.guide === 'beacon')");
  });

  it('is wired so in game.ts: upgrade, hours, weekday chip, morning scooter, taxi stops', () => {
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    const upgrade = game.indexOf('upgradeW1Save(questStorage(), questStore);');
    expect(upgrade).toBeGreaterThan(game.indexOf('const questStore = createQuestStore();'));
    const story = game.indexOf('const story = createStory({');
    expect(upgrade).toBeLessThan(story);
    const options = game.slice(story, game.indexOf('resume: () => questStore.resumeId(),'));
    expect(options).toContain('setTime: (hours) => game.setTime(hours),');
    expect(game).toContain('objective: withDay(');
    // The chip names the next step while a beat plays: its day leads, not the night's.
    expect(game).toContain(
      'chipDay(story.state(), (id) => OBJECTIVES.find((def) => def.id === id)?.day)',
    );
    expect(game).toContain('chipWithDay(objective.text, day, questStore.weeksDone())');
    // The morning parks the player's own scooter, not the one nearest the door.
    expect(game).toContain('if (!vehicles.riding) vehicles.parkOwn(x, z, heading);');
    for (const [step, nr] of [['sleep-mon', 6], ['sleep-tue', 4], ['sleep-wed', 7]] as const) {
      expect(game).toContain(`if (story.passed('${step}')) taxi.know(${nr});`);
    }
  });

  it('is wired so in game.ts: ?step=, the hub, its actions, its E and the lock-in options', () => {
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    const story = game.indexOf('const story = createStory({');
    // ?step= cheats the log before the story loads, so the director resumes there.
    const cheat = game.indexOf('questStore.cheatTo(pendingStep)');
    expect(cheat).toBeGreaterThan(game.indexOf('upgradeW1Save(questStorage(), questStore);'));
    expect(cheat).toBeLessThan(story);
    expect(game).toContain('pendingStep = stepTowards(pendingStep)');
    // The hub listens after the quest log, and every action reaches the flat and the hub.
    expect(game.indexOf('const week1 = createWeek1(')).toBeGreaterThan(
      game.indexOf('const quests = createQuests('),
    );
    expect(game).toMatch(/act: \(action\) => \{\s+flat\.act\(action\);.*\s+week1\.act\(action\);/);
    // Its E comes after the overlays and never during a beat, and its help clock waits while
    // they hold the input; its prompt follows the talks.
    expect(game).toContain('week1.update(dt, raw.interact && !held && !story.scripted(), held)');
    const talksAt = game.indexOf('talks.prompt() ?? // talks hook');
    const partAt = game.indexOf('(story.scripted() ? null : week1.prompt()) ?? // calendar hook');
    expect(talksAt).toBeGreaterThan(0);
    expect(partAt).toBeGreaterThan(talksAt);
    expect(partAt).toBeLessThan(game.indexOf('bench.prompt() ?? // bench hook'));
    expect(game).toContain("demoDue: () => story.objective()?.id === 'demo-w1',");
    expect(game).toContain("adapters: w1Flags.has('adapters'),");
    expect(game).toContain('for (const id of HIDDEN_AT_BOOT) npcs.setHidden(id, true);');
  });

  it('forwards an item action to the game after its toast', () => {
    const { ports, log } = world();
    const story = createStoryDirector(ports);
    run(story, 1);
    expect(story.jump('follow-smoke')).toBe(true);
    expect(story.complete('follow-smoke')).toBe(true);
    expect(story.state().beat).toBe('slip');
    run(story, 7);
    const toast = log.indexOf(`toast ${ITEMS.slip?.title}`);
    expect(toast).toBeGreaterThanOrEqual(0);
    expect(log.indexOf('act slip')).toBe(toast + 1);
    // An action that is no item reaches the game without a toast.
    expect(log).toContain('act photo');
    expect(log.filter((line) => line.startsWith('toast'))).toHaveLength(1);
  });
});

describe('the words of week 1', () => {
  /** Every TypeScript file under a folder of src, its parts included. */
  const tree = (dir: string): URL[] =>
    readdirSync(new URL(dir, import.meta.url), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .map((file) => new URL(`${dir}${file.replaceAll('\\', '/')}`, import.meta.url));
  const sources = [
    ...tree('../src/objectives/week1/'),
    new URL('../src/quests/week1.data.ts', import.meta.url),
    ...tree('../src/calendar/'),
    // The hub and its parts: the placeholders' captions and every package that fills them.
    ...tree('../src/week1/'),
  ];

  it('keeps every line short and in the house terms', () => {
    const w1 = OBJECTIVES.filter((entry) => W1.includes(entry.id));
    const beats = new Set(w1.flatMap((entry) => (entry.beat ? [entry.beat] : [])));
    const lines = [
      ...w1.flatMap((entry) => [entry.text, entry.label, entry.usePrompt, entry.help?.line]),
      ...BEATS.filter((beat) => beats.has(beat.id)).flatMap((beat) =>
        beat.steps.flatMap(({ text, exchange }) => [
          text, exchange?.text, exchange?.recall?.text,
          ...(exchange?.replies.flatMap((reply) => [reply.label, reply.text]) ?? []),
        ]),
      ),
      ...WEEK1_QUESTS.flatMap((quest) => [quest.title, quest.shortcut?.line]),
      ...Object.values(WAKES).map((wake) => wake?.line),
      ...DAYS.map((day) => EVENING.caption(day)),
      ...['slip', 'flyer'].flatMap((id) => [ITEMS[id]?.title, ITEMS[id]?.note]),
      ...(GUARD_LINES.lgtm ?? []).map((line) => line.text),
    ].filter((line): line is string => line !== undefined);
    expect(lines.length).toBeGreaterThan(80);
    for (const line of lines) {
      expect(line.length, line).toBeLessThanOrEqual(100);
      expect(line, line).not.toMatch(/blockchain|crypto|NIP-?\d|BOLT ?\d/i);
      // The Timechain is a name: always with a capital T.
      for (const word of line.match(/timechain/gi) ?? []) expect(word, line).toBe('Timechain');
    }
  });

  it('keeps week 6 out of every text, id, flag and key of week 1', () => {
    const week6 = /rudi|submarine|balloon/i;
    for (const url of sources) {
      expect(readFileSync(url, 'utf8'), url.pathname).not.toMatch(week6);
    }
    for (const id of [...W1, ...W1_FLAGS, ...WEEK1_QUESTS.map((quest) => quest.id)]) {
      expect(id, id).not.toMatch(week6);
    }
  });

  it('cuts straight from Pablo to the stage and answers the mugs after the clock check', () => {
    const won = BEATS.find((beat) => beat.id === 'won')!;
    expect(won.steps.filter((step) => step.speaker).map((step) => step.speaker)).toEqual(['PABLO']);
    const grill = BEATS.find((beat) => beat.id === 'friday-bbq')!;
    expect(grill.steps.flatMap((step) => step.exchange?.evidence ?? [])).toEqual(['mugs', 'clocks']);
    expect(grill.steps.filter((step) => step.text).slice(-2).map((step) => step.speaker))
      .toEqual(['SCARF', 'YOU']);
  });

  it('introduces LGTM before the first reply and pays off the mug taps on Friday', () => {
    const dialogue = (id: string) => BEATS.find((beat) => beat.id === id)?.steps
      .filter((step) => step.text)
      .map((step) => [step.speaker, step.text]);
    expect(dialogue('move-in')).toMatchObject([
      ['BRAINORB', expect.stringMatching(/LGTM.*Looks Good To Me/i)],
      ['BRAINORB', expect.stringMatching(/key/i)],
      ['LGTM', expect.stringMatching(/photo/i)],
    ]);
    const exchanges = (id: string) => BEATS.find((beat) => beat.id === id)!.steps
      .flatMap((step) => step.exchange ?? []);
    expect(exchanges('pablo')[0]).toMatchObject({
      speaker: 'SCARF · OFFICE CHAT',
      text: expect.stringContaining('Coffee Friday? Ten minutes.'),
      replies: [
        { label: 'Friday. Two taps on your mug.', text: expect.stringContaining('One tap back.') },
        { remember: 'coffee-invite-bot' },
      ],
    });
    expect(dialogue('coffee')).toContainEqual([
      'YOU', expect.stringContaining('That tin’s 21 seconds slow. Same as the bakery.'),
    ]);
    expect(exchanges('friday-bbq')).toMatchObject([
      {
        evidence: 'mugs', speaker: 'SCARF · INCOMING CALL',
        text: expect.stringMatching(/^TAP TAP\./), recall: { flag: 'coffee-invite-bot' },
      },
      { evidence: 'clocks' },
    ]);
    expect(dialogue('friday-bbq')?.slice(-2)).toEqual([
      ['SCARF', 'Am I late?'],
      ['YOU', 'No. We’ve got ten minutes.'],
    ]);
  });
});
