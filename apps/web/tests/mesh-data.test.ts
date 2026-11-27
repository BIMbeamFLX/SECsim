/**
 * The data files of the mesh gameplay: every rule has its provenance, every text lives in
 * lines.data.ts, no physical number hides in code, and nothing spoils what must stay secret.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { arpeggioNotes, pluckHz } from '../src/mesh/audio';
import { createCrate, createHands } from '../src/mesh/carry';
import { sentenceOf, signOf } from '../src/mesh/explain';
import { FEEL } from '../src/mesh/feel.data';
import { chipText, notebookRows } from '../src/mesh/hud';
import { meshEnabled } from '../src/mesh/index';
import { fill, LINES } from '../src/mesh/lines.data';
import { FIRST_LIGHT, HOLES } from '../src/mesh/puzzles.data';
import { type Confidence, reachOf, RULE_KEYS, RULES } from '../src/mesh/rules.data';

const MESH_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'mesh');
const files = readdirSync(MESH_DIR).filter((name) => name.endsWith('.ts'));
const read = (name: string): string => readFileSync(join(MESH_DIR, name), 'utf8');
/** Code without comments. */
const code = (name: string): string =>
  read(name)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\s\/\/ .*$/gm, '');

describe('rules.data.ts', () => {
  const confidences: Confidence[] = ['placeholder', 'rule-of-thumb', 'felix-bot', 'measured'];

  it('gives every value a unit, a source and a confidence', () => {
    expect(RULE_KEYS.length).toBeGreaterThan(30);
    for (const key of RULE_KEYS) {
      const rule = RULES[key];
      expect(rule.unit.trim(), `${key}: unit`).not.toBe('');
      expect(rule.source.trim().length, `${key}: source`).toBeGreaterThan(8);
      expect(rule.basis.trim().length, `${key}: basis`).toBeGreaterThan(5);
      expect([1, 2, 3], `${key}: stage`).toContain(rule.stage);
      expect(confidences, `${key}: confidence`).toContain(rule.confidence);
      expect(rule.value, `${key}: value`).not.toBeUndefined();
    }
  });

  it('claims no measurement for radio numbers nobody measured', () => {
    // Only facts of our own data may be "measured" until felix-bot says otherwise.
    const measured = RULE_KEYS.filter((key) => RULES[key].confidence === 'measured');
    expect(measured.sort()).toEqual(['cloud.baseM', 'cloud.topM', 'sight.sampleStepM']);
    // felix-bot's figures from his PRs #1 to #5 (round 16); nothing else claims his name.
    expect(RULE_KEYS.filter((key) => RULES[key].confidence === 'felix-bot').sort()).toEqual(
      [
        'airspace.arp',
        'airspace.ctrCeilingM',
        'airspace.ctrClass',
        'airspace.ctrRadiusM',
        'airspace.tmaFloorM',
        'airtime.busyBandPct',
        'airtime.dutyCyclePct',
        'airtime.subBand',
        'drone.ceilingM',
        'link.fsplFormula',
        'link.marginalFloorDb',
        'link.worksFloorDb',
        'power.boatRxW',
        'power.solarMinSunH',
        'radio.boatMastM',
        'radio.sensitivityDbm',
        'range.peak',
        'realism.grazeToleranceRad',
        'realism.preset',
        'realism.viewerBonusM',
        'radio.rxAntennaDbi',
        'radio.txAntennaDbi',
        'radio.txPowerDbm',
        'sight.earthK',
      ].sort(),
    );
    for (const key of RULE_KEYS.filter((item) => RULES[item].confidence === 'felix-bot')) {
      expect(RULES[key].source, key).toMatch(/felix-bot/);
    }
  });

  it('holds the figures taken from felix-bot, and our corrected duty cycle', () => {
    expect(RULES['radio.txPowerDbm'].value).toBe(22);
    expect(RULES['radio.txAntennaDbi'].value).toBe(2);
    expect(RULES['radio.rxAntennaDbi'].value).toBe(2);
    expect(RULES['link.worksFloorDb'].value).toBe(3);
    expect(RULES['link.marginalFloorDb'].value).toBe(0);
    expect(RULES['radio.sensitivityDbm'].value).toBe(-141.5);
    expect(RULES['realism.preset'].value).toBe('play');
    // felix-bot calibrated the play bonus on a real viewshed (PR #4): 4 m, not 30 m.
    expect(RULES['realism.viewerBonusM'].value).toBe(4);
    expect(RULES['realism.grazeToleranceRad'].value).toBe(0.004);
    expect(RULES['radio.boatMastM'].value).toBe(3);
    expect(RULES['power.boatRxW'].value).toBe(2);
    expect(RULES['power.solarMinSunH'].value).toBe(3);
    expect(RULES['mount.shipMastM'].value).toBe(25);
    // EU_868 default channel 869.525 MHz sits in the 10 % sub-band 869.4 to 869.65 MHz.
    expect(RULES['airtime.subBand'].value).toBe('869.4-869.65');
    expect(RULES['airtime.dutyCyclePct'].value).toBe(10);
    // The 1 % sub-band stays a notebook line: 36 s an hour, 24 messages of 1.5 s.
    expect(RULES['airtime.busyBandPct'].value).toBe(1);
    expect((3600 * RULES['airtime.busyBandPct'].value) / 100 / RULES['airtime.messageS'].value).toBe(24);
    // range.peak stays the stage 1 to 3 cap; felix-bot's relay horizon is a separate key.
    expect(RULES['range.peak'].value).toBe(25000);
    expect(RULES['airspace.ctrRadiusM'].value).toBe(9260);
    expect(RULES['airspace.ctrCeilingM'].value).toBe(600);
    expect(RULES['airspace.ctrClass'].value).toBe('C');
    expect(RULES['airspace.tmaFloorM'].value).toBe(300);
    expect(RULES['drone.ceilingM'].value).toBe(120);
    expect(RULES['drone.ceilingM'].value).toBeLessThan(RULES['airspace.tmaFloorM'].value);
    expect(RULES['airspace.ctrRadiusM'].source).toMatch(/ais\.nav\.pt/);
  });

  it('holds the placeholder numbers of the design', () => {
    expect(reachOf('street')).toBe(500);
    expect(reachOf('balcony')).toBe(1200);
    expect(reachOf('roof')).toBe(4000);
    expect(reachOf('peak')).toBe(25000);
    expect(RULES['hops.budget'].value).toBe(3);
    expect(RULES['sight.fresnelShare'].value).toBe(0.6);
    expect(RULES['sight.sampleStepM'].value).toBe(8);
    expect(RULES['mount.maxSections'].value).toBe(3);
  });

  it('has a notebook row for every rule, generated from the data', () => {
    const rows = notebookRows();
    expect(rows.map((row) => row.key)).toEqual(RULE_KEYS.filter((key) => RULES[key].stage <= 1));
    expect(notebookRows(3).map((row) => row.key)).toEqual(RULE_KEYS);
    for (const row of notebookRows(3)) {
      expect(row.say.length, `${row.key}: everyday sentence`).toBeGreaterThan(8);
      expect(row.term.length, `${row.key}: real term`).toBeGreaterThan(3);
      expect(row.source).toBe(RULES[row.key].basis);
    }
    // The player's notebook carries no dev notes and no rows of stages not reached yet.
    for (const row of rows) {
      expect(row.source, row.key).not.toMatch(/felix-bot|memory|awaiting|confirm|notebook/i);
      expect(row.key, row.key).not.toMatch(/^(drone|sea|power|airtime|airspace)\.|ship|boat|range\.sea/);
    }
    expect(rows.find((row) => row.key === 'range.roof')?.value).toBe('4000 m');
    expect(rows.find((row) => row.key === 'loss.buildingsBlock')?.value).toBe('on');
    expect(LINES.card.notebookLead).toBe('Numbers marked placeholder are game tuning, not measurements.');
    expect(LINES.card.linkUrl).toBe('https://meshtastic.org');
  });

  it('is the only file with radio numbers: no reach, band or hop limit in code', () => {
    for (const name of files) {
      if (name.endsWith('.data.ts')) continue;
      const text = code(name);
      for (const number of ['868', '1200', '4000', '25000', '15000']) {
        expect(new RegExp(`(^|[^\\d.])${number}([^\\d]|$)`).test(text), `${name} holds ${number}`).toBe(false);
      }
    }
  });
});

describe('lines.data.ts', () => {
  /** A literal that reads like a sentence: three or more plain words. */
  const sentenceLike = (literal: string): boolean =>
    literal.split(/\s+/).filter((word) => /^[A-Za-z][a-z']*[.,!?:]?$/.test(word)).length >= 3;

  it('holds every sentence: no text literals in the code files', () => {
    const found: string[] = [];
    for (const name of files) {
      if (name.endsWith('.data.ts')) continue;
      const text = code(name);
      const literals = [...text.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)];
      for (const match of literals) {
        const literal = (match[1] ?? match[2] ?? match[3] ?? '').replace(/\$\{[^}]*\}/g, ' ');
        if (sentenceLike(literal)) found.push(`${name}: ${literal}`);
      }
    }
    expect(found).toEqual([]);
  });

  it('never says blockchain or crypto, and keeps the finale secret', () => {
    const banned = /blockchain|crypto|submarine|balloon|periscope|stage ?4|stage four|week ?6/i;
    for (const name of [...files, 'mesh.css']) {
      const lines = read(name).split('\n');
      lines.forEach((line, i) => {
        // The bench facts hold the one W5 test balloon (docs/FIPS-RADIO-MISSION.md, 10.1);
        // only that singular name is allowed there, "balloons" and the rest stay banned.
        const seen = name === 'bench.data.ts' ? line.replace(/test ?balloon(?!s)/gi, '') : line;
        expect(banned.test(seen), `${name}:${i + 1}: ${line.trim()}`).toBe(false);
      });
    }
  });

  it('has the lines of the slice, word for word', () => {
    expect(signOf('hill')).toBe('Hill.');
    expect(signOf('roof')).toBe('That roof.');
    expect(signOf('far')).toBe('Too far.');
    expect(signOf('low')).toBe('Too low.');
    expect(signOf('flipped')).toBe('Upside down.');
    expect(sentenceOf('low')).toBe('It hears the bakery. Only the bakery.');
    expect(sentenceOf('flipped')).toBe('The antenna points at the floor. The floor has nothing to say.');
    expect(LINES.npc.lurdes.done).toBe('Huh.');
    expect(LINES.stickers).toMatchObject({ par: 'Certified Hill Enjoyer', over: 'Antenna Farmer' });
    // A repeat moves on to a variant and stays on the last one.
    expect(sentenceOf('hill', 1)).not.toBe(sentenceOf('hill', 0));
    expect(sentenceOf('hill', 99)).toBe(sentenceOf('hill', 2));
  });

  it('keeps signs to three words', () => {
    for (const [id, why] of Object.entries(LINES.why)) {
      if (why.sign) expect(why.sign.split(' ').length, id).toBeLessThanOrEqual(3);
      expect(why.say.length, id).toBeGreaterThan(0);
    }
  });

  it('names every perch, target and hole of the level data, and every host says yes', () => {
    for (const hole of HOLES) {
      for (const perch of hole.perches) {
        expect(LINES.perches[perch.id as keyof typeof LINES.perches].ask.length, perch.id).toBeGreaterThan(20);
      }
      expect(Object.keys(LINES.hole)).toContain(hole.id);
      for (const perch of hole.perches) expect(Object.keys(LINES.perches), perch.id).toContain(perch.id);
      for (const target of hole.targets) expect(Object.keys(LINES.targets), target.id).toContain(target.id);
    }
  });

  it('fills templates and leaves unknown fields alone', () => {
    expect(fill('{a} of {b}', { a: 2, b: 4 })).toBe('2 of 4');
    expect(fill('{a} {missing}', { a: 'x' })).toBe('x {missing}');
    const state = { placesOnAir: 2, targets: [1, 2, 3, 4].map((n) => ({ id: String(n), onAir: n < 3 })), planted: 5, par: 5 };
    expect(chipText(state, false)).toBe('Bay channel: 2 of 4 places on air · 5 nodes · par 5');
    expect(chipText(state, true)).toBe('Bay channel: on air · 5 nodes · par 5');
    expect(chipText({ ...state, planted: 1 }, false)).toBe('Bay channel: 2 of 4 places on air · 1 node · par 5');
  });
});

describe('puzzles.data.ts', () => {
  it('describes First Light as specified', () => {
    expect(FIRST_LIGHT.targets.map((target) => target.id)).toEqual(['cathedral', 'market', 'barreirinha', 'monte']);
    expect(FIRST_LIGHT.crate).toBe(6);
    expect(FIRST_LIGHT.par).toBe(6);
    expect(FIRST_LIGHT.parSolution).toHaveLength(5);
    expect(FIRST_LIGHT.targetRadiusM).toBe(60);
    expect(FIRST_LIGHT.gateway).toMatchObject({ x: 167.26, z: 729.76 });
    expect(FIRST_LIGHT.perches.length).toBeGreaterThanOrEqual(13);
    expect(FIRST_LIGHT.perches.filter((perch) => perch.trap)).toHaveLength(2);
    expect(FIRST_LIGHT.perches.every((perch) => perch.reach === 'foot')).toBe(true);
    expect(new Set(FIRST_LIGHT.perches.map((perch) => perch.id)).size).toBe(FIRST_LIGHT.perches.length);
    for (const id of FIRST_LIGHT.parSolution) {
      expect(FIRST_LIGHT.perches.some((perch) => perch.id === id), id).toBe(true);
    }
    expect(FIRST_LIGHT.parSolution).toContain('monte-tower');
  });

  it('stays inside the caps of the buffers', () => {
    expect(FIRST_LIGHT.perches.length).toBeLessThan(FEEL.nodeCap);
    expect(FEEL.previewCandidates).toBe(8);
    expect(FEEL.previewHz).toBe(5);
  });
});

describe('carriers and sounds', () => {
  it('a crate gives antennas until it is empty; the cowork crate refills', () => {
    let refills = 0;
    const crate = createCrate('trailer', 2, () => null);
    expect([crate.take(), crate.take(), crate.take()]).toEqual([true, true, false]);
    expect(crate.put(5)).toBe(2);
    const endless = createCrate('cowork', 2, () => null, { endless: true, onRefill: () => (refills += 1) });
    expect([endless.take(), endless.take(), endless.stock()]).toEqual([true, true, 2]);
    expect(refills).toBe(1);
    const hands = createHands(() => null, () => true);
    expect(hands.stock()).toBe(0);
    expect(hands.put(3)).toBe(1);
    expect(hands.canRelease()).toBe(true);
    expect(hands.take()).toBe(true);
    expect(hands.take()).toBe(false);
  });

  it('long strings play low, short strings high, all on one scale', () => {
    expect(pluckHz(3300)).toBeLessThan(pluckHz(500));
    expect(pluckHz(500)).toBeLessThan(pluckHz(45));
    expect(pluckHz(9e9)).toBe(pluckHz(FEEL.pluckLongM));
    expect(pluckHz(FEEL.pluckLongM)).toBeCloseTo(55, 6);
    const semitones = (hz: number): number => Math.round(12 * Math.log2(hz / 55)) % 12;
    for (const length of [40, 90, 200, 450, 1000, 2200, 3400]) {
      expect([0, 2, 4, 7, 9]).toContain(semitones(pluckHz(length)));
    }
    expect(arpeggioNotes(30, 1)).toBe(FEEL.arpeggioCap);
    expect(arpeggioNotes(30, 9)).toBe(FEEL.arpeggioShort);
    expect(arpeggioNotes(2, 1)).toBe(2);
  });

  it('?mesh=0 switches the module off, anything else leaves it on', () => {
    expect(meshEnabled('?mesh=0')).toBe(false);
    expect(meshEnabled('')).toBe(true);
    expect(meshEnabled('?mesh=1&world=fixture')).toBe(true);
  });
});
