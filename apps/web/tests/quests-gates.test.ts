/**
 * Week gates (src/quests/gates.ts, CLAUDE.md "Week gates", Felix 2026-11-29): First Light opens
 * in week 4, Bench Day in week 5; a save that already played one keeps it. Pure rule, the saves
 * that count as progress, and the wiring in game.ts that keeps the goal chip on the quest.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { UI as BENCH_UI } from '../src/bench/lines.data';
import { announceDue, hasProgress as benchProgress, parseBench } from '../src/bench/store';
import { emptySave, hasProgress as meshProgress, parseSave } from '../src/mesh/store';
import { LINES as MESH_LINES } from '../src/mesh/lines.data';
import { crateBeacon, nodeGlows, tutorShown } from '../src/mesh/tutorial';
import { goalChip } from '../src/quests';
import {
  BENCH_CHIP,
  benchChip,
  firstLightHeld,
  gameOpen,
  opensInWeek,
} from '../src/quests/gates';
import { GATE_WEEK } from '../src/quests/gates.data';
import { cursor, week } from '../src/quests/log';
import { logbookModel } from '../src/quests/logbook';
import { migrate } from '../src/quests/migrate';
import type { QuestState } from '../src/quests/types';
import { keyHints } from '../src/ui/controls';
import { HOWTO_UI } from '../src/ui/howto.data';

/** The log of a save whose cursor stands at the Demo Day of this week. */
function demoDay(n: number): QuestState {
  // Week 1's Demo Day is a step of the story; the others follow its end.
  const state = n === 1 ? migrate('demo-w1', 0) : migrate('free-time', n - 1);
  if (!state) throw new Error(`no log for week ${n}`);
  return state;
}

describe('the week gate', () => {
  it('opens First Light in week 4 and Bench Day in week 5, never earlier when fresh', () => {
    expect(GATE_WEEK).toEqual({ firstLight: 4, benchDay: 5 });
    for (let n = 1; n <= 6; n += 1) {
      expect(gameOpen('firstLight', n, false), `week ${n}`).toBe(n >= 4);
      expect(gameOpen('benchDay', n, false), `week ${n}`).toBe(n >= 5);
    }
  });

  it('keeps a game open for a save that already has its progress', () => {
    for (let n = 1; n <= 6; n += 1) {
      expect(gameOpen('firstLight', n, true)).toBe(true);
      expect(gameOpen('benchDay', n, true)).toBe(true);
    }
  });

  it('holds First Light before the lock-in, and after it until week 4 without progress', () => {
    expect(firstLightHeld(false, 4, true)).toBe(true);
    expect(firstLightHeld(true, 1, false)).toBe(true);
    expect(firstLightHeld(true, 3, false)).toBe(true);
    expect(firstLightHeld(true, 4, false)).toBe(false);
    // An old save: antennas planted in week 1 under the old rule.
    expect(firstLightHeld(true, 1, true)).toBe(false);
  });
});

describe('what counts as progress in a save', () => {
  it('reads an antenna, a line, a carried antenna or a crate as First Light progress', () => {
    const hole = 'first-light';
    expect(meshProgress(emptySave(hole))).toBe(false);
    expect(meshProgress(parseSave(null, hole))).toBe(false);
    expect(meshProgress(parseSave('junk', hole))).toBe(false);
    const old = (over: Record<string, unknown>): string =>
      JSON.stringify({ ...emptySave(hole), ...over });
    expect(meshProgress(parseSave(old({ nodes: [{ x: 140, z: 730, sections: 1 }] }), hole)))
      .toBe(true);
    expect(meshProgress(parseSave(old({ fired: ['intro'] }), hole))).toBe(true);
    expect(meshProgress(parseSave(old({ hands: 1 }), hole))).toBe(true);
    expect(meshProgress(parseSave(old({ stock: { cowork: 5 } }), hole))).toBe(true);
    expect(meshProgress(parseSave(old({ done: true }), hole))).toBe(true);
  });

  it('reads any bench that differs from a fresh one as Bench Day progress', () => {
    expect(benchProgress(parseBench(null))).toBe(false);
    expect(benchProgress(parseBench('{"v":2}'))).toBe(false);
    expect(benchProgress(parseBench(JSON.stringify({ v: 1, step: 'crawl' })))).toBe(true);
    expect(benchProgress(parseBench(JSON.stringify({ v: 1, gateRuns: 2 })))).toBe(true);
  });
});

describe('the goal chip after the week 1 lock-in', () => {
  const where = {
    routed: { text: 'Free time', distanceM: Number.NaN },
    objective: 'free-time',
    at: { x: 0, z: 0 },
    muted: false,
    street: false,
  };
  const antennaStep = { text: 'Antenna crate', distanceM: 20, x: 1, z: 1 };

  it('shows the week 1 Demo Day, not the antenna run, for a fresh save', () => {
    const log = demoDay(1);
    expect(week(log)).toBe(1);
    const held = firstLightHeld(true, week(log), false);
    // The chain of game.ts: the mesh objective first, the quest chip next.
    const chip = (held ? null : antennaStep) ?? goalChip(log, where, () => null);
    expect(held).toBe(true);
    expect(chip?.text).toMatch(/^W1 · /);
  });

  it('lets the antenna run take the chip from week 4 on', () => {
    const log = demoDay(4);
    expect(firstLightHeld(true, week(log), false)).toBe(false);
  });

  it('keeps the week 4 Demo Day on the chip after the card, until the game is picked', () => {
    for (const log of [demoDay(4), demoDay(1)]) {
      // Week 4 fresh, and an old week 1 save that already planted antennas.
      const held = firstLightHeld(true, week(log), true);
      expect(held).toBe(false);
      // The mesh's next port in game.ts: 'play' while a quest step is pending.
      const show = cursor(log) ? 'play' : 'all';
      expect(show).toBe('play');
      const chip = (chosen: boolean) =>
        (held || !tutorShown(show, chosen) ? null : antennaStep) ??
        goalChip(log, where, () => null);
      expect(chip(false)?.text).toMatch(new RegExp(`^W${week(log)} · `));
      // E at the crate or the Games tab: the guided run may lead.
      expect(chip(true)?.text).toBe('Antenna crate');
    }
    expect(tutorShown('all', false)).toBe(true);
  });

  it('is wired so in the mesh: the guided run waits for the pick while a quest runs', () => {
    const mesh = readFileSync(new URL('../src/mesh/index.ts', import.meta.url), 'utf-8');
    expect(mesh).toContain("=> tutorShown(ports.next?.() ?? 'all', chosen);");
    expect(mesh).toContain('if (!hasPose || !tourShown()) return null;');
    expect(mesh).toContain('if (!tour || !tutorActive(tour) || !tourShown()) return null;');
    expect(mesh).toContain("if (cardDue && (ports.quiet?.() ?? true) && tourShown()) {");
    expect(mesh.match(/chosen = true;/g)).toHaveLength(2);
    expect(mesh).toContain("saved.nodes.length === 0 && howtoNeeded('mesh', search)");
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf-8');
    expect(game).toContain("(meshHeld ? 'none' : questStore.cursor() ? 'play' : 'all')");
  });

  it('is wired so in game.ts: the gate decides chip, prompt, keys and bench', () => {
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf-8');
    expect(game).toContain(
      "meshHeld = firstLightHeld(story.passed('lock-in'), meshWeek, mesh.started);",
    );
    expect(game).toContain('const meshWeek = questStore.week();');
    expect(game).toContain('objective: withDay(');
    expect(game).toContain('(meshHeld ? null : mesh.objective()) ??');
    expect(game).toContain('(meshHeld ? null : mesh.prompt())');
    expect(game).toContain('antennas: !meshHeld');
    expect(game).toContain("!gameOpen('benchDay', questStore.week(), bench.started)");
    expect(game).toContain("!gameOpen('firstLight', meshWeek, mesh.started)");
  });
});

describe('the antenna crate beam', () => {
  const fresh = { held: false, done: false, planted: 0, carrying: false, tourCrate: false };

  it('never shows while the week gate holds First Light (newcomer check 2)', () => {
    for (const tourCrate of [false, true]) {
      expect(crateBeacon({ ...fresh, held: true, tourCrate })).toBe(false);
    }
    // Week 1 to 3 of a fresh save is held: the crate is scenery, not a goal.
    for (const w of [1, 2, 3]) {
      expect(crateBeacon({ ...fresh, held: firstLightHeld(true, w, false) })).toBe(false);
    }
  });

  it('shows once First Light is open, until the first antenna stands', () => {
    expect(crateBeacon({ ...fresh, held: firstLightHeld(true, 4, false) })).toBe(true);
    // An old save with progress is never held: its beam rules stay as they were.
    expect(crateBeacon({ ...fresh, held: firstLightHeld(true, 1, true) })).toBe(true);
    expect(crateBeacon({ ...fresh, planted: 1 })).toBe(false);
    expect(crateBeacon({ ...fresh, carrying: true })).toBe(false);
    expect(crateBeacon({ ...fresh, planted: 1, tourCrate: true })).toBe(true);
    expect(crateBeacon({ ...fresh, done: true })).toBe(false);
  });

  it('drops the gateway halo and beam while First Light is held (repair round 1)', () => {
    for (const w of [1, 2, 3]) {
      expect(nodeGlows('gateway', firstLightHeld(true, w, false))).toBe(false);
      expect(nodeGlows('onAir', firstLightHeld(true, w, false))).toBe(false);
    }
    expect(nodeGlows('gateway', firstLightHeld(true, 4, false))).toBe(true);
    expect(nodeGlows('onAir', false)).toBe(true);
    expect(nodeGlows('offAir', false)).toBe(false);
    const mesh = readFileSync(new URL('../src/mesh/index.ts', import.meta.url), 'utf-8');
    expect(mesh).toContain('glow: nodeGlows(node.status, heldShown),');
    // heldShown is fresh before the nodes are drawn, not only before the crate.
    const fresh = mesh.indexOf('heldShown = ports.held?.() === true;');
    expect(fresh).toBeLessThan(mesh.indexOf('view.setNodes('));
  });

  it('is wired so: the mesh reads the held port, game.ts passes the gate', () => {
    const mesh = readFileSync(new URL('../src/mesh/index.ts', import.meta.url), 'utf-8');
    expect(mesh).toContain('held?(): boolean;');
    expect(mesh).toContain('heldShown = ports.held?.() === true;');
    expect(mesh).toContain('held: heldShown,');
    expect(mesh).toContain('if ((ports.held?.() === true) !== heldShown) refreshView();');
    expect(mesh.match(/beacon = crateBeacon\(/g)).toHaveLength(1);
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf-8');
    expect(game).toContain('held: () => meshHeld,');
  });
});

describe('the side goal of a gated week', () => {
  it('names First Light under week 4 and Bench Day under week 5, while that week runs', () => {
    const sides = (log: QuestState): (string | null)[] =>
      logbookModel(log, true).weeks.map((row) => row.side);
    expect(sides(demoDay(1)).every((side) => side === null)).toBe(true);
    expect(sides(demoDay(4))[3]).toMatch(/First Light/);
    expect(sides(demoDay(4)).filter((side) => side !== null)).toHaveLength(1);
    expect(sides(demoDay(5))[4]).toMatch(/Bench Day/);
    expect(sides(demoDay(5))[3]).toBeNull();
  });
});

describe('the Tab key hint', () => {
  it('names the antennas only once First Light is open', () => {
    const tab = (antennas: boolean): boolean =>
      keyHints(false, antennas).some((hint) => hint.keys.includes('Tab'));
    expect(tab(false)).toBe(false);
    expect(tab(true)).toBe(true);
    expect(keyHints(false).some((hint) => hint.keys.includes('Tab'))).toBe(true);
  });

  it('is the one Tab hint: the antenna prompts never name Tab as well', () => {
    const tabs = keyHints(false, true).filter((hint) => hint.keys.includes('Tab'));
    expect(tabs).toHaveLength(1);
    for (const line of Object.values(MESH_LINES.prompt)) expect(line).not.toMatch(/Tab/);
  });
});

describe('the opening line of Bench Day', () => {
  it('is said once, on the first open frame, and never to a save that played the bench', () => {
    expect(announceDue(null, false)).toBe(true);
    expect(announceDue('1', false)).toBe(false);
    expect(announceDue(null, true)).toBe(false);
    expect(BENCH_UI.announce.text).toMatch(/Bench Day/);
    expect(BENCH_UI.announce.text.length).toBeLessThanOrEqual(100);
    const bench = readFileSync(new URL('../src/bench/index.ts', import.meta.url), 'utf-8');
    // The bench is blocked before week 5 (game.ts), so the line waits for the gate.
    expect(bench).toContain('if (announce && !isBlocked()) {');
    expect(bench).toContain("writeStored(BENCH_ANNOUNCED_KEY, '1');");
  });
});

describe('the Games tab before a gate opens', () => {
  it('says the week First Light and Bench Day open in, until they are open', () => {
    expect(opensInWeek('firstLight', 1, false)).toBe(4);
    expect(opensInWeek('benchDay', 1, false)).toBe(5);
    expect(opensInWeek('benchDay', 4, false)).toBe(5);
    expect(opensInWeek('firstLight', 4, false)).toBeNull();
    expect(opensInWeek('firstLight', 1, true)).toBeNull();
    expect(HOWTO_UI.opensIn.replace('{n}', '4')).toBe('Opens in week 4');
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf-8');
    expect(game).toContain("opensInWeek('firstLight', questStore.week(), mesh.started)");
    expect(game).toContain("opensInWeek('benchDay', questStore.week(), bench.started)");
  });
});

describe('the week 5 goal chip (repair round 1)', () => {
  const spot = { x: 167.6, z: 734.8 };
  it('points at the bench in its week until the player sat there', () => {
    const chip = benchChip(5, false, spot, { x: 167.6, z: 747.8 });
    expect(chip).toMatchObject({ text: BENCH_CHIP, x: spot.x, z: spot.z });
    expect(chip?.distanceM).toBeCloseTo(13);
    expect(benchChip(5, true, spot, spot)).toBeNull();
    for (const week of [1, 2, 3, 4, 6]) expect(benchChip(week, false, spot, spot)).toBeNull();
  });

  it('is wired so: a new week sends First Light back, the bench leads the chip', () => {
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf-8');
    expect(game).toContain('meshWeek !== lastMeshWeek) mesh.release();');
    expect(game).toContain('benchVisited ||= bench.started || bench.active;');
    expect(game).toContain('benchChip(questStore.week(), benchVisited, BENCH_SPOT, subject())');
    const mesh = readFileSync(new URL('../src/mesh/index.ts', import.meta.url), 'utf-8');
    expect(mesh).toContain('!(near.perch && !perchTaken(near.perch))) return p.toBeam;');
    expect(mesh).toContain('tutorActive(tour) && tourShown();');
  });
});
