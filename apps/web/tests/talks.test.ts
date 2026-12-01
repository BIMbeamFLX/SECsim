import type { Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { nearAnnexWall } from '../src/lockin';
import { createDialog } from '../src/npc/logic';
import { createNpcSystem } from '../src/npc/system';
import type { PhysicsWorld } from '../src/physics/world';
import { pitchPlayable, talkParam } from '../src/talks';
import { ART_IDS, artSvg } from '../src/talks/art';
import {
  currentLine,
  emptyTalksSave,
  isChoice,
  linesOf,
  nextTalk,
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
import {
  type Beat,
  type LineBeat,
  MAPSKY_LINES,
  MAPSKY_NPC,
  MAPSKY_POOLS,
  type PoolId,
  poolLines,
  TALK_ORDER,
  TALKS,
  type TalkId,
  TRIGGERS,
  UI,
} from '../src/talks/mapsky.data';
import { pointInRing } from '../src/world/footprints';
import { COWORK } from '../src/world/layers/landmarks/sites';
import { LONG_TABLES } from '../src/world/layers/landmarks/coworkTech';

/** Every line beat of a talk, choice answers included, plus the skip card. */
function talkLines(id: TalkId): LineBeat[] {
  const out: LineBeat[] = [];
  const walk = (beats: readonly Beat[]): void => {
    for (const beat of beats) {
      if ('choice' in beat) for (const option of beat.choice.options) walk(option.beats);
      else out.push(beat);
    }
  };
  for (const slide of TALKS[id].slides) walk(slide.beats);
  out.push(...TALKS[id].best);
  return out;
}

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

describe('Mapsky text rules', () => {
  const strings = allStrings();
  const spoken = [
    ...TALK_ORDER.flatMap(talkLines).map((beat) => beat.text),
    ...MAPSKY_LINES.flatMap((line) => [line.text, ...(line.reaction ? [line.reaction.text] : [])]),
  ];

  it('keeps every spoken line at 100 characters or less', () => {
    for (const text of spoken) expect(text.length, text).toBeLessThanOrEqual(100);
  });

  it('bans the words the house rules ban', () => {
    const banned = [
      /blockchain/i,
      /crypto/i,
      /escape/i,
      /trapped/i,
      /prison/i,
      // Week 6 stays secret from players.
      /submarine/i,
      /balloon/i,
      /\bRudi\b/i,
      /finale/i,
      // No violence.
      /\bkill/i,
      /\bshoot/i,
      /\bguns?\b/i,
      /\bstab/i,
      /\bpunch/i,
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
      const words = talkLines(id).flatMap((beat) => beat.text.match(RUSSIAN) ?? []);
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

/** Walk a talk to its end with next, answering each card with 0. */
function playThrough(id: TalkId): { state: TalkState; steps: number; lines: string[] } {
  let state = startTalk(id);
  const lines: string[] = [];
  let steps = 0;
  while (!state.done && steps < 1000) {
    if (openChoice(state)) state = reduceTalk(state, { type: 'choose', index: 0 });
    const line = currentLine(state);
    if (line) lines.push(line.text);
    state = reduceTalk(state, { type: 'next' });
    steps += 1;
  }
  return { state, steps, lines };
}

describe('talk engine', () => {
  it('runs both talks start to end', () => {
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
    expect(odd.seen).toEqual({ pitch: false, money: true });
    expect(odd.skipped).toEqual({ pitch: false, money: false });
    expect(odd.resume).toBeNull();
    const bad = parseTalksSave(JSON.stringify({ v: 1, resume: { talk: 'pitch', slide: 8 } }));
    expect(bad.resume).toBeNull();
  });

  it('round-trips the resume slide', () => {
    const save = { ...emptyTalksSave(), resume: { talk: 'money' as const, slide: 6 } };
    expect(parseTalksSave(JSON.stringify(save))).toEqual(save);
  });
});

describe('talk offer', () => {
  const mapsky = { x: MAPSKY_NPC.x ?? 0, z: MAPSKY_NPC.z ?? 0 };
  const near = { x: mapsky.x + 2, z: mapsky.z };
  const far = { x: mapsky.x + 2.6, z: mapsky.z };

  it('offers only within 2.5 m, not riding, not blocked', () => {
    const save = emptyTalksSave();
    expect(offerAt(save, near, mapsky, false, false)).toBe('pitch');
    expect(offerAt(save, far, mapsky, false, false)).toBeNull();
    expect(offerAt(save, near, mapsky, true, false)).toBeNull();
    expect(offerAt(save, near, mapsky, false, true)).toBeNull();
    expect(offerAt(save, near, null, false, false)).toBeNull();
  });

  it('offers the pitch first, the money talk after, none after both', () => {
    const save = emptyTalksSave();
    expect(nextTalk(save)).toBe('pitch');
    expect(poolFor(save)).toBe('before');
    save.skipped.pitch = true;
    expect(nextTalk(save)).toBe('money');
    expect(poolFor(save)).toBe('afterPitch');
    save.seen.money = true;
    expect(nextTalk(save)).toBeNull();
    expect(poolFor(save)).toBe('afterMoney');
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
    expect(MAPSKY_NPC.appModel).toBeUndefined();
    expect(MAPSKY_NPC.tint).toBeUndefined();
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
  it('reads ?talk= for the two talks only', () => {
    expect(talkParam('?talk=pitch')).toBe('pitch');
    expect(talkParam('?intro=0&talk=money')).toBe('money');
    expect(talkParam('?talk=finale')).toBeNull();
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
    expect(pitchPlayable('pitch', 0, 'talk', false)).toBe(true);
    // ?audio=0 or the sound-effects switch: no button, no voice at full volume.
    expect(pitchPlayable('pitch', 0, 'talk', true)).toBe(false);
    expect(pitchPlayable('pitch', 1, 'talk', false)).toBe(false);
    expect(pitchPlayable('pitch', 0, 'skipped', false)).toBe(false);
    expect(pitchPlayable('money', 0, 'talk', false)).toBe(false);
  });
});
