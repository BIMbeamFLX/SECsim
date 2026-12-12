/**
 * Gigi's week 1 kick-off (docs/talks/kickoff.md, docs/WEEK-PLAN.md 1.1): E offers it only during
 * its story step and Mapsky offers nothing in week 1; the staging stands Gigi, Jin and Pablo and
 * seats the cohort in the courtyard, and gives back only what it still holds
 * (tests/week1-hub.test.ts checks that the hub calls it); the talk can be skipped, is credited and
 * keeps house style, and Gigi says only cuts of his talk and a few fillers (CLAUDE.md "Gigi's
 * release"; the tag and path readers of tests/gigi-lines.ts are checked here on made-up decks).
 * Its caps (length, cards, runs, fillers, the rabbit) live in tests/talks.test.ts. The overlay is
 * DOM and stays out: the offer runs with the view mocked.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WAKES } from '../src/calendar/days';
import { KICKOFF_PLACES, stageKickoff } from '../src/kickoff/stage';
import { nearAnnexWall } from '../src/lockin';
import { COHORT } from '../src/missions/bayOutings';
import { NPC } from '../src/npc/data';
import { BEATS, OBJECTIVES } from '../src/objectives/data';
import { KICKOFF_SEATS } from '../src/npc/seats.data';
import { approachPose, type SeatArrival } from '../src/npc/seatArrival';
import type { Seat } from '../src/npc/sit';
import { QUESTS } from '../src/quests/quests.data';
import { createTalks, type Talks } from '../src/talks';
import { ART_IDS, artSvg } from '../src/talks/art';
import { isChoice, OFFER_M, reduceTalk, startTalk } from '../src/talks/engine';
import { KICKOFF_STEP, type TalkGateFacts, talkAllowed } from '../src/talks/gates';
import { KICKOFF, KICKOFF_STAGE } from '../src/talks/gigi.data';
import { MAPSKY_NPC } from '../src/talks/mapsky.data';
import { TALK_ORDER, TALKS, UI } from '../src/talks/talks.data';
import type { ArtId, LineBeat, TalkDef } from '../src/talks/types';
import { pointInRing } from '../src/world/footprints';
import { LONG_TABLES } from '../src/world/layers/landmarks/coworkTech';
import { COWORK } from '../src/world/layers/landmarks/sites';
import {
  allLines,
  cardPaths,
  commonWords,
  FILLER_TAG,
  fillerCounts,
  GIGI,
  gigiSites,
  gigiTags,
  lineS,
  linesOn,
  longestGigiRun,
  oddNames,
  quotedLines,
  realNames,
  RELEASE_TAG,
  tagOf,
  talkStrings,
} from './gigi-lines';
import { stageNpcs } from './stage-npcs';

vi.mock('../src/talks/view', () => ({
  createTalkView: () => ({
    root: null,
    toggleAudio() {},
    stopAudio() {},
    render() {},
    dispose() {},
  }),
}));

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const GAME = read('../src/game.ts');
const GIGI_DATA = read('../src/talks/gigi.data.ts');

/** Week 1 at this story step. */
const week1 = (objective: string | null): TalkGateFacts => ({ objective, weeksDone: 0 });

describe('the talk gates', () => {
  it('offers the kick-off only during its story step', () => {
    expect(KICKOFF_STEP).toBe('hear-kickoff');
    expect(talkAllowed('kickoff', week1('hear-kickoff'))).toBe(true);
    for (const objective of [null, 'go-to-cowork', 'play-match', 'to-lido', 'free-time']) {
      expect(talkAllowed('kickoff', week1(objective)), String(objective)).toBe(false);
    }
  });

  it("refuses Mapsky's pitch and talk while no week is done, at any step", () => {
    for (const objective of [null, 'go-to-cowork', KICKOFF_STEP, 'play-match', 'lock-in']) {
      expect(talkAllowed('pitch', week1(objective)), String(objective)).toBe(false);
      expect(talkAllowed('money', week1(objective)), String(objective)).toBe(false);
    }
    for (const weeksDone of [1, 2, 5]) {
      expect(talkAllowed('pitch', { objective: null, weeksDone })).toBe(true);
      expect(talkAllowed('money', { objective: null, weeksDone })).toBe(true);
    }
  });

  it('has a rule for every talk', () => {
    for (const id of TALK_ORDER) {
      const open = [week1(KICKOFF_STEP), { objective: null, weeksDone: 1 }];
      expect(open.some((facts) => talkAllowed(id, facts)), id).toBe(true);
    }
  });
});

describe("the kick-off's step", () => {
  it("ends on the one 'pablo' beat, which sends the player to the Walk", () => {
    const step = OBJECTIVES.find((def) => def.id === KICKOFF_STEP);
    expect(step?.beat).toBe('pablo');
    expect(step?.next).toBe('to-lido');
    const pablo = BEATS.filter((beat) => beat.id === 'pablo');
    expect(pablo).toHaveLength(1);
    expect(pablo[0].steps.some((line) => line.speaker === 'PABLO')).toBe(true);
  });
});

describe('the offer in the game', () => {
  const stored = new Map<string, string>();
  const gigi = { x: KICKOFF_STAGE.x, z: KICKOFF_STAGE.z };
  const mapsky = { x: MAPSKY_NPC.x ?? Number.NaN, z: MAPSKY_NPC.z ?? Number.NaN };
  // In the aisle between the long tables, 1.5 m in front of Gigi; beside Mapsky.
  const nearGigi = { x: gigi.x + 1.5, z: gigi.z };
  const nearMapsky = { x: mapsky.x, z: mapsky.z - 1.5 };

  beforeEach(() => {
    stored.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
    });
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal('document', {
      pointerLockElement: null,
      addEventListener() {},
      removeEventListener() {},
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** The talks of a game whose story and quest log stand at facts.now. */
  function boot(facts: { now: TalkGateFacts }, blocked = false): Talks {
    return createTalks({
      container: {} as HTMLElement,
      speakerAt: (id) => (id === 'gigi' ? gigi : mapsky),
      setLines: () => true,
      blocked: () => blocked,
      progress: () => facts.now,
    });
  }

  it('lets E at Gigi open the kick-off during its step, and nowhere before or after', () => {
    const facts = { now: week1('go-to-cowork') };
    const talks = boot(facts);
    expect(talks.update(0.02, nearGigi, true, false)).toBe(false);
    expect(talks.prompt()).toBeNull();
    expect(talks.active).toBe(false);
    facts.now = week1(KICKOFF_STEP);
    expect(talks.update(0.02, nearGigi, false, false)).toBe(false);
    expect(talks.prompt()).toBe(TALKS.kickoff.prompt);
    expect(talks.update(0.02, nearGigi, true, false)).toBe(true);
    expect(talks.debug.state().talk).toBe('kickoff');
    talks.debug.skip();
    talks.debug.close();
    // Seen or skipped, the kick-off is over: the quest log reads it from the save.
    expect(talks.debug.state().save.skipped.kickoff).toBe(true);
    facts.now = week1('to-lido');
    talks.update(0.02, nearGigi, false, false);
    expect(talks.prompt()).toBeNull();
  });

  it('keeps Mapsky quiet in week 1 and lets him pitch from week 2', () => {
    const facts = { now: week1(KICKOFF_STEP) };
    const talks = boot(facts);
    expect(talks.update(0.02, nearMapsky, true, false)).toBe(false);
    expect(talks.prompt()).toBeNull();
    expect(talks.active).toBe(false);
    facts.now = { objective: null, weeksDone: 1 };
    talks.update(0.02, nearMapsky, false, false);
    expect(talks.prompt()).toBe(TALKS.pitch.prompt);
  });

  it('offers nothing while the game blocks the talks', () => {
    const talks = boot({ now: week1(KICKOFF_STEP) }, true);
    expect(talks.update(0.02, nearGigi, true, false)).toBe(false);
    expect(talks.prompt()).toBeNull();
  });

  it('is wired in game.ts: the step and the weeks from the story and the quest log', () => {
    expect(GAME).toContain('objective: story.objective()?.id ?? null,');
    expect(GAME).toContain('weeksDone: questStore.weeksDone(),');
    expect(GAME).not.toMatch(/\ballow: \(id\)/);
  });

  it('yields E and the prompt line to what takes E before it, and to a bay outing', () => {
    // E goes to the bench and a taxi rank sign before the talks (the busy chain), so the talks
    // offer nothing where those prompt: the prompt line and E agree.
    const bench = GAME.indexOf('bench.update(dt');
    const taxi = GAME.indexOf('taxi.update(dt');
    const talk = GAME.indexOf('talks.update(dt');
    expect(bench).toBeGreaterThan(0);
    expect(bench).toBeLessThan(talk);
    expect(taxi).toBeLessThan(talk);
    const block = GAME.slice(GAME.indexOf('const talks = createTalks('));
    const blocked =
      /blocked: \(\) => story\.scripted\(\) \|\| hud\.menuOpen \|\|[^,]*,/.exec(block);
    expect(blocked).not.toBeNull();
    for (const part of ['outings.active !== null', 'bench.prompt() !== null', 'taxi.prompt()']) {
      expect(blocked?.[0], part).toContain(part);
    }
  });
});

/** The solids of the long tables with their benches (landmarks.ts siteSolids): z +-1.0. */
const TABLE_HALF_DEPTH_M = 1.0;
const R = NPC.colliderRadiusM;
/** The seated cohort: NPC id and seat. */
const SEATED: readonly (readonly [string, Seat])[] = Object.entries(KICKOFF_SEATS);
/** Everyone the staging takes: the standing figures first, then the seated ones. */
const CAST = [...KICKOFF_PLACES.map((place) => place.id), ...SEATED.map(([id]) => id)];
/** What the seated cohort looks at: Gigi's spot. */
const GIGI_SPOT = { x: KICKOFF_STAGE.x, z: KICKOFF_STAGE.z };

describe("the kick-off's places", () => {
  const gigi = KICKOFF_PLACES[0];
  const others = KICKOFF_PLACES.slice(1);
  const seats = SEATED.map(([id, seat]) => ({ id, x: seat.x, z: seat.z }));

  it('puts Gigi first, at KICKOFF_STAGE, facing the room, outside the lock-in strip', () => {
    expect(gigi).toEqual({ id: 'gigi', ...KICKOFF_STAGE });
    expect(gigi.x).toBeGreaterThan(150.5);
    expect(nearAnnexWall(gigi.x, gigi.z)).toBe(false);
    expect(Math.sin(gigi.facing)).toBeCloseTo(1);
  });

  it('stands Gigi, Jin and Pablo and seats the rest of the workshop cohort, each once', () => {
    expect(KICKOFF_PLACES.map((place) => place.id)).toEqual(['gigi', 'jin', 'pablo']);
    expect(new Set(CAST).size).toBe(CAST.length);
    expect(new Set(CAST)).toEqual(new Set([...COHORT.map(([id]) => id), 'jin', 'pablo']));
    expect(SEATED.map(([id]) => id).sort()).toEqual(
      COHORT.map(([id]) => id)
        .filter((id) => id !== 'gigi')
        .sort(),
    );
  });

  it('keeps every figure on the courtyard floor, under the pergola, out of the strip', () => {
    const { pergola } = COWORK;
    // The seats, and the spots where the seated stand up.
    const ups = SEATED.map(([id, seat]) => ({ id: `${id} up`, ...seat.stand }));
    for (const { id, x, z } of [...KICKOFF_PLACES, ...seats, ...ups]) {
      expect(pointInRing(COWORK.courtyard, x, z), id).toBe(true);
      expect(x > pergola.x0 && x < pergola.x1 && z > pergola.z0 && z < pergola.z1, id).toBe(true);
      // The whole figure stays out of the strip x 146.5 to 150.5 along the annex wall.
      expect(x - R, id).toBeGreaterThan(150.5);
      expect(nearAnnexWall(x, z), id).toBe(false);
    }
  });

  it('keeps the standing figures at least 1 m from any other figure, Gigi included', () => {
    // Neighbours on one bench sit a body apart (tests/npc-seats.test.ts).
    for (const [i, a] of KICKOFF_PLACES.entries()) {
      for (const b of [...KICKOFF_PLACES.slice(i + 1), ...seats]) {
        expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id}-${b.id}`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('does not reuse the workshop spot next to Gigi (Franchovy at 153.3, 736.4)', () => {
    const spot = COHORT.find(([id]) => id === 'franchovy');
    expect(spot).toBeDefined();
    const [, sx, sz] = spot ?? ['', Number.NaN, Number.NaN];
    for (const { id, x, z } of [...others, ...seats]) {
      expect(Math.hypot(x - sx, z - sz), id).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps clear of the tables and their benches, and leaves the aisle to the player', () => {
    for (const { id, x, z } of KICKOFF_PLACES) {
      for (const table of Object.values(LONG_TABLES)) {
        const alongside = x > table.x0 - R && x < table.x1 + R;
        if (alongside) {
          expect(Math.abs(z - table.z), `${id} at the table`).toBeGreaterThanOrEqual(
            TABLE_HALF_DEPTH_M + R,
          );
        }
      }
    }
    // The aisle between the tables (z 735.6 to 737.6, x 152 to 160) is the way to Gigi: only
    // he stands in it, so the player walks in from its east end and reaches him.
    for (const { id, x, z } of others) {
      const inAisle = x > 152 - R && x < 160 + R && z > 735.6 - R && z < 737.6 + R;
      expect(inAisle, id).toBe(false);
    }
    // The cohort sits on the benches beside it.
    for (const { id, z } of seats) expect(z < 735.6 || z > 737.6, id).toBe(true);
    // Gigi stands in the aisle, his E reach runs along it.
    expect(KICKOFF_STAGE.z - R).toBeGreaterThan(735.6);
    expect(KICKOFF_STAGE.z + R).toBeLessThan(737.6);
    expect(KICKOFF_STAGE.x + OFFER_M).toBeLessThan(160);
    // A reload or ?step= lands the player in the aisle, inside his E reach, facing him.
    const start = OBJECTIVES.find((def) => def.id === KICKOFF_STEP)?.startAt;
    if (!start) throw new Error('no start for the kick-off');
    const away = Math.hypot(start.x - KICKOFF_STAGE.x, start.z - KICKOFF_STAGE.z);
    expect(away).toBeLessThan(OFFER_M);
    expect(start.z > 735.6 && start.z < 737.6).toBe(true);
  });

  it('offers a second voucher and shows the fast phone without delaying the talk', () => {
    const annex = BEATS.find((beat) => beat.id === 'annex');
    if (!annex) throw new Error('Missing annex beat');
    const [order, locked, open] = annex.steps;
    if (!order.exchange) throw new Error('Missing bakery choice');
    expect(order.exchange.evidence).toBe('bakery');
    const [retry, trust] = order.exchange.replies;
    expect(retry.label).toMatch(/cancel.*retry/i);
    expect(retry.text).toMatch(/paid anyway.*two bolos/i);
    expect(retry.remember).toBe('bolo-retry');
    expect(trust.remember).toBeUndefined();
    expect(locked.speaker).toMatch(/phone.*09:00:00/i);
    expect(locked.text).toMatch(/annex.*08:59:39.*locked/i);
    expect(open.text).toMatch(/annex open/i);
    expect(locked.atS).toBeLessThan(open.atS);
    expect(open.atS).toBeLessThan(annex.endS);
    expect(annex.endS).toBe(5.2);
  });

  it("is called the annex wherever the game names its place, as Friday's stage is", () => {
    // Staged in the courtyard at the annex's courtyard wall (the hall for talks, x 147), as
    // Friday's stage is ("The stage is in the annex. E at the wall."): one name, the annex, on
    // the strip, the skip card, the help, the quest, the day card and every line naming it.
    const { hall } = COWORK;
    expect(pointInRing(COWORK.courtyard, KICKOFF_STAGE.x, KICKOFF_STAGE.z)).toBe(true);
    expect(KICKOFF_STAGE.x - hall.x1).toBeLessThan(7);
    expect(KICKOFF_STAGE.z > hall.z0 && KICKOFF_STAGE.z < hall.z1).toBe(true);
    expect(KICKOFF.card).toBe('MAPS · KICK-OFF · THE ANNEX');
    const step = OBJECTIVES.find((def) => def.id === KICKOFF_STEP);
    const quest = QUESTS.find((def) => def.endsOn.kind === 'talk' && def.endsOn.id === 'kickoff');
    const said = BEATS.flatMap((beat) => beat.steps.flatMap((s) => (s.text ? [s.text] : [])));
    const lines = said.filter((text) => /kick-off/i.test(text));
    // Jin as the player reaches the cowork, BrainOrb at Sunday dinner.
    expect(lines).toHaveLength(2);
    const named = [
      KICKOFF.card,
      UI.skipClose,
      step?.help?.line ?? '',
      quest?.title ?? '',
      WAKES.sunday.line,
      ...lines,
    ];
    for (const text of named) {
      expect(text, text).toMatch(/\bannex\b/i);
      expect(text, text).not.toMatch(/courtyard/i);
    }
  });

  it('turns Jin and Pablo to Gigi, and every seated head', () => {
    for (const { id, x, z, facing } of others) {
      const toGigi = Math.atan2(KICKOFF_STAGE.x - x, KICKOFF_STAGE.z - z);
      expect(Math.cos(facing - toGigi), id).toBeCloseTo(1);
    }
    for (const [id, seat] of SEATED) expect(seat.look, id).toEqual(GIGI_SPOT);
  });
});

describe('stageKickoff', () => {
  it('stages five arrivals with room between the walkers and a clear central lane', () => {
    const { npcs } = stageNpcs(CAST);
    const paths: { seat: Seat; path: SeatArrival }[] = [];
    stageKickoff({
      ...npcs,
      sit(id, seat, path) {
        if (path) paths.push({ seat, path });
        return npcs.sit(id, seat);
      },
    }, true, true);
    expect(paths).toHaveLength(5);
    let clearance = Infinity;
    for (let i = 0; i <= 110; i++) {
      const points = paths.map(({ seat, path }) => {
        const p = approachPose(seat, path, i / 20);
        if (i === 110) expect(p.settle).toBe(1);
        return { x: p.x, z: p.z + (seat.z - p.z) * p.settle };
      });
      for (const [j, p] of points.entries()) {
        clearance = Math.min(clearance, Math.abs(p.z - KICKOFF_STAGE.z));
        for (const q of points.slice(j + 1)) {
          clearance = Math.min(clearance, Math.hypot(p.x - q.x, p.z - q.z));
        }
      }
    }
    expect(clearance).toBeGreaterThan(0.5);
  });

  it('stands Gigi, Jin and Pablo at their places and seats the cohort, all shown', () => {
    const { npcs, at } = stageNpcs(CAST);
    expect(stageKickoff(npcs, true)).toEqual(CAST);
    for (const place of KICKOFF_PLACES) {
      expect(at(place.id)).toEqual({ ...place, visible: true, seat: null });
    }
    for (const [id, seat] of SEATED) {
      expect(at(id), id).toEqual({
        id,
        x: seat.x,
        z: seat.z,
        facing: seat.yaw,
        visible: true,
        seat: seat.id,
      });
    }
    expect(at('gigi')).toMatchObject({ x: 153.2, z: 736.6, facing: Math.PI / 2 });
  });

  it('seats exactly the ids of KICKOFF_SEATS, each on its own seat; Gigi, Jin, Pablo stand', () => {
    const { npcs, calls, seated } = stageNpcs(CAST);
    stageKickoff(npcs, true);
    expect(seated()).toEqual(Object.keys(KICKOFF_SEATS).sort());
    expect(calls.filter((call) => call.startsWith('sit ')).sort()).toEqual(
      Object.keys(KICKOFF_SEATS)
        .map((id) => `sit ${id}`)
        .sort(),
    );
    // The hosts and the speaker only move; nobody seated moves.
    expect(calls.filter((call) => call.startsWith('move '))).toEqual([
      'move gigi',
      'move jin',
      'move pablo',
    ]);
  });

  it('gives every figure back its place, facing and visibility, the seated up first', () => {
    const { npcs, calls, at, seated } = stageNpcs(CAST);
    const before = CAST.map(at);
    stageKickoff(npcs, true);
    calls.length = 0;
    expect(stageKickoff(npcs, false)).toEqual(CAST);
    expect(CAST.map(at)).toEqual(before);
    expect(seated()).toEqual([]);
    // Every figure it seated stands up (NpcSystem.stand) before it moves back.
    expect(calls.filter((call) => call.startsWith('stand '))).toHaveLength(SEATED.length);
    for (const [id] of SEATED) {
      expect(calls.indexOf(`stand ${id}`), id).toBeGreaterThanOrEqual(0);
      expect(calls.indexOf(`stand ${id}`), id).toBeLessThan(calls.indexOf(`move ${id}`));
    }
    for (const id of ['gigi', 'jin', 'pablo']) expect(calls).not.toContain(`stand ${id}`);
    // Released once, a second release moves nothing.
    calls.length = 0;
    expect(stageKickoff(npcs, false)).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('releases only what it still holds: a figure moved, reseated, stood or hidden stays', () => {
    const { npcs, at } = stageNpcs(CAST);
    const before = CAST.map(at);
    stageKickoff(npcs, true);
    // Other parts take Gigi to the cowork door, hide Mapsky where he sits, put Shadrach on
    // another seat and stand BrainOrb up.
    npcs.moveTo('gigi', 171.4, 728.4, 0);
    npcs.setHidden('mapsky', true);
    npcs.sit('shadrach', KICKOFF_SEATS.franchovy);
    npcs.stand('brainorb');
    const kept = ['gigi', 'mapsky', 'shadrach', 'brainorb'];
    const now = kept.map(at);
    const released = stageKickoff(npcs, false);
    expect(released.filter((id) => kept.includes(id))).toEqual([]);
    expect(kept.map(at)).toEqual(now);
    for (const [i, id] of CAST.entries()) {
      if (!kept.includes(id)) expect(at(id), id).toEqual(before[i]);
    }
  });

  it('keeps the state from before the first staging over a repeat call', () => {
    const { npcs, at } = stageNpcs(CAST);
    const before = CAST.map(at);
    stageKickoff(npcs, true);
    stageKickoff(npcs, true);
    stageKickoff(npcs, false);
    expect(CAST.map(at)).toEqual(before);
  });

  it('holds a standing figure where the NPC system put it, also off the exact point', () => {
    const { npcs, at } = stageNpcs(CAST, 0.2);
    const before = CAST.map(at);
    stageKickoff(npcs, true);
    expect(at('gigi').x).toBeCloseTo(KICKOFF_STAGE.x + 0.2);
    expect(stageKickoff(npcs, false)).toEqual(CAST);
    // The shift applies to the way back as well.
    for (const [i, id] of CAST.entries()) expect(at(id).x, id).toBeCloseTo(before[i].x + 0.2);
  });

  it('skips figures the game does not have and touches no other figure', () => {
    const { npcs, at } = stageNpcs(['gigi', 'jin', 'mapsky', 'ze']);
    const ze = at('ze');
    expect(stageKickoff(npcs, true)).toEqual(['gigi', 'jin', 'mapsky']);
    expect(at('ze')).toEqual(ze);
    expect(stageKickoff(npcs, false)).toEqual(['gigi', 'jin', 'mapsky']);
    const other = stageNpcs(CAST);
    expect(stageKickoff(other.npcs, false)).toEqual([]);
  });
});

describe("the kick-off's play", () => {
  // Its caps (every path through the cards at most 240 s, cards, runs, fillers, the rabbit) are
  // in tests/talks.test.ts, "Gigi's kick-off".
  it('can be skipped from the first line: the skip card ends it as skipped', () => {
    const skipped = reduceTalk(startTalk('kickoff'), { type: 'skip' });
    expect(skipped.done).toBe('skipped');
    expect(KICKOFF.best).toHaveLength(3);
  });
});

describe("the kick-off's credits", () => {
  const credits = JSON.parse(read('../public/credits.json')) as {
    assets: { kind: string; source: string; license: string; used_as: string; changes: string }[];
  };
  const RIGA = 'https://dergigi.com/2022/09/10/cryptography-is-not-enough/';

  it('names its source and licence in the footer, in at most 44 characters', () => {
    expect(KICKOFF.footer.note).toMatch(/RIGA 2022 · CC BY-SA 4\.0/);
    expect(KICKOFF.footer.note.length).toBeLessThanOrEqual(44);
  });

  it('credits the Riga talk in public/credits.json: text and voice clips, CC BY-SA 4.0', () => {
    const entry = credits.assets.find((asset) => asset.source === RIGA);
    expect(entry, RIGA).toBeDefined();
    expect(entry?.kind).toBe('text');
    expect(entry?.license).toBe('CC BY-SA 4.0');
    expect(entry?.used_as).toMatch(/voice clips cut from his reading/);
    expect(entry?.changes).toContain("the talk's text is shared under CC BY-SA 4.0");
    expect(entry?.changes).toMatch(/clips are an adaptation under CC BY-SA 4\.0/);
  });

  it('opens gigi.data.ts with the licence header, outside the generated deck block', () => {
    const start = GIGI_DATA.indexOf('// deck:start');
    const end = GIGI_DATA.indexOf('// deck:end');
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    expect(GIGI_DATA.startsWith('/**')).toBe(true);
    const header = GIGI_DATA.slice(0, GIGI_DATA.indexOf('*/') + 2);
    expect(header.length).toBeLessThan(start);
    for (const text of [RIGA, 'verbatim cuts', 'own recorded voice', 'CC BY-SA 4.0', 'MIT']) {
      expect(header, text).toContain(text);
    }
    expect(header).toMatch(/shared under\s+(\*\s+)?CC BY-SA 4\.0/);
  });
});

describe("the kick-off's words", () => {
  const lines = allLines(KICKOFF);
  // Lines, titles, prompts and answers: at most 100 characters each (deck2ts.mjs checks the
  // same). Builder notes are longer by design; they only join the word checks.
  const short = [
    KICKOFF.title,
    KICKOFF.card,
    KICKOFF.prompt,
    KICKOFF.footer.note,
    ...KICKOFF.slides.flatMap((slide) => [slide.screen.title, slide.screen.sub ?? '']),
    ...KICKOFF.slides.flatMap((slide) =>
      slide.beats.flatMap((beat) =>
        isChoice(beat) ? [beat.choice.prompt, ...beat.choice.options.map((o) => o.label)] : [],
      ),
    ),
    ...lines.map((beat) => beat.text),
  ];
  const shown = [...short, ...KICKOFF.slides.map((slide) => slide.builder?.text ?? '')];

  it('keeps every line, title, prompt and answer at 100 characters or less', () => {
    for (const text of short) expect(text.length, text).toBeLessThanOrEqual(100);
  });

  it('says "Timechain", never the words the house rules ban, and keeps week 6 secret', () => {
    const banned = [
      /blockchain/i,
      // Bitcoin is never "crypto", not even inside a word ("shitcrypto"); the title of Gigi's
      // talk, "Cryptography is Not Enough", may be named.
      /crypto(?!graph)/i,
      // Capital T: the house spelling is Timechain.
      /\btimechain\b/,
      /submarine/i,
      /balloon/i,
      /\bRudi\b/i,
      /finale/i,
      /week 6/i,
      /\bkill/i,
      /\bguns?\b/i,
    ];
    for (const text of shown) {
      for (const pattern of banned) expect(text, `${pattern} in "${text}"`).not.toMatch(pattern);
    }
  });

  it('names no real person or brand from outside; the room names only the cast and its own', () => {
    // validate_riga.py's real-name rule (tests/gigi-lines.ts): no real name or brand in any
    // string of the deck but a sourced quote (Builder notes and sources aside, where the
    // validator only warns), and the room's lines, stage directions, card texts and the fillers
    // name only the cast, the game's own names and common words.
    const quoted = quotedLines(KICKOFF);
    const strings = talkStrings(KICKOFF);
    expect(strings.length).toBeGreaterThan(100);
    for (const [path, text] of strings) {
      if (path.endsWith('.source') || path.includes('.builder') || quoted.has(text)) continue;
      expect(realNames(text), `${path}: ${text}`).toEqual([]);
    }
    const tags = gigiTags(KICKOFF);
    const room = lines
      .filter((beat) => beat.speaker !== GIGI || tags.get(beat.text)?.kind === 'filler')
      .map((beat) => beat.text)
      .filter((text) => !quoted.has(text));
    const cards = KICKOFF.slides.flatMap((slide) =>
      slide.beats.flatMap((beat) =>
        isChoice(beat) ? [beat.choice.prompt, ...beat.choice.options.map((o) => o.label)] : [],
      ),
    );
    expect(room.length).toBeGreaterThan(20);
    expect(cards.length).toBeGreaterThan(3);
    const common = commonWords(KICKOFF);
    for (const text of [...room, ...cards]) expect(oddNames(text, common), text).toEqual([]);
  });

  it('gives every kickoff-* art id an SVG to fall back on', () => {
    const types = read('../src/talks/types.ts');
    const declared = [...types.matchAll(/\|\s*'(kickoff-[a-z-]+)'/g)].map((m) => m[1] as ArtId);
    expect(declared.length).toBeGreaterThan(0);
    for (const id of declared) {
      expect(ART_IDS, id).toContain(id);
      expect(artSvg(id), id).toMatch(/^<svg[\s\S]*<\/svg>$/);
    }
    const used = KICKOFF.slides.flatMap((slide) => [
      slide.screen.art,
      ...slide.beats.flatMap((beat) => (!isChoice(beat) && beat.screen ? [beat.screen.art] : [])),
    ]);
    for (const id of used) expect(declared, id).toContain(id);
  });
});

describe(`Gigi's lines (CLAUDE.md "Gigi's release")`, () => {
  const sites = gigiSites(KICKOFF);
  const tags = gigiTags(KICKOFF);
  const hasCut = [...tags.values()].some((tag) => tag?.kind === 'cut');

  it('tags each of his lines once, alike wherever it stands: cut, filler or placeholder', () => {
    // Choice answers and the skip card included. A cut of his talk never also carries the
    // release marker, so the beta tells his own words from the lines he still checks.
    expect(sites.size).toBeGreaterThan(10);
    for (const [text, at] of sites) {
      expect(at.length, `not found in the deck block: ${text}`).toBeGreaterThan(0);
      for (const { row, tags: found } of at) {
        expect(found.map((tag) => tag.kind), `gigi.data.ts:${row} ${text}`).toHaveLength(1);
      }
      expect(tagOf(at), text).not.toBeNull();
    }
  });

  it('keeps invented lines to the placeholder: with a cut line in, only cuts and fillers', () => {
    const invented = [...tags].filter(([, tag]) => tag?.kind === 'release').map(([text]) => text);
    expect(hasCut ? invented : [], 'invented lines beside cuts of his talk').toEqual([]);
  });

  it('calls the deck a placeholder in the header exactly while it holds no cut line', () => {
    const header = GIGI_DATA.slice(0, GIGI_DATA.indexOf('*/'));
    expect(header.includes('PLACEHOLDER')).toBe(!hasCut);
  });
});

describe('the real-name rule (tests/gigi-lines.ts)', () => {
  it('finds real names and brands, and the names the room may not use', () => {
    expect(realNames('Satoshi would approve.')).toEqual(['Satoshi']);
    expect(realNames('Saw it on youtube.')).toEqual(['youtube']);
    expect(realNames('LGTM signs it. Shadrach keeps a copy.')).toEqual([]);
    const common = new Set(['wait', 'keeps']);
    // Inside a sentence a capital marks a name; at a sentence start a common word passes.
    expect(oddNames('Wait. Satoshi signed it.', common)).toEqual(['Satoshi']);
    expect(oddNames('Keeps it, says Trent.', common)).toEqual(['Trent']);
    expect(oddNames("Shadrach's copy. Nobody checks. E-scooters at the Lido.", common)).toEqual(
      [],
    );
    expect(oddNames('Ask Bob. Bring coffee.', common)).toEqual(['Ask', 'Bob']);
  });
});

describe('the tag and path readers (tests/gigi-lines.ts)', () => {
  const line = (speaker: string | null, text: string): LineBeat => ({ speaker, text });
  const say = (text: string): LineBeat => line(GIGI, text);
  const { screen } = KICKOFF.slides[0];
  // A made-up deck: a cut, two fillers around a room line (the second an object with a split
  // text, whose projector title repeats the first), a card whose answers hold a filler and a
  // line tagged twice, and a skip card.
  const talk: TalkDef = {
    ...KICKOFF,
    slides: [
      {
        screen,
        beats: [
          say('One.'),
          say('Three.'),
          line('Jin', 'Two.'),
          { ...say('Four, in two parts.'), screen },
          {
            choice: {
              prompt: 'Pick',
              options: [
                { label: 'a', beats: [say('Five.')] },
                { label: 'b', beats: [say('Six.')] },
              ],
              autoAfterS: 1,
              autoPick: 0,
            },
          },
        ],
      },
    ],
    best: [say('One.'), say("It's eight.")],
  };
  const rows = [
    '// deck:start',
    '// cut: gigi-one',
    "say(G, 'One.'),",
    FILLER_TAG,
    "say(G, 'Three.'),",
    "say('Jin', 'Two.'),",
    FILLER_TAG,
    '{',
    'speaker: G,',
    'text:',
    "'Four, in ' +",
    "'two parts.',",
    "screen: { title: 'Three.', art: 'kickoff-title' },",
    '},',
    FILLER_TAG,
    "say(G, 'Five.'),",
    RELEASE_TAG,
    '// cut: gigi-six',
    "say(G, 'Six.'),",
    '// cut: gigi-one',
    "say(G, 'One.'),",
    '// cut: gigi-eight',
    `say(G, "It's eight."),`,
    '// deck:end',
  ].map((row) => `      ${row}`);

  it('reads each tag, above an object line too, joins a split text, skips the projector', () => {
    const found = gigiTags(talk, rows);
    expect(found.get('One.')).toEqual({ kind: 'cut', clip: 'gigi-one' });
    expect(found.get("It's eight.")).toEqual({ kind: 'cut', clip: 'gigi-eight' });
    expect(found.get('Three.')).toEqual({ kind: 'filler' });
    expect(found.get('Four, in two parts.')).toEqual({ kind: 'filler' });
    expect(found.get('Five.')).toEqual({ kind: 'filler' });
    // Tagged twice, so no tag holds; the tags come in file order.
    expect(found.get('Six.')).toBeNull();
    expect(gigiSites(talk, rows).get('Six.')?.[0].tags).toEqual([
      { kind: 'release' },
      { kind: 'cut', clip: 'gigi-six' },
    ]);
    expect(found.has('Two.')).toBe(false);
    expect(gigiSites(talk, rows).get('One.')?.map((site) => site.row)).toEqual([3, 21]);
    expect(gigiSites(talk, rows).get('Three.')?.map((site) => site.row)).toEqual([5]);
  });

  it("counts fillers over every answer, and in a row across the room's lines", () => {
    expect(fillerCounts(talk, gigiTags(talk, rows))).toEqual({ count: 3, inARow: 3 });
  });

  it("walks each answer of a card as its own path, the card marked as the player's turn", () => {
    const paths = cardPaths(talk);
    expect(paths.map((path) => path.picks)).toEqual([[0], [1]]);
    expect(paths[1].beats.map((beat) => beat?.text ?? null)).toEqual([
      'One.',
      'Three.',
      'Two.',
      'Four, in two parts.',
      null,
      'Six.',
    ]);
    expect(linesOn(paths[0]).map((beat) => beat.text).at(-1)).toBe('Five.');
  });

  it("ends Gigi's run on a room line or a card, never on a stage direction", () => {
    expect(longestGigiRun(cardPaths(talk)[0].beats)).toBe(2);
    const stage = line(null, '(He clicks.)');
    expect(longestGigiRun([say('a'), stage, say('b'), say('c'), null, say('d')])).toBe(3);
    expect(longestGigiRun([say('a'), say('b'), line('Jin', 'Hm.'), say('c')])).toBe(2);
    expect(longestGigiRun([stage, line('Jin', 'Hm.')])).toBe(0);
  });

  it('times a line by its clip plus 0.3 s, any other by its characters, 1.5 s at least', () => {
    const clips = { 'gigi-one': { durationS: 2 } };
    expect(lineS({ speaker: GIGI, text: 'One.', voice: 'gigi-one' }, clips)).toBeCloseTo(2.3);
    expect(lineS(say('One.'), clips)).toBe(1.5);
    expect(lineS(line('Jin', 'x'.repeat(60)), clips)).toBeCloseTo(4.4);
    expect(() => lineS({ speaker: GIGI, text: 'Two.', voice: 'gigi-two' }, clips)).toThrow();
  });
});
