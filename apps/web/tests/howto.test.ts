/**
 * How-to cards (Felix, 2026-11-26: "We must explain all games first."): the stored state (shown
 * once, reopened from the menu, skipped by an OG, per game), the data of every game, the
 * Controls tab, the intro's gate and the pictures.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { introHowtoDue } from '../src/cinematic/engine/howto-gate';
import { chipNextText, nextStepText, type NextContext } from '../src/mesh/hud';
import { controlGroups } from '../src/ui/controls';
import { PRESS_EXAMPLES } from '../src/lockin/rooms/w1';
import { diagramSvg } from '../src/ui/howto-diagrams';
import { GUIDE_NEXT, GUIDE_UI, HOWTO, HOWTO_IDS, HOWTO_UI, type HowtoId, MESH_GUIDE } from '../src/ui/howto.data';
import { INTRO_PASS_KEYS } from '../src/ui/howto';
import {
  closeHowto,
  emptyHowto,
  howtoEnabled,
  isHowtoId,
  needsHowto,
  parseHowto,
  resetHowto,
  setHowtoOn,
} from '../src/ui/howto-state';

describe('how-to state', () => {
  it('shows a card once per game, before its first play', () => {
    let state = emptyHowto();
    for (const id of HOWTO_IDS) expect(needsHowto(state, id)).toBe(true);
    state = closeHowto(state, 'pingpong', 'play');
    expect(needsHowto(state, 'pingpong')).toBe(false);
    // Per game: the others still show.
    expect(needsHowto(state, 'lockin')).toBe(true);
    expect(needsHowto(state, 'mesh')).toBe(true);
    // Closing again does not duplicate.
    state = closeHowto(state, 'pingpong', 'close');
    expect(state.seen).toEqual(['pingpong']);
  });

  it('Esc counts as seen too: the next E goes straight to the game', () => {
    const state = closeHowto(emptyHowto(), 'lockin', 'close');
    expect(needsHowto(state, 'lockin')).toBe(false);
    expect(state.off).toBe(false);
  });

  it('Skip (OG) turns every card off at once', () => {
    const state = closeHowto(emptyHowto(), 'decline', 'skip');
    for (const id of HOWTO_IDS) expect(needsHowto(state, id), id).toBe(false);
    expect(state.off).toBe(true);
  });

  it('the menu turns cards back on and resets them', () => {
    let state = closeHowto(closeHowto(emptyHowto(), 'mesh', 'play'), 'decline', 'skip');
    state = setHowtoOn(state, true);
    expect(needsHowto(state, 'mesh')).toBe(false);
    expect(needsHowto(state, 'catch')).toBe(true);
    expect(needsHowto(resetHowto(), 'mesh')).toBe(true);
    expect(needsHowto(setHowtoOn(emptyHowto(), false), 'mesh')).toBe(false);
  });

  it('survives storage text, and forgets junk', () => {
    const state = closeHowto(closeHowto(emptyHowto(), 'mesh', 'play'), 'seal', 'skip');
    expect(parseHowto(JSON.stringify(state))).toEqual(state);
    expect(parseHowto(null)).toEqual(emptyHowto());
    expect(parseHowto('not json')).toEqual(emptyHowto());
    expect(parseHowto('{"seen":["mesh","chess","mesh"],"off":"yes"}')).toEqual({ seen: ['mesh'], off: false });
    expect(isHowtoId('bench')).toBe(true);
    expect(isHowtoId('chess')).toBe(false);
  });

  it('?howto=0 switches the cards off for automation', () => {
    expect(howtoEnabled('')).toBe(true);
    expect(howtoEnabled('?howto=0')).toBe(false);
    expect(howtoEnabled('?mesh=1&howto=1')).toBe(true);
  });
});

describe('how-to data', () => {
  it('every game has a card: goal, three steps, an idea and its controls', () => {
    expect([...HOWTO_IDS].sort()).toEqual(Object.keys(HOWTO).sort());
    for (const id of HOWTO_IDS) {
      const entry = HOWTO[id];
      expect(entry.goal.length, id).toBeGreaterThan(10);
      expect(entry.goal.length, `${id}: one sentence`).toBeLessThanOrEqual(110);
      expect(entry.steps, id).toHaveLength(3);
      for (const step of entry.steps) expect(step.text.length, id).toBeLessThanOrEqual(120);
      expect(entry.idea.length, id).toBeGreaterThan(5);
      expect(entry.controls.length, id).toBeGreaterThan(0);
    }
  });

  it('the table tennis card says where the match is and what its first serve does', () => {
    const card = HOWTO.pingpong;
    expect(card.where).toMatch(/cowork courtyard/);
    expect(JSON.stringify(card)).not.toMatch(/later:|Câmara de Lobos/i);
    expect(card.goal).toMatch(/first to 3, win by 2/);
    expect(card.goal).not.toMatch(/7/);
    expect(card.steps[0].keys).toEqual(['Space']);
    expect(card.steps[0].text).toMatch(/first serve waits/);
    expect(card.steps[0].text).toMatch(/orange tape/);
    expect(card.steps[1].text).toMatch(/automatically/);
    // The rematch rule comes last: the first match has no levels to pick.
    expect(card.steps[2].text).toMatch(/^Rematches go to 7/);
  });

  it('teaches notice verification independently of the intro and honours skip-all', () => {
    const state = closeHowto(emptyHowto(), 'seal', 'play');
    expect(needsHowto(state, 'notices')).toBe(true);
    expect(needsHowto(closeHowto(state, 'notices', 'play'), 'notices')).toBe(false);
    expect(needsHowto(closeHowto(state, 'lockin', 'skip'), 'notices')).toBe(false);
    expect(HOWTO.notices.diagram).toEqual({ seal: '18:00', broken: '06:00' });
    expect(HOWTO.lockin.steps[2].text).toContain('Sandwich');
  });

  it('shows the same one-letter change and prints at the press and in the tutorial', () => {
    const [a, b] = PRESS_EXAMPLES;
    expect(a.text.slice(1)).toBe(b.text.slice(1));
    expect(a.text[0]).not.toBe(b.text[0]);
    const diagram = HOWTO.lockin.diagram;
    expect(diagram).toMatchObject({ a: a.text, b: b.text });
    const svg = diagramSvg('lockin', diagram);
    expect(svg).toContain(`>${a.print}</text>`);
    expect(svg).toContain(`>${b.print}</text>`);
  });

  it('every key a step names is one of the game controls', () => {
    for (const id of HOWTO_IDS) {
      const keys = new Set(HOWTO[id].controls.flatMap((control) => control.keys));
      for (const step of HOWTO[id].steps) {
        for (const key of step.keys) expect(keys.has(key), `${id}: ${key}`).toBe(true);
      }
    }
  });

  it('the live games are wired; SEAL! and Bench Day are data for now', () => {
    const wired = HOWTO_IDS.filter((id) => HOWTO[id].wired);
    expect(wired.sort()).toEqual([
      'bench', 'catch', 'convince', 'decline', 'levada', 'lockin', 'mesh', 'notices',
      'pingpong', 'seal',
    ]);
  });

  it('names the levada row by the game, not by a phone the player may have replaced', () => {
    expect(HOWTO.levada.title).toBe('The levada');
    expect(HOWTO.levada.where).not.toMatch(/SicherPhone|GrapheneOS/);
    const source = readFileSync(new URL('../src/minigames/levada.ts', import.meta.url), 'utf-8');
    expect(source).not.toContain('SicherPhone');
  });

  it('CATCH! plays at the flat door on Sunday, Franchovy throws (arrival v3)', () => {
    expect(HOWTO.catch.where).toBe('The flat door, Sunday');
    const text = JSON.stringify(HOWTO.catch);
    expect(text).toMatch(/Franchovy/);
    expect(text).not.toMatch(/Gigi|airport/i);
    // It left the intro film: no film-waits note, no intro gate, its own Controls group.
    expect(HOWTO.catch.intro).toBeFalsy();
    expect(HOWTO_IDS.filter((id) => HOWTO[id].intro)).toEqual(['decline', 'seal']);
    const play = { id: 'mg5', minigame: { id: 'catch' as const, role: 'play' as const } };
    expect(introHowtoDue(play, { loaded: () => true, asked: new Set(), due: () => true })).toBeNull();
    const groups = controlGroups();
    expect(groups.some((group) => group.heading === HOWTO.catch.title)).toBe(true);
    const intro = groups.find((group) => group.heading === 'Intro');
    expect(intro?.hints.some((hint) => hint.label.startsWith(HOWTO.catch.title))).toBe(false);
  });

  it('SEAL! talks about the seal stone, and the intro cards leave the terms for week 1', () => {
    const seal = JSON.stringify(HOWTO.seal);
    expect(seal).not.toMatch(/ring/i);
    expect(seal).toMatch(/stone/);
    const intro = JSON.stringify(HOWTO_IDS.filter((id) => HOWTO[id].intro).map((id) => HOWTO[id]));
    expect(intro).not.toMatch(/relays?|npub|nsec|Timechain|Nostr/i);
  });

  it('a range of keys is one cap, not two keys to press together', () => {
    for (const id of HOWTO_IDS) {
      for (const step of HOWTO[id].steps) {
        expect(step.keys.join(' '), id).not.toMatch(/^1 6$/);
      }
    }
    expect(HOWTO.lockin.steps[1].keys).toEqual(['1–6']);
  });

  it('the Skip button says it turns off every card, and the intro card says so too', () => {
    expect(HOWTO_UI.skip).toMatch(/all/i);
    expect(HOWTO_UI.skipNote).toMatch(/^K/);
    expect(HOWTO_UI.paused).toMatch(/Esc/);
  });

  it('the antenna guide never sends a newbie "under a roof", and says which places', () => {
    const words = JSON.stringify([HOWTO.mesh, MESH_GUIDE, GUIDE_UI, GUIDE_NEXT]);
    expect(words).not.toMatch(/under (a|the) (cowork )?roof/i);
    expect(MESH_GUIDE.goal.text).toContain('{names}');
    expect(GUIDE_UI.done).not.toMatch(/chip/);
    expect(GUIDE_UI.skipped).not.toMatch(/chip/);
    // The Bay channel box is quiet outside play once the quest log runs: the card says what next.
    for (const line of [GUIDE_UI.done, GUIDE_UI.skipped]) {
      expect(line).not.toMatch(/Bay channel box/);
      expect(line).toMatch(/Tab opens the survey card/);
    }
  });

  it('the intro keys that skip pass through an open intro card', () => {
    expect([...INTRO_PASS_KEYS].sort()).toEqual(['Escape', 'KeyN', 'Space']);
  });

  it('stays in house style: English, Timechain, no crypto, no protocol numbers', () => {
    const all = JSON.stringify([HOWTO, MESH_GUIDE, GUIDE_UI]);
    expect(all).not.toMatch(/crypto|blockchain/i);
    expect(all).not.toMatch(/\bNIP-?\d|\bBOLT\s?\d|\bBIP-?\d/);
    expect(all).not.toMatch(/[äöüß]/i);
  });
});

describe('Controls tab', () => {
  const groups = controlGroups();
  const listed = new Set(groups.flatMap((group) => group.hints.flatMap((hint) => hint.keys)));

  it('lists every key of every game', () => {
    for (const id of HOWTO_IDS) {
      for (const control of HOWTO[id].controls) {
        for (const key of control.keys) expect(listed.has(key), `${id}: ${key}`).toBe(true);
      }
    }
  });

  it('has a group for each game outside the intro, and the intro games in the Intro group', () => {
    const headings = groups.map((group) => group.heading);
    expect(headings).toContain('Antennas');
    expect(headings).toContain(HOWTO.pingpong.title);
    expect(headings).toContain(HOWTO.lockin.title);
    expect(headings.some((heading) => heading.startsWith(HOWTO.bench.title))).toBe(true);
    const intro = groups.find((group) => group.heading === 'Intro');
    for (const id of HOWTO_IDS.filter((id) => HOWTO[id].intro)) {
      expect(intro?.hints.some((hint) => hint.label.startsWith(HOWTO[id].title)), id).toBe(true);
    }
    expect(listed.has('K')).toBe(true);
  });
});

describe('the intro shows a card at its play shot', () => {
  const due = (seen: HowtoId[]) => (id: HowtoId) => !seen.includes(id);
  const loaded = () => true;

  it('opens for a wired intro game at its play shot, once per play', () => {
    const shot = { id: 'mg1', minigame: { id: 'decline' as const, role: 'play' as const } };
    expect(introHowtoDue(shot, { loaded, asked: new Set(), due: due([]) })).toBe('decline');
    expect(introHowtoDue(shot, { loaded, asked: new Set(['mg1']), due: due([]) })).toBeNull();
    expect(introHowtoDue(shot, { loaded, asked: new Set(), due: due(['decline']) })).toBeNull();
  });

  it('never for a setup or result shot, a game not loaded, or one not wired yet', () => {
    const setup = { id: 's1', minigame: { id: 'decline' as const, role: 'setup' as const } };
    expect(introHowtoDue(setup, { loaded, asked: new Set(), due: due([]) })).toBeNull();
    const play = { id: 'mg5', minigame: { id: 'catch' as const, role: 'play' as const } };
    expect(introHowtoDue(play, { loaded: () => false, asked: new Set(), due: due([]) })).toBeNull();
    expect(introHowtoDue({ id: 'x' }, { loaded, asked: new Set(), due: due([]) })).toBeNull();
  });
});

describe('pictures', () => {
  it('every game draws one, with its labels and timed parts', () => {
    for (const id of HOWTO_IDS) {
      const svg = diagramSvg(id, HOWTO[id].diagram);
      expect(svg, id).toMatch(/^<svg class="howto-diagram"/);
      expect(svg, id).toContain(`data-diagram="${id}"`);
      expect(svg, id).not.toContain('undefined');
      expect(svg, id).not.toContain('animation-delay');
    }
    const mesh = diagramSvg('mesh', HOWTO.mesh.diagram);
    expect(mesh).toContain('hd-good');
    expect(mesh).toContain('hd-bad');
    expect(mesh).toContain(HOWTO.mesh.diagram.block);
  });
});

describe('the chip says what to do next', () => {
  const base: NextContext = {
    done: false,
    carrying: false,
    planted: 0,
    placesLeft: 4,
    aiming: false,
    preview: null,
    atCrate: false,
    perch: null,
    flipped: false,
  };
  const say = (patch: Partial<NextContext>): string => nextStepText({ ...base, ...patch });

  it('walks a newcomer through the loop', () => {
    expect(say({})).toMatch(/crate/);
    expect(say({ atCrate: true })).toMatch(/press E/i);
    expect(say({ carrying: true })).toMatch(/hold Q/i);
    expect(say({ carrying: true, perch: 'Cowork roof' })).toMatch(/Cowork roof/);
    expect(say({ carrying: true, aiming: true, preview: 'good' })).toMatch(/Orange.*Let go of Q/);
    expect(say({ carrying: true, aiming: true, preview: 'shaky' })).toMatch(/shaky/i);
    expect(say({ carrying: true, aiming: true, preview: 'none' })).toMatch(/Red.*sign/);
    expect(say({ aiming: true })).toMatch(/Just looking/);
    expect(say({ planted: 2, placesLeft: 3 })).toMatch(/3 places still dark/);
    expect(say({ planted: 2, placesLeft: 1 })).toMatch(/1 place still dark/);
    expect(say({ flipped: true, planted: 1 })).toMatch(/R turns it/);
    expect(say({ done: true })).toMatch(/Free build/);
  });

  it('names no second goal under the chip while a quest is on the goal chip', () => {
    const chip = (patch: Partial<NextContext>, show: 'all' | 'play' | 'none'): string =>
      chipNextText({ ...base, ...patch }, show);
    // The lines that lead to the game from elsewhere stay silent.
    expect(chip({}, 'play')).toBe('');
    expect(chip({ planted: 2, placesLeft: 3 }, 'play')).toBe('');
    // A move in play keeps its hint.
    expect(chip({ atCrate: true }, 'play')).toMatch(/press E/i);
    expect(chip({ carrying: true }, 'play')).toMatch(/hold Q/i);
    expect(chip({ aiming: true }, 'play')).toMatch(/Just looking/);
    expect(chip({ flipped: true, planted: 1 }, 'play')).toMatch(/R turns it/);
    expect(chip({ done: true }, 'play')).toMatch(/Free build/);
    // Held, the box is a status line only; with no quest left it guides again.
    for (const patch of [{}, { atCrate: true }, { carrying: true }]) {
      expect(chip(patch, 'none')).toBe('');
      expect(chip(patch, 'all')).toBe(say(patch));
    }
  });
});
