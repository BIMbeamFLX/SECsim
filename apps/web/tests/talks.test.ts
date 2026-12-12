import type { Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { nearAnnexWall } from '../src/lockin';
import { createDialog } from '../src/npc/logic';
import { createNpcSystem } from '../src/npc/system';
import type { PhysicsWorld } from '../src/physics/world';
import { audioPlayable, talkParam } from '../src/talks';
import { ART_IDS, artSvg } from '../src/talks/art';
import {
  currentLine,
  emptyTalksSave,
  isChoice,
  linesOf,
  nextTalk,
  OFFER_M,
  offerAt,
  openChoice,
  parseTalksSave,
  poolFor,
  reduceTalk,
  replayTalk,
  screenOf,
  startTalk,
  type TalkAction,
  type TalkState,
} from '../src/talks/engine';
import { KICKOFF_STAGE } from '../src/talks/gigi.data';
import {
  MAPSKY_LINES,
  MAPSKY_NPC,
  MAPSKY_POOLS,
  type PoolId,
  poolLines,
  TRIGGERS,
} from '../src/talks/mapsky.data';
import { SPEAKERS, TALK_ORDER, TALKS, UI } from '../src/talks/talks.data';
import type { LineBeat, Screen, TalkDef, TalkId } from '../src/talks/types';
import { VOICE_CLIPS } from '../src/talks/voice.data';
import { pointInRing } from '../src/world/footprints';
import { COWORK } from '../src/world/layers/landmarks/sites';
import { COWORK_TECH, LONG_TABLES } from '../src/world/layers/landmarks/coworkTech';
import {
  allLines,
  type CardPath,
  cardPaths,
  fillerCounts,
  GIGI,
  GIGI_FILLERS,
  gigiTags,
  KICKOFF_CAST,
  lineS,
  linesOn,
  longestGigiRun,
  quotedLines,
} from './gigi-lines';

/** Every human-readable string of the data file. */
function allStrings(): string[] {
  const out: string[] = [];
  const add = (value: unknown): void => {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) for (const item of value) add(item);
    else if (value && typeof value === 'object') for (const item of Object.values(value)) add(item);
  };
  add(TALKS);
  add(MAPSKY_LINES);
  add(UI);
  add(MAPSKY_NPC.name);
  return out;
}

const RUSSIAN = /\b(nu|davai|konechno)\b/gi;

/** Gigi by name (validate_riga.py GIGI_NAME): only his own lines and sourced quotes say it. */
const GIGI_NAME = /\b(der)?gigi\b/i;
/** The speaker, unnamed, said to say or think something (validate_riga.py ROLE_NOUNS, SAYING). */
const SAYING = 'says|said|thinks|thought|believes|claims|told|meant|wants|swears|reckons';
const SPEAKER_SAYS = new RegExp(String.raw`\b(speaker|presenter|host|guest)\s+(${SAYING})\b`, 'i');

/** Every screen of a talk: each slide's, and each line's that swaps the projector. */
function screensOf(talk: TalkDef): Screen[] {
  return [
    ...talk.slides.map((slide) => slide.screen),
    ...allLines(talk).flatMap((line) => (line.screen ? [line.screen] : [])),
  ];
}

describe('Mapsky data', () => {
  it('has the pitch with 8 slides and the talk with 10', () => {
    expect(TALKS.pitch.slides).toHaveLength(8);
    expect(TALKS.money.slides).toHaveLength(10);
    expect(TALKS.money.slides[0].screen.sub).toBe('Maps and Money');
    for (const id of TALK_ORDER) {
      expect(TALKS[id].id).toBe(id);
      expect(TALKS[id].best).toHaveLength(3);
      for (const slide of TALKS[id].slides) expect(slide.beats.length).toBeGreaterThan(0);
    }
  });

  it('has 25 daily lines with unique ids and known triggers', () => {
    expect(MAPSKY_LINES).toHaveLength(25);
    expect(new Set(MAPSKY_LINES.map((line) => line.id)).size).toBe(25);
    for (const line of MAPSKY_LINES) expect(TRIGGERS).toContain(line.trigger);
  });

  it('resolves every pool id to a wired line', () => {
    for (const pool of Object.keys(MAPSKY_POOLS) as PoolId[]) {
      for (const id of MAPSKY_POOLS[pool]) {
        const line = MAPSKY_LINES.find((item) => item.id === id);
        expect(line, `${pool}:${id}`).toBeDefined();
        expect(line?.wired).toBe('talk');
      }
      const lines = MAPSKY_POOLS[pool].map((id) => MAPSKY_LINES.find((item) => item.id === id));
      const expected = lines.reduce((n, line) => n + (line?.reaction ? 2 : 1), 0);
      expect(poolLines(pool)).toHaveLength(expected);
    }
    expect(MAPSKY_NPC.lines).toEqual(poolLines('before'));
  });

  it('plays each reaction as the next T line', () => {
    const before = poolLines('before');
    expect(before.slice(0, 2)).toEqual([
      'Welcome to the cowork. 32.648591, -16.908912. I rounded. Sorry.',
      'BitBlitBoi: He did not round.',
    ]);
    expect(before).toContain('Franchovy: Emotionally? Near the grill.');
    expect(poolLines('afterMoney')[1]).toMatch(/^\(Gigi raises a glass: "To uptime\."/);
  });

  it('keeps the prompts, footer and recording of both talks as they were', () => {
    expect(TALKS.pitch.speaker).toBe('mapsky');
    expect(TALKS.money.speaker).toBe('mapsky');
    expect(TALKS.pitch.prompt).toBe("E · Mapsky's pitch");
    expect(TALKS.money.prompt).toBe("E · Mapsky's talk: X Marks the Money");
    for (const id of ['pitch', 'money'] as const) {
      expect(TALKS[id].footer).toEqual({ brand: 'MAPSKY', note: 'CONFIDENTIAL · DO NOT FORK' });
    }
    expect(TALKS.pitch.audio?.slide).toBe(0);
    expect(TALKS.pitch.audio?.url).toMatch(/wepeace-pitch\.ogg/);
    expect(TALKS.pitch.audio?.label).toEqual({
      play: 'Play the 30s pitch (R)',
      stop: 'Stop pitch (R)',
      retry: 'Retry pitch (R)',
    });
    expect(TALKS.money.audio).toBeUndefined();
  });

  it('lists every talk once, each with a speaker, an E prompt and a footer', () => {
    expect([...TALK_ORDER].sort()).toEqual(Object.keys(TALKS).sort());
    expect(new Set(TALK_ORDER).size).toBe(TALK_ORDER.length);
    expect(SPEAKERS).toEqual([...new Set(TALK_ORDER.map((id) => TALKS[id].speaker))]);
    for (const id of TALK_ORDER) {
      expect(TALKS[id].prompt, id).toMatch(/^E · \S/);
      expect(TALKS[id].footer.brand, id).not.toBe('');
      expect(TALKS[id].footer.note, id).not.toBe('');
    }
  });

  it('keeps choice cards answerable and their auto pick valid', () => {
    for (const id of TALK_ORDER) {
      for (const slide of TALKS[id].slides) {
        for (const beat of slide.beats) {
          if (!isChoice(beat)) continue;
          const { options, autoPick, autoAfterS } = beat.choice;
          expect(options.length).toBeGreaterThan(0);
          expect(options.length).toBeLessThanOrEqual(3);
          expect(autoPick).toBeLessThan(options.length);
          expect(autoAfterS).toBeGreaterThan(0);
          for (const option of options) expect(option.beats.length).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe('talk text rules', () => {
  const strings = allStrings();
  const spoken = [
    ...TALK_ORDER.flatMap((id) => allLines(TALKS[id])).map((beat) => beat.text),
    ...MAPSKY_LINES.flatMap((line) => [line.text, ...(line.reaction ? [line.reaction.text] : [])]),
  ];

  it('checks the words of every talk, the kick-off included', () => {
    expect(TALK_ORDER).toContain('kickoff');
    for (const id of TALK_ORDER) {
      expect(strings, id).toContain(TALKS[id].title);
      expect(strings, id).toContain(TALKS[id].footer.note);
      for (const beat of allLines(TALKS[id])) expect(spoken, id).toContain(beat.text);
    }
  });

  it('keeps every spoken line at 100 characters or less', () => {
    for (const text of spoken) expect(text.length, text).toBeLessThanOrEqual(100);
  });

  it('bans the words the house rules ban', () => {
    const banned = [
      /blockchain/i,
      // Bitcoin is never "crypto", not even inside a word ("shitcrypto"); the title of Gigi's
      // talk, "Cryptography is Not Enough", may be named.
      /crypto(?!graph)/i,
      /escape/i,
      /trapped/i,
      /prison/i,
      // Week 6 stays secret from players.
      /submarine/i,
      /balloon/i,
      /\bRudi\b/i,
      /finale/i,
      /\bweek 6\b/i,
      /\bW6\b/i,
      /week six/i,
      // No violence: validate_riga.py's list, which leaves out the words the deck needs for
      // other things ("die" for the dice, "attack" and "war" as Bitcoin's own terms).
      /\bkill/i,
      /\bshoot/i,
      /\bguns?\b/i,
      /\bstab/i,
      /\bpunch/i,
      /murder/i,
      /slaughter/i,
      /massacre/i,
      /assassin/i,
      /behead/i,
      /tortur/i,
      /strangl/i,
      /bloodshed/i,
      /weapon/i,
      /\bknife/i,
      /\bknives/i,
      /\bswords?\b/i,
      /\bbombs?\b/i,
      /grenade/i,
      /\bpistols?\b/i,
      /\brifles?\b/i,
      /firearm/i,
      /explosive/i,
      /hostage/i,
      /kidnap/i,
      /\bcorpses?\b/i,
      /\bpoison/i,
      /suicide/i,
      // Madeira's history is never a joke: the talk's chain-and-slavery paradox stays out.
      /slaver/i,
      // No nationality caricature.
      /vodka/i,
      /\bbears?\b/i,
      /\bKGB\b/i,
      /comrade/i,
      /kremlin/i,
      /soviet/i,
      /babushka/i,
      // The game never labels him.
      /autis/i,
      // The "Maps" weeks are never explained.
      /called .?Maps|why .*Maps/i,
    ];
    for (const text of strings) {
      for (const pattern of banned) expect(text, `${pattern} in "${text}"`).not.toMatch(pattern);
    }
  });

  it('never lets the copies save Mapsky: he is thrown out in W2 (CLAUDE.md, Mapsky bullet)', () => {
    for (const text of strings) expect(text).not.toMatch(/sav(e|es|ed) (him|Mapsky)/i);
    const last = TALKS.pitch.slides.at(-1)?.beats.at(-1);
    expect(last && 'text' in last ? last.text : '').toMatch(/^Deck v48 (?!.*saved)/);
  });

  it('writes no accent: no phonetic spellings', () => {
    // Typical accent spellings: dropped articles are fine, letter swaps are not.
    const accent = [/\bzis\b/i, /\bzat\b/i, /\bvery\s+vell\b/i, /\bvat\b/i, /\bvhy\b/i, /\bda\b/i];
    for (const text of strings) for (const pattern of accent) expect(text).not.toMatch(pattern);
  });

  it('uses at most two Russian words per talk and per line', () => {
    for (const id of TALK_ORDER) {
      const words = allLines(TALKS[id]).flatMap((beat) => beat.text.match(RUSSIAN) ?? []);
      expect(words.length, id).toBeLessThanOrEqual(2);
    }
    for (const line of MAPSKY_LINES) {
      expect((line.text.match(RUSSIAN) ?? []).length).toBeLessThanOrEqual(2);
    }
  });

  it('says Timechain with a capital T', () => {
    // Art ids are code, not text: only the words a player reads.
    for (const text of strings.filter((item) => item.includes(' '))) {
      expect(text).not.toMatch(/\btimechain\b/);
    }
  });
});

/**
 * Walk a talk to its end with next, answering card k (from 0) with pick(k, its auto pick); the
 * first answer by default.
 */
function playThrough(
  id: TalkId,
  pick: (card: number, autoPick: number) => number = () => 0,
): { state: TalkState; steps: number; lines: string[]; beats: LineBeat[] } {
  let state = startTalk(id);
  const beats: LineBeat[] = [];
  let steps = 0;
  let cards = 0;
  while (!state.done && steps < 1000) {
    const choice = openChoice(state);
    if (choice) {
      state = reduceTalk(state, { type: 'choose', index: pick(cards, choice.autoPick) });
      cards += 1;
    }
    const line = currentLine(state);
    if (line) beats.push(line);
    state = reduceTalk(state, { type: 'next' });
    steps += 1;
  }
  return { state, steps, lines: beats.map((beat) => beat.text), beats };
}

describe('talk engine', () => {
  it('runs every talk start to end', () => {
    for (const id of TALK_ORDER) {
      const { state, lines } = playThrough(id);
      expect(state.done).toBe('seen');
      expect(lines.length).toBeGreaterThan(20);
    }
    expect(playThrough('money').lines.slice(-3)).toEqual([
      '...Shadrach.',
      'You can keep the copies. All pins still need my signature.',
      '(Gigi removes Mapsky from the group. The map stays up on Shadrach’s laptop.)',
    ]);
  });

  it('walks beats, then slides', () => {
    let state = startTalk('pitch');
    expect(state.slide).toBe(0);
    expect(currentLine(state)?.text).toMatch(/61 slides/);
    for (let i = 0; i < TALKS.pitch.slides[0].beats.length; i += 1) {
      state = reduceTalk(state, { type: 'next' });
    }
    expect(state.slide).toBe(1);
    expect(state.beat).toBe(0);
    expect(linesOf(state)).toHaveLength(1);
  });

  it('stays on slide 0 for prevSlide and ends after the last nextSlide', () => {
    const start = startTalk('money');
    expect(reduceTalk(start, { type: 'prevSlide' }).slide).toBe(0);
    let state = start;
    for (let i = 0; i < 10; i += 1) state = reduceTalk(state, { type: 'nextSlide' });
    expect(state.done).toBe('seen');
    expect(reduceTalk(state, { type: 'next' })).toBe(state);
  });

  it('holds at a choice until answered, and picks by itself after the wait', () => {
    let state = startTalk('money', 5);
    while (!openChoice(state)) state = reduceTalk(state, { type: 'next' });
    expect(screenOf(state).art).toBe('gateway');
    expect(reduceTalk(state, { type: 'next' })).toEqual(state);
    expect(reduceTalk(state, { type: 'choose', index: 7 })).toEqual(state);
    const waited = reduceTalk(state, { type: 'tick', dt: 9.9 });
    expect(openChoice(waited)).not.toBeNull();
    const auto = reduceTalk(waited, { type: 'tick', dt: 0.2 });
    expect(auto.choice?.picked).toBe(0);
    expect(currentLine(auto)?.speaker).toBe('Shadrach');
    const picked = reduceTalk(state, { type: 'choose', index: 1 });
    expect(currentLine(picked)?.speaker).toBe('BrainOrb');
    const after = reduceTalk(picked, { type: 'next' });
    expect(screenOf(after).art).toBe('mesh');
  });

  it('names no weekday on the pitch card: it plays on Monday (newcomer check 2)', () => {
    const days = /MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY/i;
    expect(TALKS.pitch.card).not.toMatch(days);
    expect(TALKS.pitch.card).toBe('MAPS · THE PITCH · THE ANNEX');
    // The W2 talk keeps its day.
    expect(TALKS.money.card).toBe('MAPS · TUESDAY TALKS · THE ANNEX');
  });

  it('lets LGTM answer the pitch card after 20 s', () => {
    let state = startTalk('pitch', 7);
    while (!openChoice(state)) state = reduceTalk(state, { type: 'next' });
    expect(openChoice(state)?.prompt).toBe('Who has a copy?');
    expect(screenOf(state).art).toBe('crash');
    expect(screenOf(state).builder?.text).toMatch(/Null Island/);
    state = reduceTalk(state, { type: 'tick', dt: 20 });
    expect(currentLine(state)?.speaker).toBe('LGTM');
  });

  it('skips to done "skipped" and toggles the Builder note', () => {
    const state = startTalk('pitch', 3);
    expect(reduceTalk(state, { type: 'skip' }).done).toBe('skipped');
    const open = reduceTalk(state, { type: 'builder' });
    expect(open.builder).toBe(true);
    expect(reduceTalk(open, { type: 'builder' }).builder).toBe(false);
    expect(reduceTalk(open, { type: 'builder', on: true }).builder).toBe(true);
  });

  it('gives the same state for the same actions', () => {
    const actions: TalkAction[] = [
      { type: 'next' },
      { type: 'nextSlide' },
      { type: 'builder' },
      { type: 'next' },
      { type: 'prevSlide' },
      { type: 'tick', dt: 3 },
    ];
    const a = replayTalk(startTalk('pitch'), actions);
    const b = replayTalk(startTalk('pitch'), actions);
    expect(a).toEqual(b);
    expect(a.slide).toBe(0);
    expect(a.builder).toBe(true);
  });

  it('clamps a start slide', () => {
    expect(startTalk('pitch', 99).slide).toBe(7);
    expect(startTalk('pitch', -3).slide).toBe(0);
    expect(startTalk('pitch', 1.5).slide).toBe(0);
  });
});

describe('talks save', () => {
  it('survives junk', () => {
    const empty = emptyTalksSave();
    for (const text of [null, '', 'nope', '{', 'null', '[]', '42', '{"v":2}']) {
      expect(parseTalksSave(text)).toEqual(empty);
    }
    const odd = parseTalksSave(
      JSON.stringify({ v: 1, seen: { pitch: 'yes', money: true }, skipped: 3, resume: 'x' }),
    );
    expect(odd.seen).toEqual({ kickoff: false, pitch: false, money: true });
    expect(odd.skipped).toEqual({ kickoff: false, pitch: false, money: false });
    expect(odd.resume).toEqual({});
    const bad = parseTalksSave(JSON.stringify({ v: 1, resume: { talk: 'pitch', slide: 8 } }));
    expect(bad.resume).toEqual({});
    const junk = { kickoff: '4', pitch: 1.5, money: -1, finale: 2 };
    expect(parseTalksSave(JSON.stringify({ v: 1, resume: junk })).resume).toEqual({});
  });

  it('round-trips the resume slide', () => {
    const save = { ...emptyTalksSave(), resume: { money: 6 } };
    expect(parseTalksSave(JSON.stringify(save))).toEqual(save);
  });

  it('keeps one resume slide per talk, each checked against its own talk', () => {
    const save = emptyTalksSave();
    save.resume = { kickoff: 4, pitch: 1, money: 9 };
    expect(parseTalksSave(JSON.stringify(save))).toEqual(save);
    // Slide 9 exists in the money talk (10 slides), not in the pitch (8).
    const past = { v: 1, resume: { pitch: 9, money: 9 } };
    expect(parseTalksSave(JSON.stringify(past)).resume).toEqual({ money: 9 });
  });

  it('round-trips a save with all three talks', () => {
    const save = emptyTalksSave();
    save.seen.kickoff = true;
    save.skipped.pitch = true;
    save.seen.money = true;
    save.resume = { kickoff: TALKS.kickoff.slides.length - 1 };
    expect(parseTalksSave(JSON.stringify(save))).toEqual(save);
  });

  it('reads a save from before the kick-off: the kick-off waits, the rest is kept', () => {
    const old = JSON.stringify({
      v: 1,
      seen: { pitch: true, money: false },
      skipped: { pitch: false, money: true },
      resume: { talk: 'money', slide: 3 },
    });
    const save = parseTalksSave(old);
    expect(save.seen).toEqual({ kickoff: false, pitch: true, money: false });
    expect(save.skipped).toEqual({ kickoff: false, pitch: false, money: true });
    // Its one { talk, slide } becomes that talk's own slide.
    expect(save.resume).toEqual({ money: 3 });
    expect(nextTalk(save, 'gigi')).toBe('kickoff');
    expect(nextTalk(save, 'mapsky')).toBeNull();
  });

  it('starts with one flag per talk of the offer order, all false', () => {
    const save = emptyTalksSave();
    for (const flags of [save.seen, save.skipped]) {
      expect(Object.keys(flags)).toEqual([...TALK_ORDER]);
      expect(Object.values(flags).every((flag) => flag === false)).toBe(true);
    }
    expect(save.resume).toEqual({});
  });
});

describe('talk offer', () => {
  const mapsky = { x: MAPSKY_NPC.x ?? 0, z: MAPSKY_NPC.z ?? 0 };
  const near = { x: mapsky.x + 2, z: mapsky.z };
  const far = { x: mapsky.x + 2.6, z: mapsky.z };

  it('offers only within 2.5 m, not riding, not blocked', () => {
    const save = emptyTalksSave();
    expect(offerAt(save, near, { mapsky }, false, false)).toBe('pitch');
    expect(offerAt(save, far, { mapsky }, false, false)).toBeNull();
    expect(offerAt(save, near, { mapsky }, true, false)).toBeNull();
    expect(offerAt(save, near, { mapsky }, false, true)).toBeNull();
    expect(offerAt(save, near, { mapsky: null }, false, false)).toBeNull();
    expect(offerAt(save, near, {}, false, false)).toBeNull();
  });

  it('offers the pitch first, the money talk after, none after both', () => {
    const save = emptyTalksSave();
    expect(nextTalk(save, 'mapsky')).toBe('pitch');
    expect(poolFor(save)).toBe('before');
    save.skipped.pitch = true;
    expect(nextTalk(save, 'mapsky')).toBe('money');
    expect(poolFor(save)).toBe('afterPitch');
    save.seen.money = true;
    expect(nextTalk(save, 'mapsky')).toBeNull();
    expect(poolFor(save)).toBe('afterMoney');
    expect(offerAt(save, near, { mapsky }, false, false)).toBeNull();
  });

  it('holds a talk allow() keeps back, without skipping to the one after it', () => {
    const save = emptyTalksSave();
    const noMoney = (id: TalkId): boolean => id !== 'money';
    expect(offerAt(save, near, { mapsky }, false, false, noMoney)).toBe('pitch');
    save.seen.pitch = true;
    // The money talk is next, but held: Mapsky offers nothing (src/talks/gates.ts).
    expect(offerAt(save, near, { mapsky }, false, false, noMoney)).toBeNull();
    expect(offerAt(save, near, { mapsky }, false, false)).toBe('money');
    const noPitch = (id: TalkId): boolean => id !== 'pitch';
    expect(offerAt(emptyTalksSave(), near, { mapsky }, false, false, noPitch)).toBeNull();
  });
});

describe('two speakers', () => {
  // Three metres apart: both in reach of a player between them.
  const gigi = { x: 0, z: 0 };
  const mapsky = { x: 3, z: 0 };
  const both = { gigi, mapsky };

  it('offers the talk of the nearer speaker', () => {
    const save = emptyTalksSave();
    expect(offerAt(save, { x: 1, z: 0 }, both, false, false)).toBe('kickoff');
    expect(offerAt(save, { x: 2, z: 0 }, both, false, false)).toBe('pitch');
    expect(offerAt(save, { x: -1, z: 0 }, both, false, false)).toBe('kickoff');
    expect(offerAt(save, { x: 4, z: 0 }, both, false, false)).toBe('pitch');
  });

  it('lets a speaker with nothing left offer nothing, while the other one still offers', () => {
    const save = emptyTalksSave();
    save.skipped.kickoff = true;
    expect(nextTalk(save, 'gigi')).toBeNull();
    // Gigi is done: E near him offers nothing, unless Mapsky is in reach too.
    expect(offerAt(save, { x: -1, z: 0 }, both, false, false)).toBeNull();
    expect(offerAt(save, { x: 1, z: 0 }, { gigi }, false, false)).toBeNull();
    expect(offerAt(save, { x: 1, z: 0 }, both, false, false)).toBe('pitch');
    save.seen.pitch = true;
    save.seen.money = true;
    expect(offerAt(save, { x: 1.5, z: 0 }, both, false, false)).toBeNull();
  });

  it('passes over a held talk to the other speaker in reach', () => {
    const noKickoff = (id: TalkId): boolean => id !== 'kickoff';
    expect(offerAt(emptyTalksSave(), { x: 1, z: 0 }, both, false, false, noKickoff)).toBe('pitch');
    expect(offerAt(emptyTalksSave(), { x: -1, z: 0 }, both, false, false, noKickoff)).toBeNull();
  });

  it("keeps each speaker's talks apart: the kick-off moves no Mapsky line", () => {
    expect(SPEAKERS).toEqual(['gigi', 'mapsky']);
    expect(TALK_ORDER.filter((id) => TALKS[id].speaker === 'gigi')).toEqual(['kickoff']);
    expect(TALK_ORDER.filter((id) => TALKS[id].speaker === 'mapsky')).toEqual(['pitch', 'money']);
    const save = emptyTalksSave();
    save.seen.kickoff = true;
    expect(poolFor(save)).toBe('before');
    expect(nextTalk(save, 'mapsky')).toBe('pitch');
  });
});

describe('Mapsky in the courtyard', () => {
  const x = MAPSKY_NPC.x ?? Number.NaN;
  const z = MAPSKY_NPC.z ?? Number.NaN;

  it('stands on the courtyard floor, outside the lock-in reach', () => {
    expect(pointInRing(COWORK.courtyard, x, z)).toBe(true);
    expect(nearAnnexWall(x, z)).toBe(false);
    const { pergola } = COWORK;
    expect(x > pergola.x0 && x < pergola.x1 && z > pergola.z0 && z < pergola.z1).toBe(true);
  });

  it('keeps at least 1 m from both long tables and faces the Demo Day screen', () => {
    for (const table of Object.values(LONG_TABLES)) {
      const dx = Math.max(table.x0 - x, 0, x - table.x1);
      const dz = Math.max(Math.abs(z - table.z) - 0.45, 0);
      expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(1);
    }
    // Facing -x (0 looks +z), towards the screen at x 147.95.
    expect(Math.sin(MAPSKY_NPC.facing)).toBeCloseTo(-1);
    expect(MAPSKY_NPC.model).toBe('assets/models/story/mapsky.glb');
    expect(MAPSKY_NPC.tint).toBeUndefined();
  });
});

describe("Gigi's kick-off", () => {
  const kickoff = TALKS.kickoff;
  // The caps of the content team's validator (validate_riga.py), each on every path through the
  // cards: 27 today, three cards of three answers. The skip card is no path.
  const paths = cardPaths(kickoff);
  const autoPicks = kickoff.slides.flatMap((slide) =>
    slide.beats.flatMap((beat) => (isChoice(beat) ? [beat.choice.autoPick] : [])),
  );
  const same = (a: readonly number[], b: readonly number[]): boolean =>
    a.length === b.length && a.every((value, i) => value === b[i]);
  const autoPath = paths.find((path) => same(path.picks, autoPicks));
  const gigiSays = (beats: readonly LineBeat[]): LineBeat[] =>
    beats.filter((beat) => beat.speaker === GIGI);
  const seconds = (path: CardPath): number =>
    linesOn(path).reduce((sum, line) => sum + lineS(line), 0);

  it('is the first talk on offer, by Gigi, with its own prompt and no recording', () => {
    expect(TALK_ORDER[0]).toBe('kickoff');
    expect(kickoff.speaker).toBe('gigi');
    expect(kickoff.prompt).toBe("E · Gigi's kick-off");
    expect(nextTalk(emptyTalksSave(), 'gigi')).toBe('kickoff');
    expect(kickoff.audio).toBeUndefined();
  });

  it('credits the Riga talk and its licence on the title slide, in the footer, in a source', () => {
    expect(kickoff.slides[0].screen.sub).toMatch(/Gigi · Riga 2022 · CC BY-SA 4\.0/);
    expect(kickoff.footer.note).toMatch(/RIGA 2022 · CC BY-SA 4\.0/);
    expect(kickoff.slides[0].builder?.source).toMatch(/^https:\/\/dergigi\.com\//);
    for (const slide of kickoff.slides) {
      expect(slide.builder?.source, slide.screen.title).toMatch(/^https:\/\//);
    }
  });

  it('walks its cards as the engine does: the auto path and the last answers', () => {
    expect(paths.length).toBeGreaterThan(1);
    expect(autoPath).toBeDefined();
    const auto = playThrough('kickoff', (_card, autoPick) => autoPick);
    expect(auto.state.done).toBe('seen');
    expect(auto.beats).toEqual(autoPath ? linesOn(autoPath) : []);
    const last = paths[paths.length - 1];
    expect(playThrough('kickoff', (card) => last.picks[card]).beats).toEqual(linesOn(last));
  });

  it('tags every Gigi line once: a cut of his reading in his voice, or a listed filler', () => {
    // CLAUDE.md "Gigi's release": a cut plays its clip, which says exactly the line; a filler is
    // on the content team's list, text only, at most 60 characters. Choice answers and the skip
    // card count; a tag further up (the line before's) does not. More than 20 distinct lines:
    // 38 cuts and a filler today.
    const tags = gigiTags(kickoff);
    expect(tags.size).toBeGreaterThan(20);
    for (const line of gigiSays(allLines(kickoff))) {
      const tag = tags.get(line.text) ?? null;
      const at = `gigi.data.ts: ${line.text}`;
      expect(tag?.kind, at).toMatch(/^(cut|filler)$/);
      if (tag?.kind === 'cut') {
        expect(line.voice, at).toBe(tag.clip);
        expect(VOICE_CLIPS[tag.clip]?.speaker, at).toBe('gigi');
        expect(VOICE_CLIPS[tag.clip]?.text, at).toBe(line.text);
      } else {
        expect(GIGI_FILLERS, at).toContain(line.text);
        expect(line.voice, at).toBeUndefined();
        expect(line.text.length, at).toBeLessThanOrEqual(60);
      }
    }
  });

  it('keeps his fillers to at most 12, never 3 in a row', () => {
    const { count, inARow } = fillerCounts(kickoff, gigiTags(kickoff));
    expect(count).toBeLessThanOrEqual(12);
    expect(inARow).toBeLessThanOrEqual(2);
  });

  it('gives Gigi at most 4 lines in a row on every path, stage directions inside a run', () => {
    for (const path of paths) {
      expect(longestGigiRun(path.beats), `answers ${path.picks}`).toBeLessThanOrEqual(4);
    }
  });

  it('takes at most 240 s on every path, a clip at its length plus 0.3 s', () => {
    // A read-through, not a runtime timer: the talk never moves on by itself.
    for (const path of paths) {
      expect(seconds(path), `answers ${path.picks}`).toBeLessThanOrEqual(240);
    }
    expect((autoPath?.beats ?? []).some((beat) => beat?.voice !== undefined)).toBe(true);
  });

  it('asks at least one card: 1 to 3 answers, its auto pick one of them, a wait above 0', () => {
    expect(autoPicks.length).toBeGreaterThanOrEqual(1);
    for (const slide of kickoff.slides) {
      for (const beat of slide.beats) {
        if (!isChoice(beat)) continue;
        const { options, autoPick, autoAfterS } = beat.choice;
        expect(options.length).toBeGreaterThanOrEqual(1);
        expect(options.length).toBeLessThanOrEqual(3);
        expect(Number.isInteger(autoPick)).toBe(true);
        expect(autoPick).toBeGreaterThanOrEqual(0);
        expect(autoPick).toBeLessThan(options.length);
        expect(autoAfterS).toBeGreaterThan(0);
      }
    }
  });

  it('ends every path on the white rabbit, said by the room; Gigi never names it', () => {
    // His talk never names the rabbit, and he says only its words (CLAUDE.md "Gigi's release").
    for (const path of paths) {
      const last = linesOn(path).at(-1);
      expect(last?.text, `answers ${path.picks}`).toMatch(/white rabbit/i);
      expect(last?.speaker, `answers ${path.picks}`).not.toBe(GIGI);
    }
    for (const line of gigiSays(allLines(kickoff))) expect(line.text).not.toMatch(/rabbit/i);
    const { state, lines } = playThrough('kickoff');
    expect(state.done).toBe('seen');
    expect(lines.at(-1)).toMatch(/white rabbit/i);
  });

  it('gives FLX600 at most one line on every path', () => {
    for (const path of paths) {
      const flx = linesOn(path).filter((line) => line.speaker === 'FLX600');
      expect(flx.length, `answers ${path.picks}`).toBeLessThanOrEqual(1);
    }
  });

  it('keeps its spoken lines at 100 characters', () => {
    for (const line of allLines(kickoff)) {
      expect(line.text.length, line.text).toBeLessThanOrEqual(100);
    }
  });

  it('keeps every screen to a title of 40, a sub of 100 and its own notebook sketches', () => {
    // validate_riga.py check_screen, on each slide and each line that swaps the projector:
    // answers and the skip card included, though the projector shows neither (see 'the
    // projector').
    const screens = screensOf(kickoff);
    expect(screens.length).toBeGreaterThan(kickoff.slides.length);
    for (const { title, sub, art } of screens) {
      expect(title.length, title).toBeGreaterThan(0);
      expect(title.length, title).toBeLessThanOrEqual(40);
      if (sub !== undefined) {
        expect(sub.length, sub).toBeGreaterThan(0);
        expect(sub.length, sub).toBeLessThanOrEqual(100);
      }
      expect(art, title).toMatch(/^kickoff-/);
    }
  });

  it("speaks only with the validator's cast", () => {
    // validate_riga.py CAST: anyone else is a name the room may not use.
    for (const line of allLines(kickoff)) {
      if (line.speaker !== null) expect(KICKOFF_CAST, line.text).toContain(line.speaker);
    }
  });

  it('never lets the room speak for Gigi or stage him, and his fillers never name him', () => {
    // validate_riga.py: a room line, a stage direction or a filler that names Gigi is an error
    // unless it is a verbatim quote with its source ("// quote: <https source>" above it); a
    // room line that has the speaker say something puts words on him unnamed. Card texts are
    // the room's words too.
    const tags = gigiTags(kickoff);
    const quoted = quotedLines(kickoff);
    const room = allLines(kickoff).filter(
      (line) => line.speaker !== GIGI || tags.get(line.text)?.kind === 'filler',
    );
    expect(room.length).toBeGreaterThan(20);
    for (const line of room) {
      if (quoted.has(line.text)) continue;
      expect(line.text, `${line.speaker ?? 'stage'}: ${line.text}`).not.toMatch(GIGI_NAME);
      expect(line.text, `${line.speaker ?? 'stage'}: ${line.text}`).not.toMatch(SPEAKER_SAYS);
    }
    const cards = kickoff.slides.flatMap((slide) =>
      slide.beats.flatMap((beat) => (isChoice(beat) ? [beat.choice] : [])),
    );
    for (const { prompt, options } of cards) {
      for (const text of [prompt, ...options.map((option) => option.label)]) {
        expect(text).not.toMatch(GIGI_NAME);
      }
    }
  });
});

describe('the projector', () => {
  it('swaps its screen only from a slide beat: no answer and no skip-card line has one', () => {
    // engine.ts screenOf reads the slide's beats only, so a screen on an answer or on the skip
    // card would never show (scripts/deck2ts.mjs refuses one).
    for (const id of TALK_ORDER) {
      for (const slide of TALKS[id].slides) {
        for (const beat of slide.beats) {
          if (!isChoice(beat)) continue;
          for (const line of beat.choice.options.flatMap((option) => option.beats)) {
            expect(line.screen, `${id}: ${line.text}`).toBeUndefined();
          }
        }
      }
      for (const line of TALKS[id].best) expect(line.screen, `${id}: ${line.text}`).toBeUndefined();
    }
  });
});

describe("Gigi's kick-off spot", () => {
  const { x, z, facing } = KICKOFF_STAGE;

  it('stands on the courtyard floor under the pergola', () => {
    expect(pointInRing(COWORK.courtyard, x, z)).toBe(true);
    const { pergola } = COWORK;
    expect(x > pergola.x0 && x < pergola.x1 && z > pergola.z0 && z < pergola.z1).toBe(true);
  });

  it('keeps his whole E reach clear of the lock-in strip along the annex wall', () => {
    expect(nearAnnexWall(x, z)).toBe(false);
    for (let k = 0; k < 72; k += 1) {
      const a = (k / 72) * Math.PI * 2;
      for (const r of [OFFER_M / 2, OFFER_M]) {
        const px = x + Math.cos(a) * r;
        const pz = z + Math.sin(a) * r;
        expect(nearAnnexWall(px, pz), `${px.toFixed(2)}, ${pz.toFixed(2)}`).toBe(false);
      }
    }
  });

  it('keeps at least 1 m from both long tables', () => {
    for (const table of Object.values(LONG_TABLES)) {
      const dx = Math.max(table.x0 - x, 0, x - table.x1);
      const dz = Math.max(Math.abs(z - table.z) - 0.45, 0);
      expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(1);
    }
  });

  it('faces the room with the Demo Day screen at his back', () => {
    const screen = COWORK_TECH.find((item) => item.model === 'projector_screen');
    expect(screen).toBeDefined();
    // Facing +x (0 looks +z): towards the long tables, away from the screen.
    expect(Math.sin(facing)).toBeCloseTo(1);
    expect(x).toBeGreaterThan(screen?.x ?? Infinity);
    expect(Math.hypot(x - (screen?.x ?? 0), z - (screen?.z ?? 0))).toBeLessThan(6);
  });

  it("stands out of Mapsky's reach, so E near one never offers the other's talk", () => {
    const mapsky = { x: MAPSKY_NPC.x ?? Number.NaN, z: MAPSKY_NPC.z ?? Number.NaN };
    expect(Math.hypot(x - mapsky.x, z - mapsky.z)).toBeGreaterThan(2 * OFFER_M);
  });
});

describe('NPC setLines', () => {
  it('restarts a dialog over the new lines (what setLines builds)', () => {
    const fresh = createDialog(poolLines('afterMoney'));
    expect(fresh.current).toBeNull();
    expect(fresh.next()).toMatch(/server dies/);
  });

  it('returns false for an unknown id', () => {
    const element = { style: { cssText: '', display: '' }, className: '', remove: () => {} };
    vi.stubGlobal('document', { createElement: () => element });
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
    try {
      const npcs = createNpcSystem({
        scene: {} as Scene,
        physics: {} as PhysicsWorld,
        hudContainer: { append: () => {} } as unknown as HTMLElement,
        heightAt: () => 0,
        arrivalOf: () => null,
        nearestFree: (px, pz) => ({ x: px, z: pz }),
        defs: [],
      });
      expect(npcs.setLines('mapsky', poolLines('afterPitch'))).toBe(false);
      npcs.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('talk overlay helpers', () => {
  it('reads ?talk= for the talks only, never the taxi talk', () => {
    expect(talkParam('?talk=pitch')).toBe('pitch');
    expect(talkParam('?intro=0&talk=money')).toBe('money');
    expect(talkParam('?talk=kickoff')).toBe('kickoff');
    for (const id of TALK_ORDER) expect(talkParam(`?talk=${id}`)).toBe(id);
    expect(talkParam('?talk=finale')).toBeNull();
    // ?talk=1 opens the taxi's CONVINCE! (game.ts), not a slide talk.
    expect(talkParam('?talk=1')).toBeNull();
    expect(talkParam('')).toBeNull();
  });

  it('draws every art id the talks use as one small SVG', () => {
    const used = new Set<string>();
    for (const id of TALK_ORDER) {
      for (const slide of TALKS[id].slides) {
        used.add(slide.screen.art);
        for (const beat of slide.beats) if (!isChoice(beat) && beat.screen) used.add(beat.screen.art);
      }
    }
    for (const art of used) expect(ART_IDS).toContain(art);
    for (const art of ART_IDS) {
      const markup = artSvg(art);
      expect(markup.startsWith('<svg')).toBe(true);
      expect(markup).not.toMatch(/<image|href=/);
      expect(markup.length).toBeLessThan(4000);
    }
  });
});

describe('the Monday pitch', () => {
  it('sends nobody to a grill or another day: it plays before the first barbecue', () => {
    const said = JSON.stringify(TALKS.pitch.slides);
    expect(said).not.toMatch(/grill|Come Monday/i);
  });
});

describe('the recorded pitch', () => {
  it('plays only on the opening slide of the pitch, and never with the sound off', () => {
    expect(audioPlayable('pitch', 0, 'talk', false)).toBe(true);
    // ?audio=0 or the sound-effects switch: no button, no voice at full volume.
    expect(audioPlayable('pitch', 0, 'talk', true)).toBe(false);
    expect(audioPlayable('pitch', 1, 'talk', false)).toBe(false);
    expect(audioPlayable('pitch', 0, 'skipped', false)).toBe(false);
    expect(audioPlayable('money', 0, 'talk', false)).toBe(false);
    expect(audioPlayable('kickoff', 0, 'talk', false)).toBe(false);
  });

  it('is the only recording of any talk, and only Mapsky is heard in it', () => {
    const recorded = TALK_ORDER.filter((id) => TALKS[id].audio !== undefined);
    expect(recorded).toEqual(['pitch']);
    // Gigi's line was cut out of it on 2026-12-09 (docs/ASSETS.md): his voice is his reading's.
    expect(TALKS.pitch.audio?.speakers).toEqual(['mapsky']);
    for (const id of TALK_ORDER) {
      for (let slide = 0; slide < TALKS[id].slides.length; slide += 1) {
        expect(audioPlayable(id, slide, 'talk', false)).toBe(id === 'pitch' && slide === 0);
      }
    }
  });
});
